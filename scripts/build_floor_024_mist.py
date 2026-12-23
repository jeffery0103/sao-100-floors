"""Build mist.glb and mist_low.glb: the mist isles after the accepted sheets ($F024_WORK_DIR/concept-mist/isles.png
and plan.png). Willow isle in the middle, north, west and east isles, three timber bridges 2.6 m clear between their
rails, a small pier to the south and three bell buoys.

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_mist.py

The origin is the middle of the group, (1850, 950) on the floor map, at the water line. +X is east and +Y north in
Blender (glTF +X and -Z), so the game sets the root at (1850, water, -950) unturned. Bridge and pier decks are 1.25 m
above the water. The buoys are their own nodes (Buoy_A..C) on one mesh, so the game can let them bob.
mist_low.glb has the same nodes with fewer stones, fewer willow cards and plain bridges, for phones and far away."""
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector, noise as mnoise

sys.path.insert(0, str(Path(__file__).resolve().parent))
import floor_024_lakeworks as lw  # noqa: E402
from floor_024_lakeworks import Geo, box, cylinder, lathe, rope_path, trim_uv, rgb, ease, tau  # noqa: E402

DECK = 1.5
CLEAR = 2.6           # between the rails
BRIDGE_W = CLEAR + .3  # deck edge to deck edge
# name: centre, half axes, crown height
ISLES = {"Willow": ((0, 0), (12.5, 10.5), 2.5), "North": ((0, 22), (7.5, 5.8), 2.0),
         "West": ((-35, 0), (7.0, 6.3), 1.95), "East": ((35, 0), (7.0, 6.3), 1.95)}
# Bridges and the pier: from, to (both reach 1.8 m onto the land), width.
CROSSINGS = {"Bridge_West": ((-29.8, 0), (-10.7, 0), BRIDGE_W), "Bridge_East": ((10.7, 0), (29.8, 0), BRIDGE_W),
             "Bridge_North": ((0, 8.7), (0, 18.0), BRIDGE_W), "Pier_South": ((0, -8.7), (0, -20.0), 3.2)}
BUOYS = {"Buoy_A": (-13, -22), "Buoy_B": (0, -26), "Buoy_C": (13, -22)}
WILLOW_AT = (3.5, 2.8)
out_dir = lw.root / "docs/demos/floor-024"


# ---------- the shape of an isle ----------

def rim(name, theta):
    (cx, cy), (a, b), _ = ISLES[name]
    k = sum(ord(c) for c in name) * .37
    wob = 1 + .05 * np.sin(3 * theta + k) + .035 * np.sin(5 * theta + 2 * k) + .02 * np.sin(9 * theta + k)
    return np.stack([cx + a * np.cos(theta) * wob, cy + b * np.sin(theta) * wob], -1)


def landings(name):
    """Points where a crossing meets this isle."""
    (cx, cy), (a, b), _ = ISLES[name]
    pts = []
    for p0, p1, _ in CROSSINGS.values():
        for p in (p0, p1):
            d = (np.array(p) - [cx, cy]) / [a, b]
            if np.hypot(*d) < 1.15:
                pts.append(np.array(p, float))
    return pts


def ground(name, x, y):
    """Height of the turf at x, y inside the isle."""
    (cx, cy), (a, b), top = ISLES[name]
    f = np.hypot((x - cx) / a, (y - cy) / b)
    edge = 1.25
    z = edge + (top - edge) * (1 - np.clip(f, 0, 1) ** 2) ** .8
    z = z + .12 * np.array([mnoise.noise(Vector((px * .35, py * .35, 3.1))) for px, py in zip(np.ravel(x), np.ravel(y))]).reshape(np.shape(x))
    for p in landings(name):
        d = np.hypot(x - p[0], y - p[1])
        z = np.maximum(z, DECK - .06 - .08 * d) * (d < 4.5) + z * (d >= 4.5)
    return z


def turf(g, name, low):
    (cx, cy), (a, b), top = ISLES[name]
    segs, rings = (20, 4) if low else (40, 7)
    th = np.linspace(0, tau, segs, endpoint=False)
    edge = rim(name, th)
    grid = []
    for k in range(rings + 1):
        f = (k / rings) ** .8
        pts = np.array([cx, cy]) + (edge - [cx, cy]) * f * .985
        grid.append(np.c_[pts, ground(name, pts[:, 0], pts[:, 1])])
    s = 1 / 5.0
    centre = np.array([cx, cy, ground(name, np.array([cx]), np.array([cy]))[0]])
    for i in range(segs):
        j = (i + 1) % segs
        p0, p1 = grid[0][i], grid[0][j]
        g.face([centre, p0, p1], [(centre[0] * s, centre[1] * s), (p0[0] * s, p0[1] * s), (p1[0] * s, p1[1] * s)], "Grass", [1.02] * 3, True)
        for k in range(rings):
            q = [grid[k][i], grid[k + 1][i], grid[k + 1][j], grid[k][j]]
            sh = [1.0 - .12 * (k / rings), .88 - .12 * ((k + 1) / rings) + .12, .88 - .12 * ((k + 1) / rings) + .12, 1.0 - .12 * (k / rings)]
            g.face(q, [(p[0] * s, p[1] * s) for p in q], "Grass", sh, True)
    # The bank below the turf, down into the water, in rock. The boulders stand on it.
    outer = rim(name, th) * 1.0 + (rim(name, th) - [cx, cy]) * .06
    low_ring = np.c_[outer, np.full(segs, -.7)]
    top_ring = grid[-1]
    r = 1 / 2.2
    for i in range(segs):
        j = (i + 1) % segs
        q = [top_ring[i], low_ring[i], low_ring[j], top_ring[j]]
        run = [i * 1.3, i * 1.3, (i + 1) * 1.3, (i + 1) * 1.3]
        g.face(q, [(u * r, p[2] * r) for u, p in zip(run, q)], "Rock", [.9, .5, .5, .9], True)


# ---------- boulders ----------

_ico = {}


def ico(level):
    if level not in _ico:
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=level, radius=1.0)
        v = np.array([tuple(x.co) for x in bm.verts])
        f = [tuple(x.index for x in face.verts) for face in bm.faces]
        bm.free()
        _ico[level] = (v, f)
    return _ico[level]


def boulder(g, at, size, seed, level=1, turn=0.0, light=1.0):
    v, faces = ico(level)
    rng = np.random.default_rng(seed)
    sx, sy, sz = size
    c, s = math.cos(turn), math.sin(turn)
    p = []
    for x, y, z in v:
        n = mnoise.noise(Vector((x * 1.3 + seed, y * 1.3, z * 1.3)))
        k = 1 + .22 * n + .08 * rng.uniform(-1, 1)
        q = np.array([x * sx, y * sy, z * sz * (1 if z > 0 else .7)]) * k
        # A flatter top, as on the sheet.
        q[2] = min(q[2], sz * .78)
        p.append(np.array([q[0] * c - q[1] * s, q[0] * s + q[1] * c, q[2]]) + at)
    sc = 1 / 1.6
    for f in faces:
        pts = [p[i] for i in f]
        n = lw.unit(np.cross(pts[1] - pts[0], pts[2] - pts[0]))
        ax = int(np.argmax(np.abs(n)))
        keep = [k for k in range(3) if k != ax]
        uv = [(pt[keep[0]] * sc + seed * .13, pt[keep[1]] * sc) for pt in pts]
        sh = [light * (.62 + .5 * max(0, (pt[2] - at[2]) / (sz + 1e-6) * .5 + .5)) for pt in pts]
        g.face(pts, uv, "Rock", sh, False)


def boulders(g, name, low, seed):
    (cx, cy), (a, b), _ = ISLES[name]
    rng = np.random.default_rng(seed)
    perim = math.pi * (3 * (a + b) - math.sqrt((3 * a + b) * (a + 3 * b)))
    step = 1.9 if low else 1.15
    count = int(perim / step)
    keep_out = landings(name)
    for i in range(count):
        t = tau * (i + rng.uniform(-.25, .25)) / count
        p = rim(name, np.array([t]))[0]
        out = lw.unit(np.array(p) - [cx, cy])
        if any(np.hypot(*(p - q)) < 2.0 for q in keep_out):
            continue
        size = rng.uniform(.85, 1.35) * (1.3 if low else 1.0)
        at = np.array([*(p + out * rng.uniform(-.2, .25)), rng.uniform(.45, .85)])
        boulder(g, at, (size * rng.uniform(1, 1.3), size, size * rng.uniform(.8, 1.0)), int(seed * 100 + i), 0 if low else 1, rng.uniform(0, tau))
        if not low and rng.random() < .5:
            at2 = np.array([*(p + out * rng.uniform(.9, 1.4)), rng.uniform(-.1, .2)])
            boulder(g, at2, (size * .75, size * .65, size * .6), int(seed * 100 + i + 50), 1, rng.uniform(0, tau), .95)
    # Two big stones either side of each landing.
    for q in keep_out:
        d = lw.unit(np.array(q) - [cx, cy])
        side = np.array([-d[1], d[0]])
        for sgn in (-1, 1):
            p = np.array(q) - d * 1.6 + side * sgn * (BRIDGE_W / 2 + .9)
            boulder(g, np.array([*p, .6]), (1.2, 1.0, 1.0), int(seed * 7 + sgn + 9), 0 if low else 1, sgn * 1.1)


# ---------- plants ----------

LEAF = {"willow": (0, 0, .5, 1), "crown": (.5, .5, .75, 1), "pampas": (.5, 0, .75, .5), "foliage": (.75, 0, 1, 1)}


def leaf_uv(region, s, t):
    u0, v0, u1, v1 = LEAF[region]
    return (u0 + (u1 - u0) * (.01 + .98 * s), v0 + (v1 - v0) * (.01 + .98 * t))


def paint_leaves(w=1024, h=512, seed=21):
    rng = np.random.default_rng(seed)
    img = np.zeros((h, w, 4))

    def stamp(cx, cy, rx, ry, ang, col, region_px):
        x0, y0, x1, y1 = region_px
        r = int(max(rx, ry)) + 2
        xs, ys = np.arange(int(cx) - r, int(cx) + r + 1), np.arange(int(cy) - r, int(cy) + r + 1)
        xs, ys = xs[(xs >= x0) & (xs < x1)], ys[(ys >= y0) & (ys < y1)]
        if not len(xs) or not len(ys):
            return
        X, Y = np.meshgrid(xs, ys)
        dx, dy = X - cx, Y - cy
        ca, sa = math.cos(ang), math.sin(ang)
        u, v = (dx * ca + dy * sa) / rx, (-dx * sa + dy * ca) / ry
        m = u * u + v * v <= 1
        patch = img[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]
        patch[m, :3] = col
        patch[m, 3] = 1

    def px(region):
        u0, v0, u1, v1 = LEAF[region]
        return int(u0 * w), int((1 - v1) * h), int(u1 * w), int((1 - v0) * h)

    light, mid, dark, yellow = rgb("BFDB63"), rgb("8DBB45"), rgb("5E8F33"), rgb("DCE87A")
    # Willow curtain: strands hang from the top edge, leaves narrow and pointed, lighter at the top.
    x0, y0, x1, y1 = px("willow")
    for k in range(70):
        sx = rng.uniform(x0 + 6, x1 - 6)
        length = rng.uniform(.55, .98) * (y1 - y0)
        sway, ph = rng.uniform(3, 9), rng.uniform(0, tau)
        for t in np.arange(0, length, 3.2):
            f = t / (y1 - y0)
            cx = sx + sway * math.sin(f * 5 + ph)
            cy = y0 + t
            shade = light * (1 - f) + dark * f if rng.random() > .12 else yellow
            if rng.random() < .25:
                shade = mid
            for side in (-1, 1):
                stamp(cx + side * 3.2, cy + 2, 4.8, 1.5, side * 1.15 + .2 * rng.normal(), shade * rng.uniform(.9, 1.08), (x0, y0, x1, y1))
        for t in np.arange(0, length, 2):
            stamp(sx + sway * math.sin(t / (y1 - y0) * 5 + ph), y0 + t, 1, 1, 0, dark * .8, (x0, y0, x1, y1))
    # Crown clump: a round mass of leaves with strands falling from its lower half.
    x0, y0, x1, y1 = px("crown")
    cxm, cym, R = (x0 + x1) / 2, y0 + (y1 - y0) * .42, (x1 - x0) * .42
    for k in range(1400):
        a, r = rng.uniform(0, tau), R * math.sqrt(rng.random())
        cx, cy = cxm + r * math.cos(a), cym + r * math.sin(a) * .8
        f = (cy - (cym - R)) / (2 * R)
        stamp(cx, cy, 4.5, 1.6, rng.uniform(1.2, 1.9), (light * (1 - f) + dark * f) * rng.uniform(.88, 1.1), (x0, y0, x1, y1))
    for k in range(26):
        sx = cxm + rng.uniform(-R, R) * .9
        for t in np.arange(0, (y1 - y0) * .5, 3):
            stamp(sx + 3 * math.sin(t * .05 + k), cym + R * .3 + t, 4, 1.4, 1.5 + .3 * rng.normal(), dark * (1 + .1 * rng.normal()), (x0, y0, x1, y1))
    # Pampas: a fan of blades and pale plumes on tall stems.
    x0, y0, x1, y1 = px("pampas")
    base = ((x0 + x1) / 2, y1 - 2)
    for k in range(110):
        ang = rng.normal(0, .62)
        length = rng.uniform(.35, .72) * (y1 - y0)
        for t in np.arange(0, length, 1.5):
            f = t / length
            cx = base[0] + math.sin(ang) * t + (f ** 2) * 18 * np.sign(ang)
            cy = base[1] - math.cos(ang) * t * (1 - .25 * f)
            stamp(cx, cy, 2.4 * (1 - f) + .7, 2.4 * (1 - f) + .7, 0, (mid * (1 - .3 * f) + dark * .3 * f) * (1.1 if k % 3 == 0 else .95), (x0, y0, x1, y1))
    for k in range(11):
        ang = rng.normal(0, .36)
        stem = rng.uniform(.6, .92) * (y1 - y0)
        top = (base[0] + math.sin(ang) * stem, base[1] - math.cos(ang) * stem)
        for t in np.arange(0, stem * .75, 2):
            stamp(base[0] + math.sin(ang) * t, base[1] - math.cos(ang) * t, 1, 1, 0, rgb("A8B07A"), (x0, y0, x1, y1))
        for j in range(260):
            t = rng.uniform(0, 1)
            cx = top[0] + math.sin(ang + .15 * math.sin(t * 6)) * (-t * 52) + rng.normal(0, 7 * math.sin(t * math.pi) + 1.5)
            cy = top[1] + t * 56
            stamp(cx, cy, 3.5, 1.3, ang + 1.4 + rng.normal(0, .3), rgb("F3EFE4") * rng.uniform(.82, 1.0), (x0, y0, x1, y1))
    # Solid foliage for pines and bushes.
    x0, y0, x1, y1 = px("foliage")
    img[y0:y1, x0:x1, :3] = rgb("4F8A3C")
    img[y0:y1, x0:x1, 3] = 1
    for k in range(2200):
        cx, cy = rng.uniform(x0, x1), rng.uniform(y0, y1)
        col = [rgb("7FB34E"), rgb("3B6E30"), rgb("5E9A42"), rgb("9CC860")][rng.integers(4)]
        stamp(cx, cy, rng.uniform(3, 7), rng.uniform(1.5, 3), rng.uniform(0, math.pi), col, (x0, y0, x1, y1))
    out = img.copy()
    out[..., :3] = np.clip(out[..., :3], 0, 1) ** (1 / 2.2)
    # Fill colour under the clear parts, so the edges do not go dark when the picture is filtered.
    out[out[..., 3] == 0, :3] = (rgb("7BA843") ** (1 / 2.2))
    return out


def card(g, a, b, up_a, up_b, region, s0=0, s1=1, t0=0, t1=1, shade=(1, 1), rows=1, droop=None):
    """A quad (or a strip of rows) from the edge a..b going along up_a/up_b."""
    for r in range(rows):
        f0, f1 = r / rows, (r + 1) / rows
        off0 = droop(f0) if droop else 0
        off1 = droop(f1) if droop else 0
        q = [a + up_a * f0 + off0, b + up_b * f0 + off0, b + up_b * f1 + off1, a + up_a * f1 + off1]
        tt0, tt1 = t0 + (t1 - t0) * f0, t0 + (t1 - t0) * f1
        uv = [leaf_uv(region, s0, tt0), leaf_uv(region, s1, tt0), leaf_uv(region, s1, tt1), leaf_uv(region, s0, tt1)]
        sh0, sh1 = shade[0] + (shade[1] - shade[0]) * f0, shade[0] + (shade[1] - shade[0]) * f1
        g.face(q, uv, "Leaf", [sh0, sh0, sh1, sh1], True)


def willow(low):
    """Old leaning willow: a thick crooked trunk, a few arching limbs, and curtains that hang to near the ground."""
    g = Geo()
    rng = np.random.default_rng(4)
    trunk = [np.array(p) for p in ((0, 0, -.3), (.15, .05, 1.2), (.5, .1, 2.5), (.3, -.05, 3.6), (-.1, .1, 4.6))]
    radii = [.8, .62, .5, .42, .34]
    sides = 6 if low else 10
    for (a, b), (r0, r1) in zip(zip(trunk, trunk[1:]), zip(radii, radii[1:])):
        cylinder(g, a, b, r0, r1, sides, "Trim", "bark", caps=(False, False), shade=(.75, .95))
    limbs = []
    for k in range(5 if not low else 3):
        ang = tau * k / 5 + rng.uniform(-.3, .3)
        d = np.array([math.cos(ang), math.sin(ang), 0])
        start = trunk[2 + k % 3] * 1.0
        mid = start + d * rng.uniform(1.8, 2.6) + [0, 0, rng.uniform(1.3, 1.9)]
        end = mid + d * rng.uniform(1.8, 2.6) + [0, 0, rng.uniform(.1, .5)]
        cylinder(g, start, mid, .26, .17, 5 if low else 7, "Trim", "bark", caps=(False, False), shade=(.9, 1.0))
        cylinder(g, mid, end, .17, .07, 5 if low else 7, "Trim", "bark", caps=(False, True), shade=(1.0, 1.05))
        limbs.append((mid, end))
    # The crown: a dome about 5 m across at 6 m, curtains hang from it.
    top, R = np.array([0.3, 0, 7.9]), 6.4
    n = 26 if low else 64
    for k in range(n):
        ang = k * 2.39996 + rng.uniform(-.1, .1)
        f = math.sqrt((k + .5) / n)
        r = R * (.35 + .65 * f)
        z = top[2] - 2.3 * f * f + rng.uniform(-.2, .2)
        root = top + [r * math.cos(ang), r * math.sin(ang), z - top[2]]
        out = np.array([math.cos(ang), math.sin(ang), 0])
        side = np.array([-out[1], out[0], 0])
        wide = rng.uniform(1.3, 2.0)
        length = rng.uniform(2.0, 3.6) * (1.05 - .35 * (1 - f))
        lean = rng.uniform(.2, .55)
        rows = 2 if low else 4
        card(g, root - side * wide / 2, root + side * wide / 2, np.array([0, 0, -length]), np.array([0, 0, -length]), "willow",
             rng.uniform(0, .5), rng.uniform(.5, 1), 1, 0, (1.0, .78), rows, droop=lambda t, out=out, lean=lean: out * lean * math.sin(t * math.pi * .7))
    # Mass of the crown: clumps over the dome.
    m = 14 if low else 40
    for k in range(m):
        ang = k * 2.39996
        f = math.sqrt((k + .5) / m)
        r = R * .85 * f
        c = top + [r * math.cos(ang), r * math.sin(ang), .6 - 2.0 * f * f]
        for turn in ((0,) if low else (0, math.pi / 2)):
            a = ang + turn
            d = np.array([math.cos(a + math.pi / 2), math.sin(a + math.pi / 2), 0])
            s = rng.uniform(2.8, 3.8)
            card(g, c - d * s / 2 + [0, 0, -s * .45], c + d * s / 2 + [0, 0, -s * .45], np.array([0, 0, s]), np.array([0, 0, s]), "crown", 0, 1, 0, 1, (.92, 1.12))
    # Cards that lie back on the dome, so that it is closed seen from above.
    for k in range(5 if low else 12):
        ang = k * 2.39996 + .5
        f = math.sqrt((k + .5) / (5 if low else 12))
        r = R * .7 * f
        c = top + [r * math.cos(ang), r * math.sin(ang), .9 - 1.8 * f * f]
        out = np.array([math.cos(ang), math.sin(ang), 0])
        d = np.array([-out[1], out[0], 0])
        s = rng.uniform(3.2, 4.0)
        up = (np.array([0, 0, 1]) * .45 - out * .9) * s
        card(g, c - d * s / 2 + out * s * .45 - [0, 0, .2], c + d * s / 2 + out * s * .45 - [0, 0, .2], up, up, "crown", 0, 1, 0, 1, (.95, 1.15))
    return g


def pampas(g, at, size, seed, low):
    rng = np.random.default_rng(seed)
    count = 2 if low else 4
    for k in range(count):
        a = k * math.pi / count + rng.uniform(0, .5)
        d = np.array([math.cos(a), math.sin(a), 0]) * size * .6
        card(g, at - d, at + d, np.array([0, 0, size * 1.25]), np.array([0, 0, size * 1.25]), "pampas", 0, 1, 0, 1, (.8, 1.1))


def pad(g, at, size, seed, level=1):
    """A cloud of foliage: a squashed ball in solid leaf paint."""
    v, faces = ico(level)
    rng = np.random.default_rng(seed)
    p = []
    for x, y, z in v:
        k = 1 + .18 * mnoise.noise(Vector((x * 2 + seed, y * 2, z * 2)))
        p.append(at + np.array([x * size[0], y * size[1], z * size[2]]) * k)
    for f in faces:
        pts = [p[i] for i in f]
        uv = [leaf_uv("foliage", (pt[0] - at[0]) / (2 * size[0]) + .5, (pt[1] - at[1]) / (2 * size[1]) * .5 + .5) for pt in pts]
        sh = [.7 + .45 * ((pt[2] - at[2]) / size[2] * .5 + .5) for pt in pts]
        g.face(pts, uv, "Leaf", sh, True)


def pine(g, at, seed, low):
    """A small windswept pine as on the north and west isles: crooked trunk and flat pads."""
    rng = np.random.default_rng(seed)
    pts = [at, at + [.2, 0, 1.0], at + [-.15, .1, 1.9], at + [.25, -.05, 2.6]]
    for a, b, r in zip(pts, pts[1:], (.16, .12, .08)):
        cylinder(g, a, b, r, r * .8, 5, "Trim", "bark", caps=(False, False))
    for k, (dx, dy, dz, s) in enumerate(((.9, .2, 1.5, 1.0), (-.8, .3, 2.1, .9), (.3, -.2, 2.8, 1.0), (0, .6, 2.4, .7))):
        if low and k == 3:
            continue
        pad(g, at + [dx, dy, dz], (s * 1.0, s * .8, s * .38), seed + k, 0 if low else 1)
        cylinder(g, pts[min(k + 1, 3)], at + [dx * .8, dy * .8, dz - .1], .05, .03, 4, "Trim", "bark", caps=(False, False))


# ---------- crossings ----------

def crossing(name, low):
    (p0, p1, width) = CROSSINGS[name]
    p0, p1 = np.array([*p0, DECK]), np.array([*p1, DECK])
    pier = name.startswith("Pier")
    g = Geo()
    along = lw.unit(p1 - p0)
    side = np.array([-along[1], along[0], 0])
    L = np.linalg.norm(p1 - p0)
    half = width / 2
    rng = np.random.default_rng(len(name))
    # Boards across.
    if low:
        q = [p0 - side * half, p1 - side * half, p1 + side * half, p0 + side * half]
        g.face(q, [(0, 0), (0, L), (width / 2, L), (width / 2, 0)], "Wood", [.95] * 4)
        for sgn in (-1, 1):
            e0, e1 = p0 + side * sgn * half, p1 + side * sgn * half
            q = [e0, e1, e1 - [0, 0, .25], e0 - [0, 0, .25]]
            g.face(q if sgn > 0 else q[::-1], [(0, .03), (L / 2, .03), (L / 2, .2), (0, .2)], "Wood", [.85, .85, .7, .7])
    else:
        n = int(L / .24)
        for i in range(n):
            c = p0 + along * (L * (i + .5) / n) + [0, 0, rng.uniform(-.004, .004) - .035]
            box(g, c - side * (half + rng.uniform(0, .03)), c + side * (half + rng.uniform(0, .03)), L / n - .02, .07, band=int(rng.integers(4)), bottom=False)
        for sgn in (-1, 1):
            box(g, p0 + side * sgn * (half - .25) - [0, 0, .17], p1 + side * sgn * (half - .25) - [0, 0, .17], .14, .2, band=0, shade=(.6, .6), ends=False)
    # Supports over the water only: bents of log piles.
    land = [np.array(p) for p in (CROSSINGS[name][0], CROSSINGS[name][1])]
    span = 2.4 if not pier else 2.0
    count = max(2, int(round((L - 3.6) / span)) + 1)
    ts = np.linspace(1.8, L - 1.8, count)
    posts = []
    for t in ts:
        c = p0 + along * t
        for sgn in (-1, 1):
            foot = c + side * sgn * (half - .2)
            if pier:
                box(g, foot - [0, 0, DECK + 2.5], foot - [0, 0, .25], .2, .2, band=int(t) % 4, shade=(.45, .95), ends=False)
            else:
                cylinder(g, foot - [0, 0, DECK + 2.5], foot - [0, 0, .25], .12, .11, 5 if low else 8, "Wood", shade=(.45, .95), caps=(False, False))
        if not low:
            box(g, c - side * (half + .1) - [0, 0, .32], c + side * (half + .1) - [0, 0, .32], .18, .16, band=2, shade=(.8, .8))
            if not pier:
                for sgn in (-1, 1):
                    # Knee braces under the cap, as on the sheet.
                    a = c + side * sgn * (half - .2) - [0, 0, .95]
                    b = c + side * sgn * (half - .9) - [0, 0, .4]
                    box(g, a, b, .08, .12, band=1, shade=(.7, .8))
        posts.append(t)
    # Rails: round posts with a sagging rope along their tops (bridges); two tall mooring posts at the pier end.
    if not pier:
        for sgn in (-1, 1):
            tops = []
            for t in [0.4] + list(ts) + [L - .4]:
                base = p0 + along * t + side * sgn * (CLEAR / 2 + .08)
                top = base + [0, 0, 1.0]
                cylinder(g, base - [0, 0, .25], top, .075, .07, 5 if low else 7, "Wood", caps=(False, True), shade=(.85, 1.0))
                if not low:
                    box(g, top - [0, 0, .12], top - [0, 0, .04], .17, .17, mat="rope_tan", ends=False, roll=0)
                tops.append(top - [0, 0, .08])
            for a, b in zip(tops, tops[1:]):
                pts = [a + (b - a) * f - [0, 0, .14 * math.sin(math.pi * f)] for f in np.linspace(0, 1, 3 if low else 7)]
                rope_path(g, pts, .022, 3 if low else 5, "rope_tan", turns_per_m=4)
    else:
        for sgn in (-1, 1):
            base = p1 - along * .25 + side * sgn * (half - .15)
            box(g, base - [0, 0, DECK + 2.5], base + [0, 0, 1.1], .24, .24, band=3, shade=(.45, 1.0), ends=True)
            if not low:
                box(g, base + [0, 0, .85], base + [0, 0, .97], .28, .28, mat="rope_tan", ends=False)
                box(g, base + [0, 0, 1.1], base + [0, 0, 1.14], .3, .3, mat="brass", ends=True)
    return g


# ---------- buoy ----------

def buoy(low):
    g = Geo()
    R, r = .55, .17
    segs, sides = (12, 5) if low else (20, 8)
    for i in range(segs):
        for j in range(sides):
            a0, a1 = tau * i / segs, tau * (i + 1) / segs
            b0, b1 = tau * j / sides, tau * (j + 1) / sides

            def pt(a, b):
                return np.array([(R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), .1 + r * math.sin(b)])
            q = [pt(a0, b0), pt(a1, b0), pt(a1, b1), pt(a0, b1)]
            uv = [trim_uv("float", i / segs, j / sides), trim_uv("float", (i + 1) / segs, j / sides),
                  trim_uv("float", (i + 1) / segs, (j + 1) / sides), trim_uv("float", i / segs, (j + 1) / sides)]
            g.face(q, uv, "Trim", [.8 + .25 * math.sin(b0)] * 2 + [.8 + .25 * math.sin(b1)] * 2, True)
    # A brass arch over the ring with the bell under its crown.
    arch = [np.array([R * math.cos(a), 0, .22 + .83 * math.sin(a)]) for a in np.linspace(0, math.pi, 7 if low else 13)]
    rope_path(g, arch, .03, 4 if low else 6, "brass", turns_per_m=.5)
    lathe(g, (0, 0, .58), [(.2, 0), (.19, .03), (.14, .1), (.12, .2), (.11, .27), (.07, .33), (0, .35)] if not low else [(.2, 0), (.13, .15), (.09, .3), (0, .35)],
          8 if low else 12, "Trim", "bronze", shade=[.75, .8, .95, 1.05, 1.1, 1.15, 1.2][:7 if not low else 4])
    if not low:
        lathe(g, (0, 0, .5), [(.035, 0), (.04, .04), (.02, .09), (0, .1)], 6, "Trim", "iron")
        for sgn in (-1, 1):
            # Rope lashing where the arch meets the ring.
            c = np.array([sgn * R, 0, .2])
            pts = [c + [.2 * math.cos(a) * .9, .2 * math.sin(a), 0] for a in np.linspace(0, tau, 9)]
            rope_path(g, pts, .025, 4, "rope_tan")
    return g


# ---------- assembly ----------

def isle(name, low):
    g = Geo()
    turf(g, name, low)
    boulders(g, name, low, seed=len(name) * 13 + 1)
    (cx, cy), (a, b), _ = ISLES[name]
    rng = np.random.default_rng(len(name) * 3)
    # Pampas and bushes near the rim, away from crossings and the willow.
    plants = {"Willow": (9, 5), "North": (3, 3), "West": (4, 3), "East": (5, 4)}[name]
    keep_out = landings(name) + ([np.array(WILLOW_AT)] if name == "Willow" else [])
    placed = 0
    tries = 0
    while placed < plants[0] + plants[1] and tries < 400:
        tries += 1
        t, f = rng.uniform(0, tau), rng.uniform(.6, .86)
        p = np.array([cx, cy]) + (rim(name, np.array([t]))[0] - [cx, cy]) * f
        if any(np.hypot(*(p - q)) < 3.0 for q in keep_out):
            continue
        z = ground(name, np.array([p[0]]), np.array([p[1]]))[0] - .05
        if placed < plants[0]:
            if not low or placed % 2 == 0:
                pampas(g, np.array([*p, z]), rng.uniform(1.5, 2.1), int(rng.integers(1000)), low)
        else:
            pad(g, np.array([p[0], p[1], z + .25]), (rng.uniform(.7, 1.1), rng.uniform(.6, .9), rng.uniform(.45, .6)), int(rng.integers(1000)), 0 if low else 1)
        keep_out.append(p)
        placed += 1
    if name in ("North", "West"):
        p = np.array([cx - 2.2, cy + 1.6]) if name == "North" else np.array([cx - 1.5, cy + 2.0])
        pine(g, np.array([*p, ground(name, np.array([p[0]]), np.array([p[1]]))[0] - .1]), 7 if name == "North" else 9, low)
    return g


def build(low):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    lw.material("Wood", lw.image("wood", lw.paint_wood()), rough=.8)
    lw.material("Trim", lw.image("trim", lw.paint_trim()), rough=.5)
    rc, rn = lw.paint_rock()
    lw.material("Rock", lw.image("rock", rc), None if low else lw.image("rock_n", rn, data=True), rough=.95)
    lw.material("Grass", lw.image("grass", lw.paint_grass()), rough=.95)
    lw.material("Leaf", lw.image("leaf", paint_leaves()), rough=.9, cutout=True, two_sided=True)
    root = bpy.data.objects.new("Mist" + ("_Low" if low else ""), None)
    bpy.context.scene.collection.objects.link(root)
    root["kit"] = {"centre": [1850, 950], "deck": DECK, "clear": CLEAR, "note": "Origin at (1850, 950) on the water line, +X east, glTF -Z north."}
    made = {}

    def add(name, g, at=(0, 0, 0)):
        mats = [m for m in ("Grass", "Rock", "Wood", "Trim", "Leaf") if any(f[2] == m for f in g.faces)]
        obj = g.mesh(name, mats)
        obj.parent = root
        obj.location = at
        made[name] = g.triangles()
        return obj

    for name in ISLES:
        add("Isle_" + name, isle(name, low))
    zw = ground("Willow", np.array([WILLOW_AT[0]]), np.array([WILLOW_AT[1]]))[0]
    add("Willow", willow(low), (*WILLOW_AT, zw - .05))
    for name in CROSSINGS:
        add(name, crossing(name, low))
    gb = buoy(low)
    first = None
    for name, (x, y) in BUOYS.items():
        if first is None:
            first = add(name, gb, (x, y, 0))
        else:
            obj = bpy.data.objects.new(name, first.data)
            bpy.context.scene.collection.objects.link(obj)
            obj.parent = root
            obj.location = (x, y, 0)
            made[name] = gb.triangles()
    return made


if __name__ == "__main__":
    total = {}
    for low in (False, True):
        made = build(low)
        path = out_dir / ("mist_low.glb" if low else "mist.glb")
        lw.export(path)
        lw.report(path)
        total[path.name] = sum(made.values())
        for k, v in made.items():
            print(f"MIST {'low ' if low else 'high'} {k:14} {v:6}")
    print("TOTAL", total)
