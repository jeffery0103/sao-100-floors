"""Run with blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_xi.py

汐 (Xi), an original character: keeper of the lake's lighthouse. Design: ash-white braid, ivory short coat, vermilion
cape on the left shoulder, bronze arm guard, laced boots and a longsword with a wave along its blade.
She faces -Y in Blender, which becomes +Z in the exported GLB. Bone names are those of the hero's skeleton.
"""
import math
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_floor_024_npcs import Figure, folds, rig, wrap  # noqa: E402
from floor_024_kit import cloth, export, metal, noise, plain, rgb, rings, spline, tube  # noqa: E402
from floor_024_sculpt import Loft, Path as Limb, STEP, Sculpt, ball, ease, length, ridge, rough, smax, smin  # noqa: E402
import floor_024_xi_head  # noqa: E402
from floor_024_xi_head import Face, SHADE as SKIN_SHADE, SKIN, faced, hairdo  # noqa: E402

root = Path(__file__).resolve().parents[1]
IVORY, SHADE, RED, BROWN, BOOT, BRONZE = "EFE6D3", "CDBFA6", "C2402A", "4A3528", "5B3A27", "B98748"
MIST = "8FA396"
V = lambda *a: np.array(a, float)  # noqa: E731

# Joints of the left side. The arms stand 38 degrees off the body while she is built, so the armpits stay open.
shoulder, elbow, wrist = V(.163, .004, 1.376), V(.334, .016, 1.157), V(.482, -.014, .958)
along = (wrist - elbow) / length(wrist - elbow)
knuckle, middle = wrist + along * .080, wrist + along * .116
hip, knee, ankle, ball_of_foot = V(.092, 0, .885), V(.103, -.006, .478), V(.112, .022, .083), V(.117, -.095, .028)
braid = [V(0, .074, 1.560), V(-.003, .094, 1.478), V(-.008, .120, 1.385), V(-.012, .130, 1.285), V(-.015, .118, 1.185),
         V(-.017, .117, 1.095), V(-.018, .124, 1.010)]
cape = [V(.085, .012, 1.420), V(.175, .020, 1.340), V(.205, .030, 1.215), V(.215, .035, 1.085), V(.222, .040, .955)]


def joints():
    out = [("Root", None, (0, 0, 0), (0, 0, .12)), ("Pelvis", "Root", (0, 0, .925), (0, 0, 1.0)), ("Spine", "Pelvis", (0, 0, 1.0), (0, 0, 1.16)),
           ("Chest", "Spine", (0, 0, 1.16), (0, 0, 1.40)), ("Neck", "Chest", (0, .010, 1.415), (0, .002, 1.49)),
           ("Head", "Neck", (0, .002, 1.495), (0, .002, 1.68))]
    for s, tag in ((1, "L"), (-1, "R")):
        def bone(name, parent, a, b, s=s, tag=tag):
            out.append((name + tag, parent if parent in ("Chest", "Pelvis") else parent + tag, tuple(a * [s, 1, 1]), tuple(b * [s, 1, 1])))
        bone("Clavicle", "Chest", V(.030, .004, 1.392), shoulder)
        bone("Arm", "Clavicle", shoulder, elbow)
        bone("Forearm", "Arm", elbow, wrist)
        bone("Hand", "Forearm", wrist, knuckle)
        bone("Fingers", "Hand", knuckle, middle)
        bone("Tips", "Fingers", middle, middle + along * .05)
        bone("Thumb", "Hand", wrist + along * .022 + V(0, -.024, 0), wrist + along * .07 + V(-.01, -.05, 0))
        bone("Thigh", "Pelvis", hip, knee)
        bone("Calf", "Thigh", knee, ankle)
        bone("Foot", "Calf", ankle, ball_of_foot)
        bone("Toe", "Foot", ball_of_foot, ball_of_foot + V(0, -.07, 0))
        for name, x, y in (("Front1", .075, -.10), ("Side1", .150, 0), ("Back1", .075, .11)):
            bone(name, "Pelvis", V(x, y, .985), V(x, y, .80))
    for name, parent, points in (("Braid", "Head", braid), ("Cape", "Chest", cape)):
        for i, (a, b) in enumerate(zip(points, points[1:])):
            out.append((f"{name}{i + 1}", f"{name}{i}" if i else parent, tuple(a), tuple(b)))
    return out


# ---------- hair outline ----------
# Measured against faces/xi (front and side, hair top to chin), the crown stood too broad and too flat. The shell is
# drawn in sideways above the brow, more on the top, so the dome rounds off as on the sheet.
# The layers lie on the shell and follow it.
_shell = floor_024_xi_head.Hair.shell


def _rounder(self, tag, *a, **kw):
    g = _shell(self, tag, *a, **kw)
    amount, low = CROWN[tag]
    g[..., 0] = self.centre[0] + (g[..., 0] - self.centre[0]) * (1 - amount * ease(low, CROWN_HIGH, g[..., 2]))
    return g


# Side to side only: from the side the sheet's crown is as long as the model's. Her right (R) rises wider on the sheet's left.
CROWN, CROWN_HIGH = {"R": (.30, 1.645), "L": (.25, 1.67)}, 1.735
floor_024_xi_head.Hair.shell = _rounder
_lock = floor_024_xi_head.Hair.lock


def _tucked(self, path, *a, **kw):
    # Her right temple lock (the one that reaches the jaw, left in the picture) ends closer to the cheek on the sheet.
    if path[-1][1] > 500 and path[-1][0] < 0:
        path = [(x * float(np.interp(v, [440, 525], [1, .88])), v, *rest) for x, v, *rest in path]
    return _lock(self, path, *a, **kw)


floor_024_xi_head.Hair.lock = _tucked


# ---------- fields ----------

def mix(*parts):
    """Blend colours: base, then (mask, colour) pairs."""
    out = np.array(parts[0])
    for mask, code in parts[1:]:
        k = np.clip(mask, 0, 1)[:, None]
        out = out * (1 - k) + (rgb(code) if isinstance(code, str) else code) * k
    return out


def line(d, width):
    return 1 - ease(width * .4, width, np.abs(d))


def tone(code, p, amount=.05, scale=40, seed=1):
    return rgb(code) * (1 + amount * rough(p, scale, seed))[:, None]


trunk = Loft([(.955, 0, .006, .146, .108, .116), (1.000, 0, .004, .130, .098, .100), (1.060, 0, .003, .121, .091, .088),
              (1.130, 0, .002, .130, .098, .092), (1.210, 0, .001, .145, .109, .100), (1.285, 0, .002, .156, .112, .106),
              (1.345, 0, .004, .160, .100, .104), (1.385, 0, .007, .132, .078, .086), (1.415, 0, .009, .090, .060, .066),
              (1.445, 0, .010, .062, .050, .052), (1.470, 0, .010, .054, .046, .046)], 2.15)
slope = Limb([(.030, .012, 1.418, .042, .038), (.095, .010, 1.398, .046, .043), (.150, .007, 1.382, .049, .049)], (0, 1, 0), 8)
arm = Limb([(*(shoulder + V(-.016, 0, .006)), .051, .050), (*(shoulder * .8 + elbow * .2), .0520, .0500), (*(shoulder * .45 + elbow * .55), .0455, .0440),
            (*elbow, .0415, .0420), (*(elbow * .72 + wrist * .28), .0430, .0430), (*(elbow * .3 + wrist * .7), .0370, .0360),
            (*(elbow * .03 + wrist * .97), .0330, .0310)], (0, 1, 0), 30)
at_elbow, at_wrist = length(elbow - shoulder) + .016, arm.long


def torso(p):
    d = trunk(p)
    for x in (-.060, .060):
        d = smin(d, ball(p, V(x, -.066, 1.258), V(.064, .060, .064)), .045)
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    d = smin(d, slope(q), .035)
    # The back: shoulder blades and the hollow of the spine.
    d = smin(d, ball(q, V(.070, .075, 1.300), V(.055, .035, .070)), .05)
    return d + .006 * np.exp(-(q[:, 0] / .018) ** 2) * ease(0, .05, p[:, 1]) * ease(1.02, 1.10, p[:, 2])


def coat(p):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    body = torso(p)
    t, a, b, over, r = arm.near(q)
    size = np.sqrt(a * a + b * b + over * over)
    rho = np.sqrt((a / r[:, 0]) ** 2 + (b / r[:, 1]) ** 2 + (over / r.min(1)) ** 2)
    sleeve = size * (1 - 1 / np.maximum(rho, 1e-6))
    spin = np.arctan2(b, a)
    n = rough(p, 26, 3)
    # Sleeve: crushed inside the elbow, drawn down from the shoulder, gathered above the cuff.
    inner = .35 + .65 * ease(-.4, .7, np.cos(spin + .3))
    bend = np.exp(-((t - at_elbow) / .050) ** 2)
    sleeve -= .0085 * bend * inner * ridge(t * 190 + 1.5 * np.sin(spin) + 2.2 * n)
    sleeve -= .0042 * np.exp(-((t - .13) / .08) ** 2) * ridge(2 * spin + t * 34 + 2.5 * n)
    sleeve -= .0050 * np.exp(-((t - at_wrist + .075) / .035) ** 2) * ridge(t * 150 - 1.2 * np.sin(spin + 1) + 2 * n)
    cuff = ease(at_wrist - .052, at_wrist - .047, t)
    sleeve -= .0055 * cuff * (1 - .5 * ease(at_wrist - .008, at_wrist, t))
    # Body: gathers over the belt, pulls from the armpit to the bust and across the back.
    x, y, z = p.T
    round_ = np.arctan2(x, -y)
    body -= .0065 * np.exp(-((z - 1.035) / .040) ** 2) * ridge(round_ * 9 + 3.2 * n + z * 25)
    pull = np.exp(-((q[:, 0] - .125) / .040) ** 2 - ((z - 1.265) / .060) ** 2)
    body -= .0050 * pull * ridge((z - .75 * q[:, 0]) * 160 + 1.8 * n)
    body -= .0035 * ease(0, .04, y) * np.exp(-((z - 1.17) / .09) ** 2) * ridge((z + .5 * q[:, 0]) * 85 + 2.6 * n)
    front = ease(-.02, -.06, y)
    # The right front lies over the left one, with a soft edge.
    body -= .0042 * front * ease(.034, .030, x) * ease(1.45, 1.41, z)
    return smin(body, sleeve, .022)


def coat_paint(p, n):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    t = arm.near(q)[0]
    seat = torso(p) - arm(q)
    fine = rough(p, 420, 5)
    c = tone(IVORY, p, .035, 18) * (1 + .012 * fine)[:, None]
    front = p[:, 1] < -.02
    cuffs = ease(at_wrist - .050, at_wrist - .048, t) * (seat > 0)
    c = mix(c, (cuffs, rgb(SHADE)), (.55 * line(t - at_wrist + .012, .0035) * (seat > 0), RED))
    seams = np.maximum(line(seat + .006, .0030), line(p[:, 0] - .0335, .0026) * front * (p[:, 2] < 1.44))
    seams = np.maximum(seams, .8 * line(q[:, 0] - .078 - .25 * np.maximum(p[:, 2] - 1.28, 0), .0022) * (seat < -.02) * (p[:, 2] < 1.35))
    seams = np.maximum(seams, .8 * line(p[:, 2] - 1.352 + .05 * q[:, 0], .0022) * (seat < -.01) * ~front)
    c = mix(c, (.50 * seams, "9A8768"), (.55 * line(p[:, 0] - .0235, .0030) * front * (p[:, 2] < 1.44), RED))
    return c, .16 * fine - 2.2 * seams, .86, 0


leg = Limb([(.070, .006, .950, .060, .080), (.089, .005, .880, .079, .092), (.097, .002, .780, .077, .085), (.101, -.001, .640, .063, .069),
            (.103, -.006, .520, .0530, .0560), (.103, -.005, .470, .0500, .0530), (.105, .004, .400, .0500, .0555), (.108, .012, .300, .0440, .0480)], (1, 0, 0), 30)
seat_loft = Loft([(.850, 0, .010, .085, .070, .090), (.890, 0, .010, .150, .094, .118), (.940, 0, .008, .142, .102, .120), (1.005, 0, .004, .122, .090, .094)], 2.3)


def trousers(p):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    x, y, z = q.T
    t, a, b, over, r = leg.near(q)
    size = np.sqrt(a * a + b * b + over * over)
    rho = np.sqrt((a / r[:, 0]) ** 2 + (b / r[:, 1]) ** 2 + (over / r.min(1)) ** 2)
    d = size * (1 - 1 / np.maximum(rho, 1e-6))
    n = rough(p, 22, 9)
    spin = np.arctan2(x - .102, -(y - .0))
    # The knee cap, slack behind the knee and cloth that rests on the boot.
    d = smin(d, ball(q, V(.103, -.040, .492), V(.034, .026, .046)), .03)
    d -= .0075 * np.exp(-((z - .480) / .055) ** 2) * (.35 + .65 * ease(-.02, .05, y)) * ridge(z * 135 + 1.4 * np.sin(spin) + 2.2 * n)
    d -= .0045 * np.exp(-((z - .655) / .11) ** 2) * ridge(z * 46 + 2.2 * spin + 2.4 * n)
    d -= .0070 * np.exp(-((z - .405) / .030) ** 2) * ridge(z * 150 - 1.5 * np.sin(spin + 1) + 2 * n)
    body = smin(d, seat_loft(q), .030)
    body = smin(body, ball(q, V(.068, .078, .900), V(.072, .052, .066)), .04)
    # Pulls from the crotch over the thighs.
    fan = np.arctan2(z - .835, np.maximum(x, 0) + .02)
    body -= .0048 * np.exp(-((x - .060) / .055) ** 2 - ((z - .860) / .050) ** 2) * ridge(fan * 7 + 2 * n)
    return body


def trouser_paint(p, n):
    q = np.abs(p[:, 0])
    fine = rough(p, 400, 6)
    side = line((p[:, 1] - .004) * 1.0, .0030) * (q > .10)
    c = tone(BROWN, p, .07, 16) * (1 + .05 * fine)[:, None]
    c = mix(c, (.5 * side, "2A1C14"), (.20 * np.exp(-((p[:, 2] - .49) / .05) ** 2) * (p[:, 1] < -.02), "7A5C45"))
    return c, .22 * fine - 2 * side, .88, 0


shaft = Loft([(.030, .112, .022, .036, .038, .040), (.080, .112, .021, .0345, .040, .039), (.125, .111, .018, .0360, .0420, .0410), (.200, .109, .015, .0455, .0475, .0540),
              (.290, .107, .010, .0525, .0530, .0600), (.365, .105, .005, .0555, .0575, .0605), (.400, .104, .003, .0570, .0590, .0610)], 2.05)


def boot(p):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    x, y, z = q.T
    foot = Limb([(.112, .052, .036, .0330, .034), (.112, .015, .052, .0350, .050), (.114, -.035, .046, .0400, .042), (.117, -.085, .034, .0450, .031),
                 (.119, -.130, .027, .0400, .024), (.119, -.158, .024, .0290, .019)], (1, 0, 0), 16)
    n = rough(p, 34, 12)
    up = shaft(q) - .0050 * np.exp(-((z - .120) / .032) ** 2) * ridge(z * 190 + 1.3 * np.sin(np.arctan2(x - .112, -y)) + 1.8 * n)
    d = smin(up, foot(q), .034)
    # Sole and heel stand a little wider than the leather.
    flat = np.where(y > .012, .030, .015)
    tread = smax(foot(q * [1, 1, .55] + V(0, 0, .016)) - .0035, np.maximum(-z, z - flat), .003)
    tread = np.where((y > -.030) & (y < .012), np.maximum(tread, .008 - z), tread)
    d = np.minimum(smax(d, .010 - z, .004), tread)
    rim = np.abs(z - .383) - .013
    return np.minimum(d, smax(shaft(q) - .0055, rim, .006))


def boot_paint(p, n):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    x, y, z = q.T
    fine = rough(p, 300, 8)
    c = tone(BOOT, p, .16, 22) * (1 + .06 * fine)[:, None]
    sole = z < np.where(y > .012, .030, .0155)
    tongue = ease(.0175, .0155, np.abs(x - .112 + .02 * np.maximum(z - .1, 0))) * (y < .012) * (z > .075) * (z < .368)
    edge = line(np.abs(x - .112 + .02 * np.maximum(z - .1, 0)) - .0165, .0026) * (y < .012) * (z > .075) * (z < .368)
    c = mix(c, (.45 * tongue, "33211A"), (.75 * edge, "24160F"), (z > .369, rgb("6E4A31")), (.6 * line(z - .3695, .003), "24160F"),
            (sole, rgb("231914")), (.5 * line(y + .062 + .2 * np.abs(x - .115), .003) * (z > .02), "2B1A12"),
            (.35 * ease(-.10, -.15, y) * ~sole, "7C5638"),
            (.9 * np.exp(-(((np.abs(x - .112 + .02 * np.maximum(z - .1, 0)) - .0205) ** 2 + ((z - .098 + .01814) % .03629 - .01814) ** 2) / .0030 ** 2) ** 2) * (y < .012) * (z > .085) * (z < .36), BRONZE))
    return c, .5 * fine - 3 * edge, np.where(sole, .9, .52 + .1 * fine), 0


def hand(p):
    """Palm towards the body, four fingers in an easy curl, the thumb in front."""
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]] - wrist
    fwd = V(0, -1, 0)
    inner = -np.cross(along, fwd)
    if inner[0] > 0:
        inner = -inner
    c = np.stack([q @ along, q @ fwd, q @ inner], 1)
    d = Limb([(-.035, 0, 0, .0225, .0195), (0, 0, 0, .0215, .0165), (.030, .001, 0, .0290, .0160), (.062, .001, .001, .0335, .0140), (.078, .001, .002, .0310, .0110)], (0, 1, 0), 12)(c)
    for b, size, reach in ((.0245, .0080, .074), (.0080, .0084, .083), (-.0085, .0081, .077), (-.0240, .0071, .060)):
        f = Limb([(.066, b * .95, .001, size * 1.12, size * 1.10), (.080 + reach * .10, b * 1.04, .002, size * 1.0, size * .98), (.080 + reach * .42, b * 1.13, .0055, size * .95, size * .90),
                  (.080 + reach * .72, b * 1.17, .0150, size * .90, size * .84), (.080 + reach * .93, b * 1.17, .0265, size * .74, size * .66)], (0, 1, 0), 14)(c)
        d = smin(d, f, .0035)
    thumb = Limb([(.014, .016, .003, .0135, .0135), (.034, .032, .010, .0115, .0115), (.056, .042, .018, .0095, .0090), (.076, .046, .024, .0072, .0066)], (0, 1, 0), 12)(c)
    return smin(d, thumb, .009)


def hand_chart(corner):
    """Back of the hand on the left half of the picture, palm on the right."""
    q = np.c_[np.abs(corner[:, 0]), corner[:, 1:]] - wrist
    inner = np.cross(along, V(0, -1, 0))
    n = np.cross(q[1] - q[0], q[2] - q[0]) @ inner * np.sign(corner[0, 0])
    return np.c_[np.clip(-q[:, 1], -.07, .07) + (.08 if n > 0 else -.08), q @ along]


def skin_paint(p, n):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]] - wrist
    a = q @ along
    c = tone(SKIN, p, 0, 60)
    tips = ease(.125, .150, a)
    joints_ = np.exp(-((a - .112) / .006) ** 2) + np.exp(-((a - .084) / .008) ** 2)
    back = ease(.1, .6, n[:, 0] * np.sign(p[:, 0]) * .82 + n[:, 2] * .57)
    nail = back * (np.abs(a - .146) < .007)
    c = mix(c, (.28 * tips, "E2917C"), (.16 * joints_, "D98B75"), (.35 * nail, "F3C4B4"))
    return c, 0 * a - .5 * joints_ * back, .55, 0


neck_loft = Loft([(1.385, 0, .012, .085, .050, .060), (1.425, 0, .012, .055, .043, .050), (1.450, 0, .011, .0440, .0405, .0480), (1.500, 0, .008, .0420, .0410, .0480),
                  (1.560, 0, .010, .0430, .0420, .0500)], 2.0)


def neck(p):
    # Slim from the front, as on the sheet; inside the collar it widens again.
    q = np.c_[np.abs(p[:, 0]) / (1 - .22 * ease(1.425, 1.470, p[:, 2])), p[:, 1:]]
    cord = Limb([(.008, -.034, 1.405, .008, .008), (.024, -.020, 1.460, .010, .009), (.044, .020, 1.540, .012, .011)], (1, 0, 0), 8)(q)
    d = smin(neck_loft(p), cord, .018)
    return d + .004 * np.exp(-((p[:, 2] - 1.408) / .012) ** 2 - (p[:, 0] / .012) ** 2) * (p[:, 1] < 0)


def neck_paint(p, n):
    # The shadow that the chin throws, with a crisp edge as on the sheet.
    under = ease(-.0012, .0012, p[:, 2] - 1.484 - 8 * p[:, 0] ** 2 - .8 * (p[:, 1] + .033))
    return mix(tone(SKIN, p, 0, 50), (under, SKIN_SHADE)), np.zeros(len(p)), .86, 0


guard_path = Limb([(*(elbow * .80 + wrist * .20), .0500, .0490), (*(elbow * .5 + wrist * .5), .0465, .0445), (*(elbow * .16 + wrist * .84), .0410, .0385)], (0, 1, 0), 16)


def bracer(f):
    """Four bronze plates on the left fore-arm that overlap towards the hand, open on the inside, where straps hold them."""
    step = guard_path.long / 4
    t = np.ravel([(k * step, k * step + .004, (k + .55) * step, (k + 1) * step - .0015) for k in range(4)])
    side, up, p, r = (np.stack([np.interp(t, guard_path.t, v[:, k]) for k in range(v.shape[1])], 1) for v in (guard_path.side, guard_path.up, guard_path.p, guard_path.r))
    outside = math.atan2(*((V(.05, -.015, .04) @ v) for v in (up[8], side[8])))
    spin = np.linspace(-2.15, 2.15, 21)
    a = outside + spin
    flare = .0062 + .0046 * (1 - (t % step) / step) + .0030 * np.exp(-(t / .012) ** 2)
    size = 1 / np.sqrt((np.cos(a) / r[:, :1]) ** 2 + (np.sin(a) / r[:, 1:2]) ** 2) + flare[:, None] + .0035 * np.exp(-(spin / .16) ** 2)
    g = p[:, None] + side[:, None] * (np.cos(a) * size)[..., None] + up[:, None] * (np.sin(a) * size)[..., None]

    def paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        at, turn = v * guard_path.long, (u - .5) * 4.3
        lip, n = line(at % step - .004, .0035), noise(h, w, 9, 5, 3)
        tide = line(np.abs(turn) * .045 - .022 - .0045 * np.sin(at / step * 2 * math.pi), .0028)
        rivet = np.exp(-((np.abs(turn) - 1.95) / .06) ** 4 - ((at % step - step * .5) / .0035) ** 4)
        c = rgb(BRONZE) * (.84 + .30 * n)[..., None]
        for k, code in ((.40 * ease(.45, .8, n), "7A5229"), (.7 * lip, "E2BC7C"), (.65 * tide, "5C3B1C"), (.8 * rivet, "E2BC7C")):
            c = c * (1 - k[..., None]) + rgb(code) * k[..., None]
        return c, -2.5 * tide + 1.2 * lip + 2 * rivet, .34 + .22 * n, .55
    on = lambda v: {"ForearmL": 1}  # noqa: E731
    f.add(g, paint, (300, 260), closed=False, thick=-.0028, facing=(1, 0, 0), weight=on)
    for k in (2, 6, 10, 14):
        back = outside + np.linspace(2.0, 2 * math.pi - 2.0, 7)
        far = 1 / np.sqrt((np.cos(back) / r[k, 0]) ** 2 + (np.sin(back) / r[k, 1]) ** 2) + .0050
        f.add(tied(p[k] + side[k] * (np.cos(back) * far)[:, None] + up[k] * (np.sin(back) * far)[:, None], .0062, .0024, 7, 4), leather_(BOOT), (90, 20), weight=on)


# ---------- weights ----------

def arm_share(p):
    """Share of the arm at a spot of the coat, and its place along the arm."""
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]]
    share = ease(-.030, .034, torso(p) - arm(q))
    # The top of the shoulder goes along more than the armpit.
    return share, arm.near(q)[0]


def up_the_back(z):
    low, mid = ease(.96, 1.03, z), ease(1.10, 1.22, z)
    return {"Pelvis": 1 - low, "Spine": low * (1 - mid), "Chest": low * mid}


def sides(p, names, values):
    left = p[:, 0] > 0
    return {name + tag: value * (left if tag == "L" else ~left) for name, value in zip(names, values) for tag in "LR"}


def coat_weight(p):
    share, t = arm_share(p)
    low, end = ease(at_elbow - .040, at_elbow + .040, t), ease(at_wrist - .014, at_wrist + .020, t)
    out = {k: v * (1 - share) for k, v in up_the_back(p[:, 2]).items()}
    out |= sides(p, ("Arm", "Forearm", "Hand"), (share * (1 - low), share * low * (1 - end), share * low * end))
    collar = (1 - share) * ease(.06, .15, np.abs(p[:, 0])) * ease(1.25, 1.36, p[:, 2]) * .45
    out["Chest"] = out["Chest"] - collar
    return out | sides(p, ("Clavicle",), (collar,))


def leg_weight(p):
    z = p[:, 2]
    top, low = ease(.800, .945, z - .25 * np.maximum(p[:, 1], 0)), 1 - ease(.435, .525, z)
    middle = ease(-.030, .030, p[:, 0])
    thigh = (1 - top) * (1 - low)
    return {"Pelvis": top, "ThighL": thigh * middle, "ThighR": thigh * (1 - middle), "CalfL": (1 - top) * low * middle, "CalfR": (1 - top) * low * (1 - middle)}


def boot_weight(p):
    up, tip = ease(.070, .135, p[:, 2]), ease(-.070, -.115, p[:, 1])
    return sides(p, ("Calf", "Foot", "Toe"), (up, (1 - up) * (1 - tip), (1 - up) * tip))


def hand_weight(p):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]] - wrist
    a, f = q @ along, -q[:, 1]
    thumb = ease(.018, .030, f - .22 * np.maximum(a - .03, 0)) * ease(.016, .034, a) * (1 - ease(.070, .078, a) * (f < .036))
    bend, tip = ease(.070, .092, a) * (1 - thumb), ease(.106, .122, a)
    arm_ = 1 - ease(-.016, .012, a)
    return sides(p, ("Forearm", "Thumb", "Hand", "Fingers", "Tips"),
                 (arm_, (1 - arm_) * thumb, (1 - arm_) * (1 - thumb) * (1 - bend), bend * (1 - tip), bend * tip))


def neck_weight(p):
    up, top = ease(1.395, 1.440, p[:, 2]), ease(1.480, 1.525, p[:, 2])
    return {"Chest": 1 - up, "Neck": up * (1 - top), "Head": up * top}


def one(f):
    """A weight of one spot for the grids of the kit."""
    return lambda v: {k: float(w[0]) for k, w in f(np.asarray(v, float)[None]).items()}


def chain(name, points, parent, start=.5):
    """Along a chain of bones, each vertex between its two nearest."""
    p = np.array(points)
    run = np.r_[0, np.cumsum(length(np.diff(p, axis=0)))]

    def at(t):
        n = len(run) - 1
        k = float(np.interp(t * run[-1], run, np.arange(n + 1))) - start
        i = int(np.clip(math.floor(k), -1, n - 1))
        f = float(np.clip(k - i, 0, 1))
        bone = lambda j: parent if j < 0 else f"{name}{min(j, n - 1) + 1}"  # noqa: E731
        return {bone(i): 1 - f, bone(i + 1): f} if bone(i) != bone(i + 1) else {bone(i): 1}
    return at


# ---------- the figure ----------

def tied(path, width, depth, rows, cols=8, tip=0.0):
    """A flat tube with rounded ends along (x, y, z) points; its broad side faces away from the body axis."""
    t = np.linspace(0, 1, len(path))
    p = spline(np.c_[t, np.asarray(path, float)], rows)
    s = np.linspace(0, 1, rows)
    k = np.sqrt(np.clip(1 - (2 * np.abs(s - .5)) ** 8, .05, 1)) * (1 - tip * s ** 2)
    d = np.gradient(p, axis=0)
    d /= length(d)[:, None]
    out = p * [1, 1, 0] + [0, 1e-4, 0]
    out -= d * np.einsum("ni,ni->n", out, d)[:, None]
    out /= length(out)[:, None]
    side = np.cross(d, out)
    a = 2 * math.pi * np.arange(cols) / cols
    return p[:, None] + side[:, None] * (np.cos(a) * width * k[:, None])[..., None] + out[:, None] * (np.sin(a) * depth * k[:, None])[..., None]


def dress(f):
    body = one(coat_weight)

    def front(x, z):
        """The coat's surface in front, at x and z."""
        y = np.linspace(-.20, 0, 400)
        d = coat(np.c_[np.full(400, x), y, np.full(400, z)])
        return y[np.argmax(d < 0)]

    # Skirt of the coat: two fronts and the back, open below the belt.
    skirt = wrap([(1.004, 0, .004, .131, .101, .103, 176), (.975, 0, .005, .151, .116, .124, 175), (.925, 0, .007, .172, .128, .144, 173),
                  (.865, 0, .009, .187, .136, .158, 170), (.800, 0, .011, .199, .142, .168, 166)], 8, 46, 2.2)
    flare = np.linspace(0, 1, 8)[:, None] ** 1.2
    across = np.linspace(-1, 1, 46)[None]
    away = skirt * [1, 1, 0]
    away /= length(away)[..., None]
    skirt += away * (flare * (.0075 * np.cos(across * 19) + .0045 * np.cos(across * 34 + 1)))[..., None]
    skirt[:, :, 2] += flare * .012 * np.cos(across * math.pi)

    def skirt_weight(v):
        x, y, z = v
        hang = float(ease(.985, .900, z))
        ahead, behind = float(ease(.02, .09, -y)), float(ease(.02, .10, y))
        left = float(ease(-.02, .02, x))
        out = {"Pelvis": 1 - hang}
        for tag, k in (("L", left), ("R", 1 - left)):
            out |= {"Front1" + tag: hang * ahead * k, "Back1" + tag: hang * behind * k, "Side1" + tag: hang * (1 - ahead - behind) * k}
        return out

    def skirt_paint(h, w):
        c, bump, r, m = cloth(IVORY, .05)(h, w)
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        for d, width, code, much in ((v - .075, .016, RED, .8), (v - .035, .012, SHADE, .6), (np.minimum(u, 1 - u) - .012, .006, RED, .8), (np.abs(u - .5) - .0, .003, "9A8768", .6)):
            k = (much * (1 - ease(width * .5, width, np.abs(d))))[..., None]
            c = c * (1 - k) + rgb(code) * k
        return c, bump, r, m
    f.add(skirt[::-1], skirt_paint, (560, 130), closed=False, thick=.0045, facing=(0, 1, 0), weight=skirt_weight)

    # Belt with a bronze buckle and a hanging end.
    belt = rings([(1.026, 0, .004, .130, .100, .099), (1.021, 0, .004, .1335, .1035, .1025), (.989, 0, .004, .1375, .1065, .1065), (.984, 0, .004, .134, .103, .103)], 6, 48, 2.15)
    hide = leather_(BOOT)
    f.add(belt, hide, (420, 40), weight=lambda v: {"Pelvis": .55, "Spine": .45})
    hold = lambda v: {"Pelvis": .55, "Spine": .45}  # noqa: E731
    a = np.linspace(0, 2 * math.pi, 15)
    buckle = np.c_[a, .012 + .0215 * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .6, np.full(15, -.1085), 1.006 + .0235 * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .6, np.full((15, 2), .0036)]
    f.add(tube(buckle, 18, 6, (0, 1, 0)), metal(BRONZE, "7A5229", .2), (120, 18), weight=hold)
    f.add(tied([(.040, -.107, 1.003), (.062, -.108, .990), (.072, -.112, .950), (.076, -.118, .905)], .0135, .0026, 9, 8), hide, (36, 110), weight=lambda v: {"Pelvis": 1 - float(ease(.97, .92, v[2])) * .8, "Front1L": float(ease(.97, .92, v[2])) * .8})

    # Standing collar, folded over, with the grey-green scarf inside.
    collar = wrap([(1.492, 0, .016, .078, .066, .066, 141), (1.487, 0, .016, .081, .069, .069, 142), (1.462, 0, .014, .077, .064, .065, 148), (1.435, 0, .012, .076, .058, .065, 156),
                   (1.392, 0, .011, .087, .060, .068, 158)], 8, 34, 2.0)
    f.add(collar[::-1], cloth(SHADE, .06, .88), (380, 80), closed=False, thick=.0050, facing=(0, 1, 0), weight=body)
    scarf = rings([(1.468, 0, .009, .0500, .0475, .0510), (1.455, 0, .009, .0560, .0540, .0550), (1.432, 0, .009, .0610, .0580, .0570), (1.385, 0, .012, .0610, .0560, .0560)], 7, 32)
    f.add(folds(scarf, 5, np.linspace(.02, .06, 7), .8, 4), cloth(MIST, .10), (280, 70), weight=one(neck_weight))

    # Turned-back cuffs. The sleeve ends inside them.
    for s in (-1, 1):
        t = at_wrist + np.array([-.030, -.056, -.054, -.036, -.016, .006, .010, .004, -.016])
        out = np.array([-.0010, .0020, .0062, .0068, .0066, .0070, .0045, -.0040, -.0085])
        a = 2 * math.pi * np.arange(18) / 18
        side, up, mid, r = (np.stack([np.interp(t, arm.t, v[:, k]) for k in range(v.shape[1])], 1) for v in (arm.side, arm.up, arm.p, arm.r))
        size = 1 / np.sqrt((np.cos(a) / r[:, :1]) ** 2 + (np.sin(a) / r[:, 1:2]) ** 2) + out[:, None]
        g = (mid[:, None] + side[:, None] * (np.cos(a) * size)[..., None] + up[:, None] * (np.sin(a) * size)[..., None]) * [s, 1, 1]
        f.add(faced(g, (mid * [s, 1, 1])[:, None], True), cuff_paint, (260, 90), caps=(False, False), weight=body)

    # Four bronze toggles on loops along the right-over-left front.
    for z in (1.345, 1.268, 1.185, 1.105):
        y = front(.010, z)
        f.add(tied([(-.016, front(-.016, z) - .004, z + .002), (.004, y - .0075, z), (.026, front(.026, z) - .005, z - .002)], .0048, .0046, 7, 8), metal(BRONZE, "7A5229", .15), (40, 30), weight=body)
        f.add(tied([(.018, front(.018, z) - .0025, z - .004), (.046, front(.046, z) - .0018, z - .001)], .0034, .0020, 4, 6), cloth(RED), (30, 12), weight=body)


def cuff_paint(h, w):
    c, bump, r, m = cloth(SHADE, .06)(h, w)
    v = np.linspace(0, 1, h)[:, None]
    for at, width, code, much in ((.56, .020, RED, .75), (.27, .014, "9A8768", .6)):
        k = (much * ease(width, width * .5, np.abs(v - at)) * np.ones((1, w)))[..., None]
        c = c * (1 - k) + rgb(code) * k
    return c, bump, r, m


def leather_(color):
    def paint(h, w):
        n, fine = noise(h, w, 8, 3), noise(h, w, w / 5, h / 5, 2)
        c = rgb(color) * (.82 + .34 * n)[..., None]
        rim = np.minimum(np.arange(h), h - 1 - np.arange(h))[:, None] * np.ones((1, w))
        c = c * np.where(np.abs(rim - h * .16) < 1.2, .62, 1)[..., None]
        return c, fine * .9, .50 + .2 * n, 0
    return paint


def mantle(f):
    """A cape on the left shoulder. It is cut for a hanging arm, which the built pose sticks out of."""
    rows, cols = 16, 32
    levels = spline([(0, 1.438, .030, .012, .072, .060, .060, -62, 92), (.08, 1.424, .045, .010, .152, .068, .074, -60, 92), (.20, 1.385, .052, .008, .192, .110, .098, -56, 90),
                     (.36, 1.310, .058, .006, .219, .146, .122, -48, 88), (.60, 1.180, .062, .008, .238, .156, .140, -36, 86), (.82, 1.055, .064, .010, .262, .160, .158, -26, 85), (1, .945, .066, .012, .266, .146, .172, -18, 84)], rows)
    g = np.zeros((rows, cols, 3))
    for i, (z, cx, cy, w, front, back, a0, a1) in enumerate(levels):
        # 0 degrees is straight out to her left, minus is in front.
        a = np.radians(np.linspace(a0 - 24, a1, cols))
        ca, sa = np.cos(a), np.sin(a)
        k = i / (rows - 1)
        fold = k ** .9 * (.0110 * np.cos(a * 8.5 + .6 + .9 * np.sin(a * 2)) + .0055 * np.cos(a * 15 + 2 * k)) + .0025 * np.sin(3 * a + 9 * k)
        g[i, :, 0] = cx + np.sign(ca) * np.abs(ca) ** .86 * (w + fold)
        g[i, :, 1] = cy + np.where(sa < 0, front, back) * np.sign(sa) * np.abs(sa) ** .86 + fold * sa
        # Room for the forearm, which hangs a little in front.
        room = .032 * np.exp(-((a + .55) / .42) ** 2) * float(ease(.45, .80, k))
        g[i, :, 0] += room * ca
        g[i, :, 1] += room * sa
        g[i, :, 2] = z - .030 * k * np.abs(np.sin(a)) ** 2 + .010 * k * np.cos(a * 4)
    # Over the shoulder it lies on the coat.
    top = g[:5].reshape(-1, 3)
    for _ in range(6):
        near = coat(top)[:, None]
        away = np.stack([coat(top + d) - coat(top - d) for d in np.eye(3) * STEP], 1) / (2 * STEP)
        top = top + np.clip(.009 - near, 0, .02) * away
    g[:5] = top.reshape(5, cols, 3)
    at = chain("Cape", cape, "Chest", .55)

    def weight(v):
        t = float(np.clip((1.425 - v[2]) / .47, 0, 1))
        out = at(t)
        arm_ = .22 * float(ease(.10, .19, v[0]) * ease(.02, .16, t) * (1 - ease(.35, .75, t)))
        out = {k: w * (1 - arm_) for k, w in out.items()}
        return out | {"ArmL": arm_}

    def paint(h, w):
        c, bump, r, m = cloth(RED, .12, .88)(h, w)
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        # A tide line along the hem, and a darker lining edge.
        tide_ = np.abs(v - .060 - .010 * np.sin(u * 2 * math.pi * 7)) < .0075
        c[tide_] = rgb("E3B873")
        c[np.minimum(np.minimum(u, 1 - u) * 1.3, v) < .009] = rgb("8A2A1D")
        return c, bump + 1.5 * tide_, r, m
    # The arm is raised while the shadows are baked, so the cape takes none.
    f.m.unshaded.append(len(f.m.rects))
    f.add(g[::-1], paint, (540, 420), closed=False, thick=-.0042, facing=(1, 0, 0), weight=weight)
    # The clasp on the right of the breastbone and the cord that carries the cape round the neck.
    brass = metal(BRONZE, "7A5229", .15)
    x, y, z = g[1, 0]
    pin = one(lambda p: {"Chest": np.ones(len(p))})
    f.ball((x - .004, y - .006, z - .012), (.0175, .0065, .0175), brass, (48, 40), pin, rows=8, cols=14)
    f.ball((x - .004, y - .012, z - .012), (.0075, .0045, .0075), plain("6E8F84", .25), (24, 20), pin, rows=6, cols=10)
    roll = np.array([g[0, j] for j in range(0, cols, 2)])
    f.add(tied(roll + [0, 0, .002], .0085, .0075, 18, 6), cloth(RED, .10), (220, 30), weight=pin)


def laces(f):
    for s in (-1, 1):
        def surface(x, z):
            y = np.linspace(-.20, .02, 500)
            d = boot(np.c_[np.full(500, .112 + x), y, np.full(500, z)])
            return V(s * (.112 + x), y[np.argmax(d < 0)] - .0016, z)
        w = one(boot_weight)
        levels = np.linspace(.098, .352, 8)
        for i, z in enumerate(levels):
            lean = -.02 * max(z - .1, 0)
            up = levels[i + 1] if i < 7 else z + .008
            for k in (-1, 1):
                f.add(tied([surface(k * .017 + lean, z), surface(lean, (z + up) / 2), surface(-k * .017 + lean, up)], .0026, .0020, 3, 4), plain("D9C7A4", .8), (16, 26), weight=w)


def sword(m):
    """Blade along +Z here, +Y in the GLB. Edges along X."""
    node, steel = dict(node="Sword_X"), "C9D2D6"

    def blade_paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        x = np.cos(u * 2 * math.pi)
        groove = x - .30 * np.sin(v * 2 * math.pi * 6.5) * np.clip((.93 - v) * 14, 0, 1)
        dip = np.exp(-(groove / .17) ** 2) * (v < .93)
        n = noise(h, w, 4, 30, 3)
        c = rgb(steel) * (.90 + .14 * n)[..., None] * (1 - .40 * dip)[..., None]
        c = np.where((np.abs(x) > .80)[..., None], rgb("F2F5F5") * (.95 + .06 * n)[..., None], c)
        return c, -3.2 * dip, .26 + .16 * n, .55
    shape = np.array([(1, 0), (.74, .55), (.30, .95), (0, 1), (-.30, .95), (-.74, .55), (-1, 0), (-.74, -.55), (-.30, -.95), (0, -1), (.30, -.95), (.74, -.55)])
    rows = []
    for z, w in ((.070, .0235), (.10, .0230), (.30, .0222), (.60, .0208), (.85, .0186), (.96, .0160), (1.02, .0105), (1.048, .0050), (1.060, .0004)):
        rows.append(np.c_[shape * [w, .0040 * min(1, w / .016 + .05)], np.full(12, z)])
    m.surface(np.array(rows), blade_paint, (110, 640), **node)
    brass = metal(BRONZE, "6B4522", .22, .34)
    # Guard: a tide line that runs out and curls up at both ends.
    x = np.linspace(-1, 1, 17)
    curl = .030 * np.abs(x) ** 3 - .010 * np.cos(x * math.pi * 1.5) * (1 - np.abs(x) ** 4)
    keys = np.c_[x, x * .085 * (1 - .10 * np.abs(x) ** 6), np.zeros(17), .066 + curl, .0062 + .0045 * np.exp(-(x / .3) ** 2) - .0015 * np.abs(x), .0085 + .0050 * np.exp(-(x / .3) ** 2) - .0035 * np.abs(x)]
    m.surface(tube(keys, 25, 8, (0, 0, 1)), brass, (300, 60), **node)
    for s in (-1, 1):
        a = np.linspace(0, 1.6 * math.pi, 10)
        r = .0105 * (1 - .45 * a / a[-1])
        m.surface(tube(np.c_[a, s * (.0765 - .0105 + r * np.cos(a)), 0 * a, .096 + r * np.sin(a), .0040 - .0018 * a / a[-1], .0045 - .002 * a / a[-1]], 11, 5, (0, 1, 0)), brass, (60, 20), **node)

    def grip_paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        turn = np.sin((v * 11 + u) * 2 * math.pi)
        n = noise(h, w, 6, 12)
        return rgb("4B2E20") * (.84 + .20 * turn * .5 + .2 * n)[..., None], turn * 1.6 + n, .62, 0
    m.surface(tube([(0, 0, 0, -.088, .0115, .0135), (.3, 0, 0, -.045, .0128, .0155), (.6, 0, 0, .005, .0132, .0160), (1, 0, 0, .058, .0120, .0145)], 9, 10, (0, 1, 0)), grip_paint, (80, 200), **node)
    m.surface(tube([(0, 0, 0, -.121, .004, .004), (.12, 0, 0, -.118, .012, .012), (.45, 0, 0, -.105, .0185, .0175), (.8, 0, 0, -.092, .0145, .0145), (1, 0, 0, -.086, .0125, .0135)], 9, 12, (0, 1, 0)), brass, (80, 60), **node)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    f = Figure("Xi", None, one(coat_weight))
    f.m = Sculpt("Xi")
    Face(f).build()
    hairdo(f, braid, chain("Braid", braid, "Head", .35))
    dress(f)
    mantle(f)
    laces(f)
    bracer(f)
    solid = f.m.solid
    solid(coat, V(-.53, -.17, .985), V(.53, .15, 1.47), .0230, coat_paint, (780, 640), coat_weight, lambda p: p[:, 2] > 1.0)
    solid(trousers, V(-.20, -.13, .33), V(.20, .17, 1.02), .0260, trouser_paint, (520, 460), leg_weight, lambda p: p[:, 2] > .345)
    solid(boot, V(-.19, -.21, -.01), V(.19, .10, .42), .0190, boot_paint, (560, 480), boot_weight)
    hands = V(.46, -.09, .78), V(.61, .06, .99)
    for s in (-1, 1):
        low, high = hands if s > 0 else (hands[0] * [0, 1, 1] - [hands[1][0], 0, 0], hands[1] * [0, 1, 1] - [hands[0][0], 0, 0])
        solid(hand, low, high, .0048, skin_paint, (300, 260), hand_weight, most=1500, chart=hand_chart)
    f.m.unshaded.append(len(f.m.rects))
    solid(neck, V(-.10, -.09, 1.39), V(.10, .10, 1.56), .0170, neck_paint, (200, 160), neck_weight, lambda p: p[:, 2] > 1.40)
    f.m.at = V(3, 0, 0)
    sword(f.m)
    f.m.at = np.zeros(3)
    # No baked occlusion: with the braid or the arms swung out it stayed painted on the back and the sleeves.
    # The game lights and shades her live; the paint keeps only the drawn anime shade.
    objects = f.m.build({"Sword_X": (3.0, 0, 0)}, ao=0)
    body, blade = objects["Body"], objects["Sword_X"]
    blade.location = (0, 0, 0)
    for name, z in (("Grip_X", 0), ("Base_X", .070), ("Tip_X", 1.060)):
        spot = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(spot)
        spot.parent, spot.location = blade, (0, 0, z)
    skeleton = rig("Xi rig", joints())
    body.name, body.parent = "Xi", skeleton
    modifier = body.modifiers.new("Armature", "ARMATURE")
    modifier.object = skeleton
    unknown = {g.name for g in body.vertex_groups} - {b.name for b in skeleton.data.bones}
    assert not unknown, unknown
    assert all(v.groups for v in body.data.vertices)
    out = root / "docs/demos/floor-024/xi.glb"
    export(out)
    count = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)  # noqa: E731
    heights = [v.co.z for v in body.data.vertices]
    print("PARTS:", [len(p["corners"]) for p in f.m.solids])
    print("XI:", count(body), "body,", count(blade), "sword triangles,", out.stat().st_size, "bytes,", len(skeleton.data.bones), "bones,",
          round(min(heights), 3), "to", round(max(heights), 3), "m")
    assert count(body) <= 38000 and count(blade) <= 1500 and out.stat().st_size <= 1_700_000
    assert abs(min(heights)) < .006 and 1.70 < max(heights) < 1.75


if __name__ == "__main__":
    main()
