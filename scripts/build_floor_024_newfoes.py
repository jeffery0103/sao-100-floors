"""Four new field foes of floor 24, after $F024_WORK_DIR/concept/new-foes: mist heron, moss snail, reed moth, gold perch.

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_newfoes.py [-- heron snail moth perch] [-- nopreview]

Shapes are written in glTF axes (X to the creature's left, Y up, +Z forward, metres) and turned into Blender axes on the way in.
Every foe gets one skinned mesh on one skeleton, clips as glTF actions (lower case, like the other foes), and a `_low` file on the
same skeleton without clips. All colour comes from one small shared 256 px picture of cel-shaded swatches plus three painted charts
(moth fore and hind wing, perch sail), so every file carries the same few kilobytes of texture.
"""
import os as _os, tempfile as _tempfile
from pathlib import Path as _Path
# Scratch/concept dir outside the repo; override with F024_WORK_DIR.
WORK_DIR = _Path(_os.environ.get("F024_WORK_DIR") or _Path(_tempfile.gettempdir()) / "floor-024-work")
import math
import sys
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Quaternion, Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = ROOT / "docs/demos/floor-024"
WORK = WORK_DIR / "new-foes-models"
CONCEPT = WORK_DIR / "concept/new-foes"
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
TAU = 2 * math.pi
DETAIL = 1  # 2 for the near file: twice the rows and twice the points a ring

# glTF -> Blender: (x, y, z) -> (x, -z, y)
P = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))


def B(v):
    return Vector((v[0], -v[2], v[1]))


def unit(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-9)


# ---------- shared picture ----------
CELL, SIZE, COLS = 32, 512, 16
PALETTE = dict(
    h_white=(240, 238, 230), h_grey=(160, 174, 198), h_blue=(98, 114, 146), h_leg=(72, 74, 82), h_beak=(226, 178, 62), h_eye=(232, 142, 34), h_dark=(36, 36, 44), h_crest=(126, 136, 158),
    s_rock=(112, 106, 78), s_rockdark=(76, 72, 54), s_groove=(48, 45, 34), s_moss=(146, 178, 52), s_mossdark=(96, 126, 42), s_fern=(150, 198, 72), s_foot=(184, 142, 102), s_footspot=(150, 112, 80),
    s_pink=(242, 152, 140), s_pinkrib=(214, 112, 112), s_eye=(40, 28, 18), s_stalk=(192, 152, 112),
    m_fur=(216, 200, 170), m_glow=(205, 255, 70), m_dark=(30, 26, 22), m_ant=(150, 116, 80),
    p_gold=(214, 186, 58), p_gold2=(236, 214, 102), p_cream=(240, 230, 196), p_stripe=(92, 98, 34), p_gill=(156, 132, 40), p_eye=(236, 142, 30), p_pupil=(24, 20, 14), p_fin=(240, 188, 70),
    s_eyewhite=(236, 226, 206),
)
NAMES = list(PALETTE)
# x, y (from the bottom), w, h
CHARTS = dict(feather=(0, 96, 256, 128), perch_body=(256, 96, 256, 128), sail=(0, 224, 256, 128), stone=(256, 224, 128, 128), fern=(384, 224, 128, 128),
              moth_fore=(0, 352, 128, 128), moth_hind=(128, 352, 128, 128), rib=(256, 352, 128, 64), foot=(256, 416, 128, 64), comb=(384, 352, 64, 128))


def col(*c):
    return np.array(c, float) / 255


def blend(a, b, k):
    return a + (b - a) * np.clip(k, 0, 1)[..., None]


def vnoise(u, v, freq, seed):
    g = np.random.default_rng(seed).random((freq + 1, freq + 1))
    g[-1], g[:, -1] = g[0], g[:, 0]
    x, y = u * freq, v * freq
    i, j = np.clip(x.astype(int), 0, freq - 1), np.clip(y.astype(int), 0, freq - 1)
    fx, fy = x - i, y - j
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    return (g[i, j] * (1 - fx) + g[i + 1, j] * fx) * (1 - fy) + (g[i, j + 1] * (1 - fx) + g[i + 1, j + 1] * fx) * fy


def seg_dist(u, v, a, b):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    t = np.clip(((u - a[0]) * d[0] + (v - a[1]) * d[1]) / (d @ d), 0, 1)
    return np.hypot(u - a[0] - d[0] * t, v - a[1] - d[1] * t)


def grid(w, h):
    yy, xx = np.mgrid[0:h, 0:w]
    return (xx + .5) / w, (yy + .5) / h


def paint_feather(u, v):
    """u across the feather, v from its root to its tip."""
    c = blend(col(242, 240, 233), col(168, 182, 206), (v - .42) / .25)
    c = blend(c, col(92, 108, 142), (v - .7) / .18)
    c = c * (1 - .06 * (np.sin(v * 70 + np.abs(u - .5) * 30) > .6))[..., None]
    c = blend(c, c * .7, (np.abs(u - .5) < .03) * (v < .95) * .6)
    return blend(c, c * .62, (np.abs(u - .5) - .44) / .05)


def paint_perch(u, v):
    """u from the snout to the tail root, v from the belly line (0) to the back (1)."""
    c = blend(col(240, 230, 196), col(212, 184, 56), (v - .3) / .08)
    c = blend(c, col(240, 216, 104), 1 - np.abs(v - .62) / .08)
    c = blend(c, col(140, 128, 40), (v - .86) / .1)
    wob = u + .006 * np.sin(v * 5)
    stripe = np.zeros_like(u)
    for k in range(7):
        stripe = np.maximum(stripe, 1 - np.abs(wob - (.31 + .088 * k)) / (.026 - .008 * (k > 4)))
    stripe = np.clip(stripe * 2.2, 0, 1) * np.clip((v - .36) / .14, 0, 1)
    c = blend(c, col(86, 92, 30), stripe * .9)
    x, y = u * 70, v * 22
    y = y + .5 * (np.floor(x) % 2)
    arc = np.abs(np.hypot(x % 1 - .1, (y % 1 - .5) * 1.2) - .55) < .07
    c = blend(c, c * .82, arc * (u > .22) * .8)
    gill = np.abs(np.hypot((u - .12) * 3, (v - .45) * 1.2) - .32) < .02
    c = blend(c, col(150, 120, 36), gill * 1.0)
    return c


def paint_sail(u, v):
    c = blend(col(234, 206, 86), col(238, 118, 36), (v - .45) / .4)
    c = blend(c, col(214, 70, 28), (v - .9) / .1)
    ray = np.abs(((u - v * .04) * 14) % 1 - .5) < .07
    return blend(c, c * .6, ray * .9)


def paint_stone(u, v):
    """Two by two plates a tile, grooves on the quarter lines (the shell geometry dips there too)."""
    c = col(112, 106, 78) * (.82 + .3 * vnoise(u, v, 6, 3))[..., None]
    c = blend(c, col(82, 76, 56), vnoise(u, v, 2, 9) - .3)
    for k in (0, .5, 1):
        c = blend(c, col(44, 41, 31), 1 - np.abs(u - k) / .035)
        c = blend(c, col(44, 41, 31), 1 - np.abs(v - k) / .035)
    crack = np.abs(vnoise(u, v, 5, 4) - .5) < .018
    c = blend(c, col(52, 48, 36), crack * 1.0)
    moss = vnoise(u, v, 4, 5) + .25 * vnoise(u, v, 14, 6)
    c = blend(c, blend(col(140, 176, 48), col(96, 128, 40), vnoise(u, v, 12, 7)), (moss - .72) / .06)
    return c


def paint_fern(u, v):
    """A frond on a clear card: rachis up the middle, leaflets on both sides."""
    a = np.zeros_like(u)
    x = u - .5 - .06 * np.sin(v * 3)
    a = np.maximum(a, (np.abs(x) < .012 + .01 * (1 - v)) * (v < .97))
    for k in range(13):
        t = .1 + .065 * k
        ln = .36 * (1 - t) ** .7 + .05
        for s in (-1, 1):
            tip = (s * ln, t + ln * .45)
            d = seg_dist(x, v, (0, t), tip)
            a = np.maximum(a, d < .045 * (1 - t * .5) * (1 - np.clip(np.hypot(x - tip[0], v - tip[1]) / ln, 0, 1) * .4))
    c = blend(col(92, 150, 44), col(176, 214, 84), v)
    c = blend(c, col(60, 100, 30), (np.abs(x) < .012) * 1.0)
    return c, a


def paint_moth_fore(u, v):
    """u from the root to the tip, v from the trailing edge to the leading edge. Rice ears on green."""
    c = blend(col(88, 124, 70), col(176, 208, 176), (.3 - v) / .1)
    c = blend(c, col(120, 150, 92), 1 - np.hypot(u - .45, v - .62) / .3)
    for k in range(6):
        ang = -.6 + .3 * k
        d = seg_dist(u, v, (0, .5), (math.cos(ang), .5 + math.sin(ang) * .9))
        c = blend(c, c * .72, (d < .006) * 1.0)
    for stem in (((.22, .42), (.78, .62)), ((.3, .66), (.8, .84))):
        (ax, ay), (bx, by) = stem
        c = blend(c, col(196, 150, 60), (seg_dist(u, v, stem[0], stem[1]) < .008) * 1.0)
        for k in range(7):
            t = .12 + .12 * k
            px, py = ax + (bx - ax) * t, ay + (by - ay) * t
            for s in (-1, 1):
                gx, gy = px + .025 * t, py + s * .035
                e = ((u - gx) / .032) ** 2 + ((v - gy) / .018) ** 2
                c = blend(c, col(150, 104, 40), (e < 1.35) * 1.0)
                c = blend(c, col(236, 190, 84), (e < 1) * 1.0)
    return blend(c, col(58, 80, 48), np.maximum((u - .96) / .03, (v - .95) / .04))


def paint_moth_hind(u, v):
    c = blend(col(168, 206, 176), col(110, 150, 100), (.5 - u) / .4)
    for k in range(5):
        ang = -.9 + .35 * k
        c = blend(c, c * .8, (seg_dist(u, v, (0, .8), (math.cos(ang), .8 + math.sin(ang))) < .006) * 1.0)
    return blend(c, col(70, 96, 60), np.maximum((u - .96) / .03, (.04 - v) / .04))


def paint_rib(u, v):
    """u around the soft body (16 ribs), v from its middle to the rim."""
    c = col(244, 156, 142) * np.ones_like(u)[..., None]
    rib = np.abs(np.sin(u * math.pi * 16))
    c = blend(c, col(206, 104, 104), (.35 - rib) / .25)
    c = blend(c, col(255, 214, 204), (rib - .85) / .1 * (v > .3))
    return blend(c, col(190, 96, 92), (v - .85) / .15)


def paint_foot(u, v):
    c = col(186, 144, 104) * (.9 + .2 * vnoise(u, v, 8, 11))[..., None]
    c = blend(c, col(146, 108, 76), (vnoise(u, v, 16, 12) - .66) / .05)
    return blend(c, c * .8, (np.abs(np.sin(v * 60 + vnoise(u, v, 4, 13) * 6)) < .12) * .7)


def paint_comb(u, v):
    """A feathered antenna: dark shaft up the middle, fine tan barbs to both sides."""
    c = blend(col(118, 88, 58), col(200, 170, 120), (np.abs(np.sin((v * 40 - np.abs(u - .5) * 6) * math.pi)) - .4) / .3)
    return blend(c, col(70, 50, 34), (.06 - np.abs(u - .5)) / .03)


PAINT = dict(comb=paint_comb, feather=paint_feather, perch_body=paint_perch, sail=paint_sail, stone=paint_stone, fern=paint_fern, moth_fore=paint_moth_fore, moth_hind=paint_moth_hind, rib=paint_rib, foot=paint_foot)


def paint_picture():
    """RGBA, rows from the bottom."""
    img = np.zeros((SIZE, SIZE, 4))
    img[..., 3] = 1
    for i, name in enumerate(NAMES):
        c = np.array(PALETTE[name]) / 255
        cx, cy = i % COLS, i // COLS
        shadow = c * .68 + np.array([.30, .36, .52]) * .32 * c.mean()
        light = c + (1 - c) * .30
        for r in range(CELL):
            s = (r + .5) / CELL
            k = c if name == "m_glow" else shadow if s < .34 else light if s > .84 else c
            img[cy * CELL + r, cx * CELL:(cx + 1) * CELL, :3] = k
    for name, (x, y, w, h) in CHARTS.items():
        u, v = grid(w, h)
        out = PAINT[name](u, v)
        if isinstance(out, tuple):
            img[y:y + h, x:x + w, :3], img[y:y + h, x:x + w, 3] = out[0], out[1]
        else:
            img[y:y + h, x:x + w, :3] = out
    img[..., :3] = np.clip(img[..., :3], 0, 1)
    return img


def cell_uv(name, shade):
    i = NAMES.index(name)
    cx, cy = i % COLS, i // COLS
    return ((cx * CELL + 16) / SIZE, (cy * CELL + 4 + 24 * min(max(shade, 0), 1)) / SIZE)


def chart_uv(chart, u, v):
    x, y, w, h = CHARTS[chart]
    return ((x + 1.5 + (w - 3) * min(max(u, 0), 1)) / SIZE, (y + 1.5 + (h - 3) * min(max(v, 0), 1)) / SIZE)


# ---------- shapes ----------

class Part:
    def __init__(self, v, f, cell, weights, smooth=True, uv=None, chart=None, flat=False):
        self.v, self.f = np.asarray(v, float), [tuple(x) for x in f]
        self.cell = cell if not isinstance(cell, str) else [cell] * len(self.f)
        if callable(self.cell):
            self.cell = [self.cell(self.v[list(face)].mean(0)) for face in self.f]
        self.w = weights(self.v) if callable(weights) else [{weights: 1.0}] * len(self.v)
        self.smooth, self.uv, self.chart, self.flat = smooth, uv, chart, flat


def refine(rings):
    """A smooth extra row between every two rows (four-point rule)."""
    if DETAIL < 2 or len(rings) < 3:
        return rings
    out = []
    for i in range(len(rings) - 1):
        a, b, c, d = rings[max(i - 1, 0)], rings[i], rings[i + 1], rings[min(i + 2, len(rings) - 1)]
        out += [b, (-a + 9 * b + 9 * c - d) / 16]
    return out + [rings[-1]]


def loft(rings, caps=(True, True), rows=True):
    rings = [np.asarray(r, float) for r in rings]
    rings = refine(rings) if rows else rings
    n = len(rings[0])
    v = np.concatenate(rings)
    f = []
    for i in range(len(rings) - 1):
        for j in range(n):
            a, b = i * n + j, i * n + (j + 1) % n
            f.append((a, b, b + n, a + n))
    extra = []
    for k, on in zip((0, len(rings) - 1), caps):
        if on:
            c = len(v) + len(extra)
            extra.append(rings[k].mean(0))
            for j in range(n):
                f.append((k * n + j, k * n + (j + 1) % n, c))
    if extra:
        v = np.concatenate([v, extra])
    return v, f


def ring(c, a, b, ra, rb, n, wobble=None, phase=0.0):
    n = n * DETAIL
    t = np.arange(n) / n * TAU + phase
    ca, sb = np.cos(t), np.sin(t)
    if wobble is not None:
        k = wobble(t)
        ca, sb = ca * k, sb * k
    return np.asarray(c) + np.outer(ca * ra, a) + np.outer(sb * rb, b)


def ellipsoid(c, r, nu=8, nv=6, wobble=None):
    """Rings along z."""
    rings = []
    for i in range(nv):
        t = (i + .5) / nv * math.pi
        z = -math.cos(t)
        k = math.sin(t)
        rings.append(ring(np.asarray(c) + [0, 0, z * r[2]], [1, 0, 0], [0, 1, 0], r[0] * k, r[1] * k, nu, wobble))
    return loft(rings)


def tube(path, radii, n=6):
    path = np.asarray(path, float)
    rings, a = [], None
    for i, p in enumerate(path):
        d = unit(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)])
        if a is None:
            a = unit(np.cross(d, [0, 0, 1]) if abs(d[2]) < .9 else np.cross(d, [0, 1, 0]))
        a = unit(a - d * (a @ d))
        b = np.cross(d, a)
        rings.append(ring(p, a, b, radii[i], radii[i], n))
    return loft(rings)


def sheet(points, tris):
    return np.asarray(points, float), tris


def mirror(v):
    v = np.array(v, float)
    v[:, 0] *= -1
    return v


def chain(segs, sharp=4.0):
    """Weights from the two nearest bone segments."""
    def fn(v):
        out = []
        for p in v:
            d = []
            for name, a, b in segs:
                a, b = np.asarray(a, float), np.asarray(b, float)
                t = np.clip((p - a) @ (b - a) / max((b - a) @ (b - a), 1e-9), 0, 1)
                d.append((np.linalg.norm(p - a - (b - a) * t), name))
            d.sort()
            w = [(1 / (x + 1e-4) ** sharp, n) for x, n in d[:2]]
            s = sum(x for x, _ in w)
            out.append({n: x / s for x, n in w if x / s > .02})
        return out
    return fn


# ---------- Blender side ----------

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, image, glow=.15, emit=None, double=True, alpha=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = not double
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.interpolation = "Linear"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = emit if emit is not None else glow
    bsdf.inputs["Roughness"].default_value = .9
    bsdf.inputs["Metallic"].default_value = 0
    if alpha:
        cut = nt.nodes.new("ShaderNodeMath")
        cut.operation = "ROUND"
        nt.links.new(tex.outputs["Alpha"], cut.inputs[0])
        nt.links.new(cut.outputs[0], bsdf.inputs["Alpha"])
    return m


def armature(name, bones):
    """bones: (name, head, tail, parent) in glTF axes."""
    data = bpy.data.armatures.new(name + "Rig")
    arm = bpy.data.objects.new(name + "Rig", data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for n, h, t, parent in bones:
        e = data.edit_bones.new(n)
        e.head, e.tail, e.roll = B(h), B(t), 0
        if parent:
            e.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
    return arm


LOW_SKIP = set()


def mesh_object(name, parts, mat, arm):
    parts = [p for p in parts if not (p.cell and p.cell[0] in LOW_SKIP)]
    fix_chart_uv(parts)
    v, f, cells, uvs, w, smooth = [], [], [], [], [], []
    for p in parts:
        base = sum(len(x) for x in v)
        v.append(p.v)
        for k, face in enumerate(p.f):
            f.append(tuple(i + base for i in face))
            cells.append((p, p.cell[k] if p.cell else None, face))
        w += p.w
    verts = np.concatenate(v)
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(B(x)) for x in verts], [], f)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    # outward normals for closed pieces, by part
    bmesh.ops.recalc_face_normals(bm, faces=[x for x in bm.faces])
    bm.to_mesh(me)
    bm.free()
    me.update()
    uv = me.uv_layers.new(name="UV")
    tile_uv, starts = {}, {}
    base = 0
    for p in parts:
        starts[id(p)] = base
        base += len(p.v)
    for poly, (p, cell, face) in zip(me.polygons, cells):
        if hasattr(p, "raw"):
            q = np.array([p.raw[me.loops[li].vertex_index - starts[id(p)]] for li in poly.loop_indices])
            far = np.abs(q - q[0]) > .6
            q = q - np.where(far, np.round(q - q[0]), 0)
            q = q - np.floor(q.min(0))
            for li, (a, b) in zip(poly.loop_indices, q):
                tile_uv[li] = chart_uv(p.chart, a, b)
    for poly, (p, cell, face) in zip(me.polygons, cells):
        poly.use_smooth = p.smooth
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            if hasattr(p, "raw"):
                uv.data[li].uv = tile_uv[li]
            elif p.chart:
                uv.data[li].uv = p.uv[vi]
            else:
                n = me.vertices[vi].normal if p.smooth else poly.normal
                shade = .62 if p.flat else .5 + .55 * n.z + .1 * (-n.y)
                uv.data[li].uv = cell_uv(cell, shade)
    me.materials.append(mat)
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    groups = {}
    for i, d in enumerate(w):
        for bone, x in d.items():
            if bone not in groups:
                groups[bone] = obj.vertex_groups.new(name=bone)
            groups[bone].add([i], x, "REPLACE")
    obj.parent = arm
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    return obj


def chart_part(v, f, chart, uv, weights, flat=True, smooth=False):
    """A piece mapped onto a painted chart: uv is a list of (u, v) for each point; stored by global index later."""
    p = Part(v, f, None, weights, smooth=smooth, chart=chart, flat=flat)
    p.uv_local = [chart_uv(chart, a, b) for a, b in uv]
    return p


def fix_chart_uv(parts):
    base = 0
    for p in parts:
        if p.chart and not hasattr(p, "raw"):
            p.uv = {base + i: x for i, x in enumerate(p.uv_local)}
        base += len(p.v)


# ---------- clips ----------

def R(axis, deg):
    return Matrix.Rotation(math.radians(deg), 3, axis)


def to_local(pb, Rg):
    M = pb.bone.matrix_local.to_3x3()
    return (M.inverted() @ (P @ Rg @ P.transposed()) @ M).to_quaternion()


def make_clip(arm, name, frames, fn, step=2):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data_create()
    arm.animation_data.action = act
    last = {}
    keys = list(range(0, frames + 1, step))
    if keys[-1] != frames:
        keys.append(frames)
    for fr in keys:
        pose = fn(fr / frames, fr)
        for pb in arm.pose.bones:
            rot, loc, scl = (tuple(pose.get(pb.name, ())) + (None, None, None))[:3]
            q = to_local(pb, rot) if rot is not None else Quaternion()
            if pb.name in last:
                q.make_compatible(last[pb.name])
            last[pb.name] = q
            pb.rotation_quaternion = q
            pb.location = pb.bone.matrix_local.to_3x3().inverted() @ B(loc) if loc is not None else Vector()
            pb.scale = Vector(scl) if scl is not None else Vector((1, 1, 1))
            for path in ("rotation_quaternion", "location", "scale"):
                pb.keyframe_insert(path, frame=fr)
    arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.rotation_quaternion, pb.location, pb.scale = Quaternion(), Vector(), Vector((1, 1, 1))
    return act


def wave(t, k=1, ph=0.0):
    return math.sin(TAU * (k * t) + ph)


def smooth(a, b, x):
    t = min(max((x - a) / (b - a), 0), 1)
    return t * t * (3 - 2 * t)


def spread_left(k):
    full = Matrix(((0, 0, -1), (-1, 0, 0), (0, 1, 0))).to_quaternion()
    return Quaternion().slerp(full, k).to_matrix()


def spread_right(k):
    full = Matrix(((0, 0, 1), (1, 0, 0), (0, 1, 0))).to_quaternion()
    return Quaternion().slerp(full, k).to_matrix()


# ---------- mist heron ----------

def card(base, along, across, length, width, chart, weights, v0=0.0, v1=1.0, bend=None):
    """A feather card: square root, pointed tip. along: from root to tip; across: its width."""
    along, across = unit(along), unit(across)
    bend = np.zeros(3) if bend is None else np.asarray(bend, float)
    b = np.asarray(base, float)
    pts = [b - across * width / 2, b + across * width / 2, b + across * width * .5 + along * length * .72 + bend * .5,
           b + along * length + bend, b - across * width * .5 + along * length * .72 + bend * .5]
    uv = [(0, v0), (1, v0), (1, v0 + (v1 - v0) * .72), (.5, v1), (0, v0 + (v1 - v0) * .72)]
    w = weights if callable(weights) else (lambda vv, x=weights: [{x: 1.0}] * len(vv))
    p = Part(pts, [(0, 1, 2), (0, 2, 4), (4, 2, 3)], None, w, smooth=False, chart=chart, flat=True)
    p.uv_local = [chart_uv(chart, a, c) for a, c in uv]
    return p


def heron():
    parts = []
    rng = np.random.default_rng(39)
    # a fuller chest: the body swells forward
    rows = [(-.46, .03, .03), (-.34, .12, .14), (-.14, .165, .2), (.06, .175, .22), (.18, .16, .21), (.27, .115, .15), (.33, .05, .06)]
    rings = [ring([0, 1.0 + .16 * z, z], [1, 0, 0], [0, 1, 0], a, b, 12, wobble=lambda t: 1 + .035 * np.abs(np.sin(9 * t))) for z, a, b in rows]
    v, f = loft(rings)
    parts.append(Part(v, f, "h_white", "body"))
    # ragged plumage hanging from chest and belly
    for k in range(14):
        a = -1.0 + 2.0 * k / 13
        z = .2 - .3 * abs(a) ** 1.5 + rng.uniform(-.02, .02)
        base = [a * .14, .93 + .06 * (1 - abs(a)) + .16 * z, z + .04]
        parts.append(card(base, [a * .25, -1, .12], [1, 0, -a * .4], rng.uniform(.2, .3), .075, "feather", "body", 0, .42))
    # lower neck plumes
    for k in range(5):
        a = (k - 2) / 2
        parts.append(card([a * .03, 1.2, .29], [a * .2, -1, .3], [1, 0, 0], .2, .05, "feather", "neck1", 0, .4))
    # tail feathers
    for k in range(5):
        a = (k - 2) / 2
        parts.append(card([a * .05, .97, -.38], [a * .25, -.45, -1], [1, 0, 0], .3, .08, "feather", "body", .1, 1))
    # neck
    path = np.array([[0, 1.08, .22], [0, 1.22, .3], [0, 1.34, .27], [0, 1.44, .19], [0, 1.53, .2], [0, 1.58, .26]])
    v, f = tube(path, [.08, .062, .05, .045, .043, .04], 8)
    neck = chain([("neck1", [0, 1.08, .22], [0, 1.34, .27]), ("neck2", [0, 1.34, .27], [0, 1.56, .23]), ("head", [0, 1.56, .23], [0, 1.6, .4])])
    parts.append(Part(v, f, "h_white", neck))
    v, f = ellipsoid([0, 1.585, .29], [.048, .052, .075], 8, 5)
    parts.append(Part(v, f, "h_white", "head"))
    v, f = tube([[0, 1.578, .34], [0, 1.565, .46], [0, 1.548, .6]], [.022, .013, .002], 6)
    parts.append(Part(v, f, "h_beak", "head"))
    for s in (1, -1):
        v, f = ellipsoid([s * .041, 1.6, .315], [.008, .011, .011], 5, 3)
        parts.append(Part(v, f, "h_eye", "head"))
        for k in range(2):
            v, f = tube([[s * .01, 1.625, .26 - .02 * k], [s * (.06 + .02 * k), 1.66 - .02 * k, .15], [s * (.13 + .03 * k), 1.64 - .04 * k, .02], [s * (.17 + .04 * k), 1.58 - .05 * k, -.06]], [.007, .006, .004, .001], 4)
            parts.append(Part(v, f, "h_crest", "head"))
    # legs
    for s, side in ((1, "L"), (-1, "R")):
        x = s * .085
        v, f = tube([[x, .93, .0], [x, .72, -.02], [x, .5, -.035]], [.03, .02, .017], 6)
        parts.append(Part(v, f, "h_leg", chain([(f"thigh{side}", [x, .93, 0], [x, .5, -.035]), (f"shin{side}", [x, .5, -.035], [x, .03, 0])], 6)))
        v, f = tube([[x, .5, -.035], [x, .25, -.015], [x, .03, 0]], [.016, .013, .013], 6)
        parts.append(Part(v, f, "h_leg", f"shin{side}"))
        for tx, tz in ((x + s * .06, .12), (x, .15), (x - s * .05, .11), (x, -.08)):
            v, f = tube([[x, .03, 0], [tx, .01, tz]], [.01, .005], 4)
            parts.append(Part(v, f, "h_leg", f"shin{side}"))
    # folded wings: an arm along the leading edge and three overlapping rows of feather cards
    L = .92
    for s, side in ((1, "L"), (-1, "R")):
        S = np.array([s * .13, 1.19, .17])
        d, c = unit([0, -.22, -1]), unit([0, -1, .12])
        segs = [(f"wing1{side}", S, S + d * .42), (f"wing2{side}", S + d * .42, S + d * L)]
        weigh = chain(segs, 6)
        line = lambda u, out: np.r_[s * (.165 + .06 * math.sin(math.pi * min(u * 1.6, 1)) * (1 - .5 * u) + out), (S + d * L * u)[1:]]
        chord = lambda u: .36 * (1 - u) ** .6 + .05
        v, f = ellipsoid([s * .175, 1.1, .1], [.06, .13, .16], 8, 5)
        parts.append(Part(v, f, "h_white", f"wing1{side}"))
        path = [line(u, .0) for u in np.linspace(0, 1, 6)]
        v, f = tube(path, [.04, .035, .03, .022, .015, .006], 5)
        parts.append(Part(v, f, "h_white", weigh))
        n = 8 * DETAIL
        rows_ = [  # first u, last u, length, width, slant, out, v range
            (.3, 1.0, 1.0, .10, .3, .006, (.35, 1.0)),    # primaries: blue over the tip
            (0.0, .7, .85, .11, .08, .016, (.2, .95)),    # secondaries: grey-blue over the lower half
            (0.0, .8, .42, .10, .05, .028, (0.0, .45)),   # coverts: short, white
        ]
        for u0, u1, ln, wd, slant, out, (va, vb) in rows_:
            for k in range(n):
                u = u0 + (u1 - u0) * k / (n - 1)
                base = line(u, out + .003 * (k % 2))
                lk = (ln * chord(u) + (.06 if ln == 1.0 else 0)) * rng.uniform(.94, 1.05)
                w = weigh([base])[0]
                parts.append(card(base, c + d * slant, d, lk, wd, "feather", lambda vv, w=w: [w] * len(vv), va, vb, bend=[s * .015, 0, 0]))
    bones = [("root", [0, 0, 0], [0, 0, .25], None), ("body", [0, .95, -.15], [0, 1.02, .2], "root"),
             ("neck1", [0, 1.08, .22], [0, 1.34, .27], "body"), ("neck2", [0, 1.34, .27], [0, 1.56, .23], "neck1"), ("head", [0, 1.56, .23], [0, 1.6, .4], "neck2")]
    for s, side in ((1, "L"), (-1, "R")):
        bones += [(f"thigh{side}", [s * .085, .93, 0], [s * .085, .5, -.035], "body"), (f"shin{side}", [s * .085, .5, -.035], [s * .085, .03, 0], f"thigh{side}")]
        Sh = np.array([s * .13, 1.19, .17])
        d = unit([0, -.22, -1])
        bones += [(f"wing1{side}", Sh, Sh + d * .42, "body"), (f"wing2{side}", Sh + d * .42, Sh + d * L, f"wing1{side}")]
    return parts, bones


def heron_clips(arm):
    def wings(k, flap, bend=0.0):
        return {"wing1L": (R("Z", flap) @ spread_left(k),), "wing1R": (R("Z", -flap) @ spread_right(k),),
                "wing2L": (R("Z", bend),), "wing2R": (R("Z", -bend),)}

    def idle(t, f):
        return {"body": (R("X", 2 * wave(t)), None), "neck1": (R("X", -3 * wave(t, 1, .6)),), "head": (R("Y", 8 * wave(t, 1, 1.2)) @ R("X", 3 * wave(t, 2)),)}

    def walk(t, f):
        a = 22 * wave(t)
        return {"root": (None, [0, .02 * abs(wave(t)), 0]), "thighL": (R("X", -a),), "thighR": (R("X", a),),
                "shinL": (R("X", max(0, -24 * wave(t, 1, -.8))),), "shinR": (R("X", max(0, 24 * wave(t, 1, -.8))),),
                "neck1": (R("X", 8 * wave(t, 2)),), "head": (R("X", -8 * wave(t, 2)),)}

    def fly(t, f):
        p = wings(1, 28 * wave(t), -12 * wave(t, 1, -.6))
        p.update({"root": (R("Z", -10), [0, .05 * wave(t, 1, 1.6), 0]), "body": (R("X", 12),), "neck1": (R("X", -40),), "neck2": (R("X", 50),), "head": (R("X", 10),),
                  "thighL": (R("X", 78),), "thighR": (R("X", 78),)})
        return p

    def dive(t, f):
        # 0-.35 the tell: wings lift high and the beak is pressed down; then the dive.
        up = smooth(0, .3, t)
        go = smooth(.35, .6, t)
        back = smooth(.8, 1, t)
        k = 1 - back
        p = wings(k * (1 - .15 * go), k * (50 * up - 8 * go), 10 * up * k)
        lean = (12 * up + 18 * go) * k
        p.update({"root": (None, [0, 0, 1.6 * go * k]), "body": (R("X", lean),), "neck1": (R("X", (10 * up + 35 * go) * k),), "neck2": (R("X", (25 * up + 25 * go) * k),), "head": (R("X", 20 * up * k),),
                  "thighL": (R("X", 70 * go * k),), "thighR": (R("X", 70 * go * k),)})
        return p

    def land(t, f):
        # two seconds of staggered rest: wings half down, head low.
        k = smooth(0, .1, t) * (1 - smooth(.88, 1, t))
        p = wings(.55 * k, -25 * k, -10 * k)
        p.update({"body": (R("X", 18 * k) @ R("Z", 3 * k * wave(t, 4)),), "neck1": (R("X", 30 * k),), "neck2": (R("X", 20 * k),), "head": (R("Y", 10 * k * wave(t, 2)),),
                  "root": (None, [0, -.06 * k, 0])})
        return p

    def hit(t, f):
        k = math.sin(math.pi * t)
        return {"body": (R("X", -14 * k),), "neck1": (R("X", -20 * k),), "head": (R("X", -15 * k),), **wings(.3 * k, 10 * k)}

    def death(t, f):
        k = smooth(0, .7, t)
        p = wings(.5 * k, -30 * k)
        p.update({"root": (R("Z", -82 * k), [-.1 * k, -.25 * smooth(.3, .8, t) + .3 * math.sin(math.pi * min(t / .7, 1)) * .3, 0]), "neck1": (R("X", 40 * k),), "neck2": (R("X", 30 * k),),
                  "thighL": (R("X", 30 * k),), "thighR": (R("X", -20 * k),)})
        return p

    return [("idle", 60, idle), ("walk", 40, walk), ("fly", 30, fly), ("dive", 54, dive), ("land", 60, land), ("hit", 15, hit), ("death", 45, death)], ("dive", 26)


# ---------- moss snail ----------
SNAIL = {}


def tiled(v, f, chart, raw, weights, smooth=True):
    """A piece whose chart repeats: raw holds (u, v) a point in tiles; each face takes the tile it starts in."""
    p = Part(v, f, None, weights, smooth=smooth, chart=chart)
    p.raw = np.asarray(raw, float)
    return p


def snail():
    parts, ferns = [], []
    rng = np.random.default_rng(40)
    # soft foot spreading out in lobes, with a head lump in front
    rows = [(-.82, .12, .05), (-.7, .36, .1), (-.45, .56, .15), (-.1, .64, .17), (.2, .64, .17), (.45, .54, .16), (.62, .36, .14), (.72, .2, .1), (.78, .04, .04)]
    rings, raw = [], []
    n = 16
    for i, (z, a, b) in enumerate(rows):
        lobe = 1 + .1 * math.sin(z * 14)
        q = ring([0, .13, z], [1, 0, 0], [0, 1, 0], a * lobe, b, n, wobble=lambda t: 1 + .08 * np.abs(np.sin(3 * t)))
        q[:, 0] *= 1 + .6 * np.clip((.16 - q[:, 1]) / .16, 0, 1)
        q[:, 1] = np.maximum(q[:, 1], .005)
        rings.append(q)
    v, f = loft(rings)
    zz = v[:, 2]
    ang = (np.arctan2(v[:, 1] - .13, v[:, 0]) / TAU) % 1
    parts.append(tiled(v, f, "foot", np.c_[(zz + .82) * 1.6, ang * 3], "body"))
    v, f = ellipsoid([0, .2, .64], [.22, .16, .2], 10, 5)
    parts.append(tiled(v, f, "foot", np.c_[v[:, 2] * 2, (np.arctan2(v[:, 1] - .2, v[:, 0]) / TAU) % 1 * 2], "body"))
    # shell: a log spiral swept about the X axis; the spire leans to the left like a low cone, the mouth opens backwards
    g, r1, turns = 2.5, .5, 3.2
    b_ = math.log(g) / TAU
    k = (g - 1) / (g + 1)
    C = np.array([0, .62, .1])
    end = .8
    phis = np.linspace(end - turns * TAU, end, int(turns * 12 * DETAIL) + 1)
    m = 12 * DETAIL
    t = np.arange(m) / m * TAU
    rings, raw, normals = [], [], []
    for i, phi in enumerate(phis):
        r = r1 * math.exp(b_ * (phi - end))
        u = np.array([0, -math.cos(phi), -math.sin(phi)])
        flare = 1 + .32 * smooth(-.6 * TAU, 0, phi - end)
        rho = k * r * flare
        centre = C + u * r + [.08 * (1 - r / r1), 0, 0]
        nrm = np.outer(np.cos(t), u) + np.outer(np.sin(t), [1, 0, 0])
        U = (phi - phis[0]) / TAU * 7
        V = t / TAU * 6 + .5 * math.floor(U)
        fu, fv = U % 1, V % 1
        groove = (np.minimum(fu, 1 - fu) < .1) | (np.minimum(fv, 1 - fv) < .08)
        bump = np.where(groove, -.02, .016 * math.sin(math.pi * fu) * np.sin(math.pi * fv)) * (r / r1) ** .5
        q = centre + np.outer(np.cos(t) * rho, u) + np.outer(np.sin(t) * rho * 2.1 * (r1 / r) ** .25, [1, 0, 0]) + nrm * bump[:, None]
        q[:, 1] = np.maximum(q[:, 1], .15)
        rings.append(q)
        normals.append(nrm)
        raw.append(np.c_[np.full(m, U / 2), V / 2])
    # the body whorl runs on backwards as a hood over the soft body
    last, lc = rings[-1], rings[-1].mean(0)
    for e in np.linspace(0, 1, 4 + 2 * DETAIL)[1:]:
        q = lc + (last - lc) * [1 + .08 * e, 1 + .9 * e, 1 + .3 * e] + [0, .22 * e, -.32 * e]
        q[:, 1] = np.maximum(q[:, 1], .15)
        rings.append(q)
        normals.append(normals[-1])
        raw.append(np.c_[np.full(m, raw[-1][0, 0] + .25), raw[-1][:, 1]])
    v, f = loft(rings, caps=(True, False), rows=False)
    parts.append(tiled(v, f, "stone", np.concatenate(raw + [raw[0][:1]]), "shell"))
    # lip and dark inside of the hood
    q0 = rings[-1]
    mouth = q0.mean(0)
    nrm = np.linalg.svd(q0 - mouth)[2][2]
    nrm = -nrm if nrm[2] > 0 else nrm
    ax = np.array([1.0, 0, 0])
    bx = unit(np.cross(nrm, ax))
    ha, hb = np.abs((q0 - mouth) @ ax).max(), np.abs((q0 - mouth) @ bx).max()
    v, f = loft([q0, mouth + (q0 - mouth) * .9 - nrm * .03, mouth + (q0 - mouth) * .75 - nrm * .3], caps=(False, True), rows=False)
    parts.append(Part(v, f, "s_rockdark", "shell"))
    # moss: raised lumps on top, and fern cards
    outer = np.concatenate(rings[-int(22 * DETAIL):-3])
    up = np.concatenate(normals[-int(22 * DETAIL):-3])
    top = np.where((up[:, 1] > .45) & (outer[:, 1] > .75))[0]
    print('moss spots', len(top))
    for i in rng.choice(top, 14, replace=len(top) < 14):
        p, nn = outer[i], up[i]
        rad = [rng.uniform(.12, .2), .05, rng.uniform(.12, .2)]
        v, f = ellipsoid([0, 0, 0], rad, 8, 4, wobble=lambda tt: 1 + .05 * np.sin(3 * tt))
        v = v[:, [0, 2, 1]]
        v[:, 1] = np.maximum(v[:, 1], -.01)
        v = v + p - nn * .01
        parts.append(Part(v, f, "s_moss" if rng.random() > .3 else "s_mossdark", "shell"))
    side_spots = np.where((np.abs(up[:, 0]) > .3) & (up[:, 1] > .35) & (outer[:, 1] > .7))[0]
    for i in rng.choice(side_spots, 9, replace=len(side_spots) < 9):
        # an arching frond: up a little, then out and down, four segments
        p, nn = outer[i], up[i]
        out = unit([nn[0], 0, nn[2]] + rng.uniform(-.3, .3, 3) * [1, 0, 1])
        side = unit(np.cross([0, 1, 0], out))
        h, w = rng.uniform(.34, .46), rng.uniform(.24, .3)
        pts, uvs, q = [], [], p - out * .02
        for k in range(5):
            if k:
                a = .25 + .45 * k
                q = q + unit(np.array([0, 1.0, 0]) * math.cos(a) + out * math.sin(a)) * h / 4
            pts += [q - side * w / 2 * (1 - .15 * k), q + side * w / 2 * (1 - .15 * k)]
            uvs += [(0, k / 4), (1, k / 4)]
        fp = Part(pts, [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(4)], None, "shell", smooth=False, chart="fern", flat=True)
        fp.uv_local = [chart_uv("fern", a, c) for a, c in uvs]
        ferns.append(fp)
    # eye stalks with round eyes, out of the head lump
    for s, side in ((1, "L"), (-1, "R")):
        v, f = tube([[s * .12, .82, .42], [s * .13, 1.02, .47], [s * .16, 1.18, .5]], [.04, .032, .028], 6)
        parts.append(Part(v, f, "s_stalk", f"stalk{side}"))
        v, f = ellipsoid([s * .16, 1.22, .51], [.06, .06, .06], 8, 6)
        parts.append(Part(v, f, lambda cc: "s_eye" if cc[2] > .545 else "s_eyewhite", f"stalk{side}"))
    # weak spot: the ribbed soft body filling the mouth, bulging backwards
    e, f = ellipsoid([0, 0, 0], [1, 1, 1], 16, 7, wobble=lambda tt: 1 + .07 * np.abs(np.sin(8 * tt)))
    # 60 % of the mouth, set back inside the hood and low, ribs fanning from the bottom middle
    if bx[1] < 0:
        bx = -bx
    ez = np.where(e[:, 2] > 0, e[:, 2] * .06, e[:, 2] * .2)
    centre = mouth - nrm * .14 - bx * hb * .22
    v = centre + np.outer(e[:, 0] * ha * .56, ax) + np.outer(e[:, 1] * hb * .56, bx) - np.outer(ez, nrm)
    ang = np.clip(np.arctan2(e[:, 1] + 1.05, e[:, 0]) / math.pi, 0, 1) * .5
    rad = np.clip(np.hypot(e[:, 0], e[:, 1] + 1.05) / 2.1, 0, 1)
    weak = tiled(v, f, "rib", np.c_[ang, rad * .98], "weak")
    bones = [("root", [0, 0, 0], [0, 0, .25], None), ("body", [0, .12, -.6], [0, .12, .7], "root"), ("shell", [0, .62, -.3], [0, .62, .5], "body"),
             ("weak", list(mouth - nrm * .14), list(mouth + nrm * .16), "shell"), ("stalkL", [.12, .82, .42], [.16, 1.18, .5], "shell"), ("stalkR", [-.12, .82, .42], [-.16, 1.18, .5], "shell")]
    return parts, [weak], bones, ferns


def snail_clips(arm):
    def idle(t, f):
        return {"shell": (R("X", 1.5 * wave(t)), [0, .01 * wave(t), 0]), "stalkL": (R("Z", 8 * wave(t, 1, .5)),), "stalkR": (R("Z", -8 * wave(t, 1, 1.4)),),
                "weak": (None, None, (1 + .03 * wave(t), 1, 1 + .03 * wave(t)))}

    def crawl(t, f):
        return {"body": (None, None, (1, 1 + .07 * wave(t), 1)), "shell": (R("X", 2 * wave(t, 1, 1)), [0, .015 * wave(t, 2), .03 * wave(t)]),
                "stalkL": (R("X", -6 * wave(t)),), "stalkR": (R("X", -6 * wave(t, 1, .4)),)}

    def tuck(k):
        return {"stalkL": (None, None, (1, 1 - .8 * k, 1)), "stalkR": (None, None, (1, 1 - .8 * k, 1)),
                "shell": (R("X", 10 * k), [0, -.09 * k, 0]), "weak": (None, None, (1 - .12 * k, 1 - .12 * k, 1 - .25 * k))}

    def retract(t, f):
        return tuck(smooth(0, .5, t))

    def ram(t, f):
        k = smooth(0, .35, t) * (1 - smooth(.8, 1, t))
        go = smooth(.38, .55, t) * (1 - smooth(.7, 1, t))
        p = tuck(k)
        rot, loc = p["shell"][0], p["shell"][1]
        p["shell"] = (R("X", 10 * k + 12 * go), [0, loc[1] + .05 * go, 0])
        p["root"] = (None, [0, 0, 1.3 * go])
        return p

    def hit(t, f):
        k = math.sin(math.pi * t)
        return {"shell": (R("X", -8 * k), [0, .03 * k, -.05 * k]), "stalkL": (R("X", 25 * k),), "stalkR": (R("X", 25 * k),)}

    def death(t, f):
        k = smooth(0, .7, t)
        return {"shell": (R("Z", 24 * k) @ R("X", 8 * k), [0, -.12 * k, 0]), "body": (None, None, (1 + .1 * k, 1 - .4 * k, 1)),
                "stalkL": (R("Z", 70 * k), None, (1, 1 - .3 * k, 1)), "stalkR": (R("Z", -60 * k), None, (1, 1 - .3 * k, 1)), "weak": (None, None, (.9, .9, 1 - .4 * k))}

    return [("idle", 60, idle), ("crawl", 48, crawl), ("retract", 30, retract), ("ram", 48, ram), ("hit", 15, hit), ("death", 50, death)], ("ram", 24)


# ---------- reed moth ----------

def moth():
    parts = []
    v, f = ellipsoid([0, 0, .015], [.027, .027, .036], 8, 5)
    parts.append(Part(v, f, "m_fur", "body"))
    v, f = ellipsoid([0, .003, .058], [.019, .019, .017], 8, 4)
    parts.append(Part(v, f, lambda c: "m_dark" if c[2] > .066 and abs(c[0]) > .006 else "m_fur", "body"))
    # fluffy thorax: a ring of short fur cards
    for k in range(7):
        a = k / 7 * TAU
        out = np.array([math.cos(a), abs(math.sin(a)) * .8 + .3, .35])
        base = np.array([.024 * math.cos(a), .02 * math.sin(a), .035])
        parts.append(card(base, out, [-math.sin(a), math.cos(a), 0], .03, .026, "feather", "body", 0, .3))
    for s, side in ((1, "L"), (-1, "R")):
        # fore wing, cambered: the middle lifts a little
        fw = [[s * .016, .008, .03], [s * .1, .02, .022], [s * .17, .018, -.008], [s * .16, .014, -.05], [s * .11, .01, -.078], [s * .016, .006, -.022], [s * .09, .022, -.02]]
        parts.append(chart_part(fw, [(0, 1, 6), (1, 2, 6), (2, 3, 6), (3, 4, 6), (4, 5, 6), (5, 0, 6)], "moth_fore",
                                [(0, 1), (.55, 1), (1, .85), (.95, .4), (.62, 0), (0, 0), (.5, .55)], f"wing{side}"))
        # hind wing reaches out behind the fore wing so it shows under it
        hw = [[s * .016, .0, -.01], [s * .13, -.002, -.06], [s * .1, -.004, -.11], [s * .045, -.004, -.12], [s * .016, .0, -.05]]
        parts.append(chart_part(hw, [(0, 1, 2), (0, 2, 3), (0, 3, 4)], "moth_hind", [(0, 1), (1, .8), (.8, .1), (.4, 0), (0, 0)], f"wing{side}"))
        # feathered antenna: a thin curved card with a comb picture
        pts, uvs = [], []
        for k in range(4):
            t = k / 3
            q = np.array([s * (.006 + .05 * t), .016 + .06 * t - .015 * t * t, .07 + .035 * t])
            wd = .016 * (1 - .7 * t) + .002
            pts += [q - [s * wd * .3, 0, wd], q + [s * wd * .3, 0, wd]]
            uvs += [(0, t), (1, t)]
        ap = Part(pts, [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(3)], ["m_ant"] * 3, "body", smooth=False, chart="comb", flat=True)
        ap.uv_local = [chart_uv("comb", a_, c_) for a_, c_ in uvs]
        parts.append(ap)
    v, f = ellipsoid([0, -.004, -.055], [.021, .019, .045], 8, 5)
    glow = Part(v, f, "m_glow", "body", smooth=True)
    bones = [("root", [0, 0, 0], [0, 0, .06], None), ("body", [0, 0, -.04], [0, 0, .06], "root"),
             ("wingL", [.016, .008, .0], [.17, .016, -.005], "body"), ("wingR", [-.016, .008, .0], [-.17, .016, -.005], "body")]
    return parts, [glow], bones


def moth_clips(arm):
    def flap(t, amp=55, k=1):
        a = amp * wave(t, k)
        return {"wingL": (R("Z", 15 + a),), "wingR": (R("Z", -15 - a),)}

    def fly(t, f):
        p = flap(t, 55, 1)
        p["root"] = (R("X", -8), [0, .02 * wave(t, 1, 1.5), 0])
        return p

    def swoop(t, f):
        # pull back and up, then dive ahead and climb out
        k = smooth(0, .3, t)
        go = smooth(.3, .65, t)
        back = smooth(.65, 1, t)
        p = flap(t, 55 if t < .3 or t > .65 else 15, 3)
        y = .15 * k - .45 * go + .3 * back
        z = -.15 * k + 1.1 * go - .95 * back
        p["root"] = (R("X", -20 * k + 45 * go - 25 * back), [0, y, z])
        return p

    def death(t, f):
        k = smooth(0, .4, t)
        return {"wingL": (R("Z", 80 * k),), "wingR": (R("Z", -80 * k),), "root": (R("Z", 400 * t) @ R("X", 50 * k), [0, -1.0 * t * t, 0])}

    return [("fly", 10, lambda t, f: fly(t, f)), ("swoop", 36, swoop), ("death", 30, death)], ("swoop", 12)


# ---------- gold perch ----------

def perch():
    parts = []
    prof = [(1.15, .03, .02), (1.09, .08, .055), (.97, .14, .095), (.78, .19, .125), (.52, .21, .14), (.22, .21, .135), (-.1, .18, .11), (-.38, .125, .075), (-.58, .075, .045), (-.74, .055, .032)]
    rings = []
    zs = np.r_[np.linspace(1.15, .97, 4), np.linspace(.92, -.74, 16)]
    pz = [p[0] for p in prof[::-1]]
    for z in zs:
        h, w = np.interp(z, pz, [p[1] for p in prof[::-1]]), np.interp(z, pz, [p[2] for p in prof[::-1]])
        q = ring([0, .45, z], [1, 0, 0], [0, 1, 0], w, h, 14, phase=-math.pi / 2)
        rings.append(q)
    v, f = loft(rings)

    def body_cell(c):
        if c[1] < .4 - .25 * max(c[2] - .9, 0):
            return "p_cream"
        if .69 < c[2] < .74:
            return "p_gill"
        if -.6 < c[2] < .58 and ((c[2] + .6) / .18) % 1 < .42 and c[1] > .43:
            return "p_stripe"
        return "p_gold2" if c[1] > .6 else "p_gold"
    spine = chain([("jaw", [0, .4, .9], [0, .41, 1.16]), ("head", [0, .45, .62], [0, .47, 1.1]), ("body", [0, .45, .1], [0, .45, .62]),
                   ("spine1", [0, .45, .1], [0, .45, -.3]), ("spine2", [0, .45, -.3], [0, .45, -.6]), ("tail", [0, .45, -.6], [0, .45, -.82])], 3)

    def body_w(vv):
        out = spine(vv)
        for i, p in enumerate(vv):
            if p[2] > .9 and p[1] < .43:
                out[i] = {"jaw": 1.0}
            elif p[2] > .9:
                out[i] = {"head": 1.0}
        return out
    hz = np.interp(v[:, 2], pz, [p[1] for p in prof[::-1]])
    uvb = np.c_[(1.15 - v[:, 2]) / 1.89, .5 + .5 * (v[:, 1] - .45) / np.maximum(hz, 1e-3)]
    parts.append(chart_part(v, f, "perch_body", uvb, body_w, flat=False, smooth=True))
    for s in (1, -1):
        v, f = ellipsoid([s * .09, .5, .9], [.02, .036, .036], 7, 4)
        parts.append(Part(v, f, "p_eye", "head"))
        v, f = ellipsoid([s * .106, .5, .905], [.008, .017, .017], 5, 3)
        parts.append(Part(v, f, "p_pupil", "head"))
    # sail: jagged rays on the back
    n = 22
    v, uv, f = [], [], []
    for i in range(n + 1):
        u = i / n
        z = .52 - .98 * u
        top = np.interp(z, [p[0] for p in prof[::-1]], [p[1] for p in prof[::-1]]) + .45 - .015
        hgt = (.28 - .12 * u) * (1.0 if i % 2 == 0 else .72) * (.6 + .4 * min(u * 6, 1))
        v += [[0, top, z], [0, top + hgt, z - .05]]
        uv += [(u, 0), (u, 1)]
    for i in range(n):
        f.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    parts.append(chart_part(v, f, "sail", uv, chain([("body", [0, .45, .1], [0, .45, .62]), ("spine1", [0, .45, .1], [0, .45, -.3]), ("spine2", [0, .45, -.3], [0, .45, -.6])], 3)))
    # caudal fin, forked
    v = [[0, .5, -.72], [0, .4, -.72], [0, .79, -1.15], [0, .45, -.97], [0, .11, -1.15], [0, .62, -1.0], [0, .28, -1.0]]
    uv = [(0, 0), (0, 0), (1, 1), (.6, .3), (1, 1), (.7, .6), (.7, .6)]
    parts.append(chart_part(v, [(0, 5, 2), (0, 3, 5), (0, 1, 3), (1, 6, 3), (1, 4, 6)], "sail", uv, "fin"))
    # pectoral, pelvic, anal fins
    for s in (1, -1):
        v = [[s * .11, .42, .7], [s * .12, .44, .62], [s * .3, .38, .5], [s * .26, .3, .54]]
        parts.append(chart_part(v, [(0, 1, 2, 3)], "sail", [(0, 0), (.1, 0), (.6, .9), (.5, .9)], "body"))
        v = [[s * .05, .28, .55], [s * .05, .28, .45], [s * .12, .12, .35]]
        parts.append(chart_part(v, [(0, 1, 2)], "sail", [(0, 0), (.1, 0), (.5, .9)], "body"))
    v = [[0, .34, -.3], [0, .38, -.5], [0, .17, -.52]]
    parts.append(chart_part(v, [(0, 1, 2)], "sail", [(0, 0), (.1, 0), (.5, .9)], "spine2"))
    bones = [("root", [0, 0, 0], [0, 0, .25], None), ("body", [0, .45, .1], [0, .45, .62], "root"), ("head", [0, .45, .62], [0, .47, 1.1], "body"),
             ("jaw", [0, .4, .9], [0, .41, 1.16], "head"), ("spine1", [0, .45, .1], [0, .45, -.3], "body"), ("spine2", [0, .45, -.3], [0, .45, -.6], "spine1"),
             ("tail", [0, .45, -.6], [0, .45, -.82], "spine2"), ("fin", [0, .45, -.75], [0, .45, -1.1], "tail")]
    return parts, [], bones


def perch_clips(arm):
    def bend(t, amp, k=1, lag=.9):
        return {"head": (R("Y", -amp * .3 * wave(t, k)),), "spine1": (R("Y", amp * .5 * wave(t, k, -lag)),), "spine2": (R("Y", amp * wave(t, k, -2 * lag)),),
                "tail": (R("Y", amp * 1.2 * wave(t, k, -3 * lag)),), "fin": (R("Y", amp * 1.3 * wave(t, k, -4 * lag)),)}

    def swim(t, f):
        p = bend(t, 12)
        p["root"] = (None, [.015 * wave(t, 1, 1), .01 * wave(t, 2), 0])
        return p

    def leap(t, f):
        crouch = smooth(0, .2, t) * (1 - smooth(.2, .3, t))
        air = smooth(.2, .8, t)
        arc = math.sin(math.pi * min(max((t - .2) / .6, 0), 1))
        pitch = -35 * arc * (1 - air) + 45 * air * arc
        p = {"root": (R("X", pitch), [0, 1.3 * arc, 1.6 * air]), "spine1": (R("X", -12 * crouch + 10 * arc),), "spine2": (R("X", -18 * crouch + 18 * arc),),
             "tail": (R("X", -20 * crouch + 22 * arc),), "jaw": (R("X", 25 * arc),)}
        return p

    def bite(t, f):
        # tell: mouth gapes, head pulls back, then a snap forward
        open_ = smooth(0, .45, t) * (1 - smooth(.55, .62, t))
        go = smooth(.48, .62, t) * (1 - smooth(.75, 1, t))
        return {"jaw": (R("X", 35 * open_),), "head": (R("X", -10 * open_ + 6 * go),), "root": (None, [0, 0, -.15 * open_ + .7 * go]),
                "spine2": (R("X", -8 * open_),), "tail": (R("X", -10 * open_),)}

    def flee(t, f):
        p = bend(t, 28, 2, 1.1)
        p["body"] = (R("Y", 15),)
        return p

    def hit(t, f):
        k = math.sin(math.pi * t)
        return {"body": (R("Z", 18 * k),), "spine2": (R("Y", 20 * k),), "tail": (R("Y", 25 * k),), "jaw": (R("X", 15 * k),)}

    def death(t, f):
        k = smooth(0, .6, t)
        return {"root": (R("Z", 170 * k), [0, .45 * k * .9 - .1 * k, 0]), "spine2": (R("Y", 15 * k),), "tail": (R("Y", 20 * k),), "jaw": (R("X", 20 * k),)}

    return [("swim", 36, swim), ("leap", 54, leap), ("bite", 30, bite), ("flee", 24, flee), ("hit", 15, hit), ("death", 60, death)], ("bite", 14)


# ---------- build, export, preview ----------
FOES = dict(
    heron=dict(stem="foe_mist_heron", title="MistHeron", build=heron, clips=heron_clips, low=.42, concept="mist-heron", level=39, height=1.65),
    snail=dict(stem="foe_moss_snail", title="MossSnail", build=snail, clips=snail_clips, low=.42, concept="moss-snail", level=40, height=1.1),
    moth=dict(stem="foe_reed_moth", title="ReedMoth", build=moth, clips=moth_clips, low=None, concept="reed-moth", level=37, height=.08),
    perch=dict(stem="foe_gold_perch", title="GoldPerch", build=perch, clips=perch_clips, low=.4, concept="gold-perch", level=41, height=.9),
)


def tri_count(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    n = 0
    for o in objs:
        e = o.evaluated_get(dg)
        m = e.to_mesh()
        m.calc_loop_triangles()
        n += len(m.loop_triangles)
        e.to_mesh_clear()
    return n


def select(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def export(path, objs, anim):
    select(objs)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True, export_animations=anim, export_animation_mode="ACTIONS",
                              export_apply=True, export_yup=True, export_skins=True, export_extras=True, export_texcoords=True, export_normals=True,
                              export_morph=False, export_reset_pose_bones=True, export_optimize_animation_size=True, export_image_format="AUTO")


def build_meshes(key, spec, image, arm=None):
    out = spec["build"]()
    ferns = out[3] if len(out) == 4 else []
    parts, extra, bones = out[:3] if len(out) >= 3 else (out[0], [], out[1])
    arm = arm or armature(spec["title"], bones)
    main = material(spec["title"], image)
    objs = []
    body = mesh_object(spec["title"], parts, main, arm)
    objs.append(body)
    if key == "snail":
        weak = material("WeakSpot", image, emit=.35)
        objs.append(mesh_object("WeakSpot", extra, weak, arm))
        objs.append(mesh_object("Fern", ferns, material("Fern", image, alpha=True), arm))
    if key == "moth":
        glow = material("Glow", image, emit=4.0)
        objs.append(mesh_object("Glow", extra, glow, arm))
    return arm, objs


def build_foe(key, image):
    global DETAIL
    spec = FOES[key]
    DETAIL = 1 if key == "moth" else 2
    arm, objs = build_meshes(key, spec, image)
    arm["level"], arm["height"] = spec["level"], spec["height"]
    clips, strike = spec["clips"](arm)
    for name, frames, fn in clips:
        make_clip(arm, name, frames, fn)
    near = tri_count(objs)
    export(OUT / f"{spec['stem']}.glb", [arm] + objs, True)
    # the far copy: the same skeleton, half the rows and half the points a ring, no clips (as the other foes)
    DETAIL = 1
    LOW_SKIP.clear()
    if key == "moth":
        LOW_SKIP.add("m_ant")
    keep = {o.name: o for o in objs}
    for o in objs:
        o.name += "_near"
    _, lows = build_meshes(key, spec, image, arm)
    low = tri_count(lows)
    export(OUT / f"{spec['stem']}_low.glb", [arm] + lows, False)
    for o in lows:
        bpy.data.objects.remove(o)
    for name, o in keep.items():
        o.name = name
    LOW_SKIP.clear()
    print(f"{key}: near {near} tris, low {low} tris, clips {[c[0] for c in clips]}")
    return arm, objs, clips, strike, near, low


def render_views(key, arm, objs, strike):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE_NEXT"
    sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = sc.render.resolution_y = 480
    sc.render.film_transparent = False
    world = bpy.data.worlds.new("W")
    sc.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (.78, .8, .84, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = .9
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy, sun.data.angle = 3.2, .2
    sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(-35))
    sc.collection.objects.link(sun)
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = "ORTHO"
    cam = bpy.data.objects.new("Cam", cam_data)
    sc.collection.objects.link(cam)
    sc.camera = cam
    lo = np.min([np.array(o.matrix_world @ Vector(c)) for o in objs for c in o.bound_box], 0)
    hi = np.max([np.array(o.matrix_world @ Vector(c)) for o in objs for c in o.bound_box], 0)
    c = (lo + hi) / 2
    size = float((hi - lo).max()) * 1.25
    shots = []
    views = [("front", (math.radians(90), 0, 0), (c[0], c[1] - 20, c[2])), ("side", (math.radians(90), 0, math.radians(90)), (c[0] + 20, c[1], c[2])),
             ("back", (math.radians(90), 0, math.radians(180)), (c[0], c[1] + 20, c[2]))]
    if key == "moth":
        views[2] = ("back", (0, 0, 0), (c[0], c[1], c[2] + 20))  # seen from above: the wings are edge-on from every side
    for name, rot, loc in views:
        cam.rotation_euler, cam.location = rot, loc
        cam_data.ortho_scale = size
        path = WORK / f"{key}_{name}.png"
        sc.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)
        shots.append(path)
    act = bpy.data.actions[strike[0]]
    arm.animation_data.action = act
    sc.frame_set(strike[1])
    bpy.context.view_layer.update()
    lo2 = np.min([np.array(o.matrix_world @ Vector(cc)) for o in objs for cc in o.bound_box], 0)
    hi2 = np.max([np.array(o.matrix_world @ Vector(cc)) for o in objs for cc in o.bound_box], 0)
    cam.rotation_euler = (math.radians(75), 0, math.radians(35))
    d = Vector((0, 0, 1))
    d.rotate(cam.rotation_euler)
    target = Vector(c)
    cam.location = target + d * 20
    cam_data.ortho_scale = size * 1.6
    path = WORK / f"{key}_strike.png"
    sc.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    shots.append(path)
    arm.animation_data.action = None
    return shots


def main():
    WORK.mkdir(parents=True, exist_ok=True)
    keys = [k for k in ARGS if k in FOES] or list(FOES)
    pic = paint_picture()
    report = []
    for key in keys:
        clear()
        image = bpy.data.images.new("newfoes_atlas", SIZE, SIZE)
        image.pixels.foreach_set(pic.astype(np.float32).ravel())
        image.file_format = "PNG"
        image.filepath_raw = str(WORK / "newfoes_atlas.png")
        image.save()
        image.pack()
        arm, objs, clips, strike, near, low = build_foe(key, image)
        if "nopreview" not in ARGS:
            render_views(key, arm, objs, strike)
        report.append(f"{key} near {near} low {low} clips {[c[0] for c in clips]}")
    print("\n".join(report))


main()
