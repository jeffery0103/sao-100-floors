"""Skin, hair and clothes of the townspeople. Everything fits itself to the body it gets. See floor_024_folk_kit.py for `q` and `p`."""
import math

from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

from floor_024_kit import rgb, spline
from floor_024_folk_kit import (BONES, beard_mask, bump, curve, cut, ease, length, mix, normals, rough, shadow, stroke, turn, unit)

CLOTH = ["Hips", "UpperLeg.L", "UpperLeg.R"]


# ---------- places on clothes ----------

def solid(*parts):
    """A lookup of finished cloth. parts: (points, faces)."""
    points, faces, start = [], [], 0
    for p, f in parts:
        points.append(p)
        faces += (np.asarray(f) + start).tolist()
        start += len(p)
    return BVHTree.FromPolygons(np.concatenate(points).tolist(), faces)


def girth(tree, z, angles, centre=(0, 0), start=.5):
    """Distance from an upright axis to the outside of the cloth. Angle 0 is the front, 90 the left hand."""
    out = []
    for a in angles:
        d = Vector((math.sin(a), -math.cos(a), 0))
        hit = tree.ray_cast(Vector((*centre, z)) + d * start, -d, start)
        out.append(start - hit[3] if hit[0] else np.nan)
    return np.array(out)


def tuck(points, tree, room=.006, reach=.06):
    """Pulls cloth below what is worn over it. Places beyond the edge of the upper garment stay where they are."""
    out = points.copy()
    for i, p in enumerate(points.reshape(-1, 3)):
        at, n, _, d = tree.find_nearest(Vector(p), reach)
        if at and (Vector(p) - at).dot(n) > max(-room, d * .75 - room):
            out.reshape(-1, 3)[i] = np.array(at - n * room)
    return out


def hang(tree, levels, angles, centre, closed):
    """Cloth that hangs straight down from wherever the body is widest above. Rows follow `levels`, from the top."""
    r = np.array([girth(tree, z, angles, centre) for z in levels])
    for row in r:
        good = np.flatnonzero(~np.isnan(row))
        row[:] = np.interp(np.arange(len(row)), good, row[good]) if len(good) else 0
    r = np.maximum.accumulate(r, 0)
    for _ in range(4):
        side = (np.roll(r, 1, 1) + np.roll(r, -1, 1)) / 2 if closed else np.c_[r[:, 1:2], (r[:, 2:] + r[:, :-2]) / 2, r[:, -2:-1]]
        r = np.maximum(r, r * .5 + side * .5)
    return r


def ring(r, z, angles, centre):
    return np.stack([centre[0] + r * np.sin(angles), centre[1] - r * np.cos(angles), np.broadcast_to(z, np.shape(r))], -1)


def moves_with(g, points, weights):
    """Weights for something that lies on cloth, from the cloth's own points and weights."""
    share = 1 / (np.linalg.norm(np.reshape(g, (-1, 1, 3)) - points[None], axis=2) + .01) ** 4
    return share @ weights / share.sum(1, keepdims=True)


def even(w, rows, cols, passes=4, closed=False):
    """Softens weights over a sheet, so that cloth between two legs moves with both."""
    w = w.reshape(rows, cols, -1)
    for _ in range(passes):
        a = np.pad(w, ((1, 1), (0, 0), (0, 0)), "edge")
        b = np.roll(w, 1, 1) + np.roll(w, -1, 1) if closed else np.concatenate([w[:, :1], w[:, :-1]], 1) + np.concatenate([w[:, 1:], w[:, -1:]], 1)
        w = w * .4 + (a[2:] + a[:-2]) * .15 + b * .15
    return (w / w.sum(2, keepdims=True)).reshape(rows * cols, -1)


# ---------- paint for cloth ----------

def cloth(color, folds=None, marks=None, under=.75, grain=.035, depth=.68, seed=1):
    """Two clear tones. folds(s) gives 0 to 1 where the second tone lies, marks: list of (colour, how much of it there is)."""
    base = rgb(color)

    def paint(s):
        out = base * (1 + grain * rough(s.p, 14, seed))[:, None]
        k = under * ease(-.12, -.42, s.n[:, 2])
        if folds:
            k = np.maximum(k, folds(s))
        out = mix(out, shadow(base, depth), np.clip(k, 0, 1))
        for tint, where in marks(s) if marks else ():
            out = mix(out, rgb(tint) if isinstance(tint, str) else tint, np.clip(where, 0, 1))
        return out
    return paint


def lines(x, y, strokes, soft=.0012):
    """Several tapering folds at once."""
    out = np.zeros(len(x))
    for points in strokes:
        out = np.maximum(out, stroke(x, y, curve(points), soft))
    return out


def leather(color, marks=None, grain=.07):
    base = rgb(color)

    def paint(s):
        out = base * (1 + grain * rough(s.p, 26, 5))[:, None]
        out = mix(out, shadow(base, .62), .8 * ease(-.1, -.5, s.n[:, 2]))
        out = mix(out, base * 1.32 + .03, .5 * ease(.35, .8, s.n[:, 2]))
        for tint, where in marks(s) if marks else ():
            out = mix(out, rgb(tint), np.clip(where, 0, 1))
        return out
    return paint


def strands(dark, mid, light, seed=0, halo=None):
    """Hair, drawn once for every strand of a head: long tapering lines, a band of light and a dark root.
    halo: (centre of the head, degrees above it) puts the band of light at one height on the head for all strands, a ring
    round the head, instead of at the same place along every strand, where strands of different lengths step it."""
    dice = np.random.default_rng(seed)
    marks = [(dice.uniform(0, 1), dice.uniform(-.2, .7), dice.uniform(.4, .9), dice.uniform(.010, .028), dice.uniform(-.05, .05))
             for _ in range(46)]

    def paint(s):
        u, v = s.u, s.v
        k = np.zeros(len(u))
        for i, (x, a, long, wide, lean) in enumerate(marks):
            t = np.clip((v - a) / long, 0, 1)
            body = wide * np.sin(np.pi * t) ** .6
            line = np.clip((body - np.abs(u - x - lean * t)) / .012 + .5, 0, 1) * (t > 0) * (t < 1)
            k = np.maximum(k, line * (.95 if i % 3 else .6))
        out = mix(np.broadcast_to(rgb(mid), (len(u), 3)), rgb(dark), k * .75)
        if halo is None:
            shine = np.exp(-((v - .30 - .035 * np.sin(u * 21) - .02 * np.sin(u * 47)) / .055) ** 2)
        else:
            d = s.q - halo[0]
            rise = np.degrees(np.arcsin(np.clip(d[:, 2] / np.maximum(np.linalg.norm(d, axis=1), 1e-6), -1, 1)))
            shine = np.exp(-((rise - halo[1] - 2.5 * np.sin(np.arctan2(d[:, 0], d[:, 1]) * 9)) / 7) ** 2)
        out = mix(out, rgb(light), np.clip(shine * 1.5 - .45, 0, .45) * (1 - .6 * k))
        return mix(out, rgb(dark), .45 * ease(.14, 0, v) + .35 * ease(.8, 1, v))
    return paint


# ---------- head ----------

def skin_tones(look):
    base = rgb(look["skin"])
    return base, base * look.get("shade", np.array([.86, .775, .765]))


def face_paint(f, look, neck=False):
    b, m = f.body, f.body.mark
    base, dark = skin_tones(look)
    eye = b.q[b.eyes[0]]
    top = eye[np.argsort(eye[:, 0])]
    xs = np.linspace(top[0, 0], top[-1, 0], 9)
    high = np.array([eye[np.abs(eye[:, 0] - x) < .004, 2].max() for x in xs])
    crease = curve([(x + (x - m["eye"][0]) * .06, z + look.get("crease", .0042) + .0006 * k, w) for k, (x, z, w) in enumerate(
        zip(xs[1:], high[1:], [.0001, .0003, .0005, .0006, .0006, .0006, .0004, .0001]))][::1], 20)
    mouth, nose, chin = m["mouth"][2], m["nose"], m["chin"]
    age = look.get("age", 0)
    dice = np.random.default_rng(3)
    dots = [(dice.normal(0, .026), m["eye"][2] - .020 + dice.normal(0, .0055), dice.uniform(.0006, .0011)) for _ in range(34)]

    def paint(s):
        x, y, z = np.abs(s.q[:, 0]), s.q[:, 1], s.q[:, 2]
        front = ease(.02, -.02, y)
        out = base * (1 + .012 * rough(s.q, 30, 2))[:, None]
        out = mix(out, rgb(look["blush"]), look.get("rosy", .3) * front * (
            bump(np.c_[x, z], [m["eye"][0] + .008, m["eye"][2] - .027], (.021, .012)) + .35 * bump(np.c_[x, z], [0, nose[2]], (.012, .010))))
        if look.get("freckles"):
            spots = np.maximum.reduce([ease(r * 1.5, r * .6, np.hypot(s.q[:, 0] - a, z - c)) for a, c, r in dots])
            out = mix(out, base * [.80, .62, .52], .65 * look["freckles"] * front * spots)
        shade = np.zeros(len(x))
        # Under the chin, beside the nose and under the lip.
        if neck and look.get("soft_neck"):
            # A smooth band below the jaw by height alone: the normals of the thin neck break the shadow into splinters.
            shade = look["soft_neck"] * ease(chin + .004, chin - .012, z) * ease(chin - .080, chin - .040, z) * ease(-.075, -.035, -x)
        else:
            shade = np.maximum(shade, ease(chin + .010, chin - .004, z + .10 * np.clip(x - .01, 0, 1)) * ease(.2, -.25, s.n[:, 2]))
            shade = np.maximum(shade, ease(chin - .004, chin - .012, z) * ease(-.1, -.55, s.n[:, 1]) * ease(chin - .075, chin - .045, z))
        shade = np.maximum(shade, .75 * front * stroke(s.q[:, 0], z, [(-.0065, nose[2] - .0085, .0012), (.0055, nose[2] - .0085, .0012)], .0012))
        shade = np.maximum(shade, .55 * front * stroke(s.q[:, 0], z, curve([(.0075, nose[2] - .004, .0018), (.0085, nose[2] + .006, .0016),
                                                                           (.0065, nose[2] + .018, .0004)]), .0015))
        shade = np.maximum(shade, .5 * front * stroke(x, z, [(0, mouth - .0105, .0014), (.007, mouth - .0098, .0003)], .0015))
        shade = np.maximum(shade, .55 * front * bump(np.c_[x, z], [m["eye"][0] - .002, m["eye"][2] + .0125], (.018, .0042)))
        if age:
            for line in ([(.0125, nose[2] - .002, .0002), (.0195, nose[2] - .012, .0008), (.0235, mouth + .006, .0003)],
                         [(.0665, m["eye"][2] - .001, .0005), (.0735, m["eye"][2] - .004, .0001)],
                         [(.0665, m["eye"][2] + .003, .0005), (.0740, m["eye"][2] + .004, .0001)],
                         [(.012, m["eye"][2] - .013, .0002), (.022, m["eye"][2] - .0185, .0006), (.034, m["eye"][2] - .0195, .0002)]):
                shade = np.maximum(shade, age * front * stroke(x, z, curve(line), .0009 + .0007 * look.get("wrinkles", 0)))
        if look.get("wrinkles"):
            # Old faces: lines across the brow, a deeper fold from nose to mouth and the sag at the corners of the mouth.
            k = look["wrinkles"]
            brow = m["eye"][2] + .036
            for dz, wide in ((0, .026), (.0065, .030), (.013, .024)):
                shade = np.maximum(shade, .55 * k * front * stroke(s.q[:, 0], z, curve([(-wide, brow + dz - .001, .0002), (0, brow + dz + .0012, .0006), (wide, brow + dz - .001, .0002)]), .0008))
            for line in ([(.0140, nose[2] - .001, .0004), (.0215, nose[2] - .013, .0012), (.0255, mouth - .002, .0008), (.0245, mouth - .012, .0002)],
                         [(.0115, mouth - .002, .0002), (.0150, mouth - .010, .0007), (.0165, chin + .010, .0002)],
                         [(.030, m["eye"][2] - .026, .0002), (.036, m["eye"][2] - .036, .0006), (.040, mouth, .0002)]):
                shade = np.maximum(shade, .8 * k * front * stroke(x, z, curve(line), .0012))
        out = mix(out, dark, shade)
        out = mix(out, rgb(look["line"]), front * stroke(x, z, crease, .0005) * .8)
        lips = bump(np.c_[x, z], [0, mouth - .0038], (.0105, .0026)) + .6 * bump(np.c_[x, z], [0, mouth + .0030], (.0115, .0020))
        out = mix(out, rgb(look["lips"]), look.get("lip", .5) * front * np.clip(lips, 0, 1))
        grow = look.get("beard")
        if grow and not neck:
            # Drawn strand by strand along its edge, dense inside.
            wave_ = .0035 * (np.abs((x * 190 + 3 * z * 60) % 1 - .5) * 2) + .0022 * (np.abs((x * 83 - z * 41) % 1 - .5) * 2)
            edge = np.c_[s.q[:, 0], y, z + wave_]
            k = beard_mask(edge, m, grow, .0016)
            out = mix(out, mix(dark, rgb(grow["color"]), .5), .55 * beard_mask(np.c_[s.q[:, 0], y, z - .004], m, grow, .010))
            hair = rgb(grow["color"])
            run = np.sin(x * 620 + 5 * np.sin(z * 150) + 60 * z) * .5 + np.sin(x * 1130 - 90 * z) * .5
            tone = mix(np.broadcast_to(hair, out.shape), rgb(grow["light"]), .55 * ease(.35, .8, run) * ease(chin - .01, mouth, z))
            tone = mix(tone, hair * .62, .8 * ease(.1, -.35, s.n[:, 2]))
            out = mix(out, tone, np.clip(k * 1.15, 0, 1))
        line = hairline(s.q, b, look)
        return mix(out, dark, .8 * ease(-.016, -.002, line))
    return paint


def hairline(q, b, look):
    """Above 0 inside the hair. look["hairline"]: (degrees to the side, degrees up) from the nose to the nape."""
    d = q - b.heart
    side, up = np.degrees(np.arctan2(np.abs(d[:, 0]), -d[:, 1])), np.degrees(np.arctan2(d[:, 2], np.hypot(d[:, 0], d[:, 1])))
    line = np.array(look["hairline"], float)
    return np.radians(up - np.interp(side, line[:, 0], line[:, 1])) * .09


def skin(f, look):
    """Head, neck, forearms and hands of the base, as far as the clothes leave them free."""
    b = f.body
    data = np.c_[b.q, b.p + look.get("smile", 0) * (b.shapes["Smile"][0] - b.p), b.w, b.shapes["Blink"][0] - b.p]
    cols = 6 + len(BONES)
    v, show = levels(b), look["bare"]

    def part(labels, fields, rect, chart):
        rows, faces = data, b.faces[np.isin(b.labels, labels)]
        for field in fields:
            rows, faces = cut(rows, faces, field(rows[:, :3]))
        q, p = rows[:, :3], rows[:, 3:6]
        f.add(p, faces, chart(q, p)[faces].reshape(-1, 2), rect, rows[:, 6:cols], q, {"Blink": p + rows[:, cols:]})

    def fit(v):
        low, high = v.min(0), v.max(0)
        return (v - low) / (high - low)

    def around(q, p):
        a = np.arctan2(q[:, 0], -(q[:, 1] - b.heart[1]))
        return fit(np.c_[np.sign(a) * np.abs(a / 2.2) ** .8, q[:, 2]])
    free = [lambda q: .008 - hairline(q, b, look), lambda q: np.maximum(.014 - neck_hole(q, v, *show["neck"]), q[:, 2] - v["neck"]),
            lambda q: .105 - np.abs(q[:, 0])]
    part(("face",), free, f.rect(330, 330, face_paint(f, look), .5), around)
    part(("body", "scalp"), free, f.rect(150, 90, face_paint(f, look, True), .45), lambda q, p: around(np.abs(q) * [1, 0, 1] + q * [0, 1, 0], p))
    base, dark = skin_tones(look)

    def ear_paint(s):
        d = (s.q - ear) * [0, 1, 1]
        inner = ease(1.0, .55, length(d / [1, .0115, .019])) * ease(.2, .5, np.abs(s.n[:, 0]))
        return mix(mix(base[None] * np.ones((len(s.u), 1)), rgb(look["blush"]), .25), dark, .85 * inner)
    ears = b.q[b.points_of("ear")]
    ear = np.array([0, np.median(ears[:, 1]) - .002, np.median(ears[:, 2]) + .003])
    part(("ear",), [], f.rect(52, 64, ear_paint, .5), lambda q, p: fit(q[:, 1:]))

    tips = b.joints[[i for i, n in enumerate(b.names) if n.startswith("left") and n.endswith("Distal")]]

    def hand_paint(s):
        q = np.c_[np.abs(s.q[:, 0]), s.q[:, 1:]]
        out = base * (1 + .015 * rough(s.q, 30, 2))[:, None]
        out = mix(out, dark, .55 * ease(.35, .0, np.abs(s.n @ [0, 0, 1])) * ease(tips[:, 0].min() - .10, tips[:, 0].min() - .06, q[:, 0]))
        knuckles = sum(bump(q[:, :2], t[:2] + o, (.007, .006)) for t in tips[:-1] for o in ([-.052, 0], [-.020, 0]))
        out = mix(out, rgb(look["blush"]), np.clip(.22 * knuckles, 0, 1))
        nails = sum(ease(.0062, .0048, length((q[:, :2] - t[:2] - [.015, 0]) * [.8, 1.25])) for t in tips[:-1])
        return mix(out, mix(base, np.ones(3), .35), .6 * np.clip(nails, 0, 1))
    part(("body",) if show.get("gloves") else ("body", "hand"), [lambda q: np.abs(q[:, 0]) - show["arm"]], f.rect(230, 92, hand_paint, .0),
         lambda q, p: fit(np.c_[np.abs(q[:, 0]), q[:, 1]]))


def eyes(f, look):
    """Painted eye sheets, with lashes, brows and the line of the mouth as thin solid strips."""
    b, m = f.body, f.body.mark
    skin_, dark = skin_tones(look)
    for side, loop in zip((1, -1), b.eyes):
        mine = b.eye_q[:, 0] * side > 0
        faces = b.eye_faces[mine[b.eye_faces].all(1)]
        box = b.eye_q[mine]
        low, size = box.min(0), np.ptp(box, axis=0)
        middle, half = (low + size / 2)[[0, 2]], size[[0, 2]] / 2
        look_at = middle + [-side * half[0] * look.get("near", .04), half[1] * look.get("gaze", .10)]
        radius = half[1] * look["iris"][2]

        def paint(s, side=side, look_at=look_at, radius=radius, half=half, middle=middle):
            x, z = (s.q[:, 0] - look_at[0]) / radius, (s.q[:, 2] - look_at[1]) / radius
            r, soft = np.hypot(x * 1.08, z), .05
            out = np.broadcast_to(rgb(look.get("white", "F4EFEA")), (len(x), 3))
            disc = lambda size, cx=0, cz=0, sx=1: np.clip((size - np.hypot((x - cx) * sx, z - cz)) / soft + .5, 0, 1)  # noqa: E731
            k = np.clip((1 - r) / soft + .5, 0, 1)
            deep, light = rgb(look["iris"][0]), rgb(look["iris"][1])
            inside = mix(np.broadcast_to(deep, out.shape), light, np.clip(.48 - .62 * z, 0, 1) * ease(.95, .6, r))
            inside = mix(inside, light * 1.12 + .05, .8 * np.exp(-((np.hypot(x, z + .20) - .55) / .13) ** 2) * ease(-.05, -.45, z))
            inside = mix(inside, deep * .42, ease(.80, .94, r))
            if look.get("iris_art"):
                # A painted iris; its own pupil stays.
                inside = look["iris_art"](.5 + .47 * x * 1.08, .5 + .47 * z)
            out = mix(out, inside, k)
            if not look.get("iris_art"):
                out = mix(out, deep * .22, disc(.42, 0, .02))
            # The upper lid throws a clear shadow.
            lid = ((s.q[:, 2] - middle[1]) / half[1]) - (.62 - .42 * ((s.q[:, 0] - middle[0]) / half[0]) ** 2)
            out = mix(out, out * [.62, .58, .70], .85 * ease(-.10, .10, lid))
            out = mix(out, np.ones(3), disc(.23, -.34, .42))
            return mix(out, np.ones(3), .75 * disc(.11, .36, -.42))
        uv = ((b.eye_q - low) / size)[:, [0, 2]]
        used, small = np.unique(faces, return_inverse=True)
        f.add(b.eye_p[used], small.reshape(-1, 3), uv[faces].reshape(-1, 2), f.rect(116, 72, paint, 0), "Head", b.eye_q[used],
              {"Blink": b.shapes["Blink"][1][used]}, n=np.tile([0, -1.0, .15], (len(used), 1)))

        at = np.array(loop)
        order = at[np.argsort(b.q[at, 0] * side)]
        inner, outer = order[0], order[-1]
        i, j = np.flatnonzero(at == inner)[0], np.flatnonzero(at == outer)[0]
        ways = [np.r_[at[i:], at[:i]][:(j - i) % len(at) + 1], np.r_[at[j:], at[:j]][:(i - j) % len(at) + 1][::-1]]
        upper, lower = sorted(ways, key=lambda k: -b.q[k, 2].mean())
        lash = look["lash"]
        ink, thin = f.rect(8, 8, lambda s: np.broadcast_to(rgb(lash["color"]), (len(s.u), 3)), 0), \
            f.rect(8, 8, lambda s: np.broadcast_to(mix(rgb(lash["color"]), dark, .45), (len(s.u), 3)), 0)

        def strip(points, start, wide, wing, way):
            p = points[start:]
            s = np.linspace(start / len(points), 1, len(p))[:, None]
            size = wide * (np.interp(s, [0, .25, .75, 1], lash.get("shape", [.35, .75, 1, .8])) if way > 0 else np.sin(np.pi * np.clip(s * .9, 0, 1)))
            p = np.r_[p, p[-1:] + [[side * wing, .0012, wing * .38]]] if wing else p
            size = np.r_[size, [[wide * .12]]] if wing else size
            return np.stack([p + [0, -.0004, 0] - size * [0, 0, .35 * way], p + size * [0, -.45, .45 * way] - [0, .0010, 0],
                             p + size * [0, .10, way] - [0, .0006, 0]])
        for k, start, wide, wing, way, rect in ((upper, 0, lash["wide"], lash["wing"], 1, ink), (lower, 5, lash["low"], 0, -1, thin)):
            f.grid(strip(b.p[k], start, wide, wing, way), rect, "Head", flip=side * way < 0,
                   shapes={"Blink": strip(b.shapes["Blink"][0][k], start, wide, wing, way)})
        # Brow
        brow = look["brow"]
        rows = curve([(m["eye"][0] + x, m["eye"][2] + z, w) for x, z, w in brow["line"]], 11)
        sheet = np.array([[b.front_at(side * x, z + w * t, lift) for x, z, w in rows] for t, lift in ((-1, .0006), (0, .0022), (1, .0006))])
        f.grid(b.on_head(sheet.reshape(-1, 3)).reshape(sheet.shape), f.rect(8, 8, lambda s: np.broadcast_to(rgb(brow["color"]), (len(s.u), 3)), 0),
               "Head", flip=side < 0)
    # Mouth, between the corners of the closed lips and a little beyond
    mouth = b.p[b.mouth] + look.get("smile", 0) * (b.shapes["Smile"][0][b.mouth] - b.p[b.mouth])
    mouth = mouth[np.argsort(mouth[:, 0])]
    xs = np.linspace(mouth[0, 0], mouth[-1, 0], 13)
    line = np.array([mouth[np.abs(mouth[:, 0] - x) < .004].mean(0) for x in xs])
    line[:, 0] = xs
    line = np.r_[line[:1] + [[-.0022, .0012, .0012]], line, line[-1:] + [[.0022, .0012, .0012]]]
    wide = .00085 * np.sin(np.linspace(.12, np.pi - .12, len(line))) ** .5
    up = wide[:, None] * [0, 0, 1]
    f.grid(np.stack([line - [0, .0002, 0] - up, line - [0, .0011, 0], line - [0, .0002, 0] + up]),
           f.rect(8, 8, lambda s: np.broadcast_to(rgb(look["line"]) * .55, (len(s.u), 3)), 0), "Head")


# ---------- hair and hats ----------

def hair_base(f, look, offset=.005, below=99, knot=None):
    """The lowest layer, close to the skull, so that no skin shows between the strands. knot: where the hair is combed to."""
    b, tone = f.body, look["hair"]

    def paint(s):
        d = s.q - b.heart
        side = np.arctan2(d[:, 0], -d[:, 1])
        k = ease(.1, .7, np.sin(side * 34 + 2.2 * np.sin(d[:, 2] * 40)))
        if knot is not None:
            # Every line runs from the brow over the crown into the knot.
            axis = unit(knot - b.heart)
            far = length(np.cross(unit(d), axis))
            turn_ = np.arctan2(d[:, 0], d @ np.cross(axis, [1, 0, 0]))
            k = ease(-.1, .7, .6 * np.sin(turn_ * 31 + 1.5 * np.sin(far * 5)) + .4 * np.sin(turn_ * 57 + 2))
            shine = np.exp(-((d @ axis / length(d) + .05 - .05 * np.sin(turn_ * 22)) / .16) ** 2)
            out = mix(np.broadcast_to(rgb(tone["mid"]), d.shape), rgb(tone["dark"]), .62 * k)
            return mix(out, rgb(tone["light"]), .34 * shine * (1 - .6 * k))
        return mix(np.broadcast_to(rgb(tone["mid"]), d.shape), rgb(tone["dark"]), .55 + .4 * k)
    f.shell(("scalp", "face"), [lambda q: hairline(q, b, look), lambda q: math.sin(math.radians(min(below, 90))) * .12 + (below > 90) - (q[:, 2] - b.heart[2])], lambda q: np.interp(hairline(q, b, look), [0, .012], [.0015, offset]),
            f.rect(*((96, 96) if knot is None else (150, 150)), paint, .8 if knot is None else .5), smooth=0, rim=0)


def hair_rect(f, tone):
    halo = (f.body.heart, tone["halo"]) if "halo" in tone else None
    if "art" in tone:
        return f.rect(200, 300, tone["art"], .5)
    return f.rect(120, 220, strands(tone["dark"], tone["mid"], tone["light"], halo=halo), .55)


def short_hair(f, look):
    """What shows of a man's hair under a cap: temples, sides and nape, and a tuft over the brow."""
    hair_base(f, look, below=42)
    b, rect = f.body, hair_rect(f, look["hair"])
    for s in (1, -1):
        for i in range(9):
            side = 64 + i * 13.5
            drop = np.interp(side, [64, 84, 112, 180], [6, 2, -14, -30])
            path = [b.skull_at(s * (side - 6), drop + 30, .001), b.skull_at(s * side, drop + 18, .007), b.skull_at(s * (side + 3), drop + 4, .010),
                    b.skull_at(s * (side + 7), drop - 9 - 3 * (i % 2), .0035)]
            f.lock(path, .0130, .0065, rect, ((i % 3) / 3, (i % 3 + 1) / 3, 0, 1), rows=7)
    for i, (side, long) in enumerate(look.get("tuft", ())):
        path = [b.skull_at(side - 8, 42, .002), b.skull_at(side - 3, 34, .009), b.skull_at(side + 4, 37 - long * .6, .013), b.skull_at(side + 13, 37 - long, .006)]
        f.lock(path, .0105, .0055, rect, ((i % 3) / 3, (i % 3 + 1) / 3, 0, 1), rows=7)


def moustache(f, look, size=1.0):
    b, m, grow = f.body, f.body.mark, look["beard"]
    rect = f.rect(40, 60, strands(grow["color"], grow["color"], grow["light"], 3), 0)
    for s in (1, -1):
        for x0, z0, x1, z1, wide in ((.002 - .003 * (size > 1), .0112, .0235, .0068, .0036), (.002, .0090, .0170, .0072, .0024)):
            path = [b.front_at(s * (x0 + (x1 - x0) * t * (.6 + .4 * size)), m["mouth"][2] + z0 + (z1 - z0) * t ** 1.6, .0012 + .0022 * math.sin(math.pi * t)) for t in (0, .33, .66, 1)]
            f.lock(path, wide * size, .0032 * size, rect, (0, 1, 0, 1), rows=7, root=.5 if size == 1 else .9)


def flat_cap(f, color="857259", band="5E4F3E"):
    """A soft cap with a short stiff peak. Its crown leans forward over the peak."""
    b, cols = f.body, 30
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    tilt = turn(8)
    c = b.heart + [0, .004, .061]
    flat = np.array([b.skull_at(math.degrees(t) if t <= np.pi else math.degrees(t) - 360, 30 - 12 * (1 - math.cos(t)) / 2) for t in a]) - c
    r0 = np.hypot(flat[:, 0], flat[:, 1]) + .007
    r0 = r0 * .6 + (np.roll(r0, 1) + np.roll(r0, -1)) * .2
    keys = np.array([(.0, -.024, 1.045), (.10, .002, 1.02), (.22, .014, 1.12), (.38, .032, 1.20), (.54, .050, 1.14), (.72, .067, .90), (.88, .077, .52), (1, .080, .05)])
    rows = spline(np.c_[keys], 13)
    g = np.zeros((len(rows), cols, 3))
    crease = np.cos(a * 4 + .6) * .5 + np.cos(a * 7 + 2) * .5
    for i, (z, k) in enumerate(rows):
        t = i / (len(rows) - 1)
        r = (r0 * (1 - t) + r0.mean() * t) * k * (1 + .022 * crease * math.sin(math.pi * t))
        g[i] = np.c_[r * np.sin(a), -r * np.cos(a) * 1.03, np.full(cols, z)]
        g[i, :, 1] -= .016 * math.sin(math.pi * min(1, t * 1.1)) ** 2
        g[i, :, 2] += .012 * t * (1 - t) * 4 * (np.cos(a) * -.55 - .2) + .004 * crease * math.sin(math.pi * t)
    tweed = rgb(color)

    def paint(s):
        side = np.arctan2(s.q[:, 0] - c[0], -(s.q[:, 1] - c[1]))
        out = tweed * (1 + .05 * rough(s.q, 60, 3) + .05 * np.sin(s.q[:, 0] * 1500) * np.sin((s.q[:, 1] + s.q[:, 2]) * 1500))[:, None]
        seam = np.abs((side / (np.pi / 4) + .5) % 1 - .5) * (np.pi / 4) * length(s.q[:, :2] - c[:2])
        out = mix(out, shadow(tweed, .55), ease(.0022, .0008, seam) * ease(.18, .3, s.v))
        out = mix(out, shadow(tweed, .62), .9 * ease(.0, -.35, s.n[:, 2]))
        return mix(out, rgb(band), ease(.135, .115, s.v))
    f.grid(b.on_head((g @ tilt.T + c).reshape(-1, 3)).reshape(g.shape), f.rect(250, 120, paint), "Head", closed=True, q=g @ tilt.T + c, caps=True)
    cols2 = 13
    s = np.linspace(-1, 1, cols2)
    side = np.radians(58) * s
    near = np.interp(side, np.r_[a[cols // 2:] - 2 * np.pi, a[:cols // 2]], np.r_[r0[cols // 2:], r0[:cols // 2]])
    reach = .046 * np.clip(1 - s * s, 0, 1) ** .62
    peak = np.array([[(r * (1 + .12 * k) * math.sin(t), -r * math.cos(t) * 1.03 - d * k, -.010 - .012 * k - .010 * k * k) for t, r, d in zip(side, near, reach)]
                     for k in (0, .5, 1)])
    under = peak[::-1] - [0, 0, .0035]
    both = np.concatenate([peak, under])
    both = both @ tilt.T + c
    f.grid(b.on_head(both.reshape(-1, 3)).reshape(both.shape), f.rect(150, 50, cloth(band, lambda s: ease(.45, .55, s.v) * .9, lambda s: [(shadow(tweed, .4), .8 * np.exp(-((s.v - .34) / .02) ** 2))])), "Head", q=both, flip=False)


def bun_hair(f, look, part=-6, bun=True):
    """Hair parted above one brow, swept over the ears into a low loose bun, with free strands beside the face.
    bun: not wanted when a cap hides it."""
    b = f.body
    knot = b.skull_at(180, -24, .006)
    hair_base(f, look, .012, knot=knot)
    rect, n = hair_rect(f, look["hair"]), 0

    def lock(path, wide, thick, **kw):
        nonlocal n
        n += 1
        f.lock(path, wide, thick, rect, ((n % 3) / 3, (n % 3 + 1) / 3, 0, 1), **kw)

    def ridge(angle, side):
        """Along the parting, from the brow over the crown to the back."""
        return b.skull_at(part * (1 - angle / 130), angle, .004) + [side * .004, 0, 0] if angle < 90 else b.skull_at(180 - side * 4, 180 - angle, .004)
    for s in (1, -1):
        for i in range(11):
            t = i / 10
            side, level = np.interp(t, [0, .5, 1], [50, 96, 160]), np.interp(t, [0, .5, 1], [30, 44, 34])
            over, high = np.interp(t, [0, .5, 1], [88, 125, 165]), np.interp(t, [0, .5, 1], [12, 16, 14])
            back, low = np.interp(t, [0, 1], [128, 174]), np.interp(t, [0, 1], [-10, -8])
            end = knot + [s * .020 * (1 - t), -.010, .020 * (t - .4)]
            f_ = [ridge(np.interp(t, [0, 1], [54, 128]), -s), b.skull_at(s * np.interp(t, [0, .5, 1], [28, 60, 168]), np.interp(t, [0, .5, 1], [42, 69, 47]), .004), b.skull_at(s * side, level, .0125),
                  b.skull_at(s * over, high, .014), b.skull_at(s * back, low, .012), end]
            lock(f_, .0200, .0090, rows=9, root=.22, tip=.45)
    # Fringe, swept to both sides of the parting
    for s, rows in ((1, ((2, 26, 34, 48, 12, 60, -8), (0, 19, 30, 37, 14, 49, 0), (-2, 12, 28, 24, 15, 33, 6))),
                    (-1, ((2, 22, 36, 44, 14, 57, -6), (0, 14, 32, 31, 15, 42, 2)))):
        for k, (lean, a1, u1, a2, u2, a3, u3) in enumerate(rows):
            lock([ridge(56 - 3 * k, -s), b.skull_at(part + s * a1, u1 + 8, .019), b.skull_at(part * .5 + s * a2, u2 + 6, .018), b.skull_at(s * a3, u3, .008)],
                 .0135 - .001 * k, .0065, rows=8, root=.3)
    # Free strands before the ears
    for s, long, wide in ((1, .100, .0095), (1, .070, .0060), (-1, .108, .0090), (-1, .062, .0060)):
        c, d = b.skull_at(s * 56, 26, .017), b.skull_at(s * (70 - 4 * (long < .08)), 4, .014)
        lock([ridge(58, -s), b.skull_at(part * .5 + s * 34, 40, .017), c, d, d + [s * .003, -.004, -long * .55], d + [-s * .006, -.008, -long]], wide, .0052, rows=10, root=.6)
    if not bun:
        return
    # The bun: strands that wind round one another
    a, h = np.linspace(0, 2 * np.pi, 16, endpoint=False), np.linspace(-1.1, 1.45, 5)
    core = np.array([np.c_[.054 * math.cos(k) * np.cos(a), np.full(16, .012 + .032 * math.sin(k)), .055 * math.cos(k) * np.sin(a) - .004] for k in h]) + knot
    f.grid(b.on_head(core.reshape(-1, 3)).reshape(core.shape), rect, "Head", closed=True, span=(0, 1, .55, .95), caps=True, flip=True)
    for i in range(7):
        a0 = i * 2 * np.pi / 7
        path = []
        for k in np.linspace(0, 1, 6):
            t, r = a0 + 2.3 * k, .041 * math.sin(math.pi * (.16 + .62 * k)) + .004
            path.append(knot + [r * math.cos(t), .010 + .036 * k ** .9, r * math.sin(t) * .95 - .003])
        lock(path, .0145, .0095, rows=8, root=.5, tip=.2)
    ribbon = look.get("ribbon")
    if ribbon:
        g = np.array([[knot + [.033 * math.cos(t), .006 + z, .031 * math.sin(t) - .003] for t in np.linspace(0, 2 * np.pi, 14, endpoint=False)] for z in (-.005, 0, .005)])
        f.grid(b.on_head(g.reshape(-1, 3)).reshape(g.shape), f.rect(40, 8, cloth(ribbon)), "Head", closed=True, flip=True)


# ---------- clothes for the upper body ----------

def levels(b):
    """Heights and widths of the base body that garments hold on to, in the base pose."""
    at = {n: b.joints[b.names.index(n)] for n in ("hips", "spine", "upperChest", "neck", "leftUpperArm", "leftLowerArm", "leftHand", "leftUpperLeg", "leftLowerLeg")}
    return dict(neck=at["neck"][2], arm=at["leftUpperArm"][0], shoulder=at["leftUpperArm"][2], chest=at["upperChest"][2],
                waist=at["upperChest"][2] - .20, hips=at["hips"][2], knee=at["leftLowerLeg"][2], elbow=at["leftLowerArm"][0], hand=at["leftHand"][0])


def round_the_body(q):
    """Places on the torso as if the cloth lay flat: metres from the middle of the front or of the back, and the height."""
    front = q[:, 1] < .01
    return np.arctan2(q[:, 0], np.abs(q[:, 1] - .01) + .02) * .115, q[:, 2], front


def neck_hole(q, v, deep, wide, r, back=.06):
    """Below 0 inside an opening: a V of `deep` metres in front, round with radius r and `back` metres low behind."""
    front = np.maximum(np.abs(q[:, 0]) - wide * np.clip((q[:, 2] - v["neck"] + .02 + deep) / deep, -1, 1.2), q[:, 1] - .012)
    return np.minimum(front, np.maximum(np.hypot(q[:, 0], (q[:, 1] - .012) * .95) - r, v["neck"] - back - q[:, 2]))


def shirt(f, color, neck, low=.17, collar=True, room=.009):
    """The part of a shirt that shows in the neck of what is worn over it, and its collar. room: how far it stands off the skin."""
    b, v, (deep, _, r, _) = f.body, levels(f.body), neck

    def keep(q):
        x = np.abs(q[:, 0])
        return np.maximum(r + .032 - np.hypot(x, q[:, 1] - .012), np.minimum(.03 - q[:, 1], .085 - x))
    tone = rgb(color)
    p, q, faces, loops = f.shell(("body",), [lambda q: neck_hole(q, v, *neck), keep, lambda q: q[:, 2] - v["neck"] + low, lambda q: v["neck"] + .02 - q[:, 2]], room,
            f.rect(150, 120, cloth(color, lambda s: lines(s.q[:, 0], s.q[:, 2], [
                [(x * .055, v["neck"] - .05, .0005), (x * .040, v["neck"] - .10, .0035), (x * .018, v["neck"] - .16, .0008)] for x in (1, -1, .55, -.45)]) * .8,
                lambda s: [(shadow(tone, .7), stroke(s.q[:, 0], s.q[:, 2], [(.0, v["neck"] - deep, .0007), (.0, v["neck"] - low, .0007)], .0006))])), smooth=3, rim=.006 if collar else 0)
    if not collar:
        loop = max(loops, key=lambda i: (np.abs(neck_hole(q[i], v, *neck)) < .003).mean())
        hem_band(f, p[loop], normals(p, faces)[loop], color)
        return p, faces
    # A standing band that folds over into two points
    a = np.linspace(-1, 1, 23)
    side = np.pi + np.radians(162) * a
    throat = BVHTree.FromPolygons(b.q.tolist(), b.faces[b.labels == "body"].tolist())
    neck = np.nanmin([girth(throat, v["neck"] + h, side, (0, .012), .2) for h in (.01, .02, .03)], 0)
    front, g = (np.cos(side) + 1) / 2, []
    for i, (out, up) in enumerate(((.005, -.020), (.004, .008), (.007, .021), (.013, .021), (.023, .006), (.032, -.014))):
        point = np.clip((np.abs(a) - .55) / .45, 0, 1) ** 2 * max(0, i - 2) / 3
        r_ = neck * .97 + out + .012 * point
        # The band sits lower in front, as a neck leans forward.
        g.append(np.c_[r_ * np.sin(side) + np.sign(a) * -.010 * point, .012 - r_ * np.cos(side), v["neck"] + up - .020 * front - .026 * point])
    g = np.array(g)
    p, w = b.follow(g)
    f.grid(p.reshape(g.shape), f.rect(220, 60, cloth(color, None, lambda s: [(shadow(tone, .72), .8 * np.exp(-((s.v - .95) / .012) ** 2)), (shadow(tone, .6), ease(.3, .1, s.v))])),
           w, q=g, flip=True)


def hem_band(f, line, n, color, wide=.011, high=.005, count=36):
    """A flat band sewn along a closed edge. It hides the steps of the cut."""
    way = np.r_[0, np.cumsum(length(np.diff(np.r_[line, line[:1]], axis=0)))]
    at = np.linspace(0, way[-1], count, endpoint=False)
    line, n = (np.stack([np.interp(at, way, np.r_[m, m[:1]][:, k]) for k in range(3)], 1) for m in (line, n))
    for _ in range(5):
        line, n = (m * .5 + (np.roll(m, 1, 0) + np.roll(m, -1, 0)) * .25 for m in (line, n))
    n = unit(n)
    away = unit(np.cross(unit(np.roll(line, -1, 0) - np.roll(line, 1, 0)), n))
    if ((line - line.mean(0)) * away).sum() < 0:
        away = -away
    g = np.array([line + away * a + n * b for a, b in ((-.004, -.010), (-.002, high * .8), (wide, high), (wide + .002, -.004))])
    inward = np.einsum("ij,ij->", np.cross(g[1] - np.roll(g[1], 1, 0), g[2] - g[1]), n) < 0
    f.grid(g, f.rect(200, 14, cloth(color, None, lambda s: [(shadow(rgb(color), .7), .8 * np.exp(-((s.v - .60) / .03) ** 2))]), .3), closed=True, flip=bool(inward))


def waistcoat(f, color, deep=.17, hem=.150, button="B08A4A", count=4, sign=None, bound=None, room=1.0):
    """Fitted, buttoned in front, with a V at the neck and open armholes. sign: other paint for a front without buttons.
    bound: colour of a band that is sewn round the armholes. room: how far it stands off the body."""
    b, v = f.body, levels(f.body)

    def armhole(q):
        x = np.abs(q[:, 0])
        return np.interp(q[:, 2], [v["shoulder"] - .12, v["shoulder"] - .085, v["shoulder"] - .04, v["shoulder"] + .03], [.30, v["arm"] + .035, v["arm"] + .002, v["arm"] - .006]) - x

    def lower(q):
        x = np.abs(q[:, 0])
        return q[:, 2] - (v["waist"] - hem) + .030 * np.exp(-((x - .022) / .028) ** 2) * (q[:, 1] < 0)

    def folds(s):
        x, z, front = round_the_body(s.q)
        w = v["waist"]
        pulls = [[(k * .012, w + .055 * i, .0004), (k * .060, w + .055 * i + .010, .0030), (k * .115, w + .055 * i + .030, .0004)] for i in (0, 1) for k in (1, -1)]
        arm = [[(k * (v["arm"] - .01), v["shoulder"] - .10, .0045), (k * .105, v["shoulder"] - .125, .0040), (k * .065, v["shoulder"] - .14, .0005)] for k in (1, -1)]
        back = [[(k * .10, w + .02, .0005), (k * .05, w + .005, .0045), (0, w + .012, .0008)] for k in (1, -1)] + \
               [[(k * .115, w + .07, .0005), (k * .07, w + .045, .0040), (k * .02, w + .05, .0005)] for k in (1, -1)]
        return np.where(front, lines(x, z, pulls + arm), lines(x, z, back)) * .9

    def marks(s):
        x, z, front = s.q[:, 0], s.q[:, 2], s.q[:, 1] < .01
        tone = rgb(color)
        light, dark = tone * 1.45 + .03, shadow(tone, .45)
        hole = neck_hole(s.q, v, deep, .062, .071)
        edge = np.minimum(np.minimum(armhole(s.q), lower(s.q)), hole)
        open_ = front * stroke(x, z, [(.010, v["neck"] - deep - .025, .0009), (.010, v["waist"] - hem - .05, .0009)], .0007)
        pocket = front * (stroke(np.abs(x), z, [(.052, v["waist"] + .012, .0045), (.098, v["waist"] + .020, .0045)], .0007) -
                          stroke(np.abs(x), z, [(.053, v["waist"] + .012, .0034), (.097, v["waist"] + .020, .0034)], .0007))
        lapel = front * stroke(np.abs(x), z, curve([(.026, v["neck"] - deep + .035, .0007), (.076, v["neck"] - .075, .0007), (.073, v["neck"] - .02, .0007)]), .0007)
        strap = ~front * stroke(x, z, [(-.085, v["waist"] + .012, .009), (.085, v["waist"] + .012, .009)], .0008)
        rim = ~front * np.clip(stroke(x, z, [(-.086, v["waist"] + .012, .0105), (.086, v["waist"] + .012, .0105)], .0008) - strap, 0, 1)
        buckle = ~front * np.clip(stroke(x, z, [(-.009, v["waist"] + .012, .012), (.009, v["waist"] + .012, .012)], .0008)
                                  - stroke(x, z, [(-.008, v["waist"] + .012, .007), (.008, v["waist"] + .012, .007)], .0008), 0, 1)
        spine = ~front * stroke(x, z, [(0, v["waist"] - .2, .0007), (0, v["neck"], .0007)], .0007) * (1 - strap)
        return [(light, .55 * np.exp(-((edge - .0060) / .0012) ** 2)), *(sign(s) if sign else ((dark, open_), (dark, pocket), (dark, lapel * .9))), (dark, spine * .8),
                (tone * 1.12, strap), (dark, rim), (button, buckle)]
    p, q, faces, loops = f.shell(("body",), [armhole, lower, lambda q: neck_hole(q, v, deep, .062, .071)], lambda q: room * .016 + room * .010 * ease(v["arm"] - .07, v["arm"], np.abs(q[:, 0])) * ease(v["shoulder"] - .12, v["shoulder"] - .05, q[:, 2]),
                             f.rect(330, 250, cloth(color, folds, marks)), smooth=8, rim=.009)
    tree = BVHTree.FromPolygons(p.tolist(), faces.tolist())
    n = normals(p, faces)
    for loop in loops if bound else ():
        if np.abs(q[loop, 0]).min() > .08:
            hem_band(f, p[loop], n[loop], bound, .012, .007, 26)
    if not count:
        return p, faces
    brass = f.rect(14, 14, lambda s: mix(mix(np.broadcast_to(rgb(button), (len(s.u), 3)), rgb(button) * .45, ease(.1, -.6, s.n[:, 2])), np.array([1, .93, .74]), ease(.55, .8, s.n[:, 2])), 0)
    top = b.follow([[0, -.1, v["neck"] - deep - .030]])[0][0, 2]
    end = b.follow([[0, -.1, v["waist"] - .030]])[0][0, 2]
    for z in np.linspace(top, end, count):
        hit = tree.ray_cast(Vector((.004, -1, z)), Vector((0, 1, 0)))[0]
        stud(f, np.array(hit), .0085, brass)
    return p, faces


def stud(f, at, r, rect, w=None):
    """A small round button on the front."""
    a = np.linspace(0, 2 * np.pi, 8, endpoint=False)
    g = np.array([[(k * r * math.cos(t), y, k * r * math.sin(t)) for t in a] for k, y in ((1, .002), (.95, -.003), (.45, -.0055))]) + at
    f.grid(g, rect, w, closed=True, caps=True)


ARM = ("Shoulder", "UpperArm", "LowerArm", "Hand")


def sleeve(f, side, end, room, rect, over=None, start=.45, rows=16, cols=14, weave=.003):
    """A sleeve from under the shoulder seam to `end` (2 the elbow, 3 the wrist). room: around the arm, along the way."""
    _, centre, d, flesh = f.body.limb([side + j for j in ARM], start, end, rows)
    t = np.linspace(0, 1, rows)
    r = (np.minimum(flesh, flesh[rows // 2] * 1.10) + np.interp(t, *room)) * np.interp(t, [0, .08, .17], [.5, .86, 1])
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    out, g = np.array([1.0 if side == "left" else -1.0, 0, 0]), np.zeros((rows, cols, 3))
    for i in range(rows):
        u = unit(out - d[i] * (out @ d[i]))
        front = np.cross(d[i], u) * out[0]
        wide = r[i] + weave * t[i] * (np.cos(3 * a + 7 * t[i]) + np.cos(5 * a - 4 * t[i]))
        g[i] = centre[i] + wide[:, None] * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * front)
    if over:
        for _ in range(3):
            g = tuck(g, over)
            g[1:-1] = g[1:-1] * .6 + (g[:-2] + g[2:] + np.roll(g, 1, 1)[1:-1] + np.roll(g, -1, 1)[1:-1]) * .1
    # Each ring moves with the arm at its middle. Weighted by the nearest skin, the inside of a loose sleeve took the ribs
    # and stayed behind when the elbow bent or the arm rose, pulling the cloth into a web under the arm.
    tag = ".L" if side == "left" else ".R"
    ring_w = f.body.weights_near(centre, count=12, only=["UpperArm" + tag, "LowerArm" + tag, "Hand" + tag, "Chest"])
    f.grid(g, rect, np.repeat(ring_w, cols, 0), closed=True, flip=side == "right")


def sleeve_paint(color, long=.40, round_=.42, gathers=.14):
    """Folds that run from the shoulder to the inside of the elbow, and gathers above the cuff. u: 0 outside, .25 front."""
    drawn = [[(.31, .12, .0005), (.22, .30, .0060), (.04, .46, .0005)], [(.43, .24, .0005), (.34, .46, .0075), (.16, .64, .0005)],
             [(.55, .42, .0005), (.42, .64, .0070), (.26, .78, .0005)], [(.69, .15, .0005), (.80, .36, .0065), (.97, .50, .0005)],
             [(.60, .36, .0005), (.74, .58, .0075), (.92, .72, .0005)]]
    drawn += [[(x, 1 - gathers * k, .0004), (x + .01, 1 - gathers * k * .4, .0030), (x + .006, 1.02, .0042)]
              for x, k in zip(np.linspace(.03, .95, 9), (1, .7, 1.2, .8, 1.1, .6, 1, .75, 1.15))]
    drawn = [[(x * round_, y * long, w) for x, y, w in line] for line in drawn]
    return cloth(color, lambda s: .9 * np.maximum.reduce([lines((s.u + k) * round_, s.v * long, drawn, .0014) for k in (-1, 0, 1)]))


def rolled_sleeves(f, color, over, end=2.20, full=1.0):
    """Wide shirt sleeves, rolled up in two turns above the elbow or just below it. full: how far the end stands off the arm."""
    rect = f.rect(170, 160, sleeve_paint(color))
    roll = f.rect(150, 44, cloth(color, lambda s: np.maximum(.8 * ease(.06, 0, np.abs(s.v - .52)), .7 * ease(.35, .7, np.sin(s.u * 44 + 3 * np.sin(s.v * 9))) * ease(.2, .5, np.abs(s.v - .5)))))
    for side in ("left", "right"):
        sleeve(f, side, end, ([0, .25, .6, .85, 1], [.010, .014, .018, .024 * full, .016 * full]), rect, over, rows=18 if full == 1 else 12)
        _, centre, d, flesh = f.body.limb([side + j for j in ARM], end - .13, end + .10, 7)
        a, rows, middles = np.linspace(0, 2 * np.pi, 16, endpoint=False), [], []
        for t, out in zip((0, .06, .25, .46, .52, .62, .85, 1, .97), (.014, .026, .031, .027, .022, .028, .027, .017, .004)):
            i = t * 6
            c = np.array([np.interp(i, range(7), centre[:, k]) for k in range(3)])
            q = unit(np.array([np.interp(i, range(7), d[:, k]) for k in range(3)]))
            u = unit(np.array([1.0, 0, 0]) - q * q[0])
            r = np.interp(i, range(7), flesh) + out * full + .0016 * np.cos(a * 5 + 9 * t)
            rows.append(c + r[:, None] * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * np.cross(q, u)))
            middles.append(c)
        # The roll moves with the arm inside it, not with the ribs it hangs beside.
        tag = ".L" if side == "left" else ".R"
        w = f.body.weights_near(np.array(middles), count=12, only=["UpperArm" + tag, "LowerArm" + tag, "Hand" + tag])
        f.grid(np.array(rows), roll, np.repeat(w, len(a), 0), closed=True)


# ---------- clothes for the lower body ----------

def trousers(f, color, low, top=None):
    """From the waist into the boots, wide at the knee and gathered above the boot. top: where they may end below a long coat."""
    v = levels(f.body)

    def room(q):
        z = q[:, 2]
        out = np.interp(z, [low, low + .06, low + .095, low + .15, v["knee"], v["knee"] + .12, v["hips"]], [.002, .003, .020, .018, .013, .018, .009])
        return out + .003 * rough(q, 22, 4)

    def folds(s):
        x, z = np.abs(s.q[:, 0]) - .06, s.q[:, 2]
        around = np.arctan2(x, -(s.q[:, 1])) * .07
        knee = v["knee"]
        set_ = [[(-.04, knee + .045, .0005), (.02, knee + .020, .0060), (.075, knee + .030, .0005)], [(-.07, knee - .03, .0005), (-.02, knee - .048, .006), (.05, knee - .025, .0005)],
                [(-.06, low + .150, .0005), (.01, low + .120, .007), (.08, low + .140, .0005)], [(.15, knee + .055, .0005), (.19, knee + .025, .006), (.215, knee + .035, .001)],
                [(.13, low + .135, .0005), (.18, low + .115, .007), (.215, low + .13, .001)], [(.20, v["hips"] - .055, .001), (.16, v["hips"] - .095, .006), (.10, v["hips"] - .10, .0005)]]
        return .9 * lines(around, z, set_, .0015)
    tone = rgb(color)
    p, _, faces, _ = f.shell(("body",), [lambda q: q[:, 2] - low, lambda q: (top or v["waist"] - .085) - q[:, 2], lambda q: .22 - np.abs(q[:, 0])], room,
                             f.rect(280, 280, cloth(color, folds, lambda s: [(shadow(tone, .6), .7 * ease(.0012, .0005, np.abs(s.q[:, 1] - .004)) * (np.abs(s.q[:, 0]) > .10))])),
                             smooth=5, rim=0)
    return p, faces


def boots(f, color, height, sole="2E2420", toe=1.0, wide=1.0, short=False):
    """Round-toed leather boots. Both share one half of the picture. short: for a top below the calf."""
    b, cols = f.body, 18
    rect = f.rect(170, 190, leather(color, lambda s: [(shadow_hex(color, .5), .8 * lines((s.u - .5) * .3, s.v, [
        [(-.06, .40, .002), (0, .375, .010), (.06, .40, .002)], [(-.05, .46, .001), (0, .44, .009), (.05, .455, .001)], [(-.14, .52, .001), (-.07, .50, .010), (0, .53, .001)],
        [(.02, .62, .001), (.08, .60, .010), (.14, .63, .001)]], .004)),
        (shadow_hex(color, .4), np.exp(-((s.v - .965) / .006) ** 2))]))
    heel = f.rect(120, 16, leather(sole))
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    for tag, s in (("L", 1), ("R", -1)):
        foot = b.bone_at["Foot." + tag]
        turned, mine = turn(0, 0, s * 9), b.p[b.w[:, BONES.index("LowerLeg." + tag)] > .5]
        keys = [(.012, .046, .165, .058), (.030, .050, .172, .061), (.050, .049, .160, .060), (.068, .045, .128, .058), (.086, .041, .092, .056),
                (.108, .039, .066, .055), (.14, .041, .054, .055), (.20, .052, .052, .062), (.28, .055, .054, .068), (height, .058, .060, .066), (height + .012, .059, .061, .067), (height + .010, .051, .053, .058)]
        if short:
            keys = [k for k in keys[:-3] if k[0] < height - .015] + keys[-3:]
        g = []
        for z, half, front, back in keys:
            c, sn = np.cos(a), np.sin(a)
            y = np.where(c > 0, -c * front * toe, -c * back)
            x = half * wide * np.sign(sn) * np.abs(sn) ** (.86 if z < .09 else 1)
            # The outline of a foot: the ball is wider than the heel and the toes lean inwards.
            low = 1 - ease(.06, .13, z)
            x = x * (1 + low * (.16 * np.exp(-((y + .085) / .05) ** 2) - .10 * ease(.0, .05, y))) - s * low * .010 * ease(-.06, -.16, y)
            calf = mine[np.abs(mine[:, 2] - max(z, .17)) < .025]
            middle, flesh = (calf.min(0) + calf.max(0)) / 2, np.ptp(calf, axis=0) / 2 + [.010, .012, 0]
            shaft = np.c_[flesh[0] * wide * sn, -flesh[1] * c, np.full(cols, z)] * [half / .055, half / .055, 1] + middle * [1, 1, 0]
            g.append((np.c_[x, y, np.full(cols, z)] @ turned.T + foot * [1, 1, 0]) * low + shaft * (1 - low))
        g = np.array(g)

        def held(p, tag=tag):
            w = np.zeros((len(p), len(BONES)))
            up = ease(.075, .135, p[:, 2])
            w[:, BONES.index("Foot." + tag)], w[:, BONES.index("LowerLeg." + tag)] = 1 - up, up
            return w
        f.grid(g, rect, held(g.reshape(-1, 3)), closed=True, span=(0, 1, 0, 1) if s > 0 else (1, 0, 0, 1))
        base = g[0] * [1, 1, 0]
        middle = base.mean(0)
        slab = np.array([middle + (base - middle) * m + [0, 0, z] for m, z in ((.98, 0), (1.07, .002), (1.07, .013), (.98, .015))])
        f.grid(slab, heel, "Foot." + tag, closed=True, caps=True)


def shadow_hex(color, depth):
    return "".join(f"{int(np.clip(v, 0, 1) * 255):02X}" for v in shadow(rgb(color), depth))


def apron(f, under, color, top, hem, spread, folds=.010, waves=5, corner=.05, pocket=True, band=.022, stain=None, rect=(250, 250), skirt=None):
    """An apron tied round the waist. It hangs from the belly, its folds grow towards the hem. under: cloth below it.
    skirt: points and weights of a skirt that it lies on and moves with."""
    tree, centre = solid(*under), (0, .0)
    rows, cols = 15, 17
    s = np.linspace(-1, 1, cols)
    angles = np.radians(spread) * s
    level = np.linspace(top, hem, rows)
    r = hang(tree, level, angles, centre, False) + .009
    t = np.linspace(0, 1, rows)[:, None]
    drape = np.cos(s * waves * np.pi + .5) * .6 + np.cos(s * (waves + 2.3) * np.pi + 1.9) * .4
    r = r + folds * t ** .8 * (drape[None] + .6) + .012 * t
    z = level[:, None] + corner * t ** 3 * np.abs(s[None]) ** 3
    g = ring(r, z, angles[None], centre)
    tone = rgb(color)

    def fold_tone(q):
        x, v = q.u * 2 - 1, q.v
        h = np.cos(x * waves * np.pi + .5) * .6 + np.cos(x * (waves + 2.3) * np.pi + 1.9) * .4
        return .85 * ease(-.30, -.42, h + .9 * (1 - ease(.05, .55, v)) * .8 + .12 * np.sin(v * 9 + x * 4)) * ease(.06, .2, v)

    def marks(q):
        x, v = np.abs(q.u * 2 - 1), q.v
        out = [(shadow(tone, .55), .9 * np.exp(-((v - .975) / .004) ** 2)), (shadow(tone, .55), .9 * np.exp(-((x - .965) / .005) ** 2)), (tone * 1.22 + .02, .6 * ease(.985, .99, v))]
        if pocket:
            box = np.maximum(np.abs(q.u - .5) / .20, np.abs(v - .27) / .115)
            out += [(shadow(tone, .5), ease(.04, .015, np.abs(box - 1))), (tone * 1.16 + .015, ease(1, .98, box) * ease(.200, .192, v)), (shadow(tone, .5), .9 * ease(.006, .002, np.abs(v - .197)) * ease(1, .97, box))]
        if stain:
            out.append((stain, .5 * ease(.15, .6, rough(np.c_[q.u * 3, v * 3, v * 0], 3.1, 8)) * ease(.25, .8, v)))
        return out
    sheet = f.rect(*rect, cloth(color, fold_tone, marks))
    if skirt:
        w = moves_with(g, *skirt)
    else:
        w = even(f.body.weights_near(g.reshape(-1, 3) * [.8, .8, 1], only=CLOTH), rows, cols, 10)
    f.grid(g, sheet, w, flip=True)
    f.grid(g - unit(g * [1, 1, 0]) * .003, f.rect(24, 24, cloth(shadow_hex(color, .75))), w)
    waistband(f, tree, top + .004, color, band)
    return g


def waistband(f, tree, z, color, tall, out=.009, cols=32, rect=None):
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    r = hang(tree, [z + tall / 2, z, z - tall / 2], a, (0, 0), True)
    g = np.array([ring(r[1] + o, z + h * tall, a, (0, 0)) for h, o in ((.5, out * .3), (.45, out), (-.45, out), (-.5, out * .3))])
    f.grid(g, rect if rect is not None else f.rect(200, 14, cloth(color)), closed=True, flip=True, w=f.body.weights_near(g.reshape(-1, 3), only=["Hips", "Spine"]))


def rope_belt(f, under, z, color="B99A66", thick=.0095):
    """Two turns of rope with a knot and two hanging ends."""
    tone = rgb(color)

    def paint(s):
        twist = np.sin((s.u * 1.0 + s.v * .9) * 2 * np.pi * 1.0)
        return tone * (.82 + .25 * twist)[:, None]
    rect = f.rect(26, 40, lambda s: mix(tone * np.ones((len(s.u), 1)), shadow(tone, .5), .9 * ease(.25, .85, np.sin((s.u * 2 + s.v * 4) * 2 * np.pi))), .8)
    tree, cols = solid(*under), 40
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    section = np.linspace(0, 2 * np.pi, 6, endpoint=False)

    def cord(path, closed, w, r=thick):
        p = np.asarray(path)
        d = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0) if closed else np.gradient(p, axis=0))
        n = unit(np.cross(d, [0, 0, 1.0]) + 1e-6)
        g = p[:, None] + r * (np.cos(section)[None, :, None] * n[:, None] + np.sin(section)[None, :, None] * np.cross(d, n)[:, None])
        g = np.r_[g, g[:1]] if closed else g
        # The twist repeats every few rings.
        for i in range(0, len(g) - 1, 4):
            part = g[i:i + 5]
            if len(part) > 1:
                f.grid(part, rect, w, closed=True, span=(0, 1, 0, (len(part) - 1) / 4))
    r = hang(tree, [z], a, (0, 0), True)[0] + thick * .8
    for dz in (thick * .95, -thick * .95):
        cord(ring(r, z + dz + .004 * np.sin(a + 1), a, (0, 0)), True, "Hips")
    at = np.array([.030, -1, z])
    hit = tree.ray_cast(Vector(at), Vector((0, 1, 0)))[0]
    knot = np.array(hit) + [0, -thick * 1.8, 0]
    cord([knot + [.020 * math.cos(t) * 1.0, -.008 - .004 * math.sin(2 * t), .016 * math.sin(t)] for t in np.linspace(.3, 6.0, 9)], False, "Hips", thick * 1.05)
    for dx, long in ((-.012, .15), (.016, .19)):
        path = [knot + [dx * .3, -.008, 0], knot + [dx, -.014, -.03], knot + [dx * 1.5, -.013, -long * .6], knot + [dx * 1.8 + .004, -.012, -long]]
        cord(path, False, "Hips", thick * .85)
        tip = np.array(path[-1])
        cord([tip, tip - [0, 0, .006], tip - [0, 0, .026]], False, "Hips", thick * 1.15)


# ---------- a woman's clothes ----------

def bodice(f, color, lace="E8DDC4", deep=.075, wide=.105, point=.085, straps=False):
    """A fitted bodice with a wide neck, laced in front, that ends in a point below the waist."""
    v = levels(f.body)
    tone = rgb(color)

    def armhole(q):
        return np.interp(q[:, 2], [v["shoulder"] - .115, v["shoulder"] - .075, v["shoulder"] - .03, v["shoulder"] + .03],
                         [.30, v["arm"] + .030, v["arm"] - .002, v["arm"] - .008]) - np.abs(q[:, 0])

    def neck(q):
        return np.maximum(np.hypot(q[:, 0] / wide, (q[:, 2] - v["neck"] - .02) / (deep + .10)) - 1, q[:, 1] - .0) * .1

    def lower(q):
        return q[:, 2] - v["waist"] + .020 + (point - .020) * np.exp(-(q[:, 0] / .045) ** 2) * (q[:, 1] < 0)

    def back(q):
        return np.hypot(q[:, 0], q[:, 1] - .012) - .075 + np.clip(v["neck"] - .06 - q[:, 2], 0, 1)

    def folds(s):
        x, z, front = round_the_body(s.q)
        w = v["waist"]
        pulls = [[(k * .030, w + .02 + h, .0004), (k * .062, w + .012 + h, .0032), (k * .105, w + .020 + h, .0004)] for h in (0, .038) for k in (1, -1)]
        bust = [[(k * .026, w + .115, .0004), (k * .062, w + .098, .0042), (k * .112, w + .118, .0005)] for k in (1, -1)]
        return .85 * np.where(front, lines(x, z, pulls + bust), lines(x, z, pulls))

    def marks(s):
        x, z, front = s.q[:, 0], s.q[:, 2], s.q[:, 1] < .0
        top, end = v["neck"] - deep - .085, v["waist"] - point + .022
        rows = np.linspace(end, top, 7)
        panel = front * ease(.0155, .0145, np.abs(x)) * ease(top + .03, top + .025, z)
        laces = [stroke(x, z, [(-.015, a, .0011), (.015, c, .0011)], .0008) for a, c in zip(rows, rows[1:])] + \
                [stroke(x, z, [(.015, a, .0011), (-.015, c, .0011)], .0008) for a, c in zip(rows, rows[1:])]
        edge = np.minimum(np.minimum(armhole(s.q), lower(s.q)), np.minimum(neck(s.q) * 2, back(s.q)))
        seam = stroke(np.abs(x), z, curve([(.052, v["waist"] - .02, .0007), (.048, v["waist"] + .06, .0007), (.068, v["waist"] + .14, .0007), (.085, v["shoulder"] - .03, .0007)]), .0008)
        return [(shadow(tone, .5), panel), (shadow(tone, .55), seam * .8), (tone * 1.35 + .03, .7 * front * np.exp(-((np.abs(x) - .0185) / .0012) ** 2)),
                (lace, front * np.clip(sum(laces), 0, 1)), (tone * 1.35 + .03, .6 * np.exp(-((edge - .0055) / .0012) ** 2))]
    # Under a shawl the shoulder straps are left out.
    p, _, faces, _ = f.shell(("body",), [armhole, lower, neck, back, lambda q: v["shoulder"] - (-.1 if straps else .06) - q[:, 2]], .015 if straps else .012, f.rect(270, 230, cloth(color, folds, marks)), smooth=5, rim=.007)
    return p, faces


def puffed_sleeves(f, color, over=None, end=2.50):
    """Full sleeves, gathered into a band below the elbow with a small frill."""
    rect, band = f.rect(190, 190, sleeve_paint(color, gathers=.22)), f.rect(150, 30, cloth(color, lambda s: np.maximum(
        .8 * ease(.05, 0, np.abs(s.v - .5)), .8 * ease(.3, .7, np.sin(s.u * 75)) * ease(.5, .7, s.v)), depth=.74))
    for side in ("left", "right"):
        sleeve(f, side, end, ([0, .2, .45, .80, .94, 1], [.008, .016, .020, .030, .022, .006]), rect, over, start=.45 if over else .60, rows=17, weave=.004)
        _, centre, d, flesh = f.body.limb([side + j for j in ARM], end - .05, end + .13, 5)
        a, rows, middles = np.linspace(0, 2 * np.pi, 20, endpoint=False), [], []
        for t, out, frill in ((.10, .005, 0), (.14, .010, 0), (.42, .009, 0), (.46, .005, 0), (.7, .010, .002), (.95, .016, .0045), (.93, .004, .003)):
            c, q, r = (np.array([np.interp(t * 4, range(5), m[:, k]) for k in range(m.shape[1])]) for m in (centre, d, flesh[:, None]))
            u = unit(np.array([1.0, 0, 0]) - unit(q) * unit(q)[0])
            rows.append(c + (r[0] + out + frill * np.cos(a * 7))[:, None] * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * np.cross(unit(q), u)))
            middles.append(c)
        # The band moves with the forearm inside it, not with the waist it hangs beside.
        tag = ".L" if side == "left" else ".R"
        w = f.body.weights_near(np.array(middles), count=12, only=["UpperArm" + tag, "LowerArm" + tag, "Hand" + tag])
        f.grid(np.array(rows), band, np.repeat(w, len(a), 0), closed=True)
    return rect


def skirt(f, under, color, top, hem, width=.30, folds=.030, count=11, trim=None, rows=13, cols=56):
    """A long gathered skirt. Its folds are real and their valleys carry the second tone."""
    tree = solid(*under)
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    t = np.linspace(0, 1, rows) ** .9
    level = top + (hem - top) * t
    body = hang(tree, np.linspace(top, top - .22, 8), a, (0, 0), True)
    r = np.array([[np.interp(z, np.linspace(top, top - .22, 8)[::-1], body[::-1, j]) for j in range(cols)] for z in level]) + .006
    wave_ = lambda q: np.cos(count * q + 1.3 * np.sin(2 * q + .4)) * .72 + np.cos((count + 4) * q + 2.2) * .28  # noqa: E731
    k = ease(0, 1, t)[:, None] ** .9
    r = r * (1 - k) + (width * (1 + .06 * np.abs(np.sin(a)))[None]) * k + folds * np.interp(t, [0, .25, 1], [.10, .45, 1])[:, None] * wave_(a)[None]
    g = ring(r, level[:, None], a[None], (0, .012))
    tone = rgb(color)

    def fold_tone(s):
        h = wave_(s.u * 2 * np.pi)
        return .9 * np.maximum(ease(-.38, -.50, h + .55 * ease(.55, .05, s.v) - .10 * np.sin(s.v * 7 + s.u * 40)), .8 * ease(.05, .01, s.v))

    def marks(s):
        out = [(tone * 1.20 + .02, .55 * ease(.62, .8, wave_(s.u * 2 * np.pi)) * ease(.2, .6, s.v)), (shadow(tone, .55), .8 * np.exp(-((s.v - .905) / .003) ** 2))]
        if trim:
            out.append((trim, .95 * ease(.925, .932, s.v) * ease(.958, .951, s.v)))
        return out
    # Legs push the cloth, and the shins take the hem along.
    w = even(f.body.weights_near(g.reshape(-1, 3) * [.75, .6, 1], only=CLOTH), rows, cols, 14, True).reshape(rows, cols, -1)
    for tag in (".L", ".R"):
        up, low = BONES.index("UpperLeg" + tag), BONES.index("LowerLeg" + tag)
        share = (.65 * ease(f.body.bone_at["LowerLeg.L"][2] + .05, hem, level))[:, None]
        w[:, :, low], w[:, :, up] = w[:, :, up] * share, w[:, :, up] * (1 - share)
    rect = f.rect(470, 250, cloth(color, fold_tone, marks, depth=.76))
    f.grid(g, rect, w.reshape(rows * cols, -1), closed=True, flip=True)
    low = g[-3:] - unit((g[-3:] - [0, .012, 0]) * [1, 1, 0]) * .004
    f.grid(low, f.rect(40, 12, lambda s: np.broadcast_to(shadow(tone, .5), (len(s.u), 3))), w[-3:].reshape(-1, len(BONES)), closed=True)
    i = np.arange(cols)
    faces = np.concatenate([np.stack([k * cols + i, k * cols + (i + 1) % cols, (k + 1) * cols + (i + 1) % cols, (k + 1) * cols + i], 1)
                            for k in range(rows - 1)])
    return (g.reshape(-1, 3), faces), w.reshape(rows * cols, -1)


def mail(color, trim):
    """Rows of linked rings: dark gaps, and a glint on the upper side of every ring."""
    tone = rgb(color)

    def paint(s):
        row, ring, dy = s.v * 15, 0, 0
        for k in (-1, 0, 1):
            x = (s.u * 58 + .5 * ((np.floor(row) + k) % 2)) % 1 - .5
            y = (row % 1 - .5 - k) * .72
            here = np.exp(-((np.hypot(x, y) - .47) / .12) ** 2)
            ring, dy = np.maximum(ring, here), np.where(here >= ring, y, dy)
        sheen = .5 + .5 * np.cos(s.u * 2 * np.pi * 3 + 1.4 * s.v)
        out = mix(np.broadcast_to(tone * .34, (len(s.u), 3)), tone * (.88 + .30 * sheen)[:, None], ring)
        out = mix(out, tone * .6 + .55, ring * ease(.05, -.30, dy) * (.35 + .65 * sheen))
        return mix(out, rgb(trim), .95 * ease(.895, .905, s.v) * ease(.955, .945, s.v))
    return paint


def shawl(f, under, color, trim, tied=True, paint=None):
    """A short shawl over the shoulders, crossed and knotted on the chest. It is thrown over everything in `under`."""
    b, v, tone, tree = f.body, levels(f.body), rgb(color), solid(*under)
    rows, cols = 10, 44
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    middle = np.array([0, .012, b.follow([[0, 0, v["shoulder"] - .105]])[0][0, 2]])
    front = (np.cos(a) + 1) / 2
    top = np.radians(62 - (58 if tied else 12) * front ** 5 - 5 * np.sin(a) ** 2)
    low = np.radians(-30 + 24 * np.sin(a) ** 2 + 8 * front ** 4 - 10 * ((1 - np.cos(a)) / 2) ** 6)
    t = np.linspace(0, 1, rows)[:, None]
    up = top * (1 - t) + low * t
    way = np.stack([np.cos(up) * np.sin(a), -np.cos(up) * np.cos(a), np.sin(up)], -1)
    r = np.array([[.4 - (tree.ray_cast(Vector(middle + d * .4), Vector(-d), .4)[3] or .3) for d in row] for row in way])
    for _ in range(6):
        near = (np.roll(r, 1, 1) + np.roll(r, -1, 1) + np.r_[r[:1], r[:-1]] + np.r_[r[1:], r[-1:]]) / 4
        soft = np.maximum(r, r * .4 + near * .6)
        r = r + (soft - r) * ease(.0, .35, t)
    folds = lambda q, k: np.cos(q * 9 + 2.2 * k + .6) * .65 + np.cos(q * 14 - 1.5 * k) * .35  # noqa: E731
    r = r + .007 + .007 * ease(0, .2, t) + .0055 * t * folds(a[None], t)
    g = middle + way * r[..., None]

    def paint_folds(s):
        q = s.u * 2 * np.pi
        return (.9 if tied else .4) * np.maximum(ease(-.30, -.42, folds(q, s.v) + .35 * ease(.5, .0, s.v)), .8 * ease(.06, .02, s.v))

    def marks(s):
        return [(trim, .95 * ease(.895, .905, s.v) * ease(.955, .945, s.v)), (tone * 1.15 + .02, .5 * ease(.6, .8, folds(s.u * 2 * np.pi, s.v)) * ease(.2, .5, s.v))]
    w = even(b.weights_near(g.reshape(-1, 3), only=["Chest", "Spine", "UpperArm.L", "UpperArm.R"]), rows, cols, 3, True)
    f.grid(g, f.rect(560, 180, paint) if paint else f.rect(400, 130, cloth(color, paint_folds, marks)), w, closed=True, flip=True)
    inside = g[-3:] - way[-3:] * .005
    f.grid(np.r_[inside[:-1], g[-1:] - way[-1:] * .004], f.rect(24, 24, cloth(shadow_hex(color, .7))), w[-3 * cols:], closed=True)
    if not tied:
        return
    knot = g[int(rows * .55), 0] + [0, -.006, 0]
    rect = f.rect(60, 70, cloth(color, lambda s: .8 * ease(.2, .7, np.sin(s.u * 9 + 2 * s.v)) * ease(.35, .1, s.v), lambda s: [(trim, ease(.86, .87, s.v) * ease(.95, .94, s.v))]))
    for side, long in ((1, .115), (-1, .095)):
        tail = np.array([[knot + [side * (.006 + .030 * t) + q * (.010 + .022 * t ** .7), -.004 - .012 * math.sin(2.6 * t) - .005 * math.cos(q * 4.5) * (1 - t * .3),
                                  -.004 - long * t + .012 * t * abs(q)] for q in np.linspace(-1, 1, 5)] for t in np.linspace(0, 1, 6)])
        f.grid(tail, rect, "Chest", flip=True)
        f.grid(tail + [0, .002, 0], rect, "Chest")
        f.grid(np.array([[knot + [side * (.004 + .034 * t), -.004 * math.sin(3 * t) + .022 * t + (.011 + .006 * t) * math.sin(q), .004 + .022 * t + (.012 + .008 * t) * math.cos(q)]
                          for q in np.linspace(0, 2 * np.pi, 8, endpoint=False)] for t in (0, .5, 1)]), rect, "Chest", closed=True, flip=side > 0, span=(0, 1, 0, .5))
    a = np.linspace(0, 2 * np.pi, 10, endpoint=False)
    ball = np.array([[knot + [.0155 * math.cos(t) * k, -.010 * h - .006, .014 * math.sin(t) * k] for t in a] for k, h in ((.75, -.6), (1, .2), (.75, .85), (.3, 1.15))])
    f.grid(ball, rect, "Chest", closed=True, caps=True, span=(0, 1, 0, .4))


def basket(f, side="left", fill="flowers"):
    """A flat basket on the forearm, filled with cut flowers (or with what was bought at the market: fill="market").
    A separate object on the same picture and skeleton."""
    b = f.body
    tag = ".L" if side == "left" else ".R"
    elbow, wrist = b.bone_at["LowerArm" + tag], b.bone_at["Hand" + tag]
    hook = elbow + (wrist - elbow) * .60
    ahead = unit((wrist - elbow) * [1, 1, 0])
    across = np.array([-ahead[1], ahead[0], 0])
    aside = .045
    floor = hook + [0, 0, -.235] + across * aside * (1 if side == "left" else -1)
    held = dict(w="LowerArm" + tag, node="Basket")

    def at(x, y, z):
        return floor + ahead * x + across * y + np.array([0, 0, z])
    a = np.linspace(0, 2 * np.pi, 18, endpoint=False)

    def wicker(s):
        row, over = np.floor(s.v * 9), np.sin(s.u * 2 * np.pi * 14 + np.pi * np.floor(s.v * 9))
        out = rgb("B98D57") * (1 + .10 * over)[:, None]
        out = mix(out, rgb("7A5530"), .8 * ease(.32, .5, np.abs((s.v * 9) % 1 - .5)) + .5 * ease(-.5, -.9, over))
        return out * (1 + .04 * np.sin(row * 2.3))[:, None]
    weave = f.rect(200, 44, wicker)
    outside = np.array([[at(.165 * k * math.cos(t), .115 * k * math.sin(t), z) for t in a] for k, z in ((.80, 0), (.93, .030), (1.0, .062), (1.05, .066), (1.04, .074), (.98, .072))])
    f.grid(outside, weave, closed=True, **held)
    f.grid(np.array([[at(0, 0, .0)] * 18, outside[0]]), weave, closed=True, span=(0, 1, .2, .6), **held)
    f.grid(np.array([outside[-1], [at(.13 * math.cos(t), .09 * math.sin(t), .050) for t in a], [at(0, 0, .058)] * 18]), f.rect(40, 40, lambda s: mix(
        np.broadcast_to(rgb("4F6B3A"), (len(s.u), 3)), rgb("2E4526"), ease(-.1, .3, np.sin(s.u * 40) * np.sin(s.v * 17 + 3 * s.u)))), closed=True, **held)
    turns = np.linspace(0, np.pi, 11)
    arch = [at(0, .118 * math.cos(t) - aside * math.sin(t) * (1 if side == "left" else -1), .062 + .205 * math.sin(t) ** .8) for t in turns]
    d = unit(np.gradient(np.array(arch), axis=0))
    f.grid(np.array([[p + (math.cos(q) * .011) * ahead + math.sin(q) * .0045 * np.cross(d_, ahead) for q in np.linspace(0, 2 * np.pi, 5, endpoint=False)] for p, d_ in zip(arch, d)]),
           weave, closed=True, flip=True, span=(0, .25, 0, 1), **held)
    if fill == "market":
        return groceries(f, at, held)
    if fill == "fish":
        return fishes(f, at, held)
    dice = np.random.default_rng(11)
    petals = [f.rect(26, 26, lambda s, c=c, core=core: mix(mix(np.broadcast_to(rgb(c), (len(s.u), 3)), shadow(rgb(c), .62), .8 * ease(.30, .12, np.hypot(s.u - .5, s.v - .5))), rgb(core),
                                                          ease(.13, .11, np.hypot(s.u - .5, s.v - .5)))) for c, core in (("F2E9DF", "E0A63C"), ("E58A86", "F3D58A"), ("8C7FC0", "F1E2A0"), ("E9B64B", "8A5426"))]
    leaf = f.rect(16, 16, lambda s: mix(np.broadcast_to(rgb("6E9150"), (len(s.u), 3)), rgb("3F5F34"), ease(.12, .04, np.abs(s.u - .5))))
    spots = [(r * math.cos(t) * .135, r * math.sin(t) * .090) for r, n in ((.12, 2), (.55, 7), (.95, 12)) for t in np.linspace(0, 2 * np.pi, n, endpoint=False) + r * 2]
    for i, (x, y) in enumerate(spots):
        size, high = dice.uniform(.025, .034), .078 + .030 * (1 - (x / .16) ** 2 - (y / .11) ** 2) + dice.uniform(-.004, .010)
        up = unit(np.array([0, 0, 1.0]) + (ahead * x / .16 + across * y / .11) * .75 + dice.normal(0, .12, 3))
        u = unit(np.cross(up, ahead))
        w = np.cross(up, u)
        n = 5
        ray = np.linspace(0, 2 * np.pi, 2 * n, endpoint=False) + dice.uniform(0, 1)
        rim = [at(x, y, high) + size * k * (math.cos(t) * u + math.sin(t) * w) + up * size * h for t, (k, h) in zip(ray, [(1, .16), (.60, .02)] * n)]
        pts = np.array(rim + [at(x, y, high) - up * size * .10])
        uv = np.r_[[[.5 + .48 * k * math.cos(t), .5 + .48 * k * math.sin(t)] for t, k in zip(ray, [1, .60] * n)], [[.5, .5]]]
        tri = np.array([[j, (j + 1) % (2 * n), 2 * n] for j in range(2 * n)])
        f.add(pts, tri, uv[tri].reshape(-1, 2), petals[[0, 1, 0, 2, 3, 1, 0][i % 7]], n=np.tile(up, (len(pts), 1)), **held)
        if i % 2:
            out = unit(ahead * x / .16 + across * y / .11 + 1e-6)
            side_ = np.cross([0, 0, 1.0], out)
            base = at(x, y, high - .014)
            f.add([base, base + out * .022 + side_ * .010 + [0, 0, .004], base + out * .050 - [0, 0, .006], base + out * .022 - side_ * .010 + [0, 0, .004]], [[0, 1, 2], [0, 2, 3]],
                  [[.5, 0], [1, .5], [.5, 1], [.5, 0], [.5, 1], [0, .5]], leaf, n=np.tile([0, 0, 1.0], (4, 1)), **held)


# ---------- people ----------


def fishes(f, at, held):
    """Three small silver fish laid in a basket, heads and tails over the rim."""
    a, t = np.linspace(0, 2 * np.pi, 10, endpoint=False), np.linspace(.04, .96, 8) * np.pi
    scales = f.rect(60, 30, lambda s: mix(mix(np.broadcast_to(rgb("8FA4B4"), (len(s.u), 3)), rgb("DCE6EC"), ease(.45, .8, s.v)), rgb("3E5262"), .8 * ease(.25, .05, s.v)))
    for x, y, z, turn in ((-.02, -.030, .080, .25), (.02, .025, .086, -.20), (.0, .0, .094, .05)):
        c, s_ = math.cos(turn), math.sin(turn)
        f.grid(np.array([[at(*(np.array([x, y, z]) + [.085 * -math.cos(v) * c - .020 * math.sin(v) * math.cos(u) * s_,
                                                         .085 * -math.cos(v) * s_ + .020 * math.sin(v) * math.cos(u) * c,
                                                         .016 * math.sin(v) * math.sin(u)])) for u in a] for v in t]), scales, closed=True, caps=True, **held)


def groceries(f, at, held):
    """A cabbage, a loaf, apples and two leeks in a basket. at(x, y, z): a place in the basket, x along the forearm."""
    from floor_024_folk_trades import tube  # the trades build on this file
    def lump(c, r, rect, rows=7, cols=12, wobble=0.0):
        a, t = np.linspace(0, 2 * np.pi, cols, endpoint=False), np.linspace(.04, .96, rows) * np.pi
        f.grid(np.array([[at(*(np.array(c) + np.array(r) * [math.sin(v) * math.cos(u), math.sin(v) * math.sin(u), -math.cos(v)] * (1 + wobble * math.sin(3 * u + 2 * v))))
                          for u in a] for v in t]), rect, closed=True, caps=True, **held)
    leaves = f.rect(70, 60, lambda s: mix(mix(np.broadcast_to(rgb("8DB060"), (len(s.u), 3)), rgb("D6E4A2"), .8 * ease(.04, .01, np.abs((s.u * 5 + .4 * s.v) % 1 - .5))),
                                          rgb("557A38"), .6 * ease(.55, .95, s.v)))
    lump((-.060, .015, .088), (.056, .054, .050), leaves, wobble=.06)
    crust = f.rect(60, 40, lambda s: mix(mix(np.broadcast_to(rgb("C8873E"), (len(s.u), 3)), rgb("E8C07A"), .9 * ease(.04, .01, np.abs((s.u * 4) % 1 - .5)) * ease(.3, .45, s.v)),
                                         rgb("8A5426"), .5 * ease(.6, .2, s.v)))
    lump((.060, -.035, .084), (.080, .036, .030), crust, cols=14)
    apple = f.rect(30, 30, lambda s: mix(mix(np.broadcast_to(rgb("C2402E"), (len(s.u), 3)), rgb("E9A33E"), .45 * ease(.3, .9, np.sin(s.u * 6.3 + 1))), rgb("7A2218"), .5 * ease(.5, .1, s.v)))
    for x, y in ((.085, .045), (.040, .062), (.112, .004)):
        lump((x, y, .078), (.027, .027, .025), apple, rows=5, cols=8)
    stalk = f.rect(20, 70, lambda s: mix(mix(np.broadcast_to(rgb("F0EEDC"), (len(s.u), 3)), rgb("9CC070"), ease(.45, .6, s.v)), rgb("4F7A34"), ease(.75, .95, s.v)))
    for y, lean in ((-.050, .0), (-.068, .012)):
        tube(f, [at(.04, y, .062), at(-.05, y - lean, .115), at(-.15, y - 2 * lean, .175), at(-.20, y - 3 * lean, .205)], [.013, .012, .009, .004], stalk, held["w"], 6,
             node=held["node"], caps=True)
