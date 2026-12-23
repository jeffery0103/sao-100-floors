"""Christmas event models of floor 24, after the accepted sheets in $F024_WORK_DIR/concept-winter/.

    python scripts/build_floor_024_winter.py
        winter_crab.glb and winter_crab_low.glb: the frost-sail marsh crab (霜帆澤蟹).
    blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_winter.py
        winter_mast.glb and winter_mast_low.glb: the homecoming mast (歸帆樹); winter_lantern.glb: the storm lantern (防風船燈).

The crab is the shared monster_crab.glb and monster_crab_low.glb taken as they are: the same 40 joints, the same nine clips
and the same extras, so the crab's code drives it unchanged. Only the picture is painted over (mist-blue shell and legs,
orange-red joints, white claws, amber tips, black eyes), and an old striped sail stands on the back. The sail is part of the
one mesh and the one picture (it uses the empty rows at the bottom of the picture), hangs on three more joints
(sail0 on body, sail1, sail2) and sways in every clip. The far file has the joints and the sail but no clips, like the shared one.
The shared files are only read: their own script warns that rerunning it would undo later fixes."""
import json
import math
import struct
import sys
from io import BytesIO
from pathlib import Path

import numpy as np

try:
    import bpy
except ImportError:
    bpy = None

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SHARED = ROOT / "docs/shared/models/monsters"
OUT = ROOT / "docs/demos/floor-024"
TAU = 2 * math.pi


def rgb(code):
    return np.array([int(code[i:i + 2], 16) for i in (0, 2, 4)], float) / 255


# ---------- reading and writing GLB as it is ----------

class Glb:
    """The JSON and each buffer view as bytes of its own, so views can be replaced and new ones added."""
    KINDS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
    CODES = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5122: np.int16, 5121: np.uint8}

    def __init__(self, path):
        data = Path(path).read_bytes()
        size = struct.unpack_from("<I", data, 12)[0]
        self.doc = json.loads(data[20:20 + size])
        blob = data[28 + size:]
        self.views = [blob[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]] for v in self.doc["bufferViews"]]

    def read(self, index):
        a = self.doc["accessors"][index]
        v = self.doc["bufferViews"][a["bufferView"]]
        dt, n = self.CODES[a["componentType"]], self.KINDS[a["type"]]
        stride = v.get("byteStride", 0)
        raw = np.frombuffer(self.views[a["bufferView"]], np.uint8)
        item = np.dtype(dt).itemsize * n
        if stride and stride != item:
            rows = raw[a.get("byteOffset", 0):].reshape(-1, stride)[:a["count"], :item]
            return np.ascontiguousarray(rows).view(dt).reshape(a["count"], n)
        return np.frombuffer(self.views[a["bufferView"]], dt, a["count"] * n, a.get("byteOffset", 0)).reshape(a["count"], n)

    def add_view(self, data, target=None, stride=None):
        self.views.append(np.ascontiguousarray(data).tobytes())
        self.doc["bufferViews"].append(dict(buffer=0, byteLength=len(self.views[-1]), **({"target": target} if target else {}), **({"byteStride": stride} if stride else {})))
        return len(self.views) - 1

    def add(self, data, kind, code, target=None, normal=False, box=False):
        data = np.ascontiguousarray(data)
        row = dict(bufferView=self.add_view(data, target), componentType=code, count=len(data), type=kind)
        if normal:
            row["normalized"] = True
        if box:
            d = data.reshape(len(data), -1)
            row.update(min=d.min(0).tolist(), max=d.max(0).tolist())
        self.doc["accessors"].append(row)
        return len(self.doc["accessors"]) - 1

    def replace(self, index, data, box=False):
        """New data for an accessor that has a view of its own."""
        a = self.doc["accessors"][index]
        data = np.ascontiguousarray(data)
        self.views[a["bufferView"]] = data.tobytes()
        self.doc["bufferViews"][a["bufferView"]]["byteLength"] = len(self.views[a["bufferView"]])
        a["count"] = len(data)
        a.pop("byteOffset", None)
        if box:
            d = data.reshape(len(data), -1)
            a.update(min=d.min(0).tolist(), max=d.max(0).tolist())

    def write(self, path):
        blob = BytesIO()
        for v, data in zip(self.doc["bufferViews"], self.views):
            while blob.tell() % 4:
                blob.write(b"\0")
            v["byteOffset"], v["byteLength"] = blob.tell(), len(data)
            blob.write(data)
        while blob.tell() % 4:
            blob.write(b"\0")
        self.doc["buffers"] = [dict(byteLength=blob.tell())]
        head = json.dumps(self.doc, separators=(",", ":")).encode()
        head += b" " * (-len(head) % 4)
        body = blob.getvalue()
        out = struct.pack("<III", 0x46546C67, 2, 28 + len(head) + len(body)) + struct.pack("<II", len(head), 0x4E4F534A) + head + struct.pack("<II", len(body), 0x004E4942) + body
        Path(path).write_bytes(out)
        return len(out)


# ---------- the frost-sail crab: picture ----------

# The charts of the shared crab picture, as packed by build_floor_024_crab.py (x, y, w, h in pixels of 1024, y down).
CHARTS = {"shell": (4, 4, 372, 676), "lip": (92, 838, 372, 24), "under": (380, 258, 300, 190), "claw": (380, 4, 620, 250), "claw2": (380, 452, 300, 170),
          "finger": (208, 684, 170, 130), "finger2": (382, 684, 170, 130), "plate0": (730, 684, 84, 84), "plate1": (818, 684, 84, 84), "tooth": (894, 626, 60, 34),
          "fang": (958, 626, 60, 34), "bar": (518, 626, 372, 48), "barnacle": (878, 258, 84, 120), "stalk": (380, 626, 70, 50), "eye": (918, 452, 96, 120),
          "jaw": (454, 626, 60, 50), "palp": (4, 838, 84, 60), "thigh": (684, 452, 230, 150), "shin": (4, 684, 200, 150), "wrist": (684, 258, 190, 190),
          "toe": (556, 684, 170, 96), "coxa": (906, 684, 90, 80), "ball": (1004, 4, 12, 12)}
SAIL = (4, 906, 1016, 114)  # empty rows below the packed charts
BLUE, BLUE_DARK, ORANGE, CREAM, AMBER, EYE, STALK = rgb("7E9CBA"), rgb("3E5574"), rgb("D4573A"), rgb("ECE5D5"), rgb("CF8F3E"), rgb("1A1D25"), rgb("8C9AAB")
CANVAS, STRIPE, STITCH = rgb("E6DDC6"), rgb("5B84AE"), rgb("8C7A5E")


def noise(h, w, cells, seed):
    """Smooth value noise, about -1 to 1."""
    rng = np.random.default_rng(seed)
    g = rng.uniform(-1, 1, (cells[0] + 2, cells[1] + 2))
    y, x = np.mgrid[:h, :w]
    fy, fx = y / h * cells[0], x / w * cells[1]
    iy, ix = fy.astype(int), fx.astype(int)
    ty, tx = fy - iy, fx - ix
    ty, tx = ty * ty * (3 - 2 * ty), tx * tx * (3 - 2 * tx)
    return (g[iy, ix] * (1 - tx) + g[iy, ix + 1] * tx) * (1 - ty) + (g[iy + 1, ix] * (1 - tx) + g[iy + 1, ix + 1] * tx) * ty


def recolour(img):
    """img: rows down, sRGB 0..1, of any size: the charts scale with it."""
    k = img.shape[0] / 1024
    out = img.copy()
    r, g, b = img[..., 0], img[..., 1], img[..., 2]
    lum = .3 * r + .59 * g + .11 * b
    sat = img.max(-1) - img.min(-1)
    cream = (sat < .11) & (lum > .50)
    dark = lum < .13
    teal = ((g + b) / 2 - r > .008) & ~cream & ~dark
    red = (r - np.maximum(g, b) > .05) & ~cream
    orange = (r > g) & (g > b) & (r - b > .22) & (lum > .33)

    def scaled(colour, ref, lo=.25, hi=1.35):
        return colour * np.clip(lum / ref, lo, hi)[..., None]

    def where(name):
        x, y, w, h = (round(c * k) for c in CHARTS[name])
        m = np.zeros(lum.shape, bool)
        m[y:y + h, x:x + w] = True
        return m

    def put(mask, colour):
        out[mask] = colour[mask]
    claws = where("claw") | where("claw2") | where("finger") | where("finger2")
    legs = where("thigh") | where("shin") | where("wrist")
    rest = ~claws
    # Shell, legs and the rest: mist blue for the dark teal, orange-red for the red-brown.
    put(rest & teal, scaled(BLUE, .44))
    put(rest & red, scaled(ORANGE, .33, .5, 1.25))
    # Each leg piece gets an orange-red band at both ends: the joints of the sheet.
    for name in ("thigh", "shin", "wrist"):
        x, y, w, h = (round(c * k) for c in CHARTS[name])
        u = (np.arange(w) + .5) / w
        band = (u < .07) | (u > .91)
        m = np.zeros(lum.shape, bool)
        m[y:y + h, x:x + w] = band[None, :]
        put(m & ~dark, scaled(ORANGE, .45, .55, 1.15))
    # The claws white, the drawn lines kept dark, a few warm specks.
    speck = noise(*lum.shape, (int(90 * k) or 1, int(90 * k) or 1), 3) > .72
    white = CREAM * (.80 + .20 * np.clip((lum - .25) / .45, 0, 1))[..., None]
    white = np.where(speck[..., None], white * rgb("D9CBB0") / CREAM, white)
    put(claws & ~dark, white)
    put(claws & dark, np.broadcast_to(rgb("4A4038"), out.shape))
    put(where("toe") & (red | orange), scaled(AMBER, .33, .55, 1.3))
    eye = where("eye")
    put(eye & (orange | red | (~cream & ~dark & (lum < .45))), np.broadcast_to(EYE, out.shape))
    put(where("stalk") & ~cream, scaled(STALK, .45, .5, 1.2))
    put((where("coxa") | where("ball")) & ~dark, scaled(ORANGE, .55, .6, 1.2))
    # The pale strip under the brow read as a grin of teeth with the saw gone: a plain dark lip of shell instead.
    put(where("bar"), scaled(BLUE_DARK, .55, .75, 1.15))
    alpha = np.ones(lum.shape)
    paint_sail(out, alpha, k)
    return np.clip(np.dstack([out, alpha]), 0, 1)


def paint_sail(out, alpha, k):
    """Old canvas with two blue stripes, stains and stitched seams. Along x: from the foot of the sail (s = 0) to its top (s = 1);
    along y: from the front edge (t = 0) to the back edge (t = 1). The torn edges and the holes are cut out in alpha."""
    x0, y0, w, h = (round(c * k) for c in SAIL)
    y, x = np.mgrid[:h, :w]
    s, t = (x + .5) / w, (y + .5) / h
    weave = noise(h, w, (6, 50), 7) * .5 + noise(h, w, (24, 200), 8) * .25
    c = CANVAS * (1 + .06 * weave)[..., None]
    c = np.where((noise(h, w, (3, 16), 9) > .45)[..., None], c * rgb("D8C9A6") / CANVAS, c)
    wave = .012 * np.sin(t * 9 + s * 3) + .010 * noise(h, w, (4, 30), 10)
    for a, b in ((.30, .42), (.56, .67)):
        band = (s > a + wave) & (s < b + wave)
        c = np.where(band[..., None], STRIPE * (1 + .08 * weave)[..., None], c)
    seam = np.abs(((s * 5 + .02 * np.sin(t * 7)) % 1) - .5) > .485
    c = np.where(seam[..., None], c * .86, c)
    stitch = seam & ((x // max(1, round(6 * k))) % 2 == 0)
    c = np.where(stitch[..., None], STITCH, c)
    # Torn edges: the cloth ends a ragged way in from both sides, more so towards the top, and the top itself frays.
    # Torn in a few lumps and tongues, not a saw: coarse noise along the edge with a little fine fraying on it.
    fray = np.clip(.5 + .45 * noise(h, w, (2, 9), 12) + .2 * noise(h, w, (2, 23), 14), 0, 1)
    fray2 = np.clip(.5 + .45 * noise(h, w, (2, 7), 13) + .2 * noise(h, w, (2, 19), 15), 0, 1)
    lo, hi = .02 + .05 * fray * (.4 + s), .98 - .09 * fray2 * (.4 + s)
    keep = (t > lo) & (t < hi) & (s < .97 - .05 * fray)
    edge = np.minimum(t - lo, hi - t)
    c = c * (1 - .28 * np.clip(1 - edge / .05, 0, 1))[..., None]
    for hs, ht, size in HOLES:
        d = np.hypot((s - hs) * w / h * .62, t - ht) * (1 + .35 * noise(h, w, (8, 60), 11))
        keep &= d > size
        rim = (d > size) & (d < size * 1.6)
        c = np.where(rim[..., None], c * .74 + rgb("6B5A44") * .18, c)
    out[y0:y0 + h, x0:x0 + w] = np.clip(c, 0, 1)
    alpha[y0:y0 + h, x0:x0 + w] = keep
    alpha[y0 + h:] = 0  # the rows under the sail are filtered into its back edge on the small pictures


# ---------- the frost-sail crab: sail ----------

# Holes cut in the canvas: (s, t, radius in t).
HOLES = ((.34, .52, .10), (.66, .38, .08), (.80, .62, .06))
FOOT_ANGLE = math.radians(62)  # the foot runs across the shell, from front right to back left, as on the sheet


def shell_height(points, body, x, z):
    """The top of the shell over (x, z), from the points that hang on the body."""
    p = points[body]
    d = np.hypot(p[:, 0] - x, p[:, 2] - z)
    return p[np.argsort(d)[:6], 1].max()


def sail(points, joints, low):
    """A broad old sail: its foot about 0.8 of the shell's width along the back, its top as high above the shell as the
    shell is wide, over the back end. Rows from the foot up, columns from front to back.
    Returns points, normals, uv, faces, weights (sail0..2), joint places and the axis to sway about (glTF)."""
    rows, cols = (5, 4) if low else (9, 7)
    body = joints[:, 0] == 1
    wide = np.ptp(points[body, 0])  # the shell's width, rim to rim
    along = np.array([math.sin(FOOT_ANGLE), 0, -math.cos(FOOT_ANGLE)])
    centre = np.array([.02, 0, -.16])
    foot = []
    for k in (-.45, .55):
        q = centre + along * k * .8 * wide
        foot.append(np.array([q[0], shell_height(points, body, q[0], q[2]) - .015, q[2]]))
    top = foot[1] + np.array([-.06, 0, .02]) * wide + np.array([0, wide, 0])
    S, T = np.meshgrid(np.linspace(0, 1, rows), np.linspace(0, 1, cols), indexing="ij")
    # A fin, not a hat: the front edge sweeps in towards the back (hollow), the back edge climbs almost straight.
    Tw = T + (1 - T) * .42 * np.sin(math.pi * S) ** .8
    base = (1 - Tw)[..., None] * foot[0] + Tw[..., None] * foot[1]
    # The foot follows the dome of the shell instead of cutting under it.
    base[..., 1] = np.vectorize(lambda x, z: shell_height(points, body, x, z))(base[..., 0], base[..., 2]) - .015
    P = base * (1 - S[..., None]) + top * S[..., None]
    side = np.cross(along, [0, 1.0, 0])
    side /= np.linalg.norm(side)
    # It bellies out, most in the middle of the cloth.
    P += side * (.035 * wide * np.sin(math.pi * T) * np.sin(math.pi * S * .85))[..., None]
    dS, dT = np.gradient(P, axis=0), np.gradient(P, axis=1)
    n = np.cross(dS, dT)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    n[-1] = n[-2]
    if (n * side).sum(-1).mean() < 0:
        n = -n
    x0, y0, w, h = SAIL
    edge = 12 if low else 3  # keep a texel of the far picture (128) between the cloth and the charts around it
    uv = np.stack([(x0 + S * w) / 1024, (y0 + edge + T * (h - 2 * edge)) / 1024], -1)
    idx = lambda i, j: i * cols + j  # noqa: E731
    front = [f for i in range(rows - 1) for j in range(cols - 1) for f in ((idx(i, j), idx(i + 1, j), idx(i + 1, j + 1)), (idx(i, j), idx(i + 1, j + 1), idx(i, j + 1)))]
    count = rows * cols
    pts = np.r_[P.reshape(-1, 3), P.reshape(-1, 3)]
    nrm = np.r_[n.reshape(-1, 3), -n.reshape(-1, 3)]
    tri = np.array(front)
    a, b, c = (pts[tri[:, i]] for i in range(3))
    area = np.cross(b - a, c - a)
    tri = tri[np.linalg.norm(area, axis=1) > 1e-10]  # the top row meets in one point
    a, b, c = (pts[tri[:, i]] for i in range(3))
    if (np.cross(b - a, c - a) * nrm[tri[:, 0]]).sum(-1).mean() < 0:
        tri = tri[:, ::-1]
    faces = np.r_[tri, tri[:, ::-1] + count]
    s = S.reshape(-1)
    w2 = np.clip((s - .55) / .35, 0, 1)
    w0 = np.clip(1 - s / .40, 0, 1)
    wt = np.c_[w0, 1 - w0 - w2, w2]
    mid = lambda f: (foot[0] + foot[1]) / 2 * (1 - f) + top * f  # noqa: E731
    return dict(points=pts, normals=nrm, uv=np.r_[uv.reshape(-1, 2), uv.reshape(-1, 2)], faces=faces, weights=np.r_[wt, wt],
                joints=[mid(0), mid(.42), mid(.74)], axis=along, wide=wide)


def world(nodes, name):
    """Rest place of a joint: the shared rig has translations only."""
    parent = {k: i for i, n in enumerate(nodes) for k in n.get("children", [])}
    i = next(k for k, n in enumerate(nodes) if n["name"] == name)
    p = np.zeros(3)
    while i is not None:
        p += nodes[i].get("translation", (0, 0, 0))
        i = parent.get(i)
    return p


def triangular(points, joints, nodes, names):
    """The claws as broad white triangles: across their length they spread from the tip to twice and a half at the wrist,
    within the plane in which they open."""
    out = points.copy()
    for hand, finger, much in (("handR", "fingerR", 1.5), ("handL", "fingerL", 1.9)):
        k = np.isin(joints[:, 0], [names.index(hand), names.index(finger)])
        wrist = world(nodes, hand)
        p = points[k] - wrist
        tip = p[np.argmax(np.linalg.norm(p, axis=1))]
        along = tip / np.linalg.norm(tip)
        t = np.clip(p @ along / np.linalg.norm(tip), 0, 1)
        off = p - np.outer(p @ along, along)
        # The plane of opening: the direction in which the claw is widest already.
        u, sv, vt = np.linalg.svd(off - off.mean(0), full_matrices=False)
        wide = vt[0]
        grow = 1 + much * (1 - t) ** 1.6
        out[k] = wrist + np.outer(p @ along, along) + np.outer((off @ wide) * grow, wide) + (off - np.outer(off @ wide, wide))
    return out


def sway(length, clip, axis, rows=3):
    """Rotations of sail0..2 at 30 frames a second: a sway across the sail about its foot, the top later and further.
    Whole waves fit the clip, so loops close. A hit shakes it harder; in death it slows and the sail sinks."""
    n = max(2, round(length * 30) + 1)
    t = np.linspace(0, length, n)
    waves = max(1, round(length / 1.4))
    much = {"hit": 1.8, "charge": 1.5, "threat": 1.2}.get(clip, 1.0)
    fade = 1 - t / length if clip == "death" else np.ones_like(t)
    out = []
    for k, (deg, lag) in enumerate(((3, 0), (6, .7), (9, 1.4))[:rows]):
        a = np.radians(deg) * much * fade * np.sin(TAU * waves * t / length - lag)
        if clip == "death":
            a = a + np.radians((0, 18, 22)[k]) * np.clip(t / length * 1.6 - .3, 0, 1)
        nod = np.radians(deg * .3) * fade * np.sin(TAU * waves * t / length - lag + 1.1)
        q = np.c_[axis[0] * np.sin(a / 2), axis[1] * np.sin(a / 2), axis[2] * np.sin(a / 2), np.cos(a / 2)]
        # A little nod about the crab's left-right axis on top.
        p = np.c_[np.sin(nod / 2), 0 * nod, 0 * nod, np.cos(nod / 2)]
        q = np.c_[p[:, 3:] * q[:, :3] + q[:, 3:] * p[:, :3] + np.cross(p[:, :3], q[:, :3]), p[:, 3] * q[:, 3] - (p[:, :3] * q[:, :3]).sum(1)]
        out.append(q)
    return t, out


def jpeg(pixels, quality):
    from PIL import Image
    buf = BytesIO()
    Image.fromarray((np.clip(pixels, 0, 1) * 255 + .5).astype(np.uint8)).save(buf, "JPEG", quality=quality, optimize=True)
    return buf.getvalue()


def crab(low):
    from PIL import Image
    src = Glb(SHARED / ("monster_crab_low.glb" if low else "monster_crab.glb"))
    doc = src.doc
    prim = doc["meshes"][0]["primitives"][0]
    at = prim["attributes"]
    points, normals, uv = src.read(at["POSITION"]), src.read(at["NORMAL"]), src.read(at["TEXCOORD_0"])
    joints, weights, faces = src.read(at["JOINTS_0"]), src.read(at["WEIGHTS_0"]), src.read(prim["indices"]).reshape(-1, 3)
    before = len(faces)
    names = [doc["nodes"][i]["name"] for i in doc["skins"][0]["joints"]]
    points = triangular(points, joints, doc["nodes"], names)
    s = sail(points, joints, low)
    first = len(doc["skins"][0]["joints"])
    base = len(points)
    j4 = np.zeros((len(s["points"]), 4), np.uint8)
    w4 = np.zeros((len(s["points"]), 4), np.uint8)
    order = np.argsort(-s["weights"], 1)
    for row in range(len(j4)):
        ws = s["weights"][row][order[row]]
        q = np.round(ws / ws.sum() * 255).astype(int)
        q[0] += 255 - q.sum()
        j4[row, :3], w4[row, :3] = first + order[row], q
    src.replace(at["POSITION"], np.r_[points, s["points"]].astype(np.float32), box=True)
    nn = np.c_[np.round(s["normals"] * 32767), np.zeros(len(s["points"]))].astype(np.int16)
    src.replace(at["NORMAL"], np.r_[np.c_[normals, np.zeros(len(normals))].astype(np.int16) if normals.shape[1] == 3 else normals, nn])
    src.replace(at["TEXCOORD_0"], np.r_[uv, np.round(np.clip(s["uv"], 0, 1) * 65535).astype(np.uint16)])
    src.replace(at["JOINTS_0"], np.r_[joints, j4])
    src.replace(at["WEIGHTS_0"], np.r_[weights, w4])
    # The saw of the brow is too fierce for a crab of the season: its teeth go, the plain mouth plate stays.
    x, y, w, h = CHARTS["tooth"]
    on = (joints[:, 0] == 1) & (np.abs(uv[:, 0] / 65535 * 1024 - (x + w / 2)) < w / 2 + 1) & (np.abs(uv[:, 1] / 65535 * 1024 - (y + h / 2)) < h / 2 + 1)
    teeth = on[faces].all(1)
    faces = faces[~teeth]
    print(f"   brow teeth left out: {teeth.sum()} triangles")
    all_faces = np.r_[faces, s["faces"] + base]
    src.replace(prim["indices"], all_faces.ravel().astype(np.uint16 if len(points) + len(s["points"]) < 65535 else np.uint32))
    if len(points) + len(s["points"]) >= 65535:
        doc["accessors"][prim["indices"]]["componentType"] = 5125
    # Three more joints: sail0 on the body, sail1 and sail2 above it. Bind matrices only shift, as in the shared file.
    nodes, skin = doc["nodes"], doc["skins"][0]
    body = next(i for i, n in enumerate(nodes) if n["name"] == "body")
    world = np.array(nodes[0]["translation"]) + np.array(nodes[body]["translation"])
    parent, made = body, []
    for k, p in enumerate(s["joints"]):
        nodes.append(dict(name=f"sail{k}", translation=(p - world).tolist()))
        nodes[parent].setdefault("children", []).append(len(nodes) - 1)
        made.append(len(nodes) - 1)
        parent, world = len(nodes) - 1, p
    skin["joints"] += made
    bind = src.read(skin["inverseBindMatrices"]).reshape(-1, 4, 4).copy()
    extra = np.tile(np.eye(4, dtype=np.float32), (3, 1, 1))
    extra[:, 3, :3] = -np.array(s["joints"])  # column major: the translation is the last column
    src.replace(skin["inverseBindMatrices"], np.r_[bind, extra].reshape(-1, 16).astype(np.float32))
    for anim in doc.get("animations", []):
        length = max(doc["accessors"][sm["input"]]["max"][0] for sm in anim["samplers"])
        t, qs = sway(length, anim["name"], s["axis"])
        times = src.add(t.astype(np.float32)[:, None], "SCALAR", 5126, box=True)
        for node, q in zip(made, qs):
            anim["samplers"].append(dict(input=times, output=src.add(q.astype(np.float32), "VEC4", 5126), interpolation="LINEAR"))
            anim["channels"].append(dict(sampler=len(anim["samplers"]) - 1, target=dict(node=node, path="rotation")))
    # The picture.
    # The picture, smaller than the shared one (texture memory of the floor is near its limit), with alpha for the sail.
    image = doc["images"][0]
    size = 128 if low else 512
    picture = Image.open(BytesIO(src.views[image["bufferView"]])).convert("RGB")
    pixels = np.asarray(picture.resize((size, size), Image.LANCZOS), float) / 255
    buf = BytesIO()
    Image.fromarray((recolour(pixels) * 255 + .5).astype(np.uint8), "RGBA").save(buf, "PNG", optimize=True)
    src.views[image["bufferView"]] = buf.getvalue()
    doc["bufferViews"][image["bufferView"]]["byteLength"] = len(src.views[image["bufferView"]])
    image["mimeType"] = "image/png"
    material = doc["materials"][0]
    material.update(alphaMode="MASK", alphaCutoff=.5)
    mesh_node = next(n for n in nodes if "mesh" in n)
    mesh_node["name"] = doc["meshes"][0]["name"] = "WinterCrabLow" if low else "WinterCrab"
    if "extras" in mesh_node:
        mesh_node["extras"]["winter"] = dict(name="霜帆澤蟹", base="monster_crab.glb", sail=["sail0", "sail1", "sail2"])
    doc["asset"]["generator"] = "build_floor_024_winter.py from " + doc["asset"].get("generator", "")
    path = OUT / ("winter_crab_low.glb" if low else "winter_crab.glb")
    size = src.write(path)
    after = len(all_faces)
    print(f"   picture {len(src.views[image['bufferView']])} bytes PNG; shell {s['wide']:.2f} m wide, sail foot {.8 * s['wide']:.2f} m")
    print(f"CRAB {path.name}: {before} before, now {after} triangles, {size} bytes, {len(skin['joints'])} joints, {len(doc.get('animations', []))} clips")
    assert after <= before and size <= (400_000 if low else 1_100_000)
    return after


# ---------- the homecoming mast and the storm lantern (Blender) ----------

if bpy is not None:
    sys.path.insert(0, str(HERE))
    import floor_024_lakeworks as lw  # noqa: E402
    from floor_024_lakeworks import Geo, cylinder, lathe, rope_path, trim_uv, unit  # noqa: E402

# Blender axes: Z up, the front (the winch side) at -Y, which is +Z in glTF as the town's houses. Origin: the middle of the
# foot of the stone base. Heights after the sheet homecoming-mast.png, about 8 mm a pixel.
BASE_TOP = .55
MAST_TOP = 6.55          # the mast proper: 6 m from the base
RINGS = ((3.00, 2.00, 16, .62, .72), (4.20, 1.35, 12, .55, .55), (5.20, .85, 10, .42, .40))  # height, radius, flags, flag width, drop
MOTIF_OF_RING = (2, 1, 0)  # oars low, fish tails in the middle, waves on top, as on the sheet
COLOURS = ("2F7D78", "E6DCC4", "C4432F")  # teal, cream, red
INK = ("F3EEE2", "2E3F6E", "F3EEE2")      # the motif on each: white, navy on cream, white
LANTERNS = 8
LANTERN_HIGH = .49       # from the foot of the lantern to the top of its ring
HANG = .55               # from the bottom ring down to the top of a lantern's ring
WINCH = np.array([0, -.31, 1.55])

# The mast atlas (u0, v0, u1, v1, v up): the lakeworks trim atlas squeezed into the bottom left (u 0-.5, v 0-.25),
# the fish and the plain blocks beside it, nine flag cells above. Trim UVs are squeezed the same way in finish().
TRIM_SQUEEZE = (.5, .25)
DETAIL = {f"flag{m}{c}": (c / 3, .25 + m * .25, (c + 1) / 3, .5 + m * .25) for m in range(3) for c in range(3)}
DETAIL.update(fish=(.5, 0, .75, .25), block=(.75, 0, .875, .125), plate=(.875, 0, 1, .125), dark=(.75, .125, .875, .25))


def register():
    for k, r in DETAIL.items():
        lw.TRIM[k] = (r[0] / TRIM_SQUEEZE[0], r[1] / TRIM_SQUEEZE[1], r[2] / TRIM_SQUEEZE[0], r[3] / TRIM_SQUEEZE[1])


def leaf(s, y, a, b, fat, power=.7):
    """A leaf from a to b in flag space: pointed at both ends, fattest a little past the middle."""
    a, b = np.array(a), np.array(b)
    d = b - a
    t = ((s - a[0]) * d[0] + (y - a[1]) * d[1]) / (d @ d)
    tc = np.clip(t, 0, 1)
    dist = np.hypot(s - a[0] - d[0] * tc, y - a[1] - d[1] * tc)
    return (t > 0) & (t < 1) & (dist < fat * np.sin(math.pi * tc ** power))


def paint_detail(size):
    c = np.zeros((size, size, 3))
    half = size // 2
    c[size - size // 4:, :half] = lw.paint_trim(half)[::2]
    yy, xx = np.mgrid[:size, :size]
    u, v = (xx + .5) / size, 1 - (yy + .5) / size
    grain = noise(size, size, (40, 40), 21)

    def region(name):
        u0, v0, u1, v1 = DETAIL[name]
        m = (u >= u0) & (u < u1) & (v >= v0) & (v < v1)
        return m, (u - u0) / (u1 - u0), (v - v0) / (v1 - v0)
    for m_ in range(3):
        for k in range(3):
            m, s, t = region(f"flag{m_}{k}")
            y = 1 - t  # 0 on the top edge, 1 at the point
            col = np.broadcast_to(rgb(COLOURS[k]), (size, size, 3)) * (1 + .05 * grain)[..., None]
            ink = rgb(INK[k])
            # The stitched hem along the three edges.
            side = (.5 * (1 - y) - np.abs(s - .5)) * 2
            hem = np.minimum(side, 1 - t + .0) if False else np.minimum(side * .9, y * 1.0 + .0)
            near_edge = np.minimum(side, y)
            stitch = (near_edge > .035) & (near_edge < .065) & (((s * 18 + y * 18).astype(int) % 2) == 0)
            col = np.where(stitch[..., None], col * .80 + ink * .2, col)
            if m_ == 0:  # waves
                band = np.zeros_like(s, bool)
                for y0 in (.16, .27, .38):
                    band |= np.abs(y - y0 - .032 * np.sin(TAU * 2.2 * s)) < .040
                shape = band & (side > .10)
            elif m_ == 1:  # a fish diving head first: two broad flukes up at the hem, a thin wrist, the body to the point
                wrist = (.5, .36)
                flukes = leaf(s, y, wrist, (.22, .06), .085) | leaf(s, y, wrist, (.78, .06), .085)
                f = np.clip((y - .34) / .48, 0, 1)
                f2 = np.clip((f - .5) / .5, 0, 1)
                half = np.where(f < .5, .028 + .074 * (f / .5) ** 1.5, .102 * np.sqrt(np.clip(1 - f2 ** 2, 0, 1)))
                body = (np.abs(s - .5) < half) & (y > .30) & (y < .82)
                fins = leaf(s, y, (.42, .62), (.29, .53), .035, 1) | leaf(s, y, (.58, .62), (.71, .53), .035, 1)
                shape = flukes | body | fins
            else:  # two oars crossed
                shape = np.zeros_like(s, bool)
                for k2 in (1, -1):
                    a = np.array([.5 - .22 * k2, .10])
                    b = np.array([.5 + .14 * k2, .58])
                    d = b - a
                    tt = np.clip(((s - a[0]) * d[0] + (y - a[1]) * d[1]) / (d @ d), 0, 1)
                    dist = np.hypot(s - a[0] - d[0] * tt, y - a[1] - d[1] * tt)
                    shape |= dist < .026
                    blade = b + d / np.linalg.norm(d) * -.02
                    ang = math.atan2(d[1], d[0])
                    ca, sa = math.cos(ang), math.sin(ang)
                    dx, dy = s - blade[0], y - blade[1]
                    shape |= ((dx * ca + dy * sa) / .085) ** 2 + ((-dx * sa + dy * ca) / .040) ** 2 < 1
                    grip = a - d / np.linalg.norm(d) * -.035
                    shape |= np.hypot(s - grip[0], y - grip[1]) < .026
            col = np.where(shape[..., None], ink * (1 + .03 * grain)[..., None], col)
            c[m] = col[m]
    m, s, t = region("fish")
    scale = np.abs(((s * 12 + (np.floor(t * 6) % 2) * .5) % 1) - .5) * 2
    arcs = np.abs(np.hypot(scale, (t * 6) % 1) - .95) < .05
    col = rgb("C79B42") * (1 + .18 * np.sin(t * math.pi * 2)[..., None]) * np.where(arcs[..., None], .86, 1.0)
    col = col * (1 - .15 * np.clip((s - .82) * 6, 0, 1))[..., None]
    side = np.minimum(np.minimum(t, 1 - t), np.abs(t - .5))  # 0 on either flank of the fish
    eye = ((s - .88) / .028) ** 2 + (side / .055) ** 2 < 1
    gill = (np.abs(s - .77 - .03 * np.cos(side / .14 * math.pi / 2)) < .007) & (side < .14)
    col = np.where((eye | gill)[..., None], rgb("4E3A1A"), col)
    c[m] = col[m]
    m, s, t = region("block")
    col = rgb("6A4A33") * (1 + .1 * grain)[..., None] * np.where((np.abs(t - .5) < .06)[..., None], .55, 1)
    c[m] = col[m]
    m, s, t = region("plate")
    c[m] = (rgb("3E3A36") * (1 + .12 * grain)[..., None])[m]
    m, s, t = region("dark")
    c[m] = (rgb("4B3526") * (1 + .1 * grain)[..., None])[m]
    return np.clip(c, 0, 1)


def stone_ring(g, r0, r1, z0, z1, count, phase, seed, steps=3):
    """A course of rounded stones round the foot, each a block of its own with a chamfered top edge."""
    rng = np.random.default_rng(seed)
    gap = .018
    for k in range(count):
        a0 = phase + TAU * k / count + gap / r1
        a1 = phase + TAU * (k + 1) / count - gap / r1
        top = z1 - rng.uniform(0, .04)
        ch = .045
        shade = rng.uniform(.60, .80)  # grey stones, darker than the town's paving
        ang = np.linspace(a0, a1, steps + 1)
        bulge = 1 + .03 * np.sin(np.linspace(0, math.pi, steps + 1))
        rows = [(r1 * bulge, z0), (r1 * bulge, top - ch), ((r1 - ch) * bulge, top), (np.full(steps + 1, r0), top)]
        pts = [[np.array([r * math.cos(a), r * math.sin(a), z]) for r, a in zip(rr, ang)] for rr, z in rows]
        for i in range(len(rows) - 1):
            for j in range(steps):
                q = [pts[i][j], pts[i][j + 1], pts[i + 1][j + 1], pts[i + 1][j]]
                uv = [(a * r1 * .9 + k * .37, (q_[2] + i * .12) * .9) for q_, a in zip(q, (ang[j], ang[j + 1], ang[j + 1], ang[j]))]
                g.face(q[::-1] if False else q, uv, "Stone", [shade * (1.0 if i < 2 else 1.08)] * 4)
        for j, flip in ((0, True), (steps, False)):
            ring = [pts[i][j] for i in range(len(rows))] + [np.array([r0 * math.cos(ang[j]), r0 * math.sin(ang[j]), z0])]
            uv = [(p_[0] * .8 + p_[1] * .8, p_[2] * .9) for p_ in ring]
            g.face(ring if flip else ring[::-1], uv, "Stone", [shade * .85] * len(ring))


def ring_tube(g, z, r, segs, sides, thick=.040):
    """A wooden hoop: a tube round the mast."""
    for i in range(segs):
        a0, a1 = TAU * i / segs, TAU * (i + 1) / segs
        for j in range(sides):
            b0, b1 = TAU * j / sides, TAU * (j + 1) / sides
            q = []
            for a, b in ((a0, b0), (a1, b0), (a1, b1), (a0, b1)):
                rr = r + thick * math.cos(b)
                q.append(np.array([rr * math.cos(a), rr * math.sin(a), z + thick * 1.2 * math.sin(b)]))
            band = .53
            uv = [(a0 * r / 2, band + .17 * j / sides), (a1 * r / 2, band + .17 * j / sides), (a1 * r / 2, band + .17 * (j + 1) / sides), (a0 * r / 2, band + .17 * (j + 1) / sides)]
            g.face(q, uv, "Wood", [.66 + .08 * math.sin(b)] * 4, smooth=True)


def flag_template(low):
    """One pennant, the same for all: top edge along x from -.5 to .5, the point at z -1; it bows out (-y) a little.
    Rows: (s, t) of each corner in the flag's cell."""
    if low:
        pts = [(-.5, 0, 0), (.5, 0, 0), (0, -.02, -1)]
        st = [(0, 1), (1, 1), (.5, 0)]
        tris = [(0, 1, 2)]
    else:
        pts = [(-.5, 0, 0), (0, -.02, 0), (.5, 0, 0), (-.25, -.05, -.5), (.25, -.05, -.5), (0, -.03, -1)]
        st = [(0, 1), (.5, 1), (1, 1), (.25, .5), (.75, .5), (.5, 0)]
        tris = [(0, 1, 3), (1, 4, 3), (1, 2, 4), (3, 4, 5)]
    return np.array(pts, float), st, tris


def flags(low):
    g = Geo()
    pts, st, tris = flag_template(low)
    for r_i, (z, r, count, wide, drop) in enumerate(RINGS):
        motif = MOTIF_OF_RING[r_i]
        for k in range(count):
            a = TAU * (k + .5) / count
            out, along = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
            centre = out * (r + .005) + np.array([0, 0, z - .035])
            cell = f"flag{motif}{k % 3}"
            corners = [centre + along * p[0] * wide - out * p[1] * wide + np.array([0, 0, p[2] * drop]) + out * (-p[2] * .06) for p in pts]
            for tri in tris:
                g.face([corners[i] for i in tri], [trim_uv(cell, *st[i]) for i in tri], "Trim")
    return g


def pulley(g, at, axis, size=.06, sides=6):
    lathe(g, at - unit(axis) * size, [(0, 0), (size * .55, size * .25), (size * .65, size), (size * .55, size * 1.75), (0, size * 2)], sides, "Trim", "block", axis=axis)


def fish(g, low):
    """The brass weather fish, head to +X, as seen on the sheet from the front."""
    rings, sides = (5, 6) if low else (10, 8)
    x0, x1, zc = -.32, .36, 7.17
    prof = lambda s: .105 * math.sin(math.pi * (.08 + .86 * s)) ** .7  # noqa: E731
    ss = np.linspace(0, 1, rings)
    for i in range(rings - 1):
        for j in range(sides):
            q, uv = [], []
            for si, sj in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                b = TAU * sj / sides
                r = prof(ss[si])
                q.append(np.array([x0 + (x1 - x0) * ss[si], .48 * r * math.cos(b), zc + r * math.sin(b)]))
                uv.append(trim_uv("fish", ss[si], sj / sides))
            g.face(q, uv, "Trim", smooth=True)
    for cap, s_ in ((x0, 0), (x1, 1)):
        pass
    # Tail, two fins on the back and belly.
    tail = [np.array([x0 + .02, 0, zc]), np.array([x0 - .17, 0, zc + .13]), np.array([x0 - .11, 0, zc]), np.array([x0 - .17, 0, zc - .12])]
    g.face(tail, [trim_uv("brass", 0, .5), trim_uv("brass", 1, 1), trim_uv("brass", .7, .5), trim_uv("brass", 1, 0)], "Trim")
    g.face([np.array([-.05, 0, zc + .085]), np.array([.12, 0, zc + .095]), np.array([-.02, 0, zc + .17])], [trim_uv("brass", 0, 0), trim_uv("brass", 1, 0), trim_uv("brass", .3, 1)], "Trim")
    g.face([np.array([-.10, 0, zc - .08]), np.array([.02, 0, zc - .09]), np.array([-.10, 0, zc - .14])], [trim_uv("brass", 0, 0), trim_uv("brass", 1, 0), trim_uv("brass", .3, 1)], "Trim")


def vane(g, low):
    cylinder(g, (0, 0, MAST_TOP + .05), (0, 0, 7.06), .018, .014, 6, "Trim", region="brass")
    lathe(g, (0, 0, MAST_TOP + .02), [(0, 0), (.045, .02), (.05, .06), (.03, .09), (0, .10)], 8 if not low else 6, "Trim", "brass")
    z = 6.82
    cylinder(g, (-.46, 0, z), (.46, 0, z), .010, .010, 4, "Trim", region="brass", caps=(False, False))
    g.face([np.array([.44, 0, z - .055]), np.array([.60, 0, z]), np.array([.44, 0, z + .055])], [trim_uv("brass", 0, 0), trim_uv("brass", 1, .5), trim_uv("brass", 0, 1)], "Trim")
    for k in (1, -1):
        g.face([np.array([-.46, 0, z]), np.array([-.34, 0, z]), np.array([-.40, 0, z + .07 * k]), np.array([-.52, 0, z + .07 * k])],
               [trim_uv("brass", 0, 0), trim_uv("brass", 1, 0), trim_uv("brass", 1, 1), trim_uv("brass", 0, 1)], "Trim")
    fish(g, low)


def winch(g, low):
    w = WINCH
    sides = 6 if low else 10
    for x in (-.17, .17):
        g.face([w + (x, -.06, -.17), w + (x, .14, -.17), w + (x, .14, .17), w + (x, -.06, .17)], [trim_uv("iron", 0, 0), trim_uv("iron", 1, 0), trim_uv("iron", 1, 1), trim_uv("iron", 0, 1)], "Trim")
        g.face([w + (x, -.06, .17), w + (x, .14, .17), w + (x, .14, -.17), w + (x, -.06, -.17)], [trim_uv("iron", 0, 1), trim_uv("iron", 1, 1), trim_uv("iron", 1, 0), trim_uv("iron", 0, 0)], "Trim")
    # The drum with rope on it, the iron straps round the mast, the brass gear and the crank.
    cylinder(g, w + (-.16, 0, 0), w + (.16, 0, 0), .095, .095, sides, "Trim", region="rope_tan", caps=(True, True), u_turns=1.0, cap_region="dark")
    for z in (-.12, .12):
        ring = [np.array([.24 * math.cos(a), .24 * math.sin(a), w[2] + z]) for a in np.linspace(-math.pi * .9, -math.pi * .1, 5)]
        rope_path(g, ring, .014, 4, "iron", turns_per_m=1)
    gear = w + (.21, 0, 0)
    teeth = 8 if low else 16
    lathe(g, gear - (.02, 0, 0), [(0, 0), (.15, 0), (.15, .03), (0, .03)], teeth, "Trim", "brass", axis=(1, 0, 0))
    if not low:
        for k in range(teeth):
            a = TAU * k / teeth
            c = gear + np.array([0, .17 * math.cos(a), .17 * math.sin(a)])
            t_ = np.array([0, -math.sin(a), math.cos(a)]) * .018
            o = np.array([0, math.cos(a), math.sin(a)]) * .025
            for dx in (-.02, .01):
                g.face([c - t_ - o + (dx, 0, 0), c + t_ - o + (dx, 0, 0), c + t_ + o + (dx, 0, 0), c - t_ + o + (dx, 0, 0)], [trim_uv("brass", 0, 0), trim_uv("brass", 1, 0), trim_uv("brass", 1, 1), trim_uv("brass", 0, 1)], "Trim")
    crank = gear + (.05, 0, 0)
    cylinder(g, crank - (.04, 0, 0), crank + (.05, 0, 0), .016, .016, 6, "Trim", region="iron")
    arm_end = crank + (.05, -.02, -.20)
    cylinder(g, crank + (.05, 0, 0), arm_end, .014, .014, 6, "Trim", region="iron")
    cylinder(g, arm_end, arm_end + (.15, 0, 0), .022, .022, 6, "Wood", caps=(False, True))
    # The hauling rope from the drum up the mast to the top.
    rope_path(g, [w + (0, -.02, .09), np.array([0, -.16, 3.0]), np.array([0, -.15, MAST_TOP - .3])], .012, 4, "rope_tan")


def mast_frame(low):
    g = Geo()
    if low:
        lathe(g, (0, 0, 0), [(1.05, 0), (1.05, .30), (.85, .32), (.85, .55), (0, .55)], 12, "Trim", "dark")
        g.faces = [(pts, uvs, "Stone", sh, sm) for pts, uvs, m, sh, sm in g.faces]
        g.faces = [(pts, [(p[0] + p[1] + .3 * p[2], p[2] + .5 * math.atan2(p[1], p[0])) for p in pts], m, sh, sm) for pts, uvs, m, sh, sm in g.faces]
    else:
        stone_ring(g, .55, 1.05, 0, .30, 14, 0, 31)
        stone_ring(g, .30, .85, .30, BASE_TOP, 11, .2, 32)
    sides = 8 if low else 14
    cylinder(g, (0, 0, BASE_TOP), (0, 0, 3.4), .17, .15, sides, "Wood", caps=(False, False), shade=(.62, .66))
    cylinder(g, (0, 0, 3.4), (0, 0, MAST_TOP), .15, .12, sides, "Wood", caps=(False, True), shade=(.66, .70))
    # Iron at the foot, bands up the mast, the collar the ropes hang from.
    cylinder(g, (0, 0, BASE_TOP - .02), (0, 0, BASE_TOP + .45), .215, .195, sides, "Trim", region="plate")
    if not low:
        for k in range(4):
            a = TAU * k / 4 + math.pi / 4
            d = np.array([math.cos(a), math.sin(a), 0])
            rope_path(g, [d * .20 + (0, 0, BASE_TOP + .30), d * .40 + (0, 0, BASE_TOP + .01)], .022, 4, "plate", turns_per_m=1)
    for z, r in ((2.35, .163), (3.4, .153), (4.55, .143), (5.6, .133)) if not low else ((3.4, .153),):
        cylinder(g, (0, 0, z - .04), (0, 0, z + .04), r + .012, r + .012, sides, "Trim", region="plate")
    cylinder(g, (0, 0, MAST_TOP - .33), (0, 0, MAST_TOP - .18), .15, .15, sides, "Trim", region="plate", caps=(True, True))
    for z, r, *_ in RINGS:
        ring_tube(g, z, r, (20 if low else max(28, int(r * 24))), 4 if low else 6)
    # Ropes from the collar through the hoops, with pulley blocks between.
    ropes = 8
    for k in range(ropes):
        a = TAU * k / ropes
        d = np.array([math.cos(a), math.sin(a), 0])
        path = [d * .15 + (0, 0, MAST_TOP - .26)] + [d * (r + .02) + (0, 0, z + .03) for z, r, *_ in RINGS[::-1]]
        rope_path(g, path, .011, 3 if low else 4, "rope_tan")
        if not low:
            for p0, p1 in zip(path, path[1:3]):
                pulley(g, (p0 + p1) / 2, p1 - p0)
    # Lantern hooks and their short ropes.
    for k in range(LANTERNS):
        a = TAU * k / LANTERNS
        d = np.array([math.cos(a), math.sin(a), 0])
        z, r = RINGS[0][0], RINGS[0][1]
        rope_path(g, [d * r + (0, 0, z - .03), d * r + (0, 0, z - HANG)], .008, 3, "rope_tan")
    winch(g, low)
    vane(g, low)
    return g


def lantern_spots():
    """Where each lantern's foot goes, in glTF axes (x, y up, z = -Blender y)."""
    z, r = RINGS[0][0], RINGS[0][1]
    out = []
    for k in range(LANTERNS):
        a = TAU * k / LANTERNS
        x, y = r * math.cos(a), r * math.sin(a)
        out.append([round(x, 4), round(z - HANG - LANTERN_HIGH, 4), round(-y, 4)])
    return out


def finish(g):
    """Trim faces go into the squeezed trim corner of the Detail atlas."""
    su, sv = TRIM_SQUEEZE
    g.faces = [(pts, [(u * su, v * sv) for u, v in uvs] if mat == "Trim" else uvs, "Detail" if mat == "Trim" else mat, sh, sm) for pts, uvs, mat, sh, sm in g.faces]
    return g


MAST_NOTE = ("Origin: middle of the foot of the stone base. The winch faces +Z glTF (-Y Blender), the weather fish points +X. "
             "Mast_Flags holds every pennant in one mesh, one shape for all, the motifs from the atlas: oars low, fish tails, waves on top. "
             "Lanterns are not in this file: put winter_lantern.glb with its foot at each point of `lanterns` (glTF axes, metres).")


def mast(low):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    register()
    # Small pictures: the floor's texture memory is near its limit. Wood and stone are mostly shaded by the vertex colours.
    lw.material("Wood", lw.image("wood", lw.paint_wood(32 if low else 128)), rough=.8)
    lw.material("Stone", lw.image("stone", lw.paint_stone(32 if low else 64)[0]), rough=.92)
    lw.material("Detail", lw.image("mast_detail", paint_detail(128 if low else 256)), rough=.6, two_sided=True)
    tag = "_Low" if low else ""
    root = bpy.data.objects.new("WinterMast" + tag, None)
    bpy.context.scene.collection.objects.link(root)
    made = {}
    for name, g in (("Mast_Frame" + tag, finish(mast_frame(low))), ("Mast_Flags" + tag, finish(flags(low)))):
        mats = [m for m in ("Wood", "Stone", "Detail") if any(f[2] == m for f in g.faces)]
        obj = g.mesh(name, mats)
        obj.parent = root
        made[name] = g.triangles()
    root["winter_mast"] = {"note": MAST_NOTE, "name": "歸帆樹", "height": 7.3, "mast": [BASE_TOP, MAST_TOP], "base_radius": 1.05,
                           "rings": [[z, r] for z, r, *_ in RINGS], "lanterns": lantern_spots(), "lantern": "winter_lantern.glb", "lod": "far" if low else "near"}
    path = OUT / ("winter_mast_low.glb" if low else "winter_mast.glb")
    lw.export(path)
    lw.report(path)
    total = sum(made.values())
    print("MAST", path.name, made, "all", total)
    assert total <= (2500 if low else 9000), total
    return total


def lantern():
    """The storm lantern: fuel can, glass between two cage rings and four bars, a wide hat, chimney, carrying ring.
    One mesh, brass from the trim atlas and a glowing glass; origin at its foot, for instancing."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    lw.material("LanternBrass", lw.image("lantern_trim", lw.paint_trim(32)), rough=.45, metal=.55)
    glow = lw.material("LanternGlow", lw.image("lantern_glow", np.ones((4, 4, 3)) * rgb("FFC874")), rough=.2)
    shader = glow.node_tree.nodes["Principled BSDF"]
    shader.inputs["Emission Color"].default_value = (*rgb("FFB45A"), 1)
    shader.inputs["Emission Strength"].default_value = 1.0
    g = Geo()
    n = 8
    lathe(g, (0, 0, 0), [(0, 0), (.080, 0), (.086, .012), (.086, .082), (.078, .096), (.058, .102)], n, "Trim", "bronze")
    lathe(g, (0, 0, 0), [(.056, .100), (.072, .140), (.078, .185), (.072, .230), (.054, .268)], n, "Glow", "brass")
    for z, r in ((.140, .078), (.230, .078)):
        rope_path(g, [np.array([r * math.cos(a), r * math.sin(a), z]) for a in np.linspace(0, TAU, 9)], .0055, 3, "brass", turns_per_m=1)
    for k in range(4):
        a = TAU * k / 4 + math.pi / 4
        d = np.array([math.cos(a), math.sin(a), 0])
        rope_path(g, [d * .060 + (0, 0, .100), d * .084 + (0, 0, .160), d * .083 + (0, 0, .215), d * .058 + (0, 0, .272)], .0045, 3, "brass", turns_per_m=1)
    lathe(g, (0, 0, 0), [(.052, .262), (.150, .286), (.152, .293), (.100, .306), (.060, .318)], 12, "Trim", "bronze")
    lathe(g, (0, 0, 0), [(.058, .316), (.058, .360), (.046, .378), (.020, .392), (0, .396)], n, "Trim", "bronze")
    ring = [np.array([.044 * math.sin(a), 0, .44 + .044 * math.cos(a)]) for a in np.linspace(0, TAU, 11)]
    rope_path(g, ring, .0065, 3, "brass", turns_per_m=1)
    cylinder(g, (0, 0, .392), (0, 0, .402), .012, .012, 6, "Trim", region="brass")
    cylinder(g, (.050, -.035, .098), (.050, -.035, .116), .016, .016, 8, "Trim", region="brass")
    g.faces = [(pts, [(u, v) for u, v in uvs], "LanternBrass" if mat == "Trim" else "LanternGlow", sh, sm) for pts, uvs, mat, sh, sm in g.faces]
    root = g.mesh("WinterLantern", ["LanternBrass", "LanternGlow"])
    root["winter_lantern"] = {"name": "防風船燈", "note": "Origin at the foot. Instance freely; the glass glows (emissive).",
                              "hang": [0, LANTERN_HIGH, 0], "light": [0, .185, 0], "height": LANTERN_HIGH}
    path = OUT / "winter_lantern.glb"
    lw.export(path)
    lw.report(path)
    print("LANTERN", g.triangles())
    assert g.triangles() <= 560
    return g.triangles()


if __name__ == "__main__":
    if bpy is None:
        for low in (False, True):
            crab(low)
    else:
        which = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["mast", "mast_low", "lantern"]
        for w in which:
            lantern() if w == "lantern" else mast(w == "mast_low")
