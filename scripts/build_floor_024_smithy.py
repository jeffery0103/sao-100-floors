"""The smithy quarter of Panareze after the accepted sheets in $F024_WORK_DIR/concept-smithy/:

  smithy.glb / smithy_low.glb     回鉚鐵鋪, the waterside stone-and-timber forge
  tailor.glb / tailor_low.glb     折帆裁縫舖, the sail-cloth tailor
  npc_daiheng(_low).glb           岱衡, the smith          (skeleton, Idle and Talk as the other npc_*.glb)
  npc_qianxu(_low).glb            芊緒, the tailor
  weapon_s1..s3.glb, weapon_r1..r3.glb    the six blades of the shop, hand-held

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_smithy.py -- [weapons] [smithy] [tailor] [daiheng] [qianxu]
(no names: all of them)

Weapons follow arms.glb (weapons.js): origin at the middle of the grip, the blade along +Y glTF (+Z Blender), the guard
ends at y .072, one mesh Sword_<ID> with a scabbard Scabbard_<ID>, colours in the vertices with metalness in alpha and
no pictures. Houses follow grocery.glb (shop-houses.js): origin in the middle of the footprint at street level, the
street front faces +Z glTF, a <Name>_Deck node for the part over the water. People follow npc_cheng.glb (npcs.js):
the same bones, Idle and Talk clips and Blink and Talk shape keys, but one small colour picture and fewer faces.
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
ROOT = HERE.parent
OUT = ROOT / "docs/demos/floor-024"
TAU = 2 * math.pi


def srgb(code):
    return np.array([int(code[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def linear(c):
    c = np.asarray(c, float)
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


# =====================================================================================================================
# Weapons
# =====================================================================================================================

class Mesh:
    """Faces with a colour each (sRGB hex, metal 0..1). Built into one object with corner colours."""

    def __init__(self):
        self.v, self.f, self.c, self.smooth = [], [], [], []

    def add(self, pts):
        base = len(self.v)
        self.v.extend(np.asarray(p, float) for p in pts)
        return base

    def face(self, idx, colour, smooth=True):
        self.f.append(tuple(idx))
        self.c.append(colour)
        self.smooth.append(smooth)

    def loft(self, rings, colours, closed_ends=True, smooth=True):
        """rings: list of (n, 3) arrays. colours: one per band, or a list per band with one colour per side."""
        n = len(rings[0])
        starts = [self.add(r) for r in rings]
        for k in range(len(rings) - 1):
            a, b = starts[k], starts[k + 1]
            col = colours[k]
            for i in range(n):
                j = (i + 1) % n
                self.face((a + i, a + j, b + j, b + i), col[i] if isinstance(col, list) else col, smooth)
        if closed_ends:
            self.face(tuple(range(starts[0] + n - 1, starts[0] - 1, -1)), colours[0] if not isinstance(colours[0], list) else colours[0][0], False)
            last = colours[-1] if not isinstance(colours[-1], list) else colours[-1][0]
            self.face(tuple(range(starts[-1], starts[-1] + n)), last, False)

    def tube(self, path, radius, sides, colour, flat=(0, 1, 0), squash=1.0, ends=True):
        path = np.asarray(path, float)
        radius = np.broadcast_to(np.asarray(radius, float), (len(path),))
        tan = np.gradient(path, axis=0)
        tan /= np.linalg.norm(tan, axis=1)[:, None]
        side = np.asarray(flat, float)
        rings = []
        for p, t, r in zip(path, tan, radius):
            side = side - t * side.dot(t)
            if np.linalg.norm(side) < 1e-6:
                side = np.cross(t, [1, 0, 0])
            side = side / np.linalg.norm(side)
            up = np.cross(t, side)
            a = TAU * np.arange(sides) / sides
            rings.append(p + np.outer(np.cos(a) * r, side) + np.outer(np.sin(a) * r * squash, up))
        self.loft(rings, [colour] * (len(rings) - 1), ends)

    def lathe(self, centre, axis, profile, sides, colour, squash=(1, 1)):
        """profile: (radius, height) from the bottom. axis: the up of the lathe."""
        axis = np.asarray(axis, float) / np.linalg.norm(axis)
        x = np.cross(axis, [0, 1, 0]) if abs(axis[1]) < .9 else np.cross(axis, [1, 0, 0])
        x /= np.linalg.norm(x)
        y = np.cross(axis, x)
        a = TAU * np.arange(sides) / sides
        rings = [np.asarray(centre) + axis * h + np.outer(np.cos(a) * r * squash[0], x) + np.outer(np.sin(a) * r * squash[1], y)
                 for r, h in profile]
        cols = colour if isinstance(colour, list) and len(colour) == len(profile) - 1 else [colour] * (len(profile) - 1)
        self.loft(rings, cols, True)

    def box(self, centre, size, colour, turn=None):
        c, s = np.asarray(centre, float), np.asarray(size, float) / 2
        pts = np.array([[x, y, z] for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)]) * s
        if turn is not None:
            pts = pts @ np.asarray(turn).T
        b = self.add(pts + c)
        for q in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)):
            self.face(tuple(b + i for i in q), colour, False)

    def triangles(self):
        return sum(len(f) - 2 for f in self.f)

    def build(self, name, material, parent=None):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([tuple(v) for v in self.v], [], self.f)
        mesh.polygons.foreach_set("use_smooth", self.smooth)
        mesh.materials.append(material)
        colours = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
        for poly, (code, metal) in zip(mesh.polygons, self.c):
            value = (*linear(srgb(code)), metal)
            for corner in poly.loop_indices:
                colours.data[corner].color = value
        mesh.validate()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = parent
        return obj


def blade_ring(z, width, thick, kind, colours):
    """Cross-section of a blade at height z. kind: 'sword' (flat diamond with a fuller), 'wedge', 'rapier'.
    Returns points (x across, y through, z along) and the colour of each side (from point i to i + 1)."""
    edge, flat, fuller = colours
    if kind == "rapier":
        prof = [(1, 0), (0, 1), (-1, 0), (0, -1)]
        cols = [edge, flat, flat, edge]
    elif kind == "wedge":
        prof = [(1, 0), (.55, .7), (.18, 1), (-.18, 1), (-.55, .7), (-1, 0), (-.55, -.7), (-.18, -1), (.18, -1), (.55, -.7)]
        cols = [edge, flat, fuller, flat, edge, edge, flat, fuller, flat, edge]
    else:
        prof = [(1, 0), (.62, .55), (.2, .75), (-.2, .75), (-.62, .55), (-1, 0), (-.62, -.55), (-.2, -.75), (.2, -.75), (.62, -.55)]
        cols = [edge, flat, fuller, flat, edge, edge, flat, fuller, flat, edge]
    pts = np.array([(a * width, b * thick, z) for a, b in prof])
    return pts, cols


# One entry a blade: s = one-handed swords (Kirito's hand), r = rapiers (Asuna's hand). Colours: sRGB hex, metal.
STEEL, STEEL_DARK, EDGE = ("B9C2CB", 1), ("7E8893", 1), ("E6EBF0", 1)
WEAPONS = {
    "S1": dict(name="岸尺", kind="sword", length=.86, width=.026, thick=.0042, guard=("8F969C", 1), grip=("6E4127", 0),
               wrap=("4E2D1A", 0), pommel=("8F969C", 1), fuller=("8A939C", 1), marks=True),
    "S2": dict(name="分浪楔", kind="wedge", length=.82, width=.036, thick=.0058, guard=("C39A4A", 1), grip=("26355F", 0),
               wrap=("1A2546", 0), pommel=("C39A4A", 1), fuller=("2B4C9C", .4), widest=.45),
    "S3": dict(name="斷纜脊", kind="sword", length=.90, width=.034, thick=.0055, guard=("A9B2BA", 1), grip=("1F2C55", 0),
               wrap=("152040", 0), pommel=("EDE2C6", 0), fuller=("9AA5B0", 1), damask=True, fang=True),
    "R1": dict(name="穿葦針", kind="rapier", length=1.00, width=.0085, thick=.0040, guard=("C9CED3", 1), grip=("70442A", 0),
               wrap=("4E2D1A", 0), pommel=("9AA2A9", 1), fuller=STEEL[0:1] + (1,), cup="crescent"),
    "R2": dict(name="縫潮梭", kind="rapier", length=1.02, width=.0080, thick=.0038, guard=("2A2D33", 1), grip=("1F6E6A", 0),
               wrap=("174E4B", 0), pommel=("5C6168", 1), fuller=STEEL[0:1] + (1,), cup="cage"),
    "R3": dict(name="鷺喙棱", kind="rapier", length=1.04, width=.0080, thick=.0038, guard=("D9DEE3", 1), grip=("E6DCC2", 0),
               wrap=("BFAE88", 0), pommel=("D9DEE3", 1), fuller=STEEL[0:1] + (1,), cup="heron"),
}
GUARD_TOP = .072  # weapons.js guardAt


def weapon_mesh(key, spec):
    m = Mesh()
    L, w, t, kind = spec["length"], spec["width"], spec["thick"], spec["kind"]
    rapier = kind == "rapier"
    # Grip: a wrapped spindle from -.055 to .055, the hand's place; the wrap shows as alternate bands.
    rings, cols = [], []
    a = TAU * np.arange(8) / 8
    for i in range(12):
        z = -.055 + i * .11 / 11
        r = (.0135 if rapier else .0145) * (1 + .12 * math.sin(math.pi * i / 11))
        rings.append(np.c_[np.cos(a) * r, np.sin(a) * r * .92, np.full(8, z)])
        if i < 11:
            cols.append(spec["wrap"] if i % 2 else spec["grip"])
    m.loft(rings, cols)
    # Pommel.
    if spec.get("fang"):
        # A curved tooth, as on the sheet: a cream fang bending forward from the end of the grip.
        path = [(0, 0, -.056), (0, -.004, -.075), (0, -.012, -.095), (0, -.026, -.112), (0, -.045, -.120)]
        m.tube(path, [.014, .013, .010, .006, .0012], 7, spec["pommel"], flat=(1, 0, 0))
        m.lathe((0, 0, -.062), (0, 0, 1), [(.010, 0), (.016, .003), (.016, .008), (.012, .010)], 8, ("A9B2BA", 1))
    else:
        r = .016 if not rapier else .013
        m.lathe((0, 0, -.058 - 2 * r), (0, 0, 1), [(.002, 0), (r * .7, r * .25), (r, r), (r * .7, r * 1.75), (r * .45, r * 2)], 8, spec["pommel"])
    # Ferrule above the grip, under the guard.
    m.lathe((0, 0, .053), (0, 0, 1), [(.014, 0), (.016, .004), (.016, .010), (.012, .012)], 8, spec["guard"])
    # Guard.
    g = spec["guard"]
    if kind == "sword":
        span = .095 if key == "S1" else .085
        m.box((0, 0, .066), (span * 2, .016, .012), g)
        for s in (-1, 1):  # flared ends
            m.box((s * span, 0, .066), (.014, .020, .020), g)
        if key == "S3":  # a langet down the blade and a ridge on the guard
            m.box((0, 0, .080), (.040, .012, .020), g)
    elif kind == "wedge":
        m.box((0, 0, .065), (.12, .024, .014), g)
        for s in (-1, 1):
            m.lathe((s * .064, 0, .058), (0, 0, 1), [(.002, 0), (.011, .004), (.012, .010), (.008, .015), (.002, .016)], 8, g)
        m.box((0, 0, .078), (.05, .02, .012), g)
    else:
        m.lathe((0, 0, .060), (0, 0, 1), [(.012, 0), (.018, .003), (.018, .010), (.010, .013)], 8, g)
        cup = spec["cup"]
        if cup == "crescent":
            # A half moon across the blade, horns turned up, as on the sheet.
            xs = np.linspace(-.075, .075, 13)
            arc = np.c_[xs, np.zeros(13), .062 + .040 * (np.abs(xs) / .075) ** 1.8]
            thick = .0075 * np.sqrt(np.clip(1 - (xs / .075) ** 2, 0, 1)) + .0015
            m.tube(arc, thick, 6, g, flat=(0, 0, 1), squash=.6)
        elif cup == "cage":
            # An egg of four swept bars round the hand and the ricasso, as on the sheet.
            for q in (0, math.pi / 2, math.pi / 4, -math.pi / 4):
                c, sn = math.cos(q), math.sin(q)
                loop = [(.032 * math.sin(a) * c, .032 * math.sin(a) * sn, .045 - .060 * math.cos(a)) for a in np.linspace(.18, TAU - .18, 11)]
                m.tube(loop, .0020, 4, g)
            ring = [(.030 * math.cos(a), .030 * math.sin(a), .062) for a in np.linspace(0, TAU, 13)]
            m.tube(ring, .0022, 4, g)
        elif cup == "heron":
            # A heron: the body and folded wings across the guard, the neck curving up in an S beside the blade,
            # the head and the long bill pointing up the blade, the tail sweeping down the other way.
            m.lathe((-.004, 0, .060), (1, 0, 0), [(.002, -.052), (.010, -.040), (.017, -.018), (.017, .006), (.012, .022), (.004, .032)], 8, g, squash=(1, .85))
            neck = [(.026, 0, .066), (.042, 0, .080), (.046, 0, .100), (.034, 0, .114), (.024, 0, .126), (.026, 0, .140)]
            m.tube(neck, [.0075, .0062, .0055, .0050, .0055, .0062], 7, g)
            m.lathe((.026, 0, .136), (0, 0, 1), [(.002, 0), (.008, .004), (.009, .010), (.0055, .017)], 7, g)
            m.lathe((.026, 0, .152), (-.25, 0, 1), [(.0045, 0), (.0030, .012), (.0012, .030), (.0003, .040)], 6, ("C9A24A", 1))
            tail = [(-.050, 0, .058), (-.066, 0, .050), (-.080, 0, .036), (-.088, 0, .024)]
            m.tube(tail, [.008, .006, .004, .0012], 6, g, flat=(0, 1, 0))
            for s in (-1, 1):  # folded wings, a fan on each side of the body
                wing = [(-.040, s * .012, .058), (-.016, s * .019, .062), (.010, s * .016, .064), (.024, s * .008, .064)]
                m.tube(wing, [.0015, .0080, .0065, .0015], 6, ("B3BBC3", 1), flat=(0, 0, 1), squash=.45)
            for s in (-1, 1):  # legs folded down round the grip, as the knuckle guard
                leg = [(.000, s * .008, .050), (.004, s * .014, .020), (.000, s * .016, -.020), (-.004, s * .012, -.048)]
                m.tube(leg, .0020, 5, g)
    # Blade from the guard up.
    base = GUARD_TOP
    rings, cols = [], []
    edge, steel = EDGE, STEEL
    fuller = spec["fuller"]
    steps = 22 if spec.get("marks") or spec.get("damask") else 6
    for i in range(steps + 1):
        f = i / steps
        if kind == "wedge":
            wide = w * (1 + .35 * math.sin(math.pi * min(f / spec["widest"], 1) / 2) - .35 * max(0, (f - spec["widest"]) / (1 - spec["widest"])) ** .8)
            wide *= (1 - max(0, (f - .82) / .18) ** 1.4 * .98)
        elif rapier:
            wide = w * (1 - .55 * f) * (1 - max(0, (f - .9) / .1) * .95)
        else:
            wide = w * (1 - .18 * f) * (1 - max(0, (f - .80) / .20) ** 1.2 * .98)
        thick = t * (1 - .5 * f)
        pts, c = blade_ring(base + f * L, wide, thick, kind, (edge, steel, fuller))
        if spec.get("marks") and i < steps:
            # The shore ruler: dark ticks along the fuller, every step.
            c = [(("434B53", 1) if (j in (2, 7) and i % 2 and f < .8) else cc) for j, cc in enumerate(c)]
        if spec.get("damask") and i < steps:
            # Folded steel: the flats light and dark in uneven bands, the fuller line kept.
            def tone(k):
                return ("DCE2E8", 1) if math.sin(k * 1.9) + math.sin(k * .55 + 1) > .2 else ("7D8791", 1)
            c = [tone(i + (j > 4) * 3) if j in (1, 3, 6, 8) else cc for j, cc in enumerate(c)]
        rings.append(pts)
        cols.append(c)
    tip = np.array([[0, 0, base + L + (.03 if not rapier else .012)]])
    m.loft(rings, cols[:-1], closed_ends=False)
    # Close the base and run to a point.
    n = len(rings[0])
    b0 = len(m.v) - n * len(rings)
    m.face(tuple(range(b0 + n - 1, b0 - 1, -1)), steel, False)
    last = len(m.v) - n
    t0 = m.add(tip)
    for i in range(n):
        m.face((last + i, last + (i + 1) % n, t0), cols[-2][i], True)
    return m


def scabbard_mesh(spec):
    """A plain leather sheath with a metal throat and chape, from the mouth (z 0) down."""
    m = Mesh()
    L, w = spec["length"], spec["width"]
    rapier = spec["kind"] == "rapier"
    deep = .009 if rapier else .011
    a = TAU * np.arange(8) / 8
    rings, cols = [], []
    for z, k, col in ((0, 1.0, spec["guard"]), (-.04, 1.0, spec["guard"]), (-.045, .98, spec["wrap"]), (-L * .6, .9, spec["wrap"]),
                      (-L + .05, .7, spec["guard"]), (-L - .01, .45, spec["guard"]), (-L - .025, .2, spec["guard"])):
        wide = (w * (1.35 if spec["kind"] == "wedge" else 1) + .006) * k
        rings.append(np.c_[np.cos(a) * wide, np.sin(a) * deep * max(k, .5), np.full(8, z)])
        cols.append(col)
    m.loft(rings, cols[:-1])
    return m


def weapons():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    made = {}
    for key, spec in WEAPONS.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        material = bpy.data.materials.new("Arms")
        material.use_nodes = True
        shader = material.node_tree.nodes["Principled BSDF"]
        shader.inputs["Metallic"].default_value = 0
        shader.inputs["Roughness"].default_value = .5
        sword = weapon_mesh(key, spec)
        sheath = scabbard_mesh(spec)
        obj = sword.build("Sword_" + key, material)
        obj["weapon"] = {"id": key.lower(), "name": spec["name"], "kind": "rapier" if spec["kind"] == "rapier" else "sword",
                         "guard": GUARD_TOP, "length": spec["length"], "tip": round(GUARD_TOP + spec["length"], 3),
                         "note": "Origin: middle of the grip. Blade along +Y. Hold like arms.glb (weapons.js)."}
        sheath.build("Scabbard_" + key, material)
        for label, z in (("Grip", 0), ("Base", GUARD_TOP), ("Tip", GUARD_TOP + spec["length"])):
            marker = bpy.data.objects.new(f"{label}_{key}", None)
            bpy.context.scene.collection.objects.link(marker)
            marker.parent = obj
            marker.location.z = z
        path = OUT / f"weapon_{key.lower()}.glb"
        bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_yup=True, export_extras=True,
                                  export_vertex_color="ACTIVE", export_all_vertex_colors=True)
        made[key] = (sword.triangles(), sheath.triangles(), path.stat().st_size)
        print(f"WEAPON {path.name}: blade {sword.triangles()} + sheath {sheath.triangles()} triangles, {path.stat().st_size} bytes")
        assert sword.triangles() + sheath.triangles() <= 1100
    return made


# =====================================================================================================================
# Houses
# =====================================================================================================================

import floor_024_lakeworks as lw  # noqa: E402
import build_floor_024_grocery as gro  # noqa: E402  (its walls, frame, roof, deck and awning, with our sizes set in)
from floor_024_lakeworks import Geo, box, cylinder, lathe, rope_path, lashing, wrapped  # noqa: E402

UP = np.array([0, 0, 1.0])

# One atlas for both shops (u0, v0, u1, v1, v up): the lakeworks trim atlas in the lower left quarter.
DETAIL = {"smith_sign": (.5, 0, .75, .25), "tailor_sign": (.75, 0, 1, .25),
          "glass": (.5, .25, .5625, .375), "shutter": (.5625, .25, .625, .375), "glow": (.625, .25, .6875, .375),
          "door_iron": (.6875, .25, .75, .375), "dark": (.75, .25, .8125, .375), "coals": (.8125, .25, .875, .375),
          "float_glass": (.875, .25, .9375, .375), "jacket": (.9375, .25, 1, .375),
          "crate": (.5, .375, .625, .5), "brick": (.625, .375, .75, .5), "forge": (.75, .375, .875, .5), "canvas": (.875, .375, 1, .5),
          "blades": (0, .5, .5, .75), "bolts": (.5, .5, 1, .75), "awning": (0, .75, .5, .875), "laundry": (.5, .75, 1, .875),
          "tools": (0, .875, .5, 1), "sail": (.5, .875, 1, 1)}


def register():
    # Trim faces are halved into the lower left quarter in finish(), so regions go in at twice their place.
    for k, r in DETAIL.items():
        lw.TRIM[k] = tuple(2 * c for c in r)


def L(code):
    """A display colour made linear: the atlas is painted linear and turned back to display values at the end."""
    return srgb(code) ** 2.2


def shield(s, t):
    """The hanging-sign shield: square shoulders, a point below. s, t in 0..1 of the region."""
    X, Y = (s - .5) * 2, (t - .5) * 2
    return (Y < .92) & (np.abs(X) < .86 * np.sqrt(np.clip((Y + 1) / .9, 0, 1))), X, Y


SHIELD = [(-.86, .92), (.86, .92), (.86, -.1), (.70, -.45), (.42, -.76), (0, -1), (-.42, -.76), (-.70, -.45), (-.86, -.1)]


def paint_detail(size, seed=41):
    h = w = size
    c = np.zeros((h, w, 3))
    yy, xx = np.mgrid[:h, :w]
    U, V = (xx + .5) / w, 1 - (yy + .5) / h
    half = size // 2
    c[half:, :half] = lw.paint_trim(half, 5) ** 2.2
    n1 = wrapped(h, w, 30, 30, seed)
    n2 = wrapped(h, w, 90, 90, seed + 1, 1.2)

    def region(name):
        u0, v0, u1, v1 = DETAIL[name]
        m = (U >= u0) & (U < u1) & (V >= v0) & (V < v1)
        return m, (U - u0) / (u1 - u0), (V - v0) / (v1 - v0)

    def put(name, col):
        m, _, _ = region(name)
        c[m] = np.broadcast_to(col, c.shape)[m]

    def planks(s, t, base, count, along_t=True, seam=.04):
        q = (s if along_t else t) * count
        k = np.floor(q)
        tone = 1 + .10 * np.sin(k * 12.9898) + .06 * n1
        grain = 1 + .05 * np.sin(((t if along_t else s) * 40 + n1 * 3 + k) * math.pi)
        col = L(base) * (tone * grain)[..., None]
        return np.where((np.abs(q - np.round(q)) < seam * count / 4)[..., None], col * .45, col)

    # Smithy sign: a wooden shield with a dark iron border and a smith's hammer.
    m, s, t = region("smith_sign")
    inside, X, Y = shield(s, t)
    inner, _, _ = shield(.5 + (s - .5) * 1.12, .5 + (t - .5) * 1.10 + .01)
    col = planks(s, t, "B07B45", 5)
    col = np.where((inside & ~inner)[..., None], L("3A3532"), col)
    hammer = ((np.abs(X) < .07) & (Y > -.62) & (Y < .30)) | ((np.abs(X + .02) < .40) & (Y > .26) & (Y < .58) & ~((X > .25) & (Y < .36)))
    col = np.where(hammer[..., None], L("2C2A2A") * (1 + .15 * np.clip(Y, 0, 1))[..., None], col)
    col = np.where((hammer & (np.abs(X - .03) < .025) & (Y < .2))[..., None], L("7A5232"), col)
    c[m] = col[m]

    # Tailor sign: a navy shield, a gold rim, gilt shears open across it and a spool of cream thread.
    m, s, t = region("tailor_sign")
    inside, X, Y = shield(s, t)
    inner, _, _ = shield(.5 + (s - .5) * 1.12, .5 + (t - .5) * 1.10 + .01)
    col = L("22325A") * (1 + .08 * n1)[..., None]
    col = np.where((inside & ~inner)[..., None], L("C9A24A") * (1 + .2 * np.sin(X * 9 + Y * 7))[..., None], col)
    gold = L("D8B04E")
    for ang, (cx, cy) in ((.62, (-.05, .22)), (-.62, (-.05, .22))):
        ca, sa = math.cos(ang), math.sin(ang)
        dx, dy = X - cx, Y - cy
        a, b = dx * ca + dy * sa, -dx * sa + dy * ca
        blade = (a > 0) & (a < .62) & (np.abs(b) < .07 * (1 - a / .66))
        col = np.where(blade[..., None], gold, col)
        ring_c = (cx - .30 * ca, cy - .30 * sa)
        r = np.hypot(X - ring_c[0], Y - ring_c[1])
        col = np.where(((r > .09) & (r < .15))[..., None], gold, col)
    spool = (np.abs(X - .40) < .17) & (Y > -.62) & (Y < -.18)
    col = np.where(spool[..., None], L("ECE3CC") * (1 + .10 * np.sin(Y * 70))[..., None], col)
    ends = (np.abs(X - .40) < .22) & ((np.abs(Y + .64) < .04) | (np.abs(Y + .16) < .04))
    col = np.where(ends[..., None], L("9A6B3A"), col)
    c[m] = col[m]

    # Glass: small leaded panes with a warm light behind.
    m, s, t = region("glass")
    col = L("4A3622") * (1 + .3 * n1)[..., None] + L("F0B45A") * (.55 * np.exp(-((s - .45) ** 2 + (t - .4) ** 2) / .08))[..., None]
    bars = (np.abs((s * 4) % 1 - .5) > .44) | (np.abs((t * 4) % 1 - .5) > .44)
    c[m] = np.where(bars[..., None], L("3A2818"), col)[m]
    # Shutter: brown boards up and down, a split down the middle, black strap hinges and two rings.
    m, s, t = region("shutter")
    col = planks(s, t, "7B5233", 6)
    col = np.where((np.abs(s - .5) < .012)[..., None], L("2A1A10"), col)
    for tz in (.22, .78):
        strap = (np.abs(t - tz) < .03) & ((s < .36) | (s > .64))
        col = np.where(strap[..., None], L("2B2A2A"), col)
    ring = np.abs(np.hypot(np.abs(s - .5) - .07, t - .5) - .035) < .01
    c[m] = np.where(ring[..., None], L("2B2A2A"), col)[m]
    m, s, t = region("glow")
    c[m] = (L("FFD58A") * (1 - .35 * np.abs(s - .5)[..., None] * 2))[m]
    put("door_iron", L("3E3833"))
    put("dark", L("2A1D13"))
    m, s, t = region("coals")
    ember = np.clip(.5 + .5 * n2 + .3 * n1, 0, 1)[..., None]
    c[m] = (L("5A1A08") * (1 - ember) + L("FFB040") * ember)[m]
    m, s, t = region("float_glass")
    col = L("2F8079") * (1 + .6 * np.exp(-((s - .3) / .07) ** 2) * np.exp(-((t - .65) / .15) ** 2))[..., None]
    net = (np.abs(np.sin(s * 8 * math.pi)) < .1) | (np.abs(np.sin(t * 5 * math.pi)) < .1)
    c[m] = np.where(net[..., None], L("B79E6E"), col)[m]
    # Jacket on the dummy: grey tweed, a darker collar, brass buttons down the front.
    m, s, t = region("jacket")
    col = L("77786E") * (1 + .10 * n2 + .05 * np.sin(s * 300))[..., None]
    col = np.where((t > .84)[..., None], L("55574F"), col)
    col = np.where(((np.abs(s - .75) < .012) & (t < .84))[..., None], L("3F4039"), col)
    for tz in (.25, .45, .65):
        col = np.where((np.hypot((s - .78) * 3, t - tz) < .035)[..., None], L("C9A24A"), col)
    c[m] = col[m]
    m, s, t = region("crate")
    col = planks(s, t, "A47648", 4, along_t=False)
    col = np.where(((s < .08) | (s > .92) | (t < .08) | (t > .92))[..., None], L("6E4A2C") * (1 + .1 * n1)[..., None], col)
    c[m] = col[m]
    # Fire-brick in courses, sooty towards the top.
    m, s, t = region("brick")
    row = np.floor(t * 8)
    bu = (s * 4 + row * .5) % 1
    col = L("9A5A3C") * (1 + .14 * np.sin(np.floor(s * 4 + row * .5) * 7.1 + row * 3.3) + .08 * n1)[..., None]
    joint = (np.abs((t * 8) % 1 - .5) > .44) | (np.abs(bu - .5) > .46)
    col = np.where(joint[..., None], L("4A3A30"), col)
    soot = np.clip((t - .55) * 2.2, 0, 1) * (.6 + .4 * n1)
    c[m] = (col * (1 - .7 * soot)[..., None])[m]
    # The mouth of the forge: brick round an arch, the fire inside.
    m, s, t = region("forge")
    row = np.floor(t * 8)
    col = L("9A5A3C") * (1 + .12 * np.sin(np.floor(s * 5 + row * .5) * 7.1 + row * 3.3))[..., None]
    joint = (np.abs((t * 8) % 1 - .5) > .44) | (np.abs((s * 5 + row * .5) % 1 - .5) > .46)
    col = np.where(joint[..., None], L("4A3A30"), col)
    arch = (np.abs(s - .5) < .32) & (t < .42 + .22 * np.sqrt(np.clip(1 - ((s - .5) / .32) ** 2, 0, 1)))
    rim = (np.abs(s - .5) < .38) & (t < .48 + .25 * np.sqrt(np.clip(1 - ((s - .5) / .38) ** 2, 0, 1))) & ~arch
    col = np.where(rim[..., None], L("6E3E28"), col)
    heat = np.clip(1 - t / .55, 0, 1) * (.7 + .3 * n2)
    fire = L("2A0E06") * (1 - heat)[..., None] + L("FF9A30") * heat[..., None]
    fire = np.where(((t < .12) & (n2 > .1))[..., None], L("FFE08A"), fire)
    c[m] = np.where(arch[..., None], fire, col)[m]
    # Canvas: sail cloth with a blue band at one end and a seam.
    m, s, t = region("canvas")
    col = L("E9DFC8") * (1 + .06 * n2 + .04 * n1)[..., None]
    col = np.where((t < .14)[..., None], L("3D63A3"), col)
    c[m] = np.where((np.abs(t - .17) < .01)[..., None], col * .8, col)[m]

    # The back wall of the forge: dark boards with six blades hung point down.
    m, s, t = region("blades")
    col = planks(s, t, "5A3A24", 10) * .9
    col = np.where((np.abs(t - .86) < .03)[..., None], L("7A5232"), col)
    for k in range(6):
        cx = .14 + k * .145
        wide = .022 + .006 * (k % 3)
        blade = (np.abs(s - cx) < wide * np.clip((t - .08) / .12, 0, 1) ** .4) & (t > .08) & (t < .70)
        shine = 1 + .35 * np.exp(-((s - cx + wide * .3) / (wide * .4)) ** 2)
        col = np.where(blade[..., None], L("B8C0C8") * shine[..., None], col)
        col = np.where(((np.abs(s - cx) < .045) & (np.abs(t - .72) < .012))[..., None], L("8E8A80"), col)
        col = np.where(((np.abs(s - cx) < .010) & (t > .72) & (t < .84))[..., None], L(["6E4127", "26355F", "3A3A3A"][k % 3]), col)
    c[m] = col[m]
    m, s, t = region("tools")
    col = planks(s, t, "6A452B", 8)
    for k, cx in enumerate(np.linspace(.08, .92, 9)):
        handle = (np.abs(s - cx) < .008) & (t > .25) & (t < .80)
        col = np.where(handle[..., None], L("7A5232"), col)
        if k % 3 == 0:
            head = (np.abs(s - cx) < .035) & (np.abs(t - .25) < .05)
        elif k % 3 == 1:
            head = (np.abs(np.abs(s - cx) - .012 - (.25 - t) * .08) < .007) & (t < .25) & (t > .08)
        else:
            head = (np.abs(s - cx) < .012) & (t > .05) & (t < .3)
        col = np.where(head[..., None], L("3A3A3E"), col)
        col = np.where((np.hypot(s - cx, t - .86) < .012)[..., None], L("2B2A2A"), col)
    c[m] = col[m]

    # The tailor's shelves: dark boards and bolts of cloth seen end on, boxes on the top shelf.
    m, s, t = region("bolts")
    col = L("3E2A1A") * (1 + .1 * np.sin(s * 70 + n1 * 2))[..., None]
    rng = np.random.default_rng(seed)
    tones = ["3D5E9A", "E9DFC8", "2C3F6B", "D8CDB4", "6F8DB8", "F2EDE0"]
    for board in (.04, .37, .70):
        col = np.where((np.abs(t - board) < .02)[..., None], L("8A5E36"), col)
        x = .03
        while x < .95:
            wide = rng.uniform(.07, .12)
            tall = .27 if board < .7 else .2
            cx, tone = x + wide / 2, L(tones[rng.integers(len(tones))])
            if board < .7:
                for layer in range(3):
                    cy = board + .02 + tall * (layer + .5) / 3
                    roll = (((s - cx) / (wide / 2)) ** 2 + ((t - cy) / (tall / 6.4)) ** 2) < 1
                    lit = np.clip(1.25 - 1.6 * np.abs(t - cy + .01) / (tall / 3), .6, 1.2)
                    col = np.where(roll[..., None], tone * lit[..., None], col)
            else:
                boxed = (np.abs(s - cx) < wide / 2 - .005) & (t > board + .02) & (t < board + .02 + tall * .55)
                col = np.where(boxed[..., None], L("B89A6A") * (1 + .1 * n1)[..., None], col)
            x += wide + rng.uniform(.005, .02)
    c[m] = col[m]
    m, s, t = region("awning")
    stripe = ((s * 12).astype(int) % 2 == 0)
    fold = 1 + .10 * np.sin(s * 12 * math.pi * 2)[..., None] + .05 * n1[..., None]
    col = np.where(stripe[..., None], L("3E70B4"), L("EFE6CF")) * fold
    c[m] = np.where(((t < .05) | (t > .97))[..., None], col * .82, col)[m]
    # Washing on the line: four cloths side by side, each a quarter of the region.
    m, s, t = region("laundry")
    k = np.floor(s * 4)
    q = (s * 4) % 1
    col = np.zeros_like(c)
    col[:] = L("EDE6D4")
    col = np.where((k == 1)[..., None], np.where(((q * 5) % 1 < .5)[..., None], L("3D63A3"), L("EFE8D8")), col)
    col = np.where((k == 2)[..., None], L("2E4E8E"), col)
    patch = ((q * 3).astype(int) + (t * 3).astype(int)) % 2 == 0
    col = np.where((k == 3)[..., None], np.where(patch[..., None], L("A9C0DC"), L("C9D8EA")), col)
    col = col * (1 + .06 * n2)[..., None]
    c[m] = np.where(((q < .03) | (q > .97))[..., None], col * .75, col)[m]
    m, s, t = region("sail")
    col = L("F1EBDA") * (1 + .07 * n2 + .05 * n1)[..., None]
    col = np.where((t < .12)[..., None], L("3D63A3"), col)
    slant = np.minimum(s - t / 2, 1 - t / 2 - s)  # the sides of a sail drawn with its foot along t = 0 and head at (.5, 1)
    col = np.where(((slant > -.02) & (slant < .05) & (t > .1))[..., None], L("3D63A3"), col)
    c[m] = np.where((np.abs((s * 5) % 1 - .5) > .485)[..., None], col * .82, col)[m]
    return np.clip(c, 0, 1) ** (1 / 2.2)


def setup(W, D, EAVE, RIDGE):
    """Set the grocery's measures to this house: its walls, frame, gable, roof and deck read them."""
    gro.W, gro.D, gro.EAVE, gro.RIDGE = W, D, EAVE, RIDGE
    gro.APEX = RIDGE - gro.THICK
    gro.K = (RIDGE - (EAVE - .12)) / (W + .4)


def finish(g):
    """Trim faces into the lower left quarter of the Detail atlas."""
    g.faces = [(pts, [(u * .5, v * .5) for u, v in uvs] if mat == "Trim" else uvs, "Detail" if mat == "Trim" else mat, sh, sm)
               for pts, uvs, mat, sh, sm in g.faces]
    return g


def quad(g, pts, mat, region=None, shade=1.0, hint=None, uv=None, st=None):
    if region:
        gro.region_face(g, pts, region, shade, hint, st)
    else:
        gro.poly(g, pts, mat, uv or [(0, 0), (1, 0), (1, 1), (0, 1)], shade, hint)


def open_front(g, front, gap, low, pier_top=.95):
    """A front open between two stone piers: piers, timber posts on them, a lintel and the eave beam."""
    W, EAVE = gro.W, gro.EAVE
    hole = (gap, 2 * W - gap, -1, EAVE - .3)
    gro.plinth(g, front, [hole], z1=pier_top, low=low)
    front.wall(g, EAVE - .45, EAVE, [], "Plaster", 2.4, (.9, 1))
    for u in (gap / 2, 2 * W - gap / 2):
        if low:
            front.quad(g, u - .14, u + .14, pier_top, EAVE - .1, .03, "Wood", shade=(.42, .42))
        else:
            front.beam(g, (u, pier_top), (u, EAVE - .15), .26, .14)
    front.beam(g, (-.12, EAVE - .1), (2 * W + .12, EAVE - .1), .2)
    if not low:
        front.beam(g, (gap / 2, EAVE - .4), (2 * W - gap / 2, EAVE - .4), .16, .1)
        for s, u in ((1, gap / 2 + .12), (-1, 2 * W - gap / 2 - .12)):  # knee braces from the posts to the lintel
            front.beam(g, (u, EAVE - 1.05), (u + s * .6, EAVE - .45), .12, .08)
        for u in (gap / 2, 2 * W - gap / 2):  # blue rope bindings as on the sheet
            lashing(g, front.at(u, EAVE - .62, .07), UP, .17, turns=3, gap=.03, thick=.014)
    # Where the side walls end at the opening they show their thickness.
    for x in (-W, W):
        inner = x + (.12 if x < 0 else -.12)
        quad(g, [(x, -gro.D, 0), (inner, -gro.D, 0), (inner, -gro.D, EAVE), (x, -gro.D, EAVE)], "Plaster", shade=.8, hint=(0, -1, 0),
             uv=[(0, 0), (.05, 0), (.05, EAVE / 2.4), (0, EAVE / 2.4)])


def interior(g, back_region, back_span, low, shade=.45):
    """The inside seen through the open front: floor, the inner walls and a flat ceiling under the eaves."""
    W, D, EAVE = gro.W, gro.D, gro.EAVE
    x0, x1, y1 = -W + .12, W - .12, D - .12
    quad(g, [(x0, -D, .02), (x1, -D, .02), (x1, y1, .02), (x0, y1, .02)], "Stone", shade=.28, hint=UP,
         uv=[(0, 0), (2 * W / 1.6, 0), (2 * W / 1.6, 2 * D / 1.6), (0, 2 * D / 1.6)])
    back = gro.Side((x0, y1, 0), (1, 0, 0), x1 - x0)
    back.wall(g, 0, EAVE, [], "Plaster", 2.4, (shade * .8, shade))
    u0, u1, z0, z1 = back_span
    quad(g, [back.at(u0, z0, .01), back.at(u1, z0, .01), back.at(u1, z1, .01), back.at(u0, z1, .01)], None, back_region, shade * 1.15, back.n)
    if low:
        return back
    for side in (gro.Side((x0, -D, 0), (0, 1, 0), y1 + D), gro.Side((x1, y1, 0), (0, -1, 0), y1 + D)):
        side.wall(g, 0, EAVE, [], "Plaster", 2.4, (shade * .7, shade * .9))
    quad(g, [(x0, -D, EAVE - .02), (x0, y1, EAVE - .02), (x1, y1, EAVE - .02), (x1, -D, EAVE - .02)], "Wood", shade=.3, hint=-UP,
         uv=[(0, .03), (2 * D / 2, .03), (2 * D / 2, .97), (0, .97)])
    for y in np.linspace(-D + .4, y1 - .3, 4):  # ceiling joists
        box(g, (x0, y, EAVE - .1), (x1, y, EAVE - .1), .12, .16, band=2, shade=(.32, .32), ends=False)
    return back


def hanging_sign(g, front, region, low, metal="iron", reach=1.05, top=2.62, size=.62):
    """A bracket out from the right front corner past the side, a shield hung under it, face to the street."""
    W, D = gro.W, gro.D
    root = np.array([W - .05, -D - .08, top])
    tip = root + [reach, 0, 0]
    box(g, root, tip, .05, .05, mat=metal, ends=False)
    if not low:
        box(g, root - [0, 0, .45], root + [reach * .55, 0, -.02], .035, .035, mat=metal, ends=False)
        rope_path(g, [tip + [-.02, 0, .0], tip + [.06, 0, .08], tip + [.0, 0, .16], tip + [-.08, 0, .1]], .012, 4, metal)
    cx = root[0] + reach * .62
    half = size / 2
    top_y = top - .2
    pts = [np.array([cx + x * half, root[1], top_y - .92 * half + y * half]) for x, y in SHIELD]
    st = [(.5 + x * .5, .5 + y * .5) for x, y in SHIELD]
    gro.region_face(g, [p + [0, -.02, 0] for p in pts], region, 1.0, (0, -1, 0), st)
    gro.region_face(g, [p + [0, .02, 0] for p in pts], "dark", .7, (0, 1, 0), st)
    if not low:
        for i in range(len(pts)):
            a, b = pts[i], pts[(i + 1) % len(pts)]
            gro.region_face(g, [a + [0, .02, 0], b + [0, .02, 0], b + [0, -.02, 0], a + [0, -.02, 0]], "dark", .6, None)
    for x in (-.6, .6):
        a = np.array([cx + x * half, root[1], top_y])
        box(g, a, np.array([cx + x * half * .8, root[1], top - .02]), .012, .012, mat=metal, ends=False)


def downpipe(g, x, y, top):
    cylinder(g, (x, y, .05), (x, y, top - .05), .045, .045, 6, "Trim", "bronze", caps=(False, False))
    box(g, (x, y, top - .05), (x, y, top + .03), .11, .11, mat="bronze")


def stone_ring(g, c0, c1, z0, z1, sh, skip=(), u0=0.0):
    """Four stone faces between the footprint c0 at z0 and c1 at z1 (corners round from front-left). skip: sides not drawn."""
    for j in range(4):
        if j in skip:
            continue
        a0, b0, a1, b1 = c0[j], c0[(j + 1) % 4], c1[j], c1[(j + 1) % 4]
        w_ = math.dist(a0, b0)
        quad(g, [(*a0, z0), (*b0, z0), (*b1, z1), (*a1, z1)], "Stone", shade=[sh[0], sh[0], sh[1], sh[1]],
             uv=[(u0 + j * 1.1, z0 / 1.2), (u0 + j * 1.1 + w_ / 1.2, z0 / 1.2), (u0 + j * 1.1 + w_ / 1.2, z1 / 1.2), (u0 + j * 1.1, z1 / 1.2)])


def chimney(g, low):
    """The stone stack built against the left wall by the forge: a broad foot flush with the front pier and
    the wall's stone base, stepping in to the shaft that rises past the eaves to above the ridge, black with soot at the top."""
    W, D = gro.W, gro.D
    top = gro.RIDGE + 1.25
    # The foot: from the front corner back along the wall, as high as the forge, its top sloping in to the shaft.
    fx0, fx1, fy0, fy1, fz = -W - 1.1, -W + .02, -D - .05, -.95, 1.55
    foot = [(fx0, fy0), (fx1, fy0), (fx1, fy1), (fx0, fy1)]
    # Side 1 (x = fx1) lies against the wall.
    stone_ring(g, foot, foot, 0, fz, (.62, .7), skip=(1,))
    x0, x1, y0, y1 = -W - .82, -W + .02, -2.3, -1.3
    shaft = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    z_step = fz + .45
    if low:  # the foot's top as one sloping roof of stone towards the street side
        quad(g, [(fx0, fy0, fz), (fx0, fy1, fz), (x0, y1, z_step), (x0, y0, z_step)], "Stone", shade=.6, hint=(-1, 0, 1),
             uv=[(0, 0), (1.2, 0), (1.2, .4), (0, .4)])
    else:
        stone_ring(g, foot, shaft, fz, z_step, (.66, .58), skip=(1,))
    rows = 2 if low else 5
    for i in range(rows):
        z0, z1 = z_step + (top - z_step) * i / rows, z_step + (top - z_step) * (i + 1) / rows
        k0, k1 = .05 * (1 - z0 / top), .05 * (1 - z1 / top)
        soot0, soot1 = max(0, z0 / top - .55) * 2, max(0, z1 / top - .55) * 2
        # Shades are linear (three.js multiplies COLOR_0 before the display curve): soot wants them very low.
        sh0, sh1 = .55 - .5 * min(soot0, 1) ** .7, .55 - .5 * min(soot1, 1) ** .7
        c0 = [(x0 - k0, y0 - k0), (x1, y0 - k0), (x1, y1 + k0), (x0 - k0, y1 + k0)]
        c1 = [(x0 - k1, y0 - k1), (x1, y0 - k1), (x1, y1 + k1), (x0 - k1, y1 + k1)]
        stone_ring(g, c0, c1, z0, z1, (sh0, sh1), skip=(1,) if z1 <= gro.EAVE + .01 else ())
    cap = [(x0 - .08, y0 - .08), (x1 + .08, y0 - .08), (x1 + .08, y1 + .08), (x0 - .08, y1 + .08)]
    for j in range(4):
        a, b = cap[j], cap[(j + 1) % 4]
        quad(g, [(*a, top), (*b, top), (*b, top + .22), (*a, top + .22)], "Stone", shade=.06, uv=[(0, 0), (.8, 0), (.8, .18), (0, .18)])
    quad(g, [(*p, top + .22) for p in cap], "Stone", shade=.06, hint=UP, uv=[(0, 0), (.8, 0), (.8, .8), (0, .8)])
    mouth = [(x0 + .12, y0 + .12), (x1 - .12, y0 + .12), (x1 - .12, y1 - .12), (x0 + .12, y1 - .12)]
    gro.region_face(g, [(*p, top + .225) for p in mouth], "dark", .3, UP)


# ---------- 回鉚鐵鋪 ----------

SMITHY = dict(W=3.0, D=2.75, EAVE=2.9, RIDGE=5.1)
SM_BACK_DOOR = (2.15, 3.85, 0, 2.35)
SM_BACK_WINDOW = (.75, 1.45, 1.25, 2.05)
SM_SIDE_WINDOW = (2.0, 3.4, 1.25, 2.15)


def small_window(g, side, hole, low, hood=True):
    """A latticed window, with a little roof of boards over it on the side wall."""
    u0, u1, z0, z1 = hole
    d = .01 if low else -.08
    gro.region_face(g, [side.at(u0, z0, d), side.at(u1, z0, d), side.at(u1, z1, d), side.at(u0, z1, d)], "glass", 1.0, side.n)
    if low:
        side.quad(g, u0 - .1, u1 + .1, z1, z1 + .12, .04, "Wood", shade=(.4, .4))
        return
    side.reveal(g, hole, .08, "Plaster", .8, sill=False)
    for u in (u0 - .05, u1 + .05):
        side.beam(g, (u, z0 - .05), (u, z1 + .05), .1, .05)
    side.beam(g, (u0 - .1, z0 - .05), (u1 + .1, z0 - .05), .1, .06)
    if hood:
        a, b = side.at(u0 - .25, z1 + .32, 0), side.at(u1 + .25, z1 + .32, 0)
        c, d2 = side.at(u1 + .25, z1 + .1, .42), side.at(u0 - .25, z1 + .1, .42)
        quad(g, [d2, c, b, a], "Wood", shade=.75, hint=side.n + UP, uv=[(0, .28), (2, .28), (2, .47), (0, .47)])
        quad(g, [a, b, c, d2], "Wood", shade=.35, hint=-side.n - UP, uv=[(0, .28), (2, .28), (2, .47), (0, .47)])
        for u in (u0 - .15, u1 + .15):
            box(g, side.at(u, z1 + .05, 0), side.at(u, z1 + .14, .38), .05, .05, band=1, shade=(.45, .45))


def barn_doors(g, side, hole, low):
    u0, u1, z0, z1 = hole
    mid = (u0 + u1) / 2
    for a, b in ((u0, mid), (mid, u1)):
        d = .01 if low else -.06
        leaf = [side.at(a, z0, d), side.at(b, z0, d), side.at(b, z1, d), side.at(a, z1, d)]
        w = (b - a) / 1.1
        quad(g, leaf, "Wood", shade=[.6, .6, .7, .7], hint=side.n, uv=[(0, 0), (0, w), (z1 / 2, w), (z1 / 2, 0)])
        if low:
            continue
        for z in (.35, 1.2, 2.0):  # ledges and Z braces, as on the sheet
            side.beam(g, (a + .06, z), (b - .06, z), .12, .04, shade=.42)
        side.beam(g, (a + .12, .42), (b - .12, 1.13), .1, .04, shade=.42)
        side.beam(g, (a + .12, 1.27), (b - .12, 1.93), .1, .04, shade=.42)
        for z in (.55, 1.85):
            hinge = a + .04 if a == u0 else b - .04
            box(g, side.at(hinge, z, 0), side.at(hinge + (.36 if a == u0 else -.36), z, 0), .012, .06, mat="door_iron", ends=False)
        ring = side.at(mid + (-.12 if a == u0 else .12), 1.15, .02)
        rope_path(g, [ring + side.r * .06 * math.sin(q) - UP * .06 * math.cos(q) for q in np.linspace(0, TAU, 9)], .011, 4, "iron")
    if not low:
        side.reveal(g, hole, .06, "Wood", .45, sill=False)
        for u in (u0 - .07, u1 + .07):
            side.beam(g, (u, 0), (u, z1 + .14), .14)
        side.beam(g, (u0 - .14, z1 + .07), (u1 + .14, z1 + .07), .14)


def block(g, xa, xb, ya, yb, za, zb, region, shade=.85, faces="fsbt"):
    """An upright block of one atlas region: f front (-y), s the +x side, b back, t top."""
    sides = {"f": ([(xa, ya, za), (xb, ya, za), (xb, ya, zb), (xa, ya, zb)], (0, -1, 0)),
             "s": ([(xb, ya, za), (xb, yb, za), (xb, yb, zb), (xb, ya, zb)], (1, 0, 0)),
             "b": ([(xb, yb, za), (xa, yb, za), (xa, yb, zb), (xb, yb, zb)], (0, 1, 0)),
             "t": ([(xa, ya, zb), (xb, ya, zb), (xb, yb, zb), (xa, yb, zb)], (0, 0, 1))}
    for k in faces:
        pts, hint = sides[k]
        gro.region_face(g, pts, region, shade, hint)


def forge(g, low):
    """Brick hearth against the left wall near the front, the arched fire mouth to the street, a hood to the chimney."""
    W = gro.W
    x0, x1, y0, y1 = -W + .12, -W + 1.32, -2.45, -1.15
    block(g, x0, x1, y0, y1, 0, .78, "brick", .8, "fst")
    gro.region_face(g, [(x0, y0 - .01, .78), (x1, y0 - .01, .78), (x1, y0 - .01, 1.75), (x0, y0 - .01, 1.75)], "forge", 1.0, (0, -1, 0))
    if low:
        block(g, x0, x1, y0 + .05, y1, .78, 1.75, "brick", .7, "st")
        return
    block(g, x0, x1, y0 + .02, y1, 1.75, 1.95, "brick", .55, "fst")
    block(g, x1 - .2, x1, y0 + .02, y1, .78, 1.75, "brick", .7, "s")
    g.face([(x0 + .22, y0 + .1, .80), (x1 - .22, y0 + .1, .80), (x1 - .22, y1 - .1, .80), (x0 + .22, y1 - .1, .80)],
           [(0, 0), (1, 0), (1, 1), (0, 1)], "Fire", [1, 1, 1, 1])
    # The hood narrowing up from the fire box to the wall, towards the chimney.
    top = gro.EAVE - .02
    lo = [(x0, y0 - .02), (x1 + .03, y0 - .02), (x1 + .03, y1 + .02)]
    hi = [(x0, y0 + .3), (x0 + .5, y0 + .3), (x0 + .5, y1 - .25)]
    centre = np.array([x0 + .3, (y0 + y1) / 2, 2.3])
    for (a, b), (c, d) in zip(zip(lo, lo[1:]), zip(hi, hi[1:])):
        pts = [np.array([*a, 1.95]), np.array([*b, 1.95]), np.array([*d, top]), np.array([*c, top])]
        out = (pts[0] + pts[2]) / 2 - centre
        gro.region_face(g, pts, "brick", .55, out)
    for dx in (.95, 1.05):  # tongs and a poker leaning on the hearth
        box(g, (x0 + dx, y0 - .05, 0), (x0 + dx + .05, y0 - .12, .95), .02, .02, mat="iron", ends=False)


def anvil(g, at, k=1.3):
    """The anvil on its stump, horn to +x so the street sees its outline; k scales it up from life size to read in the game."""
    at = np.asarray(at, float)
    cylinder(g, at, at + [0, 0, .46 * k], .24 * k, .22 * k, 9, "Wood", shade=(.5, .7), caps=(False, True))
    base = at + [0, 0, .46 * k]
    box(g, base + [-.17 * k, 0, .05 * k], base + [.17 * k, 0, .05 * k], .26 * k, .1 * k, mat="door_iron")
    box(g, base + [-.09 * k, 0, .16 * k], base + [.09 * k, 0, .16 * k], .13 * k, .14 * k, mat="door_iron")
    box(g, base + [-.26 * k, 0, .28 * k], base + [.24 * k, 0, .28 * k], .16 * k, .1 * k, mat="door_iron")
    lathe(g, base + [.24 * k, 0, .28 * k], [(.05 * k, 0), (.04 * k, .1 * k), (.02 * k, .19 * k), (0, .24 * k)], 6, "Trim", "door_iron", axis=(1, 0, 0))
    # A hammer lying across the face.
    box(g, base + [-.12 * k, -.02, .34 * k], base + [.06 * k, -.2 * k, .34 * k], .025, .025, band=2, shade=(.6, .6), ends=False)
    box(g, base + [-.14 * k, .03, .34 * k], base + [-.1 * k, -.04, .34 * k], .05, .05, mat="door_iron")


def bucket(g, at):
    at = np.asarray(at, float)
    lathe(g, at, [(0, 0), (.17, 0), (.19, .36), (.18, .38), (.15, .37), (0, .33)], 9, "Trim", "crate")
    for z in (.08, .3):
        rope_path(g, [at + [.185 * math.cos(q), .185 * math.sin(q), z] for q in np.linspace(0, TAU, 10)], .008, 3, "iron")
    for dx in (-.04, .05):
        box(g, at + [dx, 0, .2], at + [dx * 2, .05, .78], .018, .018, mat="iron", ends=False)


def bench(g, x0, x1, y0, y1, top=.82):
    box(g, (x0, (y0 + y1) / 2, top - .04), (x1, (y0 + y1) / 2, top - .04), y1 - y0, .08, band=0, shade=(.7, .7))
    for x in (x0 + .08, x1 - .08):
        for y in (y0 + .08, y1 - .08):
            box(g, (x, y, 0), (x, y, top - .08), .08, .08, band=1, shade=(.45, .5), ends=False)
    box(g, (x0 + .08, (y0 + y1) / 2, .25), (x1 - .08, (y0 + y1) / 2, .25), .06, .06, band=1, shade=(.4, .4))
    box(g, (x0 + .3, y0 + .25, top + .06), (x0 + .55, y0 + .25, top + .06), .18, .12, mat="crate")
    box(g, (x1 - .6, y0 + .2, top + .01), (x1 - .25, y0 + .25, top + .01), .03, .02, mat="iron", ends=False)
    box(g, (x1 - .2, y0 + .35, top + .02), (x1 - .2, y0 + .62, top + .02), .03, .03, band=2, shade=(.6, .6), ends=False)
    box(g, (x1 - .26, y0 + .62, top + .03), (x1 - .14, y0 + .62, top + .03), .05, .05, mat="iron")


def press(g, at, low):
    """The hand screw press of the sheet, at the right of the open front: a timber stand, two iron posts, the head beam
    and the screw, and beside it the big spoked flywheel, its face to the street, on its own post, a crank on the rim."""
    at = np.asarray(at, float)
    hub = at + [.78, -.45, 1.45]
    r = .62
    box(g, at + [-.4, 0, .4], at + [.4, 0, .4], .6, .8, band=3, shade=(.55, .7))
    wheel = [hub + [r * math.cos(q), 0, r * math.sin(q)] for q in np.linspace(0, TAU, 9 if low else 21)]
    if low:
        rope_path(g, wheel, .05, 3, "door_iron", turns_per_m=1)
        box(g, at + [0, 0, .8], at + [0, 0, 2.1], .62, .2, band=1, shade=(.5, .6), ends=False)
        box(g, hub + [0, .25, -1.45], hub + [0, .25, .05], .14, .14, band=1, shade=(.45, .55), ends=False)
        for q in (0, math.pi / 2):
            box(g, hub - [r * math.cos(q), 0, r * math.sin(q)], hub + [r * math.cos(q), 0, r * math.sin(q)], .05, .05, mat="door_iron", ends=False)
        return
    for dx in (-.28, .28):
        box(g, at + [dx, 0, .8], at + [dx, 0, 2.0], .11, .11, mat="door_iron", ends=False)
    box(g, at + [-.42, 0, 2.06], at + [.42, 0, 2.06], .2, .16, band=2, shade=(.6, .6))
    cylinder(g, at + [0, 0, 1.12], at + [0, 0, 2.35], .055, .055, 8, "Trim", "door_iron", caps=(True, True), cap_region="door_iron")
    box(g, at + [-.2, 0, 1.1], at + [.2, 0, 1.1], .26, .08, mat="door_iron")
    box(g, at + [-.22, 0, .86], at + [.22, 0, .86], .3, .1, mat="door_iron")
    # The bar of the screw, and the shaft from the head across to the wheel.
    box(g, at + [-.35, 0, 2.28], at + [.35, 0, 2.28], .035, .035, mat="door_iron")
    box(g, at + [.42, 0, 2.06], hub + [0, .12, .12], .06, .06, mat="door_iron", ends=False)
    # The wheel's post behind it, from the floor to the hub, and a foot.
    box(g, hub + [0, .2, -1.45], hub + [0, .2, .1], .16, .16, band=1, shade=(.45, .6), ends=False)
    box(g, hub + [-.3, .2, -1.4], hub + [.3, .2, -1.4], .2, .1, band=1, shade=(.45, .5))
    rope_path(g, wheel, .055, 6, "door_iron", turns_per_m=1)
    rope_path(g, [hub + [r * .86 * math.cos(q), 0, r * .86 * math.sin(q)] for q in np.linspace(0, TAU, 17)], .02, 4, "door_iron", turns_per_m=1)
    for k in range(6):
        q = TAU * k / 6 + .3
        box(g, hub, hub + [r * .86 * math.cos(q), 0, r * .86 * math.sin(q)], .04, .04, mat="door_iron", ends=False)
    cylinder(g, hub + [0, .28, 0], hub + [0, -.08, 0], .07, .07, 6, "Trim", "door_iron", caps=(False, True), cap_region="door_iron")
    # The crank: an arm on the rim out to the street, a wooden grip.
    grip = hub + [r * math.cos(-.7), 0, r * math.sin(-.7)]
    box(g, grip, grip + [0, -.2, 0], .04, .04, mat="door_iron", ends=False)
    cylinder(g, grip + [0, -.18, 0], grip + [0, -.36, 0], .03, .03, 6, "Wood", caps=(False, True))


def smithy_house(low):
    setup(**SMITHY)
    W, D, EAVE = gro.W, gro.D, gro.EAVE
    g = Geo()
    front, right, back, left = gro.walls()
    open_front(g, front, .62, low)
    gro.plinth(g, right, [], low=low)
    gro.plinth(g, left, [], low=low)
    gro.plinth(g, back, [SM_BACK_DOOR], low=low, z1=.55)
    back.wall(g, -1.4, 0, [], "Stone", 1.6, (.45, .75), out=.05)
    for s in (-1, 1):
        x = s * (W + .05)
        quad(g, [(x, D - .6, -1.4), (x, D + .05, -1.4), (x, D + .05, 0), (x, D - .6, 0)], "Stone", shade=.55, hint=(s, 0, 0),
             uv=[(0, 0), (.4, 0), (.4, .9), (0, .9)])
    right.wall(g, gro.PLINTH, EAVE, [SM_SIDE_WINDOW], "Plaster", 2.4, (.9, 1))
    left.wall(g, gro.PLINTH, EAVE, [], "Plaster", 2.4, (.86, .96))
    back.wall(g, .55, EAVE, [SM_BACK_DOOR, SM_BACK_WINDOW], "Plaster", 2.4, (.88, 1))
    for sd in (front, back):
        gro.gable(g, sd, low)
        if not low:  # a collar beam and the blue rope cross where it meets the king post
            sd.beam(g, (W - 1.9, EAVE + .78), (W + 1.9, EAVE + .78), .16)
            for a, b in (((W - .16, EAVE + .62), (W + .16, EAVE + .94)), ((W - .16, EAVE + .94), (W + .16, EAVE + .62))):
                box(g, sd.at(*a, .1), sd.at(*b, .1), .035, .035, mat="rope_blue", ends=False)
    gro.frame(g, right, [.1, 1.4, 4.1, 5.4], low)
    gro.frame(g, left, [.1, 1.8, 3.7, 5.4], low)
    gro.frame(g, back, [.1, 1.95, 4.05, 5.9], low, sill=False)
    if not low:
        for sd in (right, left):
            sd.beam(g, (1.47, 2.05), (2.05, EAVE - .2), .14)
            sd.beam(g, (4.03, 2.05), (3.45, EAVE - .2), .14)
            for u in (.1, 5.4):
                lashing(g, sd.at(u, 2.35, .07), UP, .15, turns=3, gap=.03, thick=.013)
    else:
        for sd in (right, back, left):
            for u in (.1, sd.width - .1):
                sd.quad(g, u - .1, u + .1, gro.PLINTH, EAVE - .2, .02, "Wood", shade=(.4, .4))
    small_window(g, right, SM_SIDE_WINDOW, low)
    small_window(g, back, SM_BACK_WINDOW, low, hood=False)
    barn_doors(g, back, SM_BACK_DOOR, low)
    gro.roof(g, low)
    chimney(g, low)
    interior(g, "blades", (1.5, 4.3, .8, 2.25), low)
    forge(g, low)
    press(g, (1.1, -1.35, 0), low)
    if not low:
        anvil(g, (-1.05, -1.95, 0))
        bucket(g, (-1.55, -2.45, 0))
        bench(g, -.35, 1.45, .85, 1.55)
        # Six blades on the rail of the back wall, in front of the painted ones.
        box(g, (-1.3, D - .2, 2.02), (1.3, D - .2, 2.02), .06, .06, band=2, shade=(.5, .5))
        for k in range(6):
            x = -1.05 + k * .42
            box(g, (x, D - .24, 1.84), (x, D - .24, 1.02), .05 + .01 * (k % 3), .008, mat="iron", ends=False)
            box(g, (x - .07, D - .24, 1.86), (x + .07, D - .24, 1.86), .02, .03, mat="brass", ends=False)
            box(g, (x, D - .24, 1.87), (x, D - .24, 2.0), .022, .022, band=k % 4, shade=(.45, .45), ends=False)
        # The tool board on the right wall behind the press.
        rgt = gro.Side((W - .12, D - .12, 0), (0, -1, 0), 2 * D - .12)
        gro.region_face(g, [rgt.at(.6, 1.35, .01), rgt.at(2.6, 1.35, .01), rgt.at(2.6, 2.3, .01), rgt.at(.6, 2.3, .01)], "tools", .8, rgt.n)
        downpipe(g, W + .07, D - .12, EAVE)
    hanging_sign(g, front, "smith_sign", low)
    return g


def deck_goods(g, low):
    """Crates and a barrel on the deck, as on the back of the sheet."""
    y = gro.D + .5
    for (x, dy, size, z) in ((-1.9, 0, .5, 0), (-1.35, .1, .45, 0), (-1.65, .05, .38, .5)):
        box(g, (x, y + dy, z + size / 2), (x + size, y + dy, z + size / 2), size, size, mat="crate")
        if low:
            return
    at = np.array([2.2, y + .2, 0])
    lathe(g, at, [(0, 0), (.24, 0), (.28, .3), (.27, .55), (.24, .62), (0, .6)], 10, "Trim", "crate")
    for z in (.08, .3, .52):
        rope_path(g, [at + [.265 * math.cos(q), .265 * math.sin(q), z] for q in np.linspace(0, TAU, 11)], .01, 3, "iron")
    rope_path(g, [at + [.5 + .1 * math.cos(q), .1 * math.sin(q), .02 + .01 * q] for q in np.linspace(0, TAU * 2.5, 21)], .016, 4, "rope_blue")


# ---------- 折帆裁縫舖 ----------

TAILOR = dict(W=2.3, D=2.25, EAVE=2.75, RIDGE=4.9)
TA_BACK_WINDOW = (1.75, 2.85, 1.15, 2.05)


def drape(g, a, b, sag, drop, region, rows=3, cols=6, shade=1.0, facing=(0, -1, 0)):
    """A cloth hung from the line a-b, sagging in the middle and falling `drop` below it, both faces."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    facing = np.asarray(facing, float)
    pts = [[a + (b - a) * (j / cols) - UP * (sag * 4 * (j / cols) * (1 - j / cols) + drop * i / rows)
            + facing * .02 * math.sin(math.pi * j / cols) for j in range(cols + 1)] for i in range(rows + 1)]
    for i in range(rows):
        for j in range(cols):
            q = [pts[i + 1][j], pts[i + 1][j + 1], pts[i][j + 1], pts[i][j]]
            st = [(j / cols, 1 - (i + 1) / rows), ((j + 1) / cols, 1 - (i + 1) / rows), ((j + 1) / cols, 1 - i / rows), (j / cols, 1 - i / rows)]
            gro.region_face(g, q, region, shade, facing, st)
            gro.region_face(g, q, region, shade * .6, -facing, st)


def dummy(g, at):
    """The dressmaker's dummy with a jacket and a short skirt, on a brass stand with three feet."""
    at = np.asarray(at, float)
    for k in range(3):
        q = TAU * k / 3 + .4
        box(g, at + [0, 0, .06], at + [.28 * math.cos(q), .28 * math.sin(q), .02], .04, .03, mat="brass", ends=False)
    cylinder(g, at + [0, 0, .04], at + [0, 0, .95], .025, .02, 6, "Trim", "brass")
    lathe(g, at + [0, 0, .92], [(.17, 0), (.15, .12), (.14, .24), (.16, .38), (.19, .50), (.17, .58), (.08, .64), (.04, .66), (0, .74)],
          10, "Trim", "jacket")
    lathe(g, at + [0, 0, .62], [(.22, 0), (.19, .16), (.16, .30), (.15, .32)], 10, "Trim", "canvas")


def tailor_house(low):
    setup(**TAILOR)
    W, D, EAVE = gro.W, gro.D, gro.EAVE
    gro.STALL = (.35, 2 * W - .35, .95, 2.45)
    g = Geo()
    front, right, back, left = gro.walls()
    open_front(g, front, .5, low, pier_top=.75)
    for sd in (right, left):
        gro.plinth(g, sd, [], low=low)
        sd.wall(g, gro.PLINTH, EAVE, [], "Plaster", 2.4, (.9, 1))
    gro.plinth(g, back, [], low=low)
    back.wall(g, gro.PLINTH, EAVE, [TA_BACK_WINDOW], "Plaster", 2.4, (.88, 1))
    for sd in (front, back):
        gro.gable(g, sd, low)
    gro.frame(g, right, [.1, 2.0, 4.4], low)
    gro.frame(g, left, [.1, 2.25, 4.4], low)
    gro.frame(g, back, [.1, 4.5], low)
    if not low:
        right.beam(g, (2.2, gro.PLINTH + .1), (3.9, EAVE - .25), .16)  # the long brace of the side view
        back.beam(g, (.15, 2.2), (2 * W - .15, 2.2), .14)
        for sd in (right, left, back):
            for u in (.1, sd.width - .1):
                lashing(g, sd.at(u, 1.15, .07), UP, .15, turns=3, gap=.03, thick=.013)
    else:
        for sd in (right, back, left):
            for u in (.1, sd.width - .1):
                sd.quad(g, u - .1, u + .1, gro.PLINTH, EAVE - .2, .02, "Wood", shade=(.4, .4))
    # The back window, its shutters closed, as on the sheet.
    u0, u1, z0, z1 = TA_BACK_WINDOW
    d = .01 if low else -.06
    gro.region_face(g, [back.at(u0, z0, d), back.at(u1, z0, d), back.at(u1, z1, d), back.at(u0, z1, d)], "shutter", 1.0, back.n)
    if not low:
        back.reveal(g, TA_BACK_WINDOW, .06, "Wood", .45, sill=False)
        back.beam(g, (u0 - .12, z1 + .08), (u1 + .12, z1 + .08), .14, .06)
        box(g, back.at(u0 - .18, z0 - .06, .06), back.at(u1 + .18, z0 - .06, .06), .14, .08, band=1, shade=(.55, .55))
        for u in (u0 + .15, u1 - .15):
            box(g, back.at(u, z0 - .1, .02), back.at(u, z0 - .5, .02), .06, .06, band=1, shade=(.45, .45))
    gro.roof(g, low)
    gro.awning(g, front, low)
    interior(g, "bolts", (.9, 3.7, .55, 2.35), low)
    # The counter on the right of the front with a cloth over it; the dummy on the left.
    cx0, cx1, cy0, cy1 = .05, 1.95, -1.95, -1.4
    if low:
        quad(g, [(cx0, cy0, 0), (cx1, cy0, 0), (cx1, cy0, 1.0), (cx0, cy0, 1.0)], "Wood", shade=.7, hint=(0, -1, 0),
             uv=[(0, .03), (1, .03), (1, .97), (0, .97)])
    else:
        box(g, (cx0, (cy0 + cy1) / 2, .5), (cx1, (cy0 + cy1) / 2, .5), cy1 - cy0, 1.0, band=3, shade=(.55, .75))
        box(g, (cx0 - .05, (cy0 + cy1) / 2, 1.02), (cx1 + .05, (cy0 + cy1) / 2, 1.02), cy1 - cy0 + .12, .05, band=0, shade=(.8, .8))
        drape(g, (cx0 + .1, cy0 - .07, 1.0), (cx1 - .1, cy0 - .07, 1.0), .18, .35, "canvas")
        for k, (x, region) in enumerate(((1.25, "canvas"), (1.62, "sail"))):
            cylinder(g, (x - .2, cy0 + .2 + .08 * k, 1.11), (x + .2, cy0 + .2 + .08 * k, 1.11), .065, .065, 8, "Trim", region,
                     caps=(True, True), cap_region=region)
        lathe(g, (.45, cy0 + .3, 1.045), [(0, 0), (.16, 0), (.2, .12), (.21, .15)], 9, "Trim", "crate")
        lathe(g, (.85, cy0 + .3, 1.045), [(0, 0), (.06, 0), (.065, .16), (.055, .18)], 7, "Trim", "brass")
        for s in (-1, 1):  # the shears in the pot
            box(g, (.85, cy0 + .3, 1.15), (.85 + s * .05, cy0 + .3, 1.34), .02, .006, mat="brass", ends=False)
        dummy(g, (-.95, -1.3, 0))
        # The curtain tied back at the left of the opening.
        drape(g, (-W + .5, -D + .05, EAVE - .45), (-W + .82, -D + .05, EAVE - .45), .0, 2.0, "canvas", rows=4, cols=2)
        # A barrel by the left pier, outside.
        at = np.array([-W - .3, -D - .45, 0])
        lathe(g, at, [(0, 0), (.22, 0), (.26, .28), (.25, .5), (.22, .58), (0, .56)], 10, "Trim", "crate")
        for z in (.08, .3, .5):
            rope_path(g, [at + [.245 * math.cos(q), .245 * math.sin(q), z] for q in np.linspace(0, TAU, 11)], .01, 3, "rope_blue")
        # The sail hung in the front gable from a rope knot under the ridge, its foot tied out to the gable corners,
        # bellied out a little, and a loose fold of sailcloth caught up under it.
        head = front.at(W, gro.APEX - .3, .14)
        clews = (front.at(W - 1.45, EAVE + .42, .16), front.at(W + 1.3, EAVE + .5, .16))
        rows, cols = 3, 6
        grid = []
        for i in range(rows + 1):
            t = i / rows
            row = []
            for j in range(cols + 1):
                q = j / cols
                foot = clews[0] + (clews[1] - clews[0]) * q
                p = foot + (head - foot) * t
                row.append(p + front.n * .10 * math.sin(math.pi * t) * math.sin(math.pi * q) * (1 - t) - UP * .12 * math.sin(math.pi * q) * (1 - t))
            grid.append(row)
        for i in range(rows):
            for j in range(cols):
                st = [(.5 * (i / rows) + (j / cols) * (1 - i / rows), i / rows), (.5 * (i / rows) + ((j + 1) / cols) * (1 - i / rows), i / rows),
                      (.5 * ((i + 1) / rows) + ((j + 1) / cols) * (1 - (i + 1) / rows), (i + 1) / rows),
                      (.5 * ((i + 1) / rows) + (j / cols) * (1 - (i + 1) / rows), (i + 1) / rows)]
                q = [grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]]
                gro.region_face(g, q, "sail", 1.0, front.n, st)
                gro.region_face(g, q, "sail", .6, -front.n, st)
        drape(g, clews[0] + front.n * .04, clews[1] + front.n * .04, .38, .22, "canvas", rows=2, cols=6, facing=front.n)
        for dx, dz, r in ((0, .04, .07), (-.06, -.02, .05), (.06, -.02, .05)):
            lathe(g, head + front.r * dx + UP * (dz - r), [(0, 0), (r * .8, r * .4), (r, r), (r * .8, r * 1.6), (0, r * 2)], 6, "Trim", "rope_blue")
        rope_path(g, [head + UP * .05, front.at(W, gro.APEX - .05, .05)], .018, 4, "rope_blue")
        # The washing line along the back between the corner posts, four cloths on it.
        a, b = back.at(.25, 2.25, .25), back.at(2 * W - .25, 2.25, .25)
        rope_path(g, [a + (b - a) * t - UP * .18 * 4 * t * (1 - t) for t in np.linspace(0, 1, 9)], .01, 3, "rope_tan")
        for k in range(4):
            t0, t1 = .18 + k * .17, .30 + k * .17
            p0 = a + (b - a) * t0 - UP * (.18 * 4 * t0 * (1 - t0) + .01)
            p1 = a + (b - a) * t1 - UP * (.18 * 4 * t1 * (1 - t1) + .01)
            drop = .55 + .12 * (k % 2)
            st = [(k / 4 + .01, 0), ((k + 1) / 4 - .01, 0), ((k + 1) / 4 - .01, 1), (k / 4 + .01, 1)]
            pts = [p0 - UP * drop + back.n * .03, p1 - UP * drop + back.n * .03, p1, p0]
            gro.region_face(g, pts, "laundry", 1.0, back.n, st)
            gro.region_face(g, pts, "laundry", .6, -back.n, st)
        box(g, back.at(.6, .3, .35), back.at(1.15, .3, .35), .5, .55, mat="crate")
        lathe(g, back.at(2 * W - .55, 0, .32), [(0, 0), (.13, .04), (.19, .2), (.13, .37), (0, .4)], 8, "Trim", "float_glass")
        downpipe(g, W + .07, -D + .12, EAVE)
        gro.lantern(g, left, 2 * D - .35, low)
    hanging_sign(g, front, "tailor_sign", low, metal="brass", reach=.9, top=2.55, size=.56)
    return g


HOUSE_NOTES = {
    "Smithy": ("Origin: middle of the 6 x 5.5 m footprint at street level. The open forge front faces +Z glTF (-Y Blender), "
               "the chimney stands on the left (-X), the sign hangs on the right. Back double doors and Smithy_Deck over the water "
               "(-Z glTF); leave the deck out where the back is not on water. Water 0.8 m under the street. "
               "Places in Blender x, y (= glTF x, -z), metres: `stand` the smith at the anvil, `forge` the fire."),
    "Tailor": ("Origin: middle of the 4.6 x 4.5 m footprint at street level. The open shop front under the striped awning faces "
               "+Z glTF; the counter on the right, the dummy on the left, the sign on the right. No deck. "
               "`stand`: the tailor behind the counter, Blender x, y (= glTF x, -z)."),
}


def house(kind, low):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    register()
    # Small pictures: the floor's texture memory is near its limit (development-notes.md).
    big = 64 if low else 128
    lw.material("Plaster", lw.image("plaster", gro.paint_plaster(big)), rough=.95)
    lw.material("Stone", lw.image("stone", gro.paint_blocks(big)[0]), rough=.92)
    lw.material("Roof", lw.image("slate", gro.paint_slate(big)[0]), rough=.7)
    lw.material("Wood", lw.image("wood", lw.paint_wood(big)), rough=.8)
    lw.material("Detail", lw.image("detail", paint_detail(256 if low else 512)), rough=.6, two_sided=kind == "Tailor")
    mats = ["Plaster", "Stone", "Roof", "Wood", "Detail"]
    if kind == "Smithy":
        fire = lw.material("Fire", lw.image("fire", np.ones((4, 4, 3)) * srgb("FF9A3C")), rough=.9)
        shader = fire.node_tree.nodes["Principled BSDF"]
        shader.inputs["Emission Color"].default_value = (*linear(srgb("FF8A2A")), 1)
        shader.inputs["Emission Strength"].default_value = 1.6
        mats.append("Fire")
    tag = "_Low" if low else ""
    root = bpy.data.objects.new(kind + tag, None)
    bpy.context.scene.collection.objects.link(root)
    parts = {kind + "_House" + tag: finish(smithy_house(low) if kind == "Smithy" else tailor_house(low))}
    if kind == "Smithy":
        g = gro.deck(low)
        deck_goods(g, low)
        parts["Smithy_Deck" + tag] = finish(g)
    made = {}
    for name, g in parts.items():
        obj = g.mesh(name, [m for m in mats if any(f[2] == m for f in g.faces)])
        obj.parent = root
        made[name] = g.triangles()
    extras = {"note": HOUSE_NOTES[kind], "width": 2 * gro.W, "depth": 2 * gro.D, "ridge": gro.RIDGE, "lod": "far" if low else "near"}
    if kind == "Smithy":
        extras.update(name="回鉚鐵鋪", deck_out=gro.DECK_OUT, water=gro.WATER, stand=[-1.05, -2.5], forge=[-2.3, -1.8],
                      chimney_top=round(gro.RIDGE + 1.47, 2))
    else:
        extras.update(name="折帆裁縫舖", stand=[1.0, -.9], counter=[1.0, -1.67])
    root[kind.lower()] = extras
    path = OUT / f"{kind.lower()}{'_low' if low else ''}.glb"
    lw.export(path)
    lw.report(path)
    total = sum(made.values())
    print("HOUSE", path.name, made, "all", total)
    assert total <= (1100 if low else 9000), total
    return total


def smithy():
    for low in (False, True):
        house("Smithy", low)


def tailor():
    for low in (False, True):
        house("Tailor", low)


# =====================================================================================================================
# People: 岱衡 the smith and 芊緒 the tailor, on the bones, clips and face rig of build_floor_024_npcs.py

import floor_024_kit as kit  # noqa: E402
import build_floor_024_npcs as npc  # noqa: E402
from mathutils import Vector  # noqa: E402


class Lean(kit.Model):
    """The kit atlas with every painted rectangle scaled, so the same paints fit one small colour picture."""

    def __init__(self, name, size, scale):
        super().__init__(name, size, halve_color=True)
        self.scale = scale

    def surface(self, grid, paint, px, *args, **kw):
        super().surface(grid, paint, (max(6, px[0] * self.scale), max(6, px[1] * self.scale)), *args, **kw)


class Skull(npc.Head):
    def __init__(self, center, size, jaw, nose, grid):
        super().__init__(center, size, jaw, nose)
        self.grid = grid

    cheek = 0.0

    def point(self, turn, lat):
        p = super().point(turn, lat)
        if not self.cheek:
            return p
        x, z = p[..., 0] - self.c[0], p[..., 2] - self.c[2]
        front = np.clip(-(p[..., 1] - self.c[1]) / self.size[1], 0, 1) ** .5
        d = 0
        for s in (-1, 1):
            d = d - .0045 * npc.bell(x, z, s * .047, -.020, .013, .010) + .0035 * npc.bell(x, z, s * .046, -.052, .013, .014)
        p = p.copy()
        p[..., 1] += self.cheek * d * front
        return p

    def solve(self, rows=None, cols=None):
        return super().solve(*self.grid)


class Person(npc.Figure):
    """npc.Figure with the row and column counts scaled by `res`; below .7 the hands become mittens."""

    def __init__(self, name, head, weights, res, size, scale):
        self.m, self.head, self.w, self.res = Lean(name, size, scale), head, weights, res
        self.fine = res > .7

    def n(self, k, lo=3):
        return max(lo, int(round(k * self.res)))

    def face(self, skin, scalp, hairline, blush, lips, iris, light, lash, brow, eye=(.0345, .0235),
             brow_size=.0042, tilt=.0022, smile=.0022, stubble=0, over=None):
        h, hw, fine = self.head, self.headw, self.fine
        paint = npc.face_paint(skin, scalp, hairline, blush, lips, stubble)
        self.add(h.solve(), over(paint) if over else paint, (720, 620), weight=hw)
        width, tall = eye
        s = np.linspace(-1, 1, 13 if fine else 9)
        top = tall * .56 * (1 - np.abs(s) ** 2.3) ** .62
        low = -tall * .44 * (1 - np.abs(s) ** 2.6) ** .75
        for side in (-1, 1):
            cx = side * .0315
            xs = cx + s * width / 2
            lean = side * s * tilt

            def sheet(lo, hi, rows, lift, spread=0.0):
                return np.array([[h.skin(x + spread * side * max(0, side * q) ** 3, a + (b - a) * k + le,
                                         lift + .0012 * (1 - q * q))
                                  for x, a, b, le, q in zip(xs, lo, hi, lean, s)] for k in np.linspace(0, 1, rows)])

            shut = low * .75
            rows = 6 if fine else 4
            self.add(sheet(low, top, rows, .0010), npc.eye_paint(iris, light, width / tall), (168, 116), closed=False,
                     weight=hw, keys={"Blink": sheet(shut - .0002, shut + .0002, rows, .0004)})
            thick = .0019 + .0017 * np.clip(side * s * .8 + .5, 0, 1.3)
            rows = 3 if fine else 2
            self.add(sheet(top - .0012, top + thick, rows, .0022, .0032), kit.plain(lash, .6), (64, 12), closed=False,
                     weight=hw, keys={"Blink": sheet(shut - .0010, shut + thick * .55, rows, .0022, .0032)})
            if fine:
                self.add(sheet(low - .0007, low + .0002, 3, .0016), kit.plain("8A5448", .7), (64, 8), closed=False,
                         weight=hw, keys={"Blink": sheet(shut - .0007, shut + .0002, 3, .0012)})
                crease = top + .0048
                self.add(sheet(crease, crease + .0007, 2, .0010), kit.plain("B5705A", .7), (64, 8), closed=False, weight=hw)
            bx = np.linspace(-1, 1, 13 if fine else 7)
            outer = side * bx
            arch = .0215 + .0045 * (1 - (outer - .25) ** 2) - .001 * outer
            body = brow_size * (1 - np.clip(outer, 0, 1) ** 2 * .75) * (1 - np.clip(-outer - .8, 0, 1) * 2)
            self.add(np.array([[h.skin(cx + side * .002 + q * .0205, a + b * k, .0022)
                                for q, a, b in zip(bx, arch, body)] for k in np.linspace(-.5, .5, 3 if fine else 2)]),
                     kit.hair(brow, brow), (80, 16), closed=False, weight=hw)
        s = np.linspace(-1, 1, 11 if fine else 7)

        def mouth(half, gap, lift):
            curve = -.0628 + smile * s * s
            return np.array([[h.skin(q * half, c + gap * (k - .62) * (1 - abs(q) ** 2.2) ** .7, lift)
                              for q, c in zip(s, curve)] for k in np.linspace(0, 1, 5 if fine else 3)])

        self.add(mouth(.0150, .0015, .0012), npc.mouth_paint, (64, 40), closed=False, weight=hw,
                 keys={"Talk": mouth(.0125, .0125, .0016)})

    def lock(self, path, width, depth, paint, px=(40, 150), rows=14, lift=.008):
        head = self.head
        rows = self.n(rows, 4)
        p = kit.spline(np.c_[np.linspace(0, 1, len(path)), np.asarray(path, float)], rows)
        pts = np.array([head.point(np.radians(a), np.radians(b)) for a, b, _ in p])
        out = pts - (head.c + [0, .01, 0])
        out /= np.linalg.norm(out, axis=1)[:, None]
        pts = pts + out * (lift + p[:, 2:])
        tan = np.gradient(pts, axis=0)
        tan /= np.linalg.norm(tan, axis=1)[:, None]
        side = np.cross(tan, out)
        t = np.linspace(0, 1, rows)
        taper = np.clip(.55 + 1.6 * t, 0, 1) * (1 - t ** 3.2) + .02
        a = TAU * np.arange(6 if self.fine else 4) / (6 if self.fine else 4)
        g = (pts[:, None] + side[:, None] * (np.cos(a)[None] * width * taper[:, None])[:, :, None]
             + out[:, None] * (np.sin(a)[None] * depth * taper[:, None])[:, :, None])
        self.add(g, paint, px, weight=self.headw)

    def hand(self, wrist, aim, side, size, skin):
        d = np.asarray(aim, float) / np.linalg.norm(aim)
        palm = np.array([-side, 0, 0.0])
        palm -= d * palm.dot(d)
        palm /= np.linalg.norm(palm)
        fwd = np.array([0, -1.0, 0]) + d * d[1]
        fwd -= palm * fwd.dot(palm)
        fwd /= np.linalg.norm(fwd)
        origin = np.asarray(wrist, float)
        name = f"Hand.{'L' if side > 0 else 'R'}"
        paint = kit.plain(skin, .58, 0, .05)

        def at(a, b, c):
            return origin + (d * a + fwd * b + palm * c) * size

        def weight(_):
            return {name: 1}

        keys = [(0, -.012, 0, 0, .024, .019), (.25, .012, 0, 0, .026, .017), (.6, .048, 0, .001, .037, .0155)]
        thumb = [(0, .016, .020, .006, .0125), (.4, .040, .038, .016, .0115), (.75, .064, .043, .024, .0096),
                 (1, .082, .042, .030, .0066)]
        if not self.fine:
            mitt = keys + [(.8, .086, -.001, .004, .036, .012), (.9, .128, -.002, .022, .031, .011),
                           (1, .150, -.002, .044, .022, .009)]
            self.add(kit.tube([(t, *at(a, b, c), ra * size, rb * size) for t, a, b, c, ra, rb in mitt], 6, 6, fwd),
                     paint, (60, 60), weight=weight)
            self.add(kit.tube([(t, *at(a, b, c), r * size, r * size) for t, a, b, c, r in thumb], 3, 5, fwd),
                     paint, (20, 30), weight=weight)
            return
        keys.append((1, .086, -.001, .002, .034, .011))
        self.add(kit.tube([(t, *at(a, b, c), ra * size, rb * size) for t, a, b, c, ra, rb in keys], 7, 10, fwd),
                 paint, (72, 64), weight=weight)
        fingers = [[(0, .076, b, .001, .0090), (.35, .076 + length * .40, b * 1.06, .004, .0084),
                    (.7, .076 + length * .74, b * 1.06, .015, .0076), (1, .076 + length * .93, b * 1.03, .031, .0058)]
                   for b, length in ((.0265, .066), (.0090, .074), (-.0085, .069), (-.0250, .054))] + [thumb]
        for path in fingers:
            self.add(kit.tube([(t, *at(a, b, c), r * size, r * size) for t, a, b, c, r in path], 5, 6, fwd),
                     paint, (24, 48), weight=weight)

    def boot(self, x, side, size, shaft, color, sole):
        tag = "L" if side > 0 else "R"

        def weight(v):
            k = npc.ease(.07, .13, v[2])
            return {f"Foot.{tag}": 1 - k, f"LowerLeg.{tag}": k}

        toe = .018 * side
        keys = [(0, x, .060, .046, .026, .030), (.12, x, .048, .050, .036, .046), (.4, x, -.015, .052, .037, .050),
                (.65, x + toe * .5, -.085, .038, .045, .036), (.88, x + toe, -.145, .032, .041, .029),
                (1, x + toe, -.176, .028, .020, .017)]
        self.add(kit.tube([(t, a, b * size, c, r * size, q) for t, a, b, c, r, q in keys], self.n(12, 6), self.n(12, 6)),
                 kit.leather(color), (130, 170), weight=weight)
        self.add(kit.tube([(t, a, b * size * 1.02, .010, r * size * 1.10, .010) for t, a, b, c, r, q in keys],
                          self.n(12, 6), self.n(8, 5)), kit.leather(sole), (60, 110), weight=weight)
        self.add(kit.rings([(z, x, y, a, b, c) for z, y, a, b, c in shaft], self.n(8, 3), self.n(14, 6)),
                 kit.leather(color), (180, 200), weight=weight)

    def button(self, center, radii, paint, weight=None):
        if self.fine:
            self.ball(center, radii, paint, (22, 18), weight or self.w, rows=5, cols=7)

    def ring(self, center, radius, thin, plane, paint, weight=None, steps=12):
        """A closed loop of wire. plane: the two axes it lies in, e.g. (1, 2) for x and z."""
        t = np.linspace(0, TAU, steps + 1)
        pts = np.tile(np.asarray(center, float), (steps + 1, 1))
        pts[:, plane[0]] += radius * np.cos(t)
        pts[:, plane[1]] += radius * np.sin(t)
        self.add(kit.tube(np.c_[t, pts, np.full((steps + 1, 2), thin)], steps + 1, 5,
                          (1, 0, 0) if 0 not in plane else (0, 1, 0)), paint, (40, 8), weight=weight or self.w)


def uv(h, w):
    v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
    return v, u


def grimy(code, amount=.5, wear=.18, rough=.9, dirt="3A2A22", fx=5, fy=4):
    base = kit.cloth(code, wear, rough)

    def paint(h, w):
        c, b, r, m = base(h, w)
        k = np.clip((kit.noise(h, w, fx, fy, 3) - .56) * 5, 0, 1)[:, :, None] * amount
        return c * (1 - k) + kit.rgb(dirt) * k, b, r, m
    return paint


def scalp(f, edge, rows, cols, lift, paint, px):
    """A hair cap from the hairline `edge` [(turn deg from the nose, height deg)] up to the crown."""
    head = f.head
    turn = np.linspace(-math.pi, math.pi, cols, endpoint=False)
    e = np.asarray(edge, float)
    lo = np.radians(np.interp(np.degrees(np.abs(turn)), e[:, 0], e[:, 1]))
    k = np.linspace(0, 1, rows)[:, None]
    lat = lo[None] + (np.radians(88) - lo[None]) * k
    g = head.point(turn[None], lat)
    out = g - (head.c + [0, .01, 0])
    out /= np.linalg.norm(out, axis=2, keepdims=True)
    f.add(g + out * lift(k, turn[None])[:, :, None], paint, px, weight=f.headw, caps=(False, True))


def strap_path(keys, rows, wide, thin):
    return kit.tube([(t, x, y, z, wide, thin) for t, x, y, z in keys], rows, 6)


def finish_person(f, joints, filename, height, idle, talk, cap):
    heavy = sorted(((p["rows"] - 1) * (p["cols"] - (not p["closed"])) * 2 * len(p["layers"]), i)
                   for i, p in enumerate(f.m.parts))[::-1][:12]
    print("heaviest parts:", [(c, f.m.parts[i]["rows"], f.m.parts[i]["cols"], round(float(f.m.parts[i]["layers"][0][..., 2].mean()), 2))
                              for c, i in heavy])
    objects = f.m.build()
    body = objects["Body"]
    arm = npc.rig(f.m.name + " rig", joints)
    body.parent = arm
    body.modifiers.new("Armature", "ARMATURE").object = arm
    unknown = {g.name for g in body.vertex_groups} - {b.name for b in arm.data.bones}
    assert not unknown, unknown
    assert all(v.groups for v in body.data.vertices)
    # One colour picture only: the kit also makes roughness/metal and normal pictures; drop them for memory.
    tree = f.m.material.node_tree
    shader = tree.nodes["Principled BSDF"]
    for node in list(tree.nodes):
        if node.type == "TEX_IMAGE" and not node.image.name.endswith("color"):
            image = node.image
            tree.nodes.remove(node)
            bpy.data.images.remove(image)
        elif node.type in ("SEPARATE_COLOR", "NORMAL_MAP"):
            tree.nodes.remove(node)
    shader.inputs["Roughness"].default_value = .74
    shader.inputs["Metallic"].default_value = 0
    bpy.context.scene.render.fps = npc.FPS
    npc.record(arm, "Idle", 144, idle)
    npc.record(arm, "Talk", 96, talk)
    out = OUT / filename
    kit.export(out, animations=True)
    heights = [v.co.z for v in body.data.vertices]
    triangles = sum(len(p.vertices) - 2 for p in body.data.polygons)
    images = [(i.name, i.size[:]) for i in bpy.data.images if i.users and not i.name.endswith("AO")]
    print("NPC:", filename, out.stat().st_size, "bytes", triangles, "triangles", round(min(heights), 3),
          round(max(heights), 3), "m", len(arm.data.bones), "bones", images)
    assert triangles <= cap, (filename, triangles)
    assert abs(max(heights) - height) < height * .05, max(heights)
    assert abs(min(heights)) < .01
    assert [k.name for k in body.data.shape_keys.key_blocks] == ["Basis", "Blink", "Talk"]


# ---------- 岱衡, the smith ----------

def apron_paint(h, w):
    v, u = uv(h, w)
    n = kit.noise(h, w, 5, 8, 4)
    c = kit.tint(kit.rgb("8C3A22"), .70 + .5 * n) * np.ones((h, w, 1))
    soot = np.clip((kit.noise(h, w, 4, 6, 3) - .56) * 4, 0, 1)[:, :, None] * .75
    c = c * (1 - soot) + kit.rgb("2B1D18") * soot
    d = np.minimum(np.minimum(u, 1 - u) * w, np.minimum(v, 1 - v) * h)
    c[(d > max(1.5, w * .025)) & (d < max(2.5, w * .04))] *= .55
    pocket = (u > .60) & (u < .88) & (v > .26) & (v < .46)
    inner = (u > .615) & (u < .865) & (v > .27) & (v < .45)
    c[pocket] *= .82
    c[pocket & ~inner] *= .55
    for ru, rv in ((.06, .97), (.94, .97), (.05, .55), (.95, .55), (.05, .04), (.95, .04), (.62, .45), (.86, .45)):
        r = np.hypot((u - ru) * w, (v - rv) * h)
        c[r < max(1.2, w * .022)] = kit.rgb("D4A84E")
    return c, n * 1.2, .6, 0


def towel_paint(h, w):
    c, b, r, m = grimy("E6D8BA", .3, .12, dirt="8A7458")(h, w)
    v, u = uv(h, w)
    for lo, hi in ((.10, .14), (.18, .20)):
        c[(v > lo) & (v < hi)] = kit.rgb("A8423A")
    return c, b, r, m


def shirt_paint(code, skin, v_top, half):
    base = grimy(code, .55, .2, dirt="2E2A2E")

    def paint(h, w):
        c, b, r, m = base(h, w)
        v, u = uv(h, w)
        open_ = np.abs(u - .5) < half * np.clip((v - v_top) / (1 - v_top), 0, 1)
        c[open_] = kit.rgb(skin) * .9
        return c, b, r, m
    return paint


def rugged_face(beard_code, edge_code, line_code):
    """Paint over npc.face_paint: a short full beard with a crisp edge from the sideburns along the jaw round the
    chin, joined to the moustache, the lips kept clear; and an anime stroke under each cheekbone.
    x, z are face_paint's own face-local measures (mouth at z -.066)."""
    def over(base):
        def paint(h, w):
            out, b, r, m = base(h, w)
            v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
            q = u * 2 - 1
            turn = math.pi * (.42 * q + .58 * q ** 3)
            z = .1125 * np.sin((v - .5) * math.pi)
            x = .075 * np.cos((v - .5) * math.pi) * np.sin(turn)
            front = np.cos(turn) > -.15
            ax = np.abs(x)
            n = kit.noise(h, w, w / 6, h / 6, 1)
            # The top edge of the beard: low at the mouth, rising past the mouth corners up the jaw to the sideburn.
            top = np.interp(ax, [0, .022, .034, .046, .058, .068, .078], [-.0545, -.0575, -.068, -.070, -.056, -.030, .004])
            top = top + .0025 * (n - .5)
            k = np.clip((top - z) * 900, 0, 1) * front
            bottom = np.interp(ax, [0, .03, .05, .066, .08], [-.135, -.128, -.108, -.085, -.050])
            k = k * np.clip((z - bottom) * 900, 0, 1)
            lips = npc.bell(x, z, 0, -.0665, .0135, .0052) > .35
            k[lips] = 0
            # A bare band between the lower lip and the chin tuft, as an anime short beard has.
            k = k * (1 - .75 * (npc.bell(x, z, 0, -.0745, .010, .0035) > .5))
            col = kit.rgb(beard_code) * (1 - .25 * n[..., None]) + kit.rgb(edge_code) * .25 * n[..., None]
            out = out * (1 - .88 * k[..., None]) + col * .88 * k[..., None]
            # A soft fade just above the edge, the stubble.
            fade = np.clip((top + .007 - z) * 140, 0, 1) * (1 - k) * front * (z > bottom)
            fade[lips] = 0
            out = out * (1 - .35 * fade[..., None]) + kit.rgb(beard_code) * .35 * fade[..., None]
            for sd in (-1, 1):  # the cheekbone stroke, thin and slanting down to the mouth
                t = np.clip(((x - sd * .054) * sd * -.6 + (z + .030) * -.8) / .0225, 0, 1)
                cx, cz = sd * .054 - sd * .6 * .0225 * t, -.030 - .8 * .0225 * t
                dist = np.hypot(x - cx, z - cz)
                line = np.clip((.0015 * (1 - t) + .0004 - dist) * 2600, 0, 1) * (np.cos(turn) > 0)
                out = out * (1 - .7 * line[..., None]) + kit.rgb(line_code) * .7 * line[..., None]
            return out, b, r, m
        return paint
    return over


def daiheng(low=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    res = .4 if low else .75
    head = Skull((0, -.004, 1.688), (.080, .100, .119), .30, 1.15, (14, 16) if low else (30, 34))
    head.cheek = 1.0
    f = Person("Daiheng" + ("_Low" if low else ""), head, npc.body_weight([
        (1.078, "Hips"), (1.178, "Spine"), (1.258, "Spine"), (1.358, "Chest"), (1.533, "Chest"), (1.563, "Neck"),
        (1.573, "Neck"), (1.603, "Head")]), res, 512 if low else 1024, .25 if low else .5)
    n = f.n
    skin = "C98E62"
    f.face(skin, "2B2729", .20, "B86A50", "9A5A4A", "4A3020", "A27A48", "1E1616", "2A2424", (.0300, .0175),
           .0070, .0004, .0005, .15, over=rugged_face("2E2A2C", "5A5456", "7A4630"))
    for s in (-1, 1):
        f.ball((s * .079, .006, 1.675), (.011, .019, .030), kit.plain(skin, .6), (40, 40), rot=(0, s * .12, s * .35),
               rows=n(8, 4), cols=n(10, 5))

    # Short hair swept back, a grey streak at the right temple, goatee and moustache
    dark, grey, beard = kit.hair("2B2729", "6A6266"), kit.hair("8E8A8A", "D6D2CE"), kit.hair("3A3436", "5E5858")
    scalp(f, [(0, 36), (40, 32), (70, 18), (85, -6), (100, -2), (130, -24), (180, -34)], n(11, 5), n(30, 12),
          lambda k, t: .004 + .020 * k ** .7 * (.8 + .2 * np.cos(t)), dark, (300, 120))
    fronts = (-34, -18, -4, 10, 24, 38) if f.fine else (-26, 2, 30)
    for t0 in fronts:
        f.lock([(t0, 34, .004), (t0 * 1.05, 52, .018), (t0 * 1.15, 70, .028), (t0 * 1.4, 84, .030)], .016, .007, dark,
               (40, 120), 10)
    for t0 in ((130, 155, 180, 205, 230) if f.fine else (140, 180, 220)):
        f.lock([(t0, 84, .026), (t0, 60, .024), (t0, 30, .016), (t0, -5, .008), (t0, -26, .002)], .020, .008, dark,
               (40, 150), 12)
    for s in (-1, 1):
        for t0 in ((70, 95, 115) if f.fine else (90,)):
            if s < 0 and t0 < 100:  # these become the grey streak below
                continue
            f.lock([(s * t0, 60, .020), (s * (t0 + 10), 35, .012), (s * (t0 + 20), 8, .006)], .015, .006, dark,
                   (32, 90), 8)
    # The streak: painted on the cap (streaked) with two grey-white locks lying on it, from the right temple swept back.
    # Lifts clear the cap (it rises .004 at the hairline to about .014 here), so the strands lie on it, not in it.
    for t0, z0, wd, ln in (((-64, 34, .012, 1), (-70, 26, .013, .9), (-77, 18, .012, .8), (-84, 10, .010, .7))
                           if f.fine else ((-72, 22, .022, .9),)):
        f.lock([(t0, z0, .006), (t0 - 16 * ln, z0 + 9 * ln, .013), (t0 - 36 * ln, z0 + 14 * ln, .017),
                (t0 - 58 * ln, z0 + 13 * ln, .016), (t0 - 78 * ln, z0 + 7 * ln, .011)], wd, .004, grey, (32, 110), 10)
    if f.fine:
        f.lock([(-8, 40, .010), (-12, 30, .012), (-16, 22, .006)], .006, .003, dark, (16, 60), 6)
    s9 = np.linspace(-1, 1, n(9, 5))
    f.add(np.array([[head.skin(q * .025, -.054 - .013 * q * q + t * .0062, .0028) for q in s9]
                    for t in np.linspace(0, 1, n(3, 2))]), beard, (60, 20), closed=False, weight=f.headw)
    f.add(np.array([[head.skin(q * (.009 + .006 * t), -.0735 - .030 * t, .0030) for q in s9]
                    for t in np.linspace(0, 1, n(5, 3))]), beard, (50, 50), closed=False, weight=f.headw)
    for s in (-1, 1):
        f.add(np.array([[head.skin(s * (.022 + .006 * q), -.064 - .022 * t, .0026) for q in (0, 1)]
                        for t in np.linspace(0, 1, n(4, 2))]), beard, (12, 30), closed=False, weight=f.headw)

    f.add(kit.rings([(1.52, 0, .006, .064, .062, .064), (1.62, 0, .004, .060, .060, .062)], n(4, 2), n(20, 8)),
          kit.plain(skin, .58), (100, 60))

    # Blue-grey work shirt, sleeves rolled above the elbow
    blue = "4E5C80"
    shirt = kit.rings([(1.03, 0, .006, .165, .118, .116), (1.13, 0, .006, .162, .116, .112), (1.24, 0, .004, .176, .128, .118),
                       (1.35, 0, .002, .205, .142, .128), (1.44, 0, .002, .218, .138, .130), (1.50, 0, .006, .196, .110, .112),
                       (1.548, 0, .008, .098, .074, .080)], n(22, 8), n(36, 12), 2.35)
    if f.fine:
        shirt = npc.rumple(npc.folds(shirt, 9, np.interp(np.linspace(0, 1, len(shirt)), [0, .5, 1], [.02, .01, 0]), .4, 2),
                           .005, 8, 6)
    f.add(shirt, shirt_paint(blue, skin, .92, .04), (400, 300))
    tree = npc.lookup(shirt, True)
    if f.fine:
        collar = kit.rings([(1.575, 0, .008, .072, .070, .074), (1.555, 0, .008, .084, .078, .082),
                            (1.53, 0, .006, .102, .090, .092)], 3, 24, 2.2)
        f.add(collar, grimy(blue, .4), (260, 30), thick=.004, caps=(False, False))

    sh, el, wr = np.array([.198, .006, 1.483]), np.array([.262, .026, 1.205]), np.array([.285, -.028, .960])
    for s in (-1, 1):
        w = npc.arm_weight(s, .19, el[2], wr[2])

        def at(q, s=s):
            return q[0] * s, q[1], q[2]

        def mid(k, s=s):
            return at(el + (wr - el) * k)

        sleeve = kit.tube([(0, s * .120, .006, 1.495, .058, .064), (.12, s * .185, .006, 1.483, .072, .076),
                           (.32, s * .226, .012, 1.39, .068, .072), (.56, s * .252, .022, 1.27, .062, .064),
                           (.78, *mid(-.04), .060, .060), (1, *mid(.06), .058, .058)], n(14, 6), n(14, 6))
        if f.fine:
            sleeve = npc.rumple(npc.folds(sleeve, 5, np.linspace(.01, .04, len(sleeve)), s, 8), .004, 5, 8)
        f.add(sleeve, grimy(blue, .5, .2, dirt="2E2A2E"), (220, 300), weight=w)
        f.add(kit.tube([(0, *mid(.0), .064, .064), (.4, *mid(.06), .070, .068), (1, *mid(.15), .058, .056)], n(5, 3), n(14, 6)),
              grimy("9EA0A6", .35), (200, 60), weight=w)
        f.add(kit.tube([(0, *mid(.08), .047, .044), (.35, *mid(.38), .047, .041), (1, *at(wr), .031, .025)], n(7, 3), n(10, 6)),
              grimy(skin, .25, .05, dirt="7A5440", fx=3, fy=6), (110, 150), weight=w)
        f.hand(at(wr), (wr - el) * [s, 1, 1], s, 1.12, skin)

    # Rust-red leather bib apron with brass rivets, straps crossed behind
    def half(z):
        return np.interp(z, [.60, 1.05, 1.26, 1.47], [.215, .162, .122, .112])

    def chest_y(x, z):
        hit = npc.front_of(tree, x, z)
        return hit.y if hit else npc.front_of(tree, 0, z).y

    zs = np.linspace(.60, 1.47, n(16, 6))
    across = np.linspace(-1, 1, n(11, 5))
    apron = np.zeros((len(zs), len(across), 3))
    for i, z in enumerate(zs):
        for j, q in enumerate(across):
            x = q * half(z)
            if z >= 1.05:
                y = chest_y(x, z) - .014
            else:
                y = chest_y(float(np.clip(x, -.15, .15)), 1.05) - .014 - .03 * (1.05 - z)
            y += .05 * abs(q) ** 3 * (z < 1.2)
            apron[i, j] = x, y, z
    f.add(apron, apron_paint, (200, 300), closed=False, thick=.006)

    def top(x, y):
        hit = tree.ray_cast(Vector((x, y, 3)), Vector((0, 0, -1)))[0]
        return hit.z if hit else 1.55

    def back(x, z):
        hit = tree.ray_cast(Vector((x, 3, z)), Vector((0, -1, 0)))[0]
        return (hit.y if hit else .13) + .006

    brass = kit.metal("D0A548", "6B4F22", .15)
    for s in (-1, 1):
        y0 = chest_y(s * .098, 1.455) - .016
        f.add(strap_path([(0, s * .100, y0, 1.455), (.2, s * .110, chest_y(s * .11, 1.52) - .010, 1.52),
                          (.40, s * .122, -.04, top(s * .122, -.04) + .007), (.54, s * .124, .05, top(s * .124, .05) + .007),
                          (.70, s * .10, back(s * .10, 1.44), 1.44), (.85, s * .02, back(s * .02, 1.31), 1.31),
                          (1, -s * .07, back(-s * .07, 1.18), 1.18)], n(16, 6), .019, .0035),
              kit.leather("7A3220"), (40, 200))
        f.m.box((.032, .008, .030), (s * .100, y0 - .006, 1.44), brass, (20, 20), "Body", .003, weight=f.w)

    leather_dark = kit.leather("3E261A")
    f.add(kit.rings([(1.03, 0, .004, .176, .142, .132), (1.04, 0, .004, .180, .146, .136), (1.07, 0, .004, .180, .146, .136),
                     (1.08, 0, .004, .176, .142, .132)], 4, n(36, 12), 2.35), leather_dark, (420, 30))
    f.m.box((.056, .012, .050), (0, -.148, 1.055), brass, (30, 30), "Body", .004, weight=f.w)
    hips = lambda v: {"Hips": 1}  # noqa: E731
    # Hammer at the left hip, gloves and a striped towel at the right
    f.add(kit.tube([(0, .190, -.080, .86, .013, .013), (1, .190, -.080, 1.05, .015, .015)], 3, n(8, 5)),
          kit.wood("8A5A32", "4A2E1A"), (30, 100), weight=hips)
    f.m.box((.036, .110, .040), (.190, -.085, 1.07), kit.metal("7A7E84", "3A3A3A", .4), (40, 60), "Body", .006,
            weight=hips)
    f.add(kit.rings([(.96, .190, -.080, .022, .022, .022), (1.00, .190, -.080, .022, .022, .022)], 2, n(10, 6)),
          leather_dark, (40, 12), weight=hips)
    glove = [(-.038, .06), (.038, .06), (.042, -.01), (.040, -.10), (.030, -.104), (.022, -.03), (.018, -.112),
             (.006, -.115), (.002, -.03), (-.004, -.114), (-.016, -.112), (-.018, -.03), (-.024, -.104),
             (-.034, -.100), (-.040, -.02)]
    for dx, dz, dy in ((-.118, .975, -.152), (-.088, .958, -.165))[:2 if f.fine else 1]:
        f.m.plate(glove, .014, (dx, dy, dz), kit.leather("4A3428"), (60, 80), "Body", "y")
        f.m.parts[-1]["weight"] = hips
    rows, cols = n(9, 4), n(6, 3)
    towel = np.zeros((rows, cols, 3))
    for i, t in enumerate(np.linspace(0, 1, rows)):
        z = .74 + .33 * t
        for j, q in enumerate(np.linspace(0, 1, cols)):
            a = math.radians(-118 - 52 * q)
            r = .190 + .018 * (1 - t) + .006 * math.sin(q * 9 + t * 3)
            towel[i, j] = r * math.cos(a) * 1.0, .006 + r * math.sin(a) * .80, z
    f.add(towel, towel_paint, (80, 140), closed=False, thick=.003, weight=hips, facing=(-.8, -.6, 0))

    for s in (-1, 1):
        tag = "L" if s > 0 else "R"

        def leg_weight(v, tag=tag):
            hip, knee = npc.ease(.89, 1.01, v[2]), npc.ease(.51, .61, v[2])
            return {"Hips": hip, f"UpperLeg.{tag}": (1 - hip) * knee, f"LowerLeg.{tag}": (1 - hip) * (1 - knee)}

        leg = kit.rings([(1.04, s * .075, .006, .096, .116, .112), (.92, s * .095, .006, .100, .108, .110),
                         (.75, s * .104, .004, .092, .097, .098), (.58, s * .106, -.002, .076, .078, .076),
                         (.44, s * .106, .004, .074, .076, .076)], n(18, 6), n(16, 8))
        if f.fine:
            leg = npc.rumple(npc.folds(leg, 4, np.interp(np.linspace(0, 1, len(leg)), [0, .6, .85, 1], [.01, .03, .06, .03]),
                                       s, 7), .006, 4, 7)
        f.add(leg, grimy("3E302C", .4, .16, dirt="1E1816"), (200, 300), weight=leg_weight)
        boot = "4A2E1E"
        f.boot(s * .105, s, 1.12, [(.060, .012, .050, .054, .054), (.12, .012, .047, .050, .054), (.24, .014, .058, .060, .068),
                                   (.38, .012, .066, .068, .074), (.46, .006, .070, .074, .074), (.49, .004, .072, .077, .076)],
               boot, "1E1410")
        f.add(kit.rings([(.502, s * .105, .004, .076, .081, .080), (.494, s * .105, .004, .082, .087, .086),
                         (.448, s * .105, .006, .080, .085, .086), (.440, s * .105, .006, .074, .079, .080)], 4, n(16, 8)),
              kit.leather("5E3A26"), (180, 40), weight=leg_weight)
        for z, r in ((.395, 1.0), (.16, .78)):
            f.add(kit.rings([(z - .014, s * .105, .010, .073 * r, .078 * r, .080 * r),
                             (z + .014, s * .105, .010, .073 * r, .078 * r, .080 * r)], 2, n(16, 8)),
                  kit.leather("2E1C14"), (160, 16), weight=leg_weight)
            f.m.box((.010, .030, .030), (s * (.105 + .075 * r), .0, z), brass, (16, 16), "Body", .003, weight=leg_weight)

    def idle(p):
        b = npc.wave(p)
        return {"Spine": (.8 + .6 * b, 0, .5 * npc.wave(p, 1, .2)), "Chest": (.9 * b, 0, 0),
                "Neck": (-1, 1.2 * npc.wave(p, 1, .1), 0), "Head": (1.5 - .6 * b, 1.0 * npc.wave(p, 1, .3), 3 * npc.wave(p, 1, .15)),
                "UpperArm.L": (-4 + .7 * b, -3, 0), "LowerArm.L": (-14 + b, 0, -4), "Hand.L": (-6, 0, 0),
                "UpperArm.R": (-4 + .7 * b, 3, 0), "LowerArm.R": (-14 + b, 0, 4), "Hand.R": (-6, 0, 0)}

    def talk(p):
        pose = idle(0)
        g = .5 - .5 * math.cos(TAU * p)
        pose["Head"] = (2 + 3 * npc.wave(p, 3), 2.5 * npc.wave(p, 2), 4 * npc.wave(p, 1))
        pose["UpperArm.R"] = (-4 - 24 * g, 3 + 2 * g, 0)
        pose["LowerArm.R"] = (-14 - 55 * g + 6 * npc.wave(p, 3) * g, 0, 4 - 10 * g)
        pose["Hand.R"] = (-6 + 12 * g, 25 * g, 0)
        return pose

    joints = npc.skeleton(1.543, 1.603, 1.078, 1.178, 1.308, sh, el, wr, (.10, 0, 1.03), (.105, -.006, .57),
                          (.105, .010, .09))
    finish_person(f, joints, "npc_daiheng_low.glb" if low else "npc_daiheng.glb", 1.84, idle, talk,
                  4500 if low else 14000)


# ---------- 芊緒, the tailor ----------

def braid_paint(code, light):
    def paint(h, w):
        v, u = uv(h, w)
        k = (v * 7 + (u % .5 < .25) * .5) % 1
        k = np.sin(math.pi * k)[:, :, None] ** .7
        c = kit.rgb(code) * (1 - k * .55) + kit.rgb(light) * (k * .55)
        return c, k[:, :, 0], .5, 0
    return paint


def vest_paint(h, w):
    c, b, r, m = kit.cloth("1F4B4E", .14)(h, w)
    v, u = uv(h, w)
    open_ = np.abs(u - .5) < .07 * np.clip((v - .72) / .28, 0, 1)
    c[open_] = kit.rgb("E2D6BE")
    c[open_ & (np.abs(u - .5) < .004) & (v > .9)] = kit.rgb("8A6A4A")
    c[(np.abs(u - .5) < .004) & ~open_] *= .5
    return c, b, r, m


def tape_paint(h, w):
    v, u = uv(h, w)
    c = np.ones((h, w, 3)) * kit.rgb("E2BC4C")
    c[((v * h) % 4 < 1) & (u < .45)] = kit.rgb("6A4A22")
    c[((v * h) % 12 < 1)] = kit.rgb("6A4A22")
    return c, np.zeros((h, w)), .6, 0


def tailor_apron(h, w):
    v, u = uv(h, w)
    n = kit.noise(h, w, 6, 8, 4)
    c = kit.tint(kit.rgb("B48C5C"), .86 + .22 * n) * np.ones((h, w, 1))
    c[np.abs(u - .5) < .006] *= .5
    d = np.minimum(np.minimum(u, 1 - u) * w, (1 - v) * h)
    c[(d > 1.5) & (d < 2.5)] *= .75
    for u0 in (.10, .58):
        p = (u > u0) & (u < u0 + .30) & (v > .50) & (v < .70)
        inner = (u > u0 + .012) & (u < u0 + .288) & (v > .51) & (v < .69)
        c[p] *= .92
        c[p & ~inner] *= .7
    paper = (u > .68) & (u < .78) & (v > .66) & (v < .75)
    c[paper] = kit.rgb("DCD2BC")
    c[paper & (np.abs(u - .71) < .008)] = kit.rgb("8A9AA8")
    y = v / .17
    crest = .50 + .22 * np.sin(u * TAU * 4) + .10 * np.sin(u * TAU * 9 + 1)
    band = v < .17
    water = band & (y < crest)
    c[water] = kit.rgb("3E6A9A") * (.85 + .2 * n[water])[:, None]
    c[water & (np.abs(y - crest * .55) < .05)] = kit.rgb("7FA6C8")
    c[band & (np.abs(y - crest) < .07)] = kit.rgb("EAE2CC")
    c[np.abs(v - .19) < .008] = kit.rgb("6A4E30")
    return c, n, .9, 0


def qianxu(low=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    res = .4 if low else .75
    head = Skull((0, -.004, 1.498), (.0755, .094, .1125), .40, .85, (14, 16) if low else (30, 34))
    f = Person("Qianxu" + ("_Low" if low else ""), head, npc.body_weight([
        (.97, "Hips"), (1.05, "Spine"), (1.12, "Spine"), (1.20, "Chest"), (1.345, "Chest"), (1.375, "Neck"),
        (1.39, "Neck"), (1.42, "Head")]), res, 512 if low else 1024, .25 if low else .5)
    n = f.n
    skin = "F2C8A6"
    f.face(skin, "7A3A20", .27, "E8846C", "C85E56", "6A3C1E", "C8904C", "2A1712", "6A3420", (.0335, .0225),
           .0040, .0020, .0028)
    for s in (-1, 1):
        f.ball((s * .0745, .004, 1.490), (.010, .017, .026), kit.plain(skin, .6), (40, 40), rot=(0, s * .12, s * .35),
               rows=n(8, 4), cols=n(10, 5))

    # Auburn hair parted and swept back into braids and a bun, loose waves at the temples
    auburn, braid = kit.hair("7E3E22", "C8743C"), braid_paint("7A3A20", "C87A44")
    scalp(f, [(0, 44), (30, 40), (60, 26), (80, 6), (95, -8), (120, -20), (180, -36)], n(10, 5), n(30, 12),
          lambda k, t: .004 + .010 * k, auburn, (300, 120))
    count = 5 if f.fine else 3
    for i in range(count):
        f.lock([(12 - i * 2, 62 - i, .004), (-10 - i * 8, 50 - i * 3, .010), (-40 - i * 10, 34 - i * 3, .010),
                (-70 - i * 8, 14 - i * 4, .006)], .016, .005, auburn, (40, 120), 10)
    for i in range(count - 1):
        f.lock([(14 + i * 2, 62, .004), (34 + i * 8, 50 - i * 3, .010), (60 + i * 10, 30 - i * 3, .008),
                (84 + i * 8, 8 - i * 4, .004)], .016, .005, auburn, (40, 120), 10)
    for s in (-1, 1):
        f.lock([(s * 62, 22, .006), (s * 67, 0, .010), (s * 62, -22, .016), (s * 67, -46, .018)], .007, .004, auburn,
               (16, 100), 10)
        f.lock([(s * 80, 32, .010), (s * 112, 40, .014), (s * 145, 46, .016), (s * 172, 52, .018)], .013, .011, braid,
               (30, 160), 12)
    f.ball((0, .084, 1.598), (.054, .046, .048), braid, (120, 100), rows=n(9, 5), cols=n(12, 6))
    if f.fine:
        f.ring((0, .096, 1.600), .044, .011, (0, 2), braid, f.headw, 14)
    teal = kit.cloth("2E8C9A", .1, .6)
    for dz, rot in ((.020, (0, .5, .4)), (-.012, (0, -.5, -.3))):
        f.ball((-.060, .070, 1.530 + dz), (.020, .007, .013), teal, (40, 30), rot=rot, rows=n(6, 4), cols=n(8, 5))
    for k, length in ((-1, .10), (1, .085)):
        f.add(np.array([[(-.060 + q * (.008 + .008 * t) + k * .010 * t, .074 + .010 * t + .003 * math.sin(q * 3),
                          1.524 - length * t) for q in np.linspace(-1, 1, 3)] for t in np.linspace(0, 1, n(6, 3))]),
              teal, (30, 80), closed=False, thick=.002, weight=f.headw, facing=(-1, 0, 0))
    gold = kit.metal("D8B04A", "7A5A20", .12)
    if f.fine:
        for s in (-1, 1):
            f.ring((s * .080, .000, 1.452), .010, .0013, (1, 2), gold, f.headw, 12)

    f.add(kit.rings([(1.32, 0, .006, .050, .046, .050), (1.42, 0, .004, .045, .044, .048)], n(4, 2), n(18, 8)),
          kit.plain(skin, .58), (100, 60))

    linen = kit.cloth("EFE4CE", .12)
    blouse = kit.rings([(.985, 0, .004, .124, .096, .098), (1.04, 0, .004, .121, .096, .094), (1.09, 0, .003, .126, .108, .094),
                        (1.16, 0, .000, .134, .122, .096), (1.22, 0, .000, .138, .121, .097), (1.285, 0, .004, .142, .100, .096),
                        (1.33, 0, .006, .126, .080, .086), (1.365, 0, .006, .085, .062, .070)], n(16, 6), n(32, 12), 2.25)
    f.add(blouse, linen, (300, 200))
    if f.fine:
        f.add(kit.rings([(1.385, 0, .006, .058, .054, .058), (1.365, 0, .006, .068, .062, .066),
                         (1.345, 0, .006, .082, .074, .078)], 3, 22, 2.2), linen, (200, 30), thick=.003,
              caps=(False, False))

    vest = kit.rings([(.955, 0, .004, .131, .105, .105), (1.04, 0, .004, .128, .104, .101), (1.09, 0, .004, .133, .116, .101),
                      (1.16, 0, .002, .141, .130, .103), (1.22, 0, .002, .145, .129, .104), (1.285, 0, .004, .149, .108, .103),
                      (1.338, 0, .006, .133, .088, .093)], n(14, 6), n(32, 12), 2.25)
    vest[0, :, 2] -= .035 * np.exp(-(vest[0, :, 0] / .06) ** 2) * (vest[0, :, 1] < 0)
    f.add(vest, vest_paint, (300, 200))
    vest_tree = npc.lookup(vest, True)
    brass = kit.metal("D0A548", "6B4F22", .15)
    for z in (1.05, 1.10, 1.15, 1.20):
        hit = npc.front_of(vest_tree, 0, z)
        f.button((0, hit.y - .004, z), (.0075, .005, .0075), brass)

    # Tape measure round the neck, hanging down both sides of the front
    for s in (-1, 1):
        path = [(0, s * .040, .060, 1.352), (.22, s * .066, .010, 1.372), (.38, s * .082, -.060, 1.345)]
        for t, z in ((.6, 1.27), (.8, 1.17), (1, 1.07)):
            hit = npc.front_of(vest_tree, s * .084, z)
            path.append((t, s * .084, hit.y - .005, z))
        f.add(strap_path(path, n(14, 6), .011, .0018), tape_paint, (20, 200))

    sh, el, wr = np.array([.142, .006, 1.320]), np.array([.205, .022, 1.095]), np.array([.232, -.030, .888])
    for s in (-1, 1):
        w = npc.arm_weight(s, .137, el[2], wr[2])

        def at(q, s=s):
            return q[0] * s, q[1], q[2]

        def mid(k, s=s):
            return at(el + (wr - el) * k)

        sleeve = kit.tube([(0, s * .080, .006, 1.320, .034, .040), (.12, s * .126, .006, 1.310, .052, .056),
                           (.30, s * .166, .011, 1.240, .058, .060), (.58, s * .196, .020, 1.145, .056, .058),
                           (.74, *at(el), .056, .058), (.90, *mid(.14), .054, .054), (1, *mid(.22), .040, .040)],
                          n(18, 6), n(18, 8))
        if f.fine:
            sleeve = npc.rumple(npc.folds(sleeve, 6, np.interp(np.linspace(0, 1, len(sleeve)), [0, .3, .6, .8, 1],
                                                              [.02, .03, .05, .08, .05]), s, 9), .005, 6, 8)
        f.add(sleeve, linen, (220, 300), weight=w)
        f.add(kit.tube([(0, *mid(.18), .036, .035), (.5, *mid(.55), .032, .030), (1, *at(wr), .0235, .0200)], n(7, 3), n(10, 6)),
              kit.plain(skin, .58), (100, 140), weight=w)
        f.hand(at(wr), (wr - el) * [s, 1, 1], s, .93, skin)

    skirt = kit.rings([(1.0, 0, .006, .118, .092, .094), (.90, 0, .008, .170, .138, .150), (.70, 0, .010, .210, .174, .190),
                       (.45, 0, .012, .236, .200, .216), (.17, 0, .014, .258, .222, .240)], n(18, 6), n(48, 16))
    if f.fine:
        skirt = npc.folds(skirt, 13, np.linspace(0, .050, len(skirt)), .3, 0, .6)
    f.add(skirt, kit.cloth("2A3264", .16), (500, 300), thick=-.004, caps=(False, False))
    skirt_tree = npc.lookup(skirt, True)

    zs = np.linspace(.40, .985, n(12, 5))
    across = np.linspace(-1, 1, n(11, 5))
    apron = np.zeros((len(zs), len(across), 3))
    for i, z in enumerate(zs):
        hw = np.interp(z, [.40, .985], [.190, .150])
        for j, q in enumerate(across):
            x = q * hw
            hit = npc.front_of(skirt_tree, x, z)
            apron[i, j] = x, (hit.y if hit else -.15) - (.009 if f.fine else .024), z
    f.add(apron, tailor_apron, (240, 260), closed=False, thick=.003, weight=lambda v: {"Hips": 1})
    tan = kit.cloth("B48C5C", .12)
    f.add(kit.rings([(.975, 0, .004, .130, .108, .106), (1.005, 0, .004, .130, .108, .106)], 2, n(32, 12), 2.25), tan,
          (300, 16), weight=lambda v: {"Hips": 1})
    f.ball((0, .112, .99), (.030, .016, .018), tan, (40, 30), weight=lambda v: {"Hips": 1}, rows=n(6, 4), cols=n(8, 5))
    for k in (-1, 1):
        f.add(np.array([[(k * (.010 + .025 * t) + q * (.012 + .006 * t), .120 + .02 * t, .985 - .26 * t)
                         for q in np.linspace(-1, 1, 3)] for t in np.linspace(0, 1, n(7, 3))]),
              tan, (30, 120), closed=False, thick=.002, weight=lambda v: {"Hips": 1}, facing=(0, 1, 0))
    # Scissors in a leather holster at the right hip
    f.m.box((.046, .024, .120), (-.148, -.090, .905), kit.leather("5A3420"), (30, 70), "Body", .006,
            weight=lambda v: {"Hips": 1})
    for dx, dz in ((-.006, .985), (.012, .978)):
        f.ring((-.150 + dx, -.096, dz), .012, .0028, (0, 2), gold, lambda v: {"Hips": 1}, 10 if f.fine else 6)

    for s in (-1, 1):
        f.boot(s * .088, s, .94, [(.052, .012, .040, .044, .044), (.10, .012, .038, .040, .044), (.18, .012, .044, .046, .050),
                                  (.225, .012, .046, .048, .052)], "6A3E24", "2A1A12")

    def idle(p):
        b = npc.wave(p)
        return {"Spine": (.6 + .5 * b, 0, .6 * npc.wave(p, 1, .2)), "Chest": (.7 * b, 0, 0),
                "Neck": (-1, 1.5 * npc.wave(p, 1, .1), 0), "Head": (2 - .6 * b, 1.2 * npc.wave(p, 1, .3), 5 * npc.wave(p, 1, .15)),
                "UpperArm.L": (-3 + .7 * b, -2, 0), "LowerArm.L": (-16 + b, 0, -8), "Hand.L": (-4, 0, 0),
                "UpperArm.R": (-3 + .7 * b, 2, 0), "LowerArm.R": (-16 + b, 0, 8), "Hand.R": (-4, 0, 0)}

    def talk(p):
        pose = idle(0)
        g = .5 - .5 * math.cos(TAU * p)
        pose["Head"] = (3 + 3.5 * npc.wave(p, 3), 3 * npc.wave(p, 2), 4 * npc.wave(p, 1))
        pose["UpperArm.R"] = (-3 - 20 * g, 2 - 4 * g, 0)
        pose["LowerArm.R"] = (-16 - 50 * g + 5 * npc.wave(p, 3) * g, 0, 8 - 30 * g)
        pose["Hand.R"] = (-4 + 14 * g, 20 * g, 0)
        return pose

    joints = npc.skeleton(1.355, 1.412, .97, 1.05, 1.16, sh, el, wr, (.085, 0, .90), (.088, -.006, .48),
                          (.088, .010, .08))
    finish_person(f, joints, "npc_qianxu_low.glb" if low else "npc_qianxu.glb", 1.65, idle, talk,
                  4500 if low else 14000)


def people(make):
    def run():
        for low in (False, True):
            make(low)
    return run


# =====================================================================================================================

TARGETS = {"weapons": weapons, "smithy": smithy, "tailor": tailor, "daiheng": people(daiheng), "qianxu": people(qianxu)}

if __name__ == "__main__":
    names = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in names or list(TARGETS):
        TARGETS[name]()
