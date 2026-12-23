"""Run with blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_crowd.py [-- name ...]

Stand-ins for the crowd in the streets: townspeople with nothing in their hands and arms that hang, made the way the
folk are (build_floor_024_folk.py), then brought down to about CROWD_FACES triangles. Every one has Idle and Walk and the
same skeleton, and all of them paint from one 512 picture: each takes one quarter of it (see QUARTER), so one material
serves the whole crowd. People of the same base have the same mesh in different quarters, so a crowd may draw one
mesh many times and move its picture by half a width or height to change the colours.
"""
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_floor_024_folk import make, naked, root  # noqa: E402
from floor_024_folk_people import LOOSE, fingers  # noqa: E402
from floor_024_folk_trades import belt  # noqa: E402
from floor_024_folk_wear import apron, boots, bodice, bun_hair, flat_cap, puffed_sleeves, rolled_sleeves, short_hair, shirt, skirt, solid, trousers, waistcoat  # noqa: E402

CROWD_FACES = 2400
HEAD_FACES = 800  # of CROWD_FACES; the face and hair are what is seen of a stand-in
SIZE, QUARTER, GUTTER = 512, 256, 4
HIDDEN_REACH = .02

MAN = dict(
    base="male", glance=1,
    build=dict(hips=(1.04, 1.06, 1.01), spine=(1.06, 1.12, 1.01), chest=(1.08, 1.10, 1.01), upperChest=(1.10, 1.08, 1.01), neck=(1.12, 1.10, .90), head=(.99, .99, 1),
               leftUpperArm=(1, 1.14, 1.14), leftLowerArm=(1, 1.14, 1.14), leftHand=(1.04, 1.08, 1.12), leftUpperLeg=(1.1, 1.1, 1.02), leftLowerLeg=(1.1, 1.1, 1.02)),
    pose=dict(leftUpperArm=(0, 73, 0), leftLowerArm=(-16, -3, 0), leftHand=(8, 8, 8), leftUpperLeg=(0, -6, 0), leftLowerLeg=(1, 3, 0)) | fingers("left", LOOSE),
    face=dict(eyes=(.92, .76), sink=.001, jaw=1.08, width=1.03, chin=.005, nose=.005, nostrils=.3, ears=.004))
WOMAN = dict(
    base="female", glance=-1, tint=(.60, .60, .62),
    build=dict(neck=(1, 1, .62), head=(.97, .97, .97)),
    pose=dict(leftUpperArm=(0, 74, 0), leftLowerArm=(-16, 0, 0), leftHand=(6, 6, 8), leftUpperLeg=(0, -3, 0)) | fingers("left", LOOSE),
    face=dict(eyes=(.95, .84)))


def look(skin, blush, lips, line, iris, brow, hair, female):
    """Colours of a face. The shapes that go with them (bare neck, hairline) are the same for everyone of a base."""
    return dict(skin=skin, blush=blush, rosy=.38, lips=lips, lip=.5, line=line, smile=1.1, crease=.0046, iris=iris, gaze=.08, near=.04,
                lash=dict(color="2E2020", wide=.0028 if female else .0024, low=.0006, wing=.0036 if female else .0022),
                brow=dict(color=brow, line=((-.020, .0175, .0016), (-.006, .0210, .0026), (.010, .0215, .0021), (.024, .0165, .0004))),
                hair=hair, hairline=((0, 40), (40, 36), (62, 20), (78, 6), (100, 2), (125, -26), (180, -42)) if female else
                ((0, 44), (40, 40), (62, 22), (80, 6), (100, -4), (125, -30), (180, -44)),
                bare=dict(neck=(.045, .050, .054, .035), arm=.425) if female else dict(neck=(.060, .030, .052, .02), arm=.40))


def man(shirt_, legs, vest_, boot, cap, band):
    def dress(f, look_):
        short_hair(f, look_)
        flat_cap(f, cap, band)
        shirt(f, shirt_, look_["bare"]["neck"])
        below = trousers(f, legs, .30)
        vest = waistcoat(f, vest_, deep=.12, count=4, button="8A6A44")
        rolled_sleeves(f, shirt_, solid(vest))
        boots(f, boot, .36)
        belt(f, (below, vest), .985, "4A3222")
    return dress


def woman(blouse_, top_, long_, apron_, trim):
    def dress(f, look_):
        bun_hair(f, look_)
        blouse = shirt(f, blouse_, look_["bare"]["neck"], collar=False)
        top = bodice(f, top_)
        puffed_sleeves(f, blouse_, solid(top, blouse))
        long, sway = skirt(f, (naked(f),), long_, .985, .085, trim=trim)
        apron(f, (long,), apron_, .985, .36, 62, folds=.006, waves=4, corner=.10, rect=(210, 230), skirt=(long[0], sway))
        boots(f, "5B4232", .21, wide=.88, toe=.88)
    return dress


# name: (base, colours of the face, clothes, quarter of the picture as (column, row) from the bottom left)
CROWD = {
    "m1": (MAN, look("E4B28E", "CC7458", "B06A58", "7E4836", ("5E5238", "AC9A6C", .96), "5E3F28", dict(dark="3E2A1C", mid="6B4A31", light="A67C54"), False),
           man("E9DFC8", "6A6154", "46505F", "5C3E2C", "857259", "5E4F3E"), (0, 0)),
    "m2": (MAN, look("C98A62", "B45A40", "9A5848", "6E3A2A", ("3E4A38", "8A9A72", .96), "2A1E18", dict(dark="1E1612", mid="3A2A20", light="6E5440"), False),
           man("D6CDB4", "4F4A44", "7A4A36", "3E332D", "5A6470", "3E4550"), (1, 0)),
    "f1": (WOMAN, look("F3CDB0", "E98A78", "D4736A", "9A5140", ("5C6F45", "A9BC86", 1.0), "7A4A30", dict(dark="654532", mid="7C573C", light="B8966C"), True),
           woman("F1E8D6", "7C9177", "9E6A55", "EFE3CB", "E6D3AE"), (0, 1)),
    "f2": (WOMAN, look("DDA57C", "D0704E", "BE665A", "864636", ("3E6E7C", "93C6CC", 1.0), "8A6A3E", dict(dark="76603F", mid="AC8E62", light="DCC498"), True),
           woman("E8E0D0", "5C4A6E", "4E6078", "DDD2BC", "C9B48A"), (1, 1)),
}


def person_of(name):
    base, face_look, _, _ = CROWD[name]
    return base | dict(look=face_look)


def picture_of(objects):
    """The used part of the painted picture, brought to one quarter, and where it was in the old UVs."""
    body = objects["Body"]
    uv = np.empty(len(body.data.loops) * 2)
    body.data.uv_layers[0].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    low, high = uv.min(0), uv.max(0)
    image = body.data.materials[0].node_tree.nodes["Image Texture"].image
    size = image.size[0]
    px = np.empty(size * size * 4, np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(size, size, 4)
    x0, y0 = np.floor(low * size).astype(int)
    x1, y1 = np.ceil(high * size).astype(int)
    crop = bpy.data.images.new("crop", x1 - x0, y1 - y0, alpha=False)
    crop.pixels.foreach_set(np.ascontiguousarray(px[y0:y1, x0:x1]).ravel())
    inner = QUARTER - 2 * GUTTER
    crop.scale(inner, inner)
    small = np.empty(inner * inner * 4, np.float32)
    crop.pixels.foreach_get(small)
    return np.pad(small.reshape(inner, inner, 4), ((GUTTER, GUTTER), (GUTTER, GUTTER), (0, 0)), "edge"), (np.array([x0, y0]) / size, np.array([x1, y1]) / size)


def hidden_faces(obj, reach=HIDDEN_REACH):
    """Faces with cloth over them: a ray out of the face meets, close by, a surface that faces the same way."""
    from mathutils.bvhtree import BVHTree
    mesh = obj.data
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])
    gone = []
    for p in mesh.polygons:
        hits = 0
        for k in (0, 1, 2):
            at = p.center.lerp(mesh.vertices[p.vertices[k]].co, .5) if k else p.center
            hit = tree.ray_cast(at + p.normal * .0015, p.normal, reach)
            hits += hit[0] is not None and hit[1].dot(p.normal) > .5
        if hits == 3:
            gone.append(p.index)
    return gone


def fewer_faces(objects):
    import bmesh
    for obj in objects.values():
        bpy.context.view_layer.objects.active = obj
        obj.shape_key_clear()
        gone = set(hidden_faces(obj))
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index in gone], context="FACES")
        bm.to_mesh(obj.data)
        bm.free()
        with bpy.context.temp_override(object=obj, active_object=obj):
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        # The decimation of Blender keeps to the vertex group when given one, so the head and the rest go down apart.
        for invert, keep in ((True, "head"), (False, "rest")):
            head, rest = faces_on_head(obj)
            goal = head + CROWD_FACES - HEAD_FACES if keep == "head" else HEAD_FACES + rest
            cut = obj.modifiers.new("Fewer", "DECIMATE")
            cut.ratio = min(1, goal / (head + rest))
            cut.use_collapse_triangulate = True
            cut.vertex_group, cut.invert_vertex_group = "Head", invert
            bpy.ops.object.modifier_move_to_index(modifier="Fewer", index=0)
            bpy.ops.object.modifier_apply(modifier="Fewer")
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        print("CROWD", obj.name, "hidden", len(gone), "head and rest", faces_on_head(obj))


def faces_on_head(obj):
    """Triangles on the head (all corners mostly on the head bone) and elsewhere."""
    g = obj.vertex_groups["Head"].index
    on = {v.index for v in obj.data.vertices if any(e.group == g and e.weight > .5 for e in v.groups)}
    head = sum(len(p.vertices) - 2 for p in obj.data.polygons if all(i in on for i in p.vertices))
    return head, sum(len(p.vertices) - 2 for p in obj.data.polygons) - head


def crowd(only=None):
    pictures, places = {}, {}
    scratch = Path(bpy.app.tempdir or ".") / "crowd_scratch.glb"
    for name in only or CROWD:
        def keep(objects, rig, name=name):
            pictures[name], places[name] = picture_of(objects)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        make("crowd_" + name, person_of(name), CROWD[name][2], out=scratch, clips=(), finish=keep)
    whole = np.zeros((SIZE, SIZE, 4), np.float32)
    for name, (_, _, _, (col, row)) in CROWD.items():
        if name not in pictures:
            continue
        whole[row * QUARTER:(row + 1) * QUARTER, col * QUARTER:(col + 1) * QUARTER] = pictures[name]
    whole[:, :, 3] = 1
    scratch.unlink(missing_ok=True)

    for name, (_, _, _, (col, row)) in CROWD.items():
        if name not in pictures:
            continue

        def finish(objects, rig, name=name, col=col, row=row):
            fewer_faces(objects)
            low, high = places[name]
            inner = (QUARTER - 2 * GUTTER) / SIZE
            for obj in objects.values():
                layer = obj.data.uv_layers[0]
                uv = np.empty(len(layer.data) * 2)
                layer.data.foreach_get("uv", uv)
                uv = (uv.reshape(-1, 2) - low) / (high - low) * inner + (np.array([col, row]) * QUARTER + GUTTER) / SIZE
                corner = (np.array([col, row]) * QUARTER + GUTTER) / SIZE
                uv = np.clip(uv, corner, corner + inner)  # a collapsed seam may land a corner a little outside
                layer.data.foreach_set("uv", uv.ravel())
            image = bpy.data.images.new("crowd", SIZE, SIZE, alpha=False)
            image.pixels.foreach_set(whole.ravel())
            image.pack()
            node = objects["Body"].data.materials[0].node_tree.nodes["Image Texture"]
            old, node.image = node.image, image
            bpy.data.images.remove(old)
            objects["Body"].data.materials[0].name = "crowd"
        bpy.ops.wm.read_factory_settings(use_empty=True)
        make("crowd_" + name, person_of(name), CROWD[name][2], out=root / "docs/demos/floor-024" / f"crowd_{name}.glb", clips=("Idle", "Walk"), finish=finish)


if __name__ == "__main__":
    crowd(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else None)
