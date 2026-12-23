"""Build causeway-kit.glb: the pieces of the side-channel causeway after the accepted sheet
($F024_WORK_DIR/concept-causeway/causeway.png), to be repeated along the routes reed-shore--old-sluice and
old-sluice--bellback-arena of world/shapes.json (4.2 m wide).

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_causeway.py

Every piece is its own mesh at the origin, so the game can instance it. A piece runs along +X from x = 0 to its
length (glTF +X), the origin is the middle of the deck top (glTF +Y up), the left edge is +Y in Blender (glTF -Z).
Walls and piles reach 6.5 m below the deck, deep enough for the highest part of the route (rise 5.2 m) to stand in
the water. Each piece has a _Low model with the same outline for far away. Lengths and how to use the pieces are in
the node extras ("kit")."""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import floor_024_lakeworks as lw  # noqa: E402
from floor_024_lakeworks import Geo, box, cylinder, lathe, trim_uv  # noqa: E402

DECK = 4.5        # deck from edge to edge; the walked road of 4.2 m lies between the railings
HALF = DECK / 2
RAIL_Y = 2.16     # middle of the railing posts
DEEP = -6.5       # foot of walls and piles
BATTER = .06      # the wall leans out this much per metre down
out = lw.root / "docs/demos/floor-024/causeway-kit.glb"


# ---------- stone ----------

def stone(length, low=False):
    g = Geo()
    s = 1 / 3.2  # stone picture covers 3.2 m
    # Paving: big flags, the picture at a larger scale.
    rows = 1 if low else 2
    for i in range(rows):
        x0, x1 = length * i / rows, length * (i + 1) / rows
        q = [(x0, -HALF + .3, 0), (x1, -HALF + .3, 0), (x1, HALF - .3, 0), (x0, HALF - .3, 0)]
        g.face(q, [(x0 / 4.4, -1.7 / 4.4 + .3), (x1 / 4.4, -1.7 / 4.4 + .3), (x1 / 4.4, 1.7 / 4.4 + .3), (x0 / 4.4, 1.7 / 4.4 + .3)], "Stone", [.97] * 4)
    for side in (-1, 1):
        # Coping: a ledge of cut stones along the top of the wall, a little proud of it.
        y_in, y_out = side * (HALF - .3), side * (HALF + .05)
        top, under = .03, -.24
        faces = [((0, y_in, 0), (length, y_in, 0), (length, y_in * .999 + side * .0, top), (0, y_in, top)),
                 ((0, y_in, top), (length, y_in, top), (length, y_out, top), (0, y_out, top)),
                 ((0, y_out, top), (length, y_out, top), (length, y_out, under), (0, y_out, under))]
        if not low:
            for q, sh in zip(faces, ([.8] * 4, [1.05] * 4, [1, 1, .88, .88])):
                q = q if side > 0 else q[::-1]
                g.face(q, [(p[0] * s * 1.6, (p[1] + p[2]) * s * 1.6 + .5) for p in q], "Stone", sh)
        # Wall face, in bands so that it darkens towards the water.
        levels = [under if not low else top, -1.2, -3.0, DEEP] if not low else [top, -2.0, DEEP]
        shades = [1.0, .86, .7, .55] if not low else [1.0, .8, .55]
        for k in range(len(levels) - 1):
            za, zb = levels[k], levels[k + 1]
            ya, yb = side * (HALF + .0 - BATTER * za), side * (HALF - BATTER * zb)
            q = [(0, ya, za), (0, yb, zb), (length, yb, zb), (length, ya, za)]
            uv = [(p[0] * s, p[2] * s) for p in q]
            if side > 0:
                q, uv = q[::-1], uv[::-1]
            g.face(q, uv, "Stone", [shades[k], shades[k + 1], shades[k + 1], shades[k]])
        if low:
            g.face(([(0, y_in, top), (length, y_in, top), (length, side * HALF, top), (0, side * HALF, top)])[::side],
                   [(0, 0), (length * s, 0), (length * s, .1), (0, .1)], "Stone")
    # Ends: closed, for where the stone meets the timber or the shore.
    for x, flip in ((0, True), (length, False)):
        q = [(x, -(HALF - BATTER * DEEP), DEEP), (x, HALF - BATTER * DEEP, DEEP), (x, HALF + .05, .03), (x, -HALF - .05, .03)]
        uv = [(p[1] * s, p[2] * s) for p in q]
        if flip:
            q, uv = q[::-1], uv[::-1]
        g.face(q, uv, "Stone", [.55, .55, .95, .95])
    return g


# ---------- timber ----------

def planks(g, x0, x1, y0, y1, across=True, seed=0, low=False, top=0.0, thick=.07):
    """Deck boards. across: boards run along Y (crossing the road), as on the sheet."""
    rng = np.random.default_rng(seed)
    if low:
        q = [(x0, y0, top), (x1, y0, top), (x1, y1, top), (x0, y1, top)]
        if across:
            uv = [(y0 / 2, x0), (y0 / 2, x1), (y1 / 2, x1), (y1 / 2, x0)]
        else:
            uv = [(x0 / 2, y0), (x1 / 2, y0), (x1 / 2, y1), (x0 / 2, y1)]
        g.face(q, uv, "Wood", [.95] * 4)
        for side_y, sign in ((y0, -1), (y1, 1)):
            q = [(x0, side_y, top), (x1, side_y, top), (x1, side_y, top - .3), (x0, side_y, top - .3)]
            g.face(q if sign > 0 else q[::-1], [(x0 / 2, .03), (x1 / 2, .03), (x1 / 2, .22), (x0 / 2, .22)], "Wood", [.85, .85, .7, .7])
        return
    w = .25
    span = (x1 - x0) if across else (y1 - y0)
    n = int(round(span / w))
    for i in range(n):
        a = (x0 if across else y0) + span * i / n + .006
        b = (x0 if across else y0) + span * (i + 1) / n - .006
        z = top + rng.uniform(-.004, .004)
        m = (a + b) / 2
        if across:
            box(g, (m, y0 - rng.uniform(0, .03), z - thick / 2), (m, y1 + rng.uniform(0, .03), z - thick / 2), b - a, thick, band=int(rng.integers(4)), bottom=False)
        else:
            box(g, (x0 - rng.uniform(0, .03), m, z - thick / 2), (x1 + rng.uniform(0, .03), m, z - thick / 2), b - a, thick, band=int(rng.integers(4)), bottom=False)


def pile(g, x, y, top, size=.22):
    box(g, (x, y, DEEP), (x, y, top), size, size, band=int(abs(x * 7 + y * 3)) % 4, shade=(.45, .95), ends=False)


def bent(g, x, half, top, low=False):
    """Two piles and a cap beam across, with brass straps where they meet."""
    cap = top - .12
    for y in (-half, half):
        pile(g, x, y, cap)
    box(g, (x, -half - .25, cap), (x, half + .25, cap), .2, .24, band=2, shade=(.8, .8))
    if not low:
        for y in (-half, half):
            for sx in (-1, 1):
                # A brass plate on each face of the joint.
                p = np.array([x + sx * .112, y, cap - .02])
                box(g, p - [0, .1, 0], p + [0, .1, 0], .008, .2, mat="brass", ends=False)


def braces(g, xa, xb, y, top, low=False):
    """An X of two braces between two piles on the outside."""
    if low:
        return
    hi, lo = top - .12, top - 1.25
    for (p, q) in (((xa, y, hi), (xb, y, lo)), ((xa, y, lo), (xb, y, hi))):
        box(g, p, q, .07, .15, band=1, shade=(.8, .7))


def timber(length, low=False):
    g = Geo()
    planks(g, 0, length, -HALF, HALF, True, seed=int(length), low=low)
    # Fascia boards along the deck edge and two stringers under the boards.
    if not low:
        for y in (-HALF - .02, HALF + .02):
            box(g, (0, y, -.17), (length, y, -.17), .06, .2, band=3, shade=(.9, .9))
        for y in (-1.3, 0, 1.3):
            box(g, (0, y, -.2), (length, y, -.2), .16, .26, band=0, shade=(.6, .6), ends=False)
    half = HALF - .3
    xs = [length / 8 + length / 4 * i for i in range(4)] if length >= 8 else [length / 4, length * 3 / 4]
    for x in xs:
        bent(g, x, half, -.24, low)
    for i, x in enumerate(xs):
        nxt = xs[i + 1] if i + 1 < len(xs) else x + (xs[1] - xs[0])
        for y in (-half - .14, half + .14):
            braces(g, x, nxt, y, -.36, low)
    return g


# ---------- railing ----------

POST, RAIL = .12, (.07, .09)


def post(g, x, y, low=False, high=1.0, cap=True):
    box(g, (x, y, 0), (x, y, high), POST, POST, band=int(abs(x * 5)) % 4, shade=(.8, 1.0), ends=False, bottom=False)
    if low:
        g.face([(x - .06, y - .06, high), (x + .06, y - .06, high), (x + .06, y + .06, high), (x - .06, y + .06, high)],
               [trim_uv("brass", 0, 0), trim_uv("brass", 1, 0), trim_uv("brass", 1, 1), trim_uv("brass", 0, 1)], "Trim")
        return
    # Brass cap and foot plate, as on the sheet's railing detail.
    lathe(g, (x, y, high - .005), [(.075, 0), (.075, .025), (.058, .045), (.035, .07), (0, .082)], 6, "Trim", "brass", shade=[.8, .9, 1, 1.05, 1.1])
    box(g, (x, y, 0), (x, y, .09), .15, .15, mat="brass", ends=False, bottom=False)
    for z in (RAILS[0] + .07, RAILS[1] + .07):
        # Blue rope collar above each rail, and a cross on the outer face.
        box(g, (x, y, z - .03), (x, y, z + .03), POST + .02, POST + .02, mat="rope_blue", ends=False)
    # The cross of rope on the outer face, where the top rail meets the post.
    yo = y + np.sign(y) * (POST / 2 + .012)
    for d in (1, -1):
        a, b = np.array([x - .07, yo, RAILS[0] - .07 * d]), np.array([x + .07, yo, RAILS[0] + .07 * d])
        box(g, a, b, .004, .028, mat="rope_blue", ends=False, roll=math.pi / 2)


RAILS = (.88, .48)


def rails(g, x0, x1, y, low=False):
    for z in RAILS:
        box(g, (x0, y, z), (x1, y, z), RAIL[0], RAIL[1], band=int(z * 10) % 4, shade=(.95, .95), ends=False)


def railing(length, low=False, bays=None):
    """Both sides of the road: posts every 2 m from x = 0 (the post at x = length belongs to the next piece)."""
    g = Geo()
    bays = bays or int(round(length / 2))
    for y in (-RAIL_Y, RAIL_Y):
        for i in range(bays):
            post(g, length * i / bays, y, low)
        rails(g, 0, length, y, low)
    return g


def far_rail(length):
    """Railing for far away: per side the top rail as two faces and each post as one face towards the water."""
    g = Geo()
    for side in (-1, 1):
        y = side * RAIL_Y
        yo = y + side * RAIL[0] / 2
        top, under = RAILS[0] + RAIL[1] / 2, RAILS[0] - RAIL[1] / 2
        q = [(0, yo, under), (length, yo, under), (length, yo, top), (0, yo, top)]
        uv = [(0, .03), (length / 2, .03), (length / 2, .2), (0, .2)]
        if side < 0:
            q, uv = q[::-1], uv[::-1]
        g.face(q, uv, "Wood", [.95] * 4)
        q = [(0, y - RAIL[0] / 2, top), (length, y - RAIL[0] / 2, top), (length, y + RAIL[0] / 2, top), (0, y + RAIL[0] / 2, top)]
        g.face(q, [(0, .03), (length / 2, .03), (length / 2, .08), (0, .08)], "Wood", [1.05] * 4)
        for i in range(int(round(length / 2))):
            x = length * i / round(length / 2)
            yp = y + side * POST / 2
            q = [(x - POST / 2, yp, 0), (x + POST / 2, yp, 0), (x + POST / 2, yp, 1.0), (x - POST / 2, yp, 1.0)]
            uv = [(0, .53), (0, .72), (.5, .72), (.5, .53)]
            if side < 0:
                q, uv = q[::-1], uv[::-1]
            g.face(q, uv, "Wood", [.8, .8, 1, 1])
    return g


def one_side(length, low=False, bays=None):
    g = Geo()
    bays = bays or int(round(length / 2))
    for i in range(bays):
        post(g, length * i / bays, RAIL_Y, low)
    rails(g, 0, length, RAIL_Y, low)
    return g


# ---------- bollard ----------

def bollard(g=None, at=(0, 0, 0), low=False):
    g = g or Geo()
    at = np.asarray(at, float)
    sides = 6 if low else 10
    lathe(g, at + [0, 0, .025], [(.085, 0), (.08, .06), (.068, .17), (.075, .22), (.13, .25), (.15, .29), (.13, .33), (.07, .355), (0, .36)] if not low else
          [(.085, 0), (.07, .17), (.15, .28), (0, .35)], sides, "Trim", "iron", shade=[.7, .75, .85, .9, .95, 1.05, 1.1, 1.15, 1.2][:9 if not low else 4])
    # Brass foot plate and bolts.
    box(g, at + [-.17, 0, 0], at + [.17, 0, 0], .34, .03, mat="brass", ends=True, bottom=False)
    if not low:
        for dx, dy in ((-.13, -.13), (.13, -.13), (.13, .13), (-.13, .13)):
            lathe(g, at + [dx, dy, .03], [(.022, 0), (.016, .012), (0, .018)], 5, "Trim", "brass")
    return g


# ---------- platform ----------

OUT = 5.5   # how far the platform reaches out from the deck edge
WIDE = 5.0  # along the road


def platform(low=False):
    """The side platform half way: it starts at the deck edge (y = DECK/2) and reaches out along +Y.
    The road railing is left out where it opens (x -2.5 .. 2.5)."""
    g = Geo()
    y0, y1 = HALF, HALF + OUT
    x0, x1 = -WIDE / 2, WIDE / 2
    planks(g, x0, x1, y0 - .02, y1, across=False, seed=5, low=low)
    if not low:
        for x in (x0 - .02, x1 + .02):
            box(g, (x, y0, -.17), (x, y1, -.17), .06, .2, band=3)
        box(g, (x0, y1 + .02, -.17), (x1, y1 + .02, -.17), .06, .2, band=3)
        for x in (-1.6, 0, 1.6):
            box(g, (x, y0, -.2), (x, y1, -.2), .16, .26, band=0, shade=(.6, .6), ends=False)
    # Piles in rows across, caps along X.
    for y in (y0 + .5, y0 + OUT / 2, y1 - .3):
        cap = -.36
        for x in (x0 + .25, x1 - .25):
            pile(g, x, y, cap)
        box(g, (x0 + .05, y, cap), (x1 - .05, y, cap), .2, .24, band=2, shade=(.8, .8))
    if not low:
        for x in (x0 + .11, x1 - .11):
            for (a, b) in (((y0 + .5, -.5), (y1 - .3, -1.6)), ((y0 + .5, -1.6), (y1 - .3, -.5))):
                box(g, (x, a[0], a[1]), (x, b[0], b[1]), .07, .15, band=1, shade=(.8, .7))
    # Railing on the three outer sides, posts every ~1.4 m.
    ry0, ry1, rx0, rx1 = y0 + .02, y1 - .08, x0 + .08, x1 - .08
    sides = [((rx0, ry0), (rx0, ry1)), ((rx0, ry1), (rx1, ry1)), ((rx1, ry1), (rx1, ry0))]
    for (ax, ay), (bx, by) in sides:
        n = max(2, int(round(math.hypot(bx - ax, by - ay) / 1.4)))
        for i in range(n + (1 if (bx, by) == (rx1, ry0) else 0)):
            t = i / n
            px, py = ax + (bx - ax) * t, ay + (by - ay) * t
            post_free(g, px, py, low, outward=(np.sign(px) if abs(px) > rx1 - .01 else 0, 1 if abs(py - ry1) < .01 else 0))
        for z in RAILS:
            box(g, (ax, ay, z), (bx, by, z), RAIL[0], RAIL[1], band=int(z * 10) % 4, ends=False)
    # Bollards: two by the road, three along the front.
    for bx, by in ((-1.6, y0 + .75), (1.6, y0 + .75), (-1.7, y1 - .7), (0, y1 - .7), (1.7, y1 - .7)):
        bollard(g, (bx, by, 0), low)
    return g


def post_free(g, x, y, low, outward):
    box(g, (x, y, 0), (x, y, 1.0), POST, POST, band=int(abs(x * 5 + y)) % 4, shade=(.8, 1.0), ends=False, bottom=False)
    if low:
        return
    lathe(g, (x, y, .995), [(.075, 0), (.075, .025), (.058, .045), (.035, .07), (0, .082)], 6, "Trim", "brass", shade=[.8, .9, 1, 1.05, 1.1])
    box(g, (x, y, 0), (x, y, .09), .15, .15, mat="brass", ends=False, bottom=False)
    for z in (RAILS[0] + .07, RAILS[1] + .07):
        box(g, (x, y, z - .03), (x, y, z + .03), POST + .02, POST + .02, mat="rope_blue", ends=False)


# ---------- build ----------

KIT = {
    "Stone_8": ("stone", 8, "Stone causeway, 8 m: paved top, coping, rubble walls down into the water. Ends closed."),
    "Stone_4": ("stone", 4, "Stone causeway, 4 m, to make up a length."),
    "Timber_8": ("timber", 8, "Timber trestle, 8 m: boards across the road, stringers, four pile bents with X braces."),
    "Timber_4": ("timber", 4, "Timber trestle, 4 m."),
    "Rail_8": ("rail", 8, "Railing on both sides for 8 m, posts every 2 m from x = 0; the post at x = 8 comes with the next piece."),
    "Rail_2": ("rail", 2, "One bay of railing, left side (+Y). Turn it 180 degrees about Z, at x + 2, for the right side."),
    "Bollard": ("bollard", 0, "Iron bollard on a brass plate; stands on the deck."),
    "Platform": ("platform", 5, "Side platform half way, 5 x 5.5 m, out along +Y from the deck edge, centred on x = 0. Leave out Rail_8 there."),
}


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    wood = lw.image("wood", lw.paint_wood())
    stone_c, stone_n = lw.paint_stone()
    lw.material("Wood", wood, rough=.8)
    lw.material("Stone", lw.image("stone", stone_c), lw.image("stone_n", stone_n, data=True), rough=.92)
    lw.material("Trim", lw.image("trim", lw.paint_trim()), rough=.5, metal=.0)
    made = {}
    for name, (kind, length, note) in KIT.items():
        for low in (False, True):
            if kind == "stone":
                g = stone(length, low)
            elif kind == "timber":
                g = timber(length, low)
            elif kind == "rail":
                g = railing(length, low) if name == "Rail_8" else one_side(length, low)
            elif kind == "bollard":
                g = bollard(low=low)
            else:
                g = platform(low)
            mats = [m for m in ("Stone", "Wood", "Trim") if any(f[2] == m for f in g.faces)]
            tag = name + ("_Low" if low else "")
            obj = g.mesh(tag, mats)
            obj["kit"] = {"length": length, "note": note, "deck": 0.0, "width": DECK, "road": 4.2, "lod": "far" if low else "near"}
            made[tag] = (obj, g.triangles())
    g = far_rail(8)
    obj = g.mesh("Rail_8_Far", ["Wood"])
    obj["kit"] = {"length": 8, "note": "Rail_8 for far away (past about 80 m): one face per post, the top rail only.", "deck": 0.0, "lod": "farthest"}
    made["Rail_8_Far"] = (obj, g.triangles())
    return made


def lay(made):
    """A sample run for the pictures: stone, timber with the platform, stone, as on the sheet."""
    run = [("Stone_8", 0), ("Stone_8", 8), ("Timber_8", 16), ("Timber_8", 24), ("Timber_8", 32), ("Stone_8", 40), ("Stone_8", 48)]
    shown = []
    for name, x in run:
        shown.append((name, (x, 0, 0), 0))
        if name != "Timber_8" or x != 24:
            shown.append(("Rail_8", (x, 0, 0), 0))
        else:
            shown.append(("Rail_2", (x, 0, 0), math.pi))  # right side only, bays turned
    return shown


if __name__ == "__main__":
    made = build()
    lw.export(out)
    lw.report(out)
    for k, (_, t) in made.items():
        print(f"KIT {k:12} {t:6}")
