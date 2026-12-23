"""Yue's face and hair, drawn after his approved 2D sheet.

Places are given as on the large front drawing: h pixels from the middle of the face, v pixels down from the top.
The side drawing gives depth. The bare head is the CC0 one in data/floor_024_anime_head_male.glb."""
import math
from pathlib import Path

from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

from floor_024_kit import rgb, spline
from floor_024_sculpt import Warp, area, ease, egg, length, ready_head, stroke
from floor_024_xi_head import ink

PIXEL, CHIN, CHIN_V, MIDDLE = .000276, 1.525, 934, 658
# Lighter and less orange than the first build, so that the face keeps its colour under the blue night fill and warm lamps.
SKIN, SHADE, LINE = "EBB898", "BC8B70", "241611"
HAIR, HAIR_SHADE, HAIR_DEEP, HAIR_LINE = "B5875B", "855F3E", "6B4A2F", "3A2617"
WHITE, WHITE_SHADE, IRIS, IRIS_DARK, IRIS_LIGHT = "F2E9DE", "B3A297", "E2993A", "93561F", "EDB360"
BROW, SCAR = "5E4129", "C9776A"
MOUTH = 779.5


def V(*a):
    return np.array(a, float)


def high(v):
    return CHIN + (CHIN_V - np.asarray(v, float)) * PIXEL


def deep(u):
    """Depth of column u of the side view."""
    return -.1155 + (np.asarray(u, float) - 816) * .0004676


def tall(v):
    """Height of row v of the side view."""
    return CHIN + (533 - np.asarray(v, float)) * .0004676


def landmarks():
    """Base head -> sheet, in millimetres: the middle line, the outline, the lower edge of the jaw, the eye, brow and cheek."""
    middle = [(-54.9, 1740.5, -44, 1722), (-95.1, 1707.9, -80, 1694), (-107.1, 1686.4, -90, 1679), (-113.9, 1663, -96, 1661), (-114.3, 1642.7, -98.5, 1648), (-112.1, 1631.8, -98.5, 1640),
              (-109.9, 1619.9, -96.5, 1633), (-108.3, 1610.1, -94.3, 1626), (-107.9, 1594.4, -98.5, 1616), (-113, 1584.6, -103.3, 1609), (-118.5, 1576.5, -108.6, 1602.5), (-123.7, 1569.8, -113, 1597.5),
              (-127.5, 1565.2, -115.4, 1594.6), (-127.7, 1562.4, -115.2, 1592.5), (-122.3, 1557.7, -109.5, 1588.4), (-113.4, 1551.7, -101.8, 1583.2), (-111.1, 1547.9, -100, 1579.5), (-107.6, 1539.2, -100.5, 1571.5),
              (-104, 1537.2, -97.5, 1569), (-100.2, 1536, -93.8, 1567.8), (-101.3, 1532.6, -95, 1561.5), (-101.2, 1529.7, -94.5, 1558), (-95.7, 1519.6, -89.9, 1550), (-93.1, 1510.9, -88.9, 1541),
              (-93.6, 1501.4, -88.8, 1531.5), (-91.6, 1497.9, -86.3, 1526.8), (-85.6, 1496.2, -81, 1525), (-76.9, 1497.3, -71, 1525.6), (-64.8, 1503, -58, 1529.5), (-52.1, 1508.6, -46, 1533.5)]
    outline = [(17.5, -83.7, 1504.8, 11.5, -80, 1528.4), (30.1, -74.6, 1512.8, 20.5, -67, 1538.6), (47.7, -41.1, 1525.1, 33, -46, 1549.2), (56.3, -31.8, 1534.4, 41.5, -36, 1556.3), (62, -26.9, 1543.3, 48.6, -27, 1562.4),
               (67.5, -49.2, 1550.3, 52.6, -40, 1568), (71.8, -46.5, 1560.2, 55.7, -40, 1574.5), (77.1, -43.5, 1576.3, 59.3, -38, 1589), (82.5, -40.9, 1593.6, 62.8, -36, 1603.5), (88.9, -39.8, 1625.2, 66.3, -34, 1622),
               (90.4, -18.5, 1628.2, 68, -12, 1630), (90.5, -19.9, 1642.4, 69.5, -14, 1645), (90.2, -25, 1665.6, 70.5, -19, 1668), (86.3, -29.5, 1684.5, 68, -24, 1687), (71.4, -56, 1703.2, 55, -46, 1704)]
    jaw = [(18.6, -42.8, 1514.8, 14, -43, 1534.5), (28, -35.9, 1519, 22, -31, 1541), (43, -21.6, 1532.7, 36, -11, 1551.5), (58.6, -12.7, 1549.2, 50.5, 0, 1562)]
    eye = [(27.4, -94.3, 1599.7, 18.3, -86, 1628), (26.5, -94.1, 1596.8, 19.5, -86, 1626), (28.5, -93.2, 1592.5, 23, -85, 1624.8), (35.3, -91.3, 1589.9, 30, -82.5, 1624.5), (44.2, -88.5, 1589.2, 39, -78, 1625.2),
           (52.6, -85.3, 1591, 47.5, -72, 1627), (58.9, -82.7, 1595.4, 53, -66, 1630.5), (63.8, -81.2, 1605.6, 57, -60.5, 1635.6), (59, -84, 1608.5, 52.5, -66.5, 1636.4), (50.7, -88.1, 1610.3, 44, -75, 1636.6),
           (40.8, -91.9, 1610.1, 34.5, -81.5, 1636), (32.2, -94.1, 1607, 26, -84.8, 1634), (29.3, -94.4, 1603.5, 20.5, -86, 1631)]
    rest = [(20.2, -108.9, 1632.4, 14.5, -94.5, 1643), (40.3, -104.7, 1645.1, 33, -85, 1652), (56.4, -97.1, 1635.2, 50, -71, 1650), (41, -101.6, 1627, 34, -83.5, 1644), (36.3, -100.6, 1564.1, 28, -87, 1584),
            (47.1, -95.1, 1562.3, 38, -78, 1582), (20, -97.4, 1535.9, 20.5, -77.5, 1567.8), (10.9, -99.5, 1536, 11, -89.5, 1567.8), (26.4, -90, 1522.4, 21.5, -74, 1549)]
    return np.r_[[(0, a, b, 0, c, d) for a, b, c, d in middle], outline, jaw, eye, rest] / 1000


class Face:
    """The warped head with his drawn face, and lashes and brows as thin sheets cut to the lines of the sheet."""
    egg_centre, egg_size = V(0, .002, 1.625), V(.076, .108, .135)

    def __init__(self, f):
        self.f, self.warp, self.trees = f, Warp(landmarks()), {}
        self.parts = {}
        for name, (points, faces, shapes) in ready_head(Path(__file__).parent / "data/floor_024_anime_head_male.glb").items():
            middle = V(.0005, 0, 0)
            points, shapes = points + middle, {k: v + middle for k, v in shapes.items()}
            self.parts[name] = (self.ears(points), faces, {}) if name == "Ears" else (self.warp(points), faces, {k: self.warp(v) for k, v in shapes.items()})
            if name == "Skin":
                self.find_lips(points, faces)
        self.raise_eyes()

    @staticmethod
    def ears(p):
        """Closer to the head, with the place and height of both views."""
        q, side = p.copy(), np.sign(p[:, 0])
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        at = lambda v, a, b: a + (v - v.min()) / (v.max() - v.min()) * (b - a)  # noqa: E731
        q[:, 0] = side * at(x, .0610, .0875)
        q[:, 1], q[:, 2] = at(y, deep(1078), deep(1147)), at(z, 1.5850, 1.6400)
        return q

    def raise_eyes(self):
        """The eyeball fills the rim of the lids, so that no lid hides its white from the side."""
        a = landmarks()
        rim = a[(a[:, 0] > .025) & (a[:, 2] > 1.589) & (a[:, 2] < 1.611) & (a[:, 1] < -.081)][:, 3:]
        form = lambda h, z: np.c_[np.ones(len(h)), h, h ** 2, h ** 3, z]  # noqa: E731
        fit = np.linalg.lstsq(form(rim[:, 0], rim[:, 2]), rim[:, 1], rcond=None)[0]
        points, _, shapes = self.parts["Eye"]
        for p, behind in (points, .0006), (shapes["Blink"], .0030):
            p[:, 1] = form(np.abs(p[:, 0]), points[:, 2]) @ fit + behind

    def find_lips(self, base, faces):
        """The edge of both lips lies on one line. Remembers which points belong to the upper lip."""
        points, _, shapes = self.parts["Skin"]
        edge = (np.abs(base[:, 0]) < .0208) & (np.abs(base[:, 2] - 1.5358) < .0009) & (base[:, 1] < -.095)
        middle, count = np.zeros(len(base)), np.zeros(len(base))
        for q in faces:
            middle[q] += base[q, 2].mean()
            count[q] += 1
        above = middle / np.maximum(count, 1) > base[:, 2]
        self.upper = np.where(edge, above, points[:, 2] > high(MOUTH))
        line = high(MOUTH - 3 * (np.abs(points[:, 0]) / .0213) ** 6)
        for p in (points, *shapes.values()):
            p[edge, 2] = line[edge]

    def feelings(self, p):
        """The open laugh and the stern look, as moves from the resting face."""
        a = landmarks()[:, 3:]
        still = a[(np.abs(a[:, 2] - 1.5640) > .0110) | (a[:, 0] > .0330)]
        still = np.c_[still, still]
        line = high(MOUTH)

        def mix(up, low):
            rest = lambda moved: still[[np.abs(moved[:, :3] - q[:3]).sum(1).min() > .001 for q in still]]  # noqa: E731
            return np.where(self.upper[:, None], Warp(np.r_[rest(up), up])(p), Warp(np.r_[rest(low), low])(p))
        # (x, y, z) at rest -> in the laugh. The corners are the same for both lips.
        corner = [(.0213, -.0765, line + .0008, .0292, -.0700, 1.5772)]
        laugh = mix(np.array(corner + [(0, -.0960, line, 0, -.0965, 1.5722), (.011, -.0895, line, .0150, -.0880, 1.5731), (.0280, -.087, 1.584, .0295, -.0875, 1.5865)]),
                    np.array(corner + [(0, -.0940, line, 0, -.0905, 1.5528), (.011, -.0895, line, .0165, -.0800, 1.5590), (0, -.0899, 1.550, 0, -.0880, 1.5425)]))
        corner = [(.0213, -.0765, line + .0008, .0190, -.0790, line - .0032)]
        stern = mix(np.array(corner + [(0, -.0960, line, 0, -.0960, line + .0006), (.011, -.0895, line, .0100, -.0900, line + .0002)]),
                    np.array(corner + [(0, -.0940, line, 0, -.0940, line + .0006), (.011, -.0895, line, .0100, -.0900, line + .0002)]))
        return {"Grin": laugh, "Stern": stern}

    @staticmethod
    def flat(p):
        return p[:, 0] / PIXEL, CHIN_V - (p[:, 2] - CHIN) / PIXEL

    def paint(self, p, n):
        x, v = self.flat(p)
        h, y = np.abs(x), p[:, 1]
        front = y < -.03
        c = np.repeat(rgb(SKIN)[None], len(p), 0)

        def lay(mask, code, much=1.0):
            nonlocal c
            c = ink(c, mask, code, much)
        # The cheek colour fades out before the side of the face, where the skin of the throat takes over.
        toward = np.clip((-.022 - y) / .024, 0, 1)
        lay(np.exp(-((h - 150) / 52) ** 4 - ((v - 615) / 34) ** 4) * toward, "E6A08A", .45)
        lay(np.exp(-(x / 22) ** 4 - ((v - 655) / 34) ** 4), "E39A86", .40)
        # Beneath the jaw.
        edge = np.interp(y, [-.085, -.070, -.058, -.044, -.030, -.012, 0, .006], [1.5240, 1.5270, 1.5310, 1.5352, 1.5425, 1.5535, 1.5635, 1.60])
        lay(np.clip((edge - p[:, 2]) / .0006 + .5, 0, 1) * (y > -.080), SHADE)
        # Nose: the line of its bridge and the crisp shade beside the tip.
        lay(stroke(x, v, [(0, 615, .2), (-.5, 650, .8), (-.5, 676, .2)]), "A8694E", .7)
        lay(area(x, v, [(-2, 697), (-9, 705), (-17, 713), (-2, 730)], .8), "A8735A")
        lay(stroke(x, v, [(-2.5, 697, .3), (-1, 708, 1.2), (-1, 729, 1.6)]), LINE)
        # Fold of the lid and shade beside the root of the nose.
        lay(area(h, v, [(44, 516), (62, 522), (78, 530), (58, 541), (48, 532)], 1), SHADE, .8)
        lay(stroke(h, v, [(68, 527, .4), (80, 521, 1.2), (110, 516.5, 1.3), (160, 516, 1.2), (192, 517, .2)]), "6B4331")
        # Mouth: the pressed line with its raised ends, and the shade below the lower lip.
        lay(area(h, v, [(0, 776), (20, 778), (60, 779.5), (0, 779.5)], .8), "C98766", .6)
        lay(stroke(h, v, [(0, 781, 1.2), (30, 780.2, 1.1), (64, 780, 1.4), (73, 777, 1.9), (77, 776.6, 1.3)]), LINE)
        lay(area(h, v, [(0, 811), (25, 810.5), (15, 817), (0, 819)], .8), SHADE, .8)
        lay(stroke(h, v, [(0, 811, .8), (25, 810.4, .4)]), "5C3826")
        # The scar through the outer end of his right brow.
        scar = [(-177, 393, .4), (-184, 430, 2.6), (-187, 470, 4.2), (-185, 495, 3.8), (-181, 520, 1.2)]
        lay(stroke(x, v, [(a, b, r + 1.3) for a, b, r in scar]), "8A4A3E", .8)
        lay(stroke(x, v, scar), SCAR)
        # Scalp, with short drawn hairs along its edge.
        rim = 318 - 40 * np.exp(-((x + 95) / 60) ** 2) + np.clip(h - 150, 0, 99) * 1.6 + 13 * np.abs(((x * .13 + v * .01) % 1) - .5)
        lay(np.clip((rim - v) / 2 + .5, 0, 1) + (~front & (v < 545 + 900 * (y + .03))), HAIR_DEEP)
        return c, 0 * x, .8, 0

    def eye_paint(self, p, n):
        x, v = self.flat(p)
        u, w = np.where(x > 0, x - 127.5, x + 127.5), v - 547
        c = np.repeat(rgb(WHITE)[None], len(p), 0)

        def lay(mask, code, much=1.0):
            nonlocal c
            c = ink(c, mask, code, much)
        oval = lambda a, b, dx=0, dy=0: np.clip((1 - np.hypot((u - dx) / a, (w - dy) / b)) * min(a, b) + .5, 0, 1)  # noqa: E731
        lay(np.clip(541 - v + .5, 0, 1), WHITE_SHADE)
        lay(oval(30.5, 30), "4A2A14")
        lay(oval(28, 27.8), IRIS)
        lay(oval(28, 27.8) * np.clip(-1 - w - .006 * u * u + .5, 0, 1), IRIS_DARK)
        lay(oval(20, 12, 0, 14) * oval(26, 26), IRIS_LIGHT)
        lay(oval(9.5, 11) - oval(7.5, 9), "C07C30", .8)
        lay(oval(5.2, 7.2), "140B07")
        lay(oval(4.6, 3.6, -14, -3), "FFFFFF")
        return c, 0 * x, .6, 0

    def ear_paint(self, p, n):
        c = np.repeat(rgb(SKIN)[None], len(p), 0)
        a, z = p[:, 1:].min(0), p[:, 1:].max(0)
        u, v = 1078 + (p[:, 1] - a[0]) / (z[0] - a[0]) * 69, 405 - (p[:, 2] - a[1]) / (z[1] - a[1]) * 124
        for shape in ([(1100, 312), (1112, 296), (1124, 296), (1133, 310), (1137, 330), (1130, 334), (1122, 312), (1108, 320)],
                      [(1091, 330), (1100, 322), (1114, 328), (1120, 342), (1114, 362), (1104, 372), (1086, 378), (1086, 366), (1095, 350)]):
            c = ink(c, area(u, v, shape, .9), "B07A5C")
            c = ink(c, stroke(u, v, [(*q, .6) for q in shape]), "5A3526", .8)
        return c, 0 * u, .8, 0

    def depth(self, h, v, shape=None):
        """The face in front of a place of the sheet."""
        points, faces, shapes = self.parts["Skin"]
        p = shapes[shape] if shape else points
        tree = self.trees.setdefault(shape, BVHTree.FromPolygons(p.tolist(), faces.tolist()))
        return tree.ray_cast(Vector((h * PIXEL, -1, float(high(v)))), Vector((0, 1, 0)))[0].y

    def strip(self, columns, colour, lift, at, shut=None, moves=None, px=(128, 24)):
        """A thin sheet on both sides. columns: (h, upper v, lower v), at: the height where the face gives its depth,
        shut: h -> (upper, lower) with closed eyes, moves: {shape: columns}."""
        a = np.asarray(columns, float)
        away = np.array([[self.depth(h, at or v) for h, v in zip(a[:, 0], a[:, 1] * (1 - k) + a[:, 2] * k)] for k in (0, .5, 1)]) - lift
        away = np.array([np.convolve(np.r_[q[0], q, q[-1]], [.25, .5, .25], "valid") for q in away])

        def sheet(s, b, y):
            return np.array([np.c_[s * b[:, 0] * PIXEL, y[k] + (.0005 if k in (0, 2) else 0), high(b[:, 1] * (1 - k / 2) + b[:, 2] * k / 2)] for k in range(3)])

        def drawn(height, w):
            return np.ones((height, w, 1)) * rgb(colour), np.zeros((height, w)), .8, 0
        for s in (-1, 1):
            keys = {name: sheet(s, np.asarray(b, float), away) for name, b in (moves or {}).items()}
            if shut:
                b = np.c_[a[:, 0], [shut(h, i / (len(a) - 1)) for i, h in enumerate(a[:, 0])]]
                y = np.array([self.depth(h, 585) for h in a[:, 0]]) - lift - .0012
                keys["Blink"] = sheet(s, b, np.minimum(y, away + .002))
            self.f.m.unshaded.append(len(self.f.m.rects))
            self.f.add(sheet(s, a, away), drawn, px, closed=False, facing=(0, -1, 0), weight=self.f.headw, keys=keys)

    def mouth(self):
        """The inside of the laugh. At rest it is folded to a line behind the lips."""
        x = np.linspace(-1, 1, 15)
        rest = np.array([np.c_[x * .0185, -.0875 + .0135 * np.abs(x) ** 1.7, np.full(15, high(MOUTH))] for _ in range(6)])
        top, low = 1.5738 + .0042 * np.abs(x) ** 2.2, 1.5506 + .0268 * np.abs(x) ** 2.4
        wide = np.array([np.c_[x * .0290, -.0857 + .0157 * np.abs(x) ** 1.8, low * (1 - k) + top * k] for k in np.linspace(0, 1, 6)])

        def paint(h, w):
            t, u = (np.mgrid[:h, :w][0] + .5) / h, (np.mgrid[:h, :w][1] + .5) / w * 2 - 1
            size = 23.2 * (1 - np.abs(u) ** 2.3) + 1
            from_low, from_top = t * size, (1 - t) * size
            c = ink(np.ones((h, w, 1)) * rgb("4A1B17"), np.clip((1 - np.hypot(u / .60, (from_low - 2.2) / 8.8)) * 8, 0, 1), "D2706A")
            upper = np.clip((4.9 - 1.2 * np.abs(u) ** 2 + .8 * np.exp(-((np.abs(u) - .62) / .05) ** 2) - from_top) * 3, 0, 1) * (np.abs(u) < .93)
            return ink(ink(c, upper, "F4EFE8"), np.clip((2.9 - from_low) * 3, 0, 1) * (np.abs(u) < .60), "E9E0D6"), 0 * u, .7, 0
        self.f.m.unshaded.append(len(self.f.m.rects))
        self.f.add(rest, paint, (180, 84), closed=False, facing=(0, -1, 0), weight=self.f.headw, keys={"Grin": wide})

    def build(self):
        head = lambda p: {"Head": np.ones(len(p))}  # noqa: E731
        points, faces, shapes = self.parts["Skin"]
        chart = lambda p: np.c_[.070 * np.arctan2(p[:, 0], -p[:, 1]), p[:, 2]]  # noqa: E731
        m = self.f.m
        m.skin(points, faces, chart, self.paint, (750, 750), head, {**shapes, **self.feelings(points)}, egg(points, self.egg_centre, self.egg_size))
        points, faces, shapes = self.parts["Eye"]
        m.skin(points, faces, lambda p: np.c_[p[:, 0] - np.sign(p[:, 0]) * .010, p[:, 2]], self.eye_paint, (480, 110), head, shapes, egg(points, self.egg_centre, self.egg_size))
        points, faces, _ = self.parts["Ears"]
        m.skin(points, faces, lambda p: np.c_[np.sign(p[:, 0]) * (.002 + p[:, 1]), p[:, 2]], self.ear_paint, (200, 136), head)
        # The outer wing runs up and out, the inner end runs down to a point.
        lash = [(58, 560, 562), (66, 547, 555.5), (74, 540.5, 548), (84, 536, 542.5), (100, 531.5, 538.5), (128, 527, 535.5), (160, 524, 535), (190, 523, 536.5), (203, 523, 543), (211, 523, 541.5), (222, 522.8, 530), (236, 521.8, 522.6)]

        def closed(h, t):
            middle = 570 - 11 * ((h - 125) / 95) ** 2 if h > 125 else 570 - 8 * ((125 - h) / 70) ** 2
            thick = np.interp(t, [0, .2, .7, .9, 1], [.8, 3.2, 4.8, 3, .6])
            return middle - thick, middle + thick * .6
        n = len(lash) - 1
        stern = [(h - 2 * (1 - i / n), a + 5 * (1 - i / n) ** 2, b + 4 * (1 - i / n) ** 2) for i, (h, a, b) in enumerate(lash)]
        self.strip(lash, "120B09", .0014, 512, closed, {"Stern": stern}, (160, 24))
        low = [(84, 571.6, 572.6), (110, 571.2, 573.4), (140, 570.8, 573.2), (158, 568.6, 571.4), (172, 563, 566.4), (186, 553, 557), (198, 543, 548)]
        self.strip(low, "2E1B13", .0008, 582, lambda h, t: (571 - 11 * ((h - 125) / 95) ** 2, 572 - 11 * ((h - 125) / 95) ** 2))
        brow = [(32, 527.4, 528.6), (38, 518, 526), (47, 503.5, 524), (80, 495, 514.5), (120, 484.5, 504.5), (160, 474, 494), (184, 468.5, 488.5), (200, 466, 484.5), (214, 471, 482.5), (230, 478.5, 482)]
        n = len(brow) - 1
        angry = [(h - 4 * (1 - i / n), a + 20 * (1 - i / n) ** 1.3 - 5 * i / n, b + 20 * (1 - i / n) ** 1.3 - 5 * i / n) for i, (h, a, b) in enumerate(brow)]
        glad = [(h, a - 14 + 9 * i / n - 4 * math.sin(math.pi * i / n), b - 14 + 9 * i / n - 4 * math.sin(math.pi * i / n)) for i, (h, a, b) in enumerate(brow)]
        self.strip(brow, BROW, .0022, None, None, {"Stern": angry, "Grin": glad}, (110, 20))
        self.mouth()


# ---------- hair ----------

class Hair:
    """A close dark cap and free, pointed locks over it. A lock is given on the front drawing, on the side drawing,
    or by turn and height (degrees from the middle of the head) with its distance from the skull."""
    centre = V(0, -.006, 1.640)

    def __init__(self, f):
        self.f, self.seed, self.rects = f, 0, []

    def skull(self, d):
        size = np.stack([.0725 - .016 * np.clip(-d[:, 2] / .7, 0, 1), np.where(d[:, 1] < 0, .094, .095), np.where(d[:, 2] > 0, .100, .118)], 1)
        return 1 / length(d / size)

    def cap(self):
        turn = np.linspace(0, 360, 32, endpoint=False)
        # The rim follows the hairline: over the forehead, in front of and behind the ear, down to the nape.
        rim = np.interp(np.minimum(turn, 360 - turn), [0, 35, 60, 85, 100, 118, 135, 180], [40, 34, 12, 4, 2, -30, -54, -60])
        lat = np.radians(np.array([rim + (89 - rim) * k for k in np.linspace(0, 1, 11)]))
        turn = np.radians(turn) * np.ones((11, 1))
        d = np.stack([np.cos(lat) * np.sin(turn), -np.cos(lat) * np.cos(turn), np.sin(lat)], -1)
        lift = np.where(np.arange(11)[:, None] == 0, -.012, .003)
        g = self.centre + d * (self.skull(d.reshape(-1, 3)).reshape(11, 32) + lift)[..., None]

        def paint(h, w):
            v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
            return ink(np.ones((h, w, 1)) * rgb(HAIR_DEEP), (np.sin(u * 130 + 3 * np.sin(v * 9)) > .75) * 1.0, HAIR_LINE, .5), 0 * v, .8, 0
        self.f.m.unshaded.append(len(self.f.m.rects))
        self.f.add(g, paint, (160, 80), weight=self.f.headw, caps=(False, True))

    @staticmethod
    def drawn(seed, shade, lines):
        """One clump: light, a crisp shaded side that narrows to the point, dark edges and a few drawn hairs."""
        def paint(h, w):
            v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
            c = np.ones((h, w, 1)) * rgb(HAIR)
            side = shade * (.60 + .40 * np.sin(v * 3 + seed * 1.7)) + .45 * np.clip(.16 - v, 0, 1) / .16
            c = ink(c, np.clip((side - (u if seed % 2 else 1 - u)) * w / 1.5 + .5, 0, 1), HAIR_SHADE)
            for i in range(lines):
                x, a = .30 + .40 * ((seed * .37 + i * .41) % 1), .08 + .3 * ((seed * .61 + i * .27) % 1)
                c = ink(c, stroke(u * w, v * h, [(x * w, a * h, .2), ((x + .05) * w, (a + .25) * h, .7), ((x + .02) * w, (a + .52) * h, .1)], .7), HAIR_LINE, .7)
            return ink(c, np.clip(1.7 - np.minimum(u, 1 - u) * w, 0, 1), HAIR_LINE, .9), 0 * v, .74, 0
        return paint

    def lock(self, keys, shade=.34, rows=10, px=(36, 104), lines=1, thick=.40):
        """keys: rows of (x, y, z, half width) in metres."""
        a = np.asarray(keys, float)
        # The root sinks just under the cap, so that no open end stands on the scalp along the parting.
        d = a[0, :3] - self.centre
        u = d / length(d)
        a[0, :3] = self.centre + u * min(length(d), self.skull(u[None])[0] - .002)
        run = np.r_[0, np.cumsum(length(np.diff(a[:, :3], axis=0)))]
        a = spline(np.c_[run / run[-1], a], rows)
        p = a[:, :3]
        d = np.gradient(p, axis=0)
        d /= length(d)[:, None]
        out = p - np.c_[0 * p[:, 0], 0 * p[:, 0] + self.centre[1], p[:, 2] * .35 + self.centre[2] * .65 - .02]
        side = np.cross(d, out)
        side /= length(side)[:, None]
        out = np.cross(side, d)
        out *= np.sign(np.einsum("ni,ni->n", out, p - self.centre))[:, None]
        wide = np.maximum(a[:, 3], .0002)
        high_ = np.minimum(wide * thick, .0065)
        # Flat bevels with a ridge: crisp light and dark sides instead of a sausage.
        across, rise = V(1, .55, 0, -.55, -1, 0), V(0, .82, 1, .82, 0, -.4)
        g = p[:, None] + side[:, None] * (across * wide[:, None])[..., None] + out[:, None] * (rise * high_[:, None])[..., None]
        seed = self.seed
        self.seed += 1

        def paint(h, w):
            front = self.drawn(seed, shade, lines)(h, max(8, w * 4 // 6))[0]
            return np.concatenate([front, np.ones((h, w - front.shape[1], 1)) * rgb(HAIR_SHADE)], 1), np.zeros((h, w)), .74, 0
        self.f.m.unshaded.append(len(self.f.m.rects))
        self.rects.append(len(self.f.m.rects))
        self.f.add(g, paint, px, weight=self.f.headw)

    def shade(self, mesh, throat):
        """Light falls on the locks nearly as on one round shape, so that small shadows do not bury the drawing.
        The skin before the ear, which belongs to the throat's solid, is lit like the face."""
        # Solids cut by their box leave faces with a doubled corner, and Blender falls over those.
        mesh.validate()
        n = len(mesh.loops)
        own, uv, at = np.empty(n * 3), np.empty(n * 2), np.empty(len(mesh.vertices) * 3)
        mesh.corner_normals.foreach_get("vector", own)
        mesh.uv_layers[0].data.foreach_get("uv", uv)
        mesh.vertices.foreach_get("co", at)
        index = np.empty(n, int)
        mesh.loops.foreach_get("vertex_index", index)
        own, uv, at = own.reshape(-1, 3), uv.reshape(-1, 2) * self.f.m.size, at.reshape(-1, 3)[index]

        def on(r):
            return (uv[:, 0] >= r["x"] - 1) & (uv[:, 0] <= r["x"] + r["w"] + 1) & (uv[:, 1] >= r["y"] - 1) & (uv[:, 1] <= r["y"] + r["h"] + 1)
        hair = np.any([on(self.f.m.rects[i]) for i in self.rects], 0)
        k = (on(self.f.m.rects[throat]) * ease(1.500, 1.575, at[:, 2]))[:, None]
        own = own * (1 - k) + egg(at, Face.egg_centre, Face.egg_size) * k
        ball = egg(at, self.centre + V(0, 0, -.02), V(.1, .12, .12))
        own[hair] = own[hair] * .32 + ball[hair] * .68
        # Faces without an area have no direction, and Blender falls over a zero.
        none = length(own) < 1e-3
        own[none] = ball[none]
        mesh.normals_split_custom_set((own / length(own)[:, None]).tolist())

    def front(self, keys, **kw):
        """(x, v on the front drawing, depth in mm, half width in pixels)"""
        self.lock([((x - MIDDLE) * PIXEL, y / 1000, high(v), w * PIXEL) for x, v, y, w in keys], **kw)

    def side(self, s, keys, **kw):
        """(u, v on the side drawing, distance to the side in mm, half width in pixels of that drawing)"""
        self.lock([(s * x / 1000, deep(u), tall(v), w * .0004676) for u, v, x, w in keys], **kw)

    def round(self, keys, **kw):
        """(turn from the front, height, distance from the skull in mm, half width in mm)"""
        out = []
        for turn, lat, lift, w in keys:
            a, b = math.radians(turn), math.radians(lat)
            d = V(math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b))
            out.append((*(self.centre + d * (self.skull(d[None])[0] + lift / 1000)), w / 1000))
        self.lock(out, **kw)


def hairdo(f):
    h = Hair(f)
    h.cap()
    dice = np.random.default_rng(7)
    # Behind, from the nape up to the whorl. Every tier hangs over the one below and ends in free points.
    # Wide and narrow locks take turns and all of them bend round the whorl, so that no row looks combed.
    def tier(turns, levels, sway, flare):
        for i, turn in enumerate(turns):
            big = 1 if i % 2 else .68
            a, b = sway + dice.uniform(-7, 7), dice.uniform(-6, 6)
            (l0, r0, w0), (l1, r1, w1), (l2, r2, w2), (l3, r3) = levels
            h.round([(turn - a * .4, l0, r0, w0 * big), (turn, l1, r1, w1 * big), (turn + a * .55, l2 + b * .5, r2, w2 * big), (turn + a * 1.5, l3 + b * 1.5, r3 + dice.uniform(0, flare), 0)], lines=1 + i % 2)
    tier((134, 148, 161, 174, 187, 200, 213, 227), ((-2, 4, 8), (-22, 9, 12), (-38, 8, 9), (-53, 5)), 9, 8)
    tier((122, 140, 157, 175, 192, 209, 226, 243), ((32, 9, 8), (8, 20, 17), (-12, 18, 12), (-27, 13)), 15, 10)
    tier((114, 133, 151, 169, 187, 205, 223, 242), ((60, 12, 9), (38, 24, 18), (17, 30, 13), (4, 35)), -17, 14)
    tier((108, 134, 160, 186, 212, 238, 262), ((86, 15, 8), (66, 23, 17), (44, 31, 14), (29, 46)), 20, 16)
    # His left side, from the side drawing: long sweeps from the parting to the back, then over the ear.
    for keys in ([(1050, 190, 80, 12), (1180, 226, 94, 30), (1280, 280, 84, 16), (1345, 283, 74, 0)], [(1100, 230, 82, 12), (1205, 285, 88, 22), (1285, 325, 74, 11), (1322, 325, 64, 0)],
                 [(1140, 300, 76, 10), (1195, 350, 76, 18), (1232, 388, 62, 10), (1252, 412, 54, 0)], [(890, 92, 34, 12), (1040, 112, 78, 34), (1210, 164, 92, 32), (1305, 190, 88, 14), (1362, 172, 80, 0)],
                 [(885, 82, 24, 12), (1000, 68, 56, 36), (1160, 102, 76, 32), (1260, 138, 76, 14), (1313, 128, 70, 0)], [(880, 72, 8, 12), (990, 40, 34, 36), (1140, 56, 54, 32), (1238, 92, 56, 14), (1287, 83, 50, 0)], [(872, 66, -8, 12), (970, 30, 10, 34), (1100, 34, 24, 30), (1180, 48, 28, 14), (1222, 28, 26, 0)],
                 [(960, 170, 66, 12), (985, 260, 76, 26), (985, 330, 73, 17), (955, 412, 66, 0)], [(1000, 180, 72, 12), (1015, 270, 82, 24), (1030, 330, 80, 13), (1021, 396, 76, 0)],
                 [(930, 170, 66, 14), (980, 255, 84, 26), (1035, 320, 92, 18), (1084, 355, 96, 0)], [(1020, 160, 78, 14), (1090, 245, 92, 26), (1150, 305, 100, 17), (1218, 342, 103, 0)],
                 [(900, 100, 52, 12), (960, 160, 78, 28), (1060, 215, 98, 24), (1158, 203, 108, 0)], [(1000, 120, 72, 14), (1060, 190, 94, 27), (1120, 238, 104, 18), (1192, 234, 112, 0)]):
        h.side(1, keys, lines=2)
    # The ridge of the crown, between both sides.
    h.side(1, [(885, 66, -16, 12), (965, 42, -8, 36), (1070, 40, -4, 32), (1165, 70, 0, 0)], lines=2)
    h.side(1, [(890, 74, 22, 12), (975, 52, 26, 36), (1090, 54, 24, 32), (1190, 88, 20, 0)], lines=2)
    # His right side, swept back from the parting.
    for keys in ([(945, 190, 66, 12), (975, 270, 77, 24), (985, 335, 76, 16), (965, 400, 72, 0)], [(985, 190, 72, 12), (1020, 275, 84, 25), (1045, 330, 86, 14), (1050, 384, 84, 0)],
                 [(940, 160, 66, 14), (1000, 240, 88, 26), (1060, 300, 98, 18), (1110, 322, 106, 0)], [(1010, 150, 78, 14), (1090, 225, 96, 26), (1150, 270, 104, 17), (1215, 290, 112, 0)],
                 [(885, 90, 46, 12), (1000, 120, 78, 34), (1120, 152, 94, 30), (1195, 168, 98, 13), (1240, 150, 98, 0)], [(880, 80, 42, 12), (1000, 70, 62, 34), (1150, 90, 78, 32), (1240, 112, 80, 14), (1285, 96, 78, 0)], [(875, 72, 36, 12), (980, 42, 46, 34), (1110, 50, 58, 30), (1192, 66, 60, 13), (1230, 46, 58, 0)],
                 [(1070, 200, 82, 12), (1180, 240, 94, 24), (1290, 262, 82, 14), (1340, 262, 72, 0)], [(1110, 250, 80, 12), (1200, 300, 84, 20), (1268, 350, 68, 10), (1300, 362, 60, 0)]):
        h.side(-1, keys, lines=2)
    fringe(h)
    return h


def fringe(h):
    """The front, traced from the front drawing."""
    # His right: from the parting back over the temple.
    h.front([(505, 330, -84, 6), (440, 395, -74, 26), (385, 490, -52, 26), (340, 560, -32, 15), (306, 622, -22, 0)])
    h.front([(512, 310, -88, 6), (425, 355, -78, 30), (345, 450, -55, 30), (300, 530, -38, 17), (247, 553, -28, 0)], lines=2)
    h.front([(516, 290, -90, 7), (430, 310, -80, 34), (345, 375, -58, 32), (285, 450, -40, 20), (246, 515, -32, 0)], lines=2)
    h.front([(470, 270, -70, 8), (370, 300, -50, 34), (290, 385, -28, 26), (245, 402, -16, 14), (197, 375, -10, 0)], lines=2)
    h.front([(514, 260, -88, 7), (430, 255, -78, 32), (340, 295, -58, 30), (285, 345, -42, 15), (253, 392, -38, 0)], lines=2)
    h.front([(505, 235, -80, 8), (420, 215, -62, 30), (335, 238, -32, 20), (270, 207, -10, 0)], lines=2)
    h.front([(500, 225, -76, 8), (430, 180, -56, 27), (375, 155, -36, 18), (362, 90, -20, 0)])
    h.front([(502, 220, -78, 8), (445, 150, -54, 27), (413, 105, -34, 18), (434, 38, -14, 0)])
    h.front([(505, 220, -80, 8), (470, 120, -58, 30), (500, 48, -36, 22), (568, 11, -14, 0)], lines=2)
    h.front([(515, 225, -82, 8), (535, 110, -64, 34), (610, 45, -36, 24), (720, 42, -6, 0)], lines=2)
    # His left: the big sweeps over the top.
    h.front([(570, 90, -40, 12), (690, 45, -14, 40), (820, 78, 24, 30), (900, 30, 46, 0)], lines=2)
    h.front([(620, 80, -52, 14), (770, 80, -26, 42), (890, 152, 16, 30), (967, 120, 38, 0)], lines=2)
    h.front([(700, 90, -60, 14), (850, 130, -36, 42), (955, 205, 6, 26), (1021, 278, 30, 0)], lines=2)
    h.front([(760, 130, -68, 14), (900, 235, -50, 44), (995, 320, -16, 28), (1086, 283, 10, 0)], lines=2)
    h.front([(820, 210, -70, 14), (930, 330, -50, 40), (1020, 405, -20, 24), (1100, 396, 2, 0)], lines=2)
    h.front([(840, 290, -62, 12), (930, 440, -50, 36), (990, 527, -32, 20), (1061, 538, -20, 0)], lines=2)
    h.front([(880, 350, -56, 12), (945, 480, -42, 30), (985, 570, -28, 18), (991, 662, -18, 0)])
    h.front([(860, 380, -62, 12), (915, 510, -50, 30), (945, 600, -38, 16), (945, 691, -30, 0)])
    # Fringe, from the back to the front.
    h.front([(700, 200, -90, 10), (820, 380, -90, 46), (886, 520, -74, 30), (893, 610, -64, 15), (834, 668, -68, 0)], lines=2)
    h.front([(660, 180, -92, 10), (790, 330, -98, 52), (893, 500, -78, 34), (898, 610, -62, 17), (860, 692, -60, 0)], lines=2)
    h.front([(600, 170, -90, 10), (690, 330, -110, 34), (706, 480, -112, 20), (708, 570, -113, 10), (741, 638, -112, 0)])
    h.front([(570, 180, -90, 10), (655, 290, -112, 46), (694, 450, -120, 34), (690, 550, -121, 19), (660, 605, -121, 9), (624, 640, -120, 0)], lines=2, rows=13)
    h.front([(530, 230, -92, 8), (560, 145, -88, 30), (680, 150, -98, 56), (850, 290, -92, 52), (930, 378, -72, 24), (1010, 376, -54, 0)], lines=3, rows=14, px=(60, 190))
    # Points of the nape that show below the ears.
    for keys in ([(440, 660, 34, 10), (425, 715, 38, 15), (397, 775, 42, 0)], [(462, 670, 38, 10), (455, 745, 42, 15), (438, 820, 44, 0)],
                 [(872, 660, 34, 10), (888, 715, 38, 15), (901, 772, 42, 0)], [(850, 670, 38, 10), (858, 745, 42, 15), (870, 814, 44, 0)]):
        h.front(keys, rows=5, px=(14, 40), lines=0)
    # Two loose hairs.
    h.front([(640, 430, -122, 3), (655, 500, -124, 3), (640, 560, -124, 2), (612, 588, -123, 0)], lines=0, px=(16, 60), rows=8)
    h.front([(790, 420, -96, 3), (840, 520, -86, 3), (880, 590, -72, 0)], lines=0, px=(16, 60), rows=8)
