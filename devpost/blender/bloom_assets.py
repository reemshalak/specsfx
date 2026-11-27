# Builds the Blush Bloom premade assets (lipstick hero, petal, satin cloth) and exports GLBs for Lens Studio.
import bpy, bmesh, math, os, sys
from mathutils import Vector
OUT = sys.argv[sys.argv.index("--") + 1]

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def mat(name, rgb, metal, rough):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rough
    return m

def srgb(h):
    h = h.lstrip("#"); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

def cyl(name, r, z0, z1, m, seg=96, bevel=0.0015):
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=z1 - z0, location=(0, 0, (z0 + z1) / 2))
    o = bpy.context.object; o.name = name; o.data.materials.append(m)
    if bevel:
        bv = o.modifiers.new("b", "BEVEL"); bv.width = bevel; bv.segments = 4; bv.limit_method = "ANGLE"
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    return o

def export(path, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_apply=True, export_yup=True)

# ---------------- lipstick (0.12 m tall, base at origin)
reset()
gold = mat("Gold", srgb("#e2b46a"), 1.0, 0.18)
goldBrushed = mat("GoldBrushed", srgb("#c99a52"), 1.0, 0.32)
pink = mat("LipPink", srgb("#e23a78"), 0.0, 0.28)
black = mat("Lacquer", srgb("#120a0e"), 0.0, 0.12)
parts = [
    cyl("Base", 0.0105, 0.0, 0.052, goldBrushed),
    cyl("Band", 0.0108, 0.048, 0.056, gold),
    cyl("Lacquer", 0.0102, 0.056, 0.064, black),
    cyl("Sleeve", 0.0092, 0.064, 0.086, gold),
]
# bullet with the classic slanted tip
b = cyl("Bullet", 0.0078, 0.084, 0.124, pink, bevel=0)
bm = bmesh.new(); bm.from_mesh(b.data)
geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
n = Vector((0, 0.9, 1)).normalized()
bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, 0.007), plane_no=n, clear_outer=True)  # mesh-local: origin is the bullet centre
bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
bm.to_mesh(b.data); bm.free()
bv = b.modifiers.new("b", "BEVEL"); bv.width = 0.0012; bv.segments = 5; bv.limit_method = "ANGLE"
# ring groove detail on the base
for z in (0.008, 0.044):
    cyl("Groove%.3f" % z, 0.01065, z, z + 0.0012, gold, bevel=0.0003)
objs = list(bpy.data.objects)
export(os.path.join(OUT, "Lipstick.glb"), objs)

# ---------------- petal (rose-like: broad rounded blade, shallow cup, tip rolls back; ~4 cm)
reset()
bpy.ops.mesh.primitive_grid_add(x_subdivisions=18, y_subdivisions=22, size=1)
p = bpy.context.object; p.name = "Petal"
for v in p.data.vertices:
    x, y = v.co.x * 2, v.co.y + 0.5            # x -1..1, y 0..1 base→tip
    w = (math.sin(math.pi * (0.08 + 0.92 * y)) ** 0.45) * (0.35 + 0.65 * math.sqrt(y))  # wedge base → round top
    w *= 1 - 0.12 * math.exp(-((x * w) ** 2) * 40) * (y > 0.9)  # tiny notch at the top
    v.co.x = x * w * 0.019
    v.co.y = y * 0.042
    v.co.z = (x * w) ** 2 * 0.0035 - max(0, y - 0.75) ** 2 * 0.03  # shallow cup, rim rolls back
bpy.ops.object.shade_smooth()
sol = p.modifiers.new("s", "SOLIDIFY"); sol.thickness = 0.0003
p.data.materials.append(mat("Petal", srgb("#f2588f"), 0.0, 0.5))
export(os.path.join(OUT, "Petal.glb"), [p])

# ---------------- satin cloth (1.6 m square, soft diagonal folds)
reset()
bpy.ops.mesh.primitive_grid_add(x_subdivisions=160, y_subdivisions=160, size=1.6)
s = bpy.context.object; s.name = "Satin"
for v in s.data.vertices:
    x, y = v.co.x, v.co.y
    u = x * 0.8 + y * 0.6
    h = 0.03 * math.sin(u * 11) + 0.018 * math.sin(u * 23 + y * 5) + 0.008 * math.sin(x * 37 - y * 19) + 0.01 * math.sin(y * 7 - x * 3)
    r = math.hypot(x, y)
    v.co.z = h * min(1, max(0, (r - 0.08) / 0.25))  # flat under the product
bpy.ops.object.shade_smooth()
s.data.materials.append(mat("Satin", srgb("#7a0f3a"), 0.0, 0.22))
export(os.path.join(OUT, "Satin.glb"), [s])
print("BLOOM_OK")
