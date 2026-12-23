"""Helpers for the creatures of floor 24. Everything is in glTF axes: X to the creature's left, Y up, +Z forward, metres.

A creature is made of three things:
  fields   rounded limbs joined into one distance field. They carry the anatomy, they are never meshed directly.
  cages    grids of quads placed by hand, subdivided by Blender and settled on the field.
  clumps   solid curved fur locks, rooted on the field and shaded like its smooth surface.
All colour is painted in one picture: each chart gets the place and the normal of every texel.
"""
import bpy
import numpy as np


# ---------- small maths ----------

def length(v):
    return np.sqrt(np.einsum("...i,...i", v, v))


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(length(v), 1e-9)[..., None]


def ease(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def curve(keys, t):
    """Smooth run through rows of numbers; t from 0 to 1 over the length of the first three columns."""
    k = np.asarray(keys, float)
    s = np.r_[0, np.cumsum(np.maximum(length(np.diff(k[:, :3], axis=0)), 1e-6))]
    s /= s[-1]
    slope = np.empty_like(k)
    d = np.diff(k, axis=0) / np.diff(s)[:, None]
    slope[0], slope[-1] = d[0], d[-1]
    w = np.diff(s)[:, None]
    slope[1:-1] = (d[:-1] * w[1:] + d[1:] * w[:-1]) / (w[1:] + w[:-1])
    t = np.atleast_1d(np.asarray(t, float))
    i = np.clip(np.searchsorted(s, t, side="right") - 1, 0, len(s) - 2)
    h = (s[i + 1] - s[i])[:, None]
    u = ((t - s[i]) / h[:, 0])[:, None]
    return ((2 * u**3 - 3 * u**2 + 1) * k[i] + (u**3 - 2 * u**2 + u) * h * slope[i]
            + (3 * u**2 - 2 * u**3) * k[i + 1] + (u**3 - u**2) * h * slope[i + 1])


# ---------- fields ----------

class Limb:
    """A rounded limb along rows of (x, y, z, radius across, radius the other way). `flat` is the direction of the first radius."""

    def __init__(self, keys, flat=(1, 0, 0), power=2.0, count=28):
        row = curve(keys, np.linspace(0, 1, count))
        self.p, self.r, self.power = row[:, :3], row[:, 3:5], power
        self.d = unit(np.gradient(self.p, axis=0))
        f = np.asarray(flat, float)
        self.side = unit(f - self.d * (self.d @ f)[:, None])
        self.up = np.cross(self.d, self.side)

    def near(self, p):
        a, b = self.p[:-1], self.p[1:] - self.p[:-1]
        k = np.clip(np.einsum("nmi,mi->nm", p[:, None] - a, b) / np.einsum("mi,mi->m", b, b), 0, 1)
        i = np.argmin(length(p[:, None] - a - b * k[..., None]), 1)
        s = k[np.arange(len(p)), i][:, None]
        mix = lambda v: v[i] * (1 - s) + v[i + 1] * s  # noqa: E731
        q = p - mix(self.p)
        dot = lambda v: np.einsum("ni,ni->n", q, mix(v))  # noqa: E731
        return dot(self.side), dot(self.up), dot(self.d), mix(self.r), (i + s[:, 0]) / (len(self.p) - 1)

    def __call__(self, p):
        a, b, over, r, _ = self.near(p)
        size = np.sqrt(a * a + b * b + over * over)
        e = self.power
        rho = (np.abs(a / r[:, 0]) ** e + np.abs(b / r[:, 1]) ** e + np.abs(over / r.min(1)) ** e) ** (1 / e)
        return np.where(rho < 1e-6, -r.min(1), size * (1 - 1 / np.maximum(rho, 1e-6)))


class Egg:
    """A ball with three radii, turned by rows of axes."""

    def __init__(self, centre, radii, axes=np.eye(3)):
        self.c, self.r, self.m = np.asarray(centre, float), np.asarray(radii, float), unit(axes)

    def __call__(self, p):
        q = (p - self.c) @ self.m.T / self.r
        k = length(q)
        return k * (k - 1) / np.maximum(length(q / self.r), 1e-9)


class Body:
    """Limbs joined softly, the same on both sides. parts: (field, softness)."""

    def __init__(self, parts):
        self.parts = parts

    def __call__(self, p):
        p = np.asarray(p, float) * 1.0
        p[:, 0] = np.abs(p[:, 0])
        d = self.parts[0][0](p)
        for f, k in self.parts[1:]:
            d = smin(d, f(p), k)
        return d


def gradient(f, p, h=.0015):
    return unit(np.stack([f(p + e) - f(p - e) for e in np.eye(3) * h], 1))


def settle(f, p, rounds=4, reach=.02):
    for _ in range(rounds):
        p = p - gradient(f, p) * np.clip(f(p), -reach, reach)[:, None]
    return p


def march(f, start, way, far=.6, steps=90):
    """From inside along `way` to the first place where the field is left."""
    start, way = np.atleast_2d(start).astype(float), unit(np.atleast_2d(way))
    start = np.broadcast_to(start, way.shape)
    t = np.linspace(0, far, steps)
    d = np.stack([f(start + way * k) for k in t], 1)
    i = np.argmax(d > 0, 1)
    i = np.where((d > 0).any(1), np.maximum(i, 1), steps - 1)
    lo, hi = t[i - 1], t[i]
    for _ in range(12):
        mid = (lo + hi) / 2
        out = f(start + way * mid[:, None]) > 0
        lo, hi = np.where(out, lo, mid), np.where(out, mid, hi)
    return start + way * hi[:, None]


# ---------- meshes ----------

class Part:
    """Points, faces and a flat place (in a chart, 0 to 1) for every corner."""

    def __init__(self, name="part"):
        self.name, self.p, self.f, self.uv, self.chart, self.n, self.locks = name, [], [], [], [], None, []

    def point(self, p):
        self.p.append(np.asarray(p, float))
        return len(self.p) - 1

    def face(self, corners, uv, chart):
        self.f.append(tuple(int(c) for c in corners))
        self.uv.append(np.asarray(uv, float))
        self.chart.append(chart)

    def grid(self, points, chart, u=None, v=None, skip=None, loop=False, box=(0, 0, 1, 1)):
        """points[row][column]. The chart runs along the rows with u and along the columns with v."""
        points = np.asarray(points, float)
        rows, cols = points.shape[:2]
        at = np.arange(rows * cols).reshape(rows, cols) + len(self.p)
        self.p += list(points.reshape(-1, 3))
        u = np.linspace(0, 1, rows) if u is None else np.asarray(u, float)
        n = cols + 1 if loop else cols
        v = np.linspace(0, 1, n) if v is None else np.asarray(v, float)
        u, v = box[0] + u * (box[2] - box[0]), box[1] + v * (box[3] - box[1])
        for i in range(rows - 1):
            for j in range(n - 1):
                if skip and skip(i, j):
                    continue
                k = (j + 1) % cols
                self.face((at[i, j], at[i, k], at[i + 1, k], at[i + 1, j]),
                          [(u[i], v[j]), (u[i], v[j + 1]), (u[i + 1], v[j + 1]), (u[i + 1], v[j])],
                          chart(i, j) if callable(chart) else chart)
        return at

    def flip(self):
        self.f = [c[::-1] for c in self.f]
        self.uv = [u[::-1] for u in self.uv]
        return self

    def mirrored(self, weld=True):
        """Both halves, welded where x is 0."""
        p = np.array(self.p)
        out = Part(self.name)
        out.p = list(p)
        to = []
        for q in p:
            if weld and abs(q[0]) < 1e-6:
                to.append(len(to))
            else:
                to.append(len(out.p))
                out.p.append(q * [-1, 1, 1])
        out.f = self.f + [tuple(to[c] for c in f[::-1]) for f in self.f]
        out.uv = self.uv + [u[::-1] for u in self.uv]
        out.chart = self.chart * 2
        if self.n is not None:
            extra = [i for i, t in enumerate(to) if t != i]
            out.n = np.r_[self.n, self.n[extra] * [-1, 1, 1]]
        return out

    def faced(self, outward):
        """Turn the faces so that they look along outward(points)."""
        p = np.array(self.p)
        c = np.array([p[list(f)].mean(0) for f in self.f])
        n = np.array([np.cross(p[f[2]] - p[f[0]], p[f[-1]] - p[f[1]]) for f in self.f])
        bad = np.einsum("ni,ni->n", n, outward(c)) < 0
        for i in np.flatnonzero(bad):
            self.f[i], self.uv[i] = self.f[i][::-1], self.uv[i][::-1]
        return self

    def smooth(self, levels=1):
        """Subdivide in Blender. The chart of a face travels as its material number."""
        names = sorted(set(self.chart))
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([tuple(p) for p in self.p], [], self.f)
        mesh.uv_layers.new().data.foreach_set("uv", np.concatenate(self.uv).ravel())
        for _ in names:
            mesh.materials.append(None)
        mesh.polygons.foreach_set("material_index", [names.index(c) for c in self.chart])
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        sub = obj.modifiers.new("Sub", "SUBSURF")
        sub.levels, sub.uv_smooth, sub.boundary_smooth = levels, "NONE", "ALL"
        done = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        out = Part(self.name)
        out.p = [np.array(v.co) for v in done.vertices]
        uv = np.empty(len(done.loops) * 2)
        done.uv_layers[0].data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 2)
        for f in done.polygons:
            out.face(f.vertices, uv[f.loop_start:f.loop_start + f.loop_total], names[f.material_index])
        bpy.data.objects.remove(obj)
        return out

    def normals(self):
        """Soft normals from the faces."""
        p, n = np.array(self.p), np.zeros((len(self.p), 3))
        for f in self.f:
            k = np.cross(p[f[2]] - p[f[0]], p[f[-1]] - p[f[1]])
            n[list(f)] += k
        return unit(n)

    def triangles(self):
        return sum(len(f) - 2 for f in self.f)


def bridge(part, hole, ring, uv_rows, chart):
    """Quads between a hole in a cage and a ring of as many points, with the turn that twists least."""
    p = np.array(part.p)
    hole, ring, n = list(hole), list(ring), len(ring)
    best = min(((sum(length(p[hole[i]] - p[ring[(s * i + k) % n]]) for i in range(n)), s, k) for s in (1, -1) for k in range(n)))
    _, s, k = best
    for i in range(n):
        j = (i + 1) % n
        a, b = (s * i + k) % n, (s * j + k) % n
        va, vb = a / n, b / n
        if abs(va - vb) > .5:
            va, vb = (va or 1.0), (vb or 1.0)
        part.face((hole[i], hole[j], ring[b], ring[a]), [(uv_rows[0], va), (uv_rows[0], vb), (uv_rows[1], vb), (uv_rows[1], va)], chart)


def relax(part, where, rounds=3, amount=.4):
    """Even out the points picked by `where`."""
    near = [set() for _ in part.p]
    for f in part.f:
        for i, c in enumerate(f):
            near[c].update((f[i - 1], f[(i + 1) % len(f)]))
    p = np.array(part.p)
    for _ in range(rounds):
        q = p.copy()
        for i in where:
            q[i] = p[i] * (1 - amount) + p[list(near[i])].mean(0) * amount
        p = q
    part.p = list(p)


# ---------- fur ----------

FUR = dict(coarse=False)  # coarse: every lock with one segment instead of three, for the version far away
LEAF = ((0, .62, .5), (.26, 1.0, 1.0), (.54, .86, .85), (.80, .46, .5))


def clump(part, root, way, tip, size, width, up, chart="fur", tile=0, tiles=8, thick=.3, sink=.014, leaf=LEAF, shade=None, rim_up=True):
    """One lock: a wedge with a ridge on top and a flat underside, a thick sunk root and a sharp tip.
    It leaves the root along `way` and ends along `tip`. up: the direction of the skin. shade(points) -> normals of a calm hull."""
    root, way, tip, up = np.asarray(root, float), unit(way), unit(tip), unit(up)
    a = root - up * sink
    b = a + way * size * .5
    end = b + tip * size * .5
    at = lambda t: a * (1 - t) ** 2 + b * 2 * t * (1 - t) + end * t * t  # noqa: E731
    run = lambda t: unit(2 * (1 - t) * (b - a) + 2 * t * (end - b))  # noqa: E731
    if FUR["coarse"]:
        leaf = ((0, leaf[0][1], leaf[0][2]), (.48, .95, .9))
    start = len(part.p)
    mid, own = [], []
    for t, w, h in leaf:
        c, d = at(t), run(t)
        side = unit(np.cross(d, up))
        top = unit(np.cross(side, d))
        part.p += [c - side * width * w / 2 - top * width * thick * h * .35, c + top * width * thick * h, c + side * width * w / 2 - top * width * thick * h * .35]
        own += [unit(top - side * .8), top, unit(top + side * .8)]
        mid.append((side, top))
    part.p.append(end)
    own.append(mid[-1][1])
    rows = len(leaf)
    tipi = start + rows * 3
    # The cool edge lies on the higher side of the lock.
    s = mid[1][0]
    swap = (s[1] < 0) if rim_up else (s[1] > 0)
    u0, u1 = (tile + .03) / tiles, (tile + .97) / tiles
    if swap:
        u0, u1 = u1, u0
    um, dark = (u0 + u1) / 2, (tiles - .5) / tiles
    t = [k[0] for k in leaf] + [1]
    for i in range(rows):
        o, n = start + 3 * i, start + 3 * (i + 1)
        if i < rows - 1:
            part.face((o, o + 1, n + 1, n), [(t[i], u0), (t[i], um), (t[i + 1], um), (t[i + 1], u0)], chart)
            part.face((o + 1, o + 2, n + 2, n + 1), [(t[i], um), (t[i], u1), (t[i + 1], u1), (t[i + 1], um)], chart)
            part.face((o + 2, o, n, n + 2), [(t[i], dark)] * 2 + [(t[i + 1], dark)] * 2, chart)
        else:
            part.face((o, o + 1, tipi), [(t[i], u0), (t[i], um), (1, um)], chart)
            part.face((o + 1, o + 2, tipi), [(t[i], um), (t[i], u1), (1, um)], chart)
            part.face((o + 2, o, tipi), [(t[i], dark), (t[i], dark), (1, dark)], chart)
    part.locks.append((start, len(part.p), root))
    if shade is not None:
        new = np.array(part.p[start:])
        n = unit(shade(new) + .30 * np.array(own))
        part.n = n if part.n is None else np.r_[part.n, n]


# ---------- the picture ----------

class Atlas:
    def __init__(self, size=1024):
        self.size, self.charts = size, {}

    def chart(self, name, w, h, paint):
        """paint(place, normal, u, v) -> rgb 0..1 for each texel; place is None for charts without a shape (2D paint)."""
        self.charts[name] = dict(w=w, h=h, paint=paint)

    def pack(self, gap=4):
        x = y = row = gap
        for c in sorted(self.charts.values(), key=lambda c: -c["h"]):
            if x + c["w"] + gap > self.size:
                x, y, row = gap, y + row + gap, 0
            c["x"], c["y"] = x, y
            x, row = x + c["w"] + gap, max(row, c["h"])
        self.used = y + row
        if self.used > self.size:
            raise RuntimeError(f"atlas is full: {self.used}")

    def place(self, part):
        """Corner places in the whole picture."""
        out = []
        for uv, name in zip(part.uv, part.chart):
            c = self.charts[name]
            out.append((uv * [c["w"], c["h"]] + [c["x"], c["y"]]) / self.size)
        return out

    def paint(self, parts):
        image = np.full((self.size, self.size, 3), .25)
        tris = {k: [] for k in self.charts}
        for part in parts:
            p, n = np.array(part.p), part.n
            for f, uv, name in zip(part.f, part.uv, part.chart):
                c = self.charts[name]
                if c.get("flat"):
                    continue
                k = uv * [c["w"], c["h"]]
                for i in range(1, len(f) - 1):
                    q = [f[0], f[i], f[i + 1]]
                    tris[name].append((k[[0, i, i + 1]], p[q], n[q]))
        for name, c in self.charts.items():
            h, w = c["h"], c["w"]
            v, u = np.mgrid[0:h, 0:w]
            u, v = (u + .5) / w, (v + .5) / h
            if tris[name] and not getattr(c["paint"], "flat", False):
                place, normal, known = raster(tris[name], h, w)
                rgb = c["paint"](place.reshape(-1, 3), unit(normal.reshape(-1, 3)), u.ravel(), v.ravel()).reshape(h, w, 3)
            else:
                rgb = c["paint"](None, None, u.ravel(), v.ravel()).reshape(h, w, 3)
            g = 2
            image[c["y"] - g:c["y"] + h + g, c["x"] - g:c["x"] + w + g] = np.pad(rgb, ((g, g), (g, g), (0, 0)), "edge")
        return np.clip(image, 0, 1)


def raster(tris, h, w):
    place, normal, best = np.zeros((h, w, 3)), np.zeros((h, w, 3)), np.full((h, w), -1e9)
    for k, p, n in tris:
        e1, e2 = k[1] - k[0], k[2] - k[0]
        det = e1[0] * e2[1] - e1[1] * e2[0]
        if abs(det) < 1e-6:
            continue
        x0, y0 = np.maximum(np.floor(k.min(0) - 3).astype(int), 0)
        x1, y1 = np.minimum(np.ceil(k.max(0) + 3).astype(int), [w, h])
        if x1 <= x0 or y1 <= y0:
            continue
        y, x = np.mgrid[y0:y1, x0:x1]
        px, py = x + .5 - k[0, 0], y + .5 - k[0, 1]
        b, c = (px * e2[1] - py * e2[0]) / det, (py * e1[0] - px * e1[1]) / det
        s = np.stack([1 - b - c, b, c], -1)
        inside = np.minimum(s.min(-1), 0) * abs(det) / max(length(e1), length(e2), length(e1 - e2))
        take = (inside > best[y0:y1, x0:x1]) & (inside > -3)
        spot = (slice(y0, y1), slice(x0, x1))
        best[spot][take] = inside[take]
        place[spot][take], normal[spot][take] = s[take] @ p, s[take] @ n
    known = best > -1e8
    for step in [(0, 1), (0, -1), (1, 0), (-1, 0)] * 40:
        take = np.roll(known, step, (0, 1)) & ~known
        place[take], normal[take] = np.roll(place, step, (0, 1))[take], np.roll(normal, step, (0, 1))[take]
        known |= take
    return place, normal, known


def rgb(*v):
    return np.array(v, float) / 255


def mix(a, b, k):
    k = np.asarray(k, float)
    return a + (b - a) * (k[..., None] if np.ndim(k) else k)


def stroke(x, y, points, soft):
    """Cover of a drawn line with rows of (x, y, half width)."""
    best = np.full(np.shape(x), -1e9)
    for (ax, ay, ar), (bx, by, br) in zip(points, points[1:]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / max(dx * dx + dy * dy, 1e-12), 0, 1)
        best = np.maximum(best, ar + (br - ar) * t - np.hypot(x - ax - dx * t, y - ay - dy * t))
    return np.clip(best / soft + .5, 0, 1)


def area(x, y, points, soft):
    """Cover of an outlined area with a sharp edge."""
    inside, near = np.zeros(np.shape(x), bool), np.full(np.shape(x), 1e9)
    points = list(points)
    for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / max(dx * dx + dy * dy, 1e-12), 0, 1)
        near = np.minimum(near, np.hypot(x - ax - dx * t, y - ay - dy * t))
        if dy:
            inside ^= ((ay > y) != (by > y)) & (x < ax + dx * (y - ay) / dy)
    return np.clip(np.where(inside, near, -near) / soft + .5, 0, 1)


def teeth(x, seed=0):
    """Uneven fur points, 0 to 1, one for each step of x."""
    dice = np.random.default_rng(seed).random((2, 997))
    i = np.floor(x).astype(int)
    t = x - i
    peak = .25 + .5 * dice[0][i % 997]
    return np.where(t < peak, t / peak, (1 - t) / (1 - peak)) * (.45 + .55 * dice[1][i % 997])


# ---------- out ----------

def joint(p, start, at, end, wide):
    """Share of the bone behind a joint: 0 on the near side, 1 on the far side of the plane that halves the bend."""
    start, at, end = (np.asarray(v, float) for v in (start, at, end))
    return ease(-wide, wide, (p - at) @ unit(unit(at - start) + unit(end - at)))


def gather(parts, atlas):
    """One mesh for the file: a row for each point and picture place, triangles, and `source`, the number of the point in all parts."""
    points, normals, spots, number, start = [], [], [], [], 0
    for part in parts:
        p = np.array(part.p)
        points.append(p)
        normals.append(part.n)
        for f, uv in zip(part.f, atlas.place(part)):
            quad = len(f) == 4 and length(p[f[0]] - p[f[2]]) > length(p[f[1]] - p[f[3]])
            for c in ((0, 1, 3), (1, 2, 3)) if quad else [(0, i, i + 1) for i in range(1, len(f) - 1)]:
                if len({f[k] for k in c}) == 3:
                    number += [f[k] + start for k in c]
                    spots += [uv[k] for k in c]
        start += len(p)
    row, back = np.unique(np.c_[number, np.round(np.array(spots) * 65535)], axis=0, return_inverse=True)
    source = row[:, 0].astype(int)
    return dict(points=np.concatenate(points)[source], normals=unit(np.concatenate(normals))[source], uv=row[:, 1:] / 65535, faces=back.reshape(-1, 3), source=source)


def jpeg(image, path, size, quality=90):
    h = image.shape[0]
    pic = bpy.data.images.new("Base", h, h)
    pic.pixels.foreach_set(np.concatenate([image, np.ones((h, h, 1))], 2)[::-1].astype(np.float32).ravel())
    if size != h:
        pic.scale(size, size)
    pic.file_format = "JPEG"
    pic.filepath_raw = str(path)
    pic.save(filepath=str(path), quality=quality)
    bpy.data.images.remove(pic)
