"""Run with blender -b --factory-startup --python-exit-code 1 -P scripts/build_anime_npcs.py -- smith

Anime variants of the shared NPCs on the CC0 base bodies of the Floor 024 townspeople (see scripts/data/README.md).
The meshes come from the garment kit; the surfaces are painted pictures from scripts/data/anime_npcs, laid on by place.
"""
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import floor_024_folk_kit as kit  # noqa: E402
from build_floor_024_folk import bare_legs, make, naked, waist  # noqa: E402,F401
from floor_024_folk_kit import BONES, Figure, ease, mix, unit  # noqa: E402
from floor_024_folk_people import HALF, LOOSE, fingers  # noqa: E402,F401
from floor_024_folk_trades import belt, blade, box, grip, laid_on, loose_hair, tube, wood  # noqa: E402,F401
from floor_024_folk_wear import apron, boots, cloth, leather, levels, rolled_sleeves, shadow, shirt, solid, trousers  # noqa: E402
from floor_024_kit import rgb  # noqa: E402

root = Path(__file__).resolve().parents[1]
ART = root / "scripts/data/anime_npcs"
kit.SIZE = 2048
FINER = 2.0  # Every rectangle of the kit is painted this much larger.

plain_rect = Figure.rect
Figure.rect = lambda self, w, h, paint, ao=1.0: plain_rect(self, *((w * FINER, h * FINER) if max(w, h) > 20 else (w, h)), paint, ao)


class Picture:
    """A painted picture, read with u to the right and v upwards, both repeating."""

    def __init__(self, name):
        image = bpy.data.images.load(str(ART / f"{name}.webp"))
        image.colorspace_settings.name = "Non-Color"
        w, h = image.size
        px = np.empty(w * h * 4, np.float32)
        image.pixels.foreach_get(px)
        self.px = px.reshape(h, w, 4)[:, :, :3].astype(float)
        bpy.data.images.remove(image)
        self.mean = self.px.mean((0, 1))

    def __call__(self, u, v):
        h, w, _ = self.px.shape
        x, y = np.asarray(u) * w - .5, np.asarray(v) * h - .5
        i, j = np.floor(x).astype(int), np.floor(y).astype(int)
        a, b = (x - i)[:, None], (y - j)[:, None]
        at = lambda c, d: self.px[d % h, c % w]  # noqa: E731
        return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b

    def value(self, u, v):
        return self(u, v) @ [.3, .59, .11]


def surface(f, first, picture, size, amount=1.0, places="q", ground=None):
    """ground: paint that replaces the drawn folds of the kit.
    Lays the brushwork of a picture over every rectangle painted since `first`. size: metres of one repeat."""
    mean = picture.mean @ [.3, .59, .11]
    for r in f.rects[first:]:
        if max(r["w"], r["h"]) <= 20:
            continue

        def paint(s, old=ground or r["paint"]):
            at, n = getattr(s, places) / size, np.abs(s.n) ** 4
            n = n / n.sum(1, keepdims=True)
            k = n[:, 0] * picture.value(at[:, 1], at[:, 2]) + n[:, 1] * picture.value(at[:, 0], at[:, 2]) + n[:, 2] * picture.value(at[:, 0], at[:, 1])
            return old(s) * (1 + amount * (k / mean - 1))[:, None]
        r["paint"] = paint


def hair_tone(picture, dark, mid, light, glint):
    """Four tones laid on the greys of a painted sheet. The root is v = 0, so the sheet is read from its top."""
    stops = np.array([rgb(c) for c in (dark, mid, light, glint)])
    grey = np.sort(picture.px.reshape(-1, 3)[::97] @ [.3, .59, .11])
    marks = [grey[int(len(grey) * k)] for k in (.04, .45, .86, .985)]

    def paint(s):
        k = picture.value(.02 + .96 * s.u, 1 - np.clip(s.v, .004, .996) ** 1.45)
        return np.stack([np.interp(k, marks, stops[:, c]) for c in range(3)], 1)
    return paint


# ---------- head ----------

def round_face(f, amount=.80):
    """Turns the normals of the face towards those of a smooth egg, so light crosses it in one clean edge."""
    b = f.body
    middle = b.on_head((b.heart + [0, .012, -.040])[None])[0]
    face = f.parts[0]
    egg = unit((face["p"] - middle) / [1.0, 1.15, 1.45])
    face["n"] = unit(face["n"] * (1 - amount) + egg * amount)


TOP = np.linspace(-1, 1, 8)
SECTION = np.r_[np.c_[TOP, (1 - TOP ** 2) ** .8], [(.55, -.25), (0, -.35), (-.55, -.25)]]


def strand(f, path, width, thick, rect, span, rows=22, root=.35, tip=.03, full=.55, bend=.095):
    """A smooth lock of hair. Its section bows round the head (bend: the radius) and its end narrows in a curve to a point.
    full: where along the lock it starts to narrow."""
    b, k = f.body, np.asarray(path, float)
    p = kit.spline(np.c_[np.r_[0, np.cumsum(kit.length(np.diff(k, axis=0)))], k], rows * 3)
    for _ in range(6):
        p[1:-1] = p[1:-1] * .5 + (p[:-2] + p[2:]) * .25
    t = np.linspace(0, 1, rows) ** .92  # Closer rows at the end, where it turns most.
    p = np.stack([np.interp(t, np.linspace(0, 1, len(p)), p[:, c]) for c in range(3)], 1)
    d = unit(np.gradient(p, axis=0))
    out = p - b.heart
    out = unit(out - d * np.einsum("ni,ni->n", out, d)[:, None])
    side = np.cross(d, out)
    size = (root + (1 - root) * ease(0, .24, t)) * (tip + (1 - tip) * (1 - np.clip((t - full) / (1 - full), 0, 1) ** 1.9))
    x, y = SECTION[:, 0] * width * size[:, None], SECTION[:, 1] * thick * (size * (.3 + .7 * ease(0, .25, t)))[:, None]
    g = p[:, None] + side[:, None] * x[:, :, None] + out[:, None] * (y - x ** 2 / (2 * bend))[:, :, None]
    f.grid(b.on_head(g.reshape(-1, 3)).reshape(g.shape), rect, "Head", closed=True, q=g, span=span, flip=True)
    outward(f.parts[-1], b.on_head(b.heart[None])[0], len(SECTION))


def finer(part):
    """Splits every face in four. New points are lifted on to the curve that the normals describe."""
    p, n, faces = part["p"], part["n"], part["faces"]
    k = faces.shape[1]
    edge = np.stack([faces, np.roll(faces, -1, 1)], -1).reshape(-1, 2)
    pairs, back = np.unique(np.sort(edge, 1), axis=0, return_inverse=True)
    mid = len(p) + back.reshape(-1, k)
    i, j = pairs.T

    def lifted(points):
        m = (points[i] + points[j]) / 2
        pull = lambda a: n[a] * np.einsum("ni,ni->n", points[a] - m, n[a])[:, None]  # noqa: E731
        return np.r_[points, m + (pull(i) + pull(j)) * .30]
    halved = lambda a: np.r_[a, (a[i] + a[j]) / 2]  # noqa: E731
    uv = part["uv"].reshape(-1, k, 2)
    half = (uv + np.roll(uv, -1, 1)) / 2
    if k == 4:
        c = len(p) + len(pairs) + np.arange(len(faces))
        heart = lambda a: np.r_[a, a[mid].mean(1)]  # noqa: E731
        quads = [(faces[:, a], mid[:, a], c, mid[:, a - 1]) for a in range(4)]
        maps = [(uv[:, a], half[:, a], uv.mean(1), half[:, a - 1]) for a in range(4)]
    else:
        heart = lambda a: a  # noqa: E731
        quads = [(faces[:, a], mid[:, a], mid[:, a - 1]) for a in range(3)] + [tuple(mid.T)]
        maps = [(uv[:, a], half[:, a], half[:, a - 1]) for a in range(3)] + [tuple(half.transpose(1, 0, 2))]
    part["p"], part["q"] = heart(lifted(p)), heart(halved(part["q"]))
    part["shapes"] = {name: heart(halved(m)) for name, m in part["shapes"].items()}
    part["w"], part["n"] = heart(halved(part["w"])), unit(heart(halved(n)))
    part["faces"] = np.concatenate([np.stack(q, 1) for q in quads])
    part["uv"] = np.concatenate([np.stack(m, 1) for m in maps]).reshape(-1, 2)


def outward(part, core, ring=6):
    """A strand must show its outside: the hull of an outline is drawn from the other side of the same faces."""
    p, faces = part["p"], part["faces"]
    middle = np.repeat(p.reshape(-1, ring, 3).mean(1), ring, 0)
    a, b, c = (p[faces[:, k]] for k in (0, 1, 2))
    if (np.cross(b - a, c - a) * (a - middle[faces[:, 0]])).sum() < 0:
        part["faces"], part["uv"] = faces[:, ::-1], part["uv"].reshape(len(faces), -1, 2)[:, ::-1].reshape(-1, 2)
    part["n"] = unit(unit(p - middle) * .35 + unit(p - core) * .65)


def lie(b, side, up, lift):
    return b.skull_at(side, up, lift)


def bob_hair(f, look, part=16, long=.118, wild=1.0):
    """A chin-length bob: big overlapping locks that leave the crown, stand off the head and turn in at the jaw,
    with a fringe swept from a side parting."""
    from floor_024_folk_wear import hair_base, hair_rect
    b, dice = f.body, np.random.default_rng(11)
    hair_base(f, look, .010, knot=b.skull_at(180, 78, 0))
    rect, n = hair_rect(f, look["hair"]), 0
    down = np.array([0, 0, -1.0])

    def lock(path, wide, thick, **kw):
        nonlocal n
        k = (n * 3) % 7
        n += 1
        strand(f, path, wide, thick, rect, (k / 7, (k + 1) / 7, 0, 1), **kw)
    for layer, (count, first, off, drop, wide) in enumerate(((10, 62, .014, 1.0, .0250), (10, 57, .024, .86, .0265), (7, 66, .031, .62, .0250))):
        for s in (1, -1):
            for i in range(count):
                at = first + (180 - first) * (i + .5 * (layer % 2)) / (count - .5)
                sway = dice.uniform(-1, 1, 3) * wild
                ear = lie(b, s * at, 12, off * .86 + .002)
                away = unit(ear * [1, 1, 0] - b.heart * [1, 1, 0])
                fall = long * drop * (1 + .10 * sway[0]) * (1 - .10 * math.cos(math.radians(at)))
                along = np.cross(down, away) * s
                path = [lie(b, s * at, 86, .010 + off * .45), lie(b, s * at, 74, .010 + off * .62), lie(b, s * at, 58, .007 + off * .80), lie(b, s * at, 36, .004 + off * .90), ear, ear + down * fall * .55 + away * .007 + along * .004 * sway[1],
                        ear + down * fall - away * (.012 - .012 * layer * (dice.random() < .3)) + along * .012 * sway[2]]
                lock(path, wide, .0105)
    # Locks that lie over the crown from front to back and close the parting.
    for to, lift in ((-34, .017), (34, .017), (0, .021)):
        lock([lie(b, part + to, 58, lift - .004), lie(b, part + to, 74, lift), lie(b, 180 + part * .5 - to * .6, 84, lift), lie(b, 180 - to * .8, 64, lift), lie(b, 180 - to, 40, lift - .006)], .0240, .0080, root=.6, full=.7)
    # Locks beside the face, in front of the ears.
    for s, at, fall, w in ((1, 47, .100, .0150), (1, 54, .124, .0165), (-1, 45, .108, .0160), (-1, 53, .128, .0165)):
        ear = lie(b, s * at, 6, .016)
        away = unit(ear * [1, 1, 0] - b.heart * [1, 1, 0])
        lock([lie(b, s * at * .8, 76, .020), lie(b, s * at * .95, 46, .021), ear, ear + down * fall * .6 + away * .004, ear + down * fall - away * .008 + [-s * .004, 0, 0]], w, .0085, rows=18, root=.4)
    # The fringe: (where it ends to the side, how low, width)
    for k, (to, low, w) in enumerate(((44, 2, .0150), (35, 9, .0160), (25, 15, .0150), (9, 9, .0165), (-3, 5, .0185), (-15, 6, .0185), (-26, 4, .0175), (-37, 0, .0165))):
        side = 1 if to > part else -1
        lift = .017 + .003 * (k % 2)
        lock([lie(b, part + (to - part) * .10, 80, .021), lie(b, part + (to - part) * .42, 56, lift + .006), lie(b, part + (to - part) * .86, 30, lift + .005), lie(b, to + 4 * side, low, .010)], w, .0085, rows=20, root=.4)
    for to, low, w in ((2, 14, .0055), (-9, -1, .0065), (-32, 8, .0050), (30, 4, .0055)):
        lock([lie(b, part, 72, .014), lie(b, part + (to - part) * .5, 48, .026), lie(b, to, 26, .027), lie(b, to + 2, low, .014)], w, .004, rows=16)
    top = lie(b, -20, 84, .022)
    lock([top, top + [-.006, .004, .026], top + [-.026, -.004, .036], top + [-.046, -.016, .022]], .0050, .0030, rows=18)


def blouse(f, color, art):
    """The body of a loose shirt up to the seams of the sleeves."""
    v = levels(f.body)
    f.shell(("body",), [lambda q: v["arm"] + .040 - np.abs(q[:, 0]), lambda q: q[:, 2] - (v["waist"] - .104), lambda q: kit_neck(q, v)],
            lambda q: .010 + .004 * ease(v["arm"] - .05, v["arm"] + .02, np.abs(q[:, 0])), f.rect(300, 230, cloth(color)), smooth=8, rim=.0)
    return f.parts[-1]["p"], f.parts[-1]["faces"]


def collar(f, color):
    """A shirt collar that stands round the neck and folds over, open in front with two points."""
    b, v = f.body, levels(f.body)
    a = np.radians(np.linspace(24, 336, 64))
    near = b.p[np.unique(b.faces[b.labels == "body"])]
    base = b.follow([[0, .012, v["neck"] - .012]])[0][0]
    mine = near[np.abs(near[:, 2] - base[2] - .012) < .012]
    mine = mine[np.abs(mine[:, 0]) < .075]
    middle, size = (mine.min(0) + mine.max(0)) / 2, np.ptp(mine, axis=0) / 2
    front = np.maximum(0, np.cos(a))
    rows = []
    for out, up, dip in ((.006, -.022, -.034), (.005, .000, -.026), (.006, .012, -.020), (.009, .016, -.019), (.014, .012, -.021), (.022, -.010, -.046), (.024, -.017, -.062)):
        r = np.stack([(size[0] + out) * np.sin(a), -(size[1] + out + .004) * np.cos(a), np.full(len(a), base[2] + .012 + up) + dip * front ** 2.2], -1)
        rows.append(r + middle * [1, 1, 0])
    g = np.array(rows)
    w = b.weights_near(g.reshape(-1, 3), only=["Neck", "Chest"])
    rect = f.rect(170, 60, cloth(color), .25)
    f.grid(g, rect, w)
    out = f.parts[-1]
    if (out["n"][-64:] * (g[-1] - middle)).sum() < 0:
        out["faces"], out["uv"], out["n"] = out["faces"][:, ::-1], out["uv"].reshape(-1, 4, 2)[:, ::-1].reshape(-1, 2), -out["n"]
    f.add(out["p"] - out["n"] * .0012, out["faces"][:, ::-1], out["uv"].reshape(-1, 4, 2)[:, ::-1].reshape(-1, 2), rect, w)


def boot_trim(f, color="7E4B30", lace="D9C3A0"):
    """A turned-down cuff and laces for the boots just made."""
    b, legs = f.body, [p for p in f.parts if p["p"][:, 2].min() < .10 and len(p["p"]) > 150][-2:]
    cuff, cord = f.rect(150, 40, leather(color, lambda s: [("3A2116", np.exp(-((s.v - .86) / .03) ** 2))])), f.rect(24, 24, leather(lace), 0)
    a = np.linspace(0, 2 * np.pi, 20, endpoint=False)
    for part in legs:
        p = part["p"]
        tag = ".L" if p[:, 0].mean() > 0 else ".R"
        ring = p[(p[:, 2] > .33) & (p[:, 2] < .375)]
        c, half = (ring.min(0) + ring.max(0)) / 2, np.ptp(ring, axis=0) / 2
        g = np.array([np.c_[c[0] + (half[0] + o) * np.sin(a), c[1] - (half[1] + o) * np.cos(a), np.full(20, z)] for o, z in ((-.004, .366), (.006, .374), (.012, .368), (.013, .325), (.011, .314), (.001, .316))])
        f.grid(g, cuff, "LowerLeg" + tag, closed=True, flip=True)
        tree = solid((p, part["faces"]))
        for i, z in enumerate(np.linspace(.125, .285, 7)):
            path = []
            for x in np.linspace(-1, 1, 5):
                mid = p[np.abs(p[:, 2] - z) < .045][:, 0]
                at = Vector(((mid.min() + mid.max()) / 2 + x * .021, -1, z + .010 * x * (1 if i % 2 else -1)))
                hit = tree.ray_cast(at, Vector((0, 1, 0)))[0]
                if hit:
                    path.append(np.array(hit) + [0, -.0025, 0])
            if len(path) == 5:
                tube(f, np.array(path), .0030, cord, "LowerLeg" + tag, 5)


def kit_neck(q, v):
    from floor_024_folk_wear import neck_hole
    return neck_hole(q, v, .055, .052, .062)


# ---------- the smith ----------

def bib(f, over, art, frame):
    """The breast piece of the apron, cut out of the front of the body, with straps that cross behind."""
    b, v = f.body, levels(f.body)
    top, low = v["neck"] - .105, v["waist"] - .100
    half = lambda z: np.interp(z, [low, v["waist"], top], [.150, .128, .078])  # noqa: E731
    first = len(f.rects)
    p, _, faces, _ = f.shell(("body",), [lambda q: top - q[:, 2], lambda q: q[:, 2] - low, lambda q: half(q[:, 2]) - np.abs(q[:, 0]), lambda q: .012 - q[:, 1]],
                             .021, f.rect(260, 260, lambda s: art(.5 + s.q[:, 0] / frame[0], (s.q[:, 2] - frame[1]) / (frame[2] - frame[1]))), smooth=10, rim=.007)
    tree = solid(*over, (p, faces))
    band = f.rect(24, 160, leather("5A3422", lambda s: [("B98A5C", .7 * ease(.03, .015, np.abs(np.abs(s.u - .5) - .36)) * ease(-.2, .2, np.sin(s.v * 260)))]))
    steel = f.rect(18, 18, leather("C9A25A"), 0)
    for s in (1, -1):
        rows = []
        points = [b.follow([[s * .066, -.1, top - .012]])[0][0], b.follow([[s * .078, -.06, v["neck"] - .055]])[0][0], b.follow([[s * .080, .0, v["shoulder"] + .035]])[0][0],
                  b.follow([[s * .062, .08, v["neck"] - .075]])[0][0], b.follow([[-s * .030, .1, v["waist"] + .06]])[0][0], b.follow([[-s * .090, .1, v["waist"] - .085]])[0][0]]
        path = kit.spline(np.c_[np.linspace(0, 1, len(points)), np.array(points)], 26)
        for i, c in enumerate(path):
            core = np.array([c[0] * .55, .012, c[2] - (.07 if abs(c[1]) < .05 and c[2] > v["shoulder"] - .02 else 0)])
            out = unit(c - core)
            hit = tree.ray_cast(Vector(core + out * .4), Vector(-out))[0]
            at = np.array(hit) if hit else c
            along = unit(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)])
            side = unit(np.cross(along, out))
            rows.append([at + side * x + out * y for x, y in ((-.0150, .001), (-.0145, .007), (.0145, .007), (.0150, .001))])
        g = np.array(rows)
        for _ in range(3):
            g[1:-1] = g[1:-1] * .5 + (g[:-2] + g[2:]) * .25
        w = f.body.weights_near(g.reshape(-1, 3), only=["Chest", "Spine", "Hips"])
        way = np.cross(g[9, 2] - g[9, 1], g[10, 1] - g[9, 1]) @ (g[9, 1] - [g[9, 1, 0] * .55, .012, g[9, 1, 2] - .07])
        f.grid(g, band, w, flip=bool(way < 0))
        out = unit(g[1, 1] - g[1, 1] * [1, 0, 1])
        box(f, g[1].mean(0) + [0, -.004, 0], (.0085, .0030, .0085), steel, "Chest")
    return p, faces


def gloves(f, color, art=None, sides=("left", "right"), cuffs=True):
    """Leather over the hands and a stiff turned cuff on the forearm."""
    first = len(f.rects)
    v = levels(f.body)
    f.shell(("body", "hand"), [lambda q: (np.abs(q[:, 0]) if len(sides) > 1 else q[:, 0] * (1 if "left" in sides else -1)) - (v["hand"] - .030)], .0030, f.rect(230, 130, leather(color)), smooth=1, line=4, rim=0)
    rect = cuffs and f.rect(150, 70, leather(color, lambda s: [("2E1A12", np.exp(-((s.v - .09) / .012) ** 2)), ("2E1A12", np.exp(-((s.v - .55) / .010) ** 2))]))
    for side in sides if cuffs else ():
        _, centre, d, flesh = f.body.limb([side + j for j in ("Shoulder", "UpperArm", "LowerArm", "Hand")], 2.50, 3.04, 7)
        a, rows, middles = np.linspace(0, 2 * np.pi, 20, endpoint=False), [], []
        for t, out in ((.03, .007), (.0, .022), (.04, .025), (.35, .017), (.75, .010), (.98, .008), (1, .001)):
            c, q, r = (np.array([np.interp(t * 6, range(7), m[:, k]) for k in range(m.shape[1])]) for m in (centre, d, flesh[:, None]))
            q = unit(q)
            u = unit(np.array([1.0, 0, 0]) - q * q[0])
            rows.append(c + (r[0] + out) * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * np.cross(q, u)))
            middles.append(c)
        tag = ".L" if side == "left" else ".R"
        w = f.body.weights_near(np.array(middles), count=12, only=["LowerArm" + tag, "Hand" + tag])
        f.grid(np.array(rows), rect, np.repeat(w, len(a), 0), closed=True)
    if art:
        surface(f, first, art, .16, 1.4)


def pouch(f, c, half, rect, axes):
    """A stuffed bag with round edges."""
    a, rows = np.linspace(0, 2 * np.pi, 16, endpoint=False), []
    for t in (-1, -.88, -.5, .2, .8, 1):
        k = (1 - abs(t) ** 5 * .35) * (1.04 - .05 * t)
        x, y = (np.sign(m) * np.abs(m) ** .55 for m in (np.sin(a), -np.cos(a)))
        rows.append(c + (x * half[0] * k)[:, None] * axes[0] + (y * half[1] * k)[:, None] * axes[1] + half[2] * t * axes[2])
    f.grid(np.array(rows), rect, "Hips", closed=True, caps=True)


def tools(f, under, z):
    """Two pouches, a hammer in its loop and tongs on the belt."""
    tree, steel = solid(*under), f.rect(40, 40, leather("8E949C"), 0)
    hide, flap = f.rect(70, 70, leather("6B3F27")), f.rect(70, 40, leather("7E4C2F", lambda s: [("2E1A12", ease(.07, .04, np.minimum(np.minimum(s.u, 1 - s.u), s.v))), ("D0A860", ease(.10, .07, np.hypot(s.u - .5, (s.v - .72) * .6)))]))

    def on(x, z_, front=1):
        hit = tree.ray_cast(Vector((x, -front, z_)), Vector((0, front, 0)))[0]
        return np.array([x, (hit.y if hit else 0), z_])
    for x in (.125,):
        c = on(x, z - .055) + [0, -.022, 0]
        turn_ = kit.turn(0, 0, 38)
        axes = np.array([turn_ @ e for e in np.eye(3)])
        pouch(f, c, (.040, .021, .046), hide, axes)
        pouch(f, c + axes[2] * .024 - axes[1] * .002, (.043, .025, .024), flap, axes)
    # The hammer hangs head up at the right hip.
    c = on(-.135, z - .03) + [-.012, -.020, 0]
    grain = f.rect(24, 90, wood("9A6B42"))
    tube(f, np.array([c + [0, 0, .035], c + [-.004, 0, -.08], c + [-.012, .004, -.215]]), .0095, grain, "Hips", 8, caps=True)
    box(f, c + [0, 0, .046], (.045, .018, .019), steel, "Hips")
    tube(f, np.array([c + [-.020, .010, -.012], c + [-.012, -.014, -.012], c + [.012, -.014, -.012], c + [.020, .010, -.012]]), .005, hide, "Hips", 6)


def dress_smith(f, look):
    art = {n: Picture(n) for n in ("apron", "linen", "leather", "cloth")}
    round_face(f)
    bob_hair(f, look)
    first = len(f.rects)
    shirt(f, "EADCC6", look["bare"]["neck"], collar=False, room=.007)
    v = levels(f.body)
    vest = blouse(f, "EADCC6", art["linen"])
    upper = len(f.parts) - 1
    rolled_sleeves(f, "EADCC6", None, end=2.22, full=.62)
    for part in f.parts[upper:]:
        finer(part)
    collar(f, "EFE2CE")
    surface(f, first, art["linen"], .24, 1.9, ground=cloth("EADCC6", grain=.0))
    first = len(f.rects)
    legs = trousers(f, "4A3D38", .30)
    surface(f, first, art["cloth"], .42, .75, ground=cloth("4A3D38", grain=.0))
    first = len(f.rects)
    boots(f, "6E4029", .36, wide=.92, toe=.88)
    boot_trim(f)
    surface(f, first, art["leather"], .16, 1.5, "p")
    frame = .36, v["hips"] - .42, v["neck"] - .105
    apron_art = lambda u, w: art["apron"](u, w) * [.66, .74, .98] + .012  # noqa: E731
    chest = bib(f, (vest,), apron_art, frame)
    split = (v["waist"] - .100 - frame[1]) / (frame[2] - frame[1])
    first = len(f.rects)
    top = f.body.follow([[0, -.1, v["waist"] - .085]])[0][0, 2]
    skirt_ = apron(f, (legs, vest, chest), "7A4529", top, .47, 84, folds=.010, waves=4, corner=.03, pocket=False, band=.030, rect=(330, 300))
    f.rects[first]["paint"] = lambda s: apron_art(.02 + .96 * s.u, split * (1 - s.v) + .004)
    belt(f, (vest, chest), top + .012, "4A2A1B", "D0A860", tall=.036)
    tools(f, (legs, vest, chest, (skirt_.reshape(-1, 3), grid_faces(skirt_))), top)
    gloves(f, "6B3D27", art["leather"])


def grid_faces(g):
    rows, cols, _ = g.shape
    i, j = np.mgrid[:rows - 1, :cols - 1]
    k = i * cols + j
    return np.stack([k, k + 1, k + cols + 1, k + cols], -1).reshape(-1, 4)


SMITH = dict(
    base="female", swing=15, glance=1, tint=(.40, .60, .52),
    build=dict(neck=(.96, .96, .72), head=(1.03, 1.03, 1.03), hips=(.96, .98, 1), leftUpperLeg=(1, 1, 1.02), leftLowerLeg=(1, 1, 1.02)),
    pose=dict(leftUpperArm=(0, 62, 0), leftLowerArm=(-14, 0, 0), leftHand=(6, -6, 8), leftUpperLeg=(0, -4, 0)) | fingers("left", LOOSE),
    face=dict(eyes=(1.10, 1.10), jaw=.97, width=1.0, chin=-.002, nose=-.002, gap=.0),
    look=dict(skin="FFDCC4", shade=np.array([.93, .80, .82]), soft_neck=.6, blush="F09A90", rosy=.42, freckles=.0, lips="E08A84", lip=.45, line="A35A50", smile=1.0, crease=.0048,
              iris=("7A3E22", "E2A05A", 1.04), gaze=.06, near=.05, lash=dict(color="3A1D22", wide=.0036, low=.0007, wing=.0046),
              brow=dict(color="B5606A", line=((-.021, .0200, .0010), (-.006, .0240, .0019), (.010, .0246, .0016), (.024, .0196, .0003))),
              white="FBF7F6", hair=dict(dark="A8485F", mid="EE8FA0", light="FFC2C8"), hairline=((0, 42), (40, 38), (62, 20), (78, 6), (100, 2), (125, -26), (180, -42)),
              bare=dict(neck=(.050, .052, .056, .035), arm=.36, gloves=True)))


def smith():
    SMITH["look"]["iris_art"] = Picture("iris")
    SMITH["look"]["hair"]["art"] = hair_tone(Picture("hair"), "8E2F4C", "E56F8A", "F796A8", "FFDCDC")
    make("lisbeth_anime", SMITH, dress_smith, out=OUT / "npc_female_blacksmith_lisbeth_anime.glb")


OUT = root / "docs/shared/models/npcs"
if __name__ == "__main__":
    for name in sys.argv[sys.argv.index("--") + 1:]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        globals()[name]()
