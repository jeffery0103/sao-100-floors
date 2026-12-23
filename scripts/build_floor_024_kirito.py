"""Run with blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_kirito.py [-- low]

Kirito, 1.74 m, after our own accepted 2D sheets. `low` builds the lighter figure for phones.
He faces -Y in Blender, which becomes +Z in the exported GLB. Bone names are those of the hero's skeleton.
"""
import math
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_floor_024_xi as xi  # noqa: E402
from build_floor_024_npcs import Figure, rig  # noqa: E402
from build_floor_024_xi import V, line, mix, one, sides  # noqa: E402
from build_floor_024_yuuki import Skinned, basis, ink2, soft  # noqa: E402
from floor_024_kit import export, rgb, spline  # noqa: E402
from floor_024_kirito_head import Face, SHADE as SKIN_SHADE, SKIN, hairdo  # noqa: E402
from floor_024_sculpt import Loft, Path as Limb, ball, ease, length, smax, smin  # noqa: E402

root = Path(__file__).resolve().parents[1]
# Three dark tones that stay apart in the light of the game: a blue coat, a black shirt, grey trousers.
COAT, COAT_SHADE, COAT_LINE, LINING = "383B4C", "282A38", "171922", "20222D"
SHIRT, SHIRT_SHADE, TROUSERS, TROUSERS_SHADE = "26272C", "18191D", "484A52", "33353C"
BOOT, BOOT_SHADE, SOLE, GLOVE, LEATHER, LEATHER_EDGE = "403F46", "2A292F", "4C4D55", "2B2C32", "303138", "7C7F8A"
SILVER, SILVER_SHADE, SILVER_LINE = "D9DBE3", "8E929F", "3A3D48"

# Joints of the left side.
shoulder, elbow, wrist = V(.148, .004, 1.326), V(.234, .012, 1.090), V(.308, -.010, .856)
along = (wrist - elbow) / length(wrist - elbow)
hip, knee, ankle, ball_of_foot = V(.082, .004, .885), V(.088, -.004, .498), V(.113, .018, .096), V(.128, -.080, .026)
SMALL = .96  # His hands against Xi's.
knuckle, middle = wrist + along * .080 * SMALL, wrist + along * .116 * SMALL


def joints():
    out = [("Root", None, (0, 0, 0), (0, 0, .12)), ("Pelvis", "Root", (0, 0, .935), (0, 0, 1.010)), ("Spine", "Pelvis", (0, 0, 1.010), (0, 0, 1.150)),
           ("Chest", "Spine", (0, 0, 1.150), (0, 0, 1.350)), ("Neck", "Chest", (0, .010, 1.385), (0, .006, 1.450)), ("Head", "Neck", (0, .006, 1.455), (0, .006, 1.640))]
    for s, tag in ((1, "L"), (-1, "R")):
        def bone(name, parent, a, b, s=s, tag=tag):
            out.append((name + tag, parent if parent in ("Chest", "Pelvis") else parent + tag, tuple(a * [s, 1, 1]), tuple(b * [s, 1, 1])))
        bone("Clavicle", "Chest", V(.030, .004, 1.352), shoulder)
        bone("Arm", "Clavicle", shoulder, elbow)
        bone("Forearm", "Arm", elbow, wrist)
        bone("Hand", "Forearm", wrist, knuckle)
        bone("Fingers", "Hand", knuckle, middle)
        bone("Tips", "Fingers", middle, middle + along * .04)
        bone("Thumb", "Hand", wrist + along * .022 + V(0, -.024, 0), wrist + along * .068 + V(-.010, -.048, 0))
        bone("Thigh", "Pelvis", hip, knee)
        bone("Calf", "Thigh", knee, ankle)
        bone("Foot", "Calf", ankle, ball_of_foot)
        bone("Toe", "Foot", ball_of_foot, ball_of_foot + V(0, -.07, 0))
        for name, spots in panels.items():
            for i, (a, b) in enumerate(zip(spots, spots[1:])):
                out.append((f"{name}{i + 1}{tag}", f"{name}{i}{tag}" if i else "Pelvis", tuple(V(*a) * [s, 1, 1]), tuple(V(*b) * [s, 1, 1])))
    return out


levels = .975, .740, .490, .235
panels = {name: [(x1 + (x2 - x1) * k, y1 + (y2 - y1) * k, z) for k, z in zip((0, .34, .68, 1), levels)]
          for name, (x1, y1), (x2, y2) in (("Front", (.100, -.085), (.150, -.085)), ("Side", (.145, .004), (.200, .020)), ("Back", (.065, .090), (.085, .150)))}


# ---------- torso and arms ----------

trunk = Loft([(.960, 0, .004, .118, .096, .096), (1.010, 0, .003, .110, .093, .088), (1.070, 0, .002, .1060, .0900, .0820), (1.130, 0, .002, .1080, .0900, .0830), (1.190, 0, .002, .1160, .0945, .0890),
              (1.250, 0, .003, .1280, .0960, .0960), (1.305, 0, .006, .1330, .0860, .0960), (1.345, 0, .009, .1140, .0640, .0840), (1.380, 0, .012, .0740, .0460, .0640), (1.415, 0, .014, .0500, .0400, .0500)], 2.25)
slope = Limb([(.030, .012, 1.374, .030, .032), (.085, .008, 1.358, .0330, .0350), (.136, .004, 1.334, .0370, .0400)], (0, 1, 0), 8)
arm = Limb([(*(shoulder + V(-.010, 0, .002)), .0400, .0410), (*(shoulder * .75 + elbow * .25), .0400, .0400), (*(shoulder * .4 + elbow * .6), .0375, .0370),
            (*elbow, .0355, .0360), (*(elbow * .7 + wrist * .3), .0365, .0365), (*(elbow * .3 + wrist * .7), .0360, .0360), (*(elbow * .06 + wrist * .94), .0370, .0370)], (0, 1, 0), 30)
at_elbow, at_wrist = length(elbow - shoulder) + .012, arm.long
opening = [.96, .987, 1.06, 1.15, 1.22, 1.34, 1.40, 1.43], [.070, .065, .053, .038, .032, .031, .036, .040]


def mirrored(p):
    return np.c_[np.abs(p[:, 0]), p[:, 1:]]


def torso(p):
    q = mirrored(p)
    d = smin(trunk(p), slope(q), .030)
    d = smin(d, ball(q, V(.056, -.052, 1.262), V(.056, .036, .050)), .04)
    d = smin(d, ball(q, V(.062, .056, 1.270), V(.052, .030, .070)), .04)
    # The coat stands open over the shirt.
    inside = ease(.0020, -.0020, q[:, 0] - np.interp(p[:, 2], *opening)) * ease(.01, -.01, p[:, 1])
    return d + .0080 * inside


def body(p):
    return smin(torso(p), arm(mirrored(p)), .014)


def body_paint(p, n):
    x, y, z = p.T
    q = mirrored(p)
    h, t = q[:, 0], arm.near(q)[0]
    trunk_ = soft(arm(q) - torso(p) - .002)
    edge = np.interp(z, *opening)
    front = soft(-y - .004) * trunk_
    shirt = front * soft(edge - h)
    c = np.repeat(rgb(COAT)[None], len(p), 0)
    side, up = (np.stack([np.interp(t, arm.t, v[:, j]) for j in range(3)], 1) for v in (arm.side, arm.up))
    middle_ = np.stack([np.interp(t, arm.t, arm.p[:, j]) for j in range(3)], 1)
    ahead, out = ((q - middle_) * side).sum(1), ((q - middle_) * up).sum(1)
    out = out * np.sign((up @ V(1, 0, 0)))
    sleeve = 1 - trunk_
    # Broad shade: under the arm, on the inside of the sleeve, down the middle of the back.
    c = mix(c, (sleeve * soft(-.016 - out + .004 * np.sin(t * 60), .0012), COAT_SHADE),
            (trunk_ * (1 - shirt) * soft(h - np.interp(z, [.96, 1.12, 1.20, 1.28, 1.34], [.096, .088, .096, .118, .150]) + .004 * np.sin(z * 90), .0012), COAT_SHADE),
            (.8 * trunk_ * (y > 0) * line(h, .0022) * (z < 1.36), COAT_LINE))
    for k, wide in ((-.020, .9), (.006, 1.2), (.030, .8)):
        c = mix(c, (.8 * sleeve * line(t - at_elbow - k + .35 * out, .0024 * wide) * soft(.006 - out), COAT_LINE))
    # Silver along the top of the shoulder and down the sleeve.
    c = mix(c, (sleeve * line(ahead - .002, .0052) * (out > 0), SILVER), (trunk_ * (1 - shirt) * line(y - .002, .0052) * (n[:, 2] > .4) * (h > .062), SILVER))
    c = mix(c, (shirt, SHIRT), (shirt * soft(np.abs(np.sin(z * 52 + h * 30)) - .93, .03) * (z < 1.11) * .9, SHIRT_SHADE), (shirt * line(h - edge, .0060), SHIRT_SHADE))
    skin = front * soft(z - 1.352 - 6 * h ** 2)
    c = mix(c, (shirt * skin, SKIN), (shirt * skin * throat(p), SKIN_SHADE), (shirt * line(z - 1.352 - 6 * h ** 2, .0034), SHIRT_SHADE), (shirt * skin * line(z - 1.366 - .25 * h, .0016) * (h > .012) * (h < .030), SKIN_SHADE))
    return c, 0 * x, .84, 0


def arm_share(p):
    q = mirrored(p)
    return ease(-.026, .030, torso(p) - arm(q)), arm.near(q)[0]


def body_weight(p):
    share, t = arm_share(p)
    low, end = ease(at_elbow - .036, at_elbow + .036, t), ease(at_wrist + .004, at_wrist + .030, t)
    up, high = ease(.975, 1.045, p[:, 2]), ease(1.100, 1.210, p[:, 2])
    out = {"Pelvis": (1 - share) * (1 - up), "Spine": (1 - share) * up * (1 - high), "Chest": (1 - share) * up * high}
    out |= sides(p, ("Arm", "Forearm", "Hand"), (share * (1 - low), share * low * (1 - end), share * low * end))
    collar = (1 - share) * ease(.060, .150, np.abs(p[:, 0])) * ease(1.22, 1.315, p[:, 2]) * .45
    out["Chest"] = out["Chest"] - collar
    return out | sides(p, ("Clavicle",), (collar,))


# ---------- legs ----------

leg = Limb([(.076, .006, .905, .070, .086), (.078, .006, .840, .0690, .0810), (.080, .004, .740, .0590, .0690), (.084, .000, .620, .0500, .0575), (.088, -.004, .500, .0440, .0500),
            (.095, .006, .380, .0410, .0490), (.105, .014, .260, .0395, .0450), (.111, .018, .170, .0370, .0400)], (1, 0, 0), 30)
seat = Loft([(.845, 0, .008, .080, .066, .080), (.885, 0, .006, .116, .084, .098), (.940, 0, .004, .1130, .0880, .0920), (1.000, 0, .002, .1030, .0860, .0820), (1.030, 0, .002, .1010, .0850, .0800)], 2.3)


def legs(p):
    q = mirrored(p)
    z = q[:, 2]
    d = smin(leg(q), seat(q), .022)
    d = smin(d, ball(q, V(.054, .052, .880), V(.056, .044, .054)), .03)
    # Folds at the knee and where the trousers meet the boot.
    return d - .0022 * np.sin(z * 110 + q[:, 1] * 30) * (np.exp(-((z - .50) / .045) ** 2) + np.exp(-((z - .235) / .040) ** 2))


def leg_paint(p, n):
    q = mirrored(p)
    x, y, z = q.T
    c = np.repeat(rgb(TROUSERS)[None], len(p), 0)
    inner = np.interp(z, [.17, .50, .80, .90], [.088, .066, .034, -.010])
    c = mix(c, (soft(inner - x + .004 * np.sin(z * 34), .0012), TROUSERS_SHADE), (soft(n[:, 1] - .45, .05), TROUSERS_SHADE))
    for k, tilt in ((.545, .5), (.515, -.4), (.480, .45), (.262, .5), (.232, -.4), (.885, .9)):
        c = mix(c, (.9 * line(z - k - tilt * (x - .085), .0052) * (y < .02) * soft(.034 - np.abs(x - .088), .006), TROUSERS_SHADE))
    c = mix(c, (.7 * line(p[:, 0], .0024) * (y < 0) * (z > .90), "1E1F24"), (.6 * line(x - .084 - .012 * (z - .5), .0018) * (y < 0) * (z < .86), "2A2B31"))
    return c, 0 * x, .86, 0


def leg_weight(p):
    z = p[:, 2]
    top, low = ease(.800, .930, z - .25 * np.maximum(p[:, 1], 0)), 1 - ease(.455, .542, z)
    left = ease(-.024, .024, p[:, 0])
    thigh = (1 - top) * (1 - low)
    return {"Pelvis": top, "ThighL": thigh * left, "ThighR": thigh * (1 - left), "CalfL": (1 - top) * low * left, "CalfR": (1 - top) * low * (1 - left)}


shaft = Loft([(.030, .114, .020, .0370, .0420, .0420), (.090, .114, .019, .0365, .0420, .0410), (.150, .112, .018, .0385, .0430, .0420), (.208, .110, .016, .0430, .0480, .0460)], 2.15)
foot = Limb([(.1130, .052, .040, .0330, .0330), (.1140, .016, .058, .0370, .0520), (.1190, -.034, .050, .0415, .0420), (.1270, -.084, .039, .0460, .0310), (.1320, -.122, .032, .0440, .0245),
             (.1340, -.148, .028, .0330, .0195)], (1, 0, 0), 16)


def boot(p):
    q = mirrored(p)
    return smax(smin(shaft(q), foot(q), .028), .018 - q[:, 2], .003)


def boot_paint(p, n):
    x, y, z = mirrored(p).T
    c = np.repeat(rgb(BOOT)[None], len(p), 0)
    across = x - .116 + .12 * (y + .02)
    c = mix(c, (soft(-.012 - across + .004 * np.sin(y * 70), .0012), BOOT_SHADE), (soft(n[:, 1] - .5, .05), BOOT_SHADE), (line(y + .088 + 2.2 * across ** 2 / .05, .0030) * (z > .03), "17171B"),
            (line(z - .078 + .45 * (y + .02), .0030) * (z < .10) * (y > -.075), "17171B"), (soft(.196 - z) * 0, BOOT), (line(z - .203, .0040), "6E707B"))
    return c, 0 * x, .62, 0


def boot_weight(p):
    up, tip = ease(.075, .135, p[:, 2]), ease(-.060, -.105, p[:, 1])
    return sides(p, ("Calf", "Foot", "Toe"), (up, (1 - up) * (1 - tip), (1 - up) * tip))


def plain(code, edge=None, rough=.6, metal=0):
    """One colour, with a lighter edge at both ends of v if asked for."""
    def paint(h, w):
        v = np.mgrid[:h, :w][0] / h
        c = np.ones((h, w, 1)) * rgb(code)
        return (ink2(c, (np.minimum(v, 1 - v) < edge[1]) * 1.0, edge[0]) if edge else c), 0 * v, rough, metal
    return paint


def metal(h, w):
    """Silver in two flat tones with a dark rim."""
    v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
    c = ink2(np.ones((h, w, 1)) * rgb(SILVER), (v < .34) * 1.0, SILVER_SHADE)
    return c, 0 * v, .4, .25


def soles(f, cols):
    """The sole: a thick grey edge a little wider than the boot, its outline taken from it, with a raised heel."""
    a, far = np.linspace(0, 2 * math.pi, cols, endpoint=False), np.linspace(.018, .19, 345)
    centre, way = V(.1200, -.045, .030), np.c_[np.sin(a), -np.cos(a), 0 * a]
    out = np.array([far[np.argmax(boot(centre + far[:, None] * w) > 0)] for w in way]) + .0040
    ring = centre + way * out[:, None]
    notch = .011 * np.clip(1 - np.abs(ring[:, 1] - .004) / .020, 0, 1) ** .5

    def paint(h, w):
        v = np.mgrid[:h, :w][0] / h * 5
        return ink2(np.ones((h, w, 1)) * rgb("24252A"), (v > 1.2) * (v < 3.6), SOLE), 0 * v, .7, 0
    for s in (1, -1):
        g = np.array([np.c_[(centre + way * (out * k)[:, None])[:, :2] * [s, 1], np.maximum(z, notch if z < .012 else 0 * notch)] for k, z in ((.90, 0), (.985, .0006), (1, .005), (1, .0235), (.985, .0285), (.85, .0290))])
        f.add(g if s > 0 else g[:, ::-1], paint, (160, 40), weight=one(boot_weight), caps=(True, False))


# ---------- hands: Xi's, turned to these arms ----------

turned = np.linalg.solve(basis(xi.along), basis(along))


def as_xi(p):
    side = np.where(p[:, 0] < 0, -1, 1)[:, None]
    flip = np.c_[side, 0 * side + 1, 0 * side + 1]
    return ((p * flip - wrist) / SMALL @ turned.T + xi.wrist) * flip


def hand_paint(p, n):
    q = as_xi(p)
    c, _, rough, _ = xi.skin_paint(q, n)
    local = mirrored(q) - xi.wrist
    a, forward = local @ xi.along, -local[:, 1]
    c = np.repeat(rgb(SKIN)[None], len(p), 0) * (c / np.maximum(rgb(xi.SKIN), 1e-3))
    end = np.where(forward > .034 + .1 * (a - .05), .050, .098)
    glove = soft(end - a) * soft(a + .004)
    c = mix(c, (glove, GLOVE), (glove * line(a - end + .0015, .0034), "17181C"), (glove * .8 * np.exp(-((a - .078) / .0030) ** 2), "45464F"), (line(a + .004, .0034), "17181C"))
    return np.clip(c, 0, 1), 0 * a, rough, 0


neck_loft = Loft([(1.345, 0, .012, .064, .044, .056), (1.385, 0, .014, .0430, .0400, .0470), (1.430, 0, .013, .0395, .0385, .0450), (1.490, 0, .014, .0440, .0400, .0500), (1.530, 0, .016, .0620, .0380, .0600), (1.590, 0, .020, .0640, .0360, .0620)], 2.0)


def throat(p):
    """The shadow of the chin on neck and chest, one line over both."""
    return soft(p[:, 2] - 1.378 - 6 * p[:, 0] ** 2, .0010)


def neck_paint(p, n):
    under = throat(p)
    return mix(np.repeat(rgb(SKIN)[None], len(p), 0), (under, SKIN_SHADE)), np.zeros(len(p)), .86, 0


def neck_weight(p):
    up, top = ease(1.365, 1.405, p[:, 2]), ease(1.440, 1.480, p[:, 2])
    return {"Chest": 1 - up, "Neck": up * (1 - top), "Head": up * top}


# ---------- coat, collar, strap, belt ----------

def skirt_share(v):
    x, y, z = v
    turn = abs(math.degrees(math.atan2(x, -(y - .010))))
    front, back = 1 - float(ease(52, 92, turn)), float(ease(96, 142, turn))
    left = float(ease(-.020, .020, x))
    on = [float(ease(a + .045, a - .045, z)) for a in levels[:3]]
    share = 1 - on[0], on[0] * (1 - on[1]), on[0] * on[1] * (1 - on[2]), on[0] * on[1] * on[2]
    out = {"Pelvis": share[0]}
    for name, part in (("Front", front), ("Side", 1 - front - back), ("Back", back)):
        for tag, half in (("L", left), ("R", 1 - left)):
            for i in (1, 2, 3):
                out[f"{name}{i}{tag}"] = part * half * share[i]
    return {k: w for k, w in out.items() if w > 1e-4}


def trim(f, g, weight):
    """A silver edging as its own narrow strip, so that its border stays sharp at any distance."""
    out = (g[:2].mean((0, 1)) - [0, .004, 0]) * [1, 1, 0]
    f.m.unshaded.append(len(f.m.rects))
    f.add(g, plain(SILVER, rough=.5), (8, 8), closed=False, weight=weight, facing=tuple(out))


def skirt(f, rows, cols):
    """The coat below the waist: two halves from the open front to the slit behind."""
    keys = np.array([(1.090, .1085, .0915, .0845, .0470, 0), (1.040, .1200, .0950, .0880, .0560, 0), (.985, .1400, .0970, .0950, .0650, 0), (.880, .1600, .0985, .1120, .0850, 0), (.690, .1780, .1000, .1300, .1000, .0005),
                     (.450, .1920, .1010, .1440, .1120, .0220), (.235, .2040, .1020, .1560, .1240, .0400)])
    k = np.linspace(0, 1, rows) ** .85
    z = 1.090 - (1.090 - .235) * k
    wide, front, back, gap, slit = (np.interp(z, keys[::-1, 0], keys[::-1, i]) for i in range(1, 6))
    n = 2.1
    grid = np.zeros((rows, cols, 3))
    for i in range(rows):
        a0 = math.asin(min(1, (gap[i] / wide[i]) ** (n / 2)))
        a1 = math.pi - math.asin((slit[i] / wide[i]) ** (n / 2))
        a = np.linspace(a0, a1, cols)
        co = -np.cos(a)
        grid[i] = np.c_[np.sin(a) ** (2 / n) * wide[i], .004 + np.sign(co) * np.abs(co) ** (2 / n) * np.where(co < 0, front[i], back[i]), np.full(cols, z[i])]
    u = np.linspace(0, 1, cols)[None]
    fall = k[:, None] ** 1.4
    away = (grid - [0, .02, 0]) * [1, 1, 0]
    away /= length(away)[..., None]
    grid += away * (fall * .0080 * np.cos(u * math.pi * 6) * np.minimum(1, np.minimum(u, 1 - u) * 8))[..., None]
    grid[..., 2] -= fall * .012 * np.cos(u * math.pi * 2)
    width = length(np.diff(grid, axis=1)).sum(1)

    def paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        k = np.interp(v, np.linspace(0, 1, rows), np.linspace(0, 1, rows) ** .85)
        size = np.interp(v[:, 0], np.linspace(0, 1, rows), width)[:, None]
        near, far = u * size, (1 - u) * size
        c = np.ones((h, w, 1)) * rgb(COAT)
        fold = np.cos(u * math.pi * 6)
        c = ink2(c, np.clip((-.35 - fold + 1.2 * (k - .6)) * 6, 0, 1) * ease(.15, .8, k) * (near > .036), COAT_SHADE)
        c = ink2(c, np.clip((-.93 - fold) * 20, 0, 1) * ease(.25, .5, k) * (near > .036), COAT_LINE)
        return ink2(c, np.clip(1.4 - far / .0012, 0, 1) * (k < .49), COAT_LINE), 0 * v, .84, 0
    inner = grid - away * .0040
    # The kit turns a sheet by its first face. That is the front edge or the back one, depending on the side and on the mirroring.
    run = np.concatenate([0 * grid[:, :1, 0], np.cumsum(length(np.diff(grid, axis=1)), 1)], 1)

    def at(i, far):
        """The point of row i so far from the front edge, or from the slit if negative."""
        far = far if far >= 0 else run[i, -1] + far
        return np.array([np.interp(far, run[i], (grid[i] + away[i] * .0016)[:, j]) for j in range(3)])
    split = [i for i in range(rows) if slit[i] > .0004]
    edge = lambda which, a, b: np.array([[at(i, a), at(i, b)] for i in which])  # noqa: E731
    up = grid[-1] + (grid[-2] - grid[-1]) * (.0085 / np.maximum(grid[-2, :, 2] - grid[-1, :, 2], 1e-3))[:, None]
    trims = [edge(range(rows), 0, .0075), edge(range(rows), .0265, .0320), edge(split, -.0070, -1e-6), np.stack([grid[-1], up], 1) + away[-1][:, None] * .0020]
    for s in (1, -1):
        g, q = grid * [s, 1, 1], inner * [s, 1, 1]
        turn = s < 0
        f.m.unshaded += [len(f.m.rects), len(f.m.rects) + 1]
        f.add(g[:, ::-1] if turn else g, lambda h, w, turn=turn: tuple(x[:, ::-1] if turn and np.ndim(x) else x for x in paint(h, w)), (660, 330), closed=False, weight=skirt_share, facing=(0, -s, 0))
        for t in trims:
            trim(f, t * [s, 1, 1], skirt_share)
        f.add(q if turn else q[:, ::-1], plain(LINING), (16, 16), closed=False, weight=skirt_share, facing=(0, -s, 0))


def collar(f, cols):
    """The standing collar, open in front, leaning outwards, with a silver edge."""
    a = np.linspace(-1, 1, cols)
    rise = np.array([0, .12, .35, .65, 1])
    grid = np.zeros((5, cols, 3))
    for i, k in enumerate(rise):
        # From the edge beside the throat round the neck to the other edge.
        start = math.radians(34 - 4 * k)
        turn = math.pi + a * (math.pi - start)
        wide, front, back = .066 + .030 * k, .052 + .016 * k, .062 + .034 * k
        sweep = np.abs(a)
        z = 1.376 + .012 * (1 - sweep) + k * (.092 - .014 * sweep ** 2)
        grid[i] = np.c_[np.sin(turn) * wide, .012 - np.cos(turn) * np.where(np.cos(turn) > 0, front, back), z]
    out = (grid - [0, .012, 0]) * [1, 1, 0]
    out /= length(out)[..., None]

    def paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        up = np.interp(v, np.linspace(0, 1, 5), rise) * .092
        return ink2(np.ones((h, w, 1)) * rgb(COAT), np.clip((.020 - up + .010 * np.cos(u * 25)) / .0015, 0, 1), COAT_SHADE), 0 * v, .84, 0

    def lining(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        return ink2(np.ones((h, w, 1)) * rgb(LINING), np.clip((v - .86) * 30, 0, 1), "565C70"), 0 * v, .84, 0
    weight = lambda v: {"Chest": .75, "Neck": .25}  # noqa: E731
    f.m.unshaded += [len(f.m.rects), len(f.m.rects) + 1]
    f.add(grid + out * .0020, paint, (90, 420), closed=False, weight=weight, facing=(0, -1, 0))
    shell = grid + out * .0034
    trim(f, np.stack([shell[-1], shell[-1] + (shell[-2] - shell[-1]) * .22], 1), weight)
    for i, j in ((0, 1), (-1, -2)):
        way = shell[:, j] - shell[:, i]
        trim(f, np.stack([shell[:, i], shell[:, i] + way / length(way)[:, None] * .0070], 1), weight)
    f.add((grid - out * .0020)[:, ::-1], lining, (40, 160), closed=False, weight=weight, facing=(0, 1, 0))


def on_body(x, z, side, lift):
    """The place on the coat at x, z, seen from the front (-1) or from behind (1)."""
    far = np.linspace(.26, 0, 261)
    p = np.c_[np.full(261, x), side * far, np.full(261, z)]
    return V(x, side * (far[np.argmax(torso(p) < 0)] + lift), z)


def strap(f, rows, rivets=True):
    """From the scabbard over the right shoulder, across the chest and round the left side."""
    spots = [on_body(-.092, 1.335, 1, .006), V(-.088, .014, 1.412), on_body(-.078, 1.372, -1, .008), on_body(-.048, 1.318, -1, .010), on_body(-.004, 1.268, -1, .011), on_body(.046, 1.204, -1, .010), on_body(.084, 1.150, -1, .009),
             V(.1200, -.012, 1.108), on_body(.080, 1.090, 1, .008), on_body(.020, 1.130, 1, .010)]
    p = spline(np.c_[np.linspace(0, 1, len(spots)), spots], rows)
    d = np.gradient(p, axis=0)
    d /= length(d)[:, None]
    away = (p - [0, .004, 0]) * [1, 1, 0] + np.c_[0 * p[:, 0], 0 * p[:, 0], .16 * ease(1.36, 1.41, p[:, 2])]
    side = np.cross(d, away)
    side /= length(side)[:, None]
    up = np.cross(side, d)
    up *= np.sign((up * away).sum(1))[:, None]
    across, rise = V(-1, -.92, .92, 1, .9, -.9), V(0, 1, 1, 0, -1, -1)
    g = p[:, None] + side[:, None] * (across * .0200)[:, None] + up[:, None] * (rise * .0026)[:, None]

    def paint(h, w):
        u = np.mgrid[:h, :w][1] / w
        c = ink2(np.ones((h, w, 1)) * rgb(LEATHER), (u > .5) * 1.0, "17181C")
        return ink2(c, (np.minimum(np.abs(u - .20), np.abs(u - .46)) < .022) * 1.0, LEATHER_EDGE), 0 * u, .55, 0
    weight = one(body_weight)
    f.add(g, paint, (260, 60), weight=weight)
    # The plate where the strap crosses the opening, with four rivets.
    i = int(np.argmin(np.abs(p[:, 0] + .004) + (p[:, 1] > 0)))
    turn = np.stack([side[i], -up[i], d[i]], 1)
    fixed = lambda v: {"Chest": 1}  # noqa: E731
    f.m.box((.0520, .0090, .0640), p[i] + up[i] * .006, metal, (60, 60), "Body", .004, rot=turn, weight=fixed)
    for a, b in ((-1, -1), (-1, 1), (1, -1), (1, 1)) if rivets else ():
        f.ball(p[i] + up[i] * .0110 + side[i] * .0185 * a + d[i] * .0245 * b, (.0042, .0042, .0042), plain(SILVER_SHADE, rough=.4), (8, 8), weight=fixed, rows=4, cols=6)


def opening_trims(f, rows):
    """The two silver lines on each front edge, from the collar to the skirt."""
    z = np.linspace(1.370, 1.060, rows)
    for a, b in ((.0010, .0085), (.0265, .0320)):
        for s in (1, -1):
            x = np.interp(z, *opening)
            trim(f, np.array([[on_body((u + a) * s, q, -1, .0020), on_body((u + b) * s, q, -1, .0020)] for u, q in zip(x, z)]), one(body_weight))


def around(f, keys, paint, px, weight, cols):
    a = np.linspace(0, 2 * math.pi, cols, endpoint=False) + math.pi / 2
    co, si = (np.sign(v) * np.abs(v) ** (1 / 1.1) for v in (np.cos(a), np.sin(a)))
    f.add(np.array([np.c_[cx + co * w, cy + si * np.where(si < 0, front, back), 0 * a + z] for z, cx, cy, w, front, back in keys]), paint, px, weight=weight, caps=(False, False))


def buckle(f, centre, across, up, size, weight, bar=.0070, tongue=True):
    """Four bars round an opening and a tongue. across and up: the directions of the strap and of its height."""
    across, up = across / length(across), up / length(up)
    out = np.cross(across, up)
    turn = np.stack([across, out, up], 1)
    w, h = size
    for a, b, sx, sz in ((-w / 2, 0, bar, h + bar), (w / 2, 0, bar, h + bar), (0, -h / 2, w, bar), (0, h / 2, w, bar)):
        f.m.box((sx, bar * .9, sz), centre + across * a + up * b, metal, (24, 24), "Body", .0015, rot=turn, weight=weight)
    if tongue:
        f.m.box((w * .5, bar * .7, bar * .7), centre - across * w * .22 + out * 0, metal, (16, 16), "Body", .001, rot=turn, weight=weight)


def cuff(f, cols):
    """The end of the sleeve, turned back: two silver lines and the dark inside."""
    keys = [(-.052, .0005), (-.051, .0030), (-.026, .0042), (0, .0056), (.002, .0030), (-.016, -.0030)]
    end = at_wrist + .004
    a = np.linspace(0, 2 * math.pi, cols, endpoint=False)
    g = np.zeros((len(keys), cols, 3))
    for i, (t, lift) in enumerate(keys):
        side, up, p, r = (np.array([np.interp(end + t, arm.t, v[:, j]) for j in range(v.shape[1])]) for v in (arm.side, arm.up, arm.p, arm.r))
        g[i] = p + arm.d[-1] * max(0, end + t - at_wrist) + side * (np.cos(a) * (r[0] + lift))[:, None] + up * (np.sin(a) * (r[1] + lift))[:, None]

    def paint(h, w):
        v = np.mgrid[:h, :w][0] / h * 5
        c = np.ones((h, w, 1)) * rgb(COAT)
        return ink2(ink2(c, (v > 4) * 1.0, "14161F"), ((v > .3) * (v < 1.05) + (v > 2.75) * (v < 3.9)) * 1.0, SILVER), 0 * v, .8, 0
    for s in (1, -1):
        q = g * [s, 1, 1]
        f.add(q[:, ::-1] if s > 0 else q, paint, (70, 110), weight=one(body_weight), caps=(False, False))


def dress(f, low):
    skirt(f, *((8, 12) if low else (15, 25)))
    collar(f, 15 if low else 33)
    opening_trims(f, 8 if low else 18)
    strap(f, 18 if low else 44, not low)
    cuff(f, 10 if low else 22)
    soles(f, 14 if low else 34)
    hips = lambda v: {"Pelvis": 1}  # noqa: E731
    around(f, [(.988, 0, .002, .0960, .0790, .0780), (.989, 0, .002, .1065, .0900, .0860), (1.000, 0, .002, .1060, .0895, .0855), (1.021, 0, .002, .1050, .0890, .0850), (1.022, 0, .002, .0930, .0780, .0760)],
           plain("202127", ("3B3C45", .30), .5), (40, 200), hips, 20 if low else 34)
    buckle(f, V(0, -.0905, 1.005), V(1, 0, 0), V(0, 0, 1), (.046, .038), hips, .0075, not low)
    for s in (1, -1):
        for z, wide in ((.168, 0), (.112, .0012)):
            c = [np.interp(z, shaft.z, shaft.row[:, i]) for i in range(5)]
            ring = lambda dz, lift: (z + dz, c[0] * s, c[1], c[2] + wide + lift, c[3] + wide + lift, c[4] + wide + lift)  # noqa: B023, E731
            around(f, [ring(-.0135, -.004), ring(-.0130, .0034), ring(0, .0040), ring(.0130, .0034), ring(.0135, -.004)], plain(LEATHER, ("55565F", .30), .5), (24, 110), one(boot_weight), 12 if low else 24)
            turn = math.radians(52)
            out = V(math.sin(turn) * s, -math.cos(turn), 0)
            buckle(f, V(c[0] * s, c[1], z) + out * [c[2] + .006, c[3] + .006, 0], V(math.cos(turn) * s, math.sin(turn), 0) * s, V(0, 0, 1), (.031, .026), one(boot_weight), .0060, not low)
        # The stud on the shoulder.
        f.ball((shoulder + V(.0365, 0, .006)) * [s, 1, 1], (.0115, .0165, .0190), metal, (24, 24), weight=one(body_weight), rows=5 if low else 8, cols=8 if low else 14)


EXPRESSIONS = {"blink": "Blink", "hurt": "Hurt", "smile": "Smile"}


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    low = "low" in sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else False
    f = Figure("Kirito", None, one(body_weight))
    f.m = Skinned("Kirito")
    f.m.halve_color = low
    Face(f).build()
    hair = hairdo(f, low)
    dress(f, low)
    most = lambda many: dict(most=many) if low else {}  # noqa: E731
    solid = f.m.solid
    solid(body, V(-.37, -.14, .840), V(.37, .15, 1.425), .0165, body_paint, (760, 680), body_weight, lambda p: ((p[:, 2] > 1.000) | (np.abs(p[:, 0]) > .17)) & (p[:, 2] < 1.402) & (arm.near(mirrored(p))[0] < at_wrist - .020), **most(1020))
    solid(legs, V(-.16, -.11, .155), V(.16, .13, 1.030), .0185, leg_paint, (420, 440), leg_weight, lambda p: (p[:, 2] > .175) & (p[:, 2] < 1.012), **most(680))
    solid(boot, V(-.19, -.19, .010), V(.19, .10, .216), .0125, boot_paint, (560, 420), boot_weight, lambda p: p[:, 2] < .214, **most(500))
    # A box round both hands would be too wide, so each is made by itself.
    low_, high_ = np.minimum(wrist, wrist + along * .19) - [.060, .075, .030], np.maximum(wrist, wrist + along * .19) + [.050, .060, .020]
    for s in (-1, 1):
        a, b = (low_, high_) if s > 0 else (V(-high_[0], *low_[1:]), V(-low_[0], *high_[1:]))
        solid(lambda p: xi.hand(as_xi(p)) * SMALL, a, b, .0048, hand_paint, (250, 220), lambda p: xi.hand_weight(as_xi(p)), most=280 if low else 1300, chart=lambda c: xi.hand_chart(as_xi(c)))
    f.m.unshaded.append(len(f.m.rects))
    solid(neck_loft, V(-.08, -.07, 1.350), V(.08, .10, 1.592), .0160, neck_paint, (180, 140), neck_weight, lambda p: p[:, 2] > 1.362, **most(220))
    objects = f.m.build(ao=.35)
    figure = objects["Body"]
    hair.shade(figure.data)
    skeleton = rig("Kirito rig", joints())
    figure.name, figure.parent = "Kirito", skeleton
    figure.modifiers.new("Armature", "ARMATURE").object = skeleton
    unknown = {g.name for g in figure.vertex_groups} - {b.name for b in skeleton.data.bones}
    assert not unknown, unknown
    assert all(v.groups for v in figure.data.vertices)
    out = root / f"docs/demos/floor-024/hero_kirito{'_low' if low else ''}.glb"
    # The faces for the game to drive, by the names it asks for; the targets keep the names kirito.js already reads.
    figure.data["expressions"] = EXPRESSIONS
    export(out, extras=True)
    count = sum(len(p.vertices) - 2 for p in figure.data.polygons)
    heights = [v.co.z for v in figure.data.vertices]
    print("KIRITO:", count, "triangles,", out.stat().st_size, "bytes,", len(skeleton.data.bones), "bones,", round(min(heights), 3), "to", round(max(heights), 3), "m;", [len(p["corners"]) for p in f.m.solids])
    assert count <= (13000 if low else 40000) and out.stat().st_size <= 2_200_000 and len(skeleton.data.bones) <= 60


if __name__ == "__main__":
    main()
