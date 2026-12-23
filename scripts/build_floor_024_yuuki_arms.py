"""Build the floor 024 hand-held props in background Blender."""
from pathlib import Path
from math import cos, sin, pi
import json
import struct
from mathutils import Vector

import bpy

if not bpy.app.background:
    raise RuntimeError("Use a separate background Blender process")
root = Path(__file__).resolve().parents[1]
out = root / "docs/demos/floor-024/arms_yuuki.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
material = bpy.data.materials.new("Arms")
material.use_nodes = True
shader = material.node_tree.nodes.get("Principled BSDF")
shader.inputs["Metallic"].default_value = 0
shader.inputs["Roughness"].default_value = .5

def linear(v):
    v /= 255
    return v / 12.92 if v <= .04045 else ((v+.055)/1.055)**2.4

palette = [tuple(map(linear, bytes.fromhex(rgb))) + (metal,) for rgb, metal in [
    ("3A2E4A",.35), ("B9A6D0",1), ("6E5684",1), ("553F6B",1),
    ("A58FBE",1), ("1C1724",0), ("2A2136",0), ("8E7BA6",1)]]
def oval(n):
    return [(cos(i*2*pi/n), sin(i*2*pi/n)) for i in range(n)]


def loop(shape, z, x, y, dx=0, dy=0):
    return [(dx+a*x, dy+b*y, z) for a, b in shape]


def shell(name, rows, parent=None):
    verts, faces, paint = [], [], []
    n = len(rows[0][0])
    for ring, material, smooth in rows:
        start = len(verts)
        verts.extend(ring)
        if start:
            for i in range(n):
                j = (i+1) % n
                faces.append((start-n+i, start-n+j, start+j, start+i))
                paint.append((material[i] if isinstance(material, list) else material, smooth))
    faces.extend([tuple(reversed(range(n))), tuple(range(start, start+n))])
    paint.extend([(rows[0][1], False), (paint[-1][0], False)])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.parent = parent
    mesh.materials.append(bpy.data.materials["Arms"])
    colors = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    for face, (index, smooth) in zip(mesh.polygons, paint):
        face.material_index = 0
        face.use_smooth = smooth
        for corner in face.loop_indices:
            colors.data[corner].color = palette[index]
    mesh.calc_loop_triangles()
    return obj


def rod(parent, centers, radius, paint):
    points = list(map(Vector, centers))
    rows = []
    for i, pt in enumerate(points):
        tangent = (points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
        u = tangent.cross(Vector((0,1,0))).normalized()
        v = tangent.cross(u)
        rows.append(([pt+radius*(a*u+b*v) for a,b in oval(6)], paint, True))
    return shell("Fitting", rows, parent)


def combine(parent):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in [parent]+list(parent.children):
        if obj.type == "MESH":
            obj.select_set(True)
    bpy.context.view_layer.objects.active = parent
    bpy.ops.object.join()
    parent.data.calc_loop_triangles()

# All longitudinal transitions share rings, including the wrap ridges and wing relief.
profile = [(1,0),(.72,.94),(.48,1),(.30,1),(0,1),(-.30,1),(-.48,1),
           (-.72,.94),(-1,0),(-.72,-.94),(-.48,-1),(-.30,-1),(0,-1),
           (.30,-1),(.48,-1),(.72,-.94)]
rows = []
def section(z, width, depth, paint, offset=lambda x,y: 0, shape=profile):
    ring = [(x*width,y*depth,z+offset(x,y)) for x,y in shape]
    rows.append((ring,paint,False))

round_grip = oval(12)
for z,w,d,c in [(-.089,.001,.001,1),(-.078,.010,.009,3),
                 (-.064,.014,.011,2),(-.058,.012,.010,7)]:
    section(z,w,d,c,shape=round_grip)
for turn in range(8):
    for dz,r in [(0,.013),(.002,.014),(.004,.0135)]:
        section(-.052+turn*.014+dz,r,r*.88,5,
                lambda x,y:.004*x,round_grip)
section(.0575,.014,.012,5,shape=round_grip)
sword = shell("Sword_Y",rows)
# Longitudinal strips tile each face continuously from point to horn.
# Each station spans the inner silhouette to the outer cutting edge.
stations = [
    (0,.9775,.00001,.9775,0), (0,.9175,.026,.9175,0),
    (0,.110,.026,.110,0), (0,.070,.044,.088,0),
    (0,.053,.0443,.085,.08), (0,.031,.0455,.072,1),
    (0,.021,.046,.066,1), (0,.013,.052,.061,1),
    (0,.008,.056,.0575,1), (0,0,.060,.054,1),
    (.014,0,.067,.0407,1), (.034,.012,.075,.0255,1),
    (.066,.004,.088,.0008,.4), (.100,-.022,.100,-.022,0)]
vertices, faces, paints, lookup = [], [], [], {}
def vertex(x,y,z):
    key = tuple(round(v,8) for v in (x,y,z+.0575))
    if key not in lookup:
        lookup[key] = len(vertices)
        vertices.append(key)
    return lookup[key]
def face(indices, paint):
    ids = list(dict.fromkeys(indices))
    if len(ids) >= 3:
        faces.append(ids)
        paints.append(paint)
for side in (-1,1):
    surfaces = []
    for front in (-1,1):
        strips = []
        for i,(ax,az,bx,bz,relief) in enumerate(stations):
            span = ((bx-ax)**2+(bz-az)**2)**.5
            bevel = min(.28,.0073/max(span,.00001))
            notch = .14 if i == 7 else 0
            fractions = [0,.18,.25,.64-notch,.71-notch,1-bevel,1]
            ring = []
            for j,t in enumerate(fractions):
                depth = .004 if i<=2 else .0045
                if i==0 or j==6 or i==len(stations)-1:
                    depth = 0
                elif j in (2,3):
                    depth += .0025*relief
                ring.append(vertex(side*(ax+t*(bx-ax)),front*depth,az+t*(bz-az)))
            strips.append(ring)
            if i:
                colors = [0,4,3,4,2,1] if relief or stations[i-1][-1] else [0]*5+[1]
                for j,c in enumerate(colors):
                    face([strips[-2][j],ring[j],ring[j+1],strips[-2][j+1]],c)
        surfaces.append(strips)
    back,front_rows = surfaces
    for i in range(10,len(stations)):
        face([back[i-1][0],front_rows[i-1][0],front_rows[i][0],back[i][0]],2)
mesh = bpy.data.meshes.new("Wing and blade")
mesh.from_pydata(vertices,[],faces)
mesh.materials.append(material)
color = mesh.color_attributes.new(name="Color",type="FLOAT_COLOR",domain="CORNER")
for poly,c in zip(mesh.polygons,paints):
    for corner in poly.loop_indices:
        color.data[corner].color = palette[c]
import bmesh
bm = bmesh.new()
bm.from_mesh(mesh)
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bm.to_mesh(mesh)
bm.free()
weapon = bpy.data.objects.new("Wing and blade",mesh)
scene.collection.objects.link(weapon)
weapon.parent = sword
combine(sword)
for name,z in [("Grip_Y",0),("Base_Y",.115),("Tip_Y",1.035)]:
    marker = bpy.data.objects.new(name,None)
    scene.collection.objects.link(marker)
    marker.parent = sword
    marker.location.z = z

rows = []
def lip(x,y):
    return max(0, abs(x)*.033-.026)*1.22
piping = [1 if i in (0,7,8,15) else 6 for i in range(16)]
for z,w,d,c in [(-.947,.001,.001,7),(-.936,.010,.005,7),
                 (-.889,.030,.008,7),(-.885,.031,.008,7),
                 (-.126,.031,.008,piping),(-.125,.033,.010,7),
                 (-.115,.033,.010,7),(-.114,.031,.008,7)]:
    section(z,w,d,c)
section(-.022,.031,.008,piping,lip)
section(-.020,.033,.010,7,lip)
section(0,.033,.010,7,lip)
section(0,.028,.006,1,lip)
section(-.862,.028,.006,6)
section(-.928,.002,.001,6)
sheath = shell("Scabbard_Y",rows)
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_yup=True,
                          export_vertex_color="ACTIVE", export_all_vertex_colors=True)
with out.open("rb") as stream:
    stream.seek(12)
    size, kind = struct.unpack("<II", stream.read(8))
    document = json.loads(stream.read(size))
assert len(document["materials"]) == 1 and len(document["meshes"]) == 2
assert not document.get("images")
for mesh in document["meshes"]:
    primitive, = mesh["primitives"]
    triangles = document["accessors"][primitive["indices"]]["count"] // 3
    obj = scene.objects[mesh["name"]]
    print(obj.name, triangles, "triangles, empties", [child.name for child in obj.children])
    assert triangles <= (1400 if obj == sword else 600)
print(out.stat().st_size, "file bytes")
assert out.stat().st_size <= 150000
