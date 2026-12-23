#!/usr/bin/env python3
"""Recompute totals in the shared model inventory (docs/shared/models/manifest.json).

Checks summary.model_count, categories, summary.total_glb_mb,
summary.total_preview_webp_mb, each row's size_kb, and the totals quoted in
docs/shared/models/README.md. Sizes come from the file on disk; when a file is
tracked by git but absent (sparse checkout), the size of the git blob is used,
so a missing checkout is never reported as a wrong total.

  python scripts/inventory_totals.py            # report only
  python scripts/inventory_totals.py --check    # exit 1 on mismatch
  python scripts/inventory_totals.py --warn     # report as CI warnings, exit 0
  python scripts/inventory_totals.py --write    # fix values in place

Units: size_kb is KiB (bytes / 1024); *_mb totals are MB (bytes / 1e6, 2 dp).
"""

import argparse
import json
import re
import subprocess
import sys
from collections import OrderedDict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = "docs/shared/models/manifest.json"
README = "docs/shared/models/README.md"


def git_blob_size(root, rel):
    """Size of the tracked blob (index first, then HEAD); None if not tracked."""
    for spec in (":" + rel, "HEAD:" + rel):
        try:
            r = subprocess.run(["git", "-C", str(root), "cat-file", "-s", spec],
                               capture_output=True, text=True)
        except OSError:
            return None
        if r.returncode == 0 and r.stdout.strip().isdigit():
            return int(r.stdout.strip())
    return None


def file_size(root, rel):
    """Return (bytes, source) where source is 'disk', 'git' or None (missing)."""
    p = root / rel
    if p.is_file():
        return p.stat().st_size, "disk"
    b = git_blob_size(root, rel)
    if b is not None:
        return b, "git"
    return None, None


def line_of(lines, pattern, start=0):
    rx = re.compile(pattern)
    for i in range(start, len(lines)):
        if rx.search(lines[i]):
            return i
    return None


class Finding:
    def __init__(self, path, line, field, written, expected, fix=None):
        self.path, self.line, self.field = path, line, field
        self.written, self.expected, self.fix = written, expected, fix

    def __str__(self):
        loc = f"{self.path}:{self.line + 1}" if self.line is not None else self.path
        return f"{loc}: {self.field} 寫 {self.written}，重算為 {self.expected}"


def fmt_num(v):
    return json.dumps(v)


def analyse(root):
    findings, notes = [], []
    mtext = (root / MANIFEST).read_text(encoding="utf-8")
    mlines = mtext.splitlines(keepends=True)
    data = json.loads(mtext, object_pairs_hook=OrderedDict)
    models = data.get("models", [])
    summary = data.get("summary", {})

    def num_fix(idx, key, value):
        def apply(lines):
            lines[idx] = re.sub(r'("%s"\s*:\s*)[-0-9.eE+]+' % re.escape(key),
                                lambda m: m.group(1) + fmt_num(value), lines[idx], count=1)
        return apply

    def check_num(key, written, expected, start=0):
        if written == expected:
            return
        idx = line_of(mlines, r'"%s"\s*:' % re.escape(key), start)
        findings.append(Finding(MANIFEST, idx, key, written, expected,
                                num_fix(idx, key, expected) if idx is not None else None))

    check_num("model_count", summary.get("model_count"), len(models))

    counts = OrderedDict((k, 0) for k in data.get("categories", {}))
    for m in models:
        counts[m.get("category")] = counts.get(m.get("category"), 0) + 1
    cat_start = line_of(mlines, r'"categories"\s*:') or 0
    for k, n in counts.items():
        w = data.get("categories", {}).get(k)
        if w != n:
            idx = line_of(mlines, r'"%s"\s*:' % re.escape(str(k)), cat_start)
            fix = num_fix(idx, k, n) if idx is not None and w is not None else None
            findings.append(Finding(MANIFEST, idx, f"categories.{k}", w, n, fix))

    glb_total, pv_total, pv_complete = 0, 0, True
    sparse = 0
    for m in models:
        rel = m.get("path", "")
        b, src = file_size(root, rel)
        row_start = line_of(mlines, r'"id"\s*:\s*%s' % re.escape(json.dumps(m.get("id"), ensure_ascii=False))) or 0
        if b is None:
            notes.append(f"{MANIFEST}:{row_start + 1}: {rel} 未納入 git 也不在磁碟，改用 size_kb 推算")
            glb_total += int(m.get("size_kb") or 0) * 1024
        else:
            sparse += src == "git"
            glb_total += b
            want = round(b / 1024)
            if abs((m.get("size_kb") or 0) - want) > 1:
                check_num("size_kb", m.get("size_kb"), want, row_start)
        pb, _ = file_size(root, m.get("preview_path", "")) if m.get("preview_path") else (None, None)
        if pb is None:
            pv_complete = False
        else:
            pv_total += pb
    if sparse:
        notes.append(f"{sparse} 個 GLB 未簽出（稀疏簽出），以 git 物件大小計算")

    glb_mb = round(glb_total / 1e6, 2)
    if summary.get("total_glb_mb") is not None and abs(summary["total_glb_mb"] - glb_mb) > 0.005:
        check_num("total_glb_mb", summary["total_glb_mb"], glb_mb)
    if pv_complete:
        pv_mb = round(pv_total / 1e6, 2)
        if summary.get("total_preview_webp_mb") is not None and abs(summary["total_preview_webp_mb"] - pv_mb) > 0.005:
            check_num("total_preview_webp_mb", summary["total_preview_webp_mb"], pv_mb)
    else:
        notes.append("部分預覽圖找不到，略過 total_preview_webp_mb")

    rpath = root / README
    rlines = rpath.read_text(encoding="utf-8").splitlines(keepends=True) if rpath.is_file() else []

    def readme_rule(pattern, expected, label):
        idx = line_of(rlines, pattern)
        if idx is None:
            return
        m = re.search(pattern, rlines[idx])
        if m.group(1) != expected:
            def apply(lines, idx=idx):
                lines[idx] = re.sub(pattern, lambda mm: mm.group(0).replace(mm.group(1), expected, 1),
                                    lines[idx], count=1)
            findings.append(Finding(README, idx, label, m.group(1), expected, apply))

    readme_rule(r"^#.*（(\d+) 款）", str(len(models)), "標題款數")
    readme_rule(r"\*\*(\d+) 款全服", str(len(models)), "簡介款數")
    readme_rule(r"總計 \*\*([\d.]+) MB\*\*", f"{glb_mb:.2f}", "GLB 總容量")
    return findings, notes, {MANIFEST: mlines, README: rlines}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    g = ap.add_mutually_exclusive_group()
    g.add_argument("--check", action="store_true", help="exit 1 on mismatch")
    g.add_argument("--warn", action="store_true", help="print CI warnings, always exit 0")
    g.add_argument("--write", action="store_true", help="fix totals in place")
    ap.add_argument("--root", type=Path, default=ROOT)
    a = ap.parse_args(argv)
    root = a.root.resolve()

    findings, notes, texts = analyse(root)
    for n in notes:
        print(f"注意：{n}")
    if not findings:
        print("清冊總計一致")
        return 0
    for f in findings:
        print(f"::warning file={f.path},line={(f.line or 0) + 1}::{f}" if a.warn else str(f))
    if a.write:
        touched = set()
        for f in findings:
            if f.fix:
                f.fix(texts[f.path])
                touched.add(f.path)
        for rel in touched:
            (root / rel).write_text("".join(texts[rel]), encoding="utf-8", newline="")
        left = [f for f in findings if not f.fix]
        print(f"已修正 {len(findings) - len(left)} 處" + (f"，{len(left)} 處需手動處理" if left else ""))
        return 1 if left else 0
    print(f"共 {len(findings)} 處不一致；執行 python scripts/inventory_totals.py --write 修正")
    return 1 if a.check else 0


if __name__ == "__main__":
    sys.exit(main())
