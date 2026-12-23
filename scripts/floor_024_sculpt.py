"""Solids from distance fields for the floor 24 characters: one skin over shoulder, sleeve and fold, painted in space.

A field takes an (n, 3) array and returns signed distances in metres, negative inside.
"""
import math

import bmesh
import bpy
import numpy as np

from build_floor_024_anime_head import read
from floor_024_kit import Model, spline

STEP = .0008


def length(v):
    return np.sqrt(np.einsum("...i,...i", v, v))


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ball(p, center, radii):
    q = (p - center) / radii
    k = length(q)
    return k * (k - 1) / np.maximum(length(q / radii), 1e-9)


class Path:
    """A limb along a spline of (x, y, z, radius A, radius B). Radius A lies along `flat`."""

    def __init__(self, keys, flat=(1, 0, 0), count=26):
        k = np.asarray(keys, float)
        t = np.r_[0, np.cumsum(length(np.diff(k[:, :3], axis=0)))]
        row = spline(np.c_[t, k], count)
        self.p, self.r, self.long = row[:, :3], row[:, 3:5], t[-1]
        self.t = np.linspace(0, t[-1], count)
        d = np.gradient(self.p, axis=0)
        self.d = d / length(d)[:, None]
        side = np.asarray(flat, float) - self.d * (self.d @ np.asarray(flat, float))[:, None]
        self.side = side / length(side)[:, None]
        self.up = np.cross(self.d, self.side)

    def near(self, p):
        """Along the path in metres, offset along side and up, over the end, and both radii."""
        a, b = self.p[:-1], self.p[1:] - self.p[:-1]
        k = np.clip(np.einsum("nmi,mi->nm", p[:, None] - a, b) / np.einsum("mi,mi->m", b, b), 0, 1)
        away = length(p[:, None] - a - b * k[..., None])
        i = np.argmin(away, 1)
        n = np.arange(len(p))
        s = k[n, i][:, None]

        def at(v):
            return v[i] * (1 - s) + v[i + 1] * s
        q = p - at(self.p)
        dot = lambda v: np.einsum("ni,ni->n", q, at(v))  # noqa: E731
        return at(self.t[:, None])[:, 0], dot(self.side), dot(self.up), dot(self.d), at(self.r)

    def __call__(self, p):
        _, a, b, over, r = self.near(p)
        size = np.sqrt(a * a + b * b + over * over)
        rho = np.sqrt((a / r[:, 0]) ** 2 + (b / r[:, 1]) ** 2 + (over / r.min(1)) ** 2)
        return np.where(rho < 1e-6, -r.min(1), size * (1 - 1 / np.maximum(rho, 1e-6)))


class Loft:
    """Level sections of (z, cx, cy, half width, front depth, back depth)."""

    def __init__(self, keys, power=2.2):
        k = np.asarray(sorted(keys), float)
        self.z, self.row, self.power = np.linspace(k[0, 0], k[-1, 0], 90), spline(k, 90), power

    def __call__(self, p):
        cx, cy, w, f, b = (np.interp(p[:, 2], self.z, c) for c in self.row.T)
        x, y = p[:, 0] - cx, p[:, 1] - cy
        rho = ((np.abs(x) / w) ** self.power + (np.abs(y) / np.where(y < 0, f, b)) ** self.power) ** (1 / self.power)
        side = np.hypot(x, y)
        d = np.where(rho < 1e-6, -np.minimum(w, f), side * (1 - 1 / np.maximum(rho, 1e-6)))
        return smax(d, np.maximum(self.z[0] - p[:, 2], p[:, 2] - self.z[-1]), .012)


def rough(p, scale, seed=0):
    """Smooth noise in space, about -1 to 1."""
    out = np.zeros(len(p))
    dice = np.random.default_rng(seed)
    for k, amount in ((1, .55), (1.9, .3), (3.7, .15)):
        for _ in range(3):
            d = dice.normal(size=3)
            out += amount / 1.7 * np.sin(p @ (d / np.linalg.norm(d)) * scale * k + dice.random() * 6.28
                                         + 1.3 * np.sin(p @ dice.normal(size=3) * scale * k * .6))
    return out


def ridge(phase):
    """Cloth folds: narrow crests and wide valleys."""
    return (.5 + .5 * np.cos(phase)) ** 2 - .375


def gradient(f, p, h=STEP):
    g = np.stack([f(p + e) - f(p - e) for e in np.eye(3) * h], 1)
    return g / np.maximum(length(g), 1e-9)[:, None]


def settle(f, p, rounds=3):
    for _ in range(rounds):
        p = p - gradient(f, p) * np.clip(f(p), -.01, .01)[:, None]
    return p


def nets(f, low, high, cell, chunk=40000):
    """Surface nets: one vertex a cell, moved onto the surface. Returns vertices and quads."""
    axes = [np.arange(a, b + cell, cell) for a, b in zip(low, high)]
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1)
    size = grid.shape[:3]
    flat = grid.reshape(-1, 3)
    d = np.concatenate([f(flat[i:i + chunk]) for i in range(0, len(flat), chunk)]).reshape(size)
    total, count = np.zeros(tuple(n - 1 for n in size) + (3,)), np.zeros(tuple(n - 1 for n in size))
    crossed = []
    for axis in range(3):
        a = [slice(None)] * 3
        b = [slice(None)] * 3
        a[axis], b[axis] = slice(0, -1), slice(1, None)
        da, db = d[tuple(a)], d[tuple(b)]
        cut = (da < 0) != (db < 0)
        i = np.argwhere(cut)
        k = (da / np.where(da == db, 1, da - db))[cut]
        at = grid[tuple(a)][cut] + np.eye(3)[axis] * (k * cell)[:, None]
        crossed.append((axis, i, da[cut] < 0))
        u, v = [n for n in range(3) if n != axis]
        for du in (0, 1):
            for dv in (0, 1):
                j = i.copy()
                j[:, u] -= du
                j[:, v] -= dv
                ok = np.all((j >= 0) & (j < np.array(size) - 1), 1)
                np.add.at(total, tuple(j[ok].T), at[ok])
                np.add.at(count, tuple(j[ok].T), 1)
    used = count > 0
    index = np.full(used.shape, -1)
    index[used] = np.arange(used.sum())
    verts = total[used] / count[used][:, None]
    quads = []
    for axis, i, inside in crossed:
        u, v = (axis + 1) % 3, (axis + 2) % 3
        corner = []
        for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1)):
            j = i.copy()
            j[:, u] -= du
            j[:, v] -= dv
            corner.append(index[tuple(np.clip(j, 0, np.array(used.shape) - 1).T)])
        q = np.stack(corner, 1)
        q[~inside] = q[~inside][:, ::-1]
        quads.append(q[(q >= 0).all(1)])
    quads = np.concatenate(quads)
    for _ in range(2):
        # Even out the cells along the surface, then back onto it.
        near, n = np.zeros_like(verts), np.zeros(len(verts))
        for a in range(4):
            for b in (1, 3):
                np.add.at(near, quads[:, a], verts[quads[:, (a + b) % 4]])
                np.add.at(n, quads[:, a], 1)
        verts = settle(f, verts * .5 + near / np.maximum(n, 1)[:, None] * .5)
    a, b, c = (verts[quads[:, i]] for i in (0, 1, 2))
    out = np.einsum("ni,ni->n", np.cross(b - a, c - a), gradient(f, (a + c) / 2)) < 0
    quads[out] = quads[out][:, ::-1]
    return verts, quads


# ---------- faces from a ready head ----------

class Warp:
    """Moves space so that every landmark lands on its target, as smoothly as a thin plate. Both sides move alike.
    pairs: rows of (x, y, z, to x, to y, to z) on the left side or on the middle (x = 0)."""

    def __init__(self, pairs):
        a = np.asarray(pairs, float)
        side = a[np.abs(a[:, 0]) > 1e-6]
        a = np.r_[a, side * [-1, 1, 1, -1, 1, 1]]
        self.at, n = a[:, :3], len(a)
        m = np.zeros((n + 4, n + 4))
        m[:n, :n] = length(self.at[:, None] - self.at[None])
        m[:n, n:] = np.c_[np.ones(n), self.at]
        m[n:, :n] = m[:n, n:].T
        self.pull = np.linalg.solve(m, np.r_[a[:, 3:], np.zeros((4, 3))])

    def __call__(self, p):
        p = np.asarray(p, float)
        return np.c_[length(p[:, None] - self.at[None]), np.ones(len(p)), p] @ self.pull


def ready_head(path):
    """{part: (points, faces, {shape: points})} of a head written by build_floor_024_anime_head.py, with -Y in front."""
    info, values = read(path)
    out = {}
    for mesh in info["meshes"]:
        part = mesh["primitives"][0]
        turned = lambda v: np.c_[-v[:, 0], v[:, 2], v[:, 1]].astype(float)  # noqa: E731
        points = turned(values(part["attributes"]["POSITION"]))
        shapes = {k: points + turned(values(t["POSITION"])) for k, t in zip(mesh["extras"]["targetNames"], part["targets"])}
        out[mesh["name"]] = points, values(part["indices"]).reshape(-1, 3).astype(int), shapes
    return out


def egg(points, centre, radii):
    """Directions out of an egg: light falls on a face as on one plain, round shape."""
    n = (points - centre) / np.square(radii)
    return n / length(n)[:, None]


def stroke(x, y, points, soft=.5):
    """How much a drawn line covers each spot. points: (x, y, half width)."""
    best = np.full(np.shape(x), -1e9)
    for (ax, ay, ar), (bx, by, br) in zip(points, points[1:]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        best = np.maximum(best, ar + (br - ar) * t - np.hypot(x - ax - dx * t, y - ay - dy * t))
    return np.clip(best / soft * .5 + .5, 0, 1)


def area(x, y, points, soft=.5):
    """How much an outlined area covers each spot."""
    inside, near = np.zeros(np.shape(x), bool), np.full(np.shape(x), 1e9)
    for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1)
        near = np.minimum(near, np.hypot(x - ax - dx * t, y - ay - dy * t))
        if dy:
            inside ^= ((ay > y) != (by > y)) & (x < ax + dx * (y - ay) / dy)
    return np.clip(np.where(inside, near, -near) / soft * .5 + .5, 0, 1)


class Sculpt(Model):
    """A Model that also takes solids. Grids and solids share the atlas, the shadow bake and the material."""

    def __init__(self, name, **kw):
        super().__init__(name, halve_color=True, **kw)
        self.solids, self.extra, self.unshaded = [], [], []

    def solid(self, f, low, high, cell, paint, px, weight, keep=None, most=None, chart=None):
        """paint(points, normals) -> (rgb, height, roughness, metal) for each texel. keep(points) drops hidden parts.
        most: thin the mesh out to so many triangles, for shapes finer than the cell would allow.
        chart: corners of a face -> their place on the picture, instead of an automatic unwrap."""
        verts, quads = nets(f, low, high, cell)
        if keep is not None:
            quads = quads[keep(verts)[quads].any(1)]
            used, quads = np.unique(quads, return_inverse=True)
            verts, quads = verts[used], quads.reshape(-1, 4)
        mesh = bpy.data.meshes.new("solid")
        mesh.from_pydata(verts.tolist(), [], quads.tolist())
        mesh.polygons.foreach_set("use_smooth", [True] * len(quads))
        obj = bpy.data.objects.new("solid", mesh)
        bpy.context.scene.collection.objects.link(obj)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        if most:
            # Edges of no length make the modifier run for ever.
            clean = bmesh.new()
            clean.from_mesh(mesh)
            bmesh.ops.remove_doubles(clean, verts=clean.verts, dist=cell * .12)
            bmesh.ops.triangulate(clean, faces=clean.faces)
            bmesh.ops.dissolve_degenerate(clean, edges=clean.edges, dist=cell * .05)
            clean.to_mesh(mesh)
            clean.free()
            thin = obj.modifiers.new("Thin", "DECIMATE")
            thin.ratio = min(1, most / len(mesh.polygons))
            bpy.ops.object.modifier_apply(modifier="Thin")
            mesh = obj.data
            verts = np.array([v.co for v in mesh.vertices], float)
        corners = [tuple(p.vertices) for p in mesh.polygons]
        if chart:
            mesh.uv_layers.new().data.foreach_set("uv", np.concatenate([chart(verts[list(c)]) for c in corners]).ravel())
        else:
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.008, area_weight=.4)
            bpy.ops.object.mode_set(mode="OBJECT")
        uv = np.empty(len(mesh.loops) * 2)
        mesh.uv_layers[0].data.foreach_get("uv", uv)
        low2, high2 = uv.reshape(-1, 2).min(0), uv.reshape(-1, 2).max(0)
        uv = (uv.reshape(-1, 2) - low2) / (high2 - low2)
        normal = np.empty(len(verts) * 3)
        mesh.vertices.foreach_get("normal", normal)
        part = dict(mesh=mesh, corners=corners, obj=obj, uv=uv, rect=len(self.rects), weight=weight(verts))
        self.solids.append(part)
        self.rects.append(dict(w=int(px[0]), h=int(px[1]),
                               paint=lambda h, w: self._texels(f, verts, normal.reshape(-1, 3), corners, uv, paint, h, w)))

    def skin(self, points, faces, chart, paint, px, weight, shapes=None, normal=None):
        """A ready mesh. chart: points -> flat places, paint(points, normals) as for solid, shapes: {key: moved points},
        normal: directions to shade with. Its paint is drawn light and dark, so the shadow bake leaves it alone."""
        points, faces = np.asarray(points, float), np.asarray(faces)
        mesh = bpy.data.meshes.new("skin")
        mesh.from_pydata(points.tolist(), [], faces.tolist())
        mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
        obj = bpy.data.objects.new("skin", mesh)
        bpy.context.scene.collection.objects.link(obj)
        flat = chart(points)[faces].reshape(-1, 2)
        flat = (flat - flat.min(0)) / (flat.max(0) - flat.min(0))
        mesh.uv_layers.new().data.foreach_set("uv", flat.ravel())
        for name, moved in (shapes or {}).items():
            if not mesh.shape_keys:
                obj.shape_key_add(name="Basis")
            obj.shape_key_add(name=name, from_mix=False).data.foreach_set("co", np.asarray(moved, float).ravel())
        if normal is None:
            normal = np.empty(points.size)
            mesh.vertices.foreach_get("normal", normal)
            normal = normal.reshape(-1, 3)
        else:
            mesh.normals_split_custom_set_from_vertices(normal.tolist())
        corners = [tuple(f) for f in faces.tolist()]
        self.unshaded.append(len(self.rects))
        self.solids.append(dict(mesh=mesh, corners=corners, obj=obj, uv=flat, rect=len(self.rects), weight=weight(points)))
        self.rects.append(dict(w=int(px[0]), h=int(px[1]), paint=lambda h, w: self._texels(None, points, normal, corners, flat, paint, h, w)))

    def _texels(self, f, verts, normal, faces, uv, paint, h, w):
        place, smooth = np.zeros((h, w, 3)), np.zeros((h, w, 3))
        du, dv = np.zeros((h, w, 3)), np.zeros((h, w, 3))
        found = np.zeros((h, w), bool)
        triangles, at = [], 0
        for face in faces:
            k = uv[at:at + len(face)] * [w, h]
            at += len(face)
            triangles += [(np.array(face)[[0, i, i + 1]], k[[0, i, i + 1]]) for i in range(1, len(face) - 1)]
        for margin in (3.0, .0):
            for q, k in triangles:
                x0, y0 = np.maximum(np.floor(k.min(0) - margin - 1).astype(int), 0)
                x1, y1 = np.minimum(np.ceil(k.max(0) + margin + 1).astype(int), [w, h])
                e1, e2 = k[1] - k[0], k[2] - k[0]
                det = e1[0] * e2[1] - e1[1] * e2[0]
                if abs(det) < 1e-9 or x1 <= x0 or y1 <= y0:
                    continue
                y, x = np.mgrid[y0:y1, x0:x1]
                px, py = x + .5 - k[0, 0], y + .5 - k[0, 1]
                b = (px * e2[1] - py * e2[0]) / det
                c = (py * e1[0] - px * e1[1]) / det
                slack = margin * max(length(e1), length(e2), length(e1 - e2)) / abs(det) + 1e-6
                ok = (b >= -slack) & (c >= -slack) & (b + c <= 1 + slack)
                if not ok.any():
                    continue
                s = np.stack([1 - b - c, b, c], -1)[ok]
                where = (slice(y0, y1), slice(x0, x1))
                P, N = verts[q], normal[q]
                place[where][ok], smooth[where][ok], found[where][ok] = s @ P, s @ N, True
                du[where][ok] = ((P[1] - P[0]) * e2[1] - (P[2] - P[0]) * e1[1]) / det
                dv[where][ok] = ((P[2] - P[0]) * e1[0] - (P[1] - P[0]) * e2[0]) / det
        n = smooth[found]
        n /= np.maximum(length(n), 1e-9)[:, None]
        p, fine = place[found], n
        if f:
            p = np.concatenate([settle(f, part, 2) for part in np.array_split(p, 1 + len(p) // 60000)])
            fine = np.concatenate([gradient(f, part) for part in np.array_split(p, 1 + len(p) // 60000)])
        color, height, rough_, metal = paint(p, fine)
        t, b = du[found], dv[found]
        t, b = (v - n * np.einsum("ni,ni->n", v, n)[:, None] for v in (t, b))
        t, b = (v / np.maximum(length(v), 1e-9)[:, None] for v in (t, b))
        local = np.stack([np.einsum("ni,ni->n", fine, v) for v in (t, b, n)], 1)
        local[:, 2] = np.maximum(local[:, 2], .15)

        # A texel that no face claims takes the paint of its nearest neighbour, or a sliver of a face shows as a speck.
        near, known = np.indices((h, w)), found.copy()
        for step in [(0, 1), (0, -1), (1, 0), (-1, 0)] * 24:
            take = np.roll(known, step, (0, 1)) & ~known
            near[:, take] = np.roll(near, step, (1, 2))[:, take]
            known |= take
        near = tuple(near)

        def spread(v, empty):
            out = np.full((h, w) + np.shape(v)[1:], empty, float)
            out[found] = v
            return out[near]
        return (spread(color, .5), spread(np.broadcast_to(height, len(p)), 0), spread(np.broadcast_to(rough_, len(p)), .8),
                spread(np.broadcast_to(metal, len(p)), 0), spread(local, 0) + (~known)[:, :, None] * [0, 0, 1])

    def pack(self):
        turned = {}
        for i, r in enumerate(self.rects):
            plain = r["paint"]

            def paint(h, w, plain=plain, i=i):
                got = plain(h, w)
                if len(got) == 5:
                    turned[i] = got[4]
                return got[:4]
            r["paint"] = paint
        super().pack()
        for i, normal in turned.items():
            r = self.rects[i]
            where = (slice(r["y"], r["y"] + r["h"]), slice(r["x"], r["x"] + r["w"]))
            small = self.bump[where][:, :, :3] * 2 - 1
            n = np.stack([normal[..., 0] / normal[..., 2] + small[..., 0] / small[..., 2],
                          normal[..., 1] / normal[..., 2] + small[..., 1] / small[..., 2], np.ones(normal.shape[:2])], 2)
            self.bump[where][:, :, :3] = n / length(n)[:, :, None] * .5 + .5

    def _object(self, name, parts, origin):
        obj = super()._object(name, parts, origin)
        if name != "Body":
            return obj
        for part in self.solids:
            r, mesh, solid = self.rects[part["rect"]], part["mesh"], part["obj"]
            uv = (part["uv"] * [r["w"], r["h"]] + [r["x"], r["y"]]) / self.size
            mesh.uv_layers[0].data.foreach_set("uv", uv.ravel())
            mesh.uv_layers[0].name = "UVMap"
            mesh.materials.append(self.material)
            for bone, value in part["weight"].items():
                group = solid.vertex_groups.new(name=bone)
                for i in np.flatnonzero(value > 1e-3):
                    group.add([int(i)], float(value[i]), "REPLACE")
            self.extra.append(solid)
        return obj

    def _bake(self, objects, samples):
        shade = super()._bake(objects + self.extra, samples)
        blinks = [o.data.shape_keys.key_blocks["Blink"] for o in objects if o.data.shape_keys and "Blink" in o.data.shape_keys.key_blocks]
        if blinks:
            # The eye shades the lid behind it. With the eyes shut that lid is seen in full light.
            for key in blinks:
                key.value = 1
            shade = np.maximum(shade, super()._bake(objects + self.extra, samples))
            for key in blinks:
                key.value = 0
        for i in self.unshaded:
            r = self.rects[i]
            shade[r["y"] - 6:r["y"] + r["h"] + 6, r["x"] - 6:r["x"] + r["w"] + 6] = 1
        return shade

    def build(self, origins=None, **kw):
        objects = super().build(origins, **kw)
        bpy.ops.object.select_all(action="DESELECT")
        for o in [objects["Body"]] + self.extra:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objects["Body"]
        bpy.ops.object.join()
        return objects
