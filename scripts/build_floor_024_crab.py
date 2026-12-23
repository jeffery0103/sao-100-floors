"""The saw-brow marsh crab of floor 24, after sheets/crab.png. Axes as in glTF: X to the crab's left, Y up, +Z forward, metres.

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_crab.py     (add `-- shape` for the resting shape without clips)
Every plate and limb is a closed piece of its own that hangs on one joint; round inner balls keep the joints shut. Only the picture is shared.
"""
import sys
from pathlib import Path

import numpy as np
from mathutils import kdtree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from floor_024_creature import Atlas, Part, area, curve, ease, gather, jpeg, length, mix, rgb, stroke, teeth, unit  # noqa: E402
from floor_024_crab_motion import BIG, JOINTS, LEGS, RIG, SMALL, WORK, write  # noqa: E402
from floor_024_rig import four  # noqa: E402

FINE = True
TAU = 2 * np.pi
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


def segment(a, b, rows, out, chart, joint, name="Leg", around=10, bow=0.0, square=1.0):
    """A limb plate from a to b. rows: (place along, half width, height above, height below). `out` is the side that carries the colour; v = .5 lies there."""
    a, b, rows = np.asarray(a, float), np.asarray(b, float), np.array(thin(rows), float)
    way = unit(b - a)
    out = unit(out - way * (out @ way))
    side, n = np.cross(way, out), around if FINE else max(4, around // 2)
    turn = np.arange(n) / n * TAU - np.pi / 2
    c, s = (np.sign(f) * np.abs(f) ** square for f in (np.cos(turn), np.sin(turn)))
    ring = [a + (b - a) * t + out * bow * 4 * t * (1 - t) + side * w * c[:, None] + out * (np.where(s > 0, hi, lo) * s)[:, None] for t, w, hi, lo in rows]
    return tube(ring, chart, np.clip(rows[:, 0], 0, 1), joint, name)


def ball(centre, radius, joint, around=8):
    """The inner ball that fills a joint."""
    rows, n = (5, around) if FINE else (4, 5)
    a, b = np.linspace(.12, np.pi - .12, rows), np.arange(n) / n * TAU
    ring = [np.asarray(centre) + radius * np.c_[np.sin(t) * np.cos(b), np.full(n, np.cos(t)), np.sin(t) * np.sin(b)] for t in a]
    return tube(ring, "ball", np.linspace(0, 1, rows), joint, "Ball")


# ---------- shell ----------
# Left half of the rim, brow to tail: x, height, z.
RIM = np.array([(0, .553, .565), (.14, .553, .558), (.28, .556, .520), (.415, .560, .425), (.550, .532, .270), (.648, .500, .105), (.706, .484, .030), (.640, .468, -.040), (.530, .430, -.265), (.375, .398, -.440), (.200, .384, -.535), (0, .380, -.560)])
CROWN = np.array([0, .738, .08])
EYE = JOINTS["eyeL"]


def rim(u):
    return curve(RIM, u)


def dome(u, t):
    """Top of the shell: u along the rim from brow to tail, t from the crown out to the rim."""
    u, t = np.broadcast_arrays(np.asarray(u, float), np.asarray(t, float))
    edge = rim(u.ravel()).reshape(u.shape + (3,))
    p = CROWN + (edge - CROWN) * t[..., None]
    p[..., 1] = edge[..., 1] + (CROWN[1] - edge[..., 1]) * (1 - t ** 2.15)
    x, z = p[..., 0], p[..., 2]
    r = np.hypot(x - EYE[0], (z - EYE[2]) * 1.1)
    p[..., 1] += .020 * np.exp(-((r - .085) / .03) ** 2) - .036 * np.exp(-(r / .05) ** 2)  # a socket with a raised edge for each eye
    p[..., 1] -= .012 * np.exp(-(x / .05) ** 2) * ease(.28, .46, z)  # the brow is notched in the middle
    p[..., 1] += .016 * np.exp(-((x - .26) / .10) ** 2 - ((z + .02) / .22) ** 2)
    return p


def build_shell():
    us = np.r_[np.linspace(0, .42, 15), np.linspace(.42, 1, 15)[1:]] if FINE else np.linspace(0, 1, 13)
    ts = np.array([.0, .16, .31, .44, .55, .65, .74, .82, .89, .95, 1]) if FINE else np.array([0, .34, .62, .85, 1])
    g = dome(us[:, None], ts[None])
    g[:, 0] = g[0, 0]
    inward = unit((CROWN - g[:, -1]) * [1, 0, 1])
    g = np.concatenate([g, np.stack([g[:, -1] + inward * a + UP * b for a, b in ((-.006, -.012), (.004, -.026), (.05, -.030))], 1)], 1)
    g[[0, -1], :, 0] = 0
    part, k, cols = Part("Shell"), len(ts), g.shape[1] - 1
    part.grid(g, "shell")
    for i, f in enumerate(part.f):
        row, col = divmod(i, cols)
        if col >= k - 1:  # the rounded lip takes a strip along the rim
            part.chart[i] = "lip"
            part.uv[i] = np.array([(us[row + a], (col - k + 1 + b) / 3) for a, b in ((0, 0), (0, 1), (1, 1), (1, 0))])
        else:  # the half shell seen from above
            p = np.array([part.p[c] for c in f])
            part.uv[i] = np.clip(np.c_[p[:, 0] / .72, (p[:, 2] + .58) / 1.16], 0, 1)
    return hang(part.faced(lambda c: c - [0, .40, 0]).mirrored(), "body", "Shell")


# The soft side below, as rings from the lip inwards and down: share of the rim, share of the belly oval, height.
BELLY = np.array([(.985, 0, 0), (.86, .02, .465), (.78, .50, .425), (.71, .90, .345), (.62, 1, .270), (.48, 1, .215), (.26, 1, .192), (0, 1, .186)])


def under(u, s):
    """Surface of the body below the shell: u along the rim, s from the lip (0) to the keel (1)."""
    u, s = np.broadcast_arrays(np.asarray(u, float), np.asarray(s, float))
    shape, u, s = u.shape, u.ravel(), s.ravel()
    edge = rim(u)
    a = np.arctan2(edge[:, 0], edge[:, 2])
    k, e, h = (np.interp(s * 7, np.arange(8), BELLY[:, i]) for i in range(3))
    h = np.where(s < 1 / 7, edge[:, 1] - .014 + (.465 - edge[:, 1] + .014) * np.clip(s * 7, 0, 1) * .9, h)
    oval = np.c_[np.sin(a) * .278 * k / .58, h, (np.cos(a) * .405 + .015) * k / .58]
    return (np.c_[edge[:, 0] * k, h, edge[:, 2] * k] * (1 - e)[:, None] + oval * e[:, None]).reshape(shape + (3,))


def build_under():
    us, s = (np.linspace(0, 1, 15), np.linspace(0, 1, 8)) if FINE else (np.linspace(0, 1, 8), np.array([0, 2, 4, 7]) / 7)
    g = under(us[:, None], s[None])
    g[[0, -1], :, 0] = 0
    g[:, -1] = g[:, -1].mean(0) * [0, 1, 1]
    part = Part("Under")
    part.grid(g, "under", u=us, v=s)
    return hang(part.faced(lambda c: c - [0, .48, 0]).mirrored(), "body", "Under")


def plates():
    """The breast plates: swollen tiles, two in the middle and two on each flank, in rows."""
    out, n = [], 5 if FINE else 3
    for i, (u0, u1), cuts in ((0, (0, .105), (.27, .45, .66, .90)), (1, (.105, .225), (.27, .45, .66, .90)), (2, (.225, .36), (.28, .52, .80))):
        for j, (s0, s1) in enumerate(zip(cuts, cuts[1:])):
            p = under(np.linspace(u0, u1, n)[:, None], np.linspace(s0, s1, n)[None])
            x, y = np.linspace(-1, 1, n)[:, None], np.linspace(-1, 1, n)[None]
            high = (1 - np.abs(x) ** 3) * (1 - np.abs(y) ** 3) * .026 - .004
            p = p + unit(unit(p - [0, .34, 0]) + [0, -.25, .2]) * high[..., None]
            if i == 0:
                p[0, :, 0] = 0
            for k in (1, -1):
                part = Part("Plate")
                part.grid(p * [k, 1, 1], f"plate{(i + j) % 2}")
                out.append(hang(part.faced(lambda c: c - [0, .40, 0]), "body", "Plate"))
    return out


def saw():
    """The saw of the brow: spindles with a point at both ends, standing off at the sides."""
    out, dice, count = [], np.random.default_rng(5), 11
    line = np.linspace(0, .5, 300)
    for i in range(count):
        x = (i + .5) / count * .43
        at = rim(np.interp(x, rim(line)[:, 0], line))[0]
        ahead = unit((at - CROWN) * [1, 0, 1])
        high, low = .052 + .010 * dice.random() + .022 * (i == count - 1), .058 + .016 * dice.random()
        mid, splay, w = at + ahead * .018 - UP * .040, .05 + .45 * (i / count) ** 2, .0165 + .002 * dice.random()
        low -= .014 * (i == count - 1)  # clear of the upper arm below
        top, end = mid + UP * high + ahead * .014 + [splay * high * .55, 0, 0], mid - UP * low - ahead * .004 - [splay * low * .35, 0, 0]
        rows = ((0, .001, .001, .001), (.22, w * .62, w * .6, w * .6), (.48, w, w, w), (.76, w * .66, w * .62, w * .62), (1, .001, .001, .001))
        for k in (1, -1):
            out.append(segment(top * [k, 1, 1], end * [k, 1, 1], rows, ahead * [k, 1, 1], "tooth", "body", "Tooth", around=6, bow=.016))
    return out


def bar():
    """The gum behind the teeth and the dark gap above and below it."""
    us = np.linspace(0, .262, 10 if FINE else 6)
    at = rim(us)
    ahead = unit((at - CROWN) * [1, 0, 1])
    g = np.stack([at + ahead * a + UP * b for a, b in ((-.02, -.018), (-.004, -.026), (.010, -.034), (.012, -.048), (.000, -.058), (-.035, -.075), (-.09, -.098))], 1)
    g[0, :, 0] = 0
    end = at[-1] - UP * .03 - ahead[-1] * .04
    g[-1] = end + (g[-1] - end) * .12
    part = Part("Bar")
    part.grid(g, "bar")
    return hang(part.faced(lambda c: c - [0, .55, 0]).mirrored(), "body", "Bar")


# ---------- barnacles, eyes, mouth ----------
BARNACLES = ((.150, -.015, .030), (.190, -.060, .043), (.252, -.085, .050), (.312, -.140, .046), (.362, -.195, .044), (.402, -.250, .036), (.425, -.305, .030), (.410, -.358, .022),
             (.238, .000, .034), (.292, .022, .030), (.335, .045, .027), (.205, -.130, .024), (.300, -.215, .022))


def barnacles():
    out, dice, m = [], np.random.default_rng(11), 8 if FINE else 5
    for i, (x, z, r) in enumerate(BARNACLES if FINE else BARNACLES[:10]):
        _, n, high = seen(np.array([x]), np.array([z]))
        at, lean = np.array([x, high[0], z]), unit(n[0] + [.10, .1, -.15] + .25 * (dice.random(3) - .5))
        a = unit(np.cross(lean, AHEAD))
        b, t = np.cross(lean, a), np.arange(m) / m * TAU + dice.random()
        rows = ((1.0, -.25), (1.12, .35), (.92, .85), (.52, 1.08), (.30, 1.05), (.22, .80)) if FINE else ((1.0, -.25), (1.1, .5), (.5, 1.05))
        bump = r * (1 + .10 * np.sin(t * 3 + i) + .12 * (dice.random(m) - .5))
        ring = [at + lean * r * h + (a * np.cos(t)[:, None] + b * np.sin(t)[:, None]) * (w * bump)[:, None] for w, h in rows]
        for k in (1, -1):
            out.append(tube([q * [k, 1, 1] for q in ring], "barnacle", np.linspace(0, 1, 6) if FINE else np.array([0, .3, .68]), "body", "Barnacle"))
    return out


def eyes():
    out = []
    for s, k in (("L", 1), ("R", -1)):
        foot = JOINTS["eye" + s]
        head = foot + [.047 * k, .128, .014]
        rows = ((-.15, .020, .020, .020), (.0, .021, .021, .021), (.28, .0165, .0165, .0165), (.60, .020, .020, .020), (.80, .028, .028, .028))
        out.append(segment(foot, head, rows, AHEAD, "stalk", "eye" + s, "Eye", around=8))
        # An upright egg, its picture is what one sees from the front.
        a, b = np.linspace(.02, np.pi - .02, 8 if FINE else 6), np.arange(12 if FINE else 8) / (12 if FINE else 8) * TAU
        q = [np.c_[np.sin(t) * np.cos(b), np.sin(t) * np.sin(b), np.full(len(b), np.cos(t))] for t in a]
        look = unit(np.array([.30 * k, .05, 1.0]))
        side = unit(np.cross(UP, look))
        part = tube([head + (r * [.037, .050, .036]) @ np.stack([side, np.cross(look, side), look]) for r in q], "eye", a / np.pi, "eye" + s, "Eye")
        flat = np.r_[np.concatenate(q), [[0, 0, 1], [0, 0, -1]]]
        part.uv = [.5 + .5 * flat[list(f)][:, :2] * [k, 1] for f in part.f]
        out.append(part)
    return out


def mouth():
    """Two dark jaws below the saw and a pair of pale feelers with two members each, which brush the food inwards."""
    out = []
    for s, k in (("L", 1), ("R", -1)):
        m, a = np.array([k, 1, 1]), JOINTS["jaw" + s]
        out.append(segment(a + m * [.035, .03, -.02], a + m * [-.046, -.048, .035], ((0, .018, .02, .02), (.15, .034, .034, .03), (.55, .032, .030, .026), (.85, .016, .016, .014), (1, .002, .002, .002)), UP * .2 + AHEAD, "jaw", "jaw" + s, "Mouth", around=8))
        a, b = JOINTS["palp" + s], JOINTS["palp" + s] + m * [-.012, .082, .022]
        out.append(segment(a, b, ((-.12, .012, .012, .012), (.05, .027, .020, .016), (.55, .030, .022, .016), (.92, .024, .018, .014), (1.02, .012, .010, .008)), AHEAD - UP * .1, "palp", "palp" + s, "Mouth", around=8))
        out.append(segment(b, b + m * [-.048, .010, .030], ((-.15, .010, .010, .010), (.1, .019, .016, .014), (.55, .016, .014, .012), (.9, .009, .009, .008), (1, .002, .002, .002)), AHEAD + UP * .6, "palp", "palp" + s, "Mouth", around=6))
    return out


# ---------- walking legs ----------

def leg(i, s, k):
    """Hip socket, thigh, knee ball, knee cap with shin, claw-shaped toe."""
    hip, knee, ankle, tip = (np.array(p) * [k, 1, 1] for p in LEGS[i])
    away = unit((tip - hip) * [1, 0, 1])
    out, down = UP + .35 * away, away + .25 * UP
    A, B, C = (f"leg{i + 1}{n}{s}" for n in "ABC")
    big = (1.08, 1.15, 1.15, 1.04)[i]
    sc = lambda rows: [(t, w * big, h * big, l * big) for t, w, h, l in rows]  # noqa: E731
    way, toe = unit(ankle - knee), unit(tip - ankle)
    return [segment(hip - (knee - hip) * .25, hip + (knee - hip) * .20, sc(((0, .030, .030, .030), (.25, .046, .046, .046), (.7, .052, .050, .050), (.92, .046, .044, .044), (1.0, .030, .030, .030))), out, "coxa", "body", "Coxa", around=8),
            segment(hip, knee, sc(((.04, .022, .024, .024), (.10, .034, .036, .036), (.30, .042, .048, .046), (.62, .046, .054, .048), (.86, .045, .052, .044), (.97, .038, .042, .038), (1.03, .020, .024, .022))), out, "thigh", A, around=10, square=.88, bow=.012),
            ball(hip, .042 * big, "body", 6), ball(knee, .036 * big, B, 7),
            segment(knee - way * .030, ankle, sc(((0, .020, .026, .018), (.07, .038, .044, .030), (.24, .048, .052, .036), (.335, .049, .052, .038), (.345, .043, .044, .036), (.62, .044, .044, .036), (.90, .041, .040, .034), (1.0, .034, .034, .030), (1.02, .020, .020, .018))), down, "shin", B, around=10, square=.88),
            segment(ankle - toe * .016, tip, sc(((0, .020, .022, .020), (.05, .031, .034, .028), (.22, .032, .035, .028), (.48, .026, .029, .023), (.75, .0175, .020, .016), (.93, .010, .011, .010), (1.0, .004, .004, .004))), down, "toe", C, "Toe", around=8, bow=.024, square=.9)]


# ---------- the claws ----------
# Stations from the wrist to the tip: back edge (c, l), biting edge (c, l), half thickness. l runs along the hand, c towards the open side.
def px(x, y):
    """Big claw, read off the front view of the sheet (crop of 2.8)."""
    return (x - 170) * 1.02 / 871, (600 - y) * 1.02 / 871


def qx(x, y):
    """Small claw, read off the side view."""
    return (y - 545) * 1.06 / 871, (618 - x) * 1.06 / 871


HOOK = [(px(128, 640), px(200, 600), .042), (px(66, 605), px(222, 560), .078), (px(34, 540), px(226, 515), .092), (px(30, 468), px(212, 478), .094), (px(46, 396), px(212, 440), .088), (px(88, 303), px(244, 365), .076),
        (px(152, 226), px(284, 295), .064), (px(240, 150), px(334, 220), .052), (px(335, 90), px(400, 148), .039), (px(435, 56), px(462, 104), .026), (px(490, 64), px(502, 92), .013), (px(525, 88), px(526, 91), .002)]
THUMB = [(px(205, 550), px(172, 505), .034), (px(252, 536), px(200, 482), .046), (px(288, 498), px(246, 456), .038), (px(316, 452), px(290, 426), .026), (px(332, 415), px(318, 402), .013), (px(338, 393), px(337, 391), .002)]
HOOK2 = [(qx(612, 515), qx(616, 570), .030), (qx(580, 466), qx(588, 600), .056), (qx(530, 448), qx(528, 606), .066), (qx(482, 448), qx(478, 590), .064), (qx(448, 455), qx(446, 528), .054), (qx(400, 462), qx(400, 522), .044),
         (qx(345, 474), qx(350, 520), .034), (qx(300, 495), qx(310, 525), .022), (qx(272, 518), qx(280, 534), .011), (qx(258, 541), qx(259, 543), .002)]
THUMB2 = [(qx(490, 590), qx(486, 540), .030), (qx(452, 608), qx(450, 548), .042), (qx(400, 618), qx(398, 570), .036), (qx(345, 615), qx(350, 583), .026), (qx(300, 600), qx(310, 582), .015), (qx(258, 580), qx(259, 578), .002)]


def blade(stations, frame, at, chart, joint, around):
    """A claw half between its back edge and its biting edge. v = .5 is the back, 0 the bite."""
    n = around if FINE else 6
    q, r, ring = np.cos(np.arange(n) / n * TAU), np.sin(np.arange(n) / n * TAU), []
    for (c0, l0), (c1, l1), w in thin(stations) if len(stations) > 7 else stations:
        back, bite = np.array([c0, 0, l0]), np.array([c1, 0, l1])
        side = np.sign(r) * np.abs(r) ** .85 * (1 - .22 * np.maximum(q, 0)) * w  # flatter towards the bite
        ring.append(at + ((back + bite) / 2 + (bite - back) / 2 * q[:, None] + np.outer(side, [0, 1.0, 0])) @ frame)
    t = np.r_[0, np.cumsum(length(np.diff([np.mean(r, 0) for r in ring], axis=0)))]
    return tube(ring, chart, t / t[-1], joint, "Claw")


def bites(stations, frame, at, joint, count, first, last, size, wide=.40, chart="tooth"):
    """Saw teeth along the biting edge between two places of it, smaller towards the tip. wide: half their base along the edge."""
    line = curve([(c1, 0, l1, c1 - c0, 0, l1 - l0) for (c0, l0), (c1, l1), _ in stations], np.linspace(0, 1, 200))
    out, count = [], count if FINE else (count + 1) // 2
    for i in range(count):
        k = int((first + (last - first) * (i + .5) / count) * 199)
        ahead = unit(line[min(k + 3, 199), :3] - line[k - 3, :3])
        way, root = unit(unit(line[k, 3:]) + ahead * .2), line[k, :3]
        big = size * (1 - .5 * i / count) * (1 + .18 * (i % 2)) * (1 if FINE else 1.4)
        rows = [(t, big * w, big * w * wide / .40, big * w * wide / .40) for t, w in ((0, .40), (.45, .30), (1, .01))]
        out.append(segment(at + (root - way * big * .35) @ frame, at + (root + way * big) @ frame, rows, ahead @ frame, chart, joint, "Tooth", around=5 if FINE else 8))
    return out


def arm(data):
    """Upper arm, wrist block, hand and movable finger of one claw."""
    s, big, frame = data["side"], data is BIG, data["frame"]
    f = 1.10 if big else .86
    a, b, c = (JOINTS[n + s] for n in ("armA", "armB", "hand"))
    sc = lambda rows: [(t, w * f, h * f, l * f) for t, w, h, l in rows]  # noqa: E731
    out, e = UP + .55 * AHEAD, unit(c - b)
    parts = [segment(a - (b - a) * .24, a + (b - a) * .20, sc(((0, .030, .030, .030), (.2, .058, .058, .058), (.7, .070, .068, .068), (.93, .062, .060, .060), (1, .040, .040, .040))), out, "coxa", "body", "Coxa", around=10),
             segment(a, b, sc(((.02, .030, .034, .030), (.08, .050, .054, .048), (.30, .064, .068, .060), (.60, .074, .080, .066), (.84, .074, .080, .064), (.97, .062, .066, .054), (1.04, .034, .036, .030))), out, "thigh", "armA" + s, "Arm", around=12, square=.88, bow=.014),
             ball(a, .062 * f, "body"), ball(b, .060 * f, "armB" + s),
             segment(b - e * .058 * f, c + e * .028 * f, sc(((0, .030, .034, .030), (.10, .062, .066, .058), (.34, .084, .090, .076), (.62, .088, .094, .080), (.82, .082, .088, .074), (.95, .066, .070, .060), (1, .036, .036, .036))), UP, "wrist", "armB" + s, "Arm", around=12, square=.9),
             ball(c + e * .012, .066 * f, "hand" + s)]
    if big:
        return parts + [blade(HOOK, frame, c, "claw", "hand" + s, 16), blade(THUMB, frame, c, "finger", "finger" + s, 12), *bites(HOOK, frame, c, "hand" + s, 10, .37, .93, .074, .56, "fang"), *bites(THUMB, frame, c, "finger" + s, 7, .28, .93, .022)]
    return parts + [blade(HOOK2, frame, c, "claw2", "hand" + s, 12), blade(THUMB2, frame, c, "finger2", "finger" + s, 10), *bites(HOOK2, frame, c, "hand" + s, 8, .48, .92, .022), *bites(THUMB2, frame, c, "finger" + s, 8, .28, .92, .020)]


# ---------- colours ----------
TEAL, TEAL2, TEAL3 = rgb(78, 94, 95), rgb(51, 62, 66), rgb(103, 119, 119)
CREAM, CREAM2, CREAM3 = rgb(214, 205, 189), rgb(158, 148, 134), rgb(106, 99, 92)
RED, RED2, RED3 = rgb(129, 79, 70), rgb(87, 54, 50), rgb(165, 115, 102)
SHADE = rgb(62, 76, 80)  # second tone of the shell
INK, LINE, WHITE = rgb(24, 31, 35), rgb(212, 212, 200), rgb(250, 248, 240)
GOLD, GOLD2 = rgb(188, 140, 76), rgb(126, 88, 50)


def drawn(f):
    """A picture drawn by hand on (u, v), without looking at the shape."""
    paint = lambda p, n, u, v: f(u, v)  # noqa: E731
    paint.flat = True
    return paint


def edges(c, u, wide=.012, both=True):
    """Ink at the start of a plate, and at its end."""
    k = 1 - ease(wide * .5, wide, u)
    return mix(c, INK, .85 * (np.maximum(k, ease(1 - wide, 1 - wide * .5, u)) if both else k))


def spiral(x, y, turns, size, start, hand=1, width=.005, count=40):
    """A curl that opens outwards from (x, y)."""
    a = np.linspace(0, turns * TAU, count)
    return [(x + np.cos(start + hand * t) * r, y + np.sin(start + hand * t) * r, width * min(1, .55 + i * .06)) for i, (t, r) in enumerate(zip(a, size * (.12 + .88 * a / a[-1])))]


def sweep(points, width, count=40):
    """A line with a thin start and end."""
    c = curve([(x, y, 0) for x, y in points], np.linspace(0, 1, count))
    return [(x, y, width * np.sin(np.pi * (.12 + .80 * i / count)) ** .5) for i, (x, y, _) in enumerate(c)]


TABLE = {}


def seen(x, z):
    """Share of the way to the rim, normal and height, for places of the shell seen from above."""
    if not TABLE:
        u, t = np.meshgrid(np.linspace(0, 1, 320), np.linspace(.004, 1, 170), indexing="ij")
        g = dome(u, t)
        n = unit(np.cross(np.gradient(g, axis=0), np.gradient(g, axis=1)))
        tree = kdtree.KDTree(g.shape[0] * g.shape[1])
        for i, q in enumerate(g.reshape(-1, 3)):
            tree.insert((q[0], q[2], 0), i)
        tree.balance()
        TABLE.update(tree=tree, t=t.ravel(), n=(n * np.sign(n[..., 1:2])).reshape(-1, 3), h=g[..., 1].ravel())
    at = [TABLE["tree"].find((a, b, 0))[1] for a, b in zip(x, z)]
    return TABLE["t"][at], TABLE["n"][at], TABLE["h"][at]


# Pale curls and inked creases of the shell, seen from above: x, z.
CURLS = ([(.400, .255), (.345, .315), (.262, .305), (.232, .225), (.300, .160), (.420, .125), (.500, .020), (.505, -.100), (.455, -.215)], [(.515, .245), (.580, .120), (.585, -.010), (.520, -.200), (.420, -.320), (.290, -.420), (.150, -.480), (.0, -.500)],
         [(.330, -.330), (.235, -.385), (.120, -.370), (.085, -.275), (.140, -.215), (.195, -.255), (.165, -.310)], [(.0, .165), (.070, .185), (.110, .235), (.075, .285), (.0, .262)], [(.0, .205), (.045, .222), (.0, .238)],
         [(.440, .020), (.470, -.030), (.455, -.085), (.420, -.105)], [(.12, .075), (.16, .02), (.135, -.05), (.06, -.08), (.0, -.07)])
CREASES = ([(.0, .47), (.06, .44), (.125, .445), (.20, .41)], [(.085, .45), (.07, .50), (.095, .535)], [(.20, .41), (.27, .40), (.34, .36)], [(.30, .43), (.33, .46)], [(.16, -.06), (.15, -.13), (.17, -.20)], [(.0, .50), (.004, .56)],
           [(.36, .30), (.43, .27), (.50, .20)], [(.50, -.18), (.46, -.21)], [(.10, -.50), (.16, -.47)], [(.05, .33), (.0, .315)])
MARKS = ((.335, -.06, .010), (.395, .075, .009), (.30, -.29, .010), (.46, -.07, .009), (.10, -.20, .008), (.43, .20, .007), (.24, .08, .006))


@drawn
def paint_shell(u, v):
    x, z = u * .72, v * 1.16 - .58
    t, normal, _ = seen(x, z)
    light = normal @ unit(np.array([.0, .93, .30]))
    c = mix(SHADE, TEAL, ease(.66, .69, light + .025 * np.sin(x * 60 + z * 23) * np.sin(z * 41)))
    c = c * (1 + np.outer(ease(.05, .50, -normal[:, 2]), [.42, .38, .28]))  # the rear mostly lies in shade, so both tones are lifted there
    c = mix(c, TEAL3, .55 * ease(.972, .980, light) * ease(.30, .34, np.hypot(x, z + .02)))
    white = np.maximum(stroke(x, z, spiral(.330, .235, 1.0, .042, 1.2, -1, .0030), .003), stroke(x, z, spiral(.405, -.005, .9, .026, .4, 1, .0027), .003))
    for i, line in enumerate(CURLS):
        white = np.maximum(white, stroke(x, z, sweep(line, .0045 if i < 3 else .0034), .003))
    c = mix(c, LINE, .92 * white)
    ink = np.zeros(len(x))
    for line in CREASES:
        ink = np.maximum(ink, stroke(x, z, sweep(line, .0025), .0025))
    r = np.hypot(x - EYE[0], (z - EYE[2]) * 1.05)
    c = mix(c, TEAL2, ease(.062, .058, r))
    c = mix(c, INK, .8 * ease(.040, .036, r))
    ink = np.maximum(ink, .9 * ease(.0035, .0015, np.abs(r - .062)))
    for a, b, s in BARNACLES:  # a shadow under the crust
        c = mix(c, TEAL2 * .75, .8 * ease(s * 1.65, s * 1.45, np.hypot(x - a - .006, z - b + .012)))
    for a, b, s in MARKS:
        d = np.hypot(x - a, (z - b) * 1.5)
        ink = np.maximum(ink, .8 * ease(.003, .0012, np.abs(d - s)))
        c = mix(c, LINE, .5 * ease(s * .7, s * .5, d))
    rag = .965 - .020 * teeth(u * 34, 3)  # the brow is ragged above the saw
    c = mix(c, TEAL2 * .8, ease(rag - .004, rag + .004, t) * (z > .28))
    return mix(c, INK, .85 * np.maximum(ink, ease(.982, .988, t)))


@drawn
def paint_lip(u, v):
    return mix(np.broadcast_to(mix(TEAL, TEAL2, .6), (len(u), 3)), INK, .85 * ease(.30, .5, v))


@drawn
def paint_under(u, v):
    c = mix(CREAM2, CREAM, ease(.30, .315, v + .05 * np.sin(u * 31) + .03 * np.sin(u * 57)))
    c = mix(CREAM3, c, ease(.10, .115, v + .02 * np.sin(u * 40)))
    c = mix(c, INK, ease(.11, .09, u) * ease(.26, .23, v))
    c = mix(c, CREAM3, ease(.58, .60, u) * .55)
    for a in (.40, .52, .64, .76, .88):
        c = mix(c, INK, .7 * stroke(u, v, [(a, .42, .002), (a + .01, .7, .003), (a + .02, .95, .001)], .003))
    return c


def plate(shade):
    @drawn
    def f(u, v):
        c = mix(CREAM, CREAM2, ease(.72 - shade, .74 - shade, v + .10 * np.sin(u * 5 + shade * 20)))
        c = mix(c, CREAM * 1.06, .7 * stroke(u, v, [(.15, .16, .01), (.6, .12, .02), (.8, .16, .005)], .02))
        edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
        return mix(mix(c, CREAM3, .7 * ease(.075, .06, edge)), INK, .9 * ease(.045, .03, edge))
    return f


@drawn
def paint_tooth(u, v):
    d = np.abs(v - .5) * 2
    return mix(mix(CREAM * 1.04, CREAM2, ease(.60, .63, d + .1 * np.sin(u * 9))), CREAM3, .8 * ease(.80, .86, d))


@drawn
def paint_fang(u, v):
    """A tooth of the big claw: one lit and one shaded half, darker where it leaves the claw."""
    c = mix(CREAM * 1.06, CREAM2, ease(.49, .52, v))
    return mix(c, CREAM3, .8 * ease(.315, .285, u))


@drawn
def paint_bar(u, v):
    c = mix(INK, CREAM2, ease(.28, .31, v) * ease(.62, .59, v))
    c = mix(c, CREAM, ease(.33, .35, v) * ease(.50, .48, v))
    c = mix(c, CREAM3, ease(.74, .76, v) * ease(.34, .40, u))
    return mix(c, INK, .75 * ease(.06, .03, np.abs((u * 8 + .5) % 1 - .5)))


@drawn
def paint_barnacle(u, v):
    c = mix(CREAM * 1.03, CREAM2, ease(.52, .56, np.sin(v * TAU + .7) * .30 + (1 - u) * .9 - .05))
    c = mix(c, CREAM3, .75 * ease(.14, .06, np.abs((v * 8 + .25 * np.sin(u * 7)) % 1 - .5) * 2) * ease(.70, .55, u))
    c = mix(c, INK, .8 * ease(.16, .08, u))
    c = mix(c, CREAM3, .8 * ease(.025, .012, np.abs(u - .70)))
    return mix(c, INK, ease(.78, .82, u))


@drawn
def paint_stalk(u, v):
    c = mix(CREAM * [1, .93, .78], GOLD, ease(.30, .55, u + .1 * teeth(v * 9, 2)))
    c = mix(c, GOLD2, ease(.56, .6, np.abs(v - .5) * 2))
    return edges(mix(c, TEAL2, ease(.12, .10, u)), np.abs(u - .12), .02, False)


@drawn
def paint_eye(u, v):
    x, y = u * 2 - 1, v * 2 - 1
    c = mix(GOLD, GOLD2, ease(-.30, -.36, y + .25 * x))
    c = mix(c, GOLD * 1.15, ease(.62, .68, y + .1 * x))
    c = mix(c, INK, ease(1.05, .98, np.hypot(x / .60, (y - .02) / .70)))
    c = mix(c, rgb(84, 56, 36), .9 * ease(.95, .85, np.hypot(x / .42, (y + .30) / .24)))
    c = mix(c, WHITE, ease(1.1, .95, np.hypot((x - .18) / .15, (y - .30) / .20)))
    return mix(c, WHITE, ease(1.1, .9, np.hypot((x + .16) / .08, (y - .22) / .11)))


@drawn
def paint_jaw(u, v):
    return mix(mix(TEAL2, INK, ease(.50, .55, np.abs(v - .5) * 2)), TEAL3, .6 * stroke(u, v, [(.2, .45, .02), (.8, .48, .005)], .02))


def band(top, seed, wide=.035, marks=None):
    """Coloured back over a pale lower side, with an inked border, a lit crest and a shaded flank. v = .5 is the crest."""
    @drawn
    def f(u, v):
        d = np.abs(v - .5) * 2
        wave = top + .035 * np.sin(u * 7 + seed) + .02 * np.sin(u * 17 + seed * 2)
        c = mix(TEAL, TEAL2, ease(0, .02, d - (wave - .22) - .05 * np.sin(u * 4 + seed)))
        c = mix(c, TEAL3, .7 * ease(.10, .07, np.abs(v - .53) * 2) * ease(.14, .2, u) * ease(.84, .74, u))
        c = mix(c, mix(CREAM, CREAM2, ease(.80, .83, d + .03 * np.sin(u * 6))), ease(-.008, .008, d - wave))
        c = mix(c, INK, .8 * ease(.016, .006, np.abs(d - wave)))
        return edges(marks(c, u, v, d) if marks else c, u, wide)
    return f


def shin_marks(c, u, v, d):
    """The seam of the knee cap and pale tongues that run up from the toe."""
    c = mix(c, INK, .85 * ease(.014, .005, np.abs(u - .335 - .02 * np.sin(v * TAU * 2))))
    tongue = .74 + .20 * np.abs(np.sin(v * TAU * 1.5 + .4)) ** 1.5
    c = mix(c, mix(CREAM, CREAM2, ease(.5, .53, d)), ease(tongue, tongue + .015, u))
    return mix(c, INK, .7 * ease(.012, .004, np.abs(u - tongue)))


def wrist_marks(c, u, v, d):
    """A rough golden spot."""
    k = area(u, v, [(.40, .62), (.47, .60), (.56, .63), (.60, .69), (.53, .73), (.44, .71)], .015)
    return mix(c, GOLD * 1.02, .85 * k * (.75 + .25 * np.sign(np.sin(u * 160) * np.sin(v * 130))))


@drawn
def paint_toe(u, v):
    d = np.abs(v - .5) * 2
    c = mix(RED, RED2, ease(.46, .50, d + .06 * np.sin(u * 8)))
    c = mix(c, RED3, .9 * stroke(u, v, [(.10, .54, .010), (.40, .53, .022), (.72, .52, .004)], .012))
    return edges(mix(c, RED2 * .8, ease(.90, .95, u)), u, .035, False)


@drawn
def paint_coxa(u, v):
    d = np.abs(v - .5) * 2
    return edges(mix(mix(CREAM, CREAM2, ease(.35, .39, d + .05 * np.sin(u * 9))), CREAM3, ease(.74, .78, d)), u, .06)


@drawn
def paint_ball(u, v):
    return np.broadcast_to(mix(CREAM2, CREAM3, .6), (len(u), 3))


def claw(big):
    @drawn
    def f(u, v):
        d = np.abs(v - .5) * 2  # 0 at the back edge, 1 at the bite
        border = np.interp(u, [0, .10, .22, .34, .50, .70, .86, 1], [1.2, 1.1, .80, .52, .47, .46, .50, .7]) if big else np.interp(u, [0, .18, .36, .46, .6, .8, 1], [1.2, 1.1, .86, .55, .50, .50, .7])
        border = border + .012 * np.sin(u * 40) + .01 * np.sin(u * 23)
        c = mix(TEAL, TEAL2, np.maximum(ease(0, .015, d - border + .13 + .04 * np.sin(u * 9)), ease(.11, .08, u + .02 * np.sin(v * 12))))
        c = mix(c, TEAL3, .7 * stroke(u, d, [(.16, .06, .010), (.34, .05, .022), (.46, .06, .006)], .012))
        # A red tip with a brushed edge over a pale zone.
        tip = (.60 if big else .56) + .085 * teeth(d * 11, 7) - .03 + .05 * d
        zone = tip - (.085 if big else .07) - .07 * teeth(d * 14, 9)
        c = mix(c, mix(CREAM, CREAM2, .25), ease(0, .006, u - zone) * ease(.02, .05, d) * .9)
        red = mix(mix(RED, RED2, ease(0, .015, d - border + .14)), RED3, .85 * stroke(u, d, [(.68, .12, .006), (.80, .12, .022), (.93, .14, .004)], .012))
        c = mix(c, red, ease(0, .006, u - tip))
        pale = mix(CREAM, CREAM2, np.maximum(ease(0, .02, border + .10 - d) * .8, ease(.90, .93, d)))
        pale = mix(pale, RED, ease(0, .008, u - .90 - .05 * teeth(d * 9, 4)))
        c = mix(c, pale, ease(-.006, .006, d - border))
        c = mix(c, INK, .8 * ease(.014, .005, np.abs(d - border)))
        lines = (spiral(.135, .235, 1.35, .085, .3, 1, .0050), sweep([(.25, .20), (.32, .17), (.40, .12), (.47, .07)], .0045), spiral(.335, .085, 1.0, .040, 1, -1, .0042)) if big else (
            spiral(.26, .16, 1.2, .085, .3, 1, .0065), sweep([(.10, .28), (.20, .30), (.32, .25), (.42, .14)], .006))
        white = np.max([stroke(u, d * .55, line, .0045) for line in lines], 0)
        return edges(mix(c, LINE, .92 * white * (d < border - .03) * (u < zone)), u, .012, False)
    return f


def finger(red):
    @drawn
    def f(u, v):
        d = np.abs(v - .5) * 2
        base, dark, light = (RED, RED2, RED3) if red else (CREAM, CREAM2, CREAM * 1.06)
        c = mix(base, dark, ease(.34, .37, d + .05 * np.sin(u * 8)) * ease(.80, .76, d))
        c = mix(c, light, .8 * stroke(u, d, [(.30, .10, .01), (.6, .10, .03), (.85, .12, .005)], .02))
        if red:
            edge = .63 - .02 * np.sin(u * 20)
            c = mix(c, mix(CREAM, CREAM2, ease(.86, .9, d)), ease(edge - .01, edge + .01, d))
            c = mix(c, INK, .7 * ease(.016, .006, np.abs(d - edge)))
            c = mix(c, mix(CREAM, TEAL, ease(.5, .55, teeth(v * 17, 3))), ease(.20, .17, u + .06 * teeth(v * 21, 5)))
        return edges(c, u, .02, False)
    return f


def paints(atlas):
    for name, w, h, paint in (("shell", 372, 676, paint_shell), ("lip", 372, 24, paint_lip), ("under", 300, 190, paint_under), ("claw", 620, 250, claw(True)), ("claw2", 300, 170, claw(False)), ("finger", 170, 130, finger(False)),
                              ("finger2", 170, 130, finger(True)), ("plate0", 84, 84, plate(0)), ("plate1", 84, 84, plate(.16)), ("tooth", 60, 34, paint_tooth), ("fang", 60, 34, paint_fang), ("bar", 372, 48, paint_bar), ("barnacle", 84, 120, paint_barnacle),
                              ("stalk", 70, 50, paint_stalk), ("eye", 96, 120, paint_eye), ("jaw", 60, 50, paint_jaw), ("palp", 84, 60, band(-.2, 0, .05)), ("thigh", 230, 150, band(.60, 1, .02)), ("shin", 200, 150, band(.66, 2, .03, shin_marks)),
                              ("wrist", 190, 190, band(.84, 3, .03, wrist_marks)), ("toe", 170, 96, paint_toe), ("coxa", 90, 80, paint_coxa), ("ball", 12, 12, paint_ball)):
        atlas.chart(name, w, h, paint)
    # The shell stands on the left, rows of the others fill the room beside it and then below it.
    gap, shell, rest = 4, atlas.charts["shell"], sorted((c for n, c in atlas.charts.items() if n != "shell"), key=lambda c: -c["h"])
    shell["x"] = shell["y"] = gap
    left, y = shell["w"] + 2 * gap, gap
    while rest:
        if left > gap and y + rest[-1]["h"] > shell["h"]:
            left, y = gap, shell["h"] + 2 * gap
        x, high = left, 0
        for c in list(rest):
            if x + c["w"] + gap <= atlas.size and (left == gap or y + c["h"] <= shell["h"] + gap):
                c["x"], c["y"] = x, y
                x, high = x + c["w"] + gap, max(high, c["h"])
                rest.remove(c)
        if not high:
            left, y = gap, shell["h"] + 2 * gap
        y += high + gap if high else 0
    print("picture used to row", y)
    if y > atlas.size:
        raise RuntimeError("the picture is full")


# ---------- all together ----------

def build(fine):
    global FINE
    FINE = fine
    parts = [build_shell(), build_under(), bar(), *plates(), *saw(), *barnacles(), *eyes(), *mouth(), *arm(BIG), *arm(SMALL)]
    for i in range(4):
        parts += leg(i, "L", 1) + leg(i, "R", -1)
    count = {}
    for p in parts:
        count[p.name] = count.get(p.name, 0) + p.triangles()
    print("  ".join(f"{k} {v}" for k, v in count.items()), " all", sum(count.values()))
    return parts


def main():
    WORK.mkdir(exist_ok=True)
    atlas = Atlas(1024)
    paints(atlas)
    for name, fine in (("crab", True), ("crab_low", False)):
        parts = build(fine)
        if fine:
            image = atlas.paint(parts)
            for size in (1024, 512):
                jpeg(image, WORK / f"crab_{size}.jpg", size)
        mesh = gather(parts, atlas)
        source = mesh.pop("source")
        number = np.concatenate([[RIG.index[p.joint]] * len(p.p) for p in parts])[source]
        mesh["joints"], mesh["weights"] = four({n: (number == i) * 1.0 for i, n in enumerate(RIG.names)}, RIG.names)
        mesh["part"] = np.concatenate([[p.name] * len(p.p) for p in parts])[source]
        np.savez(WORK / f"{name}.npz", **mesh)
    write("shape" in sys.argv)


main()
