"""The lock-gleaner of floor 24 (a provisional name), a salamander-like scrap collector: shape, colours and skin.
Skeleton: floor_024_goblin_motion.py. Clips: floor_024_goblin_clips.py. Building blocks: floor_024_goblin_parts.py.

blender -b --factory-startup --python-exit-code 1 -P build_floor_024_goblin.py
Measured from sheets/goblin.png: 480 pixels are one metre, the ground is at y 660. Numbers below are sheet pixels: x from the front view
(middle at 757), y up from the ground, z forward from the side view (0 at x 340).
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import floor_024_goblin_paint as ink  # noqa: E402
from floor_024_creature import Atlas, Body, curve, ease, gather, gradient, joint, jpeg, length, march, settle, unit  # noqa: E402
from floor_024_goblin_motion import D0, DRAPE, JOINTS, N0, PALM, PX, RIG, S0, in_hand  # noqa: E402
from floor_024_goblin_parts import Piece, block, circle, cloth, egg, jag, join, lathe, limb, m, rod, torn, tube  # noqa: E402
from floor_024_rig import four  # noqa: E402

WORK = HERE.parent / "work"
LEFT = np.array([1.0, 0, 0])
FINE = True  # False: the version for far away, with the same picture and joints

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)


def pick(fine, coarse):
    return fine if FINE else coarse


def J(n):
    return JOINTS[n]


# ---------- anatomy: rows of x, y, z, half width, half depth ----------
TORSO = limb([(0, 205, -34, 50, 46), (0, 240, -28, 62, 58), (0, 295, -14, 58, 54), (0, 345, 0, 60, 56), (0, 388, 26, 66, 60), (0, 417, 60, 57, 50), (0, 434, 90, 48, 40), (0, 440, 116, 43, 25), (0, 445, 142, 35, 12), (0, 450, 158, 26, 5)])
THROAT = egg((0, 431, 112), (45, 24, 40))
ARM = limb([(60, 402, 36, 24, 24), (84, 386, 38, 22, 24), (112, 344, 35, 17, 19), (134, 311, 31, 15, 17.5), (146, 292, 33, 15.5, 17.5), (166, 256, 43, 15, 16), (188, 217, 58, 11.5, 12.5), (200, 196, 66, 11.5, 12.5), (206, 185, 69, 13, 13)])
LEG = limb([(46, 238, -10, 32, 38), (63, 210, 22, 29, 34), (80, 184, 42, 27, 30), (87, 164, 47, 22.5, 25), (84, 140, 36, 20, 22), (78, 112, 21, 15.5, 17.5), (73, 85, 10, 12.5, 14), (71, 62, 3, 13, 15), (71, 44, 1, 15, 16.5), (70, 24, 2, 13, 15)], count=38)
TAIL = limb([(0, 232, -48, 40, 36), (0, 190, -70, 33, 31), (0, 140, -84, 28, 27), (0, 98, -98, 23, 24), (0, 62, -120, 18, 19), (0, 36, -148, 12, 13), (0, 20, -176, 7, 7.5), (0, 10, -198, 2.5, 3)], count=36)
BODY = Body([(TORSO, 0), (THROAT, .02), (ARM, .03), (LEG, .03), (TAIL, .03)])
INSTEP = limb([(69, 40, -6, 17, 18), (72, 30, 12, 17, 17), (79, 22, 36, 21, 13), (86, 14, 62, 26, 9), (90, 9, 82, 26, 6)])
HEEL = egg((69, 17, -5), (16, 18, 17))
TOE_TIPS = [(40, 124), (92, 158), (134, 138), (164, 88)]  # x, z of the claws of the left foot
TOE_BASE = [(72, 26, 26), (80, 27, 30), (87, 26, 28), (90, 24, 20)]
TOES = [limb([(*b, 10, 9.5), ((b[0] * 2 + x) / 3, b[1] * .74 + 1, (b[2] * 2 + z) / 3, 9, 9), ((b[0] + x * 1.6) / 2.6, 10.5, (b[2] + z * 1.6) / 2.6, 7.4, 7.4), ((b[0] + x * 3.4) / 4.4, 8, (b[2] + z * 3.4) / 4.4, 7.2, 7.2), (x, 4.6, z, 4.0, 4.4)])
        for b, (x, z) in zip(TOE_BASE, TOE_TIPS)]
FOOT = Body([(INSTEP, 0), (HEEL, .022), (LEG, .022)] + [(t, .010) for t in TOES])
# Fingers in the left hand: base and tip (along, towards the thumb).
FINGERS = [((56, 20), (133, 46)), ((63, 7), (146, 10)), ((63, -8), (140, -19)), ((54, -22), (112, -62))]
THUMB = ((26, 14), (84, 58))


def hand_limb(rows):
    """rows: along, aside, back, half width, half thickness"""
    r = np.array(rows, float)
    return limb(np.c_[[in_hand(*q[:3]) for q in r], r[:, 3:]], flat=S0)


PALMS = hand_limb([(-8, 0, 0, 12.5, 11.5), (12, 0, 0, 15, 11), (34, 1, 0, 23, 10.5), (54, 0, 0, 30, 10), (66, 0, 0, 27, 8)])


def digit(a, b, thick=1.0):
    (a0, b0), (a1, b1) = a, b
    at = lambda t: (a0 + (a1 - a0) * t, b0 + (b1 - b0) * t)  # noqa: E731
    return hand_limb([(*at(0), 1, 9.2 * thick, 8.8 * thick), (*at(.25), 1.5, 8.4 * thick, 8.0 * thick), (*at(.50), 1.5, 8.6 * thick, 8.6 * thick), (*at(.74), .5, 6.4 * thick, 6.6 * thick), (*at(.90), 0, 6.6 * thick, 6.4 * thick), (*at(1), -1.5, 3.2 * thick, 3.4 * thick)])


DIGITS = [digit(a, b) for a, b in FINGERS]
THUMBS = digit(*THUMB, thick=1.1)
HAND = Body([(PALMS, 0), (ARM, .012)] + [(d, .009) for d in DIGITS] + [(THUMBS, .012)])

# ---------- head fields ----------
SKULL = Body([(egg((0, 478, 142), (80, 46, 68)), 0), (egg((0, 468, 170), (58, 22, 53)), .030), (egg((46, 487, 163), (25, 17, 23)), .012), (egg((60, 466, 122), (24, 18, 36)), .022),
              (limb([(22, 487, 189, 4, 4), (35, 495, 186, 6, 6), (50, 501, 172, 6.5, 6.5), (64, 498, 152, 5, 5), (70, 492, 138, 4, 4)]), .010)])
CHIN = egg((0, 467, 136), (79, 31, 82))
JAW = Body([(CHIN, 0)])
JAWSKIN = Body([(CHIN, 0), (THROAT, .020), (TORSO, .022), (ARM, .02)])
MID = 132  # the head is a fan about this place
CORNER = 70.0


def lip(a):
    """Height of the mouth line; a: degrees from the front."""
    return np.interp(a, [0, 10, 24, 40, 55, 66, 74, 90, 180], [458.5, 461, 462.5, 463, 465, 468.5, 472.5, 470, 468])


EYE_IN, EYE_OUT = m((29, 481, 189)), m((61, 492.5, 160))


def mouth_share(a):
    """How far the cheek behind the corner of the mouth goes with the jaw."""
    return ease(CORNER + 34, CORNER - 16, a)


def spokes(a, f):
    a, f = np.broadcast_arrays(np.radians(np.atleast_1d(a)), np.radians(f))
    return np.stack([np.sin(a) * np.cos(f), np.sin(f), np.cos(a) * np.cos(f)], -1)


def build_head():
    out = Piece("Head")
    # Upper half. Columns go round from the nose to the neck, rows up from the lip.
    A = pick(np.r_[np.linspace(0, 27, 6), np.linspace(32, 66, 9), 71, 78, 88, 102, 120, 140, 160, 180], np.array([0, 14, 28, 38, 50, 62, 72, 95, 130, 180.0]))
    F = pick(np.array([0, 2.4, 5, 8.5, 12, 15.5, 19, 22.5, 26.5, 33, 45]), np.array([0, 5, 10, 16, 22, 30, 45.0]))
    start_of = lambda a: np.stack([0 * a, lip(a), 0 * a + MID], -1)  # noqa: E731
    rows = []
    for f in F:
        q = np.array([march(SKULL, m(s), spokes(a, f), .35)[0] for a, s in zip(A, start_of(A))])
        rows.append(q)
    P = np.array(rows)
    P[:, [0, -1], 0] = 0
    P[0] += (m((0, 0, 0)) - P[0] + m(start_of(A))) * .012  # the lip rolls in a little
    s, n0 = len(out.p), 0
    u, w = ink.head_u(A), ink.head_v(F)
    out.grid(P.transpose(1, 0, 2), "head", u, w)
    out.turn_out(n0, m((0, 470, MID)))
    p = np.array(out.p)
    n = gradient(SKULL, p, .0022)
    a = np.repeat(A, len(F))
    f = np.tile(F, len(A))
    k = np.where(a > CORNER - 3, mouth_share(a) * ease(11, 0, f), 0)
    out.done(s, n, {"head": 1 - k, "jaw": k})
    upper = P
    # Lower half.
    A2 = pick(np.r_[np.linspace(0, 64, 11), 71, 78, 88, 102, 120, 145, 180], np.array([0, 18, 36, 54, 71, 88, 110, 140, 180.0]))
    F2 = pick(np.array([0, 4, 9, 15, 23, 34, 48, 64, 90]), np.array([0, 8, 20, 40, 64, 90.0]))
    rows = []
    for f in F2:
        rows.append(np.array([march(JAW, m(s), spokes(a, -f), .35)[0] for a, s in zip(A2, start_of(A2))]))
    P = np.array(rows)
    front = ease(CORNER + 6, CORNER - 12, A2)[:, None]
    P[0] = P[0] - (P[0] - m(start_of(A2))) * .018 * front + [0, .0004, 0] * front
    back = A2 > CORNER
    P[0, back] = np.array([march(SKULL, m(s), spokes(a, 0), .35)[0] for a, s in zip(A2[back], start_of(A2)[back])])
    P[0] = np.where(back[:, None], P[0] + (m(start_of(A2)) - P[0]) * .012, P[0])
    P[:, [0, -1], 0] = 0
    P[-1] = m((0, 0, 0)) + P[-1].mean(0) * [0, 1, 1]
    s, f0 = len(out.p), len(out.f)
    out.grid(P.transpose(1, 0, 2), "jaw", np.minimum(A2 / 140, 1), F2 / 90)
    out.turn_out(f0, m((0, 466, MID - 10)))
    p = np.array(out.p[s:])
    n = gradient(JAWSKIN, p, .004)
    a, f = np.repeat(A2, len(F2)), np.tile(F2, len(A2))
    k = np.where(a < CORNER - 3, 1, mouth_share(a))
    k = k + (1 - k) * ease(40, 80, f) * ease(120, 80, a) * .6
    out.done(s, n, {"jaw": k, "head": 1 - k})
    # The same lip behind the corner: same place, same normal.
    own = np.array(out.p)
    top = [k * len(F) for k in np.flatnonzero(A >= CORNER - 3)]
    for i in [s + k * len(F2) for k in np.flatnonzero(A2 >= CORNER - 3)]:
        d = length(own[top] - own[i])
        j = top[int(np.argmin(d))]
        if d.min() < .003:
            out.n[i] = out.n[j] = unit(out.n[i] + out.n[j])
            for w_ in out.w.values():
                w_[i] = w_[j]
    inside(out, upper[0], P[0], A, A2)
    return out.both(weld=True)


def inside(out, top, low, A, A2):
    """Palate, floor, tongue and a few small teeth."""
    back = m((0, 466, 104))
    for edge, angle, h, share_, box in ((top, A, 7, "head", (0, 0, 1, .45)), (low, A2, -7, "jaw", (0, 0, 1, .45))):
        use = angle <= CORNER + 9
        e = edge[use]
        rows = [e + [0, .0006 * np.sign(h), 0]]
        for k, y in ((.30, h * .8), (.66, h)):
            rows.append(e + (back - e) * k + m((0, y, 0)))
        rows.append(np.tile(back + m((0, h * .4, 0)), (len(e), 1)))
        rows = np.array(rows)
        rows[:, 0, 0] = 0
        s, f = len(out.p), len(out.f)
        out.grid(rows.transpose(1, 0, 2), "mouth", box=box)
        up = np.array([0, -1.0 if h > 0 else 1.0, 0])
        out.turn_out(f, lambda q: up)
        out.done(s, np.tile(up, (len(out.p) - s, 1)), {share_: 1.0})
    if not FINE:
        return
    t = np.linspace(0, 1, 5)
    s, f = len(out.p), len(out.f)
    rows = [[(0, 459 + 3 * math.sin(k * 3) - 5 * k * k, 112 + 82 * k), (16 * (1 - k ** 3) + 2, 457 - 5 * k * k, 112 + 80 * k), (26 * (1 - k ** 4) + 2, 452 - 4 * k * k, 112 + 78 * k)] for k in t]
    out.grid(m(rows), "mouth", box=(0, .55, 1, 1))
    out.turn_out(f, lambda q: np.array([0, 1.0, 0]))
    out.done(s, np.tile(unit([0, 1.0, .2]), (15, 1)), {"jaw": 1.0})
    for edge, angle, drop, share_, spots in ((top, A, -1, "head", (9, 22, 35, 48, 60)), (low, A2, 1, "jaw", (17, 33, 50))):
        for i, a in enumerate(spots):
            q = np.array([np.interp(a, angle, edge[:, k]) for k in range(3)])
            q = q + (back - q) * .10 + m((0, -drop * 3.0, 0))
            size = (9, 6, 7.5, 6, 5)[i] * (1 if drop < 0 else .8)
            o = spokes(np.array([a]), 0)[0]
            side = np.cross(o, [0, 1.0, 0])
            s = len(out.p)
            for c in (side * 2.3, -side * 2.3, o * -2.6):
                out.point(q + m(c))
            tip = out.point(q + m((0, drop * size, 0)) - m(o * 1.0))
            f = len(out.f)
            for j in range(3):
                out.face((s + j, s + (j + 1) % 3, tip), [(.5, .5)] * 3, "tooth")
            out.turn_out(f, q + m((0, drop * size * .3, 0)) - m(o * .8))
            out.done(s, np.array([unit(o + side * .6), unit(o - side * .6), -o, unit(o)]), {share_: 1.0})


def build_lids(head):
    """A lid over each eye, folded up behind the upper line. Its lower edge belongs to the joint `lid`."""
    p = np.array(head.p)
    tree = BVHTree.FromPolygons([tuple(q) for q in p], [tuple(f) for f, c in zip(head.f, head.chart) if c in ("head", "jaw")])
    move = np.array([0, -.0235, .0035])
    out = Piece("Lids")
    way = EYE_OUT - EYE_IN
    front = unit(np.cross(way, [0, 1.0, 0]))
    front = front if front[2] > 0 else -front
    s = np.linspace(-.05, 1.06, pick(8, 5))
    top = np.interp(s, [-.05, .2, .5, .8, 1.06], [.03, .13, .20, .19, .09])
    low = np.interp(s, [-.05, .2, .5, .8, 1.06], [-.02, -.13, -.165, -.14, -.02])
    up = unit(np.cross(way, front))
    up = up if up[1] > 0 else -up
    rows, N, K = [], [], (0, .35, .7, 1)
    for k in K:
        for a, b in zip(s, top + (low - top) * k):
            q = EYE_IN + way * a + up * length(way) * b
            hit = tree.ray_cast(tuple(q + front * .05), tuple(-front), .12)
            N.append(np.array(hit[1]) if np.array(hit[1]) @ front > 0 else -np.array(hit[1]))
            rows.append(np.array(hit[0]) + N[-1] * (.0022 if k else .0003) - move * k)
    n = len(s)
    out.grid(np.array(rows).reshape(4, n, 3), "lid")
    out.turn_out(0, lambda q: front)
    k = np.repeat(K, n).astype(float)
    out.done(0, np.array(N), {"head": 1 - k, "lid": k})
    return out.both()


# ---------- body ----------

def chain(p, names, points, wide):
    """Shares along a chain of joints; points: places of the joints after the first, with the end."""
    rest, out = np.ones(len(p)), {}
    for i, n in enumerate(names):
        if i < len(names) - 1:
            here = rest * (1 - joint(p, points[i], points[i + 1], points[i + 2], wide[i] / PX))
            out[n], rest = here, rest - here
        else:
            out[n] = rest
    return out


def spine(p):
    """Shares of hips, spine, chest, neck, head for points of the trunk."""
    names, out, rest = ("hips", "spine", "chest", "neck", "head"), {}, np.ones(len(p))
    for name, after, way, wide in (("hips", "spine", (0, 1, 0), 26), ("spine", "chest", (0, 1, .1), 28), ("chest", "neck", (0, .72, .7), 22), ("neck", "head", (0, .45, .9), 16)):
        k = rest * (1 - ease(-wide / PX, wide / PX, (p - J(after)) @ unit(way)))
        out[name], rest = k, rest - k
    out[names[-1]] = rest
    return out


def throat(p):
    """Shares of the trunk; the skin below the chin goes with the jaw."""
    w = spine(p)
    k = ease(98 / PX, 136 / PX, p[:, 2]) * ease(400 / PX, 425 / PX, p[:, 1]) * .9
    w = {n: v * (1 - k) for n, v in w.items()}
    w["jaw"] = k
    return w


def build_body():
    body, legs = Piece("Body"), Piece("Body")
    # Trunk: half a ring from front to back, mirrored.
    t = pick(np.array([.10, .20, .30, .40, .49, .57, .65, .73, .80, .87, .94, 1]), np.array([.12, .34, .50, .65, .80, 1]))
    a = np.linspace(0, np.pi, pick(10, 5))
    s = np.linspace(0, 1, len(TORSO.p))
    at = lambda x: np.stack([np.interp(t, s, x[:, k]) for k in range(x.shape[1])], 1)  # noqa: E731
    c, up, r = at(TORSO.p), unit(at(TORSO.up)), at(TORSO.r)
    up = up * np.sign(-up[:, 2:3])  # to the back
    P = c[:, None] + np.sin(a)[None, :, None] * LEFT * r[:, None, :1] - np.cos(a)[None, :, None] * up[:, None] * r[:, None, 1:]
    P[:, [0, -1], 0] = 0
    body.grid(P, "belly", t, a / np.pi)
    body.turn_out(0, lambda q: q - c[np.argmin(length(c - q))])
    p = np.array(body.p)
    body.done(0, gradient(Body([(TORSO, 0), (THROAT, .02), (CHIN, .02)]), p, .004), throat(p))
    body = body.both(weld=True)
    # Legs with ankles; the skirt hides where they enter the trunk.
    only = Body([(LEG, 0), (TAIL, .02), (INSTEP, .02), (HEEL, .012)])
    t = pick(np.array([.06, .15, .24, .32, .385, .45, .52, .59, .665, .74, .81, .875, .93, 1]), np.array([.08, .26, .41, .53, .70, .88, 1]))
    tube(legs, LEG, t, pick(11, 6), "leg", lambda p, t: blend_hips(p, chain(p, ("thighL", "shinL", "footL"), [J("thighL"), J("shinL"), J("footL"), J("footL") + m((4, -30, 22))], (24, 15))), only)
    arms = Piece("Body")
    t = pick(np.array([.10, .26, .38, .47, .55, .63, .72, .82, .91, 1]), np.array([.12, .45, .56, .75, 1]))
    tube(arms, ARM, t, pick(10, 6), "arm", lambda p, t: arm_shares(p), Body([(ARM, 0), (PALMS, .012)]))
    tail = Piece("Body")
    t = pick(np.array([.0, .16, .30, .42, .54, .66, .77, .87, .95]), np.array([.05, .4, .7, .93]))
    tube(tail, TAIL, t, pick(10, 6), "tail", lambda p, t: tail_shares(p), TAIL)
    return join([body, legs.both(), arms.both(), tail], "Body")


def blend_hips(p, w):
    k = ease(228 / PX, 190 / PX, p[:, 1] - (p[:, 2]) * .25)
    w = {n: v * k for n, v in w.items()}
    w["hips"] = 1 - k
    return w


def arm_shares(p):
    w = chain(p, ("shoulderL", "upperL", "lowerL", "handL"), [J("shoulderL"), J("upperL"), J("lowerL"), J("handL"), J("handL") + m(D0 * 40)], (14, 16, 12))
    return w


def tail_shares(p):
    out, rest = {}, np.ones(len(p))
    for a, b, way, wide in (("hips", "tail1", (0, -.9, -.4), 22), ("tail1", "tail2", (0, -.92, -.4), 34), ("tail2", "tail3", (0, -.75, -.65), 26)):
        k = rest * (1 - ease(-wide / PX, wide / PX, (p - J(b)) @ unit(way)))
        out[a], rest = k, rest - k
    out["tail3"] = rest
    return out


def build_feet():
    out = Piece("Feet")

    def weight(p, t):
        k = ease(44 / PX, 78 / PX, p[:, 2])
        return {"footL": 1 - k, "toesL": k}
    ground = lambda rows: np.maximum(rows, [-9, .003, -9])  # noqa: E731
    low = lambda p: p[:, 1] < .008  # noqa: E731
    tube(out, INSTEP, pick(np.array([0, .25, .5, .75, 1]), np.array([0, .5, 1])), pick(10, 6), "instep", weight, FOOT, hold=low, lift=ground)
    heel(out)
    for i, t in enumerate(TOES):
        tube(out, t, pick(np.array([0, .25, .48, .66, .84, 1]), np.array([.1, .55, 1])), pick(6, 4), "toe", weight, None, hold=low, lift=ground, v0=.25)
        x, z = TOE_TIPS[i]
        b = TOE_BASE[i]
        way = unit([x - b[0], 0, z - b[2]])
        claw(out, np.array([x, 5, z]) - way * 3, way, 13, 3.6, {"toesL": 1.0})
    for a, b in zip(TOES, TOES[1:]):
        web(out, a, b, (.14, .95), weight, np.array([0, 1.0, 0]), (3.5, 2), .12, floor=True)
    return out.both()


def heel(out):
    s, f = len(out.p), len(out.f)
    c, n = m((69, 18, -3)), pick(9, 6)
    rows = []
    for h in pick((-70, -35, -5, 25, 52), (-60, 0, 45)):
        e = math.radians(h)
        rows.append([c + m((math.sin(a) * 17 * math.cos(e), math.sin(e) * 24, math.cos(a) * 18 * math.cos(e))) for a in np.arange(n) / n * 2 * np.pi])
    P = np.array(rows)
    P = settle(FOOT, P.reshape(-1, 3), 5, .012).reshape(P.shape)
    out.grid(np.maximum(P, [-9, .003, -9]), "instep", loop=True, box=(0, 0, .3, 1))
    out.turn_out(f, c)
    p = np.array(out.p[s:])
    out.done(s, gradient(FOOT, p, .006), {"footL": 1.0})
    # The spur above the heel.
    claw(out, np.array([69, 44, -11]), unit([0, -.15, -1]), 12, 6, {"footL": 1.0}, "instep")


def claw(out, root, way, size, r, shares, chart="claw"):
    side = unit(np.cross([0, 1.0, 0], way))
    if not FINE:
        rod(out, [root, root + way * size - np.array([0, size * .2, 0])], [r, r * .3], 3, chart, shares, caps=(False, True))
        return
    rod(out, [root, root + way * size * .55 + np.array([0, .6, 0]), root + way * size - np.array([0, size * .30, 0])], [r, r * .85, r * .22], 5, chart, shares, caps=(False, True), up=side)


def web(out, a, b, run, weight, up, rise, hollow, floor=False):
    """Skin between two toes or fingers: two sides and a hollow front edge."""
    s = np.linspace(0, 1, len(a.p))
    at = lambda f, t: np.array([np.interp(t, s, f.p[:, k]) for k in range(3)])  # noqa: E731
    R, C = pick((5, 5), (3, 3))
    for side in (1, -1):
        rows = []
        for i, t in enumerate(np.linspace(*run, R)):
            row = []
            for k in np.linspace(0, 1, C):
                reach = t - hollow * math.sin(math.pi * k) * (t - run[0]) / (run[1] - run[0]) * (.8 + .5 * t)
                q = at(a, reach) * (1 - k) + at(b, reach) * k
                sag = math.sin(math.pi * k) * (rise[0] * (1 - t) + rise[1] * t) / PX
                q = q - up * (sag * (1.4 if floor else .6)) + up * side * .0009
                if floor:
                    q[1] = max(q[1], .0035 + .0015 * side)
                row.append(q)
            rows.append(row)
        start, first = len(out.p), len(out.f)
        out.grid(rows, "web" if side < 0 or floor else "webback")
        out.turn_out(first, lambda q: up * side)
        p = np.array(out.p[start:])
        n = np.tile(up * side, (len(p), 1))
        out.done(start, n, weight(p, np.repeat(np.linspace(*run, R), C)))


def build_hands():
    out = Piece("Hands")
    along = lambda p: (p - J("handL")) @ D0 * PX  # noqa: E731
    aside = lambda p: (p - J("handL")) @ S0 * PX  # noqa: E731

    def fingers(p):
        """Shares of the finger groups by place; the skin between two fingers hangs on both."""
        a, b = along(p), aside(p)
        fan = b / np.maximum(a + 40, 30) * 110  # the fan of fingers made parallel
        A = ease(9, 24, fan)
        C = ease(-19, -33, fan)
        B = 1 - A - C
        k1, k2 = ease(50, 68, a), ease(88, 110, a + .25 * np.maximum(-b - 20, 0))
        w = {"handL": 1 - k1}
        for n, k in (("A", A), ("B", B), ("C", C)):
            w[f"fing{n}1L"], w[f"fing{n}2L"] = k * k1 * (1 - k2), k * k1 * k2
        return w
    tube(out, PALMS, pick(np.array([0, .25, .5, .75, .95]), np.array([0, .5, .95])), pick(10, 6), "palm", lambda p, t: hand_base(p, along), HAND, hold=lambda p: along(p) > 52)
    for i, d in enumerate(DIGITS):
        g = "ABBC"[i]

        def rigid(p, t, g=g):
            a = along(p)
            k1, k2 = ease(48, 70, a), ease(.40, .58, t)
            return {"handL": 1 - k1, f"fing{g}1L": k1 * (1 - k2), f"fing{g}2L": k1 * k2}
        tube(out, d, pick(np.array([0, .22, .40, .50, .60, .80, .92]), np.array([.05, .5, .92])), pick(6, 4), "finger", rigid, None, v0=.75)
        tip, way = d.p[-1] * PX, unit(d.d[-1])
        claw(out, tip - way * 5, way, 10, 3.4, {f"fing{g}2L": 1.0})
    tube(out, THUMBS, pick(np.array([0, .25, .5, .75, .92]), np.array([.05, .5, .92])), pick(6, 4), "finger", lambda p, t: {"handL": 1 - ease(.08, .34, t), "thumbL": ease(.08, .34, t)}, None, v0=.75)
    claw(out, THUMBS.p[-1] * PX - unit(THUMBS.d[-1]) * 5, unit(THUMBS.d[-1]), 10, 3.6, {"thumbL": 1.0})
    for a, b in zip(DIGITS, DIGITS[1:]):
        web(out, a, b, (.02, .90), lambda p, t: fingers(p), N0, (2.5, 1), .17)

    def to_thumb(p, t):
        k = ease(14, 44, aside(p)) * .75
        w = {n: v * (1 - k) for n, v in fingers(p).items()}
        w["thumbL"] = k
        return w
    web(out, THUMBS, DIGITS[0], (.05, .74), to_thumb, N0, (2, 1), .24)
    n = len(out.chart)
    out = out.both()
    # Between the knuckles of a fist the back of the webs shows. The right hand always holds the staff: all skin. The left one is often open: gold from the middle on.
    out.chart = ["webhalf" if c == "webback" and i < n else c for i, c in enumerate(out.chart)]
    return out


def hand_base(p, along):
    k = ease(-6, 10, along(p))
    return {"lowerL": 1 - k, "handL": k}


# ---------- bucket and gills ----------
RIM = np.array([0, 491.0, 141])
TILT = unit([0, .951, -.309])
FRONT = unit(np.cross(LEFT, TILT))


def build_bucket():
    out = Piece("Bucket")
    n = pick(32, 12)
    prof = [(34, 64, .0), (4, 76, .06), (0, 79, .09), (0, 82, .12), (4, 83, .16), (8, 80.5, .2), (21, 78, .33), (23, 76, .36), (54, 68.5, .62), (80, 61.5, .86), (82, 62.5, .89), (89, 61.5, .93), (90, 57.5, .96), (85, 55, .98), (85, 0, 1)]
    prof = prof if FINE else [prof[i] for i in (1, 3, 5, 7, 9, 11, 14)]
    prof = [(prof[0][0] + 1, 0, 0)] + prof  # closed above the head

    def dents(P, a):
        # Two bites in the upper edge and a soft dent in the wall.
        h = np.array([q[0] for q in prof])
        for at, deep, wide in ((math.pi / 2 - .12, 9, .22), (math.pi / 2 + 2.5, 8, .30)):
            k = np.exp(-((np.angle(np.exp(1j * (a - at)))) / wide) ** 2)
            P = P - (TILT * m(deep))[None, None] * (k[None, :, None] * ease(70, 88, h)[:, None, None])
        k = np.exp(-((np.angle(np.exp(1j * (a - .9)))) / .35) ** 2)
        return P - (unit([.8, 0, .5]) * m(3.0))[None, None] * (k[None, :, None] * np.exp(-((h - 45) / 16) ** 2)[:, None, None])
    lathe(out, RIM, TILT, LEFT, prof, n, "bucket", {"head": 1.0}, squash=.885, dents=dents)
    out.chart = ["rimin" if uv[:, 0].max() < .07 else "lidtop" if uv[:, 0].min() > .955 else c for uv, c in zip(out.uv, out.chart)]
    out.uv = [np.c_[(uv[:, 0]) / .06, uv[:, 1]] if c == "rimin" else np.array([((P_[0]) * .5 + .5, P_[1] * .5 + .5) for P_ in top_places(out, fc)]) if c == "lidtop" else uv for uv, c, fc in zip(out.uv, out.chart, out.f)]
    for s in (1, -1):
        # The strap that held the handle, with its two rivets.
        a, b = np.array([s * 79, 519, 107]), np.array([s * 87.5, 473, 124])
        y, z = unit(a - b), unit([s, .12, .04])
        x = np.cross(y, z)
        L = length(a - b)
        hull = [(-8, -4), (-9.5, 2), (-8, 8), (-6.5, 12), (-6.5, L - 8), (-5, L + 5), (0, L + 8), (5, L + 5), (6.5, L - 8), (6.5, 12), (8, 8), (9.5, 2), (8, -4), (3.5, -8.5), (-3.5, -8.5)]
        hull = hull if FINE else hull[1::2]
        block(out, hull, b - z * 1.5, x, y, z, 5, "strap", {"head": 1.0}, bevel=.16 if FINE else 0, back=False)
        if FINE:
            for h in (0, L):
                lathe(out, b + y * h + z * 3, z, y, [(0, 5.2, 0), (2.2, 4.2, .5), (3.2, 0, 1)], 6, "iron", {"head": 1.0}, box=(.3, 0, .5, 1))
    return out


def top_places(out, f):
    p = np.array([out.p[i] for i in f]) * PX - RIM
    return np.c_[p @ LEFT / 62, p @ FRONT / 62]


# root, middle, tip of the three gills of the left side
GILLS = [((76, 487, 98), (100, 503, 58), (134, 507, 6)), ((78, 478, 97), (112, 476, 52), (150, 480, -4)), ((74, 468, 100), (98, 456, 66), (127, 443, 30))]


def build_gills():
    out = Piece("Gills")
    for i, (a, b, c) in enumerate(GILLS):
        N = pick(9, 4)
        a, b, c = (np.array(q, float) for q in (a, b, c))
        line = curve([a, b, c], np.linspace(0, 1, N * 2 + 1))
        d = unit(np.gradient(line, axis=0))
        face = unit([.80, .30, .52])  # the side that is seen from the front and from the side
        side = unit(np.cross(d, face))
        top = np.cross(side, d)
        t = np.linspace(0, 1, N * 2 + 1)
        stem = np.interp(t, [0, .15, .6, 1], [6.0, 7.6, 5.6, .6])
        barb = np.interp(t, [0, .10, .30, .7, 1], [0, 5, 11.5, 8.5, 0])
        wild = np.random.default_rng(40 + i).uniform(.55, 1.25, (2, len(t)))
        start, first = len(out.p), len(out.f)
        ridge, under, left, right = [], [], [], []
        for k in range(len(t)):
            ridge.append(out.point(m(line[k] + top[k] * stem[k] * .75)))
            under.append(out.point(m(line[k] - top[k] * stem[k] * .65)))
            tooth = k % 2
            for e, way, z in ((left, 1, 0), (right, -1, 1)):
                h = barb[k] * (wild[z, k] if tooth else .30)
                e.append(out.point(m(line[k] + side[k] * way * (stem[k] * .72 + h) + d[k] * (h * 1.5 * tooth) - top[k] * h * (.25 + .4 * (wild[z, k] - .9)) * tooth)))
        for k in range(len(t) - 1):
            for e, edge, h in ((left, 0, .5), (right, 1, .5)):
                out.face((ridge[k], ridge[k + 1], e[k + 1], e[k]), [(t[k], h), (t[k + 1], h), (t[k + 1], edge), (t[k], edge)], "gill")
                out.face((under[k], under[k + 1], e[k + 1], e[k]), [(t[k], h), (t[k + 1], h), (t[k + 1], edge), (t[k], edge)], "gill")
        mid = m(line)
        flat = [f for f in range(first, len(out.f))]
        for f in flat:
            q = np.array([out.p[j] for j in out.f[f]]).mean(0)
            j = np.argmin(length(mid - q))
            want = top[j] * (1 if out.f[f][0] in ridge else -1)
            p = [out.p[j] for j in out.f[f]]
            if np.cross(p[2] - p[0], p[3] - p[1]) @ want < 0:
                out.f[f], out.uv[f] = out.f[f][::-1], out.uv[f][::-1]
        n = np.empty((len(out.p) - start, 3))
        for k in range(len(t)):
            n[k * 4], n[k * 4 + 1], n[k * 4 + 2], n[k * 4 + 3] = top[k], -top[k], unit(side[k] + top[k] * .9), unit(-side[k] + top[k] * .9)
        out.done(start, n, {"earL": 1.0})
    return out.both()


# ---------- clothes ----------
# Coat: rows from the neck to the hem. ring centre y, z, lean, half width, depth before and behind, half opening in degrees.
COAT = [(446, 104, 64, 40, 40, 24, 62), (440, 88, 60, 60, 46, 38, 42), (428, 64, 47, 75, 50, 52, 33), (402, 32, 30, 89, 58, 82, 28), (371, 6, 15, 92, 64, 97, 29), (336, -8, 5, 91, 67, 102, 35), (302, -12, 0, 93, 72, 106, 55), (268, -15, 0, 98, 76, 108, 80),
        (232, -18, 0, 104, 80, 112, 97), (196, -21, 0, 109, 82, 117, 107), (166, -23, 0, 112, 84, 121, 113)]


def coat_hull(rows, columns):
    """Points of the coat surface. rows: 0 to 1 down, columns: -1 (right edge of the opening) to 1 (left edge)."""
    c = np.array(COAT, float)
    s = np.linspace(0, 1, len(c))
    P = []
    for r in rows:
        y, z, lean, rx, rf, rb, e = (np.interp(r, s, c[:, k]) for k in range(7))
        L = math.radians(lean)
        F = np.array([0, -math.sin(L), math.cos(L)])
        a = np.radians(180 + np.asarray(columns) * (180 - e))
        depth = np.where(np.cos(a) > 0, rf, rb)
        P.append(np.array([0, y, z]) - (np.sin(a) * rx)[:, None] * LEFT + (np.cos(a) * depth)[:, None] * F)
    return np.array(P)


def build_coat():
    out = Piece("Coat")
    R = pick(14, 8)
    v, fall = torn(11, .10, 1.0, .042) if FINE else torn(11, .2, 1.0, .12)
    u, w = np.linspace(0, 1, R), v * 2 - 1
    P = coat_hull(u, w)
    low = ease(.45, 1, u)[:, None]
    # Folds: a few wide ones from the shoulders, deeper towards the hem.
    wave = .55 * np.cos(w * 17 + .6) + .45 * np.cos(w * 29 + 2)
    flat = np.array([0, 300, -15.0])
    away = unit((P - flat) * [1, 0, 1])
    P = P + away * (wave * (1.0 + 7.5 * low) * (np.abs(w) < .97) * ease(.05, .2, u)[:, None])[..., None]
    # Torn hem: long tails behind, shorter at the sides.
    fall = fall * np.interp(np.abs(w), [0, .5, .8, 1], [52, 60, 46, 56]) + np.interp(w, [-1, -.80, -.62, -.50, -.28, -.12, .06, .22, .40, .55, .66, .84, 1], [10, -30, 26, 4, -34, 2, 34, -14, -30, 12, 44, -26, 6]) - 8
    for i, k in ((-1, 1.0), (-2, .42), (-3, .12)):
        P[i, :, 1] -= fall * k
        P[i] += away[i] * (np.maximum(fall, 0) * .10 * k)[:, None]

    def shares(p):
        w = spine(np.c_[p[:, 0], p[:, 1], p[:, 2]])
        x, y, z = np.abs(p[:, 0]) * PX, p[:, 1] * PX, p[:, 2] * PX
        w["neck"] = w["neck"] + w.pop("head")
        # The shoulders lift it, the hem belongs to the coat joints.
        arm = ease(48, 92, x) * ease(330, 385, y) * .45
        down = ease(318, 262, y) * ease(40, -30, z)
        c2 = ease(245, 180, y)
        o = {k: v * (1 - arm) * (1 - down) for k, v in w.items()}
        for s, on in (("L", p[:, 0] > 0), ("R", p[:, 0] <= 0)):
            o["shoulder" + s] = arm * (1 - down) * on
        o["coat1"], o["coat2"] = down * (1 - c2), down * c2
        return o
    cloth(out, P, "coat", shares, inner_from=pick(5, 3), out=(0, 320, -15), v=v)
    collar(out, shares)
    return out


def collar(out, shares):
    """Two torn flaps of the collar that hang down beside the throat."""
    for s in (1, -1):
        rows = []
        for k, y in enumerate((444, 420, 394, 372)):
            rows.append([(s * x, y - d - (k == 3) * e, z) for x, z, d, e in ((61 - k, 88 - k * 9, 0, -8), (50 - k * 2, 110 - k * 9, 2, 12), (41 - k * 2, 124 - k * 11, 6, -4))])
        cloth(out, rows, "flap", lambda p: {"neck": ease(395 / PX, 440 / PX, p[:, 1]), "chest": 1 - ease(395 / PX, 440 / PX, p[:, 1])}, out=(0, 410, 60))


def sleeve_rows(stations, n):
    """Rings about the arm: (place on upper arm -1..0 / forearm 0..1 in pixels from the elbow, radius side, radius up, drop of the lower side)."""
    rows = []
    up_way, low_way = unit(J("lowerL") - J("upperL")), unit(J("handL") - J("lowerL"))
    for t, r1, r2, drop, jags in stations:
        c = J("lowerL") * PX + (up_way if t < 0 else low_way) * t
        mix_ = float(ease(-30, 30, t))
        d = unit(up_way * (1 - mix_) + low_way * mix_)
        side = unit(LEFT - d * d[0])
        fwd = unit(np.cross(d, side))
        fwd = fwd if fwd[2] > 0 else -fwd
        a = np.arange(n) / n * 2 * np.pi
        under = np.clip(-np.sin(a - .35), 0, 1) ** 1.5  # the side that looks back at rest and down when the elbow is bent
        ring = c + np.cos(a)[:, None] * side * r1 + np.sin(a)[:, None] * fwd * r2 - (under * drop)[:, None] * fwd
        rows.append(ring + (d * (jags if np.ndim(jags) else 0 * a)[:, None] if np.ndim(jags) else 0))
    return np.array(rows)


def build_sleeves():
    out = Piece("Sleeves")
    n = pick(18, 8)
    tear = lambda seed, deep: jag(n, seed, deep, 1.5)  # noqa: E731

    def shares(p):
        w = chain(p, ("shoulderL", "upperL", "lowerL"), [J("shoulderL"), J("upperL") + m((4, 2, 0)), J("lowerL"), J("handL")], (16, 22))
        return {"chest": w["shoulderL"] * .35, "shoulderL": w["shoulderL"] * .65, "upperL": w["upperL"], "lowerL": w["lowerL"]}
    left = [(-134, 10, 12, 0, 0), (-125, 25, 28, 0, 0), (-108, 35, 39, 0, 0), (-84, 35, 38, 0, 0), (-58, 33, 35, 0, 0), (-32, 33, 35, 2, 0), (-12, 36, 38, 5, 0), (2, 37, 39, 7, tear(3, 26))]
    right = [(-134, 10, 12, 0, 0), (-125, 25, 28, 0, 0), (-104, 34, 37, 0, 0), (-70, 33, 35, 0, 0), (-34, 33, 35, 6, 0), (-6, 33, 34, 26, 0), (18, 33, 33, 66, 0), (38, 33, 32, 98, 0), (56, 33, 31, 122, tear(8, 44))]
    if not FINE:
        left, right = left[::2], right[::2][:-1] + right[-1:]
    cloth(out, sleeve_rows(left, n), "sleeveL", shares, loop=True, inner_from=pick(4, 2), out=lambda q: q - (J("upperL") + (J("lowerL") - J("upperL")) * np.clip((q - J("upperL")) @ (J("lowerL") - J("upperL")) / .0502, 0, 2)))
    other = Piece("Sleeves")
    axis = lambda q: q - near_arm(q)  # noqa: E731

    def swinging(p):
        low = ease(24, 92, np.array([(q - near_arm(q)) @ DRAPE for q in p]) * PX) * .92
        w = {k: s * (1 - low) for k, s in shares(p).items()}
        w["sleeveL"] = low
        return w
    cloth(other, sleeve_rows(right, n), "sleeveR", swinging, loop=True, inner_from=pick(4, 2), out=axis)
    return join([out, other.mirror()], "Sleeves")


def near_arm(q):
    best = None
    for a, b in ((J("upperL"), J("lowerL")), (J("lowerL"), J("handL"))):
        d = b - a
        c = a + d * np.clip((q - a) @ d / (d @ d), 0, 1)
        if best is None or length(q - c) < length(q - best):
            best = c
    return best


def build_skirt():
    """Torn cloths that hang from the belt. Each one is a piece of its own, as drawn."""
    out = Piece("Skirt")
    R = pick(7, 4)
    t = np.linspace(0, 1, R)

    def panel(top, bottom, depth, seed, deep, columns, chart, follow, belly=0.0, box=None):
        """top, bottom: (x0, x1, y); depth: (z above, z below) at the middle and how much the sides go back."""
        w, fall = torn(seed, 2.6 / columns, deep, .9 / columns)
        columns = len(w)
        x0, x1, y0 = top
        X0, X1, y1 = bottom
        P = np.empty((R, columns, 3))
        for i, k in enumerate(t):
            x = (x0 + (X0 - x0) * k) * (1 - w) + (x1 + (X1 - x1) * k) * w
            z = depth[0] + (depth[1] - depth[0]) * k + belly * math.sin(math.pi * k)
            P[i, :, 0], P[i, :, 1] = x, y0 + (y1 - y0) * k
            P[i, :, 2] = z - np.maximum(np.abs(x) - 20, 0) ** 2 * np.interp(k, [0, 1], depth[2:])
            P[i, :, 2] += 3.0 * k * np.cos(w * 9 + seed)
        P[-1, :, 1] -= fall
        P[-2, :, 1] -= fall * .35
        cloth(out, P, chart, follow, out=(0, 220, -30), v=w)

    def front(side):
        def w(p):
            y = p[:, 1] * PX
            k = ease(285, 205, y) * .86
            return {"gearF" if side == 0 else "thigh" + ("L" if side > 0 else "R"): k, "hips": 1 - k}
        return w
    c = pick(6, 4)
    panel((-30, 52, 296), (-34, 58, 122), (46, 60, .004, .003), 2, 42, pick(8, 5), "under", front(0))
    panel((-58, -12, 300), (-60, -10, 108), (54, 86, .006, .0035), 7, 46, c, "stripR", lambda p: {k: v for k, v in mixed(p, "thighR").items()})
    panel((30, 74, 300), (44, 112, 172), (54, 92, .006, .0048), 4, 40, pick(7, 4), "stripL", front(1), belly=6)
    # Round the back, from the left hip to the right knee.
    w, fall = torn(21, pick(.11, .2), 48, pick(.06, .13))
    n = len(w)
    a = np.radians(84 + (292 - 84) * w)
    P = np.empty((R, n, 3))
    for i, k in enumerate(t):
        rx, rz = 66 + 42 * k, 62 + 44 * k
        P[i, :, 0], P[i, :, 2] = np.sin(a) * rx, -14 - 10 * k + np.cos(a) * rz
        P[i, :, 1] = 298 - 168 * k
        P[i] += np.c_[np.sin(a), 0 * a, np.cos(a)] * (4 * k * np.cos(w * 31))[:, None]
    fall = fall - 8 + 12 * ease(.7, 1, w)
    P[-1, :, 1] -= fall
    P[-2, :, 1] -= fall * .4

    def rear(p):
        x, y, z = p.T * PX
        k, side = ease(275, 170, y), ease(30, 95, np.abs(x)) * ease(-70, -10, z)
        back = ease(-10, -70, z) * k
        o = {"coat1": back * .55, "thighL": k * side * .55 * (x > 0), "thighR": k * side * .55 * (x <= 0)}
        o["hips"] = 1 - sum(o.values())
        return o
    cloth(out, P, "skirt", rear, out=(0, 220, -14), v=w)
    return out


def mixed(p, thigh):
    y = p[:, 1] * PX
    k = ease(285, 205, y)
    return {thigh: k * .55, "gearF": k * .35, "hips": 1 - k * .90}


# ---------- belt and gear ----------

def waist(a, y, r=0.0, sag=0.0):
    """A place on the belt line; a in degrees from the front, to the left."""
    a = np.radians(a)
    return np.array([math.sin(a) * (70 + r), y - sag * max(math.cos(a), 0) ** 3, -12 + math.cos(a) * (70 + r)])


def build_belt():
    out = Piece("Belt")
    hips = {"hips": .8, "spine": .2}
    n = pick(26, 12)
    rod(out, [waist(a, 303, 3, 8) for a in np.arange(n) / n * 360], 6.6, pick(6, 4), "rope", hips, loop=True, repeat=True)
    k = pick(17, 7)
    rod(out, [waist(a, 296 + 9 * math.cos(math.radians(a * 2.4)), 6, 14) for a in np.linspace(-112, 112, k)], 6.0, pick(5, 4), "rope", hips, repeat=True)
    if not FINE:
        return out
    # Knot in the middle, a smaller one at each side, and loose ends.
    for x, y, z, s in ((14, 286, 66, 1.15), (-50, 298, 52, .95), (64, 294, 42, .95)):
        for i, dx in enumerate((-4.5, 4.5)):
            c = np.array([x + dx * s, y, z])
            rod(out, circle(c, 9.5 * s, (0, 1, .15), (0, -.1, 1), 7), 3.8 * s, 4, "rope", hips, loop=True, repeat=True)
    rod(out, [(-104, 268, -20), (-101, 235, 0), (-100, 200, 6), (-104, 172, 0)], 3.6, 4, "rope", {"hips": .5, "thighR": .5}, repeat=True)
    # The brass lock plate behind the knot.
    block(out, [(-19, -3), (-12, 6), (-5, 8), (6, 8), (14, 5), (20, -4), (10, -7), (-9, -7)], (-2, 312, 56), (1, 0, .0), (0, 1, -.15), (0, .15, 1), 7, "brass", hips, bevel=.15, back=False, box=(.1, .02, .9, .30))
    return out


def build_gear():
    out = Piece("Gear")
    # Hinge plate on the right hip.
    g = {"gearS": 1.0}
    o, x, y, z = np.array([-56.0, 244, 82]), unit([.94, .02, .34]), unit([.03, 1, -.05]), None
    z = unit(np.cross(x, y))
    y = np.cross(z, x)
    place = lambda a, b, c=0: o + x * a + y * b + z * c  # noqa: E731
    block(out, [(-25, 22), (25, 24), (25, 42), (-23, 42)], o, x, y, z, 6, "plate", g, bevel=.06, box=(0, 0, 1, .28), rim=None, back=FINE)
    block(out, [(-28, -40), (27, -42), (26, 20), (-25, 18)], o, x, y, z, 5, "plate", g, bevel=.05, box=(0, .30, 1, 1), back=FINE)
    k = pick(6, 4)
    rod(out, [place(-1, -44, 7), place(-1, -38, 7), place(-1, -37, 7), place(-1, 20, 7), place(-1, 21, 7), place(-1, 43, 7), place(-1, 54, 7)] if FINE else [place(-1, -42, 7), place(-1, 50, 7)], [5, 6, 4.6, 4.6, 5.8, 5.8, 3.6] if FINE else 5, k, "iron", g)
    # Keys on their ring.
    g = {"gearF": 1.0}
    big = np.array([15.0, 261, 84])
    rod(out, circle(big, 18.5, (1, 0, 0), (0, 1, .12), pick(12, 7)), 2.5, pick(5, 3), "steel", g, loop=True)
    for c, r, tilt, size in (((0, 240, 87), 13, -.17, 50), ((33, 240, 84), 13, .20, 50)):
        c = np.array(c, float)
        rod(out, circle(c, r, (1, 0, .1), (0, 1, 0), pick(9, 5)), 2.4, pick(4, 3), "steel", g, loop=True)
        way = unit([tilt, -1, .03])
        a = c + way * r
        rod(out, [a, a + way * 6, a + way * 8, a + way * size] if FINE else [a, a + way * size], [5, 5, 3.4, 3.2] if FINE else 3, pick(5, 3), "steel", g)
        side = unit(np.cross(way, [0, 0, 1])) * (1 if tilt > 0 else -1)
        for h in (size - 4, size - 13):
            q = a + way * h
            block(out, [(0, -3), (11, -3), (11, 3), (0, 3)], q - np.array([0, 0, 2]), side, way, (0, 0, 1), 4, "iron", g, back=False, box=(.1, .1, .4, .2))
    a = np.array([17.0, 230, 91])
    way = unit([-.06, -1, .02])
    rod(out, [a, a + way * 10, a + way * 12, a + way * 63], [7, 7, 5, 4.8], pick(6, 4), "brass", g)
    block(out, [(-5, -13), (-21, -13), (-21, -5), (-14, -5), (-14, 1), (-21, 1), (-21, 9), (-5, 9)], a + way * 52 - np.array([0, 0, 2.5]), (1, 0, 0), (0, 1, 0), (0, 0, 1), 5, "brass", g, back=FINE, bevel=0, box=(.2, .1, .5, .3))
    if FINE:
        rod(out, [(26, 215, 78), (25, 190, 79), (22, 152, 78)], [2.8, 2.8, 2.6], 4, "steel", g)
        block(out, [(0, -5), (9, -5), (9, 4), (0, 4)], (22, 158, 76), (-1, 0, 0), (0, 1, 0), (0, 0, 1), 4, "iron", g, back=False, box=(.1, .1, .4, .2))
    # Pressure gauge on the left hip.
    g = {"gearS": 1.0}
    c, z = np.array([78.0, 229, 78]), unit([.42, .05, .90])
    prof = [(-8, 0, 0), (-8, 18, .1), (-6, 22, .2), (3, 22.5, .4), (5, 24, .5), (9, 24, .7), (10, 21, .85), (7.5, 19.5, 1)]
    lathe(out, c, z, (1, 0, -.4), prof if FINE else [prof[i] for i in (1, 5, 7)], pick(16, 8), "brass", g)
    n = pick(16, 8)
    s, f = len(out.p), len(out.f)
    x = unit(np.array([1.0, 0, 0]) - z * z[0])
    y = np.cross(z, x)
    mid = out.point(m(c + z * 7.6))
    ring = [out.point(m(c + z * 7.6 + (x * math.cos(a) + y * math.sin(a)) * 19.8)) for a in np.arange(n) / n * 2 * np.pi]
    for i in range(n):
        a, b = i / n * 2 * np.pi, (i + 1) / n * 2 * np.pi
        out.face((mid, ring[i], ring[(i + 1) % n]), [(.5, .5), (.5 + .49 * math.cos(a), .5 - .49 * math.sin(a)), (.5 + .49 * math.cos(b), .5 - .49 * math.sin(b))], "dial")
    out.turn_out(f, lambda q: z)
    out.done(s, np.tile(z, (n + 1, 1)), g)
    top = c + y * 24
    rod(out, [top, top + y * 5, top + y * 8], [5.5, 5.5, 4], pick(6, 4), "brass", g)
    rod(out, circle(top + y * 19, 12.5, x, y, pick(11, 6)), 2.2, pick(4, 3), "brass", g, loop=True)
    foot = c - y * 23
    rod(out, [foot, foot - y * 8, foot - y * 9, foot - y * 15, foot - y * 16, foot - y * 25] if FINE else [foot, foot - y * 24], [4, 4, 7.5, 7.5, 4.6, 4.2] if FINE else 5, pick(6, 4), "brass", g)
    return out


def build_net():
    """A bag of rope net with the finds in it, on the left hip behind, and the piece of scrap that is thrown."""
    out = Piece("Net")
    n, rows = pick(10, 6), pick(7, 4)
    h = np.linspace(0, 1, rows)
    P = []
    for k in h:
        r = np.interp(k, [0, .12, .45, .8, 1], [.55, .72, 1, .96, .35])
        a = np.arange(n) / n * 2 * np.pi
        P.append(np.c_[92 + 8 * k + np.cos(a) * 19 * r, 284 - 172 * k + 0 * a, -48 - 16 * k + np.sin(a) * 38 * r])
    s = len(out.p)
    out.grid(m(P), "net", loop=True)
    out.turn_out(0, lambda q: (q - m((102, 195, -54))) * [1, .2, 1])
    e = out.point(m((104, 110, -60)))
    for i in range(n):
        out.face((s + (rows - 1) * n + i, s + (rows - 1) * n + (i + 1) % n, e), [(1, i / n), (1, (i + 1) / n), (1, (i + .5) / n)], "net")
    out.turn_out(len(out.f) - n, lambda q: np.array([0, -1.0, 0]))
    p = np.array(out.p)
    down = ease(270 / PX, 150 / PX, p[:, 1])
    w = {"hips": 1 - .55 * down, "thighL": .20 * down, "coat1": .35 * down}
    out.done(s, unit((p - m((102, 195, -54))) / np.square([22, 85, 34])), w)
    rim = np.array(P[0]) + [0, 2, 0]
    rod(out, rim, 3.6, pick(4, 3), "rope", {"hips": 1.0}, loop=True, repeat=True)
    if FINE:
        rod(out, [(98, 274, -14), (84, 290, -2), (64, 301, 6)], 3.4, 4, "rope", {"hips": 1.0}, repeat=True)
    # A screw nut: hidden in the bag until a hand takes it out.
    c, a = np.array([100.0, 170, -38]), np.arange(6) / 6 * 2 * np.pi
    s, f = len(out.p), len(out.f)
    ring = [[(math.cos(b) * r, d, math.sin(b) * r) for b in a] for r, d in ((6, 5), (13, 5), (13, -5), (6, -5))]
    out.grid(m(np.array(ring + ring[:1]) + c), "iron", loop=True, box=(.3, 0, .5, 1))
    mid = lambda q: (lambda o: q - m(c) - unit(o) * 9.5 / PX)((q - m(c)) * [1, 0, 1])  # noqa: E731
    out.turn_out(f, mid)
    out.done(s, np.array([unit(mid(q)) for q in out.p[s:]]), {"scrap": 1.0})
    return out


def build_armour():
    """The plate on the right shoulder: a dome and one loose band below it. Built on the left arm and mirrored."""
    out = Piece("Armour")
    u, lo = J("upperL") * PX, J("lowerL") * PX
    axis = unit(-(lo - u) + np.array([0, 110, 14]))  # towards the top of the dome
    side = unit(LEFT - axis * axis[0])
    c = u + np.array([21, 8, 3.0])
    K = 1.2  # measured on the front view of the sheet
    larger = lambda rows: [(h * K, r * K, t) for h, r, t in rows]  # noqa: E731
    n = pick(15, 8)
    g = {"upperL": .22, "shoulderL": .78}
    half = (math.radians(-152), math.radians(152))
    dome = [(-8, 48, 0), (-6, 52, .05), (-2, 52.5, .12), (0, 49.5, .16), (17, 47, .38), (31, 39, .60), (42, 24, .80), (47, 0, 1)]
    dome = larger(dome)
    lathe(out, c, axis, side, dome if FINE else [dome[i] for i in (0, 2, 5, 7)], n, "dome", g, squash=1.04, half=half)
    half = (math.radians(-115), math.radians(115))
    band = [(-38, 47, 0), (-36, 52, .12), (-30, 53, .3), (-28, 51, .4), (-11, 49, .8), (-5, 46, 1)]
    band = larger(band)
    lathe(out, c, axis, side, band if FINE else band[::2] + band[-1:], pick(12, 6), "band", {"upperL": .42, "shoulderL": .58}, squash=1.04, half=half)
    inner = larger([(-6, 41, 0), (14, 38, .5), (34, 14, 1)])
    s, f = len(out.p), len(out.f)
    lathe(out, c, axis, side, inner, pick(9, 5), "rimin", g, squash=1.04, half=(math.radians(-150), math.radians(150)))
    out.f[f:] = [q[::-1] for q in out.f[f:]]
    out.uv[f:] = [q[::-1] for q in out.uv[f:]]
    out.n[s:] *= -1
    if FINE:
        for a, h, r in ((1.15, -29, 51.5), (-1.15, -29, 51.5), (2.2, 2, 49), (-2.2, 2, 49)):
            z = side * math.cos(a) + np.cross(side, axis) * math.sin(a) * 1.04
            lathe(out, c + axis * h * K + z * r * K, unit(z), axis, [(0, 4.6, 0), (2.2, 3.6, .5), (3.2, 0, 1)], 6, "iron", g if h > 0 else {"upperL": .42, "shoulderL": .58}, box=(.3, 0, .5, 1))
    return out.mirror()


# ---------- the hook staff: an object of its own ----------

def build_staff():
    """In its own measure: h along the staff from the ring (0) to the hook (625), f to the side the hook points to. Carried by the joint `weapon`."""
    out = Piece("Staff")
    dice = np.random.default_rng(2)
    n = pick(7, 5)
    wood = [(48, 8.2), (95, 8.8), (140, 8.1), (190, 8.8), (240, 8.3), (290, 8.8), (340, 8.1), (395, 8.7), (440, 8.2), (462, 8.5)]
    wood = wood if FINE else wood[::3]
    rod(out, [(dice.normal() * .7, h, dice.normal() * .7) for h, _ in wood], [r for _, r in wood], n, "wood", {}, caps=(False, False))
    for lo, hi, r in ((32, 54, 9.8), (192, 222, 10.2), (284, 298, 9.6), (356, 378, 10.0), (460, 490, 9.8)) if FINE else ((192, 222, 10.2), (460, 490, 9.8)):
        rod(out, [(0, lo, 0), (0, lo + 2, 0), (0, hi - 2, 0), (0, hi, 0)] if FINE else [(0, lo, 0), (0, hi, 0)], [r * .86, r, r, r * .86] if FINE else r, n, "wrap", {}, caps=(False, False))
    rod(out, [(0, 486, 0), (0, 490, 0), (0, 526, 0), (0, 530, 0), (0, 536, 0)] if FINE else [(0, 488, 0), (0, 534, 0)], [9.6, 10.4, 9.4, 10.6, 8.6] if FINE else 9.6, n, "hook", {}, caps=(False, False))
    rod(out, circle((0, 16, 0), 12, (0, 0, 1), (0, 1, 0), pick(10, 6)), 4.0, pick(5, 3), "hook", {}, loop=True)
    line = [(0, 530, 8.5, 8.5), (-19, 553, 8.5, 8), (-33, 578, 9.5, 7.5), (-33, 600, 11.5, 7), (-20, 615, 13, 6.5), (0, 617, 13, 6), (20, 607, 12, 5.5), (37, 588, 9.5, 4.5), (48, 567, 6, 3.2), (55, 546, .8, .8)]
    blade(out, smooth(line, 17) if FINE else line[::3])
    spur = [(-22, 612, 10, 5.5), (-37, 606, 8.5, 5), (-47, 592, 5, 3.4), (-50, 577, .8, .8)]
    blade(out, smooth(spur, 6) if FINE else spur[::3])
    return out


def smooth(rows, n):
    """More rows on the same curve."""
    r = np.array(rows, float)
    return curve(np.c_[r[:, :2], 0 * r[:, 0], r[:, 2:]], np.linspace(0, 1, n))[:, [0, 1, 3, 4]]


def blade(out, rows):
    """A curved blade in the plane of the staff: an edge outside, a blunt back inside."""
    q = np.array(rows, float)
    f, h = q[:, 0], q[:, 1]
    P = np.c_[0 * f, h, f]
    d = unit(np.gradient(P, axis=0))
    side = np.cross([1.0, 0, 0], d)
    ring = np.array([[(0, 1.0), (.75, .35), (.9, -.45), (.0, -.85), (-.9, -.45), (-.75, .35)]] * len(q)) if FINE else np.array([[(0, 1.0), (.9, 0), (0, -.85), (-.9, 0)]] * len(q))
    rows_ = P[:, None] + side[:, None] * (ring[..., 1] * q[:, 2:3])[..., None] + np.array([1.0, 0, 0]) * (ring[..., 0] * q[:, 3:4])[..., None]
    s, first = len(out.p), len(out.f)
    k = ring.shape[1]
    out.grid(m(rows_), "hook", loop=True)
    out.turn_out(first, lambda c: c - m(P[np.argmin(length(m(P) - c))]))
    n = side[:, None] * ring[..., 1:2] * .7 + np.array([1.0, 0, 0]) * ring[..., :1] * 1.2
    out.done(s, unit(n).reshape(-1, 3), {})
    for end, e in ((len(q) - 1, 1), (0, -1)):
        c = out.point(m(P[end] + d[end] * e * .6))
        f0 = len(out.f)
        for i in range(k):
            out.face((s + end * k + i, s + end * k + (i + 1) % k, c), [(end and 1, i / k), (end and 1, (i + 1) / k), (end and 1, (i + .5) / k)], "hook")
        out.turn_out(f0, lambda c_: d[end] * e)
        out.done(c, d[end:end + 1] * e, {})


# ---------- all together ----------

def build(fine):
    global FINE
    FINE = fine
    head = build_head()
    parts = [head, build_lids(head), build_body(), build_feet(), build_hands(), build_bucket(), build_gills(), build_coat(), build_sleeves(), build_skirt(), build_belt(), build_gear(), build_net(), build_armour()]
    staff = build_staff()
    print("  ".join(f"{p.name} {p.triangles()}" for p in parts), " Staff", staff.triangles(), " all", sum(p.triangles() for p in parts) + staff.triangles())
    return parts, staff


def main():
    WORK.mkdir(exist_ok=True)
    atlas = Atlas(1024)
    ink.charts(atlas)
    print("picture used to", atlas.used)
    for name, fine in (("goblin", True), ("goblin_low", False)):
        parts, staff = build(fine)
        if fine:
            ink.EYE[:] = [EYE_IN, EYE_OUT]
            image = atlas.paint(parts + [staff])
            for size in (1024, 512):
                jpeg(image, WORK / f"goblin_{size}.jpg", size, 88)
        for p in parts:
            total = sum(p.w.values())
            if np.abs(total - 1).max() > 1e-3:
                print(p.name, "shares", total.min(), total.max(), np.array(p.p)[np.argmax(np.abs(total - 1))] * PX)
        shares = {g: np.concatenate([p.w.get(g, np.zeros(len(p.p))) for p in parts]) for g in RIG.names}
        mesh = gather(parts, atlas)
        source = mesh.pop("source")
        mesh["joints"], mesh["weights"] = four({g: np.maximum(w[source], 0) for g, w in shares.items()}, RIG.names)
        mesh["part"] = np.concatenate([[p.name] * len(p.p) for p in parts])[source]
        tool = gather([staff], atlas)
        tool.pop("source")
        # From the measure of the staff to its place in the resting hand.
        s, d, n = S0 * [-1, 1, 1], D0 * [-1, 1, 1], None
        n = np.cross(s, d)
        turn = np.c_[n, s, d]
        mesh["toolpoints"] = (tool["points"] - m((0, 325, 0))) @ turn.T
        mesh["toolnormals"], mesh["tooluv"], mesh["toolfaces"] = tool["normals"] @ turn.T, tool["uv"], tool["faces"]
        np.savez(WORK / f"{name}.npz", **mesh)
    from floor_024_goblin_clips import write
    write()


main()
