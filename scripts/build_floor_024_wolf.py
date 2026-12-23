"""Reedshade, the black marsh wolf of floor 24: shape, colours and skin. Skeleton and clips are in floor_024_wolf_motion.py.

blender -b --factory-startup --python-exit-code 1 -P build_floor_024_wolf.py
Measured from sheets/sheet-wolf.png: 411.6 pixels are one metre, the ground is at y 646, z 0 at x 400.
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import floor_024_creature as kit  # noqa: E402
from floor_024_creature import (Atlas, Body, Egg, Limb, Part, area, bridge, clump, curve, ease, gather, gradient, joint,  # noqa: E402
                                jpeg, length, march, mix, relax, rgb, settle, stroke, teeth, unit)
from floor_024_rig import four  # noqa: E402
from floor_024_wolf_motion import JOINTS, RIG, write  # noqa: E402

WORK = HERE.parent / "work"
LEFT = np.array([1.0, 0, 0])
dice = np.random.default_rng(24)
FINE = True  # False: the version for far away, with the same picture, joints and locks

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)

# ---------- colours, measured from the sheet ----------
COAT, SHADE, DEEP, RIM = rgb(80, 82, 94), rgb(61, 62, 72), rgb(40, 40, 48), rgb(106, 115, 143)
PALE, LEG, LEGDARK, CLAW = rgb(92, 92, 101), rgb(119, 106, 102), rgb(88, 77, 75), rgb(34, 34, 39)
INK, SCAR, EYE, EYEDARK, GRAIN, STALK = rgb(22, 21, 26), rgb(176, 134, 127), rgb(232, 230, 172), rgb(176, 178, 112), rgb(196, 160, 112), rgb(168, 130, 78)

# ---------- anatomy ----------
def stout(keys, high=.72, low=.45, more=1.08):
    """Legs a little stronger than drawn, so that they still carry the wolf seen small. Nothing changes above `high`."""
    return [(x, y, z, a * (1 + (more - 1) * float(ease(high, low, y))), b * (1 + (more - 1) * float(ease(high, low, y)))) for x, y, z, a, b in keys]


TRUNK = Limb([(0, .80, -.45, .075, .085), (0, .805, -.38, .115, .125), (0, .822, -.28, .125, .133), (0, .828, -.17, .118, .127), (0, .805, -.05, .140, .152),
              (0, .788, .10, .162, .176), (0, .785, .24, .162, .192), (0, .79, .36, .135, .185), (0, .80, .44, .09, .14)], power=2.15)
NECK = Limb([(0, .82, .30, .155, .185), (0, .90, .37, .155, .175), (0, 1.00, .435, .140, .150), (0, 1.09, .485, .122, .125), (0, 1.15, .52, .10, .10)])
SHOULDER = Limb([(.115, .90, .20, .035, .07), (.130, .80, .26, .052, .095), (.134, .70, .30, .055, .095), (.128, .60, .30, .050, .075)])
FORE = Limb(stout([(.125, .72, .32, .052, .082), (.124, .60, .312, .050, .070), (.118, .50, .306, .046, .054), (.112, .38, .303, .041, .045), (.108, .28, .302, .036, .038),
             (.107, .205, .302, .0425, .0425), (.107, .12, .306, .035, .035), (.107, .06, .316, .042, .042), (.107, .03, .322, .046, .050)]))
THIGH = Limb(stout([(.085, .84, -.30, .065, .095), (.110, .73, -.275, .070, .125), (.124, .62, -.270, .064, .110), (.130, .53, -.295, .052, .085), (.131, .45, -.345, .042, .060),
              (.130, .385, -.392, .034, .044), (.129, .335, -.418, .033, .040)]), count=34)
SHANK = Limb(stout([(.129, .355, -.425, .033, .038), (.129, .29, -.424, .031, .034), (.129, .20, -.424, .031, .032), (.130, .12, -.420, .033, .033), (.131, .06, -.410, .040, .040),
              (.131, .03, -.404, .044, .048)]))
WRIST = Egg((.112, .195, .268), (.020, .026, .018))
HOCK = Limb(stout([(.129, .40, -.440, .012, .016), (.129, .36, -.456, .019, .018), (.129, .31, -.448, .014, .014)]))
RUMP = Egg((0, .83, -.40), (.085, .085, .08))
TORSO = Body([(TRUNK, 0), (NECK, .09)])
BODY = Body([(TRUNK, 0), (NECK, .09), (RUMP, .05), (SHOULDER, .035), (THIGH, .045), (FORE, .04), (SHANK, .02), (HOCK, .015), (WRIST, .018)])

# ---------- trunk and legs: one cage ----------
SPINE = [(0, .805, -.47), (0, .81, -.42), (0, .815, -.35), (0, .822, -.27), (0, .825, -.18), (0, .815, -.08), (0, .80, .03), (0, .79, .13), (0, .79, .205),
         (0, .795, .285), (0, .815, .36), (0, .87, .395), (0, .93, .42), (0, .99, .447), (0, 1.05, .475), (0, 1.11, .505)]
LEAN = [0, 0, 0, 0, 0, 0, 0, 0, 4, 12, 26, 40, 50, 56, 60, 62]  # degrees the ring leans back
AROUND = np.radians([0, 20, 41, 62, 84, 104, 124, 144, 162, 180])
HOLES = {"fore": (8, 4), "hind": (1, 4)}  # first ring, first column of a 3 by 3 opening
LEGS = {
    "fore": [(.126, .665, .314, .052, .078), (.123, .585, .310, .050, .068), (.117, .49, .306, .046, .054), (.112, .38, .303, .041, .045), (.108, .28, .302, .036, .038),
             (.107, .20, .300, .040, .040), (.107, .13, .305, .036, .036), (.107, .07, .314, .041, .041), (.107, .03, .322, .046, .050)],
    "hind": [(.120, .665, -.268, .066, .114), (.127, .575, -.280, .058, .098), (.131, .49, -.318, .047, .072), (.131, .415, -.372, .037, .052), (.130, .345, -.428, .033, .044),
             (.129, .28, -.426, .032, .035), (.129, .19, -.424, .031, .032), (.130, .11, -.419, .034, .034), (.131, .06, -.410, .040, .040), (.131, .03, -.404, .044, .048)]}


def build_body():
    part = Part("Body")
    rings = []
    for c, lean in zip(SPINE, np.radians(LEAN)):
        up = np.array([0, math.cos(lean), -math.sin(lean)])
        way = np.sin(AROUND)[:, None] * LEFT + np.cos(AROUND)[:, None] * up
        ring = march(TORSO, np.array(c), way)
        ring[[0, -1], 0] = 0
        rings.append(ring)
    rings = np.array(rings)
    u = np.r_[0, np.cumsum(length(np.diff(rings.mean(1), axis=0)))]

    def skip(i, j):
        return any(a <= i < a + 3 and b <= j < b + 3 for a, b in HOLES.values())
    at = part.grid(rings, "coat", u / u[-1], None, skip)
    tail = part.point((0, .81, -.485))
    for j in range(9):
        part.face((at[0, j + 1], at[0, j], tail), [(0, (j + 1) / 9), (0, j / 9), (0, j / 9)], "coat")
    soft = []
    for name, (a, b) in HOLES.items():
        hole = [at[a, b + j] for j in range(3)] + [at[a + i, b + 3] for i in range(3)] + [at[a + 3, b + 3 - j] for j in range(3)] + [at[a + 3 - i, b] for i in range(3)]
        k = np.array(stout(LEGS[name]))
        down = unit(np.gradient(k[:, :3], axis=0))
        down[0] = unit(down[0] + [0, -1, 0])
        rows = []
        turn = np.arange(12) / 12 * 2 * np.pi
        for (x, y, z, rx, rz), d in zip(k, down):
            side = unit(LEFT - d * d[0])
            fwd = np.cross(side, d)
            fwd = fwd if fwd[2] > 0 else -fwd
            rows.append(np.array([x, y, z]) + np.cos(turn)[:, None] * side * rx + np.sin(turn)[:, None] * fwd * rz)
        s = np.r_[0, np.cumsum(length(np.diff(k[:, :3], axis=0)))]
        s = .06 + .94 * s / s[-1]
        leg = part.grid(rows, name, s, None, loop=True)
        bridge(part, hole, leg[0], (0, s[0]), name)
        foot = part.point(k[-1, :3] + [0, -.024, 0])
        for i in range(12):
            part.face((leg[-1, i], leg[-1, (i + 1) % 12], foot), [(1, i / 12), (1, (i + 1) / 12), (1, (i + .5) / 12)], name)
        soft += list(set(at[a:a + 4, b:b + 4].ravel()) | set(leg[0]) | set(at[max(a - 1, 0):a + 5, max(b - 1, 1):b + 5].ravel()))
    used = sorted({c for f in part.f for c in f})
    middle = set(at[:, 0]) | set(at[:, -1]) | {tail}
    soft = [i for i in set(soft) if i in set(used) and i not in middle]
    for _ in range(3):
        relax(part, soft, 1, .45)
        part.p = list(settle(BODY, np.array(part.p), 3))
    for i in middle:
        part.p[i][0] = 0
    part.faced(lambda c: gradient(BODY, c))
    new = {c: i for i, c in enumerate(used)}
    part.p = [part.p[c] for c in used]
    part.f = [tuple(new[c] for c in f) for f in part.f]
    part = part.mirrored().smooth(int(FINE))
    p = np.array(part.p)
    sole = p[:, 1] < .045
    q = settle(BODY, p, 5)
    q[np.abs(p[:, 0]) < 1e-5, 0] = 0
    p = np.where(sole[:, None], p, q)
    p[:, 1] = np.maximum(p[:, 1], .004)
    part.p = list(p)
    part.n = np.where(sole[:, None], part.normals(), gradient(BODY, p, .004))
    return part


# ---------- paws ----------
PAWS = (((.107, 0, .322), 1.05), ((.131, 0, -.416), .98))
TOES = [(-30, .112, -.020, .006), (-10, .134, -.011, .020), (13, .134, .011, .020), (38, .108, .022, .004)]  # turn, reach, start
TOE = [(-.02, .046, .019, .020), (.016, .050, .0215, .022), (.047, .047, .0205, .0215), (.075, .030, .0185, .0175), (.098, .0185, .0175, .0155), (.113, .015, .011, .011)]


def build_paws():
    part = Part("Paws")
    for centre, size in PAWS:
        c = np.array(centre)
        edge = []
        for turn, reach, ox, oz in TOES:
            a = math.radians(turn)
            way, side = np.array([math.sin(a), 0, math.cos(a)]), np.array([math.cos(a), 0, -math.sin(a)])
            base = c + np.array([ox, 0, oz]) * size
            rows = []
            for d, h, w, t in TOE if FINE else TOE[1::2]:  # along the toe: distance, height, half width, half height
                o = base + way * d * reach / .134 * size + [0, h * size, 0]
                ring = np.array([o + (math.sin(f) * w * side + np.array([0, math.cos(f) * t, 0])) * size for f in np.arange(7 if FINE else 4) / (7 if FINE else 4) * 2 * np.pi])
                ring[:, 1] = np.maximum(ring[:, 1], .002)
                rows.append(ring)
            tube(part, rows, base + way * .118 * reach / .134 * size + [0, .014 * size, 0], "toe")
            edge.append((base, way, reach))
            claw(part, base + way * .104 * reach / .134 * size + [0, .021 * size, 0], way, side, .046 * size, .0098 * size)
        for (b0, w0, r0), (b1, w1, r1) in zip(edge, edge[1:]):
            # The web: a low skin between two toes with a hollow front edge.
            rows = []
            for s in np.linspace(0, 1, 4 if FINE else 2):
                a, b = b0 + w0 * r0 * .62 * s * size, b1 + w1 * r1 * .62 * s * size
                h = (.050 * (1 - s) + .014 * s) * size
                m = (a + b) / 2 - (w0 + w1) * .5 * .016 * s * size
                rows.append([a + [0, h, 0], m + [0, h * .86, 0], b + [0, h, 0]])
            start = len(part.f)
            part.grid(rows, "web")
            for i in range(start, len(part.f)):
                p = [part.p[q] for q in part.f[i]]
                if np.cross(p[2] - p[0], p[3] - p[1])[1] < 0:
                    part.f[i], part.uv[i] = part.f[i][::-1], part.uv[i][::-1]
        back = unit([.25, 0, -.97])
        claw(part, c + np.array([.012, .030, -.034]) * size, back, np.array([back[2], 0, -back[0]]), .040 * size, .0090 * size)
    part.n = part.normals()
    return part


def tube(part, rows, tip, chart):
    """A closed run of rings with a tip, turned the right way out."""
    at = part.grid(rows, chart, loop=True)
    start = len(part.f) - (at.shape[0] - 1) * at.shape[1]
    end, n = part.point(tip), at.shape[1]
    for i in range(n):
        part.face((at[-1, i], at[-1, (i + 1) % n], end), [(1, i / n), (1, (i + 1) / n), (1, (i + .5) / n)], chart)
    p, rows = np.array(part.p), np.asarray(rows)
    total = 0
    for i in range(start, len(part.f)):
        q = p[list(part.f[i])]
        c = q.mean(0)
        o = c - rows.mean(1)[np.argmin(length(rows.mean(1) - c))]
        total += np.sign(np.cross(q[2] - q[0], q[-1] - q[1]) @ o)
    if total < 0:
        for i in range(start, len(part.f)):
            part.f[i], part.uv[i] = part.f[i][::-1], part.uv[i][::-1]


def claw(part, root, way, side, size, r):
    """A black hook: up, forward and down into the ground."""
    up = np.array([0, 1.0, 0])
    keys = [(-.15, -.02, .9, 1), (.22, .22, 1, 1.15), (.55, .20, .8, 1), (.84, -.10, .48, .6)]
    rows = [[root + way * a * size + up * b * size + (side * math.sin(f) * w + up * math.cos(f) * h * 1.2) * r for f in (np.arange(5) / 5 if FINE else np.arange(3) / 3) * 2 * np.pi] for a, b, w, h in (keys if FINE else keys[::2])]
    end = root + way * size - up * size * .48
    end[1] = max(end[1], .001)
    tube(part, rows, end, "claw")


# ---------- head ----------
# Rows from the nose to the back of the skull. Points of the left half: crown, crown edge, brow, above the eye, below the eye,
# cheekbone, cheek, lip. A third number moves a point forward.
SKULL = [
    (.808, [(0, 1.071), (.010, 1.070), (.017, 1.066), (.021, 1.059), (.0225, 1.051), (.0225, 1.043), (.020, 1.036), (.016, 1.031)]),
    (.785, [(0, 1.085), (.013, 1.084), (.022, 1.078), (.027, 1.068), (.030, 1.056), (.0315, 1.045), (.031, 1.034), (.028, 1.024)]),
    (.755, [(0, 1.103), (.015, 1.102), (.0245, 1.095), (.030, 1.082), (.035, 1.067), (.038, 1.051), (.0385, 1.035), (.0355, 1.020)]),
    (.725, [(0, 1.122), (.016, 1.121), (.026, 1.113), (.032, 1.098), (.040, 1.080), (.045, 1.061), (.046, 1.041), (.043, 1.023)]),
    (.702, [(0, 1.137), (.017, 1.137), (.026, 1.130), (.032, 1.115), (.043, 1.096), (.053, 1.075), (.055, 1.053), (.051, 1.031)]),
    (.685, [(0, 1.152), (.018, 1.155, .004), (.0285, 1.153, .006), (.0335, 1.137), (.042, 1.120), (.060, 1.091), (.064, 1.065), (.059, 1.039)]),
    (.665, [(0, 1.178), (.020, 1.184, .008), (.038, 1.178, .012), (.0475, 1.155), (.056, 1.133), (.072, 1.102), (.077, 1.073), (.069, 1.047)]),
    (.645, [(0, 1.201), (.025, 1.207, .006), (.051, 1.195, .012), (.064, 1.164), (.071, 1.142), (.085, 1.109), (.089, 1.079), (.079, 1.052)]),
    (.620, [(0, 1.222), (.030, 1.226), (.063, 1.209, .006), (.083, 1.171), (.090, 1.148), (.101, 1.113), (.103, 1.081), (.090, 1.051)]),
    (.585, [(0, 1.245), (.035, 1.246), (.074, 1.224), (.104, 1.178), (.112, 1.148), (.119, 1.113), (.117, 1.078), (.101, 1.044)]),
    (.545, [(0, 1.261), (.039, 1.259), (.082, 1.231), (.116, 1.180), (.126, 1.146), (.130, 1.108), (.126, 1.069), (.108, 1.033)]),
    (.500, [(0, 1.262), (.041, 1.257), (.085, 1.226), (.120, 1.175), (.130, 1.138), (.132, 1.100), (.126, 1.060), (.106, 1.023)]),
    (.450, [(0, 1.246), (.040, 1.240), (.082, 1.210), (.115, 1.160), (.125, 1.122), (.126, 1.084), (.118, 1.045), (.098, 1.010)]),
    (.400, [(0, 1.205), (.036, 1.200), (.072, 1.175), (.098, 1.135), (.106, 1.100), (.106, 1.066), (.098, 1.035), (.080, 1.005)])]
JAW = [
    (.797, [(.0150, 1.027), (.014, 1.018), (.009, 1.012), (0, 1.010)]),
    (.782, [(.0250, 1.0215), (.0245, 1.011), (.017, 1.003), (0, 1.000)]),
    (.755, [(.0335, 1.018), (.033, 1.008), (.023, 1.000), (0, .997)]),
    (.725, [(.0410, 1.021), (.0405, 1.011), (.029, 1.004), (0, 1.001)]),
    (.702, [(.0492, 1.029), (.048, 1.017), (.034, 1.010), (0, 1.007)]),
    (.685, [(.0575, 1.037), (.055, 1.022), (.039, 1.013), (0, 1.010)]),
    (.665, [(.0680, 1.0455), (.063, 1.026), (.044, 1.014), (0, 1.010)]),
    (.645, [(.0790, 1.052), (.072, 1.029), (.049, 1.013), (0, 1.007)]),
    (.620, [(.0900, 1.051), (.081, 1.026), (.054, 1.008), (0, 1.001)]),
    (.585, [(.1010, 1.044), (.089, 1.017), (.059, .998), (0, .990)]),
    (.545, [(.1080, 1.033), (.094, 1.004), (.063, .983), (0, .975)]),
    (.500, [(.1060, 1.023), (.092, .992), (.061, .968), (0, .958)])]
LID_MOVE = np.array([.0030, -.0125, .0030])  # how the lid joint goes when the eye shuts, left side
EYE_IN, EYE_OUT = np.array([.0335, 1.1325, .688]), np.array([.0845, 1.1565, .626])


def half(rows):
    return np.array([[(q[0], q[1], z + (q[2] if len(q) > 2 else 0)) for q in row] for z, row in rows])


def fan(part, row, middle, v, chart):
    """Close the front of a half head: the first row runs to points on the middle line."""
    m = [part.point(q) for q in middle[:-1]] if middle[-1, 0] == 0 and part.p[row[-1]][0] == 0 else [part.point(q) for q in middle]
    m = m if len(m) == len(row) else m + [row[-1]]
    if part.p[row[0]][0] == 0:
        m[0] = row[0]
    for j in range(len(row) - 1):
        q = [row[j], row[j + 1], m[j + 1], m[j]]
        q = [c for i, c in enumerate(q) if c not in q[:i]]
        if len(q) > 2:
            part.face(q, [(0, v[j]), (0, v[j + 1]), (0, v[j + 1]), (0, v[j])][:len(q)], chart)


def build_head():
    skull, jaw = Part("Skull"), Part("Jaw")
    g = half(SKULL)
    u = np.array([r[0] for r in SKULL])
    u = (u[0] - u) / (u[0] - u[-1])
    v = np.r_[0, np.cumsum(length(np.diff(g, axis=1)).mean(0))]
    v /= v[-1]
    at = skull.grid(g, lambda i, j: "eye" if 4 <= i <= 8 and 2 <= j <= 4 else "cheek" if 4 <= i <= 9 and j > 4 else "head", u, v)
    # The eye has a chart of its own with more room.
    lo, hi = np.array([u[4], v[2]]), np.array([u[9], v[5]])
    skull.uv = [(uv - lo) / (hi - lo) if ch == "eye" else uv for uv, ch in zip(skull.uv, skull.chart)]
    lo, hi = np.array([u[4], v[5]]), np.array([u[10], v[7]])
    skull.uv = [(uv - lo) / (hi - lo) if ch == "cheek" else uv for uv, ch in zip(skull.uv, skull.chart)]
    back = skull.point((0, 1.12, .350))  # closed behind, or the sky shows through between the ears
    for j in range(7):
        skull.face((at[-1, j], at[-1, j + 1], back), [(1, v[j]), (1, v[j + 1]), (1, v[j])], "head")
    fan(skull, at[0], g[0] * [0, 1, 1] + [0, 0, .004], v, "head")
    uj = np.array([r[0] for r in JAW])
    uj = (uj[0] - uj) / (uj[0] - uj[-1])
    g = half(JAW)
    top = half(SKULL)
    front = g[:, 0, 2] > .65
    g[front, 0, 1] = np.interp(-g[front, 0, 2], -top[:, 7, 2], top[:, 7, 1]) + .0040
    g[front, 0, 0] -= .0015
    at = jaw.grid(g, "jaw", uj)
    fan(jaw, at[0], g[0] * [0, 1, 1] + [0, 0, .005], np.linspace(0, 1, 4), "jaw")
    out = []
    for part in (skull, jaw):
        part.faced(lambda c: c - np.c_[np.zeros(len(c)), np.full(len(c), 1.07), np.minimum(c[:, 2], .77)])
        if part is skull:
            left = len(part.f)
            part = part.mirrored()
            part.chart = [c + "L" if i < left and c in ("eye", "cheek") else c for i, c in enumerate(part.chart)]
            part = part.smooth(int(FINE))
        else:
            part = part.mirrored().smooth(int(FINE))
        part.n = part.normals()
        out.append(part)
    skull, jaw = out
    # Where lip and jaw meet behind the mouth they are one skin: share the places and the normals along the seam.
    a, b = np.array(skull.p), np.array(jaw.p)
    for i in np.flatnonzero(a[:, 2] < .648):
        k = np.argmin(length(b - a[i]))
        if length(b[k] - a[i]) < .004:
            skull.n[i] = jaw.n[k] = unit(skull.n[i] + jaw.n[k])
            jaw.p[k] = skull.p[i].copy()
    return skull, jaw


def build_nose():
    part = Part("Nose")
    rows, m = [], 12 if FINE else 8
    for a in np.linspace(.12, np.pi - .12, 7 if FINE else 4):  # from the tip to the back
        ring = []
        for f in np.arange(m) / m * 2 * np.pi:
            x, y = math.sin(f), math.cos(f)
            s = (abs(x) ** 2.6 + abs(y) ** 2.6) ** (-1 / 2.6)
            x, y = x * s, y * s
            w = .0265 * (1 + .30 * y if y < 0 else 1)
            ring.append((x * w * math.sin(a) ** .6, 1.060 + y * .0185 * math.sin(a) ** .6 + .003 * math.cos(a), .806 + .0255 * math.cos(a) + .006 * min(y, 0)))
        rows.append(ring)
    at = part.grid(rows, "nose", loop=True)
    for r, z, u in ((at[0], .8335, 0), (at[-1], .78, 1)):
        c = part.point((0, 1.062, z))
        for i in range(m):
            part.face((r[i], r[(i + 1) % m], c), [(u, i / m), (u, (i + 1) / m), (u, (i + .5) / m)], "nose")
    part.faced(lambda c: c - [0, 1.06, .805])
    part.n = part.normals()
    return part


# Height along the ear, centre, half width, half depth.
EAR = [(0, (.078, 1.185, .520), .046, .036), (.22, (.087, 1.232, .530), .0590, .038), (.45, (.091, 1.280, .538), .0550, .033), (.65, (.0965, 1.320, .546), .0415, .025),
       (.84, (.1020, 1.359, .553), .0225, .014), (.95, (.1050, 1.382, .557), .0090, .006)]
EAR_TIP, EAR_WAY = (.1065, 1.397, .559), unit([.42, .05, .90])


def build_ears():
    """A hollow leaf: outer and inner shell joined along the edge."""
    part = Part("Ears")
    d, side = EAR_WAY, unit(np.cross([0, 1, 0], EAR_WAY))
    axis = np.array([c for _, c, _, _ in EAR])
    v, n = [r[0] for r in EAR], 8 if FINE else 4
    tip = part.point(EAR_TIP)

    def faces(start, want):
        p = np.array(part.p)
        for i in range(start, len(part.f)):
            q = p[list(part.f[i])]
            c = q.mean(0)
            if np.cross(q[2] - q[0], q[-1] - q[1]) @ want(c - axis[np.argmin(length(axis - c))]) < 0:
                part.f[i], part.uv[i] = part.f[i][::-1], part.uv[i][::-1]
    shells = []
    for inner in (False, True):
        rows = []
        for h, c, a, b in EAR:
            f = np.linspace(-1, 1, n) * math.radians(128 - 22 * h)
            k = .86 if inner else 1.0
            rows.append(np.array(c) + np.sin(f)[:, None] * side * a * k - np.cos(f)[:, None] * d * b * k + d * .004 * inner)
        start, chart = len(part.f), "earin" if inner else "earout"
        at = part.grid(rows, chart, v)
        for i in range(n - 1):
            part.face((at[-1, i], at[-1, i + 1], tip), [(v[-1], i / (n - 1)), (v[-1], (i + 1) / (n - 1)), (1, (i + .5) / (n - 1))], chart)
        faces(start, (lambda o: d * .6 - o * 20) if inner else (lambda o: o))
        shells.append(at)
    start = len(part.f)
    a, b = shells
    for s in (0, n - 1):
        e = s / (n - 1)
        for i in range(len(EAR) - 1):
            part.face((a[i, s], a[i + 1, s], b[i + 1, s], b[i, s]), [(v[i], e), (v[i + 1], e), (v[i + 1], e), (v[i], e)], "earout")
        part.face((a[-1, s], tip, b[-1, s]), [(v[-1], e), (1, e), (v[-1], e)], "earout")
    faces(start, lambda o: d)
    part.n = part.normals()
    part.n[b.ravel()] = unit(part.n[b.ravel()] * .5 + d + [0, .45, 0])
    return part


def build_mouth():
    """Palate, floor, tongue and teeth. Hidden while the mouth is shut."""
    upper, lower = Part("Palate"), Part("Tongue")
    s, j = half(SKULL)[:8, 7], half(JAW)[:8, 0]
    upper.grid([[q + [-.002, .001, -.002], (q[0] * .6, q[1] + .010, q[2] - .003), (0, q[1] + .013, q[2] - .003)] for q in s], "mouth", box=(0, 0, 1, .45))
    lower.grid([[(0, q[1] - .006, q[2] - .003), (q[0] * .6, q[1] - .005, q[2] - .003), q + [-.002, -.0005, -.002]] for q in j], "mouth", box=(0, 0, 1, .45))
    lower.grid([[(0, q[1] + .004 - (i == 0) * .006, q[2] - .012), (q[0] * .42, q[1] + .003 - (i == 0) * .006, q[2] - .012), (q[0] * .52, q[1] - .004, q[2] - .012)]
                for i, q in enumerate(j)], "mouth", box=(0, .55, 1, 1))
    upper.faced(lambda c: np.tile([0, -1.0, 0], (len(c), 1)))
    lower.faced(lambda c: np.tile([0, 1.0, 0], (len(c), 1)))

    def tooth(part, q, drop, r):
        n = [part.point(np.array(q) + np.array([math.cos(a) * r, 0, math.sin(a) * r])) for a in (.5, 2.6, 4.7)]
        t = part.point(np.array(q) + [0, drop, -.1 * abs(drop)])
        for a in range(3):
            f = (n[a], n[(a + 1) % 3], t)
            part.face(f if drop > 0 else f[::-1], [(.5, .5)] * 3, "tooth")
    for t, size in ((.05, .45), (.17, 1.0), (.31, .50), (.42, .55), (.53, .62), (.64, .70), (.76, .62)) if FINE else ():
        tooth(upper, curve(s, [t])[0] * [.80, 1, 1] + [0, .013, -.006], -.027 * size - .004, .0044 * (.6 + .85 * size ** 2))
        tooth(lower, curve(j, [t * .94 + .03])[0] * [.72, 1, 1] + [0, -.012, -.007], .023 * size + .004, .0040 * (.6 + .85 * size ** 2))
    out = []
    for part in (upper, lower):
        part = part.mirrored()
        part.n = part.normals()
        out.append(part)
    return out


def build_lids(tree):
    """A lid for each eye, folded behind the upper line. The lower edge belongs to its own joint and is pulled down to shut the eye."""
    part = Part("Lids")
    way = EYE_OUT - EYE_IN
    out = unit(np.cross(way, [0, 1.0, 0]))
    out = out if out[0] > 0 else -out
    up = unit(np.cross(out, way))
    up = up if up[1] > 0 else -up
    s = np.linspace(-.02, 1.02, 7)
    top = np.interp(s, [0, .30, .62, .92, 1.02], [.02, .095, .140, .150, .150])
    low = np.interp(s, [0, .26, .50, .72, .93, 1.02], [-.065, -.090, -.092, -.060, .030, .120])
    rows = []
    for k in (0, .35, .7, 1):
        row = []
        for a, b in zip(s, top + (low - top) * k):
            q = EYE_IN + way * a + up * length(way) * b
            hit = tree.ray_cast(tuple(q + out * .06), tuple(-out), .12)
            row.append(np.array(hit[0]) + np.array(hit[1]) * (.0016 if k else .0002) - LID_MOVE * k)
        rows.append(row)
    part.grid(rows, "lid")
    n = [np.array(tree.find_nearest(tuple(q + LID_MOVE * k))[1]) for k, row in zip((0, .35, .7, 1), rows) for q in row]
    part.faced(lambda c: np.tile(out, (len(c), 1)))
    part.n = unit(np.array(n))
    return part.mirrored(False)


# ---------- fur ----------
def HULL(p):
    return gradient(BODY, p, .03)


def HEADHULL(p):
    return unit((p - [0, 1.11, .56]) / np.square([.13, .12, .17]))


TILE = dict(rim=(0, 1), mid=(2,), ruff=(3,), low=(4, 5))
RUFF = ((0, .30, .2), (.22, .85, .8), (.50, .92, .85), (.78, .50, .5))


def tone(up, kind=None):
    return int(dice.choice(TILE[kind or ("rim" if up > .45 else "mid" if up > -.2 else "low")]))


# Locks down the middle of the nape, so that it is closed from behind: height, depth, length, width, rise.
NAPE = [(1.255, .535, .082, .036, .95), (1.245, .490, .120, .076, .40), (1.215, .450, .150, .078, .02), (1.165, .420, .165, .084, -.25), (1.110, .385, .170, .086, -.40), (1.055, .345, .170, .084, -.40),
        (1.005, .290, .165, .078, -.25), (.975, .225, .150, .070, -.10)]
# The crest seen from the side: root (y, z), tip (y, z), distance from the middle, width. Read off the drawing.
CREST = [((1.245, .515), (1.306, .455), .020, .034), ((1.235, .510), (1.300, .380), .030, .048), ((1.225, .500), (1.280, .250), .022, .070), ((1.200, .480), (1.226, .270), .050, .052),
         ((1.180, .470), (1.212, .165), .026, .078), ((1.140, .440), (1.135, .160), .055, .070), ((1.105, .420), (1.085, .125), .028, .078), ((1.060, .390), (1.025, .085), .050, .070),
         ((1.015, .340), (1.015, .035), .024, .074), ((.985, .250), (.982, -.060), .030, .062), ((.965, .200), (.962, -.020), .060, .050)]


def build_mane():
    part = Part("Mane")
    for i, (y, z, size, width, rise) in enumerate(NAPE):
        for x in ((0,) if i % 2 else (-.026, .026)):
            clump(part, (x, y - .012, z), (x * 4, rise, -1), (x * (2 if i else 22), rise - .12, -1), size, width, (x * 14, .7, -.8), tile=tone(1), shade=HULL, thick=.2, sink=0)
    for s in (1, -1):
        for (y0, z0), (y1, z1), x, width in CREST:
            # Two slopes of a roof, so that a lock shows its broad side to both sides and to the back.
            a = np.array([s * x, y0, z0])
            b = np.array([s * (x * 1.5 + .012 + dice.random() * .02), y1 - (s < 0) * .012 * dice.random(), z1 + (s < 0) * .03 * dice.random()])
            d = b - a
            clump(part, a, unit(d) - [0, .26, 0], unit(d) + [0, .26, 0], length(d) * 1.03, width, (s * 1.1, .75, -.1), tile=tone(1), shade=HULL, thick=.2, sink=0)
    # Each row: height, locks in a half circle, length, width. Angle 0 is the chest, pi the nape.
    rows = [(1.185, 7, .165, .074), (1.120, 7, .195, .084), (1.050, 8, .215, .090), (.980, 8, .225, .094), (.910, 8, .220, .094), (.840, 8, .205, .086), (.765, 4, .190, .078), (.690, 3, .170, .066)]
    down, rear = np.array([0, -1.0, 0]), np.array([0, 0, -1.0])
    for s in (1, -1):
        for r, (y, n, size, width) in enumerate(rows):
            for i in range(n * 2):
                small = i % 2  # a small lock beside each large one
                a = (i / 2 + (.5 if r % 2 else .08)) / n * (math.pi if r < 5 else math.radians((112, 74, 60)[r - 5])) + dice.normal() * .05
                if a > (2.75 if r < 5 else 9) or small and dice.random() < .48 or r < 3 and a < .75:
                    continue
                calm = not small and (i // 2 + r) % 3 == 1  # a broad, quiet lock
                way = np.array([s * math.sin(a), 0, math.cos(a)])
                h = y + dice.normal() * .012 - .02 * small
                root = march(BODY, (0, h, np.interp(h, [.65, .80, .95, 1.10, 1.20], [.33, .34, .41, .48, .52])), way)[0]
                up = HULL(root[None])[0]
                back, side, front, high = ease(1.9, 2.9, a), math.sin(a), ease(1.25, .35, a), ease(1.0, 1.15, y)
                go = down * (.85 - .95 * back) * (1 - .5 * high * side) + way * (.45 + (.40 + .25 * high) * side) + rear * (.45 * side + .65 * back) + up * .15 - np.array([way[0], 0, 0]) * 1.1 * front
                end = down * (1.1 - 1.5 * back) * (1 - .45 * high * side) + way * (.12 + .22 * side) + rear * (.55 * side + .8 * back) - np.array([way[0], 0, 0]) * 1.6 * front
                k = .62 if small else 1.14 if calm else 1
                clump(part, root, go, end, k * size * (1 + dice.normal() * .17) * (1 - .12 * front), k * width * (1 + dice.normal() * .10) * (1 - .15 * small + .28 * calm), up, tile=tone(0, "ruff") if calm else tone(up[1] + .25 * back), shade=HULL, thick=.22)
    return part


TAIL = [(0, .880, -.405, .042, .040), (0, .835, -.475, .046, .046), (0, .72, -.548, .048, .052), (0, .58, -.606, .048, .058), (0, .44, -.648, .044, .054), (0, .31, -.670, .034, .042),
        (0, .20, -.665, .020, .026), (0, .13, -.642, .008, .010)]


# Long locks that draw the outline of the tail: root (y, z), tip (y, z), distance from the middle, width, bend to the back.
SWEEP = [((.900, -.385), (.835, -.570), .020, .060, .22), ((.850, -.470), (.655, -.672), .028, .070, .26), ((.760, -.535), (.480, -.748), .022, .078, .26), ((.640, -.590), (.300, -.785), .030, .080, .28),
         ((.510, -.640), (.085, -.752), .020, .078, .34), ((.470, -.640), (.022, -.612), .012, .084, .46), ((.440, -.630), (.045, -.640), .048, .066, .40), ((.480, -.600), (.120, -.578), .040, .064, .30),
         ((.560, -.565), (.200, -.505), .030, .058, .22), ((.660, -.510), (.330, -.430), .030, .054, .16), ((.640, -.575), (.260, -.690), .062, .070, .22), ((.780, -.500), (.460, -.640), .060, .068, .20),
         ((.760, -.465), (.430, -.515), .034, .070, .18), ((.600, -.540), (.270, -.585), .050, .062, .20)]


def build_tail():
    part = Part("Tail")
    core = Limb(TAIL)
    t = np.linspace(0, 1, 11)
    row = curve(TAIL, t)
    d = unit(np.gradient(row[:, :3], axis=0))
    back = np.cross(d, LEFT)
    back *= np.sign((back @ np.array([0, .3, -1.0])).mean())
    turn = np.arange(8) / 8 * 2 * np.pi
    part.grid([q[:3] + np.sin(turn)[:, None] * LEFT * q[3] + np.cos(turn)[:, None] * u * q[4] for q, u in zip(row, back)], "tail", t, None, loop=True)
    part.faced(lambda c: gradient(core, c))
    part.n = gradient(core, np.array(part.p), .004)

    def shade(p):
        return gradient(core, p, .02)

    def along(s):
        return curve(TAIL, [np.clip(s, 0, 1)])[0, :3]
    for side in (1, -1):
        for (y0, z0), (y1, z1), x, width, bend in SWEEP:
            a = np.array([side * x, y0, z0])
            b = np.array([side * x * 1.25, y1 + (side < 0) * .03 * dice.random(), z1 + (side < 0) * .02 * dice.random()])
            d = b - a
            out = unit(np.cross(unit(d), LEFT))
            out = out if out[2] < 0 else -out
            clump(part, a, unit(d) + out * bend, unit(d) - out * bend, length(d) * (1.02 + bend * bend * .5), width * 1.22, np.array([side * .9, 0, 0]) + out * .75, tile=tone(.6) if y0 > .7 else tone(0, "ruff"), shade=shade, thick=.22, sink=0)
    for r, s in enumerate(np.linspace(.03, .84, 9)):
        q = curve(TAIL, [s])[0]
        d = unit(along(s + .02) - along(s - .02))
        u = np.cross(d, LEFT)
        u = u if u @ [0, .3, -1] > 0 else -u
        later = unit(along(s + .30) - along(min(s + .12, .86)))
        n = 6 if s < .7 else 5
        for i in range(n):
            f = (i + .5 * (r % 2)) / n * 2 * math.pi + dice.normal() * .08
            o = math.sin(f) * LEFT + math.cos(f) * u
            rear = max(math.cos(f), 0)
            root = q[:3] + math.sin(f) * LEFT * q[3] + math.cos(f) * u * q[4]
            size = np.interp(s, [0, .25, .6, 1], [.18, .25, .24, .15]) * (1 + dice.normal() * .1)
            clump(part, root, d + o * .42, later + o * (.06 + .13 * rear) + np.array([0, 0, .12 * s]), size, np.interp(s, [0, .3, .8, 1], [.05, .062, .055, .04]), o,
                  tile=tone(o[1] + .35 * rear), shade=shade, sink=.01)
    return part


def build_fringe():
    part = Part("Fringe")
    # Back ridge, from the withers to the tail.
    for r, z in enumerate(np.linspace(.17, -.40, 12)):
        row = ((-.5, .5) if r % 2 else (0,)) if z > -.20 else ((-1.4, -.45, .45, 1.4) if r % 2 else (-.9, 0, .9))
        for x in row:
            x = x * .035 + dice.normal() * .004
            root = march(BODY, (x, .82, z + dice.normal() * .008), (0, 1, 0))[0]
            lift = .30 if z > .05 else .16 if z > -.2 else .30
            fall = ease(-.2, -.42, z)
            way = np.array([x * 4, lift - .10 - .5 * ease(-.28, -.42, z), -1.0])
            clump(part, root, way, way + [x * 2, .10 - .45 * fall, 0], .115 + .05 * ease(-.15, -.35, z) + .05 * ease(0, .15, z), .042, (x * 3, 1, 0), tile=tone(1), shade=HULL, thick=.26)

    def hang(points, size, width, way, tip, kind="low"):
        for q in points:
            q = settle(BODY, np.array([q], float), 8, .05)[0]
            n = gradient(BODY, q[None], .01)[0]
            clump(part, q, np.array(way) + n * .25, tip, size * (1 + dice.normal() * .18), width * (1 + dice.normal() * .12), n, tile=tone(0, kind), shade=HULL)
    for s in (1, -1):
        # Belly, elbow, the back of the foreleg, the thigh.
        for z, y, size, width in ((.205, .61, .165, .066), (.150, .61, .095, .044), (.115, .615, .145, .070), (.060, .62, .070, .038), (.030, .625, .120, .062), (-.035, .645, .060, .034), (-.060, .655, .095, .050), (-.12, .69, .045, .030)):
            hang([(s * (.025 + dice.random() * .035), y, z + dice.normal() * .012)], size * (.75 + .5 * dice.random()), width * 1.2, (0, -.34, -.90), (0, -.72, -.62))
            if dice.random() < .75:
                hang([(s * (.080 + dice.random() * .035), y + .02, z + .02 + dice.normal() * .015)], size * (.6 + .6 * dice.random()), width * 1.15, (0, -.30, -.92), (0, -.66, -.66))
        hang([(s * .125, y, .25) for y in (.62, .57, .52, .47, .43)], .075, .028, (0, -.8, -.45), (0, -1, -.15))
        hang([(s * .145, y, .25) for y in (.60, .54)], .080, .030, (s * .2, -.8, -.4), (0, -1, -.15))
        hang([(s * x, y, z) for x, y, z in ((.13, .60, -.375), (.14, .54, -.385), (.13, .49, -.395), (.12, .66, -.38), (.10, .74, -.40), (.15, .70, -.35))], .120, .038, (s * .10, -1, -.22), (0, -1, -.05), "mid")
        hang([(s * .175, y, z) for y, z in ((.60, -.30), (.53, -.32))], .10, .032, (s * .30, -1, -.1), (0, -1, -.1), "mid")
    return part


def build_ruff(tree):
    """Cheek and brow locks that lead from the head into the mane, the crest between the ears and the fur in the ears."""
    part = Part("Ruff")

    def on(q, way):
        hit = tree.ray_cast(tuple(q), tuple(unit(way)), 1.0)
        return np.array(hit[0]), np.array(hit[1])
    for s in (1, -1):
        # Three layers: short ones that break the edge of the cheek, then longer and wider ones. y, z, length, width, fall, flare.
        for y, z, size, width, down, flare in (
                (1.135, .585, .070, .036, .30, .55), (1.105, .595, .080, .040, .50, .65), (1.075, .600, .085, .042, .75, .75), (1.048, .605, .080, .038, 1.1, .75), (1.155, .560, .075, .034, .15, .60),
                (1.180, .520, .110, .046, .05, .95), (1.145, .535, .120, .052, .25, 1.05), (1.108, .545, .130, .056, .50, 1.10), (1.072, .555, .130, .056, .75, 1.05), (1.040, .565, .115, .050, 1.05, .90),
                (1.200, .480, .130, .054, .02, .95), (1.160, .485, .150, .062, .22, 1.10), (1.115, .490, .155, .066, .48, 1.10), (1.070, .500, .150, .064, .78, 1.00), (1.025, .525, .125, .052, 1.2, .80)):
            q, n = on((s * .5, y, z), (-s, 0, 0))
            clump(part, q, (s * flare, -down * .55, -.75), (s * flare * .55, -down - .10, -.70), size * (1 + dice.normal() * .08), width, n, tile=tone(0, "ruff"), shade=HEADHULL, thick=.22, leaf=RUFF, sink=.010)
        # Throat.
        for x, z, size in ((.066, .595, .060), (.078, .555, .095), (.030, .565, .085)):
            q, n = on((s * x, .8, z), (0, 1, 0))
            clump(part, q, (s * .2, -1, -.35), (0, -1, -.1), size, .036, n, tile=tone(0, "low"), shade=HEADHULL)
        # Crest between and behind the ears.
        for x, z, size, width, rise in ((.016, .565, .075, .026, .55), (.034, .548, .075, .028, .45), (.012, .51, .12, .040, .35), (.045, .50, .12, .042, .28), (.075, .47, .14, .046, .15)):
            q, n = on((s * x, 1.5, z), (0, -1, 0))
            clump(part, q, (s * .22, rise, -1), (s * .25, rise + .12, -.9), size, width, n, tile=tone(1), shade=HEADHULL)
        # Ear: fur at the foot and inside.
        look = unit([s * .45, .25, .85])
        for x, y, z, way, tip, size, width in ((.062, 1.232, .575, (.15, 1, -.1), (.35, 1, -.2), .060, .020), (.080, 1.222, .578, (.1, 1, -.2), (.2, 1, -.2), .075, .022),
                                               (.100, 1.208, .572, (0, 1, -.3), (-.1, 1, -.2), .080, .022), (.118, 1.192, .556, (0, 1, -.35), (-.2, 1, -.2), .075, .021),
                                               (.128, 1.180, .535, (.12, 1, -.5), (.05, 1, -.6), .060, .020)):
            clump(part, (s * x, y, z), np.array(way) * [s, 1, 1], np.array(tip) * [s, 1, 1], size, width, look, tile=6, shade=lambda p: np.tile(look, (len(p), 1)), sink=.006, thick=.2)
    return part


ROOT, KNOT = np.array([.168, .775, .492]), np.array([.222, 1.045, .345])
REEDS = [((.220, 1.16, .22), (.280, 1.150, .035), .14), ((.215, 1.19, .26), (.265, 1.205, .15), .09), ((.245, 1.08, .20), (.315, 1.060, .0), .10), ((.222, 1.00, .385), (.250, .850, .400), .13),
         ((.260, 1.02, .30), (.315, .880, .265), .14)]


def build_reeds():
    part = Part("Reeds")
    for k, (bend, end, size) in enumerate(REEDS):
        keys = [KNOT + [-.02, -.03, .02], KNOT, np.array(bend), np.array(end)]
        if k < 2:
            keys = [ROOT + [0, 0, -.004 * k], (ROOT + KNOT) / 2 + [.022, 0, .012]] + keys[1:]
        line = curve(keys, np.linspace(0, 1, (9 if k < 2 else 6) if FINE else 4))
        d = unit(np.gradient(line, axis=0))
        side = unit(np.cross(d, [0, 1, .3]))
        up = np.cross(side, d)
        tube(part, [[c + (math.cos(a) * i + math.sin(a) * j) * .0024 for a in (0, 2.094, 4.189)] for c, i, j in zip(line, side, up)], line[-1] + d[-1] * .002, "stalk")
        thin = k == 2
        tail = curve(keys, np.linspace(1 - size / length(np.diff(np.array(keys), axis=0)).sum(), 1, 3 if thin else 6))
        d = unit(np.gradient(tail, axis=0))
        if not FINE:
            grain(part, tail[0], unit(tail[-1] - tail[0]), unit(np.cross(tail[-1] - tail[0], [0, 1, .3])), size + .02, .012 if thin else .017)
            continue
        for c, w in zip(tail, d):
            a = unit(np.cross(w, [0, 1, .3]))
            for turn in (1, -1):
                grain(part, c, unit(w + a * turn * .27), a, .030 if thin else .044, .0045 if thin else .0085)
        grain(part, tail[-1], d[-1], unit(np.cross(d[-1], [0, 1, .3])), .038, .007)
    part = part.mirrored(False)
    part.n = unit(part.normals() + HULL(np.array(part.p)) * .5)
    return part


def grain(part, c, way, side, size, r):
    up = np.cross(way, side)
    m = c + way * size * .4
    ring = [part.point(m + (side * math.cos(a) + up * math.sin(a)) * r) for a in (0, 2.094, 4.189)]
    a, b = part.point(c), part.point(c + way * size)
    for i in range(3):
        j = (i + 1) % 3
        q = [part.p[k] for k in (b, ring[i], ring[j])]
        out = np.cross(q[1] - q[0], q[2] - q[0]) @ (np.mean(q, 0) - m) > 0
        one, two = (ring[i], ring[j]) if out else (ring[j], ring[i])
        part.face((b, one, two), [(1, .5), (.4, 0), (.4, 1)], "grain")
        part.face((a, two, one), [(0, .5), (.4, 1), (.4, 0)], "grain")


# ---------- painting ----------

def cut(x, soft):
    """A hard edge at 0, a texel or two wide."""
    return np.clip(x / soft + .5, 0, 1)


def paint_coat(p, n, u, v):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    c = np.tile(COAT, (len(p), 1))
    # Under side.
    c = mix(c, mix(COAT, SHADE, .8), cut(-n[:, 1] - .62 + .30 * teeth(z * 17, 1), .04))
    # Shapes drawn in the side view (z, y): flank hollow, behind the shoulder, thigh edge.
    for shape in ([(-.07, .872), (-.13, .86), (-.20, .872), (-.185, .84), (-.20, .79), (-.16, .80), (-.12, .835)],
                  [(.205, .88), (.19, .80), (.17, .72), (.15, .66), (.17, .64), (.20, .70), (.215, .79)],
                  [(-.10, .70), (-.16, .735), (-.205, .78), (-.20, .72), (-.23, .66), (-.16, .69)],
                  [(.14, .72), (.11, .71), (.08, .725), (.10, .695), (.09, .67), (.125, .69)]):
        c = mix(c, SHADE, area(z, y, shape, .004) * (x > .05) * .7)
    # Drawn lines: front edge of the thigh, hip, shoulder.
    for line in ([(-.205, .850), (-.212, .78), (-.218, .71), (-.235, .65)], [(-.335, .84), (-.318, .79), (-.315, .74)], [(.02, .845), (.0, .842), (-.03, .848)], [(-.02, .70), (-.06, .735), (-.10, .765)]):
        c = mix(c, SHADE * .9, stroke(z, y, [(a, b, w) for (a, b), w in zip(line, (.0005, .0028, .0026, .0004))], .003) * (x > .05))
    # Cool light along the back.
    return mix(c, RIM, cut(n[:, 1] - .92 + .15 * teeth(z * 10 + 3, 5) + .07 * teeth(z * 27, 6), .06) * .75)


def leg_paint(top):
    def paint(p, n, u, v):
        y, a = p[:, 1], v * 12
        inward = n[:, 0] * np.sign(p[:, 0])
        c = mix(np.tile(COAT, (len(p), 1)), SHADE, cut(-n[:, 2] * .55 - inward * .75 - .28 + .12 * teeth(y * 30, 3), .06) * .9)
        brown = mix(np.tile(LEG, (len(p), 1)), LEGDARK, cut(-n[:, 2] * .6 - inward * .6 - .42 + .10 * teeth(y * 22, 4), .06))
        # Sinews on the front and side.
        for k, w in ((2.2, .10), (3.9, .09), (9.6, .10)):
            brown = mix(brown, LEGDARK, .75 * cut(w * ease(.30, .10, y) - np.abs(a - k - .25 * np.sin(y * 18)), .06))
        edge = top + .085 * teeth(a * .95, 6) - .02 * teeth(a * 2.3 + 1, 7)
        brown = mix(brown, LEGDARK, .5 * cut(y - edge + .03 + .03 * teeth(a * 1.7, 8), .004))
        return mix(brown, c, cut(y - edge, .003))
    return paint


def eye_place(p):
    """Along the eye from the inner corner (0) to the outer one (1), and up from that line, in eye lengths."""
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]] - EYE_IN
    way = EYE_OUT - EYE_IN
    long = length(way)
    way = way / long
    out = unit(np.cross(way, [0, 1.0, 0]))
    up = unit(np.cross(out, way))
    up = up if up[1] > 0 else -up
    return q @ way / long, q @ up / long


def paint_head(p, n, u, v):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    soft = .0016
    c = np.tile(COAT, (len(p), 1))
    # Paler muzzle.
    c = mix(c, PALE, area(z, y, [(.84, 1.07), (.79, 1.074), (.745, 1.087), (.71, 1.099), (.690, 1.094), (.672, 1.080), (.655, 1.072), (.64, 1.060), (.63, 1.0), (.84, .99)], soft) * (x > .014))
    # Side of the bridge, under the inner corner of the eye.
    c = mix(c, SHADE, area(z, y, [(.70, 1.128), (.715, 1.117), (.705, 1.108), (.692, 1.108), (.676, 1.117), (.688, 1.124)], soft) * (x > .02) * .8)
    s, t = eye_place(p)
    near = (z > .58) & (z < .72)
    e = .03
    # Pale brow mark and the dark fold under it.
    c = mix(c, PALE * [.98, 1, 1.06], near * area(s, t, [(.12, .30), (.17, .25), (.28, .29), (.34, .40), (.38, .66), (.25, .54), (.15, .42)], e))
    c = mix(c, DEEP, near * stroke(s, t, [(-.12, .06, .012), (.02, .17, .020), (.06, .34, .012), (.14, .55, .002)], e) * .9)
    # Socket shadow, ink, eye, pupil.
    c = mix(c, SHADE, near * area(s, t, [(-.22, -.12), (.0, .12), (.35, .25), (.80, .27), (1.25, .24), (.95, .00), (.70, -.14), (.30, -.18), (.02, -.14)], e))
    c = mix(c, INK, near * area(s, t, [(-.18, -.14), (.04, .03), (.30, .115), (.62, .160), (.92, .168), (1.24, .23), (1.05, .10), (.93, .02), (.72, -.072), (.50, -.102), (.26, -.102), (.04, -.085)], e))
    white = near * area(s, t, [(.16, -.035), (.36, .025), (.58, .066), (.78, .082), (.91, .084), (.82, .008), (.68, -.045), (.50, -.070), (.30, -.066)], e)
    c = mix(c, EYE, white)
    c = mix(c, EYEDARK, white * cut(t + .02 - .08 * np.minimum(s * 1.5, 1), e) * .8)
    c = mix(c, rgb(128, 130, 100), white * stroke(s, t, [(.55, .045, .062), (.55, .01, .058)], e))
    c = mix(c, INK, white * stroke(s, t, [(.55, .035, .034), (.55, .008, .030)], e))
    # A line under the eye, whisker dots.
    c = mix(c, DEEP, near * stroke(s, t, [(1.05, -.02, .006), (.95, -.25, .010), (.72, -.42, .004)], e) * .6)
    for a, b in ((.775, 1.045), (.765, 1.050), (.755, 1.043), (.768, 1.038), (.748, 1.052)):
        c = mix(c, SHADE, cut(.0014 - np.hypot(z - a, y - b), .001) * (x > .015))
    # Fur drawn on the forehead, temple and cheek.
    c = mix(c, DEEP, stroke(x, y, [(0, 1.262, .0022), (0, 1.240, .0016), (0, 1.205, .0002)], soft) * (z < .70) * .7)
    for line in ([(.600, 1.205), (.580, 1.200), (.562, 1.190)], [(.612, 1.188), (.592, 1.181), (.575, 1.170)], [(.640, 1.118), (.622, 1.108), (.610, 1.094)], [(.628, 1.126), (.606, 1.116), (.592, 1.100)],
                 [(.618, 1.085), (.604, 1.074), (.596, 1.062)], [(.640, 1.222), (.618, 1.226), (.600, 1.222)]):
        c = mix(c, SHADE * .85, stroke(z, y, [(a, b, w) for (a, b), w in zip(line, (.0003, .0013, .0002))], soft) * (x > .03))
    # Mouth line, and the seam from the nose down to it.
    lip = np.interp(z, [.62, .645, .665, .685, .702, .725, .755, .785, .80], [1.051, 1.052, 1.047, 1.039, 1.031, 1.023, 1.020, 1.0245, 1.029])
    c = mix(c, INK, cut(.0016 * ease(.636, .675, z) - np.abs(y - lip - .0008), .001) * (z > .638))
    c = mix(c, INK, cut(.0012 - x, .001) * (y < 1.045) * (z > .78))
    # Scar, on the left only.
    line = [(.694, 1.1245, .0012), (.672, 1.104, .0030), (.652, 1.086, .0038), (.630, 1.064, .0030), (.607, 1.040, .0010)]
    c = mix(c, SHADE, stroke(z, y, [(a, b, r + .0016) for a, b, r in line], soft) * (p[:, 0] > .01) * .6)
    return mix(c, SCAR, stroke(z, y, line, soft) * (p[:, 0] > .01))


def paint_jaw(p, n, u, v):
    z = p[:, 2]
    c = mix(np.tile(PALE, (len(p), 1)), COAT, cut(.655 - z + .02 * teeth(v * 7, 3), .003))
    c = mix(c, SHADE, cut(-n[:, 1] - .72 + .1 * teeth(z * 40, 4), .04))
    return mix(c, INK, cut(.04 - v, .03) * (z > .642))


def paint_nose(p, n, u, v):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    c = mix(np.tile(rgb(50, 50, 57), (len(p), 1)), rgb(30, 30, 35), cut(1.059 - y, .002))
    c = mix(c, rgb(112, 116, 132), stroke(x, y, [(0, 1.0735, .0016), (.013, 1.0735, .0022), (.020, 1.070, .0012)], .0015) * (z > .80))
    c = mix(c, rgb(12, 12, 15), stroke(x, y, [(.0085, 1.057, .0030), (.0145, 1.0585, .0040), (.0185, 1.0545, .0016)], .0015) * (z > .80))
    return mix(c, rgb(14, 14, 17), cut(.001 - x, .001) * (y < 1.060))


def paint_earout(p, n, u, v):
    c = mix(np.tile(COAT, (len(p), 1)), SHADE, cut(.12 - u + .10 * teeth(v * 9, 2), .02) * .8)
    return mix(c, DEEP, cut(.045 - np.minimum(v, 1 - v), .02))


def paint_earin(p, n, u, v):
    c = np.tile(COAT * .92, (len(p), 1))
    c = mix(c, mix(SHADE, DEEP, .45), cut(.10 - np.abs(v - .64 + .1 * u) + .05 * teeth(u * 14, 3), .02) * (u < .86))
    c = mix(c, PALE * .95, cut(.15 - np.abs(v - .30) + .10 * teeth(u * 11, 5) - .12 * u, .02) * (u < .72))
    return mix(c, DEEP, cut(.05 - np.minimum(v, 1 - v), .02))


# base tone, where the shadow side begins, width of the cool edge
LOCKS = [(1.0, .82, .18), (1.0, .76, .14), (1.0, .76, .07), (1.0, .84, 0), (.97, .70, 0), (.97, .64, 0), (1.0, .80, 0)]


def paint_fur(p, n, u, v):
    """Eight locks side by side. u runs to the tip, across each tile 0 is the edge that catches the sky. The last is the dark underside."""
    tile = np.minimum((v * 8).astype(int), 7)
    c = np.tile(SHADE * .86, (len(u), 1))
    for k, (base, low, rim) in enumerate(LOCKS):
        here = tile == k
        x, a = u[here], v[here] * 8 - k
        q = np.tile(PALE if k == 6 else COAT * base, (here.sum(), 1))
        # Shadow of the row above at the root, shadow side along the lower edge.
        if k != 3:
            q = mix(q, SHADE, cut(.04 + .42 * teeth(a * 3.7 + k * 3, 11 + k) ** 1.6 - x, .012))
        q = mix(q, SHADE, cut(a - low - .20 * teeth(x * 5 + k, 30 + k) * (1 - x) + .10 * x, .035))
        q = mix(q, DEEP, cut(a - .965 + .02 * x, .03) * .8)
        # One fine strand.
        q = mix(q, SHADE, cut(.022 * np.sin(np.clip((x - .34) / .4, 0, 1) * np.pi) - np.abs(a - .58 + .10 * x), .02) * (x > .34) * (x < .74))
        if rim:
            q = mix(q, RIM, cut(rim * np.sin(np.clip((x - .16) / .84, 0, 1) ** .7 * np.pi) ** .6 - .10 * teeth(x * 6 + k, 50 + k) - a, .035) * (x > .18) * .85)
        c[here] = q
    return c


def plain(colour, fn=None):
    """A chart drawn flat, without regard to the shape."""
    def paint(p, n, u, v):
        c = np.tile(colour, (len(u), 1))
        return fn(c, u, v) if fn else c
    paint.flat = True
    return paint


paint_fur.flat = True


def toe_paint(c, u, v):
    a = np.minimum(v, 1 - v) * 2  # 0 on top, 1 under
    c = mix(c, LEGDARK, cut(a - .46 - .06 * teeth(u * 9, 2), .03))
    c = mix(c, LEGDARK, stroke(u, a, [(.40, -.1, .02), (.43, .25, .012)], .02) * .8)
    c = mix(c, LEGDARK, stroke(u, a, [(.66, -.1, .016), (.68, .22, .010)], .02) * .7)
    return mix(c, rgb(44, 37, 37), cut(a - .82, .05))


def claw_paint(c, u, v):
    return mix(c, rgb(98, 100, 112), stroke(u, np.minimum(v, 1 - v) * 2, [(.15, .22, .05), (.55, .20, .06), (.85, .25, .01)], .04) * .8)


def mouth_paint(c, u, v):
    c = mix(c, rgb(160, 98, 104), v > .5)
    c = mix(c, rgb(124, 70, 78), (v > .5) * cut(.61 - v, .02))
    return mix(c, rgb(40, 22, 26), (v < .5) * np.clip((u - .55) / .4, 0, 1))


def paints(atlas):
    for name, w, h, paint in (
            ("coat", 500, 220, paint_coat), ("fore", 280, 150, leg_paint(.345)), ("hind", 300, 150, leg_paint(.315)), ("head", 420, 300, paint_head), ("eye", 250, 210, paint_head), ("eyeL", 250, 210, paint_head), ("cheek", 150, 100, paint_head), ("cheekL", 150, 100, paint_head),
            ("jaw", 230, 90, paint_jaw), ("nose", 80, 150, paint_nose), ("earout", 150, 110, paint_earout), ("earin", 150, 110, paint_earin), ("fur", 256, 480, paint_fur),
            ("tail", 64, 32, plain(SHADE)), ("toe", 100, 64, plain(LEG, toe_paint)), ("claw", 48, 32, plain(CLAW, claw_paint)),
            ("web", 32, 32, plain(LEG, lambda c, u, v: mix(c, LEGDARK, .6 * cut(.23 - np.abs(v - .5), .04)))), ("mouth", 64, 48, plain(rgb(78, 44, 48), mouth_paint)),
            ("tooth", 16, 16, plain(rgb(222, 214, 190))), ("lid", 24, 48, plain(COAT * .92, lambda c, u, v: mix(mix(c, INK, cut(u - .80, .06)), SHADE, .7 * cut(.12 - np.abs(u - .40), .05)))), ("stalk", 48, 16, plain(STALK)),
            ("grain", 48, 24, plain(GRAIN, lambda c, u, v: mix(c, rgb(136, 98, 58), cut(np.abs(v - .5) - .38, .05))))):
        atlas.chart(name, w, h, paint)
    atlas.pack()


# ---------- skin ----------

def legs(p, share):
    """Shares of the leg joints. share: how much of a point belongs to its leg at all."""
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    q, out = np.c_[x, y, z], {}
    for chain, k, wide in ((("foreA", "foreB", "foreC", "foreD"), share * ease(.79, .62, y) * ease(.02, .07, x) * ease(.10, .20, z), (.045, .032, .022)),
                           (("hindA", "hindB", "hindC", "hindD"), share * ease(.85, .60, y) * ease(.02, .07, x) * ease(-.08, -.20, z), (.055, .032, .022))):
        rest = k
        for i, name in enumerate(chain):
            here = rest if i == 3 else rest * (1 - joint(q, JOINTS[name + "L"], JOINTS[chain[i + 1] + "L"], JOINTS[chain[i + 2] + "L"] if i < 2 else JOINTS[chain[i + 1] + "L"] + np.array([0, -.03, .06]), wide[i]))
            rest = rest - here
            for side, at in (("L", p[:, 0] > 0), ("R", p[:, 0] <= 0)):
                out[name + side] = here * at
    blade = (share - sum(out.values())) * .6 * ease(.04, .10, x) * ease(.58, .70, y) * ease(.97, .86, y) * ease(.06, .18, z) * ease(.48, .38, z)
    out["bladeL"], out["bladeR"] = blade * (p[:, 0] > 0), blade * (p[:, 0] <= 0)
    return out


def trunk(p):
    """Shares along the spine, from the hips to the skull."""
    out, rest = {}, np.ones(len(p))
    for name, after, way, wide in (("hips", "spine", (0, 0, 1), .10), ("spine", "chest", (0, 0, 1), .10), ("chest", "neckA", (0, .72, .70), .075), ("neckA", "neckB", (0, .78, .62), .060), ("neckB", "head", (0, .80, .60), .050)):
        k = rest * (1 - ease(-wide, wide, (p - JOINTS[after]) @ unit(way)))
        out[name], rest = k, rest - k
    out["head"] = rest
    return out


def skin(part):
    """{joint: share of every point}. A lock follows the skin at its root; the tips of mane locks and the whole tail also bend."""
    p = np.array(part.p)
    n = len(p)
    if part.name in ("Skull", "Nose"):
        return {"head": np.ones(n)}
    if part.name == "Jaw":
        k = ease(.58, .65, p[:, 2])
        return {"jaw": k, "head": 1 - k}
    if part.name in ("Palate", "Tongue"):
        k = np.full(n, float(part.name == "Tongue"))
        for f, c in zip(part.f, part.chart):
            if c == "tooth":
                k[list(f)] = .10 if part.name == "Palate" else .90
        return {"jaw": k, "head": 1 - k}
    sides = (("L", p[:, 0] > 0), ("R", p[:, 0] <= 0))
    if part.name == "Ears":
        return {"ear" + s: at * 1.0 for s, at in sides}
    if part.name == "Reeds":
        return {"reed" + s: at * 1.0 for s, at in sides}
    if part.name == "Lids":
        k = np.repeat([0, .35, .7, 1], 7)
        k = np.r_[k, k]
        return {"head": 1 - k, "lidL": k * sides[0][1], "lidR": k * sides[1][1]}
    if part.name == "Paws":
        out = {}
        for side, at in sides:
            for limb, front in (("fore", p[:, 2] > 0), ("hind", p[:, 2] <= 0)):
                out[limb + "D" + side] = 1.0 * at * front
        return out
    root, along = p.copy(), np.zeros(n)
    for start, end, q in part.locks:
        root[start:end] = q
        along[start:end] = np.linspace(0, 1, end - start)
    if part.name == "Tail":
        core = Limb(TAIL, count=60)
        t = (.35 * core.near(root)[4] + .65 * core.near(p)[4]) * 5
        return {f"tail{i + 1}": np.clip(1 - np.abs(np.clip(t, .5, 4.5) - i - .5), 0, 1) for i in range(5)}
    if part.name == "Ruff":
        k = ((root[:, 1] < 1.03) & (np.abs(root[:, 0]) < .09)) * 1.0  # the locks under the chin go with the jaw
        return {"head": 1 - k, "jaw": k}
    out = legs(root, np.ones(n)) if part.name != "Mane" else {}
    rest = 1 - sum(out.values()) if out else np.ones(n)
    tip = .8 * along ** 1.5 * (part.name == "Mane")
    for name, k in trunk(root).items():
        out[name] = k * rest * (1 - tip)
    back = ease(.00, .06, (np.array([0, 1.0, .42]) - root) @ unit([0, -.65, .76]) * -1) if part.name == "Mane" else np.zeros(n)
    out["maneBack"], out["maneChest"] = tip * (1 - back), tip * back
    return out


# ---------- all together ----------

def build(fine):
    global FINE, dice
    FINE, dice = fine, np.random.default_rng(24)
    kit.FUR.update(coarse=not fine)
    skull, jaw = build_head()
    tree = BVHTree.FromPolygons([tuple(q) for q in skull.p + jaw.p], list(skull.f) + [tuple(c + len(skull.p) for c in f) for f in jaw.f])
    parts = [build_body(), build_paws().mirrored(False), skull, jaw, build_nose(), build_ears().mirrored(False), *build_mouth(), build_mane(), build_ruff(tree), build_tail(), build_fringe(), build_reeds(), build_lids(tree)]
    print("  ".join(f"{p.name} {p.triangles()}" for p in parts), " all", sum(p.triangles() for p in parts))
    return parts


def main():
    WORK.mkdir(exist_ok=True)
    atlas = Atlas(1024)
    paints(atlas)
    for name, fine in (("wolf", True), ("wolf_low", False)):
        parts = build(fine)
        if fine:
            image = atlas.paint(parts)
            for size in (1024, 512):
                jpeg(image, WORK / f"wolf_{size}.jpg", size)
        each = [skin(p) for p in parts]
        shares = {g: np.concatenate([w.get(g, np.zeros(len(p.p))) for w, p in zip(each, parts)]) for g in RIG.names}
        mesh = gather(parts, atlas)
        source = mesh.pop("source")
        mesh["joints"], mesh["weights"] = four({g: w[source] for g, w in shares.items()}, RIG.names)
        mesh["part"] = np.concatenate([[p.name] * len(p.p) for p in parts])[source]
        np.savez(WORK / f"{name}.npz", **mesh)
    write()


main()
