"""Make a returned capture model (e.g. a Tripo3D GLB) Lens-ready and drop it into the project.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/prepare_captured_glb.py -- \
      <in.glb> <project>/Assets/Captured/Captured_Object.glb [max_tris=12000] [tex=1024]

Joins nothing and keeps materials; decimates to max_tris and resizes every image to tex px so the
Lens stays under its 25 MB budget. Centres the model on its base (feet at y=0) — SpecsFX scales it.
"""
import sys, os
import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
src, dst = os.path.abspath(argv[0]), os.path.abspath(argv[1])
max_tris = int(argv[2]) if len(argv) > 2 else 12000
tex = int(argv[3]) if len(argv) > 3 else 1024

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

os.makedirs(os.path.dirname(dst), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_image_format="JPEG", export_jpeg_quality=88)
print("captured glb: %d -> %d tris, textures <= %d px, %.2f MB -> %s" % (
    total, sum(tris(o) for o in meshes), tex, os.path.getsize(dst) / 1e6, dst))
