"""Colours of the lock-gleaner: every chart of its one picture. Places are in sheet pixels, see build_floor_024_goblin.py."""
import numpy as np

from floor_024_creature import area, ease, length, mix, rgb, stroke, teeth, unit

PX = 480.0
SKIN, SHADE, DEEP, PALE = rgb(114, 119, 129), rgb(87, 90, 101), rgb(56, 57, 66), rgb(134, 140, 150)
GOLD, GOLDSHADE, SPOT = rgb(198, 166, 114), rgb(158, 129, 92), rgb(200, 167, 112)
INK = rgb(38, 33, 36)
COPPER, COPPERHI, COPPERLOW, VERDI = rgb(168, 118, 100), rgb(208, 160, 138), rgb(130, 88, 76), rgb(130, 132, 114)
GILL, GILLHI, GILLLOW = rgb(176, 108, 92), rgb(200, 136, 116), rgb(128, 74, 66)
CLOTH, CLOTHLOW, CLOTHDEEP, INSIDE = rgb(208, 190, 176), rgb(168, 148, 136), rgb(126, 108, 100), rgb(112, 97, 91)
STEEL, STEELHI, STEELLOW = rgb(122, 113, 112), rgb(178, 168, 166), rgb(80, 72, 73)
BRASS, BRASSHI, BRASSLOW = rgb(176, 146, 98), rgb(216, 192, 142), rgb(116, 92, 62)
ROPE, ROPELOW = rgb(176, 150, 120), rgb(104, 84, 68)
EYE = [None, None]  # inner and outer corner of the left eye, set by the build


def cut(x, soft):
    """A hard edge at 0, a texel or two wide."""
    return np.clip(x / soft + .5, 0, 1)


def flat(fn):
    """A chart drawn in its own square, without regard to the shape."""
    def paint(p, n, u, v):
        return fn(u, v)
    paint.flat = True
    return paint


def full(colour, u):
    return np.tile(colour, (len(u), 1))


# ---------- head ----------

def head_u(a):
    return np.interp(a, [0, 26, 70, 100, 180], [0, .24, .80, .91, 1])


def head_v(f):
    return np.interp(f, [0, 5, 12, 27, 45], [0, .20, .42, .90, 1])


def eye_place(p):
    q = np.c_[np.abs(p[:, 0]), p[:, 1:]] - EYE[0]
    way = EYE[1] - EYE[0]
    long = length(way)
    way = way / long
    front = unit(np.cross(way, [0, 1.0, 0]))
    front = front if front[2] > 0 else -front
    up = unit(np.cross(way, front))
    up = up if up[1] > 0 else -up
    return q @ way / long, q @ up / long


def degrees(p):
    return np.degrees(np.arctan2(np.abs(p[:, 0]), p[:, 2] - 132 / PX))


def lip(a):
    return np.interp(a, [0, 10, 24, 40, 55, 66, 74, 90, 180], [458.5, 461, 462.5, 463, 465, 468.5, 472.5, 470, 468])


def paint_head(p, n, u, v):
    q = p * PX
    x, y, z, a = np.abs(q[:, 0]), q[:, 1], q[:, 2], degrees(p)
    e, c = 1.0, full(SKIN, u)
    above = y - lip(a)
    # Darker under the bucket, and behind.
    rim = 491 + (z - 141) * .267
    c = mix(c, SHADE, cut(y - rim + 8 + 1.5 * np.sin(a * .16), e))
    c = mix(c, SHADE, cut(a - 100 + 14 * teeth(y * .2, 3), 2.0) * .9)
    # The flat light on the nose and under the eye.
    c = mix(c, PALE, area(x, y, [(0, 478), (9, 479.5), (19, 478), (24, 473.5), (16, 471.5), (0, 472.5)], e) * (z > 170) * .55)
    # Golden rim of the lip, uneven above, ending behind the corner.
    edge = 4.6 + 1.6 * teeth(a * .13, 4) + 3.5 * ease(40, 66, a) * teeth(a * .22 + 3, 5)
    gold = cut(edge - above, e) * cut(77 - a, 1.2)
    c = mix(c, GOLD, gold)
    c = mix(c, GOLD, area(a, above, [(70, 8), (75, 4), (84, 2), (90, -2), (82, 7), (77, 12)], 1.6))
    # Socket, lids and eye.
    s, t = eye_place(p)
    near = (z > 130) & (a < 78) & (a > 8)
    k = .022
    c = mix(c, SHADE, near * area(s, t, [(-.24, -.02), (-.05, .12), (.12, .30), (.40, .40), (.72, .37), (1.02, .24), (1.24, .04), (1.10, -.06), (.8, -.20), (.45, -.25), (.1, -.17)], k) * .95)
    c = mix(c, SKIN, near * area(s, t, [(-.02, .13), (.14, .255), (.40, .345), (.70, .32), (.98, .20), (.80, .225), (.5, .235), (.2, .17)], k))
    c = mix(c, INK, near * area(s, t, [(-.24, -.03), (-.02, .05), (.18, .155), (.45, .225), (.72, .215), (.95, .145), (1.16, .10), (1.04, .03), (.96, -.02), (.86, -.105), (.62, -.168), (.36, -.165), (.12, -.10), (-.06, -.045)], k))
    ball = near * area(s, t, [(.01, -.02), (.18, .062), (.44, .112), (.70, .108), (.90, .062), (.93, .015), (.82, -.085), (.60, -.135), (.36, -.135), (.14, -.075)], k)
    c = mix(c, rgb(240, 196, 92), ball)
    c = mix(c, rgb(176, 120, 48), ball * cut(t - .045 + .05 * np.abs(s - .5), k))
    c = mix(c, rgb(252, 226, 150), ball * area(s, t, [(.52, -.04), (.66, -.005), (.80, -.015), (.74, -.075), (.58, -.105)], k))
    c = mix(c, INK, ball * stroke(s, t, [(.465, .11, .020), (.47, .01, .042), (.47, -.07, .030), (.465, -.125, .008)], k))
    c = mix(c, rgb(255, 250, 232), ball * stroke(s, t, [(.575, .052, .020), (.60, .046, .020)], k))
    # Drawn folds: over the eye, bags below it, between the eyes.
    for line in ([(-.16, .13, .004), (.02, .33, .012), (.32, .47, .014), (.70, .45, .012), (1.04, .28, .003)], [(.10, .56, .003), (.42, .64, .010), (.80, .58, .003)],
                 [(-.10, -.16, .003), (.20, -.30, .011), (.56, -.33, .012), (.92, -.22, .003)], [(.28, -.44, .002), (.60, -.47, .009), (.94, -.36, .002)], [(1.12, -.02, .003), (1.28, -.14, .010), (1.38, -.30, .002)],
                 [(-.34, .16, .002), (-.28, .34, .010), (-.18, .50, .002)]):
        c = mix(c, DEEP, near * stroke(s, t, line, k) * .85)
    # Nostrils.
    c = mix(c, INK, stroke(x, y, [(9.5, 475.6, .25), (12.0, 473.6, 1.15), (13.4, 471.2, .35)], e) * (z > 175))
    c = mix(c, DEEP, stroke(x, y, [(7.6, 476.6, .1), (10.5, 477.2, .5), (14, 475.2, .1)], e) * (z > 175) * .8)
    # Mouth line, the hook at its corner and the fold of the smile.
    c = mix(c, INK, cut(1.25 - above, .7) * cut(72 - a, 1.5))
    c = mix(c, INK, stroke(a, above, [(62, .6, .9), (70, 2.0, 1.5), (74.5, 5.5, .9), (76, 8.5, .2)], .9))
    c = mix(c, DEEP, stroke(a, above, [(80, -2, .2), (83, 5, .9), (81, 13, .2)], e) * .9)
    for i, (b, h) in enumerate(((20, 12), (25, 14.5), (30, 12), (36, 11), (72, 18), (80, 21), (66, 15))):
        c = mix(c, SHADE, cut(1.0 - np.hypot((a - b) * 1.3, above - h), .8) * .8)
    return c


def paint_jaw(p, n, u, v):
    q = p * PX
    x, y, z, a = np.abs(q[:, 0]), q[:, 1], q[:, 2], degrees(p)
    below = lip(a) - y
    c = full(GOLD, u)
    # Under the chin it is in shadow: a clear line from ear to ear.
    chin = cut(-n[:, 1] - .80 + .25 * ease(40, 85, a), .05)
    throat = chin * cut(150 - z, 1.0)
    c = mix(c, GOLDSHADE, throat)
    # Blue from behind the corner down the side of the throat.
    blue = cut(a - 78 + 5 * teeth(below * .16, 7) + 8 * teeth(below * .07, 8) * ease(8, 26, below), 1.5)
    c = mix(c, mix(SKIN, SHADE, .55 * throat), blue)
    c = mix(c, INK, cut(.9 - below, .7) * cut(72 - a, 1.5) * .9)
    # Line of the lower lip, folds of the throat.
    for line in ([(0, 7.0, .5), (24, 7.5, .45), (34, 6.5, .1)], [(60, 12, .1), (70, 9, .6), (77, 3, .1)]):
        c = mix(c, GOLDSHADE * .9, stroke(a, below, line, .9) * .8)
    c = mix(c, rgb(120, 94, 66), stroke(a, y, [(0, 446.2, .5), (25, 446.6, .6), (45, 448, .5), (62, 451, .1)], .9) * (z > 150) * .8)
    return c


@flat
def paint_mouth(u, v):
    c = full(rgb(96, 40, 42), u)
    c = mix(c, rgb(40, 18, 22), ((v < .5) * np.clip((v - .10) / .18, 0, 1)))
    c = mix(c, rgb(176, 100, 98), v > .5)
    return mix(c, rgb(140, 70, 74), (v > .5) * cut(.60 - v, .02))


# ---------- body ----------

def spots(c, u, v, rows, aspect, colour=SPOT, rim=SHADE):
    """Long golden spots: (along, around, half length, half width, lean). aspect: how much longer one unit of u is than one of v."""
    for a, b, r, w, lean in rows:
        du, dv = (u - a) * aspect, (v - b + .5) % 1 - .5
        x, y = du * np.cos(lean) + dv * np.sin(lean), dv * np.cos(lean) - du * np.sin(lean)
        r, w = r * aspect, w
        d = np.hypot(x / r, y / (w * (1 - .25 * x / r)))
        c = mix(c, rim, cut(1 + .012 / w - d, .10) * .75)
        c = mix(c, colour, cut(1 - d, .10))
    return c


def paint_belly(p, n, u, v):
    q = p * PX
    x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
    c = mix(full(SKIN, u), SHADE, cut(x - 47 + 3 * np.sin(y * .1), 1.2) * .8)
    half = np.interp(y, [205, 260, 300, 330, 352, 372, 400, 420, 440], [26, 40, 44, 40, 33, 33, 32, 38, 60])
    front = v < .52
    inside = cut(half - 4 * teeth(y * .11, 3) - 3.5 * teeth(y * .31, 4) - x, 1.0) * front
    c = mix(c, GOLD, inside)
    c = mix(c, GOLD, area(x, y, [(44, 338), (49, 330), (50, 318), (46, 312), (45, 322), (42, 330)], 1.0) * front)
    # Shadow of the head, then breast and belly folds.
    c = mix(c, mix(GOLDSHADE, SHADE, 1 - inside), cut(y - 400 + 9 * np.cos(x * .09) - 2, 1.2) * front)
    c = mix(c, GOLDSHADE, inside * area(x, y, [(0, 366), (14, 369), (26, 375), (33, 384), (30, 368), (18, 358), (0, 355)], 1.0) * .9)
    c = mix(c, GOLDSHADE, inside * area(x, y, [(0, 318), (16, 320), (30, 327), (36, 336), (34, 322), (18, 312), (0, 311)], 1.0) * .9)
    for line in ([(0, 364, .7), (14, 366, 1.0), (27, 373, .9), (34, 383, .2)], [(0, 317, .8), (15, 319, 1.0), (30, 327, .6), (36, 335, .1)], [(0, 364, .9), (0, 352, .5), (0, 338, .1)],
                 [(22, 344, .1), (12, 341, .6), (0, 341, .6)], [(8, 396, .1), (13, 385, .7), (9, 374, .1)], [(34, 428, .1), (27, 412, .8), (10, 398, .2)], [(44, 424, .1), (38, 404, .8), (26, 388, .1)], [(18, 430, .1), (14, 416, .6), (4, 406, .1)]):
        c = mix(c, GOLDSHADE * .62, stroke(x, y, line, 1.0) * front * .9)
    return c


def limb_base(u, v, gold, shade):
    """Blue outside, gold on the inner side, with a torn border, and the shadow half of the blue. v: 0 outside, .25 front, .5 inside, .75 behind."""
    d = (v - gold[0] + .5) % 1 - .5
    c = mix(full(SKIN, u), SHADE, cut(gold_width(shade[1], u) - np.abs((v - shade[0] + .5) % 1 - .5) + .03 * np.sin(u * 21), .025))
    w = gold_width(gold[1], u)
    return mix(c, GOLDSHADE * 1.05, cut(w - np.abs(d) - .05 * teeth(u * 17, 5) - .03 * teeth(u * 41, 6), .02))


def gold_width(rows, u):
    r = np.array(rows)
    return np.interp(u, r[:, 0], r[:, 1])


def paint_leg(p, n, u, v):
    c = limb_base(u, v, (.52, [(0, .16), (.45, .13), (.62, .11), (.80, .07), (.90, -.1)]), (.66, [(0, .26), (.5, .24), (.8, .20), (1, .16)]))
    c = spots(c, u, v, [(.14, .04, .050, .060, .25), (.20, .20, .030, .035, .1), (.25, .93, .038, .040, -.2), (.30, .10, .026, .026, .2), (.38, .22, .020, .022, 0), (.45, .97, .026, .026, .3), (.57, .09, .034, .035, .1),
                        (.64, .03, .030, .026, .1), (.71, .13, .020, .024, 0), (.78, .06, .034, .030, .15), (.85, .15, .014, .020, 0)], 3.2)
    # Knee cap, calf, shin bone and ankle.
    for line in ([(.40, .12, .004), (.445, .20, .014), (.45, .31, .012), (.41, .39, .003)], [(.50, .17, .003), (.535, .25, .011), (.505, .34, .003)], [(.52, .88, .003), (.60, .84, .014), (.70, .86, .003)],
                 [(.86, .16, .003), (.91, .10, .012), (.96, .12, .003)], [(.60, .30, .003), (.74, .28, .009), (.86, .30, .003)]):
        c = mix(c, DEEP, stroke(u, v, line, .012) * .75)
    return c


def paint_arm(p, n, u, v):
    c = limb_base(u, v, (.55, [(0, .12), (.5, .13), (.75, .12), (.92, .05), (1, -.1)]), (.72, [(0, .25), (.5, .22), (.9, .16), (1, .12)]))
    c = spots(c, u, v, [(.30, .08, .036, .060, .2), (.38, .22, .016, .026, 0), (.43, .98, .020, .030, 0), (.53, .12, .046, .055, .2), (.62, .02, .022, .034, .1), (.66, .19, .040, .038, -.1), (.75, .08, .018, .030, 0), (.80, .16, .012, .020, 0)], 3.2)
    for line in ([(.44, .90, .003), (.50, .82, .014), (.55, .86, .003)], [(.60, .30, .003), (.76, .27, .010), (.92, .26, .003)], [(.80, .04, .002), (.90, .06, .010), (.99, .05, .006)], [(.82, .17, .002), (.92, .16, .010), (1, .15, .006)]):
        c = mix(c, DEEP, stroke(u, v, line, .012) * .7)
    return c


def paint_tail(p, n, u, v):
    low = cut(.17 - np.abs(v - .25) * 1.0, .02)  # `up` of this limb looks forward and down
    c = mix(full(SKIN, u), SHADE, cut(.34 - np.abs(v - .25) + .03 * np.sin(u * 25), .02))
    c = mix(c, GOLDSHADE, low * cut(.30 - np.abs(v - .25) - .06 * teeth(u * 13, 2), .02))
    rows = [(.20, .86, .030, .05, .1), (.24, .62, .030, .05, 0), (.34, .96, .030, .045, 0), (.38, .72, .036, .06, .1), (.49, .88, .034, .055, 0), (.50, .55, .030, .05, .1), (.61, .71, .030, .06, 0), (.63, .97, .028, .045, 0), (.72, .56, .022, .05, 0), (.74, .84, .022, .045, 0),
            (.83, .70, .016, .045, 0), (.91, .80, .010, .05, 0)]
    return spots(c, u, v, rows, 3.4)


def paint_palm(p, n, u, v):
    v = (1 - v) % 1
    up = cut(np.sin(v * 2 * np.pi) + .05, .12)  # back of the hand
    c = mix(full(GOLDSHADE, u), SKIN, up)
    for k in (.15, .22, .29, .36):  # sinews towards the knuckles
        c = mix(c, SHADE, stroke(u, v, [(.10, .25 + (k - .25) * .4, .002), (.50, k, .010), (.95, k, .016)], .012) * .9)
    return mix(c, SHADE, cut(.06 - np.abs(v - .5), .02) * .9)


@flat
def paint_finger(u, v):
    a = np.minimum(v, 1 - v) * 2  # 0 on the back, 1 below
    c = mix(full(SKIN, u), SHADE, cut(a - .52 - .05 * np.sin(u * 12), .05))
    c = mix(c, DEEP, stroke(u, a, [(.44, -.1, .016), (.46, .25, .010), (.45, .5, .002)], .02) * .8)
    c = mix(c, DEEP, stroke(u, a, [(.52, -.1, .012), (.54, .20, .008)], .02) * .7)
    c = mix(c, PALE, area(u, a, [(.56, -.1), (.58, .22), (.66, .18), (.70, -.1)], .03) * .6)
    return mix(c, GOLDSHADE, cut(a - .84, .06) * (u < .9))


@flat
def paint_toe(u, v):
    a = np.minimum(v, 1 - v) * 2
    c = mix(full(SKIN, u), SHADE, cut(a - .42 - .05 * np.sin(u * 12), .05))
    c = mix(c, DEEP, stroke(u, a, [(.60, -.1, .016), (.62, .22, .010)], .02) * .8)
    c = mix(c, DEEP, stroke(u, a, [(.67, -.1, .012), (.69, .20, .008)], .02) * .7)
    c = mix(c, PALE, area(u, a, [(.20, -.1), (.22, .12), (.48, .10), (.55, -.1)], .03) * .5)
    return mix(c, GOLDSHADE, cut(a - .80, .06))


def paint_instep(p, n, u, v):
    q = p * PX
    c = mix(full(SKIN, u), SHADE, cut(-n[:, 1] * .8 - n[:, 2] * .3 + .18 - .15 * ease(20, 60, q[:, 2]), .08))
    for b, (x, z) in zip(((72, 4), (79, 8), (87, 8), (93, 2)), ((58, 70), (85, 80), (105, 74), (124, 52))):
        side = np.array([z - b[1], -(x - b[0])], float)
        side /= np.hypot(*side)
        c = mix(c, SHADE, stroke(np.abs(q[:, 0]), q[:, 2], [(b[0] + side[0] * 7, b[1] + side[1] * 7, .2), (x + side[0] * 7, z + side[1] * 7, 1.6)], 1.2) * (n[:, 1] > .1) * .9)
    return mix(c, GOLDSHADE, cut(6 - q[:, 1], 1.5) * (n[:, 1] < -.2))


@flat
def paint_web(u, v):
    c = full(GOLD, u)
    c = mix(c, GOLDSHADE, cut(.13 - np.minimum(v, 1 - v) + .05 * (1 - u), .03))
    for k in (.36, .62):
        c = mix(c, GOLDSHADE, stroke(u, v, [(.2, .5 + (k - .5) * .6, .004), (.6, k, .018), (.92, k, .004)], .03) * .8)
    return mix(c, rgb(120, 92, 62), cut(u - .955, .02))


@flat
def paint_webback(u, v):
    """The back of the webs of the right hand: the skin of the fingers, dark in the middle where a fist folds it in."""
    return mix(full(SKIN, u), SHADE, cut(.36 - np.abs(v - .5), .12))


@flat
def paint_webhalf(u, v):
    """The back of the webs of the left hand."""
    return mix(paint_webback(None, None, u, v), paint_web(None, None, u, v), cut(u - .5 - .5 * (np.abs(v - .5) - .2), .05))


# ---------- bucket, gills ----------

def rust(c, u, v, seed, rows, size=(1.0, 1.0)):
    """Verdigris patches with a torn border."""
    for a, b, r, w in rows:
        d = np.hypot((u - a) / r, (v - b) / w) + .5 * teeth((u * 31 + v * 17) * size[0], seed) - .25
        c = mix(c, VERDI, cut(1 - d, .12) * .85)
    return c


def paint_bucket(p, n, u, v):
    """u up the wall (0 inside the rim, 1 in the middle of the lid), v round, .25 in front."""
    c = full(COPPER, u)
    f = (v - .25 + .5) % 1 - .5  # 0 in front
    wall = (u > .36) & (u < .93)
    for at, wide in ((.17, .045), (-.16, .05), (.36, .06), (-.37, .06)):
        c = mix(c, COPPERLOW, cut(wide - np.abs(f - at) + .006 * np.sin(u * 23), .006))
    for at, wide in ((-.035, .019), (-.225, .012), (.255, .016), (.46, .02)):  # bright stripes, broken by dents
        k = wide * (1 + .35 * np.sin(u * 14 + at * 40)) * np.where(wall, 1, .85)
        c = mix(c, COPPERHI, cut(k - np.abs(f - at - .012 * (u - .6)), .005))
    c = mix(c, COPPERHI, area(f, u, [(-.065, .60), (-.02, .555), (.012, .57), (-.02, .585), (-.04, .63)], .006))
    c = rust(c, f, u, 3, [(-.10, .72, .018, .07), (.055, .80, .020, .05), (.10, .70, .012, .05), (-.16, .58, .014, .05), (.21, .60, .016, .06), (.075, .27, .020, .05), (-.12, .27, .016, .035), (.30, .75, .02, .06), (-.30, .66, .02, .07), (.42, .5, .02, .05), (-.45, .72, .02, .05)], (1.4, 1))
    # Cracks and scratches.
    for line in ([(.030, .90, .006), (.036, .78, .004), (.052, .68, .009), (.066, .60, .003), (.074, .52, .001)], [(.052, .68, .004), (.036, .64, .001)], [(-.185, .88, .001), (-.175, .74, .004), (-.205, .62, .001)], [(-.205, .80, .001), (-.175, .74, .003)],
                 [(.235, .86, .001), (.225, .72, .003), (.245, .60, .001)], [(.33, .5, .001), (.34, .66, .003), (.32, .8, .001)], [(-.33, .5, .001), (-.35, .68, .003), (-.33, .84, .001)], [(-.10, .50, .001), (-.082, .57, .002), (-.09, .62, .001)]):
        c = mix(c, rgb(84, 54, 48), stroke(f, u, line, .005))
    # Lines of the bands and the bead.
    for at, w in ((.105, .012), (.185, .012), (.350, .014), (.875, .012), (.955, .010)):
        c = mix(c, rgb(86, 50, 44), cut(w - np.abs(u - at), .008) * .95)
    for at, w in ((.145, .012), (.215, .010), (.905, .008)):
        c = mix(c, COPPERHI, cut(w - np.abs(u - at), .010) * cut(.22 - np.abs((f + .02 + .5) % .5 - .25), .02) * .8)
    return c


@flat
def paint_lidtop(u, v):
    r = np.hypot(u - .5, v - .5) * 2
    c = mix(full(COPPER, u), COPPERLOW, cut(u - v - .1 + .1 * np.sin(v * 9), .02))
    c = rust(c, u, v, 4, [(.3, .4, .10, .06), (.62, .66, .08, .10), (.6, .3, .06, .04)])
    c = mix(c, rgb(84, 54, 48), cut(.02 - np.abs(r - .72), .02) * .8)
    return mix(c, rgb(84, 54, 48), stroke(u, v, [(.35, .75, .002), (.45, .6, .012), (.42, .45, .006), (.52, .35, .001)], .01))


def paint_rimin(p, n, u, v):
    return mix(full(rgb(58, 42, 40), u), rgb(98, 66, 56), cut(u - .55, .1) * .8)


@flat
def paint_gill(u, v):
    a = np.abs(v - .5) * 2
    c = mix(full(GILL, u), GILLLOW, cut(v - .56 + .05 * np.sin(u * 9), .05) * .75)
    c = mix(c, GILLLOW, cut(a - .30 - .55 * teeth(u * 9.0, 6), .05) * .7)
    c = mix(c, GILLHI, cut(.10 * np.sin(np.clip(u, 0, 1) * np.pi) - np.abs(v - .42), .04) * .9)
    c = mix(c, rgb(84, 40, 38), cut(a - .93, .04) * .8)
    return mix(c, GILLLOW * .8, cut(.10 - u, .03))


# ---------- cloth ----------

def holes(c, u, v, rows):
    """A tear: dark inside with an ink line and a pale frayed lip."""
    for outline, k in rows:
        o = np.array(outline, float)
        mid = o.mean(0)
        c = mix(c, CLOTH * 1.05, area(u, v, mid + (o - mid) * 1.35, .006) * .9)
        c = mix(c, INK, area(u, v, mid + (o - mid) * 1.12, .005))
        c = mix(c, INSIDE * .62, area(u, v, mid + (o - mid) * .86, .006))
    return c


def drape(u, v, folds, seed=0, low=.5):
    """Cloth in two tones. folds: long wedges (u0, v0, u1, v1, width at the end) with a drawn line on one side."""
    c = full(CLOTH, u)
    for i, (u0, v0, u1, v1, w) in enumerate(folds):
        bend = (v0 + v1) / 2 + (.25 * w if i % 2 else -.25 * w)
        um = (u0 + u1) / 2
        c = mix(c, CLOTHLOW, area(u, v, [(u0, v0), (um, bend - w * .30), (u1, v1 - w * .5), (u1 + .01, v1 + w * .5), (um + .05, bend + w * .22)], .008))
        c = mix(c, CLOTHDEEP, stroke(u, v, [(u0, v0, .0008), (um, bend - w * .28, .0034), (u1, v1 - w * .5, .0012)], .005) * .9)
    return c


def hem(c, u, v, sides=True):
    """Dirt and an ink line along the torn edge."""
    c = mix(c, CLOTHLOW, cut(u - .93 + .05 * np.sin(v * 23) + .03 * teeth(v * 19, 4), .012) * .8)
    c = mix(c, CLOTHDEEP * .58, cut(u - .989, .006) * .9)
    if sides:
        c = mix(c, CLOTHDEEP * .58, cut(.0050 - np.minimum(v, 1 - v), .004) * .9)
    return c


def stitches(c, u, v, line, count, size=.012):
    (u0, v0), (u1, v1) = line
    c = mix(c, CLOTHDEEP, stroke(u, v, [(u0, v0, .0015), (u1, v1, .0015)], .004))
    for k in np.linspace(.05, .95, count):
        a, b = u0 + (u1 - u0) * k, v0 + (v1 - v0) * k
        c = mix(c, INK, stroke(u, v, [(a - size, b - size * .5, .0016), (a + size, b + size * .5, .0016)], .004))
    return c


@flat
def paint_coat(u, v):
    """u: neck to hem, v: right edge of the opening over the back to the left edge."""
    folds = [(.10, .30, .78, .25, .050), (.16, .42, .95, .38, .050), (.06, .50, .60, .50, .030), (.20, .57, .98, .60, .055), (.08, .70, .80, .76, .050), (.42, .33, .98, .32, .035), (.50, .66, .97, .68, .040), (.45, .49, .97, .48, .035), (.30, .80, .88, .86, .040), (.30, .20, .86, .15, .040),
             (.02, .05, .40, .06, .030), (.02, .95, .42, .94, .030), (.34, .10, .70, .08, .030), (.34, .90, .72, .93, .030), (.05, .60, .30, .63, .02), (.05, .38, .28, .35, .02)]
    c = drape(u, v, folds)
    # The shadow of the gills and the bucket on the shoulders.
    c = mix(c, CLOTHLOW, cut(.085 + .05 * teeth(v * 11, 9) - u, .012) * cut(.33 - np.abs(v - .5), .01))
    c = stitches(c, u, v, ((.30, .645), (.52, .625)), 9, .011)
    c = stitches(c, u, v, ((.46, .27), (.49, .37)), 6, .009)
    c = mix(c, CLOTHDEEP, stroke(u, v, [(.28, .62, .001), (.40, .67, .002), (.55, .655, .001)], .004) * .6)
    c = holes(c, u, v, [([(.62, .70), (.66, .715), (.72, .712), (.75, .70), (.70, .695), (.65, .69)], 1), ([(.76, .80), (.82, .81), (.90, .805), (.85, .79), (.80, .788)], 1), ([(.80, .44), (.84, .455), (.91, .45), (.88, .435)], 1), ([(.70, .27), (.75, .283), (.80, .275), (.75, .262)], 1),
                        ([(.36, .755), (.375, .765), (.385, .755), (.37, .748)], 1), ([(.40, .80), (.415, .808), (.425, .80), (.41, .792)], 1), ([(.83, .60), (.87, .608), (.91, .60), (.87, .592)], 1), ([(.55, .40), (.565, .41), (.58, .40), (.565, .392)], 1)])
    for a, b in ((.22, .34), (.31, .52), (.44, .58), (.63, .46), (.58, .30), (.25, .72), (.71, .55), (.48, .84), (.20, .22), (.36, .16)):
        c = mix(c, CLOTHDEEP, stroke(u, v, [(a, b, .001), (a + .012, b + .004, .003), (a + .022, b + .003, .001)], .004) * .8)
    return hem(c, u, v)


@flat
def paint_flap(u, v):
    return hem(drape(u, v, [(.05, .35, .95, .40, .14), (.10, .75, .9, .72, .12)]), u, v)


@flat
def paint_sleeve_l(u, v):
    """v: 0 outside, .25 front, .5 inside, .75 behind."""
    c = drape(u, v, [(.22, .12, .95, .10, .07), (.30, .30, .98, .33, .08), (.22, .48, .9, .50, .08), (.28, .70, .98, .68, .09), (.35, .88, .95, .90, .07), (.45, .21, .85, .20, .04)])
    c = mix(c, CLOTHDEEP, cut(.006 - np.abs(u - .20 - .02 * np.sin(v * 12.6)), .006))
    c = mix(c, CLOTHLOW, cut(.045 - np.abs(u - .155 - .02 * np.sin(v * 12.6)), .01) * .55)
    c = stitches(c, u, v, ((.42, .17), (.60, .07)), 7, .014)
    c = holes(c, u, v, [([(.70, .15), (.73, .17), (.78, .165), (.74, .145)], 1), ([(.62, .42), (.65, .435), (.70, .43), (.66, .41)], 1)])
    return hem(c, u, v, False)


@flat
def paint_sleeve_r(u, v):
    c = drape(u, v, [(.20, .10, .60, .06, .07), (.30, .28, .75, .30, .07), (.34, .62, .98, .60, .08), (.36, .76, .98, .75, .07), (.40, .88, .98, .90, .07), (.52, .18, .95, .16, .06), (.50, .42, .95, .44, .07)])
    c = mix(c, CLOTHLOW, cut(.15 - np.abs(v - .55) - .05 * teeth(u * 7, 4), .02) * .55)
    c = holes(c, u, v, [([(.74, .80), (.80, .815), (.88, .81), (.82, .785)], 1), ([(.70, .68), (.74, .69), (.78, .68), (.74, .67)], 1)])
    return hem(c, u, v, False)


def strip(folds, tears=()):
    @flat
    def paint(u, v):
        c = drape(u, v, folds)
        c = mix(c, CLOTHLOW, cut(.12 + .03 * np.sin(v * 9) - u, .012))
        c = holes(c, u, v, [(t, 1) for t in tears])
        return hem(c, u, v)
    return paint


@flat
def paint_under(u, v):
    c = full(INSIDE * 1.05, u)
    for a, b in ((.18, .07), (.43, .06), (.66, .07), (.88, .05)):
        c = mix(c, INSIDE * .74, cut(b * (.4 + .6 * u) - np.abs(v - a - .03 * np.sin(u * 5)), .012))
    return mix(c, INK, cut(np.maximum(u - .985, .006 - np.minimum(v, 1 - v)), .006) * .9)


@flat
def paint_skirt(u, v):
    c = drape(u, v, [(.10, .06, .95, .05, .04), (.05, .16, .95, .18, .05), (.15, .28, .98, .27, .05), (.05, .40, .95, .42, .05), (.10, .52, .98, .51, .05), (.05, .64, .95, .66, .05), (.15, .76, .98, .75, .05), (.05, .88, .95, .90, .05)])
    c = mix(c, CLOTHLOW, cut(.15 + .03 * np.sin(v * 25) - u, .012))
    c = holes(c, u, v, [([(.60, .12), (.68, .125), (.75, .12), (.67, .11)], 1), ([(.66, .34), (.74, .35), (.80, .34), (.73, .33)], 1), ([(.62, .70), (.70, .71), (.80, .70), (.72, .69)], 1), ([(.70, .92), (.76, .93), (.84, .92), (.77, .91)], 1)])
    return hem(c, u, v)


@flat
def paint_lining(u, v):
    c = full(INSIDE, u)
    return mix(c, INSIDE * .78, cut(.16 * (.3 + .7 * u) - np.abs((v * 6 + .12 * np.sin(u * 6)) % 1 - .5), .04))


# ---------- gear ----------

@flat
def paint_rope(u, v):
    k = (u + v * 2) % 1
    c = mix(full(ROPE, u), ROPE * 1.14, cut(.14 - np.abs(k - .45), .05))
    c = mix(c, ROPELOW, cut(k - .78, .06))
    return mix(c, ROPELOW * .6, cut(.07 - np.abs(k - .97), .04))


def bar(base, high, low, line=None):
    """Metal seen as a bar: light on one side, dark below. v goes round."""
    @flat
    def paint(u, v):
        c = mix(full(base, u), low, cut(.17 - np.abs(v - .72), .03))
        c = mix(c, high, cut(.055 - np.abs(v - .24), .02) * (np.sin(u * 37) > -.75))
        c = mix(c, low * .8, cut(.10 * teeth(u * 9 + v * 3, 8) - .075, .01) * .6)
        return c
    return paint


@flat
def paint_plate(u, v):
    """Hinge leaf: v down, the upper leaf above .29."""
    base = rgb(140, 120, 112)
    c = mix(full(base, u), rgb(166, 146, 136), area(u, v, [(.0, .30), (.36, .30), (.22, .98), (.0, .98)], .01) * .7)
    c = mix(c, rgb(110, 93, 88), cut(.085 - np.abs(u - .56), .01))  # shadow of the pin
    c = mix(c, rgb(110, 93, 88), area(u, v, [(.70, .99), (.99, .62), (.99, .99)], .01) * .8)
    c = mix(c, rgb(168, 112, 84), cut(1 - np.hypot((u - .86) / .10, (v - .45) / .07) - .3 * teeth(u * 40 + v * 31, 5), .1) * .55)
    for a, b in ((.17, .14), (.83, .14), (.15, .90), (.85, .90), (.85, .40), (.15, .40)):
        r = np.hypot(u - a, v - b)
        c = mix(c, INK, cut(.048 - r, .012))
        c = mix(c, rgb(122, 104, 98), cut(.034 - r, .012))
        c = mix(c, rgb(200, 184, 174), cut(.016 - np.hypot(u - a + .01, v - b + .01), .010))
    for lo, hi in ((0, .285), (.295, 1)):
        d = np.minimum(np.minimum(u, 1 - u), np.where((v >= lo) & (v <= hi), np.minimum(v - lo, hi - v), 1))
        c = mix(c, rgb(190, 170, 160), cut(.030 - d, .010) * (u < .5) * .8)
        c = mix(c, INK, cut(.012 - d, .008) * .9)
    return c


@flat
def paint_strap(u, v):
    d = np.minimum(u, 1 - u)
    c = mix(full(STEEL, u), STEELLOW, cut(u - .70, .04))
    c = mix(c, STEELHI, cut(.06 - np.abs(u - .26), .03) * (np.sin(v * 25) > -.6))
    for b in (.40, .52, .62):
        c = mix(c, STEELLOW, cut(.04 - np.hypot(u - .45, (v - b) * 2.4), .02))
    return mix(c, INK, cut(.05 - d, .03) * .8)


@flat
def paint_dial(u, v):
    x, y = u - .5, .5 - v
    r, a = np.hypot(x, y) * 2, np.degrees(np.arctan2(y, x))
    c = mix(full(rgb(228, 216, 188), u), rgb(198, 182, 152), cut(y - x * .6 - .16, .02) * .8)
    for k in range(12):
        b = np.radians(k * 30)
        long = .70 if k % 3 else .62
        c = mix(c, INK, stroke(x * 2, y * 2, [(np.cos(b) * long, np.sin(b) * long, .022 if k % 3 else .035), (np.cos(b) * .82, np.sin(b) * .82, .022 if k % 3 else .035)], .03))
    c = mix(c, rgb(176, 70, 52), cut(.045 - np.abs(r - .90), .02) * (a > 10) * (a < 70))
    c = mix(c, INK, stroke(x * 2, y * 2, [(-.22, -.30, .045), (0, 0, .055), (.36, .50, .012)], .03))
    c = mix(c, INK, cut(.12 - r, .03))
    return mix(c, rgb(84, 66, 44), cut(r - .955, .03))


@flat
def paint_net(u, v):
    """Diamonds of cord over dark finds; some brass shines through."""
    c = full(rgb(88, 76, 72), u)
    for a, b, r, col in ((.55, .10, .10, BRASS), (.68, .22, .07, BRASSLOW), (.50, .28, .08, STEEL), (.74, .05, .08, STEEL), (.60, .95, .09, BRASS), (.45, .02, .06, GILL * .8), (.80, .16, .07, BRASS), (.62, .60, .09, STEEL), (.55, .75, .08, BRASSLOW), (.75, .80, .07, STEEL), (.50, .45, .07, BRASS)):
        d = np.hypot((u - a) * 1.6, (v - b + .5) % 1 - .5) / r
        c = mix(c, col * .55, cut(1 - d, .08))
        c = mix(c, col, cut(.78 - np.hypot((u - a) * 1.6 + r * .2, (v - b + .5) % 1 - .5 + r * .15) / r, .08))
    s, t = u * 3.0, v * 5
    for k in (s + t, s - t):
        d = np.abs(k % 1 - .5)
        c = mix(c, INK, cut(.120 - d, .03) * .85)
        c = mix(c, ROPE, cut(.080 - d, .03))
        c = mix(c, ROPELOW, cut(.080 - d, .03) * cut(np.sin((s + (t if k is not None else 0)) * 40) - .35, .3) * .7)
    knot = np.hypot(((s + t) % 1 - .5), ((s - t) % 1 - .5))
    return mix(c, ROPE * 1.12, cut(.16 - knot, .04))


def paint_dome(p, n, u, v):
    c = full(STEEL, u)
    c = mix(c, STEELLOW, cut(.40 - .55 * u - np.abs(v - .20) + .04 * np.sin(u * 9), .015) * (u > .17))
    c = mix(c, STEELHI, area(u, v, [(.42, .60), (.55, .56), (.70, .58), (.82, .64), (.72, .68), (.60, .66), (.52, .72), (.36, .70)], .012))
    c = mix(c, STEELHI, area(u, v, [(.26, .42), (.46, .40), (.44, .425), (.27, .445)], .012) * .8)
    for a, b, s in ((.50, .35, .020), (.62, .46, .014), (.36, .55, .012), (.34, .80, .020), (.56, .82, .016), (.70, .30, .014), (.28, .26, .014)):
        c = mix(c, rgb(150, 106, 84), cut(s - np.hypot((u - a) * .7, v - b), .01) * .7)
        c = mix(c, STEELLOW, cut(s * .5 - np.hypot((u - a) * .7, v - b), .01))
    c = mix(c, INK, cut(.016 - np.abs(u - .165), .010) * .9)
    c = mix(c, STEELHI, cut(.018 - np.abs(u - .10), .012) * (np.sin(v * 19) > -.5) * .9)
    c = mix(c, STEELLOW, stroke(u, v, [(.30, .14, .001), (.48, .22, .005), (.60, .20, .001)], .006))
    return mix(c, INK, cut(.012 - np.minimum(v, 1 - v), .008) * .8)


@flat
def paint_band(u, v):
    c = mix(full(STEEL, u), STEELLOW, cut(u - .74 + .08 * np.sin(v * 8), .03))
    c = mix(c, STEELLOW, cut(.11 - np.abs(v - .14), .01))
    c = mix(c, STEELHI, cut(.07 - np.abs(v - .60 - .06 * u), .012))
    c = mix(c, STEELHI, cut(.035 - np.abs(u - .20), .02) * (np.sin(v * 23) > -.4))
    c = mix(c, rgb(150, 106, 84), cut(.07 * teeth(v * 13, 3) - .045 + .03 * np.sin(u * 20), .01) * .5)
    return mix(c, INK, cut(np.maximum(.03 - np.abs(u - .335), .014 - np.minimum(v, 1 - v)), .012) * .85)


@flat
def paint_wood(u, v):
    base, low, high = rgb(170, 142, 120), rgb(122, 98, 82), rgb(200, 174, 150)
    c = mix(full(base, u), low, cut(.17 - np.abs(v - .72) + .03 * np.sin(u * 40), .03))
    c = mix(c, high, cut(.06 - np.abs(v - .22) + .03 * np.sin(u * 31), .03))
    for k in np.linspace(.06, .95, 13):
        w = .0016 + .0008 * np.sin(k * 50)
        c = mix(c, rgb(84, 64, 54), cut(w - np.abs(u - k - .004 * np.sin(v * 6.28 + k * 9)), .0016) * (np.abs(v - (k * 7.3) % 1) < .34))
    for k in range(9):
        a, b = (k * .137 + .05) % 1, (k * .381) % 1
        c = mix(c, rgb(96, 74, 62), stroke(u, v, [(a, b, .002), (a + .03, b + .02, .018), (a + .06, b + .01, .002)], .012) * .7)
    return c


@flat
def paint_wrap(u, v):
    base, low = rgb(202, 178, 156), rgb(132, 108, 92)
    k = (u * 5 + v * .5) % 1
    c = mix(full(base, u), low, cut(.15 - np.abs(v - .72), .03) * .7)
    return mix(c, rgb(86, 66, 56), cut(.13 - np.abs(k - .5), .05))


@flat
def paint_hook(u, v):
    """Forged iron. v .25 is the outer edge, .75 the inner back."""
    c = mix(full(rgb(112, 101, 99), u), rgb(74, 66, 67), cut(.20 - np.abs(v - .72), .03))
    c = mix(c, rgb(182, 170, 168), cut(.05 + .02 * np.sin(u * 17) - np.abs(v - .16), .02))
    c = mix(c, rgb(150, 138, 136), cut(.04 - np.abs(v - .36), .02) * (np.sin(u * 29) > -.2))
    for k in range(7):
        a, b = (k * .151 + .08) % 1, (k * .417 + .1) % 1
        c = mix(c, rgb(74, 60, 58), stroke(u, v, [(a, b, .003), (a + .035, b + .03, .014), (a + .06, b + .02, .002)], .012) * .8)
    return c


def charts(atlas):
    plain = lambda c: flat(lambda u, v: full(c, u))  # noqa: E731
    for name, w, h, paint in (
            ("coat", 330, 420, paint_coat), ("head", 400, 236, paint_head), ("jaw", 220, 150, paint_jaw), ("bucket", 150, 420, paint_bucket), ("lidtop", 76, 76, paint_lidtop), ("rimin", 24, 64, paint_rimin),
            ("belly", 200, 170, paint_belly), ("leg", 236, 118, paint_leg), ("arm", 236, 118, paint_arm), ("tail", 190, 110, paint_tail), ("palm", 80, 120, paint_palm), ("finger", 90, 44, paint_finger), ("toe", 90, 44, paint_toe), ("instep", 110, 104, paint_instep),
            ("web", 52, 44, paint_web), ("webback", 30, 30, paint_webback), ("webhalf", 52, 44, paint_webhalf), ("claw", 20, 16, plain(DEEP * .86)), ("mouth", 40, 48, paint_mouth), ("tooth", 12, 12, plain(rgb(226, 214, 184))), ("lid", 24, 56, flat(lambda u, v: mix(mix(full(SKIN * .94, u), DEEP, cut(.10 - np.abs(u - .42), .06) * .8), INK, cut(u - .80, .08)))),
            ("gill", 150, 48, paint_gill), ("flap", 70, 60, paint_flap), ("sleeveL", 130, 236, paint_sleeve_l), ("sleeveR", 170, 236, paint_sleeve_r),
            ("under", 130, 80, paint_under), ("stripR", 170, 64, strip([(.12, .30, .95, .28, .16), (.20, .70, .98, .74, .16)], [[(.60, .45), (.66, .53), (.74, .48), (.67, .38)]])),
            ("stripL", 130, 100, strip([(.10, .22, .95, .16, .12), (.15, .50, .98, .46, .12), (.12, .78, .95, .80, .12)], [[(.62, .30), (.70, .36), (.82, .31), (.71, .25)]])), ("skirt", 140, 300, paint_skirt), ("lining", 60, 120, paint_lining), ("edge", 12, 12, plain(rgb(150, 130, 118))),
            ("rope", 36, 28, paint_rope), ("plate", 110, 170, paint_plate), ("strap", 34, 90, paint_strap), ("iron", 60, 40, bar(STEEL * .94, STEELHI, STEELLOW)), ("steel", 70, 32, bar(rgb(104, 96, 95), rgb(160, 150, 148), rgb(62, 56, 57))), ("brass", 80, 44, bar(BRASS, BRASSHI, BRASSLOW)),
            ("dial", 110, 110, paint_dial), ("net", 150, 130, paint_net), ("dome", 120, 190, paint_dome), ("band", 60, 150, paint_band), ("wood", 260, 40, paint_wood), ("wrap", 48, 40, paint_wrap), ("hook", 170, 50, paint_hook)):
        atlas.chart(name, w, h, paint)
    settle_charts(atlas)


def settle_charts(atlas, gap=4):
    """Each chart, tall ones first, goes to the lowest place where it fits."""
    top = np.full(atlas.size, gap)
    for c in sorted(atlas.charts.values(), key=lambda c: (-c["h"], -c["w"])):
        w = c["w"] + gap
        high = np.array([top[x:x + w].max() for x in range(gap, atlas.size - w)])
        x = int(np.argmin(high)) + gap
        c["x"], c["y"] = x, int(high[x - gap])
        top[x:x + w] = c["y"] + c["h"] + gap
    atlas.used = int(top.max())
    if atlas.used > atlas.size:
        raise RuntimeError(f"atlas is full: {atlas.used}")
