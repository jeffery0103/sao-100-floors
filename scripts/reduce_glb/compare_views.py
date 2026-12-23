"""減面前後三視圖對照圖（在 Blender 內呼叫）。

上排為減面前、下排為減面後，左到右為正面（Front）、側面（Side）、俯視（Top）。每格標示三角面數。
"""
import os

import bpy
import numpy as np
from mathutils import Vector

TILE = 384
VIEWS = (("Front", (0.0, -1.0, 0.0)), ("Side", (1.0, 0.0, 0.0)), ("Top", (0.0, 0.0, 1.0)))
# Blender 內建字型沒有中文字，標籤用英文


def _load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    if not pts:
        return Vector((0, 0, 0)), 1.0
    lo = Vector(tuple(min(p[i] for p in pts) for i in range(3)))
    hi = Vector(tuple(max(p[i] for p in pts) for i in range(3)))
    return (lo + hi) / 2, max((hi - lo).length, 1e-3)


def _setup(scene):
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x = scene.render.resolution_y = TILE
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    if scene.world is None:
        scene.world = bpy.data.worlds.new("World")
    scene.world.color = (0.82, 0.84, 0.88)


def _label(text, size):
    curve = bpy.data.curves.new("label", "FONT")
    curve.body = text
    curve.size = size
    curve.align_x = "LEFT"
    obj = bpy.data.objects.new("label", curve)
    mat = bpy.data.materials.new("label")
    mat.diffuse_color = (0.05, 0.05, 0.08, 1.0)
    curve.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _render_row(path, title, tris, tmpdir):
    center, extent = _load(path)
    scene = bpy.context.scene
    _setup(scene)
    cam_data = bpy.data.cameras.new("cmp")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = extent * 1.1
    cam_data.clip_end = extent * 10
    cam = bpy.data.objects.new("cmp", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    half = cam_data.ortho_scale / 2
    label = _label("", cam_data.ortho_scale * 0.06)
    label.parent = cam
    label.location = (-half * 0.95, half * 0.85, -extent * 0.2)
    tiles = []
    for i, (name, d) in enumerate(VIEWS):
        d = Vector(d)
        cam.location = center + d * extent * 2
        if abs(d.z) >= 0.9:
            cam.rotation_euler = (0.0, 0.0, 0.0)
        else:
            cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
        label.data.body = "%s %s  %d tris" % (title, name, tris)
        out = os.path.join(tmpdir, "%s_%d.png" % (title, i))
        scene.render.filepath = out
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(out)
        px = np.array(img.pixels[:], dtype=np.float32).reshape(TILE, TILE, 4)
        bpy.data.images.remove(img)
        tiles.append(px)
    return np.concatenate(tiles, axis=1)


def render(before_path, after_path, out_png, tris_before, tris_after):
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        top = _render_row(before_path, "Before", tris_before, tmp)
        bottom = _render_row(after_path, "After", tris_after, tmp)
    # Blender 影像原點在左下，所以「後」放在陣列前段
    grid = np.concatenate([bottom, top], axis=0)
    h, w = grid.shape[:2]
    img = bpy.data.images.new("compare", w, h, alpha=True)
    img.pixels.foreach_set(grid.ravel())
    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)
    img.filepath_raw = out_png
    img.file_format = "PNG"
    img.save()
    return out_png

