"""M11: reduce the shared town gate guard to under 50k triangles without changing its look.

Run with:
  blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_gateguard_lod.py

Source is the 221,450-triangle model from git (SOURCE_REV), so re-running never decimates twice.
Steps: meshopt-decode with scripts/floor_024_glb_tool.mjs (Blender 4.5 cannot read
EXT_meshopt_compression) -> import -> collapse-decimate with UV seams kept -> export ->
put the original WebP bytes back so textures are not re-encoded -> meshopt-compress
(npx @gltf-transform/cli@4.5.1) -> render before/after sheets.
"""
import os as _os, tempfile as _tempfile
from pathlib import Path as _Path
# Scratch/concept dir outside the repo; override with F024_WORK_DIR.
WORK_DIR = _Path(_os.environ.get("F024_WORK_DIR") or _Path(_tempfile.gettempdir()) / "floor-024-work")
from pathlib import Path
import shutil
import subprocess
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector


if not bpy.app.background:
    raise RuntimeError("Use a separate background Blender process")

SOURCE_REV = "ea7b837f"
TARGET_TRIANGLES = 46000
SEAM_FACTOR = float(next((a.split("=")[1] for a in sys.argv if a.startswith("seam=")), 4))
root = Path(__file__).resolve().parents[1]
rel = "docs/shared/models/npcs/npc_town_gate_guard.glb"
out = root / rel
work = WORK_DIR / "gateguard-lod"
work.mkdir(parents=True, exist_ok=True)
tool = root / "scripts/floor_024_glb_tool.mjs"
original = work / "original.glb"
unpacked = work / "original_unpacked.glb"


def run(*cmd, **kw):
    print("$", " ".join(map(str, cmd)))
    return subprocess.run(list(map(str, cmd)), check=True, cwd=root, **kw)


original.write_bytes(run("git", "show", f"{SOURCE_REV}:{rel}", capture_output=True).stdout)
run("node", tool, "unpack", original, unpacked)


def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path), merge_vertices=True)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    assert len(meshes) == 1, meshes
    return meshes[0]


def triangles(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)


# ---- decimate --------------------------------------------------------------
guard = load(unpacked)
before = triangles(guard)
bpy.context.view_layer.objects.active = guard
guard.select_set(True)
# The glTF is split into ~113k loose edges at every UV/normal seam. Decimating that leaves cracks,
# so weld it back into one closed surface; UVs stay per corner, seams become real UV seams.
bm = bmesh.new()
bm.from_mesh(guard.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
uv = bm.loops.layers.uv.active
seam = set()
for e in bm.edges:
    if len(e.link_loops) != 2:
        seam.update(v.index for v in e.verts)
        continue
    l1, l2 = e.link_loops
    if (l1[uv].uv - l2.link_loop_next[uv].uv).length > 1e-5 or (l1.link_loop_next[uv].uv - l2[uv].uv).length > 1e-5:
        seam.update(v.index for v in e.verts)
bm.verts.index_update()
bm.to_mesh(guard.data)
bm.free()
# Decimate weight 1 = free to collapse; seam vertices get 0 so the texture does not slide across seams.
group = guard.vertex_groups.new(name="free")
group.add([v.index for v in guard.data.vertices if v.index not in seam], 1.0, "REPLACE")
group.add(list(seam), 0.0, "REPLACE")
print(f"welded to {len(guard.data.vertices)} vertices, {len(seam)} on UV seams")
mod = guard.modifiers.new("lod", "DECIMATE")
mod.decimate_type = "COLLAPSE"
mod.use_collapse_triangulate = True
mod.vertex_group = group.name
mod.vertex_group_factor = SEAM_FACTOR
mod.ratio = TARGET_TRIANGLES / before
bpy.ops.object.modifier_apply(modifier=mod.name)
after = triangles(guard)
assert after < 50000, after
# Imported custom normals do not survive the collapse; the source is a fully smooth scan-style mesh.
if guard.data.has_custom_normals:
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
bpy.ops.object.shade_smooth()
print(f"triangles {before} -> {after}")

raw = work / "decimated_blender.glb"
bpy.ops.export_scene.gltf(
    filepath=str(raw), export_format="GLB", use_selection=False,
    export_image_format="WEBP", export_materials="EXPORT", export_texcoords=True,
    export_normals=True, export_tangents=False, export_animations=False,
    export_draco_mesh_compression_enable=False)
run("node", tool, "textures", original, raw)
# Shared models all ship with EXT_meshopt_compression + KHR_mesh_quantization; the source was made by
# the same glTF-Transform version at level "medium" (no filters), so match it.
npx = shutil.which("npx") or "npx"
run(npx, "-y", "@gltf-transform/cli@4.5.1", "meshopt", raw, out, "--level", "medium")
run("node", tool, "stats", original)
run("node", tool, "stats", out)


# ---- before / after renders ------------------------------------------------
def stage(obj):
    scene = bpy.context.scene
    try:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    except TypeError:
        scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y = 560, 840
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (.32, .34, .38, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0
    scene.world = world
    for name, rot, energy in [("key", (50, 0, 35), 3.2), ("fill", (60, 0, -120), 1.2), ("rim", (70, 0, 180), 1.6)]:
        light = bpy.data.objects.new(name, bpy.data.lights.new(name, "SUN"))
        light.data.energy = energy
        light.rotation_euler = [v * np.pi / 180 for v in rot]
        scene.collection.objects.link(light)
    corners = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    lo = Vector([min(c[i] for c in corners) for i in range(3)])
    hi = Vector([max(c[i] for c in corners) for i in range(3)])
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = (hi.z - lo.z) * 1.08
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam, (lo + hi) / 2, hi.z - lo.z


def shoot(path, tag):
    obj = load(path)
    cam, center, size = stage(obj)
    # glTF +Z forward is Blender -Y; the guard faces -Y after import.
    shots = []
    head = center + Vector((0, 0, size * .33))
    views = [("front", Vector((0, -1, 0)), center, 1.08), ("side", Vector((1, 0, 0)), center, 1.08),
             ("back", Vector((0, 1, 0)), center, 1.08),
             # Close-ups of head and shoulders, where texture sliding would show first.
             ("front_close", Vector((0, -1, 0)), head, .42), ("side_close", Vector((1, 0, 0)), head, .42),
             ("back_close", Vector((0, 1, 0)), head, .42)]
    for view, direction, target, zoom in views:
        cam.data.ortho_scale = size * zoom
        cam.location = target + direction * size * 3
        cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
        file = work / f"{tag}_{view}.png"
        bpy.context.scene.render.filepath = str(file)
        bpy.ops.render.render(write_still=True)
        shots.append(file)
    return shots


def sheet(rows, path):
    images = [[bpy.data.images.load(str(f), check_existing=False) for f in row] for row in rows]
    w, h = images[0][0].size
    canvas = np.zeros((h * len(rows), w * 3, 4), dtype=np.float32)
    for r, row in enumerate(images):
        for c, img in enumerate(row):
            px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
            # Blender image rows start at the bottom: row 0 (before) goes on top.
            y0 = (len(rows) - 1 - r) * h
            canvas[y0:y0 + h, c * w:(c + 1) * w] = px
    out_img = bpy.data.images.new("sheet", w * 3, h * len(rows), alpha=True)
    out_img.pixels = canvas.ravel()
    out_img.filepath_raw = str(path)
    out_img.file_format = "PNG"
    out_img.save()


before_shots = shoot(unpacked, "before")
final_unpacked = work / "final_unpacked.glb"
run("node", tool, "unpack", out, final_unpacked)
after_shots = shoot(final_unpacked, "after")
sheet([before_shots[:3], after_shots[:3]], work / "compare.png")
sheet([before_shots[3:], after_shots[3:]], work / "compare_closeup.png")
print("sheets (top: before, bottom: after; front / side / back):", work / "compare.png", work / "compare_closeup.png")
