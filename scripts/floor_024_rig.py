"""Skeletons, clips and GLB files for the creatures of floor 24. Plain numpy, no Blender: clips can be changed in seconds.

Axes as in glTF: X to the creature's left, Y up, +Z forward, metres, radians.
Every joint rests with no rotation, so a joint is only a name, a parent and a place, and a pose is one world rotation a joint.
pitch > 0 lowers the nose, yaw > 0 turns left, roll > 0 lifts the left side.
"""
import json
import struct
from io import BytesIO

import numpy as np

FPS = 30


# ---------- rotations ----------

def rx(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def ry(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rz(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def turn(pitch=0.0, yaw=0.0, roll=0.0):
    return ry(yaw) @ rx(pitch) @ rz(roll)


def norm(v):
    return v / max(np.linalg.norm(v), 1e-9)


def aim(rest, now, side):
    """World rotation that brings the rest direction of a bone to `now`, with its hinge along `side`. The hinge rests along X."""
    def frame(d, s):
        d = norm(d)
        s = norm(s - d * (d @ s))
        return np.c_[s, d, np.cross(s, d)]
    return frame(now, side) @ frame(rest, np.array([1.0, 0, 0])).T


def blend(a, b, k):
    """Between two rotations."""
    qa, qb = quat(a), quat(b)
    q = qa * (1 - k) + qb * k * (1 if qa @ qb >= 0 else -1)
    return matrix(q / np.linalg.norm(q))


def quat(m):
    """x, y, z, w"""
    t = np.trace(m)
    if t > 0:
        s = np.sqrt(t + 1) * 2
        return np.array([(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4])
    i = int(np.argmax(np.diag(m)))
    j, k = (i + 1) % 3, (i + 2) % 3
    s = np.sqrt(max(m[i, i] - m[j, j] - m[k, k] + 1, 1e-12)) * 2
    q = np.empty(4)
    q[i], q[j], q[k], q[3] = s / 4, (m[j, i] + m[i, j]) / s, (m[k, i] + m[i, k]) / s, (m[k, j] - m[j, k]) / s
    return q


def matrix(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


# ---------- skeleton ----------

class Rig:
    """joints: rows of (name, parent or None, place). Parents come first."""

    def __init__(self, joints):
        self.names = [j[0] for j in joints]
        self.parent = [self.names.index(j[1]) if j[1] else -1 for j in joints]
        self.at = np.array([j[2] for j in joints], float)
        self.index = {n: i for i, n in enumerate(self.names)}

    def rest(self, name, child):
        return self.at[self.index[child]] - self.at[self.index[name]]


class Pose:
    """Built from the root outwards. world[i] and place[i] hold the joints done so far."""

    def __init__(self, rig):
        self.rig, n = rig, len(rig.names)
        self.world, self.place, self.move = [None] * n, [None] * n, np.zeros((n, 3))

    def set(self, name, local=None, world=None, move=(0, 0, 0)):
        """local: rotation seen from the parent. world: rotation in space. move: shift seen from the parent."""
        i = self.rig.index[name]
        p = self.rig.parent[i]
        if p < 0:
            self.world[i] = np.eye(3) if world is None and local is None else (world if world is not None else local)
            self.place[i] = self.rig.at[i] + move
        else:
            self.world[i] = world if world is not None else self.world[p] @ (np.eye(3) if local is None else local)
            self.place[i] = self.place[p] + self.world[p] @ (self.rig.at[i] - self.rig.at[p] + move)
        self.move[i] = move
        return self.place[i]

    def __getitem__(self, name):
        return self.world[self.rig.index[name]]

    def spot(self, name, offset=(0, 0, 0)):
        i = self.rig.index[name]
        return self.place[i] + self.world[i] @ np.asarray(offset, float)

    def locals(self):
        """Rotations (x, y, z, w) and places seen from the parents."""
        q, t = [], []
        for i, p in enumerate(self.rig.parent):
            q.append(quat(self.world[i] if p < 0 else self.world[p].T @ self.world[i]))
            t.append(self.rig.at[i] - (self.rig.at[p] if p >= 0 else 0) + self.move[i])
        return np.array(q), np.array(t)


def reach(a, c, la, lb, pole):
    """The middle joint of two bones from a to c, bent towards `pole`. Also returns c, moved nearer when it is out of reach, and by how much."""
    d = c - a
    far = np.linalg.norm(d)
    ok = np.clip(far, abs(la - lb) * 1.02 + 1e-6, (la + lb) * .998)
    way = d / max(far, 1e-9)
    x = (la * la - lb * lb + ok * ok) / (2 * ok)
    out = norm(pole - way * (way @ pole))
    return a + way * x + out * np.sqrt(max(la * la - x * x, 0)), a + way * ok, abs(far - ok)


# ---------- time ----------

def keys(t, *pairs):
    """A run through (time, value) pairs that never overshoots; it holds before the first and after the last. Values may be rows."""
    k = np.array([p[0] for p in pairs], float)
    v = np.array([np.atleast_1d(p[1]) for p in pairs], float)
    h = np.diff(k)[:, None]
    d = np.diff(v, axis=0) / h
    m = np.zeros_like(v)
    if len(k) > 2:
        a, b = d[:-1], d[1:]
        same = a * b > 0
        m[1:-1] = np.where(same, 2 * a * b / np.where(same, a + b, 1), 0)
    t = np.clip(t, k[0], k[-1])
    i = int(np.clip(np.searchsorted(k, t, side="right") - 1, 0, len(k) - 2))
    u = (t - k[i]) / h[i, 0]
    out = (2 * u**3 - 3 * u**2 + 1) * v[i] + (u**3 - 2 * u**2 + u) * h[i] * m[i] + (3 * u**2 - 2 * u**3) * v[i + 1] + (u**3 - u**2) * h[i] * m[i + 1]
    return float(out[0]) if np.ndim(pairs[0][1]) == 0 else out


def lag(values, seconds, loop, fps=FPS):
    """The same signal as a soft thing follows it. For a loop the ends meet."""
    v = np.asarray(values, float)
    k = 1 - np.exp(-1 / (fps * seconds))
    run = np.concatenate([v[:-1]] * 4 + [v[-1:]]) if loop else v
    out = np.empty_like(run)
    now = run[0].copy() if run.ndim > 1 else run[0]
    for i, x in enumerate(run):
        now = now + (x - now) * k
        out[i] = now
    return out[-len(v):]


def step(phase, duty, travel, lift, peel=.75, heel=.6, toes=.2):
    """One paw of a gait in place. phase 0 is touchdown. Returns forward, up, pitch of the paw joint.
    On the ground it goes straight back at one speed; from `peel` on the heel rises."""
    phase %= 1
    speed = travel / duty
    if phase <= duty:
        u = phase / duty
        z, y = travel * (.5 - u), 0.0
        pitch = heel * np.clip((u - peel) / (1 - peel), 0, 1) ** 1.6
    else:
        u = (phase - duty) / (1 - duty)
        m = -speed * (1 - duty)
        z = -travel / 2 * (2 * u**3 - 3 * u**2 + 1) + (u**3 - 2 * u**2 + u) * m + travel / 2 * (3 * u**2 - 2 * u**3) + (u**3 - u**2) * m
        y = lift * np.sin(np.pi * u ** .85) ** 1.2
        pitch = keys(u, (0, heel), (.25, heel * 1.25), (.70, -toes * .6), (.88, -toes), (1, 0.0))
    return z, y, pitch


def roll_over(pitch, ahead, high):
    """Shift of the paw joint when the paw turns about a point on the ground, `ahead` of and `high` below the joint."""
    arm = np.array([0, high, -ahead])
    return rx(pitch) @ arm - arm


# ---------- skin ----------

def four(groups, names, most=4):
    """Weights {joint: values} -> joint numbers and weights, at most four a point, in steps of 1/255 that add up exactly."""
    w = np.stack([groups.get(n, np.zeros(len(next(iter(groups.values()))))) for n in names], 1)
    order = np.argsort(-w, 1, kind="stable")[:, :most]
    top = np.take_along_axis(w, order, 1)
    top /= top.sum(1, keepdims=True)
    whole = np.round(top * 255).astype(int)
    whole[:, 0] += 255 - whole.sum(1)
    order[whole == 0] = 0
    return order.astype(np.uint8), whole.astype(np.uint8)


def skinned(points, joints, weights, rig, pose):
    w = weights / 255.0
    out = np.zeros_like(points)
    for k in range(4):
        j = joints[:, k]
        m, at = np.array(pose.world)[j], np.array(pose.place)[j]
        out += (np.einsum("nij,nj->ni", m, points - rig.at[j]) + at) * w[:, k:k + 1]
    return out


# ---------- file ----------

def needed(v, close):
    """Numbers of the rows that must stay so that straight lines between them keep within `close` of all rows."""
    keep, at, last = [0], 0, len(v) - 1
    while at < last:
        far = at + 1
        while far < last:
            k = (np.arange(at, far + 2) - at)[:, None] / (far + 1 - at)
            if np.abs(v[at] * (1 - k) + v[far + 1] * k - v[at:far + 2]).max() > close:
                break
            far += 1
        keep.append(far)
        at = far
    return np.array(keep)


def write_glb(path, name, mesh, rig, image, clips=None, extras=None, glow=.14, rough=.92, fps=FPS, rigid=(), lamp=None, stand=None, thin=0):
    """mesh: dict of points, normals, uv (one row a vertex), faces, joints, weights. image: bytes of a JPEG.
    clips: {name: [Pose, ...]} at `fps`. Joints that never move in a clip get no track.
    rigid: objects of their own that hang on a joint and share the picture: rows of (name, joint, mesh), points seen from the joint.
    lamp: (name, which faces, strength): these faces get a second material that shines by itself and can be dimmed alone.
    stand: the Pose in which the file stands while no clip runs, when the bound shape is not fit to be seen.
    thin: steps that a straight line between their neighbours gives back to within this much are left out of the tracks."""
    blob, views, access = BytesIO(), [], []

    def add(data, kind, code, target=None, normal=False, box=False):
        while blob.tell() % 4:
            blob.write(b"\0")
        views.append(dict(buffer=0, byteOffset=blob.tell(), byteLength=data.nbytes, **({"target": target} if target else {})))
        blob.write(data.tobytes())
        row = dict(bufferView=len(views) - 1, componentType=code, count=len(data), type=kind)
        if normal:
            row["normalized"] = True
        if box:
            d = data.reshape(len(data), -1)
            row.update(min=d.min(0).tolist(), max=d.max(0).tolist())
        access.append(row)
        return len(access) - 1
    f32 = lambda a: np.ascontiguousarray(a, np.float32)  # noqa: E731
    pad = np.zeros((len(mesh["points"]), 1))
    attributes = dict(POSITION=add(f32(mesh["points"]), "VEC3", 5126, 34962, box=True),
                      NORMAL=add(np.ascontiguousarray(np.round(np.c_[mesh["normals"], pad] * 32767), np.int16), "VEC3", 5122, 34962, True),
                      TEXCOORD_0=add(np.ascontiguousarray(np.round(np.clip(mesh["uv"], 0, 1) * 65535), np.uint16), "VEC2", 5123, 34962, True),
                      JOINTS_0=add(mesh["joints"], "VEC4", 5121, 34962), WEIGHTS_0=add(mesh["weights"], "VEC4", 5121, 34962, True))
    views[access[attributes["NORMAL"]]["bufferView"]]["byteStride"] = 8
    faces = mesh["faces"][~lamp[1]] if lamp else mesh["faces"]
    index = add(np.ascontiguousarray(faces.ravel(), np.uint16 if len(pad) < 65535 else np.uint32), "SCALAR", 5123 if len(pad) < 65535 else 5125, 34963)
    inverse = np.tile(np.eye(4), (len(rig.names), 1, 1))
    inverse[:, :3, 3] = -rig.at
    bind = add(f32(inverse.transpose(0, 2, 1)), "MAT4", 5126)
    nodes = []
    for i, n in enumerate(rig.names):
        p = rig.parent[i]
        kids = [k for k, q in enumerate(rig.parent) if q == i]
        nodes.append(dict(name=n, translation=(rig.at[i] - (rig.at[p] if p >= 0 else 0)).tolist(), **({"children": kids} if kids else {})))
    if stand:
        for node, q, t in zip(nodes, *stand.locals()):
            node.update(rotation=q.tolist(), translation=t.tolist())
    nodes.append(dict(name=name, mesh=0, skin=0))
    body, meshes = len(nodes) - 1, [dict(name=name, primitives=[dict(attributes=attributes, indices=index, material=0)])]
    if lamp:
        meshes[0]["primitives"].append(dict(attributes=attributes, indices=add(np.ascontiguousarray(mesh["faces"][lamp[1]].ravel(), np.uint16), "SCALAR", 5123, 34963), material=1))
    for title, joint, part in rigid:
        own = dict(POSITION=add(f32(part["points"]), "VEC3", 5126, 34962, box=True),
                   NORMAL=add(np.ascontiguousarray(np.round(np.c_[part["normals"], np.zeros(len(part["points"]))] * 32767), np.int16), "VEC3", 5122, 34962, True),
                   TEXCOORD_0=add(np.ascontiguousarray(np.round(np.clip(part["uv"], 0, 1) * 65535), np.uint16), "VEC2", 5123, 34962, True))
        views[access[own["NORMAL"]]["bufferView"]]["byteStride"] = 8
        meshes.append(dict(name=title, primitives=[dict(attributes=own, indices=add(np.ascontiguousarray(part["faces"].ravel(), np.uint16), "SCALAR", 5123, 34963), material=0)]))
        nodes[rig.index[joint]].setdefault("children", []).append(len(nodes))
        nodes.append(dict(name=title, mesh=len(meshes) - 1))
    animations, times = [], {}
    for clip, poses in (clips or {}).items():
        count = len(poses)
        local = [p.locals() for p in poses]
        q, t = np.array([a for a, _ in local]), np.array([b for _, b in local])
        for k in range(1, count):
            q[k][np.einsum("ni,ni->n", q[k], q[k - 1]) < 0] *= -1
        channels, samplers = [], []

        def track(i, path_, v, pack):
            keep = needed(v, thin) if thin else np.arange(count)
            key = (count if len(keep) == count else tuple(keep))
            if key not in times:
                times[key] = add(f32(keep / fps), "SCALAR", 5126, box=True)
            channels.append(dict(sampler=len(samplers), target=dict(node=i, path=path_)))
            samplers.append(dict(input=times[key], output=pack(v[keep]), interpolation="LINEAR"))
        for i in range(len(rig.names)):
            if np.abs(q[:, i] - nodes[i].get("rotation", [0, 0, 0, 1])).max() > 1e-4:
                track(i, "rotation", q[:, i], lambda v: add(np.ascontiguousarray(np.round(v * 32767), np.int16), "VEC4", 5122, None, True))
            if np.abs(t[:, i] - nodes[i]["translation"]).max() > 1e-5:
                track(i, "translation", t[:, i], lambda v: add(f32(v), "VEC3", 5126))
        animations.append(dict(name=clip, channels=channels, samplers=samplers))
    while blob.tell() % 4:
        blob.write(b"\0")
    views.append(dict(buffer=0, byteOffset=blob.tell(), byteLength=len(image)))
    blob.write(image)
    while blob.tell() % 4:
        blob.write(b"\0")
    tex = dict(index=0)
    info = dict(asset=dict(version="2.0", generator="floor_024_rig"), scene=0, scenes=[dict(nodes=[0, body])], nodes=nodes,
                meshes=meshes,
                skins=[dict(joints=list(range(len(rig.names))), inverseBindMatrices=bind, skeleton=0)],
                materials=[dict(name=name, pbrMetallicRoughness=dict(baseColorTexture=tex, metallicFactor=0, roughnessFactor=rough), emissiveTexture=tex, emissiveFactor=[glow] * 3)],
                textures=[dict(source=0, sampler=0)], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)], images=[dict(bufferView=len(views) - 1, mimeType="image/jpeg")],
                accessors=access, bufferViews=views, buffers=[dict(byteLength=blob.tell())])
    if lamp:
        info["materials"].append(dict(name=lamp[0], pbrMetallicRoughness=dict(baseColorTexture=tex, metallicFactor=0, roughnessFactor=1), emissiveTexture=tex, emissiveFactor=[1, 1, 1],
                                      extensions=dict(KHR_materials_emissive_strength=dict(emissiveStrength=lamp[2]))))
        info["extensionsUsed"] = ["KHR_materials_emissive_strength"]
    if animations:
        info["animations"] = animations
    if extras:
        info["nodes"][body]["extras"] = extras
    text = json.dumps(info, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    body = blob.getvalue()
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(body)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(body), b"BIN\0") + body)
    return dict(triangles=len(mesh["faces"]), vertices=len(pad), bytes=28 + len(text) + len(body), joints=len(rig.names), clips=list(clips or {}))


def limits(facts, triangles, size, joints=45):
    print("  ".join(f"{k} {v}" for k, v in facts.items()))
    if facts["triangles"] > triangles or facts["bytes"] > size or facts["joints"] > joints:
        raise RuntimeError("a limit is broken")
