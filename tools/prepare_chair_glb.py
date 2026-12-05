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
# Face-aware repaint: rasterise every UV triangle, call it fabric or gold by the texels it covers, then
# repaint the texels under fabric faces that are not fabric-coloured (atlas gaps between seat islands,
# Tripo's baked pale seams / specks) from fabric colour only, and give them velvet roughness. Without this
# they render as pale-grey, metallic blotches on the seat.
H, Wd = gold.shape
cov_f = np.zeros((H, Wd), bool)
cov_g = np.zeros((H, Wd), bool)
for o in meshes:
    me = o.data
    me.calc_loop_triangles()
    uvl = me.uv_layers.active.data
    zs = [v.co.z for v in me.vertices]
    above = min(zs) + 0.45 * (max(zs) - min(zs))  # the cage ends at the seat's underside: faces above are upholstery
    for lt in me.loop_triangles:
        uv = np.array([uvl[li].uv[:] for li in lt.loops], np.float64) * [Wd, H] - 0.5
        x0, y0 = np.floor(uv.min(0) - 3.5).astype(int)
        x1, y1 = np.ceil(uv.max(0) + 3.5).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, Wd - 1), min(y1, H - 1)
        if x1 < x0 or y1 < y0:
            continue
        ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        (ax, ay), (bx, by), (cx, cy) = uv
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9:
            continue
        l1 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / den
        l2 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / den
        l3 = 1 - l1 - l2
        # inside, with ~3 px margin (bilinear / mip footprint at the island edge)
        tol = 3.0 / max(1.0, np.sqrt(abs(den)))
        ins = (l1 >= -tol) & (l2 >= -tol) & (l3 >= -tol)
        if not ins.any():
            continue
        sub = (slice(y0, y1 + 1), slice(x0, x1 + 1))
        nfab, ngold = (fabric[sub] & ins).sum(), (gold[sub] & ins).sum()
        if nfab >= ngold or min(me.vertices[vi].co.z for vi in lt.vertices) > above:
            cov_f[sub] |= ins
        else:
            cov_g[sub] |= ins
# greyed fabric (blue-ish grey film Tripo bakes where the seat meets the arms) is not clean fabric colour
clean = fabric & (bl < 0.22 * r)
fix = cov_f & ~clean
fabcol = bleed(b.copy(), clean.copy(), 60)
b = np.where(fix[..., None], fabcol, b)
fabric = clean | fix
gold = gold & ~fabric
print("chair texture: %d texels under fabric faces repainted" % fix.sum())
# texels no face uses (gaps between islands) are padding whatever their colour: refilled from the nearest used
# texel, so texture filtering / mips never pull a pale seam into the seat
used = cov_f | cov_g
if os.environ.get("CHAIR_DEBUG"):
    for nm, msk in (("used", used), ("usedflip", used[::-1])):
        print("chair debug %s: fabric covered %.2f, gold covered %.2f, padding covered %.2f" % (nm, (fabric & msk).sum() / fabric.sum(), (gold & msk).sum() / gold.sum(), (~(fabric | gold) & msk).sum() / max(1, (~(fabric | gold)).sum())))
fabric, gold = fabric & used, gold & used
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
