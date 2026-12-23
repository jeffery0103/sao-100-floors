"""Hats, loose hair, outer clothes and tools that tell the trades of the townspeople apart. See floor_024_folk_wear.py."""
import math

from mathutils import Vector
import numpy as np

from floor_024_kit import rgb, spline
from floor_024_folk_kit import curve, ease, length, mix, rough, shadow, stroke, unit
from floor_024_folk_wear import ARM, cloth, even, hair_base, hair_rect, hang, leather, levels, moves_with, ring, shadow_hex, sleeve, sleeve_paint, solid, strands

X, Z = np.array([1.0, 0, 0]), np.array([0, 0, 1.0])
from floor_024_folk_kit import BONES as BONES_  # noqa: E402


def plain(color):
    return lambda s: np.broadcast_to(rgb(color), (len(s.u), 3))


# ---------- shapes ----------

def bend(points, count):
    """`count` places on a smooth line through the points."""
    k = np.asarray(points, float)
    return spline(np.c_[np.linspace(0, 1, len(k)), k], count)


def tube(f, path, r, rect, w, sides=6, node="Body", span=(0, 1, 0, 1), caps=False, closed=False):
    """A round bar along a path. r: one radius or one for every place."""
    p = np.asarray(path, float)
    d = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else unit(np.gradient(p, axis=0))
    side = [unit(np.cross(d[0], Z if abs(d[0][2]) < .9 else X))]
    for k in d[1:]:
        side.append(unit(side[-1] - k * (side[-1] @ k)))
    side = np.array(side)
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    g = p[:, None] + np.broadcast_to(r, len(p))[:, None, None] * (np.cos(a)[None, :, None] * side[:, None] + np.sin(a)[None, :, None] * np.cross(d, side)[:, None])
    g = np.r_[g, g[:1]] if closed else g
    f.grid(g, rect, w, closed=True, node=node, span=span, caps=caps)


def box(f, centre, half, rect, w, axes=np.eye(3), node="Body"):
    """Six flat sides with hard edges."""
    for k in range(3):
        for s in (1, -1):
            i, j = (k + 1) % 3, (k + 2) % 3
            mid = centre + axes[k] * half[k] * s
            p = np.array([mid + axes[i] * half[i] * a * s + axes[j] * half[j] * b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            f.add(p, np.array([[0, 1, 2, 3]]), [[0, 0], [1, 0], [1, 1], [0, 1]], rect, w, node=node)


def blade(f, outline, centre, across, up, thick, rect, w):
    """A flat piece of steel with a sharp edge all round. outline: (across, up) in metres, against the clock."""
    n = unit(np.cross(across, up))
    flat = np.array(outline)
    rim = centre + flat[:, :1] * across + flat[:, 1:] * up
    middle = flat.mean(0)
    uv = np.r_[(flat - flat.min(0)) / np.ptp(flat, axis=0), [(middle - flat.min(0)) / np.ptp(flat, axis=0)]]
    k = np.arange(len(flat))
    for s in (1, -1):
        p = np.r_[rim, [centre + middle[0] * across + middle[1] * up + n * thick * s]]
        tri = np.stack([k, np.roll(k, -1), np.full(len(k), len(k))], 1)[:, ::s]
        f.add(p, tri, uv[tri].reshape(-1, 2), rect, w)


def wood(color, boards=1, along=1.0):
    """Planks with a dark joint between them. The grain runs along u."""
    base = rgb(color)

    def paint(s):
        v = s.v * boards
        out = base * (1 + .10 * np.sin(np.floor(v) * 4.7) + .08 * np.sin((v * 9 + .5 * np.sin(s.u * 9 * along + np.floor(v) * 2)) * 2))[:, None]
        edge = np.abs(v % 1 - .5)
        return mix(out, shadow(base, .5), .9 * ease(.44, .49, edge))
    return paint


def rope_rect(f, color="B99A66"):
    tone = rgb(color)
    return f.rect(26, 80, lambda s: mix(np.broadcast_to(tone, (len(s.u), 3)), shadow(tone, .5), .9 * ease(.25, .85, np.sin((s.u * 2 + s.v * 8) * 2 * np.pi))), .8)


def grip(b, tag):
    """The middle of what a closed hand holds, and how the hand points."""
    side = {".L": "left", ".R": "right"}[tag]
    at = {n: b.places[b.names.index(side + n)] for n in ("Hand", "MiddleProximal", "MiddleIntermediate", "ThumbDistal", "RingIntermediate")}
    return at["MiddleIntermediate"] * .35 + at["MiddleProximal"] * .25 + at["ThumbDistal"] * .4, unit(at["MiddleProximal"] - at["Hand"])


def laid_on(f, tree, centre, half, rect, w, lift=.006, back=False, cols=4, rows=4):
    """A flat patch that lies on the cloth in front (or behind), such as a pocket. centre, half: (x, z). w: weights, or a function
    that finds them for the places."""
    s = 1 if back else -1
    g = np.zeros((rows, cols, 3))
    for i, v in enumerate(np.linspace(1, -1, rows)):
        for j, u in enumerate(np.linspace(-1, 1, cols)):
            x, z = centre[0] + half[0] * u * s, centre[1] + half[1] * v
            hit = tree.ray_cast(Vector((x, s, z)), Vector((0, -s, 0)))[0]
            g[i, j] = (x, hit.y if hit else 0, z)
    g[:, :, 1] += s * lift
    edge = g.copy()
    edge[:, :, 1] -= s * (lift + .012)
    weigh = w if callable(w) else lambda _: w
    f.grid(g, rect, weigh(g))
    round_ = [(slice(0, 1), slice(None)), (slice(None), slice(-1, None)), (slice(-1, None), slice(None, None, -1)), (slice(None, None, -1), slice(0, 1))]
    for a in round_:
        line, low = g[a].reshape(-1, 3), edge[a].reshape(-1, 3)
        f.grid(np.array([low, line]), rect, weigh(np.array([line, line])), span=(0, 1, 0, .06))
    return g


# ---------- heads ----------

def hat(f, keys, rect, front=30, back=18, rows=15, cols=30, wave=None, caps=True):
    """Anything round worn on the head. keys: (height, share of the head's outline, metres to add), from the inside of the edge to
    the top. front, back: degrees above the eyes of the line it sits on. wave(angle, row share) moves the edge up and down."""
    b = f.body
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    around = [b.skull_at(math.degrees(t) if t <= np.pi else math.degrees(t) - 360, front + (back - front) * (1 - math.cos(t)) / 2) for t in a]
    c = (around[0] + around[cols // 2]) / 2
    ahead = unit((around[0] - around[cols // 2]) * [0, 1, 1])
    up = np.cross(ahead, X)
    r0 = np.array([length((p - c) - up * ((p - c) @ up)) for p in around])
    r0 = r0 * .6 + (np.roll(r0, 1) + np.roll(r0, -1)) * .2
    keys = np.array(keys, float)
    line = bend(keys, rows)
    g = np.zeros((len(line), cols, 3))
    for i, (z, k, add) in enumerate(line):
        t = np.clip(z / keys[:, 0].max(), 0, 1)
        r = (r0 * (1 - t) + r0.mean() * t) * k + add
        high = z + (wave(a, np.clip(add / max(keys[:, 2].max(), 1e-6), 0, 1)) if wave else 0)
        g[i] = c + (r * np.sin(a))[:, None] * X + (r * np.cos(a))[:, None] * ahead + np.broadcast_to(high, cols)[:, None] * up
    f.grid(b.on_head(g.reshape(-1, 3)).reshape(g.shape), rect, "Head", closed=True, q=g, caps=caps)


def coif(f, hair, color="EFE6D4", band="C7B79A"):
    """A baker's gathered cap with a small frill. hair: the parts that have to stay under it."""
    tone = rgb(color)
    gather = lambda s: ease(.35, .8, np.sin(s.u * 2 * np.pi * 17 + 2 * np.sin(s.v * 6))) * ease(.62, .30, np.abs(s.v - .28) * 2.2)  # noqa: E731
    paint = cloth(color, lambda s: .85 * np.maximum(gather(s), .7 * ease(.60, .42, s.v) * ease(.2, .7, np.sin(s.u * 2 * np.pi * 5 + 1))), lambda s: [
        (band, .95 * ease(.17, .19, s.v) * ease(.28, .26, s.v)), (shadow(tone, .6), .8 * np.exp(-((s.v - .285) / .012) ** 2))])
    hat(f, [(-.010, 1.0, .020), (-.016, 1.0, .034), (-.004, 1.0, .026), (.006, 1.0, .018), (.022, 1.0, .019), (.034, 1.06, .026), (.062, 1.10, .028), (.094, .98, .026), (.118, .62, .02),
            (.126, .25, .01), (.127, .02, 0)], f.rect(290, 120, paint), front=38, back=-8, rows=17, cols=34, wave=lambda a, k: .004 * np.cos(a * 11) * k)
    under_cap(f, hair, next(p for p in f.parts[::-1] if len(p["p"]) == 17 * 34))


def under_cap(f, hair, cap, gap=.009):
    """Pulls hair that would show through a cap back inside it. Below the edge nothing is hit, and the hair stays."""
    tree, heart = solid((cap["p"], cap["faces"])), f.body.on_head(f.body.heart)
    for part in hair:
        for p in part["p"]:
            far = length(p - heart)
            way = (p - heart) / far
            hit = tree.ray_cast(Vector(heart), Vector(way))[3]
            if hit is not None and far > hit - gap:
                p[:] = heart + way * (hit - gap)


def knit_cap(f, color, trim):
    """A close woollen cap with a thick turned-up edge."""
    tone = rgb(color)

    def paint(s):
        rib = np.abs((s.u * 46) % 1 - .5) * 2
        out = tone * (1 + .10 * np.sin(s.v * 150) * .5)[:, None]
        out = mix(out, shadow(tone, .6), .75 * ease(.45, .1, rib))
        edge = ease(.40, .38, s.v)
        out = mix(out, mix(np.broadcast_to(rgb(trim), out.shape), shadow(rgb(trim), .6), .8 * ease(.5, .1, np.abs((s.u * 34) % 1 - .5) * 2)), edge)
        return mix(out, shadow(tone, .45), .85 * np.exp(-((s.v - .40) / .012) ** 2))
    hat(f, [(-.014, 1.0, .004), (-.012, 1.0, .018), (.010, 1.0, .022), (.030, 1.0, .018), (.032, 1.0, .010), (.060, .95, .012), (.090, .76, .012), (.110, .46, .008), (.118, .18, .004), (.119, .02, 0)],
        f.rect(230, 100, paint), front=33, back=-2)


def kettle_hat(f, color="8E979D"):
    """An iron hat with a sloping brim and a ridge."""
    tone = rgb(color)

    def paint(s):
        out = tone * (1 + .05 * rough(s.p, 30, 3))[:, None]
        lit = ease(.45, .75, np.sin(s.u * 2 * np.pi * 2 + .9) * .5 + .5 * s.n[:, 2])
        out = mix(out, tone * 1.38 + .05, .65 * lit)
        out = mix(out, shadow(tone, .58), .85 * np.maximum(ease(-.05, -.4, s.n[:, 2]), np.exp(-((s.v - .50) / .012) ** 2)))
        bolt = np.hypot(((s.u * 12) % 1 - .5) * .9, (s.v - .56) * 12)
        return mix(mix(out, tone * 1.5 + .06, ease(.22, .16, bolt)), shadow(tone, .5), .8 * np.maximum(np.exp(-((bolt - .27) / .05) ** 2), np.exp(-((s.v - .30) / .010) ** 2)))
    hat(f, [(-.004, 1.0, -.002), (-.020, 1.0, .040), (-.032, 1.0, .058), (-.029, 1.0, .060), (-.016, 1.0, .044), (.002, 1.0, .012), (.030, 1.0, .011), (.062, .93, .012), (.090, .72, .010), (.110, .38, .006), (.117, .02, 0)],
        f.rect(250, 110, paint), front=31, back=16, rows=19)


def wide_hat(f, color, band, feather=None):
    """A traveller's felt hat: a broad brim that rises on one side, a low crown."""
    tone = rgb(color)
    paint = cloth(color, lambda s: .9 * np.maximum(ease(.40, .44, s.v) * ease(.50, .46, s.v), ease(.25, .7, np.sin(s.u * 2 * np.pi * 3 + 1.2)) * ease(.66, .8, s.v) * .8), lambda s: [
        (band, ease(.505, .515, s.v) * ease(.60, .59, s.v)), (tone * 1.3 + .03, .7 * np.exp(-((s.v - .30) / .012) ** 2))])
    hat(f, [(.000, 1.0, -.002), (-.006, 1.0, .060), (-.012, 1.0, .128), (-.008, 1.0, .131), (-.001, 1.0, .070), (.006, 1.0, .012), (.034, 1.0, .011), (.072, .94, .010), (.094, .78, .006), (.096, .50, 0), (.090, .03, 0)],
        f.rect(330, 120, paint), front=30, back=14, rows=20, cols=34, wave=lambda a, k: k * (.030 * np.sin(a - .5) ** 2 * (np.sin(a - .5) > 0) - .010 * np.cos(a) + .006 * np.cos(3 * a)))
    if feather:
        b, rect = f.body, f.rect(30, 70, lambda s: mix(mix(np.broadcast_to(rgb(feather), (len(s.u), 3)), shadow(rgb(feather), .6), .8 * ease(.1, .6, np.sin(s.v * 60 + np.abs(s.u - .5) * 14))),
                                                      rgb("E9DFC8"), ease(.06, .03, np.abs(s.u - .5))))
        root = b.skull_at(96, 36, .022)
        path = np.array([root, root + [.012, .05, .045], root + [.016, .12, .065], root + [.010, .19, .050]])
        rows = bend(path, 9)
        wide = np.interp(np.linspace(0, 1, 9), [0, .15, .6, .9, 1], [.004, .018, .022, .014, .002])
        g = np.array([[p + Z * w * q * .9 + X * w * .25 * (1 - q * q) for q in (-1, 0, 1)] for p, w in zip(rows, wide)])
        for flip in (False, True):
            f.grid(b.on_head(g.reshape(-1, 3)).reshape(g.shape), rect, "Head", q=g, flip=flip)


def loose_hair(f, look, side=(-34, -40), ends=.0, count=11, wild=0.0, part=-8, fringe=((34, 16), (22, 18), (8, 20), (-10, 19), (-26, 17), (-40, 14))):
    """Hair that falls from the crown to an even length. side: degrees below the eyes where it ends, beside the face and behind.
    ends: metres it hangs on from there. wild: how unruly. fringe: (degrees to the side, degrees up) where each strand ends."""
    b, dice = f.body, np.random.default_rng(5)
    crown = b.skull_at(180, 72, 0)
    hair_base(f, look, .010, knot=crown)
    rect, n = hair_rect(f, look["hair"]), 0

    def lock(path, wide, thick, **kw):
        nonlocal n
        n += 1
        f.lock(path, wide, thick, rect, ((n % 3) / 3, (n % 3 + 1) / 3, 0, 1), **kw)
    for s in (1, -1):
        for layer, (first, out) in enumerate(((52, .012), (60, .016))):
            for i in range(count - layer * 2):
                at = first + (178 - first) * i / (count - 1 - layer * 2) + dice.uniform(-3, 3) * wild
                low = np.interp(at, [50, 110, 180], [side[0], (side[0] + side[1]) / 2, side[1]]) * (1 - .28 * layer) + dice.uniform(-9, 9) * wild
                turn_ = dice.uniform(-9, 9) * wild
                last = b.skull_at(s * (at + turn_), low, .004 + .014 * wild * dice.uniform(0, 1)) - Z * ends * (1 - .4 * layer)
                lock([b.skull_at(s * at * .95, 64, .002), b.skull_at(s * at, 40, out), b.skull_at(s * (at + 1), 12, out + .003), b.skull_at(s * (at + turn_ * .5), low * .55, out + .001), last],
                     .0195 - .003 * layer, .0085, rows=8, root=.22, tip=.16)
    for k, (to, up) in enumerate(fringe):
        lock([b.skull_at(part, 68, .002), b.skull_at(part + (to - part) * .45, 50, .014), b.skull_at(to * .9, (50 + up) / 2 + 3, .019), b.skull_at(to + 5 * np.sign(to) * wild, up, .009)], .0145, .0065, rows=8, root=.25)


def long_beard(f, look, long=.13):
    """A full beard that falls on the chest, over the painted one."""
    b, m, grow = f.body, f.body.mark, look["beard"]
    rect = f.rect(80, 130, strands_of(grow), .6)
    chin = b.front_at(0, m["chin"] + .012)
    k = 0
    for row, (high, deep, size) in enumerate(((.030, .006, .85), (.012, .012, 1), (.0, .004, .75))):
        for i, x in enumerate(np.linspace(-1, 1, 7 - row)):
            k += 1
            wide, deep_ = .042 - .006 * row, (.010 + deep) * (1 - .75 * x * x)
            root = b.front_at(x * wide, m["chin"] + high + .026 * x * x, .001)
            fall = long * size * (1 - .42 * x * x)
            path = [root + [0, .006, .006], root + [x * .001, -deep_, -.018], chin + [x * .034, -deep_ + .020 * x * x, -fall * .50], chin + [x * .014 + .004 * math.sin(i * 3), -.004 - deep * .5, -fall]]
            f.lock(path, .0165, .0085, rect, ((k % 3) / 3, (k % 3 + 1) / 3, 0, 1), rows=7, root=.5, core=chin + [0, .07, -.03 - fall * .4])


def strands_of(tone):
    return strands(shadow_hex(tone["color"], .78), tone["color"], tone["light"], 4)


# ---------- clothes ----------

def long_sleeves(f, color, cuff, over, start=.45, end=2.90, room=(.010, .013, .015, .017, .013)):
    """Sleeves to the wrist with a turned-back cuff."""
    rect = f.rect(170, 190, sleeve_paint(color, long=.55))
    band = f.rect(120, 30, cloth(cuff, lambda s: .8 * ease(.08, 0, s.v), lambda s: [(shadow(rgb(cuff), .6), .8 * np.exp(-((s.v - .86) / .04) ** 2))]))
    for side in ("left", "right"):
        names = [side + j for j in ARM]
        sleeve(f, side, end, ([0, .25, .6, .85, 1], room), rect, over, start=start, rows=18)
        _, centre, d, flesh = f.body.limb(names, end - .22, end + .06, 5)
        a, rows, middles = np.linspace(0, 2 * np.pi, 14, endpoint=False), [], []
        for t, out in ((.0, .012), (.02, .022), (.5, .021), (.93, .019), (1, .014), (.95, .002)):
            c, q, r = (np.array([np.interp(t * 4, range(5), m[:, k]) for k in range(m.shape[1])]) for m in (centre, d, flesh[:, None]))
            u = unit(X - unit(q) * unit(q)[0])
            rows.append(c + (r[0] + out) * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * np.cross(unit(q), u)))
            middles.append(c)
        # The cuff moves with the wrist inside it: by the nearest skin it took the hip it hangs beside.
        tag = ".L" if side == "left" else ".R"
        w = f.body.weights_near(np.array(middles), count=12, only=["LowerArm" + tag, "Hand" + tag])
        f.grid(np.array(rows), band, np.repeat(w, len(a), 0), closed=True)
    return rect


def scarf(f, under, color, stripe, thick=.026, tail=.24, side=1):
    """Wound once round the neck, one end hanging in front."""
    b, tone = f.body, rgb(color)
    z = b.places[b.names.index("neck"), 2]
    back = b.places[b.names.index("neck"), 1]
    a = np.linspace(0, 2 * np.pi, 30, endpoint=False)
    skin_ = b.p[np.unique(b.faces[b.labels == "body"])]
    size = np.ptp(skin_[np.abs(skin_[:, 2] - z - .035) < .02], axis=0)[:2] / 2
    q = np.linspace(0, 2 * np.pi, 10, endpoint=False)
    paint = cloth(color, lambda s: .85 * ease(.2, .75, np.sin(s.v * 2 * np.pi * 2 + 5 * np.sin(s.u * 2 * np.pi) + s.u * 9)), lambda s: [(stripe, ease(.80, .86, np.sin(s.u * 2 * np.pi * 9)))])
    rect = f.rect(240, 60, paint)
    rows = []
    for k in q:
        out = thick * (1.05 + .12 * np.sin(3 * a + 2 * k)) * math.cos(k)
        up = thick * 1.15 * math.sin(k) * (1 + .15 * np.cos(2 * a))
        r = np.stack([(size[0] + thick * .62 + out) * np.sin(a), back - .004 - (size[1] + thick * .70 + out) * np.cos(a), z + .030 - .022 * np.cos(a) + up], -1)
        rows.append(r)
    rows = np.array(rows + rows[:1])
    f.grid(rows, rect, even(b.weights_near(rows.reshape(-1, 3), only=["Neck", "Chest"]), len(rows), 30, 4, True), closed=True, flip=False)
    end = f.rect(60, 110, cloth(color, lambda s: .8 * ease(.35, .8, np.sin(s.u * 12 + 1.5 * np.sin(s.v * 4))), lambda s: [
        (stripe, np.maximum(ease(.70, .71, s.v) * ease(.76, .75, s.v), ease(.82, .83, s.v) * ease(.88, .87, s.v))), (shadow(tone, .55), ease(.93, .94, s.v) * ease(.1, .5, np.sin(s.u * 50)))]))
    top = np.array([side * .030, rows[:, 0, 1].min() + .006, z - .002])
    under = solid(*under)
    g = []
    for t in np.linspace(0, 1, 8):
        row = []
        for x in np.linspace(-1, 1, 5):
            at = top + [side * .012 * t + x * (.026 + .012 * t), 0, -tail * t]
            hit = under.ray_cast(Vector((at[0], -1, at[2])), Vector((0, 1, 0)))[0]
            at[1] = min(top[1], (hit.y if hit else 1) - .012) + .004 * x * x - .003 * math.sin(x * 4)
            row.append(at)
        g.append(row)
    g = np.array(g)
    g[1:-1, :, 1] = np.minimum(g[1:-1, :, 1], (g[:-2, :, 1] + g[2:, :, 1]) / 2)
    w = b.weights_near(g.reshape(-1, 3), only=["Chest", "Spine"])
    f.grid(g, end, w)
    f.grid(g + [0, .004, 0], end, w, flip=True)


def belt(f, under, z, color, buckle="B08A4A", tall=.034):
    """A leather belt with a brass buckle."""
    tree = solid(*under)
    a = np.linspace(0, 2 * np.pi, 32, endpoint=False)
    r = hang(tree, [z + tall / 2, z, z - tall / 2], a, (0, 0), True)[1]
    g = np.array([ring(r + o, z + h * tall, a, (0, 0)) for h, o in ((.5, .003), (.42, .010), (-.42, .010), (-.5, .003))])
    f.grid(g, f.rect(150, 14, leather(color)), closed=True, flip=True, w=f.body.weights_near(g.reshape(-1, 3), only=["Hips", "Spine"]))
    brass = f.rect(20, 20, lambda s: mix(np.broadcast_to(rgb(buckle), (len(s.u), 3)), shadow(rgb(color), .5), ease(.30, .26, np.maximum(np.abs(s.u - .5), np.abs(s.v - .5)))))
    box(f, np.array([0, -r[0] - .012, z]), (.026, .004, .024), brass, "Hips")


# ---------- tools ----------

def bowl(f, centre, w, r=.115):
    """A wooden bowl with a lump of dough in it."""
    a = np.linspace(0, 2 * np.pi, 20, endpoint=False)
    g = np.array([[centre + [k * r * math.cos(t), k * r * math.sin(t), z] for t in a] for k, z in ((.02, -.070), (.50, -.068), (.78, -.044), (.96, -.006), (1, .010), (.94, .012), (.86, -.004))])
    f.grid(g, f.rect(140, 40, wood("9A6B42", 3)), w, closed=True)
    lump = np.array([[centre + [k * r * math.cos(t) * (1 + .06 * math.sin(3 * t)), k * r * math.sin(t) * (1 + .05 * math.cos(2 * t)), z + .006 * math.sin(2 * t + 1) * k] for t in a]
                     for k, z in ((.88, -.008), (.82, .014), (.62, .036), (.34, .046), (.02, .048))])
    f.grid(lump, f.rect(60, 60, cloth("EBD9B4", lambda s: .7 * ease(.5, .9, np.sin(s.u * 14 + 3 * s.v)) * ease(.9, .5, s.v), under=0)), w, closed=True, caps=False)


def rope_coil(f, under, color="C2A36C", turns=4, tilt=52, node="Body"):
    """A coil of rope worn over one shoulder and across the body."""
    b, tree, rect = f.body, solid(*under), rope_rect(f, color)
    v = levels(b)
    mid = b.follow([[0, .005, v["shoulder"] - .155]])[0][0]
    k = math.radians(tilt)
    slope = np.array([math.cos(k), 0, math.sin(k)])
    away = np.array([-math.sin(k), 0, math.cos(k)])
    a = np.linspace(0, 2 * np.pi, 26, endpoint=False)
    for i in range(turns):
        c = mid + away * (i - (turns - 1) / 2) * .0175
        r = []
        for t in a:
            d = slope * math.cos(t) + np.array([0, -1.0, 0]) * math.sin(t)
            hit = tree.ray_cast(Vector(c + d * .42), Vector(-d), .42)
            r.append(.42 - hit[3] if hit[0] else np.nan)
        r = np.array(r)
        good = ~np.isnan(r)
        r = np.interp(a, a[good], r[good], period=2 * np.pi)
        for _ in range(3):
            r = np.maximum(r, r * .4 + (np.roll(r, 1) + np.roll(r, -1)) * .3)
        path = c + (r + .012 + .006 * (i % 2) + .10 * np.maximum(0, -np.cos(a)) ** 6)[:, None] * (np.cos(a)[:, None] * slope - np.sin(a)[:, None] * np.array([0, 1.0, 0]))
        w = np.repeat(b.weights_near(np.r_[path, path[:1]], only=["Chest", "Spine"]), 5, 0)
        tube(f, path, .0115, rect, w, 5, closed=True, span=(0, 1, 0, 3), node=node)


def halberd(f, tag=".R", tall=1.74):
    """A short halberd whose foot stands on the ground beside the boot."""
    at, _ = grip(f.body, tag)
    w = "Hand" + tag
    pole = np.array([at[0], at[1], 0])
    tube(f, [pole + Z * z for z in (.012, .05, .7, 1.2, tall)], [.011, .0145, .0145, .0145, .0135], f.rect(20, 220, lambda s: wood("7A5537", 1)(s)), w, 7, caps=True)
    steel = f.rect(90, 110, lambda s: mix(mix(np.broadcast_to(rgb("98A1A6"), (len(s.u), 3)), rgb("D5DCDC"), ease(.62, .70, s.u + .12 * np.sin(s.v * 5))), rgb("5F696F"), .8 * ease(.35, .28, s.u)), .5)
    iron = f.rect(24, 24, plain("6C757A"))
    tube(f, [pole + Z * z for z in (tall - .26, tall - .25, tall + .02, tall + .03)], [.015, .020, .019, .012], iron, w, 7)
    top, out = pole + Z * (tall - .10), np.array([-.35, -.94, 0])
    blade(f, [(.012, -.055), (.05, -.072), (.105, -.125), (.140, -.060), (.148, .010), (.135, .075), (.105, .118), (.055, .055), (.012, .045)], top, out, Z, .007, steel, w)
    blade(f, [(-.012, .030), (-.050, .030), (-.105, -.020), (-.060, -.004), (-.012, -.026)], top, out, Z, .007, steel, w)
    for turn_ in (out, np.cross(out, Z)):
        blade(f, [(-.016, 0), (.016, 0), (.011, .10), (0, .20), (-.011, .10)], pole + Z * tall, turn_, Z, .006, steel, w)


def cane(f, tag=".R"):
    """A walking stick with a curved handle; the foot is on the ground a little ahead of the hand."""
    at, d = grip(f.body, tag)
    w, ahead = "Hand" + tag, np.array([0, -1.0, 0])
    foot = np.array([at[0] + .01, at[1] - .07, .012])
    up = unit(at - foot)
    stick = f.rect(16, 200, lambda s: wood("6A4A32", 1)(s))
    tube(f, [foot, foot + up * .3, at - up * .02, at + up * .035], [.010, .0115, .0125, .0125], stick, w, 6, caps=True)
    hook = [at + up * (.035 + .025 * math.sin(t)) + ahead * (.035 - .035 * math.cos(t)) for t in np.linspace(0, math.pi * 1.25, 8)]
    tube(f, hook, .0125, stick, w, 6, caps=True)
    tube(f, [foot - up * .004, foot + up * .03], .0125, f.rect(10, 10, plain("3A3230")), w, 6, caps=True)
    f.stick = foot - up * .004  # where the walk puts it down (build_floor_024_folk.hold_the_stick)


def crate(f, under=None):
    """A wooden crate of fish and roots held in front with both hands. It goes with the left forearm; the right hand keeps to it
    because the arms that carry do not swing."""
    b = f.body
    (left, _), (right, _) = grip(b, ".L"), grip(b, ".R")
    mid = (left + right) / 2
    half = np.array([abs(left[0] - right[0]) / 2 - .012, .135, .115])
    c = mid + [0, -.03, .035]
    held = dict(w="LowerArm.L")
    planks = f.rect(150, 110, wood("9C7A52", 3))
    for k in range(3):
        for s in (1, -1):
            if k == 2 and s == 1:
                continue
            box(f, c + np.eye(3)[k] * half[k] * s * .96, np.where(np.arange(3) == k, .008, half * .98), planks, **held)
    frame = f.rect(80, 20, wood("74563A"))
    for x in (-1, 1):
        for y in (-1, 1):
            box(f, c + [x * half[0] * .95, y * half[1] * .95, 0], (.016, .016, half[2]), frame, **held)
    top = c[2] + half[2] - .02
    scales = f.rect(60, 30, lambda s: mix(mix(np.broadcast_to(rgb("9AA8B0"), (len(s.u), 3)), rgb("E1E8E6"), ease(.5, .2, s.v)), rgb("4E5E6A"), .6 * ease(.4, .6, np.sin(s.u * 40) * np.sin(s.v * 9))))
    for i, (x, y, turn_) in enumerate(((-.07, -.03, .3), (.05, .02, -.2), (-.01, .07, .1), (.09, -.06, .4))):
        d = np.array([math.cos(turn_), math.sin(turn_), 0])
        t = np.linspace(-1, 1, 9)
        body = [c * [1, 1, 0] + [x, y, top + .012 * (i % 2)] + d * .095 * k for k in t]
        r = .024 * (1 - np.abs(t) ** 2) ** .6 + .002
        r[-1] = .016
        tube(f, body, r, scales, held["w"], 6, caps=True)
    return c


def toy_boat(f, tag=".R"):
    """A carved boat with one sail, held in the hand."""
    at, _ = grip(f.body, tag)
    w, c = "Hand" + tag, at + [0, 0, .030]
    ahead, across = np.array([.80, -.60, 0]), np.array([.60, .80, 0])
    t = np.linspace(-1, 1, 11)
    half = .036 * (1 - np.abs(t) ** 2.4) + .002
    rim = np.r_[[c + ahead * .105 * k + across * h + Z * .018 * k * k for k, h in zip(t, half)], [c + ahead * .105 * k - across * h + Z * .018 * k * k for k, h in zip(t[::-1], half[::-1])]]
    keel = np.array([c + (p - c) * [.62, .62, 0] - Z * .030 for p in rim])
    inside = np.array([c + (p - c) * [.86, .86, 1] - Z * .003 for p in rim])
    hull = f.rect(120, 34, lambda s: mix(wood("B07A48", 3)(s), rgb("3F6C78"), ease(.55, .50, s.v)))
    f.grid(np.array([keel * .02 + keel.mean(0) * .98, keel, rim, inside, inside * [1, 1, 0] + (c - Z * .010) * [0, 0, 1], keel.mean(0) * [1, 1, 0] + (inside - inside) + (c - Z * .012) * [0, 0, 1]]), hull, w, closed=True, flip=True)
    tube(f, [c + ahead * .012, c + ahead * .012 + Z * .17], [.0045, .0030], f.rect(8, 24, plain("8A6038")), w, 5)
    sail = f.rect(60, 70, cloth("EFE3CB", lambda s: .6 * ease(.4, .9, np.sin(s.v * 9 + s.u * 2)), lambda s: [("A9473C", ease(.42, .44, s.v) * ease(.60, .58, s.v))], under=0))
    g = np.array([[c + Z * (.160 - .135 * v) + ahead * (.016 + u * .078 * v ** .9) + across * .018 * math.sin(math.pi * u) * v for u in np.linspace(-.9, 1, 5)] for v in np.linspace(.04, 1, 6)])
    f.grid(g, sail, w)
    f.grid(g + across * .0015, sail, w, flip=True)
    f.grid(g - across * .0015, sail, w)


def pack(f, under, color, roll, strap):
    """A traveller's pack with a rolled blanket on top and straps over the shoulders."""
    b, v, tree = f.body, levels(f.body), solid(*under)
    z = b.follow([[0, .05, v["shoulder"] - .20]])[0][0, 2]
    hit = tree.ray_cast(Vector((0, 1, z + .05)), Vector((0, -1, 0)))[0]
    c = np.array([0, hit.y + .088, z])
    a = np.linspace(0, 2 * np.pi, 24, endpoint=False)
    soft = lambda t: np.sign(t) * np.abs(t) ** .45  # noqa: E731
    g = np.array([[c + [.158 * k * soft(math.sin(t)), -.088 * k * soft(math.cos(t)) + .012 * (h < 0), h] for t in a] for h, k in ((-.215, .02), (-.215, .80), (-.200, .96), (-.10, 1.05), (.02, 1.02), (.13, .98), (.165, .90), (.175, .70), (.18, .02))])
    lid = lambda s: s.v - .58 + .06 * np.cos(s.u * 2 * np.pi)  # noqa: E731
    rect = f.rect(300, 150, leather(color, lambda s: [(shadow_hex(color, .45), .9 * np.exp(-(lid(s) / .010) ** 2)), (strap, sum(ease(.013, .011, np.abs(s.u - x)) for x in (.42, .58)) * ease(.22, .24, s.v) * ease(.97, .95, s.v)),
                                                              ("C9A45C", sum(ease(.016, .014, np.abs(s.u - x)) for x in (.42, .58)) * ease(.05, .04, np.abs(s.v - .46)))]))
    f.grid(g, rect, "Chest", closed=True)
    path = np.array([c + [x, .0, .222] for x in (-.205, -.200, -.07, .07, .200, .205)])
    spiral = f.rect(170, 70, cloth(roll, lambda s: .8 * ease(.3, .8, np.sin(s.u * 2 * np.pi * 2 + 1)), lambda s: [(shadow(rgb(roll), .5), ease(.07, .05, np.minimum(s.v, 1 - s.v)) * .6), (strap, sum(ease(.022, .018, np.abs(s.v - x)) for x in (.28, .72)))]))
    tube(f, path, [.030, .056, .060, .060, .056, .030], spiral, "Chest", 12, caps=True)
    band = f.rect(24, 120, leather(strap, lambda s: [(shadow_hex(strap, .5), .8 * ease(.10, .05, np.minimum(s.u, 1 - s.u)))]))
    for s in (1, -1):
        rows = []
        for t in np.linspace(0, 1, 11):
            q = math.radians(-58 + 236 * t)
            mid = np.array([s * (.085 + .030 * math.sin(math.pi * t)), .01, z + .015])
            d = np.array([0, -math.cos(q), math.sin(q)])
            row = []
            for x in (-.017, .017):
                hit = tree.ray_cast(Vector(mid + [x, 0, 0] + d * .4), Vector(-d), .4)
                row.append(mid + [x, 0, 0] + d * ((.4 - hit[3] if hit[0] else .1) + .008))
            rows.append(row)
        rows = np.array(rows)
        for _ in range(2):
            rows[1:-1] = rows[1:-1] * .5 + (rows[:-2] + rows[2:]) * .25
        n = unit(np.cross(rows[:, 1] - rows[:, 0], np.gradient(rows[:, 0], axis=0)))[:, None]
        n = n * np.sign((n[:, 0] * (rows[:, 0] - [0, .01, z])).sum())
        rows = rows + n * .004
        f.grid(np.array([[r[0] - m[0] * .012, r[0], r[1], r[1] - m[0] * .012] for r, m in zip(rows, n)]), band, b.weights_near(np.repeat(rows, 2, 1).reshape(-1, 3), only=["Chest", "Spine"]))
    return c


def crate_and_net(f, seat, ahead=-.06):
    """What the net mender sits on and works at: a crate, and a net from his lap to the ground. It stands on the root bone."""
    held = dict(w="Root", node="Seat")
    planks = f.rect(150, 110, wood("8C6B4A", 4))
    box(f, np.array([0, ahead + .20, seat / 2]), (.27, .20, seat / 2 - .012), planks, **held)
    frame = f.rect(80, 20, wood("74563A"))
    for x in (-1, 1):
        for y in (-.005, .405):
            box(f, np.array([x * .25, ahead + y, seat / 2]), (.030, .012, seat / 2), frame, **held)
    box(f, np.array([0, ahead + .20, seat - .006]), (.285, .22, .010), planks, **held)
    cord, gap = rgb("BFA878"), rgb("5B4B38")

    def mesh(s):
        x, y = s.u * 15 + .5 * np.sin(s.v * 9), s.v * 15 + .4 * np.sin(s.u * 7)
        line = np.minimum(np.abs((x + y) % 1 - .5), np.abs((x - y) % 1 - .5))
        knot = np.hypot((x + y) % 1 - .5, (x - y) % 1 - .5)
        out = mix(np.broadcast_to(gap, (len(x), 3)), cord, ease(.15, .10, line))
        out = mix(out, cord * 1.12, ease(.20, .15, knot))
        return out * (1 - .30 * ease(.2, .8, np.sin(s.u * 17 + 2 * np.sin(s.v * 5))))[:, None]
    net = f.rect(230, 230, mesh, .8)
    cols, t = 15, np.array([0, .10, .22, .36, .50, .60, .70, .82, .92, 1])
    x = np.linspace(-1, 1, cols)
    top = seat + .155
    line = np.array([(-.17, top - .01), (-.24, top + .012), (-.33, top + .008), (-.42, top - .002), (-.50, top - .05), (-.535, top - .16), (-.55, .28), (-.57, .12), (-.62, .035), (-.74, .016)])
    g = np.zeros((len(t), cols, 3))
    for i, (y, z) in enumerate(line):
        wide = np.interp(i, [0, 3, 6, 9], [.19, .25, .27, .36])
        fold = np.cos(x * 8 + i * .5) * .6 + np.cos(x * 13 + 1) * .4
        g[i] = np.stack([x * wide, y + ahead + .06 - .016 * fold * (i > 3) + .03 * (x * x) * (i > 6), z - .020 * np.cos(x * np.pi * 2) * (i < 4) - .03 * (x ** 4) * (i < 5) + .012 * fold * (i > 7)], -1)
    g[:, :, 2] = np.maximum(g[:, :, 2], .010)
    f.grid(g, net, **held)
    f.grid(g - normals_of(g) * .004, net, flip=True, **held)
    cork, rope = f.rect(30, 20, leather("C08D54", grain=.15)), rope_rect(f)
    edge = [g[i, 0] + [-.004, 0, .004] for i in range(len(t))] + [g[-1, j] + [0, -.004, .004] for j in range(1, cols)]
    tube(f, bend(edge, 34), .006, rope, "Root", 5, node="Seat", span=(0, 1, 0, 4))
    for k in (.08, .22, .36, .50, .62, .74, .86, .97):
        p = bend(edge, 101)
        i = int(k * 100)
        d = unit(p[min(100, i + 1)] - p[max(0, i - 1)])
        tube(f, [p[i] - d * .026, p[i] - d * .024, p[i] + d * .024, p[i] + d * .026], [.008, .020, .020, .008], cork, "Root", 7, node="Seat", caps=True)


def normals_of(g):
    du, dv = np.gradient(g, axis=1), np.gradient(g, axis=0)
    return unit(np.cross(du, dv))


def needle(f, tag=".R"):
    """The flat wooden needle of a net mender."""
    at, d = grip(f.body, tag)
    tube(f, [at - d * .05, at - d * .03, at + d * .06, at + d * .10], [.003, .007, .007, .001], f.rect(10, 30, plain("D8B97C")), "Hand" + tag, 4)


def sash_mark(s, color, centre, size):
    """A wave sign on the breast of the town guard."""
    x, z = (s.q[:, 0] - centre[0]) / size, (s.q[:, 2] - centre[1]) / size
    front = s.q[:, 1] < 0
    out = np.zeros(len(x))
    for k in (-1, 0, 1):
        out = np.maximum(out, stroke(x, z, curve([(-1, .45 * k - .1, .04), (-.5, .45 * k + .22, .13), (0, .45 * k, .13), (.5, .45 * k + .22, .13), (1, .45 * k - .05, .04)]), .03))
    return color, front * out



# ---------- the herbalist ----------

def straw_hat(f, color="CDA86A", band="5E6B48", leaf="9A5A30"):
    """A woven sun hat: a broad brim that droops all round, a low round crown, a cloth band and a dry leaf tucked in it."""
    tone = rgb(color)

    def paint(s):
        rings = np.sin(s.v * 2 * np.pi * 34)
        over = np.sin(s.u * 2 * np.pi * 120 + np.pi * np.floor(s.v * 34 * 2))
        out = tone * (1 + .10 * rings * over + .05 * rough(s.p, 30, 4))[:, None]
        out = mix(out, shadow(tone, .55), .55 * ease(.25, .9, -rings) * ease(.1, .2, np.abs(over)))
        out = mix(out, shadow(tone, .45), .7 * ease(.21, .235, s.v) * ease(.275, .25, s.v))
        out = mix(out, shadow(tone, .62), .6 * ease(-.1, -.5, s.n[:, 2]))
        return mix(out, rgb(band) * (1 + .06 * np.sin(s.u * 300))[:, None], ease(.585, .595, s.v) * ease(.705, .695, s.v))
    hat(f, [(.000, 1.0, -.002), (-.018, 1.0, .060), (-.040, 1.0, .135), (-.054, 1.0, .182), (-.050, 1.0, .188), (-.038, 1.0, .140), (-.012, 1.0, .064),
            (.008, 1.0, .010), (.040, 1.0, .008), (.070, .93, .006), (.090, .76, .003), (.100, .46, 0), (.102, .03, 0)],
        f.rect(360, 140, paint), front=36, back=14, rows=15, cols=28, wave=lambda a, k: k * (.006 * np.cos(2 * a) + .004 * np.sin(3 * a + 1)))
    b, tone_ = f.body, rgb(leaf)
    rect = f.rect(36, 70, lambda s: mix(mix(tone_ * (1 + .12 * np.sin(s.v * 40))[:, None], shadow(tone_, .55), .7 * ease(.5, .9, np.abs(np.sin(s.v * 14 + np.abs(s.u - .5) * 9)))),
                                        tone_ * 1.5, .8 * ease(.05, .02, np.abs(s.u - .5))))
    root = b.skull_at(70, 40, .030)
    path = np.array([root, root + [.020, .010, .035], root + [.032, .030, .075], root + [.030, .055, .105]])
    rows = bend(path, 9)
    wide = np.interp(np.linspace(0, 1, 9), [0, .15, .5, .85, 1], [.004, .020, .028, .016, .002])
    lobes = 1 + .25 * np.sin(np.linspace(0, 1, 9) * 3 * np.pi) ** 2
    g = np.array([[p + np.array([.3, -1, 0]) / 1.044 * w * k * q + Z * .004 * (1 - q * q) for q in (-1, 0, 1)] for p, w, k in zip(rows, wide, lobes)])
    for flip in (False, True):
        f.grid(b.on_head(g.reshape(-1, 3)).reshape(g.shape), rect, "Head", q=g, flip=flip)


def braid(f, look, under, side=-1, long=.40, tie_color="8E4A4A", tie=.0125):
    """One thick braid from behind the ear over the shoulder and down the front, tied off above a loose tuft.
    under: cloth it lies on. side: -1 the right shoulder."""
    b, v, tree, tone = f.body, levels(f.body), solid(*under), look["hair"]

    def on_front(x, z, lift):
        hit = tree.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0]
        return np.array([x, (hit.y if hit else -.10) - lift, z])
    top = tree.ray_cast(Vector((side * .085, -.005, 2)), Vector((0, 0, -1)))[0]
    # Heights in the rest pose: a scaled body (a child) has its shoulder lower than the base.
    shoulder = b.follow([[side * .080, 0, v["shoulder"]]])[0][0, 2]
    keys = [b.on_head(b.skull_at(side * 128, -22, .010)), b.on_head(b.skull_at(side * 108, -44, .016)),
            np.array([side * .080, -.006, (top.z if top else shoulder) + .026]),
            on_front(side * .080, shoulder - .07, .024), on_front(side * .076, shoulder - .20, .022), on_front(side * .072, shoulder - long, .020)]
    rows = 30
    path = bend(keys, rows)
    t = np.linspace(0, 1, rows)
    r = (.0175 - .006 * t) * (1 + .22 * np.abs(np.cos(np.pi * t * 10)))
    r[:3] *= [.7, .85, .95]
    dark, mid, light = (rgb(tone[k]) for k in ("dark", "mid", "light"))

    def paint(s):
        k = np.abs(((s.v * 10 + np.abs(s.u - .5) * 1.6) % 1) - .5)
        out = mix(np.broadcast_to(mid, (len(s.u), 3)), dark, .85 * ease(.32, .5, k) + .3 * ease(.6, 1, np.sin(s.u * 70)))
        return mix(out, light, .35 * ease(.15, 0, k) * ease(-.2, .6, s.n[:, 2] - s.n[:, 1]))
    head, neck = np.eye(len(BONES_))[BONES_.index("Head")], np.eye(len(BONES_))[BONES_.index("Neck")]
    chest = b.weights_near(path, only=["Chest", "Spine"])
    k = ease(.12, .32, t)[:, None]
    w = np.where(t[:, None] < .12, head, (1 - k) * (head * .3 + neck * .7) + k * chest)
    tube(f, path, r, f.rect(48, 240, paint), np.repeat(w, 8, 0), 8)
    end, d = path[-1], unit(path[-1] - path[-2])
    band = f.rect(10, 10, plain(tie_color))
    tube(f, [end - d * .004, end + d * .012], tie, band, np.repeat(w[-1:], 12, 0), 6)
    tuft = [end + d * x for x in (.010, .030, .055, .075)]
    tube(f, tuft, [.010, .016, .013, .003], f.rect(30, 60, strands(tone["dark"], tone["mid"], tone["light"], 7)), np.repeat(w[-1:], 32, 0), 8, caps=True)


def herb_kit(f, under, skirt, z):
    """What hangs from the belt: four small sachets on cords at the left hip, a knife in a leather sheath at the right,
    and a patch pocket with sprigs of herbs on the right of the skirt. under: the outer cloth, skirt: (points, weights) of the
    skirt, z: height of the belt."""
    tree = solid(*under)
    weigh = lambda g: moves_with(g, skirt[0], skirt[1])  # noqa: E731

    def on_front(x, zz, lift):
        hit = tree.ray_cast(Vector((x, -1, zz)), Vector((0, 1, 0)))[0]
        return np.array([x, (hit.y if hit else -.12) - lift, zz])
    colors = ("E6DCC0", "9A7AA0", "C9A040", "5A6A8E")

    def bags(s):
        i = np.clip(np.floor(s.u * 4), 0, 3).astype(int)
        base = np.array([rgb(c) for c in colors])[i]
        u = (s.u * 4) % 1
        out = base * (1 + .04 * rough(s.p, 40, 2))[:, None]
        out = mix(out, base * .55, .6 * ease(-.1, -.6, s.n[:, 2]))
        sprig = np.maximum(stroke(u, s.v, [(.5, .35, .012), (.5, .75, .012)], .01), stroke(np.abs(u - .5), s.v, [(0, .45, .01), (.12, .55, .02)], .01))
        return mix(out, mix(base * 1.25 + .1, np.array([.35, .5, .3]), .5), .8 * sprig * ease(.3, .4, s.v))
    rect, cord = f.rect(120, 40, bags), f.rect(8, 30, plain("7A3A34"))
    a = np.linspace(0, 2 * np.pi, 6, endpoint=False)
    hook = on_front(.085, z - .005, .012)
    for i, (x, drop, size) in enumerate(((.072, .085, 1.0), (.098, .120, .95), (.122, .095, 1.05), (.146, .130, .9))):
        c = on_front(x, z - drop, .030 * size)
        prof = [(.000, .004), (.010, .006), (.016, .013), (.034, .021), (.056, .019), (.070, .008)]
        g = np.array([[c + [r * size * math.cos(t), r * size * math.sin(t) * .8, -h * size] for t in a] for h, r in prof])
        f.grid(g, rect, weigh(g), closed=True, span=(i / 4, (i + 1) / 4, 0, 1), flip=True, caps=True)
        top = c + [0, 0, .002]
        tube(f, [hook, (hook + top) / 2 + [0, -.004, -.006], top], .0022, cord, weigh(np.repeat([hook, top, top], 4, 0)), 4)
    ring_ = [hook + [.009 * math.cos(t), 0, .009 * math.sin(t)] for t in np.linspace(0, 2 * np.pi, 10, endpoint=False)]
    tube(f, ring_, .0024, f.rect(8, 8, plain("B08A4A")), weigh(np.repeat(ring_ + ring_[:1], 4, 0)), 4, closed=True)
    # the knife
    c = on_front(-.105, z - .10, .016)
    hide = f.rect(40, 80, leather("6E4428", lambda s: [("3E2616", stroke(s.u, s.v, [(.18, .1, .01), (.18, .9, .01)], .01) + stroke(s.u, s.v, [(.82, .1, .01), (.82, .9, .01)], .01))]))
    outline = [(-.024, .070), (-.026, .020), (-.020, -.040), (-.008, -.085), (0, -.095), (.010, -.080), (.022, -.035), (.026, .020), (.024, .070)]
    across = np.array([math.cos(.15), -math.sin(.15) * .3, -math.sin(.15)])
    up = unit(np.cross(np.array([0, -1.0, 0]), across))
    blade(f, outline, c, across, up, .007, hide, weigh(np.repeat([c], len(outline) + 1, 0)))
    tube(f, [c + up * .066, c + up * .085, c + up * .125, c + up * .132], [.011, .010, .011, .007], f.rect(16, 40, wood("8A6440", 1)), weigh(np.repeat([c + up * .1], 24, 0)), 6, caps=True)
    # the pocket on the skirt and what sticks out of it
    pocket = f.rect(60, 60, cloth("6A7444", None, lambda s: [("4A5230", ease(.08, .04, np.minimum(np.minimum(s.u, 1 - s.u), 1 - s.v)) * .8), ("4A5230", ease(.03, .01, np.abs(s.v - .86)) * .9)]))
    g = laid_on(f, tree, (-.085, z - .20), (.050, .058), pocket, weigh, lift=.010)
    sprigs(f, g[0].mean(0) + [0, -.008, -.012], weigh)


def sprigs(f, at, weigh):
    """A few stalks of herbs with small white flowers, standing up out of a pocket."""
    stalk = f.rect(20, 60, lambda s: mix(mix(np.broadcast_to(rgb("6E8A4A"), (len(s.u), 3)), rgb("A8C27A"), .5 * ease(.6, .9, np.sin(s.v * 30))),
                                         rgb("F2F0E4"), ease(.82, .9, s.v)))
    for k, (dx, lean, tall) in enumerate(((-.022, -.20, .085), (-.006, -.05, .105), (.010, .10, .090), (.024, .25, .070))):
        base = at + [dx, -.004, 0]
        tip = base + [lean * .05, -.010, tall]
        path = [base, base + (tip - base) * .5 + [0, -.006, 0], tip]
        tube(f, path, [.0040, .0045, .0075], stalk, weigh(np.repeat(path, 5, 0)), 5, caps=True)
