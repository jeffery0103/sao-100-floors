# 第 028 層：把 Tripo 四足動物模型綁上與朔牙相同的 22 骨架（Blender 5.3 背景執行）。由 rig-sakuga.py 改成關節讀 JSON。AI-assisted（Claude），human_curator: @clktease。
# 用法：blender -b --factory-startup --python rig-quadruped.py -- <輸入.glb> <輸出.glb> <關節.json> [體素大小 0.06]
# 輸入是 weld → simplify → 1K WebP 之後、尚未 Meshopt 的模型；輸出再跑 gltf-transform meshopt 得到 boss-sakuga-rigged.glb。
# 骨頭位置（J）用 glTF 座標、模型原始單位（長約 1.0、頭朝 +z）。
import bpy, sys, mathutils, json
src, out = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
mesh = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
# apply any import transform so mesh data is in object space = world
bpy.context.view_layer.objects.active = mesh
mesh.select_set(True)
mesh.scale = (mesh.scale[0] * 10, mesh.scale[1] * 10, mesh.scale[2] * 10)   # bone heat fails on tiny meshes: work at x10
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
# parent cleanup: unparent
if mesh.parent:
    m = mesh.matrix_world.copy(); mesh.parent = None; mesh.matrix_world = m
G = lambda x, y, z: mathutils.Vector((x, -z, y)) * 10   # glTF (y-up, +z head) -> Blender (z-up)
J = json.load(open(sys.argv[sys.argv.index('--') + 3], encoding='utf-8'))
arm_data = bpy.data.armatures.new('WolfRig')
arm = bpy.data.objects.new('WolfRig', arm_data)
bpy.context.scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
for o in bpy.context.selected_objects: o.select_set(False)
arm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_data.edit_bones
for name, (h, t, par) in J.items():
    b = eb.new(name)
    b.head = G(*h) if h else eb[par].tail.copy()
    b.tail = G(*t)
    if par:
        b.parent = eb[par]
        b.use_connect = h is None
    # roll: keep bone Z pointing up-ish (world +Z) for predictable runtime axes
    b.align_roll(mathutils.Vector((0, 0, 1)) if abs((b.tail - b.head).normalized().z) < 0.9 else mathutils.Vector((0, -1, 0)))
bpy.ops.object.mode_set(mode='OBJECT')
# heat weights on a watertight voxel proxy, then transfer to the real mesh
proxy = mesh.copy(); proxy.data = mesh.data.copy(); proxy.name = 'proxy'
bpy.context.scene.collection.objects.link(proxy)
rm = proxy.modifiers.new('rm', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = float(sys.argv[sys.argv.index('--') + 4]) if len(sys.argv) > sys.argv.index('--') + 4 else 0.06
bpy.context.view_layer.objects.active = proxy
for o in bpy.context.selected_objects: o.select_set(False)
proxy.select_set(True)
bpy.ops.object.modifier_apply(modifier='rm')
print('RIG: proxy verts', len(proxy.data.vertices))
for o in bpy.context.selected_objects: o.select_set(False)
proxy.select_set(True); arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
pw = sum(1 for v in proxy.data.vertices if sum(g.weight for g in v.groups) > 1e-4)
print('RIG: proxy weighted', pw, '/', len(proxy.data.vertices))
# real mesh: armature parent with empty groups, then data-transfer weights from proxy
for o in bpy.context.selected_objects: o.select_set(False)
mesh.select_set(True); arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_NAME')
dt = mesh.modifiers.new('dt', 'DATA_TRANSFER'); dt.object = proxy
dt.use_vert_data = True; dt.data_types_verts = {'VGROUP_WEIGHTS'}; dt.vert_mapping = 'POLYINTERP_NEAREST'
dt.layers_vgroup_select_src = 'ALL'; dt.layers_vgroup_select_dst = 'NAME'
bpy.context.view_layer.objects.active = mesh
for o in bpy.context.selected_objects: o.select_set(False)
mesh.select_set(True)
bpy.ops.object.modifier_move_to_index(modifier='dt', index=0)
bpy.ops.object.modifier_apply(modifier='dt')
bpy.data.objects.remove(proxy, do_unlink=True)
# vertices without weights -> nearest bone segment
vg = {g.index: g.name for g in mesh.vertex_groups}
bones = {b.name: (arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local) for b in arm_data.bones}
def seg_d(p, a, b):
    ab = b - a; t = max(0, min(1, (p - a).dot(ab) / ab.length_squared)); return (a + ab * t - p).length
# clean-up: limb/tail bones may only pull vertices that are near them (auto-weights leak across the
# voxel proxy, e.g. a shoulder spike picked up the hind leg); stray influences go back to the torso
TORSO = ['hips', 'spine', 'chest', 'neck', 'head']
removed = 0
for v in mesh.data.vertices:
    p = mesh.matrix_world @ v.co
    dt_ = min(seg_d(p, *bones[n]) for n in TORSO)
    for gi, gw in [(g.group, g.weight) for g in v.groups]:   # copy first: removing groups invalidates v.groups items
        n = vg[gi]
        if n in TORSO or gw <= 0: continue
        d = seg_d(p, *bones[n])
        side_bad = (n[0] == 'L' and n[1] in 'FH' and p.x > 0.6) or (n[0] == 'R' and n[1] in 'FH' and p.x < -0.8)
        end_bad = (n[1:2] == 'H' and n[0] in 'LR' and p.y < -0.6) or (n[1:2] == 'F' and n[0] in 'LR' and p.y > 0.6)
        if side_bad or end_bad or (d > 0.75 and d > dt_ + 0.25):
            w = gw
            mesh.vertex_groups[n].remove([v.index]); removed += 1
            best = min(TORSO, key=lambda t: seg_d(p, *bones[t]))
            mesh.vertex_groups[best].add([v.index], w, 'ADD')
print('RIG: stray limb/tail influences moved to torso', removed)
empty = 0
for v in mesh.data.vertices:
    tot = sum(g.weight for g in v.groups)
    if tot < 1e-4:
        empty += 1
        p = mesh.matrix_world @ v.co
        best = min(bones, key=lambda n: seg_d(p, *bones[n]))
        mesh.vertex_groups[best].add([v.index], 1.0, 'REPLACE')
print('RIG: verts', len(mesh.data.vertices), 'unweighted fixed', empty)
# seams: coincident (UV-split) vertices get the same averaged weights so the skin can't crack open
from collections import defaultdict
buckets = defaultdict(list)
for v in mesh.data.vertices:
    buckets[tuple(round(c, 4) for c in v.co)].append(v)
welded = 0
for vs in buckets.values():
    if len(vs) < 2: continue
    acc = defaultdict(float)
    for v in vs:
        tot = sum(g.weight for g in v.groups) or 1
        for g in v.groups: acc[g.group] += g.weight / tot / len(vs)
    for v in vs:
        for gi in [g.group for g in v.groups]: mesh.vertex_groups[gi].remove([v.index])
        for gi, w in acc.items(): mesh.vertex_groups[gi].add([v.index], w, 'REPLACE')
    welded += 1
print('RIG: seam vertex sets welded', welded)
# limit 4 + normalize
bpy.context.view_layer.objects.active = mesh
for o in bpy.context.selected_objects: o.select_set(False)
mesh.select_set(True)
bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
for o in bpy.context.scene.objects: o.select_set(o in (mesh, arm))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_skins=True, export_animations=False, export_yup=True, export_image_format='AUTO', export_tangents=False)
print('RIG: exported', out)
