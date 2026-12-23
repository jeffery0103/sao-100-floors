"""Xi's face and hair, drawn after her approved 2D sheet.

Places are given as on the front view of the sheet: h pixels from the middle of the face, v pixels down from the top.
The side view gives depth. The bare head is the CC0 one in data/floor_024_anime_head.glb."""
import math
from pathlib import Path

from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

from floor_024_kit import normals, rgb, spline
from floor_024_sculpt import Warp, area, ease, egg, length, ready_head, stroke

PIXEL, CHIN, CHIN_V = .000445, 1.497, 547
SKIN, SHADE, LINE = "EFC3AC", "C99C84", "2B2422"
IVORY_EYE, IRIS, IRIS_DARK, IRIS_LIGHT = "F3F0EC", "62877D", "41584F", "93BBAE"
RED = "C2402A"
FLAT = .62  # depth of the plait at the nape, against its depth lower down
HAIR, HAIR_SHADE, HAIR_LINE = "CBC1BA", "978C86", "4E4541"


def ink(c, mask, code, much=1.0):
    """The colours c with one more colour laid over them."""
    k = np.clip(mask * much, 0, 1)[..., None]
    return c * (1 - k) + rgb(code) * k


def V(*a):
    return np.array(a, float)


def high(v):
    return CHIN + (CHIN_V - np.asarray(v, float)) * PIXEL


def deep(u, v=None):
    """Depth of column u of the side view."""
    return -.1155 + (np.asarray(u, float) - 836) * .0004676


def landmarks():
    """Base head -> sheet, in millimetres: the middle line, the outline, the eyes, the brow and the cheek."""
    middle = [(-38.5, 1586.5, -42, 1712), (-78.6, 1556, -84.2, 1680), (-91.7, 1534.7, -94.9, 1665), (-96.6, 1509.8, -99.6, 1645), (-95.3, 1487.8, -100.5, 1632.6),
              (-92.8, 1477.4, -99.6, 1624), (-90.1, 1465.8, -98.2, 1617), (-87.1, 1440.8, -94.5, 1601.7), (-89.6, 1428.9, -96.3, 1590.5), (-93.9, 1422.4, -102.9, 1579.8),
              (-100, 1417.1, -109, 1571), (-106.6, 1411.4, -115.5, 1562.5), (-103.6, 1406.9, -109.9, 1557), (-99.5, 1402, -103.8, 1552), (-96.6, 1389.7, -102.4, 1542.4),
              (-93.2, 1387.7, -96.8, 1537.6), (-89, 1386.7, -92.5, 1537), (-90.6, 1383.6, -96.3, 1531.6), (-90.6, 1381.1, -95.9, 1529.3), (-85.2, 1373.3, -92.1, 1522.7),
              (-82.1, 1367, -91.2, 1514.3), (-78.5, 1356.5, -88.8, 1501.2), (-75.3, 1354.4, -87, 1498.4), (-69.2, 1354.5, -83.2, 1497), (-53.6, 1357.4, -69.2, 1499), (-38.2, 1361.9, -45.8, 1506)]
    outline = [(24.5, -49.5, 1365.8, 24, -58, 1513.5), (39.8, -24.1, 1377.9, 38.5, -30, 1525), (59.7, -39.2, 1389.9, 52.5, -42, 1542), (66.8, -32.6, 1399.3, 57.5, -35, 1553),
               (71.1, -27.5, 1408.8, 61.2, -30, 1563), (74.7, -24.5, 1419.8, 64.5, -27, 1573), (80.3, -22.6, 1437.5, 67.4, -24, 1589), (84.5, .3, 1453.1, 70, 0, 1602),
               (87.6, -1.4, 1468.8, 72, 0, 1617), (92.1, -9.5, 1505.8, 74.5, -8, 1645), (88.7, -16, 1528.7, 72, -14, 1664), (73.7, -24.8, 1555.9, 61, -22, 1686)]
    eye = [(26.4, -75.5, 1444.1, 20.5, -79, 1597), (31.4, -76.8, 1454.1, 26.7, -82.5, 1602), (40, -75.6, 1457.9, 35.6, -81, 1603.8), (50.3, -70.4, 1456.4, 46.3, -77.5, 1603.8),
           (57.9, -65.1, 1452.3, 52.5, -72.5, 1602.9), (63, -61.1, 1446.4, 57.4, -67.5, 1601.1), (59.4, -62.9, 1437.9, 53, -71, 1597), (53.3, -66.5, 1433.5, 46.3, -76, 1593.1),
           (44.8, -71.2, 1432.1, 37.4, -78.5, 1590.9), (35.6, -73.5, 1434.4, 27.6, -80.5, 1591.8), (28.4, -74.6, 1438.7, 22.7, -80, 1594)]
    rest = [(38.6, -88, 1484, 40, -93, 1619.5), (12.2, -87.1, 1387.2, 15.1, -91, 1537)]
    return np.r_[[(0, a, b, 0, c, d) for a, b, c, d in middle], outline, eye, rest] / 1000


def faced(g, away, closed=False):
    """The grid with its columns in the order that makes most of it look away from `away`."""
    return g if np.einsum("ijk,ijk->", normals(g, closed), g - away) > 0 else g[:, ::-1]


class Face:
    """The warped head with her drawn face, and lashes and brows as thin sheets cut to the lines of the sheet."""
    egg_centre, egg_size = V(0, .004, 1.606), V(.082, .108, .135)

    def __init__(self, f):
        self.f, self.warp = f, Warp(landmarks())
        self.parts = {}
        for name, (points, faces, shapes) in ready_head(Path(__file__).parent / "data/floor_024_anime_head.glb").items():
            if name == "Ears":
                points, shapes = self.ears(points), {}
            else:
                shapes = {k: self.warp(v) for k, v in shapes.items()}
                points = self.warp(points)
            self.parts[name] = points, faces, shapes
        self.sew_mouth()
        self.raise_eyes()

    @staticmethod
    def ears(p):
        """Smaller, closer to the head and upright, with the place and height of the side view."""
        q, side = p.copy(), np.sign(p[:, 0])
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        at = lambda v, a, b: a + (v - v.min()) / (v.max() - v.min()) * (b - a)  # noqa: E731
        q[:, 0] = side * at(x, .0660, .0850)
        q[:, 1], q[:, 2] = at(y, deep(1096), deep(1169)), at(z, high(424), high(295))
        return q

    def raise_eyes(self):
        """The eyeball fills the rim of the lids, so that no lid hides its white from the side."""
        rim = landmarks()[38:49, 3:]
        form = lambda h, z: np.c_[np.ones(len(h)), h, h ** 2, h ** 3, h ** 4, z]  # noqa: E731
        fit = np.linalg.lstsq(form(rim[:, 0], rim[:, 2]), rim[:, 1], rcond=None)[0]
        points, _, shapes = self.parts["Eye"]
        for p, behind in (points, .0005), (shapes["Blink"], .0025):
            p[:, 1] = form(np.abs(p[:, 0]), points[:, 2]) @ fit + behind

    def sew_mouth(self):
        """The lips lie on one line."""
        points, faces, shapes = self.parts["Skin"]
        lips = (np.abs(points[:, 0]) < .0160) & (np.abs(points[:, 2] - high(457)) < .0011) & (points[:, 1] < -.080)
        for p in (points, *shapes.values()):
            p[lips, 2] = high(457)
        self.lips = lips

    def feelings(self, p):
        """Small moves of the mouth for a smile and a stern look."""
        near = np.exp(-((np.abs(p[:, 0]) - .0155) / .0075) ** 2 - ((p[:, 2] - high(457)) / .0075) ** 2) * (p[:, 1] < -.06)
        middle = np.exp(-(p[:, 0] / .008) ** 2 - ((p[:, 2] - high(459)) / .006) ** 2) * (p[:, 1] < -.06)
        side = np.sign(p[:, 0])
        return {"Smile": p + np.c_[side * near * .0016, near * .0006, near * .0032 - middle * .0006],
                "Stern": p + np.c_[-side * near * .0010, 0 * near, -near * .0024 + middle * .0006]}

    @staticmethod
    def flat(p):
        """Places on the sheet: pixels from its left edge, the middle of the face at 367."""
        return 367 + p[:, 0] / PIXEL, CHIN_V - (p[:, 2] - CHIN) / PIXEL

    def paint(self, p, n):
        x, v = self.flat(p)
        h = np.abs(x - 367)
        front = p[:, 1] < -.03
        c = np.repeat(rgb(SKIN)[None], len(p), 0)

        def lay(mask, code, much=1.0):
            nonlocal c
            c = ink(c, mask, code, much)
        lay(np.exp(-((h - 120) / 40) ** 4 - ((v - 368) / 25) ** 4), "E8AE9C", .55)
        for i in range(5):
            lay(stroke(h, v, [(104 + i * 9, 372, .3), (112 + i * 9, 360, .7)], 1), "D98F7E", .35)
        # Shade under the fringe and beside the root of the nose.
        lay(np.maximum(area(h, v, [(0, 120), (34, 138), (60, 150), (86, 190), (104, 250), (130, 290), (151, 320), (190, 320), (190, 40), (0, 40)], 1.2), (~front & (v < 303)) | (p[:, 1] > -.012 - .00035 * np.maximum(v - 430, 0))), SHADE)
        lay(area(h, v, [(26, 290), (44, 284), (52, 284), (44, 295), (34, 296)], .8), SHADE, .8)
        lay(area(x, v, [(366, 372), (360, 387), (363, 396), (367, 397)], .8), SHADE)
        lay(stroke(x, v, [(366.5, 400, .3), (366.6, 409, 1.7), (366.5, 418, .2)]), LINE)
        # Fold of the lid.
        lay(stroke(h, v, [(43, 303, .3), (50, 296.5, .9), (74, 293, .9), (100, 293.5, .8), (112, 295, .2)]), "7C5C50")
        # Lips.
        lay(area(x, v, [(341, 457), (355, 454), (362, 454), (367, 455.5), (373, 454), (380, 454), (395, 457)], .8), "DDA597", .7)
        lay(area(x, v, [(340, 459), (352, 466), (367, 469), (382, 466), (395, 459)], .8), "E2A79A")
        lay(stroke(x, v, [(333, 456.5, 1.2), (340, 458, 1.3), (355, 458.3, .9), (367, 459.4, 1), (379, 458.3, .9), (394, 458, 1.3), (401, 456.5, 1.2)]), LINE)
        lay(stroke(x, v, [(359, 477, .4), (367, 478, 1.5), (375, 477, .4)]), "B08E7B")
        return c, 0 * x, .86, 0

    def eye_paint(self, p, n):
        x, v = self.flat(p)
        right = x > 367
        h = np.abs(x - 367)
        u = np.where(right, x - 445.5, x - 284.5)
        w = v - 317.5
        c = np.repeat(rgb(IVORY_EYE)[None], len(p), 0)

        def lay(mask, code, much=1.0):
            nonlocal c
            c = ink(c, mask, code, much)
        oval = lambda a, b, dx=0, dy=0: np.clip((1 - np.hypot((u - dx) / a, (w - dy) / b)) * min(a, b) + .5, 0, 1)  # noqa: E731
        shade = np.clip(315.5 - v + .02 * (h - 80) + .5, 0, 1)
        lay(shade, "CBC4C1")
        lay(oval(21.4, 21.6), "26383A")
        lay(oval(19.2, 19.4), IRIS)
        lay(oval(19.2, 19.4) * np.clip(-1.5 - w + .5 - .012 * u * u, 0, 1), IRIS_DARK)
        lay(oval(12.5, 9.5, 0, 11.5) * oval(18, 18), IRIS_LIGHT)
        lay(oval(3.6, 6.0, 0, .5), "16201F")
        lay(oval(4.6, 3.6, -14, -3), "FFFFFF")
        return c, 0 * x, .62, 0

    def ear_paint(self, p, n):
        c = np.repeat(rgb(SKIN)[None], len(p), 0)
        u, v = (p[:, 1] - deep(836)) / .0004676 + 836, CHIN_V - (p[:, 2] - CHIN) / PIXEL
        for shape in ([(1117, 322), (1126, 311), (1144, 308), (1152, 318), (1146, 330), (1130, 335)], [(1113, 388), (1122, 362), (1118, 342), (1133, 340), (1146, 356), (1144, 376), (1130, 388)]):
            c = ink(c, area(u, v, shape, .9), SHADE)
            c = ink(c, stroke(u, v, [(*q, .7) for q in shape]), "6E4F43", .7)
        return c, 0 * u, .86, 0

    def depth(self, h, v, shape=None):
        """The face in front of a place of the sheet."""
        points, faces, shapes = self.parts["Skin"]
        p = shapes[shape] if shape else points
        tree = self.trees.setdefault(shape, BVHTree.FromPolygons(p.tolist(), faces.tolist()))
        hit = tree.ray_cast(Vector((h * PIXEL, -1, float(high(v)))), Vector((0, 1, 0)))[0]
        return hit.y

    def strip(self, columns, colour, edge, lift, at, shut=None, moves=None):
        """A thin sheet on both sides. columns: (h, upper v, lower v), at: the height where the face gives its depth,
        shut: h -> (upper, lower) with closed eyes, moves: {shape: columns}."""
        a = np.asarray(columns, float)
        away = np.array([[self.depth(h, at or v) for h, v in zip(a[:, 0], a[:, 1] * (1 - k) + a[:, 2] * k)] for k in (0, .5, 1)]) - lift
        away = np.array([np.convolve(np.r_[q[0], q, q[-1]], [.25, .5, .25], "valid") for q in away])

        def sheet(s, b, y):
            rows = [np.c_[s * b[:, 0] * PIXEL, y[k] + (.0006 if k in (0, 2) else 0), high(b[:, 1] * (1 - k / 2) + b[:, 2] * k / 2)] for k in range(3)]
            return np.array(rows)

        def drawn(h, w):
            k = np.minimum(np.arange(h), h - 1 - np.arange(h))[:, None] / h
            c = np.where((k < .16)[..., None] * np.ones((1, w, 1), bool), rgb(edge), rgb(colour))
            return c, np.zeros((h, w)), .8, 0
        for s in (-1, 1):
            keys = {name: sheet(s, np.asarray(b, float), away) for name, b in (moves or {}).items()}
            if shut:
                b = np.c_[a[:, 0], [shut(h, i / (len(a) - 1)) for i, h in enumerate(a[:, 0])]]
                y = np.array([self.depth(h, 344) for h in a[:, 0]]) - lift - .0008
                keys["Blink"] = sheet(s, b, np.minimum(y, away + .002))
            self.f.m.unshaded.append(len(self.f.m.rects))
            self.f.add(sheet(s, a, away), drawn, (96, 24), closed=False, facing=(0, -1, 0), weight=self.f.headw, keys=keys)

    def build(self):
        self.trees = {}
        head = lambda p: {"Head": np.ones(len(p))}  # noqa: E731
        points, faces, shapes = self.parts["Skin"]
        chart = lambda p: np.c_[.074 * np.arctan2(p[:, 0], -p[:, 1]), p[:, 2]]  # noqa: E731
        own = egg(points, self.egg_centre, self.egg_size)
        m = self.f.m
        m.skin(points, faces, chart, self.paint, (820, 820), head, {**shapes, **self.feelings(points)}, own)
        points, faces, shapes = self.parts["Eye"]
        m.skin(points, faces, lambda p: np.c_[p[:, 0] - np.sign(p[:, 0]) * .012, p[:, 2]], self.eye_paint, (460, 110), head, shapes, egg(points, self.egg_centre, self.egg_size))
        points, faces, _ = self.parts["Ears"]
        m.skin(points, faces, lambda p: np.c_[np.sign(p[:, 0]) * (.002 + p[:, 1]), p[:, 2]], self.ear_paint, (200, 140), head)
        lash = [(36, 321.6, 322.6), (41, 315.5, 320), (48, 309.8, 315.5), (58, 305.3, 311), (73, 302.2, 308.6), (93, 301, 308.3), (110, 300.5, 309.2), (118, 300.3, 313),
                (123, 300.3, 320), (128, 300.4, 315), (136, 300.2, 308), (147, 299.6, 300.2)]

        def closed(h, t):
            middle = 333 - 9 * ((h - 84) / 48) ** 2
            thick = np.interp(t, [0, .2, .75, 1], [.6, 2.8, 4, .6])
            return middle - thick, middle + thick * .6
        stern = [(h - 1.5 * (1 - i / 11), a + 4 * (1 - i / 11) ** 2, b + 3 * (1 - i / 11) ** 2) for i, (h, a, b) in enumerate(lash)]
        self.strip(lash, "231E1E", "231E1E", .0013, 296, closed, {"Stern": stern})
        low = [(56, 333.5, 334.2), (68, 335.6, 337.2), (84, 336.2, 338), (98, 333.8, 335.8), (110, 328.5, 330.8), (119, 321, 323.5)]
        self.strip(low, "5A4641", "5A4641", .0007, 343, lambda h, t: (334 - 9 * ((h - 84) / 48) ** 2, 335 - 9 * ((h - 84) / 48) ** 2))
        brow = [(25, 285.2, 286.6), (31, 278.5, 285), (43, 273, 282.3), (63, 270.2, 278.8), (83, 268.4, 275.4), (103, 267.6, 272.4), (117, 268.6, 271.2), (130, 271.4, 272.2)]
        angry = [(h - 5 * (1 - i / 7), a + 10 * (1 - i / 7) ** 1.5 - 4 * i / 7, b + 10 * (1 - i / 7) ** 1.5 - 4 * i / 7) for i, (h, a, b) in enumerate(brow)]
        mild = [(h, a - 2, b - 2) for h, a, b in brow]
        self.strip(brow, "958B85", "463D3A", .0024, None, None, {"Stern": angry, "Smile": mild})


# ---------- hair ----------

class Hair:
    """A closed shell from the parting to the braid, broad layers on it and free locks in front, all in two tones with drawn edges.
    A spot of the shell is (side, k, t): k from the hairline (0) to the middle of the back (1), t from the parting (0) to the nape (1)."""
    centre, tie, axis = V(0, .004, 1.618), V(0, .0800, 1.5460), V(0, .42, -.9075)
    # Turn from the front and height in degrees, as seen from the middle of the head. R is her right.
    flow = {
        "R": [(0, (-10, 33), (20, 30), (43, 9), (76, -9), (106, -8), (150, -34)), (.16, (-11, 44), (28, 46), (62, 27), (90, 10), (120, -2), (154, -27)),
              (.4, (-16, 64), (50, 66), (88, 47), (114, 29), (138, 9), (162, -18)), (.7, (180, 84), (112, 72), (130, 55), (146, 35), (158, 14), (170, -12)),
              (1, (180, 68), (180, 60), (180, 46), (180, 30), (180, 12), (180, -9))],
        "L": [(0, (10, 33), (24, 28), (45, 8), (76, -9), (106, -8), (150, -34)), (.16, (11, 44), (44, 42), (68, 25), (90, 10), (120, -2), (154, -27)),
              (.4, (16, 64), (62, 63), (92, 46), (114, 29), (138, 9), (162, -18)), (.7, (180, 84), (116, 71), (130, 55), (146, 35), (158, 14), (170, -12)),
              (1, (180, 68), (180, 60), (180, 46), (180, 30), (180, 12), (180, -9))]}

    def __init__(self, f, braid, weigh):
        self.f, self.braid, self.weigh = f, braid, weigh
        self.grids = {tag: self.shell(tag) for tag in "RL"}

    def on(self, d):
        d = d / length(d)
        size = V(.0755, .100 if d[1] < 0 else .093, .104 if d[2] > 0 else .120)
        return 1 / length(d / size)

    @staticmethod
    def way(turn, lat):
        a, b = math.radians(turn), math.radians(lat)
        return V(math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b))

    def shell(self, tag, rows=20, cols=19):
        s = -1 if tag == "R" else 1
        table = [(k, *np.ravel([self.way(s * a, b) for a, b in spots])) for k, *spots in self.flow[tag]]
        self.across, self.down = np.linspace(0, 1, cols), np.linspace(0, 1, rows)
        ways = spline(table, cols).reshape(cols, 6, 3)
        up = np.cross(self.axis, V(1, 0, 0))
        up *= np.sign(up[1])
        g = np.zeros((rows, cols, 3))
        for j, k in enumerate(self.across):
            edge = ease(0, .16, k)
            lifts = np.array([.006, .012, .013, .012, .011, .008]) * (.45 + .55 * edge) + np.array([.004, .011, .014, .013, .012, .010]) * edge
            spots = [self.centre + w / length(w) * (self.on(w) + q) for w, q in zip(ways[j], lifts)]
            end = self.tie + .0200 * (s * math.sin(math.pi * k) * V(1.15, 0, 0) - math.cos(math.pi * k) * up)
            g[:, j] = spline(np.c_[[0, .14, .34, .54, .72, .88, 1], np.array(spots + [end])], rows)
        if tag == "L":  # On the sheet the hair rises less wide on her left.
            g[..., 0] *= 1 - .17 * ease(1.635, 1.690, g[..., 2])
        return g

    def at(self, tag, k, t):
        """Spots of the shell and the way out of it."""
        g = self.grids[tag]
        n = normals(g, False)
        n = n * np.sign(np.einsum("ijk,ijk->ij", n, g - self.centre).mean())
        y, x = np.interp(t, self.down, np.arange(len(self.down))), np.interp(k, self.across, np.arange(len(self.across)))
        i, j = np.minimum(y.astype(int), g.shape[0] - 2), np.minimum(x.astype(int), g.shape[1] - 2)
        a, b = (y - i)[..., None], (x - j)[..., None]
        pick = lambda v: (v[i, j] * (1 - b) + v[i, j + 1] * b) * (1 - a) + (v[i + 1, j] * (1 - b) + v[i + 1, j + 1] * b) * a  # noqa: E731
        return pick(g), pick(n)

    def add(self, g, paint, px, closed=False, weight=None):
        self.f.m.unshaded.append(len(self.f.m.rects))
        if closed:
            self.f.add(g, paint, px, weight=weight or self.f.headw)
        else:
            g = faced(g, self.centre)
            self.f.add(g, paint, px, closed=False, weight=weight or self.f.headw, facing=np.cross(g[0, 1] - g[0, 0], g[1, 1] - g[0, 0]))

    def cap(self):
        wedges = {"R": [(.12, .30, .24, .95), (.30, .12, .24, .62), (.46, .40, .30, 1), (.60, .70, .24, .55), (.78, .74, .35, 1), (.93, .90, .24, .60)],
                  "L": [(.10, .26, .24, .80), (.28, .20, .25, 1), (.42, .50, .24, .60), (.58, .55, .35, 1), (.74, .80, .24, .62), (.90, .88, .40, 1)]}
        for tag in "RL":
            p, n = self.at(tag, *np.meshgrid(self.across, self.down))
            flip = not np.array_equal(faced(p, self.centre), p)

            def paint(h, w, tag=tag, flip=flip):
                t, k = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
                k = 1 - k if flip else k
                c = np.ones((h, w, 1)) * rgb(HAIR)
                # Fine lines that all leave the parting the same way.
                for i, a in enumerate(np.arange(.05, .98, .075)):
                    c = ink(c, stroke(k, t, [(a, .03, .0002), (a + .01, .12 + .03 * (i % 3), .0022), (a + .02, .30 + .05 * (i % 2), .0002)], .003), HAIR_SHADE, .75)
                for a, b, t0, t1 in wedges[tag]:
                    path = [(a + (b - a) * q, t0 + (t1 - t0) * q, .024 * math.sin(math.pi * min(1, q * .8 + .12)) if q < 1 else 0) for q in np.linspace(0, 1, 7)]
                    c = ink(c, stroke(k, t, path, .003), HAIR_SHADE)
                    c = ink(c, stroke(k, t, [(x + .025, y, .0030 * (1 - y * .6)) for x, y, _ in path], .002), HAIR_LINE, .8)
                c = ink(c, np.clip((t - .90 + .03 * np.sin(k * 40)) / .01, 0, 1), HAIR_SHADE)
                return c, 0 * t, .74, 0
            # The rim rolls under, so that the shell ends in the skin.
            self.add(np.concatenate([p[:, :1] - n[:, :1] * .010, p], 1), paint, (200, 200))

    @staticmethod
    def drawn(seed, shade=.36, lines=1):
        """One clump: light, a crisp shaded side that narrows, dark edges and a few drawn hairs."""
        def paint(h, w):
            v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
            c = np.ones((h, w, 1)) * rgb(HAIR)
            side = shade * (.55 + .45 * np.sin(v * 2.6 + seed * 1.7))
            c = ink(c, np.clip((side * ease(.04, .28, v) - (u if seed % 2 else 1 - u)) * w / 1.5 + .5, 0, 1), HAIR_SHADE)
            for i in range(lines):
                x = .34 + .30 * ((seed * .37 + i * .41) % 1)
                a = .10 + .3 * ((seed * .61 + i * .27) % 1)
                c = ink(c, stroke(u * w, v * h, [(x * w, a * h, .2), ((x + .05) * w, (a + .25) * h, .9), ((x + .02) * w, (a + .5) * h, .1)], .8), HAIR_LINE, .7)
            # The outline grows out of the root, so that the parting stays calm.
            return ink(c, np.clip(1.9 - np.minimum(u, 1 - u) * w, 0, 1) * ease(.08, .32, v), HAIR_LINE), 0 * v, .74, 0
        return paint

    def layer(self, tag, k, t, width, seed, height=.0042, rows=14, px=(40, 130)):
        """A clump that lies on the shell. It leaves the parting flat and broad and rises on its way; its free end runs out to a point."""
        q, u = np.linspace(0, 1, rows), np.linspace(-1, 1, 5)
        run, mid = t[0] + (t[1] - t[0]) * q, k[0] + (k[1] - k[0]) * ease(0, 1, q)
        near = np.clip(mid + .03, .06, 1)
        wide = np.maximum(length(self.at(tag, near, run)[0] - self.at(tag, near - .06, run)[0]), 1e-4) / .06
        size = (.75 + .25 * ease(0, .3, q)) * ((1 - q ** 2.6) if t[1] < .94 else 1)
        spread = np.clip(width * size / wide, .002, .2)
        p, n = self.at(tag, np.clip(mid[:, None] + spread[:, None] * u, 0, 1), run[:, None] * np.ones(5))
        p = p + n * (height * (np.minimum(size * 1.5, 1) * ease(0, .40, q))[:, None] * (1 - u ** 2) ** .6 - .0012 * np.abs(u) ** 6 + .0026 * ease(0, .25, q)[:, None] - .0012)[..., None]
        self.add(p, self.drawn(seed), px)

    def lock(self, path, seed, shade=.36, rows=18, px=(48, 200), lines=1):
        """A free lock. path: (pixels right of the middle, pixels down, depth, half width in pixels)."""
        a = np.asarray(path, float)
        run = np.r_[0, np.cumsum(np.hypot(*np.diff(a[:, :2], axis=0).T))]
        a = spline(np.c_[run / run[-1], a], rows)
        p = np.c_[a[:, 0] * PIXEL, a[:, 2], high(a[:, 1])]
        d = np.gradient(p, axis=0)
        d /= length(d)[:, None]
        out = p - np.c_[0 * p[:, 0], 0 * p[:, 0] + .022, p[:, 2] * .5 + self.centre[2] * .5 - .02]
        side = np.cross(d, out)
        side /= length(side)[:, None]
        out = np.cross(side, d)
        out *= np.sign(np.einsum("ni,ni->n", out, p - self.centre))[:, None]
        wide = np.maximum(a[:, 3] * PIXEL, .0002)
        thick = np.minimum(wide * .42, .0052)
        ring = np.radians([0, 45, 90, 135, 180, 270])
        g = p[:, None] + side[:, None] * (np.cos(ring) * wide[:, None])[..., None] + out[:, None] * (np.sin(ring) * thick[:, None] * np.where(ring > 4, .35, 1))[..., None]

        def paint(h, w):
            # The outer half of the ring carries the drawing, the inner side is shade.
            front = self.drawn(seed, shade, lines)(h, max(8, w * 4 // 6))[0]
            return np.concatenate([front, np.ones((h, w - front.shape[1], 1)) * rgb(HAIR_SHADE)], 1), np.zeros((h, w)), .74, 0
        self.add(g, paint, px, True)

    def plait(self):
        """Three flat strands that cross in turn. What dives under is shaded, and dark lines part the links."""
        path = spline(np.c_[np.linspace(0, 1, 7), np.array([self.tie - self.axis * .030] + self.braid[1:])], 121)
        run = np.r_[0, np.cumsum(length(np.diff(path, axis=0)))]
        tangent = np.gradient(path, axis=0)
        tangent /= length(tangent)[:, None]
        side = np.cross(tangent, [0, 1.0, 0])
        side /= length(side)[:, None]
        out = np.cross(side, tangent)
        stop, pace = 109, .086
        size = np.interp(run / run[-1], [0, .10, .22, .5, .86, 1], [1.12, 1.20, 1.22, 1.10, .84, .70])
        # Down the nape and over the collar the plait lies pressed flat, so it hugs the neck as on the sheet's side view.
        flat = np.interp(run / run[-1], [0, .24, .38], [FLAT, FLAT, 1])[:, None]
        for i in range(3):
            a = run / pace * math.pi + i * 2 * math.pi / 3
            over = np.sin(2 * a)
            mid = path + side * (.0158 * size * np.sin(a))[:, None] + out * (.0074 * size * over)[:, None] * flat
            along = np.gradient(mid, axis=0)
            along /= length(along)[:, None]
            face = out + side * (.55 * np.sin(a))[:, None]
            face -= along * np.einsum("ni,ni->n", face, along)[:, None]
            face /= length(face)[:, None]
            broad = np.cross(along, face)
            ring = 2 * math.pi * np.arange(8) / 8
            plump = 1 + .13 * np.sin(2 * a)
            g = mid[:, None] + broad[:, None] * (np.cos(ring) * (.0176 * size * plump)[:, None])[..., None] + face[:, None] * (np.sin(ring) * (.0108 * size * plump)[:, None] * flat)[..., None]

            def paint(h, w, over=over[:stop]):
                v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
                top = np.interp(v[:, 0] * (len(over) - 1), np.arange(len(over)), over)[:, None]
                turned = np.sin(2 * math.pi * u)
                c = np.ones((h, w, 1)) * rgb(HAIR)
                c = ink(c, np.clip((-.18 - top + .55 * np.abs(u - .25) * 2) * 14, 0, 1) + (turned < -.1), HAIR_SHADE)
                for x in (.17, .33):
                    c = ink(c, np.clip(1.2 - np.abs(u - x - .02 * np.sin(v * 60)) * w, 0, 1) * (top > .1), HAIR_LINE, .55)
                return ink(c, np.clip(1.4 - np.minimum(np.abs(u - .015), np.abs(u - .485)) * w, 0, 1), HAIR_LINE, .9), 0 * v, .74, 0
            here = iter(np.repeat(run[:stop:3] / run[-1], 8).tolist() + [0, 1])
            self.add(g[:stop:3], paint, (52, 400), True, lambda v, here=here: self.weigh(next(here)))
        # The end: a red cord round the three strands and a tuft.
        end, d, broad = path[stop - 3], tangent[stop - 3], side[stop - 3]
        last = lambda v: self.weigh(1)  # noqa: E731
        ring = 2 * math.pi * np.arange(8) / 8

        def round_(steps):
            return np.array([[end + d * a + (broad * math.cos(t) + out[stop - 3] * math.sin(t)) * b for t in ring] for a, b in steps])

        def cord(h, w):
            v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
            return ink(np.ones((h, w, 1)) * rgb(RED), (np.sin((v * 4 + u) * 2 * math.pi) < -.55) * 1.0, "7E2317"), 0 * v, .8, 0
        self.add(round_([(-.002, .012), (.001, .0150), (.010, .0155), (.013, .012)]), cord, (70, 36), True, last)
        self.add(round_([(.010, .010), (.024, .0165), (.045, .0150), (.066, .0090), (.084, .0008)]), self.drawn(4, .4, 2), (70, 90), True, last)

    def loose(self, a, seed, lines=1):
        """Thumb-size places of the sheet, 1500 pixels wide, in true pixels from the middle of the face."""
        self.lock([((x - 253.5) * 1.448, v * 1.448, y, w * 1.448) for x, v, y, w in a], seed, lines=lines)


def hairdo(f, braid, weigh):
    h = Hair(f, braid, weigh)
    h.cap()
    for i, (tag, k, t, width) in enumerate((
            ("R", (.14, .10), (.0, .95), .0130), ("R", (.30, .24), (.0, .86), .0190), ("R", (.46, .42), (.0, .95), .0170), ("R", (.62, .66), (.0, .88), .0200),
            ("R", (.80, .78), (.0, .95), .0170),
            ("L", (.12, .12), (.0, .95), .0140), ("L", (.27, .30), (.0, .90), .0180), ("L", (.44, .40), (.0, .95), .0180), ("L", (.60, .58), (.0, .84), .0190),
            ("L", (.78, .80), (.0, .95), .0180), ("L", (.97, .97), (.0, .92), .0150))):
        h.layer(tag, k, t, width, i)
    # Her right, left in the picture: the long curtain, the one behind it, the loose arc outside and the thin strand by the eye.
    h.loose([(256, 40, -.028, 15), (165, 48, -.048, 24), (110, 115, -.046, 22), (82, 182, -.030, 14), (72, 235, -.012, 9), (74, 285, .004, 6), (95, 322, .012, 0)], 3)
    h.loose([(264, 50, -.052, 15), (195, 82, -.080, 32), (143, 155, -.064, 31), (115, 225, -.042, 22), (102, 285, -.028, 13), (92, 330, -.020, 7), (104, 376, -.018, 0)], 4, 2)
    h.loose([(268, 56, -.072, 13), (208, 100, -.102, 27), (161, 172, -.082, 29), (135, 240, -.052, 18), (129, 312, -.036, 11), (139, 378, -.034, 7), (164, 440, -.034, 0)], 5, 2)
    h.loose([(267, 56, -.078, 6), (257, 64, -.094, 8), (247, 84, -.106, 9), (238, 120, -.117, 7), (234, 158, -.121, 5), (238, 200, -.120, 4), (229, 232, -.118, 3), (206, 262, -.112, 0)], 7, 0)
    # Her left.
    h.loose([(284, 40, -.028, 15), (349, 69, -.045, 15), (368, 104, -.046, 16), (380, 138, -.040, 15), (396, 173, -.030, 14), (403, 207, -.018, 11), (409, 250, -.004, 7),
             (407, 285, .006, 4), (394, 314, .012, 0)], 2)
    h.loose([(279, 50, -.052, 15), (335, 86, -.074, 24), (368, 155, -.060, 26), (388, 225, -.042, 19), (397, 285, -.028, 11), (383, 332, -.020, 6), (374, 384, -.018, 0)], 6, 2)
    h.loose([(280, 56, -.072, 13), (326, 102, -.098, 21), (343, 168, -.082, 22), (365, 232, -.052, 15), (372, 292, -.036, 10), (367, 345, -.036, 7), (343, 414, -.036, 0)], 9, 2)
    h.loose([(300, 80, -.094, 4), (322, 130, -.094, 5), (333, 180, -.078, 4), (350, 222, -.064, 3), (386, 262, -.050, 0)], 8, 0)
    # Temples: the hair that falls in front of the ear.
    h.lock([(-60, 52, -.040, 14), (-132, 150, -.034, 30), (-156, 250, -.020, 36), (-160, 340, -.010, 28), (-154, 430, -.008, 15), (-136, 525, -.016, 0)], 10)
    h.lock([(52, 52, -.040, 14), (128, 150, -.034, 30), (154, 250, -.020, 36), (160, 340, -.010, 28), (154, 430, -.008, 15), (138, 535, -.016, 0)], 11)
    # Loose arcs behind.
    for s, seed in ((-1, 12), (1, 13)):
        h.lock([(s * 78, 84, .058, 9), (s * 175, 170, .104, 15), (s * 178, 270, .122, 12), (s * 140, 360, .120, 7), (s * 95, 425, .104, 0)], seed)
    # What shows through any gap: skin in front, shaded hair behind.
    a, b = np.meshgrid(np.linspace(0, 2 * math.pi, 18, endpoint=False), np.linspace(-1.45, 1.45, 10))
    g = np.stack([.066 * np.cos(b) * np.sin(a), .022 - .078 * np.cos(b) * np.cos(a), 1.612 + .088 * np.sin(b)], -1)
    h.add(g, lambda h_, w: (np.where((np.abs(np.arange(w) / w - .5) > .27)[None, :, None] * np.ones((h_, 1, 1), bool), rgb(SHADE), rgb(HAIR_SHADE)), np.zeros((h_, w)), .85, 0), (40, 20), True)
    h.plait()
