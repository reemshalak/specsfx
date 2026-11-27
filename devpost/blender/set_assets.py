# Premade studio sets for the Looks: rippled water surface and a bevelled podium (exported as GLB for Lens Studio).
import bpy, math, os, sys
OUT = sys.argv[sys.argv.index("--") + 1]

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def export(path, o):
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_apply=True, export_yup=True)

def mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; return m

# water: 1.6 m disc-ish plane, concentric ripples from the product (calm centre), plus a soft cross swell
reset()
bpy.ops.mesh.primitive_grid_add(x_subdivisions=220, y_subdivisions=220, size=1.6)
w = bpy.context.object; w.name = "Water"
for v in w.data.vertices:
    x, y = v.co.x, v.co.y
    r = math.hypot(x, y)
    ring = 0.006 * math.sin(r * 95) * math.exp(-r * 2.2) * min(1, max(0, (r - 0.05) / 0.06))
    swell = 0.004 * math.sin(x * 9 + y * 4) + 0.003 * math.sin(y * 13 - x * 5)
    v.co.z = ring + swell * min(1, r / 0.3)
bpy.ops.object.shade_smooth()
w.data.materials.append(mat("Water"))
export(os.path.join(OUT, "Water.glb"), w)

# podium: low cylinder plinth, generous bevel so the rims catch a highlight line
reset()
bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=0.085, depth=0.06, location=(0, 0, -0.03))
p = bpy.context.object; p.name = "Podium"
b = p.modifiers.new("b", "BEVEL"); b.width = 0.006; b.segments = 6
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
p.data.materials.append(mat("Podium"))
export(os.path.join(OUT, "Podium.glb"), p)
print("SETS_OK")
