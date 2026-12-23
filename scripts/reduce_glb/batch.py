"""對資料夾內所有 .glb 逐一執行 reduce_glb.py，彙整 JSON 摘要。

用法：python scripts/reduce_glb/batch.py 資料夾 [--blender 路徑] [--out-dir 目錄] -- (傳給 reduce_glb.py 的參數)
例：python scripts/reduce_glb/batch.py models --out-dir models/low -- --ratio 0.4
已是 _low.glb 的檔案會略過。
"""
import argparse
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TAG = "REDUCE_GLB_SUMMARY="


def find_blender(explicit=None):
    for c in (explicit, os.environ.get("BLENDER"), shutil.which("blender")):
        if c and os.path.exists(c):
            return c
    return None


def run_one(blender, src, out, extra):
    cmd = [blender, "-b", "--factory-startup", "-P", os.path.join(HERE, "reduce_glb.py"), "--", src, "--out", out, *extra]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode == 0:
        for line in r.stdout.splitlines():
            if line.startswith(TAG):
                return json.loads(line[len(TAG):])
    return {"input": src, "error": (r.stderr or r.stdout)[-800:], "returncode": r.returncode}


def main():
    argv = sys.argv[1:]
    extra = argv[argv.index("--") + 1:] if "--" in argv else []
    own = argv[:argv.index("--")] if "--" in argv else argv
    p = argparse.ArgumentParser()
    p.add_argument("folder")
    p.add_argument("--blender")
    p.add_argument("--out-dir")
    a = p.parse_args(own)
    blender = find_blender(a.blender)
    if not blender:
        sys.exit("找不到 Blender；用 --blender 或環境變數 BLENDER 指定")
    results = []
    for name in sorted(os.listdir(a.folder)):
        if not name.lower().endswith(".glb") or name.lower().endswith("_low.glb"):
            continue
        src = os.path.join(a.folder, name)
        stem = name[:-4] + "_low.glb"
        out = os.path.join(a.out_dir, stem) if a.out_dir else os.path.join(a.folder, stem)
        results.append(run_one(blender, src, out, extra))
    print(json.dumps(results, ensure_ascii=False, indent=2))
    sys.exit(1 if any("error" in r for r in results) else 0)


if __name__ == "__main__":
    main()
