"""Make a returned capture model (e.g. a Tripo3D GLB) Lens-ready and drop it into the project.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/prepare_captured_glb.py -- \
      <in.glb> <project>/Assets/Captured/Captured_Object.glb [max_tris=12000] [tex=1024] [laptop]

"laptop": also splits an open laptop into "Base" and "Lid_<deg>" (faces above the deck go to the lid), turns
it so the hinge runs along X at the back (-Z), puts the lid's origin on the hinge and writes its opening angle
in the name, so SpecsFX's "lid opens" ritual can close it flat and swing it open.

Joins nothing and keeps materials; decimates to max_tris and resizes every image to tex px so the
Lens stays under its 25 MB budget. Centres the model on its base (feet at y=0) — SpecsFX scales it.
"""
import sys, os
import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
src, dst = os.path.abspath(argv[0]), os.path.abspath(argv[1])
max_tris = int(argv[2]) if len(argv) > 2 else 12000
tex = int(argv[3]) if len(argv) > 3 else 1024
laptop = len(argv) > 4 and argv[4] == "laptop"

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]

def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)

total = sum(tris(o) for o in meshes)
if total > max_tris:
    r = max_tris / total
    for o in meshes:
        m = o.modifiers.new("dec", "DECIMATE")
        m.ratio = r
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=m.name)

for img in bpy.data.images:
    if img.size[0] > tex or img.size[1] > tex:
        s = tex / max(img.size)
        img.scale(max(1, int(img.size[0] * s)), max(1, int(img.size[1] * s)))
        img.pack()

# base at origin
import mathutils
pts = [o.matrix_world @ mathutils.Vector(c) for o in meshes for c in o.bound_box]
mn = mathutils.Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
mx = mathutils.Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
off = mathutils.Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
for o in bpy.context.scene.objects:
    if o.parent is None:
        o.location -= off

if laptop:
    import bmesh, math
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = ob.data
    zs = [v.co.z for v in me.vertices]
    z0, z1 = min(zs), max(zs)
    deck = z0 + 0.12 * (z1 - z0)  # top of the base slab
    lid_f = [f for f in me.polygons if f.center.z > deck]
    base_f = [f for f in me.polygons if f.center.z <= deck]
    cen = lambda fs: mathutils.Vector([sum(f.center[k] for f in fs) / max(1, len(fs)) for k in range(3)])
    lc, bc = cen(lid_f), cen(base_f)
    back = mathutils.Vector((lc.x - bc.x, lc.y - bc.y, 0))
    back = back.normalized() if back.length > 1e-6 else mathutils.Vector((0, 1, 0))
    # turn the model so "back" (where the lid stands) is Blender +Y (= Lens -Z after the glTF Y-up swap)
    ang = math.atan2(back.x, back.y)
    me.transform(mathutils.Matrix.Rotation(ang, 4, "Z"))
    me.update()
    lid_f = [f for f in me.polygons if f.center.z > deck]
    ys = [v.co.y for f in [p for p in me.polygons if p.center.z <= deck] for v in [me.vertices[i] for i in f.vertices]]
    hinge = mathutils.Vector((0, max(ys) if ys else 0, deck))
    # opening angle: the lid's tilt from the deck plane (90 = upright), from its vertical extent vs depth
    lv = [me.vertices[i].co for f in lid_f for i in f.vertices]
    top_z = max(v.z for v in lv) if lv else deck + 1
    h = top_z - deck
    lo = [v for v in lv if v.z < deck + 0.2 * h] or lv
    hi = [v for v in lv if v.z > top_z - 0.2 * h] or lv
    dy = sum(v.y for v in hi) / len(hi) - sum(v.y for v in lo) / len(lo)
    dz = sum(v.z for v in hi) / len(hi) - sum(v.z for v in lo) / len(lo)
    open_deg = int(round(90 + math.degrees(math.atan2(dy, max(1e-6, dz)))))
    open_deg = max(80, min(140, open_deg))
    for v in me.vertices:
        v.select = False
    for e in me.edges:
        e.select = False
    for f in me.polygons:
        f.select = f.center.z > deck
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.separate(type="SELECTED")
    bpy.ops.object.mode_set(mode="OBJECT")
    lid = [o for o in bpy.context.selected_objects if o is not ob][0]
    ob.name, lid.name = "Base", "Lid_%d" % open_deg
    # lid origin on the hinge, parented to the base
    bpy.context.scene.cursor.location = hinge
    bpy.context.view_layer.objects.active = lid
    bpy.ops.object.select_all(action="DESELECT")
    lid.select_set(True)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    lid.parent = ob
    lid.matrix_parent_inverse = ob.matrix_world.inverted()
    print("laptop split: deck z=%.3f, hinge y=%.3f, lid open %d deg, lid faces %d" % (deck, hinge.y, open_deg, len(lid.data.polygons)))

os.makedirs(os.path.dirname(dst), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_image_format="JPEG", export_jpeg_quality=88)
print("captured glb: %d -> %d tris, textures <= %d px, %.2f MB -> %s" % (
    total, sum(tris(o) for o in bpy.context.scene.objects if o.type == "MESH"), tex, os.path.getsize(dst) / 1e6, dst))
