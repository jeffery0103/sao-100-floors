"""The picture of Bell-back: flat colours with hard edges on (u, v), drawn without looking at the shape. Colours are measured from the sheet."""
import numpy as np

from floor_024_creature import ease, mix, rgb, teeth

BLUE, BLUE2, BLUE3 = rgb(78, 95, 104), rgb(53, 65, 73), rgb(99, 121, 128)
BRONZE, BRONZE2, BRONZE3 = rgb(172, 130, 82), rgb(116, 88, 60), rgb(210, 163, 107)
RUST, PATINA, PATINA2 = rgb(156, 112, 66), rgb(150, 171, 120), rgb(104, 136, 112)
CREAM, CREAM2, CREAM3 = rgb(217, 190, 147), rgb(152, 132, 103), rgb(104, 90, 70)
MOSS, MOSS2, MOSS3 = rgb(88, 106, 32), rgb(50, 62, 24), rgb(118, 136, 48)
TOE, TOE2, TOE3 = rgb(128, 74, 55), rgb(86, 50, 39), rgb(166, 104, 78)
FACE, FACE2 = rgb(98, 66, 51), rgb(76, 51, 40)
RED, RED2, RED3 = rgb(152, 90, 64), rgb(94, 62, 50), rgb(194, 142, 110)
GILL, GILL2, GILL3 = rgb(72, 158, 164), rgb(134, 214, 206), rgb(28, 80, 90)  # darker than on the sheet, because they also shine
INSIDE, INSIDE2, INK = rgb(66, 76, 56), rgb(42, 47, 37), rgb(26, 27, 27)
AMBER, AMBER2, WHITE = rgb(224, 146, 48), rgb(128, 72, 26), rgb(252, 248, 236)
TAU = 2 * np.pi


def drawn(f):
    """A picture drawn by hand on (u, v), without looking at the shape."""
    paint = lambda p, n, u, v: f(u, v)  # noqa: E731
    paint.flat = True
    return paint


def line(d, half, soft):
    """Cover of a line at distance d."""
    return 1 - ease(half - soft / 2, half + soft / 2, np.abs(d))


def spikes(u, count, seed, sharp=1.8, gap=.0):
    """Drips of uneven length, 0 to 1; with a gap some of them are missing."""
    t = teeth(u * count + seed * .37, seed)
    return np.clip((t - gap) / (1 - gap), 0, 1) ** sharp


def dabs(u, v, places, soft=.0025):
    """Small upright drops: rows of (u, v, half width, half height)."""
    c = np.zeros(np.shape(u))
    for a, b, w, h in places:
        c = np.maximum(c, 1 - ease(1 - soft / w, 1 + soft / w, np.hypot((u - a) / w, (v - b) / h)))
    return c


def worn(c, u, v, top, low, seed, count, rust=1.0):
    """Old bronze: rust runs down from the crown, green runs up from the rim, both with points. v from top to low."""
    s, u0 = (v - top) / (low - top), u
    u = u + .022 * np.sin(u * 23 + seed) + .010 * np.sin(u * 61 + 2 * seed)  # uneven gaps
    hi = (.8 * spikes(u, count * .55, seed, 3.2, .30) + .25 * spikes(u, count * 2.3, seed + 1, 1.5, .35)) * .80 * rust
    c = mix(c, RUST, ease(.006, -.006, s - hi))
    up = .42 * spikes(u, count * .6, seed + 3, 2.6, .25) + .16 * spikes(u, count * 2.6, seed + 5, 1.3, .2) + .02
    c = mix(c, mix(RUST, BRONZE, .4), ease(-.006, .006, s - 1 + up * 1.2) * (np.sin(u * count * .7 + seed) > -.1))
    up = .40 * spikes(u, count * .5, seed + 7, 3.0, .35) + .14 * spikes(u, count * 2.1, seed + 8, 1.4, .3) + .015
    c = mix(c, PATINA2, ease(-.006, .006, s - 1 + up))
    c = mix(c, PATINA, ease(-.006, .006, s - 1 + up * .62))
    dice = np.random.default_rng(seed)
    places = [(dice.random(), top + (low - top) * (.25 + .5 * dice.random()), .004 + .003 * dice.random(), .014 + .022 * dice.random()) for _ in range(int(count * 1.4))]
    return mix(c, RUST, .9 * dabs(u0, v, places))


def bell(seed, count, crown=True, band=.86, seams=(.14, .34, .56, .78), lift=.28):
    """u from the front to the back of one half, v from the crown to the rim."""
    @drawn
    def f(u, v):
        c = np.outer((1 + lift * ease(.5, .66, u)) * np.where(u > .68 + .03 * np.sin(v * 7 + seed), .80, 1), BLUE)  # one shadow edge; the rear is lifted, it mostly lies in shade
        if not crown:  # in the shadow of the bell above
            c = mix(c, BLUE2, ease(.004, -.004, v - .17 - .05 * np.sin(u * 9)))
        glint = np.abs(u - .20 - .10 * v) < .035 + .03 * spikes(v, 5, seed)
        c = mix(c, BLUE3, .75 * glint * (v > .2) * (v < .52 + .12 * spikes(u, 60, seed)))
        top = .155 if crown else .0
        c = worn(c, u, v, top, band, seed, count)
        for k, a in enumerate(seams):
            a = a + .015 * np.sin(v * 3 + k)
            c = mix(c, PATINA if k % 2 else RUST, .85 * line(u - a - .006, .0045 * (.3 + v), .003) * (v > top))
            c = mix(c, INK, .85 * line(u - a, .0018, .0018) * (v > top))
        if crown:
            ring = mix(np.broadcast_to(BRONZE, (len(u), 3)), BRONZE3, .9 * (np.abs(((u * 5 + seed * .3) % 1) - .4) < .12))
            c = mix(c, ring, ease(top + .003, top - .003, v))
            c = mix(c, INK, .85 * np.maximum(line(v - top, .005, .004), line(v - .085, .0035, .003)))
        rim = mix(BRONZE, BRONZE2, ease(.0, .006, v - band - .74 * (1 - band)))
        rim = mix(rim, BRONZE3, ease(.5, .52, np.sin(u * 37 + seed) * np.sin(u * 11 + 2 * seed)) * (v < band + .7 * (1 - band)))
        rim = mix(rim, PATINA, .7 * (spikes(u, count * 1.2, seed + 9, 1.2, .45) > (v - band) / (1 - band) * .9 + .12))
        c = mix(c, rim, ease(band - .002, band + .002, v))
        return mix(c, INK, .9 * np.maximum(line(v - band, .008, .004), ease(.978, .984, v)))
    return f


@drawn
def paint_inner(u, v):
    """Inside of a bell, v from the rim upwards: a bronze edge, then dark with a brushed border."""
    c = mix(INSIDE, INSIDE2, ease(-.01, .01, v - .42 - .16 * spikes(u, 17, 4, 1)))
    c = mix(c, mix(MOSS2, INSIDE, .4), .8 * (spikes(u, 11, 8, 1.2, .2) > (v - .10) * 2.6))
    c = mix(c, mix(BRONZE2, INSIDE, .25), ease(.10, .09, v))
    return mix(c, INK, .8 * line(v - .10, .008, .006))


@drawn
def paint_hollow(u, v):
    """Inside of the rear bells, in the light of the gills."""
    c = mix(rgb(20, 58, 62), rgb(40, 116, 118), ease(-.01, .01, v - .44 - .20 * spikes(u, 19, 4, 1)))
    c = mix(c, rgb(72, 158, 160), ease(-.01, .01, v - .74 - .20 * spikes(u, 25, 7, 1)))
    c = mix(c, BRONZE2 * .8, ease(.10, .09, v))
    return mix(c, INK, .8 * line(v - .10, .008, .006))


@drawn
def paint_head(u, v):
    """u from the middle ridge to the wing, v from the crown to the brim."""
    c = mix(BLUE, BLUE2, ease(-.004, .004, v - .74 - .05 * np.sin(u * 5) + .30 * ease(.62, 1, u)) * (v < .84))
    facet = (u < .15 * ease(.30, .40, v) * ease(.76, .52, v) * (.75 + .25 * spikes(v, 16, 2, 1)))
    c = mix(c, BLUE3, .9 * facet)
    c = mix(c, BLUE3, .8 * (np.abs(u - .60 - .25 * (v - .5)) < .05 * ease(.45, .62, v)) * (v < .72 + .1 * spikes(u, 40, 5)))
    band = .845
    c = mix(c, mix(RUST, BRONZE, .5), ease(-.005, .005, v - band + .17 * spikes(u, 21, 6, 1.7, .25) * (np.abs(u - .12) < .13)))
    up = .30 * spikes(u, 22, 12, 1.8, .3) * (u > .50)
    c = mix(mix(c, PATINA2, ease(-.005, .005, v - band + up)), PATINA, ease(-.005, .005, v - band + up * .6))
    for a, b in ((.36, .10), (.70, .0)):
        x = u - a - b * v - .05 * np.sin(v * 3)
        c = mix(c, INK, .75 * line(x, .0022, .002) * (v > .18))
    c = mix(c, INK, .9 * ease(.006, .003, u) * (v < .58))
    rim = mix(BRONZE, BRONZE2, ease(.0, .006, v - .955))
    rim = mix(rim, BRONZE3, (np.sin(u * 31 + 1) * np.sin(u * 13) > .42) * (v < .945))
    rim = mix(rim, mix(BLUE3, BRONZE, .45), .6 * (spikes(u, 19, 21, 1, .5) > .25) * (v > .87) * (v < .93) * (u > .3))
    c = mix(c, rim, ease(band - .002, band + .002, v))
    x, y = u - .205, (v - .735) * .50  # the socket of the eye
    c = mix(c, BLUE2, ease(.050, .046, np.hypot(x * .95 - .010, y - .010)))
    c = mix(c, TOE, ease(.034, .031, np.hypot(x, y)))
    c = mix(c, INK, .9 * np.maximum(line(np.hypot(x, y) - .034, .0025, .002), line(v - band, .005, .004)))
    return mix(c, INK, .9 * ease(.984, .990, v))


@drawn
def paint_trunk(u, v):
    """Body under the bells, v from the bells down to the keel."""
    edge = .34 + .05 * np.sin(u * 20) + .03 * np.sin(u * 47)
    c = mix(BLUE2, CREAM2, ease(-.004, .004, v - edge))
    c = mix(c, BRONZE2, .9 * line(v - edge + .02, .022, .006))
    c = mix(c, CREAM3, ease(-.004, .004, v - .70 + .04 * np.sin(u * 31)))
    return mix(c, INK, .8 * line(v - edge, .006, .004))


def tile(shade):
    @drawn
    def f(u, v):
        c = mix(CREAM, CREAM2, ease(-.01, .01, v - .70 + shade - .12 * np.sin(u * 3.1)))
        c = mix(c, CREAM * 1.07, .8 * (np.hypot((u - .34) / .16, (v - .22) / .07) < 1))
        edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
        return mix(mix(c, CREAM3, .8 * ease(.07, .055, edge)), INK, .9 * ease(.036, .026, edge))
    return f


@drawn
def paint_abdomen(u, v):
    """One plate of the tail, u across the half, v down."""
    c = mix(CREAM, CREAM2, np.maximum(ease(-.006, .006, u - .52 - .12 * v), ease(-.006, .006, v - .80)))
    c = mix(c, INK, .75 * ease(.016, .009, u))
    return mix(c, INK, .9 * np.maximum(ease(.93, .95, v), ease(.965, .975, u)))


def limb(top, low, seed, both=True):
    """Blue shell of a limb with a bronze end. u along the limb, v around it with the outer side at .5."""
    @drawn
    def f(u, v):
        d = np.abs(v - .5) * 2
        c = mix(BLUE, BLUE2, ease(-.01, .01, d - .46 - .05 * np.sin(u * 7 + seed)))
        c = mix(c, BLUE3, .85 * (np.abs(v - .44) < .030) * (u > .16) * (u < .52 + .2 * spikes(v, 70, seed)))
        fall = low - .34 * spikes(v, 6, seed, 2.2, .1) - .12 * spikes(v, 19, seed + 1, 1.3, .2)
        c = mix(c, BRONZE, ease(-.006, .006, u - fall))
        c = mix(c, PATINA, .9 * ease(-.006, .006, u - low + .22 * spikes(v, 15, seed + 4, 2, .45)) * (u < low + .04))
        c = mix(c, RUST, ease(.006, -.006, u - top - .34 * spikes(v, 11, seed + 7, 2.2, .35)))
        end = mix(BRONZE, BRONZE2, ease(-.01, .01, d - .46))
        end = mix(end, BRONZE3, (np.abs(v - .42) < .05))
        c = mix(c, end, ease(-.004, .004, u - low - .06))
        c = mix(c, BRONZE, ease(.004, -.004, u - top))
        c = mix(c, mix(BRONZE2, CREAM2, .35), ease(-.01, .01, d - .80))
        c = mix(c, BRONZE2, np.maximum(ease(.014, .010, u), ease(.982, .986, u)))
        ink = np.maximum(line(d - .80, .014, .012), np.maximum(line(u - .017, .004, .004), line(u - .980, .004, .004)))
        return mix(c, INK, .88 * (np.maximum(ink, line(u - low - .06, .005, .004)) if both else ink))
    return f


@drawn
def paint_toe(u, v):
    d = np.abs(v - .5) * 2
    c = mix(TOE, TOE2, ease(-.01, .01, d - .42))
    c = mix(c, TOE3, .9 * (np.abs(v - .45) < .035) * (u > .15) * (u < .72))
    return mix(c, INK, .88 * ease(.035, .022, u))


@drawn
def paint_ball(u, v):
    """Pale joint between two shells, u along the limb."""
    c = mix(CREAM, CREAM2, ease(-.01, .01, np.abs(v - .5) * 2 - .44 - .1 * np.sin(u * 6)))
    c = mix(c, CREAM * 1.07, .9 * (np.hypot((u - .40) / .10, (v - .45) / .05) < 1))
    c = mix(c, CREAM3, ease(-.01, .01, np.abs(v - .5) * 2 - .80))
    return mix(c, INK, .85 * np.maximum(line(u - .68 - .04 * np.sin(v * TAU), .008, .006), np.maximum(ease(.06, .04, u), ease(.95, .97, u))))


@drawn
def paint_hammer(u, v):
    """The hammer claw: u around it with the notch at .5, v from the wrist to the striking edge."""
    lit = np.abs((u + .06) % 1 - .5) * 2  # 1 at the outer side, 0 at the notch
    c = mix(BLUE, BLUE2, ease(-.008, .008, .36 - lit + .04 * np.sin(v * 8)))
    c = mix(c, BLUE3, .85 * (np.abs(u - .10 - .05 * v) < .016 + .012 * spikes(v, 9, 2)) * (v > .16) * (v < .50))
    c = mix(c, RUST, ease(.006, -.006, v - .10 - .52 * spikes(u, 15, 3, 2.2, .35)))
    edge = .80 - .34 * spikes(u + .01 * np.sin(u * 40), 12, 5, 2.0, .05) - .10 * spikes(u, 47, 6, 1.2, .2)
    c = mix(c, PATINA2, ease(-.006, .006, v - edge + .12 * spikes(u, 19, 8, 1, .3)))
    c = mix(c, BRONZE, ease(-.006, .006, v - edge))
    c = mix(c, PATINA, ease(-.005, .005, v - .97 + .42 * spikes(u, 17, 11, 2.4, .5)) * (v > .5))
    dice = np.random.default_rng(4)
    c = mix(c, RUST, dabs(u, v, [(dice.random(), .18 + .42 * dice.random(), .004 + .004 * dice.random(), .016 + .03 * dice.random()) for _ in range(16)]))
    c = mix(c, BRONZE2, .9 * ease(-.008, .008, .36 - lit) * (v > edge))
    c = mix(c, BRONZE3, .9 * (np.sin(u * 41 + 1) * np.sin(u * 17) > .45) * (v > .86) * (v < .965))
    for a in (.0, .22, .78, 1):
        c = mix(c, INK, .8 * line(u - a, .0016, .0016) * (v > .08) * (v < .965))
    return mix(c, INK, .88 * np.maximum(np.maximum(line(v - .84, .0035, .003), ease(.975, .985, v)), ease(.025, .015, v)))


@drawn
def paint_face(u, v):
    """Striking face, v from the edge to the middle."""
    c = mix(FACE, FACE2, (np.abs(u - .5) < .17 + .02 * np.sin(v * 9)))
    return mix(c, INK, .85 * np.maximum(ease(.05, .03, v), .8 * line(np.abs(u - .5) - .17 - .02 * np.sin(v * 9), .005, .005)))


def claw(pale):
    """u from the root to the tip, v around it: .5 the back, 0 and 1 the bite."""
    @drawn
    def f(u, v):
        d = np.abs(v - .5) * 2
        if pale:
            c = mix(CREAM, CREAM2, ease(-.01, .01, d - .42 - .1 * np.sin(u * 4)))
            c = mix(c, CREAM * 1.07, .9 * (np.abs(v - .42) < .028) * (u > .2) * (u < .6))
        else:
            c = mix(BLUE, BLUE2, ease(-.01, .01, d - .40))
            c = mix(c, BLUE3, .85 * (np.abs(v - .44) < .03) * (u > .12) * (u < .34))
            c = mix(c, RUST, ease(.006, -.006, u - .05 - .26 * spikes(v, 12, 6, 2, .3)))
            fall = .56 - .26 * spikes(v, 14, 3, 1.7, .1)
            c = mix(c, mix(BRONZE, BRONZE2, ease(-.01, .01, d - .46)), ease(-.006, .006, u - fall))
            c = mix(c, PATINA, .9 * (u > .56 - .30 * spikes(v, 13, 9, 2.4, .55)) * (u < .60))
        tip = .66 + .03 * np.sin(v * 23)
        c = mix(c, mix(TOE, TOE2, ease(-.01, .01, d - .40)), ease(-.004, .004, u - tip))
        c = mix(c, TOE3, .9 * (np.abs(v - .45) < .02) * (u > tip + .04) * (u < .92))
        c = mix(c, INSIDE2, ease(-.01, .01, d - .84))
        return mix(c, INK, .88 * np.maximum(np.maximum(line(d - .84, .012, .010), .9 * line(u - tip, .006, .005)), ease(.02, .012, u)))
    return f


@drawn
def paint_tooth(u, v):
    return np.broadcast_to(mix(INK, INSIDE2, .5), (len(u), 3))


@drawn
def paint_loop(u, v):
    """Hanging ring and its foot: u along, v around."""
    d = np.abs(v - .5) * 2
    c = mix(mix(BRONZE, BRONZE2, ease(-.02, .02, d - .48)), BRONZE3, .9 * (np.abs(v - .42) < .07))
    c = mix(c, PATINA2, .7 * ((u * 6) % 1 < .22) * (d > .2))
    return mix(c, INK, .85 * np.maximum(np.maximum(line(u - .44, .012, .01), line(u - .56, .012, .01)), np.maximum(ease(.05, .03, u), ease(.95, .97, u))))


@drawn
def paint_moss(u, v):
    """u along the strip, v around it with the outer side at .5."""
    d = np.abs(v - .5) * 2
    c = mix(MOSS, MOSS2, ease(-.02, .02, d - .34 - .22 * spikes(u, 23, 3, 1)))
    c = mix(c, MOSS3, .9 * (d < .20 * spikes(u, 14, 5, 1, .3)))
    return mix(c, INK, .8 * ease(.86, .90, d))


@drawn
def paint_leaf(u, v):
    c = mix(mix(MOSS3, MOSS, ease(-.02, .02, v - .5)), MOSS2, ease(.28, .10, u))
    c = mix(c, rgb(170, 160, 66), ease(.80, .84, u))
    return mix(c, INK, .6 * np.maximum(line(v - .5, .03, .03), np.maximum(ease(.10, .05, v), ease(.90, .95, v))))


@drawn
def paint_cattail(u, v):
    """A stem below, the brown head above."""
    d = np.abs(v - .5) * 2
    c = mix(mix(MOSS3, MOSS2, ease(-.02, .02, d - .5)), mix(mix(RED, RED2, ease(-.02, .02, d - .45)), RED3, .9 * (np.abs(v - .42) < .07)), ease(.49, .5, u) * ease(.91, .90, u))
    return mix(c, INK, .8 * np.maximum(line(u - .5, .012, .01), line(u - .90, .012, .01)))


@drawn
def paint_feeler(u, v):
    d = np.abs(v - .5) * 2
    c = mix(mix(RED, RED2, ease(-.02, .02, d - .46)), RED3, .9 * (np.abs(v - .42) < .07) * ((u * 13) % 1 > .35))
    return mix(c, INK, .75 * line((u * 13) % 1 - .5, .04, .03) * (u > .03))


@drawn
def paint_stalk(u, v):
    c = mix(CREAM, CREAM2, ease(-.02, .02, np.abs(v - .5) * 2 - .52))
    return mix(c, mix(TOE, INK, .3), ease(.16, .13, u))


@drawn
def paint_eye(u, v):
    """The eyeball from the front, x to the outer side."""
    x, y = u * 2 - 1, v * 2 - 1
    r = np.hypot(x + .06, y + .10)
    c = mix(np.broadcast_to(CREAM * .96, (len(u), 3)), CREAM2, ease(.10, .16, y))
    c = mix(c, INK, ease(.70, .67, r))
    c = mix(c, mix(AMBER, AMBER2, ease(-.02, .02, y + .02 + .1 * x)), ease(.60, .57, r))
    c = mix(c, AMBER * 1.12, .9 * ease(.52, .50, r) * (y < -.34))
    c = mix(c, INK, ease(.31, .28, np.hypot(x + .06, (y + .06) / 1.2)))
    return mix(c, WHITE, np.maximum(ease(.15, .12, np.hypot(x - .14, y - .14)), ease(.08, .06, np.hypot(x + .28, y + .34))))


@drawn
def paint_lid(u, v):
    """The hood: u around, v from the top to the brim."""
    c = mix(BRONZE, BRONZE2, np.maximum(ease(.55, .57, v) * ease(.80, .78, v), ease(-.01, .01, np.abs(u - .30) - .30)))
    c = mix(c, BRONZE3, .9 * (np.hypot((u - .22) / .09, (v - .30) / .14) < 1))
    c = mix(c, mix(INSIDE2, BRONZE2, .25), ease(.80, .81, v))
    return mix(c, INK, .88 * np.maximum(line(v - .57, .012, .01), line(v - .80, .03, .02)))


@drawn
def paint_gill(u, v):
    """A feather of the gills, u from the root to the tip, v across."""
    c = mix(mix(GILL3, GILL, ease(.02, .30, u)), GILL2, ease(.42, .80, u + .12 * np.sin(v * 5)))
    rib = np.abs(((v - .5) * (1.3 - .5 * u) * 13 + 26) % 1 - .5)
    c = mix(c, GILL3, .55 * ease(.12, .06, rib) * (u > .05))
    c = mix(c, GILL2 * 1.03, ease(.045, .03, np.abs(v - .5)) * ease(.9, .8, u))
    return mix(c, GILL3 * .8, .8 * np.maximum(ease(.06, .02, v), ease(.94, .98, v)))


@drawn
def paint_stem(u, v):
    """Gristle that carries the fans, in bars."""
    c = mix(rgb(52, 98, 98), rgb(32, 66, 69), ease(-.02, .02, np.abs(v - .5) * 2 - .5))
    return mix(c, INK, .8 * ease(.09, .06, np.abs((u * 7) % 1 - .5)))


CHARTS = (("bell1", 800, 384, bell(1, 17)), ("bellA", 640, 372, bell(4, 15)), ("bellB", 640, 372, bell(7, 14)), ("bell7", 700, 384, bell(10, 16)), ("sideA", 470, 400, bell(13, 11, False, .85, (.2, .5, .8), .12)), ("sideB", 470, 400, bell(17, 11, False, .85, (.24, .55, .82), .12)),
          ("inner", 300, 120, paint_inner), ("hollow", 300, 120, paint_hollow), ("head", 760, 470, paint_head), ("trunk", 420, 170, paint_trunk), ("tile0", 110, 110, tile(0)), ("tile1", 110, 110, tile(.16)), ("abdomen", 220, 130, paint_abdomen),
          ("hammer", 960, 470, paint_hammer), ("face", 300, 110, paint_face), ("arm", 300, 250, limb(.07, .72, 3)), ("thigh", 340, 230, limb(.06, .74, 8)), ("shin", 340, 230, limb(.05, .78, 12)), ("toe", 170, 110, paint_toe), ("ball", 150, 120, paint_ball),
          ("claw", 470, 210, claw(False)), ("finger", 400, 180, claw(True)), ("tooth", 16, 16, paint_tooth), ("loop", 170, 70, paint_loop), ("moss", 420, 100, paint_moss), ("leaf", 180, 34, paint_leaf), ("cattail", 160, 40, paint_cattail),
          ("feeler", 420, 44, paint_feeler), ("stalk", 90, 70, paint_stalk), ("eye", 190, 190, paint_eye), ("lid", 170, 110, paint_lid), ("gill", 240, 110, paint_gill), ("stem", 110, 60, paint_stem))


def paints(atlas):
    for name, w, h, paint in CHARTS:
        atlas.chart(name, w, h, paint)
    atlas.pack()
    print("picture used to row", atlas.used)
