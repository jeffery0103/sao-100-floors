"""Run with blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_npcs.py

Original characters. Garment construction follows the photographs in floors/floor-024/model-references.md.
Models face -Y in Blender, which becomes +Z in the exported GLB.
"""
import math
from pathlib import Path
import sys

import bpy
from mathutils import Euler, Vector
from mathutils.bvhtree import BVHTree
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from floor_024_kit import (Model, cloth, export, hair, leather, metal, noise, plain, rgb, rings, spline,  # noqa: E402
                           stripes, tint, tube, wood)

if not bpy.app.background:
    raise RuntimeError("Use a separate background Blender process")
root = Path(__file__).resolve().parents[1]
FPS = 24


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return float(t * t * (3 - 2 * t))


def bell(x, z, x0, z0, sx, sz):
    return np.exp(-((x - x0) / sx) ** 2 - ((z - z0) / sz) ** 2)


class Head:
    """A sculpted head. Directions are (turn from the nose, height angle) in radians."""

    def __init__(self, center, size, jaw, nose):
        self.c, self.size, self.jaw, self.nose = np.array(center, float), size, jaw, nose

    def point(self, turn, lat):
        a, b, c = self.size
        r = np.cos(lat)
        x, y, z = a * r * np.sin(turn), -b * r * np.cos(turn), c * np.sin(lat) * np.ones_like(r * turn)
        t = np.clip((.15 - z / c) / 1.15, 0, 1)
        x = x * (1 - self.jaw * t ** 1.7)
        y = np.where(y > 0, y * (1 - .42 * t ** 1.3), y) - .050 * t ** 1.8
        front = np.clip(-y / b, 0, 1) ** .5
        d = -.017 * self.nose * bell(x, z, 0, -.031, .0095, .0115)
        d = d - .008 * self.nose * bell(x, z, 0, -.010, .0075, .022)
        d = d - .0035 * bell(x, z, 0, -.0625, .017, .0075) + .0025 * bell(x, z, 0, -.076, .016, .006)
        d = d - .006 * bell(x, z, 0, -.095, .017, .012)
        for s in (-1, 1):
            d = d + .0065 * bell(x, z, s * .031, .000, .017, .012) - .003 * bell(x, z, s * .030, .022, .022, .008)
            d = d - .004 * bell(x, z, s * .040, -.034, .019, .017)
            d = d - .004 * self.nose * bell(x, z, s * .0095, -.036, .005, .006)
        return self.c + np.stack(np.broadcast_arrays(x, y + d * front, z), -1)

    def solve(self, rows=66, cols=72):
        s = np.linspace(-1, 1, cols, endpoint=False)
        turn = math.pi * (.42 * s + .58 * s ** 3)
        lat = np.linspace(-math.pi / 2 + .02, math.pi / 2 - .02, rows)
        g = self.point(turn[None], lat[:, None])
        self.tree = lookup(g, True)
        return g

    def skin(self, x, z, lift):
        """Project face-local x, z onto the front of the head."""
        hit = front_of(self.tree, self.c[0] + x, self.c[2] + z)
        return np.array([hit.x, hit.y - lift, hit.z])


def lookup(grid, closed):
    rows, cols, _ = grid.shape
    faces = [(i * cols + j, i * cols + (j + 1) % cols, (i + 1) * cols + (j + 1) % cols, (i + 1) * cols + j)
             for i in range(rows - 1) for j in range(cols if closed else cols - 1)]
    return BVHTree.FromPolygons([tuple(p) for p in grid.reshape(-1, 3)], faces)


def front_of(tree, x, z):
    return tree.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0]


def face_paint(skin, scalp, hairline, blush, lips, stubble=0):
    def paint(h, w):
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        s = u * 2 - 1
        turn = math.pi * (.42 * s + .58 * s ** 3)
        z = .1125 * np.sin((v - .5) * math.pi)
        x = .075 * np.cos((v - .5) * math.pi) * np.sin(turn)
        front = np.cos(turn) > 0
        n = noise(h, w, 10, 10)
        out = tint(rgb(skin), .97 + .05 * n)

        def mix(mask, code):
            k = np.clip(mask, 0, 1)[:, :, None]
            out[:] = out * (1 - k) + rgb(code) * k

        for side in (-1, 1):
            mix(.34 * front * bell(x, z, side * .041, -.033, .018, .013), blush)
            mix(.30 * front * bell(x, z, side * .031, .009, .021, .010), "A4614E")
            mix(.5 * front * bell(x, z, side * .0062, -.0415, .0028, .0020), "8A4433")
        mix(.16 * front * bell(x, z, 0, -.034, .011, .010), blush)
        mix(.72 * front * bell(x, z, 0, -.0660, .0125, .0040), lips)
        mix(.45 * front * bell(x, z, 0, -.0600, .0125, .0026), lips)
        if stubble:
            grain = .6 + .6 * noise(h, w, w / 4, h / 4, 1)
            mix(stubble * front * (z < -.045) * grain * (1 - bell(x, z, 0, -.063, .02, .008)), "6A5145")
        line = hairline + .05 * (n - .5) - .30 * np.clip((np.abs(turn) - .9) / 1.2, 0, 1)
        mix(np.clip(((v - .5) - line) * 26, 0, 1), scalp)
        return out, n * .25, .58, 0
    return paint


def eye_paint(iris, light, aspect):
    def paint(h, w):
        y, x = np.mgrid[:h, :w]
        x = (x / w - .5) * aspect
        y = y / h - .52
        r = np.hypot(x, y)
        out = np.ones((h, w, 3)) * rgb("F7F3EE")
        out *= (1 - .42 * np.clip((y - .18) / .35, 0, 1))[:, :, None]

        def disc(radius, code, cx=0.0, cy=0.0):
            k = np.clip((radius - np.hypot(x - cx, y - cy)) / .02 + .5, 0, 1)[:, :, None]
            out[:] = out * (1 - k) + np.asarray(code) * k

        disc(.53, rgb("2A1C1E"))
        k = np.clip((.475 - r) / .02 + .5, 0, 1)[:, :, None]
        g = np.clip(.55 - y * 1.3 + .10 * np.sin(np.arctan2(y, x) * 22), 0, 1)[:, :, None]
        out[:] = out * (1 - k) + (rgb(iris) * (1 - g) + rgb(light) * g) * k
        disc(.21, rgb("170F14"))
        disc(.11, [1, 1, 1], -.17, .17)
        disc(.045, [.95, .97, 1], .15, -.16)
        return out, np.zeros((h, w)), .16, 0
    return paint


def mouth_paint(h, w):
    v = np.linspace(0, 1, h)[:, None, None] * np.ones((1, w, 1))
    color = np.where(v > .80, rgb("F6EEE6"), np.where(v < .34, rgb("C4625A"), rgb("5A1F22")))
    return color, np.zeros((h, w)), .5, 0


class Figure:
    def __init__(self, name, head, weights):
        self.m, self.head, self.w = Model(name, halve_color=True), head, weights

    @staticmethod
    def headw(_):
        return {"Head": 1}

    def add(self, *args, **kw):
        kw.setdefault("weight", self.w)
        self.m.surface(*args, **kw)

    def ball(self, center, radii, paint, px, weight=None, rot=None, rows=10, cols=14):
        lat = np.linspace(-1.5, 1.5, rows)[:, None]
        a = 2 * math.pi * np.arange(cols)[None] / cols
        g = np.stack(np.broadcast_arrays(np.cos(lat) * np.cos(a), np.cos(lat) * np.sin(a), np.sin(lat)), -1)
        g = g * np.asarray(radii)
        if rot:
            g = g @ np.array(Euler(rot).to_matrix()).T
        self.add(g + np.asarray(center), paint, px, weight=weight or self.headw)

    def face(self, skin, scalp, hairline, blush, lips, iris, light, lash, brow, eye=(.0345, .0235),
             brow_size=.0042, tilt=.0022, smile=.0022, stubble=0):
        h, hw = self.head, self.headw
        self.add(h.solve(), face_paint(skin, scalp, hairline, blush, lips, stubble), (720, 620), weight=hw)
        width, tall = eye
        s = np.linspace(-1, 1, 19)
        top = tall * .56 * (1 - np.abs(s) ** 2.3) ** .62
        low = -tall * .44 * (1 - np.abs(s) ** 2.6) ** .75
        for side in (-1, 1):
            cx = side * .0315
            xs = cx + s * width / 2
            lean = side * s * tilt

            def sheet(lo, hi, rows, lift, spread=0.0):
                return np.array([[h.skin(x + spread * side * max(0, side * q) ** 3, a + (b - a) * k + le,
                                         lift + .0012 * (1 - q * q))
                                  for x, a, b, le, q in zip(xs, lo, hi, lean, s)] for k in np.linspace(0, 1, rows)])

            shut = low * .75
            self.add(sheet(low, top, 8, .0010), eye_paint(iris, light, width / tall), (168, 116), closed=False,
                     weight=hw, keys={"Blink": sheet(shut - .0002, shut + .0002, 8, .0004)})
            thick = .0019 + .0017 * np.clip(side * s * .8 + .5, 0, 1.3)
            self.add(sheet(top - .0012, top + thick, 4, .0022, .0032), plain(lash, .6), (64, 12), closed=False,
                     weight=hw, keys={"Blink": sheet(shut - .0010, shut + thick * .55, 4, .0022, .0032)})
            self.add(sheet(low - .0007, low + .0002, 3, .0016), plain("8A5448", .7), (64, 8), closed=False,
                     weight=hw, keys={"Blink": sheet(shut - .0007, shut + .0002, 3, .0012)})
            crease = top + .0048
            self.add(sheet(crease, crease + .0007, 3, .0010), plain("B5705A", .7), (64, 8), closed=False, weight=hw)
            bx = np.linspace(-1, 1, 15)
            outer = side * bx
            arch = .0215 + .0045 * (1 - (outer - .25) ** 2) - .001 * outer
            body = brow_size * (1 - np.clip(outer, 0, 1) ** 2 * .75) * (1 - np.clip(-outer - .8, 0, 1) * 2)
            self.add(np.array([[h.skin(cx + side * .002 + q * .0205, a + b * k, .0022)
                                for q, a, b in zip(bx, arch, body)] for k in np.linspace(-.5, .5, 4)]),
                     hair(brow, brow), (80, 16), closed=False, weight=hw)
        s = np.linspace(-1, 1, 17)

        def mouth(half, gap, lift):
            curve = -.0628 + smile * s * s
            return np.array([[h.skin(q * half, c + gap * (k - .62) * (1 - abs(q) ** 2.2) ** .7, lift)
                              for q, c in zip(s, curve)] for k in np.linspace(0, 1, 6)])

        self.add(mouth(.0150, .0015, .0012), mouth_paint, (64, 40), closed=False, weight=hw,
                 keys={"Talk": mouth(.0125, .0125, .0016)})

    def lock(self, path, width, depth, paint, px=(40, 150), rows=14, lift=.008):
        """A tapered strand that follows head directions (turn deg, height deg, extra lift)."""
        p = spline(np.c_[np.linspace(0, 1, len(path)), np.asarray(path, float)], rows)
        pts = np.array([self.head.point(np.radians(a), np.radians(b)) for a, b, _ in p])
        out = pts - (self.head.c + [0, .01, 0])
        out /= np.linalg.norm(out, axis=1)[:, None]
        pts = pts + out * (lift + p[:, 2:])
        tan = np.gradient(pts, axis=0)
        tan /= np.linalg.norm(tan, axis=1)[:, None]
        side = np.cross(tan, out)
        t = np.linspace(0, 1, rows)
        taper = np.clip(.55 + 1.6 * t, 0, 1) * (1 - t ** 3.2) + .02
        a = 2 * math.pi * np.arange(8) / 8
        g = (pts[:, None] + side[:, None] * (np.cos(a)[None] * width * taper[:, None])[:, :, None]
             + out[:, None] * (np.sin(a)[None] * depth * taper[:, None])[:, :, None])
        self.add(g, paint, px, weight=self.headw)

    def hand(self, wrist, aim, side, size, skin):
        """Palm faces the body. Fingers rest in a loose curl."""
        d = np.asarray(aim, float) / np.linalg.norm(aim)
        palm = np.array([-side, 0, 0.0])
        palm -= d * palm.dot(d)
        palm /= np.linalg.norm(palm)
        fwd = np.array([0, -1.0, 0]) + d * d[1]
        fwd -= palm * fwd.dot(palm)
        fwd /= np.linalg.norm(fwd)
        origin = np.asarray(wrist, float)
        name = f"Hand.{'L' if side > 0 else 'R'}"
        paint = plain(skin, .58, 0, .05)

        def at(a, b, c):
            return origin + (d * a + fwd * b + palm * c) * size

        def weight(_):
            return {name: 1}

        keys = [(0, -.012, 0, 0, .024, .019), (.25, .012, 0, 0, .026, .017), (.6, .048, 0, .001, .037, .0155),
                (1, .086, -.001, .002, .034, .011)]
        self.add(tube([(t, *at(a, b, c), ra * size, rb * size) for t, a, b, c, ra, rb in keys], 9, 14, fwd),
                 paint, (72, 64), weight=weight)
        fingers = []
        for b, length in ((.0265, .066), (.0090, .074), (-.0085, .069), (-.0250, .054)):
            fingers.append([(0, .076, b, .001, .0090), (.35, .076 + length * .40, b * 1.06, .004, .0084),
                            (.7, .076 + length * .74, b * 1.06, .015, .0076), (1, .076 + length * .93, b * 1.03, .031, .0058)])
        fingers.append([(0, .016, .020, .006, .0125), (.4, .040, .038, .016, .0115), (.75, .064, .043, .024, .0096),
                        (1, .082, .042, .030, .0066)])
        for path in fingers:
            self.add(tube([(t, *at(a, b, c), r * size, r * size) for t, a, b, c, r in path], 9, 8, fwd),
                     paint, (24, 48), weight=weight)

    def boot(self, x, side, size, shaft, color, sole):
        tag = "L" if side > 0 else "R"

        def weight(v):
            k = ease(.07, .13, v[2])
            return {f"Foot.{tag}": 1 - k, f"LowerLeg.{tag}": k}

        toe = .018 * side
        keys = [(0, x, .060, .046, .026, .030), (.12, x, .048, .050, .036, .046), (.4, x, -.015, .052, .037, .050),
                (.65, x + toe * .5, -.085, .038, .045, .036), (.88, x + toe, -.145, .032, .041, .029),
                (1, x + toe, -.176, .028, .020, .017)]
        self.add(tube([(t, a, b * size, c, r * size, q) for t, a, b, c, r, q in keys], 18, 18), leather(color),
                 (130, 170), weight=weight)
        self.add(tube([(t, a, b * size * 1.02, .010, r * size * 1.10, .010) for t, a, b, c, r, q in keys], 18, 10),
                 leather(sole), (60, 110), weight=weight)
        self.add(rings([(z, x, y, a, b, c) for z, y, a, b, c in shaft], 16, 20), leather(color), (180, 200), weight=weight)

    def button(self, center, radii, paint, weight=None):
        self.ball(center, radii, paint, (22, 18), weight or self.w, rows=7, cols=10)

    def ribbon(self, point, rows, cols, paint, px, thick):
        g = np.array([[point(q, t) for q in np.linspace(-1, 1, cols)] for t in np.linspace(0, 1, rows)])
        self.add(g, paint, px, closed=False, thick=thick)


def folds(grid, count, depth, phase=0.0, twist=0.0, sharp=1.0):
    """Push a ring stack in and out to form cloth folds. depth is per row."""
    g = grid.copy()
    rows, cols, _ = g.shape
    c = g.mean(1, keepdims=True)
    a = np.linspace(0, 2 * math.pi, cols, endpoint=False)[None]
    r = np.linspace(0, 1, rows)[:, None]
    push = np.cos(a * count + phase + twist * r + .8 * np.sin(a * 3 + phase * 2))
    push = np.sign(push) * np.abs(push) ** sharp
    return c + (g - c) * (1 + np.asarray(depth).reshape(-1, 1) * push)[:, :, None]


def rumple(grid, amount, fx, fy):
    n = noise(grid.shape[0], grid.shape[1], fx, fy, 3) - .5
    v = grid - grid.mean(1, keepdims=True)
    return grid + v / np.maximum(np.linalg.norm(v, axis=2, keepdims=True), 1e-6) * (n * amount)[:, :, None]


def wrap(keys, rows, cols, power=2.2):
    """Open cloth around the back. Keys add the half sweep in degrees measured from the spine."""
    data = spline(sorted(keys), rows)[::-1]
    zs = np.linspace(max(k[0] for k in keys), min(k[0] for k in keys), rows)
    out = np.zeros((rows, cols, 3))
    for i, (z, (cx, cy, hw, f, b, sweep)) in enumerate(zip(zs, data)):
        a = math.pi / 2 + np.radians(np.linspace(-sweep, sweep, cols))
        ca, sa = np.cos(a), np.sin(a)
        out[i, :, 0] = cx + np.sign(ca) * np.abs(ca) ** (2 / power) * hw
        out[i, :, 1] = cy + np.sign(sa) * np.abs(sa) ** (2 / power) * np.where(sa < 0, f, b)
        out[i, :, 2] = z
    return out


def body_weight(levels):
    """Blend up the spine. levels: (z, bone) ascending."""
    def weight(v):
        for (z0, a), (z1, b) in zip(levels, levels[1:]):
            if v[2] <= z1:
                k = ease(z0, z1, v[2])
                return {a: 1 - k, b: k} if a != b else {a: 1}
        return {levels[-1][1]: 1}
    return weight


def arm_weight(side, shoulder_x, elbow_z, wrist_z):
    s = "L" if side > 0 else "R"

    def weight(v):
        low = 1 - ease(elbow_z - .045, elbow_z + .045, v[2])
        hand = 1 - ease(wrist_z - .018, wrist_z + .018, v[2])
        chest = 1 - ease(shoulder_x - .035, shoulder_x + .035, abs(v[0]))
        return {"Chest": chest * (1 - low), f"UpperArm.{s}": (1 - chest) * (1 - low),
                f"LowerArm.{s}": low * (1 - hand), f"Hand.{s}": low * hand}
    return weight


def skeleton(neck, head, hips, spine, chest, shoulder, elbow, wrist, hip, knee, ankle):
    joints = [("Root", None, (0, 0, 0), (0, 0, .12)), ("Hips", "Root", (0, 0, hips), (0, 0, spine)),
              ("Spine", "Hips", (0, 0, spine), (0, 0, chest)), ("Chest", "Spine", (0, 0, chest), (0, 0, neck)),
              ("Neck", "Chest", (0, .008, neck), (0, .004, head)), ("Head", "Neck", (0, .004, head), (0, .004, head + .2))]
    a = np.array(wrist) - np.array(elbow)
    tip = np.array(wrist) + a / np.linalg.norm(a) * .09
    for s, tag in ((1, "L"), (-1, "R")):
        def at(p, s=s):
            return (p[0] * s, p[1], p[2])
        joints += [(f"UpperArm.{tag}", "Chest", at(shoulder), at(elbow)),
                   (f"LowerArm.{tag}", f"UpperArm.{tag}", at(elbow), at(wrist)),
                   (f"Hand.{tag}", f"LowerArm.{tag}", at(wrist), at(tip)),
                   (f"UpperLeg.{tag}", "Hips", at(hip), at(knee)),
                   (f"LowerLeg.{tag}", f"UpperLeg.{tag}", at(knee), at(ankle)),
                   (f"Foot.{tag}", f"LowerLeg.{tag}", at(ankle), at((ankle[0], -.12, .02)))]
    return joints


def rig(name, joints):
    data = bpy.data.armatures.new(name)
    arm = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for bone, parent, head, tail in joints:
        b = data.edit_bones.new(bone)
        b.head, b.tail = head, tail
        if parent:
            b.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def turn_bone(arm, name, degrees):
    """Rotate in armature axes, relative to the rest pose."""
    bone = arm.pose.bones[name]
    rest = bone.bone.matrix_local.to_quaternion()
    bone.rotation_mode = "QUATERNION"
    bone.rotation_quaternion = rest.inverted() @ Euler([math.radians(d) for d in degrees]).to_quaternion() @ rest


def record(arm, name, frames, pose):
    """pose(phase 0..1) gives {bone: (x, y, z) degrees}. First and last frame match."""
    action = bpy.data.actions.new(name)
    arm.animation_data_create()
    arm.animation_data.action = action
    previous = {}
    for f in range(0, frames + 1, 4):
        for bone, degrees in pose(f / frames).items():
            turn_bone(arm, bone, degrees)
            q = arm.pose.bones[bone].rotation_quaternion
            if bone in previous and previous[bone].dot(q) < 0:
                q.negate()
            previous[bone] = q.copy()
            arm.pose.bones[bone].keyframe_insert("rotation_quaternion", frame=f)
    track = arm.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, 0, action)
    track.mute = True
    arm.animation_data.action = None
    for b in arm.pose.bones:
        b.rotation_quaternion = (1, 0, 0, 0)


def wave(p, turns=1, offset=0.0):
    return math.sin(2 * math.pi * (p * turns + offset))


# ---------- 澄, harbour caller ----------

def cheng():
    head = Head((0, -.004, 1.478), (.0755, .094, .1125), .40, .85)
    f = Figure("Cheng", head, body_weight([
        (.95, "Hips"), (1.03, "Spine"), (1.10, "Spine"), (1.18, "Chest"), (1.325, "Chest"), (1.355, "Neck"),
        (1.37, "Neck"), (1.40, "Head")]))
    skin = "F2C6A4"
    f.face(skin, "4B2B34", .27, "E5826F", "C9605A", "1F6F76", "7FD6CF", "2B171B", "5A353C")

    dark = hair("40232C", "8A5560")
    for s in (-1, 1):
        for i in range(7):
            start = 66 - i * 5
            f.lock([(s * (2 + i * 1.5), start, .002), (s * (17 + i * 4), 49 - i * 1.2, .007),
                    (s * (40 + i * 4), 24 - i * 2, .008), (s * (56 + i * 4), -2, .006),
                    (s * (63 + i * 4), -27 - i * 2, .004)], .0105, .0060, dark, (40, 170), 18)
        f.lock([(s * 20, 44, .010), (s * 43, 18, .014), (s * 52, -8, .012), (s * 49, -30, .011), (s * 43, -45, .008)],
               .0062, .0045, dark, (32, 170), 18)
    f.lock([(-3, 58, .009), (-11, 38, .013), (-19, 22, .011), (-22, 12, .006)], .0058, .0038, dark, (32, 120))

    # Headscarf from the rim backwards, gathered behind
    cream = cloth("F3EAD6", .10, .9, dots=("D2553F", 34))
    cols = 56
    a = -math.pi / 2 + 2 * math.pi * np.arange(cols) / cols
    stations = spline([(0, -.034, .0835, .1180, .000), (.05, -.049, .0880, .1235, .001), (.13, -.048, .0950, .1300, .001),
                       (.32, -.015, .1010, .1340, .000), (.55, .032, .1010, .1320, -.004), (.76, .076, .0850, .1120, -.014),
                       (.92, .104, .0480, .0640, -.026), (1, .114, .0015, .0020, -.034)], 26)
    hood = np.zeros((26, cols, 3))
    for i, (y, rx, rz, dz) in enumerate(stations):
        k = i / 25
        crease = 1 + (.006 + .030 * k) * np.cos(a * 9 + 5 * k + 1.2 * np.sin(a * 2)) * (1 if i > 2 else .4)
        hood[i, :, 0] = np.cos(a) * rx * crease
        hood[i, :, 2] = 1.478 + dz + np.sin(a) * rz * crease
        hood[i, :, 1] = y - .022 * np.sin(a) * (1 - k) + .004 * np.cos(a * 5 + 1) * (1 - k)
    f.add(hood, cream, (420, 300), thick=-.0035, weight=f.headw)

    scarf = rings([(1.392, 0, .006, .056, .058, .062), (1.370, 0, .002, .074, .084, .078), (1.340, 0, .002, .094, .104, .088),
                   (1.312, 0, .004, .112, .112, .096), (1.296, 0, .006, .108, .104, .092)], 16, 52)
    f.add(folds(scarf, 8, np.linspace(.02, .06, 16), .5, 5), cream, (360, 120), thick=-.004)
    f.ball((.006, -.112, 1.318), (.024, .018, .018), cream, (60, 40), f.w)
    for s, length in ((-1, .125), (1, .105)):
        f.ribbon(lambda q, t: (.006 + s * (.010 + .030 * t) + q * (.011 + .020 * t),
                               -.122 - .012 * math.sin(t * 3) - .004 * math.cos(q * 5), 1.315 - length * t),
                 10, 7, cream, (60, 110), .0025)
    f.add(rings([(1.30, 0, .006, .050, .046, .050), (1.40, 0, .004, .045, .044, .048)], 6, 20), plain(skin, .58), (100, 60))

    linen = cloth("F1E6CF", .12)
    blouse = rings([(.965, 0, .004, .124, .096, .098), (1.02, 0, .004, .121, .096, .094), (1.07, 0, .003, .126, .108, .094),
                    (1.14, 0, .000, .134, .122, .096), (1.20, 0, .000, .138, .121, .097), (1.265, 0, .004, .142, .100, .096),
                    (1.31, 0, .006, .126, .080, .086), (1.345, 0, .006, .085, .062, .070)], 30, 56, 2.25)
    depth = np.interp(np.linspace(0, 1, 30), [0, .2, .5, 1], [.035, .03, .008, 0])
    f.add(rumple(folds(blouse, 11, depth, .4, 2), .007, 9, 7), linen, (420, 300))

    sh, el, wr = np.array([.140, .006, 1.300]), np.array([.205, .022, 1.075]), np.array([.232, -.030, .868])
    for s in (-1, 1):
        w = arm_weight(s, .135, el[2], wr[2])

        def at(q):
            return q[0] * s, q[1], q[2]

        def mid(k):
            return at(el + (wr - el) * k)

        sleeve = tube([(0, s * .080, .006, 1.300, .034, .040), (.12, s * .126, .006, 1.290, .047, .052),
                       (.30, s * .162, .011, 1.222, .051, .054), (.58, s * .192, .020, 1.125, .048, .051),
                       (.74, *at(el), .048, .050), (.90, *mid(.26), .050, .051), (1, *mid(.42), .043, .042)], 30, 24)
        depth = np.interp(np.linspace(0, 1, 30), [0, .3, .6, .78, 1], [.02, .03, .05, .075, .06])
        f.add(rumple(folds(sleeve, 6, depth, s, 9), .006, 6, 8), linen, (220, 320), weight=w)
        cuff = tube([(0, *mid(.36), .046, .045), (.3, *mid(.385), .051, .050), (.7, *mid(.46), .049, .048),
                     (1, *mid(.49), .042, .041)], 9, 22)
        f.add(rumple(cuff, .003, 8, 2), cloth("E6D6B6"), (200, 60), weight=w)
        f.add(tube([(0, *mid(.35), .036, .035), (.5, *mid(.68), .033, .031), (1, *at(wr), .0235, .0200)], 12, 16),
              plain(skin, .58), (100, 140), weight=w)
        f.hand(at(wr), (wr - el) * [s, 1, 1], s, .93, skin)

    # Striped skirt with the outer layer tucked up at the hip, as in the Newhaven photographs
    navy, sail = "27476B", "EFE4CB"
    skirt = rings([(1.0, 0, .006, .118, .092, .094), (.90, 0, .008, .172, .138, .150), (.72, 0, .010, .208, .172, .188),
                   (.45, 0, .012, .236, .200, .216), (.17, 0, .014, .262, .224, .242)], 34, 112)
    f.add(folds(skirt, 13, np.linspace(.0, .050, 34), .3, 0, .6), stripes(navy, sail, 46, 0, .46), (900, 460),
          thick=-.004, caps=(False, False))
    over = rings([(1.012, 0, .006, .121, .095, .097), (.97, 0, .008, .168, .134, .142), (.88, 0, .010, .220, .184, .200),
                  (.78, 0, .012, .240, .205, .222), (.70, 0, .012, .232, .198, .216), (.655, 0, .012, .206, .172, .190)], 26, 96)
    swoop = np.cos(np.linspace(0, 2 * math.pi, 96, endpoint=False) * 2 + .6)
    over[:, :, 2] += np.linspace(0, 1, 26)[:, None] * .045 * swoop[None]
    depth = np.interp(np.linspace(0, 1, 26), [0, .3, 1], [.03, .05, .055])
    f.add(rumple(folds(over, 9, depth, 1.1, 4), .014, 8, 4), stripes(navy, sail, 40, 7, .46), (860, 220),
          thick=-.006, caps=(False, False))
    coral = cloth("C8503A")
    sash = rings([(1.030, 0, .004, .124, .100, .098), (1.018, 0, .004, .131, .107, .104), (.996, 0, .005, .134, .110, .107),
                  (.982, 0, .005, .131, .105, .103)], 8, 56)
    f.add(folds(sash, 12, np.full(8, .012), 0, 6), coral, (420, 44))
    f.ball((.095, -.078, 1.005), (.026, .018, .020), coral, (50, 36), f.w)
    for dx, length in ((.004, .20), (.030, .16)):
        f.ribbon(lambda q, t: (.095 + dx + q * (.010 + .012 * t) + .035 * t,
                               -.098 - .105 * ease(0, .55, t) - .004 * math.cos(q * 4), 1.0 - length * t),
                 12, 5, coral, (40, 130), .003)

    # Short cloak thrown behind the arms
    cloak = wrap([(1.366, 0, .008, .074, .070, .080, 150), (1.350, 0, .006, .142, .088, .104, 146),
                  (1.315, 0, .006, .196, .104, .124, 138), (1.255, 0, .006, .226, .106, .140, 122), (1.18, 0, .012, .240, .100, .150, 104),
                  (1.06, 0, .030, .240, .076, .160, 86), (.90, 0, .050, .240, .060, .196, 80),
                  (.70, 0, .062, .262, .060, .232, 80)], 36, 64)
    cloak[:, :, 1] += np.linspace(0, 1, 36)[:, None] ** 1.5 * .020 * np.cos(np.linspace(-1, 1, 64) * 15)[None]
    f.add(cloak[::-1], cloth("1D5A66", .22, .95, hem=("D9A85A", .035)), (560, 420), closed=False, thick=.005, facing=(0, 1, 0))
    for s in (-1, 1):
        f.ball((s * .074, -.104, 1.300), (.012, .007, .012), metal("D0A548", "6B4F22", .15), (28, 24), f.w)
        f.boot(s * .088, s, .92, [(.052, .012, .040, .044, .044), (.10, .012, .038, .040, .044), (.20, .012, .048, .048, .054),
                                  (.30, .012, .052, .052, .056)], "5A3524", "2A1A14")

    def idle(p):
        b = wave(p)
        return {"Spine": (1.0 + .5 * b, 0, .8 * wave(p, 1, .2)), "Chest": (.8 * b, 0, 0),
                "Neck": (-1.2, 1.5 * wave(p, 1, .1), 0), "Head": (2.5 - .8 * b, 1.2 * wave(p, 1, .3), 5 * wave(p, 1, .15)),
                "UpperArm.L": (-16 + .8 * b, 3, -10), "LowerArm.L": (-58 + b, 0, -44), "Hand.L": (-8, 0, -12),
                "UpperArm.R": (-14 + .8 * b, -3, 10), "LowerArm.R": (-55 + b, 0, 42), "Hand.R": (-8, 0, 12)}

    def talk(p):
        pose = idle(p)
        g = .5 - .5 * math.cos(2 * math.pi * p)
        pose["Head"] = (3 + 3.5 * wave(p, 3), 3 * wave(p, 2), 4 * wave(p, 1))
        pose["UpperArm.R"] = (-14 - 18 * g, -3 - 6 * g, 10 - 8 * g)
        pose["LowerArm.R"] = (-55 - 28 * g + 5 * wave(p, 3) * g, 0, 42 - 58 * g)
        pose["Hand.R"] = (-8 + 14 * g, 18 * g, 12 - 22 * g)
        return pose

    joints = skeleton(1.335, 1.392, .95, 1.03, 1.14, sh, el, wr, (.085, 0, .88), (.088, -.006, .47), (.088, .010, .08))
    finish(f, joints, "npc_cheng.glb", 1.62, idle, talk)


# ---------- 禾恩, duel recorder ----------

def hoen():
    head = Head((0, -.004, 1.610), (.0785, .098, .118), .33, 1.12)
    f = Figure("Hoen", head, body_weight([
        (1.00, "Hips"), (1.10, "Spine"), (1.18, "Spine"), (1.28, "Chest"), (1.455, "Chest"), (1.485, "Neck"),
        (1.495, "Neck"), (1.525, "Head")]))
    skin = "E7B48F"
    f.face(skin, "6A5A4C", .24, "D98A6C", "B4675A", "6B4A22", "D09A4A", "2C2320", "5E4C3E", (.0320, .0195),
           .0062, .0008, .0012, .13)
    ash = hair("5B4A3C", "AD957A")
    for s in (-1, 1):
        f.ball((s * .0775, .006, 1.597), (.011, .019, .030), plain(skin, .6), (40, 40), rot=(0, s * .12, s * .35))
        for i in range(8):
            f.lock([(s * (62 + i * 15), 30, .004), (s * (64 + i * 15), 8, .007), (s * (66 + i * 15), -12 - i * 2, .006),
                    (s * (67 + i * 14), -24 - i * 4, .003)], .0125, .0065, ash, (40, 130))
        f.lock([(s * 70, 18, .004), (s * 69, -4, .004), (s * 66, -24, .002)], .0085, .004, ash, (32, 110))
    for i, t in enumerate((-30, -19, -8, 4, 16, 27)):
        f.lock([(t * .8 + 8, 37, .000), (t * .9 + 4, 31, .005), (t - 5, 23, .009), (t - 14, 13 + (i % 2) * 3, .005)],
               .0115, .0055, ash, (40, 130))

    lean = np.array(Euler((math.radians(-7), math.radians(2), 0)).to_matrix())
    around = math.pi / 2 + 2 * math.pi * np.arange(64) / 64

    def hat(profile, rows, paint, px):
        p = np.asarray(profile, float)
        q = spline(np.c_[np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))], p], rows)
        g = np.stack([np.outer(q[:, 1], np.cos(around)) * .93, np.outer(q[:, 1], np.sin(around)) * 1.06,
                      np.repeat(q[:, :1], 64, 1)], 2)
        g[:, :, 2] -= .030 * np.clip((q[:, 1:2] - .10) / .09, 0, 1) ** 1.5 * np.cos(around * 2)[None] * -1
        g[:, :, 2] -= .016 * np.clip((q[:, :1] - .07) / .05, 0, 1) * np.exp(-(np.cos(around)[None] * q[:, 1:2] / .03) ** 2)
        f.add(g @ lean.T + [0, .004, 1.664], paint, px, weight=f.headw)

    hat([(-.004, .090), (-.004, .12), (-.003, .16), (.000, .193), (.004, .195), (.006, .192), (.004, .16), (.005, .12),
         (.014, .099), (.05, .096), (.095, .090), (.118, .074), (.126, .045), (.124, .001)], 46, cloth("2B2A31", .22, .96), (520, 300))
    hat([(.018, .0985), (.0185, .1015), (.040, .0990), (.0405, .0960)], 6, cloth("B98A3C"), (420, 30))

    wire, thin = metal("C9A24B", "6B5122", .15, .3), .0012
    for s in (-1, 1):
        t = np.linspace(0, 2 * math.pi, 29)
        pts = np.array([head.skin(s * .0318 + .0205 * math.cos(q), -.002 + .0185 * math.sin(q), 0) for q in t])
        y = pts[:, 1].min() - .006
        pts[:, 1] = y + .010 * (pts[:, 0] / .052) ** 2
        f.add(tube(np.c_[t, pts, np.full((29, 2), thin)], 29, 6), wire, (120, 10), weight=f.headw)
        f.add(tube([(0, s * .0525, y + .011, 1.609, thin, thin), (.5, s * .0765, -.045, 1.611, thin, thin),
                    (1, s * .0820, .012, 1.606, thin, thin)], 10, 6), wire, (60, 10), weight=f.headw)
    f.add(tube([(0, -.0115, y + .001, 1.612, thin, thin), (.5, 0, y - .002, 1.6155, thin, thin),
                (1, .0115, y + .001, 1.612, thin, thin)], 8, 6), wire, (30, 10), weight=f.headw)

    f.add(rings([(1.43, 0, .008, .058, .054, .058), (1.53, 0, .006, .054, .054, .058)], 6, 22), plain(skin, .58), (100, 60))
    white = cloth("F0E9DA", .08)
    cravat = rings([(1.505, 0, .004, .062, .064, .066), (1.48, 0, .002, .068, .076, .070), (1.45, 0, .002, .074, .084, .074),
                    (1.43, 0, .004, .080, .080, .078)], 10, 44)
    f.add(folds(cravat, 7, np.linspace(.01, .04, 10), .2, 5), white, (300, 60), thick=-.004)
    f.ball((0, -.088, 1.452), (.021, .016, .017), white, (50, 36), f.w)
    for s, length in ((-1, .10), (1, .085)):
        f.ribbon(lambda q, t: (s * (.006 + .016 * t) + q * (.012 + .016 * t),
                               -.096 - .016 * math.sin(t * 2.4) - .005 * math.cos(q * 5), 1.448 - length * t),
                 9, 7, white, (56, 90), .0025)

    vest = rings([(.985, 0, .004, .150, .112, .110), (1.06, 0, .004, .146, .112, .106), (1.14, 0, .003, .152, .122, .108),
                  (1.25, 0, .002, .172, .134, .114), (1.34, 0, .002, .180, .128, .116), (1.41, 0, .006, .158, .098, .102),
                  (1.455, 0, .008, .090, .066, .074)], 30, 56, 2.35)

    def waistcoat(h, w):
        color, bump, rough, met = cloth("B8862F", .14)(h, w)
        v, u = np.mgrid[:h, :w] / np.array([h, w])[:, None, None]
        motif = (np.abs((u * 34 + np.floor(v * 22) * .5) % 1 - .5) + np.abs((v * 22) % 1 - .5)) < .16
        color[motif] *= .74
        color[np.abs(u - .505) < .003] *= .45
        return color, bump, rough, met

    f.add(rumple(vest, .004, 7, 6), waistcoat, (440, 300))
    vest_tree = lookup(vest, True)
    brass = metal("D0A548", "6B4F22", .15)
    for i in range(6):
        hit = front_of(vest_tree, .012, 1.03 + i * .058)
        f.button((.012, hit.y - .004, hit.z), (.0085, .006, .0085), brass)
    belt = rings([(1.018, 0, .004, .155, .118, .115), (1.012, 0, .004, .160, .122, .119), (.980, 0, .004, .162, .124, .121),
                  (.974, 0, .004, .157, .119, .116)], 6, 56, 2.35)
    f.add(belt, leather("4A2C1D"), (420, 36))
    f.m.box((.046, .010, .040), (0, -.124, .996), brass, (36, 36), "Body", .004, weight=lambda v: {"Hips": 1})

    for s in (-1, 1):
        tag = "L" if s > 0 else "R"

        def leg_weight(v, tag=tag):
            hip, knee = ease(.86, .98, v[2]), ease(.48, .58, v[2])
            return {"Hips": hip, f"UpperLeg.{tag}": (1 - hip) * knee, f"LowerLeg.{tag}": (1 - hip) * (1 - knee)}

        leg = rings([(1.00, s * .070, .006, .088, .108, .108), (.90, s * .088, .006, .090, .098, .104),
                     (.75, s * .096, .004, .080, .086, .088), (.56, s * .098, -.002, .062, .066, .064),
                     (.42, s * .098, .004, .058, .060, .062)], 26, 26)
        depth = np.interp(np.linspace(0, 1, 26), [0, .6, .8, 1], [.01, .02, .05, .03])
        f.add(rumple(folds(leg, 4, depth, s, 7), .006, 4, 7), cloth("D9CBA6", .12), (200, 300), weight=leg_weight)
        f.boot(s * .098, s, 1.08, [(.055, .012, .046, .050, .050), (.11, .012, .043, .046, .050), (.22, .014, .054, .056, .064),
                                   (.36, .012, .062, .064, .070), (.44, .006, .066, .070, .070), (.47, .004, .068, .073, .072)],
               "3A2419", "1C1210")
        top = rings([(.478, s * .098, .004, .070, .075, .074), (.470, s * .098, .004, .076, .081, .080),
                     (.415, s * .098, .006, .075, .080, .080), (.405, s * .098, .006, .069, .073, .074)], 8, 24)
        f.add(top, leather("6B432B"), (200, 48), weight=leg_weight)

    # Frock coat, open in front
    blue, deep = cloth("2E4A68", .18, .93), cloth("243C56", .16)
    coat = wrap([(1.470, 0, .010, .088, .070, .080, 140), (1.440, 0, .008, .158, .100, .112, 150), (1.40, 0, .006, .205, .124, .128, 153),
                 (1.30, 0, .004, .205, .146, .134, 154), (1.14, 0, .006, .176, .138, .126, 150), (1.03, 0, .006, .176, .136, .128, 146),
                 (.88, 0, .010, .206, .156, .160, 142), (.68, 0, .014, .232, .176, .198, 138), (.47, 0, .018, .252, .188, .232, 134)], 48, 92, 2.3)
    flare = np.clip((np.linspace(0, 1, 48) - .45) / .55, 0, 1)[:, None] ** 1.3
    across = np.linspace(-1, 1, 92)
    coat[:, :, 1] += flare * .022 * (np.cos(across * 13) * np.clip(1.3 - np.abs(across), 0, 1))[None]
    coat[:, :, 0] += flare * .010 * np.sin(across * 15)[None]
    f.add(coat[::-1], cloth("2E4A68", .18, .93, hem=("C19A4B", .012)), (760, 620), closed=False, thick=.006, facing=(0, 1, 0))
    collar = wrap([(1.520, 0, .012, .086, .084, .086, 128), (1.500, 0, .012, .084, .080, .082, 132),
                   (1.465, 0, .010, .092, .078, .084, 140), (1.440, 0, .008, .110, .084, .094, 142)], 10, 60)
    f.add(collar[::-1], deep, (420, 60), closed=False, thick=.006, facing=(0, 1, 0))
    coat_tree = lookup(coat, False)
    for s in (-1, 1):
        g = np.zeros((14, 8, 3))
        for i, t in enumerate(np.linspace(0, 1, 14)):
            z = 1.458 - .25 * t
            for j, q in enumerate(np.linspace(0, 1, 8)):
                notch = .014 if .22 < t < .34 else 0
                x = .050 + .030 * t + q * (.062 * math.sin(math.pi * (.30 + .62 * (1 - t))) + .006 - notch)
                hit = front_of(coat_tree, s * x, z)
                y = hit.y if hit and hit.y < 0 else -.100 - .030 * t
                g[i, j] = s * x, y - .010 - .004 * math.sin(q * math.pi), z
        f.add(g, deep, (90, 200), closed=False, thick=.004)
        for i in range(4):
            x, z = .094 + i * .002, 1.16 - i * .060
            hit = front_of(coat_tree, s * x, z)
            if hit and hit.y < 0:
                f.button((s * x, hit.y - .010, z), (.0105, .006, .0105), brass)

    sh, el, wr = np.array([.180, .006, 1.405]), np.array([.246, .026, 1.135]), np.array([.268, -.030, .892])
    for s in (-1, 1):
        w = arm_weight(s, .168, el[2], wr[2])

        def mid(k):
            return tuple((el + (wr - el) * k) * [s, 1, 1])

        sleeve = tube([(0, s * .110, .006, 1.418, .050, .056), (.12, s * .168, .006, 1.405, .066, .070),
                       (.32, s * .208, .012, 1.315, .064, .068), (.56, s * .236, .022, 1.195, .057, .060),
                       (.68, *mid(0), .055, .057), (.85, *mid(.45), .050, .051), (1, *mid(.90), .044, .044)], 32, 24)
        depth = np.interp(np.linspace(0, 1, 32), [0, .5, .68, .8, 1], [.01, .025, .055, .035, .01])
        f.add(rumple(folds(sleeve, 5, depth, s, 10), .005, 5, 9), blue, (230, 360), weight=w)
        f.add(tube([(0, *mid(.60), .050, .050), (.08, *mid(.605), .0545, .0545), (.5, *mid(.75), .0530, .0530), (.92, *mid(.905), .0510, .0510),
                    (1, *mid(.92), .044, .044)], 9, 24), deep, (200, 70), weight=w)
        shirt = tube([(0, *mid(.88), .038, .038), (.6, *mid(.97), .036, .035), (1, *mid(1.03), .031, .029)], 7, 24)
        f.add(folds(shirt, 7, np.full(7, .05)), white, (140, 36), weight=w)
        for i in range(3):
            c = mid(.68 + i * .08)
            f.button((c[0] + s * .052, c[1] - .012, c[2]), (.006, .0085, .0085), brass, w)
        f.hand(mid(1), (wr - el) * [s, 1, 1], s, 1.06, skin)

    # Score tablet, kept apart for baking and parented to the left hand afterwards
    f.m.at = np.array([3.0, 0, 0])
    f.m.box((.20, .010, .27), (0, 0, 0), wood("7A5232", "3A2416"), (150, 220), "Tablet", .005)

    def score(h, w):
        n = noise(h, w, 5, 5)
        out = tint(rgb("EBDDB8"), .9 + .14 * n)
        y, x = np.mgrid[:h, :w]
        step = h // 9
        out[y % step < 2] = rgb("7A6A50")
        clear = np.ones((h, w), bool)
        for c in (.30, .65):
            out[np.abs(x / w - c) < .006] = rgb("7A6A50")
            clear &= np.abs(x / w - c) > .03
        marks = (noise(h, w, w / 7, h / 9, 1) > .44) & (y % step > 8) & (y % step < step - 5)
        out[marks & clear & (np.sin(x * 1.1 + y // step * 3) > -.2) & (y > h * .30)] *= .3
        return out, n * .4, .94, 0

    sheet = np.array([[(x, -.0068, z) for x in np.linspace(-.086, .086, 6)] for z in np.linspace(-.122, .112, 6)])
    f.m.surface(sheet, score, (190, 250), "Tablet", closed=False, thick=.0008)
    f.m.box((.07, .016, .024), (0, -.008, .120), brass, (60, 24), "Tablet", .004)
    f.m.at = np.zeros(3)

    def idle(p):
        b = wave(p)
        look = ease(.45, .55, p) * (1 - ease(.85, .97, p))
        return {"Spine": (.6 + .5 * b, 0, .6 * wave(p, 1, .2)), "Chest": (.7 * b, 0, 0), "Neck": (2 + 6 * look, 0, 2 * look),
                "Head": (1 + 11 * look - .6 * b, 0, 4 * wave(p, 1, .1) + 7 * look),
                "UpperArm.L": (-20 + .7 * b, 0, -8), "LowerArm.L": (-78 + .8 * b, 0, -32), "Hand.L": (0, 0, 0),
                "UpperArm.R": (2 + .7 * b, 2, 4), "LowerArm.R": (-16 + b, 0, 6), "Hand.R": (-4, 0, 0)}

    def talk(p):
        pose = idle(0)
        g = .5 - .5 * math.cos(2 * math.pi * p)
        pose["Head"] = (2 + 3 * wave(p, 3), 2.5 * wave(p, 2), 5 * wave(p, 1))
        pose["UpperArm.R"] = (2 - 26 * g, 2 - 4 * g, 4)
        pose["LowerArm.R"] = (-16 - 62 * g + 6 * wave(p, 3) * g, 0, 6 - 6 * g)
        pose["Hand.R"] = (-4 + 12 * g, 30 * g, 0)
        return pose

    joints = skeleton(1.465, 1.525, 1.00, 1.10, 1.23, sh, el, wr, (.095, 0, .95), (.098, -.006, .51), (.098, .010, .085))
    finish(f, joints, "npc_hoen.glb", 1.78, idle, talk)


def finish(f, joints, filename, height, idle, talk):
    objects = f.m.build({"Tablet": (3.0, 0, 0)})
    body = objects["Body"]
    arm = rig(f.m.name + " rig", joints)
    body.parent = arm
    modifier = body.modifiers.new("Armature", "ARMATURE")
    modifier.object = arm
    unknown = {g.name for g in body.vertex_groups} - {b.name for b in arm.data.bones}
    assert not unknown, unknown
    assert all(v.groups for v in body.data.vertices)
    if "Tablet" in objects:
        for bone, degrees in idle(0).items():
            turn_bone(arm, bone, degrees)
        bpy.context.view_layer.update()
        tablet = objects["Tablet"]
        grip = arm.pose.bones["Hand.L"].matrix @ Vector((0, .06, 0))
        tablet.parent, tablet.parent_type, tablet.parent_bone = arm, "BONE", "Hand.L"
        place = Euler((math.radians(-128), 0, math.radians(-14))).to_matrix().to_4x4()
        place.translation = grip + Vector((-.080, -.012, .052))
        bpy.context.view_layer.update()
        tablet.matrix_world = place
        bpy.context.view_layer.update()
    bpy.context.scene.render.fps = FPS
    record(arm, "Idle", 144, idle)
    record(arm, "Talk", 96, talk)
    if "--" in sys.argv:
        folder = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
        bpy.ops.wm.save_as_mainfile(filepath=str(folder / (filename[:-4] + ".blend")))
    out = root / "docs/demos/floor-024" / filename
    export(out, animations=True)
    heights = [v.co.z for v in body.data.vertices]
    triangles = sum(len(p.vertices) - 2 for o in objects.values() for p in o.data.polygons)
    print("NPC:", filename, out.stat().st_size, "bytes", triangles, "triangles", round(min(heights), 3),
          round(max(heights), 3), "m", len(arm.data.bones), "bones")
    assert out.stat().st_size < 3_000_000
    assert abs(max(heights) - height) < height * .05
    assert abs(min(heights)) < .01


if __name__ == "__main__":
    for make in (cheng, hoen):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        make()
