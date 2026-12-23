"""葛芸's herb cart after the accepted sheet $F024_WORK_DIR/concept/herbalist/cart.png.

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_herb_cart.py

One mesh on one small picture (512, sixteen painted tiles of 128: woods, green boards, awning stripes, wicker, iron,
stone, glass, glaze, dried herbs, embers). Origin in the middle of the footprint at street level; the side the buyers
stand at faces +Z glTF (-Y here), as the shop houses. A two-wheeled cart with legs and shafts, a striped awning on four
posts, four hanging baskets with bundles of herbs, a stepped rack of jars and pots, a small iron stove on a stone, a mortar.
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from floor_024_kit import export  # noqa: E402

ROOT = HERE.parent
OUT = ROOT / "docs/demos/floor-024/herb_cart.glb"
SIZE, TILE, GAP = 512, 128, 3
TAU = 2 * math.pi


def rgb(code):
    return np.array([int(code[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def ease(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, k):
    k = np.asarray(k, float)
    return a + (b - a) * (k[..., None] if np.ndim(k) else k)


def noise(u, v, scale, seed):
    """Smooth value noise, tiling, 0 to 1."""
    dice = np.random.default_rng(seed).random((scale + 1, scale + 1))
    dice[-1], dice[:, -1] = dice[0], dice[:, 0]
    x, y = u * scale, v * scale
    i, j = np.floor(x).astype(int) % scale, np.floor(y).astype(int) % scale
    fx, fy = x - np.floor(x), y - np.floor(y)
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b, c, d = dice[j, i], dice[j, i + 1], dice[j + 1, i], dice[j + 1, i + 1]
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy


def grain(u, v, seed=0):
    return .5 * noise(u, v, 4, seed) + .3 * noise(u, v, 12, seed + 1) + .2 * noise(u, v, 32, seed + 2)


# ---------- the tiles: paint(u, v) -> rgb, u and v 0 to 1 over the tile ----------

def boards(color, count, dark=.55, age=.25):
    base = rgb(color)

    def paint(u, v):
        k = np.floor(v * count)
        streak = np.sin((v * count * 4 + .6 * noise(u, v, 6, 3) + .2 * u) * TAU + k * 2.1)
        out = base * (1 + .10 * np.sin(k * 4.7) + .07 * streak + .10 * (grain(u, v, 7) - .5))[..., None]
        out = mix(out, base * dark, .9 * ease(.40, .48, np.abs(v * count % 1 - .5)))
        out = mix(out, base * 1.25 + .05, age * ease(.62, .8, grain(u * 2, v, 9)))
        return out
    return paint


def painted(color, wood="8A6440", count=3):
    """Green paint worn through to the wood at the edges."""
    base, under = rgb(color), rgb(wood)

    def paint(u, v):
        out = boards(color, count, .5, 0)(u, v)
        edge = np.minimum(np.abs(v * count % 1 - .5), .5)
        worn = ease(.55, .75, grain(u * 3, v * 2, 11) + .9 * ease(.30, .48, edge))
        return mix(out, under * (1 + .1 * np.sin(u * 60))[..., None], worn * .85)
    return paint


def stripes(a, b, count):
    ca, cb = rgb(a), rgb(b)

    def paint(u, v):
        k = (np.floor(u * count * 2) % 2)[..., None]
        out = ca * (1 - k) + cb * k
        out = out * (1 + .06 * (grain(u, v, 2) - .5) + .05 * np.sin(v * 140) * np.sin(u * 140))[..., None]
        return mix(out, out * .78, .6 * ease(.6, .95, grain(u * 2, v * 2, 5)))
    return paint


def wicker(u, v):
    base = rgb("B98D57")
    row = np.floor(v * 10)
    over = np.sin(u * TAU * 16 + np.pi * row)
    out = base * (1 + .14 * over + .08 * (grain(u, v, 4) - .5))[..., None]
    return mix(out, base * .5, .8 * ease(.38, .48, np.abs(v * 10 % 1 - .5)))


def iron(u, v):
    base = rgb("4A4644")
    out = base * (1 + .25 * (grain(u, v, 21) - .5))[..., None]
    out = mix(out, rgb("7A5038"), .45 * ease(.62, .8, grain(u * 2, v * 2, 22)))
    rivet = ease(.05, .03, np.hypot((u * 8 % 1) - .5, (v * 4 % 1) - .5) / 8) * (np.abs(v * 4 % 1 - .5) < .2)
    return mix(out, rgb("8A8480"), .7 * rivet)


def stone(u, v):
    base = rgb("9A938A")
    out = base * (1 + .3 * (grain(u, v, 31) - .5))[..., None]
    joint = np.minimum(.5 - np.abs(v * 2 % 1 - .5), .5 - np.abs((u * 3 + .5 * np.floor(v * 2)) % 1 - .5))
    return mix(out, base * .55, .8 * ease(.04, .0, joint))


def glass(color, fill=.72):
    """A jar seen from all round: coloured contents up to `fill`, clear glass above, a light streak."""
    c = rgb(color)

    def paint(u, v):
        inside = mix(c * .85, c * 1.15, grain(u * 3, v * 3, 41))
        bits = ease(.55, .75, noise(u, v, 18, 42))
        inside = mix(inside, c * .55, .6 * bits)
        empty = mix(np.broadcast_to(rgb("C9D6D2"), inside.shape), c, .2)
        out = mix(inside, empty, ease(fill - .02, fill + .02, v))
        streak = ease(.05, .0, np.abs(u - .30)) * .8
        return mix(out, np.ones(3), streak)
    return paint


def glaze(u, v):
    """White pots with blue brush flowers."""
    out = np.broadcast_to(rgb("EDE7D8"), u.shape + (3,)).copy()
    x, y = u * 4 % 1 - .5, v - .5
    petal = ease(.20, .14, np.hypot(x * 1.2, y * 1.6) + .06 * np.sin(np.arctan2(y, x) * 5))
    band = ease(.03, .0, np.abs(v - .88)) + ease(.03, .0, np.abs(v - .14))
    out = mix(out, rgb("3A5A9A"), np.clip(petal * (np.hypot(x, y) > .05) * .9 + band * .9, 0, 1))
    return out * (1 + .05 * (grain(u, v, 51) - .5))[..., None]


def bundle(head, stalk="7A8A50"):
    """Dried bunches hanging head down: stalks at v 0 to .45, flower heads below."""
    h, s = rgb(head), rgb(stalk)

    def paint(u, v):
        stem = s * (1 + .2 * np.sin(u * TAU * 22))[..., None]
        buds = ease(.5, .9, noise(u, v, 24, 61))
        flower = mix(h * .7, h * 1.2, buds)
        out = mix(stem, flower, ease(.40, .50, v))
        return mix(out, rgb("D8CBA6"), ease(.04, .0, np.abs(v - .30)) * .9)
    return paint


def embers(u, v):
    """Iron round a glowing opening (u .3 to .7, v .15 to .6), lid band at the top."""
    out = iron(u, v)
    hole = ease(.12, .09, np.abs(u - .5)) * ease(.58, .54, v) * ease(.10, .15, v)
    glow = mix(rgb("FFB040"), rgb("E04018"), ease(.2, .6, noise(u, v, 10, 71)))
    out = mix(out, mix(rgb("2A1A14"), glow, ease(.55, .35, v)), hole)
    return out


TILES = dict(wood=boards("9A7450", 3), dark=boards("6A4A32", 2, .6, .1), green=painted("6E8A56"), awning=stripes("6E8A4A", "EDE3C6", 4),
             wicker=wicker, iron=iron, stone=stone, amber=glass("C88A2A"), violet=glass("8A6AA8", .66), leaf=glass("6E9A4A", .8),
             red=glass("B0403A", .6), glaze=glaze, lavender=bundle("8A70B0"), yellow=bundle("E2C040"), sage=bundle("8EA878"),
             embers=embers)
ORDER = list(TILES)


def picture():
    img = np.zeros((SIZE, SIZE, 3))
    k = TILE - 2 * GAP
    v, u = np.mgrid[0:k, 0:k]
    u, v = (u + .5) / k, (v + .5) / k
    for i, name in enumerate(ORDER):
        tx, ty = i % 4, i // 4
        tile = np.clip(TILES[name](u, v), 0, 1)
        tile = np.pad(tile, ((GAP, GAP), (GAP, GAP), (0, 0)), "edge")
        img[ty * TILE:(ty + 1) * TILE, tx * TILE:(tx + 1) * TILE] = tile
    return img



def tile_uv(name, u, v):
    i = ORDER.index(name)
    tx, ty = i % 4, i // 4
    m = (GAP + .5) / TILE
    u, v = np.clip(u, 0, 1), np.clip(v, 0, 1)
    return np.stack([(tx + m + u * (1 - 2 * m)) * TILE / SIZE, 1 - (ty + m + v * (1 - 2 * m)) * TILE / SIZE], -1)


# ---------- the shapes ----------

class Prop:
    def __init__(self):
        self.v, self.f, self.uv = [], [], []

    def face(self, pts, uvs):
        base = len(self.v)
        self.v.extend(np.asarray(p, float) for p in pts)
        self.f.append(list(range(base, base + len(pts))))
        self.uv.extend(uvs)

    def grid(self, g, name, span=(0, 1, 0, 1), closed=False):
        """g: rows x cols x 3. u along the columns, v along the rows."""
        g = np.asarray(g, float)
        rows, cols, _ = g.shape
        if closed:
            g = np.concatenate([g, g[:, :1]], 1)
            cols += 1
        base = len(self.v)
        self.v.extend(g.reshape(-1, 3))
        uu = np.linspace(span[0], span[1], cols)
        vv = np.linspace(span[2], span[3], rows)
        uvg = tile_uv(name, *np.meshgrid(uu, vv))
        for i in range(rows - 1):
            for j in range(cols - 1):
                idx = [base + i * cols + j, base + i * cols + j + 1, base + (i + 1) * cols + j + 1, base + (i + 1) * cols + j]
                self.f.append(idx)
                self.uv.extend([uvg[i, j], uvg[i, j + 1], uvg[i + 1, j + 1], uvg[i + 1, j]])
        return g

    def box(self, lo, hi, name, turn=0.0, about=None, span=(0, 1, 0, 1)):
        lo, hi = np.asarray(lo, float), np.asarray(hi, float)
        c = (lo + hi) / 2 if about is None else np.asarray(about, float)
        corners = np.array([[x, y, z] for z in (lo[2], hi[2]) for y in (lo[1], hi[1]) for x in (lo[0], hi[0])])
        ct, st = math.cos(turn), math.sin(turn)
        rot = np.array([[ct, -st, 0], [st, ct, 0], [0, 0, 1]])
        corners = (corners - c) @ rot.T + c
        size = hi - lo
        for idx, (a, b) in (([0, 1, 3, 2], (0, 1)), ([4, 6, 7, 5], (0, 1)), ([0, 4, 5, 1], (0, 2)), ([2, 3, 7, 6], (0, 2)), ([0, 2, 6, 4], (1, 2)), ([1, 5, 7, 3], (1, 2))):
            # the longer side of the face along u, the grain of the tile
            long_ = size[a] >= size[b]
            q = [(0, 0), (1, 0), (1, 1), (0, 1)] if long_ else [(0, 0), (0, 1), (1, 1), (1, 0)]
            q = [(span[0] + (span[1] - span[0]) * x, span[2] + (span[3] - span[2]) * y) for x, y in q]
            self.face(corners[idx], [tile_uv(name, x, y) for x, y in q])

    def beam(self, a, b, r, name, sides=4, span=(0, 1, 0, 1)):
        """A square or round bar from a to b."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        d = (b - a) / np.linalg.norm(b - a)
        s = np.cross(d, [0, 0, 1] if abs(d[2]) < .9 else [1, 0, 0])
        s /= np.linalg.norm(s)
        t = np.cross(d, s)
        ang = np.linspace(0, TAU, sides, endpoint=False) + (math.pi / 4 if sides == 4 else 0)
        ring = lambda c: [c + r * (math.cos(x) * s + math.sin(x) * t) for x in ang]  # noqa: E731
        self.grid([ring(a), ring(b)], name, (span[0], span[1], span[2], span[3]), closed=True)

    def lathe(self, centre, profile, name, sides=10, span=(0, 1, 0, 1), cap=True, squash=1.0):
        """profile: (radius, height) from the bottom up."""
        c = np.asarray(centre, float)
        ang = np.linspace(0, TAU, sides, endpoint=False)
        g = [[c + [r * math.cos(x), r * math.sin(x) * squash, z] for x in ang] for r, z in profile]
        self.grid(g, name, span, closed=True)
        if cap and profile[-1][0] > 1e-4:
            r, z = profile[-1]
            ring = [c + [r * math.cos(x), r * math.sin(x) * squash, z] for x in ang]
            self.face(ring, [tile_uv(name, .5 + .45 * math.cos(x), .5 + .45 * math.sin(x)) for x in ang])

    def mesh(self):
        m = bpy.data.meshes.new("HerbCart")
        m.from_pydata([tuple(p) for p in self.v], [], self.f)
        m.uv_layers.new(name="UVMap").data.foreach_set("uv", np.asarray(self.uv).ravel())
        m.validate()
        return m


# ---------- the cart ----------

L, D, DECK, TOP = .80, .44, .58, .90      # half length, half depth, floor of the box, rim of the box
AXLE, WHEEL = -.30, .38


def wheel(p, y):
    hub = np.array([AXLE, y, WHEEL])
    ang = np.linspace(0, TAU, 18, endpoint=False)
    # the rim: a flat ring of wood, square in section
    out = [[hub + [r * math.cos(a), dy, r * math.sin(a)] for a in ang] for r, dy in ((WHEEL, -.03), (WHEEL, .03), (WHEEL - .045, .03), (WHEEL - .045, -.03))]
    p.grid(out + [out[0]], "dark", (0, 4, 0, 1), closed=True)
    for k in range(10):
        a = k * TAU / 10
        p.beam(hub + [.06 * math.cos(a), 0, .06 * math.sin(a)], hub + [(WHEEL - .04) * math.cos(a), 0, (WHEEL - .04) * math.sin(a)], .013, "wood", 4)
    p.beam(hub - [0, .07, 0], hub + [0, .07, 0], .065, "dark", 10)
    p.beam(hub - [0, .085, 0], hub + [0, .085, 0], .03, "iron", 8)


def body(p):
    # the box: green boards outside, wood inside and on top of the rim
    p.box((-L, -D, DECK), (L, D, TOP), "green")
    p.box((-L - .02, -D - .02, TOP), (L + .02, D + .02, TOP + .035), "wood")
    for x in (-L - .01, -.27, .27, L + .01):
        for y in (-D - .012, D + .012):
            p.box((x - .025, y - .012, DECK - .02), (x + .025, y + .012, TOP), "dark")
    p.box((-L - .02, -D - .015, DECK - .06), (L + .02, D + .015, DECK), "dark")
    # under the box: the axle, two legs at the far end and the shafts
    p.beam((AXLE, -D - .02, WHEEL), (AXLE, D + .02, WHEEL), .03, "iron", 8)
    for y in (-D + .06, D - .06):
        p.box((AXLE - .05, y - .03, WHEEL), (AXLE + .05, y + .03, DECK - .06), "dark")
        p.box((.62, y - .03, 0), (.68, y + .03, DECK - .06), "wood")
        p.beam((.65, y, .14), (.52, y, DECK - .07), .018, "wood", 4)
        p.box((L - .10, y - .028, DECK - .10), (1.30, y + .028, DECK - .05), "wood")
        p.beam((1.30, y, DECK - .075), (1.40, y, DECK - .075), .022, "dark", 6)
    for y in (-D - .03, D + .03):
        wheel(p, y)


def awning(p):
    """Four posts, a pitched striped roof with a scalloped valance all round."""
    eave, ridge, out = 1.98, 2.26, .12
    for x in (-L + .02, L - .02):
        for y in (-D + .02, D - .02):
            p.box((x - .03, y - .03, DECK - .06), (x + .03, y + .03, eave + .02), "wood")
        p.beam((x, 0, eave), (x, 0, ridge), .028, "wood", 4)
        p.beam((x, -D, eave), (x, 0, ridge), .022, "wood", 4)
        p.beam((x, D, eave), (x, 0, ridge), .022, "wood", 4)
    for y in (-D + .02, D - .02):
        p.box((-L, y - .025, eave - .05), (L, y + .025, eave), "wood")
    p.beam((-L - .02, 0, ridge), (L + .02, 0, ridge), .026, "wood", 6)
    xs = np.linspace(-L - out, L + out, 9)
    for s in (-1, 1):
        g = [[(x, s * (D + out), eave - .03), (x, 0, ridge + .03)] for x in xs]
        g = np.transpose(np.array(g), (1, 0, 2))
        p.grid(g[::-1] if s < 0 else g, "awning", (0, 1, 0, 1))
        p.grid(g if s < 0 else g[::-1], "awning", (0, 1, 0, 1))
    # valance: front and back along x, ends along y; each with scallops
    def valance(a, b, n):
        top, low = eave - .03, eave - .19
        k = np.linspace(0, 1, n * 4 + 1)
        line = a[None] + (b - a)[None] * k[:, None]
        drop = low + .05 * (1 - np.abs(np.sin(k * n * math.pi)))
        g = np.array([[(x, y, top) for x, y in line], [(x, y, d) for (x, y), d in zip(line, drop)]])
        p.grid(g, "awning", (0, n / 4.5, 0, .25))
        p.grid(g[:, ::-1], "awning", (n / 4.5, 0, 0, .25))
    w, d = L + out, D + out
    valance(np.array([-w, -d]), np.array([w, -d]), 9)
    valance(np.array([w, d]), np.array([-w, d]), 9)
    valance(np.array([-w, d]), np.array([-w, -d]), 5)
    valance(np.array([w, -d]), np.array([w, d]), 5)
    return eave


def hanging_basket(p, at, herbs):
    x, y, z = at
    c = np.array([x, y, z])
    p.lathe(c, [(.035, 0), (.085, .025), (.115, .07), (.12, .085)], "wicker", 12, cap=False)
    p.lathe(c, [(.0, .012), (.035, .012)], "wicker", 12, cap=False)
    p.lathe(c + [0, 0, .085], [(.12, 0), (.125, .012), (.11, .012)], "wicker", 12, cap=False)
    for k in range(3):
        a = k * TAU / 3 + .5
        p.beam(c + [.115 * math.cos(a), .115 * math.sin(a), .08], c + [0, 0, .30], .004, "wicker", 3)
    for k, name in enumerate(herbs):
        a = k * TAU / len(herbs) + .3
        top = c + [.05 * math.cos(a), .05 * math.sin(a), .03]
        drop = .26 + .05 * (k % 2)
        # bunched stalks tied at the top, spreading towards the heads that hang lowest
        p.lathe(top - [0, 0, drop], [(.008, 0), (.040, .03), (.042, .12), (.020, drop - .03), (.012, drop + .01)], name, 7, span=(0, 1, 1, 0), cap=False)


def rack(p):
    """Three steps of shelves on the left half of the box, rising towards the back, filled with jars and pots."""
    x0, x1 = -L + .06, .06
    steps = [(-.20, TOP + .16), (.00, TOP + .30), (.20, TOP + .44)]
    for k, (y, z) in enumerate(steps):
        p.box((x0, y - .10, TOP), (x1, y + .10, z), "wood")
    p.box((x0 - .03, -.30, TOP), (x0, .32, TOP + .50), "dark")
    p.box((x1, -.30, TOP), (x1 + .03, .32, TOP + .50), "dark")
    dice = np.random.default_rng(3)
    kinds = ["amber", "violet", "leaf", "red", "amber", "leaf", "violet", "red"]
    for k, (y, z) in enumerate(steps):
        x = x0 + .07
        i = 0
        while x < x1 - .06:
            yy = y - .03
            if (i + k) % 4 == 3:
                r, h = .055, .13
                p.lathe((x + r - .02, yy, z), [(.035, 0), (.055, .03), (.058, .07), (.040, .11), (.030, .12), (.032, h)], "glaze", 10, span=(0, 1, 1, 0))
                p.lathe((x + r - .02, yy, z + h), [(.032, 0), (.022, .02), (0, .025)], "dark", 8, cap=False)
                x += 2 * r + .02
            else:
                r = .026 + .006 * dice.random()
                h = .09 + .05 * dice.random()
                cx = x + r
                p.lathe((cx, yy, z), [(r * .9, 0), (r, .01), (r, h - .02), (r * .55, h), (r * .55, h + .006)], kinds[(i + 2 * k) % len(kinds)], 9, span=(0, 1, 1, 0))
                p.lathe((cx, yy, z + h), [(r * .6, 0), (r * .6, .02), (0, .022)], "wood", 7, cap=False)
                x += 2 * r + .018
            i += 1
    # bundles laid along the front of the lowest step
    for k, name in enumerate(("lavender", "sage", "yellow", "sage")):
        a = np.array([x0 + .08 + k * .19, -.36, TOP + .025])
        p.beam(a, a + [.16, .02, 0], .022, name, 6, span=(0, 1, .2, .9))


def stove(p):
    c = np.array([.50, .05, TOP + .035])
    p.box(c - [.17, .15, 0], c + [.17, .15, .06], "stone")
    b = c + [0, 0, .06]
    p.lathe(b, [(.12, 0), (.13, .01), (.13, .24), (.12, .25)], "embers", 12, span=(-.25, .75, 0, 1))
    p.lathe(b + [0, 0, .25], [(.12, 0), (.14, .01), (.13, .045), (.08, .07), (.0, .075)], "iron", 12, cap=False)
    p.beam(b + [-.03, 0, .325], b + [.03, 0, .325], .012, "iron", 6)
    for s in (-1, 1):
        p.beam(b + [s * .13, 0, .20], b + [s * .17, 0, .20], .010, "iron", 6)
    # a mortar and a small box beside it
    m = np.array([.18, -.22, TOP + .035])
    p.lathe(m, [(.05, 0), (.07, .02), (.075, .07), (.065, .075), (.05, .03)], "stone", 10, cap=False)
    p.beam(m + [0, 0, .04], m + [.05, .02, .13], .014, "stone", 6)
    p.box((.55, -.33, TOP + .035), (.72, -.20, TOP + .11), "wood")
    p.box((.54, -.34, TOP + .11), (.73, -.19, TOP + .125), "dark")



def build():
    p = Prop()
    body(p)
    eave = awning(p)
    xs = np.linspace(-L + .22, L - .22, 4)
    herbs = [("lavender", "yellow", "sage"), ("yellow", "sage", "lavender"), ("sage", "lavender", "yellow"), ("lavender", "sage", "yellow")]
    for x, h in zip(xs, herbs):
        hanging_basket(p, (x, -D + .02, eave - .40), h)
        p.beam((x, -D + .02, eave - .10), (x, -D + .02, eave - .04), .005, "wicker", 3)
    rack(p)
    stove(p)
    return p


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    p = build()
    mesh = p.mesh()
    obj = bpy.data.objects.new("HerbCart", mesh)
    bpy.context.scene.collection.objects.link(obj)
    mesh.set_sharp_from_angle(angle=math.radians(40))
    img = picture()
    pic = bpy.data.images.new("herb_cart", SIZE, SIZE)
    pic.pixels.foreach_set(np.concatenate([img, np.ones((SIZE, SIZE, 1))], 2)[::-1].astype(np.float32).ravel())
    pic.pack()
    mat = bpy.data.materials.new("herb_cart")
    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = .85
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = pic
    tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    mesh.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    export(OUT)
    tris = sum(len(f.vertices) - 2 for f in mesh.polygons)
    lo, hi = np.min([v.co[:] for v in mesh.vertices], 0), np.max([v.co[:] for v in mesh.vertices], 0)
    print("CART", OUT.name, OUT.stat().st_size, "bytes", tris, "triangles", np.round(lo, 2), np.round(hi, 2))


if __name__ == "__main__":
    main()
