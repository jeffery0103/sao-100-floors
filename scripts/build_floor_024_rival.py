"""Run with blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_rival.py

越 (Yue), an original challenger: a ferry hand who loves to win. Design: short teal jacket with a cream collar over a linen
shirt, leather on the left chest, a wide rust-red sash, folded boots and a long spear.
He faces -Y in Blender, which becomes +Z in the exported GLB. Bone names are those of the hero's skeleton.
"""
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_floor_024_npcs import Figure, rig, wrap  # noqa: E402
from build_floor_024_xi import chain, line, mix, one, sides, tone  # noqa: E402
from floor_024_kit import export, noise, plain, rgb, rings, spline, tube  # noqa: E402
from floor_024_sculpt import Loft, Path as Limb, Sculpt, area, ball, ease, length, ridge, rough, smax, smin, stroke  # noqa: E402
from floor_024_xi_head import faced, ink  # noqa: E402
from floor_024_yue_head import CHIN, CHIN_V, PIXEL, SHADE as SKIN_SHADE, SKIN, Face, hairdo, tall  # noqa: E402

root = Path(__file__).resolve().parents[1]
TEAL, TEAL_DARK, CREAM, CREAM_SHADE, LINEN = "316567", "1E4547", "E9D9BF", "B7A27F", "EADFC9"
RUST, RUST_DARK, NAVY, NAVY_DARK = "A04A34", "6C2C1E", "3E4C5C", "28323F"
HIDE, HIDE_DARK, BOOT, BOOT_DARK, STEEL, STEEL_DARK = "8A5A37", "4A2D1A", "6B452D", "3A2416", "B9C3C8", "6C7A83"
V = lambda *a: np.array(a, float)  # noqa: E731
FPS, SECONDS = 24, 4

# Joints of the left side. The arms stand 38 degrees off the body while he is built, so the armpits stay open.
shoulder, elbow, wrist = V(.172, .006, 1.398), V(.353, .019, 1.166), V(.508, -.012, .957)
along = (wrist - elbow) / length(wrist - elbow)
knuckle, middle = wrist + along * .088, wrist + along * .128
hip, knee, ankle, ball_of_foot = V(.096, 0, .915), V(.106, -.006, .495), V(.116, .022, .088), V(.121, -.100, .030)
KNOT = V(.112, -.098, 1.030)
sash = {"SashA": [KNOT + V(.006, -.004, -.020), V(.136, -.118, .880), V(.146, -.122, .745), V(.150, -.118, .600)],
        "SashB": [KNOT + V(.022, .010, -.020), V(.168, -.076, .905), V(.181, -.074, .800), V(.186, -.068, .690)]}


def joints():
    out = [("Root", None, (0, 0, 0), (0, 0, .12)), ("Pelvis", "Root", (0, 0, .955), (0, 0, 1.03)), ("Spine", "Pelvis", (0, 0, 1.03), (0, 0, 1.19)),
           ("Chest", "Spine", (0, 0, 1.19), (0, 0, 1.43)), ("Neck", "Chest", (0, .014, 1.445), (0, .006, 1.535)), ("Head", "Neck", (0, .006, 1.540), (0, .006, 1.72))]
    for s, tag in ((1, "L"), (-1, "R")):
        def bone(name, parent, a, b, s=s, tag=tag):
            out.append((name + tag, parent if parent in ("Chest", "Pelvis") else parent + tag, tuple(a * [s, 1, 1]), tuple(b * [s, 1, 1])))
        bone("Clavicle", "Chest", V(.032, .006, 1.418), shoulder)
        bone("Arm", "Clavicle", shoulder, elbow)
        bone("Forearm", "Arm", elbow, wrist)
        bone("Hand", "Forearm", wrist, knuckle)
        bone("Fingers", "Hand", knuckle, middle)
        bone("Tips", "Fingers", middle, middle + along * .05)
        bone("Thumb", "Hand", wrist + along * .024 + V(0, -.027, 0), wrist + along * .077 + V(-.01, -.056, 0))
        bone("Thigh", "Pelvis", hip, knee)
        bone("Calf", "Thigh", knee, ankle)
        bone("Foot", "Calf", ankle, ball_of_foot)
        bone("Toe", "Foot", ball_of_foot, ball_of_foot + V(0, -.07, 0))
    for name, points in sash.items():
        for i, (a, b) in enumerate(zip(points, points[1:])):
            out.append((f"{name}{i + 1}", f"{name}{i}" if i else "Pelvis", tuple(a), tuple(b)))
    return out


# ---------- fields ----------

def half(p):
    return np.c_[np.abs(p[:, 0]), p[:, 1:]]


trunk = Loft([(.965, 0, .006, .142, .102, .112), (1.020, 0, .004, .130, .096, .098), (1.080, 0, .003, .125, .091, .087), (1.150, 0, .002, .136, .097, .092),
              (1.230, 0, .001, .154, .108, .102), (1.310, 0, .002, .167, .111, .110), (1.365, 0, .005, .166, .098, .108), (1.405, 0, .009, .148, .080, .094),
              (1.440, 0, .012, .098, .064, .084), (1.475, 0, .012, .064, .052, .068), (1.500, 0, .011, .056, .048, .054)], 2.25)
slope = Limb([(.036, .022, 1.460, .040, .040), (.100, .016, 1.424, .045, .044), (.160, .008, 1.394, .054, .053)], (0, 1, 0), 8)
# Cloth of the upper arm, and the bare arm with its biceps, the broad start of the fore-arm and the flat wrist.
sleeve = Limb([(*(shoulder + V(-.014, 0, .002)), .058, .056), (*(shoulder * .78 + elbow * .22), .0580, .0550), (*(shoulder * .5 + elbow * .5), .0530, .0505), (*(shoulder * .2 + elbow * .8), .0505, .0485)], (0, 1, 0), 22)
bare = Limb([(*(shoulder * .55 + elbow * .45), .0485, .0440), (*(shoulder * .3 + elbow * .7), .0465, .0435), (*(shoulder * .06 + elbow * .94), .0405, .0395), (*(elbow * .90 + wrist * .10), .0430, .0410),
             (*(elbow * .72 + wrist * .28), .0460, .0430), (*(elbow * .45 + wrist * .55), .0400, .0365), (*(elbow * .15 + wrist * .85), .0315, .0275), (*wrist, .0290, .0235)], (0, 1, 0), 34)
CUFF = sleeve.long


def torso(p):
    q = half(p)
    d = smin(trunk(p), ball(q, V(.072, -.066, 1.312), V(.080, .046, .052)), .035)
    d = smin(d, slope(q), .035)
    d = smin(d, ball(q, V(.078, .078, 1.325), V(.062, .036, .075)), .05)
    # The hollow of the spine and the line of the breastbone.
    return d + .007 * np.exp(-(q[:, 0] / .020) ** 2) * ease(0, .05, p[:, 1]) * ease(1.04, 1.12, p[:, 2]) + .003 * np.exp(-(q[:, 0] / .014) ** 2) * ease(0, -.05, p[:, 1]) * ease(1.22, 1.28, p[:, 2])


def opening(z):
    """Half width of the open front of the jacket."""
    return np.interp(z, [.96, 1.08, 1.20, 1.32, 1.40, 1.45, 1.50], [.062, .060, .060, .052, .038, .028, .028])


def arm_place(q):
    """Along the sleeve, about it, distance from its cloth, which is cut off straight at the end."""
    t, a, b, over, r = sleeve.near(q)
    size = np.sqrt(a * a + b * b + over * over)
    rho = np.sqrt((a / r[:, 0]) ** 2 + (b / r[:, 1]) ** 2 + (over / r.min(1)) ** 2)
    return t, np.arctan2(b, a), smax(size * (1 - 1 / np.maximum(rho, 1e-6)), np.where(t > CUFF - .002, over, -.05), .004)


def jacket_folds(p, q, t, spin):
    """How far the cloth of body and sleeve stands out."""
    x, y, z = p.T
    n, turn = rough(p, 22, 3), np.arctan2(x, -y)
    arm_ = .0060 * np.exp(-((t - .105) / .06) ** 2) * ridge(2 * spin + t * 42 + 2.2 * n)
    arm_ += .0080 * np.exp(-((t - CUFF + .050) / .030) ** 2) * ridge(t * 150 - 1.3 * np.sin(spin + 1) + 2 * n)
    body = .0095 * np.exp(-((z - 1.125) / .042) ** 2) * ridge(turn * 7 + 3 * n + z * 30)
    body += .0075 * np.exp(-((q[:, 0] - .135) / .045) ** 2 - ((z - 1.280) / .065) ** 2) * ridge((z - .8 * q[:, 0]) * 115 + 1.6 * n)
    body += .0060 * ease(0, .04, y) * np.exp(-((z - 1.210) / .09) ** 2) * ridge((z + .55 * q[:, 0]) * 66 + 2.4 * n)
    return body, arm_


def jacket(p):
    q = half(p)
    x, y, z = p.T
    t, spin, tube_ = arm_place(q)
    body, arm_ = jacket_folds(p, q, t, spin)
    d = smin(torso(p) - .0085 - body, tube_ - arm_, .026)
    # The front stands open. Its edges are thick and round. The neck hole lies under the band of the collar.
    d = smax(d, np.where(y < -.01, opening(z) - q[:, 0], -.05), .010)
    return smax(d, np.where(z > 1.405, (1 - np.hypot(x / .086, (y - .010) / .072)) * .070, -.05), .004)


def valley(d, low=.0022):
    """A crisp shade where the cloth sinks in."""
    return ease(-low * .85, -low * 1.15, d)


def jacket_paint(p, n):
    q = half(p)
    t, spin, _ = arm_place(q)
    seat = torso(p) - sleeve(q)
    body, arm_ = jacket_folds(p, q, t, spin)
    back = p[:, 1] > 0
    seam = np.maximum(line(seat + .004, .0028), .8 * line(p[:, 2] - 1.375 + .10 * q[:, 0], .0024) * back * (seat < -.01))
    seam = np.maximum(seam, .7 * line(p[:, 0], .0024) * back * (p[:, 2] < 1.36))
    c = mix(tone(TEAL, p, .03, 12), (.38 * valley(np.where(seat > 0, arm_, body), .0019), TEAL_DARK), (.75 * seam, TEAL_DARK), (.55 * line(seat + .010, .0016), TEAL_DARK))
    return c, -1.8 * seam, .84, 0


def shirt_folds(p):
    x, y, z = p.T
    n = rough(p, 26, 14)
    return .0050 * ease(-.02, -.06, y) * ridge((np.abs(x) + .16 * z) * 190 + 2.0 * n) * ease(1.42, 1.34, z) + .0055 * np.exp(-((z - 1.115) / .035) ** 2) * ridge(x * 150 + 2.4 * n)


def shirt(p):
    x, y, z = p.T
    d = torso(p) - .0015 - shirt_folds(p)
    return smax(d, np.where(y < 0, .0035 + .46 * np.maximum(z - 1.345, -.01) - np.abs(x), -.05), .005)


def shirt_paint(p, n):
    slit = line(p[:, 0] - .001, .0022) * (p[:, 2] < 1.350) * (p[:, 2] > 1.22)
    edge = line(np.abs(p[:, 0]) - .0085 - .46 * np.maximum(p[:, 2] - 1.345, 0), .0018)
    c = mix(tone(LINEN, p, .03, 14), (.45 * valley(shirt_folds(p), .0017), "C9B795"), (.7 * slit, "8E7B5E"), (.55 * edge, "A08B69"))
    return c, -2 * slit, .9, 0


leg = Limb([(.074, .006, .985, .064, .084), (.091, .006, .905, .080, .096), (.098, .003, .800, .080, .092), (.104, .000, .665, .069, .077), (.107, -.006, .540, .0600, .0640),
            (.107, -.005, .485, .0565, .0610), (.110, .006, .420, .0580, .0650), (.113, .014, .300, .0520, .0580)], (1, 0, 0), 30)
seat_loft = Loft([(.872, 0, .012, .088, .070, .092), (.920, 0, .012, .146, .094, .120), (.970, 0, .010, .142, .101, .120), (1.035, 0, .005, .125, .090, .092)], 2.3)


def trouser_folds(p, q):
    x, y, z = q.T
    n = rough(p, 18, 9)
    spin = np.arctan2(x - .104, -y)
    leg_ = .0110 * np.exp(-((z - .490) / .055) ** 2) * (.30 + .70 * ease(-.02, .05, y)) * ridge(z * 110 + 1.4 * np.sin(spin) + 2.2 * n)
    leg_ += .0075 * np.exp(-((z - .680) / .11) ** 2) * ridge(z * 38 + 2.2 * spin + 2.4 * n)
    leg_ += .0125 * np.exp(-((z - .412) / .032) ** 2) * ridge(z * 112 - 1.5 * np.sin(spin + 1) + 2 * n)
    fan = np.arctan2(z - .862, np.maximum(x, 0) + .02)
    return leg_, .0080 * np.exp(-((x - .062) / .058) ** 2 - ((z - .888) / .052) ** 2) * ridge(fan * 7 + 2 * n)


def trousers(p):
    q = half(p)
    t, a, b, over, r = leg.near(q)
    size = np.sqrt(a * a + b * b + over * over)
    rho = np.sqrt((a / r[:, 0]) ** 2 + (b / r[:, 1]) ** 2 + (over / r.min(1)) ** 2)
    leg_, top = trouser_folds(p, q)
    d = smin(size * (1 - 1 / np.maximum(rho, 1e-6)), ball(q, V(.107, -.044, .508), V(.038, .028, .050)), .03)
    d = smin(d, ball(q, V(.116, -.020, .765), V(.063, .070, .130)), .04) - leg_
    d = smin(d, seat_loft(q), .030)
    return smin(d, ball(q, V(.070, .082, .930), V(.074, .052, .068)), .04) - top


def trouser_paint(p, n):
    q = half(p)
    side = line(p[:, 1] - .004, .0030) * (q[:, 0] > .10)
    fly = line(p[:, 0], .0024) * (p[:, 1] < -.03) * (p[:, 2] > .88)
    c = mix(tone(NAVY, p, .03, 12), (.6 * valley(sum(trouser_folds(p, q)), .0020), NAVY_DARK), (.6 * side + .5 * fly, NAVY_DARK), (.20 * np.exp(-((p[:, 2] - .51) / .05) ** 2) * (p[:, 1] < -.02), "66788A"))
    return c, -2 * side, .88, 0


shaft = Loft([(.030, .116, .022, .038, .040, .042), (.085, .116, .021, .0375, .042, .042), (.130, .115, .018, .0390, .0440, .0440), (.205, .113, .015, .0480, .0500, .0570),
              (.290, .112, .012, .0560, .0565, .0630), (.345, .111, .009, .0600, .0610, .0650), (.400, .110, .007, .0620, .0640, .0660)], 2.05)
foot = Limb([(.116, .056, .037, .0345, .035), (.116, .017, .056, .0370, .053), (.118, -.036, .050, .0425, .045), (.121, -.090, .037, .0485, .033), (.123, -.138, .029, .0440, .026), (.123, -.170, .025, .0315, .020)], (1, 0, 0), 16)


def turn_down(z, spin):
    """The folded top: its lower edge hangs unevenly."""
    low = .300 + .012 * np.sin(spin * 2 + .6) + .006 * np.sin(spin * 5)
    return smax(low - z, z - .392, .004)


def boot(p):
    q = half(p)
    x, y, z = q.T
    n = rough(p, 32, 12)
    spin = np.arctan2(x - .113, -(y - .012))
    up = shaft(q) - .0075 * np.exp(-((z - .130) / .034) ** 2) * ridge(z * 165 + 1.3 * np.sin(spin) + 1.8 * n) - .0040 * np.exp(-((z - .235) / .04) ** 2) * ridge(z * 90 + spin + 2 * n)
    d = smin(up, foot(q), .034)
    flat = np.where(y > .014, .032, .016)
    tread = smax(foot(q * [1, 1, .55] + V(0, 0, .017)) - .0040, np.maximum(-z, z - flat), .003)
    tread = np.where((y > -.032) & (y < .014), np.maximum(tread, .009 - z), tread)
    d = np.minimum(smax(d, .011 - z, .004), tread)
    return np.minimum(d, smax(shaft(q) - .0085 - .004 * np.exp(-((z - .31) / .02) ** 2), turn_down(z, spin), .007))


def boot_paint(p, n):
    q = half(p)
    x, y, z = q.T
    spin = np.arctan2(x - .113, -(y - .012))
    top = turn_down(z, spin) < .0015
    sole = z < np.where(y > .014, .032, .0165)
    c = mix(tone(BOOT, p, .05, 14), (.35 * ease(.55, .70, np.cos(spin * 2 + 3 + 6 * z) * np.sin(z * 34 + 1.6 * np.sin(spin))) * (z > .08), BOOT_DARK))
    strap = (np.abs(z - .112 - .25 * (y + .02)) < .0105) & (y < .05)
    edge = line(np.abs(z - .112 - .25 * (y + .02)) - .0105, .0024) * (y < .05)
    cap_ = line(y + .092 + 2.2 * (x - .121) ** 2 / .05, .0026) * (z > .02) * (z < .09)
    c = mix(c, (top * 1.0, tone(HIDE, p, .05, 16)), (.8 * line(turn_down(z, spin) - .0015, .0030), BOOT_DARK), (.75 * strap, BOOT_DARK), (.6 * edge, "1E120A"), (.7 * cap_, BOOT_DARK), (sole * 1.0, "4B3325"), (.8 * line(z - np.where(y > .014, .032, .0165), .0016), "1E120A"))
    return c, -2 * edge - 2 * cap_, .7, 0


def hand_frame(p):
    """Along the fingers, towards the thumb, towards the body."""
    fwd = V(0, -1, 0)
    inner = -np.cross(along, fwd)
    inner = -inner if inner[0] > 0 else inner
    q = half(p) - wrist
    return np.stack([q @ along, q @ fwd, q @ inner], 1)


FINGERS = ((.0268, .0088, .082), (.0088, .0092, .092), (-.0093, .0089, .086), (-.0262, .0078, .067))


def hand(p):
    """Palm towards the body, four fingers in an easy curl, the thumb in front."""
    c = hand_frame(p)
    d = Limb([(-.065, 0, 0, .0285, .0240), (-.035, 0, 0, .0270, .0218), (0, 0, 0, .0262, .0200), (.032, .001, -.001, .0330, .0190), (.068, .001, .001, .0372, .0160), (.086, .001, .002, .0345, .0125)], (0, 1, 0), 12)(c)
    for b, size, reach_ in FINGERS:
        f = Limb([(.072, b * .95, .001, size * 1.12, size * 1.10), (.088 + reach_ * .10, b * 1.04, .002, size * 1.0, size * .98), (.088 + reach_ * .42, b * 1.12, .0065, size * .97, size * .92),
                  (.088 + reach_ * .72, b * 1.15, .0175, size * .90, size * .86), (.088 + reach_ * .93, b * 1.15, .0300, size * .76, size * .68)], (0, 1, 0), 14)(c)
        d = smin(d, f, .0035)
    thumb = Limb([(.014, .018, .004, .0155, .0155), (.037, .036, .012, .0130, .0130), (.061, .047, .020, .0108, .0102), (.083, .052, .027, .0084, .0078)], (0, 1, 0), 12)(c)
    # The ball of the thumb fills the palm.
    d = smin(smin(d, ball(c, V(.026, .016, .010), V(.026, .017, .013)), .008), thumb, .009)
    worn = p[:, 0] > 0
    return np.where(worn, d - .0018 * gloved(c), d)


def gloved(c):
    """1 on the cloth of the fingerless glove."""
    end = np.where(c[:, 1] > .031, .054, .104)
    return ease(end + .0012, end - .0012, c[:, 0])


def hand_chart(corner):
    """Back of the hand on the left half of the picture, palm on the right."""
    q = half(corner) - wrist
    inner = np.cross(along, V(0, -1, 0))
    n = np.cross(q[1] - q[0], q[2] - q[0]) @ inner * np.sign(corner[0, 0])
    return np.c_[np.clip(-q[:, 1], -.075, .075) + (.085 if n > 0 else -.085), q @ along]


def hand_paint(p, n):
    f = hand_frame(p)
    a = f[:, 0]
    out = n[:, 0] * np.sign(p[:, 0]) * .80 + n[:, 2] * .60
    back = ease(.1, .6, out)
    folds_ = sum(line(a - k, .0016) for k in (.098, .128, .132, .152)) * (1 - .4 * back)
    nail = back * ease(.0085, .0065, np.abs(a - np.interp(f[:, 1], [-.033, -.026, -.009, .009, .027, .035], [.146, .146, .164, .170, .160, .160]))) * (np.abs(f[:, 1]) < .036)
    c = mix(tone(SKIN, p, 0, 60), (ease(.15, -.35, out), SKIN_SHADE), (.45 * folds_, "9A6247"), (.55 * nail, "F3C9AC"))
    worn = gloved(f) * (p[:, 0] > 0)
    knuckles = np.exp(-((a - .084) / .006) ** 2) * back
    leather = mix(tone(HIDE_DARK, p, .12, 60), (.45 * knuckles, HIDE), (.6 * line(a - .050, .0022), "21130B"))
    return mix(c, (worn, leather), (.8 * line(gloved(f) - .5, .45) * (p[:, 0] > 0), "21130B")), -.8 * folds_, .72, 0


def arm_field(p):
    q = half(p)
    c = q - elbow
    d = bare(q)
    # The point of the elbow, and the long muscle on the thumb side.
    d = smin(d, ball(q, elbow + V(.004, .026, .004), V(.020, .018, .022)), .018)
    d = smin(d, ball(c, V(.034, -.020, -.045), V(.024, .022, .058)), .025)
    # It ends under the wrist guard, where the hand begins.
    return smax(d, hand_frame(p)[:, 0] + .040, .004)


def arm_paint(p, n):
    fold = np.exp(-((half(p) - elbow) @ along / .0030) ** 2) * ease(.2, .8, -n[:, 1])
    under = ease(.10, -.25, n[:, 2] + .35 * n[:, 0] * np.sign(p[:, 0]))
    return mix(tone(SKIN, p, 0, 60), (under, SKIN_SHADE), (.5 * fold, "9A6247")), 0 * fold, .76, 0


neck_loft = Loft([(1.380, 0, .010, .130, .078, .080), (1.425, 0, .010, .096, .064, .070), (1.455, 0, .011, .062, .052, .062), (1.480, 0, .011, .0525, .0495, .0560), (1.515, 0, .011, .0512, .0505, .0530),
                  (1.560, 0, .012, .0520, .0580, .0500), (1.590, 0, .013, .0540, .0540, .0460)], 2.05)


def neck(p):
    q = half(p)
    d = smin(neck_loft(p), ball(q, V(0, .013, 1.602), V(.0635, .052, .050)), .015)
    # Collar bones and the hollow between them, flat enough to leave no cord.
    bone = Limb([(.012, -.050, 1.428, .0065, .0065), (.050, -.048, 1.434, .0075, .0070), (.100, -.026, 1.446, .0080, .0070)], (0, 0, 1), 8)(q)
    return smin(d, bone, .016)


def neck_paint(p, n):
    x, v = p[:, 0] / PIXEL, CHIN_V - (p[:, 2] - CHIN) / PIXEL
    h, u = np.abs(x), 816 + (p[:, 1] + .1155) / .0004676
    front = p[:, 1] < .012
    under = np.where(p[:, 1] < -.028, ease(1.5, -1.5, v - np.interp(h, [0, 40, 130, 190], [978, 952, 866, 800])), ease(.0005, -.0005, tall(np.interp(u, [965, 978, 1055, 1110, 1140], [549, 549, 475, 400, 420])) - p[:, 2]) * ((u > 1074) | (v > CHIN_V - (tall(468) - CHIN) / PIXEL)))
    c = mix(tone(SKIN, p, 0, 50), (under, SKIN_SHADE))
    for path, much in (([(134, 862, .3), (122, 905, 1.1), (93, 1003, .2)], .6), ([(84, 1025, .3), (62, 1085, 1.0), (24, 1165, 1.5)], .8), ([(102, 1170, 1.0), (60, 1174, 1.2), (24, 1196, .4)], .9)):
        c = ink(c, stroke(h, v, path, .8) * front, "7A4A32", much)
    c = ink(c, area(h, v, [(80, 1030), (60, 1092), (22, 1168), (44, 1105)], 1.2) * front, SKIN_SHADE, .7)
    return c, np.zeros(len(p)), .8, 0


# ---------- weights ----------

def up_the_back(z):
    low, mid = ease(.99, 1.06, z), ease(1.13, 1.25, z)
    return {"Pelvis": 1 - low, "Spine": low * (1 - mid), "Chest": low * mid}


def arm_weights(t, share=1.0):
    """Along the bare arm from the shoulder joint, in metres."""
    bend, end = length(elbow - shoulder), length(elbow - shoulder) + length(wrist - elbow)
    low, last = ease(bend - .040, bend + .040, t), ease(end - .014, end + .016, t)
    return share * (1 - low), share * low * (1 - last), share * low * last


def down_the_arm(q):
    a, b = elbow - shoulder, wrist - elbow
    return np.where((q - elbow) @ (a / length(a) + b / length(b)) < 0, (q - shoulder) @ a / length(a), length(a) + (q - elbow) @ b / length(b))


def jacket_weight(p):
    q = half(p)
    share = ease(-.030, .034, torso(p) - sleeve(q))
    out = {k: v * (1 - share) for k, v in up_the_back(p[:, 2]).items()} | sides(p, ("Arm", "Forearm"), arm_weights(down_the_arm(q), share)[:2])
    collar = (1 - share) * ease(.06, .16, q[:, 0]) * ease(1.28, 1.39, p[:, 2]) * .45
    out["Chest"] = out["Chest"] - collar
    return out | sides(p, ("Clavicle",), (collar,))


def body_weight(p):
    return up_the_back(p[:, 2])


def skin_arm_weight(p):
    return sides(p, ("Arm", "Forearm", "Hand"), arm_weights(down_the_arm(half(p))))


def leg_weight(p):
    z = p[:, 2]
    top, low = ease(.825, .975, z - .25 * np.maximum(p[:, 1], 0)), 1 - ease(.450, .542, z)
    middle_ = ease(-.030, .030, p[:, 0])
    thigh = (1 - top) * (1 - low)
    return {"Pelvis": top, "ThighL": thigh * middle_, "ThighR": thigh * (1 - middle_), "CalfL": (1 - top) * low * middle_, "CalfR": (1 - top) * low * (1 - middle_)}


def boot_weight(p):
    up, tip = ease(.075, .140, p[:, 2]), ease(-.074, -.122, p[:, 1])
    return sides(p, ("Calf", "Foot", "Toe"), (up, (1 - up) * (1 - tip), (1 - up) * tip))


def hand_weight(p):
    a, f, _ = hand_frame(p).T
    thumb = ease(.020, .033, f - .22 * np.maximum(a - .033, 0)) * ease(.018, .037, a) * (1 - ease(.077, .086, a) * (f < .040))
    bend, tip = ease(.078, .100, a) * (1 - thumb), ease(.117, .135, a)
    arm_ = 1 - ease(-.018, .013, a)
    return sides(p, ("Forearm", "Thumb", "Hand", "Fingers", "Tips"), (arm_, (1 - arm_) * thumb, (1 - arm_) * (1 - thumb) * (1 - bend), bend * (1 - tip), bend * tip))


def neck_weight(p):
    up, top = ease(1.420, 1.475, p[:, 2]), ease(1.520, 1.560, p[:, 2])
    return {"Chest": 1 - up, "Neck": up * (1 - top), "Head": up * top}


# ---------- pieces ----------

def meet(field, start, way, far=.4, steps=260):
    """Where rays from `start` along `way` first meet a solid."""
    start, way = np.atleast_2d(np.broadcast_arrays(start, way)[0]).astype(float), np.atleast_2d(np.broadcast_arrays(start, way)[1]).astype(float)
    t = np.linspace(0, far, steps)
    d = field((start[:, None] + way[:, None] * t[None, :, None]).reshape(-1, 3)).reshape(len(start), steps)
    i = np.maximum(np.argmax(d < 0, 1), 1)
    n = np.arange(len(start))
    k = d[n, i - 1] / np.maximum(d[n, i - 1] - d[n, i], 1e-9)
    return start + way * (t[i - 1] + k * (t[i] - t[i - 1]))[:, None]


def around(field, turn, z, middle_=(0, 0), far=.34):
    """Spots of a solid seen from outside: turn in degrees from the front towards his left, and height."""
    a, z = np.radians(np.ravel(turn)), np.ravel(z)
    way = np.c_[np.sin(a), -np.cos(a), 0 * a]
    return meet(field, np.c_[np.full(len(z), middle_[0]), np.full(len(z), middle_[1]), z] + way * far, -way, far), way


def ribbon(path, out, width, depth, rows, lift=.0012):
    """A flat strap along a path, its broad side along `out`."""
    t = np.r_[0, np.cumsum(length(np.diff(path, axis=0)))]
    p, o = np.hsplit(spline(np.c_[t, path, out], rows), 2)
    d = np.gradient(p, axis=0)
    d /= length(d)[:, None]
    o = o - d * np.einsum("ni,ni->n", o, d)[:, None]
    o /= length(o)[:, None]
    side = np.cross(d, o)
    x, y = V(1, .86, -.86, -1, -.86, .86) * width, V(.4, 1, 1, .4, -.5, -.5) * depth
    return (p + o * lift)[:, None] + side[:, None] * x[:, None] + o[:, None] * y[:, None]


def strap_paint(code, dark):
    def paint(h, w):
        n = noise(h, w, 3, 14)
        u = (np.arange(w) / w * 6) % 6
        c = ink(rgb(code) * (.92 + .16 * n)[..., None], np.maximum(np.abs(u - .5) < .12, (np.abs(u - 1.5) < .10))[None] * np.ones((h, 1)), dark, .55)
        return c, n * .4, .7, 0
    return paint


def leather_plate(stitch=True):
    """Leather with a dark rim, a stitched border and one clean light."""
    def paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        n = noise(h, w, 5, 5, 3)
        edge = np.minimum(np.minimum(u, 1 - u) * w, np.minimum(v, 1 - v) * h)
        c = rgb(HIDE) * (.90 + .18 * n)[..., None]
        c = ink(c, np.clip((u + .22 * v - .86 + .03 * np.sin(v * 6)) * 60, 0, 1), HIDE_DARK, .38)
        c = ink(c, np.clip((.035 - np.abs(v - .80 + .10 * (u - .4) ** 2)) * 60, 0, 1) * (np.abs(u - .42) < .24), "B98256", .7)
        c = ink(c, edge < 9, HIDE_DARK, .75)
        if stitch:
            dash = (np.where(np.minimum(u, 1 - u) * w < np.minimum(v, 1 - v) * h, v * h, u * w) % 14) < 9
            c = ink(c, (np.abs(edge - 17) < 1.8) & dash, "E0C090", .9)
        return c, n - 1.5 * (np.abs(edge - 10) < 2), .62, 0
    return paint


def steel_paint(h, w):
    v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
    n = noise(h, w, 5, 5, 3)
    c = rgb(STEEL) * (.94 + .10 * n)[..., None]
    c = ink(c, np.clip((.36 + .06 * np.sin(v * 3) - u) * 40, 0, 1), STEEL_DARK, .55)
    c = ink(c, np.clip((.030 - np.abs(u - .60 - .05 * v)) * 70, 0, 1), "F4F8FA", .8)
    edge = np.minimum(np.minimum(u, 1 - u) * w, np.minimum(v, 1 - v) * h)
    c = ink(c, np.clip((.5 - u) * 60, 0, 1) * (u > .30 + .05 * np.sin(v * 3)), "97A5AD", .5)
    return ink(c, edge < 5, "46525A", .8), n - (np.abs(edge - 6) < 2), .42, 0


def two_tone(code, dark, folds_=5, seed=0):
    """Cloth in two flat tones, shaded along its folds."""
    def paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        n = noise(h, w, 6, 6)
        wave_ = np.sin(u * 2 * math.pi * folds_ + seed + 1.4 * np.sin(v * 3 + seed))
        c = ink(np.ones((h, w, 1)) * rgb(code) * (.96 + .08 * n)[..., None], np.clip((wave_ - .45) * 5, 0, 1), dark, .55)
        edge = np.minimum(np.minimum(u, 1 - u) * w, np.minimum(v, 1 - v) * h)
        return ink(c, edge < 4, dark, .8), n * .6, .88, 0
    return paint


def surround(limb, t, spin, out):
    """Grid around a limb: places along it, angles about it, distance from its skin."""
    side, up, p, r = (np.stack([np.interp(t, limb.t, v[:, k]) for k in range(v.shape[1])], 1) for v in (limb.side, limb.up, limb.p, limb.r))
    size = 1 / np.sqrt((np.cos(spin) / r[:, :1]) ** 2 + (np.sin(spin) / r[:, 1:2]) ** 2) + np.asarray(out)
    return p[:, None] + side[:, None] * (np.cos(spin) * size)[..., None] + up[:, None] * (np.sin(spin) * size)[..., None]


def neck_chart(corner):
    a = np.arctan2(corner[:, 0], -corner[:, 1] + .012)
    if np.ptp(a) > math.pi:
        a = np.where(a < 0, a + 2 * math.pi, a)
    return np.c_[.055 * np.where(np.abs(a) < 1.6, a, np.sign(a) * 1.6 + (a - np.sign(a) * 1.6) * .2), corner[:, 2]]


def throat(f):
    f.throat = len(f.m.rects)
    f.m.unshaded.append(len(f.m.rects))
    f.m.solid(neck, V(-.14, -.09, 1.37), V(.14, .11, 1.66), .0150, neck_paint, (470, 330), neck_weight, lambda p: (p[:, 2] > 1.385) & (p[:, 2] < 1.645) & ((p[:, 2] > 1.43) | (p[:, 1] < 0)) & (np.abs(p[:, 0]) < np.where(p[:, 2] > 1.46, .085, .062)), chart=neck_chart)


def collar(f):
    """The standing collar of the sheet: high behind, cut back at the throat, its corners turned a little outwards."""
    top = spline([(0, 0, .0850, 1.5200), (.28, .0510, .0660, 1.5200), (.52, .0690, .0240, 1.5160), (.76, .0595, -.0190, 1.5040), (1, .0315, -.0460, 1.4930)], 15)
    low = spline([(0, 0, .0790, 1.4700), (.28, .0580, .0620, 1.4690), (.52, .0800, .0160, 1.4610), (.76, .0640, -.0420, 1.4420), (1, .0285, -.0655, 1.4180)], 15)
    rows = []
    for k in np.linspace(0, 1, 7):
        row = low * (1 - k) + top * k
        away = row * [1, 1, 0]
        row = row + away / np.maximum(length(away), 1e-6)[:, None] * (-.0055 * math.sin(math.pi * k) + .0016 * k ** 4)
        rows.append(np.r_[(row * [-1, 1, 1])[:0:-1], row])

    def paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        n = noise(h, w, 8, 5)
        edge = np.minimum(np.minimum(u, 1 - u) * w, (1 - v) * h)
        c = rgb(CREAM) * (.97 + .05 * n)[..., None]
        return ink(ink(c, (np.abs(edge - 12) < 1.4), "9D8762", .8), edge < 2.5, "8B7552", .8), n * .4, .86, 0
    f.add(np.array(rows), paint, (460, 84), closed=False, thick=-.0050, facing=(0, 1, 0), weight=one(lambda p: {"Chest": np.ones(len(p))}))


def band(f):
    """The teal edge of the jacket that holds the collar's foot. Its lower rim lies on the cloth all the way round."""
    foot_ = spline([(0, 0, .0860), (.10, .0290, .0835), (.30, .0680, .0620), (.52, .0880, .0160), (.76, .0720, -.0470), (1, .0320, -.0740)], 15)
    way = foot_ / length(foot_)[:, None]
    cloth_ = lambda p: torso(p) - .0100  # noqa: E731

    def down(out):
        """The cloth below, evened out along the way so that the rim runs in one curve."""
        p = meet(cloth_, np.c_[foot_ + way * out, np.full(15, 1.56)], V(0, 0, -1), .30)
        for _ in range(8):
            z = np.r_[p[1, 2], p[:, 2], p[-1, 2]]
            p[:, 2] = (z[:-2] + 2 * z[1:-1] + z[2:]) / 4
        return p
    near = down(.004)
    base = np.minimum(down(.016), near - V(0, 0, .006))
    base[:, :2] = foot_ + way * .016
    side_ = np.c_[way, np.zeros(15)]
    top = near + V(0, 0, .024) * np.interp(np.linspace(0, 1, 15), [0, .3, .5, .7, 1], [1, .9, .7, .9, .9])[:, None]
    half_ = [base - V(0, 0, .010), base + side_ * .0015 + V(0, 0, .0052), near + V(0, 0, .0085), (near + top) / 2 - side_ * .001, top - side_ * .003, top - side_ * .0075 - V(0, 0, .001)]
    f.add(np.array([np.r_[(r * [-1, 1, 1])[:0:-1], r] for r in half_]), two_tone(TEAL, TEAL_DARK, 3), (420, 50), closed=False, facing=(-.4, -1, 0), weight=one(jacket_weight))


def piping(f):
    """Rope-like cream cord along the open front and round the hem."""
    z = np.linspace(1.085, 1.408, 12)
    for s in (-1, 1):
        p = np.array([meet(jacket, (opening(q) + .0055, -.30, q), (0, 1, 0))[0] for q in z])
        for _ in range(3):
            p[1:-1] = (p[:-2] + p[1:-1] * 2 + p[2:]) / 4
        f.add(tube(np.c_[np.linspace(0, 1, 12), p * [s, 1, 1] + V(0, -.0008, 0), np.full((12, 2), .0050)], 18, 6), cord_paint(26), (30, 258), weight=one(body_weight))


def cord_paint(turns):
    def paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        twist = np.sin((v * turns + u) * 2 * math.pi)
        return ink(np.ones((h, w, 1)) * rgb(CREAM), np.clip(-twist * 3 - 1.2, 0, 1), CREAM_SHADE, .8), twist * .8, .88, 0
    return paint


def hem(f):
    """The short skirt of the jacket below the sash, open in front, with its cord."""
    g = wrap([(1.030, 0, .004, .136, .100, .102, 150), (.985, 0, .006, .158, .117, .128, 149), (.950, 0, .008, .174, .128, .145, 148), (.908, 0, .010, .189, .137, .158, 146)], 6, 40, 2.2)
    across, flare = np.linspace(-1, 1, 40)[None], np.linspace(0, 1, 6)[:, None] ** 1.2
    away = g * [1, 1, 0]
    g += (away / length(away)[..., None]) * (flare * (.0075 * np.cos(across * 17) + .0045 * np.cos(across * 31 + 1)))[..., None]
    g[..., 2] += flare * .010 * np.cos(across * math.pi)

    def weight(v):
        down = .30 * float(ease(.975, .900, v[2]) * ease(.02, .10, abs(v[0])))
        return {"Pelvis": 1 - down, "ThighL" if v[0] > 0 else "ThighR": down}
    f.add(g[::-1], two_tone(TEAL, TEAL_DARK, 7), (460, 84), closed=False, thick=.0055, facing=(0, 1, 0), weight=weight)
    rim = np.r_[g[:-1, 0][1:], g[-1], g[:-1, -1][::-1][:-1]]
    f.add(tube(np.c_[np.linspace(0, 1, len(rim)), rim, np.full((len(rim), 2), .0048)], 42, 5, (0, 0, 1)), cord_paint(60), (24, 440), weight=weight)


def girdle(f):
    """The wide sash: cloth wound three times, a knot on his left hip and two hanging ends."""
    rows, cols = 13, 40
    g = rings([(.984, 0, .005, .155, .116, .124), (1.000, 0, .005, .158, .119, .125), (1.040, 0, .004, .1525, .1150, .116), (1.080, 0, .003, .1485, .1115, .109), (1.094, 0, .003, .144, .107, .104)], rows, cols, 2.2)
    a = np.linspace(0, 2 * math.pi, cols, endpoint=False)[None]
    v = np.linspace(0, 1, rows)[:, None]
    # Windings cross each other at a slant, with a few sharp tucks that run to the knot.
    roll = .0050 * ridge((v * 3.1 + .28 * np.sin(a + .7)) * 2 * math.pi) + .0020 * np.sin(v * 40 + 3 * np.sin(a * 2))
    away = g * [1, 1, 0]
    g += away / length(away)[..., None] * (roll * np.clip(np.minimum(v, 1 - v) * 9, 0, 1))[..., None]

    def paint(h, w):
        y, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        n = noise(h, w, 10, 4)
        lines = (y * 3.1 + .28 * np.sin(u * 2 * math.pi + .7)) % 1
        c = np.ones((h, w, 1)) * rgb(RUST) * (.95 + .10 * n)[..., None]
        c = ink(c, np.clip((np.abs(lines - .5) < .13 + .05 * np.sin(u * 23)) * 1.0, 0, 1), RUST_DARK, .75)
        return c, n * .6, .88, 0
    hold = lambda p: {"Pelvis": .6, "Spine": .4}  # noqa: E731
    f.add(g, paint, (520, 90), weight=hold)
    way = KNOT * [1, 1, 0] / length(KNOT * [1, 1, 0])
    spot = around(lambda p: trunk(p) - .022, [math.degrees(math.atan2(way[0], -way[1]))], [KNOT[2]])[0][0]
    across = np.cross(way, V(0, 0, 1))
    f.ball(spot + way * .008, (.026, .022, .030), two_tone(RUST, RUST_DARK, 3), (90, 70), hold, rot=(0, .5, 0), rows=9, cols=14)
    # One loop of cloth over the knot.
    k = np.linspace(-1, 1, 7)
    loop = np.array([spot + way * (.036 * math.sqrt(max(0, 1 - q * q)) + .002) + V(0, 0, 1) * .034 * q + across * .006 * q for q in k])
    f.add(ribbon(loop, np.array([way * math.sqrt(max(.02, 1 - q * q)) + V(0, 0, q) for q in k]), .0150, .0040, 9), two_tone(RUST, RUST_DARK, 1), (40, 60), weight=hold)
    for i, (name, points) in enumerate(sash.items()):
        rows, cols = 12, 9
        p = spline(np.c_[np.linspace(0, 1, 4), np.array(points)], rows)
        t, u = np.linspace(0, 1, rows)[:, None], np.linspace(-1, 1, cols)[None]
        out = p * [1, 1, 0]
        out /= length(out)[:, None]
        side = np.cross(out, V(0, 0, 1))
        wide = .016 + (.047 - .006 * i) * ease(0, .55, t)
        wave_ = (.0105 * np.cos(u * 5.2 + 1.3 * i + 1.5 * t) + .004 * np.cos(u * 11 + 4 * t)) * ease(0, .25, t)
        g = p[:, None] + side[:, None] * (u * wide)[..., None] + out[:, None] * wave_[..., None]
        g[..., 2] -= .018 * t * u * (1 if i else -1)
        at = chain(name, points, "Pelvis", .45)

        def weight(v, at=at, points=points):
            return at(float(np.clip((points[0][2] - v[2]) / (points[0][2] - points[-1][2]), 0, 1)))
        f.add(g, end_paint(i), (130, 258), closed=False, thick=.0035, facing=tuple(out[6]), weight=weight)


def end_paint(i):
    def paint(h, w):
        c, bump, r, m = two_tone(RUST, RUST_DARK, 2, i * 2.1)(h, w)
        v = np.mgrid[:h, :w][0] / h
        for at_, wide in ((.90, .010), (.945, .022)):
            c = ink(c, np.abs(v - at_) < wide, CREAM, .85)
        return c, bump, r, m
    return paint


def harness(f):
    """The leather on the left chest, with one strap over the right shoulder and one round the ribs."""
    cloth_ = lambda p: torso(p) - .0110  # noqa: E731
    hold = one(lambda p: {"Chest": np.ones(len(p))})
    rows, cols = 11, 13
    v, u = np.meshgrid(np.linspace(-1, 1, rows), np.linspace(-1, 1, cols), indexing="ij")
    # Square corners are drawn in to round ones.
    a, b = u * np.sqrt(1 - .34 * v * v), v * np.sqrt(1 - .34 * u * u)
    turn = 44 + 33 * a - 5 * b * (a < 0)
    z = 1.322 + .084 * b + np.where(b < 0, .030 * a * np.abs(b) - .022 * (1 - a * a) * np.abs(b), .020 * a * b - .010 * (1 - a * a) * b)
    p, way = around(cloth_, turn, z)
    bulge = .0030 + .0015 * ((1 - u ** 2) * (1 - v ** 2)).ravel() ** .7
    g = (p + way * bulge[:, None]).reshape(rows, cols, 3)
    f.add(g, leather_plate(), (230, 230), closed=False, thick=.0075, facing=(.6, -.8, 0), weight=hold)
    strap = strap_paint(HIDE_DARK, "1F120A")
    first, w1 = around(cloth_, [16, -4, -20, -36], [1.360, 1.374, 1.390, 1.406])
    over = meet(cloth_, np.array([(-.116, -.034, 1.60), (-.120, .012, 1.60), (-.114, .052, 1.60)]), V(0, 0, -1))
    last, w2 = around(cloth_, [-142, -162, 176, 152, 128, 106, 84], [1.415, 1.370, 1.325, 1.290, 1.268, 1.258, 1.262])
    path, out = np.r_[first, over, last], np.r_[w1 + V(0, 0, .25), [(0, -.35, .9), (0, 0, 1), (0, .4, .9)], w2]
    f.add(ribbon(path, out, .0135, .0032, 40), strap, (40, 300), weight=one(jacket_weight))
    turns = np.r_[np.linspace(16, -180, 19), np.linspace(-190, -284, 9)]
    path, out = around(cloth_, turns, 1.262 - .016 * np.sin(np.radians(turns)) + .004)
    f.add(ribbon(path, out, .0135, .0032, 44), strap, (40, 300), weight=hold)
    for turn_, z_, lean in ((-20, 1.273, 0), (-9, 1.381, .50)):
        p, way = around(cloth_, [turn_], [z_])
        x = np.cross(way[0], V(0, 0, 1))
        y = np.cross(x, way[0])
        x, y = x * math.cos(lean) + y * math.sin(lean), y * math.cos(lean) - x * math.sin(lean)
        a = np.linspace(0, 2 * math.pi, 13)
        ring = p[0] + way[0] * .0060 + x * (np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .6 * .0130)[:, None] + y * (np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .6 * .0180)[:, None]
        f.add(tube(np.c_[a, ring, np.full((13, 2), .0026)], 13, 5, tuple(way[0])), plain("C9A45C", .4), (60, 16), weight=hold)


def rolls(f):
    """Sleeves turned up twice above the elbow."""
    for s in (-1, 1):
        t = CUFF + np.array([-.030, -.052, -.056, -.050, -.032, -.026, -.014, .006, .012, .006, -.010])
        out = np.array([-.0020, .0020, .0070, .0100, .0098, .0078, .0108, .0105, .0070, -.0010, -.0080])
        a = 2 * math.pi * np.arange(20) / 20
        g = surround(sleeve, t, a, out[:, None] + .0020 * np.sin(a * 3 + t[:, None] * 60 + s)) * [s, 1, 1]
        core = np.stack([np.interp(t, sleeve.t, sleeve.p[:, k]) for k in range(3)], 1) * [s, 1, 1]

        def paint(h, w):
            c, bump, r, m = two_tone(TEAL, TEAL_DARK, 4, s)(h, w)
            v = np.mgrid[:h, :w][0] / h
            c = ink(c, np.abs(v - .50) < .030, TEAL_DARK, .9)
            return ink(c, np.abs(v - .76) < .035, CREAM, .9), bump, r, m
        f.add(faced(g, core[:, None], True), paint, (230, 100), caps=(False, False), weight=one(jacket_weight))


def wrists(f):
    """Leather wrist guards with a raised rim and two straps."""
    start = length(elbow - shoulder) * .55
    for s in (-1, 1):
        t = start + length(wrist - elbow) * np.array([.47, .475, .50, .62, .76, .90, .925, .93]) - .004
        out = np.array([-.001, .0052, .0062, .0048, .0046, .0052, .0062, -.001])
        a = 2 * math.pi * np.arange(18) / 18
        core = np.stack([np.interp(t, bare.t, bare.p[:, k]) for k in range(3)], 1) * [s, 1, 1]
        on = one(skin_arm_weight)
        f.add(faced(surround(bare, t, a, out[:, None]) * [s, 1, 1], core[:, None], True), guard_paint, (230, 130), caps=(False, False), weight=on)
        for k in (.58, .80):
            m = start + length(wrist - elbow) * k
            ring = surround(bare, m + np.array([-.0070, -.0060, .0060, .0070]), a, np.array([.0040, .0088, .0088, .0040])[:, None]) * [s, 1, 1]
            core = np.stack([np.interp(m + np.zeros(4), bare.t, bare.p[:, i]) for i in range(3)], 1) * [s, 1, 1]
            f.add(faced(ring, core[:, None], True), strap_paint(HIDE_DARK, "1F120A"), (150, 20), caps=(False, False), weight=on)


def guard_paint(h, w):
    v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
    n = noise(h, w, 6, 4, 3)
    c = rgb(HIDE) * (.90 + .16 * n)[..., None]
    c = ink(c, np.clip((np.sin(u * 2 * math.pi + 1.0) - .25) * 8, 0, 1), HIDE_DARK, .40)
    return ink(c, np.minimum(v, 1 - v) < .16, HIDE_DARK, .6), n - (np.abs(np.minimum(v, 1 - v) - .17) < .02), .62, 0


def knee_plate(f):
    """Three steel lames over the left knee, held by two straps."""
    axis = (.107, .004)
    cloth_ = lambda p: trousers(p) - .0020  # noqa: E731
    hold = one(lambda p: leg_weight(p))
    for z0, z1, lift, wide in ((.536, .600, .0015, 50), (.410, .478, .0015, 50), (.458, .556, .0060, 60)):
        v, u = np.meshgrid(np.linspace(0, 1, 6), np.linspace(-1, 1, 11), indexing="ij")
        spread = wide * (1 - (.50 * np.abs(2 * v - 1) ** 1.6 if wide == 60 else .40 * (v if z0 > .5 else 1 - v) ** 1.5))
        z = z0 + (z1 - z0) * v + .013 * (1 - np.abs(u) ** 1.2) * (2 * v - 1)
        # The plate is stiff: it follows the mean of the cloth and not its folds.
        p, way = around(cloth_, u * spread, z, axis, .10)
        far = np.einsum("ni,ni->n", p - np.c_[np.full(len(p), axis[0]), np.full(len(p), axis[1]), z.ravel()], way).reshape(6, 11)
        for _ in range(4):
            far = np.maximum(far, (np.pad(far, 1, "edge")[:-2, 1:-1] + np.pad(far, 1, "edge")[2:, 1:-1] + np.pad(far, 1, "edge")[1:-1, :-2] + np.pad(far, 1, "edge")[1:-1, 2:]) / 4)
        far = far + lift + (.0070 * np.exp(-(u / .14) ** 2) * np.sin(math.pi * v) ** .6 if wide == 60 else 0)
        g = np.stack([axis[0] + np.sin(np.radians(u * spread)) * far, axis[1] - np.cos(np.radians(u * spread)) * far, z], -1)
        f.add(g, steel_paint, (150, 100), closed=False, thick=.0060, facing=(0, -1, 0), weight=hold)
    for z in (.572, .438):
        turns = np.linspace(38, 322, 15)
        path, out = around(cloth_, turns, np.full(15, z), axis, .10)
        f.add(ribbon(path, out, .0095, .0030, 17), strap_paint(HIDE_DARK, "1F120A"), (26, 150), weight=hold)


def rope_and_block(f):
    """A coil of rope and a wooden block that hang from the sash at his right hip."""
    hold = lambda v: {"Pelvis": .85, "ThighR": .15}  # noqa: E731
    turns, per = 5, 16
    a = np.linspace(0, turns * 2 * math.pi, turns * per + 1)
    k = a / a[-1]
    grow = 1 + .13 * np.sin(a * .37 + 1) + .03 * np.sin(a * 1.3)
    way = V(-.955, -.295, 0)
    side = V(-.295, .955, 0)
    mid = V(-.168, -.062, .925)
    b = a + math.pi / 2
    p = mid + way * (.012 + .009 * np.sin(a * .81) + .010 * k)[:, None] + side * (.040 * grow * np.cos(b) + .006 * np.sin(a * .21))[:, None] + V(0, 0, 1) * (.078 * grow * np.sin(b) - .006 * np.cos(b * 2))[:, None]
    for i in range(turns):
        part = slice(i * per, (i + 1) * per + 1)
        f.add(tube(np.c_[k[part], p[part], np.full((per + 1, 2), .0074)], per + 1, 5, tuple(way)), cord_paint(22), (24, 258), weight=hold)
    # The bight that ties the coil and runs up under the sash.
    for q, low in ((-.006, .972), (.010, .968)):
        path = np.array([mid - way * .012 + side * q + V(0, 0, 1.008 - mid[2]), mid + way * .030 + side * q + V(0, 0, .085), mid + way * .036 + side * q + V(0, 0, low - .035 - mid[2] + .05),
                         mid + way * .010 + side * q + V(0, 0, .046)])
        f.add(tube(np.c_[np.linspace(0, 1, 4), path, np.full((4, 2), .0068)], 8, 5, tuple(side)), cord_paint(16), (26, 110), weight=hold)
    spot, out = V(-.176, .052, .930), V(-.96, .28, 0)
    across = np.cross(out, V(0, 0, 1))
    ring = 2 * math.pi * np.arange(14) / 14
    shape = np.c_[np.sign(np.cos(ring)) * np.abs(np.cos(ring)) ** .75 * .025, np.sign(np.sin(ring)) * np.abs(np.sin(ring)) ** .85 * .040]

    def slab(levels, size, paint, px):
        g = np.array([[spot + out * d + across * x * s_ * size + V(0, 0, 1) * z * s_ * size for x, z in shape] for d, s_ in levels])
        f.add(g, paint, px, weight=hold)
    wood = lambda h, w: (ink(ink(np.ones((h, w, 1)) * rgb("9A6B3F") * (.9 + .2 * noise(h, w, 3, 9))[..., None], np.sin(np.mgrid[:h, :w][1] / w * 40) > .8, "6A4526", .5), np.zeros((h, w)), "000000"), np.zeros((h, w)), .75, 0)  # noqa: E731
    slab([(-.016, .90), (-.013, 1), (-.004, 1), (-.001, .90)], 1, wood, (120, 40))
    slab([(.008, .90), (.011, 1), (.018, 1), (.022, .88)], 1, wood, (120, 40))
    slab([(-.002, .70), (.009, .70)], 1, plain("5A4630", .7), (60, 16))
    slab([(.021, .26), (.026, .24), (.027, .10)], 1, plain("C9A45C", .4), (40, 20))
    path = np.array([spot + out * d + V(0, 0, z) for d, z in ((.004, .030), (.004, .042), (-.003, .056), (-.018, .072))])
    f.add(tube(np.c_[np.linspace(0, 1, 4), path, np.full((4, 2), .0068)], 5, 5), cord_paint(10), (26, 80), weight=hold)


def spear(m):
    """2.15 m, its point along +Z here and +Y in the GLB. The origin lies in the middle of the grip."""
    node, low = dict(node="Spear_R"), -.762

    def round_(keys, paint, px, cols=8, **kw):
        m.surface(tube([(z, 0, 0, z + low, a, b) for z, a, b in keys], len(keys), cols), paint, px, **node, **kw)

    def ash(h, w):
        n, fiber = noise(h, w, 2, 12), noise(h, w, w / 3, 8, 2)
        return rgb("6B4630") * (.82 + .24 * n + .14 * fiber)[..., None], fiber, .6, 0

    def steel(h, w):
        u = (np.arange(w) + .5) / w
        bevel = np.where((u % .5) < .25, 1.0, .62)
        edge = np.minimum(np.abs(u - 0), np.minimum(np.abs(u - .5), np.abs(u - 1))) < .06
        c = rgb("C3CDD2") * (bevel * (.95 + .08 * noise(h, w, 2, 8)))[..., None]
        return ink(c, edge[None] * np.ones((h, 1)), "FAFCFD", .9), np.zeros((h, w)), .35, 0
    round_([(.060, .0150, .0150), (.50, .0155, .0155), (1.10, .0155, .0155), (1.60, .0150, .0150), (1.83, .0140, .0140)], ash, (36, 440))
    round_([(0, .0030, .0030), (.020, .0090, .0090), (.070, .0175, .0175), (.082, .0185, .0185), (.088, .0160, .0160)], plain("8E9AA1", .4), (50, 50))
    for a, b in ((.640, .884), (1.180, 1.400)):
        z = np.linspace(a, b, 19)
        round_(np.c_[z, np.r_[.0158, np.where(np.arange(17) % 2, .0180, .0188), .0158], np.r_[.0158, np.where(np.arange(17) % 2, .0180, .0188), .0158]], cord_paint(14), (46, 170), 7)
    round_([(1.790, .0165, .0165), (1.800, .0185, .0185), (1.838, .0170, .0170), (1.856, .0120, .0100)], plain("8E9AA1", .4), (50, 40))
    blade = [(1.846, .0110, .0085), (1.872, .0180, .0090), (1.905, .0330, .0092), (1.945, .0395, .0090), (1.990, .0360, .0082), (2.045, .0255, .0068), (2.100, .0135, .0048), (2.150, .0004, .0004)]
    round_(blade, steel, (64, 190), 4)
    for s in (-1, 1):
        m.surface(tube([(0, s * .008, 0, 1.838 + low, .0075, .0060), (.5, s * .026, 0, 1.846 + low, .0055, .0048), (1, s * .042, 0, 1.872 + low, .0015, .0015)], 5, 5, (0, 1, 0)), plain("8E9AA1", .4), (30, 24), **node)
        m.surface(tube([(0, s * .006, -.014, 1.800 + low, .0070, .0070), (.3, s * .012, -.022, 1.765 + low, .0120, .0090), (.75, s * .015, -.022, 1.690 + low, .0150, .0095), (1, s * .018, -.020, 1.645 + low, .0060, .0040)], 6, 6), two_tone(TEAL, TEAL_DARK, 3), (40, 70), **node)


# ---------- the resting clip ----------

def frame(a, b):
    """Axes with the first along a and the second as near to b as it can be."""
    x = a / length(a)
    y = b - x * (b @ x)
    y /= length(y)
    return np.stack([x, y, np.cross(x, y)], 1)


def about(axis, degrees):
    return np.array(Matrix.Rotation(math.radians(degrees), 3, axis if isinstance(axis, str) else tuple(axis)))


HOLD = V(-.315, -.200, 1.100)


class Pose:
    """Turns bones in space from their built directions, parents first."""

    def __init__(self, arm):
        self.arm = arm
        self.rest = {b.name: np.array(b.matrix_local.to_3x3()) for b in arm.data.bones}
        self.head = {b.name: np.array(b.head_local) for b in arm.data.bones}
        self.parent = {b.name: b.parent.name if b.parent else None for b in arm.data.bones}
        self.turn, self.at = {}, {}

    def put(self, name, turn=None, at=None):
        up = self.parent[name]
        self.turn[name] = self.turn[up] if turn is None and up else np.eye(3) if turn is None else turn
        self.at[name] = at if at is not None else self.at[up] + self.turn[up] @ (self.head[name] - self.head[up]) if up else self.head[name]

    def limb(self, a, b, end, goal, pole, hinge):
        """Two bones that reach a goal. hinge: the axis of the middle joint in the built pose."""
        start, la, lb = self.at[a], length(self.head[b] - self.head[a]), length(self.head[end] - self.head[b])
        far = goal - start
        d = min(length(far), (la + lb) * .999)
        u = far / length(far)
        x = (d * d + la * la - lb * lb) / (2 * d)
        side = pole - u * (pole @ u)
        joint = start + u * x + side / length(side) * math.sqrt(max(la * la - x * x, 0))
        axis = np.cross(joint - start, goal - joint)
        self.put(a, frame(joint - start, axis) @ frame(self.head[b] - self.head[a], hinge).T)
        self.put(b, frame(goal - joint, axis) @ frame(self.head[end] - self.head[b], hinge).T)

    def key(self, at):
        for name in self.turn:
            bone = self.arm.pose.bones[name]
            m = Matrix((self.turn[name] @ self.rest[name]).tolist()).to_4x4()
            m.translation = self.at[name].tolist()
            up = self.parent[name]
            if up:
                n = Matrix((self.turn[up] @ self.rest[up]).tolist()).to_4x4()
                n.translation = self.at[up].tolist()
                here = (n @ self.arm.data.bones[up].matrix_local.inverted() @ self.arm.data.bones[name].matrix_local).inverted() @ m
            else:
                here = self.arm.data.bones[name].matrix_local.inverted() @ m
            bone.rotation_mode = "QUATERNION"
            q = here.to_quaternion()
            if at and q.dot(bone.rotation_quaternion) < 0:
                q.negate()
            bone.rotation_quaternion = q
            bone.keyframe_insert("rotation_quaternion", frame=at)
            if name == "Pelvis":
                bone.location = here.translation
                bone.keyframe_insert("location", frame=at)


def idle(pose, t):
    """His weight rests on the right leg, the hip pushed out, the chest turned against it; the left leg is slack."""
    w = lambda k=1, o=0.0: math.sin(2 * math.pi * (k * t + o))  # noqa: E731
    breath, sway = w(1), w(1, .25)
    pose.put("Root")
    pose.put("Pelvis", about("Z", 8) @ about("Y", 5.0 + .5 * sway) @ about("X", -2), pose.head["Pelvis"] + V(-.034 - .003 * sway, -.004, -.014 - .0015 * w(2)))
    pose.put("Spine", about("Z", 2) @ about("Y", -.5) @ about("X", 1.5 - .5 * breath))
    chest = about("Z", -8 + .5 * sway) @ about("Y", -4.6 - .4 * sway) @ about("X", 4.0 - 1.3 * breath)
    pose.put("Chest", chest)
    pose.put("Neck", about("Z", 2) @ about("Y", 1.0) @ about("X", 7 - .4 * breath))
    pose.put("Head", about("Z", 8 + 1.2 * w(1, .1)) @ about("Y", 4.0 + .6 * w(1, .35)) @ about("X", .5 - .4 * breath))
    # Legs: the feet stay where they are.
    for s, tag, foot_at, toe in ((1, "L", V(.150, -.070, .088), 24), (-1, "R", V(-.082, .020, .088), -14)):
        pose.put("Thigh" + tag)
        out = about("Z", toe)
        pose.limb("Thigh" + tag, "Calf" + tag, "Foot" + tag, foot_at, out @ V(0, -1, 0), V(1, 0, 0))
        pose.put("Foot" + tag, out)
        pose.put("Toe" + tag, out)
    up = .5 + .5 * breath
    for s, tag in ((1, "L"), (-1, "R")):
        pose.put("Clavicle" + tag, chest @ about("Y", s * (5 - 1.4 * up)))
        pose.put("Arm" + tag)
        fwd = V(0, -1, 0)
        rest_hand = frame(along * [s, 1, 1], fwd)
        if s > 0:
            goal = pose.at["ArmL"] + V(.118 + .002 * sway, -.085 - .003 * breath, -.520)
            pose.limb("ArmL", "ForearmL", "HandL", goal, V(.45, .9, 0), np.cross(elbow - shoulder, fwd))
            lower = goal - pose.at["ForearmL"]
            hand_ = frame(lower / length(lower) + V(-.05, .02, -.35), V(-.25, -1, 0)) @ rest_hand.T
            curls = (22, 34, 10)
        else:
            # The fist round the upright spear.
            goal = HOLD + V(-.041, .071, .006)
            pose.limb("ArmR", "ForearmR", "HandR", goal, V(-.45, .65, -.75), np.cross((elbow - shoulder) * [-1, 1, 1], fwd))
            hand_ = frame(V(.10, -.98, -.12), V(0, .12, 1)) @ rest_hand.T
            curls = (70, 84, 40)
        pose.put("Hand" + tag, hand_)
        # Fingers turn about the line across the palm, the thumb about the hand.
        across = hand_ @ fwd
        axis = -across * s
        pose.put("Fingers" + tag, about(axis, curls[0]) @ hand_)
        pose.put("Tips" + tag, about(axis, curls[0] + curls[1]) @ hand_)
        pose.put("Thumb" + tag, about(hand_ @ (along * [s, 1, 1]), s * curls[2] * .6) @ about(axis, curls[2] * .8) @ hand_)
    for i, name in enumerate(sash):
        for k in (1, 2, 3):
            swing = k * (1.0 + .4 * i)
            pose.put(f"{name}{k}", about("X", (-11, -5)[i] + (6 if k > 1 else 0) + swing * w(1, -.06 * k - .1 * i)) @ about("Y", -5 + .6 * swing * w(1, .2 - .06 * k)) @ about("Z", 7))


class Cloth(Sculpt):
    """One material with a 1024 colour picture and a 512 one for the folds."""

    def _wire(self):
        tree = self.material.node_tree
        shader = tree.nodes["Principled BSDF"]
        shader.inputs["Roughness"].default_value = .82
        for name, pixels, data in (("color", self.color, False), ("normal", self.bump, True)):
            node = tree.nodes.new("ShaderNodeTexImage")
            node.image = self._image(self.name + " " + name, pixels, data)
            if not data:
                tree.links.new(node.outputs[0], shader.inputs["Base Color"])
                continue
            bump = tree.nodes.new("ShaderNodeNormalMap")
            tree.links.new(node.outputs[0], bump.inputs["Color"])
            tree.links.new(bump.outputs[0], shader.inputs["Normal"])

    def _image(self, name, pixels, data):
        if data:
            n = self.size // 4
            pixels = pixels.reshape(n, 4, n, 4, 4).mean((1, 3))
            image = bpy.data.images.new(name, n, n, alpha=False)
            image.colorspace_settings.name = "Non-Color"
            image.pixels.foreach_set(pixels.astype(np.float32).ravel())
            image.pack()
            return image
        return super()._image(name, pixels, data)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    f = Figure("Rival", None, one(jacket_weight))
    f.m = Cloth("Rival")
    Face(f).build()
    hair = hairdo(f)
    throat(f)
    for piece in (collar, band, piping, hem, girdle, harness, rolls, wrists, knee_plate, rope_and_block):
        piece(f)
    solid = f.m.solid
    solid(jacket, V(-.44, -.17, 1.02), V(.44, .16, 1.50), .0230, jacket_paint, (580, 440), jacket_weight,
          lambda p: (p[:, 2] > 1.045) & (p[:, 2] < 1.482) & (torso(p) > -.004))
    solid(shirt, V(-.10, -.15, 1.03), V(.10, .02, 1.47), .0200, shirt_paint, (190, 258), body_weight, lambda p: (p[:, 1] < -.035) & (p[:, 2] > 1.05) & (np.abs(p[:, 0]) < .082))
    solid(trousers, V(-.22, -.14, .34), V(.22, .18, 1.04), .0285, trouser_paint, (430, 440), leg_weight, lambda p: (p[:, 2] > .355) & (p[:, 2] < 1.02))
    solid(boot, V(-.20, -.23, -.01), V(.20, .10, .42), .0185, boot_paint, (430, 440), boot_weight)
    for s in (-1, 1):
        def box(low, high_):
            return (low, high_) if s > 0 else (V(-high_[0], *low[1:]), V(-low[0], *high_[1:]))
        f.m.unshaded.append(len(f.m.rects))
        solid(hand, *box(V(.450, -.10, .751), V(.664, .06, 1.016)), .0050, hand_paint, (280, 258), hand_weight, lambda p: hand_frame(p)[:, 0] > -.052, most=1200, chart=hand_chart)
        f.m.unshaded.append(len(f.m.rects))
        solid(arm_field, *box(V(.22, -.08, .936), V(.56, .09, 1.336)), .0190, arm_paint, (200, 190), skin_arm_weight)
    f.m.at = V(3, 0, 0)
    spear(f.m)
    f.m.at = np.zeros(3)
    objects = f.m.build({"Spear_R": (3.0, 0, 0)}, samples=48)
    body, weapon = objects["Body"], objects["Spear_R"]
    hair.shade(body.data, f.throat)
    for name, z in (("Grip_R", 0), ("Base_R", 1.850 - .762), ("Tip_R", 2.150 - .762)):
        spot = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(spot)
        spot.parent, spot.location = weapon, (0, 0, z)
    skeleton = rig("Rival rig", joints())
    body.name, body.parent = "Rival", skeleton
    modifier = body.modifiers.new("Armature", "ARMATURE")
    modifier.object = skeleton
    unknown = {g.name for g in body.vertex_groups} - {b.name for b in skeleton.data.bones}
    assert not unknown, unknown
    assert all(v.groups for v in body.data.vertices)
    most = max(sum(g.weight > 1e-4 for g in v.groups) for v in body.data.vertices)
    bpy.context.scene.render.fps = FPS
    pose = Pose(skeleton)
    skeleton.animation_data_create()
    skeleton.animation_data.action = bpy.data.actions.new("idle")
    last = FPS * SECONDS
    for at in range(0, last + 1, 4):
        idle(pose, at / last)
        pose.key(at)
    bpy.context.scene.frame_start, bpy.context.scene.frame_end = 0, last
    # The spear stands on the ground beside him, held at breast height by the upper wrap.
    weapon.location = (HOLD[0], HOLD[1], .762)
    out = root / "docs/demos/floor-024/rival.glb"
    export(out, animations=True)
    count = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)  # noqa: E731
    heights = [v.co.z for v in body.data.vertices]
    print("PARTS:", [len(p["corners"]) for p in f.m.solids])
    print("RIVAL:", count(body), "body,", count(weapon), "spear triangles,", out.stat().st_size, "bytes,", len(skeleton.data.bones), "bones,", most, "weights,", SECONDS, "s idle,",
          round(min(heights), 3), "to", round(max(heights), 3), "m")
    assert count(body) <= 38000 and count(weapon) <= 1200 and out.stat().st_size <= 2_000_000 and most <= 4
    assert abs(min(heights)) < .006 and 1.75 < max(heights) < 1.80


if __name__ == "__main__":
    main()
