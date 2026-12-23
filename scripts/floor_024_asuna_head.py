"""Asuna's face, braids and long hair, drawn after her accepted 2D sheet, with the tools of floor_024_yuuki_head.py.

h counts pixels from the middle of the front view, v pixels down from the top. The head is built at Yuuki's size
of figure and the whole figure is scaled by GROW at the end, so the sheet's metres are divided by GROW here.
Her face sheet has the layout of Kirito's: the same pixel lies at v + 91 there, so his landmarks are scaled about the chin."""
import math

import numpy as np

from floor_024_kit import rgb
from floor_024_sculpt import area, ease, egg, length, stroke
from floor_024_xi_head import ink
import floor_024_kirito_head as kirito
import floor_024_yuuki_head as drawn
from floor_024_yuuki_head import V

GROW = 1.03
PIXEL, CHIN, CHIN_V = .000441 / GROW, 1.399 / GROW, 576
S = PIXEL / kirito.PIXEL
WIDE = 1.08  # her face is a little wider than his for its height
SKIN, SHADE = "FFD9C2", "E0A688"
WHITE, WHITE_SHADE = "FAF8F6", "D8CCC4"
HAIR, HAIR_SHADE, HAIR_LIGHT, HAIR_LINE, HAIR_INSIDE = "C9834E", "94512E", "EBB584", "5C2C18", "A2603A"  # chestnut: the sheet's DB9A63 darkened for the light of the game
LINE, BROWN = "2A1A14", "6A3A22"
MOUTH = 494


def from_kirito(p):
    """His sheet in metres -> hers, scaled about the chin."""
    p = np.asarray(p, float)
    return np.c_[p[:, 0] * S * WIDE, p[:, 1] * S, CHIN + (p[:, 2] - kirito.CHIN) * S]


def landmarks():
    out = kirito.landmarks()
    goal = from_kirito(out[:, 3:])
    eye = [(41, 350), (48, 338), (65, 328), (90, 325), (118, 333), (137, 350), (130, 370), (115, 385), (95, 392), (72, 391), (52, 378)]
    depth = [-79, -79.2, -77.8, -74, -69.5, -65, -66.5, -69.8, -73.8, -77.3, -78.8]
    first = 26 + 12
    goal[first:first + 11] = [(h * PIXEL, y / 1000 * S, CHIN + (CHIN_V - v) * PIXEL) for (h, v), y in zip(eye, depth)]
    out[:, 3:] = goal
    return out


class Scale:
    pixel, chin, chin_v = PIXEL, CHIN, CHIN_V


class Face(Scale, drawn.Face):
    egg_centre, egg_size, mouth, below = V(0, .004 * S, CHIN + .110 * S), V(.083 * S * WIDE, .112 * S, .145 * S), MOUTH, (118, 403)
    marks = staticmethod(landmarks)
    wince = .55

    def frown(self, p):
        """As kirito.Face.frown, at her size: the corners of the mouth down, the middle of the lips up."""
        near = np.exp(-((np.abs(p[:, 0]) - .0135) / .0070) ** 2 - ((p[:, 2] - self.high(self.mouth - 3)) / .0066) ** 2) * (p[:, 1] < -.048)
        middle = np.exp(-(p[:, 0] / .0066) ** 2 - ((p[:, 2] - self.high(self.mouth + 2)) / .005) ** 2) * (p[:, 1] < -.048)
        return p + np.c_[np.sign(p[:, 0]) * near * .0008, -near * .0003, -near * .0028 + middle * .0006]

    def sew_mouth(self):
        points, faces, shapes = self.parts["Skin"]
        lips = (np.abs(points[:, 0]) < .0140) & (np.abs(points[:, 2] - self.high(self.mouth)) < .0011) & (points[:, 1] < -.064)
        for p in (points, *shapes.values()):
            p[lips, 2] = self.high(self.mouth)

    def smile(self, p):
        near = np.exp(-((np.abs(p[:, 0]) - .0125) / .0066) ** 2 - ((p[:, 2] - self.high(self.mouth - 3)) / .0066) ** 2) * (p[:, 1] < -.048)
        middle = np.exp(-(p[:, 0] / .0066) ** 2 - ((p[:, 2] - self.high(self.mouth + 2)) / .005) ** 2) * (p[:, 1] < -.048)
        return p + np.c_[np.sign(p[:, 0]) * near * .0019, near * .0006, near * .0027 - middle * .0010]

    def paint(self, p, n):
        x, v = self.flat(p)
        h, y = np.abs(x), p[:, 1]
        c = np.repeat(rgb(SKIN)[None], len(p), 0)

        def lay(mask, code, much=1.0):
            nonlocal c
            c = ink(c, mask, code, much)
        # Shade under the jaw and in the corner between brow and eye; the nose is one small flat shadow.
        edge = np.interp(y / S, [-.088, -.067, -.046, -.027, -.011, -.003, .006, .02], [1.4500, 1.4520, 1.4610, 1.4720, 1.4845, 1.4985, 1.5135, 1.55])
        lay(np.clip((CHIN + (edge - kirito.CHIN) * S - p[:, 2]) / .0006 + .5, 0, 1), SHADE)
        lay(area(x, v, [(-3, 418), (0, 423), (0, 440), (-7, 432)], .8), SHADE, .8)
        lay(stroke(x, v, [(-1.2, 430, .3), (-1, 436, 1.0), (-1, 441, .3)], .8), BROWN, .8)
        lay(np.exp(-((h - 72) / 30) ** 2 - ((v - 425) / 18) ** 2) * .35, "F4B4A0")
        return c, 0 * x, .86, 0

    def eye_paint(self, p, n):
        x, v = self.flat(p)
        u, w = np.where(x > 0, x - 80, x + 80), v - 360
        c = np.repeat(rgb(WHITE)[None], len(p), 0)

        def lay(mask, code, much=1.0):
            nonlocal c
            c = ink(c, mask, code, much)
        oval = lambda a, b, dx=0, dy=0: np.clip((1 - np.hypot((u - dx) / a, (w - dy) / b)) * min(a, b) + .5, 0, 1)  # noqa: E731
        lay(np.clip(340 - v + .5, 0, 1), WHITE_SHADE)
        inside = oval(21.5, 33)
        lay(oval(23.6, 35), "3A2014")
        lay(inside, "5E3522")
        # Lighter towards the bottom in flat steps, as on the sheet.
        lay(inside * np.clip((w + 6 - .03 * u * u) + .5, 0, 1), "8A5530")
        lay(inside * np.clip((w - 8 - .028 * u * u) + .5, 0, 1), "B87A45")
        lay(inside * oval(11, 10, 0, 22), "D69A60")
        lay(oval(6, 10.5), "24140C")
        lay(oval(6.4, 8.6, -12, -16), "FFFFFF")
        lay(oval(2.6, 2.6, 9, 18), "FFF4E8")
        return c, 0 * x, .6, 0

    def ears(self):
        """His ears, scaled about the chin."""
        saved = kirito.PIXEL, kirito.CHIN, kirito.CHIN_V
        shift = 96
        kirito.PIXEL, kirito.CHIN, kirito.CHIN_V = PIXEL, CHIN, CHIN_V + shift
        try:
            kirito.Face.ears(self)
        finally:
            kirito.PIXEL, kirito.CHIN, kirito.CHIN_V = saved

    def build(self):
        head = lambda p: {"Head": np.ones(len(p))}  # noqa: E731
        points, faces, shapes = self.parts["Skin"]
        chart = lambda p: np.c_[.074 * np.arctan2(p[:, 0], -p[:, 1]), p[:, 2]]  # noqa: E731
        m = self.f.m
        m.skin(points, faces, chart, self.paint, (780, 760), head, {**kirito.wince(self, "Skin", shapes, self.frown), "Smile": self.smile(points)}, self.round(points, faces))
        points, faces, shapes = self.parts["Eye"]
        m.skin(points, faces, lambda p: np.c_[p[:, 0] - np.sign(p[:, 0]) * .018, p[:, 2]], self.eye_paint, (480, 220), head, kirito.wince(self, "Eye", shapes), egg(points, self.egg_centre, self.egg_size))
        self.ears()
        line = lambda h: 385 - 12 * ((h - 90) / 48) ** 2  # noqa: E731

        def closed(h, t):
            thick = np.interp(t, [0, .2, .75, 1], [.8, 3, 4.4, .8])
            return line(h) - thick, line(h) + thick * .5
        shut = lambda h, t: (line(h), line(h) + 1)  # noqa: E731
        lash = [(41, 350, 351), (46, 341, 345.5), (55, 333, 339), (66, 327, 333), (80, 323, 329.5), (95, 322, 328), (110, 324.5, 331), (122, 329, 336), (131, 335, 342), (137, 341, 345), (141, 345, 346)]
        self.strip(lash, LINE, .0013, 322, closed, None, (160, 24))
        self.strip([(124, 372, 373), (128, 360, 368), (132, 350, 361), (135, 344, 353), (139, 342, 347)], LINE, .0011, None, shut, None, (40, 40))
        self.strip([(50, 318, 319), (62, 312, 313.6), (78, 308.5, 310), (92, 308, 309.4), (104, 309.5, 310.2)], BROWN, .0007, None, shut)
        self.strip([(58, 389, 389.8), (66, 391.5, 393.5), (78, 392.5, 394.5), (90, 391.5, 393.3), (100, 388.5, 389.3)], BROWN, .0007, 400, shut)
        mouth = [(0, 495.5, 497), (10, 495.2, 496.8), (20, 494.2, 495.8), (28, 492.2, 493.6), (33, 490, 490.8)]
        up = [3.6 * math.exp(-((h - 31) / 12) ** 2) - 1.4 * math.exp(-(h / 12) ** 2) for h, *_ in mouth]
        down = [5.5 * math.exp(-((h - 33) / 11) ** 2) - 1.2 * math.exp(-(h / 12) ** 2) for h, *_ in mouth]
        self.strip(mouth, "5A2E26", .0014, 489, None, {"Smile": [(h * 1.06, a - k, b - k) for (h, a, b), k in zip(mouth, up)],
                                                       "Hurt": [(h * 1.04, a + k, b + k + .8) for (h, a, b), k in zip(mouth, down)]}, (48, 16))
        brow = [(38, 300, 301.6), (52, 295, 298.4), (70, 291, 294.4), (88, 289, 292), (104, 289.5, 291.6), (118, 292, 293)]
        knit = lambda h: 9 * max(0, 1 - (h - 38) / 80) ** 1.6  # noqa: E731
        self.strip(brow, BROWN, .0018, None, None, {"Smile": [(h, a - 3, b - 3) for h, a, b in brow],
                                                    "Hurt": [(h - .35 * knit(h), a + knit(h), b + knit(h) * 1.1) for h, a, b in brow]}, (96, 16))


class Hair(Scale, drawn.Hair):
    """Long straight hair parted in the middle, a braid from each temple round to a knot behind, and the mane to the hip."""
    tones = HAIR, HAIR_SHADE, HAIR_LIGHT, HAIR_LINE, HAIR_INSIDE
    centre, gloss = V(0, .010, 1.4806), 150
    size = .0900, .1000, .1100, .1110
    edges = np.array([(.820, .085, .110, .160), (.900, .105, .095, .170), (1.000, .125, .075, .168), (1.100, .135, .062, .160), (1.190, .132, .050, .150), (1.270, .124, .042, .131),
                      (1.360, .110, .044, .120), (1.430, .100, .048, .118), (1.490, .094, .046, .114), (1.535, .082, .034, .108)])

    def shine(self, c, u, z, seed=0):
        """One long thin strip across a few big locks of the crown. The others stay plain."""
        if seed not in self.glints:
            return c
        level = self.high(self.gloss) + .007 * math.sin(seed * 2.3) + .002 * np.sin(u * 9)
        across = np.clip((np.minimum(u, 1 - u) - .14) * 20, 0, 1)
        return ink(c, np.clip((z - level) / .0007, 0, 1) * np.clip((level + .0050 - z) / .0007, 0, 1) * across, self.tones[2])

    def lock(self, *keys, glint=False, **kw):
        if glint:
            self.glints.add(self.seed)
        super().lock(*keys, **kw)

    def cap(self, rows, cols):
        turn = np.linspace(-180, 180, cols, endpoint=False)
        rim = np.interp(np.abs(turn), [0, 15, 45, 65, 85, 105, 125, 180], [36, 34, 18, 4, -10, -18, -24, -28])
        k = np.linspace(0, 1, rows)[:, None]
        up = rim + (89 - rim) * k
        lift = np.where(k < .01, -.014, 0) + .0012 * np.cos(np.radians(turn) * 14) * np.sin(k * math.pi)
        g = self.cap_at(turn * np.ones((rows, 1)), up, lift)

        def paint(h, w):
            v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
            c = np.ones((h, w, 1)) * rgb(HAIR)
            z = np.array([np.interp(np.linspace(0, cols, w), np.arange(cols + 1), np.r_[q, q[0]]) for q in g[..., 2]])
            z = np.array([np.interp(np.linspace(0, rows - 1, h), np.arange(rows), q) for q in z.T]).T
            for i in range(20):
                a = (i + .5) / 20
                c = ink(c, stroke(u * w, v * h, [(a * w, .97 * h, .2), ((a + .004) * w, (.5 + .1 * (i % 3)) * h, 1.6 + i % 2), ((a + .002) * w, .05 * h, 2.6)], 1), HAIR_SHADE, .7)
            return c, 0 * v, .70, 0
        self.add(g, paint, (420, 150), caps=(False, True))

    def mane(self, rows, cols):
        turn = np.linspace(-88, 88, cols)
        low = .935 + .015 * np.cos(np.arange(cols) * 2.3)
        low = low + .10 * (np.abs(turn) / 94) ** 3
        z = 1.535 - (1.535 - low) * np.linspace(0, 1, rows)[:, None]
        ripple = .0030 * np.abs(np.sin(np.radians(turn) * 5.5)) * (1 - ease(1.38, 1.53, z))
        outer = np.array([self.mane_at(turn, q, r - .002 - .010 * ease(1.47, 1.535, q)) for q, r in zip(z, ripple)])
        inner = np.array([self.mane_at(turn[::-2] * .97, q[::-2], -.016 + .012 * k) for k, q in zip(np.linspace(0, 1, rows) ** 4, z)])
        g = np.concatenate([outer, inner], 1)
        share = cols / g.shape[1]

        def paint(h, w):
            v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
            c = ink(np.ones((h, w, 1)) * rgb(HAIR), np.clip((v - .30) * 30, 0, 1), HAIR_SHADE, .8)
            return ink(c, (u / share > 1) * 1.0, HAIR_INSIDE), 0 * v, .70, 0
        self.add(g, paint, (400, 330), "mane")

    def nape(self):
        z, a = np.linspace(1.465, 1.250, 5), np.radians(np.linspace(-98, 98, 11))
        wide = np.interp(z, [1.25, 1.36, 1.465], [.050, .052, .064])
        g = np.array([np.c_[np.sin(a) * w, .024 + np.cos(a) * .070, 0 * a + q] for q, w in zip(z, wide)])
        self.add(np.concatenate([g, (g[:, ::-1] - [0, .006, 0]) * [.95, 1, 1]], 1),
                 lambda h, w: (np.ones((h, w, 1)) * rgb(HAIR_INSIDE), np.zeros((h, w)), .8, 0), (32, 24), "mane")

    def braid(self, links=9, rows=54, cols=10):
        """A plait from the temple round the side of the head to the knot behind, lying on the hair."""
        keys = np.array([(56, 21), (68, 16), (82, 12), (100, 10), (125, 11), (150, 13), (176, 15)], float)
        t = np.linspace(0, 1, rows)
        run = np.r_[0, np.cumsum(np.hypot(*np.diff(keys, axis=0).T))]
        turn, up = (np.interp(t, run / run[-1], keys[:, i]) for i in (0, 1))
        r = .0098 * ease(0, .15, t) * (.60 + .40 * ease(0, .5, t)) + .0015
        bulge = 1 + .15 * np.abs(np.cos(math.pi * links * t))
        a = np.linspace(0, 2 * math.pi, cols, endpoint=False)
        for s in (1, -1):
            p = np.array([self.cap_at(np.float64(s * q), np.float64(b), float(k) * .7) for q, b, k in zip(turn, up, r)])
            d = np.gradient(p, axis=0)
            d /= length(d)[:, None]
            away = p - self.centre
            away /= length(away)[:, None]
            side = np.cross(d, away)
            side /= length(side)[:, None]
            out = np.cross(side, d)
            g = p[:, None] + (side[:, None] * np.cos(a)[None, :, None] * 1.15 + out[:, None] * np.sin(a)[None, :, None] * .85) * (r * bulge)[:, None, None]

            def paint(h, w):
                v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
                k = (v * links) % 1
                across = np.cos(u * 2 * math.pi)
                # Each link is a lock folded over the next: a bright middle, a shaded fold and a drawn edge on each side.
                fold = np.abs(k - .5 - .35 * across)
                c = ink(np.ones((h, w, 1)) * rgb(HAIR), np.clip((fold - .30) * 12, 0, 1), HAIR_SHADE)
                c = ink(c, np.clip((.06 - np.abs(fold - .42)) * 40, 0, 1), HAIR_LINE, .6)
                c = ink(c, np.clip((.16 - np.abs(k - .45 - .3 * across)) * 10, 0, 1) * (np.sin(u * 2 * math.pi) > .2), HAIR_LIGHT, .7)
                return c, 0 * v, .70, 0
            self.add(g if s > 0 else g[:, ::-1], paint, (200, 70), caps=(True, False))

    def knot(self):
        """Where the braids meet behind, the hair is tied in a short tail."""
        self.lock(("c", 180, 16, 6, 18), ("c", 180, 6, 10, 20), ("m", 0, 1.455, 10, 16), ("m", 0, 1.410, 8, 10), ("m", 2, 1.375, 6, 0), shade=.25, rows=9, lines=0, weight="mane", thick=.6, most=.0100)


def hairdo(f, mane=None, side=None, light=False):
    """light: fewer rows everywhere, for phones."""
    h = Hair(f, mane, side, light)
    h.cap(*((8, 26) if light else (12, 40)))
    h.mane(*((10, 17) if light else (19, 27)))
    h.nape()
    h.glints = set()
    # Over the crown: big locks from the parting down to the braid, each with a clean edge; four carry a thin light strip.
    for s in (1, -1):
        for i, (start, up, end, low, w) in enumerate(((8, 66, 52, 22, 26), (6, 80, 84, 16, 28), (4, 89, 116, 14, 28), (176, 80, 146, 14, 27), (179, 64, 172, 15, 24))):
            h.lock(("c", s * start, up, -1, 7), ("c", s * (start * .4 + end * .6), up * .45 + low * .55, 3, w), ("c", s * end, low, 2, w * .7), ("c", s * end * 1.02, low - 6, 1, 0),
                   rows=9, px=(56, 120), lines=0, shade=.22, thick=.35, most=.0060, glint=i in (1, 2))
    # Behind: seven broad clumps below the braid, tapering to V points of slightly different lengths, a little apart at the edges.
    for i, (turn, low, w) in enumerate(((0, .835, 31), (-26, .815, 30), (26, .850, 30), (-52, .860, 29), (52, .840, 29), (-78, .890, 26), (78, .905, 26))):
        bow = 4 * math.sin(i * 2.1 + 1)
        h.lock(("c", 180 - turn * .9, 30, 4, 22), ("c", 180 - turn, 8, 6, w), ("m", turn, 1.42, 8, w + 1), ("m", turn, 1.28, 10, w + 2), ("m", turn + bow * .5, 1.12, 11, w),
               ("m", turn + bow, .99, 10, w * .78), ("m", turn + bow * .6, low + .07, 9, w * .40), ("m", turn - bow * .3, low, 8, 0), rows=21, px=(64, 320), lines=0, weight="mane", shade=.18, thick=.42, most=.0100)
    h.braid(*((7, 30, 7) if light else (9, 54, 10)))
    h.knot()
    full = dict(thick=.55, most=.0095, lines=0)
    # The fringe from the parting: the long strands end on the upper lid, the outer ones frame the cheeks.
    h.lock(("f", -6, 148, None, 5), ("f", -30, 185, None, 18), ("f", -55, 240, -97, 18), ("f", -70, 295, -99, 13), ("f", -75, 342, -97, 0), glow=.4, **full)
    h.lock(("f", 6, 148, None, 5), ("f", 28, 185, None, 16), ("f", 36, 240, -98, 15), ("f", 38, 290, -99, 10), ("f", 40, 332, -97, 0), **full)
    h.lock(("f", 9, 150, None, 5), ("f", 45, 188, None, 16), ("f", 62, 250, -95, 15), ("f", 70, 300, -96, 8), ("f", 74, 335, -94, 0), glow=.4, **full)
    for s in (1, -1):
        h.lock(("f", s * 10, 150, None, 6), ("f", s * 58, 180, None, 22), ("f", s * 90, 240, -88, 22), ("f", s * 108, 320, -78, 18), ("f", s * 116, 400, -66, 10), ("f", s * 120, 470, -58, 0), out=V(s * .75, -.66, 0), **full)
        h.lock(("c", s * 24, 70, 2, 8), ("f", s * 120, 200, None, 22), ("f", s * 140, 280, -50, 24), ("f", s * 150, 380, -40, 20), ("f", s * 146, 480, -38, 12), ("f", s * 140, 560, -42, 0), out=V(s * .85, -.52, 0), **full)
    # Curtains before the shoulders, down the front to the waist.
    for s in (1, -1):
        h.lock(("c", s * 52, 60, 3, 10), ("f", s * 170, 260, -30, 30), ("f", s * 180, 420, -32, 30), ("f", s * 184, 620, -40, 28), ("f", s * 205, 860, -62, 28), ("f", s * 225, 1120, -78, 26),
               ("f", s * 222, 1400, -72, 20), ("f", s * 214, 1640, -66, 0), rows=24, px=(48, 300), lines=0, weight="side", glow=.3, most=.0075, out=[(s * .9, -.4, 0), (s * .2, -.98, 0)])
    return h
