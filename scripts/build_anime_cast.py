"""Run with blender -b --factory-startup --python-exit-code 1 -P scripts/build_anime_cast.py -- marla

Original anime townspeople: VRoid sample heads (scripts/anime_head.py) on the kit bodies, in clothes of clean flat colours.
"""
import math
import os
from pathlib import Path
import sys

import bpy
from mathutils import Vector
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from anime_head import Head  # noqa: E402
import build_anime_npcs as smithy  # noqa: E402
from build_anime_npcs import blouse, boot_trim, finer, gloves, grid_faces, tools  # noqa: E402
from build_floor_024_folk import bare_legs, make  # noqa: E402
from floor_024_folk_kit import BONES, ease, unit  # noqa: E402
from floor_024_folk_kit import spline  # noqa: E402
from floor_024_folk_people import LOOSE, fingers  # noqa: E402
from floor_024_folk_trades import belt, box, long_sleeves, tube  # noqa: E402
from floor_024_folk_wear import apron, boots, cloth, levels, shadow_hex, shawl, shirt, skirt, sleeve, solid, trousers  # noqa: E402
from floor_024_kit import rgb  # noqa: E402

root = Path(__file__).resolve().parents[1]
SAMPLES = Path(os.environ.get("VROID_SAMPLES", root / "scripts/data/vroid"))
OUT = root / "docs/shared/models/npcs"
GOLD = "E3AE4A"


def flat(color, folds=None, marks=None, under=.55, depth=.70):
    return cloth(color, folds, marks, under=under, grain=.0, depth=depth)


def without_face(f, skin, shade):
    """Leaves only the neck and the arms of the painted skin; the head comes from a sample."""
    keep = [f.parts[1], *(p for p in f.parts[3:4])]
    f.parts[:] = keep
    used = sorted({p["rect"] for p in keep})
    f.rects[:] = [f.rects[i] for i in used]
    for p in keep:
        p["rect"] = used.index(p["rect"])
    v, tone, dark = levels(f.body), rgb(skin), rgb(skin) * shade
    f.rects[keep[0]["rect"]].update(ao=.0, paint=lambda s: tone + (dark - tone) * (ease(v["neck"] - .012, v["neck"] - .002, s.q[:, 2] + .25 * np.minimum(0, s.q[:, 1] + .02) + .10 * np.abs(s.q[:, 0])) * ease(.03, .0, s.q[:, 1]))[:, None])


def trunk(f):
    """The body below the clothes without its arms, which hang beside the hips."""
    b = f.body
    arms = b.w[:, [BONES.index(n + t) for n in ("UpperArm", "LowerArm", "Hand") for t in (".L", ".R")]].sum(1)
    return b.p, b.faces[(b.labels == "body") & (arms[b.faces].max(1) < .3)]


def studs(f, over, spots, color, size=.0078):
    """Small domed buttons on the front of finished cloth. spots: (x, z)."""
    tree, rect, a = solid(*over), f.rect(20, 20, flat(color)), np.linspace(0, 2 * np.pi, 16, endpoint=False)
    for x, z in spots:
        at, n, _, _ = tree.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))
        out = unit(np.array(n) * [1, 1, .5])
        out = out if out[1] < 0 else -out
        side = unit(np.cross([0, 0, 1.0], out))
        up = np.cross(out, side)
        rows = [np.array(at) + out * h + size * k * (np.cos(a)[:, None] * side + np.sin(a)[:, None] * up) for k, h in ((1, -.003), (1.05, .0014), (.86, .0032), (.45, .0044), (.03, .0047))]
        f.grid(np.array(rows), rect, f.body.weights_near(np.concatenate(rows), only=["Chest", "Spine", "Hips"]), closed=True)


def calm(w, legs, shins):
    """Weights of a skirt whose sides swing less apart. legs, shins: the share of the old movement that stays."""
    w = w.copy()
    up, low = ([BONES.index(n + t) for t in (".L", ".R")] for n in ("UpperLeg", "LowerLeg"))
    w[:, up] += w[:, low] * (1 - shins)
    w[:, low] *= shins
    for pair in (up, low):
        w[:, pair] = w[:, pair] * legs + w[:, pair].mean(1, keepdims=True) * (1 - legs)
    return w


def shorter(part, keep):
    """Drops the faces of a part that lie where keep(q) is false."""
    faces = part["faces"]
    stay = keep(part["q"])[faces].all(1)
    part["uv"] = part["uv"].reshape(len(faces), -1, 2)[stay].reshape(-1, 2)
    part["faces"] = faces[stay]


def locks_to_hair(f, head, first, span=(.02, .23)):
    """Takes the strands that were added since `first` over to the hair, for its picture, colour and light."""
    hair = next(o for o in head.objects if o["name"] == "Hair")
    for part in f.parts[first:]:
        faces, k = part["faces"], part["faces"].shape[1]
        corner, uv = faces.ravel(), part["uv"].reshape(-1, 2)
        _, keep, back = np.unique(np.c_[corner, uv.round(5)], axis=0, return_index=True, return_inverse=True)
        corner, uv, back = corner[keep], uv[keep], len(hair["p"]) + back.reshape(-1, k)
        tri = np.concatenate([back[:, [0, i, i + 1]] for i in range(1, k - 1)])
        hair["p"], hair["n"] = np.r_[hair["p"], part["p"][corner]], np.r_[hair["n"], part["n"][corner]]
        hair["w"], hair["faces"] = np.r_[hair["w"], part["w"][corner]], np.r_[hair["faces"], tri]
        hair["uv"] = np.r_[hair["uv"], np.c_[span[0] + (span[1] - span[0]) * uv[:, 0], .02 + .96 * uv[:, 1]]]
    del f.parts[first:]


def bow(f, over, color, trim, z, size=1.0):
    """A ribbon tied at the collar: two full loops, two short ends and a brooch."""
    tree, rect = solid(*over), f.rect(70, 40, flat(color, lambda s: .9 * ease(.45, .15, s.u) * ease(.3, .9, np.sin(s.v * 2 * np.pi * 3))))
    hit = tree.ray_cast(Vector((0, -1, z)), Vector((0, 1, 0)))[0]
    c, a = np.array(hit) + [0, -.012, 0], np.linspace(0, 2 * np.pi, 16, endpoint=False)
    for s in (1, -1):
        rows = []
        for t in np.linspace(0, 1, 9):
            tall, deep = np.interp(t, [0, .3, .75, 1], [.006, .015, .021, .013]), np.interp(t, [0, .5, .85, 1], [.004, .010, .008, .001])
            mid = c + np.array([s * (.004 + .043 * t), .004 * t * t, .006 * np.sin(t * 2.4) - .002]) * size
            rows.append(mid + np.c_[np.zeros(16), -deep * np.cos(a), tall * np.sin(a)] * size)
        f.grid(np.array(rows), rect, "Chest", closed=True, caps=True, flip=s > 0)
        rows = [c + np.array([s * (.003 + .020 * t), -.006 - .008 * t, -.004 - .050 * t + .006 * t * t]) * size + np.c_[(.006 + .008 * t) * np.sin(a), -.003 * np.cos(a), np.sin(a) * 0 - s * 0.0] * size for t in np.linspace(0, 1, 6)]
        f.grid(np.array(rows), rect, "Chest", closed=True, caps=True, flip=True)
    ball = [c + np.array([0, -.004, 0]) * size + np.c_[r * np.sin(a), np.full(16, -y), r * np.cos(a)] * size for r, y in ((.0095, -.006), (.0105, .002), (.0085, .007), (.004, .0095), (.0005, .010))]
    f.grid(np.array(ball), f.rect(20, 20, flat(trim)), "Chest", closed=True, flip=True)


def cuff(f, side, start, end, profile, rect, cols=32):
    """A closed band round an arm. profile: (0 to 1 along it, metres off the skin)."""
    _, centre, d, flesh = f.body.limb([side + j for j in ("Shoulder", "UpperArm", "LowerArm", "Hand")], start, end, 7)
    a, rows, middles = np.linspace(0, 2 * np.pi, cols, endpoint=False), [], []
    for t, out in profile:
        c, q, r = (np.array([np.interp(t * 6, range(7), m[:, k]) for k in range(m.shape[1])]) for m in (centre, d, flesh[:, None]))
        q = unit(q)
        u = unit(np.array([1.0, 0, 0]) - q * q[0])
        rows.append(c + (r[0] + out) * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * np.cross(q, u)))
        middles.append(c)
    tag = ".L" if side == "left" else ".R"
    w = f.body.weights_near(np.array(middles), count=12, only=[b + tag for b in ("UpperArm", "LowerArm", "Hand")])
    f.grid(np.array(rows), rect, np.repeat(w, cols, 0), closed=True)


def puffs(f, color, over):
    """Short balloon sleeves, gathered at the shoulder and into a turned band above the elbow."""
    folds = lambda s: .9 * np.maximum(ease(.35, .75, np.sin(s.u * 2 * np.pi * 7 + 2 * np.sin(s.v * 5))) * ease(.68, .95, s.v), ease(.5, .85, np.sin(s.u * 2 * np.pi * 9)) * ease(.26, .06, s.v))  # noqa: E731
    rect, band = f.rect(150, 120, flat(color, folds, depth=.80)), f.rect(110, 24, flat(color, lambda s: .8 * ease(.10, .03, s.v), depth=.80))
    first = len(f.parts)
    for side in ("left", "right"):
        sleeve(f, side, 1.86, ([0, .14, .38, .66, .88, 1], [.010, .024, .036, .040, .028, .009]), rect, over, start=.50, rows=22, cols=36, weave=.0035)
        # At the seam some cloth folds back on itself, and the outline would draw its wrong side as a dark patch.
        part = f.parts[-1]
        q = part["p"][part["faces"]]
        ring = np.repeat(part["p"].reshape(22, 36, 3).mean(1), 36, 0)[part["faces"]].mean(1)
        out = np.einsum("ni,ni->n", np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]) + np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 0]), q.mean(1) - ring) > 0
        out |= np.arange(len(out)) >= 8 * 36
        part["uv"], part["faces"] = part["uv"].reshape(-1, 4, 2)[out].reshape(-1, 2), part["faces"][out]
        cuff(f, side, 1.78, 2.02, ((.10, .006), (.12, .017), (.30, .020), (.72, .019), (.88, .016), (.90, .004)), band)
    return f.parts[first:]


def corset(f, color, trim):
    """A fitted sleeveless top with broad straps, piped in gold and buttoned in front."""
    b, v = f.body, levels(f.body)
    end = v["waist"] - .070

    def armhole(q):
        return np.interp(q[:, 2], [v["shoulder"] - .12, v["shoulder"] - .085, v["shoulder"] - .04, v["shoulder"] + .03], [.30, v["arm"] + .026, v["arm"] - .012, v["arm"] - .014]) - np.abs(q[:, 0])

    def top(q):
        x = np.abs(q[:, 0])
        strap = np.minimum(x - .050, .084 - x)
        front = v["neck"] - .150 + .030 * np.exp(-((x - .066) / .030) ** 2) - q[:, 2]
        back = v["neck"] - .040 - q[:, 2]
        return np.maximum(np.where(q[:, 1] < .008, front, back), strap)

    def marks(s):
        x, z, front = np.abs(s.q[:, 0]), s.q[:, 2], s.q[:, 1] < .0
        edge = np.where(front & (z < v["neck"] - .118), top(s.q), 1)
        seam = np.interp(z, [end, v["waist"], v["waist"] + .10, v["neck"] - .13], [.050, .044, .060, .066])
        piping = ease(.0021, .0013, np.abs(edge - .0058)) + front * ease(.0019, .0011, np.abs(x - seam)) * ease(v["neck"] - .118, v["neck"] - .124, z)
        return [(shadow_hex(color, .55), front * ease(.0012, .0006, np.abs(s.q[:, 0] - .012))), (trim, np.clip(piping, 0, 1))]
    folds = lambda s: .9 * ease(.35, .75, np.exp(-((s.q[:, 2] - v["waist"] - .085) / .016) ** 2) * (s.q[:, 1] < 0) * np.exp(-((np.abs(s.q[:, 0]) - .055) / .038) ** 2))  # noqa: E731
    p, _, faces, _ = f.shell(("body",), [armhole, top, lambda q: q[:, 2] - end], .0135, f.rect(300, 260, flat(color, folds, marks)), smooth=7, rim=.007)
    finer(next(x for x in reversed(f.parts) if x["p"].shape == p.shape and np.allclose(x["p"], p)))
    return p, faces


def buckles(f, over, color):
    tree, steel, v = solid(over), f.rect(20, 20, flat(color)), levels(f.body)
    for s in (1, -1):
        at = f.body.follow([[s * .067, -.1, v["neck"] - .112]])[0][0]
        hit = tree.ray_cast(Vector((at[0], -1, at[2])), Vector((0, 1, 0)))[0]
        c = np.array(hit) + [0, -.002, 0]
        for o, half in (((0, 0, .013), (.0165, .003, .0028)), ((0, 0, -.013), (.0165, .003, .0028)), ((.0140, 0, 0), (.0028, .003, .013)), ((-.0140, 0, 0), (.0028, .003, .013))):
            box(f, c + o, half, steel, "Chest")


def folded_collar(f, color):
    first, parts = len(f.rects), len(f.parts)
    smithy.collar(f, color)
    f.rects[first].update(paint=flat(color, under=.0), ao=.0)
    return f.parts[parts:]


def hairpin(f, head, color, side=38, up=30):
    """Two crossed bars that lie on the hair."""
    b = f.body
    a, e = np.radians(side), np.radians(up)
    d = np.array([np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e)])
    hit, n, _, _ = head.tree.ray_cast(Vector(b.heart + d * .4), Vector(-d))
    c, out = np.array(hit) + d * .003, unit(d)
    along = unit(np.cross(out, [0, 0, 1.0]))
    up_ = np.cross(along, out)
    gold = f.rect(20, 20, flat(color))
    turned = b.matrix[b.names.index("head")]
    for angle, far, at in ((18, .021, (0, 0)), (62, .011, (.010, .008)), (-40, .010, (.014, .010))):
        r = np.radians(angle)
        x = along * np.cos(r) + up_ * np.sin(r)
        axes = np.array([x, out, np.cross(x, out)])
        box(f, b.on_head((c + along * at[0] + up_ * at[1])[None])[0], (far, .0022, .0026), gold, "Head", axes=np.array([unit(turned @ e_) for e_ in axes]))


# ---------- Marla, the smith ----------

def fluffy(q, dice, b):
    """Longer sides and back whose ends flick outwards, each lock in its own way."""
    q = q.copy()
    eye = b.mark["eye"][2]
    low = np.clip((eye + .020 - q[:, 2]) / .115, 0, 1.3)
    behind = ease(-.075, -.035, q[:, 1])
    k = low * behind
    away = unit((q - b.heart) * [1, 1, 0])
    q[:, 2] -= k ** 1.15 * (.026 + .012 * dice[0])
    q += away * (k ** 1.0 * .020 + k ** 3 * (.014 + .016 * dice[1]))[:, None]
    q += np.cross(away, [0, 0, 1.0]) * (k ** 2 * .012 * dice[2])[:, None]
    # More air on top.
    up = np.clip((q[:, 2] - eye - .03) / .09, 0, 1)
    return q + unit(q - b.heart) * (.005 * up)[:, None]


def back_locks(f, head, seed=5):
    """Loose locks over the plain back of the hair. Each follows the head and flicks out at its end."""
    b, dice, first = f.body, np.random.default_rng(seed), len(f.parts)
    eye = b.mark["eye"][2]
    for i, turn_ in enumerate(np.linspace(-82, 82, 12)):
        a = np.radians(turn_ + dice.uniform(-4, 4))
        flat_, wide = np.array([np.sin(a), np.cos(a), 0]), dice.uniform(.013, .021)
        path, lean = [], dice.uniform(-.010, .010)
        for j, up in enumerate((dice.uniform(56, 74), 30, 7, -12)):
            d = flat_ * np.cos(np.radians(up)) + [0, 0, np.sin(np.radians(up))]
            hit = head.tree.ray_cast(Vector(b.heart + d * .4), Vector(-d), .4)[0]
            path.append(np.array(hit) + d * (.0015 + .0025 * (i % 2) if j else -.012))
        side, low = np.cross(flat_, [0, 0, 1.0]), eye - dice.uniform(.088, .112)
        end = path[-1] * [1, 1, 0]
        path += [end + flat_ * .004 + side * lean * .5 + [0, 0, (path[-1][2] + low) / 2], end + flat_ * dice.uniform(.020, .034) + side * lean * 1.6 + [0, 0, low]]
        smithy.strand(f, path, wide, wide * .42, 0, (i % 4 / 4, (i % 4 + 1) / 4, 0, 1), rows=18, root=.10, full=.50)
    locks_to_hair(f, head, first)


def dress_marla(f, look):
    v, b = levels(f.body), f.body
    without_face(f, look["skin"], np.array([.90, .70, .72]))
    head = MARLA["head"] = Head(f, SAMPLES / "Base_Female.vrm", SAMPLES / "AvatarSample_F.vrm", STYLE_MARLA)
    hairpin(f, head, GOLD)
    back_locks(f, head)
    cream, red, dark = "F4EADB", "9A2A3C", "4B3A38"
    shirt(f, cream, look["bare"]["neck"], collar=False, room=.007)
    body = blouse(f, cream, None)
    f.rects[-1]["paint"] = flat(cream, under=.2, depth=.80)
    finer(next(x for x in f.parts if x["p"] is body[0]))
    shorter(next(x for x in f.parts if len(x["p"]) > len(body[0]) and x["rect"] == f.parts[-1]["rect"]), lambda q: q[:, 2] > v["waist"] - .045)
    top = corset(f, red, GOLD)
    low = b.follow([[0, -.1, v["waist"] - .035]])[0][0, 2]
    studs(f, (top,), [(0, low + .042 * k) for k in range(1, 5)], GOLD)
    puffs(f, cream, None)
    folded_collar(f, cream)
    buckles(f, top, GOLD)
    bow(f, (body, ), "B23A4C", GOLD, b.follow([[0, -.1, v["neck"] - .052]])[0][0, 2], 1.15)
    knee = b.bone_at["LowerLeg.L"][2]
    bare_legs(f, look, .24, v["knee"] + .16)
    waist = f.body.follow([[0, -.1, v["waist"] - .045]])[0][0, 2]
    first = len(f.parts)
    skirt_, held = skirt(f, (trunk(f), body, top), red, waist, knee - .015, width=.265, folds=.024, count=11, trim=GOLD, rows=22, cols=112)
    held = calm(held, .55, .30)
    for part in f.parts[first:]:
        part["w"] = calm(part["w"], .55, .30)
    first = len(f.rects)
    front = apron(f, (skirt_, top), dark, waist - .004, knee + .115, 38, folds=.004, waves=2, corner=.0, pocket=False, band=.026, rect=(170, 190), skirt=(skirt_[0], held))

    def border(s):
        edge = np.minimum(np.minimum(s.u, 1 - s.u) * .30, (1 - s.v) * .33)
        return [(GOLD, ease(.0032, .0022, np.abs(edge - .016)))]
    f.rects[first]["paint"] = flat(dark, None, border)
    belt(f, (skirt_, top), waist + .010, "6B3F2A", GOLD, tall=.040)
    first = len(f.rects)
    tools(f, (skirt_, (front.reshape(-1, 3), grid_faces(front))), waist)
    gloves(f, dark, sides=("right",))
    cuff(f, "left", 2.70, 2.90, ((.0, .002), (.02, .008), (.5, .009), (.98, .008), (1, .002)), f.rect(60, 20, flat(dark, None, lambda s: [(GOLD, ease(.05, .03, np.abs(s.v - .5)) * ease(.05, .04, np.abs(s.u - .75)))])))
    boots(f, dark, .36, wide=.94, toe=.90)
    boot_trim(f, "5E443B", GOLD)


STYLE_MARLA = dict(
    skin="FBDDCB", blush="F28E88", rosy=.42, smile=.75, brows=.35, seed=4,
    iris=("6B2A12", "C46A1E", "F2A93A", "FFE9A0"), line=("2C1418", "4A2226", "8A4A48"), brow=("A84A62", "C8647C"),
    hair=("A53F5E", "D2647F", "EC8198", "F597A8"), shape=fluffy,
    without=lambda piece, i: piece["name"].endswith("HAIR_03"))

MARLA = dict(
    base="female", swing=15, glance=1, tint=(.40, .60, .52),
    build=dict(neck=(.96, .96, .80), head=(1.06, 1.06, 1.06), leftShoulder=(.96, 1, 1), hips=(.97, .98, 1), leftUpperLeg=(1, 1, 1.05), leftLowerLeg=(1, 1, 1.05)),
    pose=dict(leftUpperArm=(0, 60, 0), leftLowerArm=(-14, 0, 0), leftHand=(6, -6, 8), leftUpperLeg=(0, -4, 0)) | fingers("left", LOOSE),
    face={},
    look=smithy.SMITH["look"] | dict(skin=STYLE_MARLA["skin"], smile=0, bare=dict(neck=(.075, .050, .054, .035), arm=.17)))
MARLA["look"]["hair"] = dict(smithy.SMITH["look"]["hair"])


# ---------- Corin, a wandering swordsman ----------

COPPER = "C9804A"


def swept(q, dice, b):
    """A little longer and fuller at the back of the neck, with livelier ends."""
    q = q.copy()
    eye = b.mark["eye"][2]
    k = np.clip((eye + .03 - q[:, 2]) / .10, 0, 1.2) * ease(-.03, .02, q[:, 1])
    away = unit((q - b.heart) * [1, 1, 0])
    q[:, 2] -= k * (.012 + .008 * dice[0])
    return q + away * (k ** 2 * (.008 + .008 * dice[1]))[:, None]


def tail(f, head, tie, long=.20):
    """A thin tail of hair, tied low on the neck, that hangs down the back."""
    b = f.body
    root_ = b.heart + [0, .118, -.075]
    ring, first = f.rect(20, 20, flat(tie)), len(f.parts)
    for i, (x, down, wide) in enumerate(((0, 1.0, .017), (.011, .86, .012), (-.011, .80, .012), (.004, .62, .010))):
        path = [root_ + [0, -.030, .020], root_, root_ + [x * .6, .024, -.05 * down], root_ + [x * 1.6, .028, -.13 * down], root_ + [x * 2.2, .012 + .010 * (i % 2), -long * down]]
        smithy.strand(f, path, wide, wide * .8, ring, (i / 4, (i + 1) / 4, 0, 1), rows=20, root=.55, full=.45)
    locks_to_hair(f, head, first)
    a = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    rows = np.array([b.on_head(root_ + [0, .004 + .002, y] + np.c_[r * np.sin(a), -r * np.cos(a), np.zeros(16)]) for y, r in ((.008, .010), (.007, .0145), (-.007, .0145), (-.008, .010))])
    f.grid(rows, ring, "Head", closed=True, flip=True)


def doublet(f, color, trim):
    """A close coat top up to the neck, with a slanting front edge and open armholes."""
    b, v = f.body, levels(f.body)
    end = v["waist"] - .070

    def armhole(q):
        return np.interp(q[:, 2], [v["shoulder"] - .12, v["shoulder"] - .085, v["shoulder"] - .04, v["shoulder"] + .03], [.32, v["arm"] + .034, v["arm"] + .012, v["arm"] + .006]) - np.abs(q[:, 0])

    def neck(q):
        return np.hypot(q[:, 0], q[:, 1] - .012) - .064 + np.clip(v["neck"] - .030 - q[:, 2], 0, 1)

    def marks(s):
        x, z, front = s.q[:, 0], s.q[:, 2], s.q[:, 1] < .0
        line = np.interp(z, [end, v["waist"], v["neck"] - .10, v["neck"]], [-.012, -.020, -.052, -.030])
        seam = front * ease(.0030, .0021, np.abs(x - line))
        yoke = ease(.0024, .0016, np.abs(z - (v["neck"] - .105 + .10 * np.abs(x)))) * front * (x > line)
        return [(trim, np.clip(seam + yoke, 0, 1))]
    p, _, faces, _ = f.shell(("body",), [armhole, neck, lambda q: q[:, 2] - end], .0145, f.rect(300, 260, flat(color, None, marks)), smooth=8, rim=.007)
    finer(next(x for x in reversed(f.parts) if x["p"].shape == p.shape and np.allclose(x["p"], p)))
    return p, faces


def stand_collar(f, color, trim):
    """A standing band round the neck, lower in front, whose foot runs out below the coat."""
    b, v, cols = f.body, levels(f.body), 48
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    rows, neck = [], solid((b.q, b.faces[b.labels == "body"]))
    for up, wide in ((-.050, .024), (-.036, .0205), (-.018, .0165), (.004, .0140), (.024, .0145), (.026, .0120), (.020, .0085), (-.004, .0080)):
        z = v["neck"] + up - .012 * (1 + np.cos(a)) / 2 * ease(-.03, .015, up)
        # The neck itself at its narrow place; the shoulders below must not push the foot out.
        hits = []
        for q, h in zip(a, z):
            d = Vector((math.sin(q), -math.cos(q), 0))
            hit = neck.ray_cast(Vector((0, .012, max(h, v["neck"] + .004))), d, .12)
            hits.append(hit[3] if hit[0] else np.nan)
        r = np.array(hits)
        r = np.where(np.isnan(r), np.nanmedian(r), r)
        for _ in range(3):
            r = r * .5 + (np.roll(r, 1) + np.roll(r, -1)) * .25
        r = r + wide
        rows.append(np.c_[r * np.sin(a), .012 - r * np.cos(a), z])
    q = np.array(rows)
    p, w = b.follow(q.reshape(-1, 3))
    w = w * [n in ("Neck", "Chest") for n in BONES]
    w = w / w.sum(1, keepdims=True)
    band = lambda s: [(trim, ease(.030, .022, np.abs(s.v - .49)))]  # noqa: E731
    f.grid(p.reshape(q.shape), f.rect(160, 60, flat(color, None, band)), w, closed=True, flip=False, q=q)


def sabre(f, z, steel, hide, trim):
    """A curved sword in its sheath on the left hip."""
    side = f.body.bone_at["Hips"] * [0, 1, 0]
    top = side + [.185, -.045, z - .005]
    path = spline(np.c_[[0, .5, 1], np.array([top, top + [.035, .20, -.25], top + [.050, .47, -.42]])], 22)
    tube(f, path, .0145, f.rect(40, 160, flat(hide)), "Hips", 12, caps=True)
    way = unit(path[0] - path[1])
    gold = f.rect(24, 24, flat(trim))
    for t in (0, 9, 20):
        q = path[t]
        d = unit(path[min(t + 1, 21)] - path[max(t - 1, 0)])
        tube(f, np.array([q - d * .012, q + d * .012]), .0175, gold, "Hips", 12, caps=True)
    grip_ = np.array([path[0] + way * s + [0, 0, .012 * (s / .15) ** 2] for s in np.linspace(.012, .150, 8)])
    tube(f, grip_, .0105, f.rect(30, 60, flat(steel, lambda s: .9 * ease(.0, .5, np.sin((s.u + s.v * 6) * 2 * np.pi)))), "Hips", 10, caps=True)
    tube(f, np.array([grip_[-1], grip_[-1] + way * .018]), .0145, gold, "Hips", 10, caps=True)
    guard = np.array([path[0] + way * .012 + [.0, 0, 0] + np.array([0, -.045 + .09 * t, .030 * math.sin(t * 3.0) - .010]) for t in np.linspace(0, 1, 9)])
    tube(f, guard, .0060, gold, "Hips", 8, caps=True)


def dress_corin(f, look):
    v, b = levels(f.body), f.body
    without_face(f, look["skin"], np.array([.88, .70, .72]))
    head = CORIN["head"] = Head(f, SAMPLES / "Base_Male.vrm", SAMPLES / "HairSample_Male.vrm", STYLE_CORIN)
    tail(f, head, COPPER)
    white, teal, navy, hide = "EEF0EA", "2C6F78", "26364F", "5A4238"
    # Under the coat there is no cloth of the legs, so none can come through it in a wide step.
    legs = trousers(f, "59606E", .30, v["knee"] + .185)
    top = doublet(f, teal, COPPER)
    low, line = v["waist"] - .070, [v["waist"] - .070, v["waist"], v["neck"] - .10]
    spots = [low + .055 + .055 * k for k in range(3)]
    studs(f, (top,), [(np.interp(z, line, [-.012, -.020, -.052]) + .020, b.follow([[0, -.1, z]])[0][0, 2]) for z in spots], COPPER, .0070)
    first, parts = len(f.rects), len(f.parts)
    long_sleeves(f, white, teal, None, start=.55, end=2.88, room=(.012, .024, .026, .024, .014))
    f.rects[first]["paint"] = flat(white, lambda s: .8 * ease(.45, .8, np.sin(s.u * 2 * np.pi * 3 + 5 * s.v)) * ease(.35, .8, s.v), depth=.80)
    f.rects[first + 1]["paint"] = flat(teal, None, lambda s: [(COPPER, ease(.05, .03, np.abs(s.v - .12)) + ease(.05, .03, np.abs(s.v - .86)))])
    sleeves = f.parts[parts:]
    for part in sleeves:
        finer(part)
    stand_collar(f, teal, COPPER)
    waist = b.follow([[0, -.1, v["waist"] - .045]])[0][0, 2]
    knee = b.bone_at["LowerLeg.L"][2]
    first = len(f.rects)
    parts = len(f.parts)
    coat, _ = skirt(f, (trunk(f), legs, top), teal, waist, knee + .13, width=.205, folds=.012, count=7, trim=COPPER, rows=18, cols=88)
    cloth_, lining = f.rects[first]["paint"], rgb("1E2C44")

    def open_front(s):
        far = np.minimum(np.abs(s.u - .975), np.abs(s.u - .975 + 1)) - .012 - .040 * s.v
        out = cloth_(s)
        out = out + (rgb(COPPER) - out) * ease(.0075, .0062, np.abs(far - .004))[:, None]
        return out + (lining - out) * ease(.0, -.002, far)[:, None]
    f.rects[first]["paint"] = open_front
    for part in f.parts[parts:]:
        part["w"] = calm(part["w"], .55, .30)
    belt(f, (coat, top), waist + .008, hide, COPPER, tall=.042)
    first, parts = len(f.rects), len(f.parts)
    shawl(f, (top, *[(p["p"], p["faces"]) for p in sleeves]), navy, COPPER, tied=False)
    cape = f.rects[first]["paint"]
    # The hem band lies over the light folds.
    f.rects[first]["paint"] = lambda s: cape(s) + (rgb(COPPER) - cape(s)) * (ease(.895, .905, s.v) * ease(.955, .945, s.v))[:, None]
    finer(f.parts[parts])
    f.parts[parts]["p"] += f.parts[parts]["n"] * .005
    sabre(f, waist - .02, "3B3F4A", navy, COPPER)
    gloves(f, hide, cuffs=False)
    boots(f, hide, .36, wide=1.0, toe=.95)
    boot_trim(f, "6E5244", COPPER)


STYLE_CORIN = dict(
    skin="F7D9C6", blush="EFA08E", rosy=.16, smile=.45, brows=.0, seed=9,
    iris=("0F4A3A", "23805E", "62C48C", "D6FBD8"), line=("20242C", "343A44", "707884"), brow=("5F8F88", "86B5AC"),
    hair=("5E9C98", "93C9C0", "BCE3D8", "DDF4EC"), shape=swept, shade=(.88, .71, .74))

CORIN = dict(
    base="male", swing=17, glance=-1, tint=(.45, .55, .52),
    build=dict(neck=(.96, .96, .92), head=(1.05, 1.05, 1.05), leftUpperLeg=(1, 1, 1.05), leftLowerLeg=(1, 1, 1.05)),
    pose=dict(leftUpperArm=(0, 63, 0), leftLowerArm=(-14, 0, 0), leftHand=(6, -6, 8), leftUpperLeg=(0, -4, 0)) | fingers("left", LOOSE),
    face={},
    look=smithy.SMITH["look"] | dict(skin=STYLE_CORIN["skin"], smile=0, bare=dict(neck=(.060, .050, .054, .035), arm=.40, gloves=True)))


def corin():
    make("corin", CORIN, dress_corin, out=OUT / "npc_swordsman_corin.glb", finish=lambda objects, rig: CORIN["head"].finish(objects, rig))


def marla():
    make("marla", MARLA, dress_marla, out=OUT / "npc_blacksmith_marla.glb", finish=lambda objects, rig: MARLA["head"].finish(objects, rig))


if __name__ == "__main__":
    for name in sys.argv[sys.argv.index("--") + 1:]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        globals()[name]()
