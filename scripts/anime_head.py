"""Heads for the anime figures: the face and the hair of VRoid sample models on the bodies of the garment kit.

The samples are only read: places, faces, picture coordinates, pictures and two expressions. Hair is dyed, reshaped and
given a new shadow on the brow. Everything is laid out in the base pose q of the kit and moved with the head of the body.
"""
import json
from pathlib import Path
import struct

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

from extract_floor_024_folk_base import read, turned
from floor_024_folk_kit import BONES, ease, normals, unit
from floor_024_kit import rgb


class Sample:
    def __init__(self, path):
        self.path, (self.info, self.values) = Path(path), read(path)
        data = self.path.read_bytes()
        self.body = data[28 + struct.unpack("<I", data[12:16])[0]:]
        nodes = self.info["nodes"]
        up = {c: i for i, n in enumerate(nodes) for c in n.get("children", [])}
        head = next(b["node"] for b in self.info["extensions"]["VRM"]["humanoid"]["humanBones"] if b["bone"] == "head")
        at = np.zeros(3)
        while head is not None:
            at += nodes[head].get("translation", (0, 0, 0))
            head = up.get(head)
        self.head = turned(at[None])[0]

    def picture(self, material):
        """RGBA, 0 to 1, first row at the top."""
        i = self.info["textures"][self.info["materials"][material]["pbrMetallicRoughness"]["baseColorTexture"]["index"]]["source"]
        view = self.info["bufferViews"][self.info["images"][i]["bufferView"]]
        image = bpy.data.images.new("read", 1, 1)
        image.pack(data=self.body[view.get("byteOffset", 0):view.get("byteOffset", 0) + view["byteLength"]], data_len=view["byteLength"])
        image.source = "FILE"
        image.colorspace_settings.name = "Non-Color"
        w, h = image.size
        px = np.empty(w * h * 4, np.float32)
        image.pixels.foreach_get(px)
        bpy.data.images.remove(image)
        return px.reshape(h, w, 4)[::-1].astype(float)

    def pieces(self, mesh_name, moves=()):
        for mesh in self.info["meshes"]:
            if not mesh["name"].startswith(mesh_name):
                continue
            names = (mesh.get("extras") or mesh["primitives"][0].get("extras") or {}).get("targetNames", [])
            for p in mesh["primitives"]:
                used, faces = np.unique(self.values(p["indices"]), return_inverse=True)
                get = lambda k: self.values(p["attributes"][k])[used]  # noqa: E731,B023
                yield dict(name=self.info["materials"][p["material"]]["name"], material=p["material"], q=turned(get("POSITION")), faces=faces.reshape(-1, 3), uv=get("TEXCOORD_0").astype(float),
                           moves={m: turned(self.values(p["targets"][next(i for i, n in enumerate(names) if n.endswith(m))]["POSITION"])[used]) for m in moves})


def blur(a, times):
    for _ in range(times):
        for axis in (0, 1):
            a = a * .5 + (np.roll(a, 1, axis) + np.roll(a, -1, axis)) * .25
    return a


def wide_blur(a, size):
    """A box blur, three times, with the edge held."""
    for _ in range(3):
        for axis in (0, 1):
            pad = np.pad(a, [(size + 1, size) if k == axis else (0, 0) for k in range(a.ndim)], "edge").cumsum(axis)
            n = a.shape[axis]
            a = (pad.take(range(2 * size + 1, 2 * size + 1 + n), axis) - pad.take(range(0, n), axis)) / (2 * size + 1)
    return a


def ramp(px, colors, low=None, high=None):
    """Lays colours on the greys of a picture, dark to light."""
    grey = px[:, :, :3] @ [.3, .59, .11]
    shown = grey[px[:, :, 3] > .5]
    low, high = np.percentile(shown, 2) if low is None else low, np.percentile(shown, 98) if high is None else high
    k = np.clip((grey - low) / max(high - low, 1e-3), 0, 1) * (len(colors) - 1)
    stops = np.array([rgb(c) for c in colors])
    return np.dstack([np.interp(k, range(len(colors)), stops[:, c]) for c in range(3)] + [px[:, :, 3]])


def texels(q, n, uv, faces, size):
    """Place and direction of every texel of a square picture."""
    out, found = np.zeros((size, size, 6)), np.zeros((size, size), bool)
    values = np.c_[q, n]
    for f in faces:
        c = uv[f] * size
        lo, hi = np.maximum(np.floor(c.min(0)).astype(int) - 1, 0), np.minimum(np.ceil(c.max(0)).astype(int) + 1, size)
        e1, e2 = c[1] - c[0], c[2] - c[0]
        det = e1[0] * e2[1] - e1[1] * e2[0]
        if abs(det) < 1e-9 or (hi <= lo).any():
            continue
        x, y = np.arange(lo[0], hi[0]) + .5 - c[0, 0], (np.arange(lo[1], hi[1]) + .5 - c[0, 1])[:, None]
        s, t = (x * e2[1] - y * e2[0]) / det, (y * e1[0] - x * e1[1]) / det
        ok = (s >= -.02) & (t >= -.02) & (s + t <= 1.02)
        where = slice(lo[1], hi[1]), slice(lo[0], hi[0])
        out[where][ok] = np.stack([1 - s - t, s, t], -1)[ok] @ values[f]
        found[where] |= ok
    return out, found


class Head:
    """style: skin, blush, iris (4 colours), line, brow, hair (4 colours, dark to light), smile, shape(q, piece number) -> q."""

    def __init__(self, f, face_from, hair_from, style):
        self.f, self.b, self.style = f, f.body, style
        self.objects = []
        self._hair(Sample(hair_from), Sample(face_from))
        self._face(Sample(face_from))

    # ---------- hair ----------

    def _hair(self, sample, base):
        style, atlas, parts = self.style, np.zeros((1024, 2048, 4)), []
        shift, dice = base.head - sample.head, np.random.default_rng(style.get("seed", 3))
        places = {}
        for i, piece in enumerate(sample.pieces("Hair")):
            if style.get("without") and style["without"](piece, i):
                continue
            key = "tile"
            if key not in places:
                atlas[:, :512] = ramp(sample.picture(piece["material"]), style["hair"])
                places[key] = 0, 0, 512, 1024
            q = piece["q"] + shift
            if "shape" in style:
                q = style["shape"](q, dice.uniform(-1, 1, 4), self.b)
            parts.append((q, piece["faces"], piece["uv"], places[key]))
        for piece in base.pieces("Body"):
            if "HairBack" in piece["name"]:
                atlas[:, 1024:] = ramp(base.picture(piece["material"]), style["hair"][:3])
                parts.append((piece["q"], piece["faces"], piece["uv"], (1024, 0, 1024, 1024)))
        q, faces, uv = self._join(parts, (2048, 1024))
        n = normals(q, faces)
        # Light falls on a head of hair as on one round shape.
        self.hair_q, self.hair_faces = q, faces
        round_ = unit((q - self.b.heart) * [1, 1, .9])
        n = unit(n * .45 + round_ * .55)
        self.tree = BVHTree.FromPolygons(q.tolist(), faces.tolist())
        self._object("Hair", q, n, faces, uv, atlas, True)

    @staticmethod
    def _join(parts, size):
        start, qs, fs, us = 0, [], [], []
        for q, faces, uv, (x, y, w, h) in parts:
            qs.append(q)
            fs.append(faces + start)
            us.append((np.clip(uv, 0, 1) * [w, h] + [x, y]) / size)
            start += len(q)
        return np.concatenate(qs), np.concatenate(fs), np.concatenate(us)

    # ---------- face ----------

    def _face(self, sample):
        style, b = self.style, self.b
        smile, brows = style.get("smile", .5), style.get("brows", .3)
        moves = "EYE_Close", "MTH_Fun", "BRW_Fun"
        pieces = [p for p in sample.pieces("Face", moves) if "Extra" not in p["name"]]
        for p in pieces:
            p["q"] = p["q"] + smile * p["moves"]["MTH_Fun"] + brows * p["moves"]["BRW_Fun"]
        skin = [p for p in pieces if p["name"].endswith("SKIN")]
        art = sample.picture(skin[0]["material"])
        art = self._skin(art, skin)
        q, faces, uv = self._join([(p["q"], p["faces"], p["uv"], (0, 0, 1024, 1024)) for p in skin], (1024, 1024))
        blink = np.concatenate([p["q"] + p["moves"]["EYE_Close"] for p in skin])
        middle = b.heart + [0, .012, -.040]
        egg = unit((q - middle) / [1.0, 1.15, 1.45])
        n = unit(normals(q, faces) * .22 + egg * .78)
        self._object("Face", q, n, faces, uv, art, False, blink)

        sheet, spots, parts, blinks = np.zeros((1024, 2048, 4)), {"Mouth": (0, 0, 512, 512), "White": (512, 0, 512, 256), "Iris": (1024, 0, 1024, 512), "Highlight": (512, 256, 512, 256),
                                                                   "Eyeline": (0, 512, 1024, 256), "Eyelash": (1024, 512, 1024, 256), "Brow": (0, 768, 1024, 256)}, [], []
        paint = {"Iris": lambda a: self._iris(a), "Eyeline": lambda a: ramp(a, style["line"], 0, 1), "Eyelash": lambda a: ramp(a, style["line"], 0, 1), "Brow": lambda a: ramp(a, style["brow"])}
        for p in pieces:
            kind = next((k for k in spots if k in p["name"]), None)
            if not kind:
                continue
            x, y, w, h = spots[kind]
            a = sample.picture(p["material"])
            a = paint.get(kind, lambda a: a)(a)
            fy, fx = a.shape[0] // h, a.shape[1] // w
            alpha = a[:, :, 3:]
            soft = np.dstack([a[:, :, :3] * alpha, alpha]).reshape(h, fy, w, fx, 4).mean((1, 3))
            sheet[y:y + h, x:x + w] = np.dstack([soft[:, :, :3] / np.maximum(soft[:, :, 3:], 1e-4), soft[:, :, 3]])
            parts.append((p["q"], p["faces"], p["uv"], spots[kind]))
            blinks.append(p["q"] + p["moves"]["EYE_Close"])
        q, faces, uv = self._join(parts, (2048, 1024))
        n = np.repeat(unit(np.array([[0, -1.0, .35]])), len(q), 0)
        self._object("Eyes", q, n, faces, uv, sheet, True, np.concatenate(blinks))

    def _iris(self, a):
        """A new iris in the outline of the old one: dark above, bright below, a ring and a pupil."""
        colors = [rgb(c) for c in self.style["iris"]]
        out = a.copy()
        for half in (slice(0, 512), slice(512, 1024)):
            m = a[:, half, 3] > .5
            ys, xs = np.nonzero(m)
            cx, cy, rx, ry = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2, np.ptp(xs) / 2, np.ptp(ys) / 2
            y, x = np.indices(m.shape)
            x, y = (x - cx) / rx, (y - cy) / ry
            r = np.hypot(x, y)
            deep, mid, light, glow = colors
            c = mid + (deep - mid) * ease(.15, -.75, y)[..., None]
            c = c + (light - c) * (ease(-.05, .55, y) * ease(1.0, .75, r))[..., None]
            rays = .5 + .5 * np.sin(np.arctan2(y, x) * 26)
            c = c + (glow - c) * (ease(.30, .75, y) * ease(.92, .70, r) * (.55 + .45 * rays))[..., None]
            c = c + (deep * .55 - c) * ease(.84, .93, r)[..., None]
            c = c + (deep * .35 - c) * ease(.40, .34, np.hypot(x * 1.15, y * .85))[..., None]
            c = c + (deep * .5 - c) * (.75 * ease(-.30, -.62, y))[..., None]
            c = c + (glow - c) * (.9 * ease(.17, .11, np.hypot(x * .9 + .34, y - .42)))[..., None]
            out[:, half, :3] = c
        return out

    def _skin(self, art, skin):
        style = self.style
        tone = rgb(style["skin"])
        plain = np.array([.93, .80, .73])
        flat = wide_blur(art[:, :, :3], 38)
        art = art.copy()
        # The even tone of the neck, with only the drawn features left on it.
        art[:, :, :3] = np.clip(tone + (art[:, :, :3] - flat) * .9 + (flat - plain) * .06, 0, 1)
        q, faces, uv = self._join([(p["q"], p["faces"], p["uv"], (0, 0, 1024, 1024)) for p in skin], (1024, 1024))
        at, found = texels(q, normals(q, faces), uv, faces, 1024)
        eye, nose = self.b.mark["eye"], self.b.mark["nose"]
        # Blush below the eyes and over the nose.
        red = sum(np.exp(-(((at[:, :, 0] - s * .038) / .017) ** 2 + ((at[:, :, 2] - eye[2] + .029) / .0085) ** 2)) for s in (1, -1)) + .5 * np.exp(-((at[:, :, 0] / .016) ** 2 + ((at[:, :, 2] - nose[2] - .006) / .007) ** 2))
        art[:, :, :3] += (rgb(style["blush"]) - art[:, :, :3]) * (np.clip(red * found * (at[:, :, 1] < .0), 0, 1) * style.get("rosy", .45))[..., None]
        # The shadow that the fringe throws on the brow, and the one below the chin.
        light = unit(np.array(style.get("light", (.22, -.62, .80))))
        shade, lit = np.zeros((1024, 1024)), Vector(light)
        for y, x in np.argwhere(found):
            if x % 2 or y % 2:
                continue
            p, n = at[y, x, :3], at[y, x, 3:]
            if p[1] < .03:
                shade[y:y + 2, x:x + 2] = self.tree.ray_cast(Vector(p + n * .0008 + light * .001), lit, .12)[0] is not None
        shade = blur(shade, 2)
        # Only near the eyes: further down the shadow of a single lock would read as a scar. The neck keeps its own.
        z = at[:, :, 2]
        chin = self.b.mark["chin"]
        shade = shade * ease(.35, .65, shade) * np.maximum(ease(eye[2] - .024, eye[2] - .012, z), ease(chin + .004, chin - .004, z))
        art[:, :, :3] *= 1 - shade[..., None] * (1 - np.array(style.get("shade", (.90, .70, .72))))
        art[:, :, 3] = 1
        return art

    # ---------- objects ----------

    def _object(self, name, q, n, faces, uv, art, mask, blink=None):
        b = self.b
        p, w = b.on_head(q), np.zeros((len(q), len(BONES)))
        w[:, BONES.index("Head")] = 1
        moved = None if blink is None else b.on_head(blink)
        if name == "Face":
            for i, v in enumerate(q):
                _, j, d = b.near_q.find(Vector(v))
                if d < 3e-4:
                    p[i], w[i] = b.p[j], b.w[j]
            moved = p + (b.on_head(blink) - b.on_head(q))
        n = unit(n @ b.matrix[b.names.index("head")].T)
        self.objects.append(dict(name=name, p=p, n=n, faces=faces, uv=uv, art=art, mask=mask, w=w, blink=moved))

    def finish(self, objects, rig):
        """Hook for make(): adds the head to the rig just before the export."""
        for o in self.objects:
            h, w, _ = o["art"].shape
            image = bpy.data.images.new(o["name"], w, h, alpha=o["mask"])
            image.pixels.foreach_set(np.clip(o["art"][::-1], 0, 1).astype(np.float32).ravel())
            image.update()
            image.pack()
            material = bpy.data.materials.new(o["name"])
            material.use_nodes, material.use_backface_culling = True, o["name"] != "Eyes"
            tree, shader = material.node_tree, material.node_tree.nodes["Principled BSDF"]
            node = tree.nodes.new("ShaderNodeTexImage")
            node.image = image
            tree.links.new(node.outputs[0], shader.inputs["Base Color"])
            if o["mask"]:
                cut = tree.nodes.new("ShaderNodeMath")
                cut.operation, cut.inputs[1].default_value = "GREATER_THAN", .45
                tree.links.new(node.outputs[1], cut.inputs[0])
                tree.links.new(cut.outputs[0], shader.inputs["Alpha"])
            shader.inputs["Roughness"].default_value, shader.inputs["Metallic"].default_value = .85, 0
            mesh = bpy.data.meshes.new(o["name"])
            mesh.from_pydata(o["p"].tolist(), [], o["faces"].tolist())
            loops = o["faces"].ravel()
            mesh.uv_layers.new(name="UVMap").data.foreach_set("uv", (o["uv"][loops] * [1, -1] + [0, 1]).ravel())
            mesh.polygons.foreach_set("use_smooth", [True] * len(o["faces"]))
            mesh.materials.append(material)
            mesh.normals_split_custom_set_from_vertices(o["n"].tolist())
            obj = bpy.data.objects.new(o["name"], mesh)
            bpy.context.scene.collection.objects.link(obj)
            for i, bone in enumerate(BONES):
                group = obj.vertex_groups.new(name=bone)
                for j in np.flatnonzero(o["w"][:, i] > .01):
                    group.add([int(j)], float(o["w"][j, i]), "REPLACE")
            if o["blink"] is not None:
                obj.shape_key_add(name="Basis")
                obj.shape_key_add(name="Blink", from_mix=False).data.foreach_set("co", o["blink"].ravel())
            obj.parent = rig
            obj.modifiers.new("Armature", "ARMATURE").object = rig
            objects[o["name"]] = obj
