"""Bell-back (撞鐘背甲), the guardian of floor 24, after creatures/boss/turnaround.png and details.png. Axes as in glTF: X to its left, Y up, +Z forward, metres.

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_boss.py     (add `-- shape` for the resting shape without clips, `-- keep` to keep the picture)
Like the marsh crab: every plate and limb is a closed piece that hangs on one joint, round balls fill the joints. Only the picture is shared.
"""
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from floor_024_boss_body import BARB, BELLS, BROAD, DROP, EYE, FEELER, HAMMER, JOINTS, LEGS, REEDS, RIG, SHIFT, SIDES, SLIM, SQUEEZED, TAU, flat, lower  # noqa: E402
from floor_024_boss_motion import WORK, write  # noqa: E402
from floor_024_boss_paint import paints  # noqa: E402
from floor_024_creature import Atlas, Part, curve, gather, jpeg, length, unit  # noqa: E402
from floor_024_rig import four  # noqa: E402

FINE = True
UP, AHEAD = np.array([0, 1.0, 0]), np.array([0, 0, 1.0])

# ---------- pieces ----------


def volume(part):
    p = np.array(part.p)
    return sum(p[f[0]] @ np.cross(p[f[i]], p[f[i + 1]]) for f in part.f for i in range(1, len(f) - 1))


def hang(part, joint, name):
    part.n, part.joint, part.name = part.normals(), joint, name
    return part


def tube(ring, chart, u, joint, name):
    """A closed piece through rings of points."""
    part, n, last = Part(name), len(ring[0]), len(ring) - 1
    part.grid(ring, chart, u=u, loop=True)
    for k in (0, last):
        mid = part.point(np.mean(ring[k], 0))
        for j in range(n):
            a, b = (j, j + 1) if k else (j + 1, j)
            part.face((k * n + a % n, k * n + b % n, mid), [(u[k], a / n), (u[k], b / n), (u[k], (j + .5) / n)], chart)
    if volume(part) < 0:
        part.flip()
    return hang(part, joint, name)


def thin(rows):
    """Every second ring for the version far away; both ends stay."""
    rows = list(rows)
    return rows if FINE or len(rows) < 5 else rows[:1] + rows[2:-2:2] + rows[-1:]


def segment(a, b, rows, out, chart, joint, name="Leg", around=12, bow=0.0, square=1.0):
    """A limb plate from a to b. rows: (place along, half width, height above, height below). `out` is the side that carries the colour; v = .5 lies there."""
    a, b, rows = np.asarray(a, float), np.asarray(b, float), np.array(thin(rows), float)
    way = unit(b - a)
    out = unit(out - way * (out @ way))
    side, n = np.cross(way, out), around if FINE else max(5, around // 2)
    turn = np.arange(n) / n * TAU - np.pi / 2
    c, s = (np.sign(f) * np.abs(f) ** square for f in (np.cos(turn), np.sin(turn)))
    ring = [a + (b - a) * t + out * bow * 4 * t * (1 - t) + side * w * c[:, None] + out * (np.where(s > 0, hi, lo) * s)[:, None] for t, w, hi, lo in rows]
    return tube(ring, chart, np.clip(rows[:, 0], 0, 1), joint, name)


def ball(a, b, r, out, joint):
    """A pale round joint that runs from a to b."""
    rows = [(t, w * r, w * r, w * r) for t, w in ((0, .25), (.06, .52), (.2, .83), (.38, .98), (.6, 1), (.8, .84), (.94, .5), (1, .25))]
    return segment(a, b, rows, out, "ball", joint, "Ball")


def rope(line, wide, u, chart, joint, name, around=8):
    n, way = around if FINE else 5, unit(np.gradient(line, axis=0))
    b, ring = np.arange(n) / n * TAU - np.pi / 2, []
    for p, d, w in zip(line, way, wide):
        side = unit(np.cross(d, AHEAD * .3 + UP))
        ring.append(p + w * (np.outer(np.cos(b), side) + np.outer(np.sin(b), np.cross(side, d))))
    return tube(ring, chart, np.asarray(u), joint, name)


def mirror(part):
    out = Part(part.name)
    out.p = [q * [-1, 1, 1] for q in part.p]
    out.f, out.uv, out.chart = [f[::-1] for f in part.f], [u[::-1] for u in part.uv], list(part.chart)
    return out


def split(part, joint, name):
    """The outer and the inner surface with normals of their own, so that the lip between them stays crisp."""
    out = []
    for inside in (False, True):
        own, to = Part(name), {}
        for f, uv, c in zip(part.f, part.uv, part.chart):
            if (c == "inner") == inside:
                own.face([to.setdefault(k, len(to)) for k in f], uv, c)
        own.p = [part.p[k] for k in to]
        out.append(hang(own, joint, name))
    return out


# ---------- the bells ----------
T = np.array([0, .085, .155, .22, .32, .44, .57, .70, .80, .855, .875, .94, 1.0])  # crown, ring, body, rim band
# A bell: a round shoulder, a waist that falls nearly straight, and a rim that flares out.
OUT = np.array([0, .0, .10, .36, .52, .58, .62, .67, .76, .86, .90, .96, 1.0])  # share of the way from the crown ring to the side
LONG = np.array([0, .0, .08, .26, .40, .47, .53, .60, .72, .84, .89, .95, 1.0])  # the same ahead and behind
DOWN = np.array([0, .012, .05, .10, .20, .34, .50, .66, .80, .88, .90, .955, 1.0])
KNOB = .24  # radius of the crown


def bell_point(i, a, t):
    """Upper bell i. a: 0 ahead, pi/2 to the left, pi behind. t: 0 crown to 1 rim."""
    z, top, wide, ahead, behind, ya, ys, yb = BELLS[i]
    a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float))
    s, c = np.sin(a), np.cos(a)
    far = np.where(c > 0, ahead, behind)
    rim = ys + (np.where(c > 0, ya, yb) - ys) * np.abs(c) ** 1.6 - .14 * s ** 2  # deeper at the sides, like a bell
    knob = min(KNOB, ahead * .5)
    r = knob * np.clip(t / T[1], 0, 1)
    return np.stack([(r + (wide - knob) * np.interp(t, T, OUT)) * s, top - (top - rim) * np.interp(t, T, DOWN), z + (r + (far - knob) * np.interp(t, T, LONG)) * c], -1)


S = np.array([0, .16, .34, .52, .68, .80, .845, .865, .93, 1.0])
SIDE_OUT = np.array([0, .24, .50, .70, .82, .885, .915, .935, .97, 1.0])
SIDE_DOWN = np.array([0, .07, .20, .40, .61, .77, .84, .86, .93, 1.0])
REACH = np.array([.13, .88]) * np.pi  # the side bells run over this part of their round


def side_point(i, a, t):
    """Side bell under the upper bell i, t from its hidden upper edge to its rim."""
    z, wide, ahead, behind, ya, ys, yb = SIDES[i]
    a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float))
    s, c = np.sin(a), np.cos(a)
    inner = bell_point(i, a, np.ones(a.shape)) * [.86, 1, 1] + [0, .02, 0]
    inner[..., 2] = z + (inner[..., 2] - z) * .8
    rim = ys + (np.where(c > 0, ya, yb) - ys) * np.abs(c) ** 1.4
    outer = np.stack([wide * np.abs(s) ** .9, rim, z + np.where(c > 0, ahead, behind) * c], -1)
    p = inner + (outer - inner) * np.interp(t, S, SIDE_OUT)[..., None]
    p[..., 1] = inner[..., 1] + (rim - inner[..., 1]) * np.interp(t, S, SIDE_DOWN)
    return p


def shell(point, angles, ts, chart, band, deep):
    """Half a bell: a rim band that stands off, a thick lip and an inner side that reaches up to `deep`."""
    def seen(g):
        n = unit(np.cross(np.gradient(g, axis=0), np.gradient(g, axis=1)))
        return n * np.sign(np.einsum("...i,...i", n, g - [0, 1.2, g[..., 2].mean()]).mean())
    g = point(angles[:, None], ts[None])
    g = g + seen(g) * np.where(ts > band, .030, 0)[None, :, None]
    back = 1 - (1 - deep) * np.array([0, .10, .34, .66, 1] if FINE else [0, .12, .6, 1])
    inner = point(angles[:, None], back[None])
    inner = np.concatenate([g[:, -1:], inner - seen(inner) * .045], 1)
    for k, middle in ((0, 0), (-1, np.pi)):
        if np.isclose(angles[k], middle):
            g[k, :, 0] = inner[k, :, 0] = 0
    part = Part("Bell")
    part.grid(g, chart, u=(angles - angles[0]) / (angles[-1] - angles[0]), v=ts)
    part.grid(inner, "inner", u=np.linspace(0, 1, len(angles)), v=np.r_[0, .06, np.linspace(.12, 1, len(back) - 1)])
    low, high = g[..., 2].min() + .3, g[..., 2].max() - .3
    for f, c in enumerate(part.chart):  # the outer faces look away from the hollow, the inner ones into it
        p = np.array([part.p[k] for k in part.f[f]])
        mid = p.mean(0)
        away = mid - [0, 1.0, np.clip(mid[2], min(low, high), max(low, high))]
        if np.cross(p[2] - p[0], p[-1] - p[1]) @ away * (-1 if c == "inner" else 1) < 0:
            part.f[f], part.uv[f] = part.f[f][::-1], part.uv[f][::-1]
    return part


def bells():
    out, charts = [], ("bell1", "bellA", "bellB", "bellA", "bellB", "bellA", "bell7")
    for i in range(7):
        n = (19, 17, 17, 17, 16, 15, 17)[i] if FINE else (9, 8, 8, 7, 7, 7, 8)[i]
        part = shell(lambda a, t, i=i: bell_point(i, a, t), np.linspace(0, np.pi, n), T if FINE else T[[0, 2, 4, 7, 9, 12]], charts[i], .86, .0 if i > 2 else .62)
        skin, hollow = split(part.mirrored(), f"plate{i + 1}", "Bell")
        if i > 2:  # the hollow of the rear bells shines together with the gills
            hollow.chart, hollow.name = ["hollow"] * len(hollow.f), "Hollow"
        out += [skin, hollow, loop(i)]
    return out


def loop(i):
    """The hanging ring on the crown."""
    z, top = BELLS[i][:2]
    big = (1.0, 1.12, 1.0, .95, .9, .84, .8)[i]
    turn = np.array([np.sin(.6), 0, np.cos(.6)])  # the arch is seen from the side and from the front
    w, h, r = .17 * big, .235 * big, .048 * big
    a = np.linspace(0, np.pi, 11 if FINE else 6)
    line = np.array([0, top - .015, z]) + np.outer(np.cos(a) * w * (1 + .12 * np.sin(a)), turn) + np.outer(np.sin(a) ** .7 * h, UP)
    line = np.r_[[line[0] - UP * .05], line, [line[-1] - UP * .05]]
    m, last = 7 if FINE else 4, len(line) - 1
    way, side, ring = unit(np.gradient(line, axis=0)), np.cross(turn, UP), []
    b = np.arange(m) / m * TAU - np.pi / 2
    for k, (p, d) in enumerate(zip(line, way)):
        s = r * (1.35 if abs(k - last / 2) < .9 or k in (0, 1, last - 1, last) else 1)
        ring.append(p + s * (np.outer(np.cos(b), side) + np.outer(np.sin(b), np.cross(d, side))))
    return tube(ring, "loop", np.linspace(0, 1, len(line)), f"plate{i + 1}", "Loop")


def side_bells():
    """The side bells of the rear hang on the body: they stay when the upper bells open."""
    out = []
    for i in SIDES:
        part = shell(lambda a, t, i=i: side_point(i, a, t), np.linspace(*REACH, 13 if FINE else 6), S if FINE else S[[0, 2, 4, 6, 9]], ("sideA", "sideB")[i % 2], .86, .62)
        for half in (part, mirror(part)):
            out += split(half, f"plate{i + 1}" if i < 3 else "body", "Side")
    return out


# ---------- moss and reeds ----------
XS, ZS = np.linspace(.01, 2.7, 110), np.linspace(-2.7, 2.1, 200)


def height(g):
    """Height of a surface seen from above over XS and ZS, -1 beside it. g: rows and columns of points."""
    out = np.full((len(ZS), len(XS)), -1.0)
    for i in range(g.shape[0] - 1):
        for j in range(g.shape[1] - 1):
            for p in (g[[i, i, i + 1], [j, j + 1, j + 1]], g[[i, i + 1, i + 1], [j, j + 1, j]]):
                a, b = np.searchsorted(XS, [p[:, 0].min(), p[:, 0].max()])
                c, d = np.searchsorted(ZS, [p[:, 2].min(), p[:, 2].max()])
                e1, e2 = p[1] - p[0], p[2] - p[0]
                det = e1[0] * e2[2] - e1[2] * e2[0]
                if b <= a or d <= c or abs(det) < 1e-9:
                    continue
                x, z = XS[a:b][None] - p[0, 0], ZS[c:d][:, None] - p[0, 2]
                u, v = (x * e2[2] - z * e2[0]) / det, (z * e1[0] - x * e1[2]) / det
                y = p[0, 1] + u * e1[1] + v * e2[1]
                spot = out[c:d, a:b]
                spot[...] = np.where((u > -.01) & (v > -.01) & (u + v < 1.01), np.maximum(spot, y), spot)
    return out


def valleys():
    """Where one bell dives into the next, seen from above: rows of (x, y, z) from the middle to the side."""
    a, t, out = np.linspace(0, np.pi, 41)[:, None], np.linspace(0, 1, 25)[None], []
    high = [height(bell_point(i, a, t)) for i in range(7)]
    side = {i: height(side_point(i, np.linspace(*REACH, 31)[:, None], t)) for i in SIDES}
    whole = [np.maximum(h, side.get(i, h)) for i, h in enumerate(high)]
    for i in range(6):
        rows = []
        for c, x in enumerate(XS):
            fore, hind = whole[i][:, c], whole[i + 1][:, c]
            cross = np.flatnonzero((ZS < BELLS[i][0]) & (ZS > BELLS[i + 1][0] - .3) & (fore > 0) & (hind >= fore))
            if len(cross):
                rows.append((x, fore[cross[-1]], ZS[cross[-1]]))
        out.append(np.array(rows))
    return out


def strip(path, joint, r, seed):
    """A lumpy green cushion along a path."""
    s = np.r_[0, np.cumsum(length(np.diff(path, axis=0)))]
    n = max(4, int(s[-1] / (.085 if FINE else .24)))
    line = np.stack([np.interp(np.linspace(0, s[-1], n), s, path[:, k]) for k in range(3)], 1)
    for _ in range(2):
        line[1:-1] = (line[:-2] + 2 * line[1:-1] + line[2:]) / 4
    dice, m = np.random.default_rng(seed), 7 if FINE else 5
    b, way, ring = np.arange(m) / m * TAU - np.pi / 2, unit(np.gradient(line, axis=0)), []
    for k, (p, d) in enumerate(zip(line, way)):
        out = unit(p - [0, 1.3, p[2] + .30])  # up, outwards and a little backwards
        out = unit(out - d * (out @ d))
        size = r * (.35 if k in (0, n - 1) else 1) * (1 + .15 * (dice.random(m) - .3))
        ring.append(p - out * r * .35 + (np.outer(np.cos(b), np.cross(d, out)) * 1.1 + np.outer(np.sin(b), out)) * size[:, None])
    return tube(ring, "moss", np.linspace(0, min(1, s[-1] / 2.6), n), joint, "Moss")


def moss():
    """The part between the upper bells moves with the bell in front of it, the part between the side bells stays."""
    out = []
    for i, way in enumerate(valleys()):
        split = BELLS[i][2] * (.92 if i < 3 else .80)
        upper = way[way[:, 0] < split + .02]
        out.append(strip(np.r_[upper[::-1] * [-1, 1, 1], upper], f"plate{i + 1}", .155 - .010 * i, i))
        lower = way[way[:, 0] > split - .02]
        if len(lower) > 5:
            out += [strip(lower * [k, 1, 1], f"plate{i + 1}" if i < 3 else "body", .16 - .010 * i, 10 + i) for k in (1, -1)]
    return out


def reeds():
    """Three clumps: blades that bend outwards and three cattails."""
    out = []
    for k in range(len(REEDS)):
        joint, dice = f"reed{k + 1}", np.random.default_rng(20 + k)
        at = JOINTS[joint]
        for j in range(7 if FINE else 5):
            a = TAU * j / 7 + dice.random() * .5
            way = np.array([np.cos(a), 0, np.sin(a) * .8])
            tall, lean, n = .60 + .34 * dice.random(), .20 + .24 * dice.random(), 5 if FINE else 3
            line = curve([at - UP * .12 + way * .02, at + way * (.05 + lean * .25) + UP * tall * .5, at + way * (.04 + lean) + UP * tall], np.linspace(0, 1, n))
            side, w = unit(np.cross(way, UP)), np.interp(np.linspace(0, 1, n), (0, .3, .7, 1), (.030, .046, .030, .001))
            out.append(tube([np.array([p - side * b, p + way * b * .30, p + side * b, p - way * b * .30]) for p, b in zip(line, w)], "leaf", np.linspace(0, 1, n), joint, "Reed"))
        for j in range(3):
            a = TAU * j / 3 + .7 + k
            way, tall = np.array([np.cos(a), 0, np.sin(a) * .8]), (1.02, .84, .72)[j]
            rows = [(t, w, w, w) for t, w in ((0, .012), (.48, .012), (.50, .036), (.56, .046), (.84, .046), (.90, .034), (.915, .010), (1, .003))]
            out.append(segment(at - UP * .12 + way * .03, at + way * (.08 + .10 * j) + UP * tall, rows, AHEAD + .5 * way, "cattail", joint, "Reed", around=7))
    return out


# ---------- head ----------
BRIM = np.array([(0, 1.33, 2.50), (.20, 1.40, 2.48), (.42, 1.52, 2.40), (.64, 1.67, 2.28), (.88, 1.745, 2.10), (1.14, 1.71, 1.86), (1.42, 1.62, 1.56), (1.72, 1.58, 1.22), (1.94, 1.64, .94)])
CROWN = np.array([0, 2.42, 1.44])


def head_point(u, t):
    """u along the brim from the nose to the wing, t from the crown to the brim."""
    u, t = np.broadcast_arrays(np.asarray(u, float), np.asarray(t, float))
    edge = curve(BRIM, u.ravel()).reshape(u.shape + (3,))
    foot = CROWN + np.array([1.30, -.42, -.50]) * (u ** 1.25)[..., None]
    p = foot + (edge - foot) * t[..., None]
    p[..., 1] = edge[..., 1] + (foot[..., 1] - edge[..., 1]) * (1 - t ** np.interp(u, (0, .3, .7, 1), (2.5, 2.2, 1.7, 1.2)))
    p[..., 1] += .035 * np.exp(-(p[..., 0] / .10) ** 2) * np.clip(1 - t, 0, 1) ** .5
    p[..., 1] -= .05 * np.exp(-(np.hypot(p[..., 0] - .44, (p[..., 2] - 2.14) * .8) / .11) ** 2)
    return p


def head():
    us = np.linspace(0, 1, 19 if FINE else 9)
    ts = np.array([0, .14, .28, .42, .55, .67, .77, .84, .86, .93, 1] if FINE else [0, .3, .55, .78, .86, 1])
    g = head_point(us[:, None], ts[None])
    inward = unit(CROWN - UP * .9 - g[:, -1])
    g[:, ts > .85] += unit(g[:, ts > .85] - [0, 1.55, 1.3]) * .028
    under = np.stack([g[:, -1]] + [g[:, -1] + inward * a + UP * b for a, b in ((.05, -.012), (.30, .05), (.62, .10))], 1)
    g[0, :, 0] = under[0, :, 0] = 0
    part = Part("Head")
    part.grid(g, "head", u=us, v=ts)
    part.grid(under, "inner", u=us, v=np.array([0, .06, .5, 1]))
    for i, c in enumerate(part.chart):
        p = np.array([part.p[k] for k in part.f[i]])
        away = -UP if c == "inner" else p.mean(0) - [0, 1.2, .9]
        if np.cross(p[2] - p[0], p[-1] - p[1]) @ away < 0:
            part.f[i], part.uv[i] = part.f[i][::-1], part.uv[i][::-1]
    return split(part.mirrored(), "head", "Head")


def eyes():
    out = []
    for s, k in (("L", 1), ("R", -1)):
        m = np.array([k, 1, 1])
        foot, top, look = m * EYE["foot"], m * EYE["head"], unit(np.array([.16 * k, -.03, 1.0]))
        rows = [(t, w, w, w) for t, w in ((-.22, .056), (.0, .058), (.25, .054), (.55, .064), (.82, .092), (1.02, .108), (1.14, .06))]
        out.append(segment(foot, top - look * .03, rows, AHEAD, "stalk", "eye" + s, "Eye", around=10))
        a, b = np.linspace(.02, np.pi - .02, 9 if FINE else 6), np.arange(14 if FINE else 8) / (14 if FINE else 8) * TAU
        q = [np.c_[np.sin(t) * np.cos(b), np.sin(t) * np.sin(b), np.full(len(b), np.cos(t))] for t in a]
        side = unit(np.cross(UP, look))
        part = tube([top + look * .025 + (r * [.116, .118, .108]) @ np.stack([side, np.cross(look, side), look]) for r in q], "eye", a / np.pi, "eye" + s, "Eye")
        flat = np.r_[np.concatenate(q), [[0, 0, 1], [0, 0, -1]]]
        part.uv = [.5 + .5 * flat[list(f)][:, :2] * [k, 1] for f in part.f]  # the picture is what one sees from the front
        out.append(part)
        # The hood sits on the eye like the cap of a mushroom, a little lower at the outer side: a calm, heavy look.
        tilt, n = unit(UP + m * [.22, 0, 0] - look * .20), 14 if FINE else 8
        e1, b = unit(np.cross(tilt, look)), np.arange(n) / n * TAU
        rows = ((.07, .112), (.135, .085), (.178, .035), (.186, .0), (.178, -.022), (.145, -.018), (.10, .005)) if FINE else ((.12, .095), (.186, .0), (.12, -.010))
        ring = [top + look * .032 + UP * .034 + tilt * h * .9 + r * .92 * (np.outer(np.sin(b), e1) + np.outer(np.cos(b), np.cross(e1, tilt))) for r, h in rows]
        out.append(tube(ring, "lid", np.linspace(.1, 1, len(ring)), "lid" + s, "Lid"))
        out[-1].uv = [uv[:, ::-1] for uv in out[-1].uv]
    return out


def feelers():
    """A long pair of three members and a short pair below it."""
    out = []
    for s, k in (("L", 1), ("R", -1)):
        m, n = np.array([k, 1, 1]), 25 if FINE else 10
        line = curve([FEELER[0] + np.array([-.02, -.03, -.10]), *FEELER, (.58, 1.08, 3.38), (.60, .62, 3.46)], np.linspace(0, 1, n)) * m
        t = np.linspace(0, 1, n)
        wide = np.interp(t, (0, .06, .3, .7, 1), (.058, .062, .046, .030, .006))
        cuts = [0] + [int(np.argmin(np.abs(line[:, 2] - FEELER[j][2]))) for j in (1, 2)] + [n - 1]
        for j, c in zip("ABC", (slice(a, b + 1) for a, b in zip(cuts, cuts[1:]))):
            out.append(rope(line[c], wide[c], t[c], "feeler", f"feeler{j}{s}", "Feeler"))
        n = 10 if FINE else 5
        short = curve([BARB + np.array([0, 0, -.1]), BARB, (.24, 1.36, 2.72), (.32, 1.10, 2.86), (.34, .92, 2.88)], np.linspace(0, 1, n)) * m
        out.append(rope(short, np.interp(np.linspace(0, 1, n), (0, .2, 1), (.034, .034, .005)), np.linspace(0, .6, n), "feeler", "barb" + s, "Feeler"))
    return out


# ---------- the body below ----------

def trunk_point(a, s):
    """a: 0 ahead to pi behind over the left side. s: 0 under the bells to 1 at the keel."""
    a, s = np.broadcast_arrays(np.asarray(a, float), np.asarray(s, float))
    x = (0, .12, .28, .46, .64, .82, 1)
    k, h = np.interp(s, x, (1.0, 1.0, .965, .86, .68, .42, 0)), np.interp(s, x, (1.98, 1.66, 1.38, 1.13, .95, .84, .80))
    c = np.cos(a)
    chin = np.clip(c, 0, 1) ** 2 * np.interp(s, (0, .3, .6, 1), (0, .02, .10, 0))
    return np.stack([1.40 * np.sin(a) * k, h, np.where(c > 0, 2.16, 2.02) * c * (k - chin)], -1)


def trunk():
    a, s = (np.linspace(0, np.pi, 19), np.array([0, .12, .28, .46, .64, .82, 1])) if FINE else (np.linspace(0, np.pi, 9), np.array([0, .28, .6, 1]))
    g = trunk_point(a[:, None], s[None])
    g[[0, -1], :, 0] = 0
    g[:, -1] = [0, .80, 0]
    part = Part("Trunk")
    part.grid(g, "trunk", u=a / np.pi, v=s)
    # The bed of the gills: a dark back below the upper bells, closed behind.
    z, e = np.linspace(1.25, -2.2, 13 if FINE else 7), np.linspace(0, np.pi / 2, 7 if FINE else 4)
    top, wide = np.interp(z, (-2.2, -2.0, -1.67, -1.23, -.74, .4, 1.25), (1.36, 1.56, 1.85, 2.10, 2.36, 2.8, 2.1)), np.interp(z, (-2.2, -1.8, -1.2, .6, 1.25), (.6, 1.15, 1.36, 1.4, 1.0))
    bed = np.stack([np.outer(wide, np.sin(e)), 1.45 + np.outer(top - 1.45, np.cos(e) ** .8), np.repeat(z[:, None], len(e), 1)], -1)
    bed = np.concatenate([bed, bed[-1:] * [.6, 1, 1] - [0, .55, 0], bed[-1:] * [0, 0, 1] + [0, .9, .1]])
    bed[:, 0, 0] = 0
    part.grid(bed, "inner", u=np.linspace(0, 1, len(bed)), v=np.linspace(.5, 1, len(e)))
    return hang(part.faced(lambda c: c - [0, 1.3, 0]).mirrored(), "body", "Trunk")


BREAST = np.array([0, 1.35, 1.2])


def pad(p, joint, chart, high):
    """A swollen tile over a patch of the body."""
    x, y = np.linspace(-1, 1, p.shape[0])[:, None], np.linspace(-1, 1, p.shape[1])[None]
    lift = (1 - np.abs(x) ** 3) * (1 - np.abs(y) ** 3) * high - .012
    part = Part("Tile")
    part.grid(p + unit(unit(p - BREAST) + [0, -.2, .3]) * lift[..., None], chart)
    return hang(part.faced(lambda c: c - BREAST), joint, "Tile")


def tiles():
    """Pale cushions of the breast: a broad middle row, then three rows to each side."""
    out, n = [], 6 if FINE else 4
    rows = (((-.17, .17), (.10, .24, .40, .58, .80)), ((.17, .46), (.06, .22, .40, .60, .80)), ((.46, .80), (.04, .24, .46, .70)), ((.80, 1.14), (.10, .34, .60)))
    for i, ((a0, a1), cuts) in enumerate(rows):
        for j, (s0, s1) in enumerate(zip(cuts, cuts[1:])):
            p = trunk_point(np.linspace(a0, a1, n)[:, None], np.linspace(s0, s1, n)[None])
            if i == 0:
                p[..., 1] -= .05 * (1 - np.linspace(-1, 1, n)[:, None] ** 2) * np.linspace(0, 1, n)[None]  # drawn down in the middle, a quiet mouth
                out.append(pad(p, "body", "tile0", .08))
            else:
                out += [pad(p * [k, 1, 1], "jaw" + s if i == 1 and j < 2 else "body", f"tile{(i + j) % 2}", .085 if i < 3 else .07) for s, k in (("L", 1), ("R", -1))]
    for i, (a0, a1) in enumerate(zip(FLANK, FLANK[1:])):  # the flanks between the legs
        for s0, s1 in ((.20, .42), (.44, .70)):
            p = trunk_point(np.linspace(a0, a1, n - 1)[:, None], np.linspace(s0, s1, n - 1)[None])
            out += [pad(p * [k, 1, 1], "body", "tile1", .07) for k in (1, -1)]
    return out


FLANK = (1.16, 1.46, 1.76, 2.06, 2.36, 2.66)


def tail():
    """Four broad plates that hang below the last bell, and the flesh that they cover."""
    a = np.arange(10) / 10 * TAU
    core = [np.stack([w * np.cos(a), np.full(10, y), -1.82 + .20 * np.sin(a)], 1) for w, y in ((.94, 1.56), (.90, 1.25), (.76, 1.00), (.54, .80), (.26, .66))]
    out = [tube(core, "ball", np.linspace(.35, .65, 5), "tail", "Tail")]
    for wide, y, z, high in ((1.00, 1.52, -1.96, .34), (.92, 1.24, -2.04, .30), (.76, 1.01, -2.00, .25), (.52, .83, -1.88, .22)):
        u, v = np.linspace(0, 1, 8 if FINE else 4), np.linspace(0, 1, 5 if FINE else 3)
        x = wide * u[:, None] * (1 - .10 * v[None])
        g = np.stack([x, y - high * v[None] * (1 - .45 * u[:, None] ** 2), z - .30 * np.sqrt(np.clip(1 - u[:, None] ** 2 * .96, 0, 1)) * (1 - .12 * v[None]) - .045 * np.sin(v[None] * 2.4)], -1)
        back = np.stack([g[:, -1] + [0, .02, .10], g[:, 0] + [0, 0, .14]], 1)
        g[0, :, 0] = back[0, :, 0] = 0
        part = Part("Tail")
        part.grid(g, "abdomen", u=u, v=v)
        part.faced(lambda c: c - [0, 1.5, -1.2])
        k = len(part.f)
        part.grid(np.concatenate([g[:, -1:], back], 1), "trunk", u=u, v=np.array([.45, .55, .9]))
        for f in range(k, len(part.f)):
            p = np.array([part.p[c] for c in part.f[f]])
            if np.cross(p[2] - p[0], p[-1] - p[1]) @ [0, -.3, 1] < 0:
                part.f[f], part.uv[f] = part.f[f][::-1], part.uv[f][::-1]
        out.append(hang(part.mirrored(), "tail", "Tail"))
    return out


# ---------- gills ----------
TALLS = (1.05, 1.40, 1.75, 2.10)  # height of the open fans behind bells 3 to 6

def gills():
    """Before every one of the four rear bells a pair of fans. They rest sunk in the body, the clips raise them."""
    out = []
    for i in range(3, 7):
        for s, k in (("L", 1), ("R", -1)):
            name, m, tall = f"gill{i + 1}{s}", np.array([k, 1, 1]), TALLS[i - 3]
            foot, wide = JOINTS[name], (.52, .50, .48, .46)[i - 3]
            rows = np.linspace(-.12, 1, 6 if FINE else 4)  # a dark wall behind the fans, from the body up into the bell
            wall = np.array([[foot + m * [x * wide * (1 - .25 * t), t * tall, -.10 + .10 * x ** 2 - .10 * t] for x in (0, .5, 1)] + [foot + m * [x * wide * (1 - .25 * t), t * tall, -.18 + .10 * x ** 2 - .10 * t] for x in (1, .5, 0)] for t in rows])
            out.append(tube(wall, "stem", np.linspace(0, 1, len(rows)), name, "Stem"))
            count = round((4 + 1.6 * tall) * (1 if FINE else .6))
            for q in np.linspace(0, 1, count):
                a = .0 + 1.2 * q ** 1.6  # from level to nearly upright
                out.append(feather(foot + m * [.20, (.10 + .80 * q) * tall, .0], unit(m * [np.cos(a), np.sin(a), .16]), .92 - .22 * q, .155, name))
    return out


def feather(root, way, long, wide, joint):
    """A curved leaf, seen from both sides."""
    t = np.linspace(0, 1, 6 if FINE else 4)
    face = unit(AHEAD - way * (AHEAD @ way))
    side = np.cross(face, way) * wide
    w = np.interp(t, (0, .25, .55, .85, 1), (.25, .85, 1.0, .62, .04))[:, None]
    mid = root + np.outer(t * long, way) + np.outer(t ** 2 * long * .16, unit(UP - way * way[1])) + np.outer(np.sin(t * np.pi) * .04, face)
    g, part = np.stack([mid - side * w - face * .02, mid + face * .028 * w, mid + side * w - face * .02], 1), Part("Gill")
    for k in (1, -1):
        start = len(part.p)
        part.grid(g - face * .004 * (1 - k), "gill", u=t)
        for f in range(len(part.f) // (1 if k > 0 else 2) if k < 0 else 0, len(part.f)):
            p = np.array([part.p[c] for c in part.f[f]])
            if min(part.f[f]) >= start and np.cross(p[2] - p[0], p[-1] - p[1]) @ face * k < 0:
                part.f[f], part.uv[f] = part.f[f][::-1], part.uv[f][::-1]
    return hang(part, joint, "Gill")


# ---------- limbs ----------
SHELL = np.array([(0, .10, .11, .10), (.015, .165, .175, .155), (.10, .185, .20, .17), (.35, .20, .22, .185), (.62, .205, .225, .19), (.80, .20, .215, .185), (.805, .222, .238, .205), (.95, .212, .226, .196), (.985, .19, .20, .175), (1.0, .12, .12, .11)])


def leg(i, s, k):
    """Hip ball, thigh, knee ball, shin, toe."""
    hip, knee, ankle, tip = (np.array(p) * [k, 1, 1] for p in LEGS[i])
    away = unit((tip - hip) * [1, 0, 1])
    out, down = UP + .25 * away, away + .20 * UP
    a, b, c = (f"leg{i + 1}{n}{s}" for n in "ABC")
    way, shin, toe = unit(knee - hip), unit(ankle - knee), unit(tip - ankle)
    return [ball(hip - way * .26, hip + way * .20, .235, out, a), segment(hip + way * .06, knee - way * .10, SHELL, out, "thigh", a, square=.86, bow=.03), ball(knee - way * .20 - shin * .02, knee + shin * .22, .185, away + .9 * UP, b),
            segment(knee + shin * .12, ankle + shin * .03, ((0, .08, .09, .08), (.02, .16, .17, .15), (.10, .185, .205, .165), (.22, .19, .21, .165), (.45, .168, .182, .15), (.70, .140, .150, .128), (.835, .126, .134, .116), (.84, .140, .148, .128), (.96, .128, .134, .116), (1.0, .08, .08, .08)), down, "shin", b, square=.86, bow=.05),
            segment(ankle - toe * .05, tip, ((0, .07, .07, .07), (.04, .108, .112, .098), (.25, .100, .104, .090), (.60, .072, .076, .064), (.90, .040, .042, .036), (1.0, .018, .018, .018)), down, "toe", c, "Toe", around=10, square=.9)]


def arm(data):
    """Shoulder ball, upper arm, and the pale joints between it and the claw."""
    s, big = data["side"], 1.18 if data is HAMMER else .95
    a, b, c = (np.array(data[n]) for n in ("shoulder", "elbow", "wrist"))
    way, fore, along, out = unit(b - a), unit(c - b), data["frame"][2], UP + .6 * AHEAD + np.array([data["k"] * .3, 0, 0])
    return [ball(a - way * .30, a + way * .24, .25 * big, out, "armA" + s), segment(a + way * .06, b - way * .02, SHELL * [1, *[1.08 * big] * 3], out, "arm", "armA" + s, "Arm", around=14, square=.86, bow=.04),
            ball(b - way * .16 - fore * .10, b + fore * .40, .225 * big, out, "armB" + s), segment(b + fore * .24, c + along * .04, SHELL[1:-1] * [1, *[.98 * big] * 3], out, "arm", "armB" + s, "Arm", around=14, square=.86), ball(c - along * .12, c + along * .26, .20 * big, out, "hand" + s)]


# Along the hammer: half width across, half depth.
HAM = np.array([(.0, .22, .22), (.03, .34, .33), (.10, .48, .46), (.22, .59, .57), (.40, .65, .63), (.58, .68, .66), (.76, .70, .69), (.835, .70, .69), (.845, .715, .705), (.94, .70, .69), (1.0, .655, .65)])
TALL = .97


def hammer():
    """A bronze block with a round back, a flat face and a bay at the open side where other claws have a second finger."""
    n, rows, frame, at = 28 if FINE else 14, HAM if FINE else HAM[[0, 2, 4, 6, 8, 10]], HAMMER["frame"], np.array(HAMMER["wrist"])
    a = np.arange(n) / n * TAU + np.pi  # u = .5 lies at the open side
    cut = np.exp(-(np.abs((a - np.pi) % TAU - np.pi) / .50) ** 4)  # 1 in the bay
    c, q = (np.sign(f) * np.abs(f) ** .80 for f in (np.cos(a), np.sin(a)))
    ring = [at + np.stack([c * deep * (1 + .05 * cut * t), q * across, t * TALL - cut * .22 * np.clip((t - .30) / .70, 0, 1) ** 1.5], 1) @ frame for t, across, deep in rows]
    part, face, middle = Part("Hammer"), Part("Hammer"), at + frame[2] * .5
    part.grid(ring, "hammer", u=rows[:, 0], loop=True)
    top, mid = part.point(at), at + np.array([-.06, 0, TALL * .985]) @ frame
    inner = [mid + (ring[-1] - mid) * k + np.outer(cut * b, frame[2]) for k, b in ((1, 0), (.965, 0), (.5, .05))]
    face.grid(inner, "face", u=(0, .12, .6), loop=True)
    end = face.point(mid)
    for j in range(n):
        part.face((j, (j + 1) % n, top), [(0, j / n), (0, (j + 1) / n), (0, (j + .5) / n)], "hammer")
        face.face((2 * n + j, 2 * n + (j + 1) % n, end), [(.6, j / n), (.6, (j + 1) / n), (1, (j + .5) / n)], "face")
    for p in (part, face):  # in these two charts u goes around
        p.uv = [uv[:, ::-1] for uv in p.uv]
    return [hang(p.faced(lambda c: c - middle), "handR", "Hammer") for p in (part, face)]


# The slim claw: back edge (c, l), biting edge (c, l), half thickness. l runs along the hand, c to the open side.
HOOK = (((-.10, .02), (.12, .02), .105), ((-.19, .12), (.17, .12), .165), ((-.22, .26), (.16, .24), .18), ((-.225, .42), (.06, .40), .165), ((-.215, .58), (-.02, .55), .14), ((-.19, .76), (-.04, .74), .11), ((-.14, .94), (-.02, .92), .078), ((-.07, 1.08), (.01, 1.06), .046), ((.01, 1.20), (.02, 1.195), .006))
THUMB = (((.30, .16), (.06, .20), .10), ((.335, .30), (.08, .33), .13), ((.325, .46), (.13, .46), .115), ((.285, .64), (.15, .63), .09), ((.225, .82), (.14, .80), .062), ((.155, .98), (.11, .965), .036), ((.07, 1.12), (.06, 1.115), .005))


def blade(stations, frame, at, chart, joint, around):
    """A claw half between its back edge and its biting edge. v = .5 is the back, 0 the bite."""
    n = around if FINE else 6
    q, r, ring = np.cos(np.arange(n) / n * TAU), np.sin(np.arange(n) / n * TAU), []
    for (c0, l0), (c1, l1), w in thin(stations):
        back, bite = np.array([c0, 0, l0]), np.array([c1, 0, l1])
        side = np.sign(r) * np.abs(r) ** .85 * (1 - .22 * np.maximum(q, 0)) * w
        ring.append(at + ((back + bite) / 2 + (bite - back) / 2 * q[:, None] + np.outer(side, [0, 1.0, 0])) @ frame)
    t = np.r_[0, np.cumsum(length(np.diff([np.mean(r, 0) for r in ring], axis=0)))]
    return tube(ring, chart, t / t[-1], joint, "Claw")


def bites(stations, frame, at, joint, count, first, last, size):
    """Small dark teeth along the biting edge."""
    line, out = curve([(c1, 0, l1, c1 - c0, 0, l1 - l0) for (c0, l0), (c1, l1), _ in stations], np.linspace(0, 1, 200)), []
    for i in range(count if FINE else 0):
        k = int((first + (last - first) * (i + .5) / count) * 199)
        ahead, way, root = unit(line[min(k + 3, 199), :3] - line[k - 3, :3]), unit(line[k, 3:]), line[k, :3]
        big = size * (1 - .4 * i / count) * (1 + .3 * (i % 2))
        out.append(segment(at + (root - way * big * .5) @ frame, at + (root + way * big) @ frame, [(0, big * .5, big * .6, big * .6), (1, .003, .003, .003)], ahead @ frame, "tooth", joint, "Tooth", around=5))
    return out


def slim():
    frame, at = SLIM["frame"], np.array(SLIM["wrist"])
    frame = frame * 1.18
    return [blade(HOOK, frame, at, "claw", "handL", 14), blade(THUMB, frame, at, "finger", "fingerL", 12), *bites(HOOK, frame, at, "handL", 8, .42, .90, .040), *bites(THUMB, frame, at, "fingerL", 8, .30, .90, .036)]


# ---------- all together ----------

def build(fine):
    global FINE
    FINE = fine
    parts = [*bells(), *side_bells(), *moss(), *reeds(), *head(), *eyes(), *feelers(), trunk(), *tiles(), *tail(), *gills(), *arm(HAMMER), *arm(SLIM), *hammer(), *slim()]
    for i in range(3):
        parts += leg(i, "L", 1) + leg(i, "R", -1)
    count = {}
    for p in parts:
        count[p.name] = count.get(p.name, 0) + p.triangles()
    print("  ".join(f"{k} {v}" for k, v in count.items()), " all", sum(count.values()))
    return parts


def main():
    WORK.mkdir(exist_ok=True)
    atlas = Atlas(2048)
    paints(atlas)
    for name, fine in (("boss", True), ("boss_low", False)):
        parts = build(fine)
        for p in parts:
            at = np.array(p.p, float)
            at[:, 1] = lower(at[:, 1]) if flat(p.joint) else at[:, 1] + DROP[p.joint]
            if p.name in SQUEEZED:
                at[:, 0] *= BROAD
            else:
                at[:, 0] += SHIFT[p.joint] if SHIFT[p.joint] or p.joint not in ("body", "head", "tail") else at[:, 0].mean() * (BROAD - 1)
            p.p = list(at) if isinstance(p.p, list) else at
            p.n = p.normals()
        if fine and "keep" not in sys.argv:
            image = atlas.paint(parts)
            for size, quality in ((2048, 86), (1024, 84)):
                jpeg(image, WORK / f"boss_{size}.jpg", size, quality)
        mesh = gather(parts, atlas)
        source = mesh.pop("source")
        number = np.concatenate([[RIG.index[p.joint]] * len(p.p) for p in parts])[source]
        mesh["joints"], mesh["weights"] = four({n: (number == i) * 1.0 for i, n in enumerate(RIG.names)}, RIG.names)
        mesh["part"] = np.concatenate([[p.name] * len(p.p) for p in parts])[source]
        np.savez(WORK / f"{name}.npz", **mesh)
    write("shape" in sys.argv)


main()
