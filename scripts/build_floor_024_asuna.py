"""Run with blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_asuna.py [-- low]

Asuna, 1.64 m to the crown, after our own accepted 2D sheets. `low` builds the lighter figure for phones.
Her body is Yuuki's (build_floor_024_yuuki.py) in white and red, built at Yuuki's size and then grown by GROW;
her head, braids and long hair come from floor_024_asuna_head.py. Bone names are those of the hero's skeleton.
"""
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_floor_024_xi as xi  # noqa: E402
import build_floor_024_yuuki as yuuki  # noqa: E402
from build_floor_024_npcs import Figure, rig, wrap  # noqa: E402
from build_floor_024_xi import V, chain, line, mix, one, sides  # noqa: E402
from build_floor_024_yuuki import CUFF, arm, at_elbow, at_wrist, body, body_weight, boot, boot_weight, around, hand, hand_chart, ink2, legs, leg_weight, paint_turned, soft  # noqa: E402
from floor_024_asuna_head import GROW, SKIN, SHADE as SKIN_SHADE, Face, hairdo  # noqa: E402
from floor_024_kit import export, rgb  # noqa: E402
from floor_024_sculpt import Loft, Sculpt, ease, length, stroke  # noqa: E402

root = Path(__file__).resolve().parents[1]
WHITE, WHITE_SHADE, OUTLINE = "EFEEF3", "C8C8D6", "8C8FA2"
RED, RED_SHADE, GOLD = "B8323A", "86222A", "E2B24E"
SILVER, SILVER_SHADE, SILVER_LINE = "CDD0DA", "A3A7B6", "6E7286"
SHORTS, SOLE, SKIRT = "3B2C2E", "B2B4C2", "D63E48"  # the skirt lies in the coat's shade, so its red is lighter
yuuki.STOCK = .672
BELT = (.983, 1.010)

mane = {"ManeC": [V(0, .112, 1.430), V(0, .128, 1.270), V(0, .150, 1.080), V(0, .158, .840)],
        "ManeL": [V(.085, .080, 1.430), V(.105, .078, 1.270), V(.110, .092, 1.080), V(.092, .128, .860)]}
mane["ManeR"] = [p * [-1, 1, 1] for p in mane["ManeL"]]
locks = {"LockL": [V(.075, -.032, 1.450), V(.080, -.046, 1.320), V(.092, -.070, 1.140), V(.094, -.068, .930)]}
locks["LockR"] = [p * [-1, 1, 1] for p in locks["LockL"]]
PANEL = (.950, .610, .270)  # the coat's panel bones: top, knee, hem
# A longer thigh and a shorter shin than Yuuki's (asuna.js leg): with them her knee turns no faster than the old figure's in the skills.
THIGH, SHIN = .403 / GROW, .368 / GROW
knee = yuuki.hip + [-.001, -.006, 0] - V(0, 0, (THIGH ** 2 - .001 ** 2 - .006 ** 2) ** .5)
ankle = knee + [.002, .022, 0] - V(0, 0, (SHIN ** 2 - .002 ** 2 - .022 ** 2) ** .5)


def joints():
    out = []
    for name, parent, a, b in yuuki.joints():
        if name.startswith(("Mane", "Lock", "Front", "Side", "Back")):
            continue
        if name == "Neck":
            a, b = (0, .010, 1.252), (0, .004, 1.335)
        if name == "Head":
            a, b = (0, .004, 1.339), (0, .004, 1.520)
        side = V(1 if name.endswith("L") else -1, 1, 1)
        if name[:-1] == "Thigh":
            b = tuple(knee * side)
        if name[:-1] == "Calf":
            a, b = tuple(knee * side), tuple(ankle * side)
        if name[:-1] == "Foot":
            a = tuple(ankle * side)
        out.append((name, parent, a, b))
    for s, tag in ((1, "L"), (-1, "R")):
        for name, (x, y), (x2, y2) in (("Front", (.075, -.080), (.150, -.100)), ("Side", (.108, .004), (.215, .020)), ("Back", (.060, .090), (.120, .190))):
            half = V((x + x2) / 2, (y + y2) / 2, PANEL[1])
            out.append((f"{name}1{tag}", "Pelvis", (x * s, y, PANEL[0]), tuple(half * [s, 1, 1])))
            out.append((f"{name}2{tag}", f"{name}1{tag}", tuple(half * [s, 1, 1]), (x2 * s, y2, PANEL[2])))
    for name, points in (mane | locks).items():
        for i, (a, b) in enumerate(zip(points, points[1:])):
            out.append((f"{name}{i + 1}", f"{name}{i}" if i else "Head", tuple(a), tuple(b)))
    return out


# ---------- torso: white top, silver plate, red edges ----------

def body_paint(p, n):
    x, y, z = p.T
    q = np.c_[np.abs(x), y, z]
    h, t = q[:, 0], arm.near(q)[0]
    trunk_ = soft(arm(q) - yuuki.torso(p) - .002)
    edge = np.interp(z, [1.10, 1.145, 1.172, 1.212, 1.254, 1.30], [.140, .092, .072, .054, .038, .034])
    cloth = np.maximum(soft(edge - h), soft(1.13 - z)) * trunk_
    c = np.repeat(rgb(SKIN)[None], len(p), 0)
    c = mix(c, (ease(.0052, .0044, h - edge) * (z > 1.15) * trunk_, SKIN_SHADE), ((1 - trunk_) * (t > CUFF - .012), SKIN_SHADE), (cloth, WHITE))
    front = y < 0
    # Red band with a gold line along the edge of the top, from the collar to the armpit.
    c = mix(c, (cloth * soft(h - edge + .0075) * (z > 1.12), RED), (cloth * line(h - edge + .0060, .0012) * (z > 1.12), GOLD))
    # The silver plate over the chest, pointed below, with a cross under the collar.
    side = np.interp(z, [1.118, 1.132, 1.175, 1.225, 1.252], [.046, .076, .082, .066, .040])
    low = 1.118 + .14 * h
    plate = front * cloth * soft(side - h) * soft(z - low) * soft(1.252 - z)
    c = mix(c, (plate, SILVER), (plate * soft(1.150 - z + .1 * h), SILVER_SHADE),
            (front * cloth * (line(h - side, .0016) * (z > low) * (z < 1.252) + line(z - low, .0016) * (h < side) + line(z - 1.205, .0012) * (h < side)), SILVER_LINE))
    cross = np.maximum(stroke(x, z, [(0, 1.244, .0016), (0, 1.214, .0016)], .0004), stroke(x, z, [(-.008, 1.234, .0014), (.008, 1.234, .0014)], .0004))
    c = mix(c, (cross * front * plate, SILVER_LINE))
    # Two red lines from the plate down to the belt.
    c = mix(c, (front * cloth * line(h - .030 - .02 * (1.12 - z), .0022) * (z < low), RED), (cloth * .40 * ease(.040, .062, h) * (z < 1.08), WHITE_SHADE))
    return c, 0 * x, .84, 0


# ---------- legs: black shorts, white stockings with a red line and cross ----------

def leg_paint(p, n):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    x, y, z = q.T
    spin = np.arctan2(x - .0575, -(y - 0))
    c = np.repeat(rgb(SKIN)[None], len(p), 0)
    stock = soft(yuuki.STOCK - z)
    c = mix(c, (.8 * ease(yuuki.SHORT - .016, yuuki.SHORT - .0145, z + .004 * np.cos(spin)), SKIN_SHADE), (soft(z - yuuki.SHORT), SHORTS), (stock, WHITE))
    c = mix(c, (stock * line(z - yuuki.STOCK + .009, .006), RED), (stock * line(spin - .45, .065) * (z < yuuki.STOCK - .012), RED), (.35 * ease(.2, .7, n[:, 1]) * stock, WHITE_SHADE))
    at = .45 * .052
    cross = np.maximum(stroke(spin * .052, z, [(at, .628, .0030), (at, .574, .0030)], .0006), stroke(spin * .052, z, [(at - .012, .611, .0028), (at + .012, .611, .0028)], .0006))
    c = mix(c, (cross * stock * (y < 0), RED))
    return c, 0 * x, .84, 0


def boot_paint(p, n):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    x, y, z = q.T
    c = np.repeat(rgb(WHITE)[None], len(p), 0)
    across = np.abs(x - .0680)
    c = mix(c, (.5 * ease(.2, .7, n[:, 1]), WHITE_SHADE), (soft(.020 - z, .001), SOLE), (line(z - .021, .0016), OUTLINE), (.8 * line(z - .118 - .10 * (y - .01), .0020), OUTLINE))
    cross = np.maximum(stroke(across, y, [(0, -.070, .0022), (0, -.100, .0022)], .0005), stroke(x - .068, y, [(-.010, -.080, .0020), (.010, -.080, .0020)], .0005))
    return mix(c, (cross * (z > .03), SILVER_LINE)), 0 * x, .7, 0


def hand_paint(p, n):
    c, bump, rough, _ = xi.skin_paint(yuuki.as_xi(p), n)
    return np.clip(np.repeat(rgb(SKIN)[None], len(p), 0) * (c / np.maximum(rgb(xi.SKIN), 1e-3)), 0, 1), bump * 0, rough, 0


neck_loft = Loft([(1.225, 0, .012, .055, .036, .046), (1.258, 0, .012, .0340, .0320, .0380), (1.300, 0, .009, .0305, .0300, .0355), (1.360, 0, .008, .0305, .0305, .0360), (1.430, 0, .008, .0320, .0330, .0390)], 2.0)


def neck_paint(p, n):
    under = ease(-.0010, .0010, p[:, 2] - 1.338 - 14 * p[:, 0] ** 2 - .5 * (p[:, 1] + .025))
    return mix(np.repeat(rgb(SKIN)[None], len(p), 0), (under, SKIN_SHADE)), np.zeros(len(p)), .86, 0


def neck_weight(p):
    up, top = ease(1.232, 1.270, p[:, 2]), ease(1.330, 1.370, p[:, 2])
    return {"Chest": 1 - up, "Neck": up * (1 - top), "Head": up * top}


# ---------- cloth ----------

def stripes(h, w, gold=.16):
    """White cloth with a red band at each edge and a gold line inside it. Rows 0 and 5 are the turned-in rims."""
    v = (np.mgrid[:h, :w][0] / h * 6 - 1) / 4
    c = np.ones((h, w, 1)) * rgb(WHITE)
    rim = np.minimum(v, 1 - v)
    for k, code in (((rim < gold + .10) * 1.0, RED), ((np.abs(rim - gold - .03) < .025) * 1.0, GOLD), ((rim < -.04) * 1.0, RED_SHADE)):
        c = c * (1 - k[..., None]) + rgb(code) * k[..., None]
    return c, 0 * v, .6, 0


yuuki.stripes = stripes


def sleeves(f, rows, cols):
    """White, from the band on the upper arm to the wrist, with a few folds at the elbow."""
    t = np.linspace(CUFF - .004, at_wrist + .006, rows)
    a = np.linspace(0, 2 * math.pi, cols, endpoint=False)
    side, up, p, r = (np.stack([np.interp(t, arm.t, v[:, j]) for j in range(v.shape[1])], 1) for v in (arm.side, arm.up, arm.p, arm.r))
    lift = .0024 + .0016 * np.sin(t * 210) * np.exp(-((t - at_elbow) / .030) ** 2) + .0014 * ease(CUFF + .05, CUFF, t) + .0040 * ease(at_wrist - .08, at_wrist, t)
    ring = side[:, None] * (np.cos(a) * (r[:, :1] + lift[:, None]))[..., None] + up[:, None] * (np.sin(a) * (r[:, 1:2] + lift[:, None]))[..., None]
    g = p[:, None] + ring
    inside = math.atan2(*(V(-1, 0, -.4) @ v for v in (up[8], side[8])))

    def paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        along_, inner = t[0] + v * (t[-1] - t[0]), np.cos(u * 2 * math.pi - inside)
        c = ink2(np.ones((h, w, 1)) * rgb(WHITE), np.clip((inner - .35) * 9, 0, 1) * .6, WHITE_SHADE)
        for k in (-.016, .004, .022):
            c = ink2(c, np.clip(1.3 - np.abs(along_ - at_elbow - k - .010 * inner) / .0016, 0, 1) * (inner > -.2) * .7, OUTLINE)
        return c, 0 * v, .84, 0
    for s in (1, -1):
        f.add(g if s > 0 else (g * [-1, 1, 1])[:, ::-1], lambda h, w, turn=s < 0: paint_turned(paint, h, w, turn), (110, 190), caps=(False, False))


def panel_share(v, top=.960):
    """The coat and the skirt hang from the hips and follow the legs through the panel bones."""
    x, y, z = v
    hang, low = float(ease(top, top - .08, z)), float(ease(PANEL[1] + .05, PANEL[1] - .07, z))
    turn = abs(math.degrees(math.atan2(x, -(y - .010))))
    front, back = 1 - float(ease(48, 88, turn)), float(ease(92, 138, turn))
    left = float(ease(-.030, .030, x))
    out = {"Pelvis": 1 - hang}
    for name, share in (("Front", front), ("Side", 1 - front - back), ("Back", back)):
        for tag, part in (("L", left), ("R", 1 - left)):
            out[f"{name}1{tag}"] = hang * share * part * (1 - low)
            out[f"{name}2{tag}"] = hang * share * part * low
    return out


def coat(f, rows, cols):
    """The long white coat from the belt: open in front, one closed panel behind, a red line along every edge."""
    g = wrap([(.990, 0, .004, .0960, .0790, .0820, 128), (.920, 0, .006, .1230, .0930, .1050, 132), (.840, 0, .010, .1470, .1050, .1270, 138), (.750, 0, .014, .1720, .1150, .1480, 141),
              (.560, 0, .022, .2000, .1200, .1750, 146), (.400, 0, .030, .2220, .1240, .1930, 149), (.258, 0, .036, .2400, .1260, .2080, 151)], rows, cols, 2.1)
    flare = np.linspace(0, 1, rows)[:, None] ** 1.3
    across = np.linspace(-1, 1, cols)[None]
    away = (g - [0, .03, 0]) * [1, 1, 0]
    away /= length(away)[..., None]
    g += away * (flare * .0060 * np.cos(across * math.pi * 5) * ease(1, .85, np.abs(across)))[..., None]
    width = length(np.diff(g, axis=1)).sum(1)
    tall = length(np.diff(g[:, cols // 2], axis=0)).sum()

    def paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        size = np.interp(v[:, 0], np.linspace(0, 1, rows), width)[:, None]
        rim = np.minimum(np.minimum(u, 1 - u) * size, (1 - v) * tall)
        c = ink2(np.ones((h, w, 1)) * rgb(WHITE), np.clip((-.5 - np.cos((u * 2 - 1) * math.pi * 5) + 1.2 * (v - .5)) * 3, 0, 1) * ease(.15, .7, v) * .55, WHITE_SHADE)
        c = ink2(c, (np.abs(rim - .030) < .0055) * 1.0, RED)
        return ink2(c, (rim < .0016) * 1.0, OUTLINE), 0 * v, .82, 0

    def lining(h, w):
        return np.ones((h, w, 1)) * rgb(WHITE_SHADE), np.zeros((h, w)), .9, 0
    f.add(g, paint, (760, 360), closed=False, weight=panel_share, facing=(0, -1, 0))
    f.add((g - away * .0035)[:, ::-1], lining, (24, 24), closed=False, weight=panel_share, facing=(0, 1, 0))


def skirt(f, rows, cols):
    """The white tunic below the belt, pointed in front, over a red pleated skirt."""
    keys = [(BELT[0] + .004, .0850, .0730, .0715), (.930, .1040, .0830, .0910), (.890, .1170, .0910, .1030), (.820, .1330, .0990, .1170), (.750, .1460, .1060, .1260)]
    zs = np.linspace(keys[0][0], keys[-1][0], rows)
    a = np.linspace(0, 2 * math.pi, cols, endpoint=False) + math.pi / 2
    co, si = (np.sign(v) * np.abs(v) ** (1 / 1.1) for v in (np.cos(a), np.sin(a)))
    k = np.array([[np.interp(-z, [-q[0] for q in keys], [q[i] for q in keys]) for i in (1, 2, 3)] for z in zs])
    pleat = .0050 * np.abs(np.sin(a * 12)) * ease(.890, .840, zs)[:, None]
    g = np.stack([co * (k[:, :1] + pleat), np.where(si < 0, si * (k[:, 1:2] + pleat), si * (k[:, 2:3] + pleat)) + .004, 0 * a + zs[:, None]], -1)

    def paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        z = zs[0] + v * (zs[-1] - zs[0])
        turn = np.abs(u - .5) * 360
        tunic = soft(z - .890 - (.824 - .890) * np.clip(1 - turn / 38, 0, 1), .0012)
        c = ink2(np.ones((h, w, 1)) * rgb(SKIRT), np.clip(np.cos(u * 2 * math.pi * 12) * 2 - 1.2, 0, 1) * ease(.88, .80, z) * .45, RED)
        c = ink2(c, tunic, WHITE)
        c = ink2(c, tunic * soft(.0060 - np.abs(.890 + (.824 - .890) * np.clip(1 - turn / 38, 0, 1) - z + .006), .0012), RED)
        cross = np.maximum(stroke(turn * .0016, z, [(0, .890, .0020), (0, .858, .0020)], .0004), stroke(turn * .0016, z, [(0, .879, .0020), (.009, .879, .0020)], .0004))
        return ink2(c, cross * (np.abs(u - .5) < .1), RED), 0 * v, .8, 0
    f.add(g, paint, (420, 110), weight=lambda v: panel_share(v, .905), caps=(False, False))


def dress(f, low):
    coat(f, *((9, 27) if low else (14, 47)))
    skirt(f, *((6, 32) if low else (9, 64)))
    hips = lambda v: {"Pelvis": 1}  # noqa: E731
    white = lambda h, w: (ink2(np.ones((h, w, 1)) * rgb(WHITE), (np.abs(np.mgrid[:h, :w][0] / h - .5) > .38) * 1.0, OUTLINE), np.zeros((h, w)), .7, 0)  # noqa: E731
    around(f, [(BELT[0] - .002, 0, .004, .0835, .0715, .0700), (BELT[0], 0, .004, .0880, .0760, .0745), (BELT[1], 0, .004, .0820, .0705, .0690), (BELT[1] + .002, 0, .004, .0760, .0650, .0640)], white, (300, 30), hips, 22 if low else 34)
    silver = lambda h, w: (np.ones((h, w, 1)) * rgb(SILVER) * (.85 + .15 * (np.mgrid[:h, :w][0] / h > .4))[..., None], np.zeros((h, w)), .45, .3)  # noqa: E731
    y, z = -.0790, sum(BELT) / 2
    for x, zz, w, t in ((-.016, z, .005, .032), (.016, z, .005, .032), (0, z + .013, .037, .005), (0, z - .013, .037, .005)):
        f.m.box((w, .009, t), (x, y, zz), silver, (24, 40), "Body", .002, weight=hips)
    collar = lambda h, w: _collar(h, w)  # noqa: E731
    around(f, [(1.244, 0, .011, .0420, .0360, .0420), (1.246, 0, .011, .0520, .0460, .0510), (1.290, 0, .010, .0470, .0430, .0470), (1.333, 0, .009, .0455, .0420, .0455), (1.335, 0, .009, .0380, .0350, .0400)],
           collar, (260, 70), lambda v: {"Chest": .6, "Neck": .4} if v[2] < 1.29 else {"Chest": .2, "Neck": .8}, 16 if low else 28)
    sleeves(f, *((9, 8) if low else (17, 14)))
    yuuki.soles(f, 14 if low else 32)
    yuuki.cuff(f, CUFF - .014, CUFF + .022, (.0095, .0045), one(body_weight), .010)
    yuuki.cuff(f, at_wrist - .026, at_wrist + .002, (.0070, .0080), one(body_weight))


def _collar(h, w):
    """The standing collar: white, red along its top and its front edges, a small red cross on each side."""
    v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
    c = np.ones((h, w, 1)) * rgb(WHITE)
    c = ink2(c, ((v > .30) * (v < .40)) * 1.0, RED)
    c = ink2(c, (np.abs(np.abs(u - .5) - .030) < .007) * (v > .30) * 1.0, RED)
    for side in (-1, 1):
        cu = (u - .5 - side * .085) * 300
        cross = np.maximum(stroke(cu, v * 60, [(0, 30, 1.6), (0, 44, 1.6)], .3), stroke(cu, v * 60, [(-6, 35, 1.5), (6, 35, 1.5)], .3))
        c = ink2(c, cross, RED)
    return ink2(c, (v < .10) * 1.0, OUTLINE), 0 * v, .7, 0


class Skinned(Sculpt):
    """Marks the skin in the free red channel of the roughness picture, where asuna.js lifts it. The hair's light stays out."""
    def _wire(self):
        r, g, b = (self.color[:, :, i] for i in range(3))
        r = np.maximum(r, 1e-3)
        within = lambda x, a, b: np.clip((x - a) / .03, 0, 1) * np.clip((b - x) / .03, 0, 1)  # noqa: E731
        self.orm[:, :, 0] = within(g / r, .60, .93) * within(b / r, .58, .90) * np.clip((r - .40) / .1, 0, 1)
        super()._wire()


EXPRESSIONS = {"blink": "Blink", "hurt": "Hurt", "smile": "Smile"}


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    low = "low" in sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else False
    f = Figure("Asuna", None, one(body_weight))
    f.m = Skinned("Asuna")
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
    hair = hairdo(f, hang(mane, 1.430), hang(locks, 1.450), low)
    dress(f, low)
    most = lambda many: dict(most=many) if low else {}  # noqa: E731
    solid = f.m.solid
    solid(body, V(-.24, -.12, .885), V(.24, .12, 1.29), .0150, body_paint, (760, 660), body_weight, lambda p: ((p[:, 2] > .97) & (arm.near(np.c_[np.abs(p[:, 0]), p[:, 1:]])[0] * (yuuki.arm_share(p)[0] > .5) < CUFF + .010)) & (p[:, 2] < np.where(np.abs(p[:, 0]) < .042, 1.258, 1.275)), **most(700))
    solid(legs, V(-.125, -.10, .13), V(.125, .13, .945), .0165, leg_paint, (420, 480), leg_weight, lambda p: (p[:, 2] > .148) & (p[:, 2] < .93), **most(700))
    solid(boot, V(-.12, -.17, -.005), V(.12, .065, .182), .0105, boot_paint, (600, 470), boot_weight, **most(520))
    low_, high_ = V(.245, -.085, .680), V(.385, .055, .872)
    for s in (-1, 1):
        a, b = (low_, high_) if s > 0 else (V(-high_[0], *low_[1:]), V(-low_[0], *high_[1:]))
        solid(hand, a, b, .0040, hand_paint, (260, 230), lambda p: xi.hand_weight(yuuki.as_xi(p)), most=360 if low else 1300, chart=hand_chart)
    f.m.unshaded.append(len(f.m.rects))
    solid(neck_loft, V(-.08, -.07, 1.225), V(.08, .08, 1.442), .0150, neck_paint, (180, 160), neck_weight, lambda p: p[:, 2] > 1.235)
    objects = f.m.build(ao=.35)
    figure = objects["Body"]
    hair.shade(figure.data)
    figure.data.transform(Matrix.Scale(GROW, 4), shape_keys=True)
    skeleton = rig("Asuna rig", [(n, p, tuple(V(*a) * GROW), tuple(V(*b) * GROW)) for n, p, a, b in joints()])
    figure.name, figure.parent = "Asuna", skeleton
    figure.modifiers.new("Armature", "ARMATURE").object = skeleton
    unknown = {g.name for g in figure.vertex_groups} - {b.name for b in skeleton.data.bones}
    assert not unknown, unknown
    assert all(v.groups for v in figure.data.vertices)
    out = root / f"docs/demos/floor-024/hero_asuna{'_low' if low else ''}.glb"
    # The faces for the game to drive, by the names it asks for; the targets keep the names asuna.js already reads.
    figure.data["expressions"] = EXPRESSIONS
    export(out, extras=True)
    count = sum(len(p.vertices) - 2 for p in figure.data.polygons)
    heights = [v.co.z for v in figure.data.vertices]
    print("ASUNA:", count, "triangles,", out.stat().st_size, "bytes,", len(skeleton.data.bones), "bones,", round(min(heights), 3), "to", round(max(heights), 3), "m;", [len(p["corners"]) for p in f.m.solids])
    assert count <= (13000 if low else 40000) and out.stat().st_size <= 2_200_000 and len(skeleton.data.bones) <= 60


if __name__ == "__main__":
    main()
