"""The Maelstrom of Trihead, boss of floor 85, after the team concept art.
Axes as in glTF: X to the serpent's left, Y up, +Z forward, metres. Seen from the front the RIGHT head is on the player's left (-X).

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_085_boss.py [-- low|fine]
  -> $FLOOR085_MODEL_DIR (default: <tmp>/floor-085-models)/boss_trihead.glb and boss_trihead_low.glb

The coil and the three necks are one skinned mesh. Each head (skull, jaw, crest) hangs as its own mesh under its head joint:
the joints HeadLeft, HeadMid, HeadRight carry the meshes HeadXMesh, and their children JawX / CrestX carry JawXMesh / CrestXMesh.
Setting visible = false on the joint node HeadRight hides the right head with its jaw and crest; the neck ends in a closed stump
(skinning is not touched, so do not scale the joint to 0). Clips: Idle, Bite (middle head), BiteLeft, BiteRight, Wave, Roar, Death.
"""
import os
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import floor_085_kit as kit  # noqa: E402
from floor_024_rig import FPS, Pose, Rig, rx, turn  # noqa: E402
from floor_085_kit import (TAU, Atlas, count, fbm, hexc, join, lathe, mix, moved, new, noise, slab, smooth, spline, tube, unit,  # noqa: E402,F401
                           length)

ROOT = HERE.parent
OUT = Path(os.environ.get("FLOOR085_MODEL_DIR") or Path(tempfile.gettempdir()) / "floor-085-models")
WORK = ROOT / "work"
UP = np.array([0, 1.0, 0])
SIDES = dict(Left=1.0, Mid=0.0, Right=-1.0)


def about(axis, angle):
    a = unit(np.asarray(axis, float))
    k = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(angle) * k + (1 - np.cos(angle)) * k @ k


def between(a, b, most=np.pi):
    """The rotation that turns direction a towards b, by at most `most`."""
    a, b = unit(a), unit(b)
    c = np.cross(a, b)
    s, d = length(c), np.clip(a @ b, -1, 1)
    ang = min(np.arctan2(s, d), most)
    return np.eye(3) if s < 1e-9 else about(c, ang)


# ---------- the coil ----------

def coil_path():
    """From the tail tip round two turns, then in and up into the trunk under the three necks. Returns rows, radius, up."""
    keys = []
    for th in np.linspace(0, 4 * np.pi, 33):
        turn2 = smooth(1.7 * np.pi, 2.6 * np.pi, th)
        R = 4.02 - .14 * th / TAU - 1.48 * turn2
        r = .14 + .84 * smooth(0, 1.15 * np.pi, th) + .05 * turn2
        y = r * .92 + .02 + .96 * turn2
        phi = np.pi + th * -1          # starts behind, runs clockwise seen from above
        keys.append((R * np.sin(phi), y, R * np.cos(phi)))
    keys += [(-.65, 2.10, -1.75), (0, 2.35, -.85), (0, 2.85, -.60), (0, 3.45, -.55)]
    path = spline(keys, step=.27 / kit.LOD["k"] ** .7)
    s = np.r_[0, np.cumsum(length(np.diff(path, axis=0)))]
    total = s[-1]
    # radius and up along the way
    th_of = np.interp(s, np.linspace(0, total, len(keys)), np.r_[np.linspace(0, 4 * np.pi, 33), [4.2 * np.pi, 4.4 * np.pi, 4.6 * np.pi, 4.8 * np.pi]])
    r = .14 + .84 * smooth(0, 1.15 * np.pi, th_of) + .05 * smooth(1.7 * np.pi, 2.6 * np.pi, th_of) + .22 * smooth(4 * np.pi, 4.6 * np.pi, th_of)
    path[:, 1] = np.maximum(path[:, 1], r * .92 + .015)
    rise = smooth(.80, .93, s / total)
    up = unit(UP[None] * (1 - rise[:, None]) + np.array([0, .15, -1.0])[None] * rise[:, None])
    return path, np.c_[r * .92, r * 1.08], up, s


def coil_part():
    path, rad, up, s = coil_path()
    reps = max(1, round(s[-1] / 10.0))
    rows = (len(path) - 1) // reps * reps + 1
    at = np.linspace(0, s[-1], rows)
    path = np.stack([np.interp(at, s, path[:, k]) for k in range(3)], 1)
    rad = np.stack([np.interp(at, s, rad[:, k]) for k in range(2)], 1)
    up = unit(np.stack([np.interp(at, s, up[:, k]) for k in range(3)], 1))
    part = tube("Coil", path, rad, count(22, 9), "coil", up=up, caps=(True, False), u=np.linspace(0, reps, rows), repeat=1.0)
    part.coil = (path, rad, up)
    return part


def ridge(path, rad, up, every, size, start=.06, stop=.86, chart="spike"):
    """Fins along the back: a flat blade a row that leans towards the tail."""
    out = new("Ridge")
    out.s = []
    T, N, B = kit.frames(path, up)
    run = np.r_[0, np.cumsum(length(np.diff(path, axis=0)))]
    m = len(path)
    for i in range(int(m * start), int(m * stop), every):
        base = path[i] + N[i] * rad[i, 0] * .92
        h = size * (.6 + .4 * np.sin(i * 1.7) ** 2) * min(1, rad[i, 0] / .6)
        tip = base + N[i] * h - T[i] * h * .7
        a, b = base - T[i] * h * .65, base + T[i] * h * .45
        w = B[i] * h * .10
        p = [a + w, b + w, tip, a - w, b - w]
        k = len(out.p)
        out.p += p
        out.axis += [path[i]] * 5
        out.s += [run[i]] * 5
        for f, uv in (((0, 1, 2), [(0, .5), (1, .5), (.5, 1)]), ((4, 3, 2), [(1, .5), (0, .5), (.5, 1)]), ((1, 4, 2), [(1, .5), (1, .4), (.5, 1)]),
                      ((3, 0, 2), [(0, .4), (0, .5), (.5, 1)]), ((0, 3, 4, 1), [(0, 0), (0, .1), (1, .1), (1, 0)])):
            out.face([c + k for c in f], uv, chart)
    return out


def side_fins(path, rad, up, size, start=.50, stop=.97):
    """Fins down both sides of the upper neck under the crest: rays that sweep back, with skin between, seen from both faces."""
    out = new("SideFin")
    out.s = []
    T, N, B = kit.frames(path, up)
    run = np.r_[0, np.cumsum(length(np.diff(path, axis=0)))]
    m = len(path)
    idx = list(range(int(m * start), int(m * stop)))
    for sgn in (1, -1):
        for face in (1, -1):
            base_i = len(out.p)
            for j, i in enumerate(idx):
                t = j / max(len(idx) - 1, 1)
                h = size * (.30 + .70 * np.sin(np.pi * (.15 + .85 * t))) * (1.0 if j % 2 == 0 else .72)
                way = unit(B[i] * sgn * .85 - T[i] * .45 + N[i] * .30)
                root = path[i] + B[i] * sgn * rad[i, 1] * .86 + N[i] * rad[i, 0] * .2
                nrm = unit(np.cross(T[i], way))
                off = nrm * .012 * face
                out.p += [root + off, root + way * h + off]
                out.axis += [path[i]] * 2
                out.s += [run[i]] * 2
            for j in range(len(idx) - 1):
                a, b = base_i + 2 * j, base_i + 2 * (j + 1)
                c = (a, b, b + 1, a + 1)
                vv = j / (len(idx) - 1), (j + 1) / (len(idx) - 1)
                uv = [(0, vv[0] * .5), (0, vv[1] * .5), (1, vv[1] * .5), (1, vv[0] * .5)]
                if face * sgn < 0:
                    c, uv = c[::-1], uv[::-1]
                out.face(c, [(x, y + (0 if face > 0 else .5)) for x, y in uv], "crest")
    # the face pair of each side: turn both if the outer one looks inwards
    p = np.array(out.p)
    f = out.f[0]
    q = p[list(f)]
    n_ = np.cross(q[2] - q[0], q[3] - q[1])
    if n_ @ (q.mean(0) - np.array(out.axis[f[0]])) < 0:
        out.f = [c[::-1] for c in out.f]
        out.uv = [u[::-1] for u in out.uv]
    return out


# ---------- the necks ----------

NECKS = dict(
    Mid=[(0, 2.75, -.70), (0, 3.95, -.28), (0, 5.15, -.58), (0, 6.35, -.80), (0, 7.40, -.50), (0, 8.10, .15)],
    Left=[(.70, 2.65, -.60), (1.75, 3.40, -.18), (2.75, 4.15, -.48), (3.25, 4.95, -.46), (3.45, 5.55, .10)],
)
NECKS["Right"] = [(-x, y, z) for x, y, z in NECKS["Left"]]
NECK_R = dict(Mid=(1.12, .62), Left=(.96, .55), Right=(.96, .55))
HEAD = dict(Mid=dict(size=1.55, yaw=0.0, pitch=.14), Left=dict(size=1.35, yaw=.30, pitch=.18), Right=dict(size=1.35, yaw=-.30, pitch=.18))
JOINTS_A_NECK = 6


def neck_rows(side):
    path = spline(NECKS[side], step=.22 / kit.LOD["k"] ** .7)
    s = np.r_[0, np.cumsum(length(np.diff(path, axis=0)))]
    t = s / s[-1]
    r0, r1 = NECK_R[side]
    r = r0 + (r1 - r0) * smooth(0, 1, t) + .10 * r0 * smooth(.12, 0, t)
    up = unit(np.array([SIDES[side] * .35, -.1, -1.0]))
    return path, np.c_[r * .96, r * 1.04], up, s


def neck_part(side):
    path, rad, up, s = neck_rows(side)
    reps = max(1, round(s[-1] / 3.0))
    rows = max(1, round((len(path) - 1) / reps)) * reps + 1
    at = np.linspace(0, s[-1], rows)
    path = np.stack([np.interp(at, s, path[:, k]) for k in range(3)], 1)
    rad = np.stack([np.interp(at, s, rad[:, k]) for k in range(2)], 1)
    part = tube("Neck" + side, path, rad, count(18, 8), "neck", up=up, caps=(False, True), u=np.linspace(0, reps, rows), repeat=1.0)
    return part, path, rad, up


# ---------- the heads (made once, facing +Z, the head joint at 0) ----------

SKULL = np.array([  # z, y, half width, half height
    (-.30, .04, .36, .36), (-.10, .08, .44, .42), (.13, .10, .46, .41), (.34, .11, .42, .36), (.55, .07, .34, .29),
    (.80, .03, .28, .24), (1.03, .00, .23, .19), (1.24, -.02, .18, .15), (1.38, -.03, .11, .10)])
JAW = np.array([(-.02, -.28, .34, .15), (.32, -.30, .32, .13), (.65, -.29, .25, .11), (.96, -.25, .19, .085), (1.22, -.21, .12, .06)])
JAW_AT = np.array([0, -.16, -.02])
CREST_AT = np.array([0, .42, -.10])
SNOUT = np.array([0, -.06, 1.34])


def skull():
    rows = SKULL if kit.LOD["k"] > .7 else SKULL[[0, 1, 3, 5, 7, 8]]
    path = np.c_[np.zeros(len(rows)), rows[:, 1], rows[:, 0]]

    def shape(th, i):
        z = rows[i, 0]
        brow = np.exp(-((th - .75) / .32) ** 2) + np.exp(-((th - (TAU - .75)) / .32) ** 2)
        top = np.exp(-(np.minimum(th, TAU - th) / .22) ** 2)
        flat = 1 - .10 * np.exp(-((th - np.pi) / .5) ** 2)
        return (1 + .18 * brow * np.exp(-((z - .32) / .16) ** 2) + .06 * top) * flat
    return tube("Skull", path, rows[:, [3, 2]], count(20, 8), "skull", up=UP, caps=(True, True), shape=shape, bulge=.35)


def jaw():
    rows = JAW if kit.LOD["k"] > .7 else JAW[[0, 2, 4]]
    path = np.c_[np.zeros(len(rows)), rows[:, 1], rows[:, 0]]
    return tube("Jaw", path, rows[:, [3, 2]], count(14, 6), "jaw", up=UP, caps=(True, True), bulge=.3)


def teeth(upper):
    out = new("Teeth")
    rows, zs = (SKULL, np.linspace(.28, 1.26, 7)) if upper else (JAW, np.linspace(.28, 1.12, 6))
    for side in (1, -1):
        for k, z in enumerate(zs):
            w = np.interp(z, rows[:, 0], rows[:, 2]) * .80
            yc, h = np.interp(z, rows[:, 0], rows[:, 1]), np.interp(z, rows[:, 0], rows[:, 3])
            base_y = yc - h * .80 if upper else yc + h * .85
            size = .065 + .04 * (k in (1, 2)) if upper else .055 + .025 * (k == 1)
            c = np.array([side * w, base_y, z])
            tip = c + np.array([side * -.01, -size * 2.1 if upper else size * 2.0, size * .5])
            ring = [c + np.array([side * size * .6, 0, 0]), c + np.array([0, 0, size * .7]), c + np.array([-side * size * .6, 0, 0]), c + np.array([0, 0, -size * .7])]
            i = len(out.p)
            out.p += ring + [tip]
            out.axis += [c] * 5
            for j in range(4):
                out.face((i + j, i + (j + 1) % 4, i + 4), [(j / 4, 0), ((j + 1) / 4, 0), (.5, 1)], "tooth")
    return _outward_teeth(out)


def _outward_teeth(part):
    """Each side of a tooth looks away from the line from its root to its tip."""
    p = np.array(part.p)
    for i, f in enumerate(part.f):
        q = p[list(f)]
        root, tip = np.array(part.axis[f[0]]), q[2]
        way = unit(tip - root)
        out = q.mean(0) - root
        out = out - way * (out @ way)
        if np.cross(q[1] - q[0], q[2] - q[0]) @ out < 0:
            part.f[i], part.uv[i] = f[::-1], part.uv[i][::-1]
    return part


def horns():
    parts = []
    for side in (1, -1):
        path = spline([(side * .28, .36, .0), (side * .40, .50, -.40), (side * .52, .68, -.92)], n=count(5, 3))
        r = np.linspace(.11, .014, len(path))
        parts.append(tube("Horn", path, r, count(6, 4), "horn", caps=(False, True)))
    # a row of short spikes over the brow
    for side in (1, -1):
        for z, h in ((.50, .12), (.30, .17)):
            path = np.array([(side * .33, .30 + (.03 if z < .4 else 0), z), (side * .45, .46, z - h * 1.2)])
            parts.append(tube("Brow", path, np.array([.05, .007]), count(5, 3), "horn", caps=(False, True)))
    return parts


def crest(size, k=1.0):
    """The fan of ribs and skin over the back of the head: from low on the left over the top to low on the right, leaning back."""
    ribs = 11
    cols = (ribs - 1) * (3 if kit.LOD["k"] > .7 else 2) + 1
    rows = count(7, 3)
    a = np.linspace(-1.80, 1.80, cols)
    rib = np.linspace(0, ribs - 1, cols)
    frac = rib - np.round(rib)
    lengths = (2.05 - .60 * (a / 1.80) ** 2) * size
    reach = lengths * (1 - .24 * np.sin(np.pi * np.abs(frac)) ** 1.5)
    out = []
    for face in (1, -1):
        part = new("Crest")
        grid = []
        for t in np.linspace(.10, 1, rows):
            d = unit(np.c_[np.sin(a) * 1.0, np.cos(a) * .90, -.62 * np.ones(cols)])
            pts = CREST_AT * k + d * (reach * t)[:, None] + np.array([0, 0, -.38]) * (t * t * size) + np.c_[np.zeros(cols), -.10 * t * t * np.abs(np.sin(a)) * size, np.zeros(cols)]
            back = np.cross(d, np.array([1.0, 0, 0]) * 0 + unit(np.c_[np.cos(a), -np.sin(a) * .8, np.zeros(cols)]))
            pts = pts + face * .018 * unit(back + 1e-9)
            grid.append(pts)
        grid = np.array(grid)
        part.p += list(grid.reshape(-1, 3))
        part.axis += [CREST_AT * k] * grid.shape[0] * grid.shape[1]
        for i in range(rows - 1):
            for j in range(cols - 1):
                c = (i * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1, (i + 1) * cols + j)
                uv = [(i / (rows - 1), j / (cols - 1)), (i / (rows - 1), (j + 1) / (cols - 1)), ((i + 1) / (rows - 1), (j + 1) / (cols - 1)), ((i + 1) / (rows - 1), j / (cols - 1))]
                uv = [(x, .5 * y + (0 if face > 0 else .5)) for x, y in uv]
                part.face(c if face > 0 else c[::-1], uv if face > 0 else uv[::-1], "crest")
        out.append(part)
    # each side must look away from the other
    p0, p1 = np.array(out[0].p), np.array(out[1].p)
    f = out[0].f[len(out[0].f) // 2]
    q = p0[list(f)]
    n = np.cross(q[2] - q[0], q[3] - q[1])
    if n @ (q.mean(0) - p1[list(f)].mean(0)) < 0:
        for part in out:
            part.f = [c[::-1] for c in part.f]
            part.uv = [u[::-1] for u in part.uv]
    return out


def head_frame(side):
    h = HEAD[side]
    return turn(h["pitch"], h["yaw"]), h["size"]


# ---------- the rig ----------

def rig_rows():
    path, rad, up, s = coil_path()
    rows = [("Root", None, (0, 0, 0)), ("Trunk", "Root", (0, 2.30, -.78))]
    total, n = s[-1], 14
    stops = np.linspace(total * .80, total * .03, n)
    coil = [path[np.argmin(abs(s - t))] for t in stops]
    for i, p in enumerate(coil):
        rows.append((f"Coil{i + 1:02d}", "Root", tuple(np.round(p, 4))))
    for side in ("Left", "Mid", "Right"):
        npath, _, _, ns = neck_rows(side)
        at = [npath[np.argmin(abs(ns - t))] for t in np.linspace(0, ns[-1], JOINTS_A_NECK + 1)]
        parent = "Trunk"
        for k in range(JOINTS_A_NECK):
            rows.append((f"Neck{side}{k + 1}", parent, tuple(np.round(at[k], 4))))
            parent = f"Neck{side}{k + 1}"
        hp = np.array(at[-1])
        R, size = head_frame(side)
        rows.append((f"Head{side}", parent, tuple(np.round(hp, 4))))
        rows.append((f"Jaw{side}", f"Head{side}", tuple(np.round(hp + R @ JAW_AT * size, 4))))
        rows.append((f"Crest{side}", f"Head{side}", tuple(np.round(hp + R @ CREST_AT * size, 4))))
    return rows, path, s, stops


def tips_of(rig, path, s):
    tips = {}
    names = rig.names
    coil = [n for n in names if n.startswith("Coil")]
    for a, b in zip(coil, coil[1:]):
        tips[a] = rig.at[rig.index[b]]
    tips[coil[-1]] = path[0]
    tips["Trunk"] = np.array([0, 3.35, -.55])
    for side in SIDES:
        chain = [f"Neck{side}{k + 1}" for k in range(JOINTS_A_NECK)] + [f"Head{side}"]
        for a, b in zip(chain, chain[1:]):
            tips[a] = rig.at[rig.index[b]]
        R, size = head_frame(side)
        tips[f"Head{side}"] = rig.at[rig.index[f"Head{side}"]] + R @ np.array([0, 0, .5]) * size
    return tips


# ---------- paint ----------

SCALE_DARK, SCALE_MID, SCALE_LIGHT = hexc("2B2F3A"), hexc("454B5A"), hexc("7C8496")
RIM = hexc("B9A06A")
BELLY, BELLY_LINE = hexc("CFC8BA"), hexc("7E776C")
INK = hexc("1A1C24")


def scale_field(a, b, R=.74):
    """Overlapping scales in scale units (a along the body towards the head, b round it). Returns the distance to the free
    rim of the scale on top (0 at the rim) and the share of the way from its centre."""
    edge, share = np.full(len(a), -1.0), np.zeros(len(a))
    found = np.zeros(len(a), bool)
    top = np.floor(a + R)
    for d in range(0, 3):
        i = top - d
        off = .5 * (np.mod(i, 2))
        j = np.round(b - off)
        for dj in (0, -1, 1):
            cb = j + dj + off
            dist = np.hypot((a - i) * 1.0, (b - cb) * 1.15)
            take = ~found & (dist < R)
            edge[take], share[take] = (R - dist[take]), dist[take] / R
            found |= take
    edge[~found], share[~found] = 0, 1
    return edge, share


def scaly(u, v, along, around, belly_w=.17, seed=0, belly_rows=None, place=None):
    """Body skin from chart places: v = 0 is the back, .5 the belly."""
    a, b = u * along, v * around
    edge, share = scale_field(a, b)
    n = fbm(kit.flat(u * along * .25, v * around * .25, seed), 1.0, seed) if place is None else fbm(place, .8, seed)
    body = mix(SCALE_DARK, SCALE_MID, np.clip(share ** 1.6 * .9 + (n - .5) * .5, 0, 1))
    body = mix(body, SCALE_LIGHT, smooth(.55, 1.0, share) * .30 * smooth(.02, .10, edge))
    body = mix(body, RIM, smooth(.035, .0, edge) * .85)
    body = mix(body, INK, smooth(.07, .035, edge) * smooth(0, .02, edge) * .5)
    # belly: pale plates across
    dv = np.abs(v - .5)
    bel = smooth(belly_w + .02, belly_w - .02, dv)
    rows = (belly_rows or along * .8)
    frac = (u * rows) % 1.0
    bcol = mix(BELLY * .80, BELLY, smooth(.0, .65, frac))
    bcol = mix(bcol, BELLY_LINE, smooth(.10, .0, frac) * .9)
    bcol = mix(bcol, BELLY_LINE * .9, smooth(belly_w - .05, belly_w, dv) * .5)
    out = mix(body, bcol, bel)
    out = mix(out, INK, smooth(.012, 0, np.abs(dv - belly_w)) * .7)
    return out


def worley(p, freq, seed=0):
    q = p * freq
    cell = np.floor(q).astype(np.int64)
    f1, f2 = np.full(len(p), 9.0), np.full(len(p), 9.0)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = cell + [dx, dy, dz]
                jit = np.stack([kit._hash(c, seed + k) for k in range(3)], 1)
                d = length(q - (c + jit))
                f2 = np.where(d < f1, f1, np.minimum(f2, d))
                f1 = np.minimum(f1, d)
    return f1, f2


def paint_coil(p, n, u, v):
    out = scaly(u, v, along=24, around=15, belly_w=.18, seed=3, belly_rows=56)
    return out


def paint_neck(p, n, u, v):
    return scaly(u, v, along=10, around=13, belly_w=.22, seed=5, belly_rows=24)


def head_paint(p, n, u, v, jawpart=False):
    """Painted on the middle head (size 1, facing +Z, no turn)."""
    f1, f2 = worley(p, 9.0, 11)
    edge = f2 - f1
    noise_ = fbm(p, 4.0, 2)
    base = mix(SCALE_DARK, SCALE_MID, np.clip(.30 + .5 * f1 + (noise_ - .5) * .5 + .25 * smooth(.0, .5, n[:, 1]), 0, 1))
    base = mix(base, RIM, smooth(.06, .02, edge) * .30)
    base = mix(base, INK, smooth(.05, .0, edge) * .45)
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    if jawpart:
        # pale throat plates below, a red mouth on top
        throat = smooth(.0, -.5, n[:, 1])
        plates = np.abs(((z * 7) % 1) - .5)
        pale = mix(BELLY, BELLY_LINE, smooth(.38, .48, plates) * .7)
        out = mix(base, pale, throat * smooth(.20, .10, np.abs(x)))
        mouth = smooth(.3, .7, n[:, 1]) * smooth(-.05, .10, z)
        out = mix(out, hexc("6E1F28"), mouth)
        out = mix(out, hexc("3A0E14"), mouth * smooth(.10, .02, np.abs(x)) * .6)
        return kit.cel(out, n, dark=.80)
    out = base
    mouth = smooth(-.35, -.75, n[:, 1]) * smooth(.0, .15, z)
    out = mix(out, hexc("6E1F28"), mouth)
    # eyes: a red slit under the brow, ringed with ink
    for s in (1, -1):
        e = np.array([s * .39, .245, .36])
        d = (p - e) / np.array([.09, .045, .12])
        r = np.sqrt((d ** 2).sum(1))
        side_ok = (n[:, 0] * s) > .1
        ring = smooth(1.25, 1.0, r) * side_ok
        out = mix(out, INK, ring)
        out = mix(out, hexc("D8203A"), smooth(1.0, .8, r) * side_ok)
        out = mix(out, hexc("FFB0A0"), smooth(.45, .2, np.hypot(d[:, 0] * 2.5, (d[:, 1] - .2) * 1.5, )) * smooth(1, .8, r) * side_ok * .0)
        slit = smooth(.18, .08, np.abs((p[:, 2] - e[2]) / .12)) * smooth(1.0, .7, r) * side_ok
        out = mix(out, hexc("2A0408"), slit)
        # nostrils
        q = (p - np.array([s * .085, .07, 1.33])) / np.array([.03, .022, .035])
        out = mix(out, INK, smooth(1.0, .6, np.sqrt((q ** 2).sum(1))))
    # pale lip line along the mouth
    lip = smooth(-.10, -.25, n[:, 1]) * smooth(-.6, -.35, n[:, 1]) * smooth(.2, .4, z)
    out = mix(out, hexc("8C8A90"), lip * .4)
    return kit.cel(out, n, dark=.80)


def paint_skull(p, n, u, v):
    return head_paint(p, n, u, v)


def paint_jaw(p, n, u, v):
    return head_paint(p, n, u, v, True)


def paint_crest(p, n, u, v):
    t = u
    across = (v % .5) * 2
    ribs = 10
    rib = np.abs(((across * ribs + .5) % 1.0) - .5)
    base = mix(hexc("3D63C8"), hexc("6FA6EC"), smooth(.05, .55, t))
    base = mix(base, hexc("B49AE6"), smooth(.45, .95, t))
    base = mix(base, hexc("E2B9F0"), smooth(.80, 1.0, t) * .6)
    veins = smooth(.12, .02, np.abs(((across * ribs * 3 + .5) % 1.0) - .5)) * .18
    base = mix(base, hexc("2A3A80"), veins)
    out = mix(base, hexc("1E2234"), smooth(.07, .025, rib) * (.4 + .6 * smooth(1.0, .2, t)))
    out = mix(out, hexc("15182A"), smooth(.10, .0, t) * .8)
    out = mix(out, hexc("2A2450"), smooth(.93, 1.0, t) * .55)
    if n is not None:
        out = kit.cel(out, n, dark=.86)
    return out


def paint_spike(p, n, u, v):
    out = mix(SCALE_DARK, hexc("5368B0"), smooth(.4, 1.0, v) * .65)
    out = mix(out, hexc("9A86D8"), smooth(.85, 1.0, v) * .4)
    return kit.cel(out, n, dark=.80) if n is not None else out


def paint_horn(p, n, u, v):
    out = mix(hexc("23262E"), hexc("8A8C98"), smooth(.3, 1.0, u))
    return kit.cel(out, n, dark=.78)


def paint_tooth(p, n, u, v):
    return mix(hexc("EDE6D2"), hexc("B8AC90"), smooth(.6, 0, v) * .5)


paint_tooth.flat = True


def charts(atlas):
    atlas.chart("coil", 560, 288, paint_coil)
    atlas.chart("neck", 384, 240, paint_neck)
    atlas.chart("skull", 400, 228, paint_skull)
    atlas.chart("jaw", 256, 160, paint_jaw)
    atlas.chart("crest", 256, 320, paint_crest)
    atlas.chart("spike", 96, 96, paint_spike)
    atlas.chart("horn", 96, 64, paint_horn)
    atlas.chart("tooth", 32, 32, paint_tooth)
    for c in ("coil", "neck"):
        atlas.charts[c]["paint"].flat = False


# ---------- build ----------

def build():
    rows, cpath, cs, stops = rig_rows()
    rig = Rig(rows)
    tips = tips_of(rig, cpath, cs)
    body = []
    coil = coil_part()
    path, rad, up = coil.coil
    total = np.r_[0, np.cumsum(length(np.diff(path, axis=0)))][-1] / cs[-1]
    names = [n for n in rig.names if n.startswith("Coil")][::-1]
    at = list(stops[::-1] * total)
    centres = [(a + b) / 2 for a, b in zip([0] + at[:-1], at)] + [cs[-1] * total - .8]
    kit.bind(coil, names + ["Trunk"])
    coil.centres = centres
    body.append(coil)
    fins = ridge(path, rad, up, every=3 if kit.LOD["k"] > .7 else 4, size=.52)
    kit.bind(fins, coil.bones)
    fins.centres = centres
    body.append(fins)
    necks = {}
    for side in SIDES:
        part, npath, nrad, nup = neck_part(side)
        chain = ["Trunk"] + [f"Neck{side}{k + 1}" for k in range(JOINTS_A_NECK)] + [f"Head{side}"]
        L = np.r_[0, np.cumsum(length(np.diff(npath, axis=0)))][-1]
        centres = [-L / 12] + [(k + .5) * L / JOINTS_A_NECK for k in range(JOINTS_A_NECK)] + [L + .15]
        kit.bind(part, chain)
        part.centres = centres
        body.append(part)
        nf = ridge(npath, nrad, nup, every=3 if kit.LOD["k"] > .7 else 3, size=.40, start=.12, stop=.80)
        kit.bind(nf, chain)
        nf.centres = centres
        body.append(nf)
        sf = side_fins(npath, nrad, nup, size=.85 * HEAD[side]["size"])
        kit.bind(sf, chain)
        sf.centres = centres
        body.append(sf)
        necks[side] = part
    # heads made once at size 1, facing +Z
    made = dict(skull=skull(), jaw=jaw(), horns=horns(), crest=crest(1.0))
    if kit.LOD["k"] > .7:
        made["upper"], made["lower"] = teeth(True), teeth(False)
    rigid, paint_src = [], [made["skull"], made["jaw"]] + made["crest"]
    for side in SIDES:
        R, size = head_frame(side)
        hp = rig.at[rig.index[f"Head{side}"]]
        on_head = [made["skull"]] + made["horns"] + ([made["upper"]] if "upper" in made else [])
        on_jaw = [made["jaw"]] + ([made["lower"]] if "lower" in made else [])
        on_crest = made["crest"]

        def placed(parts, name):
            out = []
            for prt in parts:
                c = join(name, [prt])
                out.append(moved(c, R, hp, size))
            return out
        rigid.append((f"Head{side}Mesh", f"Head{side}", placed(on_head, "Skull" + side)))
        rigid.append((f"Jaw{side}Mesh", f"Jaw{side}", placed(on_jaw, "Jaw" + side)))
        rigid.append((f"Crest{side}Mesh", f"Crest{side}", placed(on_crest, "Crest" + side)))
    return rig, tips, body, rigid, paint_src, made


# ---------- motion ----------

def chain(side):
    return [f"Neck{side}{k + 1}" for k in range(JOINTS_A_NECK)]


class Body:
    """Places a whole pose from a few numbers a frame."""

    def __init__(self, rig):
        self.rig = rig
        self.coil = [n for n in rig.names if n.startswith("Coil")]
        self.ang = np.array([np.arctan2(rig.at[rig.index[c]][0], rig.at[rig.index[c]][2]) for c in self.coil])

    def pose(self, coil=None, trunk=np.eye(3), necks=None, heads=None, jaws=None, crests=None, solve=None):
        """coil(name, index, rest place) -> (move, rotation). necks[side]: rows of local rotations a neck joint.
        heads/jaws/crests[side]: local rotation in the head's own frame (pitch > 0 lowers the nose, opens the jaw, lays the crest).
        solve[side]: (target of the snout, rounds) to bend the neck after the rest is set."""
        q = Pose(self.rig)
        q.set("Root")
        for i, c in enumerate(self.coil):
            mv, rot = coil(c, i, self.rig.at[self.rig.index[c]]) if coil else (np.zeros(3), np.eye(3))
            q.set(c, world=rot, move=mv)
        q.set("Trunk", world=trunk)
        for side in SIDES:
            R, size = head_frame(side)
            rows = (necks or {}).get(side) or [np.eye(3)] * JOINTS_A_NECK
            for k, name in enumerate(chain(side)):
                q.set(name, local=rows[k])
            q.set(f"Head{side}", local=self.local_head(heads, side, R))
            q.set(f"Jaw{side}", local=R @ (jaws or {}).get(side, np.eye(3)) @ R.T)
            q.set(f"Crest{side}", local=R @ (crests or {}).get(side, np.eye(3)) @ R.T)
            if solve and side in solve:
                self.reach(q, side, *solve[side], heads=heads, jaws=jaws, crests=crests)
        return q

    @staticmethod
    def local_head(heads, side, R):
        return R @ (heads or {}).get(side, np.eye(3)) @ R.T

    def snout(self, q, side):
        R, size = head_frame(side)
        return q.spot(f"Head{side}", R @ SNOUT * size)

    def reach(self, q, side, target, rounds=10, stiff=None, heads=None, jaws=None, crests=None, keep=0.0):
        """Bend the neck so that the snout comes to the target: turns at each neck joint, from the head down."""
        names = chain(side)
        stiff = stiff or [.10, .16, .22, .26, .30, .34]
        loc = [q.world[self.rig.index[n]] if i == 0 else q.world[self.rig.index[names[i - 1]]].T @ q.world[self.rig.index[n]] for i, n in enumerate(names)]
        loc[0] = q.world[self.rig.index["Trunk"]].T @ q.world[self.rig.index[names[0]]]
        R, _ = head_frame(side)
        for _ in range(rounds):
            for k in reversed(range(len(names))):
                at = q.place[self.rig.index[names[k]]]
                tip = self.snout(q, side)
                turn_ = kit.unit(tip - at), kit.unit(np.asarray(target) - at)
                w = q.world[self.rig.index[names[k]]]
                rot = between(*turn_, most=stiff[k])
                parent = q.world[self.rig.index["Trunk" if k == 0 else names[k - 1]]]
                loc[k] = parent.T @ rot @ w
                for j in range(k, len(names)):
                    q.set(names[j], local=loc[j])
                q.set(f"Head{side}", local=self.local_head(heads, side, R))
                q.set(f"Jaw{side}", local=R @ (jaws or {}).get(side, np.eye(3)) @ R.T)
                q.set(f"Crest{side}", local=R @ (crests or {}).get(side, np.eye(3)) @ R.T)
        return length(self.snout(q, side) - target)


def wave(t, w, phase=0.0):
    return np.sin(w * t + phase)


def sway(t, side, amp=1.0, fast=1):
    """Neck rows of an idle sway, a loop of 4 s."""
    w = TAU / 4.0 * fast
    ph = dict(Left=0.0, Mid=2.1, Right=4.2)[side]
    rows = []
    for k in range(JOINTS_A_NECK):
        p = amp * (.030 * np.sin(w * t + ph - k * .55) + .012 * np.sin(2 * w * t + ph * 1.3 - k * .4))
        y = amp * .030 * np.sin(w * t + ph + 1.0 - k * .45)
        rows.append(turn(p, y))
    return rows


def idle_head(t, side, amp=1.0):
    w = TAU / 4.0
    ph = dict(Left=0.0, Mid=2.1, Right=4.2)[side]
    return turn(amp * .05 * np.sin(w * t + ph - 2.5), amp * .06 * np.sin(w * t + ph + .4))


def idle_jaw(t, side, amp=1.0):
    w = TAU / 4.0
    ph = dict(Left=0.0, Mid=2.1, Right=4.2)[side]
    return rx(.06 + amp * .05 * (.5 + .5 * np.sin(2 * w * t + ph)))


def idle_crest(t, side):
    w = TAU / 4.0
    return rx(.04 * np.sin(2 * w * t + dict(Left=0.0, Mid=2.1, Right=4.2)[side] + 1))


def breathe(t, amp=1.0):
    w = TAU / 4.0

    def f(name, i, at):
        k = np.sin(w * t - i * .35)
        rad = kit.unit(np.array([at[0], 0, at[2]]))
        return np.array([0, .025 * amp * (k + 1) * .5, 0]) + rad * .03 * amp * k, np.eye(3)
    return f


def idle_pose(body, t, amp=1.0, span=None):
    """The idle at time t; with span (the length of a one-shot clip) it runs one whole loop over the clip."""
    if span:
        t = t / span * 4.0
    necks = {s: sway(t, s, amp) for s in SIDES}
    return dict(coil=breathe(t, amp), trunk=turn(.012 * np.sin(TAU / 4 * t), .015 * np.sin(TAU / 4 * t + 1)), necks=necks,
                heads={s: idle_head(t, s, amp) for s in SIDES}, jaws={s: idle_jaw(t, s, amp) for s in SIDES}, crests={s: idle_crest(t, s) for s in SIDES})


def clip_idle(body):
    n = 4 * FPS
    return [body.pose(**idle_pose(body, f / FPS)) for f in range(n)]


def snout_rest(body, side):
    q = body.pose()
    return body.snout(q, side)


def ease_io(a, b, t):
    return smooth(a, b, t)


def bite_clip(body, side, length_s, tell, target_fn, jaw_fn, head_fn, crest_fn=None, strike=(1.0, 1.2), rounds=8):
    """One head bites: an idle base for the others, the biting neck bent by a reach towards target_fn(t)."""
    frames = []
    for f in range(int(length_s * FPS) + 1):
        t = f / FPS
        args = idle_pose(body, t, span=length_s)
        args["jaws"][side] = jaw_fn(t)
        args["heads"][side] = head_fn(t)
        if crest_fn:
            args["crests"][side] = crest_fn(t)
        target, k = target_fn(t)
        q = body.pose(**args)
        if k > 1e-3:
            rest_tip = body.snout(q, side)
            goal = rest_tip + (np.asarray(target) - rest_tip) * k
            body.reach(q, side, goal, rounds=rounds, heads=args["heads"], jaws=args["jaws"], crests=args["crests"])
        frames.append(q)
    return frames


def clip_bite_mid(body):
    """Lower jaw lifted, a long breath with the head drawn back and high, then a straight peck forward and down."""
    home = snout_rest(body, "Mid")
    back = home + np.array([0, .55, -1.35])
    hit = np.array([0, 1.45, 6.0])

    def target(t):
        if t < .95:
            return back, ease_io(0, .9, t)
        if t < 1.20:
            k = ease_io(.95, 1.18, t)
            return back + (hit - back) * k, 1.0
        if t < 1.45:
            return hit, 1.0
        return hit, 1 - ease_io(1.45, 2.1, t)
    jaw = lambda t: rx(.02 + .55 * ease_io(.98, 1.10, t) * (1 - ease_io(1.15, 1.24, t)) + .10 * ease_io(1.3, 1.6, t) * (1 - ease_io(1.7, 2.1, t)))  # noqa: E731
    head = lambda t: turn(-.35 * ease_io(.1, .9, t) * (1 - ease_io(.95, 1.15, t)) + .25 * ease_io(1.0, 1.18, t) * (1 - ease_io(1.5, 2.1, t)))  # noqa: E731
    crest = lambda t: rx(-.25 * ease_io(.2, .9, t) * (1 - ease_io(1.2, 1.8, t)))  # noqa: E731
    return bite_clip(body, "Mid", 2.1, None, target, jaw, head, crest)


def clip_bite_left(body):
    """Crest laid flat on the neck, two short hisses, then a bite that sweeps across."""
    home = snout_rest(body, "Left")
    wide = home + np.array([1.4, -1.6, .9])
    hit = np.array([.5, 1.55, 5.4])

    def target(t):
        if t < .90:
            return wide, ease_io(0, .7, t)
        if t < 1.18:
            k = ease_io(.90, 1.16, t)
            mid = (wide + hit) / 2 + np.array([.3, 0, .9])
            pt = (1 - k) ** 2 * wide + 2 * k * (1 - k) * mid + k * k * hit
            return pt, 1.0
        if t < 1.40:
            return hit, 1.0
        return hit, 1 - ease_io(1.40, 2.0, t)
    hiss = lambda t: .30 * (np.exp(-((t - .38) / .06) ** 2) + np.exp(-((t - .62) / .06) ** 2))  # noqa: E731
    jaw = lambda t: rx(.04 + hiss(t) + .60 * ease_io(.90, 1.02, t) * (1 - ease_io(1.12, 1.20, t)))  # noqa: E731
    head = lambda t: turn(.10 * ease_io(0, .6, t) * (1 - ease_io(1.3, 2.0, t)), -.25 * ease_io(.9, 1.15, t) * (1 - ease_io(1.4, 2.0, t)), .25 * ease_io(.9, 1.1, t) * (1 - ease_io(1.4, 2.0, t)))  # noqa: E731
    crest = lambda t: rx(-.85 * ease_io(0, .3, t) * (1 - ease_io(1.3, 1.9, t)))  # noqa: E731
    return bite_clip(body, "Left", 2.0, None, target, jaw, head, crest)


def clip_bite_right(body):
    """The jaw knocks the ground once, then the head bites upward from low."""
    home = snout_rest(body, "Right")
    knock = np.array([-3.1, .80, 4.6])
    lift = np.array([-1.4, 3.8, 5.6])

    def target(t):
        if t < .55:
            return knock + np.array([0, .45, 0]), ease_io(0, .5, t)
        if t < .75:
            return knock + np.array([0, .45 * (1 - ease_io(.55, .66, t)) + .25 * ease_io(.66, .75, t), 0]), 1.0
        if t < 1.00:
            return knock + np.array([0, .25 + .05 * np.sin((t - .75) * 30), -.15]), 1.0
        if t < 1.25:
            k = ease_io(1.0, 1.23, t)
            return knock + np.array([0, .25, -.15]) + (lift - knock) * k, 1.0
        if t < 1.45:
            return lift, 1.0
        return lift, 1 - ease_io(1.45, 2.2, t)
    jaw = lambda t: rx(.05 + .35 * ease_io(.45, .55, t) * (1 - ease_io(.58, .64, t)) + .62 * ease_io(1.0, 1.12, t) * (1 - ease_io(1.20, 1.28, t)))  # noqa: E731
    head = lambda t: turn(.30 * ease_io(0, .5, t) * (1 - ease_io(1.0, 1.2, t)) - .45 * ease_io(1.05, 1.25, t) * (1 - ease_io(1.5, 2.2, t)))  # noqa: E731
    return bite_clip(body, "Right", 2.2, None, target, jaw, head)


def clip_roar(body):
    frames = []
    T = 2.6
    for f in range(int(T * FPS) + 1):
        t = f / FPS
        args = idle_pose(body, t, amp=1 - ease_io(0, .5, t) * (1 - ease_io(2.0, 2.6, t)), span=T)
        up_ = ease_io(.1, .8, t) * (1 - ease_io(2.0, 2.6, t))
        shake = ease_io(.8, 1.0, t) * (1 - ease_io(1.8, 2.1, t))
        for side in SIDES:
            ph = dict(Left=0.0, Mid=1.0, Right=2.0)[side]
            rows = []
            for k in range(JOINTS_A_NECK):
                lean = -.07 * up_ * (1 if k < 3 else .5)
                out = SIDES[side] * .05 * up_
                rows.append(args["necks"][side][k] @ turn(lean + .02 * shake * np.sin(t * 40 + ph + k), 0, -out))
            args["necks"][side] = rows
            args["heads"][side] = turn(-.55 * up_ + .05 * shake * np.sin(t * 37 + ph), .06 * shake * np.sin(t * 29 + ph))
            args["jaws"][side] = rx(.06 + .80 * ease_io(.5, .85, t) * (1 - ease_io(1.9, 2.3, t)) + .05 * shake * np.sin(t * 50 + ph))
            args["crests"][side] = rx(.35 * ease_io(.4, .8, t) * (1 - ease_io(2.0, 2.4, t)) + .06 * shake * np.sin(t * 45 + ph))
        args["trunk"] = turn(-.06 * up_)
        frames.append(body.pose(**args))
    return frames


def clip_wave(body):
    """Ring-hall roller: the right head bites the outer stone trough, the coil draws tight for 3 s, then sweeps outward."""
    T = 6.0
    trough = np.array([-5.2, 1.25, 1.9])
    frames = []
    for f in range(int(T * FPS) + 1):
        t = f / FPS
        calm = 1 - ease_io(0, .5, t) * (1 - ease_io(5.0, 6.0, t))
        args = idle_pose(body, t, amp=calm, span=T)
        tight = ease_io(.6, 3.6, t) * (1 - ease_io(3.75, 4.05, t))
        sweep = ease_io(3.75, 4.10, t) * (1 - ease_io(4.5, 5.6, t))
        shiver = ease_io(1.0, 3.6, t) * (1 - ease_io(3.7, 3.8, t))
        front = (t - 3.75) / .7 * TAU  # the place round the ring where the wave stands

        def coil(name, i, at, t=t):
            rad = kit.unit(np.array([at[0], 0, at[2]]))
            ang = body.ang[i]
            bump = sweep * (.25 + .45 * np.clip(np.cos(ang - front), 0, 1))
            mv = rad * (-.32 * tight + bump) + np.array([0, .12 * tight + .03 * shiver * np.sin(t * 55 + i), 0])
            return mv, turn(0, .05 * sweep * np.sin(ang - front))
        args["coil"] = coil
        args["trunk"] = turn(.04 * tight - .08 * sweep, 0, .04 * sweep * np.sin(t * 6))
        for side in ("Left", "Mid"):
            up_ = ease_io(.5, 1.5, t) * (1 - ease_io(4.6, 5.6, t))
            rows = []
            for k in range(JOINTS_A_NECK):
                rows.append(args["necks"][side][k] @ turn(-.06 * up_ + .015 * shiver * np.sin(t * 33 + k), .06 * sweep * np.sin(t * 7 + k * .5)))
            args["necks"][side] = rows
            args["heads"][side] = turn(-.45 * up_ + .3 * sweep)
            args["jaws"][side] = rx(.1 + .6 * up_ * (1 - sweep * .5) + .05 * shiver * np.sin(t * 40))
            args["crests"][side] = rx(.30 * up_)
        k = ease_io(.1, .75, t) * (1 - ease_io(4.3, 5.4, t))
        args["jaws"]["Right"] = rx(.05 + .70 * ease_io(.3, .6, t) * (1 - ease_io(.70, .80, t)) + .15 * ease_io(.75, .8, t) * (1 - ease_io(4.2, 4.5, t)))
        args["heads"]["Right"] = turn(.45 * k)
        q = body.pose(**args)
        if k > 1e-3:
            rest_tip = body.snout(q, "Right")
            pull = np.array([0, .03 * shiver * np.sin(t * 50), 0])
            body.reach(q, "Right", rest_tip + (trough + pull - rest_tip) * k, rounds=10, heads=args["heads"], jaws=args["jaws"], crests=args["crests"])
        frames.append(q)
    return frames, trough


def clip_regrow(body, side):
    """A destroyed head grows back: the stump hangs low, lifts while the head swells out of it (scale track on the head
    joint, 0 to 1 with a little overshoot), then the new head roars. Returns the poses and the scale a frame."""
    T = 3.0
    frames, scale = [], []
    sgn = SIDES[side]
    for f in range(int(T * FPS) + 1):
        t = f / FPS
        args = idle_pose(body, t, span=T)
        droop = 1 - ease_io(.15, 1.8, t)
        roar = pulse_(t, 1.85, 2.15, 2.45, 2.95)
        rows = []
        for k in range(JOINTS_A_NECK):
            w = .4 if k < 2 else 1.0
            rows.append(args["necks"][side][k] @ turn(.20 * droop * w - .05 * roar * w + .03 * droop * np.sin(t * 9 + k), 0, -sgn * .10 * droop * w))
        args["necks"][side] = rows
        args["heads"][side] = turn(.35 * droop - .55 * roar)
        args["jaws"][side] = rx(.06 + .25 * droop + .80 * roar)
        args["crests"][side] = rx(-.6 * droop + .35 * roar)
        g = ease_io(.25, 1.65, t)
        frames.append(body.pose(**args))
        scale.append(max(.001, g * (1 + .14 * np.exp(-((t - 1.72) / .14) ** 2))))
    return frames, np.array(scale)


def pulse_(t, a, b, c, d):
    return ease_io(a, b, t) * (1 - ease_io(c, d, t))


def clip_death(body):
    """Thrashing, then the necks fall one after another over the coil, the right first; the coil sags."""
    T = 5.0
    falls = dict(Right=(1.0, 2.2, np.array([-4.9, 1.02, 3.4])), Left=(1.6, 2.9, np.array([4.6, 1.02, 3.9])), Mid=(2.3, 3.6, np.array([.5, 1.15, 6.4])))
    frames = []
    for f in range(int(T * FPS) + 1):
        t = f / FPS
        thrash = ease_io(0, .3, t) * (1 - ease_io(1.0, 2.3, t))
        args = idle_pose(body, t, amp=1 - ease_io(0, 1.5, t))
        sag = ease_io(2.0, 4.2, t)

        def coil(name, i, at, t=t, sag=sag):
            rad = kit.unit(np.array([at[0], 0, at[2]]))
            return rad * .10 * sag + np.array([0, -.06 * sag * smooth(1.6, 2.0, at[1]), 0]), np.eye(3)
        args["coil"] = coil
        args["trunk"] = turn(.10 * sag)
        q0 = None
        for side in SIDES:
            ph = dict(Left=0.0, Mid=1.3, Right=2.6)[side]
            rows = []
            for k in range(JOINTS_A_NECK):
                rows.append(args["necks"][side][k] @ turn(.10 * thrash * np.sin(t * 9 + ph + k * .6), .14 * thrash * np.sin(t * 7 + ph + k * .5)))
            args["necks"][side] = rows
            a, b, _ = falls[side]
            limp = ease_io(a, b, t)
            args["heads"][side] = turn(-.3 * thrash * np.sin(t * 8 + ph) + .25 * limp, .2 * thrash * np.sin(t * 6 + ph), .5 * limp * SIDES[side] + .3 * limp * (side == "Mid"))
            args["jaws"][side] = rx(.1 + .7 * thrash * (.5 + .5 * np.sin(t * 11 + ph)) + .35 * limp)
            args["crests"][side] = rx(-.4 * limp)
        q = body.pose(**args)
        for side in SIDES:
            a, b, ground = falls[side]
            k = ease_io(a, b, t) ** 1.6
            if k > 1e-3:
                rest_tip = body.snout(q, side)
                bounce = np.array([0, .25 * np.sin(np.clip((t - b) / .35, 0, 1) * np.pi) * (t > b), 0])
                body.reach(q, side, rest_tip + (ground + bounce - rest_tip) * k, rounds=10, heads=args["heads"], jaws=args["jaws"], crests=args["crests"])
        frames.append(q)
        q0 = q
    return frames


# ---------- checks ----------

def rigid_world(q, rig, joint, mesh):
    i = rig.index[joint]
    return mesh["points"] @ q.world[i].T + q.place[i]


def lowest_all(q, rig, mesh, rigid):
    low = kit.lowest(mesh, rig, q)
    for title, joint, m in rigid:
        low = min(low, rigid_world(q, rig, joint, m)[:, 1].min())
    return low


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    which = [a for a in args if a in ("fine", "low")] or ["fine", "low"]
    shape_only = "shape" in args
    OUT.mkdir(parents=True, exist_ok=True)
    WORK.mkdir(exist_ok=True)
    atlas = Atlas(1024)
    charts(atlas)
    atlas.pack()
    image = None
    for version in ("fine", "low"):
        if version not in which and not (version == "fine" and image is None and "low" in which):
            continue
        kit.LOD["k"] = 1.0 if version == "fine" else .5
        rig, tips, body_parts, rigid, paint_src, made = build()
        if image is None:
            for p in body_parts + paint_src + made["horns"] + [made.get("upper", made["skull"])]:
                p.n = p.normals()
            pic = atlas.paint(body_parts + paint_src + made["horns"] + ([made["upper"]] if "upper" in made else []))
            image = {s: kit.jpeg_bytes(pic, WORK / f"floor085_boss_{s}.jpg", s, 90) for s in (1024, 512)}
        if version not in which:
            continue
        mesh = kit.skin_mesh(body_parts, atlas, rig, tips)
        rmesh = [(title, joint, kit.rigid_mesh(parts, atlas, rig.at[rig.index[joint]])) for title, joint, parts in rigid]
        tris = len(mesh["faces"]) + sum(len(m["faces"]) for _, _, m in rmesh)
        body = Body(rig)
        clips = {}
        trough = None
        grow = {}
        if not shape_only:
            clips["Idle"] = clip_idle(body)
            clips["Bite"] = clip_bite_mid(body)
            clips["BiteLeft"] = clip_bite_left(body)
            clips["BiteRight"] = clip_bite_right(body)
            clips["Wave"], trough = clip_wave(body)
            clips["Roar"] = clip_roar(body)
            clips["Death"] = clip_death(body)
            for side in ("Right", "Left"):
                clips[f"Regrow{side}"], grow[f"Regrow{side}"] = clip_regrow(body, side)
        name = "boss_trihead" + ("" if version == "fine" else "_low")
        extras = dict(heads=["HeadLeft", "HeadMid", "HeadRight"], breakable="HeadRight", rightHeadSide="-X (player's left when facing the boss)",
                      clips=list(clips), height=round(float(mesh["points"][:, 1].max()), 2), waveTrough=None if trough is None else [round(float(v), 2) for v in trough])
        extras["regrow"] = "RegrowRight / RegrowLeft: show the head joint again and play; the clip scales the joint from 0 to 1"
        facts = kit.write_glb(OUT / f"{name}.glb", name, mesh, rig, image[1024 if version == "fine" else 512], clips, extras=extras,
                              rigid=[(t, j, m) for t, j, m in rmesh], thin=.0005)
        for clip, sc in grow.items():
            kit.add_track(OUT / f"{name}.glb", clip, "Head" + clip[6:], "scale", np.arange(len(sc)) / FPS, np.repeat(sc[:, None], 3, 1))
        facts["triangles"] = tris
        kit.check(facts, 25000 if version == "fine" else 10000, 64)
        print("BOSS", version, "triangles", tris, "skinned", len(mesh["faces"]), "joints", len(rig.names), "height", extras["height"])
        for clip, frames in clips.items():
            lows = [lowest_all(q, rig, mesh, rmesh) for q in frames]
            first, last = frames[0].locals(), frames[-1].locals()
            gap = np.abs(first[1] - last[1]).max()
            print(f"  {clip:9s} frames {len(frames):3d} lowest {min(lows) * 1000:7.1f} mm  loop gap {gap * 1000:6.1f} mm")


if __name__ == "__main__":
    main()
