"""Floor 85 (Nidrat) buildings after the accepted line drawings and town concept sheets:
red tile roofs, white plaster, dark timber, carved white stone.

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_085_buildings.py -- [gate] [stele] [shop] [inn] [house-a] [house-b] [grotto] [bridge]
(no names: all of them)

Out: $FLOOR085_MODEL_DIR (default: <tmp>/floor-085-models)/bld_<name>.glb and bld_<name>_low.glb, one shared picture (1024, the low ones 512).
Every file: origin in the middle of the footprint at ground level, the front (the entrance of the drawing) faces +Z glTF,
+X is the right hand of someone looking at the front. Nodes:
  <Name>_Main ...        what is drawn (Crystal and Portal parts have their own glowing materials)
  <Name>_Door            a door leaf, origin on its hinge, standing open; turn it about Y to close it
  COL_<name>_<n>         simple collision boxes (hide them; they have no material)
  P_<name>               the interaction or watching place of the drawing (an empty)
The extras of the root node give the size, the walkable floor tops and how house-a and house-b join.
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
import floor_085_kit as kit  # noqa: E402
from floor_024_creature import Atlas, Part  # noqa: E402
from floor_085_kit import fbm, hexc, mix, noise, smooth  # noqa: E402

ROOT = HERE.parent
OUT = Path(os.environ.get("FLOOR085_MODEL_DIR") or Path(tempfile.gettempdir()) / "floor-085-models")
WORK = OUT / "work"
TAU = 2 * math.pi
LOW = dict(on=False)
UP = np.array([0, 1.0, 0])


def unit(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-12)


def seg(n):
    """Fewer steps round a curve for the far version."""
    return max(3, int(round(n * (.5 if LOW["on"] else 1))))


# =====================================================================
# geometry: parts by (node, material); all places in glTF axes (y up, front +z)
# =====================================================================

class Build:
    def __init__(self, name):
        self.name, self.parts, self.cols, self.points, self.doors = name, {}, [], {}, []
        self.extras = {}

    def part(self, node="Main", mat="main"):
        key = (node, mat)
        if key not in self.parts:
            self.parts[key] = Part(f"{node}_{mat}")
        return self.parts[key]

    def face(self, pts, uv, chart, node="Main", mat="main"):
        p = self.part(node, mat)
        idx = [p.point(q) for q in pts]
        p.face(idx, np.asarray(uv, float), chart)

    def col(self, centre, size):
        self.cols.append((np.asarray(centre, float), np.asarray(size, float)))

    def triangles(self):
        return sum(len(f) - 2 for p in self.parts.values() for f in p.f)


def clip(poly, a, b, c):
    """Keep the part of a convex polygon (list of 2D points) where a*u + b*v <= c."""
    out = []
    for i in range(len(poly)):
        P, Q = poly[i], poly[(i + 1) % len(poly)]
        dp, dq = a * P[0] + b * P[1] - c, a * Q[0] + b * Q[1] - c
        if dp <= 1e-9:
            out.append(P)
        if dp * dq < -1e-18:
            t = dp / (dp - dq)
            out.append(P + (Q - P) * t)
    return out


def tiled(B, origin, ux, vy, poly, chart, tile, holes=(), shift=(0, 0), node="Main", mat="main", flip=False):
    """A flat convex polygon (2D, counter-clockwise, in units along ux and vy) cut on the tile lines of a repeating chart,
    so every piece takes the chart inside 0..1. holes: rectangles (u0, u1, v0, v1) left open. The face looks along ux x vy."""
    poly = [np.asarray(q, float) for q in poly]
    tw, th = tile
    us, vs = [q[0] for q in poly], [q[1] for q in poly]
    u0, u1, v0, v1 = min(us), max(us), min(vs), max(vs)
    lines_u = sorted(set([u0, u1] + [k * tw - shift[0] for k in range(int(math.floor((u0 + shift[0]) / tw)) + 1, int(math.ceil((u1 + shift[0]) / tw)))]
                         + [h[i] for h in holes for i in (0, 1) if u0 < h[i] < u1]))
    lines_v = sorted(set([v0, v1] + [k * th - shift[1] for k in range(int(math.floor((v0 + shift[1]) / th)) + 1, int(math.ceil((v1 + shift[1]) / th)))]
                         + [h[i] for h in holes for i in (2, 3) if v0 < h[i] < v1]))
    origin, ux, vy = (np.asarray(x, float) for x in (origin, ux, vy))
    edges = []
    for i in range(len(poly)):
        P, Q = poly[i], poly[(i + 1) % len(poly)]
        d = Q - P
        edges.append((d[1], -d[0], d[1] * P[0] - d[0] * P[1]))
    for a, b in zip(lines_u, lines_u[1:]):
        if b - a < 1e-6:
            continue
        for c, d in zip(lines_v, lines_v[1:]):
            if d - c < 1e-6:
                continue
            cu, cv = (a + b) / 2, (c + d) / 2
            if any(h[0] <= cu <= h[1] and h[2] <= cv <= h[3] for h in holes):
                continue
            cell = [np.array([a, c]), np.array([b, c]), np.array([b, d]), np.array([a, d])]
            for e in edges:
                cell = clip(cell, *e)
                if len(cell) < 3:
                    break
            if len(cell) < 3:
                continue
            tu, tv = math.floor((cu + shift[0]) / tw) * tw - shift[0], math.floor((cv + shift[1]) / th) * th - shift[1]
            pts = [origin + ux * q[0] + vy * q[1] for q in cell]
            uv = [((q[0] - tu) / tw, 1 - (q[1] - tv) / th) for q in cell]
            if flip:
                pts, uv = pts[::-1], uv[::-1]
            B.face(pts, uv, chart, node, mat)


def rect(B, origin, ux, vy, w, h, chart, tile, holes=(), shift=(0, 0), node="Main", mat="main", flip=False):
    tiled(B, origin, ux, vy, [(0, 0), (w, 0), (w, h), (0, h)], chart, tile, holes, shift, node, mat, flip)


def whole(B, pts, chart, node="Main", mat="main", box=None):
    """One face taking the whole chart, mapped by its own extent (u along the first edge, v up its plane)."""
    pts = [np.asarray(q, float) for q in pts]
    ux = unit(pts[1] - pts[0])
    nrm = unit(np.cross(pts[1] - pts[0], pts[2] - pts[0]))
    vy = np.cross(nrm, ux)
    uu = np.array([(q - pts[0]) @ ux for q in pts])
    vv = np.array([(q - pts[0]) @ vy for q in pts])
    lo_u, hi_u, lo_v, hi_v = (uu.min(), uu.max(), vv.min(), vv.max()) if box is None else box
    uv = [((a - lo_u) / max(hi_u - lo_u, 1e-9), 1 - (b - lo_v) / max(hi_v - lo_v, 1e-9)) for a, b in zip(uu, vv)]
    B.face(pts, uv, chart, node, mat)


def box(B, lo, hi, chart, tile=(2, 2), faces="xXyYzZ", node="Main", mat="main"):
    """An axis box from corner lo to corner hi, each face cut on the tiles. faces: x/X the -x/+x sides, y/Y bottom/top, z/Z back/front."""
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    sx, sy, sz = hi - lo
    X, Y, Z = np.eye(3)
    if "Z" in faces:
        rect(B, [lo[0], lo[1], hi[2]], X, Y, sx, sy, chart, tile, node=node, mat=mat)
    if "z" in faces:
        rect(B, [hi[0], lo[1], lo[2]], -X, Y, sx, sy, chart, tile, node=node, mat=mat)
    if "X" in faces:
        rect(B, [hi[0], lo[1], hi[2]], -Z, Y, sz, sy, chart, tile, node=node, mat=mat)
    if "x" in faces:
        rect(B, [lo[0], lo[1], lo[2]], Z, Y, sz, sy, chart, tile, node=node, mat=mat)
    if "Y" in faces:
        rect(B, [lo[0], hi[1], hi[2]], X, -Z, sx, sz, chart, tile, node=node, mat=mat)
    if "y" in faces:
        rect(B, [lo[0], lo[1], lo[2]], X, Z, sx, sz, chart, tile, node=node, mat=mat)


def beam(B, a, b, width, depth, out, chart="wood", node="Main", mat="main", ends=True):
    """A squared timber from a to b lying on a wall whose outside is `out`: `width` in the wall, `depth` standing out of it."""
    a, b, out = np.asarray(a, float), np.asarray(b, float), unit(out)
    d = b - a
    L = np.linalg.norm(d)
    along = d / L
    side = unit(np.cross(out, along)) * width / 2
    o = out * depth
    c = [a - side, a + side, b + side, b - side]
    front = [q + o for q in c]
    uend = L / 2 if L <= 2 else 1.0
    B.face([front[0], front[3], front[2], front[1]], [(0, 1), (uend, 1), (uend, 0), (0, 0)], chart, node, mat)
    for s0, s1 in ((c[0], c[3]), (c[2], c[1])):
        p0, p1 = s0 + o, s1 + o
        B.face([s0, s1, p1, p0], [(0, 1), (min(L / 2, 1), 1), (min(L / 2, 1), .8), (0, .8)], chart, node, mat)
    if ends:
        B.face([c[1], c[0], c[0] + o, c[1] + o], [(0, 1), (.1, 1), (.1, .9), (0, .9)], chart, node, mat)
        B.face([c[3], c[2], c[2] + o, c[3] + o], [(0, 1), (.1, 1), (.1, .9), (0, .9)], chart, node, mat)


def prism(B, base, top, r, n, chart, rows=1, caps=(False, True), node="Main", mat="main", r_top=None, tile_h=None, phase=0.0):
    """A round post from base to top (points), n sides, the chart once round."""
    base, top = np.asarray(base, float), np.asarray(top, float)
    axis = top - base
    H = np.linalg.norm(axis)
    w = unit(axis)
    e1 = unit(np.cross(w, [0, 0, 1]) if abs(w[2]) < .9 else np.cross(w, [1, 0, 0]))
    e2 = np.cross(w, e1)
    r_top = r if r_top is None else r_top
    th = tile_h or H
    cuts = sorted(set([0.0, H] + [k * th for k in range(1, int(math.ceil(H / th)))]))
    ring = lambda h, rr: [base + w * h + (e1 * math.cos(phase + TAU * i / n) + e2 * math.sin(phase + TAU * i / n)) * rr for i in range(n)]  # noqa: E731
    for h0, h1 in zip(cuts, cuts[1:]):
        r0, r1 = r + (r_top - r) * h0 / H, r + (r_top - r) * h1 / H
        a, b = ring(h0, r0), ring(h1, r1)
        t0 = math.floor((h0 + h1) / 2 / th) * th
        for i in range(n):
            j = (i + 1) % n
            B.face([a[i], a[j], b[j], b[i]], [(i / n, 1 - (h0 - t0) / th), ((i + 1) / n, 1 - (h0 - t0) / th), ((i + 1) / n, 1 - (h1 - t0) / th), (i / n, 1 - (h1 - t0) / th)], chart, node, mat)
    if caps[1]:
        b = ring(H, r_top)
        B.face(b, [(.5 + .5 * math.cos(TAU * i / n), .5 + .5 * math.sin(TAU * i / n)) for i in range(n)], chart, node, mat)
    if caps[0]:
        a = ring(0, r)
        B.face(a[::-1], [(.5 + .5 * math.cos(TAU * i / n), .5 + .5 * math.sin(TAU * i / n)) for i in range(n)][::-1], chart, node, mat)


def arch_curve(u0, u1, spring, kind="round", n=10, rise=None):
    """Points of an arch over the span u0..u1 springing at height `spring`, left to right. kind: round or pointed."""
    w = (u1 - u0) / 2
    mid = (u0 + u1) / 2
    if kind == "round":
        return [np.array([mid - w * math.cos(math.pi * i / n), spring + w * math.sin(math.pi * i / n)]) for i in range(n + 1)]
    # pointed: two arcs of radius R, their centres on the spring line on the far sides
    R = w * 1.5 if rise is None else (rise ** 2 + w ** 2) / (2 * w) if rise ** 2 + w ** 2 > 0 else w
    R = max(R, w)
    cl, cr = u0 + R, u1 - R
    top = math.sqrt(max(R * R - (mid - cl) ** 2, 0))
    a_end = math.atan2(top, mid - cl)
    half = n // 2
    left = [np.array([cl + R * math.cos(math.pi - (math.pi - a_end) * i / half), spring + R * math.sin(math.pi - (math.pi - a_end) * i / half)]) for i in range(half + 1)]
    right = [np.array([2 * mid - q[0], q[1]]) for q in left[::-1][1:]]
    return left + right


def spandrels(B, origin, ux, vy, u0, u1, curve, top, chart, tile, node="Main", mat="main", flip=False):
    """Fill between an arch curve and the top corners of its box (so a wall with a box hole up to `top` gets an arched opening)."""
    mid = len(curve) // 2
    for corner, pts in (((u0, top), curve[:mid + 1]), ((u1, top), curve[mid:])):
        c = np.array(corner, float)
        for a, b in zip(pts, pts[1:]):
            tri = [c, b, a] if corner[0] == u0 else [c, b, a]
            area = (tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[2][0] - tri[0][0]) * (tri[1][1] - tri[0][1])
            if abs(area) < 1e-9:
                continue
            if area < 0:
                tri = tri[::-1]
            tiled(B, origin, ux, vy, tri, chart, tile, node=node, mat=mat, flip=flip)


def ring_band(B, origin, ux, vy, nrm, curve, width, proud, chart, node="Main", mat="main", sides=True):
    """A flat band of stone round an arch curve, standing `proud` out of the wall, `width` wide outside the curve."""
    pts = [np.asarray(q, float) for q in curve]
    mid = np.array([(pts[0][0] + pts[-1][0]) / 2, pts[0][1]])
    L = 0
    for a, b in zip(pts, pts[1:]):
        oa = unit(np.append(a - mid, 0))[:2] if np.linalg.norm(a - mid) > 1e-6 else np.array([-1, 0])
        ob = unit(np.append(b - mid, 0))[:2] if np.linalg.norm(b - mid) > 1e-6 else np.array([1, 0])
        if abs(a[1] - pts[0][1]) < 1e-6:
            oa = np.array([np.sign(a[0] - mid[0]) or -1, 0])
        if abs(b[1] - pts[-1][1]) < 1e-6 and b is pts[-1]:
            ob = np.array([np.sign(b[0] - mid[0]) or 1, 0])
        A, Bq, C, D = a, b, b + ob * width, a + oa * width
        w3 = lambda q: origin + ux * q[0] + vy * q[1] + nrm * proud  # noqa: E731
        l1 = L + np.linalg.norm(b - a)
        uv = [(L % 1, 1), (L % 1, 0), (L % 1 + (l1 - L), 0), (L % 1 + (l1 - L), 1)] if (L % 1 + (l1 - L)) <= 1.0001 else [(0, 1), (0, 0), (1, 0), (1, 1)]
        B.face([w3(Bq), w3(C), w3(D), w3(A)], uv[::-1], chart, node, mat)
        if sides:
            base = lambda q: origin + ux * q[0] + vy * q[1]  # noqa: E731
            B.face([base(D), w3(D), w3(C), base(C)], [(0, 1), (0, .8), (.2, .8), (.2, 1)], chart, node, mat)
            B.face([base(A), w3(A), w3(Bq), base(Bq)][::-1], [(0, 1), (0, .8), (.2, .8), (.2, 1)][::-1], chart, node, mat)
        L = l1


def window(B, origin, ux, nrm, u, v, w, h, node="Main", flower=False):
    """An arched window drawn on a wall face: glass, a white stone surround, a sill and maybe a flower box.
    origin/ux/nrm give the wall face; (u, v) the bottom middle; h to the crown."""
    vy = UP
    o = np.asarray(origin, float) + np.asarray(nrm, float) * .02
    spring = v + h - w / 2
    curve = arch_curve(u - w / 2, u + w / 2, spring, "round", seg(8))
    outline = [np.array([u - w / 2, v]), np.array([u + w / 2, v])] + curve[::-1]
    pts = [o + ux * q[0] + vy * q[1] for q in outline]
    uv = [((q[0] - (u - w / 2)) / w, 1 - (q[1] - v) / h) for q in outline]
    B.face(pts, uv, "window", node)
    ring_band(B, o, ux, vy, nrm, [np.array([u - w / 2, v])] + curve + [np.array([u + w / 2, v])], .09, .05, "trim", node)
    sill_c = o + ux * u + vy * (v - .06)
    lo = sill_c - ux * (w / 2 + .14) - vy * .06
    pts = [lo, lo + ux * (w + .28), lo + ux * (w + .28) + nrm * .16, lo + nrm * .16]
    sill_top = [q + vy * .1 for q in pts]
    B.face(sill_top[::-1], [(0, 0), (1, 0), (1, .2), (0, .2)][::-1], "trim", node)
    B.face([pts[3], pts[2], sill_top[2], sill_top[3]], [(0, 1), (1, 1), (1, .8), (0, .8)], "trim", node)
    if flower and not LOW["on"]:
        b0 = o + ux * (u - w / 2 - .05) + vy * (v - .38)
        b = [b0, b0 + ux * (w + .1), b0 + ux * (w + .1) + nrm * .3, b0 + nrm * .3]
        bt = [q + vy * .3 for q in b]
        B.face([b[3], b[2], bt[2], bt[3]], [(0, 1), (1, 1), (1, 0), (0, 0)], "wood", node)
        B.face([q + vy * .1 for q in bt][::-1], [(0, 0), (1, 0), (1, 1), (0, 1)][::-1], "flowers", node)
        front = [bt[3] + vy * .02, bt[2] + vy * .02, bt[2] + vy * .26 + nrm * .06, bt[3] + vy * .26 + nrm * .06]
        B.face(front, [(0, 1), (1, 1), (1, 0), (0, 0)], "flowers", node)


def wall(B, a, b, y0, y1, thick, holes=(), chart="plaster", tile=(2, 2), inner="plaster", node="Main", plinth=.45, arch_holes=(), reveal="trim", inside=True):
    """A wall standing on the ground line from a to b (seen from outside, a is on the left), its outside facing right of a->b.
    holes: (u0, u1, v0, v1) boxes; arch_holes: (u0, u1, v0, spring, kind) arched openings through it. Plinth: stone course below."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    L = np.linalg.norm(b - a)
    ux = (b - a) / L
    nrm = np.cross(ux, UP)
    H = y1 - y0
    boxes = list(holes)
    arcs = []
    for (u0, u1, v0, spring, kind) in arch_holes:
        cur = arch_curve(u0, u1, spring, kind, seg(10))
        top = max(q[1] for q in cur)
        boxes.append((u0, u1, v0, top))
        arcs.append((u0, u1, v0, spring, cur, top))
    o_out = a + UP * y0
    o_in = a - nrm * thick + UP * y0
    for o, flip, ch in ((o_out, False, chart), (o_in, True, inner)):
        if not inside and flip:
            continue
        if plinth and not flip and ch == "plaster":
            hp = [(h[0], h[1], h[2] - y0, h[3] - y0) for h in boxes]
            rect(B, o, ux, UP, L, plinth, "stone", (2, 2), [h for h in hp if h[2] < plinth], node=node, flip=flip)
            tiled(B, o, ux, UP, [(0, plinth), (L, plinth), (L, H), (0, H)], ch, tile, [h for h in hp], node=node, flip=flip)
        else:
            tiled(B, o, ux, UP, [(0, 0), (L, 0), (L, H), (0, H)], ch, tile, [(h[0], h[1], h[2] - y0, h[3] - y0) for h in boxes], node=node, flip=flip)
        for (u0, u1, v0, spring, cur, top) in arcs:
            spandrels(B, o, ux, UP, u0, u1, [q - [0, y0] for q in cur], top - y0, ch, tile, node=node, flip=flip)
    # reveals through the thickness
    for (u0, u1, v0, v1) in holes:
        for p0, p1 in (((u0, v0), (u0, v1)), ((u1, v1), (u1, v0)), ((u0, v1), (u1, v1))):
            A = a + ux * p0[0] + UP * p0[1]
            Bq = a + ux * p1[0] + UP * p1[1]
            B.face([A - nrm * thick, Bq - nrm * thick, Bq, A], [(0, 0), (1, 0), (1, 1), (0, 1)], reveal, node)
    for (u0, u1, v0, spring, cur, top) in arcs:
        side = [np.array([u0, v0])] + cur + [np.array([u1, v0])]
        for p0, p1 in zip(side, side[1:]):
            A = a + ux * p0[0] + UP * p0[1]
            Bq = a + ux * p1[0] + UP * p1[1]
            B.face([A - nrm * thick, Bq - nrm * thick, Bq, A], [(0, 0), (1, 0), (1, 1), (0, 1)], reveal, node)
    return ux, nrm


def gable_roof(B, x0, x1, z0, z1, eave, ridge, over=.45, along="x", node="Main", ends=True, gable_chart="plaster", timber=True, thick=.18):
    """A pitched roof over the box x0..x1, z0..z1 with its ridge along x or z, the eaves at `eave`, the ridge at `ridge`.
    ends: the triangle walls under the gables (plaster with timbers, as the drawings)."""
    if along == "z":
        # draw it with the ridge along x in a turned frame
        sub = Build("tmp")
        gable_roof(sub, -z1, -z0, x0, x1, eave, ridge, over, "x", node, ends, gable_chart, timber, thick)
        for (nd, mt), p in sub.parts.items():
            dst = B.part(nd, mt)
            base = len(dst.p)
            dst.p += [np.array([q[2], q[1], -q[0]]) for q in p.p]
            for f, uv, ch in zip(p.f, p.uv, p.chart):
                dst.face([base + i for i in f], uv, ch)
        return
    zm = (z0 + z1) / 2
    half = (z1 - z0) / 2
    slope = (ridge - eave) / half
    drop = over * slope
    X0, X1 = x0 - over, x1 + over
    for s in (1, -1):
        e = np.array([0, eave - drop, zm + s * (half + over)])
        r = np.array([0, ridge, zm])
        down = e - r
        Ls = np.linalg.norm(down)
        ux = np.array([1.0 * s, 0, 0])
        o = np.array([X0 if s > 0 else X1, 0, 0]) + r
        vy = -unit(down)
        o = o + down
        rect(B, o, ux, vy, X1 - X0, Ls, "roof", (2, 2), node=node)
        # underside (soffit) and the thick edge
        nrm = unit(np.cross(ux, vy))
        rect(B, o - nrm * thick, ux, vy, X1 - X0, Ls, "planks", (2, 2), node=node, flip=True)
        e0 = o
        B.face([e0 - nrm * thick, e0 + ux * (X1 - X0) - nrm * thick, e0 + ux * (X1 - X0), e0], [(0, .85), (1, .85), (1, 1), (0, 1)], "wood", node)
    # ridge cap
    if not LOW["on"]:
        prism(B, [X0, ridge + .02, zm], [X1, ridge + .02, zm], .13, 4, "roofcap", caps=(True, True), node=node, phase=math.pi / 4, tile_h=2)
    # gable ends
    for xe, sgn in ((x0, -1), (x1, 1)):
        if ends:
            ux = np.array([0, 0, -1.0 * sgn])
            o = np.array([xe, 0, z1 if sgn > 0 else z0])
            tiled(B, o, ux, UP, [(0, eave), (z1 - z0, eave), ((z1 - z0) / 2, ridge)], gable_chart, (2, 2), node=node)
        if timber and ends:
            n_out = np.array([sgn * 1.0, 0, 0])
            p = lambda z, y: np.array([xe, y, z])  # noqa: E731
            w_ = .16
            beam(B, p(z0, eave), p(z1, eave), w_, .06, n_out, node=node)
            beam(B, p(zm, eave), p(zm, ridge - .1), w_, .06, n_out, node=node)
            q = .5
            beam(B, p(z0 + half * q, eave + (ridge - eave) * q), p(zm, eave), w_ * .8, .06, n_out, node=node)
            beam(B, p(z1 - half * q, eave + (ridge - eave) * q), p(zm, eave), w_ * .8, .06, n_out, node=node)
            # barge boards along the slopes
            beam(B, p(z0 - over, eave - drop), p(zm, ridge + .05), .22, .08, n_out, node=node)
            beam(B, p(z1 + over, eave - drop), p(zm, ridge + .05), .22, .08, n_out, node=node)


def door_leaf(B, hinge, ux, nrm, w, h, arch=True, open_angle=100, node_suffix=""):
    """A plank door as its own node: origin on the hinge, shut it lies along ux; it is turned open inwards."""
    name = f"Door{node_suffix}"
    spring = h - w / 2
    cur = arch_curve(0, w, spring, "round", seg(8)) if arch else [np.array([0, h]), np.array([w, h])]
    outline = [np.array([0, 0]), np.array([w, 0])] + cur[::-1]
    t = .07
    pts_f = [np.array([q[0], q[1], 0]) for q in outline]
    uv = [(q[0] / w, 1 - q[1] / h) for q in outline]
    B.face([q + [0, 0, t / 2] for q in pts_f], uv, "door", name)
    B.face([q - [0, 0, t / 2] for q in pts_f][::-1], uv[::-1], "door", name)
    for a, b in zip(outline, outline[1:] + outline[:1]):
        A, Bq = np.array([a[0], a[1], 0]), np.array([b[0], b[1], 0])
        B.face([A + [0, 0, t / 2], A - [0, 0, t / 2], Bq - [0, 0, t / 2], Bq + [0, 0, t / 2]], [(0, 1), (.05, 1), (.05, .95), (0, .95)], "door", name)
    B.doors.append(dict(node=name, hinge=np.asarray(hinge, float), ux=np.asarray(ux, float), nrm=np.asarray(nrm, float), angle=open_angle))


def steps(B, x0, x1, z_front, depth, rise, n, chart="stone", node="Main", col=True, back=None):
    """n steps going up towards -z from the front edge z_front; each `depth` deep and `rise` high."""
    for i in range(n):
        zf = z_front - i * depth
        zb = back if back is not None else z_front - n * depth
        box(B, [x0, 0, zb], [x1, rise * (i + 1), zf], chart, (2, 2), faces="xXYZ", node=node)
        if col:
            B.col([(x0 + x1) / 2, rise * (i + 1) / 2, (zf + zb) / 2], [x1 - x0, rise * (i + 1), zf - zb])


def crystal(B, base, height, r, node="Main", n=6):
    """A long crystal standing on `base`: six sides, a pointed top and a short point below."""
    base = np.asarray(base, float)
    shaft = height * .72
    ring = lambda y, rr, tw=0: [base + [rr * math.cos(TAU * i / n + tw), y, rr * math.sin(TAU * i / n + tw)] for i in range(n)]  # noqa: E731
    lo, mid, hi = ring(.12 * height, r * .92), ring(.45 * height, r), ring(shaft, r * .96)
    tip, foot = base + [0, height, 0], base + [0, 0, 0]
    for i in range(n):
        j = (i + 1) % n
        u0, u1 = i / n, (i + 1) / n
        for A, Bq, v0, v1 in ((lo, mid, .85, .5), (mid, hi, .5, .25)):
            B.face([A[i], A[j], Bq[j], Bq[i]][::-1], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)][::-1], "crystal", node, "crystal")
        B.face([hi[i], hi[j], tip][::-1], [(u0, .25), (u1, .25), ((u0 + u1) / 2, 0)][::-1], "crystal", node, "crystal")
        B.face([foot, lo[j], lo[i]][::-1], [((u0 + u1) / 2, 1), (u1, .85), (u0, .85)][::-1], "crystal", node, "crystal")


def plinth_block(B, c, size, h, node="Main", carved=True):
    """A white stone block with a moulded top and foot, a carved panel on each face."""
    c = np.asarray(c, float)
    s = size / 2
    box(B, c + [-s - .06, 0, -s - .06], c + [s + .06, .16, s + .06], "marble", (1, 1), faces="xXYzZ", node=node)
    box(B, c + [-s, .16, -s], c + [s, h - .14, s], "marble", (1, 1), faces="xXzZ", node=node)
    box(B, c + [-s - .07, h - .14, -s - .07], c + [s + .07, h, s + .07], "marble", (1, 1), faces="xXYyzZ", node=node)
    if carved:
        for k in range(4):
            ang = k * math.pi / 2
            out = np.array([math.sin(ang), 0, math.cos(ang)])
            side = np.array([math.cos(ang), 0, -math.sin(ang)])
            p0 = c + out * (s + .012) + [0, .3, 0]
            w, hh = size * .72, h - .62
            whole(B, [p0 - side * w / 2, p0 + side * w / 2, p0 + side * w / 2 + [0, hh, 0], p0 - side * w / 2 + [0, hh, 0]], "relief", node)


def column(B, c, y0, y1, r, node="Main", n=12):
    """A fluted white column with a base and a leafy capital."""
    c = np.asarray(c, float)
    box(B, c + [-r * 1.45, y0, -r * 1.45], c + [r * 1.45, y0 + .22, r * 1.45], "marble", (1, 1), faces="xXYzZ", node=node)
    prism(B, c + [0, y0 + .22, 0], c + [0, y0 + .36, 0], r * 1.25, seg(n), "marble", node=node, caps=(False, True))
    prism(B, c + [0, y0 + .36, 0], c + [0, y1 - .5, 0], r, seg(n), "flute", node=node, caps=(False, False), r_top=r * .94)
    prism(B, c + [0, y1 - .5, 0], c + [0, y1 - .14, 0], r * .96, seg(n), "capital", node=node, caps=(False, False), r_top=r * 1.45)
    box(B, c + [-r * 1.6, y1 - .14, -r * 1.6], c + [r * 1.6, y1, r * 1.6], "marble", (1, 1), faces="xXYyzZ", node=node)


def lump_rock(B, c, radii, seed, node="Main"):
    rock = kit.lump("Rock", c, radii, seg(9), max(4, seg(6)), "rock", wobble=lambda th, i: 1 + .16 * np.sin(3 * th + i * 1.7 + seed) + .08 * np.sin(7 * th - i + seed * 2))
    p = np.array(rock.p)
    rock.p = list(p + np.random.default_rng(seed).normal(0, .05 * max(radii), p.shape))
    rock = kit.facet(rock)
    dst = B.part(node, "main")
    base = len(dst.p)
    dst.p += [np.asarray(q, float) for q in rock.p]
    for f, uv, ch in zip(rock.f, rock.uv, rock.chart):
        dst.face([base + i for i in f], uv, ch)


# =====================================================================
# the buildings
# =====================================================================

def chimney(B, x, z, y0, top, node="Main"):
    box(B, [x - .35, y0, z - .35], [x + .35, top, z + .35], "stone", (2, 2), faces="xXzZ", node=node)
    box(B, [x - .42, top, z - .42], [x + .42, top + .14, z + .42], "stone", (2, 2), faces="xXYyzZ", node=node)
    box(B, [x - .14, top + .14, z - .14], [x + .14, top + .36, z + .14], "roofcap", (1, 1), faces="xXYzZ", node=node)


def house_body(B, W, D, eave, ridge, ridge_along, door, windows_front, windows_side, node="Main", side_node=None, interior=(), plinth=.45, flowers=False, chim=None):
    """A plaster house W x D with walls to `eave`, the door on the front: door = (u_centre, width, height).
    windows_*: lists of (u_centre, v_bottom, width, height); side windows go on both ends (the right one in side_node if given)."""
    x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2
    t = .3
    du, dw, dh = door
    wall(B, [x0, 0, z1], [x1, 0, z1], 0, eave, t, arch_holes=[(du + W / 2 - dw / 2, du + W / 2 + dw / 2, 0, dh - dw / 2, "round")], node=node, plinth=plinth)
    wall(B, [x1, 0, z0], [x0, 0, z0], 0, eave, t, node=node, plinth=plinth)
    wall(B, [x0, 0, z0], [x0, 0, z1], 0, eave, t, node=node, plinth=plinth)
    wall(B, [x1, 0, z1], [x1, 0, z0], 0, eave, t, node=side_node or node, plinth=plinth)
    # corner quoins and the timber at the eaves
    for (a, b, n_out, nd) in ((([x0, eave - .1, z1]), ([x1, eave - .1, z1]), (0, 0, 1), node), (([x1, eave - .1, z0]), ([x0, eave - .1, z0]), (0, 0, -1), node),
                              (([x0, eave - .1, z0]), ([x0, eave - .1, z1]), (-1, 0, 0), node), (([x1, eave - .1, z1]), ([x1, eave - .1, z0]), (1, 0, 0), side_node or node)):
        beam(B, a, b, .2, .07, n_out, node=nd)
    for x in (x0, x1):
        for z in (z0, z1):
            nd = side_node if (side_node and x > 0) else node
            for out in ((0, 0, 1 if z > 0 else -1), (1 if x > 0 else -1, 0, 0)):
                beam(B, [x, plinth, z], [x, eave - .2, z], .2, .07, out, node=nd, ends=False)
    # windows
    for (u, v, w, h) in windows_front:
        window(B, [x0, 0, z1], np.array([1.0, 0, 0]), np.array([0, 0, 1.0]), u + W / 2, v, w, h, node, flower=flowers)
        window(B, [x1, 0, z1 - t], np.array([-1.0, 0, 0]), np.array([0, 0, -1.0]), W / 2 - u, v, w, h, node)
    for (u, v, w, h) in windows_side:
        window(B, [x0, 0, z0], np.array([0, 0, 1.0]), np.array([-1.0, 0, 0]), u + D / 2, v, w, h, node, flower=flowers)
        window(B, [x1, 0, z1], np.array([0, 0, -1.0]), np.array([1.0, 0, 0]), u + D / 2, v, w, h, side_node or node, flower=flowers)
        window(B, [x0 + t, 0, z1], np.array([0, 0, -1.0]), np.array([1.0, 0, 0]), D / 2 - u, v, w, h, node)
        window(B, [x1 - t, 0, z0], np.array([0, 0, 1.0]), np.array([-1.0, 0, 0]), D / 2 - u, v, w, h, side_node or node)
    # floor, ceiling and roof
    rect(B, [x0 + t, .02, z1 - t], np.array([1.0, 0, 0]), np.array([0, 0, -1.0]), W - 2 * t, D - 2 * t, "planks", (2, 2), node=node)
    rect(B, [x0 + t, eave - .02, z0 + t], np.array([1.0, 0, 0]), np.array([0, 0, 1.0]), W - 2 * t, D - 2 * t, "planks", (2, 2), node=node)
    gable_roof(B, x0, x1, z0, z1, eave, ridge, along=ridge_along, node=node)
    # door step, the stone round the door, the chimney
    box(B, [du - dw / 2 - .25, 0, z1], [du + dw / 2 + .25, .12, z1 + .45], "stone", (2, 2), faces="xXYZ", node=node)
    cur = arch_curve(du + W / 2 - dw / 2, du + W / 2 + dw / 2, dh - dw / 2, "round", seg(10))
    ring_band(B, np.array([x0, 0, z1]), np.array([1.0, 0, 0]), UP, np.array([0, 0, 1.0]), [np.array([du + W / 2 - dw / 2, 0])] + cur + [np.array([du + W / 2 + dw / 2, 0])], .16, .05, "trim", node)
    if chim:
        chimney(B, chim[0], chim[1], eave, ridge + .6, node)
    door_leaf(B, [du - dw / 2, 0, z1 - t / 2], np.array([1.0, 0, 0]), np.array([0, 0, 1.0]), dw, dh)
    # collision: walls (the door left open), furniture
    B.col([0, eave / 2, z0 + t / 2], [W, eave, t])
    B.col([x0 + t / 2, eave / 2, 0], [t, eave, D])
    B.col([x1 - t / 2, eave / 2, 0], [t, eave, D])
    lft, rgt = du - dw / 2 - x0, x1 - (du + dw / 2)
    B.col([x0 + lft / 2, eave / 2, z1 - t / 2], [lft, eave, t])
    B.col([x1 - rgt / 2, eave / 2, z1 - t / 2], [rgt, eave, t])
    B.col([du, (eave + dh) / 2, z1 - t / 2], [dw, eave - dh, t])
    B.extras["floor"] = .02


def furniture_bed(B, x, z, length=2.0, width=.9, along="z", node="Main"):
    hx, hz = (width / 2, length / 2) if along == "z" else (length / 2, width / 2)
    box(B, [x - hx, 0, z - hz], [x + hx, .42, z + hz], "wood", (2, .5), faces="xXzZ", node=node)
    box(B, [x - hx + .04, .42, z - hz + .04], [x + hx - .04, .55, z + hz - .04], "cloth", (1, 1), faces="xXYzZ", node=node)
    B.col([x, .3, z], [2 * hx, .6, 2 * hz])


def shelf(B, x0, x1, z0, z1, h, node="Main", goods=True, facing=(0, 0, 1)):
    box(B, [x0, 0, z0], [x1, h, z1], "wood", (2, .5), node=node)
    if goods:
        f = np.asarray(facing, float)
        if f[2] != 0:
            z = z1 + .01 if f[2] > 0 else z0 - .01
            pts = [[x0 + .05, .3, z], [x1 - .05, .3, z], [x1 - .05, h - .1, z], [x0 + .05, h - .1, z]]
            whole(B, pts if f[2] > 0 else pts[::-1], "goods", node)
        else:
            x = x1 + .01 if f[0] > 0 else x0 - .01
            pts = [[x, .3, z1 - .05], [x, .3, z0 + .05], [x, h - .1, z0 + .05], [x, h - .1, z1 - .05]]
            whole(B, pts if f[0] > 0 else pts[::-1], "goods", node)
    B.col([(x0 + x1) / 2, h / 2, (z0 + z1) / 2], [x1 - x0, h, z1 - z0])


def build_house_a():
    B = Build("house-a")
    # 6 x 6, gable to the street (ridge front to back), the door on the left, a big window on the right
    house_body(B, 6, 6, 3.0, 5.95, "z", door=(-1.2, 1.15, 2.35), windows_front=[(1.05, 1.0, 1.45, 1.75)], windows_side=[(-1.3, 1.0, 1.2, 1.65), (1.3, 1.0, 1.2, 1.65)],
               side_node="SideR", flowers=True, chim=(-1.6, -1.8))
    for x in (-2.15, 2.15):
        furniture_bed(B, x, -1.4, 2.1, .65)
    B.points["P_house-a"] = (-1.2, 0, 3.4)
    B.extras.update(size=[6, 6, 6], joinRight=dict(house_b_at=[7.5, 0, 0], hide="SideR",
                    note="place bld_house-b with its origin at (7.5, 0, 0) of this house and hide this house's SideR node"))
    return B


def build_house_b():
    B = Build("house-b")
    house_body(B, 9, 6, 3.0, 5.9, "x", door=(0, 1.15, 2.35), windows_front=[(-2.8, 1.0, 1.55, 1.75), (2.8, 1.0, 1.55, 1.75)],
               windows_side=[(-1.3, 1.0, 1.2, 1.65), (1.3, 1.0, 1.2, 1.65)], flowers=True, chim=(2.9, -1.4))
    for x in (-3.6, 3.6):
        furniture_bed(B, x, -1.5, 2.0, .6)
    B.points["P_house-b"] = (0, 0, 3.4)
    B.extras.update(size=[9, 6, 6], joinLeft=dict(house_a_at=[-7.5, 0, 0], note="house-b sits at x = +7.5 of house-a"))
    return B


def build_shop():
    B = Build("shop")
    W, D, eave, ridge = 12, 8, 3.9, 6.95
    x0, x1, z0, z1 = -6, 6, -4, 4
    t = .35
    wall(B, [x1, 0, z0], [x0, 0, z0], 0, eave, t, node="Main")
    wall(B, [x0, 0, z0], [x0, 0, z1], 0, eave, t)
    wall(B, [x1, 0, z1], [x1, 0, z0], 0, eave, t)
    # the arcade front: three round arches on four columns 3.8 apart
    cols_x = [-5.7, -1.9, 1.9, 5.7]
    front = [x0, 0, z1]
    spans = [(cols_x[i] + .3, cols_x[i + 1] - .3) for i in range(3)]
    wall(B, front, [x1, 0, z1], 0, eave, .5, chart="stone", inner="stone", arch_holes=[(a + 6, b + 6, 0, 1.95, "round") for a, b in spans], plinth=0, reveal="stone")
    for x in cols_x:
        column(B, [x, 0, z1 + .32], 0, 1.95, .2)
    for a, b in spans:
        cur = arch_curve(a + 6, b + 6, 1.95, "round", seg(10))
        ring_band(B, np.array(front, float), np.array([1.0, 0, 0]), UP, np.array([0, 0, 1.0]), cur, .26, .05, "trim")
    beam(B, [x0, eave - .1, z1], [x1, eave - .1, z1], .22, .08, (0, 0, 1))
    rect(B, [x0 + t, .02, z1], np.array([1.0, 0, 0]), np.array([0, 0, -1.0]), W - 2 * t, D - t, "cobble", (2, 2))
    rect(B, [x0 + t, eave - .02, z0 + t], np.array([1.0, 0, 0]), np.array([0, 0, 1.0]), W - 2 * t, D - t - .5, "planks", (2, 2))
    for (u, v, w, h) in ((-1.6, 1.0, 1.2, 1.7), (1.6, 1.0, 1.2, 1.7)):
        window(B, [x0, 0, z0], np.array([0, 0, 1.0]), np.array([-1.0, 0, 0]), u + D / 2, v, w, h)
        window(B, [x1, 0, z1], np.array([0, 0, -1.0]), np.array([1.0, 0, 0]), u + D / 2, v, w, h)
    gable_roof(B, x0, x1, z0, z1, eave, ridge, along="x", over=.5)
    # inside: the long counter, the racks of the back wall, weapons west (-x) and armour east (+x), banners in the arches
    box(B, [-4.9, 0, -1.0], [4.9, .95, -.2], "wood", (2, .5))
    box(B, [-5.0, .95, -1.08], [5.0, 1.03, -.12], "planks", (2, 2), faces="xXYzZ")
    B.col([0, .5, -.6], [9.8, 1.0, .8])
    shelf(B, -5.4, -3.0, -3.6, -3.2, 2.4)
    shelf(B, 3.0, 5.4, -3.6, -3.2, 2.4)
    shelf(B, -5.6, -5.25, -2.6, 2.6, 2.2, facing=(1, 0, 0))
    shelf(B, 5.25, 5.6, -2.6, 2.6, 2.2, facing=(-1, 0, 0))
    if not LOW["on"]:
        for a, b in spans:
            xm = (a + b) / 2
            for k in (-1, 1):
                xb = xm + k * 1.05
                whole(B, [[xb - .28, 2.0, z1 - .27], [xb + .28, 2.0, z1 - .27], [xb + .28, 3.2, z1 - .27], [xb - .28, 3.2, z1 - .27]], "banner")
    B.points["P_shop"] = (0, 0, .9)
    B.extras.update(size=[12, 8, 7], floor=.02, west="weapons", east="armour")
    B.col([0, eave / 2, z0 + t / 2], [W, eave, t])
    B.col([x0 + t / 2, eave / 2, 0], [t, eave, D])
    B.col([x1 - t / 2, eave / 2, 0], [t, eave, D])
    for x in cols_x:
        B.col([x, 1.0, z1 - .1], [.6, 2.0, .7])
    return B


def build_inn():
    B = Build("inn")
    W, D = 12, 8
    x0, x1, z0, z1 = -6, 6, -6, 2
    eave, mid, ridge = 5.9, 3.3, 8.85
    t = .35
    wall(B, [x0, 0, z1], [x1, 0, z1], 0, eave, t, arch_holes=[(5.0, 7.0, 0, 1.95, "round")])
    wall(B, [x1, 0, z0], [x0, 0, z0], 0, eave, t)
    wall(B, [x0, 0, z0], [x0, 0, z1], 0, eave, t)
    wall(B, [x1, 0, z1], [x1, 0, z0], 0, eave, t)
    # the floor band between the storeys, corner posts, eave timbers
    for a, b, n_out in (([x0, mid, z1], [x1, mid, z1], (0, 0, 1)), ([x1, mid, z0], [x0, mid, z0], (0, 0, -1)), ([x0, mid, z0], [x0, mid, z1], (-1, 0, 0)),
                        ([x1, mid, z1], [x1, mid, z0], (1, 0, 0))):
        beam(B, a, b, .24, .08, n_out)
        beam(B, np.array(a) + [0, eave - mid - .1, 0], np.array(b) + [0, eave - mid - .1, 0], .2, .07, n_out)
    for x in (x0, x1):
        for z in (z0, z1):
            for out in ((0, 0, 1 if z > 0 else -1), (1 if x > 0 else -1, 0, 0)):
                beam(B, [x, .45, z], [x, eave - .2, z], .22, .08, out, ends=False)
    X, Z = np.array([1.0, 0, 0]), np.array([0, 0, 1.0])
    for (u, v, w, h) in ((-3.7, 1.0, 1.4, 1.9), (3.7, 1.0, 1.4, 1.9)):
        window(B, [x0, 0, z1], X, Z, u + 6, v, w, h)
    for u in (-3.6, 0, 3.6):
        window(B, [x0, 0, z1], X, Z, u + 6, 4.0, 1.3, 1.55, flower=True)
    for u in (-2.0, 2.0):
        window(B, [x0, 0, z0], Z, -X, u + 4, 1.0, 1.35, 1.85)
        window(B, [x1, 0, z1], -Z, X, u + 4, 1.0, 1.35, 1.85)
    for u in (-2.6, 0, 2.6):
        window(B, [x0, 0, z0], Z, -X, u + 4, 4.0, 1.3, 1.55, flower=True)
        window(B, [x1, 0, z1], -Z, X, u + 4, 4.0, 1.3, 1.55, flower=True)
        window(B, [x1, 0, z0], -X, -Z, u + 6, 4.0, 1.3, 1.55)
    gable_roof(B, x0, x1, z0, z1, eave, ridge, along="z", over=.5)
    chimney(B, -3.6, -4.2, eave, ridge + .3)
    # porch over the door: two posts, a small tiled gable
    for x in (-1.35, 1.35):
        column(B, [x, 0, z1 + .9], 0, 2.6, .13, n=8)
    box(B, [-1.6, 2.6, z1], [1.6, 2.78, z1 + 1.15], "wood", (2, .5), faces="xXyYZ")
    porch = Build("porch")
    gable_roof(porch, -.67, .67, -1.6, 1.6, 2.78, 3.55, along="x", over=.15, gable_chart="marble", timber=False, thick=.1)
    for (nd, mt), p in porch.parts.items():
        dst = B.part(nd, mt)
        base = len(dst.p)
        dst.p += [np.array([q[2], q[1], -q[0] + z1 + .55]) for q in p.p]
        for f, uv, ch in zip(p.f, p.uv, p.chart):
            dst.face([base + i for i in f], uv, ch)
    door_leaf(B, [-1.0, 0, z1 - t / 2], X, Z, 1.0, 2.4, arch=False, node_suffix="L", open_angle=95)
    door_leaf(B, [1.0, 0, z1 - t / 2], -X, Z, 1.0, 2.4, arch=False, node_suffix="R", open_angle=95)
    # inside: floor, the ceiling of the ground storey, stairs up on the west, a bench, the front desk (P) and a shelf
    rect(B, [x0 + t, .02, z1 - t], X, -Z, W - 2 * t, D - 2 * t, "planks", (2, 2))
    rect(B, [x0 + t, mid - .02, z0 + t], X, Z, W - 2 * t, D - 2 * t, "planks", (2, 2))
    for i in range(10 if not LOW["on"] else 6):
        n = 10 if not LOW["on"] else 6
        r = mid / n
        box(B, [-4.3, i * r, z0 + t + .02], [-3.1, (i + 1) * r, z0 + t + 2.6 - i * 2.6 / n], "planks", (2, 2), faces="xXYZ")
        B.col([-3.7, (i + .5) * r, z0 + t + (2.6 - i * 2.6 / n) / 2], [1.2, r, 2.6 - i * 2.6 / n])
    box(B, [-5.6, 0, -5.4], [-5.0, .48, -3.2], "wood", (2, .5))
    B.col([-5.3, .25, -4.3], [.6, .5, 2.2])
    box(B, [1.0, 0, -3.35], [4.9, 1.05, -2.75], "wood", (2, .5))
    box(B, [.95, 1.05, -3.4], [4.95, 1.13, -2.7], "planks", (2, 2), faces="xXYzZ")
    B.col([2.95, .55, -3.05], [3.9, 1.1, .6])
    shelf(B, 5.05, 5.6, -5.5, -3.2, 2.3, facing=(-1, 0, 0))
    # the front garden: two beds by the 2 m path
    for xa, xb in ((-5.6, -1.1), (1.1, 5.6)):
        box(B, [xa, 0, 2.4], [xb, .35, 5.6], "stone", (2, 2), faces="xXzZ")
        rect(B, [xa, .35, 5.6], X, -Z, xb - xa, 3.2, "hedge", (2, 2))
        B.col([(xa + xb) / 2, .2, 4.0], [xb - xa, .4, 3.2])
    rect(B, [-1.1, .015, 6.0], X, -Z, 2.2, 4.0, "cobble", (2, 2))
    B.points["P_inn"] = (2.95, 0, -2.1)
    B.extras.update(size=[12, 12, 9], floor=.02, upstairs="guest rooms (not walkable)")
    B.col([0, eave / 2, z0 + t / 2], [W, eave, t])
    B.col([x0 + t / 2, eave / 2, -2], [t, eave, D])
    B.col([x1 - t / 2, eave / 2, -2], [t, eave, D])
    B.col([-3.5, eave / 2, z1 - t / 2], [5, eave, t])
    B.col([3.5, eave / 2, z1 - t / 2], [5, eave, t])
    B.col([0, (eave + 2.9) / 2, z1 - t / 2], [2, eave - 2.9, t])
    return B


def build_gate():
    B = Build("gate")
    X, Z = np.array([1.0, 0, 0]), np.array([0, 0, 1.0])
    base = .45
    # the paved ground of the plaza piece
    rect(B, [-5, .01, 2.5], X, -Z, 10, 5, "cobble", (2, 2))
    # dais and three steps
    box(B, [-2.66, 0, -1.0], [2.66, base, 1.0], "marble", (1, 1), faces="xXYz")
    steps(B, -2.75, 2.75, 1.6, .2, .15, 3, chart="marble", col=True, back=1.0)
    B.col([0, base / 2, 0], [5.32, base, 2.0])
    if not LOW["on"]:
        whole(B, [[-1.0, base + .012, 1.0], [1.0, base + .012, 1.0], [1.0, base + .012, -1.0], [-1.0, base + .012, -1.0]], "rune", "Main", "crystal")
    # piers with columns front and back, the pointed arch over them, 2 m deep
    sp, top_pier = 4.0, 4.0
    for s in (-1, 1):
        x_in, x_out = s * 2.0, s * 2.66
        box(B, [min(x_in, x_out), base, -.8], [max(x_in, x_out), top_pier, .8], "marble", (1, 1), faces="xXzZ")
        for z in (-.95, .95):
            column(B, [s * 2.33, 0, z], base, top_pier, .25)
        B.col([s * 2.33, top_pier / 2, 0], [.8, top_pier, 2.2])
    inner = arch_curve(-2.0, 2.0, sp, "pointed", seg(14), rise=2.85)
    outer = arch_curve(-2.66, 2.66, sp, "pointed", seg(14), rise=3.6)
    for zf, nz in ((.8, 1), (-.8, -1)):
        o = np.array([0, 0, zf])
        ux = X * nz
        for i in range(len(inner) - 1):
            a, b, c, d = inner[i], inner[i + 1], outer[i + 1], outer[i]
            q = [np.array([p[0] * nz, p[1]]) for p in (a, b, c, d)]
            area = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1])
            tiled(B, o, ux, UP, q if area > 0 else q[::-1], "marble", (1, 1))
    for cur, sgn in ((inner, -1), (outer, 1)):
        for a, b in zip(cur, cur[1:]):
            A, Bq = np.array([a[0], a[1], .8]), np.array([b[0], b[1], .8])
            pts = [A, Bq, Bq - [0, 0, 1.6], A - [0, 0, 1.6]]
            whole(B, pts if sgn > 0 else pts[::-1], "trim")
    for zf, nz in ((.8, 1.0), (-.8, -1.0)):
        ring_band(B, np.array([0, 0, zf]), X * nz, UP, Z * nz, [np.array([p[0] * nz, p[1]]) for p in outer], .22, .06, "trim")
    # pinnacles on the outer springs and a crystal at the crown
    for s in (-1, 1):
        prism(B, [s * 2.95, top_pier, 0], [s * 2.95, top_pier + 1.5, 0], .26, 4, "marble", caps=(True, False), r_top=.02, phase=math.pi / 4)
        box(B, [s * 2.95 - .3, top_pier - .1, -.3], [s * 2.95 + .3, top_pier, .3], "marble", (1, 1), faces="xXYzZ")
    apex = max(q[1] for q in outer)
    crystal(B, [0, apex - 1.0, .85], 1.4, .26)
    crystal(B, [0, apex - .15, 0], .9, .22)
    # the portal sheet in the arch
    outline = [np.array([-2.0, base]), np.array([2.0, base])] + inner[::-1]
    for zz, rev in ((.02, False), (-.02, True)):
        pts = [np.array([q[0], q[1], zz]) for q in outline]
        uv = [((q[0] + 2) / 4, 1 - (q[1] - base) / (max(p[1] for p in inner) - base)) for q in outline]
        B.face(pts[::-1] if rev else pts, uv[::-1] if rev else uv, "portal", "Portal", "portal")
    # the crystal pillars 8 m apart on carved plinths
    for s in (-1, 1):
        plinth_block(B, [s * 4.0, 0, .2], 1.1, 1.25)
        crystal(B, [s * 4.0, 1.25, .2], 4.1, .38)
        B.col([s * 4.0, 2.6, .2], [1.25, 5.3, 1.25])
    B.points["P_gate"] = (0, base, 0)
    B.extras.update(size=[10, 5, 8], floor=base, arrival=[0, base, 0], portalNode="Portal")
    return B


def build_stele():
    B = Build("stele")
    X, Z = np.array([1.0, 0, 0]), np.array([0, 0, 1.0])
    # R18：原 6x5 鋪石方塊與廣場鋪面色差成淺色方塊，移除（廣場已有鋪面）
    box(B, [-.8, 0, -.45], [.8, .22, .45], "rough", (2, 2), faces="xXYzZ")
    # the stele: 1.6 wide, 0.5 thick, a round top to 2.6 m
    w, t, y0, H = 1.6, .5, .22, 2.6
    spring = H - w / 2
    cur = arch_curve(-w / 2, w / 2, spring, "round", seg(12))
    outline = [np.array([-w / 2, y0]), np.array([w / 2, y0])] + cur[::-1]
    for zf, rev in ((t / 2, False), (-t / 2, True)):
        pts = [np.array([q[0], q[1], zf]) for q in outline]
        uv = [((q[0] + w / 2) / w, 1 - (q[1] - y0) / (H - y0)) for q in outline]
        B.face(pts[::-1] if rev else pts, uv[::-1] if rev else uv, "stele" if not rev else "stoneface")
    rim = [np.array([-w / 2, y0])] + cur + [np.array([w / 2, y0])]
    for a, b in zip(rim, rim[1:]):
        A, Bq = np.array([a[0], a[1], t / 2]), np.array([b[0], b[1], t / 2])
        B.face([A, Bq, Bq - [0, 0, t], A - [0, 0, t]], [(0, 1), (1, 1), (1, 0), (0, 0)], "rough")
    # flower boxes at both ends of the base
    for s in (-1, 1):
        xa, xb = (s * .8, s * 1.4) if s > 0 else (s * 1.4, s * .8)
        box(B, [xa, 0, -.7], [xb, .35, .7], "rough", (2, 2), faces="xXzZ")
        rect(B, [xa, .35, .7], X, -Z, xb - xa, 1.4, "hedge", (2, 2))
        B.col([(xa + xb) / 2, .2, 0], [xb - xa, .4, 1.4])
    B.col([0, 1.3, 0], [1.7, 2.6, .9])
    B.points["P_stele"] = (2.0, 0, 0)
    B.extras.update(size=[6, 5, 2.6], walkAround=True)
    return B


def build_grotto():
    B = Build("grotto")
    X, Z = np.array([1.0, 0, 0]), np.array([0, 0, 1.0])
    W, Hw, t = 14, 8.2, 2.0
    sill = .6
    # the cut-stone front, 2 m thick, the pointed doorway 5 m clear through it
    wall(B, [-7, 0, 1.0], [7, 0, 1.0], 0, Hw, t, chart="grey", inner="grey", arch_holes=[(4.5, 9.5, sill, 4.4, "pointed")], plinth=0, reveal="grey", inside=True)
    box(B, [-7, Hw - .25, .9], [7, Hw, 1.18], "marble", (1, 1), faces="xXYyZ")
    rect(B, [-7, 0, -1.0], Z, UP, 2.0, Hw, "grey", (2, 2))
    rect(B, [7, 0, 1.0], -Z, UP, 2.0, Hw, "grey", (2, 2))
    rect(B, [-7, Hw, 1.0], X, -Z, 14, 2.0, "grey", (2, 2))
    inner = arch_curve(-2.5, 2.5, 4.4, "pointed", seg(14), rise=3.9)
    outer = [np.array([q[0] * 1.17, 4.4 + (q[1] - 4.4) * 1.17]) for q in inner]
    ring_band(B, np.array([0, 0, 1.0]), X, UP, Z, inner, .55, .08, "trim")
    for s in (-1, 1):
        column(B, [s * 2.75, 0, 1.25], sill, 4.4, .22)
    apex = max(q[1] for q in inner)
    crystal(B, [0, apex + .05, 1.15], 1.2, .3)
    # blind arched niches on either side
    for s in (-1, 1):
        u = 7 + s * 4.6
        o = np.array([-7, 0, 1.0])
        cur = arch_curve(u - .95, u + .95, 5.5, "round", seg(10))
        outline = [np.array([u - .95, 2.2]), np.array([u + .95, 2.2])] + cur[::-1]
        pts = [o + X * q[0] + UP * q[1] + Z * .015 for q in outline]
        B.face(pts, [((q[0] - u + .95) / 1.9, 1 - (q[1] - 2.2) / 4.25) for q in outline], "niche")
        ring_band(B, o + Z * .015, X, UP, Z, [np.array([u - .95, 2.2])] + cur + [np.array([u + .95, 2.2])], .16, .06, "trim")
    # steps up to the sill, the threshold through the wall
    steps(B, -2.6, 2.6, 2.5, .3, .12, 5, chart="grey", col=True, back=1.0)
    box(B, [-2.5, 0, -1.0], [2.5, sill, 1.0], "grey", (2, 2), faces="Y")
    B.col([0, sill / 2, 0], [5.0, sill, 2.0])
    # crystal lamps on plinths before the steps
    for s in (-1, 1):
        plinth_block(B, [s * 4.0, 0, 1.6], .8, 1.1)
        crystal(B, [s * 4.0, 1.1, 1.6], 1.9, .26)
        B.col([s * 4.0, 1.5, 1.6], [.95, 3.0, .95])
    # the hill the grotto is cut into: rocks over and beside the front
    if True:
        rocks = [((-6.2, 8.6, -.4), (2.2, 1.4, 1.8)), ((-2.2, 9.2, -.6), (2.4, 1.3, 1.9)), ((2.4, 9.0, -.5), (2.6, 1.4, 1.8)), ((6.3, 8.4, -.3), (2.0, 1.5, 1.7)),
                 ((-7.6, 3.5, -.2), (1.4, 3.8, 1.6)), ((7.6, 3.8, -.2), (1.4, 4.0, 1.6))]
        for i, (c, r_) in enumerate(rocks if not LOW["on"] else rocks[::2]):
            lump_rock(B, c, r_, 11 + i)
    B.col([-4.75, Hw / 2, 0], [4.5, Hw, 2.0])
    B.col([4.75, Hw / 2, 0], [4.5, Hw, 2.0])
    B.points["P_grotto"] = (0, sill, 0)
    B.extras.update(size=[14, 8, 10], floor=sill, passage=dict(x=[-2.5, 2.5], z=[-1.0, 1.0], y=sill), yieldSide="west (-x)")
    return B


def build_bridge():
    B = Build("bridge")
    X, Z = np.array([1.0, 0, 0]), np.array([0, 0, 1.0])
    deck = .9
    L = 8.0
    # the walkway 5 m clear between two water channels 3 m each, pieces join every 8 m along z
    box(B, [-2.6, 0, -L / 2], [2.6, deck, L / 2], "stone", (2, 2), faces="Y")
    for s in (-1, 1):
        xa, xb = sorted((s * 2.6, s * 2.85))
        box(B, [xa, 0, -L / 2], [xb, deck + .25, L / 2], "stone", (2, 2), faces="xXY")
        xa, xb = sorted((s * 5.75, s * 6.0))
        box(B, [xa, 0, -L / 2], [xb, deck + .3, L / 2], "stone", (2, 2), faces="xY" if s > 0 else "XY")
        xa, xb = sorted((s * 2.85, s * 5.75))
        rect(B, [xa, .5, L / 2], X, -Z, xb - xa, L, "water", (2, 2), node="Main", mat="water")
        # the outer face, with two culverts showing on it
        o = np.array([s * 6.0, 0, L / 2 if s > 0 else -L / 2])
        ux = -Z if s > 0 else Z
        tiled(B, o, ux, UP, [(0, 0), (L, 0), (L, deck + .3), (0, deck + .3)], "stone", (2, 2), holes=[(1.3, 2.7, 0, 1.1), (5.3, 6.7, 0, 1.1)])
        for c0 in (1.3, 5.3):
            cur = arch_curve(c0, c0 + 1.4, .4, "round", seg(6))
            spandrels(B, o, ux, UP, c0, c0 + 1.4, cur, 1.1, "stone", (2, 2))
            outline = [np.array([c0, 0]), np.array([c0 + 1.4, 0])] + cur[::-1]
            B.face([o + ux * q[0] + UP * q[1] - np.array([s, 0, 0]) * .25 for q in outline], [((q[0] - c0) / 1.4, 1 - q[1] / 1.1) for q in outline], "niche")
    # the cross arcade in the middle of the piece: a big arch over the walk and small ones over the channels
    t = .9
    wall(B, [-6, 0, t / 2], [6, 0, t / 2], deck, 7.0, t, chart="stone", inner="stone", plinth=0, reveal="trim",
         arch_holes=[(.25, 3.3, deck, deck + 2.5, "round"), (3.55, 8.45, deck, deck + 3.2, "round"), (8.7, 11.75, deck, deck + 2.5, "round")])
    box(B, [-6.1, 6.85, -t / 2 - .1], [6.1, 7.0, t / 2 + .1], "marble", (1, 1), faces="xXYyzZ")
    for s in (-1, 1):
        rect(B, [s * 6, deck, t / 2 if s > 0 else -t / 2], -Z if s > 0 else Z, UP, t, 7.0 - deck, "stone", (2, 2))
        for zf in (t / 2 + .18, -t / 2 - .18):
            column(B, [s * 2.68, deck, zf], deck, deck + 2.5, .17)
    for zf, nz in ((t / 2, 1.0), (-t / 2, -1.0)):
        for (a, b, sp) in ((.25, 3.3, 2.5), (3.55, 8.45, 3.2), (8.7, 11.75, 2.5)):
            cur = arch_curve(a - 6, b - 6, deck + sp, "round", seg(10))
            ring_band(B, np.array([0, 0, zf]), X * nz, UP, Z * nz, [np.array([q[0] * nz, q[1]]) for q in cur], .3, .05, "trim")
    for s in (-1, 1):
        B.col([s * 2.72, deck + 3, 0], [.35, 6.0, t])
        B.col([s * 5.88, 3.5, 0], [.25, 7, L])
        B.col([s * 2.72, deck + .12, 0], [.25, .25, L])
    B.col([0, deck / 2, 0], [5.2, deck, L])
    B.points["P_bridge"] = (-1.9, deck, 3.0)
    B.extras.update(size=[12, 8, 7], floor=deck, joinEvery=[0, 0, 8], note="pieces join along z every 8 m; no rail at the joins")
    return B


BUILDINGS = {"gate": build_gate, "stele": build_stele, "shop": build_shop, "inn": build_inn, "house-a": build_house_a, "house-b": build_house_b,
             "grotto": build_grotto, "bridge": build_bridge}
LIMIT = {"gate": 9000, "inn": 9000}


# =====================================================================
# the shared picture
# =====================================================================

def tor(u, v, scale=1.0):
    """Points on a ring torus, so noise on them repeats across the tile both ways."""
    a, b = TAU * u, TAU * v
    R, r = 1.0, .45
    return np.c_[(R + r * np.cos(b)) * np.cos(a), (R + r * np.cos(b)) * np.sin(a), r * np.sin(b)] * scale


def tn(u, v, freq, seed=0, octaves=3):
    return fbm(tor(u, v, freq), 1.0, seed, octaves)


def blocks(u, v, rows, cols, mortar=.012, seed=0):
    """Running-bond blocks that repeat in the tile: (mortar 0..1, a random 0..1 for each block)."""
    r = np.floor(v * rows)
    x = u * cols + (r % 2) * .5
    c = np.floor(x)
    fu, fv = x % 1, (v * rows) % 1
    d = np.minimum(np.minimum(fu, 1 - fu) / cols, np.minimum(fv, 1 - fv) / rows)
    rnd = kit._hash(np.c_[c % cols, r % rows, np.zeros_like(r)].astype(np.int64), seed)
    return smooth(mortar, mortar * .35, d), rnd


def paint_plaster(p, n, u, v):
    k = tn(u, v, 3.0, 1)
    out = mix(hexc("F3E9D4"), hexc("E8DABD"), smooth(.35, .8, k))
    out = mix(out, hexc("FAF4E6"), smooth(.55, .35, tn(u, v, 7.0, 3)) * .3)
    return mix(out, hexc("D8C6A2"), smooth(.74, .82, tn(u, v, 11.0, 5)) * .25)


def paint_stone(p, n, u, v):
    edge, rnd = blocks(u, v, 4, 3, .010, 2)
    base = mix(hexc("E3D7BF"), hexc("CBB99A"), rnd * .8 + .2 * tn(u, v, 6.0, 4))
    base = mix(base, hexc("F1E9D8"), smooth(.6, .8, tn(u, v, 9.0, 6)) * .35)
    return mix(base, hexc("8C7B62"), edge * .85)


def paint_rough(p, n, u, v):
    edge, rnd = blocks(u, v, 3, 2, .012, 7)
    base = mix(hexc("B9B5AA"), hexc("8F8C83"), rnd * .7 + .3 * tn(u, v, 5.0, 8))
    moss = smooth(.62, .70, tn(u, v, 3.0, 9))
    base = mix(base, hexc("6E8A44"), moss * .7)
    return mix(base, hexc("4E4B44"), edge * .8)


def paint_grey(p, n, u, v):
    edge, rnd = blocks(u, v, 4, 2, .010, 12)
    base = mix(hexc("D7D3C8"), hexc("ABA79C"), rnd * .7 + .3 * tn(u, v, 6.0, 13))
    base = mix(base, hexc("7E9A5A"), smooth(.66, .74, tn(u, v, 3.0, 14)) * .6)
    return mix(base, hexc("6A665E"), edge * .8)


def paint_marble(p, n, u, v):
    k = tn(u, v, 2.5, 21)
    out = mix(hexc("F7F3EA"), hexc("E2DACB"), smooth(.4, .8, k))
    vein = smooth(.025, .0, np.abs(tn(u, v, 4.0, 22, 2) - .5))
    return mix(out, hexc("CFC6B4"), vein * .5)


def paint_trim(p, n, u, v):
    out = paint_marble(p, n, u, v)
    joint = smooth(.03, .0, np.minimum(u * 4 % 1, 1 - u * 4 % 1))
    groove = smooth(.06, .02, np.abs(v - .30)) + smooth(.06, .02, np.abs(v - .72))
    out = mix(out, hexc("B7AC98"), np.clip(joint + groove * .7, 0, 1) * .8)
    return mix(out, hexc("FFFFFF"), smooth(.15, .0, v) * .3)


def paint_flute(p, n, u, v):
    out = paint_marble(p, n, u, v)
    f = np.abs(np.sin(u * 12 * math.pi))
    return mix(hexc("C9BFAD"), out, smooth(.15, .6, f))


def paint_capital(p, n, u, v):
    out = paint_marble(p, n, u, v)
    leaf = np.abs(np.sin(u * 8 * math.pi)) * (1 - v)
    out = mix(out, hexc("CBBFA8"), smooth(.55, .35, leaf) * smooth(1, .4, v))
    return mix(out, hexc("B4A890"), smooth(.05, .0, np.abs(v - .35)) * .6)


def paint_relief(p, n, u, v):
    out = paint_marble(p, n, u, v)
    border = smooth(.07, .04, np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)))
    x, y = (u - .5) * 2, (v - .5) * 2
    leaf = np.exp(-((np.abs(x) - .25 * (1 - np.abs(y))) / .08) ** 2) * (np.abs(y) < .8)
    stem = np.exp(-(x / .05) ** 2) * (np.abs(y) < .85)
    out = mix(out, hexc("C8BDA8"), np.clip(border * .7 + leaf * .7 + stem * .6, 0, 1))
    return out


def paint_roof(p, n, u, v):
    rows, cols = 8, 6
    r = np.floor(v * rows)
    off = (r % 2) * .5
    fu, fv = (u * cols + off) % 1, (v * rows) % 1
    c = np.floor(u * cols + off)
    rnd = kit._hash(np.c_[c % cols, r % rows, np.zeros_like(r)].astype(np.int64), 31)
    base = mix(hexc("D2693E"), hexc("A9472A"), rnd * .8)
    base = mix(base, hexc("E58A55"), smooth(.6, .9, rnd) * .4)
    # each row: the round lip of the tile lower down is lighter, its upper part in the shadow of the row over it
    lip = np.sqrt(np.clip(1 - ((fu - .5) * 2) ** 2, 0, 1))
    base = mix(base, hexc("F09A62"), smooth(.55, .95, fv) * lip * .45)
    base = mix(base, hexc("6E2A18"), smooth(.25, .0, fv) * .75)
    base = mix(base, hexc("7A321C"), smooth(.06, .0, np.minimum(fu, 1 - fu)) * .6)
    return mix(base, hexc("6E8A44"), smooth(.72, .80, tn(u, v, 3.0, 33)) * .5)


def paint_roofcap(p, n, u, v):
    return mix(hexc("B5532F"), hexc("8E3A22"), smooth(.3, .7, tn(u, v, 5.0, 34)))


def paint_wood(p, n, u, v):
    g = np.sin((v * 9 + tn(u, v, 2.0, 41) * 2.5) * math.pi)
    out = mix(hexc("6B4529"), hexc("4A2E19"), smooth(-.3, .8, g))
    return mix(out, hexc("845A36"), smooth(.6, .9, tn(u, v, 6.0, 42)) * .4)


def paint_planks(p, n, u, v):
    rows = 8
    r = np.floor(v * rows)
    fv = (v * rows) % 1
    rnd = kit._hash(np.c_[r % rows, np.zeros_like(r), np.zeros_like(r)].astype(np.int64), 51)
    out = mix(hexc("9B6B40"), hexc("7A5030"), rnd)
    out = mix(out, hexc("5A3A22"), smooth(.08, .0, np.minimum(fv, 1 - fv)))
    joint = smooth(.01, .0, np.abs(((u + rnd * .7) % .5) - .25) - .245 + .01)
    return mix(out, hexc("4A2E19"), joint * .6)


def paint_door(p, n, u, v):
    planks = np.abs(np.sin(u * 5 * math.pi))
    out = mix(hexc("5A3820"), hexc("7E5432"), smooth(.05, .3, planks))
    out = mix(out, hexc("3C2414"), smooth(.07, .03, np.minimum(np.minimum(u, 1 - u), v)) * .8)
    for vv in (.35, .78):
        out = mix(out, hexc("3A3A40"), smooth(.03, .015, np.abs(v - vv)) * (u < .75))
    ring = np.hypot((u - .78) * 1.0, (v - .55) * .6)
    return mix(out, hexc("2E2E33"), smooth(.05, .035, np.abs(ring - .04)))


def paint_window(p, n, u, v):
    glass = mix(hexc("2F5D74"), hexc("15384C"), v)
    glass = mix(glass, hexc("9FD3E8"), smooth(.08, .0, np.abs(u - v * .6 - .15)) * .6 + smooth(.05, .0, np.abs(u - v * .6 - .35)) * .35)
    frame = smooth(.07, .05, np.minimum(np.minimum(u, 1 - u), 1 - v))
    mull = smooth(.035, .02, np.abs(u - .5)) + smooth(.03, .015, np.abs(v - .45))
    return mix(glass, hexc("F2ECE0"), np.clip(frame + mull, 0, 1))


def paint_flowers(p, n, u, v):
    out = mix(hexc("3E6E2C"), hexc("6E9A3A"), smooth(.3, .7, tn(u, v, 6.0, 61)))
    blob = noise(np.c_[u * 18, v * 9, np.zeros_like(u)], 1.0, 62)
    red = smooth(.68, .74, blob)
    out = mix(out, hexc("D8282C"), red)
    out = mix(out, hexc("FFD24A"), smooth(.70, .76, noise(np.c_[u * 18 + 5, v * 9, np.zeros_like(u)], 1.0, 63)) * (1 - red))
    return out


def paint_hedge(p, n, u, v):
    out = mix(hexc("2F5A24"), hexc("5C8E36"), smooth(.35, .7, tn(u, v, 8.0, 71)))
    red = smooth(.70, .75, tn(u, v, 14.0, 72, 2))
    out = mix(out, hexc("D9302E"), red)
    return mix(out, hexc("FFD43F"), smooth(.71, .76, tn(u, v, 14.0, 73, 2)) * (1 - red))


def paint_cobble(p, n, u, v):
    cells = 5
    q = np.c_[u * cells, v * cells]
    best, second = np.full(len(u), 9.0), np.full(len(u), 9.0)
    owner = np.zeros(len(u))
    base = np.floor(q)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            c = base + [dx, dy]
            ci = np.c_[c[:, 0] % cells, c[:, 1] % cells, np.zeros(len(u))].astype(np.int64)
            jit = np.c_[kit._hash(ci, 81), kit._hash(ci, 82)] * .7 + .15
            d = np.hypot(*(q - (c + jit)).T)
            closer = d < best
            second = np.where(closer, best, np.minimum(second, d))
            owner = np.where(closer, kit._hash(ci, 83), owner)
            best = np.minimum(best, d)
    gap = smooth(.10, .02, second - best)
    out = mix(hexc("D4C6AE"), hexc("A99A82"), owner)
    out = mix(out, hexc("E9DFCC"), smooth(.4, .0, best) * .4)
    return mix(out, hexc("6E6656"), gap)


def paint_crystal(p, n, u, v):
    face = np.abs(((u * 6) % 1) - .5) * 2
    out = mix(hexc("EAF8FF"), hexc("8FD0F0"), smooth(.0, 1, face) * .7 + v * .3)
    out = mix(out, hexc("FFFFFF"), smooth(.9, 1, 1 - face) * .7)
    return mix(out, hexc("5AB4E6"), smooth(.6, 1, v) * .4)


def paint_portal(p, n, u, v):
    x, y = u - .5, v - .6
    r = np.hypot(x * 1.6, y)
    a = np.arctan2(y, x)
    swirl = np.sin(a * 3 + r * 18 + tn(u, v, 2.0, 91) * 4)
    out = mix(hexc("1E7CC8"), hexc("58D6FF"), smooth(-.4, .9, swirl))
    out = mix(out, hexc("E8FCFF"), smooth(.85, 1, swirl) * .7)
    streak = smooth(.04, .0, np.abs(np.sin(u * 7 + v * 3 + tn(u, v, 3.0, 92) * 3)) - .0) * .0
    return mix(out, hexc("BFF4FF"), smooth(.3, .5, r) * .3 + streak)


def paint_rune(p, n, u, v):
    r = np.hypot(u - .5, v - .5) * 2
    a = np.arctan2(v - .5, u - .5)
    out = mix(hexc("DCE8EE"), hexc("9FC8DA"), smooth(.2, .9, r))
    for rr in (.55, .82, .95):
        out = mix(out, hexc("3FC6F2"), smooth(.025, .0, np.abs(r - rr)))
    marks = smooth(.3, .1, np.abs(np.sin(a * 12))) * (np.abs(r - .69) < .06)
    out = mix(out, hexc("2BA9DE"), marks)
    return mix(out, hexc("FFFFFF"), (r > 1) * 1.0)


def paint_stele(p, n, u, v):
    out = mix(hexc("C9C7BE"), hexc("A6A398"), smooth(.3, .8, tn(u, v, 4.0, 101)))
    out = mix(out, hexc("7F9A52"), smooth(.68, .76, tn(u, v, 3.0, 102)) * smooth(.6, 1, v) * .7)
    x, y = (u - .5), v
    border = smooth(.03, .0, np.abs(np.minimum(np.minimum(u, 1 - u), 1 - v) - .08))
    # an eight-point star at the top, a tree below
    sx, sy = x / .13, (y - .24) / .13
    ang = np.arctan2(sy, sx)
    star = np.hypot(sx, sy) < (.35 + .65 * np.abs(np.cos(ang * 4)) ** 6)
    trunk = (np.abs(x) < .025 + .02 * smooth(.6, .85, y)) & (y > .45) & (y < .86)
    br = np.zeros_like(u)
    for k in range(5):
        y0 = .48 + k * .07
        sl = np.abs(x)
        br = np.maximum(br, smooth(.022, .008, np.abs((y0 - y) - sl * .55)) * (sl < .26 - .03 * k) * (y < y0 + .02))
    crown = smooth(.02, .0, np.abs(np.hypot(x / .30, (y - .58) / .17) - 1))
    carve = np.clip(border + star * 1.0 + trunk * 1.0 + br + crown * .8, 0, 1)
    out = mix(out, hexc("E4E2DA"), carve * .85)
    return mix(out, hexc("6E6B62"), smooth(.01, .0, np.abs(carve - .5) - .45) * .0)


def paint_stoneface(p, n, u, v):
    return mix(hexc("C3C0B6"), hexc("9F9C92"), smooth(.3, .8, tn(u, v, 4.0, 111)))


def paint_water(p, n, u, v):
    k = tn(u, v, 4.0, 121)
    out = mix(hexc("2FB3B9"), hexc("1D8C9C"), smooth(.3, .8, k))
    foam = smooth(.05, .0, np.abs(np.sin((v * 3 + tn(u, v, 2.0, 122) * 1.4) * math.pi * 2)) - .0) * 0 + smooth(.72, .8, tn(u, v * 1, 9.0, 123))
    return mix(out, hexc("D8F6F4"), foam * .7)


def paint_niche(p, n, u, v):
    out = mix(hexc("2E2A26"), hexc("4A443C"), smooth(1, .2, v))
    return mix(out, hexc("5E574C"), smooth(.3, .7, tn(u, v, 4.0, 131)) * .3)


def paint_cloth(p, n, u, v):
    out = mix(hexc("8C2E2A"), hexc("B8473C"), smooth(.3, .7, tn(u, v, 5.0, 141)))
    return mix(out, hexc("F0E6D2"), smooth(.12, .08, np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))))


def paint_banner(p, n, u, v):
    out = mix(hexc("23407E"), hexc("2F55A0"), smooth(.2, .8, u))
    edge = smooth(.08, .05, np.minimum(u, 1 - u)) + smooth(.06, .03, v)
    out = mix(out, hexc("D9B44A"), np.clip(edge, 0, 1))
    tail = (v > .82) & (np.abs(u - .5) * 2 < (1 - v) / .18)
    out = np.where(((v > .82) & ~tail)[:, None], hexc("23407E") * .6, out)
    star = np.hypot((u - .5) * 1.6, v - .45) < .1
    return mix(out, hexc("E8CF6A"), star * 1.0)


def paint_goods(p, n, u, v):
    out = mix(hexc("6B4529"), hexc("55361F"), smooth(.3, .7, tn(u, v, 3.0, 151)))
    for k in range(5):
        c = .1 + k * .2
        blade = (np.abs(u - c) < .018) & (v < .8) & (v > .12)
        guard = (np.abs(v - .7) < .02) & (np.abs(u - c) < .06)
        out = np.where((blade | guard)[:, None], hexc("C9CED6") if k % 2 else hexc("B8BEC8"), out)
        shield = (np.hypot((u - c) * 1.2, v - .35) < .07) & (k % 2 == 1)
        out = np.where(shield[:, None], hexc("2F55A0"), out)
    return out


def paint_dark(p, n, u, v):
    return mix(hexc("221E1A"), hexc("332C25"), u * 0 + .5)


def paint_rock(p, n, u, v):
    k = tn(u, v, 5.0, 161)
    out = mix(hexc("A9A59A"), hexc("7C786E"), smooth(.3, .8, k))
    out = mix(out, hexc("5E8A3A"), smooth(.62, .70, tn(u, v, 3.0, 162)) * .8)
    return out


CHARTS = [("plaster", 128, 128, paint_plaster), ("stone", 192, 192, paint_stone), ("rough", 128, 128, paint_rough), ("grey", 192, 192, paint_grey),
          ("marble", 96, 96, paint_marble), ("trim", 128, 32, paint_trim), ("flute", 96, 64, paint_flute), ("capital", 96, 48, paint_capital),
          ("relief", 96, 96, paint_relief), ("roof", 192, 192, paint_roof), ("roofcap", 32, 32, paint_roofcap), ("wood", 128, 32, paint_wood),
          ("planks", 128, 128, paint_planks), ("door", 96, 160, paint_door), ("window", 64, 96, paint_window), ("flowers", 128, 48, paint_flowers),
          ("hedge", 128, 128, paint_hedge), ("cobble", 160, 160, paint_cobble), ("crystal", 64, 96, paint_crystal), ("portal", 160, 224, paint_portal),
          ("rune", 128, 128, paint_rune), ("stele", 128, 208, paint_stele), ("stoneface", 64, 64, paint_stoneface), ("water", 128, 128, paint_water),
          ("niche", 64, 96, paint_niche), ("cloth", 64, 64, paint_cloth), ("banner", 64, 128, paint_banner), ("goods", 192, 96, paint_goods),
          ("dark", 16, 16, paint_dark), ("rock", 128, 128, paint_rock)]


def make_atlas():
    atlas = Atlas(1024)
    for name, w, h, fn in CHARTS:
        fn.flat = True
        atlas.chart(name, w, h, fn)
    atlas.pack()
    pic = atlas.paint([])
    WORK.mkdir(parents=True, exist_ok=True)
    paths = {}
    for s in (1024, 512):
        path = WORK / f"floor085_bld_{s}.jpg"
        kit.jpeg_bytes(pic, path, s, 92)
        paths[s] = path
    return atlas, paths


# =====================================================================
# into Blender and out as glTF
# =====================================================================

def to_blender(q):
    return (float(q[0]), float(-q[2]), float(q[1]))


def material(name, image, kind):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.interpolation = "Linear"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = .85 if kind == "main" else .2
    bsdf.inputs["Metallic"].default_value = 0
    if kind in ("crystal", "portal"):
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = .6 if kind == "crystal" else 1.4
    if kind == "portal":
        bsdf.inputs["Alpha"].default_value = .78
        try:
            m.surface_render_method = "BLENDED"
        except (AttributeError, TypeError):
            m.blend_method = "BLEND"
        m.use_backface_culling = False
    if kind == "water":
        bsdf.inputs["Roughness"].default_value = .15
    return m


def mesh_object(name, part, atlas, mat, parent):
    pts = [to_blender(q) for q in part.p]
    faces = [list(f) for f in part.f]
    me = bpy.data.meshes.new(name)
    me.from_pydata(pts, [], faces)
    me.validate(clean_customdata=False)
    uvl = me.uv_layers.new(name="UVMap")
    places = atlas.place(part)
    k = 0
    for poly, uv in zip(me.polygons, places):
        for li, (uu, vv) in zip(poly.loop_indices, uv):
            uvl.data[li].uv = (float(uu), float(1 - vv))
        k += 1
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = parent
    return ob


def write(B, atlas, image, path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    img = bpy.data.images.load(str(image))
    mats = {k: material(f"bld85_{k}", img, k) for k in ("main", "crystal", "portal", "water")}
    root = bpy.data.objects.new(f"bld_{B.name}", None)
    bpy.context.scene.collection.objects.link(root)
    title = "".join(w.capitalize() for w in B.name.split("-"))
    for (node, mat), part in B.parts.items():
        if not part.f:
            continue
        if node.startswith("Door"):
            continue
        mesh_object(f"{title}_{node}" + ("" if mat == "main" else f"_{mat.capitalize()}"), part, atlas, mats[mat], root)
    for d in B.doors:
        part = B.parts[(d["node"], "main")]
        ob = mesh_object(f"{title}_{d['node']}", part, atlas, mats["main"], root)
        # the leaf was drawn in its own frame (x along the leaf, y up, z through it): set it on the hinge, turned open inwards
        ux, nrm = unit(d["ux"]), unit(d["nrm"])
        th = math.radians(d["angle"])
        dv = math.cos(th) * ux - math.sin(th) * nrm
        ang = math.atan2(-dv[2], dv[0])
        ob.location = to_blender(d["hinge"])
        ob.rotation_mode = "XYZ"
        ob.rotation_euler = (0, 0, ang)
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
    ex = dict(B.extras)
    ex["collision"] = "nodes named COL_* are boxes to collide with; hide them"
    ex["doors"] = [f"{title}_{d['node']}" for d in B.doors]
    ex["triangles"] = B.triangles()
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


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    names = [a for a in args if a in BUILDINGS] or list(BUILDINGS)
    atlas, paths = make_atlas()
    OUT.mkdir(parents=True, exist_ok=True)
    for name in names:
        for low in (False, True):
            LOW["on"] = low
            B = BUILDINGS[name]()
            tris = B.triangles()
            limit = LIMIT.get(name, 6000)
            path = OUT / f"bld_{name}{'_low' if low else ''}.glb"
            write(B, atlas, paths[512 if low else 1024], path)
            print(f"BLD {name:8s} {'low ' if low else 'fine'} triangles {tris:5d} / {limit}  collision boxes {len(B.cols):2d}  bytes {path.stat().st_size}")
            if tris > limit:
                raise RuntimeError(f"{name}: {tris} triangles > {limit}")


if __name__ == "__main__":
    main()
