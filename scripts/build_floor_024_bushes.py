"""Two shrubs for the open ground behind the rock bank of the duel island, after the accepted sheets
$F024_WORK_DIR/concept-bushes/A-low.png and B-high.png: small round leaves on cut-out cards, one picture atlas with
the meadow plants of isle.glb, so they join the island's bushes in its one draw of leafy cover. Every card is turned 45 degrees
round the vertical from the way out of its clump, so none shows its edge on the outline; shade leaves fill the foot and inside.

  Bush_Low   0.75 m high, crown 1.45 x 1.05 m, at most 288 triangles, leaves #45602E / #789642 / #A9BC59
  Bush_High  1.35 m high, crown 1.55 x 1.20 m, at most 384 triangles, several thin stems, leaves #344F2B / #587C39 / #91A94A

The models are made by build_floor_024_isle.py, which calls tiles() for the pictures and low()/high() for the cards.
The long axis of each crown runs along x; seen from the front means looking towards +y.

blender -b --factory-startup -P scripts/build_floor_024_bushes.py   three views of both shrubs from isle.glb
python scripts/build_floor_024_bushes.py                            placement.json and model-compare-v3.png
Both write into $F024_WORK_DIR/concept-bushes/.
"""
import os as _os, tempfile as _tempfile
from pathlib import Path as _Path
# Scratch/concept dir outside the repo; override with F024_WORK_DIR.
WORK_DIR = _Path(_os.environ.get("F024_WORK_DIR") or _Path(_tempfile.gettempdir()) / "floor-024-work")
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np

try:
    import bpy
except ImportError:
    bpy = None

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "scripts"))
OUT = WORK_DIR / "concept-bushes"
OUT.mkdir(parents=True, exist_ok=True)
tau = math.tau

# Pictures in the isle plant atlas, pixels from the top left, and metres. All are painted flat in sRGB, as the atlas is kept.
FAN_LOW = ((0, 1280, 512, 512), (.5, .5))     # a fan of twigs with round leaves, the foot at the bottom middle
FAN_HIGH = ((512, 1280, 512, 512), (.5, .5))
BARK_TILE = ((1024, 1280, 512, 512), (.5, .5))  # opaque brown bark, wrapped round the branches of Bush_High
SHADE = ((1536, 1280, 512, 512), (.5, .5))    # a thick clump of shade leaves, for the inside and the foot
LOW = dict(name="Bush_Low", height=.75, crown=(1.45, 1.05), budget=288, palette=("#45602E", "#789642", "#A9BC59"))
HIGH = dict(name="Bush_High", height=1.35, crown=(1.55, 1.20), budget=384, palette=("#344F2B", "#587C39", "#91A94A"))
BARK = ("#6B4F33", "#8C6B45", "#A9875C")
TURN = math.radians(45)  # every card turns this far from the way out of its clump, all the same way round, then settles on a diagonal


def rgb(hex_):
    return np.array([int(hex_[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v) + 1e-9)


# ---------- pictures ----------

class Canvas:
    """sRGB with straight alpha, rows from the top, painted one leaf or twig at a time over what is there."""

    def __init__(self, size=512):
        self.px = np.zeros((size, size, 4), np.float32)
        self.size = size

    def _box(self, lo, hi):
        x0, y0 = np.maximum(np.floor(lo).astype(int) - 1, 0)
        x1, y1 = np.minimum(np.ceil(hi).astype(int) + 2, self.size)
        if x0 >= x1 or y0 >= y1:
            return None
        ys, xs = np.mgrid[y0:y1, x0:x1].astype(np.float32) + .5
        return (slice(y0, y1), slice(x0, x1)), xs, ys

    def over(self, at, cover, color):
        cell = self.px[at]
        a = cover[..., None]
        cell[..., :3] = cell[..., :3] * (1 - a) + color * a
        cell[..., 3:] = cell[..., 3:] * (1 - a) + a

    def leaf(self, base, heading, length, width, color, rng):
        """A round leaf from its stalk: lighter on the side to the sky, a darker rim and midrib."""
        d = unit(heading)
        n = np.array([-d[1], d[0]])
        tip = base + d * length
        box = self._box(np.minimum(base, tip) - width, np.maximum(base, tip) + width)
        if box is None:
            return
        at, xs, ys = box
        u = (xs - base[0]) * d[0] + (ys - base[1]) * d[1]
        v = (xs - base[0]) * n[0] + (ys - base[1]) * n[1]
        t = np.clip(u / length, 0, 1)
        half = width / 2 * np.sin(math.pi * np.clip(t * .9 + .06, 0, 1)) ** .6
        edge = half - np.abs(v)
        cover = np.clip(edge + .5, 0, 1) * ((u > 0) & (u < length))
        side = np.clip(v / (half + 1e-3), -1, 1)
        tone = color * ((1 + .1 * side * rng.choice([-1, 1])) * np.where(edge < 1.6, .82, 1))[..., None]
        tone = np.where((np.abs(v) < .7)[..., None] & (t < .85)[..., None], tone * .86, tone)
        self.over(at, cover, np.clip(tone, 0, 1))

    def twig(self, path, widths, color):
        for (a, b), w in zip(zip(path[:-1], path[1:]), widths):
            box = self._box(np.minimum(a, b) - w, np.maximum(a, b) + w)
            if box is None:
                continue
            at, xs, ys = box
            ab = b - a
            t = np.clip(((xs - a[0]) * ab[0] + (ys - a[1]) * ab[1]) / (ab @ ab + 1e-6), 0, 1)
            dist = np.hypot(xs - a[0] - t * ab[0], ys - a[1] - t * ab[1])
            self.over(at, np.clip(w / 2 - dist + .5, 0, 1), color)


def fan(seed, palette):
    """Five to seven twigs fanning up from one foot, opposite round leaves, young ones bright at the tips and shade ones at the foot."""
    rng, c = np.random.default_rng(seed), Canvas()
    shade, main, young = (rgb(h) for h in palette)
    foot = np.array([256., 500.])
    twigs = []
    for a in np.linspace(-1.05, 1.05, 7) + rng.normal(0, .07, 7):
        length = rng.uniform(380, 420) * (1 - .36 * abs(a))
        bend = rng.normal(0, .25)
        t = np.linspace(0, 1, 12)[:, None]
        ang = a + bend * t
        step = np.concatenate([np.zeros((1, 2)), np.cumsum(np.hstack([np.sin(ang), -np.cos(ang)])[1:] * length / 11, 0)])
        twigs.append(foot + step)
    for path in twigs:
        c.twig(path, np.linspace(6, 2.5, len(path) - 1), rgb(BARK[1]))
    for path in twigs:
        n = len(path)
        for i in range(2, n):
            t = i / (n - 1)
            along = unit(path[i] - path[i - 1])
            for sign in (-1, 1):
                heading = unit(np.array([-along[1], along[0]]) * sign + along * rng.uniform(.5, 1.0))
                length = rng.uniform(46, 62) * (1.05 - .25 * t)
                pick = rng.random()
                tone = young if pick < .1 + .7 * t ** 2 else shade if pick > .9 - .45 * (1 - t) ** 2 else main
                c.leaf(path[i] + rng.normal(0, 2, 2), heading, length, length * rng.uniform(.58, .68), tone * rng.uniform(.92, 1.08), rng)
        d = unit(path[-1] - path[-3])
        for a in (-.55, 0, .55):  # three young leaves close the tip
            heading = [d[0] * math.cos(a) - d[1] * math.sin(a), d[0] * math.sin(a) + d[1] * math.cos(a)]
            c.leaf(path[-1], heading, rng.uniform(40, 50), 28, young * rng.uniform(.95, 1.1), rng)
    return c.px


def shade_clump(seed):
    """Overlapping shade leaves of both shrubs in a round clump, the darkest underneath."""
    rng, c = np.random.default_rng(seed), Canvas()
    tones = [rgb(h) for h in ("#344F2B", "#45602E", "#3C5A2C", "#587C39")]
    for _ in range(420):
        r, a = 196 * math.sqrt(rng.random()), rng.uniform(0, tau)
        at = np.array([256 + r * math.cos(a), 256 + r * math.sin(a)])
        tone = tones[int(rng.choice(4, p=[.35, .35, .2, .1]))] * rng.uniform(.85, 1.08) * (1.05 - .25 * (at[1] / 512))
        length = rng.uniform(44, 60)
        b = rng.uniform(0, tau)
        c.leaf(at - 25 * np.array([math.cos(b), math.sin(b)]), [math.cos(b), math.sin(b)], length, length * .62, tone, rng)
    return c.px


def bark(seed):
    rng = np.random.default_rng(seed)
    lo, mid, hi = (rgb(h) for h in BARK)
    x = np.arange(512)[None, :, None]
    streak = np.zeros((1, 512, 1), np.float32)
    for f in (3, 7, 13, 29):
        streak += np.sin(x * f * tau / 512 + rng.uniform(0, tau)) * (1 / f ** .5)
    streak = streak / np.abs(streak).max()
    color = np.where(streak > 0, mid + (hi - mid) * streak, mid + (mid - lo) * streak)
    px = np.ones((512, 512, 4), np.float32)
    px[..., :3] = color * (1 + .05 * rng.normal(0, 1, (512, 1, 1)))
    return np.clip(px, 0, 1)


def tiles(folder=None):
    """The four pictures, as a full-size atlas layer that is empty elsewhere. Needs no Blender."""
    layer = np.zeros((2048, 2048, 4), np.float32)
    for (rect, _), px in ((FAN_LOW, fan(600, LOW["palette"])), (FAN_HIGH, fan(601, HIGH["palette"])),
                          (SHADE, shade_clump(602)), (BARK_TILE, bark(603))):
        x, y, w, h = rect
        a = px[..., 3:]
        # Colour under the clear parts takes the leaves' own, so filtering at the edge stays green.
        mean = (px[..., :3] * a).sum((0, 1)) / max(a.sum(), 1)
        px[..., :3] = np.where(a > 0, px[..., :3] / np.maximum(a, 1e-3) * (a > 0), mean)
        px[..., :3] = np.clip(px[..., :3], 0, 1)
        px[..., 3] = np.round(px[..., 3] * 4) / 4
        layer[y:y + h, x:x + w] = px
    return layer


def paste(atlas, layer):
    for rect, _ in (FAN_LOW, FAN_HIGH, BARK_TILE, SHADE):
        x, y, w, h = rect
        atlas[y:y + h, x:x + w] = layer[y:y + h, x:x + w]
    return atlas


# ---------- cards ----------

def turned(out, lift, rng):
    """The face of a card at a point whose way out of its clump is `out`. Turned TURN round the vertical, all the same way, and
    set on the nearest diagonal of the map: from the front, the sides and the back, which are how the shrubs are met against the
    bank, every card shows a slant of 45 degrees and none an edge. `lift` tips it to the sky."""
    yaw = math.atan2(out[1], out[0]) + TURN if math.hypot(out[0], out[1]) > 1e-3 else rng.uniform(0, tau)
    yaw = (math.floor(yaw / (tau / 4)) + .5) * tau / 4 + rng.normal(0, math.radians(5))
    return unit([math.cos(yaw) * math.cos(lift), math.sin(yaw) * math.cos(lift), math.sin(lift)])


def card(c, at, face, out, picture, size, shade, sink=.35, rng=None):
    """A picture standing at `at` with the given face, upright with a little roll either way so the fans do not all lean alike,
    its foot towards the inside of the clump."""
    rect, (w, h) = picture
    up = np.array([0., 0, 1]) if abs(face[2]) < .9 else unit(np.asarray(out, float) * [1, 1, 0] + [0, 0, .01])
    up = unit(up - face * (up @ face))
    roll = (rng or np.random.default_rng(int(abs(at @ [97, 89, 83]) * 1e4) % 2**32)).normal(0, .35)
    up = unit(up * math.cos(roll) + np.cross(face, up) * math.sin(roll))
    side = unit(np.cross(up, face))  # left to right as seen from the face
    half_w, height = side * w / 2 * size, up * h * size
    foot = at - up * h * size * sink
    c.sheet([(foot - half_w, foot + half_w), (foot - half_w + height, foot + half_w + height)], face, rect, shade)


def skin(rng, lobes, count, floor, low=-.45):
    """Points on the outside of a union of ellipsoids, with the direction out of the lobe they lie on and its height."""
    found = []
    weight = np.array([l[1][0] * l[1][1] + l[1][2] * (l[1][0] + l[1][1]) for l in lobes])
    while len(found) < count:
        k = rng.choice(len(lobes), p=weight / weight.sum())
        centre, radii = (np.asarray(v, float) for v in lobes[k])
        h = rng.uniform(low, 1)
        a = rng.uniform(0, tau)
        n = np.array([math.sqrt(1 - h * h) * math.cos(a), math.sqrt(1 - h * h) * math.sin(a), h])
        at = centre + n * radii * rng.uniform(.8, .95)
        if at[2] < floor or any(np.sum(((at - np.asarray(o[0])) / np.asarray(o[1])) ** 2) < .85 for j, o in enumerate(lobes) if j != k):
            continue
        found.append((at, unit(n / radii), h))
    return found


def finish(name, c, material, spec):
    c.c = [v * .88 for v in c.c]  # the island's sun and sky are strong: keep the shrubs to the depth of the sheets
    obj = c.mesh(name, material)
    triangles = len(c.f)
    assert triangles <= spec["budget"], (name, triangles)
    print(f"SHRUB {name} {triangles} triangles")
    return obj


def low(Cards, material):
    """A wide low mound on the ground, highest to the west and sloping away east with a trailing spray, dark at the foot."""
    c, rng = Cards(), np.random.default_rng(81)
    H = LOW["height"]
    lobes = [((-.3, .0, .31), (.38, .45, .34)), ((-.02, .0, .28), (.3, .44, .27)), ((.24, .02, .21), (.3, .44, .21)),
             ((.46, -.04, .13), (.18, .28, .12))]
    for at, out, h in skin(rng, lobes, 110, .08):
        z = at[2] / H
        face = turned(out, .12 + .28 * max(0, h), rng)
        if h < -.1:  # the underside of the mound
            card(c, at, face, out, FAN_LOW, rng.uniform(.5, .6), (.26, .45))
        else:
            card(c, at, face, out, FAN_LOW, rng.uniform(.52, .64), (.3 + .6 * z, min(1.05, .52 + .62 * z)))
    for k in range(22):  # a ring of shade leaves sitting on the ground, so no light shows under the mound
        a = k / 22 * tau + rng.normal(0, .08)
        x = math.cos(a) * .5
        (cx, cy, _), (rx, ry, _) = min(lobes, key=lambda l: abs(l[0][0] - x))
        at = np.array([x, cy + ry * .8 * math.sin(a), .0])
        out = np.array([math.cos(a), math.sin(a), 0])
        card(c, at, turned(out, .1, rng), out, FAN_LOW, rng.uniform(.5, .6), (.28, .52), sink=0)
    for _ in range(4):  # dark leaves deep inside
        centre, radii = (np.asarray(v, float) for v in lobes[int(rng.integers(3))])
        out = unit(rng.normal(0, 1, 3) * [1, 1, .4])
        card(c, centre + out * radii * .6, turned(out, .2, rng), out, SHADE, rng.uniform(.55, .7), (.3, .45))
    for x, a in ((-.46, .7), (-.46, 2.4), (-.3, .7), (-.3, 2.4)):  # crossed shade leaves close the low gap under the west lobe
        out = np.array([math.cos(a), math.sin(a), 0])
        card(c, np.array([x, 0, .12]), turned(out, .1, rng), out, FAN_LOW, .6, (.26, .42), sink=.3)
    return finish(LOW["name"], c, material, LOW)


def branch(c, path, radius):
    """A three-sided tapering stick along `path`, the bark wrapped once round it."""
    path = np.asarray(path, float)
    rect, _ = BARK_TILE
    x, y, w, h = rect
    along = np.gradient(path, axis=0)
    frames = []
    for i, d in enumerate(along):
        d = unit(d)
        a = unit(np.cross(d, [0, 1, 0]) if abs(d[1]) < .9 else np.cross(d, [1, 0, 0]))
        b = np.cross(d, a)
        r = radius[0] + (radius[1] - radius[0]) * i / (len(path) - 1)
        frames.append([path[i] + r * (a * math.cos(k * tau / 3) + b * math.sin(k * tau / 3)) for k in range(4)])

    def normal(q):
        i = int(np.argmin(np.linalg.norm(path - q, axis=1)))
        n = q - path[i]
        return n - unit(along[i]) * (n @ unit(along[i]))
    for k in range(3):
        sub = (x + k * w // 3, y, w // 3, h)
        c.sheet([(f[k], f[k + 1]) for f in frames], normal, sub, (.7, 1.0))


def high(Cards, material):
    """One crown on several stems. Three stems bow out of one root and fork at mid height, a fourth runs out low to the west with
    its own small clump; nine leafy clumps overlap into one ragged outline, highest to the east, bright above and dark below."""
    c, rng = Cards(), np.random.default_rng(83)
    H = HIGH["height"]
    # stems: (path, radius at foot and tip); a fork starts a little below the bend it leaves, so the joint is hidden
    stems = [([.02, 0, 0], [.09, .02, .34], [.13, .03, .6], (.028, .017)),
             ([.12, .03, .56], [.36, .05, .98], (.016, .009)), ([.12, .03, .56], [.02, -.06, 1.0], (.015, .008)),
             ([-.02, 0, 0], [-.11, -.02, .3], [-.19, -.04, .52], (.026, .016)),
             ([-.18, -.04, .48], [-.42, -.1, .76], (.015, .008)), ([-.18, -.04, .48], [-.14, .12, .84], (.014, .008)),
             ([.0, .02, 0], [.11, .09, .26], [.25, .14, .46], (.024, .015)),
             ([.24, .14, .42], [.46, .18, .7], (.014, .008)), ([.24, .14, .42], [.26, -.1, .62], (.013, .007)),
             ([-.01, -.01, 0], [-.27, -.04, .16], [-.56, -.08, .3], (.02, .01))]
    for *path, radius in stems:
        branch(c, path, radius)
    clumps = [((.38, .06, 1.04), (.26, .3, .2)), ((.1, -.12, .96), (.25, .3, .19)), ((-.2, -.14, .88), (.26, .3, .19)),
              ((-.42, -.16, .72), (.22, .27, .17)), ((.44, .26, .72), (.25, .28, .19)), ((.1, .22, .74), (.28, .32, .2)),
              ((-.15, .26, .64), (.24, .28, .17)), ((.26, -.26, .6), (.2, .24, .16)), ((-.57, -.08, .36), (.17, .2, .13))]
    for at, out, h in skin(rng, clumps, 140, .2, low=-.7):
        z = at[2] / H
        lit = .3 + .3 * z + .28 * max(0, h) - .12 * max(0, -h)
        face = turned(out, .1 + .3 * max(0, h), rng)
        card(c, at, face, out, FAN_HIGH, rng.uniform(.46, .58), (max(.22, lit - .14), min(1.0, lit + .12)))
    for k in range(10):  # shade leaves in the heart of the crown, so the gaps between clumps look into dark leaves
        centre, radii = (np.asarray(v, float) for v in clumps[k % 8])
        out = unit(rng.normal(0, 1, 3) * [1, 1, .3])
        card(c, centre + out * radii * .35, turned(out, .1, rng), out, SHADE, rng.uniform(.5, .6), (.26, .4))
    return finish(HIGH["name"], c, material, HIGH)


# ---------- views and placement ----------

def render_views(source=root / "docs/demos/floor-024/isle.glb"):
    """Front, right and back of both shrubs out of isle.glb, on the paper of the sheets. Prints how far the leaves reach."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    scene = bpy.context.scene
    keep = {LOW["name"], HIGH["name"]}
    for o in list(scene.objects):
        if o.type == "MESH" and o.name not in keep:
            bpy.data.objects.remove(o)
    # As isle-props.js draws them: picture times the shade colour, lit mostly by the sky.
    mat = scene.objects[LOW["name"]].active_material
    tree = mat.node_tree
    shader = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    tex = next(n for n in tree.nodes if n.type == "TEX_IMAGE")
    shade, mix = tree.nodes.new("ShaderNodeVertexColor"), tree.nodes.new("ShaderNodeMix")
    shade.layer_name = scene.objects[LOW["name"]].data.color_attributes[0].name
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs["Factor"].default_value = 1
    tree.links.new(tex.outputs["Color"], mix.inputs["A"])
    tree.links.new(shade.outputs["Color"], mix.inputs["B"])
    tree.links.new(mix.outputs["Result"], shader.inputs["Base Color"])
    tree.links.new(mix.outputs["Result"], shader.inputs["Emission Color"])
    shader.inputs["Emission Strength"].default_value = .45
    shader.inputs["Roughness"].default_value = 1
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 64
    scene.cycles.transparent_max_bounces = 128  # a ray crosses many cut-out cards before it meets a leaf
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("Paper")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (.95, .93, .86, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = .8
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy = 2.2
    sun.rotation_euler = (math.radians(50), 0, math.radians(-30))
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = "ORTHO"
    for spec in (LOW, HIGH):
        obj = scene.objects[spec["name"]]
        for o in scene.objects:
            if o.type == "MESH":
                o.hide_render = o is not obj
                o.visible_shadow = False  # as in the game, the leaves are lit by the sky, not shut in by their own cards
        frame = max(spec["crown"][0] * 1.25, spec["height"] * 1.25)
        cam.data.ortho_scale = frame
        scene.render.resolution_x, scene.render.resolution_y = 720, 720
        # glTF import turns the file's y-up back into z-up: the model stands as it was built.
        for view, angle in (("front", 0), ("right", math.pi / 2), ("back", math.pi)):
            d = np.array([math.sin(angle), -math.cos(angle), 0])
            cam.location = tuple(d * 6 + [0, 0, spec["height"] / 2 + .05])
            cam.rotation_euler = (math.pi / 2, 0, angle)
            path = OUT / f"render_{spec['name']}_{view}.png"
            scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
            img = bpy.data.images.load(str(path))
            px = np.empty(720 * 720 * 4, np.float32)
            img.pixels.foreach_get(px)
            alpha = px.reshape(720, 720, 4)[::-1, :, 3] > .5
            cols, rows = np.where(alpha.any(0))[0], np.where(alpha.any(1))[0]
            metre = frame / 720
            print(f"VIEW {spec['name']} {view}: leaves {(cols[-1] - cols[0]) * metre:.2f} m wide, top {(720 - rows[0]) * metre - (frame / 2 - spec['height'] / 2 - .05):.2f} m")


def bank_edge():
    """Southernmost point of the rock bank above the ground, every 0.25 m of x, placed as isle-props.js places it."""
    data = (root / "docs/demos/floor-024/isle.glb").read_bytes()
    n = struct.unpack_from("<I", data, 12)[0]
    doc, blob = json.loads(data[20:20 + n]), data[28 + n:]

    def read(i):
        a = doc["accessors"][i]
        v = doc["bufferViews"][a["bufferView"]]
        return np.frombuffer(blob, np.float32, a["count"] * 3, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, 3)
    mesh = {m["name"]: read(m["primitives"][0]["attributes"]["POSITION"]) for m in doc["meshes"]}
    isle = json.loads((root / "docs/demos/floor-024/world/shapes.json").read_text(encoding="utf-8"))["places"]["duel-island"]
    found = []
    for p in isle["props"]:
        if not p["kind"].startswith("Ledge"):
            continue
        g = mesh[p["kind"]].copy()  # x east, y up, z south
        g[:, 2] += .56
        if p.get("mirror"):
            g[:, 0] *= -1
        a = math.radians(p.get("rot", 0))
        x, z = g[:, 0] * math.cos(a) + g[:, 2] * math.sin(a), -g[:, 0] * math.sin(a) + g[:, 2] * math.cos(a)
        found.append(np.stack([p["center"][0] + x, p["center"][1] - z, p.get("level", isle["level"]) + g[:, 1]], 1))
    pts = np.concatenate(found)
    pts = pts[pts[:, 2] > isle["level"] + .02]
    xs = np.arange(392, 408.01, .25)
    edge = np.array([pts[(pts[:, 0] >= x - .125) & (pts[:, 0] < x + .125), 1].min() for x in xs])
    turn = {round(p["center"][0], 2): p.get("rot", 0) for p in isle["props"] if p["kind"].startswith("Ledge")}
    return isle, xs, edge, turn


def placement():
    """Six low and four high shrubs against the bank, two groups either side of a clear middle, north of the way round the ring."""
    isle, xs, edge, turn = bank_edge()
    ring = isle["ring"]
    north_of_ring = ring["center"][1] + ring["radius"]

    def south_edge(x0, x1):
        return float(edge[(xs >= x0 - .01) & (xs <= x1 + .01)].min())

    def along(x):  # the turn of the bank at x, as the rot of its pieces
        keys = sorted(turn)
        return float(np.interp(x, keys, [turn[k] for k in keys]))
    plan = []
    # x, kind, row (0 against the bank, 1 in front, between the high ones), a little turn of its own, size
    rows = [(394.3, HIGH, 0, -6, 1.0), (396.65, HIGH, 0, 7, .97), (393.8, LOW, 1, 4, 1.0), (395.45, LOW, 1, -8, .96), (396.75, LOW, 1, 10, .93),
            (403.35, HIGH, 0, -5, .98), (405.7, HIGH, 0, 6, 1.0), (403.25, LOW, 1, 9, .95), (404.6, LOW, 1, -4, 1.0), (406.2, LOW, 1, 6, .97)]
    for x, spec, row, own, size in rows:
        wide, deep = spec["crown"][0] * size, spec["crown"][1] * size
        x = min(max(x, (393 if x < 400 else 402.5) + wide / 2), (397.5 if x < 400 else 407) - wide / 2)
        edge_y = south_edge(x - wide / 2, x + wide / 2)
        y = edge_y - .05 - deep / 2 - (.55 if row else 0)
        plan.append({"kind": spec["name"], "center": [round(x, 2), round(y, 2)], "rot": round(along(x) + own, 1), "size": size,
                     "radius": round(min(wide, deep) / 2, 2), "_south": round(y - deep / 2, 2), "_bank": round(edge_y, 2)})
    south = min(p["_south"] for p in plan)
    for p in plan:
        half = (LOW if p["kind"] == LOW["name"] else HIGH)["crown"][0] * p["size"] / 2
        lo, hi = (393, 397.5) if p["center"][0] < 400 else (402.5, 407)
        assert lo - .01 <= p["center"][0] - half and p["center"][0] + half <= hi + .01, p
    assert not any(398 < p["center"][0] < 402 for p in plan)
    assert south - north_of_ring >= 1.7, (south, north_of_ring)
    note = {
        "about": "Props for places.duel-island.props in docs/demos/floor-024/world/shapes.json. Map metres, y north, rot in degrees as for "
                 "the bank pieces, level left to the island (0.8). Each crown's long axis runs east-west along the bank. "
                 "isle.glb carries the models as Bush_Low and Bush_High; Bush_A and Bush_B are the flowering bushes already placed.",
        "bank_south_edge": {f"{x:.2f}": round(float(e), 2) for x, e in zip(xs, edge) if 392.9 <= x <= 407.1 and abs(x * 2 - round(x * 2)) < 1e-6},
        "ring_north_edge": round(north_of_ring, 2),
        "clear_way": round(south - north_of_ring, 2),
        "props": [{k: v for k, v in p.items() if not k.startswith("_")} for p in plan],
    }
    (OUT / "placement.json").write_text(json.dumps(note, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return note, plan


def compare(name="model-compare-v3.png"):
    """Sheet above, model below, for both shrubs."""
    from PIL import Image, ImageDraw
    rows = []
    for sheet, spec in (("A-low.png", LOW), ("B-high.png", HIGH)):
        art = Image.open(OUT / sheet).convert("RGB")
        art = art.resize((1800, round(art.height * 1800 / art.width)))
        views = [Image.open(OUT / f"render_{spec['name']}_{v}.png").convert("RGBA") for v in ("front", "right", "back")]
        strip = Image.new("RGB", (1800, 600), (247, 239, 221))
        for i, v in enumerate(views):
            v = v.resize((600, 600))
            strip.paste(v, (i * 600, 0), v)
        ImageDraw.Draw(strip).text((14, 10), f"{spec['name']} model: front / right / back  (sheet above)", fill=(60, 60, 40))
        rows += [art, strip]
    sheet = Image.new("RGB", (1800, sum(r.height for r in rows)), (247, 239, 221))
    y = 0
    for r in rows:
        sheet.paste(r, (0, y))
        y += r.height
    sheet.save(OUT / name)


if __name__ == "__main__":
    if bpy:
        render_views()
    else:
        note, _ = placement()
        print(json.dumps(note["props"], ensure_ascii=False), "\nclear way", note["clear_way"])
        compare()
