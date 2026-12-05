"""The captured red lounge chair (Tripo3D GLB) → Lens-ready Assets/Captured/Captured_Chair.glb.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/prepare_chair_glb.py -- \
      <tripo_chair.glb> <project>/Assets/Captured/Captured_Chair.glb [max_tris=12000] [cage=0.74]

On top of tools/prepare_captured_glb.py (decimate, centre on the base):
- textures: the atlas islands are bled into the grey padding before downsizing (no grey blotches on the
  cushion), base colour 1024 px, roughness/metal + normal 512 px
- material: fabric (red) matte velvet — roughness 0.93, metal 0; the cage (gold) brushed brass — roughness
  0.32, metal 0.9
- shape: the cage below the seat is shortened to `cage` of its height, so the chair reads low and wide like
  the photographed one (Tripo lifts the seat a little high)
"""
import sys, os
import bpy, mathutils
import numpy as np

argv = sys.argv[sys.argv.index("--") + 1:]
src, dst = os.path.abspath(argv[0]), os.path.abspath(argv[1])
max_tris = int(argv[2]) if len(argv) > 2 else 12000
cage = float(argv[3]) if len(argv) > 3 else 0.74

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
total = sum(tris(o) for o in meshes)
for o in meshes:
    if total > max_tris:
        m = o.modifiers.new("dec", "DECIMATE")
        m.ratio = max_tris / total
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# ---- shape: shorten the cage (everything below the seat's underside) ----
for o in meshes:
    zs = [v.co.z for v in o.data.vertices]
    z0, z1 = min(zs), max(zs)
    seat = z0 + 0.43 * (z1 - z0)
    for v in o.data.vertices:
        if v.co.z < seat:
            v.co.z = seat - (seat - v.co.z) * cage
    o.data.update()

# ---- textures ----
def arr(img):
    a = np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4)
    return a

def put(img, a):
    img.pixels.foreach_set(a.astype(np.float32).ravel())
    img.update()
    img.pack()

def bleed(col, valid, iters=40):
    for _ in range(iters):
        if valid.all():
            break
        acc = np.zeros_like(col)
        cnt = np.zeros(valid.shape, np.float32)
        for d in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            sv = np.roll(valid, d, (0, 1))
            acc += np.roll(col, d, (0, 1)) * sv[..., None]
            cnt += sv
        new = (~valid) & (cnt > 0)
        col[new] = acc[new] / cnt[new][:, None]
        valid = valid | new
    return col

imgs = {("base" if "basecolor" in i.name else "rm" if "_rm" in i.name else "normal" if "normal" in i.name else "other"): i for i in bpy.data.images if i.size[0] > 0}
base, rm, nrm = imgs["base"], imgs["rm"], imgs["normal"]
W = 2048
for im in (base, rm, nrm):
    if im.size[0] > W:
        im.scale(W, W)
b = arr(base)
r, g, bl = b[..., 0], b[..., 1], b[..., 2]
fabric = (r > 0.30) & (r > g * 1.35) & (r > bl * 1.6)
gold = (~fabric) & (r > 0.45) & (g > 0.30) & (bl < g * 0.85)
valid = fabric | gold
print("chair texture: fabric %.1f%%, gold %.1f%%, padding %.1f%%" % (fabric.mean() * 100, gold.mean() * 100, (~valid).mean() * 100))
b = bleed(b, valid.copy())
# labels follow the bled colour
lab = bleed(np.stack([fabric.astype(np.float32)] * 4, -1), valid.copy())[..., 0] > 0.5
put(base, b)
m = arr(rm)
m[..., 0] = 1.0                      # occlusion: none
m[..., 1] = np.where(lab, 0.93, 0.32)  # roughness: matte fabric, brushed brass
m[..., 2] = np.where(lab, 0.0, 0.9)    # metal
put(rm, m)
base.scale(1024, 1024); base.pack()
rm.scale(512, 512); rm.pack()
nrm.scale(512, 512); nrm.pack()

# ---- centre on the base (feet at 0) ----
pts = [o.matrix_world @ mathutils.Vector(c) for o in meshes for c in o.bound_box]
mn = mathutils.Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
mx = mathutils.Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
off = mathutils.Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
for o in bpy.context.scene.objects:
    if o.parent is None:
        o.location -= off
size = mx - mn
os.makedirs(os.path.dirname(dst), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_image_format="JPEG", export_jpeg_quality=88)
print("chair glb: %d -> %d tris, size %.1f x %.1f x %.1f (w x d x h), %.2f MB -> %s" % (
    total, sum(tris(o) for o in meshes), size.x, size.y, size.z, os.path.getsize(dst) / 1e6, dst))
