"""Dresses a reduced CC0 base body (scripts/data) as a townsperson: one mesh, one painted 1024 picture, 18 bones.

Two sets of places are kept for every point: `q` in the base's own T pose, where garments and paint are laid out,
and `p` in the rest pose of the finished person. Lengths are metres, -Y is the front, +X the left hand.
"""
import math

import bpy
from mathutils import Euler, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
import numpy as np

from floor_024_kit import spline

FPS = 24
SIZE = 1024
OVER = 2  # The picture is painted this many times larger and averaged down.
PAD = 3
BONES = ["Root", "Hips", "Spine", "Chest", "Neck", "Head"] + [b + s for s in (".L", ".R") for b in (
    "UpperArm", "LowerArm", "Hand", "UpperLeg", "LowerLeg", "Foot")]
AFTER = {"Hips": "Spine", "Spine": "Chest", "Chest": "Neck", "Neck": "Head", "UpperArm": "LowerArm", "LowerArm": "Hand",
         "UpperLeg": "LowerLeg", "LowerLeg": "Foot"}
TOP = {"Hips": "Root", "UpperArm": "Chest", "UpperLeg": "Hips"}


def ours(joint):
    """The bone of our figures that a joint of the base belongs to."""
    if joint in ("upperChest", "leftShoulder", "rightShoulder"):
        return "Chest"
    for side, tag in (("left", ".L"), ("right", ".R")):
        if joint.startswith(side):
            name = joint[len(side):]
            return ("Foot" if name == "Toes" else name if name + tag in BONES else "Hand") + tag
    return joint.capitalize()


def length(v):
    return np.sqrt(np.einsum("...i,...i", v, v))


def unit(v):
    return v / np.maximum(length(v), 1e-9)[..., None]


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bump(p, centre, radii):
    return np.exp(-np.square((p - centre) / np.asarray(radii)).sum(-1))


def turn(x=0, y=0, z=0):
    return np.array(Euler([math.radians(a) for a in (x, y, z)]).to_matrix())


def triangles(faces):
    faces = np.asarray(faces)
    return faces if faces.shape[1] == 3 else np.concatenate([faces[:, :3], faces[:, [0, 2, 3]]])


def normals(points, faces):
    tri = triangles(faces)
    a, b, c = (points[tri[:, i]] for i in range(3))
    flat, out = np.cross(b - a, c - a), np.zeros_like(points)
    for i in range(3):
        np.add.at(out, tri[:, i], flat)
    return unit(out)


def edges_of(faces):
    return np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])


def borders(faces):
    """Loops of border points, each in the direction of its faces."""
    edges = edges_of(faces).tolist()
    known = {tuple(e) for e in edges}
    after = {a: b for a, b in edges if (b, a) not in known}
    loops = []
    while after:
        loop = [next(iter(after))]
        while loop[-1] in after:
            loop.append(after.pop(loop[-1]))
        loops.append(loop[:-1])
    return loops


def cut(data, faces, field):
    """Keeps the part of a triangle mesh where field > 0, with a clean edge. data: rows of values that mix."""
    data, made, out = list(data), {}, []

    def edge(a, b):
        key = (min(a, b), max(a, b))
        if key not in made:
            k = np.clip(field[key[0]] / (field[key[0]] - field[key[1]]), .02, .98)
            made[key] = len(data)
            data.append(data[key[0]] * (1 - k) + data[key[1]] * k)
        return made[key]
    for face in faces.tolist():
        ring = []
        for a, b in zip(face, face[1:] + face[:1]):
            if field[a] > 0:
                ring.append(a)
            if (field[a] > 0) != (field[b] > 0):
                ring.append(edge(a, b))
        out += [[ring[0], ring[i], ring[i + 1]] for i in range(1, len(ring) - 1)]
    used, out = np.unique(np.array(out), return_inverse=True)
    return np.array(data)[used], out.reshape(-1, 3)


# ---------- the body ----------

class Body:
    def __init__(self, path, build, pose, face):
        d = np.load(path)
        self.names, self.up = [str(n) for n in d["joints"]], d["parents"]
        self.q, self.faces = d["skin_points"].astype(float), d["skin_faces"].astype(int)
        self.labels = np.array([str(d["labels"][i]) for i in d["skin_labels"]])
        self.joints = d["places"].astype(float)
        self.eye_q, self.eye_faces = d["eye_points"].astype(float), d["eye_faces"].astype(int)
        moves = {str(k): (a.astype(float), b.astype(float)) for k, a, b in zip(d["shapes"], d["skin_moves"], d["eye_moves"])}
        w = d["skin_weights"].astype(float)
        self.full = w / w.sum(1, keepdims=True)
        self.w = np.zeros((len(w), len(BONES)))
        for i, name in enumerate(self.names):
            self.w[:, BONES.index(ours(name))] += self.full[:, i]

        loops = [l for l in borders(self.faces) if self.q[l, 2].min() > .2]
        self.mouth = min(loops, key=lambda l: abs(self.q[l, 0].mean()))
        self.eyes = sorted((l for l in loops if len(l) == 24), key=lambda l: -self.q[l, 0].mean())
        head = self.points_of("face")
        head = head[np.abs(self.q[head, 0]) < .012]
        eye = self.q[self.eyes[0]]
        self.mark = dict(chin=self.q[head, 2].min(), top=self.q[:, 2].max(), mouth=self.q[self.mouth].mean(0) * [0, 1, 1],
                         eye=(eye.min(0) + eye.max(0)) / 2, nose=self.q[head][np.argmin(self.q[head, 1])] * [0, 1, 1])
        for name, (skin, eye) in moves.items():
            moves[name] = self._face(self.q + skin, face), self._face(self.eye_q + eye, face)
        self.q, self.eye_q = self._face(self.q, face), self._face(self.eye_q, face)
        self.mark = {k: self._face(v[None], face)[0] if np.ndim(v) else v for k, v in self.mark.items()}
        self.mark["chin"] -= face.get("chin", 0)
        if "beard" in face:
            on_face = np.isin(np.arange(len(self.q)), self.points_of("face"))
            grown = normals(self.q, self.faces) * (beard_mask(self.q, self.mark, face["beard"]) * on_face)[:, None] * face["beard"]["full"]
            self.q = self.q + grown
            moves = {k: (skin + grown, eye) for k, (skin, eye) in moves.items()}

        self.places, self.matrix = self._bones(build, pose)
        self.p, self.eye_p = self.posed(self.q), self.on_head(self.eye_q)
        self.shapes = {k: (self.posed(skin), self.on_head(eye)) for k, (skin, eye) in moves.items()}
        self.tree, self.near_q = KDTree(len(self.p)), KDTree(len(self.q))
        for tree, places in ((self.tree, self.p), (self.near_q, self.q)):
            for i, v in enumerate(places):
                tree.insert(v, i)
            tree.balance()
        self.bone_at = {}
        for i, name in enumerate(self.names):
            self.bone_at.setdefault(ours(name), self.places[i])
        self.skull = BVHTree.FromPolygons(self.q.tolist(), self.faces[np.isin(self.labels, ("face", "scalp"))].tolist())
        self.heart = np.array([0, self.q[self.points_of("scalp"), 1].mean() - .025, self.mark["eye"][2] + .022])

    def points_of(self, *labels):
        return np.unique(self.faces[np.isin(self.labels, labels)])

    def _face(self, p, face):
        """Reshapes the face in the base pose. See PEOPLE in build_floor_024_folk.py for the words."""
        m, p = self.mark, p.copy()
        level = ease(m["chin"] - .05, m["chin"] - .012, p[:, 2])
        wide, high = face.get("eyes", (1, 1))
        for side in (1, -1):
            c = m["eye"] * [side, 1, 1]
            k = np.exp(-(length((p - c) * [1, .8, 1.15]) / .034) ** 4)[:, None]
            p += k * ((p - c) * [wide - 1, 0, high - 1] + [side * face.get("gap", 0), face.get("sink", 0), face.get("lift", 0)])
        low = 1 - ease(m["mouth"][2] - .004, m["eye"][2] - .005, p[:, 2])
        p[:, 0] *= 1 + (face.get("jaw", 1) - 1) * low * level
        p[:, 0] *= 1 + (face.get("width", 1) - 1) * level * (1 - low * .6)
        p[:, 2] -= face.get("chin", 0) * (1 - ease(m["chin"], m["nose"][2], p[:, 2])) * level
        p[:, 1] -= face.get("nose", 0) * bump(p, m["nose"] + [0, .004, .004], (.016, .03, .022))
        p[:, 0] *= 1 + face.get("nostrils", 0) * bump(p, m["nose"] + [0, .008, -.006], (.02, .02, .012))
        if "flat" in face:
            # A child's chest: everything in front of the breastbone goes back by this share.
            z = np.linspace(m["chin"] - .55, m["chin"] - .10, 40)
            middle = np.abs(self.q[:, 0]) < .012
            bone = np.array([self.q[middle & (np.abs(self.q[:, 2] - h) < .02), 1].min() for h in z])
            line = np.interp(p[:, 2], z, np.maximum(bone, bone[-1] + (bone[0] - bone[-1]) * (z[-1] - z) / (z[-1] - z[0])))
            near = ease(m["chin"] - .55, m["chin"] - .48, p[:, 2]) * ease(m["chin"] - .10, m["chin"] - .14, p[:, 2]) * ease(.17, .13, np.abs(p[:, 0]))
            p[:, 1] += np.maximum(0, line - p[:, 1]) * face["flat"] * near
        p[:, 0] -= np.sign(p[:, 0]) * face.get("ears", 0) * np.clip((np.abs(p[:, 0]) - .085) / .02, 0, 1) * level
        return p

    def _bones(self, build, pose):
        """New joint places and the matrix of every joint. build: {joint (or "all" the others): scale along x, y, z in the base pose},
        pose: {joint: turn in degrees about the upright axes, from the wrist on about the axes of the arm in the base pose}. The right side mirrors the left unless it is named."""
        places, frames, turns = np.zeros_like(self.joints), [], []
        for i, name in enumerate(self.names):
            twin = name.replace("right", "left")
            size = np.array(build.get(name, build.get(twin, build.get("all", (1, 1, 1)))), float)
            a = pose.get(name)
            if a is None:
                a = np.array(pose.get(twin, (0, 0, 0)), float) * ((1, -1, -1) if twin != name else 1)
            r, u = turn(*a), self.up[i]
            if u < 0:
                places[i] = self.joints[i]
            else:
                r = turns[u] @ r if ours(name)[:4] == "Hand" else r @ turns[u]
                places[i] = places[u] + frames[u] @ (self.joints[i] - self.joints[u])
            turns.append(r)
            frames.append(r @ np.diag(size))
        foot = self.names.index("leftFoot")
        places[:, 2] -= places[foot, 2] - self.joints[foot, 2]
        return places, np.array(frames)

    def posed(self, q, full=None):
        full = self.full if full is None else full
        return sum(full[:, i:i + 1] * ((q - self.joints[i]) @ self.matrix[i].T + self.places[i]) for i in range(len(self.names)))

    def follow(self, q, count=6):
        """Takes places near the skin from the base pose to the rest pose. Returns them with their weights."""
        q = np.asarray(q, float).reshape(-1, 3)
        full = np.zeros((len(q), len(self.names)))
        for i, v in enumerate(q):
            for _, j, d in self.near_q.find_n(v, count):
                full[i] += self.full[j] / (d + .01) ** 2
        full /= full.sum(1, keepdims=True)
        w = np.zeros((len(q), len(BONES)))
        for i, name in enumerate(self.names):
            w[:, BONES.index(ours(name))] += full[:, i]
        return self.posed(q, full), w

    def on_head(self, q):
        i = self.names.index("head")
        return (np.asarray(q, float) - self.joints[i]) @ self.matrix[i].T + self.places[i]

    def skull_at(self, side, up, lift=0.0):
        """A place on the head in the base pose. side: degrees from the nose to the left ear, up: degrees above the eyes."""
        a, b = math.radians(side), math.radians(up)
        d = np.array([math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b)])
        hit = self.skull.ray_cast(Vector(self.heart + d * .4), Vector(-d))[0]
        return np.array(hit) + d * lift

    def front_at(self, x, z, lift=0.0):
        hit = self.skull.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0]
        return np.array([hit.x, hit.y - lift, hit.z])

    def weights_near(self, points, count=10, only=None):
        """Weights of the nearest skin. only: the bones that may hold the cloth."""
        out = np.zeros((len(points), len(BONES)))
        for i, p in enumerate(points):
            for _, j, d in self.tree.find_n(p, count):
                out[i] += self.w[j] / (d + .01) ** 2
        if only:
            out *= [b in only for b in BONES]
            out[out.sum(1) < 1e-6, BONES.index(only[0])] = 1
        return out / out.sum(1, keepdims=True)

    def limb(self, joints, start, end, rows):
        """Rings along a limb: position (1 for every bone), centres, directions and the radius of the flesh.
        The flesh is measured on the last two bones but the hand."""
        at = [self.places[self.names.index(j)] for j in joints]
        k = np.linspace(start, end, rows)
        bone = np.clip(k.astype(int), 0, len(at) - 2)
        p = np.array([at[b] + (at[b + 1] - at[b]) * (t - b) for b, t in zip(bone, k)])
        for _ in range(3):
            p[1:-1] = p[1:-1] * .5 + (p[:-2] + p[2:]) * .25
        d = unit(np.gradient(p, axis=0))
        mine = self.w[:, [BONES.index(ours(j)) for j in joints[-3:-1]]].sum(1) > .55
        skin, radius, centre = self.p[mine], np.zeros(rows), p.copy()
        for i in range(rows):
            v = skin - p[i]
            along = v @ d[i]
            v = (v - along[:, None] * d[i])[np.abs(along) < .022]
            v = v[length(v) < .11]
            if len(v) > 5:
                middle = (v.min(0) + v.max(0)) / 2
                centre[i], radius[i] = p[i] + middle, np.percentile(length(v - middle), 80)
        good = np.flatnonzero(radius)
        radius = np.interp(np.arange(rows), good, radius[good])
        for _ in range(2):
            centre[1:-1] = centre[1:-1] * .5 + (centre[:-2] + centre[2:]) * .25
        return k, centre, d, radius


def beard_mask(q, mark, spec, soft=.004):
    """Where the beard grows, 0 to 1: from the cheekbones along the jaw and around the mouth. spec["wide"]: only so far from the middle."""
    x, z, mouth = np.abs(q[:, 0]), q[:, 2], mark["mouth"][2]
    line = mouth + spec.get("raise", 0) + np.interp(x, [0, .016, .030, .050, .066, .078], [.0125, .0105, -.004, .004, .030, .055])
    k = ease(-soft * .4, soft, line - z) * ease(mark["chin"] - .046, mark["chin"] - .026, z)
    lips = np.exp(-(x / .0165) ** 6 - ((z - mouth + .0022) / .0048) ** 4)
    return k * (1 - lips) * ease(.030, .012, q[:, 1]) * ease(spec.get("wide", 1) + .006, spec.get("wide", 1), x)


# ---------- paint ----------

class Spot:
    """What a paint function sees: places p and q, directions n, and u and v on the part's own rectangle."""

    def __init__(self, v):
        self.p, self.q, self.n, self.u, self.v = v[:, :3], v[:, 3:6], unit(v[:, 6:9]), v[:, 9], v[:, 10]


def mix(a, b, k):
    k = np.asarray(k)[..., None]
    return a * (1 - k) + b * k


def shadow(color, depth=.66):
    """The second tone of a colour: darker and a little cooler."""
    return color * depth * np.array([.97, .94, 1.08])


def rough(p, scale, seed=0):
    """Smooth noise in space, about -1 to 1."""
    out, dice = np.zeros(len(p)), np.random.default_rng(seed)
    for k, amount in ((1, .6), (2.1, .4)):
        for _ in range(3):
            d, e = unit(dice.normal(size=3)), dice.normal(size=3)
            out += amount / 1.7 * np.sin(p @ d * scale * k + dice.random() * 6.28 + 1.3 * np.sin(p @ e * scale * k * .6))
    return out


def stroke(x, y, points, soft=.0006):
    """How much a drawn line covers each spot. points: (x, y, half width)."""
    best = np.full(np.shape(x), -1e9)
    for (ax, ay, ar), (bx, by, br) in zip(points, points[1:]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / max(dx * dx + dy * dy, 1e-12), 0, 1)
        best = np.maximum(best, ar + (br - ar) * t - np.hypot(x - ax - dx * t, y - ay - dy * t))
    return np.clip(best / soft * .5 + .5, 0, 1)


def curve(points, count=14):
    """A smooth line through (x, y, half width)."""
    return [tuple(r) for r in spline(np.c_[np.linspace(0, 1, len(points)), np.asarray(points, float)], count)]


# ---------- the dressed person ----------

class Figure:
    def __init__(self, name, body):
        self.name, self.body, self.parts, self.rects = name, body, [], []

    def rect(self, w, h, paint, ao=1.0):
        """A rectangle of the picture. Parts that name the same one share its paint."""
        self.rects.append(dict(w=int(w), h=int(h), paint=paint, ao=ao))
        return len(self.rects) - 1

    def add(self, p, faces, uv, rect, w, q=None, shapes=None, n=None, node="Body"):
        """uv: one pair for every corner of every face, 0 to 1 on the rectangle."""
        p, faces = np.asarray(p, float), np.asarray(faces)
        if isinstance(w, str):
            name, w = w, np.zeros((len(p), len(BONES)))
            w[:, BONES.index(name)] = 1
        self.parts.append(dict(p=p, q=p if q is None else np.asarray(q, float), faces=faces, uv=np.asarray(uv, float).reshape(-1, 2),
                               rect=rect, w=w, shapes=shapes or {}, n=normals(p, faces) if n is None else n, node=node))

    def grid(self, g, rect, w=None, closed=False, q=None, shapes=None, flip=False, span=(0, 1, 0, 1), node="Body", caps=False):
        """A sheet of rows and columns. u runs along the columns, v along the rows. span: the part of the rectangle it takes."""
        g = np.asarray(g, float)
        rows, cols, _ = g.shape
        wide = cols if closed else cols - 1
        i, j = np.mgrid[:rows - 1, :wide]
        n = (j + 1) % cols
        faces = np.stack([i * cols + j, i * cols + n, (i + 1) * cols + n, (i + 1) * cols + j], -1).reshape(-1, 4)
        u0, v0, u1, v1 = j / wide, i / (rows - 1), (j + 1) / wide, (i + 1) / (rows - 1)
        uv = np.stack([np.stack(c, -1) for c in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))], 2).reshape(-1, 4, 2)
        uv = uv * [span[1] - span[0], span[3] - span[2]] + [span[0], span[2]]
        if flip:
            faces, uv = faces[:, ::-1], uv[:, ::-1]
        p = g.reshape(-1, 3)
        q = p if q is None else np.asarray(q, float).reshape(-1, 3)
        if w is None:
            w = self.body.weights_near(p)
        self.add(p, faces, uv, rect, w, q, {k: np.asarray(m).reshape(-1, 3) for k, m in (shapes or {}).items()}, node=node)
        for r, way in ((0, 1), (rows - 1, -1)) if caps else ():
            ring = np.arange(cols) + r * cols
            nxt = np.roll(ring, -1)
            fan = np.stack([nxt, ring] if (way > 0) != flip else [ring, nxt], 1)
            middle = p[ring].mean(0, keepdims=True)
            f = np.c_[fan - r * cols, np.full(cols, cols)]
            at = [(span[0] + span[1]) / 2, span[2] + (span[3] - span[2]) * r / (rows - 1)]
            held = w if isinstance(w, str) else np.r_[w[ring], w[ring].mean(0, keepdims=True)]
            self.add(np.r_[p[ring], middle], f, np.tile(at, (len(f) * 3, 1)), rect, held,
                     np.r_[q[ring], q[ring].mean(0, keepdims=True)], node=node)

    def shell(self, labels, fields, offset, rect, smooth=4, line=24, rim=.006):
        """Cloth cut out of the skin. fields: functions of q, the cloth stays where all are above 0. offset: metres or a
        function of q. smooth, line: how often the cloth and its edges are evened out. rim: how deep the edge folds back, which gives the cloth its thickness."""
        b = self.body
        data, faces = np.c_[b.q, b.p, b.w], b.faces[np.isin(b.labels, labels)]
        for f in fields:
            data, faces = cut(data, faces, f(data[:, :3]))
        q, p, w = data[:, :3], data[:, 3:6].copy(), data[:, 6:]
        edges, loops = np.unique(np.sort(edges_of(faces), 1), axis=0), borders(faces)
        edge = np.zeros(len(p), bool)
        for loop in loops:
            edge[loop] = True
        for loop in loops if smooth else ():
            # A cut leaves small steps along its line.
            for _ in range(line):
                p[loop] = p[loop] * .5 + (p[np.roll(loop, 1)] + p[np.roll(loop, -1)]) * .25
        for _ in range(smooth):
            near, count = np.zeros_like(p), np.zeros(len(p))
            for a, c in (edges.T, edges.T[::-1]):
                inside = ~edge[a]
                np.add.at(near, a[inside], p[c[inside]])
                np.add.at(count, a[inside], 1)
            for loop in loops:
                near[loop], count[loop] = p[np.roll(loop, 1)] + p[np.roll(loop, -1)], 2
            move = count > 0
            p[move] = p[move] * .5 + near[move] / count[move][:, None] * .5
        p = p + normals(p, faces) * np.broadcast_to(offset(q) if callable(offset) else offset, len(p))[:, None]
        n, uv = normals(p, faces), self._unwrap(p, faces)
        self.add(p, faces, uv, rect, w, q, n=n)
        if rim:
            corner = dict(zip(faces.ravel().tolist(), uv))
            for loop in loops:
                k, i = len(loop), np.arange(len(loop))
                along = unit(np.roll(p[loop], -1, 0) - np.roll(p[loop], 1, 0))
                away = unit(np.cross(along, n[loop]))
                quads = np.stack([(i + 1) % k, i, i + k, (i + 1) % k + k], 1)
                at = np.array([corner[v] for v in loop])
                self.add(np.r_[p[loop], p[loop] - n[loop] * rim - away * rim * .3], quads, at[quads % k].reshape(-1, 2), rect,
                         np.r_[w[loop], w[loop]], np.r_[q[loop], q[loop]], n=np.r_[unit(n[loop] + away), away])
        return p, q, faces, loops

    @staticmethod
    def _unwrap(p, faces):
        mesh = bpy.data.meshes.new("cloth")
        mesh.from_pydata(p.tolist(), [], faces.tolist())
        obj = bpy.data.objects.new("cloth", mesh)
        bpy.context.scene.collection.objects.link(obj)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=.012, area_weight=.3)
        bpy.ops.object.mode_set(mode="OBJECT")
        uv = np.empty(len(mesh.loops) * 2)
        mesh.uv_layers[0].data.foreach_get("uv", uv)
        bpy.data.objects.remove(obj)
        uv = uv.reshape(-1, 2)
        return (uv - uv.min(0)) / np.ptp(uv, axis=0)

    def lock(self, path, width, thick, rect, span, rows=11, centre=None, root=.55, tip=.06, w="Head", sizes=None, core=None):
        """A strand of hair: thick in the middle, sharp at both sides, narrow at the end. It lies flat against the line from
        `centre`. path: places in the base pose, or in the rest pose if there is a centre.
        core: what the strand lies around, if not the head."""
        core = core if core is not None else self.body.heart if centre is None else centre
        k = np.asarray(path, float)
        p = spline(np.c_[np.r_[0, np.cumsum(length(np.diff(k, axis=0)))], k], rows)
        d = unit(np.gradient(p, axis=0))
        out = p - core
        out = unit(out - d * np.einsum("ni,ni->n", out, d)[:, None])
        side = np.cross(d, out)
        size = np.interp(np.linspace(0, 1, rows), *(sizes or ([0, .22, .6, .85, 1], [root, 1, .92, .55, tip])))[:, None, None]
        high = np.interp(np.linspace(0, 1, rows), [0, .25], [.25, 1])[:, None, None]
        shape = np.array([(-1, 0), (-.45, .75), (.12, 1), (.6, .62), (1, 0), (0, -.35)])
        g = p[:, None] + (side[:, None] * shape[None, :, :1] * width + out[:, None] * shape[None, :, 1:] * thick * high) * size
        placed = g if centre is not None else self.body.on_head(g.reshape(-1, 3)).reshape(g.shape)
        self.grid(placed, rect, w, closed=True, q=g, span=span, flip=True)
        # Light falls on a head of hair as on one round shape, not on every strand by itself.
        part = self.parts[-1]
        part["n"] = unit(part["n"] * .4 + unit(part["q"] - core) * .6)

    # ---------- the picture ----------

    def _pack(self):
        """Tallest first, each rectangle on the lowest place of the skyline."""
        top = np.zeros(SIZE, int)
        for r in sorted(self.rects, key=lambda r: (-r["h"], -r["w"])):
            w, h = r["w"] + 2 * PAD, r["h"] + 2 * PAD
            fits = []
            for x in range(0, SIZE - w + 1, 2):
                y = top[x:x + w].max()
                fits.append((y, (y - top[x:x + w]).sum(), x))
            y, _, x = min(fits)
            if y + h > SIZE:
                raise ValueError(f"{self.name}: the picture is full, {r['w']}x{r['h']} does not fit")
            r["x"], r["y"], top[x:x + w] = x + PAD, y + PAD, y + h
        print(self.name, "picture fill", round(sum(r["w"] * r["h"] for r in self.rects) / SIZE ** 2, 2), "height", top.max())

    def _texels(self, k):
        r = self.rects[k]
        h, w = r["h"] * OVER, r["w"] * OVER
        got, found = np.zeros((h, w, 11)), np.zeros((h, w), bool)
        rows, flat = [], []
        for part in [p for p in self.parts if p["rect"] == k]:
            values, wide = np.c_[part["p"], part["q"], part["n"]], part["faces"].shape[1]
            uv = part["uv"].reshape(-1, wide, 2)
            for i in range(1, wide - 1):
                take = [0, i, i + 1]
                rows.append(np.concatenate([values[part["faces"][:, take]], uv[:, take]], 2))
                flat.append(uv[:, take] * [w, h])
        rows, flat = np.concatenate(rows), np.concatenate(flat)
        for margin in (3.0, 0.0):
            low = np.maximum(np.floor(flat.min(1) - margin).astype(int), 0)
            high = np.minimum(np.ceil(flat.max(1) + margin).astype(int) + 1, [w, h])
            for row, c, (x0, y0), (x1, y1) in zip(rows, flat, low, high):
                e1, e2 = c[1] - c[0], c[2] - c[0]
                det = e1[0] * e2[1] - e1[1] * e2[0]
                if abs(det) < 1e-7 or x1 <= x0 or y1 <= y0:
                    continue
                px, py = np.arange(x0, x1) + .5 - c[0, 0], (np.arange(y0, y1) + .5 - c[0, 1])[:, None]
                s, t = (px * e2[1] - py * e2[0]) / det, (py * e1[0] - px * e1[1]) / det
                slack = margin * max(math.hypot(*e1), math.hypot(*e2), math.hypot(*(e1 - e2))) / abs(det) + 1e-4
                ok = (s >= -slack) & (t >= -slack) & (s + t <= 1 + slack)
                if ok.any():
                    where = (slice(y0, y1), slice(x0, x1))
                    got[where][ok] = np.stack([1 - s - t, s, t], -1)[ok] @ row
                    found[where] |= ok
        out = np.full((h, w, 3), .5)
        out[found] = np.clip(r["paint"](Spot(got[found])), 0, 1)
        near, known = np.indices((h, w)), found.copy()
        for step in [(0, 1), (0, -1), (1, 0), (-1, 0)] * 14:
            take = np.roll(known, step, (0, 1)) & ~known
            near[:, take] = np.roll(near, step, (1, 2))[:, take]
            known |= take
        return out[tuple(near)].reshape(r["h"], OVER, r["w"], OVER, 3).mean((1, 3))

    def build(self, ao=.62, samples=48, tint=(.55, .61, .58)):
        self._pack()
        color, strength = np.full((SIZE, SIZE, 4), .5), np.zeros((SIZE, SIZE, 1))
        for k, r in enumerate(self.rects):
            where = (slice(r["y"] - PAD, r["y"] + r["h"] + PAD), slice(r["x"] - PAD, r["x"] + r["w"] + PAD))
            color[where][:, :, :3] = np.pad(self._texels(k), ((PAD, PAD), (PAD, PAD), (0, 0)), "edge")
            strength[where] = r["ao"]
        self.material = bpy.data.materials.new(self.name)
        self.material.use_nodes = self.material.use_backface_culling = True
        objects = {node: self._object(node) for node in dict.fromkeys(p["node"] for p in self.parts)}
        color[:, :, :3] *= 1 - ao * strength * (1 - self._bake(list(objects.values()), samples)) * np.asarray(tint)
        image = bpy.data.images.new(self.name, SIZE, SIZE, alpha=False)
        image.pixels.foreach_set(np.clip(color, 0, 1).astype(np.float32).ravel())
        image.update()
        image.pack()
        tree, shader = self.material.node_tree, self.material.node_tree.nodes["Principled BSDF"]
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        tree.links.new(node.outputs[0], shader.inputs["Base Color"])
        shader.inputs["Roughness"].default_value, shader.inputs["Metallic"].default_value = .85, 0
        return objects

    def _object(self, node):
        parts = [p for p in self.parts if p["node"] == node]
        shapes = {k: [] for p in self.parts for k in p["shapes"]}
        faces, uv, start = [], [], 0
        for part in parts:
            r = self.rects[part["rect"]]
            faces += (part["faces"] + start).tolist()
            uv.append((np.clip(part["uv"], 0, 1) * [r["w"], r["h"]] + [r["x"], r["y"]]) / SIZE)
            for k, rows in shapes.items():
                rows.append(part["shapes"].get(k, part["p"]))
            start += len(part["p"])
        points, n, w = (np.concatenate([p[k] for p in parts]) for k in "pnw")
        mesh = bpy.data.meshes.new(node)
        mesh.from_pydata(points.tolist(), [], faces)
        mesh.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate(uv).ravel())
        mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
        mesh.materials.append(self.material)
        mesh.normals_split_custom_set_from_vertices(unit(n).tolist())
        obj = bpy.data.objects.new(node, mesh)
        bpy.context.scene.collection.objects.link(obj)
        w = np.where((w >= np.sort(w, 1)[:, -4:-3]) & (w > .02), w, 0)
        w /= w.sum(1, keepdims=True)
        for i, bone in enumerate(BONES):
            group = obj.vertex_groups.new(name=bone)
            for j in np.flatnonzero(w[:, i]):
                group.add([int(j)], float(w[j, i]), "REPLACE")
        if shapes:
            obj.shape_key_add(name="Basis")
            for k, rows in shapes.items():
                obj.shape_key_add(name=k, from_mix=False).data.foreach_set("co", np.concatenate(rows).ravel())
        return obj

    def _bake(self, objects, samples):
        scene = bpy.context.scene
        scene.render.engine, scene.cycles.device, scene.cycles.samples = "CYCLES", "CPU", samples
        scene.world = scene.world or bpy.data.worlds.new("World")
        scene.world.light_settings.distance = .22
        image = bpy.data.images.new("shade", SIZE, SIZE, alpha=False)
        image.colorspace_settings.name = "Non-Color"
        tree = self.material.node_tree
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        tree.nodes.active = node
        bpy.ops.object.select_all(action="DESELECT")
        for o in objects:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        bpy.ops.object.bake(type="AO", margin=3, use_clear=True)
        out = np.empty(SIZE * SIZE * 4, np.float32)
        image.pixels.foreach_get(out)
        tree.nodes.remove(node)
        bpy.data.images.remove(image)
        return np.clip(out.reshape(SIZE, SIZE, 4)[:, :, :1] * 1.2, 0, 1)

    def skeleton(self):
        """The bones of our other figures, through the joints of the dressed body."""
        at, data = self.body.bone_at, bpy.data.armatures.new(self.name)
        rig = bpy.data.objects.new(self.name, data)
        bpy.context.scene.collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode="EDIT")
        before = {b: a for a, b in AFTER.items()}
        for name in BONES:
            bone, (plain, dot, side) = data.edit_bones.new(name), name.partition(".")
            tag = dot + side
            if name == "Root":
                bone.head, bone.tail = (0, 0, 0), (0, 0, .12)
                continue
            bone.head = at[name]
            if plain in AFTER:
                bone.tail = at[AFTER[plain] + tag]
            elif plain == "Head":
                bone.tail = at[name] + [0, 0, .2]
            elif plain == "Hand":
                bone.tail = at[name] + unit(at[name] - at["LowerArm" + tag]) * .09
            else:
                bone.tail = at[name] * [1, 1, 0] + [0, -.15, .02]
            bone.parent = data.edit_bones[TOP.get(plain) or before[plain] + tag]
        bpy.ops.object.mode_set(mode="OBJECT")
        return rig


# ---------- clips ----------

def wave(p, turns=1, offset=0.0):
    return math.sin(2 * math.pi * (p * turns + offset))


def record(rig, name, frames, pose, step):
    """pose(0 to 1) gives {bone: (x, y, z) degrees about the upright axes} and may give {"move": metres} for the hips."""
    action = bpy.data.actions.new(name)
    rig.animation_data_create()
    rig.animation_data.action = action
    last, hips = {}, rig.pose.bones["Hips"]
    for f in range(0, frames + 1, step):
        now = pose(f / frames)
        hips.location = hips.bone.matrix_local.to_3x3().inverted() @ Vector(now.pop("move", (0, 0, 0)))
        hips.keyframe_insert("location", frame=f)
        for name_, degrees in now.items():
            bone = rig.pose.bones[name_]
            rest = bone.bone.matrix_local.to_quaternion()
            q = rest.inverted() @ Euler([math.radians(d) for d in degrees]).to_quaternion() @ rest
            if name_ in last and last[name_].dot(q) < 0:
                q.negate()
            bone.rotation_mode = "QUATERNION"
            bone.rotation_quaternion = last[name_] = q
            bone.keyframe_insert("rotation_quaternion", frame=f)
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, 0, action)
    track.mute = True
    rig.animation_data.action = None
    for bone in rig.pose.bones:
        bone.rotation_quaternion, bone.location = (1, 0, 0, 0), (0, 0, 0)


class Walk:
    """Legs of a walk whose standing foot runs back at exactly `speed`. tip: how far in front the shoe ends."""

    def __init__(self, body, tip, speed=1.2, seconds=1.0, stand=.6, lift=.05):
        at = body.bone_at
        self.hip, self.knee, self.ankle = (at[b + ".L"][1:] for b in ("UpperLeg", "LowerLeg", "Foot"))
        self.tip, self.stand, self.lift, self.reach = tip, stand, lift, speed * seconds * stand / 2

    def foot(self, p):
        """The ankle away from its rest place (back, up) and the pitch of the foot in degrees, toe up above 0."""
        p %= 1
        half = self.stand
        if p < half:
            s = p / half
            y, up = -self.reach + 2 * self.reach * s, 0
            pitch = 16 * (1 - ease(0, .16, s)) - 28 * ease(.66, 1, s)
        else:
            s = (p - half) / (1 - half)
            y, up = self.reach - 2 * self.reach * (ease(0, 1, s) * .75 + s * .25), self.lift * math.sin(math.pi * s)
            pitch = -28 * (1 - ease(0, .55, s)) + 16 * ease(.55, 1, s)
        # The stiff sole rolls over its toe at the end of the step and over its heel at the start.
        arm = self.ankle - np.array([self.tip if pitch < 0 else self.ankle[0] + .05, .004])
        c, s = math.cos(math.radians(pitch)), math.sin(math.radians(pitch))
        roll = np.array([arm[0] * c + arm[1] * s, arm[1] * c - arm[0] * s]) - arm
        return y + roll[0], up + roll[1], pitch

    def leg(self, p, drop):
        """Turns of thigh, shin and foot about x in degrees, with the hips `drop` lower. Above 0 a hanging bone swings back."""
        return self.reach_for(*self.foot(p), drop)

    def reach_for(self, y, z, pitch, drop):
        """The same for an ankle moved by (y, z)."""
        aim = self.ankle + [y, z + drop] - self.hip
        a, b = np.linalg.norm(self.knee - self.hip), np.linalg.norm(self.ankle - self.knee)
        far = min(np.linalg.norm(aim), (a + b) * .9995)
        bend = math.acos(np.clip((a * a + far * far - b * b) / (2 * a * far), -1, 1))

        def angle(v):
            return math.atan2(v[0], -v[1])
        thigh = angle(aim) - bend
        shin = angle(unit(aim) * far - np.array([math.sin(thigh), -math.cos(thigh)]) * a)
        thigh, shin = (math.degrees(t) for t in (thigh - angle(self.knee - self.hip), shin - angle(self.ankle - self.knee)))
        return thigh, shin - thigh, -pitch - shin

    def sit(self, high):
        """Turns of the legs for sitting with the hips at height `high` and the feet on the ground below the knees."""
        ahead = self.hip[0] - np.linalg.norm(self.knee - self.hip) - self.ankle[0]
        turns = self.reach_for(ahead, 0, 0, self.hip[1] - high)
        return {bone + tag: (a, 0, 0) for tag in (".L", ".R") for bone, a in zip(("UpperLeg", "LowerLeg", "Foot"), turns)} | {"move": (0, 0, high - self.hip[1])}

    def clip(self, upper, drop=.032, bob=.014):
        """upper(p) gives the turns of everything above the hips."""
        def pose(p):
            low, out = drop + bob * math.cos(4 * math.pi * p), upper(p)
            for tag, offset in ((".L", 0), (".R", .5)):
                for bone, a in zip(("UpperLeg", "LowerLeg", "Foot"), self.leg(p + offset, low)):
                    out[bone + tag] = a, 0, 0
            return out | {"move": (0, 0, -low)}
        return pose
