"""reduce_glb 的純 Python 輔助：讀 GLB 標頭、偵測壓縮、呼叫 gltf-transform 解壓／重壓、更新模型清冊。

不依賴 Blender，可單獨測試。
"""
import json
import os
import shutil
import struct
import subprocess

MESHOPT = {"EXT_meshopt_compression", "KHR_meshopt_compression"}
DRACO = {"KHR_draco_mesh_compression"}


def read_meta(path):
    with open(path, "rb") as f:
        head = f.read(20)
        if len(head) < 20 or head[:4] != b"glTF":
            raise ValueError("不是 .glb：%s" % path)
        n = struct.unpack_from("<I", head, 12)[0]
        return json.loads(f.read(n))


def compression(meta):
    """回傳檔案用到的幾何壓縮擴充（meshopt／draco）。"""
    used = set(meta.get("extensionsUsed", []))
    return sorted(used & (MESHOPT | DRACO))


def count_tris(meta):
    tris = 0
    for m in meta.get("meshes", []):
        for p in m.get("primitives", []):
            if p.get("mode", 4) != 4:
                continue
            if "indices" in p:
                tris += meta["accessors"][p["indices"]]["count"] // 3
            elif "POSITION" in p.get("attributes", {}):
                tris += meta["accessors"][p["attributes"]["POSITION"]]["count"] // 3
    return tris


def gltf_transform_cmd():
    """找 gltf-transform：環境變數 GLTF_TRANSFORM、PATH 上的 gltf-transform，或用 npx 執行。找不到回傳 None。"""
    env = os.environ.get("GLTF_TRANSFORM")
    if env:
        return env.split()
    exe = shutil.which("gltf-transform")
    if exe:
        return [exe]
    npx = shutil.which("npx")
    if npx:
        return [npx, "--yes", "@gltf-transform/cli"]
    return None


def _run(cmd, *args):
    r = subprocess.run([*cmd, *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        raise RuntimeError("gltf-transform 失敗：%s" % (r.stderr or r.stdout)[-400:])


def decompress(src, dst, cmd=None):
    """用 gltf-transform copy 解開 meshopt／draco，輸出未壓縮的 .glb。"""
    cmd = cmd or gltf_transform_cmd()
    if not cmd:
        raise FileNotFoundError("找不到 gltf-transform 或 npx，無法解壓")
    _run(cmd, "copy", src, dst)
    left = compression(read_meta(dst))
    if left:
        raise RuntimeError("解壓後仍含 %s" % ", ".join(left))


def recompress(path, method, cmd=None):
    """就地重新壓縮。找不到工具時回傳 False（略過），成功回傳 True。"""
    cmd = cmd or gltf_transform_cmd()
    if not cmd:
        return False
    _run(cmd, method, path, path)
    return True


def _rows(node):
    if isinstance(node, dict):
        yield node
        for v in node.values():
            yield from _rows(v)
    elif isinstance(node, list):
        for v in node:
            yield from _rows(v)


def _norm(p):
    return p.replace("\\", "/").lstrip("./")


def find_row(data, glb_path):
    """依 path 欄位找清冊中對應的模型列。先比對檔名，多筆時取路徑尾端吻合者。"""
    target = _norm(os.path.abspath(glb_path))
    base = os.path.basename(target)
    hits = [r for r in _rows(data) if isinstance(r.get("path"), str) and os.path.basename(_norm(r["path"])) == base]
    if len(hits) > 1:
        hits = [r for r in hits if target.endswith("/" + _norm(r["path"]))]
    if not hits:
        raise LookupError("清冊找不到 %s 的列" % base)
    if len(hits) > 1:
        raise LookupError("清冊有多筆 %s，無法判定" % base)
    return hits[0]


def update_inventory(inv_path, glb_path):
    """把 glb 的三角面數與大小寫回清冊列（triangles、size_kb），只改該列，不動總計。

    保留原檔縮排、換行符號與鍵順序。回傳 (更新前, 更新後)。
    """
    if not inv_path.lower().endswith(".json"):
        raise ValueError("清冊目前只支援 JSON：%s" % inv_path)
    with open(inv_path, "rb") as f:
        raw = f.read().decode("utf-8")
    data = json.loads(raw)
    row = find_row(data, glb_path)
    old = {k: row.get(k) for k in ("triangles", "size_kb")}
    row["triangles"] = count_tris(read_meta(glb_path))
    row["size_kb"] = round(os.path.getsize(glb_path) / 1024)
    nl = "\r\n" if "\r\n" in raw else "\n"
    lines = raw.splitlines()
    indent = 2
    if len(lines) > 1:
        indent = len(lines[1]) - len(lines[1].lstrip(" ")) or 2
    text = json.dumps(data, ensure_ascii=False, indent=indent).replace("\n", nl)
    if raw.endswith(("\n", "\r\n")):
        text += nl
    with open(inv_path, "wb") as f:
        f.write(text.encode("utf-8"))
    return old, {"triangles": row["triangles"], "size_kb": row["size_kb"]}
