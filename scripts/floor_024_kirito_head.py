"""Kirito's face and hair, drawn after his accepted 2D sheet with the tools of floor_024_yuuki_head.py.

h counts pixels from the middle of the front view, v pixels down from the top. The side view gives depth."""
import math

import numpy as np

from floor_024_kit import rgb, spline
from floor_024_sculpt import area, ease, egg, length, stroke
from floor_024_xi_head import ink
import floor_024_yuuki_head as drawn
from floor_024_yuuki_head import V

PIXEL, CHIN, CHIN_V = .00054, 1.452, 667
# Warmer than the sheet's paper white: by the forge and the evening lamps the game greys people's light (people-light.js),
# and FFD6B6 came out chalky. CHEEK and JAW are the soft tones that round the face without new faces.
SKIN, SHADE = "F8C5A0", "AA7354"
CHEEK, JAW, BLUSH = "E29E7A", "C47E62", "EE9A86"
WHITE, WHITE_SHADE = "F4F4F6", "B0B3C2"
HAIR, HAIR_SHADE, HAIR_LIGHT, HAIR_LINE = "393C46", "25272F", "666C7F", "111318"
LINE = "14151B"
MOUTH = 588


def landmarks():
    """Base head -> sheet, in millimetres, in the order of Yuuki's list."""
    middle = [(-42, 1712), (-82, 1676), (-90.5, 1655), (-93, 1632), (-92.5, 1612), (-91.5, 1598), (-90.5, 1585), (-90, 1566), (-93.5, 1553), (-98.5, 1544), (-106, 1537), (-113.5, 1532),
              (-112, 1526.5), (-109.5, 1520), (-104, 1504), (-100.5, 1498.5), (-97.3, 1494.7), (-97.3, 1490), (-96.7, 1486), (-92.5, 1478), (-90, 1468), (-87.5, 1456), (-83, 1452.5), (-76, 1452),
              (-58, 1455.5), (-40, 1461)]
    outline = [(24, -62, 1466.6), (38.5, -36, 1476.3), (54, -44, 1488), (59.5, -38, 1498), (63.5, -32, 1507), (67, -29, 1515.7), (71, -25, 1528.7), (73, -4, 1542), (74, -1, 1558), (75, -6, 1597),
               (73, -12, 1630), (63, -20, 1672)]
    eye = [(54, -79, 452), (59, -79.2, 434), (71, -77.8, 427), (90, -74, 424.5), (108, -69.5, 428), (122, -65, 438), (117, -66.5, 455), (107, -69.8, 470), (92, -73.8, 481), (76, -77.3, 483), (62, -78.8, 472)]
    eye = [(h * PIXEL * 1000, y, (CHIN + (CHIN_V - v) * PIXEL) * 1000) for h, y, v in eye]
    rest = [(41, -88, 1597), (17, -90, 1496.5)]
    out = drawn.landmarks()
    out[:, 3:] = np.r_[[(0, a, b) for a, b in middle], outline, eye, rest] / 1000
    return out


class Scale:
    pixel, chin, chin_v = PIXEL, CHIN, CHIN_V


wince = drawn.wince


class Face(Scale, drawn.Face):
    egg_centre, egg_size, mouth, below = V(0, .004, 1.562), V(.083, .112, .145), MOUTH, (118, 494)
    marks = staticmethod(landmarks)
    wince = .55

    def frown(self, p):
        """The corners of the mouth down and a little out, the middle of the lips up: a mouth pressed shut in pain."""
        near = np.exp(-((np.abs(p[:, 0]) - .0160) / .0085) ** 2 - ((p[:, 2] - self.high(self.mouth - 3)) / .0080) ** 2) * (p[:, 1] < -.06)
        middle = np.exp(-(p[:, 0] / .008) ** 2 - ((p[:, 2] - self.high(self.mouth + 2)) / .006) ** 2) * (p[:, 1] < -.06)
        return p + np.c_[np.sign(p[:, 0]) * near * .0010, -near * .0004, -near * .0034 + middle * .0008]

    def paint(self, p, n):
        x, v = self.flat(p)
        h, y = np.abs(x), p[:, 1]
        c = np.repeat(rgb(SKIN)[None], len(p), 0)

        def lay(mask, code, much=1.0):
            nonlocal c
            c = ink(c, mask, code, much)
        # Flat shadows: under the fringe, in the corner between brow and eye, under the jaw.
        lay(np.clip((318 + 10 * ease(60, 110, h) - v) / 1.2 + .5, 0, 1), SHADE, .85)
        edge = np.interp(y, [-.088, -.067, -.046, -.027, -.011, -.003, .006, .02], [1.4500, 1.4520, 1.4610, 1.4720, 1.4845, 1.4985, 1.5135, 1.55])
        lay(np.clip((edge - p[:, 2]) / .0007 + .5, 0, 1), SHADE)
        lay(area(x, v, [(-4.5, 508), (-1.5, 513), (-1.5, 541), (-12, 527)], .8), SHADE)
        lay(stroke(x, v, [(-1.6, 526, .3), (-1.4, 534, 1.2), (-1.4, 541, .3)], .8), LINE)
        # Soft modelling, under the flat shadows' edges: the cheeks darken towards the ears, a band of shade along the
        # jaw from below the cheekbone to the chin, a little colour on the cheeks under the eyes.
        below_eye = ease(470, 520, v)
        lay(ease(56, 124, h) * below_eye, CHEEK, .6)
        jaw = ease(-50, 14, v - (636 - .55 * h)) * (1 - ease(667, 690, v - .2 * h))
        lay(jaw * ease(12, 80, h), JAW, .62)
        lay(np.exp(-((h - 80) / 21) ** 2 - ((v - 518) / 13) ** 2), BLUSH, .2)
        return c, 0 * x, .86, 0

    def eye_paint(self, p, n):
        x, v = self.flat(p)
        u, w = np.where(x > 0, x - 81, x + 81), v - 455
        c = np.repeat(rgb(WHITE)[None], len(p), 0)

        def lay(mask, code, much=1.0):
            nonlocal c
            c = ink(c, mask, code, much)
        oval = lambda a, b, dx=0, dy=0: np.clip((1 - np.hypot((u - dx) / a, (w - dy) / b)) * min(a, b) + .5, 0, 1)  # noqa: E731
        lay(np.clip(437 - v + .5, 0, 1), WHITE_SHADE)
        inside = oval(19.4, 31.5)
        lay(oval(21.6, 33.5), "0B0C11")
        lay(inside, "33353D")
        # The lower half grows lighter in three flat steps.
        lay(inside * np.clip((w + 8 - .035 * u * u) + .5, 0, 1), "3E4049")
        lay(inside * np.clip((w - 6 - .030 * u * u) + .5, 0, 1), "55575F")
        lay(inside * oval(9.2, 11, 0, 22), "7C7E86")
        lay(oval(4.6, 9.2, 0, 0), "07080C")
        lay(oval(6.2, 8.4, -13, -15), "FFFFFF")
        return c, 0 * x, .6, 0

    def ears(self):
        """Rings from the top of the ear to the lobe, flat and turned a little away from the head."""
        v = [435.5, 440, 449, 461, 474, 488, 502, 516, 529, 540, 547]
        front = np.c_[[136, 134, 131, 129, 128, 128, 128, 128, 128, 128, 129], [1322, 1312, 1302, 1296, 1294, 1295, 1296, 1297, 1297, 1296, 1297]]
        rear = np.c_[[150, 161, 170, 175, 177.5, 178, 174, 165, 154, 143, 134], [1330, 1340, 1348, 1354, 1357, 1355, 1349, 1340, 1329, 1319, 1308]]
        place = lambda q: np.c_[q[:, 0] * PIXEL, (q[:, 1] - 1285) * PIXEL, CHIN + (CHIN_V - np.array(v)) * PIXEL]  # noqa: E731
        a, b = place(front), place(rear)
        cols = 14
        grid = np.zeros((len(v), cols, 3))
        for i in range(len(v)):
            across = b[i] - a[i]
            out = V(across[1], -across[0], 0) / max(length(across), 1e-6)
            for j in range(cols):
                t = 2 * math.pi * j / cols
                k = .5 - .5 * math.cos(t)
                # The face of the ear is a dish inside a rounded rim.
                thick = .0050 * math.sin(t) * (1 - .62 * math.exp(-((k - .5) / .24) ** 2) if t < math.pi else 1)
                grid[i, j] = a[i] + across * k + out * thick

        def paint(h, w):
            q, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
            t = .5 - .5 * np.cos(2 * math.pi * u)
            near = u < .5
            # Along the ear t runs from the face to the rim, q from the top to the lobe.
            c = np.ones((h, w, 1)) * rgb(SKIN)
            size = 60, 110
            dish = [(.16, .80), (.20, .62), (.34, .50), (.22, .36), (.52, .33), (.72, .44), (.74, .60), (.56, .74)]
            top = [(.40, .18), (.66, .12), (.84, .24), (.84, .34), (.62, .30)]
            for shape in (dish, top):
                c = ink(c, area(t * size[0], q * size[1], [(a * size[0], b * size[1]) for a, b in shape], .8) * near, SHADE)
            for line in ([(.14, .84, .3), (.20, .62, 1), (.34, .50, 1), (.22, .34, .9), (.42, .15, .9), (.70, .09, .3)], [(.30, .32, .3), (.56, .33, .8), (.76, .48, .8), (.66, .66, .3)]):
                c = ink(c, stroke(t * size[0], q * size[1], [(a * size[0], b * size[1], r) for a, b, r in line], .8) * near, "4A3028", .85)
            return ink(c, (u > .52) * 1.0, "E3B592"), 0 * q, .86, 0
        for s in (1, -1):
            self.f.m.unshaded.append(len(self.f.m.rects))
            g = grid * [s, 1, 1]
            self.f.add(g if s > 0 else g[:, ::-1], paint if s > 0 else lambda h, w: tuple(x[:, ::-1] if np.ndim(x) else x for x in paint(h, w)), (150, 150), weight=self.f.headw)

    def build(self):
        head = lambda p: {"Head": np.ones(len(p))}  # noqa: E731
        points, faces, shapes = self.parts["Skin"]
        chart = lambda p: np.c_[.074 * np.arctan2(p[:, 0], -p[:, 1]), p[:, 2]]  # noqa: E731
        m = self.f.m
        m.skin(points, faces, chart, self.paint, (780, 760), head, {**wince(self, "Skin", shapes, self.frown), "Smile": self.smile(points)}, self.round(points, faces))
        points, faces, shapes = self.parts["Eye"]
        m.skin(points, faces, lambda p: np.c_[p[:, 0] - np.sign(p[:, 0]) * .018, p[:, 2]], self.eye_paint, (480, 220), head, wince(self, "Eye", shapes), egg(points, self.egg_centre, self.egg_size))
        self.ears()
        line = lambda h: 476 - 12 * ((h - 90) / 42) ** 2  # noqa: E731

        def closed(h, t):
            thick = np.interp(t, [0, .2, .75, 1], [.8, 3, 4.4, .8])
            return line(h) - thick, line(h) + thick * .5
        shut = lambda h, t: (line(h), line(h) + 1)  # noqa: E731
        lash = [(46, 450, 451), (50, 442, 446.5), (56, 433.5, 441), (64, 427, 435), (76, 422.3, 430), (91, 420.3, 428.2), (106, 422, 429.5), (114.5, 426.5, 433.5), (120, 431, 438.5), (124, 434.5, 439.5), (127, 436.5, 437.5)]
        self.strip(lash, LINE, .0015, 421, closed, None, (160, 24))
        self.strip([(112, 465, 466), (115, 452, 461), (118, 443.5, 455), (120.5, 438, 447.5), (124, 436, 441)], LINE, .0013, None, shut, None, (40, 40))
        self.strip([(47, 423.5, 424.4), (56, 417.6, 419.4), (67, 414.3, 416), (78, 413.2, 414.6), (88, 413.8, 414.4)], "4A3028", .0008, None, shut)
        self.strip([(68, 481, 481.8), (74, 482.6, 484.6), (81, 483.2, 485.2), (88, 482.6, 484.4), (95, 480.4, 481.2)], LINE, .0008, 490, shut)
        mouth = [(0, 587.8, 589.4), (12, 587.6, 589.2), (22, 587, 588.8), (31, 585.8, 587.6), (38, 584.4, 585.2)]
        up = [4.2 * math.exp(-((h - 36) / 14) ** 2) - 1.6 * math.exp(-(h / 14) ** 2) for h, *_ in mouth]
        down = [6.5 * math.exp(-((h - 38) / 13) ** 2) - 1.4 * math.exp(-(h / 14) ** 2) for h, *_ in mouth]
        self.strip(mouth, "4A2C28", .0016, 582, None, {"Smile": [(h * 1.06, a - k, b - k) for (h, a, b), k in zip(mouth, up)],
                                                       "Hurt": [(h * 1.04, a + k, b + k + .9) for (h, a, b), k in zip(mouth, down)]}, (48, 16))
        brow = [(35, 414, 415.6), (43, 406.5, 411.5), (55, 400.2, 406), (71, 395.8, 400.6), (88, 393.4, 396.8), (104, 393, 395.4), (121, 394.6, 395.4)]
        # Knit: the inner ends down and in towards the nose, the outer ends stay.
        knit = lambda h: 10 * max(0, 1 - (h - 35) / 80) ** 1.6  # noqa: E731
        self.strip(brow, LINE, .0022, None, None, {"Smile": [(h, a - 3, b - 3) for h, a, b in brow],
                                                   "Hurt": [(h - .35 * knit(h), a + knit(h), b + knit(h) * 1.1) for h, a, b in brow]}, (96, 16))


class Hair(Scale, drawn.Hair):
    """Short hair: the cap, a dark layer down to the nape, and separate pointed locks from the crown."""
    tones = HAIR, HAIR_SHADE, HAIR_LIGHT, HAIR_LINE, "16181F"
    centre, size, gloss = V(0, .012, 1.600), (.1050, .1070, .1080, .1300), 258
    edges = np.array([(1.452, .050, .030, .062), (1.488, .066, .028, .080), (1.515, .078, .022, .097), (1.542, .092, .020, .111), (1.580, .102, .010, .121), (1.650, .106, 0, .122)])

    glints = set()

    def shine(self, c, u, z, seed=0):
        """One long thin strip across a few big locks, as on the sheet. The others stay plain."""
        if seed not in self.glints:
            return c
        level = self.high(self.gloss) + .006 * math.sin(seed * 2.3) + .002 * np.sin(u * 9)
        across = np.clip((np.minimum(u, 1 - u) - .12) * 20, 0, 1)
        return ink(c, np.clip((z - level) / .0008, 0, 1) * np.clip((level + .0065 - z) / .0008, 0, 1) * across, self.tones[2])

    def lock(self, *keys, glint=False, **kw):
        """Long steps over the crown get a spot between them, so that the lock keeps to the round of the head."""
        if glint:
            self.glints.add(self.seed)
        kw.setdefault("lines", 0)
        out = [keys[0]]
        for a, b in zip(keys, keys[1:]):
            if a[0] == "c" and a[2] > 80:
                turn = b[1] if b[0] == "c" else a[1]
                out.append(("c", a[1] * .4 + turn * .6, 70 if b[0] == "c" else 62, 2, a[4] + 5))
            out.append(b)
        super().lock(*out, **kw)

    def cap(self, rows, cols):
        turn = np.linspace(-180, 180, cols, endpoint=False)
        rim = np.interp(np.abs(turn), [0, 25, 45, 65, 85, 105, 125, 180], [33, 28, 10, -1, -5, -10, -15, -24])
        k = np.linspace(0, 1, rows)[:, None]
        g = self.cap_at(turn * np.ones((rows, 1)), rim + (89 - rim) * k, np.where(k < .01, -.014, 0))

        def paint(h, w):
            v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
            return ink(np.ones((h, w, 1)) * rgb(HAIR), np.clip((.62 - v) * 14, 0, 1), HAIR_SHADE), 0 * v, .90, 0
        self.add(g, paint, (200, 60), caps=(False, True))

    def nape(self, rows, cols):
        """The layer under the locks, from behind one ear to the other, closed towards the neck."""
        turn = np.linspace(-92, 92, cols)
        low = 1.500 + .012 * np.cos(np.arange(cols) * 2.1) - .020 * np.cos(np.radians(turn))
        z = 1.655 - (1.655 - low) * np.linspace(0, 1, rows)[:, None]
        outer = np.array([self.mane_at(turn, q, -.003) for q in z])
        inner = np.array([self.mane_at(turn[::-1] * .97, q[::-1], -.018 + .014 * k) for k, q in zip(np.linspace(0, 1, rows) ** 4, z)])

        def paint(h, w):
            return np.ones((h, w, 1)) * rgb(HAIR_SHADE), np.zeros((h, w)), .90, 0
        self.add(np.concatenate([outer, inner], 1), paint, (80, 60), caps=(True, False))


def hairdo(f, light=False):
    """light: fewer rows everywhere, for phones."""
    h = Hair(f, light=light)
    h.cap(*((7, 20) if light else (10, 30)))
    h.nape(*((5, 11) if light else (8, 17)))
    side = lambda x: x - 259  # noqa: E731

    def lock(*keys, **kw):
        """Places as read from the sheet: (x, v, depth in mm or None, half width), or a key of the cap."""
        h.lock(*[k if isinstance(k[0], str) else ("f", side(k[0]), *k[1:]) for k in keys], **kw)
    back = lambda turn, up, lift, w: ("c", 180 - turn, up, lift, w)  # noqa: E731
    # The nape: short dark points.
    for turn, v, w in ((0, 662, 17), (-34, 646, 17), (35, 640, 17), (-68, 606, 16), (69, 612, 16)):
        z = CHIN + (CHIN_V - v) * PIXEL
        h.lock(("m", turn, 1.575, -2, w), ("m", turn, 1.535, 2, w + 3), ("m", turn, z * .45 + 1.515 * .55, 2, w - 1), ("m", turn * .96, z, 3, 0), shade=.85, weight="mane", rows=8, px=(40, 90))
    # Behind: six broad clumps that lie close on the round of the head, each with its own point.
    for i, (turn, v, w) in enumerate(((-15, 540, 31), (17, 520, 31), (-47, 515, 30), (48, 532, 30), (-78, 528, 27), (78, 510, 27))):
        z = CHIN + (CHIN_V - v) * PIXEL
        h.lock(back(turn * .9, 88, -1, 7), back(turn * .9, 56, 2, 27), back(turn, 26, 3, w + 2), back(turn, 2, 3, w), ("m", turn, z * .5 + .79, 3, w * .62), ("m", turn * 1.03, z, 5, 0),
               rows=12, px=(56, 170), shade=.22, glint=i < 2)
    # One broad lock over each ear, with the low point of the front view.
    lock(("c", -64, 88, -1, 6), ("c", -84, 46, 6, 26), (60, 330, 44, 26), (62, 430, 50, 20), (67, 495, 48, 10), (66, 538, 46, 0), thick=.5, most=.0080)
    lock(("c", 64, 88, -1, 6), ("c", 84, 46, 6, 26), (447, 330, 44, 26), (450, 420, 50, 20), (449, 480, 48, 10), (447, 522, 46, 0), thick=.5, most=.0080)
    # The points that stand off the sides: (turn and height of the root, half width), then the bend and the point.
    usual, h.tones = h.tones, (HAIR, HAIR_SHADE, HAIR_LIGHT, HAIR_SHADE, HAIR_SHADE)
    bold = dict(shade=.10, thick=.75, most=.0100, rows=8)
    for turn, up, w, bend, tip in ((-66, 62, 21, (84, 196, 2, 13), (40, 222, 0, 0)), (-76, 44, 21, (52, 272, 6, 14), (6, 330, 2, 0)), (-84, 24, 20, (40, 356, 14, 14), (4, 424, 14, 0)), (-100, 4, 18, (44, 436, 40, 12), (22, 494, 44, 0)),
                                   (64, 58, 21, (440, 206, 2, 13), (484, 246, 0, 0)), (76, 38, 21, (470, 290, 8, 14), (508, 352, 4, 0)), (88, 18, 19, (474, 366, 22, 12), (504, 414, 24, 0))):
        lock(("c", turn * .9, 80, -8, 7), ("c", turn, up, 1, w), bend, tip, out=V(math.copysign(.70, turn), -.60, .40), **bold)
    h.tones = usual
    full = dict(thick=.55, most=.0095)
    # Three broad locks over each temple, after the side view: (u, v, pixels from the middle of the face, half width).
    for s in (1, -1):
        for keys in (((1225, 150, 56, 12), (1140, 205, 98, 34), (1168, 290, 140, 40), (1206, 385, 148, 28), (1213, 450, 142, 15), (1217, 508, 135, 0)),
                     ((1262, 143, 70, 12), (1255, 205, 152, 30), (1270, 300, 188, 38), (1283, 385, 190, 32), (1292, 445, 186, 16), (1300, 500, 180, 0)),
                     ((1290, 142, 70, 12), (1340, 205, 150, 30), (1366, 300, 190, 40), (1388, 405, 196, 36), (1398, 470, 190, 20), (1404, 520, 182, 0))):
            h.lock(*[("f", s * x, v + (6 if s > 0 and n == len(keys) - 1 else 0), (u - 1285) * PIXEL * 1000, w) for n, (u, v, x, w) in enumerate(keys)], out=V(s, -.15, .25), rows=12, px=(56, 150), thick=.30, most=.0075)
    # Between fringe and temple, down to the brow, as the side view shows.
    for q in (1, -1):
        h.lock(("c", q * 30, 88, -1, 6), ("f", q * 74, 215, -84, 28), ("f", q * 90, 275, -88, 27), ("f", q * 99, 332 + 5 * q, -84, 0), **full)
    # The fringe: one lock beside each opening, three between them, the middle one long between the eyes. It lies close on the brow.
    lock(("c", -22, 88, -1, 6), (182, 225, -86, 26), (160, 292, -94, 30), (150, 350, -90, 17), (144, 390, -84, 8), (142, 424, -80, 0), glint=True, **full)
    lock(("c", 24, 88, -1, 6), (332, 225, -86, 26), (345, 292, -94, 31), (353, 350, -90, 18), (362, 390, -84, 8), (368, 421, -79, 0), glint=True, **full)
    lock(("c", 4, 88, -1, 6), (290, 240, -98, 24), (295, 320, -105, 20), (292, 390, -102, 13), (292, 438, -98, 6), (297, 472, -95, 0), **full)
    lock(("c", -14, 88, -1, 6), (212, 240, -98, 26), (211, 320, -105, 27), (223, 390, -102, 17), (236, 440, -97, 8), (245, 483, -95, 0), **full)
    lock(("c", -6, 88, -1, 6), (246, 240, -104, 28), (251, 330, -110, 33), (264, 410, -105, 24), (277, 465, -100, 11), (287, 506, -98, 0), glint=True, **full)
    return h
