"""Yuuki's face, headband and hair, drawn after her accepted 2D sheet.

Places are given as on the sheet: h pixels from the middle of the front view, v pixels down from the top.
The side view gives depth. The bare head is the CC0 one in data/floor_024_anime_head.glb."""
import math
from pathlib import Path

from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

from floor_024_kit import rgb, spline
from floor_024_sculpt import Warp, area, ease, egg, length, ready_head, stroke
from floor_024_xi_head import ink

PIXEL, CHIN, CHIN_V = .000618, 1.310, 556
SKIN, SHADE = "FFD0B8", "F0A88F"
WHITE, WHITE_SHADE = "FAF8FB", "CFCBDA"
HAIR, HAIR_SHADE, HAIR_LIGHT, HAIR_LINE = "5C367D", "3B1F57", "9A68BC", "25103A"
RED, RED_SHADE, GOLD = "DB2340", "951730", "FFC83E"
MOUTH = 499


def V(*a):
    return np.array(a, float)


def high(v):
    return CHIN + (CHIN_V - np.asarray(v, float)) * PIXEL


def landmarks():
    """Base head -> sheet, in millimetres: the middle line, the outline, the eye, the brow and the corner of the mouth."""
    middle = [(-38.5, 1586.5, -42, 1553), (-78.6, 1556, -84, 1520), (-91.7, 1534.7, -94, 1500), (-96.6, 1509.8, -98, 1478), (-95.3, 1487.8, -98, 1460),
              (-92.8, 1477.4, -97, 1447), (-90.1, 1465.8, -95.5, 1431), (-87.1, 1440.8, -92, 1407), (-89.6, 1428.9, -91, 1394.5), (-93.9, 1422.4, -94.5, 1385.6),
              (-100, 1417.1, -100.5, 1380.5), (-106.6, 1411.4, -107.3, 1376), (-103.6, 1406.9, -105.8, 1371.8), (-99.5, 1402, -103.6, 1366.9), (-96.6, 1389.7, -100, 1352.6),
              (-93.2, 1387.7, -98.0, 1348.3), (-89, 1386.7, -95, 1345.2), (-90.6, 1383.6, -95.2, 1342), (-90.6, 1381.1, -94, 1338.5), (-85.2, 1373.3, -91, 1332),
              (-82.1, 1367, -88.5, 1324.5), (-78.5, 1356.5, -85, 1314.3), (-75.3, 1354.4, -82, 1311), (-69.2, 1354.5, -76, 1311), (-53.6, 1357.4, -60, 1316), (-38.2, 1361.9, -40, 1325)]
    outline = [(24.5, -49.5, 1365.8, 24, -60, 1321), (39.8, -24.1, 1377.9, 38.5, -34, 1331.5), (59.7, -39.2, 1389.9, 54, -44, 1343), (66.8, -32.6, 1399.3, 60, -37, 1351),
               (71.1, -27.5, 1408.8, 63.7, -31, 1359), (74.7, -24.5, 1419.8, 66.7, -28, 1367), (80.3, -22.6, 1437.5, 69.5, -25, 1382), (84.5, .3, 1453.1, 71, -2, 1397),
               (87.6, -1.4, 1468.8, 71.5, 0, 1412), (92.1, -9.5, 1505.8, 73, -6, 1450), (88.7, -16, 1528.7, 71, -12, 1478), (73.7, -24.8, 1555.9, 61, -20, 1510)]
    eye = [(26.4, -75.5, 1444.1, 42, -77, 408), (31.4, -76.8, 1454.1, 47, -77.5, 388), (40, -75.6, 1457.9, 60, -76.3, 378), (50.3, -70.4, 1456.4, 79, -72.2, 376.5),
           (57.9, -65.1, 1452.3, 93, -68.3, 384), (63, -61.1, 1446.4, 104, -64.8, 399), (59.4, -62.9, 1437.9, 99, -66, 415), (53.3, -66.5, 1433.5, 89, -69, 428),
           (44.8, -71.2, 1432.1, 75, -72.6, 436), (35.6, -73.5, 1434.4, 60, -76, 437), (28.4, -74.6, 1438.7, 47, -77.3, 428)]
    eye = [(*a, h * PIXEL * 1000, y, float(high(v)) * 1000) for *a, h, y, v in eye]
    rest = [(38.6, -88, 1484, 41, -91, 1451), (12.2, -87.1, 1387.2, 13.6, -88.5, 1347.3)]
    return np.r_[[(0, a, b, 0, c, d) for a, b, c, d in middle], outline, eye, rest] / 1000


def wince(face, part, shapes, frown=None):
    """The "Hurt" shape of a part: the lids part way down, as in "Blink", and the mouth pulled down by frown(points).
    The eyeball stays. Half way the lid would pass behind it, so the lid is kept in front of the ball."""
    points = face.parts[part][0]
    if part == "Eye":
        return {**shapes, "Hurt": points}
    moved = points + face.wince * (shapes["Blink"] - points)
    ball, faces, _ = face.parts["Eye"]
    tree = BVHTree.FromPolygons(ball.tolist(), faces.tolist())
    for i in np.flatnonzero(length(moved - points) > 1e-6):
        hit = tree.ray_cast(Vector((moved[i, 0], -1, moved[i, 2])), Vector((0, 1, 0)))[0]
        if hit is not None:
            moved[i, 1] = min(moved[i, 1], hit.y - .0006)
    return {**shapes, "Hurt": frown(moved) if frown else moved}


class Sheet:
    """The scale of a 2D sheet: metres for a pixel, and the height of the chin there and on the figure."""
    pixel, chin, chin_v = PIXEL, CHIN, CHIN_V

    def high(self, v):
        return self.chin + (self.chin_v - np.asarray(v, float)) * self.pixel


class Face(Sheet):
    """The warped head with her drawn face, and lashes and brows as thin sheets cut to the lines of the sheet."""
    egg_centre, egg_size, mouth = V(0, .004, 1.420), V(.080, .108, .135), MOUTH
    marks = staticmethod(landmarks)
    below = 100, 447  # on the cheek just under the closed eye: how far out at most, and the height
    wince = .55  # how far the lids come down in "Hurt"; 0: no such shape

    def __init__(self, f):
        self.f, self.warp, self.trees = f, Warp(self.marks()), {}
        self.parts = {}
        for name, (points, faces, shapes) in ready_head(Path(__file__).parent / "data/floor_024_anime_head.glb").items():
            if name != "Ears":
                self.parts[name] = self.warp(points), faces, {k: self.warp(v) for k, v in shapes.items()}
        self.sew_mouth()
        self.raise_eyes()

    def raise_eyes(self):
        """The eyeball fills the rim of the lids, so that no lid hides its white from the side."""
        rim = self.marks()[38:49, 3:]
        form = lambda h, z: np.c_[np.ones(len(h)), h, h ** 2, h ** 3, z]  # noqa: E731
        fit = np.linalg.lstsq(form(rim[:, 0], rim[:, 2]), rim[:, 1], rcond=None)[0]
        points, _, shapes = self.parts["Eye"]
        for p, behind in (points, .0006), (shapes["Blink"], .0030):
            p[:, 1] = form(np.abs(p[:, 0]), points[:, 2]) @ fit + behind

    def sew_mouth(self):
        """The lips lie on one line."""
        points, faces, shapes = self.parts["Skin"]
        lips = (np.abs(points[:, 0]) < .0170) & (np.abs(points[:, 2] - self.high(self.mouth)) < .0013) & (points[:, 1] < -.080)
        for p in (points, *shapes.values()):
            p[lips, 2] = self.high(self.mouth)

    def smile(self, p):
        near = np.exp(-((np.abs(p[:, 0]) - .0150) / .0080) ** 2 - ((p[:, 2] - self.high(self.mouth - 3)) / .0080) ** 2) * (p[:, 1] < -.06)
        middle = np.exp(-(p[:, 0] / .008) ** 2 - ((p[:, 2] - self.high(self.mouth + 2)) / .006) ** 2) * (p[:, 1] < -.06)
        return p + np.c_[np.sign(p[:, 0]) * near * .0024, near * .0008, near * .0034 - middle * .0012]

    def frown(self, p):
        """The corners of the mouth down and a little out, the middle of the lips up: a mouth pressed shut in pain."""
        near = np.exp(-((np.abs(p[:, 0]) - .0160) / .0085) ** 2 - ((p[:, 2] - self.high(self.mouth - 3)) / .0080) ** 2) * (p[:, 1] < -.06)
        middle = np.exp(-(p[:, 0] / .008) ** 2 - ((p[:, 2] - self.high(self.mouth + 2)) / .006) ** 2) * (p[:, 1] < -.06)
        return p + np.c_[np.sign(p[:, 0]) * near * .0010, -near * .0004, -near * .0042 + middle * .0008]

    def flat(self, p):
        return p[:, 0] / self.pixel, self.chin_v - (p[:, 2] - self.chin) / self.pixel

    def paint(self, p, n):
        x, v = self.flat(p)
        h, y = np.abs(x), p[:, 1]
        c = np.repeat(rgb(SKIN)[None], len(p), 0)

        def lay(mask, code, much=1.0):
            nonlocal c
            c = ink(c, mask, code, much)
        lay(np.exp(-((h - 88) / 30) ** 4 - ((v - 456) / 13) ** 4), "F4B7A8", .45)
        # One flat shadow under the fringe, one under the jaw.
        teeth = 326 + 24 * ease(60, 110, h)
        lay(np.clip((teeth - v) / 1.2 + .5, 0, 1), SHADE, .85)
        edge = np.interp(y, [-.088, -.076, -.060, -.040, -.020, 0, .02], [1.3085, 1.3105, 1.3125, 1.3205, 1.335, 1.356, 1.40])
        lay(np.clip((edge - p[:, 2]) / .0007 + .5, 0, 1), SHADE)
        # The nose.
        lay(area(x, v, [(0, 450), (3, 457), (0, 464), (-1.5, 457)], .8), SHADE)
        lay(stroke(x, v, [(0, 450, .2), (.2, 457, 1.6), (0, 463.5, .2)], .8), "8A4348")
        return c, 0 * x, .86, 0

    def eye_paint(self, p, n):
        x, v = self.flat(p)
        u, w = np.where(x > 0, x - 65.5, x + 65.5), v - 405
        c = np.repeat(rgb(WHITE)[None], len(p), 0)

        def lay(mask, code, much=1.0):
            nonlocal c
            c = ink(c, mask, code, much)
        oval = lambda a, b, dx=0, dy=0: np.clip((1 - np.hypot((u - dx) / a, (w - dy) / b)) * min(a, b) + .5, 0, 1)  # noqa: E731
        lay(np.clip(391 - v + .10 * (np.abs(x) - 65) + .5, 0, 1), WHITE_SHADE)
        inside = oval(20.8, 30.2)
        lay(oval(23, 32.6), "360A22")
        lay(inside, "C01C3C")
        lay(inside * np.clip(-1.5 - w * .8, 0, 1), "7E1032")
        lay(inside * oval(18, 17, 0, 14), "EA3350")
        lay(inside * oval(10.5, 7.5, 0, 23), "F9959C")
        lay(oval(6.6, 11.5, 0, 3), "2C0822")
        lay(oval(7.8, 9.3, -12.5, -14), "FFFFFF")
        lay(oval(3.6, 3.8, 13.5, 18), "FFFFFF")
        lay(oval(1.6, 1.8, -4.5, -8), "FFFFFF")
        return c, 0 * x, .6, 0

    def depth(self, h, v, shape=None):
        points, faces, shapes = self.parts["Skin"]
        eye, more, _ = self.parts["Eye"]
        p = np.r_[shapes[shape] if shape else points, eye]
        tree = self.trees.setdefault(shape, BVHTree.FromPolygons(p.tolist(), faces.tolist() + (more + len(points)).tolist()))
        return tree.ray_cast(Vector((h * self.pixel, -1, float(self.high(v)))), Vector((0, 1, 0)))[0].y

    def strip(self, columns, colour, lift, at, shut=None, moves=None, px=(128, 24)):
        """A thin sheet on both sides. columns: (h, upper v, lower v), at: the height where the face gives its depth,
        shut: h -> (upper, lower) with closed eyes, moves: {shape: columns}."""
        a = np.asarray(columns, float)
        away = np.array([[self.depth(h, at or v) for h, v in zip(a[:, 0], a[:, 1] * (1 - k) + a[:, 2] * k)] for k in (0, .5, 1)]) - lift
        away = np.array([np.convolve(np.r_[q[0], q, q[-1]], [.25, .5, .25], "valid") for q in away])

        def sheet(s, b, y):
            return np.array([np.c_[s * b[:, 0] * self.pixel, y[k] + (.0004 if k in (0, 2) else 0), self.high(b[:, 1] * (1 - k / 2) + b[:, 2] * k / 2)] for k in range(3)])

        def drawn(height, w):
            return np.ones((height, w, 1)) * rgb(colour), np.zeros((height, w)), .8, 0
        for s in (-1, 1):
            keys = {name: sheet(s, np.asarray(b, float), away) for name, b in (moves or {}).items()}
            if shut:
                b = np.c_[a[:, 0], [shut(h, i / (len(a) - 1)) for i, h in enumerate(a[:, 0])]]
                y = np.array([self.depth(min(h, self.below[0]), self.below[1]) for h in a[:, 0]]) - lift - .0010
                keys["Blink"] = sheet(s, b, np.minimum(y, away + .002))
                if self.wince and "Hurt" not in keys:
                    # Lids part way down: between open and shut, never behind the open place. The outer end, where the lid
                    # itself hardly moves, comes down less, or the white shows above it.
                    k = self.wince * (1 - .7 * np.linspace(0, 1, len(a)) ** 2)
                    keys["Hurt"] = sheet(s, a * (1 - k[:, None]) + b * k[:, None], np.minimum(away, away * (1 - k) + np.minimum(y, away + .002) * k))
            self.f.m.unshaded.append(len(self.f.m.rects))
            self.f.add(sheet(s, a, away), drawn, px, closed=False, facing=(0, -1, 0), weight=self.f.headw, keys=keys)

    def ears(self):
        """Slim pointed ears: rings from the side of the head to the tip."""
        top = spline(np.array([(0, .060, -.016, 1.419), (.35, .082, .001, 1.4185), (.7, .102, .023, 1.4225), (1, .1190, .0425, 1.4258)]), 9)
        low = spline(np.array([(0, .062, -.020, 1.371), (.25, .079, -.006, 1.3665), (.6, .0985, .016, 1.386), (.85, .111, .032, 1.408), (1, .1190, .0428, 1.4252)]), 9)
        front = V(.55, -.80, 0) / math.hypot(.55, .80)
        grid = np.zeros((9, 10, 3))
        for i in range(9):
            thick = .0052 * (1 - (i / 8) ** 2) + .0004
            for j in range(10):
                a = 2 * math.pi * j / 10
                k = .5 - .5 * math.cos(a)
                grid[i, j] = top[i] * (1 - k) + low[i] * k + front * thick * math.sin(a) * (.55 if j < 5 else 1)

        def paint(h, w):
            v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
            c = np.ones((h, w, 1)) * rgb(SKIN)
            shell = [(.14, .18), (.20, .42), (.14, .66), (.25, .90), (.315, .66), (.33, .42), (.40, .22), (.28, .10)]
            c = ink(c, area(u * w, v * h, [(a * w, b * h) for a, b in shell], .8), SHADE)
            c = ink(c, stroke(u * w, v * h, [(a * w, b * h, r) for (a, b), r in zip(shell[:4], (.4, 1.0, 1.0, .2))], .8), "7C3D44", .9)
            c = ink(c, (u > .52) * 1.0, "EFC3B3")
            return ink(c, np.clip(1.5 - np.minimum.reduce([u, 1 - u, np.abs(u - .5)]) * w, 0, 1), "6B343F", .7), 0 * v, .86, 0
        for s in (-1, 1):
            self.f.m.unshaded.append(len(self.f.m.rects))
            self.f.add(grid * [s, 1, 1], paint, (180, 110), weight=self.f.headw)

    def round(self, points, faces):
        """Directions to shade the skin with: nearly an egg that leans to the light, with a little of the true form for the profile."""
        a, b, c = (points[faces[:, i]] for i in range(3))
        own = np.zeros_like(points)
        for i in range(3):
            np.add.at(own, faces[:, i], np.cross(b - a, c - a))
        own /= np.maximum(length(own), 1e-12)[:, None]
        n = .82 * egg(points, self.egg_centre, self.egg_size) + .18 * own + [0, -.18, .22]
        return n / length(n)[:, None]

    def build(self):
        head = lambda p: {"Head": np.ones(len(p))}  # noqa: E731
        points, faces, shapes = self.parts["Skin"]
        chart = lambda p: np.c_[.074 * np.arctan2(p[:, 0], -p[:, 1]), p[:, 2]]  # noqa: E731
        m = self.f.m
        m.skin(points, faces, chart, self.paint, (780, 720), head, {**wince(self, "Skin", shapes, self.frown), "Smile": self.smile(points)}, self.round(points, faces))
        points, faces, shapes = self.parts["Eye"]
        m.skin(points, faces, lambda p: np.c_[p[:, 0] - np.sign(p[:, 0]) * .018, p[:, 2]], self.eye_paint, (480, 220), head, wince(self, "Eye", shapes), egg(points, self.egg_centre, self.egg_size))
        self.ears()
        lash = [(35.5, 397, 399), (40, 387, 394), (46, 380, 388), (56, 373.5, 381.5), (70, 370.3, 379), (84, 371.5, 380), (95, 376, 386), (102, 382, 395), (107, 388, 403), (111, 392, 400), (117, 394.5, 395.5)]

        def closed(h, t):
            middle = 430 - 13 * ((h - 72) / 36) ** 2
            thick = np.interp(t, [0, .2, .75, 1], [.8, 3, 4.6, .8])
            return middle - thick, middle + thick * .6
        self.strip(lash, "260D2C", .0015, 372, closed, None, (160, 24))
        shut = lambda h, t: (430 - 13 * ((h - 72) / 36) ** 2, 431 - 13 * ((h - 72) / 36) ** 2)  # noqa: E731
        self.strip([(94, 426, 427), (98, 414, 423), (102, 402, 417), (105, 396, 410), (109, 394, 401)], "260D2C", .0013, None, shut, None, (40, 40))
        self.strip([(38, 374, 374.8), (46, 368, 369.4), (62, 364.2, 366), (76, 364.4, 365.8), (86, 366.8, 367.4)], "B8786E", .0008, None, shut)
        self.strip([(50, 435.4, 436.2), (57, 436.6, 438.6), (68, 437, 439.2), (78, 436, 438.2), (86, 433.4, 434.2)], "3B1530", .0008, 444, shut)
        mouth = [(0, 498.8, 501.2), (6, 498.5, 500.9), (11, 497.6, 499.9), (17, 495.3, 497.2), (22.5, 493.2, 493.9)]
        up = [4.6 * math.exp(-((h - 24) / 11) ** 2) - 1.9 * math.exp(-(h / 11) ** 2) for h, *_ in mouth]
        # Her mouth smiles at rest, so the corners must come further down to turn it over.
        down = [9.5 * math.exp(-((h - 23) / 9) ** 2) - 1.2 * math.exp(-(h / 10) ** 2) for h, *_ in mouth]
        self.strip(mouth, "5E2231", .0006, 493, None, {"Smile": [(h * 1.12, a - k, b - k) for (h, a, b), k in zip(mouth, up)],
                                                       "Hurt": [(h * 1.04, a + k, b + k + .8) for (h, a, b), k in zip(mouth, down)]}, (48, 16))
        brow = [(34, 349.5, 350.3), (42, 344.2, 347), (54, 340.6, 343.8), (68, 338.6, 342), (82, 339, 342), (94, 342, 344.2), (106, 348.5, 349.2)]
        # Knit: the inner ends down and in towards the nose, the outer ends stay.
        knit = lambda h: 9 * max(0, 1 - (h - 34) / 72) ** 1.6  # noqa: E731
        self.strip(brow, "34153F", .0022, None, None, {"Smile": [(h, a - 4, b - 4) for h, a, b in brow],
                                                       "Hurt": [(h - .35 * knit(h), a + knit(h), b + knit(h) * 1.1) for h, a, b in brow]}, (96, 16))


# ---------- hair ----------

class Hair(Sheet):
    """A closed cap, the long mane behind it, and free flat locks over both.

    A lock is a list of spots: ("f", h, v, depth in mm or None for the cap, half width in pixels) on the front view,
    ("c", turn from the front, height, lift in mm, half width in mm) on the cap, or ("m", turn from the back, height in m, lift, half width) on the mane."""
    tones = HAIR, HAIR_SHADE, HAIR_LIGHT, HAIR_LINE, "2E1746"  # plain, shade, light, line, inside
    centre, gloss = V(0, .010, 1.450), 196  # gloss: the height of the shine on the sheet
    size = .1010, .1200, .1230, .1270  # the cap: to the side, front, back and top
    # Height, half width, depth of the front edge and of the back.
    edges = np.array([(.900, .116, .070, .178), (1.000, .128, .064, .170), (1.100, .134, .060, .159), (1.188, .130, .050, .148), (1.277, .124, .042, .131),
                      (1.366, .113, .038, .1240), (1.440, .106, .026, .1250), (1.490, .098, .036, .120), (1.535, .080, .034, .112)])

    def __init__(self, f, mane=None, side=None, light=False):
        self.f, self.seed, self.rects, self.light, self.grids, self.tree = f, 0, [], light, [], None
        self.weigh = {"mane": mane or f.headw, "side": side or f.headw, None: f.headw}

    def reach(self, d):
        """How far the cap lies from the middle of the head."""
        d = np.asarray(d, float)
        side, front, back, top = self.size
        size = np.stack([side + .012 * np.clip(-d[..., 2], 0, 1), np.where(d[..., 1] < 0, front, back), np.where(d[..., 2] > 0, top, .20)], -1)
        return (np.abs(d / size) ** 2.15).sum(-1) ** (-1 / 2.15)

    def cap_at(self, turn, up, lift=0.0):
        a, b = np.radians(turn), np.radians(up)
        d = np.stack([np.sin(a) * np.cos(b), -np.cos(a) * np.cos(b), np.sin(b) * np.ones_like(a)], -1)
        return self.centre + d * (self.reach(d) + lift)[..., None]

    def mane_at(self, turn, z, lift=0.0):
        wide, front, back = (np.interp(z, self.edges[:, 0], self.edges[:, i]) for i in (1, 2, 3))
        a = np.radians(turn)
        x, y = np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .86, np.abs(np.cos(a)) ** .86
        return np.stack([x * (wide + lift), front + y * (back - front + lift), z * np.ones_like(a)], -1)

    def spot(self, key):
        kind, a, b, c, w = key
        if kind == "c":
            return (*self.cap_at(np.float64(a), np.float64(b), c / 1000), w / 1000)
        if kind == "m":
            return (*self.mane_at(np.float64(a), np.float64(b), c / 1000), w / 1000)
        x, z = a * self.pixel, float(self.high(b))
        if c is None:
            y = np.linspace(-.14, self.centre[1], 80)
            d = np.c_[np.full(80, x), y, np.full(80, z)] - self.centre
            on = length(d) <= self.reach(d / length(d)[:, None])
            c = (y[on][0] if on.any() else self.centre[1]) * 1000 - 5
        return x, c / 1000, z, w * self.pixel

    def add(self, g, paint, px, weight=None, **kw):
        self.f.m.unshaded.append(len(self.f.m.rects))
        self.rects.append(len(self.f.m.rects))
        self.grids.append(g)
        self.f.add(g, paint, px, weight=self.weigh[weight], **kw)

    def shine(self, c, u, z, seed=0):
        """Light patches with a toothed lower edge around the crown, as on the sheet."""
        level = self.high(self.gloss) + .009 * np.sin(u * 5 + seed * 2.3) * .7
        tooth = np.abs(((u * 2.6 + seed * .37) % 1) * 2 - 1)
        return ink(c, np.clip((z - level + .012 * tooth + .003) / .0010, 0, 1) * np.clip((level + .011 - z) / .0010, 0, 1), self.tones[2], .9)

    def drawn(self, seed, shade, lines, z, glow, calm):
        """One clump: a crisp shaded side that narrows to the point, dark edges, a few drawn hairs and the shine of the crown."""
        def paint(h, w):
            v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
            c = np.ones((h, w, 1)) * rgb(self.tones[0])
            if glow:
                k = np.clip(1 - np.abs(v - glow) / .26, 0, 1)
                c = ink(c, np.clip((.30 * k - np.abs(u - (.36 if seed % 2 else .62))) * w / 1.5 + .5, 0, 1) * (k > 0), self.tones[2], .85)
            side = shade * (.60 + .40 * np.sin(v * 3 + seed * 1.7))
            c = ink(c, np.clip((side - (u if seed % 2 else 1 - u)) * w / 1.5 + .5, 0, 1), self.tones[1])
            c = self.shine(c, u, np.interp(v, np.linspace(0, 1, len(z)), z), seed)
            for i in range(lines):
                x, a = .30 + .40 * ((seed * .37 + i * .41) % 1), .08 + .3 * ((seed * .61 + i * .27) % 1)
                c = ink(c, stroke(u * w, v * h, [(x * w, a * h, .2), ((x + .05) * w, (a + .25) * h, .7), ((x + .02) * w, (a + .52) * h, .1)], .7), self.tones[3], .7)
            if calm:
                # Broad shade that opens towards the point, as between the clumps of the sheet.
                c = ink(c, np.clip((.62 * ease(.50, 1, v) * (1 - .25 * (seed % 3)) - (u if seed % 2 else 1 - u)) * w / 1.5 + .5, 0, 1), self.tones[1])
            return ink(c, np.clip(1.6 - np.minimum(u, 1 - u) * w, 0, 1) * ease(*((.45, .75) if calm else (0, .10)), v), self.tones[3], .9), 0 * v, .70, 0
        return paint

    def lock(self, *keys, shade=.32, rows=11, px=(36, 120), lines=1, thick=.36, weight=None, glow=0, most=.0060, out=None, calm=False):
        a = np.array([self.spot(k) for k in keys], float)
        if self.light:
            rows, px = max(5, (rows + 1) // 2), (px[0] * 3 // 4, px[1] * 2 // 3)
        run = np.r_[0, np.cumsum(length(np.diff(a[:, :3], axis=0)))]
        a = spline(np.c_[run / run[-1], a], rows)
        p = a[:, :3]
        d = np.gradient(p, axis=0)
        d /= length(d)[:, None]
        turn = np.atleast_2d(out) if out is not None else None
        away = turn[0] + (turn[-1] - turn[0]) * np.linspace(0, 1, rows)[:, None] if out is not None else p - np.c_[0 * p[:, 0], 0 * p[:, 0] + .015, np.minimum(p[:, 2], self.centre[2] * .6 + p[:, 2] * .4)]
        side = np.cross(d, away)
        side /= length(side)[:, None]
        up = np.cross(side, d)
        up *= np.sign(np.einsum("ni,ni->n", up, away))[:, None]
        wide = np.maximum(a[:, 3], .0002)
        tall = np.minimum(wide * thick, most)
        across, rise = V(1, .55, 0, -.55, -1, 0), V(0, .80, 1, .80, 0, -.4)
        g = p[:, None] + side[:, None] * (across * wide[:, None])[..., None] + up[:, None] * (rise * tall[:, None])[..., None]
        seed = self.seed
        self.seed += 1
        front = self.drawn(seed, shade, lines, p[:, 2], glow, calm)

        def paint(h, w):
            near = front(h, max(8, w * 4 // 6))[0]
            return np.concatenate([near, np.ones((h, w - near.shape[1], 1)) * rgb(self.tones[4])], 1), np.zeros((h, w)), .70, 0
        self.add(g, paint, px, weight)

    def both(self, *keys, **kw):
        """The lock and its mirror image."""
        self.lock(*keys, **kw)
        if "out" in kw:
            kw["out"] = np.atleast_2d(kw["out"]) * [-1, 1, 1]
        self.lock(*[(k, -a, *rest) for k, a, *rest in keys], **kw)

    def cap(self, rows, cols):
        turn = np.linspace(-180, 180, cols, endpoint=False)
        # The rim lies behind the band in front and runs down behind the ears.
        rim = np.interp(np.abs(turn), [0, 25, 45, 65, 85, 105, 125, 180], [22, 20, 14, 2, -12, -20, -26, -30])
        k = np.linspace(0, 1, rows)[:, None]
        up = rim + (89 - rim) * k
        lift = np.where(k < .01, -.016, 0) + .0016 * np.cos(np.radians(turn) * 14) * np.sin(k * math.pi)
        g = self.cap_at(turn * np.ones((rows, 1)), up, lift)

        def paint(h, w):
            v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
            c = np.ones((h, w, 1)) * rgb(HAIR)
            z = np.array([np.interp(np.linspace(0, cols, w), np.arange(cols + 1), np.r_[q, q[0]]) for q in g[..., 2]])
            z = np.array([np.interp(np.linspace(0, rows - 1, h), np.arange(rows), q) for q in z.T]).T
            c = self.shine(c, u * 14, z)
            for i in range(20):
                a = (i + .5) / 20
                c = ink(c, stroke(u * w, v * h, [(a * w, .97 * h, .2), ((a + .004) * w, (.5 + .2 * (i % 3) / 2) * h, 2.2 + i % 2), ((a + .002) * w, .05 * h, 3.5)], 1), HAIR_SHADE)
                c = ink(c, stroke(u * w, v * h, [((a + .008) * w, .9 * h, .2), ((a + .012) * w, .4 * h, .8), ((a + .010) * w, 0, .8)], .8), HAIR_LINE, .8)
            return c, 0 * v, .70, 0
        self.add(g, paint, (420, 150), caps=(False, True))

    def mane(self, rows, cols):
        # The lower edge runs in teeth of unequal length.
        turn = np.linspace(-92, 92, cols)
        low = np.where(np.arange(cols) % 2, 1.085 + .020 * np.sin(np.arange(cols) * 1.7), .965 + .025 * np.cos(np.arange(cols) * 2.3))
        z = 1.505 - (1.505 - low) * np.linspace(0, 1, rows)[:, None]
        ripple = .0030 * np.abs(np.sin(np.radians(turn) * 5.5)) * (1 - ease(1.36, 1.50, z))
        outer = np.array([self.mane_at(turn, q, r - .002 - .010 * ease(1.44, 1.505, q)) for q, r in zip(z, ripple)])
        inner = np.array([self.mane_at(turn[::-2] * .97, q[::-2], -.016 + .012 * k) for k, q in zip(np.linspace(0, 1, rows) ** 4, z)])
        g = np.concatenate([outer, inner], 1)
        share = cols / g.shape[1]

        def paint(h, w):
            v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
            s = u / share
            c = np.ones((h, w, 1)) * rgb(HAIR)
            # The clumps lie over it. What shows between their points is in shade.
            c = ink(c, np.clip((v - .42) * 30, 0, 1), HAIR_SHADE)
            return ink(c, (s > 1) * 1.0, "2E1746"), 0 * v, .70, 0
        self.add(g, paint, (400, 330), "mane")

    def nape(self):
        """Dark hair close to the neck. It fills the view between the ear and the mane."""
        z, a = np.linspace(1.425, 1.235, 5), np.radians(np.linspace(-98, 98, 11))
        wide = np.interp(z, [1.235, 1.33, 1.425], [.050, .054, .068])
        g = np.array([np.c_[np.sin(a) * w, .024 + np.cos(a) * .074, 0 * a + q] for q, w in zip(z, wide)])
        self.add(np.concatenate([g, (g[:, ::-1] - [0, .006, 0]) * [.95, 1, 1]], 1),
                 lambda h, w: (np.ones((h, w, 1)) * rgb("2E1746"), np.zeros((h, w)), .8, 0), (32, 24), "mane")

    def surface(self, turn, z):
        """Distance of the hair from the middle of the head, looking in from outside."""
        if not self.tree:
            points, faces = [], []
            for g in self.grids:
                n, (rows, cols) = sum(map(len, points)), g.shape[:2]
                at = n + np.arange(rows * cols).reshape(rows, cols)
                points.append(g.reshape(-1, 3))
                faces.append(np.stack([at[:-1], np.roll(at, -1, 1)[:-1], np.roll(at, -1, 1)[1:], at[1:]], -1).reshape(-1, 4))
            self.tree = BVHTree.FromPolygons(np.concatenate(points).tolist(), np.concatenate(faces).tolist())
        way = np.c_[np.sin(turn), -np.cos(turn), 0 * turn]
        hits = [self.tree.ray_cast(Vector((d[0] * .3, .010 + d[1] * .3, q)), Vector(-d)) for d, q in zip(way, z)]
        return np.array([.3 - h[3] if h[0] else 0 for h in hits])

    def band(self, cols):
        """The red headband: one flat ribbon of even width, laid as a smooth ring on the hair, 3 mm off it."""
        a = math.pi / 2 + np.linspace(0, 2 * math.pi, cols, endpoint=False)
        turn = np.arctan2(np.cos(a), -np.sin(a))
        fine = np.radians(np.arange(-180, 180))
        ring = lambda q, wide: np.convolve(np.r_[q[-30:], q, q[:30]], np.exp(-(np.arange(-30, 31) / wide) ** 2) / np.exp(-(np.arange(-30, 31) / wide) ** 2).sum(), "same")[30:-30]  # noqa: E731
        away = np.degrees(np.abs(fine))
        v = ring(np.interp(away, [0, 10, 20, 32, 50, 70, 90, 110, 140, 180], [257, 258.5, 263, 273, 296, 320, 336, 343, 346, 347]), 8)
        front = np.interp(away, [0, 9, 18.6, 31.3, 49.5, 60], [.1235, .1230, .1203, .1145, .1058, 0])
        found = np.array([self.surface(fine, high(v + side * 22)) for side in (1, 0, -1)])
        # Where there is no hair at an edge, as under the fringe, the middle of the ribbon leads.
        found = np.where(found > .07, found, np.where(found[1] > .07, found[1], 0))
        found = np.max([np.roll(found, k, 1) for k in range(-4, 5)], 0)
        edges = [ring(np.maximum(q + .0025, front), 9) for q in found]
        low, middle, top = edges
        more = np.maximum(middle - (low + top) / 2, 0)
        low, top = low + more, top + more
        at = lambda q: np.interp(turn, np.r_[fine, math.pi], np.r_[q, q[0]])  # noqa: E731
        v, low, top = at(v), at(low), at(top)
        grid = []
        for k, push in ((0, -.005), (0, 0), (.33, .0008), (.67, .0008), (1, 0), (1, -.005)):
            r = low + (top - low) * k + push
            grid.append(np.c_[np.sin(turn) * r, .010 - np.cos(turn) * r, high(v + 23.5 - 47 * k)])
        grid = np.array(grid)
        line = grid[2]
        run = np.r_[0, np.cumsum(length(np.diff(np.r_[line, line[:1]], axis=0)))]

        def paint(h, w):
            v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
            t = np.clip((v * 5 - 1) / 3, 0, 1)
            c = ink(np.ones((h, w, 1)) * rgb(RED), (t < .11) * 1.0 + (t > .95), RED_SHADE)
            x = (np.interp(u * cols, np.arange(cols + 1), run) - run[-1] / 2) / PIXEL
            y = 281.5 - 47.5 * t
            for a in (0, 31):
                c = ink(c, area(x, y, [(a - 32, 238.5), (a - 18, 238.5), (a + 3, 257.5), (a - 18, 276.5), (a - 33, 276.5), (a - 13, 257.5)], .9), GOLD)
            return c, 0 * v, .75, 0
        self.f.m.unshaded.append(len(self.f.m.rects))
        self.f.add(grid, paint, (1400, 76), weight=self.f.headw, caps=(False, False))

    def shade(self, mesh):
        """Light falls on the locks nearly as on one round shape, so that small shadows do not bury the drawing."""
        mesh.validate()
        n = len(mesh.loops)
        own, uv, at, index = np.empty(n * 3), np.empty(n * 2), np.empty(len(mesh.vertices) * 3), np.empty(n, int)
        mesh.corner_normals.foreach_get("vector", own)
        mesh.uv_layers[0].data.foreach_get("uv", uv)
        mesh.vertices.foreach_get("co", at)
        mesh.loops.foreach_get("vertex_index", index)
        own, uv, at = own.reshape(-1, 3), uv.reshape(-1, 2) * self.f.m.size, at.reshape(-1, 3)[index]
        hair = np.zeros(n, bool)
        for i in self.rects:
            r = self.f.m.rects[i]
            hair |= (uv[:, 0] >= r["x"] - 1) & (uv[:, 0] <= r["x"] + r["w"] + 1) & (uv[:, 1] >= r["y"] - 1) & (uv[:, 1] <= r["y"] + r["h"] + 1)
        core = np.c_[0 * at[:, 0], 0 * at[:, 0] + .02, np.minimum(at[:, 2], self.centre[2])]
        ball = at - core
        ball /= np.maximum(length(ball), 1e-6)[:, None]
        own[hair] = own[hair] * .30 + ball[hair] * .70
        none = length(own) < 1e-3
        own[none] = ball[none]
        mesh.normals_split_custom_set((own / length(own)[:, None]).tolist())


def hairdo(f, mane=None, side=None, light=False):
    """light: fewer rows everywhere, for phones."""
    h = Hair(f, mane, side, light)
    h.cap(*((8, 26) if light else (12, 40)))
    h.mane(*((10, 17) if light else (17, 25)))
    h.nape()
    # Behind: a few broad clumps from the crown, held in by the band. Each narrows to a point of its own, with shade between them.
    for i, (turn, low, w) in enumerate(((0, .975, 25), (-25, .925, 27), (26, .950, 27), (-51, .960, 27), (50, .915, 27), (-77, .935, 24), (78, .970, 24))):
        bow, out = 5 * math.sin(i * 2.1 + 1), 0 if i else 6
        h.lock(("c", 180 - turn * .9, 68, -2, 7), ("c", 180 - turn, 36, 3, 24), ("c", 180 - turn, 12, -3 + out, w + 2), ("m", turn, 1.425, -2 + out, w + 1), ("m", turn, 1.34, 5, w + 4), ("m", turn + bow * .5, 1.20, 7, w + 3),
               ("m", turn + bow, 1.07, 6, w * .72), ("m", turn - bow * .4, low, 5, 0), rows=17, px=(56, 260), lines=0, weight="mane", shade=.10, most=.0060, calm=True)
    for turn, top, low, w in ((13, 1.24, .990, 17), (-13, 1.21, .985, 17), (-38, 1.26, .995, 17), (38, 1.22, .985, 17), (-64, 1.24, 1.015, 16), (64, 1.26, 1.00, 16))[::2 if light else 1]:
        h.lock(("m", turn, top, -4, 4), ("m", turn, top * .6 + low * .4, 3, w), ("m", turn * 1.02, top * .25 + low * .75, 4, w * .6), ("m", turn * 1.04, low, 2, 0), rows=9, px=(40, 120), lines=0, weight="mane", shade=.34, calm=True)
    # Fringe below the band: full strands, so that they read from the side too.
    full = dict(thick=.6, most=.0105)
    h.both(("f", 12, 262, -100, 9), ("f", 13, 290, -110, 10), ("f", 16, 332, -124, 11), ("f", 19, 372, -130, 6), ("f", 17, 398, -128, 0), glow=.35, lines=0, **full)
    h.both(("f", 31, 262, -99, 10), ("f", 31, 290, -108, 11), ("f", 33, 328, -120, 10), ("f", 35, 362, -123, 5), ("f", 34, 390, -121, 0), lines=0, **full)
    h.both(("f", 57, 264, -94, 14), ("f", 60, 294, -102, 14), ("f", 66, 330, -112, 13), ("f", 72, 360, -114, 6), ("f", 72, 385, -111, 0), glow=.4, **full)
    h.both(("f", 80, 270, -84, 16), ("f", 86, 302, -92, 17), ("f", 95, 335, -99, 14), ("f", 103, 365, -98, 7), ("f", 106, 390, -94, 0), out=V(.7, -.7, 0), **full)
    h.both(("f", 100, 280, -68, 18), ("f", 111, 312, -68, 20), ("f", 123, 360, -58, 17), ("f", 121, 420, -51, 11), ("f", 104, 458, -53, 5), ("f", 86, 482, -62, 0), glow=.35, out=V(.75, -.66, 0), **full)
    h.both(("f", 112, 276, -54, 18), ("f", 122, 308, -70, 20), ("f", 127, 336, -72, 15), ("f", 127, 362, -69, 8), ("f", 124, 386, -66, 0), out=V(.92, -.40, 0), **full)
    # Curtains before the ears: a broad one, and the long one that swings in, out and in again down to the chest.
    h.both(("f", 132, 302, -20, 26), ("f", 137, 345, -22, 32), ("f", 134, 430, -28, 28), ("f", 131, 520, -34, 20), ("f", 128, 600, -42, 9), ("f", 126, 660, -46, 0), lines=2, rows=13, weight="side")
    h.both(("f", 118, 292, -46, 20), ("f", 127, 330, -46, 25), ("f", 138, 420, -38, 25), ("f", 129, 520, -32, 26), ("f", 96, 625, -44, 25), ("f", 92, 705, -66, 21), ("f", 118, 780, -78, 15), ("f", 124, 830, -74, 8), ("f", 98, 878, -60, 0),
           rows=24, px=(48, 280), lines=2, weight="side", glow=.6, most=.0075, out=[(.85, -.52, 0), (.55, -.83, 0)])
    h.both(("f", 138, 330, 4, 18), ("f", 142, 372, 6, 20), ("f", 136, 440, 8, 18), ("f", 140, 540, 16, 12), ("f", 150, 640, 26, 0), weight="side", lines=2)
    h.band(40 if light else 80)
    # From the parting over the band. The points hang free in front of it.
    h.both(("f", 6, 130, None, 5), ("f", 34, 165, None, 22), ("f", 72, 226, -110, 19), ("f", 91, 288, -105, 0), lines=2)
    h.both(("f", 10, 124, None, 6), ("f", 66, 158, None, 30), ("f", 116, 232, -88, 23), ("f", 141, 311, -72, 0), lines=2)
    h.both(("f", 14, 121, None, 8), ("f", 92, 160, None, 34), ("f", 154, 236, -52, 26), ("f", 187, 330, -36, 0), lines=2)
    h.both(("c", 12, 76, 3, 8), ("c", 72, 52, 7, 24), ("c", 84, 22, 11, 19), ("c", 86, -2, 17, 0), lines=2)
    h.both(("c", 24, 80, 3, 8), ("c", 92, 56, 6, 25), ("c", 104, 26, 8, 20), ("c", 106, 2, 12, 0), lines=2)
    h.both(("c", 50, 82, 3, 8), ("c", 112, 56, 5, 25), ("c", 124, 26, 7, 21), ("c", 127, 4, 9, 11), ("c", 129, -7, 11, 0), lines=2)
    h.lock(("f", -9, 128, None, 3), ("f", -8, 172, None, 14), ("f", -20, 222, None, 13), ("f", -26, 246, None, 0), lines=0)
    h.lock(("f", 10, 128, None, 3), ("f", 12, 172, None, 14), ("f", 26, 218, None, 12), ("f", 33, 244, None, 0), lines=0)
    # The strand that stands up, turned so that both views of the sheet show its full bow.
    path = [(-5, 127, 5, 5), (-15, 92, -6, 11), (-4, 52, 4, 14), (30, 24, 38, 11), (70, 20, 78, 7), (106, 41, 114, 0)]
    h.lock(*[("f", a, v, y * PIXEL * 1000 - 24, w) for a, v, y, w in path], out=V(.6, -.8, .4), rows=14, lines=0, thick=.5)
    return h
