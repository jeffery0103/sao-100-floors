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
out = root / "docs/demos/floor-024/arms.glb"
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
    ("1B2027",1), ("7F93A3",1), ("14151A",0), ("55636F",1),
    ("D9DDE2",1), ("F4F6F8",1), ("7A1626",0), ("E9E6E0",0),
    ("15181D",1), ("16171C",0), ("D8C9A0",1), ("D9ECEF",1), ("F4FBFC",1),
    ("9CC9D1",1), ("8FB7C2",1), ("5FD0C4",0), ("2E3D4A",0)]]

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

def grip(rows, wrap):
    for i in range(17):
        radius = .0155 if i % 2 else .014
        ring = loop(oval(8), -.055+i*.006875, radius, radius*.95)
        rows.append(([(x,y,z+(.010*(j/8-.5) if 0<i<16 else 0)) for j,(x,y,z) in enumerate(ring)], wrap, True))

for hero in "KA":
    k = hero == "K"
    length, width = (.95, .0225) if k else (1.05, .009)
    steel, edge, wrap, trim = (0, 1, 2, 3) if k else (4, 5, 6, 10)
    shape = [(1,0), (.73,.62), (0,1), (-.73,.62), (-1,0),
             (-.73,-.62), (0,-1), (.73,-.62)]
    rows = []
    def band(z, x, y, material, smooth=False, profile=None):
        rows.append((loop(profile or oval(8), z, x, y), material, smooth))
    band(-.077, .009, .009, trim)
    band(-.067, .018, .016, trim)
    band(-.058, .010, .010, trim)
    grip(rows, wrap)
    band(.056, .021, .017, trim)
    band(.059, .028 if k else .035, .017, 8 if k else trim)
    band(.067, .027 if k else .032, .014, trim)
    band(.070, width+.003, .006, trim)
    if k:
        shape = [(a, b*(.36 if a==0 else 1.6)) for a,b in shape]
    band(.072, width, .0035, steel, profile=shape)
    for t, taper in [(.08,.99), (.60,.82), (.895,.70), (1,.005)]:
        if k and t>.60:
            shape = [(a,(1 if b>0 else -1) if a==0 else b) for a,b in shape]
        band(.072+t*length, width*taper, .0035*taper,
             ([edge,steel,steel,edge]*2 if k else [steel,edge,steel,steel]*2), profile=shape)
    sword = shell("Sword_"+hero, rows)
    for label, z in [("Grip",0), ("Base",.072), ("Tip",.072+length)]:
        marker = bpy.data.objects.new(label+"_"+hero, None)
        scene.collection.objects.link(marker)
        marker.parent = sword
        marker.location.z = z
    if k:
        for side in (-1,1):
            sections = []
            for x,z,h,d,paint in [(.017,.061,.005,.010,8),(.063,.066,.005,.008,8),
                                    (.084,.073,.008,.012,8),(.088,.074,.006,.010,3)]:
                sections.append(([(side*x,y*d,z+side*v*h) for y,v in oval(8)],paint,False))
            shell("Quillon", sections, sword)
    else:
        def bow(t):
            return (.008+.012*t+.047*sin(pi*t),0,-.066+.128*t)
        rod(sword,[bow(i/14) for i in range(15)],.003,trim)
        for side in (-1,1):
            points = []
            for i in range(13):
                t = i/12
                x,y,z = bow(.42+.58*t)
                points.append((x-.04*t*t,side*.026*sin(pi*t)**2,z))
            rod(sword,points,.002,trim)
    combine(sword)
    rows = []
    for z, extra, material in [(-length-.015,.001,trim),(-length-.009,.003,trim),
            (-length+.027,.003,trim),(-.895*length,.003,9 if k else 7),(-.60*length,.003,9 if k else 7),(-.126,.004,9 if k else 7),(-.125,.005,trim),(-.115,.005,wrap if not k else trim),(-.114,.004,trim),(-.08*length,.004,9 if k else 7),(-.026,.004,9 if k else 7),
            (-.024,.005,trim),(0,.005,trim),(0,.001,trim),
            (-.08*length,.001,wrap),(-.60*length,.001,wrap),(-.895*length,.001,wrap),(-length-.004,.001,wrap)]:
        t = -z/length
        taper = .30 if t >= 1 else .73 if t >= .895 else .85 if t >= .60 else 1
        band(z,width*taper+extra,.0035+extra,material,profile=oval(8))
    sheath = shell("Scabbard_"+hero, rows)
    rod(sheath,[(width+.004+.008*sin(pi*i/12),0,-.120+.005*cos(pi*i/12)) for i in range(13)],.0015,trim)
    combine(sheath)

rows = []
band(-.083, .002, .002, 4)
band(-.071, .012, .011, 4)
band(-.063, .014, .012, 4)
band(-.0555, .009, .009, 4)
grip(rows, 16)
band(.057, .021, .011, 14)
band(.065, .025, .012, 14)
band(.071, .023, .006, 14)
profile = [(1,0), (.82,.42), (.10,.82), (0,1), (-.10,.82), (-.82,.42),
           (-1,0), (-.82,-.42), (-.10,-.82), (0,-1), (.10,-.82), (.82,-.42)]
sword = shell("Sword_K2", rows)
rows = []
for z, width, depth in [(.072,.023,.0035), (.808,.017,.0035), (.992,.00005,.00002)]:
    band(z, width, depth, 11 if not rows else [12,11,13,13,11,12]*2, profile=profile)
shell("Blade", rows, sword)
for side in (-1,1):
    sections = []
    for x,z,h,d in [(.012,.063,.008,.009), (.039,.065,.005,.006),
                    (.060,.070,.0038,.004), (.075,.080,.0006,.001)]:
        sections.append(([(side*x,y*d,z+side*v*h) for y,v in oval(8)],14,False))
    shell("Quillon", sections, sword)
    sections = []
    for depth, scale in [(.008,1), (.013,.83), (.016,.32)]:
        sections.append(([(a*.008*scale,side*depth,.064-side*b*.0085*scale)
                          for a,b in oval(12)],15,False))
    shell("Stone", sections, sword)
for label, z in [("Grip",0), ("Base",.072), ("Tip",.992)]:
    marker = bpy.data.objects.new(label+"_K2", None)
    scene.collection.objects.link(marker)
    marker.parent = sword
    marker.location.z = z
combine(sword)

bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_yup=True,
                          export_vertex_color="ACTIVE", export_all_vertex_colors=True)
with out.open("rb") as stream:
    stream.seek(12)
    size, kind = struct.unpack("<II", stream.read(8))
    document = json.loads(stream.read(size))
assert len(document["materials"]) == 1 and len(document["meshes"]) == 5
assert all(len(mesh["primitives"]) == 1 for mesh in document["meshes"])
assert out.stat().st_size <= 200000
for hero in ("K", "A", "K2"):
    total = 0
    for obj in scene.objects:
        owner = obj.parent or obj
        if not owner.name.endswith("_"+hero):
            continue
        if obj.type == "EMPTY":
            print(obj.name, "glTF metres", (0, round(obj.location.z,4), 0))
        else:
            count = len(obj.data.loop_triangles)
            total += count
            x,y,z = obj.dimensions
            print(obj.name, count, "triangles, glTF XYZ metres", tuple(round(v,4) for v in (x,z,y)))
    print(hero, total, "triangles,", out.stat().st_size, "file bytes")
    assert total <= 1500
