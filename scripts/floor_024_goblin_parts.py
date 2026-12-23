"""Building blocks for clothed creatures of floor 24: weighted pieces, tubes on a field, cloth with two sides, ropes and small metal work.

Shapes are given in sheet pixels (480 are one metre), points are kept in metres. Every point carries its joint shares from the moment it is made.
"""
import math

import numpy as np

from floor_024_creature import Egg, Limb, Part, ease, gradient, length, settle, unit

PX = 480.0


def m(v):
    return np.asarray(v, float) / PX


def limb(rows, **kw):
    return Limb(m(rows), **kw)


def egg(c, r, axes=np.eye(3)):
    return Egg(m(c), m(r), axes)


class Piece(Part):
    """A part with a normal and joint shares for each point."""

    def __init__(self, name):
        super().__init__(name)
        self.w, self.n = {}, np.zeros((0, 3))

    def done(self, start, normals, shares):
        """Closes the points from `start` on: their normals and shares ({joint: value or row})."""
        n = len(self.p)
        self.n = np.r_[self.n[:start], normals]
        for k, v in shares.items():
            row = self.w.setdefault(k, np.zeros(0))
            row = np.r_[row, np.zeros(n - len(row))]
            row[start:] = v
            self.w[k] = row
        self.w = {k: np.r_[v, np.zeros(n - len(v))] for k, v in self.w.items()}
        return self

    def both(self, weld=False):
        """Left side plus its mirror image; joints ending in L become R."""
        n = len(self.p)
        out = Piece(self.name)
        p = np.array(self.p)
        keep = np.abs(p[:, 0]) < 1e-6 if weld else np.zeros(n, bool)
        to = np.empty(n, int)
        to[keep] = np.flatnonzero(keep)
        to[~keep] = n + np.arange((~keep).sum())
        out.p = list(p) + list(p[~keep] * [-1, 1, 1])
        out.n = np.r_[self.n, self.n[~keep] * [-1, 1, 1]]
        out.f = self.f + [tuple(to[c] for c in f[::-1]) for f in self.f]
        out.uv = self.uv + [u[::-1] for u in self.uv]
        out.chart = self.chart * 2
        total = len(out.p)
        for k, v in self.w.items():
            if k.endswith("L"):
                a, b = np.zeros(total), np.zeros(total)
                a[:n] = np.where(keep, v / 2, v)
                b[:n] = np.where(keep, v / 2, 0)
                b[n:] = v[~keep]
                out.w[k], out.w[k[:-1] + "R"] = a, b
            else:
                out.w[k] = np.r_[v, v[~keep]]
        return out

    def mirror(self):
        """Only the mirror image."""
        out = Piece(self.name)
        out.p = list(np.array(self.p) * [-1, 1, 1])
        out.n = self.n * [-1, 1, 1]
        out.f, out.uv, out.chart = [f[::-1] for f in self.f], [u[::-1] for u in self.uv], list(self.chart)
        out.w = {(k[:-1] + "R" if k.endswith("L") else k): v for k, v in self.w.items()}
        return out

    def turn_out(self, first, centre):
        """Turns the faces from `first` on away from the centre (a point, or a function of the face middle)."""
        p = np.array(self.p)
        for i in range(first, len(self.f)):
            q = p[list(self.f[i])]
            c = q.mean(0)
            o = centre(c) if callable(centre) else c - centre
            if np.cross(q[2] - q[0], q[-1] - q[1]) @ o < 0:
                self.f[i], self.uv[i] = self.f[i][::-1], self.uv[i][::-1]


    def turn_to(self, first, normals, start):
        """Turns the faces from `first` on the way their own corners look."""
        p = np.array(self.p)
        for i in range(first, len(self.f)):
            c = list(self.f[i])
            q = p[c]
            if np.cross(q[2] - q[0], q[-1] - q[1]) @ normals[np.array(c) - start].sum(0) < 0:
                self.f[i], self.uv[i] = self.f[i][::-1], self.uv[i][::-1]


def join(pieces, name):
    out = Piece(name)
    for q in pieces:
        s = len(out.p)
        out.p += q.p
        out.f += [tuple(c + s for c in f) for f in q.f]
        out.uv += q.uv
        out.chart += q.chart
        out.done(s, q.n, q.w)
    return out


# ---------- flesh ----------

def tube(piece, shape, t, n, chart, shares, body=None, cap=True, hold=None, v0=0.0, lift=None):
    """Rings on a limb at the places t (0 to 1), settled on the joined body. shares(points, t of each point) -> {joint: row}."""
    s = np.linspace(0, 1, len(shape.p))
    pick = lambda a: np.stack([np.interp(t, s, a[:, k]) for k in range(a.shape[1])], 1)  # noqa: E731
    c, side, up, r = pick(shape.p), unit(pick(shape.side)), unit(pick(shape.up)), pick(shape.r)
    a = (np.arange(n) / n + v0) * 2 * np.pi
    rows = c[:, None] + np.cos(a)[None, :, None] * side[:, None] * r[:, None, :1] + np.sin(a)[None, :, None] * up[:, None] * r[:, None, 1:]
    if lift is not None:
        rows = lift(rows)
    start, first = len(piece.p), len(piece.f)
    at = piece.grid(rows, chart, t, None, loop=True)
    ts = np.repeat(t, n)
    if cap:
        e = piece.point(c[-1] + unit(shape.d[-1]) * r[-1].min() * (.55 if cap is True else cap))
        for i in range(n):
            piece.face((at[-1, i], at[-1, (i + 1) % n], e), [(1, i / n), (1, (i + 1) / n), (1, (i + .5) / n)], chart)
        ts = np.r_[ts, 1]
    p = np.array(piece.p[start:])
    mid = np.r_[np.repeat(c, n, 0), [c[-1]]][:len(p)]
    if body is not None:
        near = np.abs(body(p)) < m(7)
        if hold is not None:
            near &= ~hold(p)
        p[near] = settle(body, p[near], 4, .008)
        piece.p[start:] = list(p)
    piece.turn_out(first, lambda q: q - c[np.argmin(length(c - q))])
    f = body or shape
    normal = gradient(f, p, .004)
    own = unit(p - mid)
    bad = np.einsum("ni,ni->n", normal, own) < -.2
    normal[bad] = own[bad]
    piece.done(start, normal, shares(p, ts))
    return at


# ---------- cloth ----------

def cloth(piece, P, chart, shares, lining="lining", thick=3.2, loop=False, inner_from=0, out=None, edges=(True, True), v=None):
    """A piece of cloth with two sides and an edge. P[row][column] in pixels, rows run down. out: a point or function that tells the outside."""
    P = m(P)
    R, C = P.shape[:2]
    dr = np.gradient(P, axis=0)
    if loop:
        dc = (np.roll(P, -1, 1) - np.roll(P, 1, 1)) / 2
    else:
        dc = np.gradient(P, axis=1)
    n = unit(np.cross(dr, dc))
    centre = out if callable(out) else (lambda c: c - m(out))
    if np.mean(np.einsum("rci,rci->rc", n, np.apply_along_axis(centre, 2, P))) < 0:
        n = -n
    start, first = len(piece.p), len(piece.f)
    at = piece.grid(P, chart, None, v, loop=loop)
    piece.turn_to(first, n.reshape(-1, 3), start)
    i0 = inner_from
    k = np.linspace(1, .45, R)[i0:, None, None] * thick / PX
    Q = P[i0:] - n[i0:] * k
    first = len(piece.f)
    to = piece.grid(Q, lining, None, v, loop=loop)
    piece.turn_to(first, -n[i0:].reshape(-1, 3), start + R * C)
    piece.done(start, np.r_[n.reshape(-1, 3), -n[i0:].reshape(-1, 3)], shares(np.r_[P.reshape(-1, 3), Q.reshape(-1, 3)]))
    # The edge has points of its own, so that it is shaded as an edge.
    cols = list(range(C)) + ([0] if loop else [])
    runs = [([at[-1, c] for c in cols], [to[-1, c] for c in cols], [dr[-1, c] for c in cols])]
    if not loop:
        for c, on, way in ((0, edges[0], -1), (C - 1, edges[1], 1)):
            if on:
                runs.append(([at[r, c] for r in range(i0, R)], [to[r, c] for r in range(R - i0)], [dc[r, c] * way for r in range(i0, R)]))
    p = np.array(piece.p)
    for a, b, way in runs:
        s, f, L = len(piece.p), len(piece.f), len(a)
        src = list(a) + list(b)
        piece.p += [p[i].copy() for i in src]
        for i in range(L - 1):
            piece.face((s + i, s + i + 1, s + L + i + 1, s + L + i), [(.2, .5), (.8, .5), (.8, .6), (.2, .6)], "edge")
        way = unit(np.array(way))
        piece.turn_out(f, lambda q, A=p[a], N=way: N[np.argmin(length(A - q))])
        piece.done(s, np.r_[way, way], {k: v[src] for k, v in piece.w.items()})
    return at


def jag(count, seed, deep, every=2.0):
    """Uneven points of a torn hem: how much each column hangs lower (0 to 1)."""
    dice = np.random.default_rng(seed)
    out, i, low = np.zeros(count), 0, True
    while i < count:
        step = max(1, int(round(dice.normal(every, .7))))
        out[i:i + step] = np.linspace(out[i - 1] if i else dice.random(), (dice.random() * .35 + .65) if low else dice.random() * .30, step + 1)[1:][:len(out[i:i + step])]
        low = not low
        i += step
    return out * deep


def torn(seed, width=.07, deep=1.0, most=.05):
    """A torn hem as drawn: points, slabs with steep sides and narrow cuts. Returns places across (0 to 1) and how far each hangs down (0 to `deep`)."""
    dice = np.random.default_rng(seed)
    w, d, at, low = [0.0], [dice.uniform(.2, .6)], 0.0, False
    while at < 1 - width * .5:
        k, kind = width * dice.uniform(.6, 1.5), dice.choice(3, p=(.66, .20, .14))
        low = not low
        if kind == 0:  # a long point
            rows = [(dice.uniform(.3, .75), dice.uniform(.45, 1)), (1, dice.uniform(-.1, .35))]
        elif kind == 1:  # a slab
            h = dice.uniform(.45, .85)
            rows = [(.12, h), (.80, h * dice.uniform(.8, 1.15)), (1, dice.uniform(.05, .35))]
        else:  # a cut
            rows = [(.45, dice.uniform(.35, .6)), (.62, -.25), (.80, dice.uniform(.3, .6))]
        for a, b in rows:
            w.append(min(at + a * k, 1.0))
            d.append(b)
        at += k
    w[-1] = 1.0
    w, d = np.array(w), np.array(d)
    keep = np.r_[True, np.diff(w) > 1e-4]
    w, d = w[keep], d[keep]
    while np.diff(w).max() > most:
        i = int(np.argmax(np.diff(w)))
        w, d = np.insert(w, i + 1, (w[i] + w[i + 1]) / 2), np.insert(d, i + 1, (d[i] + d[i + 1]) / 2)
    return w, d * deep


# ---------- metal, rope ----------

def frames(p, up=(0, 1, .2), loop=False):
    d = np.roll(p, -1, 0) - np.roll(p, 1, 0) if loop else np.gradient(p, axis=0)
    d = unit(d)
    side = np.empty_like(p)
    s = np.cross(d[0], up)
    s = s if length(s) > .1 else np.cross(d[0], [1, .1, 0])
    for i in range(len(p)):
        s = unit(s - d[i] * (s @ d[i]))
        side[i] = s
    return d, side, np.cross(side, d)


def rod(piece, points, radii, n, chart, shares, caps=(True, True), loop=False, repeat=False, flat=1.0, up=(0, 1, .2)):
    """A bar or cord along points (pixels). radii: one number or one a point. repeat: the picture runs once through each segment."""
    c = m(points)
    r = np.broadcast_to(m(radii), (len(c),))
    d, side, high = frames(c, up, loop)
    a = np.arange(n) / n * 2 * np.pi
    ring = np.cos(a)[None, :, None] * side[:, None] + np.sin(a)[None, :, None] * high[:, None] * flat
    rows = c[:, None] + ring * r[:, None, None]
    start, first = len(piece.p), len(piece.f)
    L = len(c)
    at = np.arange(L * n).reshape(L, n) + start
    piece.p += list(rows.reshape(-1, 3))
    normals = list(unit(ring / [1, 1, 1]).reshape(-1, 3))
    s = np.r_[0, np.cumsum(length(np.diff(c, axis=0)))]
    s = s / max(s[-1], 1e-9)
    for i in range(L if loop else L - 1):
        j = (i + 1) % L
        u0, u1 = (0, 1) if repeat else (s[i], s[j] if j else 1)
        for k in range(n):
            q = (k + 1) % n
            piece.face((at[i, k], at[i, q], at[j, q], at[j, k]), [(u0, k / n), (u0, (k + 1) / n), (u1, (k + 1) / n), (u1, k / n)], chart)
    if not loop:
        for on, i, s_ in ((caps[0], 0, -1), (caps[1], L - 1, 1)):
            if on:
                e = piece.point(c[i] + d[i] * s_ * r[i] * .35)
                normals.append(d[i] * s_)
                for k in range(n):
                    piece.face((at[i, k], at[i, (k + 1) % n], e), [(0 if s_ < 0 else 1, k / n), (0 if s_ < 0 else 1, (k + 1) / n), (0 if s_ < 0 else 1, (k + .5) / n)], chart)
    piece.turn_out(first, lambda q: q - _nearest(c, q, loop))
    piece.done(start, np.array(normals), shares)
    return at


def _nearest(c, q, loop):
    a = c
    b = np.roll(c, -1, 0) if loop else np.r_[c[1:], c[-1:]]
    d = b - a
    t = np.clip(np.einsum("ni,ni->n", q - a, d) / np.maximum(np.einsum("ni,ni->n", d, d), 1e-12), 0, 1)
    e = a + d * t[:, None]
    return e[np.argmin(length(e - q))]


def circle(c, r, x, y, n, squash=1.0):
    """Points of a ring in the plane of x and y."""
    a = np.arange(n) / n * 2 * np.pi
    return np.asarray(c, float) + np.cos(a)[:, None] * np.asarray(x, float) * r + np.sin(a)[:, None] * np.asarray(y, float) * r * squash


def block(piece, outline, origin, x, y, z, deep, chart, shares, bevel=0.0, back=True, box=(0, 0, 1, 1), rim=None):
    """A flat plate: an outline (pixels, convex enough for a fan) in the plane x, y, pushed `deep` along z. Hard edges. The picture lies flat on the front."""
    o, x, y, z = np.asarray(origin, float), unit(x), unit(y), unit(z)
    q = np.asarray(outline, float)
    if np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]) < 0:
        q = q[::-1]
    c = q.mean(0)
    lo, hi = q.min(0), q.max(0)
    place = lambda v, h: m(o + x * v[0] + y * v[1] + z * h)  # noqa: E731
    uv = lambda v: (box[0] + (v[0] - lo[0]) / (hi[0] - lo[0]) * (box[2] - box[0]), box[1] + (1 - (v[1] - lo[1]) / (hi[1] - lo[1])) * (box[3] - box[1]))  # noqa: E731
    start, normals = len(piece.p), []
    sign = 1 if np.cross(x, y) @ z > 0 else -1
    inner = c + (q - c) * (1 - bevel)

    def add(pts, places, normal):
        s = len(piece.p)
        piece.p += pts
        normals.extend([normal] * len(pts))
        f = tuple(range(s, s + len(pts)))
        if sign > 0:
            piece.face(f, places, chart if rim is None or normal is z else rim)
        else:
            piece.face(f[::-1], places[::-1], chart if rim is None or normal is z else rim)
    add([place(v, deep) for v in inner], [uv(v) for v in inner], z)
    for i in range(len(q)):
        a, b = q[i], q[(i + 1) % len(q)]
        e = unit(x * (b - a)[1] - y * (b - a)[0])
        if bevel:
            A, B = inner[i], inner[(i + 1) % len(q)]
            h = deep - min(deep * .5, 2.5)
            add([place(a, h), place(b, h), place(B, deep), place(A, deep)], [uv(a), uv(b), uv(B), uv(A)], unit(e + z * .8))
            add([place(a, 0), place(b, 0), place(b, h), place(a, h)], [uv(a), uv(b), uv(b), uv(a)], e)
        else:
            add([place(a, 0), place(b, 0), place(b, deep), place(a, deep)], [uv(a), uv(b), uv(b), uv(a)], e)
    if back:
        add([place(v, 0) for v in q[::-1]], [uv(v) for v in q[::-1]], -z)
    piece.done(start, np.array(normals), shares)


def lathe(piece, origin, axis, side, rows, n, chart, shares, squash=1.0, dents=None, box=(0, 0, 1, 1), half=None):
    """A turned shape: rows of (height, radius, picture place). Normals follow the profile. half: only this range of angles."""
    o, axis, x = m(origin), unit(axis), unit(side)
    x = unit(x - axis * (x @ axis))
    z = np.cross(x, axis)
    h, r, u = (np.array([q[k] for q in rows], float) for k in range(3))
    a = np.linspace(*half, n) if half else np.arange(n) / n * 2 * np.pi
    way = np.cos(a)[:, None] * x + np.sin(a)[:, None] * z * squash
    P = o + m(h)[:, None, None] * axis + m(r)[:, None, None] * way[None]
    if dents:
        P = dents(P, a)
    dr = np.gradient(P, axis=0)
    dc = np.gradient(P, axis=1) if half else np.roll(P, -1, 1) - np.roll(P, 1, 1)
    normal = unit(np.cross(dr, dc))
    # The profile runs up on the outside and may come down again on the inside.
    if np.sum(np.gradient(h)[:, None] * np.einsum("rni,ni->rn", normal, way)) < 0:
        normal = -normal
    for i in np.flatnonzero(r < 1e-6):
        normal[i] = axis * np.sign(h[i] - h.mean())
    start, first = len(piece.p), len(piece.f)
    v = np.linspace(0, 1, n if half else n + 1)
    piece.grid(P, chart, u, v, loop=not half, box=box)
    N = normal.reshape(-1, 3)
    piece.turn_to(first, N, start)
    piece.done(start, N, shares)
    return P


def share(**kw):
    return {k: v for k, v in kw.items()}


def ramp(p, a, b, axis=1):
    """0 at a, 1 at b (pixels) along one axis."""
    return ease(a / PX, b / PX, p[:, axis]) if b > a else 1 - ease(b / PX, a / PX, p[:, axis])
