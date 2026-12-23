#!/usr/bin/env python3
"""Unit tests for inventory_totals.py (stdlib unittest)."""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import inventory_totals as it  # noqa: E402


def git(root, *args):
    subprocess.run(["git", "-C", str(root), *args], check=True, capture_output=True)


class InventoryTotalsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        d = self.root / "docs/shared/models"
        (d / "previews").mkdir(parents=True)
        (d / "a.glb").write_bytes(b"x" * 2048)
        (d / "b.glb").write_bytes(b"x" * 1_000_000)
        for n in ("a", "b"):
            (d / "previews" / f"{n}.webp").write_bytes(b"x" * 10_000)
        self.write_manifest(model_count=2, glb=1.0, pv=0.02, a_kb=2, cats={"npcs": 1, "props": 1})
        (d / "README.md").write_text("# 圖鑑（2 款）\n\n> 收錄 **2 款全服模型**（總計 **1.00 MB**）\n",
                                     encoding="utf-8")
        git(self.root, "init", "-q")
        git(self.root, "add", "-A")

    def tearDown(self):
        self.tmp.cleanup()

    def write_manifest(self, model_count, glb, pv, a_kb, cats):
        m = {
            "summary": {"model_count": model_count, "total_glb_mb": glb, "total_preview_webp_mb": pv},
            "categories": cats,
            "models": [
                {"id": "a", "category": "npcs", "path": "docs/shared/models/a.glb",
                 "preview_path": "docs/shared/models/previews/a.webp", "size_kb": a_kb},
                {"id": "b", "category": "props", "path": "docs/shared/models/b.glb",
                 "preview_path": "docs/shared/models/previews/b.webp", "size_kb": 977},
            ],
        }
        (self.root / it.MANIFEST).write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n",
                                             encoding="utf-8")

    def run_main(self, *args):
        return it.main(["--root", str(self.root), *args])

    def test_consistent(self):
        findings, _, _ = it.analyse(self.root)
        self.assertEqual(findings, [])
        self.assertEqual(self.run_main("--check"), 0)

    def test_detects_and_writes(self):
        self.write_manifest(model_count=3, glb=9.9, pv=0.5, a_kb=50, cats={"npcs": 2, "props": 1})
        findings, _, _ = it.analyse(self.root)
        fields = sorted(f.field for f in findings)
        self.assertEqual(fields, ["categories.npcs", "model_count", "size_kb",
                                  "total_glb_mb", "total_preview_webp_mb"])
        self.assertTrue(all(f.line is not None for f in findings))
        self.assertEqual(self.run_main("--check"), 1)
        self.assertEqual(self.run_main("--warn"), 0)
        self.assertEqual(self.run_main("--write"), 0)
        self.assertEqual(self.run_main("--check"), 0)

    def test_readme_totals(self):
        p = self.root / it.README
        p.write_text("# 圖鑑（5 款）\n\n> 收錄 **5 款全服模型**（總計 **7.00 MB**）\n", encoding="utf-8")
        self.assertEqual(len(it.analyse(self.root)[0]), 3)
        self.run_main("--write")
        self.assertIn("（2 款）", p.read_text(encoding="utf-8"))
        self.assertIn("**1.00 MB**", p.read_text(encoding="utf-8"))

    def test_sparse_checkout_uses_git_blob(self):
        (self.root / "docs/shared/models/b.glb").unlink()
        findings, notes, _ = it.analyse(self.root)
        self.assertEqual(findings, [])
        self.assertTrue(any("稀疏" in n for n in notes))

    def test_untracked_missing_falls_back_to_size_kb(self):
        git(self.root, "rm", "-q", "--cached", "docs/shared/models/b.glb")
        (self.root / "docs/shared/models/b.glb").unlink()
        _, notes, _ = it.analyse(self.root)
        self.assertTrue(any("未納入 git" in n for n in notes))


if __name__ == "__main__":
    unittest.main()
