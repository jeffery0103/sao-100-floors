"""Floor 85 (Nidrat and the lake) environment kit after the approved town and lake concept art: anime, warm, much
painted detail on few faces.

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_085_env.py -- [names...] [nocards] [noground]
(no names: everything)

Out ($FLOOR085_MODEL_DIR/env/):
  <name>.glb, <name>_low.glb      every piece; trees also <tree>_card.glb (far card: two crossed quads of a picture of the tree)
  ground_<kind>.jpg               five seamless ground pictures (grass, flagstone, dirt, sand, rockface), each <= 500 KB
Two shared pictures in models/work/: floor085_env_<1024|512>.jpg (solid things) and floor085_env_cards_<1024|512>.png
(leaves, grass and flowers with see-through; drawn with alpha MASK 0.5 and both sides).
Every file: origin at the foot (ground level), glTF axes (y up, the front looks along +z). Nodes:
  <Title>_Trunk/_Crown/_Leaves/_Main ...   what is drawn (materials: env85_main, env85_glow, env85_card, env85_cardglow, env85_cloth)
  COL_<name>_<n>                           simple collision boxes (hide them; no material)
  P_<name>                                 a place: P_light (put a point light there), P_sit, P_shop, P_port_<n> (cave joins)
The extras of the root node give the kind, the size, the triangles and how to use the piece.
"""
import math
import os
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build_floor_085_buildings as bld  # noqa: E402
import floor_085_kit as kit  # noqa: E402
from build_floor_085_buildings import Build, blocks, tn, to_blender  # noqa: E402
from floor_024_creature import Atlas, area, stroke  # noqa: E402
from floor_085_kit import hexc, mix, smooth  # noqa: E402

ROOT = HERE.parent
BASE = Path(os.environ.get("FLOOR085_MODEL_DIR") or Path(tempfile.gettempdir()) / "floor-085-models")
OUT = BASE / "env"
WORK = BASE / "work"
TAU = 2 * math.pi
UP = np.array([0, 1.0, 0])
LOW = dict(on=False)


def unit(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-12)


def nk(n, least=2):
    """How many cards (or steps) the far version keeps."""
    return max(least, int(round(n * (.45 if LOW["on"] else 1))))


# =====================================================================
# geometry
# =====================================================================

class EB(Build):
    def __init__(self, name, kind):
        super().__init__(name)
        self.kind, self.normals, self.smooth = kind, {}, set()

    def add(self, part, node="Main", mat="main", normals=None, smooth_=False):
        dst = self.part(node, mat)
        base = len(dst.p)
        dst.p += [np.asarray(q, float) for q in part.p]
        for f, uv, ch in zip(part.f, part.uv, part.chart):
            dst.f.append(tuple(int(c) + base for c in f))
            dst.uv.append(np.asarray(uv, float))
            dst.chart.append(ch)
        if normals is not None:
            nd = self.normals.setdefault((node, mat), {})
            for i, q in enumerate(part.p):
                nd[base + i] = unit(normals(np.asarray(q, float)))
        if smooth_:
            self.smooth.add((node, mat))


def oriented(pts, centre):
    pts = [np.asarray(q, float) for q in pts]
    nrm = np.zeros(3)
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        nrm += np.cross(a, b)
    mid = np.mean(pts, 0)
    return nrm @ (mid - np.asarray(centre, float)) >= 0


def face_out(B, pts, uv, chart, centre, node="Main", mat="main"):
    if not oriented(pts, centre):
        pts, uv = pts[::-1], uv[::-1]
    B.face(pts, uv, chart, node, mat)


def face_uv(pts, box=(0, 0, 1, 1)):
    """A face's own place: u along its first edge, v down its plane; mapped into box (u0, v0, u1, v1) of the chart."""
    pts = [np.asarray(q, float) for q in pts]
    ux = unit(pts[1] - pts[0])
    nrm = unit(np.cross(pts[1] - pts[0], pts[-1] - pts[0]))
    vy = np.cross(nrm, ux)
    uu = np.array([(q - pts[0]) @ ux for q in pts])
    vv = np.array([(q - pts[0]) @ vy for q in pts])
    if abs(vv.max() - vv.min()) < 1e-9:
        vv = np.array([q[1] for q in pts])
    uu = (uu - uu.min()) / max(np.ptp(uu), 1e-9)
    vv = (vv - vv.min()) / max(np.ptp(vv), 1e-9)
    return [(box[0] + (box[2] - box[0]) * a, box[1] + (box[3] - box[1]) * (1 - b)) for a, b in zip(uu, vv)]


def solid(B, bottom, top, chart, node="Main", mat="main", faces="all", box=(0, 0, 1, 1), top_chart=None, top_box=None):
    """A six-sided solid from four bottom and four top corners, every face takes the chart (box) once, faces turned out."""
    bottom = [np.asarray(q, float) for q in bottom]
    top = [np.asarray(q, float) for q in top]
    c = np.mean(bottom + top, 0)
    sides = [[bottom[i], bottom[(i + 1) % 4], top[(i + 1) % 4], top[i]] for i in range(4)]
    for i, f in enumerate(sides):
        if faces == "all" or str(i) in faces:
            face_out(B, f, face_uv(f, box), chart, c, node, mat)
    if faces == "all" or "t" in faces:
        face_out(B, top, face_uv(top, top_box or box), top_chart or chart, c, node, mat)
    if faces == "all" or "b" in faces:
        face_out(B, bottom, face_uv(bottom, box), chart, c, node, mat)


def cube(B, lo, hi, chart, node="Main", mat="main", faces="all", box=(0, 0, 1, 1), top_chart=None, top_box=None):
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    bottom = [np.array([lo[0], lo[1], lo[2]]), np.array([hi[0], lo[1], lo[2]]), np.array([hi[0], lo[1], hi[2]]), np.array([lo[0], lo[1], hi[2]])]
    top = [q + [0, hi[1] - lo[1], 0] for q in bottom]
    solid(B, bottom, top, chart, node, mat, faces, box, top_chart, top_box)


def quad(B, centre, right, up, w, h, chart, node, mat, normals=None, box=(0, 0, 1, 1), bottom=False):
    """A card: centred on `centre` (or standing on it with bottom=True), w along right, h along up."""
    c, r, u = (np.asarray(x, float) for x in (centre, right, up))
    o = c - u * h / 2 if not bottom else c
    pts = [o - r * w / 2, o + r * w / 2, o + r * w / 2 + u * h, o - r * w / 2 + u * h]
    u0, v0, u1, v1 = box
    uv = [(u0, v1), (u1, v1), (u1, v0), (u0, v0)]
    p = B.part(node, mat)
    base = len(p.p)
    for q in pts:
        p.point(q)
    p.face((base, base + 1, base + 2, base + 3), np.asarray(uv, float), chart)
    if normals is not None:
        nd = B.normals.setdefault((node, mat), {})
        for i, q in enumerate(pts):
            nd[base + i] = unit(normals(q))


def displaced(part, centre, amp, freq, seed, floor=None, squash=None):
    """Push the points of a closed shape in and out with noise (rocks); cut the bottom flat at `floor`."""
    p = np.array(part.p)
    c = np.asarray(centre, float)
    d = p - c
    k = 1 + amp * (kit.fbm(p * 1.0, freq, seed, 3) - .5) * 2
    p = c + d * k[:, None]
    if squash is not None:
        p = squash(p)
    if floor is not None:
        p[:, 1] = np.maximum(p[:, 1], floor)
    part.p = list(p)
    return part


def tube_rope(keys, r0, r1, around, chart, rep=1.4, step=.3, flare=0.0, caps=(False, True), power=.8):
    def rad(t):
        return (r0 + (r1 - r0) * t ** power) * (1 + flare * np.exp(-t * 14))
    return kit.rope("r", keys, rad, kit.count(around, 4), chart, rep=rep, step=step, caps=caps)


# ---------------------------------------------------------------- trees

def crown(B, clumps, core_chart, leaf_chart, cards, size_k=1.25, mat="card", core=True, seed=0, whole_c=None):
    """Clumps of leaves: a solid painted core and cards round it whose light comes from the middle of the crown."""
    rng = np.random.default_rng(seed)
    cs = np.array([c for c, _ in clumps], float)
    wc = cs.mean(0) if whole_c is None else np.asarray(whole_c, float)
    for c, r in clumps:
        c, r = np.asarray(c, float), np.asarray(r, float)
        R = float(r.mean())
        def nrm(q, c=c, R=R):
            return unit(unit(q - c) + .7 * unit(q - wc + UP * .3 * R) + .35 * UP)
        if core:
            rows = kit.count(6, 4)
            ph = rng.uniform(0, TAU)
            part = kit.lump("core", c, r * .6, kit.count(9, 6), rows, core_chart,
                            wobble=lambda th, i, ph=ph: 1 + .1 * np.sin(3 * th + ph) * math.sin(math.pi * i / max(rows - 1, 1)))
            B.add(part, "Crown", "main", normals=nrm, smooth_=True)
        n = nk(cards(R) if callable(cards) else cards)
        for _ in range(n):
            d = unit(rng.normal(size=3) + [0, .45, 0])
            at = c + d * r * rng.uniform(.45, .9)
            nn = unit(d + rng.normal(size=3) * .5)
            up_in = UP - nn * (UP @ nn)
            up_in = unit(up_in) if np.linalg.norm(up_in) > .2 else unit(np.cross(nn, [1, 0, 0]))
            right = unit(np.cross(up_in, nn))
            a = rng.uniform(-.7, .7)
            up2 = up_in * math.cos(a) + right * math.sin(a)
            right2 = unit(np.cross(up2, nn))
            s = R * rng.uniform(.95, 1.3) * size_k * (1.25 if LOW["on"] else 1)
            quad(B, at, right2, up2, s, s, leaf_chart, "Leaves", mat, normals=nrm)


def limb(B, a, b, bend, r0, r1, chart, around=6, node="Trunk"):
    a, b = np.asarray(a, float), np.asarray(b, float)
    mid = (a + b) / 2 + np.asarray(bend, float)
    B.add(tube_rope([a, mid, b], r0, r1, around, chart, rep=1.2, step=.35), node, "main", smooth_=True)


def tree_oak():
    B = EB("tree_oak", "tree")
    B.add(tube_rope([(0, -.2, 0), (.06, 1.2, 0), (-.08, 2.4, .05), (.04, 3.6, 0)], .36, .2, 9, "bark_oak", rep=1.6, flare=.55), "Trunk", smooth_=True)
    ends = [((1.8, 5.0, .4), .14), ((-1.7, 4.9, -.3), .13), ((.3, 5.2, -1.7), .12), ((-.4, 5.4, 1.6), .12), ((0, 6.4, 0), .15)]
    for e, r in ends:
        limb(B, (0, 2.9, 0), e, (0, .5, 0), r, r * .45, "bark_oak")
    clumps = [((0, 6.6, 0), (2.4, 1.7, 2.3)), ((1.95, 5.4, .5), (1.75, 1.3, 1.6)), ((-1.95, 5.25, -.4), (1.75, 1.3, 1.6)),
              ((.4, 5.5, -1.95), (1.6, 1.2, 1.5)), ((-.5, 5.7, 1.95), (1.6, 1.2, 1.5)), ((1.2, 7.5, -.6), (1.35, 1.0, 1.3)),
              ((-1.15, 7.3, .7), (1.35, 1.0, 1.2)), ((1.4, 6.3, 1.5), (1.2, 1.0, 1.1))]
    crown(B, clumps, "core_oak", "leaf_oak", lambda R: int(12 + 6 * R), seed=11)
    B.col([0, 1.8, 0], [.7, 3.6, .7])
    B.extras["note"] = "broadleaf (beech/oak) of the town slope"
    return B


def tree_pine():
    B = EB("tree_pine", "tree")
    B.add(tube_rope([(0, -.2, 0), (0, 4, 0), (.05, 10.6, 0)], .32, .05, 8, "bark_pine", rep=1.8, flare=.45, power=1.0), "Trunk", smooth_=True)
    rng = np.random.default_rng(21)
    tiers = 7 if not LOW["on"] else 5
    for i in range(tiers):
        f = i / max(tiers - 1, 1)
        y = 2.4 + f * 7.2
        R = 2.5 * (1 - f * .78)
        h = 1.7 - f * .5
        prof = [(0, y + h), (R * .42, y + h * .45), (R * .62, y + .1), (R * .25, y + .3), (0, y + .4)]
        core = kit.lathe("tier", prof, kit.count(10, 7), "core_pine", lift=lambda th, i_, ph=rng.uniform(0, TAU): (i_ == 2) * .25 * np.sin(5 * th + ph),
                         shape=lambda th, i_, ph=rng.uniform(0, TAU): 1 + (i_ == 2) * .18 * np.sin(5 * th + ph))
        B.add(core, "Crown", "main", normals=lambda q, y=y: unit(np.r_[q[0], 0, q[2]] * 1.0 + UP * .9), smooth_=True)
        k = nk(12, 6)
        for j in range(k):
            a = j * TAU / k + i * .55 + rng.uniform(-.15, .15)
            d = np.array([math.cos(a), 0, math.sin(a)])
            droop = math.radians(rng.uniform(12, 26))
            er = unit(d * math.cos(droop) - UP * math.sin(droop))
            tang = np.array([-math.sin(a), 0, math.cos(a)])
            roll = math.radians(35 if j % 2 else -35)
            w = tang * math.cos(roll) + UP * math.sin(roll)
            w = unit(w - er * (w @ er))
            L = R * 1.2
            W = .75 + R * .38
            p0 = np.array([0, y + h * .5, 0]) + d * .1
            quad(B, p0 + er * L / 2, er, w, L, W, "pine", "Leaves", "card",
                 normals=lambda q: unit(np.r_[q[0], 0, q[2]] + UP * .8))
    top = 9.6 + 1.2
    for j in range(nk(3, 2)):
        a = j * math.pi / nk(3, 2)
        r = np.array([math.cos(a), 0, math.sin(a)])
        quad(B, (0, 9.4, 0), UP, r, 1.6, .9, "pine", "Leaves", "card", normals=lambda q: unit(np.r_[q[0], 0, q[2]] + UP))
    B.col([0, 2.0, 0], [.6, 4.0, .6])
    B.extras["note"] = "conifer of the far shore and the hills"
    B.extras["height"] = top
    return B


def tree_twist():
    """The twisted trees of the mist wood: three strands wound round a leaning axis, the crown bent to one side, orange leaves."""
    B = EB("tree_twist", "tree")
    axis = np.array([(0, -.2, 0), (.15, 1.2, 0), (.6, 2.6, .15), (1.25, 3.8, .1), (1.6, 4.7, -.05)])
    path = kit.spline(axis, n=24)
    T = len(path)
    for s in range(3):
        ph = s * TAU / 3
        keys = []
        for i in range(0, T, 2 if not LOW["on"] else 3):
            t = i / (T - 1)
            off = .2 * (1 - .45 * t)
            keys.append(path[i] + np.array([math.cos(ph + TAU * 1.3 * t), 0, math.sin(ph + TAU * 1.3 * t)]) * off)
        keys.append(path[-1])
        B.add(tube_rope(keys, .17, .08, 6, "bark_twist", rep=1.3, step=.28, flare=.5), "Trunk", smooth_=True)
    for s in range(nk(4, 3)):
        a = s * TAU / nk(4, 3) + .4
        d = np.array([math.cos(a), 0, math.sin(a)])
        B.add(tube_rope([(0, .7, 0) + d * .1, (0, .25, 0) + d * .6, (0, -.08, 0) + d * 1.15], .13, .04, 5, "bark_twist", rep=1.0, step=.25),
              "Trunk", smooth_=True)
    clumps = [((2.3, 5.4, 0), (2.0, 1.15, 1.8)), ((.9, 5.8, .6), (1.45, 1.0, 1.4)), ((3.4, 4.7, -.4), (1.25, .9, 1.2)),
              ((1.7, 6.4, -.6), (1.25, .8, 1.1)), ((.2, 5.0, -.7), (1.0, .75, 1.0))]
    for c, r in clumps:
        limb(B, path[-4], c, (0, .4, 0), .1, .04, "bark_twist", around=5)
    crown(B, clumps, "core_twist", "leaf_twist", lambda R: int(12 + 6 * R), seed=31)
    B.col([.4, 1.6, .05], [.8, 3.2, .8])
    B.extras["note"] = "twisted tree of the mist wood (the treefolk kin), crown bent towards +x"
    return B


def tree_willow():
    B = EB("tree_willow", "tree")
    B.add(tube_rope([(0, -.2, 0), (.18, 1.4, 0), (.05, 2.7, .1)], .46, .26, 9, "bark_willow", rep=1.5, flare=.5), "Trunk", smooth_=True)
    rng = np.random.default_rng(41)
    clumps = [((0, 5.25, 0), (1.9, .95, 1.9)), ((1.55, 4.85, .6), (1.25, .8, 1.2)), ((-1.45, 4.95, -.5), (1.25, .8, 1.2)),
              ((.45, 4.85, -1.55), (1.15, .75, 1.1)), ((-.5, 4.8, 1.55), (1.15, .75, 1.1))]
    for c, _ in clumps:
        c = np.asarray(c, float)
        d = np.r_[c[0], 0, c[2]]
        B.add(tube_rope([(0, 2.4, 0), d * .45 + [0, 3.9, 0], c - [0, .2, 0]], .17, .07, 6, "bark_willow", rep=1.2, step=.35), "Trunk", smooth_=True)
    crown(B, clumps, "core_willow", "leaf_willow", lambda R: int(10 + 6 * R), seed=42, whole_c=(0, 4.4, 0))
    m = nk(44, 18)
    for j in range(m):
        a = rng.uniform(0, TAU)
        rho = 1.0 + 1.9 * math.sqrt(rng.uniform(0, 1))
        d = np.array([math.cos(a), 0, math.sin(a)])
        y_top = 4.75 + .55 * math.sqrt(max(0, 1 - (rho / 3.0) ** 2))
        H = rng.uniform(2.4, 3.5) * min(1.0, .55 + rho / 4)
        H = min(H, y_top - 1.0)
        turn = rng.uniform(-.7, .7)
        nn = unit(d * math.cos(turn) + np.array([-d[2], 0, d[0]]) * math.sin(turn))
        right = unit(np.cross(UP, nn))
        top = d * rho + [0, y_top, 0]
        quad(B, top - UP * H, right, UP, 1.15 * (1.2 if LOW["on"] else 1), H, "willow", "Leaves", "card",
             normals=lambda q: unit(np.r_[q[0], 0, q[2]] + UP * .5), bottom=True)
    B.col([.1, 1.4, .05], [.9, 2.8, .9])
    B.extras["note"] = "lakeside weeping willow"
    return B


# ---------------------------------------------------------------- shrubs and ground cards

def shrub_round():
    B = EB("shrub_round", "shrub")
    crown(B, [((0, .62, 0), (.7, .6, .7))], "core_bush", "leaf_bush", 24, size_k=1.05, seed=51)
    B.col([0, .55, 0], [1.2, 1.1, 1.2])
    return B


def shrub_flower():
    B = EB("shrub_flower", "shrub")
    crown(B, [((-.3, .62, 0), (.62, .58, .58)), ((.38, .52, .2), (.52, .48, .5)), ((.05, .5, -.35), (.5, .45, .45))], "core_bloom", "leaf_bloom", 15,
          size_k=1.0, seed=52, whole_c=(0, .3, 0))
    B.col([0, .55, 0], [1.5, 1.1, 1.2])
    return B


def shrub_lake():
    B = EB("shrub_lake", "shrub")
    rng = np.random.default_rng(53)
    for j in range(3):
        a = j * TAU / 3
        d = np.array([math.cos(a), 0, math.sin(a)])
        B.add(tube_rope([(0, -.05, 0), d * .15 + [0, .6, 0], d * .3 + [0, 1.05, 0]], .05, .02, 4, "bark_willow", rep=1, step=.3), "Trunk", smooth_=True)
    crown(B, [((0, 1.08, 0), (.62, .38, .62)), ((.3, .98, .25), (.4, .3, .4))], "core_willow", "leaf_willow", 12, size_k=1.0, seed=54,
          whole_c=(0, .7, 0))
    for j in range(nk(12, 6)):
        a = j * TAU / nk(12, 6) + rng.uniform(-.2, .2)
        d = np.array([math.cos(a), 0, math.sin(a)])
        rho = rng.uniform(.35, .7)
        top = d * rho + [0, 1.15 - rho * .25, 0]
        H = rng.uniform(.8, 1.0)
        quad(B, top - UP * H, unit(np.cross(UP, d)), UP, .6, H, "willow", "Leaves", "card", normals=lambda q: unit(np.r_[q[0], 0, q[2]] + UP * .6),
             bottom=True)
    for j in range(2):
        a = j * math.pi / 2 + .4
        quad(B, (0, -.02, 0), (math.cos(a), 0, math.sin(a)), UP, .9, 1.0, "reeds", "Leaves", "card", normals=lambda q: UP, bottom=True)
    B.col([0, .6, 0], [1.3, 1.2, 1.3])
    return B


def ground_card(name, chart, w, h, n, mat="card", lean=0.0, seed=0):
    def build():
        B = EB(name, "groundcard")
        rng = np.random.default_rng(seed)
        m = n if not LOW["on"] else max(2, n - 1)
        for j in range(m):
            a = j * math.pi / m + rng.uniform(-.2, .2)
            r = np.array([math.cos(a), 0, math.sin(a)])
            if lean:
                out = np.array([-r[2], 0, r[0]])
                for s in (1, -1):
                    up = unit(UP * math.cos(lean) + out * s * math.sin(lean))
                    quad(B, out * s * .04 + [0, -.02, 0], r, up, w, h, chart, "Leaves", mat, normals=lambda q: unit(UP + np.r_[q[0], 0, q[2]] * .3), bottom=True)
            else:
                quad(B, (0, -.02, 0), r, UP, w, h, chart, "Leaves", mat, normals=lambda q: unit(UP + np.r_[q[0], 0, q[2]] * .3), bottom=True)
        B.extras["note"] = "crossed cards standing on the ground; scatter many, turn and scale them at random"
        return B
    return build


# ---------------------------------------------------------------- town props

def curb_straight():
    B = EB("curb_straight", "prop")
    if LOW["on"]:
        cube(B, (-1, -.08, -.11), (1, .17, .11), "kerb", faces="0123t")
    else:
        for i in range(4):
            x0 = -1 + i * .5 + .01
            h = .17 + (.012 if i % 2 else 0)
            cube(B, (x0, -.08, -.11), (x0 + .48, h, .11), "kerb", faces="0123t")
    B.col([0, .045, 0], [2, .25, .22])
    B.extras["note"] = "kerb of the cobbled road, 2 m along x; place end to end"
    return B


def curb_curve():
    B = EB("curb_curve", "prop")
    n = 6 if not LOW["on"] else 3
    R0, R1 = 3.0, 3.22
    for i in range(n):
        a0, a1 = (i + .02) * math.pi / 2 / n, (i + .98) * math.pi / 2 / n
        pts = lambda a, r: np.array([r * math.cos(a) - 3.11, 0, -r * math.sin(a)])  # noqa: E731
        bottom = [pts(a0, R0) + [0, -.08, 0], pts(a0, R1) + [0, -.08, 0], pts(a1, R1) + [0, -.08, 0], pts(a1, R0) + [0, -.08, 0]]
        top = [q + [0, .25, 0] for q in bottom]
        solid(B, bottom, top, "kerb", faces="0123t")
    B.col([-1.0, .045, -1.0], [.5, .25, .5])
    B.extras["note"] = "kerb turning a quarter circle (radius 3.1 m about x=-3.11, z=0), joins curb_straight at both ends"
    return B


def wall_low():
    B = EB("wall_low", "prop")
    cube(B, (-1, -.1, -.25), (1, .72, .25), "rough_wall", faces="0123")
    rng = np.random.default_rng(61)
    k = 4 if not LOW["on"] else 1
    for i in range(k):
        x0, x1 = -1.02 + i * 2.04 / k, -1.02 + (i + 1) * 2.04 / k - (.02 if k > 1 else 0)
        hh = .72 + .14 + (rng.uniform(-.02, .03) if k > 1 else 0)
        cube(B, (x0, .72, -.29), (x1, hh, .29), "capstone", faces="0123t")
    B.col([0, .4, 0], [2, .9, .58])
    B.extras["note"] = "low garden wall of mossy rubble with cap stones, 2 m along x"
    return B


def fence_wood():
    B = EB("fence_wood", "prop")
    for x in (-.95, .95):
        cube(B, (x - .06, -.1, -.06), (x + .06, 1.05, .06), "post", faces="0123t")
    for y in (.38, .78):
        cube(B, (-1.0, y, -.03), (1.0, y + .09, .03), "rail", faces="0123")
    m = 7 if not LOW["on"] else 0
    for i in range(m):
        x = -.72 + i * .24
        w = .045
        prof = [(x - w, .08), (x + w, .08), (x + w, .9), (x, .98), (x - w, .9)]
        front = [np.array([px, py, .07]) for px, py in prof]
        back = [np.array([px, py, .035]) for px, py in prof]
        face_out(B, front, face_uv(front), "picket", (x, .5, 0))
        face_out(B, back, face_uv(back), "picket", (x, .5, 1))
        for a in range(5):
            b = (a + 1) % 5
            if a == 0:
                continue
            f = [front[a], front[b], back[b], back[a]]
            face_out(B, f, face_uv(f), "picket", (x, .5, .05))
    B.col([0, .5, 0], [2, 1.05, .16])
    B.extras["note"] = "picket fence, 2 m along x (posts at both ends)"
    return B


def street_lamp():
    B = EB("street_lamp", "prop")
    s = 8 if not LOW["on"] else 5
    cube(B, (-.24, -.05, -.24), (.24, .38, .24), "stone_lamp", faces="0123t")
    bld.prism(B, (0, .38, 0), (0, .55, 0), .14, s, "iron", r_top=.08)
    bld.prism(B, (0, .55, 0), (0, 3.05, 0), .065, s, "iron", r_top=.05, caps=(False, False))
    bld.prism(B, (0, 2.95, 0), (0, 3.15, 0), .085, s, "iron", r_top=.04)
    B.add(tube_rope([(0, 2.75, 0), (.18, 2.98, 0), (.42, 3.02, 0), (.62, 2.9, 0)], .035, .028, 5, "iron", rep=1, step=.12), "Main", smooth_=True)
    B.add(tube_rope([(0, 2.5, 0), (.12, 2.62, 0), (.22, 2.62, 0), (.26, 2.5, 0), (.18, 2.44, 0)], .02, .015, 4, "iron", rep=1, step=.08), "Main")
    lx, ly = .62, 2.42
    bld.prism(B, (lx, ly - .02, 0), (lx, ly + .4, 0), .15, 6, "glass", mat="glow", r_top=.17, caps=(True, False))
    bld.prism(B, (lx, ly + .4, 0), (lx, ly + .56, 0), .21, 6, "iron", r_top=.04)
    bld.prism(B, (lx, ly - .1, 0), (lx, ly - .02, 0), .1, 6, "iron", r_top=.16, caps=(True, False))
    bld.prism(B, (lx, ly + .56, 0), (lx, ly + .68, 0), .03, 4, "iron", r_top=.0)
    for a in range(0, 6, 2 if not LOW["on"] else 3):
        th = TAU * a / 6
        p = np.array([lx + math.cos(th) * .165, ly, math.sin(th) * .165])
        bld.prism(B, p, p + [0, .4, 0], .012, 3, "iron", caps=(False, False))
    B.points["P_light"] = np.array([lx, ly + .2, 0])
    B.col([0, 1.55, 0], [.48, 3.1, .48])
    B.extras["note"] = "iron street lamp; the glass glows (env85_glow); put a warm point light at P_light"
    return B


def flower_box():
    B = EB("flower_box", "prop")
    for x in (-.55, .55):
        cube(B, (x - .05, -.02, -.25), (x + .05, .12, .25), "post", faces="0123")
    cube(B, (-.62, .1, -.24), (.62, .5, .24), "planks", faces="0123b")
    cube(B, (-.6, .1, -.22), (.6, .46, .22), "flowers", faces="t")
    for j in range(nk(3, 2)):
        a = j * math.pi / nk(3, 2) + .2
        quad(B, (0, .44, 0), (math.cos(a), 0, math.sin(a) * .45), UP, 1.15, .42, "flowers_red", "Leaves", "card", normals=lambda q: UP, bottom=True)
    B.col([0, .3, 0], [1.24, .6, .5])
    B.extras["note"] = "wooden flower box on short feet with red flowers"
    return B


def barrel():
    B = EB("barrel", "prop")
    n = kit.count(12, 8)
    prof = [(.30, .9), (.335, .72), (.36, .45), (.335, .18), (.30, 0)]
    part = kit.lathe("barrel", prof, n, "barrel")
    B.add(part, "Main", "main", normals=lambda q: unit(np.r_[q[0], 0, q[2]]), smooth_=True)
    ring = [np.array([.3 * math.cos(TAU * j / n), .88, .3 * math.sin(TAU * j / n)]) for j in range(n)]
    face_out(B, ring, [(.5 + .5 * math.cos(TAU * j / n), .5 + .5 * math.sin(TAU * j / n)) for j in range(n)], "lid", (0, 0, 0))
    for y, r in ((.1, .325), (.26, .35), (.64, .35), (.8, .325)):
        band = kit.lathe("hoop", [(r + .012, y + .03), (r + .012, y - .03)], n, "iron")
        B.add(band, "Main", "main", normals=lambda q: unit(np.r_[q[0], 0, q[2]]), smooth_=True)
    B.col([0, .45, 0], [.72, .9, .72])
    return B


def crate():
    B = EB("crate", "prop")
    cube(B, (-.35, 0, -.35), (.35, .7, .35), "crate", faces="0123t")
    if not LOW["on"]:
        cube(B, (-.25, .7, -.2), (.15, .98, .2), "crate", faces="0123t")
        B.col([-.05, .84, 0], [.4, .28, .4])
    B.col([0, .35, 0], [.7, .7, .7])
    B.extras["note"] = "wooden crate with a small one on top (the far version only the big one)"
    return B


def bench():
    B = EB("bench", "prop")
    for x in (-.7, .7):
        cube(B, (x - .05, 0, -.22), (x + .05, .42, .2), "iron", faces="0123t")
        solid(B, [np.array([x - .05, .42, -.24]), np.array([x + .05, .42, -.24]), np.array([x + .05, .42, -.16]), np.array([x - .05, .42, -.16])],
              [np.array([x - .05, .9, -.34]), np.array([x + .05, .9, -.34]), np.array([x + .05, .9, -.26]), np.array([x - .05, .9, -.26])], "iron")
    for k in range(3 if not LOW["on"] else 1):
        z0 = -.2 + k * .14
        cube(B, (-.85, .42, z0), (.85, .46, z0 + (.12 if not LOW["on"] else .4)), "slat", faces="0123t")
    for k in range(2):
        y0 = .55 + k * .2
        z0 = -.265 - (y0 - .42) * .2
        bottom = [np.array([-.85, y0, z0]), np.array([.85, y0, z0]), np.array([.85, y0, z0 + .03]), np.array([-.85, y0, z0 + .03])]
        top = [q + [0, .12, -.024] for q in bottom]
        solid(B, bottom, top, "slat", faces="0123t")
    B.points["P_sit"] = np.array([0, .46, -.05])
    B.col([0, .45, -.05], [1.7, .9, .55])
    return B


def laundry_line():
    B = EB("laundry_line", "prop")
    for x in (-2, 2):
        cube(B, (x - .06, -.1, -.06), (x + .06, 2.2, .06), "post", faces="0123t")
        cube(B, (x - .05, 2.05, -.3), (x + .05, 2.13, .3), "post", faces="0123tb")
    sag = lambda x: 2.02 - .22 * (1 - (x / 2) ** 2)  # noqa: E731
    keys = [(x, sag(x), 0) for x in np.linspace(-1.98, 1.98, 7)]
    B.add(kit.rope("line", keys, lambda t: np.full_like(t, .012), 4, "rope", rep=1, step=.25), "Main")
    cloths = [(-1.45, .55, .7, (0, 0, .5, .5)), (-.75, .5, .95, (.5, 0, 1, .5)), (.05, .7, .55, (0, .5, .5, 1)), (.85, .55, .8, (.5, .5, 1, 1)),
              (1.45, .35, .45, (0, 0, .5, .5))]
    for x0, w, h, box_ in cloths[:5 if not LOW["on"] else 3]:
        cols = 3 if not LOW["on"] else 1
        xs = np.linspace(x0 - w / 2, x0 + w / 2, cols + 1)
        for a, b in zip(xs, xs[1:]):
            za, zb = .03 * math.sin(a * 9), .03 * math.sin(b * 9)
            ua = box_[0] + (box_[2] - box_[0]) * (a - xs[0]) / w
            ub = box_[0] + (box_[2] - box_[0]) * (b - xs[0]) / w
            pts = [np.array([a, sag(a) - h, za + .02]), np.array([b, sag(b) - h, zb + .02]), np.array([b, sag(b), zb]), np.array([a, sag(a), za])]
            B.face(pts, [(ua, box_[3]), (ub, box_[3]), (ub, box_[1]), (ua, box_[1])], "laundry", "Cloth", "cloth")
    B.col([-2, 1.05, 0], [.14, 2.2, .14])
    B.col([2, 1.05, 0], [.14, 2.2, .14])
    B.extras["note"] = "two posts 4 m apart with washing (the cloths are two-sided)"
    return B


def stall():
    B = EB("stall", "prop")
    for x in (-1.45, 1.45):
        for z in (-.85, .75):
            top = 2.35 if z > 0 else 2.75
            cube(B, (x - .06, 0, z - .06), (x + .06, top, z + .06), "post", faces="0123t")
    cube(B, (-1.4, 0, .25), (1.4, .9, .75), "planks", faces="0123")
    cube(B, (-1.45, .9, .22), (1.45, .96, .8), "slat", faces="0123t")
    cube(B, (-1.3, .96, .3), (1.3, 1.12, .72), "produce", faces="0123t", top_chart="produce")
    cube(B, (-1.4, 0, -.85), (1.4, 1.6, -.75), "planks", faces="0123")
    for x in (-.8, .6):
        cube(B, (x - .35, 1.6, -.82), (x + .35, 1.62, -.5), "slat", faces="t")
    # awning: cloth from the back high to the front low, a scalloped valance in front
    nx = 6 if not LOW["on"] else 2
    xs = np.linspace(-1.65, 1.65, nx + 1)
    for a, b in zip(xs, xs[1:]):
        ua, ub = (a + 1.65) / 3.3, (b + 1.65) / 3.3
        pts = [np.array([a, 2.3, 1.15]), np.array([b, 2.3, 1.15]), np.array([b, 2.82, -.95]), np.array([a, 2.82, -.95])]
        B.face(pts, [(ua, 1), (ub, 1), (ub, 0), (ua, 0)], "awning", "Cloth", "cloth")
        mid = (a + b) / 2
        val = [np.array([a, 2.3, 1.15]), np.array([mid, 2.08, 1.17]), np.array([b, 2.3, 1.15]), np.array([b, 2.32, 1.15]), np.array([a, 2.32, 1.15])]
        val = [val[0], val[1], val[2]]
        B.face(val, [(ua, .2), ((ua + ub) / 2, .5), (ub, .2)], "awning", "Cloth", "cloth")
    if not LOW["on"]:
        for x, z in ((1.75, .5), (1.8, -.2)):
            cube(B, (x - .25, 0, z - .25), (x + .25, .5, z + .25), "crate", faces="0123t")
        cube(B, (1.55, .5, .3), (1.95, .62, .7), "produce", faces="t")
    B.points["P_shop"] = np.array([0, 0, 1.6])
    B.col([0, .5, .5], [2.9, 1.1, .6])
    B.col([0, .8, -.8], [2.9, 1.6, .2])
    B.extras["note"] = "market stall, front to +z (P_shop is where the buyer stands)"
    return B


# ---------------------------------------------------------------- rocks and cave

def rock_piece(B, c, radii, seed, chart, amp=.2, floor=-.12, squash=None, around=11, rows=8, cuts=7):
    part = kit.lump("rock", c, radii, kit.count(around, 6), kit.count(rows, 5), chart)
    displaced(part, c, amp * 1.5, .8, seed, floor=None, squash=squash)
    # chop it with a few planes: flat faces and sharp edges, as painted rocks
    rng = np.random.default_rng(seed)
    p = np.array(part.p)
    cc = np.asarray(c, float)
    R = np.asarray(radii, float)
    for _ in range(cuts):
        nrm = unit(rng.normal(size=3) * [1, .6, 1] + [0, .5, 0])
        d = rng.uniform(.62, .8) * float(np.sqrt(((nrm * R) ** 2).sum()))
        h = (p - cc) @ nrm - d
        p = p - np.outer(np.maximum(h, 0), nrm)
    p[:, 1] = np.maximum(p[:, 1], floor)
    part.p = list(p)
    B.add(part)
    lo, hi = np.min(part.p, 0), np.max(part.p, 0)
    return lo, hi


def rock_kind(name, pieces, note):
    def build():
        B = EB(name, "rock")
        boxes = []
        for c, radii, seed, chart, amp, squash in pieces:
            lo, hi = rock_piece(B, c, radii, seed, chart, amp, squash=squash)
            boxes.append((lo, hi))
        for lo, hi in boxes:
            lo = np.maximum(lo, [-1e9, 0, -1e9])
            B.col((lo + hi) / 2 * [1, 1, 1], (hi - lo) * .85)
        B.extras["note"] = note
        return B
    return build


def taper(k):
    def f(p):
        y = p[:, 1]
        s = 1 - k * np.clip(y / max(y.max(), 1e-6), 0, 1)
        p[:, 0] *= s
        p[:, 2] *= s
        return p
    return f


ROCKS = {
    "rock_boulder": [((0, .55, 0), (1.1, .8, .95), 71, "rock", .22, None)],
    "rock_slab": [((0, .1, 0), (1.5, .34, 1.05), 72, "rock", .16, None)],
    "rock_spire": [((0, .9, 0), (.62, 1.7, .55), 73, "rock", .2, taper(.55))],
    "rock_cluster": [((-.45, .4, .1), (.75, .62, .7), 74, "rock", .22, None), ((.55, .3, -.15), (.6, .5, .55), 75, "rock", .22, None),
                     ((.1, .18, .6), (.4, .3, .38), 76, "rock", .25, None)],
    "rock_mossy": [((0, .45, 0), (.95, .75, .9), 77, "rock_moss", .18, None)],
}


def shore_stones():
    B = EB("shore_stones", "rock")
    rng = np.random.default_rng(81)
    m = 8 if not LOW["on"] else 5
    for i in range(m):
        x = -1.6 + 3.2 * i / (m - 1) + rng.uniform(-.2, .2)
        z = rng.uniform(-.5, .5)
        s = rng.uniform(.25, .55)
        lo, hi = rock_piece(B, (x, s * .25, z), (s * 1.2, s * .5, s), 82 + i, "rock_shore", .14, around=8, rows=5)
        if s > .4:
            B.col((lo + hi) / 2, (hi - lo) * .85)
    B.extras["note"] = "flat wet stones of the lake edge in a 3.5 m strip along x; the lower parts read wet"
    return B


def cave_profile():
    """Half-section of the tunnel from the floor at the left over the roof to the floor at the right (x, y)."""
    pts = [(-3.0, 0), (-3.25, .9), (-3.15, 2.0), (-2.85, 3.0), (-2.2, 3.9), (-1.2, 4.45), (0, 4.6), (1.2, 4.4), (2.25, 3.85), (2.9, 2.9), (3.2, 1.9),
           (3.2, .9), (3.0, 0)]
    p = kit.spline(np.c_[np.array(pts), np.zeros(len(pts))], n=13 if LOW["on"] else 22)
    return p[:, :2]


def cave_sweep(B, path_fn, n_rows, seed, scale_fn=None, shell=.8, closed_end=False):
    """Sweep the section along a path: the rock inside (faces into the tunnel) and a rough outer shell `shell` metres out (faces
    outwards), with a rim closing the gap at the open ends. The rock is pushed in and out, but not near the ends, so pieces join."""
    prof = cave_profile()
    m = len(prof)
    seg_n = m - 1
    per = seg_n // 3
    u_lo = [(j % per) / per if j < 3 * per else (j - 3 * per) / per for j in range(seg_n)]
    u_hi = [x + 1 / per for x in u_lo]
    g = np.gradient(prof, axis=0)
    inward = np.c_[g[:, 1], -g[:, 0]]
    inward = inward / np.linalg.norm(inward, axis=1, keepdims=True)
    if inward[m // 2, 1] > 0:
        inward = -inward
    floor_keep = smooth(.05, .5, prof[:, 1])
    rows = []
    for i in range(n_rows + 1):
        t = i / n_rows
        c, side, s_along = path_fn(t)
        k = scale_fn(t) if scale_fn else 1.0
        w_end = smooth(0, .18, t) * (1.0 if closed_end else smooth(1, .82, t))
        dirs = side[None, :] * inward[:, 0:1] + UP[None, :] * inward[:, 1:2]
        base = c + (side[None, :] * prof[:, 0:1] + UP[None, :] * prof[:, 1:2]) * k
        nz = kit.fbm(base, .7, seed, 3) - .5
        inner = base + dirs * (nz * .55 * w_end * floor_keep * k)[:, None]
        nz2 = (kit.fbm(base, .22, seed + 50, 2) - .5) * 2.2 + (kit.fbm(base, .9, seed + 51, 2) - .5) * .9
        outer = base - dirs * ((shell + np.maximum(nz2, -.6) * w_end) * k + (1 - k) * .3)[:, None]
        rows.append((inner, outer, s_along, c, k))
    ref_end = rows[0][3] + UP * 1.8

    def put(pts, uv, towards):
        """towards: a point the face should look at (True) or away from (False)."""
        pt, flag = towards
        looks_away = oriented(pts, pt)
        if looks_away == flag:
            pts, uv = pts[::-1], uv[::-1]
        B.face(pts, uv, "rock_cave")

    for i in range(n_rows):
        ia, oa, sa, ca, ka = rows[i]
        ib, ob, sb, cb, kb = rows[i + 1]
        va, vb = (sa / 2) % 1, (sa / 2) % 1 + (sb - sa) / 2
        if vb > 1.0001:
            va, vb = 0, (sb - sa) / 2
        mid = (ca + cb) / 2 + UP * 2.0 * (ka + kb) / 2
        ref = ref_end if scale_fn else mid
        for j in range(m - 1):
            uv = [(u_lo[j], va), (u_hi[j], va), (u_hi[j], vb), (u_lo[j], vb)]
            put([ia[j], ia[j + 1], ib[j + 1], ib[j]], uv, (ref, True))
            put([oa[j], oa[j + 1], ob[j + 1], ob[j]], uv, (ref, False))
    ends = [0] if closed_end else [0, n_rows]
    for e in ends:
        inner, outer, _, c, k = rows[e]
        nxt = rows[1 if e == 0 else n_rows - 1][3]
        inside = nxt + UP * 2.0
        for j in range(m - 1):
            pts = [inner[j], inner[j + 1], outer[j + 1], outer[j]]
            put(pts, [(u_lo[j], 0), (u_hi[j], 0), (u_hi[j], .15), (u_lo[j], .15)], (inside, False))
    # the ground strip between the inner and the outer foot along both sides
    for j in (0, m - 1):
        for i in range(n_rows):
            a, b = rows[i], rows[i + 1]
            pts = [a[0][j], b[0][j], b[1][j], a[1][j]]
            put(pts, [(0, 0), (1, 0), (1, .1), (0, .1)], (a[0][j] + UP * 5, True))
    return rows


def tiled_floor(B, pts):
    poly = [np.array([q[0], -q[2]]) for q in pts]
    area2 = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1]))
    if area2 < 0:
        poly = poly[::-1]
    bld.tiled(B, np.zeros(3), np.array([1.0, 0, 0]), np.array([0, 0, -1.0]), poly, "cave_floor", (3, 3))


def crystal_cluster(B, base, dirn, seed):
    rng = np.random.default_rng(seed)
    base = np.asarray(base, float)
    for k in range(3 if not LOW["on"] else 1):
        d = unit(np.asarray(dirn, float) + rng.normal(size=3) * .35)
        L = rng.uniform(.7, 1.3)
        bld.prism(B, base - d * .15, base + d * L, rng.uniform(.12, .2), 5, "crystal", mat="glow", r_top=.0, phase=rng.uniform(0, 1))


def cave_straight():
    B = EB("cave_straight", "cave")
    L = 4.0
    n = 10 if not LOW["on"] else 5
    cave_sweep(B, lambda t: (np.array([0, 0, L / 2 - t * L]), np.array([-1.0, 0, 0]), t * L), n, 91)
    tiled_floor(B, [(-3.0, 0, 2), (3.0, 0, 2), (3.0, 0, -2), (-3.0, 0, -2)])
    crystal_cluster(B, (-3.05, .6, -.4), (1, .6, .2), 92)
    if not LOW["on"]:
        for x, z in ((.6, .5), (-.9, -1.1)):
            bld.prism(B, (x, 4.7, z), (x, 4.0, z), .14, 5, "rock_cave", r_top=.0, caps=(False, False))
    B.points["P_port_0"] = np.array([0, 0, 2.0])
    B.points["P_port_1"] = np.array([0, 0, -2.0])
    B.points["P_light"] = np.array([-2.2, 1.2, -.3])
    for c, s in (((0, -.1, 0), (6.4, .2, 4)), ((-3.35, 2.2, 0), (.5, 4.4, 4)), ((3.35, 2.2, 0), (.5, 4.4, 4)), ((0, 4.75, 0), (6.4, .5, 4))):
        B.col(c, s)
    B.extras["note"] = "grotto tunnel 4 m along z, 6 m wide, 4.6 m high, roofed; ends open at z=+2 and z=-2 (P_port_*), chain them end to end"
    return B


def cave_corner():
    B = EB("cave_corner", "cave")
    R = 4.5
    n = 12 if not LOW["on"] else 6
    def path(t):
        a = t * math.pi / 2
        c = np.array([R - R * math.cos(a), 0, 2 - R * math.sin(a)])
        tang = np.array([math.sin(a), 0, -math.cos(a)])
        side = np.cross(UP, tang)
        return c, side, t * R * math.pi / 2
    cave_sweep(B, path, n, 93)
    # the floor as a fan of convex pieces between the inner and the outer arc
    for k in range(6):
        a0, a1 = k / 6 * math.pi / 2, (k + 1) / 6 * math.pi / 2
        pi = lambda a, r: (R - r * math.cos(a), 0, 2 - r * math.sin(a))  # noqa: E731
        tiled_floor(B, [pi(a0, R + 3), pi(a1, R + 3), pi(a1, R - 3), pi(a0, R - 3)][::-1])
    B.points["P_port_0"] = np.array([0, 0, 2.0])
    B.points["P_port_1"] = np.array([R, 0, 2 - R])
    B.col((R / 2 - .7, -.1, 2 - R / 2 - .7), (R + 6, .2, R + 6))
    B.col((-3.35, 2.2, 2 - R / 2), (.5, 4.4, R))
    B.col((R / 2, 2.2, 2 - R - 3.35), (R, 4.4, .5))
    B.col((R / 2 - .7, 4.75, 2 - R / 2 - .7), (R + 6, .5, R + 6))
    B.extras["note"] = "grotto tunnel turning right: open at z=+2 (centre x=0, P_port_0) and at x=4.5 (centre z=-2.5, P_port_1), same section as cave_straight"
    return B


def cave_end():
    B = EB("cave_end", "cave")
    L = 3.0
    n = 8 if not LOW["on"] else 4
    cave_sweep(B, lambda t: (np.array([0, 0, 2 - t * L]), np.array([-1.0, 0, 0]), t * L), n, 95,
               scale_fn=lambda t: max(.04, math.sqrt(max(0.0, 1 - t ** 2.2))), closed_end=True)
    tiled_floor(B, [(-3.0, 0, 2), (3.0, 0, 2), (2.2, 0, -.2), (0, 0, -1), (-2.2, 0, -.2)])
    crystal_cluster(B, (0, .3, -.6), (0, 1, .5), 96)
    crystal_cluster(B, (1.8, .2, .3), (-.6, 1, .2), 97)
    B.points["P_port_0"] = np.array([0, 0, 2.0])
    B.points["P_light"] = np.array([0, 1.2, -.2])
    B.col((0, -.1, .5), (6.4, .2, 3))
    B.col((0, 2.2, -1.1), (6, 4.4, .5))
    B.col((-3.2, 2.2, .7), (.5, 4.4, 2.6))
    B.col((3.2, 2.2, .7), (.5, 4.4, 2.6))
    B.col((0, 4.6, .8), (6.4, .5, 2.4))
    B.extras["note"] = "rounded dead end of the grotto tunnel with glowing crystals, open at z=+2 (P_port_0)"
    return B


# ---------------------------------------------------------------- the list

ASSETS = {
    "tree_oak": tree_oak, "tree_pine": tree_pine, "tree_twist": tree_twist, "tree_willow": tree_willow,
    "shrub_round": shrub_round, "shrub_flower": shrub_flower, "shrub_lake": shrub_lake,
    "card_grass": ground_card("card_grass", "grass", .95, .48, 3, seed=1),
    "card_reeds": ground_card("card_reeds", "reeds", .75, 1.45, 3, seed=2),
    "card_flowers_red": ground_card("card_flowers_red", "flowers_red", .85, .45, 3, seed=3),
    "card_flowers_yellow": ground_card("card_flowers_yellow", "flowers_yellow", .85, .45, 3, seed=4),
    "card_flowers_white": ground_card("card_flowers_white", "flowers_white", .85, .42, 3, seed=5),
    "card_bellflower": ground_card("card_bellflower", "bellflower", .6, .9, 2, mat="cardglow", seed=6),
    "card_fern": ground_card("card_fern", "fern", .95, .5, 3, lean=math.radians(28), seed=7),
    "curb_straight": curb_straight, "curb_curve": curb_curve, "wall_low": wall_low, "fence_wood": fence_wood, "street_lamp": street_lamp,
    "flower_box": flower_box, "barrel": barrel, "crate": crate, "bench": bench, "laundry_line": laundry_line, "stall": stall,
    **{k: rock_kind(k, v, {"rock_boulder": "round boulder", "rock_slab": "flat slab to sit on", "rock_spire": "standing pointed rock",
                           "rock_cluster": "three rocks together", "rock_mossy": "round rock with a mossy top"}[k]) for k, v in ROCKS.items()},
    "shore_stones": shore_stones, "cave_straight": cave_straight, "cave_corner": cave_corner, "cave_end": cave_end,
}
TREES = ("tree_oak", "tree_pine", "tree_twist", "tree_willow")
LIMIT = {"tree": (3500, 1400), "shrub": (700, 300), "groundcard": (24, 12), "prop": (1500, 700), "rock": (600, 260), "cave": (2600, 1200)}


# =====================================================================
# the solid picture (painted per texel, as the buildings)
# =====================================================================

def ridges(u, v, k, wob, seed):
    return .5 + .5 * np.sin(TAU * (k * v + wob * tn(u, v, 2.0, seed)))


def bark(base, light, dark, moss_k, k, seed, plates=False, diag=0):
    def fn(p, n, u, v):
        if plates:
            uu = (u + .12 * (tn(u, v, 3.0, seed + 5) - .5)) % 1
            vv = (v + .06 * (tn(u, v, 4.0, seed + 6) - .5)) % 1
            edge, rnd = blocks(uu, vv, 7, 3, .045, seed)
            edge = edge * smooth(.25, .6, tn(u, v, 5.0, seed + 7) + .3)
            out = mix(base, light, rnd * .6 + .4 * tn(u, v, 4.0, seed + 1))
            out = mix(out, dark, edge * .9)
        else:
            r = .5 + .5 * np.sin(TAU * (k * v + diag * u + 1.1 * tn(u, v, 2.0, seed)))
            out = mix(base, light, smooth(.55, .95, r) * .6)
            out = mix(out, dark, smooth(.3, .0, r) * .85)
            out = mix(out, base * .85, smooth(.3, .8, tn(u, v, 5.0, seed + 2)) * .4)
        moss = smooth(.6, .7, tn(u, v, 3.0, seed + 3))
        out = mix(out, hexc("6E8E3A"), moss * moss_k)
        return mix(out, hexc("93B552"), moss * moss_k * smooth(.55, .8, tn(u, v, 9.0, seed + 4)) * .5)
    return fn


def core(light, mid, dark, seed, spots=None, needles=False):
    def fn(p, n, u, v):
        out = mix(light, mid, smooth(.05, .5, u))
        if needles:
            st = .5 + .5 * np.sin(TAU * (24 * v + 3 * tn(u, v, 3.0, seed + 5)))
            out = mix(out, light * 1.25, smooth(.75, 1, st) * .6)
            out = mix(out, dark * .8, smooth(.3, 0, st) * .6)
        out = mix(out, dark, smooth(.45, 1.0, u))
        sp = smooth(.56, .62, tn(u, v, 9.0, seed))
        out = mix(out, light * 1.08, sp * .5 * (1 - u))
        out = mix(out, dark * .85, smooth(.6, .66, tn(u, v, 7.0, seed + 1)) * .5)
        if spots is not None:
            out = mix(out, spots, smooth(.72, .76, tn(u, v, 14.0, seed + 2, 2)))
        return np.clip(out, 0, 1)
    return fn


def rock_paint(base, light, dark, seed, moss=0.0, wet=False, cave=False):
    def fn(p, n, u, v):
        k = tn(u, v, 3.0, seed)
        out = mix(base, dark, smooth(.35, .75, k))
        out = mix(out, light, smooth(.55, .85, tn(u, v, 6.0, seed + 1)) * .45)
        crack = smooth(.025, .0, np.abs(tn(u, v, 4.0, seed + 2, 2) - .5))
        out = mix(out, dark * .6, crack * .7)
        if cave:
            strata = .5 + .5 * np.sin(TAU * (9 * u + .8 * tn(u, v, 2.0, seed + 3)))
            out = mix(out, dark * .8, smooth(.85, 1, strata) * .5)
            out = mix(out, light, smooth(.0, .15, strata) * .25)
            glint = smooth(.9, .91, tn(u, v, 16.0, seed + 4, 1)) * smooth(.55, .7, tn(u, v, 3.0, seed + 11))
            out = mix(out, hexc("9EEEF8"), glint * .85)
        else:
            out = mix(out, light * 1.05, smooth(.4, .0, u) * .35)
        if moss:
            m = smooth(.42, .22, u + .45 * (tn(u, v, 3.0, seed + 5) - .5)) * moss
            m = m * smooth(.3, .5, tn(u, v, 6.0, seed + 10))
            m = np.maximum(m, smooth(.68, .74, tn(u, v, 3.0, seed + 6)) * .5)
            out = mix(out, hexc("557A30"), m)
            out = mix(out, hexc("7FA544"), m * smooth(.5, .8, tn(u, v, 10.0, seed + 7)) * .6)
        if wet:
            w = smooth(.55, .75, u + .15 * (tn(u, v, 3.0, seed + 8) - .5))
            out = mix(out, out * .62 + hexc("1E3A3C") * .1, w)
            out = mix(out, hexc("4E6E3E"), smooth(.012, 0, np.abs(u - .6 - .1 * (tn(u, v, 3.0, seed + 9) - .5))) * .7)
        return np.clip(out, 0, 1)
    return fn


def paint_cave_floor(p, n, u, v):
    uu = (u + .1 * (tn(u, v, 3.0, 204) - .5)) % 1
    vv = (v + .1 * (tn(u, v, 3.0, 205) - .5)) % 1
    edge, rnd = blocks(uu, vv, 3, 2, .02, 201)
    edge = edge * smooth(.3, .55, tn(u, v, 4.0, 206) + .2)
    out = mix(hexc("8A8176"), hexc("6A635A"), rnd * .5 + .5 * tn(u, v, 4.0, 202))
    out = mix(out, hexc("A39A8E"), smooth(.6, .85, tn(u, v, 8.0, 203)) * .35)
    out = mix(out, hexc("5E6E48"), smooth(.7, .78, tn(u, v, 3.0, 207)) * .4)
    return mix(out, hexc("3F3A34"), edge * .75)


def paint_kerb(p, n, u, v):
    d = np.minimum(np.minimum(u, 1 - u) * 2, np.minimum(v, 1 - v))
    out = mix(hexc("CFC8B8"), hexc("ABA496"), smooth(.3, .8, tn(u, v, 4.0, 211)))
    out = mix(out, hexc("E2DCCF"), smooth(.12, .04, d) * .5)
    return mix(out, hexc("7E776A"), smooth(.03, .0, d))


def paint_capstone(p, n, u, v):
    out = mix(hexc("DCD3C1"), hexc("BDB39F"), smooth(.3, .8, tn(u, v, 4.0, 221)))
    out = mix(out, hexc("7E9A4E"), smooth(.68, .74, tn(u, v, 3.0, 222)) * .6)
    return mix(out, hexc("8C8371"), smooth(.03, 0, np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))))


def paint_rough_wall(p, n, u, v):
    edge, rnd = blocks(u, v, 4, 3, .018, 231)
    base = mix(hexc("C7BCA8"), hexc("9D9382"), rnd * .7 + .3 * tn(u, v, 5.0, 232))
    base = mix(base, hexc("DDD3C1"), smooth(.6, .85, tn(u, v, 8.0, 233)) * .35)
    moss = smooth(.62, .7, tn(u, v, 3.0, 234))
    base = mix(base, hexc("6E8C40"), moss * .75)
    return mix(base, hexc("5A5247"), edge * .85)


def paint_post(p, n, u, v):
    g = np.sin((v * 7 + tn(u, v, 2.0, 241) * 2.5) * math.pi)
    out = mix(hexc("8A6440"), hexc("6A4A2E"), smooth(-.3, .8, g))
    return mix(out, hexc("A47C52"), smooth(.6, .9, tn(u, v, 6.0, 242)) * .4)


def paint_rail(p, n, u, v):
    g = np.sin((v * 3 + tn(u, v, 2.0, 243) * 2) * math.pi)
    return mix(hexc("9A7048"), hexc("7A5534"), smooth(-.3, .8, g))


def paint_picket(p, n, u, v):
    out = mix(hexc("F2EBDD"), hexc("D9CFBB"), smooth(.3, .8, tn(u, v, 4.0, 251)))
    return mix(out, hexc("A89C86"), smooth(.62, .7, tn(u, v, 6.0, 252)) * .5)


def paint_slat(p, n, u, v):
    g = np.sin((v * 2 + tn(u, v, 2.0, 255) * 2) * math.pi)
    out = mix(hexc("B07E4C"), hexc("8E6038"), smooth(-.3, .8, g))
    return mix(out, hexc("5E3E22"), smooth(.06, .0, np.minimum(v, 1 - v)))


def paint_crate(p, n, u, v):
    d = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    frame = (d < .11) | (np.abs(u - v) < .07)
    rows = np.floor(v * 4)
    fv = (v * 4) % 1
    rnd = kit._hash(np.c_[rows, np.zeros_like(rows), np.zeros_like(rows)].astype(np.int64), 261)
    out = mix(hexc("B88A55"), hexc("9C7244"), rnd)
    out = mix(out, hexc("6A4A2C"), smooth(.06, .0, np.minimum(fv, 1 - fv)))
    fr = mix(hexc("7E5634"), hexc("6A462A"), tn(u, v, 4.0, 262))
    out = np.where(frame[:, None], fr, out)
    edge = smooth(.012, 0, np.abs(d - .11)) * (d > .05)
    out = mix(out, hexc("3E2A18"), edge * .7)
    nail = (np.hypot(((u * 1) % 1) - .055, ((v * 1) % 1) - .055) < .02) | (np.hypot(u - .945, v - .945) < .02) | (np.hypot(u - .945, v - .055) < .02) | (np.hypot(u - .055, v - .945) < .02)
    return np.where(nail[:, None], hexc("4A4A4E"), out)


def paint_barrel(p, n, u, v):
    k = 12
    fv = (v * k) % 1
    st = np.floor(v * k)
    rnd = kit._hash(np.c_[st, np.ones_like(st), np.zeros_like(st)].astype(np.int64), 271)
    out = mix(hexc("A8743E"), hexc("8A5C30"), rnd * .8)
    out = mix(out, hexc("C08A50"), smooth(.4, .5, np.abs(u - .5)) * 0 + smooth(.35, .0, np.abs(u - .5)) * .25)
    out = mix(out, hexc("4E321C"), smooth(.07, .0, np.minimum(fv, 1 - fv)))
    return mix(out, hexc("6E4A2A"), smooth(.6, .9, tn(u, v, 6.0, 272)) * .3)


def paint_lid(p, n, u, v):
    k = 5
    fu = (u * k) % 1
    out = mix(hexc("B07C46"), hexc("946436"), kit._hash(np.c_[np.floor(u * k), np.zeros_like(u), np.zeros_like(u)].astype(np.int64), 281))
    return mix(out, hexc("4E321C"), smooth(.08, 0, np.minimum(fu, 1 - fu)))


def paint_iron(p, n, u, v):
    out = mix(hexc("3A3E45"), hexc("2A2D33"), smooth(.3, .8, tn(u, v, 4.0, 291)))
    return mix(out, hexc("6A707A"), smooth(.62, .8, tn(u, v, 7.0, 292)) * .5)


def paint_glass(p, n, u, v):
    r = np.hypot((u - .5) * 1.3, v - .55)
    out = mix(hexc("FFF6CC"), hexc("FFC864"), smooth(.05, .55, r))
    bars = smooth(.03, .0, np.abs(((u * 1) % 1) - .5) - .0) * 0
    return mix(out, hexc("E09A3A"), smooth(.5, .7, r) * .6 + bars)


def paint_stone_lamp(p, n, u, v):
    out = mix(hexc("E6DECD"), hexc("C9BFAA"), smooth(.3, .8, tn(u, v, 4.0, 301)))
    d = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    return mix(out, hexc("948A76"), smooth(.04, 0, d))


def paint_awning(p, n, u, v):
    s = np.floor(u * 9) % 2
    out = np.where(s[:, None] > .5, hexc("C8443A"), hexc("F4EAD6"))
    out = mix(out, out * .82, smooth(.3, .9, v) * .4)
    return mix(out, out * .9, smooth(.4, .7, tn(u, v, 6.0, 311)) * .3)


def paint_laundry(p, n, u, v):
    q = (u >= .5).astype(int) + 2 * (v >= .5).astype(int)
    lu, lv = (u * 2) % 1, (v * 2) % 1
    cols = [hexc("F6F3EB"), hexc("7FA6CC"), hexc("EADBB6"), hexc("E7A6AA")]
    out = np.array(cols)[q]
    fold = .5 + .5 * np.sin(lu * TAU * 3 + tn(u, v, 3.0, 321) * 3)
    out = mix(out, out * .82, fold * .35)
    stripe = (q == 2) & (np.floor(lv * 8) % 2 == 0)
    out = np.where(stripe[:, None], mix(out, hexc("A0784A"), .45), out)
    check = (q == 3) & ((np.floor(lu * 6) + np.floor(lv * 6)) % 2 == 0)
    out = np.where(check[:, None], mix(out, hexc("FFFFFF"), .4), out)
    hem = smooth(.05, .0, np.minimum(np.minimum(lu, 1 - lu), np.minimum(lv, 1 - lv)))
    return mix(out, out * .7, hem)


def paint_rope(p, n, u, v):
    return mix(hexc("D7C59C"), hexc("A8946A"), smooth(.3, .7, .5 + .5 * np.sin(TAU * (u * 8 + v * 2))))


def paint_produce(p, n, u, v):
    out = mix(hexc("8A6034"), hexc("6E4A28"), smooth(.3, .7, tn(u, v, 3.0, 331)))
    cells = [("D93A2E", .14, .3), ("F2A02E", .38, .4), ("8CC14A", .62, .32), ("E2C64A", .86, .42), ("B23A6A", .26, .74), ("E66A2E", .5, .7),
             ("6FAE3E", .76, .72)]
    for c, x, y in cells:
        for k in range(6):
            ox, oy = (k % 3 - 1) * .075, (k // 3 - .5) * .14
            r = np.hypot((u - x - ox) * 2, v - y - oy)
            ball = smooth(.075, .06, r)
            col = mix(hexc(c), hexc("FFFFFF"), smooth(.05, .0, np.hypot((u - x - ox + .012) * 2, v - y - oy + .025)) * .5)
            out = mix(out, col, ball)
    return out


OPAQUE = [("bark_oak", 256, 128, bark(hexc("8C6B4E"), hexc("B08E68"), hexc("3E2C1E"), .7, 10, 401)),
          ("bark_pine", 256, 128, bark(hexc("9C603C"), hexc("B87A4E"), hexc("3A2216"), .25, 0, 402, plates=True)),
          ("bark_twist", 256, 128, bark(hexc("7D6A57"), hexc("A08C74"), hexc("3A3128"), 1.0, 6, 403, diag=2)),
          ("bark_willow", 256, 128, bark(hexc("8A8270"), hexc("A9A08A"), hexc("3F3B33"), .5, 14, 404)),
          ("core_oak", 64, 64, core(hexc("4E8A38"), hexc("33692E"), hexc("1E4222"), 411)),
          ("core_pine", 64, 64, core(hexc("2F6A4A"), hexc("1E4A38"), hexc("102C24"), 412, needles=True)),
          ("core_twist", 64, 64, core(hexc("D8822E"), hexc("A85020"), hexc("62301A"), 413)),
          ("core_willow", 64, 64, core(hexc("7EAA48"), hexc("557F34"), hexc("2E5524"), 414)),
          ("core_bush", 64, 64, core(hexc("3E7A34"), hexc("2A5A2A"), hexc("173A1A"), 415)),
          ("core_bloom", 64, 64, core(hexc("44803A"), hexc("2E602E"), hexc("1A3E1E"), 416, spots=hexc("E895B4"))),
          ("rock", 192, 192, rock_paint(hexc("ADA89D"), hexc("D2CDC1"), hexc("6F6A62"), 421, moss=.35)),
          ("rock_moss", 192, 192, rock_paint(hexc("A29E92"), hexc("C9C4B8"), hexc("66625A"), 422, moss=.85)),
          ("rock_shore", 192, 192, rock_paint(hexc("A7A49A"), hexc("CFCBBF"), hexc("67645C"), 423, wet=True)),
          ("rock_cave", 192, 192, rock_paint(hexc("8E867B"), hexc("A69E92"), hexc("6A635A"), 424, cave=True)),
          ("cave_floor", 128, 128, paint_cave_floor), ("kerb", 128, 64, paint_kerb), ("capstone", 128, 64, paint_capstone),
          ("rough_wall", 128, 128, paint_rough_wall), ("post", 64, 128, paint_post), ("rail", 128, 32, paint_rail), ("picket", 32, 96, paint_picket),
          ("slat", 128, 32, paint_slat), ("planks", 128, 128, bld.paint_planks), ("crate", 128, 128, paint_crate), ("barrel", 128, 128, paint_barrel),
          ("lid", 64, 64, paint_lid), ("iron", 32, 32, paint_iron), ("glass", 64, 64, paint_glass), ("stone_lamp", 64, 64, paint_stone_lamp),
          ("flowers", 128, 48, bld.paint_flowers), ("awning", 128, 64, paint_awning), ("laundry", 128, 128, paint_laundry), ("rope", 32, 16, paint_rope),
          ("produce", 192, 96, paint_produce), ("crystal", 64, 96, bld.paint_crystal)]


def make_opaque():
    atlas = Atlas(1024)
    for name, w, h, fn in OPAQUE:
        fn.flat = True
        atlas.chart(name, w, h, fn)
    atlas.pack()
    pic = atlas.paint([])
    WORK.mkdir(parents=True, exist_ok=True)
    paths = {}
    for s in (1024, 512):
        path = WORK / f"floor085_env_{s}.jpg"
        kit.jpeg_bytes(pic, path, s, 92)
        paths[s] = path
    return atlas, paths


# =====================================================================
# the card picture (drawn shape by shape, with see-through)
# =====================================================================

class Canvas:
    def __init__(self, w, h, wrap=False, bg=(0, 0, 0), alpha=0.0):
        self.w, self.h, self.wrap = w, h, wrap
        self.rgb = np.zeros((h, w, 3))
        self.rgb[:] = bg
        self.a = np.full((h, w), float(alpha))

    def put(self, x0, y0, x1, y1, cover, colour):
        ix0, iy0, ix1, iy1 = int(math.floor(x0)), int(math.floor(y0)), int(math.ceil(x1)) + 1, int(math.ceil(y1)) + 1
        if not self.wrap:
            ix0, iy0, ix1, iy1 = max(ix0, 0), max(iy0, 0), min(ix1, self.w), min(iy1, self.h)
        if ix1 <= ix0 or iy1 <= iy0:
            return
        xs, ys = np.arange(ix0, ix1), np.arange(iy0, iy1)
        X, Y = np.meshgrid(xs + .5, ys + .5)
        cov = np.clip(cover(X, Y), 0, 1)
        if not cov.any():
            return
        col = colour(X, Y) if callable(colour) else np.broadcast_to(np.asarray(colour, float), X.shape + (3,))
        rows, cols = (ys % self.h, xs % self.w) if self.wrap else (ys, xs)
        ix = np.ix_(rows, cols)
        r, a = self.rgb[ix], self.a[ix]
        self.rgb[ix] = r + (col - r) * cov[..., None]
        self.a[ix] = a + (1 - a) * cov

    def bleed(self):
        """Colour under the see-through parts: the mean of what is drawn, so the edges do not darken when the picture is made small."""
        k = self.a > .5
        if k.any():
            m = self.rgb[k].mean(0)
            self.rgb[~k] = m * .9
        return self


def leaf_cover(cx, cy, L, W, ang, tip=.2):
    c, s = math.cos(ang), math.sin(ang)
    def cov(X, Y):
        dx, dy = X - cx, Y - cy
        t = (dx * c + dy * s) / (L / 2)
        q = (-dx * s + dy * c) / (W / 2)
        prof = np.clip(1 - t * t, 0, None) ** .65 * (1 - tip * t)
        return np.clip((prof - np.abs(q)) * W / 2 + .5, 0, 1) * (np.abs(t) <= 1)
    return cov


def leaf(cv, cx, cy, L, W, ang, col, line, tip=.2):
    pad = L / 2 + 2
    cv.put(cx - pad, cy - pad, cx + pad, cy + pad, leaf_cover(cx, cy, L * 1.12 + 1.5, W * 1.25 + 1.5, ang, tip), line)
    cv.put(cx - pad, cy - pad, cx + pad, cy + pad, leaf_cover(cx, cy, L, W, ang, tip), col)


def disc(cv, cx, cy, r, col):
    cv.put(cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1, lambda X, Y: r - np.hypot(X - cx, Y - cy) + .5, col)


def line(cv, pts, col, soft=1.0):
    """pts: rows of (x, y, half width)."""
    p = np.asarray(pts, float)
    lo, hi = p[:, :2].min(0) - p[:, 2].max() - 2, p[:, :2].max(0) + p[:, 2].max() + 2
    cv.put(lo[0], lo[1], hi[0], hi[1], lambda X, Y: stroke(X, Y, [tuple(q) for q in p], soft), col)


def bezier(a, b, c, n=8):
    t = np.linspace(0, 1, n)[:, None]
    a, b, c = (np.asarray(x, float) for x in (a, b, c))
    return (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c


def blade(cv, base, tip, bend, w0, col_base, col_tip, n=7):
    base, tip = np.asarray(base, float), np.asarray(tip, float)
    mid = (base + tip) / 2 + np.asarray(bend, float)
    pts = bezier(base, mid, tip, n)
    widths = np.linspace(w0, .35, n)
    H = max(abs(base[1] - tip[1]), 1)
    colour = lambda X, Y: mix(col_base, col_tip, np.clip((base[1] - Y) / H, 0, 1))  # noqa: E731
    line(cv, np.c_[pts, widths], colour)


TONES = {
    "oak": [hexc("23482A"), hexc("3D7A34"), hexc("63A23E"), hexc("98CB55"), hexc("C9E37E")],
    "twist": [hexc("6A2C18"), hexc("B4521F"), hexc("E0822C"), hexc("F4AE3E"), hexc("FFD878")],
    "willow": [hexc("2E5524"), hexc("5E9A3A"), hexc("86B84A"), hexc("B5D86A"), hexc("DDEFA0")],
    "bush": [hexc("1A3A1C"), hexc("2F6230"), hexc("4A8A3A"), hexc("74B04A"), hexc("A6D26A")],
}


def draw_leaves(w, h, seed, tones, n=170, size=(15, 24), slim=.42, blob=.44, bloom=None):
    cv = Canvas(w, h)
    rng = np.random.default_rng(seed)
    k = w / 256
    pts = []
    while len(pts) < n:
        x, y = rng.random(2)
        a = math.atan2(y - .5, x - .5)
        if math.hypot(x - .5, y - .5) < blob * (1 + .14 * math.sin(5 * a + seed) + .06 * math.sin(11 * a)):
            light = .55 - (y - .5) * 1.3 - (x - .5) * .4 + rng.normal() * .18
            pts.append((light, x, y))
    pts.sort()
    for light, x, y in pts:
        L = rng.uniform(*size) * k
        ang = math.atan2(y - .5, x - .5) + rng.normal() * .9
        ti = int(np.clip(round(1 + light * 2.3 + (light > .95)), 1, 4))
        col = mix(tones[ti], tones[ti - 1], rng.uniform(0, .35))
        leaf(cv, x * w, y * h, L, L * slim, ang, col, tones[0] * .9 + tones[ti] * .1)
        if L > 14 * k:
            c, s = math.cos(ang), math.sin(ang)
            line(cv, [(x * w - c * L * .35, y * h - s * L * .35, .5 * k), (x * w + c * L * .3, y * h + s * L * .3, .3 * k)], col * .78)
    if bloom is not None:
        petal, centre, m = bloom
        for _ in range(m):
            while True:
                x, y = rng.random(2)
                if math.hypot(x - .5, y - .5) < blob * .92:
                    break
            r = rng.uniform(4, 6.5) * k
            for j in range(5):
                a = j * TAU / 5 + rng.uniform(0, 1)
                disc(cv, x * w + math.cos(a) * r * .55, y * h + math.sin(a) * r * .55, r * .52 + .8, petal * .75)
            for j in range(5):
                a = j * TAU / 5
                disc(cv, x * w + math.cos(a) * r * .55, y * h + math.sin(a) * r * .55, r * .48, mix(petal, hexc("FFFFFF"), .25 * (j % 2)))
            disc(cv, x * w, y * h, r * .28, centre)
    return cv.bleed()


def draw_pine(w, h, seed):
    """A fir spray: a drooping branch from the left edge, side twigs and many needles, dark under and light on top."""
    cv = Canvas(w, h)
    rng = np.random.default_rng(seed)
    tones = [hexc("0E2620"), hexc("1A4434"), hexc("28624A"), hexc("3F8458"), hexc("6FB070")]
    main = bezier((2, h * .45), (w * .5, h * .36), (w - 6, h * .55), 14)
    branches = [main]
    for t in np.linspace(.08, .86, 9):
        i = int(t * (len(main) - 1))
        p = main[i]
        for s_ in (-1, 1):
            end = p + np.array([w * (.2 - .1 * t), s_ * h * (.36 - .22 * t)])
            branches.append(bezier(p, (p + end) / 2 + [0, h * .04], end, 6))
    for layer in range(4):
        for br in branches:
            for i in range(len(br) - 1):
                p = br[i]
                d = unit(np.r_[br[i + 1] - br[i], 0])[:2]
                for _ in range(7):
                    q = p + (br[i + 1] - p) * rng.random()
                    sd = rng.choice([-1, 1])
                    a = math.atan2(d[1], d[0]) + sd * rng.uniform(.45, 1.0)
                    L = rng.uniform(10, 17) * w / 256 * (1 - .15 * layer)
                    tip = q + np.array([math.cos(a), math.sin(a)]) * L
                    up = (tip[1] < q[1])
                    ti = min(4, layer + (1 if up else 0))
                    col = mix(tones[ti], tones[max(0, ti - 1)], rng.uniform(0, .4))
                    line(cv, [(q[0], q[1], 1.5), (tip[0], tip[1], .45)], col)
    for br in branches:
        line(cv, np.c_[br, np.linspace(2.4, .6, len(br))], hexc("3E2A1E"))
    return cv.bleed()


def draw_willow(w, h, seed, n=7):
    cv = Canvas(w, h)
    rng = np.random.default_rng(seed)
    tones = [hexc("2E5524"), hexc("5E9A3A"), hexc("8DBF4A"), hexc("C4E07A")]
    for s in range(n):
        x0 = w * (.08 + .84 * s / (n - 1)) + rng.uniform(-6, 6)
        drift = rng.uniform(-12, 12)
        pts = bezier((x0, 0), (x0 + drift, h * .5), (x0 + drift * .6, h * rng.uniform(.82, .99)), 14)
        line(cv, np.c_[pts, np.full(len(pts), .8)], hexc("6E5A34"))
        for i in range(1, len(pts)):
            p = pts[i]
            for side in (-1, 1):
                a = math.pi / 2 + side * rng.uniform(.35, .7)
                L = rng.uniform(13, 19) * (1 - .3 * i / len(pts)) * w / 128
                c = p + np.array([math.cos(a), math.sin(a)]) * L * .45
                ti = rng.integers(1, 4)
                leaf(cv, c[0], c[1], L, L * .28, a, tones[ti], tones[0])
    return cv.bleed()


def draw_grass(w, h, seed, n=110, tall=(.35, .95), cols=(hexc("356B28"), hexc("9CD25A")), flowers=None, stems=None):
    cv = Canvas(w, h)
    rng = np.random.default_rng(seed)
    for _ in range(n):
        x = rng.uniform(.08, .92) * w
        H = rng.uniform(*tall) * h
        lean = rng.normal() * .25 * H
        tip = (x + lean, h - H)
        cb = mix(cols[0], cols[0] * .8, rng.random())
        ct = mix(cols[1], cols[1] * .78, rng.random() * .6)
        blade(cv, (x, h + 1), tip, (lean * .4 + rng.normal() * 4, H * .1), rng.uniform(1.6, 3.0) * w / 256, cb, ct)
    if flowers:
        petal, centre, m, r_ = flowers
        for _ in range(m):
            x = rng.uniform(.12, .88) * w
            y = rng.uniform(.12, .55) * h
            line(cv, [(x + rng.normal() * 3, h, 1.2), (x, y, .8)], hexc("3E7A2E"))
            r = rng.uniform(*r_) * w / 256
            for j in range(5):
                a = j * TAU / 5 + rng.uniform(0, 1)
                disc(cv, x + math.cos(a) * r * .55, y + math.sin(a) * r * .55, r * .55 + .7, petal * .7)
            for j in range(5):
                a = j * TAU / 5
                disc(cv, x + math.cos(a) * r * .55, y + math.sin(a) * r * .55, r * .5, mix(petal, hexc("FFFFFF"), .3 * (j % 2)))
            disc(cv, x, y, r * .3, centre)
    return cv.bleed()


def draw_reeds(w, h, seed):
    cv = draw_grass(w, h, seed, n=60, tall=(.45, .98), cols=(hexc("3A6A2C"), hexc("A6C860")))
    rng = np.random.default_rng(seed + 1)
    for _ in range(5):
        x = rng.uniform(.2, .8) * w
        y = rng.uniform(.06, .25) * h
        line(cv, [(x + rng.normal() * 4, h, 1.3), (x, y, .9)], hexc("5E7A34"))
        line(cv, [(x, y + 6, 3.2), (x, y + 26, 3.2)], hexc("6A3E1E"))
        line(cv, [(x - 1, y + 9, 1.2), (x - 1, y + 20, 1.0)], hexc("8E5A30"))
    return cv.bleed()


def bell(cv, cx, cy, s, ang, col_a, col_b):
    """A hanging bell flower; s its length in pixels."""
    c, sn = math.cos(ang), math.sin(ang)
    outline = [(-.18, 0), (.18, 0), (.32, .55), (.52, .95), (.3, .86), (.14, 1.0), (0, .9), (-.14, 1.0), (-.3, .86), (-.52, .95), (-.32, .55)]
    pts = [(cx + (x * c - y * sn) * s, cy + (x * sn + y * c) * s) for x, y in outline]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    colour = lambda X, Y: mix(col_a, col_b, np.clip(((X - cx) * -sn + (Y - cy) * c) / s, 0, 1))  # noqa: E731
    cv.put(min(xs) - 2, min(ys) - 2, max(xs) + 2, max(ys) + 2, lambda X, Y: area(X, Y, pts, 1.0), colour)
    m = (cx - sn * s * .95, cy + c * s * .95)
    disc(cv, m[0], m[1], s * .12, hexc("FFFFFF"))


def draw_bells(w, h, seed):
    cv = Canvas(w, h)
    rng = np.random.default_rng(seed)
    cv2 = draw_grass(w, h, seed, n=26, tall=(.25, .55), cols=(hexc("1F4A2A"), hexc("4E8F4A")))
    cv.rgb, cv.a = cv2.rgb.copy(), cv2.a.copy()
    for s, (x0, col_a, col_b) in enumerate([(.3, hexc("6FF0FF"), hexc("D8FFFF")), (.68, hexc("A07CFF"), hexc("EBD8FF"))]):
        base = np.array([x0 * w, h])
        top = np.array([x0 * w + (12 if s else -10), h * .12])
        end = top + np.array([28 if s else -26, 22])
        stem = np.r_[bezier(base, base + [0, -h * .5], top, 8), bezier(top, top + (end - top) * .5 + [0, -10], end, 6)[1:]]
        line(cv, np.c_[stem, np.linspace(1.6, .8, len(stem))], hexc("4E8A3E"))
        for k in range(3):
            q = stem[len(stem) - 1 - k * 3]
            line(cv, [(q[0], q[1], .8), (q[0] + 1, q[1] + 7, .6)], hexc("4E8A3E"))
            bell(cv, q[0] + 1, q[1] + 6, rng.uniform(17, 23) * w / 128, rng.uniform(-.25, .25), col_a, col_b)
    return cv.bleed()


def draw_fern(w, h, seed):
    cv = Canvas(w, h)
    rng = np.random.default_rng(seed)
    tones = [hexc("1F4520"), hexc("3E7F3A"), hexc("6BAF4A"), hexc("9ACF66")]
    for f in range(5):
        a = math.radians(-160 + f * 35 + rng.uniform(-8, 8))
        base = np.array([w / 2, h])
        L = rng.uniform(.75, .95) * min(w / 2, h * 1.3)
        tip = base + np.array([math.cos(a), math.sin(a)]) * L
        tip[1] = max(tip[1], h * .06)
        mid = (base + tip) / 2 + np.array([0, -h * .25])
        pts = bezier(base, mid, tip, 16)
        for i in range(1, len(pts) - 1):
            d = unit(np.r_[pts[i + 1] - pts[i - 1], 0])[:2]
            sz = (1 - i / len(pts)) * 22 * w / 256 + 4
            for side in (-1, 1):
                ang = math.atan2(d[1], d[0]) + side * 1.15
                c = pts[i] + np.array([math.cos(ang), math.sin(ang)]) * sz * .5
                ti = 1 + (i + f) % 3
                leaf(cv, c[0], c[1], sz, sz * .32, ang, tones[min(3, ti)], tones[0], tip=.05)
        line(cv, np.c_[pts, np.linspace(1.4, .5, len(pts))], hexc("4E7A30"))
    return cv.bleed()


CARDS = [("leaf_oak", 200, 200, lambda w, h: draw_leaves(w, h, 501, TONES["oak"], 300, blob=.46)),
         ("leaf_twist", 200, 200, lambda w, h: draw_leaves(w, h, 502, TONES["twist"], 290, size=(14, 22), blob=.46)),
         ("leaf_willow", 200, 200, lambda w, h: draw_leaves(w, h, 514, TONES["willow"], 340, size=(15, 24), slim=.26, blob=.46)),
         ("leaf_bush", 200, 200, lambda w, h: draw_leaves(w, h, 503, TONES["bush"], 260, size=(10, 16), slim=.6)),
         ("leaf_bloom", 200, 200, lambda w, h: draw_leaves(w, h, 504, TONES["bush"], 220, size=(11, 17), slim=.55, bloom=(hexc("F4A6C0"), hexc("F7D04A"), 26))),
         ("pine", 256, 192, lambda w, h: draw_pine(w, h, 505)),
         ("willow", 128, 256, lambda w, h: draw_willow(w, h, 506)),
         ("grass", 256, 128, lambda w, h: draw_grass(w, h, 507)),
         ("reeds", 128, 256, lambda w, h: draw_reeds(w, h, 508)),
         ("flowers_red", 256, 128, lambda w, h: draw_grass(w, h, 509, n=55, tall=(.3, .75), flowers=(hexc("D9302F"), hexc("7A1A14"), 10, (9, 12)))),
         ("flowers_yellow", 256, 128, lambda w, h: draw_grass(w, h, 510, n=55, tall=(.3, .75), flowers=(hexc("F5C531"), hexc("B0601C"), 10, (8, 11)))),
         ("flowers_white", 256, 128, lambda w, h: draw_grass(w, h, 511, n=60, tall=(.3, .75), flowers=(hexc("F7F5EE"), hexc("F2C232"), 14, (6, 8)))),
         ("bellflower", 128, 192, lambda w, h: draw_bells(w, h, 512)),
         ("fern", 256, 128, lambda w, h: draw_fern(w, h, 513)),
         ("bb_tree_oak", 192, 256, None), ("bb_tree_twist", 192, 256, None), ("bb_tree_willow", 192, 256, None), ("bb_tree_pine", 128, 256, None)]


class CardAtlas(Atlas):
    def paint_rgba(self):
        img = np.zeros((self.size, self.size, 4))
        img[..., :3] = hexc("3D6E30")
        for name, c in self.charts.items():
            if c["paint"] is None:
                continue
            cv = c["paint"](c["w"], c["h"])
            self.put(img, name, np.concatenate([cv.rgb, cv.a[..., None]], 2))
        return img

    def put(self, img, name, rgba):
        c = self.charts[name]
        img[c["y"]:c["y"] + c["h"], c["x"]:c["x"] + c["w"]] = rgba


def make_cards():
    atlas = CardAtlas(1024)
    for name, w, h, fn in CARDS:
        atlas.chart(name, w, h, fn)
    atlas.pack()
    return atlas, atlas.paint_rgba()


def save_png(img, path, size):
    h = img.shape[0]
    pic = bpy.data.images.new("cards", h, h, alpha=True)
    pic.alpha_mode = "STRAIGHT"
    pic.pixels.foreach_set(np.clip(img[::-1], 0, 1).astype(np.float32).ravel())
    if size != h:
        pic.scale(size, size)
    pic.file_format = "PNG"
    pic.filepath_raw = str(path)
    bpy.context.scene.render.image_settings.color_mode = "RGBA"
    bpy.context.scene.render.image_settings.compression = 100
    pic.save()
    bpy.data.images.remove(pic)


# =====================================================================
# ground pictures (seamless, 1024)
# =====================================================================

def gn(u, v, freq, seed=0, octaves=3):
    """Seamless noise without the stretch of the torus: plain noise blended with its copies one tile over."""
    f = freq * 2.5
    out = 0
    for du in (0, 1):
        for dv in (0, 1):
            w = (1 - u if du == 0 else u) * (1 - v if dv == 0 else v)
            out = out + w * kit.fbm(np.c_[(u - du) * f, (v - dv) * f, np.full(len(u), seed * 3.1)], 1.0, seed, octaves)
    return .5 + (out - .5) * 1.6


def ground_grid(n):
    v, u = np.mgrid[0:n, 0:n]
    return (u.ravel() + .5) / n, (v.ravel() + .5) / n


def voronoi(u, v, pts):
    """Nearest and second distance to points on a repeating square, and the index of the nearest."""
    d1, d2, idx = np.full(u.shape, 9.0), np.full(u.shape, 9.0), np.zeros(u.shape, int)
    for i, (px, py) in enumerate(pts):
        dx = np.abs(u - px)
        dy = np.abs(v - py)
        dx, dy = np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy)
        d = np.hypot(dx, dy)
        closer = d < d1
        d2 = np.where(closer, d1, np.minimum(d2, d))
        idx = np.where(closer, i, idx)
        d1 = np.where(closer, d, d1)
    return d1, d2, idx


def ground_grass(n):
    u, v = ground_grid(n)
    out = mix(hexc("5A9A38"), hexc("7DB84A"), smooth(.3, .75, gn(u, v, 4.0, 601)))
    out = mix(out, hexc("487F2E"), smooth(.6, .75, gn(u, v, 2.0, 602)) * .6)
    out = mix(out, hexc("9CCB58"), smooth(.62, .78, gn(u, v, 7.0, 603)) * .4)
    cv = Canvas(n, n, wrap=True)
    cv.rgb = out.reshape(n, n, 3)
    rng = np.random.default_rng(604)
    k = n / 1024
    for _ in range(int(2600 * k * k)):
        x, y = rng.uniform(0, n, 2)
        L = rng.uniform(10, 22) * k
        a = -math.pi / 2 + rng.normal() * .5
        tip = (x + math.cos(a) * L, y + math.sin(a) * L)
        col = [hexc("3E7A2A"), hexc("67A63E"), hexc("98CF58"), hexc("B6DE72")][rng.integers(0, 4)]
        line(cv, [(x, y, 1.6 * k + .4), (tip[0], tip[1], .4)], col)
    for _ in range(int(160 * k * k)):
        x, y = rng.uniform(0, n, 2)
        col = [hexc("FFFFFF"), hexc("F5D44A"), hexc("F2A6C0")][rng.integers(0, 3)]
        for j in range(5):
            a = j * TAU / 5
            disc(cv, x + math.cos(a) * 2.2 * k, y + math.sin(a) * 2.2 * k, 1.8 * k + .3, col)
        disc(cv, x, y, 1.2 * k + .2, hexc("E8A030"))
    return cv.rgb


def ground_flagstone(n):
    u, v = ground_grid(n)
    rng = np.random.default_rng(611)
    g = 7
    pts = [((i + .5 + rng.uniform(-.32, .32)) / g, (j + .5 + rng.uniform(-.32, .32)) / g) for i in range(g) for j in range(g)]
    d1, d2, idx = voronoi(u, v, pts)
    pal = np.array([hexc("D2C6B0"), hexc("C2B7A2"), hexc("DBD1BE"), hexc("B9AF9F"), hexc("CDBFA6")])
    out = pal[idx % len(pal)]
    out = mix(out, out * .86, smooth(.3, .8, gn(u, v, 6.0, 612)) * .6)
    out = mix(out, out * 1.06, smooth(.6, .85, gn(u, v, 12.0, 613)) * .5)
    gap = d2 - d1
    out = mix(out, out * 1.08, smooth(.03, .012, gap) * .5)
    grout = smooth(.012, .006, gap)
    gcol = mix(hexc("7E7466"), hexc("6E8C44"), smooth(.55, .7, gn(u, v, 4.0, 614)))
    out = mix(out, gcol, grout)
    return np.clip(out, 0, 1).reshape(n, n, 3)


def ground_dirt(n):
    u, v = ground_grid(n)
    out = mix(hexc("A2805C"), hexc("846548"), smooth(.3, .75, gn(u, v, 4.0, 621)))
    out = mix(out, hexc("B8966C"), smooth(.6, .8, gn(u, v, 9.0, 622)) * .5)
    out = mix(out, hexc("6E533A"), smooth(.62, .75, gn(u, v, 2.0, 623)) * .4)
    cv = Canvas(n, n, wrap=True)
    cv.rgb = out.reshape(n, n, 3)
    rng = np.random.default_rng(624)
    k = n / 1024
    for _ in range(int(520 * k * k)):
        x, y = rng.uniform(0, n, 2)
        r = rng.uniform(2.5, 7) * k
        col = [hexc("8E857A"), hexc("A69D90"), hexc("7A6A58"), hexc("B5AB9C")][rng.integers(0, 4)]
        disc(cv, x + .8 * k, y + 1.2 * k, r, hexc("5E4632"))
        disc(cv, x, y, r, col)
        disc(cv, x - r * .3, y - r * .3, r * .35, mix(col, hexc("FFFFFF"), .35))
    return cv.rgb


def ground_sand(n):
    u, v = ground_grid(n)
    out = mix(hexc("E6D6AE"), hexc("D2BE94"), smooth(.3, .75, gn(u, v, 4.0, 631)))
    rip = .5 + .5 * np.sin(TAU * (14 * v + 3 * u + 1.2 * gn(u, v, 2.0, 632)))
    out = mix(out, out * .9, smooth(.6, 1, rip) * .5)
    out = mix(out, out * 1.05, smooth(.3, 0, rip) * .4)
    out = mix(out, hexc("B9A47E"), smooth(.62, .74, gn(u, v, 2.0, 633)) * .45)
    cv = Canvas(n, n, wrap=True)
    cv.rgb = out.reshape(n, n, 3)
    rng = np.random.default_rng(634)
    k = n / 1024
    for _ in range(int(380 * k * k)):
        x, y = rng.uniform(0, n, 2)
        r = rng.uniform(1.5, 4.5) * k
        col = [hexc("A59C8E"), hexc("C9BFAE"), hexc("8E8578"), hexc("E8E2D4")][rng.integers(0, 4)]
        disc(cv, x, y, r, col)
    return cv.rgb


def ground_rockface(n):
    u, v = ground_grid(n)
    rng = np.random.default_rng(641)
    pts = [tuple(rng.random(2)) for _ in range(16)]
    d1, d2, idx = voronoi(u, v, pts)
    pal = np.array([hexc("A29D94"), hexc("958F85"), hexc("ADA79C"), hexc("8C867C")])
    out = pal[idx % 4]
    out = mix(out, hexc("6E6960"), smooth(.35, .8, gn(u, v, 5.0, 642)) * .6)
    out = mix(out, hexc("C4BEB2"), smooth(.62, .85, gn(u, v, 10.0, 643)) * .45)
    strata = .5 + .5 * np.sin(TAU * (6 * v + .9 * gn(u, v, 2.0, 644)))
    out = mix(out, out * .8, smooth(.88, 1, strata) * .6)
    crack = smooth(.01, .003, d2 - d1)
    out = mix(out, hexc("3E3A34"), crack * .85)
    out = mix(out, hexc("6A8E3E"), smooth(.66, .74, gn(u, v, 3.0, 645)) * .75)
    return np.clip(out, 0, 1).reshape(n, n, 3)


GROUNDS = {"grass": ground_grass, "flagstone": ground_flagstone, "dirt": ground_dirt, "sand": ground_sand, "rockface": ground_rockface}


def make_grounds():
    OUT.mkdir(parents=True, exist_ok=True)
    sizes = {}
    for name, fn in GROUNDS.items():
        img = np.clip(fn(1024), 0, 1)
        path = OUT / f"ground_{name}.jpg"
        for q in (95, 92, 90, 86, 82, 78):
            kit.jpeg(img, path, 1024, q)
            if path.stat().st_size <= 500 * 1024:
                break
        sizes[name] = (path.stat().st_size, q)
        print(f"GROUND {name:10s} {path.stat().st_size // 1024} KB quality {q}")
    return sizes


# =====================================================================
# into Blender and out as glTF
# =====================================================================

def material(name, image, kind):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = .9
    bsdf.inputs["Metallic"].default_value = 0
    if kind in ("glow", "cardglow"):
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 1.2 if kind == "glow" else .9
    if kind in ("card", "cardglow"):
        rnd = nt.nodes.new("ShaderNodeMath")
        rnd.operation = "ROUND"
        nt.links.new(tex.outputs["Alpha"], rnd.inputs[0])
        nt.links.new(rnd.outputs[0], bsdf.inputs["Alpha"])
        try:
            m.surface_render_method = "DITHERED"
        except (AttributeError, TypeError):
            m.blend_method = "CLIP"
    m.use_backface_culling = kind not in ("card", "cardglow", "cloth")
    return m


def mesh_object(name, part, atlas, mat, parent, normals=None, smooth_=False):
    pts = [to_blender(q) for q in part.p]
    me = bpy.data.meshes.new(name)
    me.from_pydata(pts, [], [list(f) for f in part.f])
    uvl = me.uv_layers.new(name="UVMap")
    for poly, uv in zip(me.polygons, atlas.place(part)):
        for li, (uu, vv) in zip(poly.loop_indices, uv):
            uvl.data[li].uv = (float(uu), float(1 - vv))
    if smooth_ or normals:
        me.shade_smooth()
    if normals:
        nl = []
        for i in range(len(pts)):
            q = normals.get(i)
            nl.append(to_blender(q) if q is not None else (0.0, 0.0, 0.0))
        me.normals_split_custom_set_from_vertices(nl)
    me.validate(clean_customdata=False)
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = parent
    return ob


ATL = {}


def build_scene(B, size):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    imgs = {"opaque": bpy.data.images.load(str(ATL["opaque_paths"][size])), "cards": bpy.data.images.load(str(ATL["cards_paths"][size]))}
    imgs["cards"].alpha_mode = "STRAIGHT"
    mats = {}
    root = bpy.data.objects.new(B.name, None)
    bpy.context.scene.collection.objects.link(root)
    title = "".join(w.capitalize() for w in B.name.split("_"))
    for (node, mat), part in B.parts.items():
        if not part.f:
            continue
        which = "cards" if mat.startswith("card") else "opaque"
        if mat not in mats:
            mats[mat] = material(f"env85_{mat}", imgs[which], mat)
        atlas = ATL["cards"] if which == "cards" else ATL["opaque"]
        mesh_object(f"{title}_{node}" + ("" if mat in ("main", "card") else f"_{mat.capitalize()}"), part, atlas, mats[mat], root,
                    B.normals.get((node, mat)), (node, mat) in B.smooth)
    return root, title


def write(B, size, path):
    root, title = build_scene(B, size)
    for i, (c, s) in enumerate(B.cols):
        bpy.ops.mesh.primitive_cube_add(size=1, location=to_blender(c))
        ob = bpy.context.object
        ob.name = f"COL_{B.name}_{i}"
        ob.scale = (float(s[0]), float(s[2]), float(s[1]))
        ob.parent = root
        ob.display_type = "WIRE"
    for name, at in B.points.items():
        e = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(e)
        e.location = to_blender(at)
        e.parent = root
    allp = np.array([q for p in B.parts.values() for q in p.p])
    ex = dict(B.extras)
    ex["kind"] = B.kind
    ex["size"] = [round(float(x), 2) for x in (allp.max(0) - allp.min(0))]
    ex["triangles"] = B.triangles()
    if B.cols:
        ex["collision"] = "nodes named COL_* are boxes to collide with; hide them"
    for k, v in ex.items():
        root[k] = v
    bpy.ops.object.select_all(action="DESELECT")
    for o in bpy.context.scene.objects:
        if o.name.startswith("COL_"):
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            o.select_set(False)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_yup=True, export_extras=True, export_apply=False,
                              export_image_format="AUTO", export_animations=False, export_materials="EXPORT", export_texcoords=True,
                              export_normals=True)


def render_far(B, w, h):
    """A picture of the tree seen from the front, lit as in the town, on see-through: for its far card."""
    build_scene(B, 1024)
    sc = bpy.context.scene
    allp = np.array([q for p in B.parts.values() for q in p.p])
    half = float(np.abs(allp[:, [0, 2]]).max()) * 1.04
    top = float(allp[:, 1].max()) * 1.03
    bottom = -.05
    Hc = max(top - bottom, 2 * half * h / w)
    world = bpy.data.worlds.new("w")
    sc.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = .42
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sc.collection.objects.link(sun)
    sun.data.energy = 2.6
    sun.rotation_euler = (math.radians(40), 0, math.radians(-30))
    names = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    sc.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in names else "BLENDER_EEVEE"
    sc.view_settings.view_transform = "Standard"
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = w * 2, h * 2
    sc.render.image_settings.color_mode = "RGBA"
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = Hc
    cam.data.clip_end = 200
    cam.location = (0, -60, bottom + Hc / 2)
    cam.rotation_euler = (math.radians(90), 0, 0)
    path = WORK / f"far_{B.name}.png"
    sc.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(str(path))
    px = np.array(im.pixels[:], np.float32).reshape(h * 2, w * 2, 4)[::-1]
    px = px.reshape(h, 2, w, 2, 4).mean((1, 3))
    a = px[..., 3:4]
    rgb = np.where(a > 1e-4, px[..., :3] / np.maximum(a, 1e-4), 0) if False else px[..., :3]
    cv = Canvas(w, h)
    cv.rgb, cv.a = rgb.astype(float), px[..., 3].astype(float)
    cv.bleed()
    return np.concatenate([cv.rgb, cv.a[..., None]], 2), (Hc * w / h, Hc, bottom)


def far_card(name, dims):
    Wc, Hc, bottom = dims
    B = EB(f"{name}_card", "farcard")
    for j in range(2):
        a = j * math.pi / 2
        r = np.array([math.cos(a), 0, -math.sin(a)])
        fn = unit(np.cross(r, UP) * .7 + UP * .5)
        quad(B, (0, bottom, 0), r, UP, Wc, Hc, f"bb_{name}", "Card", "card", normals=lambda q, fn=fn: fn, bottom=True)
    B.extras["note"] = "far card of the tree: two crossed quads of its picture; or keep one and turn it to the camera about Y"
    return B


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    names = [a for a in args if a in ASSETS] or list(ASSETS)
    OUT.mkdir(parents=True, exist_ok=True)
    WORK.mkdir(parents=True, exist_ok=True)
    if "noground" not in args:
        make_grounds()
    opaque, opaque_paths = make_opaque()
    cards, card_img = make_cards()
    ATL.update(opaque=opaque, cards=cards, opaque_paths=opaque_paths)
    cards_paths = {s: WORK / f"floor085_env_cards_{s}.png" for s in (1024, 512)}
    ATL["cards_paths"] = cards_paths
    for s in (1024, 512):
        save_png(card_img, cards_paths[s], s)
    far = {}
    if "nocards" not in args:
        for t in TREES:
            LOW["on"], bld.LOW["on"], kit.LOD["k"] = False, False, 1.0
            B = ASSETS[t]()
            c = cards.charts[f"bb_{t}"]
            rgba, dims = render_far(B, c["w"], c["h"])
            cards.put(card_img, f"bb_{t}", rgba)
            far[t] = dims
        for s in (1024, 512):
            save_png(card_img, cards_paths[s], s)
    report = []
    for name in names:
        for low in (False, True):
            LOW["on"], bld.LOW["on"], kit.LOD["k"] = low, low, (.5 if low else 1.0)
            B = ASSETS[name]()
            tris = B.triangles()
            lim = LIMIT[B.kind][1 if low else 0]
            path = OUT / f"{name}{'_low' if low else ''}.glb"
            write(B, 512 if low else 1024, path)
            report.append(f"ENV {name:20s} {'low ' if low else 'fine'} {tris:5d} / {lim}  col {len(B.cols):2d}  {path.stat().st_size // 1024} KB")
            print(report[-1])
            if tris > lim:
                raise RuntimeError(f"{name}: {tris} triangles > {lim}")
        if name in far:
            LOW["on"] = False
            B = far_card(name, far[name])
            path = OUT / f"{name}_card.glb"
            write(B, 512, path)
            report.append(f"ENV {name + '_card':20s} card {B.triangles():5d}  {path.stat().st_size // 1024} KB")
            print(report[-1])
    (WORK / "env_report.txt").write_text("\n".join(report), encoding="utf-8")


if __name__ == "__main__":
    main()
