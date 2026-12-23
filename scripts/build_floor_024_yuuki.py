"""Run with blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_yuuki.py [-- low]

Yuuki, 1.58 m to the crown, after our own accepted 2D sheets. `low` builds the lighter figure for phones.
She faces -Y in Blender, which becomes +Z in the exported GLB. Bone names are those of the hero's skeleton.
"""
import math
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_floor_024_xi as xi  # noqa: E402
from build_floor_024_npcs import Figure, rig, wrap  # noqa: E402
from build_floor_024_xi import V, chain, line, mix, one, sides  # noqa: E402
from floor_024_kit import export, rgb  # noqa: E402
from floor_024_sculpt import Loft, Path as Limb, Sculpt, ball, ease, length, smax, smin, stroke  # noqa: E402
from floor_024_yuuki_head import Face, GOLD, RED, RED_SHADE, SHADE as SKIN_SHADE, SKIN, hairdo  # noqa: E402

root = Path(__file__).resolve().parents[1]
TOP, TOP_LINE, PLATE, PLATE_SHADE = "3A2854", "21142F", "8259AB", "613F8B"
SKIRT, SKIRT_SHADE, SHORTS, STOCKING, STRAP, SLEEVE, GLOVE, BOOT, SOLE = "5E3F8C", "4C3275", "33244A", "402D58", "9A76C4", "3C2A58", "5B3C88", "4F346F", "2B1B3D"
GOLD_SHADE = "C98A22"

# Joints of the left side.
shoulder, elbow, wrist = V(.106, .004, 1.226), V(.198, .012, 1.024), V(.270, -.010, .846)
along = (wrist - elbow) / length(wrist - elbow)
hip, knee, ankle, ball_of_foot = V(.066, 0, .835), V(.065, -.006, .455), V(.067, .016, .078), V(.071, -.082, .024)
SMALL = .80  # Her hands against Xi's.
knuckle, middle = wrist + along * .080 * SMALL, wrist + along * .116 * SMALL
mane = {"ManeC": [V(0, .122, 1.365), V(0, .130, 1.230), V(0, .145, 1.095), V(0, .165, .930)],
        "ManeL": [V(.092, .085, 1.365), V(.100, .090, 1.230), V(.103, .105, 1.095), V(.098, .128, .945)]}
mane["ManeR"] = [p * [-1, 1, 1] for p in mane["ManeL"]]
locks = {"LockL": [V(.083, -.030, 1.375), V(.062, -.042, 1.275), V(.060, -.066, 1.205), V(.070, -.066, 1.112)]}
locks["LockR"] = [p * [-1, 1, 1] for p in locks["LockL"]]


def joints():
    out = [("Root", None, (0, 0, 0), (0, 0, .12)), ("Pelvis", "Root", (0, 0, .865), (0, 0, .935)), ("Spine", "Pelvis", (0, 0, .935), (0, 0, 1.060)),
           ("Chest", "Spine", (0, 0, 1.060), (0, 0, 1.240)), ("Neck", "Chest", (0, .010, 1.252), (0, .004, 1.312)), ("Head", "Neck", (0, .004, 1.316), (0, .004, 1.480))]
    for s, tag in ((1, "L"), (-1, "R")):
        def bone(name, parent, a, b, s=s, tag=tag):
            out.append((name + tag, parent if parent in ("Chest", "Pelvis") else parent + tag, tuple(a * [s, 1, 1]), tuple(b * [s, 1, 1])))
        bone("Clavicle", "Chest", V(.022, .004, 1.238), shoulder)
        bone("Arm", "Clavicle", shoulder, elbow)
        bone("Forearm", "Arm", elbow, wrist)
        bone("Hand", "Forearm", wrist, knuckle)
        bone("Fingers", "Hand", knuckle, middle)
        bone("Tips", "Fingers", middle, middle + along * .04)
        bone("Thumb", "Hand", wrist + along * .018 + V(0, -.020, 0), wrist + along * .056 + V(-.008, -.040, 0))
        bone("Thigh", "Pelvis", hip, knee)
        bone("Calf", "Thigh", knee, ankle)
        bone("Foot", "Calf", ankle, ball_of_foot)
        bone("Toe", "Foot", ball_of_foot, ball_of_foot + V(0, -.06, 0))
        for name, (x, y), (x2, y2) in (("Front", (.060, -.076), (.105, -.085)), ("Side", (.104, .004), (.175, .015)), ("Back", (.055, .088), (.085, .150))):
            half = V((x + x2) / 2, (y + y2) / 2, .650)
            out.append((f"{name}1{tag}", "Pelvis", (x * s, y, .910), tuple(half * [s, 1, 1])))
            out.append((f"{name}2{tag}", f"{name}1{tag}", tuple(half * [s, 1, 1]), (x2 * s, y2, .390)))
    for name, points in (mane | locks).items():
        for i, (a, b) in enumerate(zip(points, points[1:])):
            out.append((f"{name}{i + 1}", f"{name}{i}" if i else "Head", tuple(a), tuple(b)))
    return out


# ---------- torso and arms ----------

trunk = Loft([(.880, 0, .006, .100, .080, .088), (.930, 0, .004, .0995, .077, .082), (.985, 0, .002, .0800, .068, .066), (1.040, 0, 0, .0655, .0620, .0580),
              (1.095, 0, 0, .0745, .0660, .0640), (1.150, 0, .002, .0885, .0680, .0740), (1.200, 0, .005, .0980, .0600, .0720), (1.232, 0, .008, .0830, .0480, .0600),
              (1.255, 0, .010, .0410, .0340, .0420), (1.285, 0, .010, .0330, .0330, .0390)], 2.15)
slope = Limb([(.018, .010, 1.233, .021, .022), (.062, .008, 1.231, .0280, .0285), (.099, .005, 1.228, .0345, .0345)], (0, 1, 0), 8)
arm = Limb([(*(shoulder + V(-.010, 0, .004)), .0360, .0360), (*(shoulder * .75 + elbow * .25), .0340, .0335), (*(shoulder * .4 + elbow * .6), .0295, .0290),
            (*elbow, .0265, .0268), (*(elbow * .7 + wrist * .3), .0275, .0272), (*(elbow * .3 + wrist * .7), .0240, .0230), (*(elbow * .02 + wrist * .98), .0205, .0190)], (0, 1, 0), 30)
at_elbow, at_wrist = length(elbow - shoulder) + .010, arm.long
CUFF = .096  # Where the loose sleeve begins, along the arm.


def torso(p):
    d = trunk(p)
    for x in (-.040, .040):
        d = smin(d, ball(p, V(x, -.044, 1.136), V(.0440, .0400, .0430)), .034)
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    d = smin(d, slope(q), .026)
    d = smin(d, ball(q, V(.046, .048, 1.165), V(.040, .026, .055)), .04)
    return d + .004 * np.exp(-(q[:, 0] / .014) ** 2) * ease(0, .04, p[:, 1]) * ease(.97, 1.03, p[:, 2])


def soft(d, w=.0007):
    """1 where d is positive, with an edge as wide as a texel, so that no line steps."""
    return np.clip(d / w * .5 + .5, 0, 1)


def body(p):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    t = arm.near(q)[0]
    return smin(torso(p), arm(q) - .0016 * ease(CUFF + .005, CUFF + .012, t), .012)


def body_paint(p, n):
    x, y, z = p.T
    q = np.c_[np.abs(x), y, z]
    h, t = q[:, 0], arm.near(q)[0]
    trunk_ = soft(arm(q) - torso(p) - .002)
    # The top ends in a line from the collar to the armpit.
    edge = np.interp(z, [1.10, 1.145, 1.172, 1.212, 1.254, 1.30], [.140, .092, .072, .054, .038, .034])
    cloth = np.maximum(soft(edge - h), soft(1.13 - z)) * trunk_
    c = np.repeat(rgb(SKIN)[None], len(p), 0)
    c = mix(c, (ease(.0052, .0044, h - edge) * (z > 1.15) * trunk_, SKIN_SHADE), ((1 - trunk_) * (t > CUFF - .012), SKIN_SHADE), (cloth, TOP))
    front = y < 0
    # Light plate over the bust, shaded below.
    side = np.interp(z, [1.085, 1.105, 1.155, 1.232], [.030, .062, .071, .026])
    low = 1.092 + .012 * np.abs(np.sin(h * 62))
    plate = front * cloth * soft(side - h) * soft(z - low) * soft(1.232 - z)
    c = mix(c, (plate, PLATE), (plate * soft(1.128 + .010 * np.cos(h * 60) - z), PLATE_SHADE),
            (front * cloth * (line(h - side, .0020) * (z > low) * (z < 1.233) + line(z - low, .0020) * (h < side)), TOP_LINE))
    c = mix(c, (cloth * .55 * line(h - edge, .0030) * (z > 1.14), TOP_LINE), (cloth * (1 - plate) * .45 * ease(.040, .062, h) * (z < 1.08), TOP_LINE))
    # Gold ornament: a scroll below the bust that runs down to the belt, and a small diamond.
    scroll = [(.062, 1.112, .0004), (.052, 1.091, .0012), (.042, 1.081, .0014), (.035, 1.084, .0014), (.036, 1.092, .0012), (.042, 1.090, .0010)]
    down = [(.044, 1.080, .0012), (.041, 1.050, .0013), (.044, 1.010, .0013), (.049, .965, .0013)]
    diamond = [(0, 1.083, .0010), (.0075, 1.067, .0010), (0, 1.051, .0010)]
    gold = np.maximum.reduce([stroke(h, z, s, .0008) for s in (scroll, down, diamond)]) * front * cloth
    c = mix(c, (gold, GOLD))
    return c, 0 * x, .84, 0


def arm_share(p):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    return ease(-.022, .024, torso(p) - arm(q)), arm.near(q)[0]


def body_weight(p):
    share, t = arm_share(p)
    low, end = ease(at_elbow - .030, at_elbow + .030, t), ease(at_wrist - .010, at_wrist + .016, t)
    up, high = ease(.900, .965, p[:, 2]), ease(1.010, 1.110, p[:, 2])
    out = {"Pelvis": (1 - share) * (1 - up), "Spine": (1 - share) * up * (1 - high), "Chest": (1 - share) * up * high}
    out |= sides(p, ("Arm", "Forearm", "Hand"), (share * (1 - low), share * low * (1 - end), share * low * end))
    collar = (1 - share) * ease(.040, .100, np.abs(p[:, 0])) * ease(1.12, 1.205, p[:, 2]) * .45
    out["Chest"] = out["Chest"] - collar
    return out | sides(p, ("Clavicle",), (collar,))


# ---------- legs ----------

leg = Limb([(.052, .006, .880, .052, .070), (.0545, .006, .820, .0545, .070), (.0540, .003, .740, .0490, .0590), (.0570, -.001, .650, .0440, .0510),
            (.0625, -.005, .510, .0375, .0420), (.0640, -.006, .455, .0352, .0395), (.0655, .003, .370, .0360, .0420), (.0665, .010, .270, .0305, .0360), (.0670, .014, .140, .0240, .0270)], (1, 0, 0), 30)
seat = Loft([(.780, 0, .010, .060, .048, .066), (.820, 0, .010, .099, .068, .090), (.880, 0, .008, .1020, .078, .092), (.940, 0, .004, .0960, .074, .080)], 2.3)
SHORT, STOCK = .726, .663


def legs(p):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    z = q[:, 2]
    d = smin(leg(q), seat(q), .020)
    d = smin(d, ball(q, V(.046, .052, .835), V(.048, .038, .048)), .03)
    d = smin(d, ball(q, V(.064, -.030, .462), V(.022, .018, .030)), .02)
    return d - .0022 * ease(SHORT - .002, SHORT + .003, z) - .0012 * ease(STOCK + .002, STOCK - .003, z)


def leg_paint(p, n):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    x, y, z = q.T
    spin = np.arctan2(x - .0575, -(y - 0))
    c = np.repeat(rgb(SKIN)[None], len(p), 0)
    back = ease(.2, .7, n[:, 1])
    c = mix(c, (.8 * ease(SHORT - .016, SHORT - .0145, z + .004 * np.cos(spin)), SKIN_SHADE), (soft(z - SHORT), SHORTS), (soft(STOCK - z), STOCKING))
    c = mix(c, (.5 * line(z - SHORT - .004, .0020), TOP_LINE), (.8 * line(z - STOCK + .003, .0022), TOP_LINE), (.45 * back * ((z > SHORT) | (z < STOCK)), TOP_LINE))
    wave = .026 * np.sin(spin)
    for s in (1, -1):
        d = np.abs(z - .616 - s * wave)
        c = mix(c, (ease(.0086, .0080, d), TOP_LINE), (ease(.0068, .0062, d), STRAP))
    c = mix(c, (.35 * np.exp(-((z - .462) / .020) ** 2 - ((x - .064) / .016) ** 2) * (y < 0), "6A4E8C"))
    return c, 0 * x, .84, 0


def leg_weight(p):
    z = p[:, 2]
    top, low = ease(.755, .880, z - .25 * np.maximum(p[:, 1], 0)), 1 - ease(.415, .497, z)
    left = ease(-.022, .022, p[:, 0])
    thigh = (1 - top) * (1 - low)
    return {"Pelvis": top, "ThighL": thigh * left, "ThighR": thigh * (1 - left), "CalfL": (1 - top) * low * left, "CalfR": (1 - top) * low * (1 - left)}


shaft = Loft([(.020, .068, .014, .0290, .0330, .0340), (.070, .068, .014, .0285, .0335, .0335), (.120, .0675, .013, .0295, .0335, .0335),
              (.160, .0670, .012, .0300, .0345, .0335)], 2.1)
foot = Limb([(.0680, .036, .030, .0280, .0290), (.0680, .006, .046, .0295, .0430), (.0690, -.036, .040, .0320, .0350), (.0710, -.080, .029, .0365, .0260), (.0720, -.115, .022, .0340, .0195),
             (.0720, -.138, .019, .0250, .0155)], (1, 0, 0), 16)


def boot(p):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    z = q[:, 2]
    d = smin(shaft(q), foot(q), .026)
    return smax(d, .008 - z, .003)


def boot_paint(p, n):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    x, y, z = q.T
    c = np.repeat(rgb(BOOT)[None], len(p), 0)
    across = np.abs(x - .0680)
    edge = y + .100 + .85 * across
    tip = soft(-edge)
    front = y < .005
    c = mix(c, (.6 * ease(.2, .7, n[:, 1]), "372250"), (.55 * line(z - .0675 - .10 * (y - .01), .0026), TOP_LINE), (.8 * line(across - .0003, .0012) * front * (z < .105), TOP_LINE),
            (line(edge - .0012, .0016), TOP_LINE), (tip, GOLD), (tip * soft(.024 - z, .001), GOLD_SHADE))
    return c, 0 * x, .7, 0


def boot_weight(p):
    up, tip = ease(.060, .115, p[:, 2]), ease(-.058, -.098, p[:, 1])
    return sides(p, ("Calf", "Foot", "Toe"), (up, (1 - up) * (1 - tip), (1 - up) * tip))


def soles(f, cols):
    """A dark sole with a gold edge, a little wider than the foot, its outline taken from the boot."""
    a, far = np.linspace(0, 2 * math.pi, cols, endpoint=False), np.linspace(.015, .16, 291)
    middle, way = V(.0695, -.050, .015), np.c_[np.sin(a), -np.cos(a), 0 * a]
    out = np.array([far[np.argmax(boot(middle + far[:, None] * w) > 0)] for w in way]) + .0026

    def paint(h, w):
        v = np.mgrid[:h, :w][0] / h * 5
        return ink2(np.ones((h, w, 1)) * rgb(SOLE), (v > 3) * 1.0, GOLD), 0 * v, .7, 0
    for s in (1, -1):
        g = np.array([(middle + way * (out * k)[:, None]) * [s, 1, 0] + [0, 0, z] for k, z in ((.90, 0), (.985, .0004), (1, .004), (1, .0125), (.99, .0168), (.86, .0170))])
        f.add(g if s > 0 else g[:, ::-1], paint, (200, 40), weight=one(boot_weight), caps=(True, False))


def boot_cuffs(f, cols):
    """The top of the boot, folded over: straight, standing off at its lower edge, with a gold line and a gold tongue in front."""
    def paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        v = 1 - v
        t, x = (v * 6 - 1) / 4, np.abs(u - .5) * .25
        c = np.ones((h, w, 1)) * rgb(BOOT)
        c = ink2(c, np.clip((np.abs(u - .5) - .36) * 30, 0, 1), "40295C")
        tongue = np.where(t > .68, np.hypot(x, (t - .68) * .050), x)
        c = ink2(c, np.clip(1.6 - np.abs(tongue - .0155) / .0007, 0, 1), GOLD)
        c = ink2(c, np.clip(1.6 - np.abs(t - .90) * .050 / .0008, 0, 1), GOLD)
        return ink2(c, (t > 1.02) + (v < .10), "1E122C"), 0 * v, .7, 0
    for s in (1, -1):
        around(f, [(.172, .0668 * s, .0125, .0255, .0285, .0275), (.178, .0668 * s, .0125, .0345, .0395, .0375), (.166, .0668 * s, .0125, .0350, .0402, .0380), (.152, .0669 * s, .0127, .0356, .0408, .0386),
                   (.139, .0670 * s, .0129, .0363, .0416, .0394), (.127, .0672 * s, .0130, .0370, .0424, .0402), (.128, .0672 * s, .0130, .0290, .0330, .0330)][::-1], paint, (240, 96), one(boot_weight), cols)


# ---------- hands: Xi's, smaller and turned to these arms ----------

def basis(a):
    fwd = V(0, -1, 0)
    inner = -np.cross(a, fwd)
    return np.array([a, fwd - a * (fwd @ a), -inner if inner[0] > 0 else inner])


turned = np.linalg.solve(basis(xi.along), basis(along))


def as_xi(p):
    side = np.where(p[:, 0] < 0, -1, 1)[:, None]
    q = (p * np.c_[side, 0 * side + 1, 0 * side + 1] - wrist) / SMALL @ turned.T + xi.wrist
    return q * np.c_[side, 0 * side + 1, 0 * side + 1]


def hand(p):
    return xi.hand(as_xi(p)) * SMALL


def hand_chart(corner):
    return xi.hand_chart(as_xi(corner))


def hand_paint(p, n):
    q = as_xi(p)
    c, bump, rough, _ = xi.skin_paint(q, n)
    local = np.c_[np.abs(q[:, 0]), q[:, 1:]] - xi.wrist
    a, f = local @ xi.along, -local[:, 1]
    skin = np.repeat(rgb(SKIN)[None], len(p), 0)
    c = skin * (c / np.maximum(rgb(xi.SKIN), 1e-3))
    end = np.where(f > .034 + .1 * (a - .05), .052, .101)
    c = mix(c, (soft(end - a), GLOVE), (line(a - end + .0015, .0030), TOP_LINE), ((a < end - .004) * .5 * np.exp(-((a - .080) / .0030) ** 2), TOP_LINE))
    return np.clip(c, 0, 1), bump * 0, rough, 0


neck_loft = Loft([(1.225, 0, .012, .055, .036, .046), (1.258, 0, .012, .0340, .0320, .0380), (1.300, 0, .009, .0305, .0300, .0355), (1.390, 0, .008, .0320, .0330, .0390)], 2.0)


def neck_paint(p, n):
    under = ease(-.0010, .0010, p[:, 2] - 1.288 - 14 * p[:, 0] ** 2 - .5 * (p[:, 1] + .025))
    return mix(np.repeat(rgb(SKIN)[None], len(p), 0), (under, SKIN_SHADE)), np.zeros(len(p)), .86, 0


def neck_weight(p):
    up, top = ease(1.232, 1.270, p[:, 2]), ease(1.300, 1.340, p[:, 2])
    return {"Chest": 1 - up, "Neck": up * (1 - top), "Head": up * top}


# ---------- bands, belt and skirt ----------

def stripes(h, w, gold=.20):
    """Red cloth between two gold edges. The first and the last of the six rows of a band are its turned-in rims."""
    v = (np.mgrid[:h, :w][0] / h * 6 - 1) / 4
    c = np.ones((h, w, 1)) * rgb(RED)
    rim = np.minimum(v, 1 - v)
    for k, code in (((v < gold + .14) * .8, RED_SHADE), ((rim < gold) * 1.0, GOLD), ((np.abs(rim - gold) < .035) * 1.0, "6B1626"), ((rim < -.04) * 1.0, GOLD_SHADE)):
        c = c * (1 - k[..., None]) + rgb(code) * k[..., None]
    return c, 0 * v, .6, 0


def cuff(f, start, end, flare, weight, dip=0.0):
    """A band round the arm from start to end along it; the first rim stands off by flare[0], the last by flare[1]."""
    keys = (0, 0, .25, .5, .75, 1, 1)
    a = np.linspace(0, 2 * math.pi, 16, endpoint=False)
    for s in (1, -1):
        g = np.zeros((7, 16, 3))
        for i, k in enumerate(keys):
            t = start + (end - start) * k
            side, up, p, r = (np.array([np.interp(t, arm.t, v[:, j]) for j in range(v.shape[1])]) for v in (arm.side, arm.up, arm.p, arm.r))
            lift = -.003 if i in (0, 6) else flare[0] + (flare[1] - flare[0]) * k
            ring = side * (np.cos(a) * (r[0] + lift))[:, None] + up * (np.sin(a) * (r[1] + lift))[:, None]
            outward = np.clip(ring[:, 0] / (r[0] + .01), 0, 1) ** 3
            g[i] = p + ring + (arm.p[-1] - arm.p[0]) / length(arm.p[-1] - arm.p[0]) * (dip * outward)[:, None]
        g = g * [s, 1, 1]
        f.add(g if s > 0 else g[:, ::-1], lambda h, w: tuple(x[::-1] if np.ndim(x) else x for x in stripes(h, w)), (150, 44), weight=weight, caps=(False, False))


def sleeves(f, rows, cols):
    """From the band on the upper arm to the hand, with a few folds at the elbow."""
    t = np.linspace(CUFF - .004, at_wrist + .006, rows)
    a = np.linspace(0, 2 * math.pi, cols, endpoint=False)
    side, up, p, r = (np.stack([np.interp(t, arm.t, v[:, j]) for j in range(v.shape[1])], 1) for v in (arm.side, arm.up, arm.p, arm.r))
    lift = .0022 + .0016 * np.sin(t * 210) * np.exp(-((t - at_elbow) / .030) ** 2) + .0012 * ease(CUFF + .05, CUFF, t)
    ring = side[:, None] * (np.cos(a) * (r[:, :1] + lift[:, None]))[..., None] + up[:, None] * (np.sin(a) * (r[:, 1:2] + lift[:, None]))[..., None]
    g = p[:, None] + ring

    def paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        along_, inner = t[0] + v * (t[-1] - t[0]), np.cos(u * 2 * math.pi - inside)
        c = ink2(np.ones((h, w, 1)) * rgb(SLEEVE), np.clip((inner - .35) * 9, 0, 1), "2A1B42")
        for k in (-.016, .004, .022):
            c = ink2(c, np.clip(1.3 - np.abs(along_ - at_elbow - k - .010 * inner) / .0016, 0, 1) * (inner > -.2), TOP_LINE)
        return c, 0 * v, .84, 0
    inside = math.atan2(*(V(-1, 0, -.4) @ v for v in (up[8], side[8])))
    for s in (1, -1):
        turn = s < 0
        f.add(g if s > 0 else (g * [-1, 1, 1])[:, ::-1], lambda h, w, turn=turn: paint_turned(paint, h, w, turn), (110, 190), caps=(False, False))


def paint_turned(paint, h, w, turn):
    return tuple(x[:, ::-1] if turn and np.ndim(x) else x for x in paint(h, w))


def around(f, keys, paint, px, weight, cols=34):
    """A closed band. keys: (z, cx, cy, half width, front, back), one ring each."""
    a = np.linspace(0, 2 * math.pi, cols, endpoint=False) + math.pi / 2
    co, si = (np.sign(v) * np.abs(v) ** (1 / 1.1) for v in (np.cos(a), np.sin(a)))
    f.add(np.array([np.c_[cx + co * w, cy + si * np.where(si < 0, front, back), 0 * a + z] for z, cx, cy, w, front, back in keys]), paint, px, weight=weight, caps=(False, False))


def skirt_share(v):
    x, y, z = v
    hang, low = float(ease(.915, .835, z)), float(ease(.700, .590, z))
    turn = abs(math.degrees(math.atan2(x, -(y - .010))))
    front, back = 1 - float(ease(48, 88, turn)), float(ease(92, 138, turn))
    left = float(ease(-.030, .030, x))
    out = {"Pelvis": 1 - hang}
    for name, share in (("Front", front), ("Side", 1 - front - back), ("Back", back)):
        for tag, part in (("L", left), ("R", 1 - left)):
            out[f"{name}1{tag}"] = hang * share * part * (1 - low)
            out[f"{name}2{tag}"] = hang * share * part * low
    return out


def skirt(f, rows, cols):
    g = wrap([(.925, 0, .004, .1010, .0820, .0880, 161), (.902, 0, .005, .1125, .0910, .1000, 160), (.880, 0, .006, .1185, .0950, .1090, 159), (.780, 0, .012, .1380, .1000, .1200, 155), (.640, 0, .022, .1720, .1080, .1380, 151),
              (.500, 0, .032, .2050, .1140, .1520, 148), (.377, 0, .042, .2330, .1180, .1600, 145)], rows, cols, 2.1)
    flare = np.linspace(0, 1, rows)[:, None] ** 1.3
    across = np.linspace(-1, 1, cols)[None]
    away = (g - [0, .03, 0]) * [1, 1, 0]
    away /= length(away)[..., None]
    g += away * (flare * .0090 * np.cos(across * math.pi * 7) * ease(1, .8, np.abs(across)))[..., None]
    g[..., 2] += flare * .010 * (np.cos(across * math.pi) + 1) * .5
    width = length(np.diff(g, axis=1)).sum(1)

    def paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        size = np.interp(v[:, 0], np.linspace(0, 1, rows), width)[:, None]
        rim = np.minimum(u, 1 - u) * size
        drop = v * .55
        c = np.ones((h, w, 1)) * rgb(SKIRT)
        fold = np.cos((u * 2 - 1) * math.pi * 7)
        c = ink2(c, np.clip((-.45 - fold + 1.3 * (v - .55)) * 4, 0, 1) * ease(.12, .7, v) * (rim > .046), SKIRT_SHADE)
        # Red border with a lattice of gold, edged in gold.
        c = ink2(c, (rim < .042) * 1.0, RED)
        a, b = (rim - .021) / .015, (drop / .046) % 1 * 2 - 1
        net = np.minimum(np.abs(np.abs(b) - np.abs(a) * .9 - .05), np.abs(np.abs(b) - (1 - np.abs(a)) * .9))
        c = ink2(c, (net < .06) * (np.abs(a) < 1), GOLD)
        c = ink2(c, (rim < .0062) + (np.abs(rim - .0395) < .0030) + (v > .972), GOLD)
        c = ink2(c, (np.abs(rim - .0438) < .0012) + (np.abs(v - .968) < .003) * (rim > .042), "2F1C49")
        return c, 0 * v, .82, 0

    def lining(h, w):
        return np.ones((h, w, 1)) * rgb("2F1C49"), np.zeros((h, w)), .9, 0
    inner = g - away * .0035
    f.add(g, paint, (720, 330), closed=False, weight=skirt_share, facing=(0, -1, 0))
    f.add(inner[:, ::-1], lining, (24, 24), closed=False, weight=skirt_share, facing=(0, 1, 0))


def ink2(c, mask, code):
    k = np.clip(mask, 0, 1)[..., None]
    return c * (1 - k) + rgb(code) * k


def dress(f, low):
    skirt(f, *((7, 29) if low else (12, 49)))
    hips = lambda v: {"Pelvis": 1}  # noqa: E731
    around(f, [(.903, 0, .004, .0990, .0800, .0880), (.904, 0, .004, .1140, .0935, .1020), (.912, 0, .004, .1125, .0925, .1000), (.932, 0, .004, .1055, .0870, .0920), (.952, 0, .004, .1050, .0860, .0910), (.960, 0, .004, .1045, .0855, .0905), (.961, 0, .004, .0900, .0760, .0800)],
           stripes, (420, 56), hips, 22 if low else 34)
    gold = lambda h, w: (np.ones((h, w, 1)) * rgb(GOLD) * (.80 + .20 * (np.mgrid[:h, :w][0] / h > .35))[..., None], np.zeros((h, w)), .45, .2)  # noqa: E731
    y = -.0905
    for x, z, w, t in ((-.0265, .932, .010, .066), (.0265, .932, .010, .066), (0, .961, .063, .010), (0, .903, .063, .010)):
        f.m.box((w, .012, t), (x, y, z), gold, (24, 40), "Body", .003, weight=hips)
    f.m.box((.036, .008, .007), (-.010, y - .004, .932), gold, (40, 16), "Body", .002, weight=hips)
    red = lambda h, w: (np.ones((h, w, 1)) * rgb(RED) * (1 - .25 * (np.mgrid[:h, :w][0] / h < .3))[..., None], np.zeros((h, w)), .7, 0)  # noqa: E731
    around(f, [(1.246, 0, .011, .0380, .0330, .0400), (1.246, 0, .011, .0500, .0450, .0515), (1.259, 0, .011, .0450, .0410, .0465), (1.276, 0, .011, .0405, .0380, .0430), (1.277, 0, .011, .0320, .0300, .0350)],
           red, (220, 36), lambda v: {"Chest": .6, "Neck": .4}, 16 if low else 26)
    sleeves(f, *((9, 8) if low else (17, 14)))
    soles(f, 14 if low else 32)
    boot_cuffs(f, 10 if low else 28)
    cuff(f, CUFF - .014, CUFF + .022, (.0095, .0045), one(body_weight), .010)
    cuff(f, at_wrist - .030, at_wrist - .002, (.0050, .0062), one(body_weight))


class Skinned(Sculpt):
    """Marks the skin in the free red channel of the roughness picture. yuuki.js lifts it there: no texture can be as bright as the skin of the sheet."""
    def _wire(self):
        r, g, b = (self.color[:, :, i] for i in range(3))
        r = np.maximum(r, 1e-3)
        within = lambda x, a, b: np.clip((x - a) / .03, 0, 1) * np.clip((b - x) / .03, 0, 1)  # noqa: E731
        self.orm[:, :, 0] = within(g / r, .60, .93) * within(b / r, .47, .90) * np.clip((r - .40) / .1, 0, 1)
        super()._wire()


EXPRESSIONS = {"blink": "Blink", "hurt": "Hurt", "smile": "Smile"}


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    low = "low" in sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else False
    f = Figure("Yuuki", None, one(body_weight))
    f.m = Skinned("Yuuki")
    f.m.halve_color = low

    def hang(chains, first):
        along_ = {k: chain(k, points, "Head", .35) for k, points in chains.items()}

        def weight(v):
            names = list(chains)
            t = float(np.clip((first - v[2]) / (first - chains[names[0]][-1][2]), 0, 1))
            if len(names) == 2:
                return along_[names[0] if v[0] > 0 else names[1]](t)
            k = float(ease(.020, .085, abs(v[0])))
            out = {}
            for name, share in (("ManeC", 1 - k), ("ManeL" if v[0] > 0 else "ManeR", k)):
                for bone, value in along_[name](t).items():
                    out[bone] = out.get(bone, 0) + value * share
            return out
        return weight
    Face(f).build()
    hair = hairdo(f, hang(mane, 1.365), hang(locks, 1.375), low)
    dress(f, low)
    most = lambda many: dict(most=many) if low else {}  # noqa: E731
    solid = f.m.solid
    solid(body, V(-.24, -.12, .885), V(.24, .12, 1.29), .0150, body_paint, (760, 660), body_weight, lambda p: ((p[:, 2] > .90) & (arm.near(np.c_[np.abs(p[:, 0]), p[:, 1:]])[0] * (arm_share(p)[0] > .5) < CUFF + .010)) & (p[:, 2] < np.where(np.abs(p[:, 0]) < .042, 1.258, 1.275)), **most(740))
    solid(legs, V(-.125, -.10, .13), V(.125, .13, .945), .0165, leg_paint, (420, 480), leg_weight, lambda p: (p[:, 2] > .148) & (p[:, 2] < .93), **most(740))
    solid(boot, V(-.12, -.17, -.005), V(.12, .065, .182), .0105, boot_paint, (600, 470), boot_weight, **most(560))
    low_, high_ = V(.245, -.085, .680), V(.385, .055, .872)
    for s in (-1, 1):
        a, b = (low_, high_) if s > 0 else (V(-high_[0], *low_[1:]), V(-low_[0], *high_[1:]))
        solid(hand, a, b, .0040, hand_paint, (260, 230), lambda p: xi.hand_weight(as_xi(p)), most=360 if low else 1300, chart=hand_chart)
    f.m.unshaded.append(len(f.m.rects))
    solid(neck_loft, V(-.08, -.07, 1.225), V(.08, .08, 1.392), .0150, neck_paint, (180, 140), neck_weight, lambda p: p[:, 2] > 1.235)
    objects = f.m.build(ao=.35)
    figure = objects["Body"]
    hair.shade(figure.data)
    skeleton = rig("Yuuki rig", joints())
    figure.name, figure.parent = "Yuuki", skeleton
    figure.modifiers.new("Armature", "ARMATURE").object = skeleton
    unknown = {g.name for g in figure.vertex_groups} - {b.name for b in skeleton.data.bones}
    assert not unknown, unknown
    assert all(v.groups for v in figure.data.vertices)
    out = root / f"docs/demos/floor-024/hero_yuuki{'_low' if low else ''}.glb"
    # The faces for the game to drive, by the names it asks for; the targets keep the names yuuki.js already reads.
    figure.data["expressions"] = EXPRESSIONS
    export(out, extras=True)
    count = sum(len(p.vertices) - 2 for p in figure.data.polygons)
    heights = [v.co.z for v in figure.data.vertices]
    print("YUUKI:", count, "triangles,", out.stat().st_size, "bytes,", len(skeleton.data.bones), "bones,", round(min(heights), 3), "to", round(max(heights), 3), "m;", [len(p["corners"]) for p in f.m.solids])
    assert count <= (13000 if low else 40000) and out.stat().st_size <= 2_200_000 and len(skeleton.data.bones) <= 60


if __name__ == "__main__":
    main()
