# Set kit for the Looks (scaled to a 0.124 m hero product, base at origin): photoscanned props from
# Poly Haven (CC0) + Blender-built plinth blocks, a cloth-simulated drape, and a window-frame wall.
import bpy, math, os, sys
from mathutils import Vector
a = sys.argv[sys.argv.index("--") + 1:]
PH, OUT = a[0], a[1]

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def export(path, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_apply=True, export_yup=True)

def bounds(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi

def normalise(objs, size, axis_max=True):
    lo, hi = bounds(objs); d = hi - lo
    s = size / (max(d) if axis_max else d.z)
    for o in objs:
        o.scale *= s
    bpy.context.view_layer.update()
    lo, hi = bounds(objs)
    off = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    for o in objs: o.location -= off
    bpy.context.view_layer.update()

def mat(n):
    m = bpy.data.materials.new(n); m.use_nodes = True; return m

def box(name, sx, sy, sz, loc, bev=0.004):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object; o.name = name; o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    b = o.modifiers.new("b", "BEVEL"); b.width = bev; b.segments = 3
    o.data.materials.append(mat("Block"))
    return o

# --- photoscanned props (keep their textures)
for pid, name, size in (("namaqualand_boulder_02", "Boulder", 0.12), ("dry_branches_medium_01", "Branch", 0.34)):
    reset()
    bpy.ops.import_scene.gltf(filepath=os.path.join(PH, pid, pid + "_1k.gltf"))
    objs = [o for o in bpy.data.objects if o.type == "MESH"]
    if name == "Branch":  # scanned lying down: stand it up (longest axis → vertical)
        lo, hi = bounds(objs); d = hi - lo
        for o in [o for o in bpy.data.objects if o.parent is None]:
            if d.x >= d.y: o.rotation_euler[1] += math.pi / 2
            else: o.rotation_euler[0] += math.pi / 2
        bpy.context.view_layer.update()
    normalise(objs, size)
    export(os.path.join(OUT, name + ".glb"), objs)

# --- stacked plinth blocks: the product stands on the main block's top face (origin)
reset()
blocks = [
    box("Plinth", 0.10, 0.10, 0.06, (0, 0, -0.03)),
    box("Low", 0.16, 0.09, 0.03, (0.085, 0.035, -0.045)),
    box("Cube", 0.045, 0.045, 0.045, (-0.075, -0.045, -0.0375)),
]
export(os.path.join(OUT, "Blocks.glb"), blocks)

# --- drape: cloth dropped over a block (real folds), baked and exported without the collider
reset()
col = box("Collider", 0.12, 0.10, 0.10, (0, 0, 0.05), bev=0.01)
col.modifiers.new("c", "COLLISION")
bpy.ops.mesh.primitive_plane_add(size=1, location=(0.03, 0.0, 0.2))
bpy.ops.mesh.primitive_plane_add(size=2, location=(0, 0, 0))
floor = bpy.context.object; floor.modifiers.new("c", "COLLISION")
cloth = bpy.data.objects["Plane"]; cloth.name = "Drape"
cloth.scale = (0.42, 0.34, 1); bpy.context.view_layer.objects.active = cloth
bpy.ops.object.transform_apply(scale=True)
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.subdivide(number_cuts=40); bpy.ops.object.mode_set(mode="OBJECT")
cm = cloth.modifiers.new("cloth", "CLOTH")
cm.settings.quality = 8; cm.settings.mass = 0.3; cm.settings.bending_stiffness = 0.8  # silk-like: broad soft folds, not crumpled paper
cm.collision_settings.collision_quality = 3; cm.collision_settings.distance_min = 0.002
cm.collision_settings.use_self_collision = True
sc = bpy.context.scene; sc.frame_start = 1; sc.frame_end = 70
cm.point_cache.frame_end = 70
for f in range(1, 71): sc.frame_set(f)
bpy.ops.object.select_all(action="DESELECT"); cloth.select_set(True); bpy.context.view_layer.objects.active = cloth
bpy.ops.object.modifier_apply(modifier="cloth")
sol = cloth.modifiers.new("s", "SOLIDIFY"); sol.thickness = 0.0015
sm = cloth.modifiers.new("sm", "SMOOTH"); sm.iterations = 6
sub = cloth.modifiers.new("sub", "SUBSURF"); sub.levels = 1
bpy.ops.object.shade_smooth()
cloth.data.materials.append(mat("Drape"))
bpy.data.objects.remove(col); bpy.data.objects.remove(floor)
normalise([cloth], 0.36)  # recentre wherever the cloth settled; ~36 cm wide pile with real folds
export(os.path.join(OUT, "Drape.glb"), [cloth])

# --- window wall: frame + mullions (stands behind the product; reads as architecture against the lit backdrop)
reset()
parts = []
W, H, T = 0.62, 0.80, 0.018
for i in range(4):  # verticals
    x = -W / 2 + i * W / 3
    parts.append(box("V%d" % i, T, T, H, (x, 0, H / 2), bev=0.002))
for j in range(4):  # horizontals
    z = j * H / 3
    parts.append(box("H%d" % j, W + T, T, T, (0, 0, z), bev=0.002))
export(os.path.join(OUT, "Window.glb"), parts)
print("KIT_OK")
