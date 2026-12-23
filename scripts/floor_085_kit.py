"""Shared pieces for the creatures of floor 85: tubes, lathes and lumps as numpy parts, skin weights from bone axes, painting
helpers and the file. Axes as in glTF: X to the creature's left, Y up, +Z forward, metres. Runs inside Blender, which only
writes the JPEG; the shapes, weights and clips are plain numpy (floor_024_creature / floor_024_rig)."""
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from floor_024_creature import Atlas, Part, gather, jpeg, length, unit  # noqa: E402,F401
from floor_024_rig import FPS, Pose, Rig, four, skinned, write_glb  # noqa: E402,F401

TAU = 2 * np.pi
LOD = dict(k=1.0)  # share of rings and rows; the far version is built with less


def count(n, least=3):
    return max(least, int(round(n * LOD["k"])))


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------- paths ----------

def spline(points, n=None, step=None):
    """Catmull-Rom through the points, laid out again at even lengths: n rows, or a row every `step` metres."""
    p = np.asarray(points, float)
    q = np.r_[[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]]
    dense = []
    for i in range(len(p) - 1):
        a, b, c, d = q[i:i + 4]
        for t in np.linspace(0, 1, 32, endpoint=False):
            dense.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    dense = np.array(dense + [p[-1]])
    s = np.r_[0, np.cumsum(length(np.diff(dense, axis=0)))]
    if n is None:
        n = max(2, int(round(s[-1] / step)) + 1)
    t = np.linspace(0, s[-1], n)
    return np.stack([np.interp(t, s, dense[:, k]) for k in range(3)], 1)


def frames(path, up=None):
    """Tangent, up (N) and side (B = T x N) of every row. up: one vector, one a row, or None for the least twist."""
    path = np.asarray(path, float)
    t = unit(np.gradient(path, axis=0))
    if up is None:
        ref = np.array([0, 1.0, 0]) if abs(t[0, 1]) < .95 else np.array([0, 0, 1.0])
        n = [unit(ref - t[0] * (ref @ t[0]))]
        for i in range(1, len(t)):
            n.append(unit(n[-1] - t[i] * (n[-1] @ t[i])))
        n = np.array(n)
    else:
        u = np.broadcast_to(np.asarray(up, float), path.shape)
        n = unit(u - t * np.einsum("ij,ij->i", u, t)[:, None])
    return t, n, np.cross(t, n)


# ---------- shapes ----------

def new(name):
    part = Part(name)
    part.axis, part.bones, part.soft = [], [], .3
    return part


def tube(name, path, radius, around, chart, up=None, caps=(True, True), shape=None, u=None, repeat=None, bulge=.45, v=(0, 1)):
    """Rings round a path. radius per row: (m,) or (m, 2) = (towards up, towards the side). shape(theta, row) -> scale of each
    point of a ring. u: chart place of each row; repeat: metres a chart length, the chart starts again after it.
    The ring starts on the up side (v = 0), the side B is at v = .25. Faces look outwards."""
    path = np.asarray(path, float)
    m, n = len(path), around
    T, N, B = frames(path, up)
    r = np.asarray(radius, float)
    r = np.full((m, 2), float(r)) if r.ndim == 0 else (np.c_[r, r] if r.ndim == 1 else r)
    th = np.arange(n) / n * TAU
    part = new(name)
    run = np.r_[0, np.cumsum(length(np.diff(path, axis=0)))]
    part.s = []
    for i in range(m):
        k = np.reshape(shape(th, i), (-1, 1)) if shape else 1.0
        ring = path[i] + (np.outer(np.cos(th), N[i]) * r[i, 0] + np.outer(np.sin(th), B[i]) * r[i, 1]) * k
        part.p += list(ring)
        part.axis += [path[i]] * n
        part.s += [run[i]] * n
    if u is None:
        s = np.r_[0, np.cumsum(length(np.diff(path, axis=0)))]
        u = s / s[-1] if repeat is None else s / repeat
    u = np.asarray(u, float)
    va, vb = v
    for i in range(m - 1):
        lo = np.floor(u[i] + 1e-6) if repeat else 0.0
        ua, ub = u[i] - lo, min(u[i + 1] - lo, 1.0)
        for j in range(n):
            k = (j + 1) % n
            a, b = va + (vb - va) * j / n, va + (vb - va) * (j + 1) / n
            part.face((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j), [(ua, a), (ua, b), (ub, b), (ub, a)], chart)
    for end, i in ((0, 0), (1, m - 1)):
        if not caps[end]:
            continue
        sign = 1 if end else -1
        c = part.point(path[i] + T[i] * sign * bulge * r[i].min())
        part.axis.append(path[i])
        part.s.append(run[i])
        uu = np.clip(u[i] - (np.floor(u[i] - 1e-6) if repeat and end else (np.floor(u[i] + 1e-6) if repeat else 0)), 0, 1)
        for j in range(n):
            a, b = i * n + j, i * n + (j + 1) % n
            corners = (a, b, c) if end else (b, a, c)
            va_, vb_ = va + (vb - va) * j / n, va + (vb - va) * (j + 1) / n
            uvs = [(uu, va_), (uu, vb_), (uu, (va_ + vb_) / 2)] if end else [(uu, vb_), (uu, va_), (uu, (va_ + vb_) / 2)]
            part.face(corners, uvs, chart)
    return part


def lathe(name, profile, around, chart, centre=(0, 0, 0), axes=np.eye(3), shape=None, u=None, v=(0, 1), lift=None):
    """Rings about the local up axis. profile: rows (radius, height) from the top down; a radius of 0 is one point.
    axes: columns are the local x, up, z in the world. shape(theta, row) -> scale of the radius. Faces look outwards."""
    profile = np.asarray(profile, float)
    m, n = len(profile), around
    th = np.arange(n) / n * TAU
    centre, axes = np.asarray(centre, float), np.asarray(axes, float)
    part, index = new(name), []
    for i, (rad, h) in enumerate(profile):
        mid = centre + axes[:, 1] * h
        if rad < 1e-9:
            index.append([part.point(mid)] * n)
            part.axis.append(mid)
            continue
        k = shape(th, i) if shape else np.ones(n)
        ring = mid + (np.outer(np.cos(th) * k, axes[:, 0]) + np.outer(np.sin(th) * k, axes[:, 2])) * rad
        if lift is not None:
            ring = ring + np.outer(lift(th, i), axes[:, 1])
        index.append(list(range(len(part.p), len(part.p) + n)))
        part.p += list(ring)
        part.axis += [mid] * n
    if u is None:
        s = np.r_[0, np.cumsum(np.hypot(np.diff(profile[:, 0]), np.diff(profile[:, 1])))]
        u = s / max(s[-1], 1e-9)
    va, vb = v
    for i in range(m - 1):
        for j in range(n):
            k = (j + 1) % n
            a, b = va + (vb - va) * j / n, va + (vb - va) * (j + 1) / n
            c = (index[i][j], index[i][k], index[i + 1][k], index[i + 1][j])
            uv = [(u[i], a), (u[i], b), (u[i + 1], b), (u[i + 1], a)]
            keep = [t for t in range(4) if c[t] not in [c[s] for s in range(t)]]
            if len(keep) >= 3:
                part.face([c[t] for t in keep], [uv[t] for t in keep], chart)
    return part


def rope(name, keys, radius, around, chart, rep=1.0, step=.1, up=None, caps=(False, True), shape=None, bulge=.45):
    """A tube through key points. radius(t) for t from 0 to 1 gives (m,) or (m, 2). The chart starts again about every `rep`
    metres, with a row on every start. shape(theta, t) -> scale of the ring points."""
    path = spline(keys, step=step / max(LOD["k"], .2) ** .7)
    total = np.r_[0, np.cumsum(length(np.diff(path, axis=0)))][-1]
    reps = max(1, int(round(total / rep)))
    per = max(1, int(round((len(path) - 1) / reps)))
    rows = per * reps + 1
    path = spline(keys, n=rows)
    t = np.linspace(0, 1, rows)
    part = tube(name, path, radius(t), around, chart, up=up, caps=caps, shape=(lambda th, i: shape(th, t[i])) if shape else None,
                u=np.linspace(0, reps, rows), repeat=1.0, bulge=bulge)
    part.path = path
    return part


def facet(part):
    """Every face gets points of its own, so the shading breaks at every edge (cut stone)."""
    out = new(part.name)
    for f, uv, ch in zip(part.f, part.uv, part.chart):
        base = len(out.p)
        out.p += [part.p[c] for c in f]
        out.axis += [part.axis[c] for c in f]
        if hasattr(part, "s") and part.s:
            out.s = getattr(out, "s", []) + [part.s[c] for c in f]
        out.f.append(tuple(range(base, base + len(f))))
        out.uv.append(uv)
        out.chart.append(ch)
    out.bones, out.soft = part.bones, part.soft
    return out


def aim2(rest, now, rest_side, now_side):
    """World rotation that turns the rest direction to `now` and the rest hinge to the hinge now."""
    def frame(d, s):
        d = unit(d)
        s = unit(s - d * (d @ s))
        return np.c_[s, d, np.cross(s, d)]
    return frame(now, now_side) @ frame(rest, rest_side).T


def lump(name, centre, radii, around, rows, chart, axes=np.eye(3), wobble=None):
    """A closed egg. radii: (x, up, z) in the local axes. wobble(theta, row) -> scale."""
    a = np.linspace(0, np.pi, rows)
    prof = np.c_[np.sin(a), np.cos(a)]
    part = lathe(name, prof, around, chart, centre, np.asarray(axes, float) @ np.diag(radii), shape=wobble)
    return part


def slab(name, outline, thick, chart, up=(0, 1, 0)):
    """A thin closed plate from an outline (rows of 3D points round the edge), `thick` through along `up`.
    The upper face takes v < .5 of the chart, the lower v > .5, both as seen from above."""
    o = np.asarray(outline, float)
    up = unit(np.asarray(up, float))
    c = o.mean(0)
    part, n = new(name), len(o)
    e1 = unit(o[0] - c - up * ((o[0] - c) @ up))
    e2 = np.cross(up, e1)
    x, y = (o - c) @ e1, (o - c) @ e2
    span = max(np.abs(x).max(), np.abs(y).max(), 1e-6)
    uv = np.c_[.5 + x / span * .49, .25 + y / span * .245]
    top = [part.point(p + up * thick / 2) for p in o]
    bot = [part.point(p - up * thick / 2) for p in o]
    ct, cb = part.point(c + up * thick * .6), part.point(c - up * thick * .6)
    part.axis += [c] * (2 * n + 2)
    low = [0, .5]
    for j in range(n):
        k = (j + 1) % n
        part.face((top[j], top[k], ct), [uv[j], uv[k], (.5, .25)], chart)
        part.face((bot[k], bot[j], cb), [uv[k] + low, uv[j] + low, (.5, .75)], chart)
        part.face((top[j], bot[j], bot[k], top[k]), [uv[j], uv[j] + low, uv[k] + low, uv[k]], chart)
    return orient(part, c)


def orient(part, centre):
    """Turn every face that looks towards `centre` (for plates and other shapes that are round enough)."""
    p = np.array(part.p)
    for i, f in enumerate(part.f):
        q = p[list(f)]
        nrm = np.cross(q[1] - q[0], q[-1] - q[0])
        if len(f) == 4:
            nrm = np.cross(q[2] - q[0], q[3] - q[1])
        if nrm @ (q.mean(0) - centre) < 0:
            part.f[i], part.uv[i] = f[::-1], part.uv[i][::-1]
    return part


def join(name, parts):
    out = new(name)
    for p in parts:
        base = len(out.p)
        out.p += list(p.p)
        out.axis += list(p.axis)
        out.f += [tuple(c + base for c in f) for f in p.f]
        out.uv += list(p.uv)
        out.chart += list(p.chart)
    return out


def moved(part, R=np.eye(3), t=(0, 0, 0), s=1.0):
    p = (np.array(part.p) * s) @ np.asarray(R).T + t
    a = (np.array(part.axis) * s) @ np.asarray(R).T + t
    part.p, part.axis = list(p), list(a)
    return part


def mirror(part, name=None):
    """The same part on the other side of x = 0, faces turned."""
    out = new(name or part.name)
    out.p = [q * [-1, 1, 1] for q in part.p]
    out.axis = [q * [-1, 1, 1] for q in part.axis]
    out.f = [f[::-1] for f in part.f]
    out.uv = [u[::-1] for u in part.uv]
    out.chart = list(part.chart)
    out.bones = [flip_side(b) for b in part.bones]
    out.soft = part.soft
    return out


def bind(part, bones, soft=.3):
    part.bones, part.soft = list(bones), soft
    return part


def flip_side(name):
    return name[:-1] + {"L": "R", "R": "L"}[name[-1]] if name[-1:] in ("L", "R") else name


# ---------- skin ----------

def segment_distance(p, a, c):
    d = c - a
    t = np.clip(((p - a) @ d) / max(d @ d, 1e-12), 0, 1)
    return length(p - a - t[:, None] * d)


def weights(parts, rig, tips):
    """{joint: weight of every point of all parts}. A part with one bone is rigid on it; with more, each point follows
    the bones whose axes (joint to tip) lie nearest to the axis point under it, softened over part.soft metres."""
    total = sum(len(p.p) for p in parts)
    groups, start = {}, 0
    for part in parts:
        ax, n = np.array(part.axis), len(part.p)
        if len(part.bones) == 1:
            w = np.ones((n, 1))
        elif getattr(part, "centres", None) is not None:
            # along a body: each bone owns the middle of its stretch, neighbours share in between
            c = np.asarray(part.centres, float)
            sp = np.asarray(part.s, float)
            w = np.zeros((n, len(c)))
            for k in range(len(c)):
                lo = c[k - 1] if k else -np.inf
                hi = c[k + 1] if k + 1 < len(c) else np.inf
                up_ = np.where(sp <= c[k], (sp - lo) / (c[k] - lo) if np.isfinite(lo) else 1.0, 0)
                dn = np.where(sp > c[k], (hi - sp) / (hi - c[k]) if np.isfinite(hi) else 1.0, 0)
                w[:, k] = np.clip(up_ + dn, 0, 1)
            w = w * w * (3 - 2 * w)
            w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
        else:
            d = np.stack([segment_distance(ax, rig.at[rig.index[b]], np.asarray(tips.get(b, rig.at[rig.index[b]]))) for b in part.bones], 1)
            w = np.exp(-((d - d.min(1, keepdims=True)) / part.soft) ** 2)
            w[w < .02] = 0
            w /= w.sum(1, keepdims=True)
        for k, b in enumerate(part.bones):
            groups.setdefault(b, np.zeros(total))[start:start + n] += w[:, k]
        start += n
    return groups


def skin_mesh(parts, atlas, rig, tips):
    for p in parts:
        p.n = p.normals()
    mesh = gather(parts, atlas)
    g = weights(parts, rig, tips)
    mesh["joints"], mesh["weights"] = four({k: v[mesh["source"]] for k, v in g.items()}, rig.names)
    return mesh


def rigid_mesh(parts, atlas, at):
    for p in parts:
        p.n = p.normals()
    mesh = gather(parts, atlas)
    mesh["points"] = mesh["points"] - np.asarray(at)
    return mesh


def lowest(mesh, rig, pose):
    return skinned(mesh["points"], mesh["joints"], mesh["weights"], rig, pose)[:, 1].min()


# ---------- paint ----------

def _hash(i, seed):
    h = (i[..., 0] * 73856093) ^ (i[..., 1] * 19349663) ^ (i[..., 2] * 83492791) ^ (seed * 2654435761)
    h = (h ^ (h >> 13)) * 1274126177
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0


def noise(p, freq=1.0, seed=0):
    """Smooth value noise 0..1 at points (n, 3)."""
    q = np.asarray(p, float) * freq
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * _hash(i + [dx, dy, dz], seed)
    return out


def fbm(p, freq=1.0, seed=0, octaves=3):
    out, amp, tot = 0, 1.0, 0
    for k in range(octaves):
        out = out + noise(p, freq * 2 ** k, seed + k) * amp
        tot += amp
        amp *= .5
    return out / tot


def flat(u, v, seed=0):
    """Points on a plane for 2D noise of chart places."""
    return np.c_[u, v, np.full(len(u), seed * 1.37)]


SUN = unit(np.array([.35, .85, .45]))


def cel(colour, normal, lit=.20, dark=.78, soft=.12):
    """Painted light: a lit and a shaded tone with a soft line between, and a little sky from above."""
    k = smooth(-soft, soft, normal @ SUN - .05)
    sky = .5 + .5 * normal[:, 1]
    return colour * (dark + (1 - dark) * k)[:, None] * (.94 + .06 * sky)[:, None] * (1 + lit * k[:, None] * .3)


def hexc(h):
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float) / 255


def mix(a, b, k):
    k = np.asarray(k, float)
    return a + (b - a) * (k[..., None] if np.ndim(k) else k)


def jpeg_bytes(image, path, size, quality=90):
    jpeg(image, path, size, quality)
    return Path(path).read_bytes()


def check(facts, triangles, joints):
    print("  ".join(f"{k} {v}" for k, v in facts.items()))
    if facts["triangles"] > triangles or facts["joints"] > joints:
        raise RuntimeError(f"a limit is broken: {facts['triangles']} > {triangles} or {facts['joints']} > {joints}")


def add_track(path, clip, node, kind, times, values):
    """Add one channel (e.g. a scale track) to an animation of a written GLB, in place."""
    import json
    import struct
    b = Path(path).read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    info = json.loads(b[20:20 + n])
    m = struct.unpack("<I", b[20 + n:24 + n])[0]
    blob = bytearray(b[28 + n:28 + n + m])

    def put(arr, kind_, box=False):
        while len(blob) % 4:
            blob.append(0)
        arr = np.ascontiguousarray(arr, np.float32)
        info["bufferViews"].append(dict(buffer=0, byteOffset=len(blob), byteLength=arr.nbytes))
        blob.extend(arr.tobytes())
        row = dict(bufferView=len(info["bufferViews"]) - 1, componentType=5126, count=len(arr), type=kind_)
        if box:
            row.update(min=[float(arr.min())], max=[float(arr.max())])
        info["accessors"].append(row)
        return len(info["accessors"]) - 1
    anim = next(a for a in info["animations"] if a["name"] == clip)
    target = next(i for i, nd in enumerate(info["nodes"]) if nd.get("name") == node)
    anim["samplers"].append(dict(input=put(times, "SCALAR", True), output=put(values, "VEC3"), interpolation="LINEAR"))
    anim["channels"].append(dict(sampler=len(anim["samplers"]) - 1, target=dict(node=target, path=kind)))
    while len(blob) % 4:
        blob.append(0)
    info["buffers"][0]["byteLength"] = len(blob)
    text = json.dumps(info, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    Path(path).write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text
                           + struct.pack("<I4s", len(blob), b"BIN\0") + bytes(blob))
