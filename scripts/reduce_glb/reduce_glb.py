"""共用模型減面工具（在 Blender 背景模式執行）。

用法：
  blender -b --factory-startup -P scripts/reduce_glb/reduce_glb.py -- IN.glb
      [--out OUT.glb | --low] (--ratio 0.5 | --tris 20000)
      [--max-texture 1024] [--symmetry X|Y|Z] [--no-seam-lock]
      [--recompress meshopt|draco] [--compare 對照.png] [--inventory 清冊.json]

最後一行輸出 JSON 摘要（前綴 REDUCE_GLB_SUMMARY=）。
"""
import argparse
import json
import os
import sys

import tempfile

import bpy
import bmesh

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import glbtools  # noqa: E402


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser(prog="reduce_glb.py")
    p.add_argument("input")
    g = p.add_mutually_exclusive_group()
    g.add_argument("--out")
    g.add_argument("--low", action="store_true", help="輸出為同目錄的 <名稱>_low.glb")
    t = p.add_mutually_exclusive_group(required=True)
    t.add_argument("--ratio", type=float, help="保留比例 0~1")
    t.add_argument("--tris", type=int, help="整檔目標三角面數")
    p.add_argument("--max-texture", type=int, default=0, help="貼圖最長邊上限；0 表示不動貼圖")
    p.add_argument("--symmetry", choices=["X", "Y", "Z"], default=None)
    p.add_argument("--no-seam-lock", action="store_true", help="不鎖 UV 接縫頂點")
    p.add_argument("--recompress", choices=["meshopt", "draco"], help="輸出後用 gltf-transform 再壓縮；找不到工具則略過")
    p.add_argument("--compare", help="輸出前後三視圖對照 PNG")
    p.add_argument("--inventory", help="更新此 JSON 清冊中對應列的 triangles 與 size_kb")
    a = p.parse_args(argv)
    if a.ratio is not None and not (0 < a.ratio <= 1):
        p.error("--ratio 必須介於 0 與 1")
    if a.tris is not None and a.tris <= 0:
        p.error("--tris 必須大於 0")
    if a.max_texture < 0:
        p.error("--max-texture 不可為負數")
    if not a.out:
        base, _ = os.path.splitext(a.input)
        a.out = base + "_low.glb" if a.low else base + "_reduced.glb"
    return a


def prepare_input(path, tmpdir):
    """有 meshopt／draco 壓縮時先用 gltf-transform 解開。回傳 (給 Blender 讀的路徑, 原壓縮)。"""
    try:
        used = glbtools.compression(glbtools.read_meta(path))
    except ValueError as e:
        sys.exit(str(e))
    if not used:
        return path, used
    dst = os.path.join(tmpdir, "decoded.glb")
    try:
        glbtools.decompress(path, dst)
    except (FileNotFoundError, RuntimeError) as e:
        if set(used) <= glbtools.DRACO:
            return path, used  # Blender 可直接讀 Draco
        sys.exit("輸入使用 %s，需先解壓：%s" % (", ".join(used), e))
    return dst, used


def tri_count(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def textures():
    out = []
    for img in sorted(bpy.data.images, key=lambda i: i.name):
        if img.source == "FILE" or img.packed_file:
            out.append({"name": img.name, "size": list(img.size)})
    return out


def weld(obj, dist=1e-6):
    """glTF 匯入時頂點會在 UV／法線接縫處拆開；先依位置焊回，UV 仍逐角保存。"""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    n = len(bm.verts)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    merged = n - len(bm.verts)
    bm.to_mesh(obj.data)
    bm.free()
    return merged


def lock_seams(obj):
    """把 UV 島邊界上的頂點放進群組，減面時反向排除。"""
    me = obj.data
    if not me.uv_layers:
        return None
    bm = bmesh.new()
    bm.from_mesh(me)
    uv = bm.loops.layers.uv.active
    seam = set()
    for e in bm.edges:
        if len(e.link_faces) != 2:
            seam.update(v.index for v in e.verts)
            continue
        uvs = []
        for f in e.link_faces:
            for l in f.loops:
                if l.edge == e:
                    a, b = l[uv].uv.copy(), l.link_loop_next[uv].uv.copy()
                    v0 = l.vert.index
                    uvs.append({v0: a, l.link_loop_next.vert.index: b})
        if any((uvs[0][k] - uvs[1][k]).length > 1e-5 for k in uvs[0]):
            seam.update(v.index for v in e.verts)
    bm.free()
    if not seam:
        return None
    vg = obj.vertex_groups.new(name="__reduce_seam_lock")
    vg.add(sorted(seam), 1.0, "REPLACE")
    return vg


def main():
    a = parse_args()
    tmp = tempfile.TemporaryDirectory()
    src, used = prepare_input(a.input, tmp.name)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)

    meshes = sorted((o for o in bpy.data.objects if o.type == "MESH"), key=lambda o: o.name)
    before = {o.name: tri_count(o) for o in meshes}
    total = sum(before.values()) or 1
    ratio = a.ratio if a.ratio is not None else min(1.0, a.tris / total)
    tex_before = textures()

    # 共用同一份網格的物件只減面一次，避免匯出時拆成多份
    groups = {}
    for o in meshes:
        groups.setdefault(o.data.name, []).append(o)

    skipped = []
    for key in sorted(groups):
        if ratio >= 1.0:
            break
        users = groups[key]
        o = users[0]
        if o.data.shape_keys:
            skipped.extend({"mesh": u.name, "reason": "有形態鍵，未減面"} for u in users)
            continue
        bpy.context.view_layer.objects.active = o
        weld(o)
        vg = None if a.no_seam_lock else lock_seams(o)
        m = o.modifiers.new("__reduce", "DECIMATE")
        m.decimate_type = "COLLAPSE"
        m.ratio = ratio
        m.use_collapse_triangulate = False
        if a.symmetry:
            m.use_symmetry = True
            m.symmetry_axis = a.symmetry
        if vg:
            m.vertex_group = "__reduce_seam_lock"
            m.invert_vertex_group = True
        with bpy.context.temp_override(object=o, active_object=o):
            bpy.ops.object.modifier_move_to_index(modifier=m.name, index=0)
        if o.data.users > 1:
            # 多使用者網格不能直接套用修改器：只留減面修改器求值，再換給所有使用者
            others = [x for x in o.modifiers if x != m]
            shown = [x.show_viewport for x in others]
            for x in others:
                x.show_viewport = False
            dg = bpy.context.evaluated_depsgraph_get()
            reduced = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
            for x, v in zip(others, shown):
                x.show_viewport = v
            o.modifiers.remove(m)
            old_data = o.data
            for u in users:
                u.data = reduced
            if old_data.users == 0:
                bpy.data.meshes.remove(old_data)
        else:
            with bpy.context.temp_override(object=o, active_object=o):
                bpy.ops.object.modifier_apply(modifier=m.name)
        if vg:
            o.vertex_groups.remove(o.vertex_groups["__reduce_seam_lock"])

    if a.max_texture > 0:
        for img in bpy.data.images:
            w, h = img.size
            if max(w, h) > a.max_texture:
                s = a.max_texture / max(w, h)
                img.scale(max(1, round(w * s)), max(1, round(h * s)))

    after = {o.name: tri_count(o) for o in meshes}
    animations = sorted(x.name for x in bpy.data.actions)
    tex_after = textures()
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=a.out, export_format="GLB", export_image_format="AUTO",
        export_animations=True, export_skins=True, export_morph=True,
        export_apply=False, export_yup=True, export_extras=True,
        export_draco_mesh_compression_enable=False,
    )
    if a.compare:  # 先畫對照圖：重壓後 Blender 讀不了
        import compare_views
        compare_views.render(src, a.out, a.compare, sum(before.values()), sum(after.values()))
    recompressed = None
    if a.recompress:
        try:
            recompressed = a.recompress if glbtools.recompress(a.out, a.recompress) else "skipped: 找不到 gltf-transform"
        except RuntimeError as e:
            recompressed = "failed: %s" % e
    inventory = None
    if a.inventory:
        try:
            old, new = glbtools.update_inventory(a.inventory, a.out)
            inventory = {"file": a.inventory, "before": old, "after": new}
        except (LookupError, ValueError) as e:
            sys.exit("清冊未更新：%s" % e)
    summary = {
        "input": a.input, "output": a.out, "ratio": round(ratio, 6),
        "tris_before": sum(before.values()), "tris_after": sum(after.values()),
        "per_mesh": {k: [before[k], after[k]] for k in before},
        "skipped": skipped,
        "textures_before": tex_before, "textures_after": tex_after,
        "bytes_before": os.path.getsize(a.input), "bytes_after": os.path.getsize(a.out),
        "animations": animations,
        "input_compression": used, "recompress": recompressed,
        "compare": a.compare, "inventory": inventory,
    }
    tmp.cleanup()
    print("REDUCE_GLB_SUMMARY=" + json.dumps(summary, ensure_ascii=False, sort_keys=True))


main()
