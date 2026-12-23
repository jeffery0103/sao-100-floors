"""The town's cats and dogs after the accepted sheet $F024_WORK_DIR/concept/pets/ (團子 tuanzi, 夜墨 yemo, 灰灰 huihui;
麥穗 maisui, 小魚 xiaoyu).

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_pets.py

pet_<name>.glb: one low mesh (under 1,920 triangles), all five on one shared 512 picture, a skeleton of 28 joints
and the clips Idle, Walk and Sit, which stay in place (Walk goes at extras.speed m/s).
Axes as in glTF and floor_024_rig.py: X to the animal's left, Y up, +Z forward; the origin is on the ground under the body.
Bodies are Blender metaballs, decimated; ears, the bell and the tag are added shapes. Eyes, noses and coats are painted
into the picture from the place and the normal of every texel.
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from floor_024_creature import jpeg, raster  # noqa: E402
from floor_024_rig import FPS, Pose, Rig, aim, blend, four, keys, lag, reach, roll_over, rx, rz, skinned, step, turn, write_glb  # noqa: E402

ROOT = HERE.parent
OUT = ROOT / "docs/demos/floor-024"
WORK = ROOT / "work"
TAU = 2 * math.pi
SIZE = 512
BODY_TRIS = 1750
GROW = 1 / .575            # metaball radius for a surface radius of 1 (stiffness 2, threshold .6)
X = np.array([1.0, 0, 0])


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def ease(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def hexc(code):
    return np.array([int(code[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def mix(a, b, k):
    k = np.asarray(k, float)
    return a + (b - a) * (k[..., None] if np.ndim(k) else k)


def to_blender(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def to_gltf(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)


def noise3(p, scale, seed=0):
    """Smooth noise in space, about 0 to 1."""
    dice = np.random.default_rng(seed)
    out = np.zeros(len(p))
    for k in range(4):
        d = unit(dice.normal(size=3))
        out += np.sin(p @ d * scale * (1.7 ** k) + dice.uniform(0, TAU)) / (1.6 ** k)
    return .5 + .25 * out


# =====================================================================================================================
# The animals. Places in metres, glTF axes. Each leg is found from the heights of hips and chest.
# =====================================================================================================================

PETS = {
    "tuanzi": dict(
        kind="cat", hip=(.17, -.10), chest=(.19, .09), neck=(.25, .145), head=(.30, .185), head_r=(.084, .076, .074),
        chest_r=(.068, .078, .080), belly_r=(.073, .072, .090), hip_r=(.066, .074, .072), cheeks=(.046, .272, .190, .044),
        muzzle=((0, .279, .245), (.030, .022, .020)), fore_x=.040, hind_x=.044, legs=(.026, .019, (.022, .015, .030)),
        tail=[(0, .20, -.15), (0, .25, -.20), (0, .32, -.215), (0, .38, -.20), (0, .415, -.165)], tail_r=[.022, .021, .020, .019, .017],
        ear=dict(base=(.046, .345, .170), tip=(.070, .418, .158), wide=.052, thick=.012),
        eye=dict(at=(.034, .306, .246), size=(.020, .024), iris=("6E8A2E", "C8D870"), cat=True),
        sit_tail="curl", nose=(0, .289, .265), gait=dict(time=.72, travel=.15, lift=.035)),
    "yemo": dict(
        kind="cat", hip=(.21, -.13), chest=(.23, .11), neck=(.30, .165), head=(.35, .205), head_r=(.066, .062, .066),
        chest_r=(.056, .074, .080), belly_r=(.052, .062, .090), hip_r=(.056, .068, .068), cheeks=(.034, .330, .212, .030),
        muzzle=((0, .333, .257), (.024, .019, .022)), fore_x=.034, hind_x=.036, legs=(.021, .015, (.018, .012, .026)),
        tail=[(0, .225, -.17), (0, .185, -.26), (0, .145, -.35), (0, .150, -.44), (0, .205, -.505)], tail_r=[.017, .016, .015, .014, .013],
        ear=dict(base=(.036, .393, .195), tip=(.056, .470, .182), wide=.050, thick=.010),
        eye=dict(at=(.027, .356, .257), size=(.017, .018), iris=("B08A10", "F2D640"), cat=True),
        sit_tail="curl", nose=(0, .340, .278), collar=dict(color="B03A2E", at=.36, bell=True), gait=dict(time=.80, travel=.18, lift=.04)),
    "huihui": dict(
        kind="cat", hip=(.20, -.15), chest=(.22, .12), neck=(.30, .18), head=(.34, .225), head_r=(.080, .072, .072),
        chest_r=(.084, .094, .094), belly_r=(.088, .084, .110), hip_r=(.084, .090, .085), cheeks=(.050, .312, .228, .045),
        ruff=((0, .250, .180), (.070, .070, .050)),
        muzzle=((0, .322, .288), (.030, .022, .022)), fore_x=.050, hind_x=.052, legs=(.031, .023, (.026, .017, .032)),
        tail=[(0, .225, -.20), (0, .210, -.30), (0, .190, -.40), (0, .180, -.49), (0, .190, -.56)], tail_r=[.034, .039, .041, .040, .034],
        ear=dict(base=(.045, .390, .210), tip=(.064, .462, .200), wide=.056, thick=.012, tuft=True),
        eye=dict(at=(.033, .345, .284), size=(.019, .019), iris=("8A9A30", "D8E070"), cat=True),
        sit_tail="curl", nose=(0, .330, .309), gait=dict(time=.84, travel=.18, lift=.04)),
    "maisui": dict(
        kind="dog", hip=(.22, -.13), chest=(.25, .12), neck=(.33, .18), head=(.38, .22), head_r=(.093, .086, .084),
        chest_r=(.084, .094, .100), belly_r=(.084, .084, .110), hip_r=(.084, .090, .085), cheeks=(.052, .350, .240, .040),
        ruff=((0, .255, .195), (.068, .080, .050)),
        muzzle=((0, .352, .295), (.044, .036, .042)), fore_x=.050, hind_x=.052, legs=(.033, .026, (.028, .019, .036)),
        tail=[(0, .265, -.16), (0, .335, -.19), (0, .395, -.165), (0, .410, -.11), (0, .375, -.085)], tail_r=[.034, .044, .046, .042, .030],
        ear=dict(base=(.058, .432, .205), tip=(.100, .315, .215), wide=.066, thick=.016, flop=True),
        eye=dict(at=(.040, .393, .288), size=(.020, .022), iris=("4A2A14", "A06A34"), cat=False),
        nose=(0, .372, .337), tongue=True, bandana=dict(color="B8442C"), gait=dict(time=.70, travel=.19, lift=.045)),
    "xiaoyu": dict(   # a border collie: long muzzle, ears up with the tips folded over, a ruff, a long brush of a tail
        kind="dog", tris=1722, hip=(.33, -.21), chest=(.36, .16), neck=(.45, .235), head=(.515, .29), head_r=(.065, .068, .084),
        chest_r=(.080, .110, .112), belly_r=(.074, .090, .135), hip_r=(.076, .094, .092), cheeks=(.039, .490, .305, .040),
        ruff=((0, .390, .235), (.088, .104, .078)),
        fluff=[((0, .475, .225), (.074, .074, .062)), ((0, .272, -.02), (.058, .052, .150)), ((.052, .285, -.235), (.040, .066, .062)),
               ((0, .445, .275), (.064, .060, .050))],
        muzzle=((0, .492, .380), (.036, .040, .074)), snout=((0, .488, .444), (.027, .028, .037)),
        fore_x=.054, hind_x=.056, legs=(.041, .029, (.030, .019, .040)),
        tail=[(0, .335, -.265), (0, .265, -.335), (0, .195, -.385), (0, .150, -.455), (0, .170, -.540)], tail_r=[.030, .046, .054, .052, .034],
        ear=dict(base=(.040, .556, .266), tip=(.058, .652, .272), wide=.070, thick=.030, fold=.72, on_head=True),
        eye=dict(at=(.030, .523, .352), size=(.016, .018), iris=("4A2A16", "9A6232"), cat=False),
        sit_tail="curl", nose=(0, .497, .478), collar=dict(color="3A9A98", at=.40, tag=True, width=.013), gait=dict(time=.70, travel=.25, lift=.05)),
}
NAMES = list(PETS)


def joints(s):
    """Rows of (name, parent, place) for one animal."""
    (hy, hz), (cy, cz) = s["hip"], s["chest"]
    body = cz - hz
    fx, hx = s["fore_x"], s["hind_x"]
    paw = s["legs"][2][1] * .8
    rows = [("root", None, (0, 0, 0)), ("hips", "root", (0, hy, hz)), ("spine", "hips", (0, (hy + cy) / 2 + .008, (hz + cz) / 2)), ("chest", "spine", (0, cy, cz)),
            ("neck", "chest", (0, *s["neck"])), ("head", "neck", (0, *s["head"]))]
    t = s["tail"]
    for i in range(4):
        rows.append((f"tail{i + 1}", "hips" if i == 0 else f"tail{i}", t[i]))
    side = [("ear", "head", s["ear"]["base"]),
            ("foreA", "chest", (fx, cy - .005, cz)), ("foreB", "foreA", (fx, cy * .52, cz - .10 * body)), ("foreC", "foreB", (fx, cy * .15, cz - .02 * body)),
            ("foreD", "foreC", (fx, paw, cz + .03 * body)),
            ("hindA", "hips", (hx, hy - .01, hz + .02 * body)), ("hindB", "hindA", (hx, hy * .58, hz + .14 * body)), ("hindC", "hindB", (hx, hy * .26, hz - .10 * body)),
            ("hindD", "hindC", (hx, paw, hz - .03 * body))]
    for tag, k in (("L", 1), ("R", -1)):
        for n, parent, (x, y, z) in side:
            rows.append((n + tag, parent if parent in ("head", "chest", "hips") else parent + tag, (x * k, y, z)))
    return rows


def segments(rig, s):
    """For skinning: a piece of line for every joint, from it to its child (or a little on)."""
    at = dict(zip(rig.names, rig.at))
    nose = np.array(s.get("snout", s["muzzle"])[0], float)
    tip = dict(head=nose if nose[2] > at["head"][2] + s["head_r"][2] * .8 else at["head"] + [0, 0, s["head_r"][2] * .8], tail4=np.array(s["tail"][4], float))
    out = {}
    for i, n in enumerate(rig.names):
        kids = [rig.names[k] for k, p in enumerate(rig.parent) if p == i and not rig.names[k].startswith(("ear", "fore", "hind", "tail"))]
        if n == "root":
            continue
        if n in tip:
            end = tip[n]
        elif n.startswith("ear"):
            e = s["ear"]
            end = np.array(e["tip"]) * [1 if n.endswith("L") else -1, 1, 1]
        elif n[:-1] in ("foreD", "hindD"):
            end = at[n] + [0, -.005, .03]
        elif n[:-1] in ("foreA", "foreB", "foreC", "hindA", "hindB", "hindC"):
            nxt = {"A": "B", "B": "C", "C": "D"}[n[-2]]
            end = at[n[:-2] + nxt + n[-1]]
        elif n.startswith("tail"):
            end = at[f"tail{int(n[4]) + 1}"]
        elif kids:
            end = at[kids[0]]
        else:
            end = at[n]
        out[n] = (at[n], end)
    return out


# =====================================================================================================================
# Shapes
# =====================================================================================================================

def ball(mb, c, r, kind="ELLIPSOID", along=None, stiff=2.0):
    e = mb.elements.new()
    e.type = kind
    e.stiffness = stiff
    if kind == "CAPSULE":
        a, b = to_blender(along[0]), to_blender(along[1])
        d = b - a
        e.co = tuple((a + b) / 2)
        e.size_x = np.linalg.norm(d) / 2
        e.radius = r * GROW
        q = rot_x_to(d)
        e.rotation = q
    else:
        e.co = tuple(to_blender(c))
        r = np.broadcast_to(np.asarray(r, float), 3)
        rb = np.array([r[0], r[2], r[1]])   # glTF x, z, y radii -> Blender x, y, z
        e.radius = rb.max() * GROW
        e.size_x, e.size_y, e.size_z = rb / rb.max()
    return e


def rot_x_to(d):
    """A quaternion (w, x, y, z) that turns +X onto d."""
    d = unit(d)
    a = np.array([1.0, 0, 0])
    v = np.cross(a, d)
    c = a @ d
    if np.linalg.norm(v) < 1e-8:
        return (1, 0, 0, 0) if c > 0 else (0, 0, 0, 1)
    w = 1 + c
    q = np.array([w, *v])
    return tuple(q / np.linalg.norm(q))


def body_mesh(name, s, rig):
    at = dict(zip(rig.names, rig.at))
    mb = bpy.data.metaballs.new(name)
    mb.resolution = .0065
    mb.threshold = .6
    (hy, hz), (cy, cz) = s["hip"], s["chest"]
    ball(mb, (0, cy, cz), s["chest_r"])
    ball(mb, (0, (hy + cy) / 2 - .004, (hz + cz) / 2), s["belly_r"])
    ball(mb, (0, hy, hz), s["hip_r"])
    ball(mb, None, min(s["chest_r"][:2]) * .62, "CAPSULE", ((0, cy + .01, cz + .01), (0, *s["neck"])))
    ball(mb, (0, *s["head"]), s["head_r"])
    cx, cyy, czz, cr = s["cheeks"]
    for k in (1, -1):
        ball(mb, (cx * k, cyy, czz), cr)
    c, r = s["muzzle"]
    ball(mb, c, r)
    if "ruff" in s:
        ball(mb, *s["ruff"])
    if "snout" in s:
        ball(mb, *s["snout"])
    for c, r in s.get("fluff", []):
        for k in ((1, -1) if c[0] else (1,)):
            ball(mb, (c[0] * k, c[1], c[2]), r)
    up, low, (px, py, pz) = s["legs"]
    for k in (1, -1):
        for limb in ("fore", "hind"):
            a, b, c2, d = (at[f"{limb}{j}{'L' if k > 0 else 'R'}"] for j in "ABCD")
            ball(mb, None, up, "CAPSULE", (a + [0, .01, 0], b))
            ball(mb, None, (up + low) / 2, "CAPSULE", (b, c2))
            ball(mb, None, low, "CAPSULE", (c2, d + [0, .004, 0]))
            ball(mb, d + [0, 0, .006], (px, py, pz))
            if limb == "hind":
                ball(mb, (a + b) / 2 + [-k * .004, .01, .0], (up * 1.25, up * 1.5, up * 1.35))
    t, tr = np.array(s["tail"], float), s["tail_r"]
    for i in range(len(t) - 1):
        ball(mb, None, (tr[i] + tr[i + 1]) / 2, "CAPSULE", (t[i], t[i + 1]))
    obj = bpy.data.objects.new(name, mb)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    bpy.data.objects.remove(obj)
    mesh_obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(mesh_obj)
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    dec = mesh_obj.modifiers.new("dec", "DECIMATE")
    dec.ratio = s.get("tris", BODY_TRIS) / tris
    tri = mesh_obj.modifiers.new("tri", "TRIANGULATE")
    apply(mesh_obj, dec, tri)
    return mesh_obj


def apply(obj, *mods):
    bpy.context.view_layer.objects.active = obj
    for m in mods:
        bpy.ops.object.modifier_apply(modifier=m.name)


def shape(name, points, faces, group):
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_blender(points).tolist(), [], faces)
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    obj.vertex_groups.new(name=group).add(list(range(len(points))), 1.0, "REPLACE")
    return obj


def ring_tube(path, wide, thick, ahead, sides=6, tip=True, carry=False):
    """Rings along a path, each an ellipse `wide` across and `thick` along `ahead`. Returns points and faces.
    carry: `ahead` holds for the first ring and is turned with the path after it (for a tip that folds over)."""
    path = np.asarray(path, float)
    d = unit(np.gradient(path, axis=0))
    pts = []
    f = unit(ahead - d[0] * (ahead @ d[0]))
    for i, (p, dd, w, t) in enumerate(zip(path, d, wide, thick)):
        if carry and i:
            axis = np.cross(d[i - 1], dd)
            if np.linalg.norm(axis) > 1e-8:
                f = about(axis, math.acos(np.clip(d[i - 1] @ dd, -1, 1))) @ f
            f = unit(f - dd * (f @ dd))
        else:
            f = unit(ahead - dd * (ahead @ dd))
        sd = np.cross(dd, f)
        for a in np.linspace(0, TAU, sides, endpoint=False):
            pts.append(p + sd * w * math.cos(a) + f * t * math.sin(a))
    faces = []
    for i in range(len(path) - 1):
        for j in range(sides):
            n = (j + 1) % sides
            faces.append([i * sides + j, i * sides + n, (i + 1) * sides + n, (i + 1) * sides + j])
    if tip:
        pts.append(path[-1] + d[-1] * .004)
        last = len(path) - 1
        faces += [[last * sides + j, last * sides + (j + 1) % sides, len(pts) - 1] for j in range(sides)]
    pts.append(path[0] - d[0] * .004)
    faces += [[(j + 1) % sides, j, len(pts) - 1] for j in range(sides)]
    return np.array(pts), faces


def ears(name, s):
    e, out = s["ear"], []
    for tag, k in (("L", 1), ("R", -1)):
        base, tip = np.array(e["base"]) * [k, 1, 1], np.array(e["tip"]) * [k, 1, 1]
        if e.get("flop"):
            path = [base, base + [k * .032, .002, 0], base + [k * .046, -.027, .004], base + [k * .048, -.072, .008], tip]
            wide = [e["wide"] * .40, e["wide"] * .48, e["wide"] * .52, e["wide"] * .52, e["wide"] * .34]
            ahead = np.array([k * 1.0, 0, .15])
        elif e.get("fold"):
            # a straight triangle rooted inside the head; only the last part bends forwards, about half a right angle
            d, u = tip - base, e["fold"]
            bend = base + d * u
            over = unit(unit(d) * .6 + unit(np.array([k * .15, -.1, 1.0])) * .8)
            path = [base - d * .10, base + d * .3, base + d * .55, bend, bend + over * np.linalg.norm(d) * (1 - u)]
            wide = [e["wide"] * .5, e["wide"] * .43, e["wide"] * .33, e["wide"] * .22, .003]
            ahead = np.array([k * .35, 0, 1.0])
            thick = [e["thick"] * v for v in (1, .85, .65, .45, .25)]
        else:
            path = [base + (tip - base) * t for t in (0, .35, .7, 1)]
            wide = [e["wide"] / 2, e["wide"] * .38, e["wide"] * .2, .002]
            ahead = np.array([0, 0, 1.0])
        if not e.get("fold"):
            thick = [e["thick"]] * (len(path) - 1) + [e["thick"] * .4]
        pts, faces = ring_tube(path, wide, thick, ahead, 6, carry=bool(e.get("fold")))
        if e.get("tuft"):
            more, f2 = ring_tube([tip - (tip - base) * .05, tip + (tip - base) * .30], [.006, .001], [.003, .001], np.array([0, 0, 1.0]), 4)
            faces += [[v + len(pts) for v in f_] for f_ in f2]
            pts = np.r_[pts, more]
        out.append(shape(f"{name}_ear{tag}", pts, faces, "ear" + tag))
    return out


def trinkets(name, s, rig):
    """The bell on a black cat's collar, the tag on the dog's."""
    out = []
    c = s.get("collar")
    if not c:
        return out
    at = dict(zip(rig.names, rig.at))
    neck, chest = at["neck"], at["chest"]
    spot = chest + (neck - chest) * .55 + [0, -.045, .045] if s["kind"] == "cat" else chest + (neck - chest) * .45 + [0, -.035, .07]
    r = .011 if c.get("bell") else .012
    a = np.linspace(0, TAU, 8, endpoint=False)
    if c.get("bell"):
        rows = [(0, -1), (.7, -.7), (1, 0), (.85, .5), (.4, .9)]
        pts = [spot + [r * x * math.cos(t), r * y, r * x * math.sin(t)] for x, y in rows for t in a]
    else:
        rows = [(0, -1), (.9, -.4), (.9, .4), (0, 1)]
        pts = [spot + [r * x * math.cos(t), r * y, .004 * math.sin(t)] for x, y in rows for t in a]
    faces = [[i * 8 + j, i * 8 + (j + 1) % 8, (i + 1) * 8 + (j + 1) % 8, (i + 1) * 8 + j] for i in range(len(rows) - 1) for j in range(8)]
    pts = np.array(pts)
    out.append(shape(f"{name}_charm", pts, faces, "neck"))
    s["_charm"] = (spot, r)
    return out


# =====================================================================================================================
# Painting
# =====================================================================================================================

def stripes_mask(p, count, slant=0.0, seed=0, width=.35):
    """Tabby stripes across the body and round the legs and tail."""
    k = np.sin(p[:, 2] * count * TAU + p[:, 1] * slant * TAU + 2.2 * noise3(p, 18, seed))
    return ease(1 - width, 1 - width * .5, k)


def anime_eye(p, n, s, out):
    e = s["eye"]
    ex, ey = e["size"]
    dark, light = hexc(e["iris"][0]), hexc(e["iris"][1])
    for k in (1, -1):
        c = np.array(e["at"]) * [k, 1, 1]
        face = unit(np.array([k * .45, .05, 1.0]))
        right = unit(np.cross([0, 1.0, 0], face))
        up = np.cross(face, right)
        d = p - c
        a, b = (d @ right) * k, d @ up
        near = (d @ face > -.02) & (n @ face > .2)
        r = np.hypot(a / ex, b / ey)
        lid = ease(1.04, 1.0, r) * near
        out[:] = mix(out, hexc("2A1E1E"), ease(1.22 + .16 * (b > 0) * ease(0, ey, b), 1.12, r) * near)
        iris = mix(np.broadcast_to(light, (len(p), 3)), dark, ease(-.6 * ey, .7 * ey, b))
        iris = mix(iris, dark * .6, .5 * ease(.7, 1.0, r))
        out[:] = mix(out, iris, lid)
        if e["cat"]:
            pupil = ease(1.08, .92, np.hypot(a / (ex * .36), b / (ey * .82)))
        else:
            pupil = ease(1.05, .95, np.hypot(a / (ex * .52), b / (ey * .55)))
        out[:] = mix(out, hexc("120C0C"), pupil * lid)
        shine = np.maximum(ease(.30, .22, np.hypot(a / ex + .30, b / ey - .38)), .9 * ease(.15, .10, np.hypot(a / ex - .30, b / ey + .35)))
        out[:] = mix(out, np.ones(3), shine * lid)
    return out


def nose_mouth(p, n, s, out):
    c = np.array(s["nose"])
    cat = s["kind"] == "cat"
    fr = n[:, 2] > .2
    x, y = p[:, 0], p[:, 1] - c[1]
    w = .010 if cat else .016
    tri = ease(.0015, 0, np.maximum(np.abs(x) - w * ease(-w * 1.1, w * .4, y), np.abs(y) - w * .6)) * fr * (np.abs(p[:, 2] - c[2]) < .03)
    out[:] = mix(out, hexc("E0868A" if cat else "231C1E"), tri)
    line = hexc("5A3A36" if cat else "2A2224")
    drop = .010 if cat else .014
    stem = ease(.0016, .0006, np.abs(x)) * (y < -w * .4) * (y > -w * .4 - drop)
    curve_ = np.abs(y - (-w * .4 - drop + .004 - .005 * (1 - ((np.abs(x) - .008) / .008) ** 2)))
    mouth = ease(.0018, .0006, curve_) * (np.abs(x) < .018) * (y < -w * .4)
    near = fr * (np.abs(p[:, 2] - c[2]) < .035)
    out[:] = mix(out, line, np.clip(stem + mouth, 0, 1) * near)
    if s.get("tongue"):
        t = ease(.0025, 0, np.hypot(x / .011, (y + w * .4 + drop + .016) / .012) * .011 - .011) * near
        out[:] = mix(out, hexc("E0707A"), t)
    return out


def coat(name, s, rig, p, n):
    """The colour of every texel."""
    at = dict(zip(rig.names, rig.at))
    head, chest, hips = at["head"], at["chest"], at["hips"]
    belly = ease(-.1, -.55, n[:, 1]) * (p[:, 1] < chest[1] + .02)
    low = ease(.11, .06, p[:, 1]) * (np.abs(p[:, 0]) > .015)
    face_front = (p[:, 2] > head[2] + .01) & (np.linalg.norm(p - head, axis=1) < .14)
    muzzle_c, muzzle_r = np.array(s["muzzle"][0]), np.array(s["muzzle"][1])
    muzzle = ease(1.25, 1.0, np.linalg.norm((p - muzzle_c) / muzzle_r, axis=1))
    if "snout" in s:
        muzzle = np.maximum(muzzle, ease(1.3, 1.0, np.linalg.norm((p - s["snout"][0]) / np.array(s["snout"][1]), axis=1)))
    chin = ease(-.05, -.6, n[:, 1]) * (np.linalg.norm(p - head, axis=1) < .12) * (p[:, 2] > head[2] - .02) * (p[:, 1] < s["nose"][1] - .005)
    off_head = np.maximum(ease(1.25, 1.45, np.linalg.norm((p - head) / np.array(s["head_r"]), axis=1)), ease(head[2] - .03, head[2] - .07, p[:, 2]))
    chest_front = ease(.2, .7, n[:, 2]) * (p[:, 1] < at["neck"][1] + .01) * (p[:, 1] > chest[1] - .10) * (p[:, 2] > chest[2])
    tail = np.array(s["tail"], float)
    tail_tip = ease(.05, .01, np.linalg.norm(p - tail[-1], axis=1))
    grain = noise3(p, 90, 3)
    ear_in = np.zeros(len(p))
    e = s["ear"]
    for k in (1, -1):
        base, tip = np.array(e["base"]) * [k, 1, 1], np.array(e["tip"]) * [k, 1, 1]
        d = tip - base
        t = np.clip((p - base) @ d / (d @ d), 0, 1)
        far = np.linalg.norm(p - base - t[:, None] * d, axis=1)
        inside = (far < e["wide"] * .6) & ((p - head) @ unit(d) > 0)
        facing = n @ (np.array([k * .25, 0, 1.0]) if not e.get("flop") else np.array([-k * 1.0, 0, 0])) > .15
        top = min(e.get("fold", 1.0), .9)
        ear_in = np.maximum(ear_in, inside * facing * ease(top, top - .3, t) * ease(.0, .15, t))
    if name == "tuanzi":
        orange, dark, white = hexc("EE9A44"), hexc("C46A22"), hexc("FAF4EA")
        out = mix(np.broadcast_to(orange, p.shape), orange * 1.08, grain)
        out = mix(out, dark, .85 * stripes_mask(p, 13, .6, 1, .32) * ease(.1, .5, n[:, 1] + .6) * (p[:, 1] > .09) * off_head)
        m = (p[:, 2] > head[2]) & (p[:, 1] > head[1] + .02)
        out = mix(out, dark, .8 * m * ease(.004, .0, np.abs(np.abs(p[:, 0]) - .012 - .3 * (p[:, 1] - head[1] - .02))))
        white_k = np.clip(belly * 1.2 + low + chest_front + muzzle + chin + tail_tip, 0, 1)
        out = mix(out, white, white_k)
        ear_color = hexc("F2A0A0")
    elif name == "yemo":
        black = hexc("24222C")
        out = mix(np.broadcast_to(black, p.shape), hexc("3A3850"), .6 * ease(.4, .9, n[:, 1]) * grain)
        ear_color = hexc("5A4048")
    elif name == "huihui":
        grey, dark, light = hexc("9C9CA0"), hexc("4A4A50"), hexc("DCDAD4")
        out = mix(np.broadcast_to(grey, p.shape), grey * 1.1, grain)
        out = mix(out, dark, .85 * stripes_mask(p, 11, .4, 2, .34) * ease(.1, .5, n[:, 1] + .6) * off_head)
        m = (p[:, 2] > head[2]) & (p[:, 1] > head[1] + .02)
        out = mix(out, dark, .7 * m * ease(.004, .0, np.abs(np.abs(p[:, 0]) - .010 - .3 * (p[:, 1] - head[1] - .02))))
        out = mix(out, light, np.clip(belly + chest_front * .9 + muzzle * .9 + chin * .7, 0, 1))
        tail_rings = ease(.55, .75, np.sin(np.linalg.norm(p - tail[0], axis=1) * 50)) * (np.linalg.norm(p - tail[2], axis=1) < .2)
        out = mix(out, dark, .8 * tail_rings)
        ear_color = hexc("E8B0AC")
    elif name == "maisui":
        cream, tan, white = hexc("F4E6CA"), hexc("D69A52"), hexc("FCF6EC")
        out = mix(np.broadcast_to(cream, p.shape), cream * .97, grain)
        patches = ease(.58, .66, noise3(p, 9, 5)) * (p[:, 1] > .2) * ease(.0, .3, n[:, 1] + .3)
        cap = (np.linalg.norm(p - head, axis=1) < .14) & ~(np.abs(p[:, 0]) < .014 + .25 * np.clip(head[1] + .07 - p[:, 1], 0, 1))
        cap = cap * ease(head[1] - .03, head[1] + .01, p[:, 1])
        ear_all = np.zeros(len(p))
        for k in (1, -1):
            ear_all = np.maximum(ear_all, ease(.07, .05, np.linalg.norm(p - (np.array(e["base"]) * [k, 1, 1] + np.array(e["tip"]) * [k, 1, 1]) / 2, axis=1)))
        out = mix(out, tan, np.clip(patches + cap + ear_all, 0, 1))
        out = mix(out, white, np.clip(muzzle + chin * .6, 0, 1))
        # the bandana: a red triangle hanging from the neck over the chest
        nk = at["neck"]
        y0 = nk[1] - .02
        band = (p[:, 1] < y0 + .02) & (p[:, 1] > y0 - .015 - .07 * (1 - np.clip(np.abs(p[:, 0]) / .07, 0, 1))) & (p[:, 2] > chest[2] - .02) & (n[:, 1] < .6)
        ring = (np.abs(p[:, 1] - (y0 + .005 + .5 * (p[:, 2] - nk[2]) * -.2)) < .016) & (np.linalg.norm(p[:, [0, 2]] - nk[[0, 2]], axis=1) < .11)
        red = mix(hexc("B8442C"), hexc("8E2E1E"), .5 * ease(.5, .9, noise3(p, 40, 9)))
        out = mix(out, red, np.clip(band + ring, 0, 1))
        leaf = ease(.004, .0, np.abs(np.hypot(p[:, 0], p[:, 1] - (y0 - .045)) - .018)) * band * (np.abs(p[:, 0]) < .03)
        out = mix(out, hexc("E8C070"), leaf)
        ear_color = hexc("C8885A")
    else:  # xiaoyu
        black, white = hexc("26232A"), hexc("F8F6F2")
        out = mix(np.broadcast_to(black, p.shape), hexc("3A3640"), .5 * ease(.4, .9, n[:, 1]) * grain)
        # a narrow blaze down the brow that opens onto a white muzzle; a white ruff, chest, belly, legs and tail tip
        blaze = ease(.003, 0, np.abs(p[:, 0]) - .007 - .55 * np.clip(head[1] + .01 - p[:, 1], 0, .2)) * (p[:, 2] > head[2] - .01) * (np.linalg.norm(p - head, axis=1) < .2)
        nk = at["neck"]
        ruff = ease(.03, -.01, p[:, 1] - nk[1]) * ease(chest[1] - .06, chest[1] - .02, p[:, 1]) * ease(chest[2] - .10, chest[2] - .04, p[:, 2])
        ruff = ruff * np.maximum(ease(-.3, .2, n[:, 2]), ease(nk[1] - .03, nk[1] + .01, p[:, 1]) * ease(.10, .3, -n[:, 1] + .5))
        legs = ease(.215, .17, p[:, 1]) * (p[:, 2] > hips[2] - .045)
        tip_ = ease(.11, .07, np.linalg.norm(p - tail[-1], axis=1))
        out = mix(out, white * .97, np.clip(blaze + muzzle + chin + ruff + belly + legs + tip_, 0, 1))
        ear_color = hexc("6A5050")
    if s.get("collar"):
        c = s["collar"]
        nk, ch = at["neck"], at["chest"]
        mid = ch + (nk - ch) * (.55 if s["kind"] == "cat" else .45)
        axis = unit(nk - ch)
        band = ease(c.get("width", .008), c.get("width", .008) * .62, np.abs((p - mid) @ axis))
        out = mix(out, hexc(c["color"]), band)
        if "_charm" in s:
            spot, r = s["_charm"]
            charm = ease(r * 1.6, r * 1.2, np.linalg.norm(p - spot, axis=1))
            metal = hexc("D8B040") if c.get("bell") else hexc("F2D040")
            out = mix(out, mix(metal * .7, metal * 1.2, ease(-.2, .8, n[:, 1])), charm)
    out = mix(out, ear_color, ear_in)
    out = anime_eye(p, n, s, out)
    out = nose_mouth(p, n, s, out)
    # a soft drawn shade: underside darker, a rim of light on top
    out = out * (1 - .22 * ease(.1, -.7, n[:, 1]))[:, None]
    return np.clip(out, 0, 1)


# =====================================================================================================================
# Building one animal
# =====================================================================================================================

def charts(i):
    """(face, body) rectangles in pixels for animal i."""
    face = (i * 128, 0, 128, 128) if i < 4 else (352, 352, 128, 128)
    body = (i * 170, 128, 170, 192) if i < 3 else ((i - 3) * 170, 320, 170, 192)
    return face, body


def make_mesh(i, name):
    s = PETS[name]
    rig = Rig(joints(s))
    s["_tip"] = np.array(s["tail"][4], float) - s["tail"][3]
    parts = [body_mesh(name, s, rig)] + ears(name, s) + trinkets(name, s, rig)
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = parts[0]
    me = obj.data
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.quads_convert_to_tris()
    bpy.ops.object.mode_set(mode="OBJECT")
    # the face: polygons on the front of the head, mapped flat from the front
    centre = to_gltf(np.array([p.center[:] for p in me.polygons]))
    normal = to_gltf(np.array([p.normal[:] for p in me.polygons]))
    head = np.array(rig.at[rig.index["head"]])
    groups = {g.index: g.name for g in obj.vertex_groups}
    extra = np.zeros(len(me.vertices), bool)
    for v in me.vertices:
        if v.groups:
            extra[v.index] = True
    poly_extra = np.array([extra[list(p.vertices)].any() for p in me.polygons])
    r = np.array(s["head_r"])
    face = np.linalg.norm((centre - head) / (r * [1.35, 1.35, 1.6]), axis=1) < 1.25
    if "snout" in s:
        face |= np.linalg.norm((centre - s["muzzle"][0]) / (np.array(s["muzzle"][1]) * 1.5), axis=1) < 1
        face |= np.linalg.norm((centre - s["snout"][0]) / (np.array(s["snout"][1]) * 1.5), axis=1) < 1
    face &= (normal[:, 2] > .25) & (centre[:, 2] > head[2] - .005) & ~poly_extra
    for p, f in zip(me.polygons, face):
        p.select = not f
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.03, area_weight=0, correct_aspect=False, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.zeros(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    loop_v = np.array([l.vertex_index for l in me.loops])
    pts = to_gltf(np.array([v.co[:] for v in me.vertices]))
    nrm = np.zeros((len(me.vertices), 3))
    for v in me.vertices:
        nrm[v.index] = v.normal[:]
    nrm = unit(to_gltf(nrm))
    loop_face = np.zeros(len(me.loops), bool)
    for p, f in zip(me.polygons, face):
        loop_face[p.loop_start:p.loop_start + p.loop_total] = f
    (fx, fy, fw, fh), (bx, by, bw, bh) = charts(i)
    fp = pts[loop_v[loop_face]]
    lo, hi = fp[:, :2].min(0), fp[:, :2].max(0)
    span = (hi - lo).max()
    mid = (hi + lo) / 2
    flat = (fp[:, :2] - mid) / span + .5        # x to the animal's left goes to the right of the picture: seen from the front
    gap = 3
    pix = np.zeros((len(me.loops), 2))
    pix[loop_face] = np.c_[fx + gap + flat[:, 0] * (fw - 2 * gap), fy + gap + (1 - flat[:, 1]) * (fh - 2 * gap)]
    pix[~loop_face] = np.c_[bx + gap + uv[~loop_face, 0] * (bw - 2 * gap), by + gap + (1 - uv[~loop_face, 1]) * (bh - 2 * gap)]
    # one row per point and place in the picture
    tri = np.array([list(p.vertices) for p in me.polygons])
    tri_loops = np.array([list(range(p.loop_start, p.loop_start + 3)) for p in me.polygons])
    key = np.c_[loop_v, np.round(pix * 64)]
    rows, back = np.unique(key, axis=0, return_inverse=True)
    back = back.ravel()
    first = np.zeros(len(rows), int)
    first[back] = np.arange(len(back))
    src = rows[:, 0].astype(int)
    vgroup = [""] * len(me.vertices)
    for v in me.vertices:
        if v.groups:
            vgroup[v.index] = groups[v.groups[0].group]
    mesh = dict(points=pts[src], normals=nrm[src], uv=pix[first] / SIZE, faces=back[tri_loops].astype(np.int64),
                group=np.array([vgroup[k] for k in src]), face_flag=loop_face[first])
    tris = dict(face=[], body=[])
    for p_, f in zip(tri_loops, face):
        tris["face" if f else "body"].append(p_)
    bpy.data.objects.remove(obj)
    # the soles on the ground in the rest pose
    lift = -mesh["points"][:, 1].min()
    mesh["points"][:, 1] += lift
    return s, rig, mesh, (pts, nrm, loop_v, pix, tris)


def paint_all(built):
    img = np.full((SIZE, SIZE, 3), .5)
    for i, name in enumerate(NAMES):
        s, rig, mesh, (pts, nrm, loop_v, pix, tris) = built[name]
        for which, rect in zip(("face", "body"), charts(i)):
            x0, y0, w, h = rect
            t = [(pix[l] - [x0, y0], pts[loop_v[l]], nrm[loop_v[l]]) for l in tris[which]]
            place, normal, known = raster(t, h, w)
            col = coat(name, s, rig, place.reshape(-1, 3), unit(normal.reshape(-1, 3))).reshape(h, w, 3)
            col[~known] = col[known].mean(0) if known.any() else .5
            img[y0:y0 + h, x0:x0 + w] = col
    return img


# =====================================================================================================================
# Skin
# =====================================================================================================================

def weights(mesh, rig, s):
    segs = segments(rig, s)
    names = list(segs)
    p = mesh["points"]
    d = np.zeros((len(p), len(names)))
    for j, n in enumerate(names):
        a, b = segs[n]
        ab = b - a
        t = np.clip((p - a) @ ab / max(ab @ ab, 1e-9), 0, 1)
        d[:, j] = np.linalg.norm(p - a - t[:, None] * ab, axis=1)
    side = np.array([1 if n.endswith("L") and n[:-1] in ("foreA", "foreB", "foreC", "foreD", "hindA", "hindB", "hindC", "hindD", "ear") else
                     -1 if n.endswith("R") and n[:-1] in ("foreA", "foreB", "foreC", "foreD", "hindA", "hindB", "hindC", "hindD", "ear") else 0 for n in names])
    w = 1 / (d + .004) ** 4
    # Legs and ears hold only their own side; ears hold only the ear, the bell or tag only the neck.
    w[(p[:, 0][:, None] * side[None]) < -.004] = 0
    ear = np.array([n.startswith("ear") for n in names])
    w[:, ear] = 0
    for g in ("earL", "earR", "neck"):
        k = mesh["group"] == g
        w[k] = 0
        w[k, names.index("head" if g.startswith("ear") and s["ear"].get("on_head") else g)] = 1
    # the head moves the whole head: no tail or leg weight above the neck
    head = rig.at[rig.index["head"]]
    near_head = np.linalg.norm(p - head, axis=1) < max(s["head_r"]) * 1.25
    keep = np.array([n in ("head", "neck") or n.startswith("ear") for n in names])
    w[near_head] *= keep
    w[w.sum(1) == 0, names.index("spine")] = 1
    w /= w.sum(1, keepdims=True)
    groups = {n: w[:, j] for j, n in enumerate(names)}
    mesh["joints"], mesh["weights"] = four(groups, rig.names, 4)
    return mesh


# =====================================================================================================================
# Motion
# =====================================================================================================================

def leg(p, rig, paw, tag, k, front, low=None, at=None):
    """Puts the paw where it should be and bends the leg after it. paw: (aside, up, forward, pitch, fold) from its rest place,
    or `at`, a place in space. low: the world turn of the lowest bone, when it must lie in a set way (sitting)."""
    a, b, c, d = (("foreA", "foreB", "foreC", "foreD") if front else ("hindA", "hindB", "hindC", "hindD"))
    a, b, c, d = a + tag, b + tag, c + tag, d + tag
    x, y, z, pitch, fold = paw
    base = "chest" if front else "hips"
    body = p[base]
    goal = (rig.at[rig.index[d]] + [x * k, y, z]) if at is None else np.asarray(at, float)
    foot = turn(pitch)
    ahead = (body.T @ (goal - p.spot(base)) - (rig.at[rig.index[d]] - rig.at[rig.index[base]]))[2]
    start = p.set(a)
    if low is None:
        if front:
            low = rx(np.clip(-.35 * ahead / .1, -.3, .3) + .85 * max(pitch, 0) + 1.35 * fold)
        else:
            low = rx(np.clip(-1.15 * ahead / .1, -.45, .55) + .75 * max(pitch, 0) + .85 * fold)
    la, lb = np.linalg.norm(rig.rest(a, b)), np.linalg.norm(rig.rest(b, c))
    side = body @ X
    first, straight = low, aim(rig.rest(c, d), goal - start, side)
    for t in np.linspace(0, 1, 11):
        lower = blend(first, straight, t)
        ankle = goal - lower @ rig.rest(c, d)
        bend, ankle2, miss = reach(start, ankle, la, lb, body @ np.array([0, 0, -1.0 if front else 1.0]))
        if miss < 1e-4:
            break
    p.miss = max(getattr(p, "miss", 0), miss)
    p.set(a, world=aim(rig.rest(a, b), bend - start, side))
    p.set(b, world=aim(rig.rest(b, c), ankle2 - bend, side))
    p.set(c, world=lower)
    p.set(d, world=foot)


def solve(q, rig, s):
    g = lambda k: q.get(k, 0.0)  # noqa: E731
    p = Pose(rig)
    p.set("root")
    p.set("hips", turn(g("hp"), g("hw"), g("hr")), move=(g("hx"), g("hy"), g("hz")))
    p.set("spine", turn(g("sp"), g("sw")))
    p.set("chest", turn(g("cp"), g("cw"), g("cr")), move=(0, .25 * g("cm"), -g("cm")))
    p.set("neck", turn(g("np"), g("nw")))
    p.set("head", turn(g("dp"), g("dw"), g("dr")))
    for i in range(1, 5):
        rest = rig.rest(f"tail{i}", f"tail{i + 1}") if i < 4 else s["_tip"]
        if "tailway" in q:     # laid along a path in space
            way = q["tailway"][i - 1]
            side = np.cross(way, [0, 1.0, 0])
            p.set(f"tail{i}", world=aim(rest, way, side if np.linalg.norm(side) > 1e-6 else X))
        else:                  # sway about the line across the tail, whether it stands up or hangs back
            p.set(f"tail{i}", turn(g(f"tp{i}"), 0) @ about(np.cross(X, rest), g(f"tw{i}")))
    for tag, k in (("L", 1), ("R", -1)):
        p.set("ear" + tag, turn(-g("ear") - g("ear" + tag), 0, -k * .3 * g("ear" + tag)))
        for limb, front in (("F", True), ("H", False)):
            key = limb + tag
            leg(p, rig, q.get(key, (0, 0, 0, 0, 0)), tag, k, front, q.get(key + "low"), q.get(key + "at"))
    return p


def about(axis, a):
    """A turn by `a` about an axis (Rodrigues)."""
    k = unit(axis)
    m = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + math.sin(a) * m + (1 - math.cos(a)) * m @ m


def tail_follow(frames, loop):
    get = lambda k: np.array([q.get(k, 0.0) for q in frames])  # noqa: E731
    pitch, high = get("hp"), get("hy")
    sway, lift = get("tailw"), get("tail")
    for i in range(1, 5):
        wait = .04 + .05 * i
        a = (pitch - lag(pitch, wait, loop)) * -.5 + (high - lag(high, wait, loop)) * -2.0 + lag(lift, .03 * i, loop) * (1, .4, 0, -.2)[i - 1] + get(f"bend{i}")
        w = lag(sway, .01 + .05 * i, loop) * (.5, .8, 1, 1.1)[i - 1]
        for q, v, u in zip(frames, a, w):
            q[f"tp{i}"], q[f"tw{i}"] = float(v), float(u)
    return frames


def seconds(length):
    return np.arange(round(length * FPS) + 1) / FPS


def pulse(t, at, rise=.07, hold=.04, fall=.11):
    return keys(t, (at - rise, 0.0), (at, 1.0), (at + hold, 1.0), (at + hold + fall, 0.0))


def idle(s):
    out = []
    dog = s["kind"] == "dog"
    for t in seconds(4):
        w, b = TAU * t / 4, TAU * t / 2
        q = dict(hy=-.002 + .0025 * np.cos(b), cp=-.01 * np.sin(b), np=.03 * np.sin(w + 1), dp=-.03 * np.sin(w + 1) - .02 * np.sin(b),
                 nw=.10 * np.sin(w), dw=.22 * np.sin(w - .3), dr=.06 * np.sin(w - .8) + (.12 * pulse(t, 2.6, .25, .5, .3) if dog else 0),
                 tailw=(.35 * np.sin(4 * w) if dog else .18 * np.sin(w + .4)), earL=.35 * pulse(t, 1.2, .05, .02, .1), earR=.30 * pulse(t, 3.1, .05, .02, .1))
        out.append(q)
    return tail_follow(out, True)


def walk(s, low=0.0):
    gait = s["gait"]
    out, dog = [], s["kind"] == "dog"
    count = round(gait["time"] * FPS)
    for i in range(count + 1):
        u = i / count
        w = TAU * u
        q = dict(hy=-.006 - low + .004 * np.cos(2 * w - 1.2), hr=.04 * np.sin(w + .6), hw=.05 * np.sin(w + 1.9), sw=-.05 * np.sin(w + 1.9), cw=-.05 * np.sin(w + 1.9), cr=-.05 * np.sin(w + .2),
                 np=.05 + .03 * np.cos(2 * w + .5), dp=-.05 - .03 * np.cos(2 * w), nw=.03 * np.sin(w + 1.9),
                 tailw=(.30 * np.sin(2 * w) if dog else .12 * np.sin(w + 1.0)), tail=.08)
        for name, start in (("HL", 0), ("FL", .25), ("HR", .5), ("FR", .75)):
            front = name[0] == "F"
            phase = (u - start) % 1
            z, y, pitch = step(phase, .62, gait["travel"], gait["lift"], heel=.5 if front else .55)
            r = (phase - .62) / .38
            fold = np.sin(np.pi * np.clip(r, 0, 1) ** .8) if r > 0 else 0
            # a lifting heel turns the paw over its toes, a landing one over its heel: the pad never goes into the ground
            high, toe = s["legs"][2][1] * .8, s["legs"][2][2] + .006
            dy, dz = roll_over(pitch, toe if pitch > 0 else -.6 * toe, high)[1:]
            q[name] = (0, y + dy, z + dz, pitch, .6 * fold if front else .45 * fold)
        out.append(q)
    return tail_follow(out, True)


SIT = dict(cat=dict(aim=.80, sp=-.03, cp=-.12), dog=dict(aim=.78, sp=-.03, cp=-.12))   # aim: the slope of the back, about 50 and 46 degrees


def sitting(s, angle, drop, gather=0.0):
    """The hips turned back by `angle` and let down by `drop`; the spine and chest turn up a little more, so the chest
    stands steeper than the back; `gather` draws the chest back towards the hips (a sitting animal's body bunches up)."""
    k = SIT[s["kind"]]
    return dict(hp=-angle, hy=-drop, sp=k["sp"], cp=k["cp"], cm=gather)


def head_level(s, angle):
    """Pitch of the head that brings it back level after the body has turned up."""
    k = SIT[s["kind"]]
    return angle - k["sp"] - k["cp"]


def tail_way(p0, s, front, wag):
    """Directions of the four tail bones laid on the ground round one side of the seated body, from behind the rump to the
    front paws (at forward place `front`): along half an ellipse clear of the haunch. wag swings the end of it."""
    t, rad = np.array(s["tail"], float), s["tail_r"]
    long_ = np.linalg.norm(np.diff(t, axis=0), axis=1)
    side = -1 if s["kind"] == "cat" else 1
    root = p0.spot("tail1")
    wide = s["hind_x"] + s["legs"][0] * 1.7 + max(rad) * 1.1 + .008
    back, ahead = root[2] - .015, front + .01
    mid, half = (back + ahead) / 2, (ahead - back) / 2
    turn_ = np.linspace(0, 1.7 * np.pi, 600)
    ring = np.c_[side * wide * np.sin(turn_), np.zeros_like(turn_), mid - half * np.cos(turn_)]
    cur, at, out = root, 0, []
    for i in range(4):
        ring[:, 1] = rad[i + 1] * 1.1 + .003
        far = np.linalg.norm(ring[at:] - cur, axis=1)
        j = at + (int(np.argmax(far >= long_[i])) if (far >= long_[i]).any() else len(far) - 1)
        way = unit(ring[j] - cur)
        swing = wag * (0, .25, .6, 1.0)[i]
        way = about([0, 1.0, 0], side * swing) @ way
        out.append(way)
        cur, at = cur + way * long_[i], j
    return out


def seated(q, rig, s):
    """Adds the legs of a sitting animal to q: the front paws under the shoulders, the hind legs tucked; and the tail."""
    p0 = solve(dict(q, **{k: (0, 0, 0, 0, 0) for k in ("FL", "FR", "HL", "HR")}), rig, s)
    for tag, k in (("L", 1), ("R", -1)):
        sh = p0.spot("foreA" + tag)
        q["F" + tag + "at"] = (sh[0], rig.at[rig.index["foreD" + tag]][1], sh[2] + .012)
        q["H" + tag + "at"], q["H" + tag + "low"] = tuck(rig, s, p0.spot("hindA" + tag), tag, k)
    if s.get("sit_tail"):
        q["tailway"] = tail_way(p0, s, q["FLat"][2], q.get("wag", 0.0))
    return q


def sit_pose(s, rig, mesh):
    """Turn of the hips and their drop for sitting: the front legs straight under the shoulders, the seat just on the ground
    (the rump and the tops of the thighs)."""
    hard = np.isin(np.array(rig.names)[mesh["joints"][:, 0]], ["hips", "spine", "tail1", "hindAL", "hindAR"])
    part = {k: mesh[k][hard] for k in ("points", "joints", "weights")}
    reach_ = np.linalg.norm(rig.rest("foreAL", "foreBL")) + np.linalg.norm(rig.rest("foreBL", "foreCL")) + np.linalg.norm(rig.rest("foreCL", "foreDL"))
    body = s["chest"][1] - s["hip"][1]
    best = None
    for angle in np.linspace(.5, 1.15, 27):
        for gather in np.linspace(0, .30 * body, 9):
            drop = .1
            for _ in range(3):     # the seat just on the ground
                p = solve(seated(sitting(s, angle, drop, gather), rig, s), rig, s)
                low = skinned(part["points"], part["joints"], part["weights"], rig, p)[:, 1].min()
                drop = max(drop + low - .004, 0)
            p = solve(seated(sitting(s, angle, drop, gather), rig, s), rig, s)
            stand = p.spot("foreAL")[1] - rig.at[rig.index["foreDL"]][1]
            cost = abs(stand - reach_ * .96) + 10 * p.miss + .08 * abs(angle - SIT[s["kind"]]["aim"]) + .03 * gather / body
            if best is None or cost < best[0]:
                best = (cost, angle, drop, gather)
    return best[1:]


def tuck(rig, s, hip, tag, k):
    """A sitting hind leg: the thigh forwards along the flank, the shin steeply back down to the hock, which lies on the ground
    with the paw ahead of it. Returns the paw and the turn of the bone from the hock to the paw."""
    n = lambda a, b: np.linalg.norm(rig.rest(a + tag, b + tag))  # noqa: E731
    la, lb, lc = n("hindA", "hindB"), n("hindB", "hindC"), n("hindC", "hindD")
    ground = rig.at[rig.index["hindD" + tag]][1]
    ankle_y = ground + max(.008, s["legs"][1] - s["legs"][2][1] + .004)     # the hock just clear of the ground
    down = np.clip((hip[1] - ankle_y - lb * .86) / la, -.35, .85)
    knee = hip + la * np.array([k * .14, -down, math.sqrt(1 - down * down - .14 ** 2)])
    rise = knee[1] - ankle_y
    back = math.sqrt(max(lb * lb - rise * rise - .012 ** 2, 1e-6))
    ankle = np.array([knee[0] + k * .012, ankle_y, knee[2] - back])
    paw = ankle + [0, ground - ankle_y, math.sqrt(lc * lc - (ground - ankle_y) ** 2)]
    return paw, aim(rig.rest("hindC" + tag, "hindD" + tag), paw - ankle, X)


def sit(s, rig, mesh, lift=0.0):
    angle, drop, gather = s.get("_sit") or sit_pose(s, rig, mesh)
    s["_sit"] = angle, drop, gather
    drop -= lift
    out, dog = [], s["kind"] == "dog"
    # the tail comes down onto the ground behind; a cat lays it round beside the paws
    tail = np.isin(np.array(rig.names)[mesh["joints"][:, 0]], ["tail1", "tail2", "tail3", "tail4"])
    lie = angle * .9 + .4
    for _ in range(0 if s.get("sit_tail") else 90):    # raised until the tail is off the ground through the whole of its sweep
        low = min(skinned(mesh["points"][tail], mesh["joints"][tail], mesh["weights"][tail], rig, solve(seated(tail_follow(
            [dict(sitting(s, angle, drop, gather), bend1=lie, bend2=-.35, bend3=-.25, bend4=-.15, tailw=w)], False)[0], rig, s), rig, s))[:, 1].min()
                  for w in ((-.35, 0, .35) if dog else (.43, .55, .67)))
        if low > -.0015:
            break
        lie += .04
    for t in seconds(4):
        w, b = TAU * t / 4, TAU * t / 2
        q = sitting(s, angle, drop - .002 * np.cos(b), gather)
        q.update(cp=q["cp"] - .01 * np.sin(b), wag=(.22 * np.sin(4 * w) if dog else .12 * np.sin(w)),
                 np=-.05 + .03 * np.sin(w + 1), nw=.12 * np.sin(w), dp=head_level(s, angle) + .03 * np.sin(w + 1), dw=.25 * np.sin(w - .3), dr=.08 * np.sin(w - .8),
                 tailw=(.35 * np.sin(4 * w) if dog else .55 + .12 * np.sin(w)), earL=.35 * pulse(t, 1.4, .05, .02, .1), earR=.3 * pulse(t, 2.9, .05, .02, .1),
                 bend1=lie, bend2=-.35, bend3=-.25, bend4=-.15)
        out.append(seated(q, rig, s))
    return tail_follow(out, True)


def lowest(mesh, rig, poses, skip_paws=False):
    """The lowest point over the poses; skip_paws leaves out the paws and the tail, which are set on the ground on their own."""
    keep = np.ones(len(mesh["points"]), bool)
    if skip_paws:
        keep = ~np.isin(np.array(rig.names)[mesh["joints"][:, 0]], [f"{l}D{t}" for l in ("fore", "hind") for t in "LR"] + ["hindCL", "hindCR", "tail2", "tail3", "tail4"])
    return min(skinned(mesh["points"][keep], mesh["joints"][keep], mesh["weights"][keep], rig, p)[:, 1].min() for p in poses)


def clips(s, rig, mesh):
    made = {"Idle": [solve(q, rig, s) for q in idle(s)]}
    low = 0.0
    for _ in range(8):     # lower the body until every paw reaches the ground
        made["Walk"] = [solve(q, rig, s) for q in walk(s, low)]
        miss = max(p.miss for p in made["Walk"])
        if miss < .0008:
            break
        low += miss + .0005
    s["_walk_low"] = low
    lift = 0.0
    for _ in range(6):     # raise the seat by what sinks into the ground; the paws stay put
        poses = [solve(q, rig, s) for q in sit(s, rig, mesh, lift)]
        under = lowest(mesh, rig, poses[::4], skip_paws=True)
        if under > -.002:
            break
        lift -= under - .0005
    made["Sit"] = poses
    s["_sit_lift"] = lift
    print(f"PET sit slope {math.degrees(s['_sit'][0]):.0f} deg, drop {s['_sit'][1] * 1000:.0f} mm, gathered {s['_sit'][2] * 1000:.0f} mm")
    return made


def check(name, s, rig, mesh, made):
    gait = s["gait"]
    speed = gait["travel"] / .62 / (round(gait["time"] * FPS) / FPS)
    paws = np.isin(np.array(rig.names)[mesh["joints"][:, 0]], [f"{l}D{t}" for l in ("fore", "hind") for t in "LR"])
    for clip, poses in made.items():
        low, miss = 0, max(getattr(p, "miss", 0) for p in poses)
        for p in poses:
            low = min(low, skinned(mesh["points"], mesh["joints"], mesh["weights"], rig, p)[:, 1].min())
        a, b = (np.array(made[clip][i].world) for i in (0, -1))
        print(f"PET {name:7s} walk lower {s.get('_walk_low', 0) * 1000:.1f} mm, seat raised {s.get('_sit_lift', 0) * 1000:.1f} mm") if clip == "Idle" else None
        print(f"PET {name:7s} {clip:5s} frames {len(poses):3d} lowest {low * 1000:6.1f} mm  leg short by {miss * 1000:5.1f} mm  loop gap {np.abs(a - b).max():.3f}")
    return round(float(speed), 3)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    only = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    built = {name: make_mesh(i, name) for i, name in enumerate(NAMES)}
    img = paint_all(built)
    WORK.mkdir(exist_ok=True)
    pic = WORK / "pets_512.jpg"
    jpeg(img, str(pic), SIZE, 90)
    data = pic.read_bytes()
    for name in NAMES:
        if only and name not in only:
            continue
        s, rig, mesh, _ = built[name]
        mesh = weights(mesh, rig, s)
        made = clips(s, rig, mesh)
        speed = check(name, s, rig, mesh, made)
        out = OUT / f"pet_{name}.glb"
        facts = write_glb(out, name.capitalize(), {k: mesh[k] for k in ("points", "normals", "uv", "faces", "joints", "weights")}, rig, data, made,
                          extras=dict(speed=speed, loops=["Idle", "Walk", "Sit"]), glow=.10, thin=.0005)
        print("PET", out.name, facts)


if __name__ == "__main__":
    main()
