"""Tests for scripts/item_index.py (read-only item_id index, Issue #409).

Run from the repository root:  python scripts/test_item_index.py -v
"""
from __future__ import annotations

import io
import json
import sys
import unittest
from contextlib import redirect_stdout
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import item_index as I  # noqa: E402

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "item_index"


def run(*args: str) -> tuple[int, str]:
    buf = io.StringIO()
    with redirect_stdout(buf):
        code = I.main(["--root", str(FIXTURE), *args])
    return code, buf.getvalue()


class FixtureIndex(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rep = I.report(I.build_index(FIXTURE))

    def test_keeps_ids_and_sources(self):
        items = self.rep["items"]
        self.assertEqual(sorted(items), ["item-f001-iron-sword", "item-heal-crystal"])
        self.assertEqual(items["item-heal-crystal"][0]["source"],
                         "systems/items/consumables/item-heal-crystal.md")

    def test_collision_lists_both_files(self):
        conflicts = self.rep["conflicts"]
        self.assertEqual(len(conflicts), 1)
        c = conflicts[0]
        self.assertEqual(c["item_id"], "item-f001-iron-sword")
        sources = {c["a"]["source"], c["b"]["source"]}
        self.assertIn("floors/floor-002/items/item-f002-iron-sword.md", sources)

    def test_identical_repeat_is_not_a_collision(self):
        # design-spec.yaml repeats the floor-001 sword with the same name: no conflict between those two
        for c in self.rep["conflicts"]:
            pair = {c["a"]["source"], c["b"]["source"]}
            self.assertNotEqual(pair, {"floors/floor-001/items/item-f001-iron-sword.md",
                                       "floors/floor-001/design-spec.yaml"})

    def test_missing_definitions(self):
        missing = {m["item_id"]: m["referenced_by"] for m in self.rep["missing"]}
        self.assertEqual(sorted(missing), ["item-f001-ghost-key", "item-f002-missing-ore"])
        self.assertEqual(missing["item-f001-ghost-key"][0]["source"], "floors/floor-001/design-spec.yaml")

    def test_references_found_in_yaml_json_markdown(self):
        refs = {r["source"] for r in self.rep_refs("item-heal-crystal")}
        self.assertEqual(refs, {"floors/floor-001/design-spec.yaml", "floors/floor-002/drops.json",
                                "floors/floor-002/boss.md"})

    def rep_refs(self, item_id):
        return I.build_index(FIXTURE).references.get(item_id, [])


class Cli(unittest.TestCase):
    def test_default_warns_and_exits_zero(self):
        code, out = run()
        self.assertEqual(code, 0)
        self.assertIn("I001 item-f001-iron-sword", out)
        self.assertIn("I002 item-f001-ghost-key", out)

    def test_check_fails_on_collision(self):
        self.assertEqual(run("--check")[0], 1)

    def test_json_output(self):
        code, out = run("--json")
        self.assertEqual(code, 0)
        self.assertEqual(set(json.loads(out)), {"items", "conflicts", "missing"})


class Yaml(unittest.TestCase):
    def test_flow_la_item_with_id(self):
        blocks = list(I.yaml_blocks(['  la_item: {id: "x-1", name_zh: "甲"}']))
        self.assertEqual(blocks[0][0]["item_id"], "x-1")

    def test_nested_block_mapping(self):
        lines = ["boss:", "  last_attack_bonus:", "    item_id: \"x-2\"", "    name_zh: \"乙\"", "next: 1"]
        fields, line = list(I.yaml_blocks(lines))[0]
        self.assertEqual((fields["item_id"], fields["name_zh"], line), ("x-2", "乙", 3))


if __name__ == "__main__":
    unittest.main()
