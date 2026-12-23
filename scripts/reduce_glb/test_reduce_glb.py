"""reduce_glb 測試：找不到 Blender 就略過。執行：python scripts/reduce_glb/test_reduce_glb.py"""
import hashlib
import json
import os
import struct
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from batch import find_blender, run_one  # noqa: E402
import glbtools  # noqa: E402


def make_glb(path, meta):
    js = json.dumps(meta).encode()
    js += b" " * (-len(js) % 4)
    with open(path, "wb") as f:
        f.write(b"glTF" + struct.pack("<II", 2, 12 + 8 + len(js)) + struct.pack("<I", len(js)) + b"JSON" + js)


def test_glbtools():
    with tempfile.TemporaryDirectory() as d:
        g = os.path.join(d, "models", "foe.glb")
        os.makedirs(os.path.dirname(g))
        meta = {"extensionsUsed": ["EXT_meshopt_compression", "EXT_texture_webp"],
                "accessors": [{"count": 30}, {"count": 9}],
                "meshes": [{"primitives": [{"indices": 0, "attributes": {"POSITION": 1}},
                                           {"attributes": {"POSITION": 1}},
                                           {"mode": 1, "attributes": {"POSITION": 1}}]}]}
        make_glb(g, meta)
        m = glbtools.read_meta(g)
        assert glbtools.compression(m) == ["EXT_meshopt_compression"]
        assert glbtools.compression({"extensionsUsed": ["KHR_draco_mesh_compression"]}) == ["KHR_draco_mesh_compression"]
        assert glbtools.count_tris(m) == 13
        bad = os.path.join(d, "bad.glb")
        open(bad, "wb").write(b"nope" * 8)
        try:
            glbtools.read_meta(bad)
            raise AssertionError("非 glb 應報錯")
        except ValueError:
            pass
        # 清冊：只改對應列，保留 CRLF、縮排、鍵順序與總計
        inv = os.path.join(d, "manifest.json")
        data = {"summary": {"total_glb_mb": 9.9},
                "models": [{"id": "foe", "path": "models/foe.glb", "size_kb": 1, "triangles": 999, "z": 1},
                           {"id": "other", "path": "other/foe.glb", "size_kb": 5, "triangles": 5}]}
        open(inv, "wb").write((json.dumps(data, indent=2).replace("\n", "\r\n") + "\r\n").encode())
        old, new = glbtools.update_inventory(inv, g)
        assert old == {"triangles": 999, "size_kb": 1} and new["triangles"] == 13, (old, new)
        raw = open(inv, "rb").read().decode()
        assert raw.endswith("}\r\n") and "\n" not in raw.replace("\r\n", ""), "換行應維持 CRLF"
        after = json.loads(raw)
        assert list(after["models"][0]) == ["id", "path", "size_kb", "triangles", "z"]
        assert after["models"][1]["triangles"] == 5 and after["summary"] == data["summary"]
        assert raw.splitlines()[1].startswith('  "summary"')
        for case, err in ((os.path.join(d, "none.glb"), LookupError), (inv[:-5] + ".yaml", ValueError)):
            if case.endswith(".glb"):
                make_glb(case, meta)
                target = (inv, case)
            else:
                open(case, "w").write("x: 1")
                target = (case, g)
            try:
                glbtools.update_inventory(*target)
                raise AssertionError("應報錯：%s" % case)
            except err:
                pass
        # 找不到工具時重壓縮略過
        real = glbtools.gltf_transform_cmd
        glbtools.gltf_transform_cmd = lambda: None
        try:
            assert glbtools.recompress(g, "meshopt") is False
            try:
                glbtools.decompress(g, g + ".out")
                raise AssertionError("沒有工具應報錯")
            except FileNotFoundError:
                pass
        finally:
            glbtools.gltf_transform_cmd = real

MAKE = r'''
import bpy, sys
out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24)
o = bpy.context.object; o.name = "Ball"
img = bpy.data.images.new("Checker", 64, 32); img.generated_type = "UV_GRID"
img.filepath_raw = out + ".png"; img.file_format = "PNG"; img.save()
mat = bpy.data.materials.new("BallMat"); mat.use_nodes = True
tex = mat.node_tree.nodes.new("ShaderNodeTexImage"); tex.image = img
mat.node_tree.links.new(tex.outputs[0], mat.node_tree.nodes["Principled BSDF"].inputs[0])
o.data.materials.append(mat)
bpy.ops.object.armature_add(); arm = bpy.context.object; arm.name = "Rig"
o.parent = arm
mod = o.modifiers.new("Armature", "ARMATURE"); mod.object = arm
vg = o.vertex_groups.new(name="Bone"); vg.add(list(range(len(o.data.vertices))), 1.0, "REPLACE")
arm.animation_data_create(); act = bpy.data.actions.new("Spin"); arm.animation_data.action = act
pb = arm.pose.bones["Bone"]; pb.rotation_mode = "XYZ"
pb.rotation_euler = (0, 0, 0); pb.keyframe_insert("rotation_euler", frame=1)
pb.rotation_euler = (0, 0, 1.5); pb.keyframe_insert("rotation_euler", frame=20)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB")
'''

SHARED = r'''
import bpy, sys
out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24)
a = bpy.context.object; a.name = "A"
b = a.copy(); b.name = "B"; b.location.x = 3
bpy.context.collection.objects.link(b)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB")
'''


def test_batch_checks_returncode():
    import batch
    import types
    real = batch.subprocess.run
    fake = types.SimpleNamespace(returncode=3, stdout=batch.TAG + '{"ok": 1}\n', stderr="boom")
    batch.subprocess.run = lambda *a, **k: fake
    try:
        r = batch.run_one("blender", "x.glb", "y.glb", [])
    finally:
        batch.subprocess.run = real
    assert "error" in r and r["returncode"] == 3, r


def read_glb(path):
    with open(path, "rb") as f:
        data = f.read()
    n = struct.unpack_from("<I", data, 12)[0]
    meta = json.loads(data[20:20 + n])
    tris = 0
    for m in meta["meshes"]:
        for p in m["primitives"]:
            tris += meta["accessors"][p["indices"]]["count"] // 3
    return meta, tris, data


def image_hashes(meta, data):
    n = struct.unpack_from("<I", data, 12)[0]
    binstart = 20 + n + 8
    out = []
    for im in meta.get("images", []):
        bv = meta["bufferViews"][im["bufferView"]]
        s = binstart + bv.get("byteOffset", 0)
        out.append(hashlib.sha256(data[s:s + bv["byteLength"]]).hexdigest())
    return out


def main():
    test_batch_checks_returncode()
    test_glbtools()
    print("PASS 非 Blender 測試")
    blender = find_blender(os.environ.get("BLENDER"))
    if not blender:
        print("SKIP: 找不到 Blender（設定 BLENDER 環境變數）")
        return
    with tempfile.TemporaryDirectory() as d:
        src = os.path.join(d, "ball.glb")
        mk = os.path.join(d, "make.py")
        open(mk, "w", encoding="utf-8").write(MAKE)
        subprocess.run([blender, "-b", "--factory-startup", "-P", mk, "--", src], check=True, capture_output=True)
        m0, t0, d0 = read_glb(src)
        a = run_one(blender, src, os.path.join(d, "a_low.glb"), ["--ratio", "0.3"])
        b = run_one(blender, src, os.path.join(d, "b_low.glb"), ["--ratio", "0.3"])
        assert "error" not in a, a
        m1, t1, d1 = read_glb(a["output"])
        _, t2, d2 = read_glb(b["output"])
        assert t1 < t0 * 0.5, (t0, t1)
        assert a["tris_after"] == b["tris_after"] and t1 == t2, "三角面數應可重現"
        assert [x["name"] for x in m1["animations"]] == [x["name"] for x in m0["animations"]], "動畫遺失"
        assert m1.get("skins"), "骨架權重遺失"
        assert [x["name"] for x in m1["materials"]] == ["BallMat"], m1["materials"]
        assert image_hashes(m1, d1) == image_hashes(m0, d0), "預設不應改動貼圖位元組"
        same = d1 == d2
        c = run_one(blender, src, os.path.join(d, "c.glb"), ["--tris", "500", "--max-texture", "16"])
        assert c["tris_after"] <= 700, c["tris_after"]
        assert max(c["textures_after"][0]["size"]) == 16, c["textures_after"]
        for bad in (["--tris", "0"], ["--tris", "-5"], ["--ratio", "0.5", "--max-texture", "-1"]):
            r = run_one(blender, src, os.path.join(d, "bad.glb"), bad)
            assert "error" in r and r["returncode"] != 0, (bad, r)
        sh = os.path.join(d, "shared.glb")
        open(mk, "w", encoding="utf-8").write(SHARED)
        subprocess.run([blender, "-b", "--factory-startup", "-P", mk, "--", sh], check=True, capture_output=True)
        ms, ts, _ = read_glb(sh)
        assert len(ms["meshes"]) == 1 and len(ms["nodes"]) == 2, ms["meshes"]
        s2 = run_one(blender, sh, os.path.join(d, "shared_low.glb"), ["--ratio", "0.3"])
        assert "error" not in s2, s2
        ms2, ts2, _ = read_glb(s2["output"])
        assert len(ms2["meshes"]) == 1, "共用網格不應被拆開：%d" % len(ms2["meshes"])
        assert ts2 < ts * 0.5, (ts, ts2)
        # 對照圖與清冊
        inv = os.path.join(d, "inv.json")
        json.dump({"models": [{"id": "ball", "path": "x/cmp_low.glb", "triangles": 1, "size_kb": 1}]}, open(inv, "w"), indent=2)
        png = os.path.join(d, "cmp.png")
        e = run_one(blender, src, os.path.join(d, "cmp_low.glb"), ["--ratio", "0.3", "--compare", png, "--inventory", inv])
        assert "error" not in e, e
        with open(png, "rb") as f:
            head = f.read(24)
        assert head[:8] == b"\x89PNG\r\n\x1a\n", "對照圖不是 PNG"
        w, h = struct.unpack(">II", head[16:24])
        assert (w, h) == (384 * 3, 384 * 2), (w, h)
        row = json.load(open(inv))["models"][0]
        assert row["triangles"] == glbtools.count_tris(glbtools.read_meta(e["output"])) and row["size_kb"] == round(e["bytes_after"] / 1024), (row, e["tris_after"], e["bytes_after"])
        # meshopt 輸入：有 gltf-transform 才測
        tool = glbtools.gltf_transform_cmd()
        if tool and not os.environ.get("REDUCE_GLB_SKIP_NPX"):
            mo = os.path.join(d, "mo.glb")
            subprocess.run([*tool, "meshopt", src, mo], check=True, capture_output=True)
            assert glbtools.compression(glbtools.read_meta(mo)), "應為 meshopt 壓縮"
            f = run_one(blender, mo, os.path.join(d, "mo_low.glb"), ["--ratio", "0.3", "--recompress", "meshopt"])
            assert "error" not in f, f
            assert f["input_compression"] == ["EXT_meshopt_compression"] and f["recompress"] == "meshopt", f
            assert glbtools.compression(glbtools.read_meta(f["output"])) == ["EXT_meshopt_compression"]
            assert f["tris_after"] < f["tris_before"] * 0.5, f
            print("PASS meshopt 解壓與重壓")
        else:
            print("SKIP: 找不到 gltf-transform／npx，略過 meshopt 測試")
        print("PASS tris %d -> %d, bytes identical across runs: %s" % (t0, t1, same))


if __name__ == "__main__":
    main()
