# SpecsFX hero shot — "Aurora Mist" perfume commercial, rendered headless:
#   Blender -b -P perfume_hero.py -- <outDir> [scale%] [frameStart frameEnd]
import bpy, bmesh, math, random, sys
from mathutils import Vector
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/hero/"
PCT = int(argv[1]) if len(argv) > 1 else 100
F0, F1 = (int(argv[2]), int(argv[3])) if len(argv) > 3 else (1, 168)
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
    try: S.render.engine = eng; break
    except TypeError: pass
S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = 1920, 1080, PCT
S.render.fps = 24; S.frame_start, S.frame_end = 1, 168
S.eevee.taa_render_samples = 40
for a, v in (("use_raytracing", True), ("use_shadows", True)):
    if hasattr(S.eevee, a): setattr(S.eevee, a, v)
if hasattr(S.eevee, "ray_tracing_options"): S.eevee.ray_tracing_options.resolution_scale = '1'
S.render.use_motion_blur = True
S.view_settings.view_transform = "AgX"
try: S.view_settings.look = "AgX - Punchy"
except TypeError: pass
S.render.image_settings.file_format = "PNG"
S.render.filepath = OUT

def mat(name, base=(1,1,1), metal=0.0, rough=0.3, trans=0.0, ior=1.45, emit=None, estr=0.0, alpha=1.0, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*base, 1); b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough; b.inputs["IOR"].default_value = ior
    b.inputs["Transmission Weight"].default_value = trans; b.inputs["Alpha"].default_value = alpha
    b.inputs["Coat Weight"].default_value = coat
    if emit: b.inputs["Emission Color"].default_value = (*emit, 1); b.inputs["Emission Strength"].default_value = estr
    if trans > 0 and hasattr(m, "use_raytrace_refraction"): m.use_raytrace_refraction = True
    if alpha < 1 and hasattr(m, "surface_render_method"): m.surface_render_method = "BLENDED"
    return m, b

def add(obj, m=None):
    if m: obj.data.materials.append(m)
    return obj

def rounded_box(name, size, bevel, m):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.name = name
    o.scale = size; bpy.ops.object.transform_apply(scale=True)
    bv = o.modifiers.new("bv", "BEVEL"); bv.width = bevel; bv.segments = 8
    bpy.ops.object.shade_smooth(); return add(o, m)

# ---------- palette: pink / lavender / teal
PINK, LAV, TEAL = (1.0, 0.22, 0.58), (0.5, 0.32, 1.0), (0.08, 0.78, 0.74)
glass, _ = mat("Glass", (0.92, 0.95, 1.0), rough=0.0, ior=1.5, alpha=0.32, coat=1.0)
glass.surface_render_method = "DITHERED"
liquid, _ = mat("Liquid", (1.0, 0.12, 0.45), rough=0.08, coat=1.0, emit=(1.0, 0.18, 0.52), estr=0.5)
gold, _ = mat("Gold", (1.0, 0.78, 0.45), metal=1.0, rough=0.18)
chrome, _ = mat("Chrome", (0.95, 0.95, 0.97), metal=1.0, rough=0.06)
drop_m, _ = mat("Water", (1, 1, 1), rough=0.0, trans=1.0, ior=1.33)
mist_m, _ = mat("Mist", (1.0, 0.85, 0.95), rough=1.0, emit=(1.0, 0.8, 0.95), estr=1.2, alpha=0.28)
pearl, _ = mat("Pedestal", (0.95, 0.82, 0.9), rough=0.18, coat=1.0)
floor_m, _ = mat("Floor", (0.2, 0.1, 0.26), rough=0.25, coat=0.8)

# backdrop: emissive gradient, melted by depth of field
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 1.6, 0.9), rotation=(math.radians(90), 0, 0))
bd = bpy.context.object; bd.scale = (3.2, 2.0, 1)
bm_ = bpy.data.materials.new("Backdrop"); bm_.use_nodes = True; nt = bm_.node_tree
for n in list(nt.nodes): nt.nodes.remove(n)
out = nt.nodes.new("ShaderNodeOutputMaterial"); em = nt.nodes.new("ShaderNodeEmission")
tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping"); gr = nt.nodes.new("ShaderNodeTexGradient")
cr = nt.nodes.new("ShaderNodeValToRGB"); em.inputs["Strength"].default_value = 1.8
mp.inputs["Rotation"].default_value[2] = math.radians(35); mp.inputs["Location"].default_value[0] = 0.15
cr.color_ramp.elements[0].color = (*TEAL, 1); cr.color_ramp.elements[1].color = (*PINK, 1)
e = cr.color_ramp.elements.new(0.5); e.color = (*LAV, 1)
nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"]); nt.links.new(mp.outputs[0], gr.inputs[0])
nt.links.new(gr.outputs["Fac"], cr.inputs[0]); nt.links.new(cr.outputs["Color"], em.inputs["Color"]); nt.links.new(em.outputs[0], out.inputs[0])
bd.data.materials.append(bm_)

bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0)); add(bpy.context.object, floor_m)
bpy.ops.mesh.primitive_cylinder_add(radius=0.085, depth=0.03, location=(0, 0, 0.015), vertices=96)
ped = bpy.context.object; bv = ped.modifiers.new("bv", "BEVEL"); bv.width = 0.004; bv.segments = 4
bpy.ops.object.shade_smooth(); add(ped, pearl)

# ---------- the bottle (parented so it can turn as one)
bpy.ops.object.empty_add(location=(0, 0, 0.03)); root = bpy.context.object; root.name = "Bottle"
body = rounded_box("BottleBody", (0.085, 0.042, 0.105), 0.012, glass); body.location = (0, 0, 0.0525)
juice = rounded_box("Juice", (0.073, 0.03, 0.078), 0.008, liquid); juice.location = (0, 0, 0.045)
bpy.ops.mesh.primitive_cylinder_add(radius=0.011, depth=0.012, location=(0, 0, 0.111), vertices=64)
collar = add(bpy.context.object, chrome); bpy.ops.object.shade_smooth()
bpy.ops.mesh.primitive_cylinder_add(radius=0.019, depth=0.034, location=(0, 0, 0.134), vertices=96)
cap = add(bpy.context.object, gold); cap.name = "Cap"; bv = cap.modifiers.new("bv", "BEVEL"); bv.width = 0.003; bv.segments = 4
bpy.ops.object.shade_smooth()
for o in (body, juice, collar, cap): o.parent = root
# beads of water on the glass (one mesh, many drops)
bm = bmesh.new()
for i in range(170):
    side = random.choice((-1, 1)) if random.random() < 0.2 else -1  # mostly front face
    x = random.uniform(-0.036, 0.036); z = random.uniform(0.012, 0.095); r = random.choice((0.0007, 0.001, 0.0014, 0.002, 0.0028))
    y = side * 0.0212
    m = bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=r)
    for v in m["verts"]: v.co.y *= 0.45; v.co += Vector((x, y, z + (0.0 if r < 0.0025 else -0.002)))
me = bpy.data.meshes.new("Beads"); bm.to_mesh(me); bm.free()
beads = bpy.data.objects.new("Beads", me); S.collection.objects.link(beads); beads.data.materials.append(drop_m)
for p in beads.data.polygons: p.use_smooth = True
beads.parent = root
root.rotation_euler[2] = math.radians(-14); root.keyframe_insert("rotation_euler", frame=1)
root.rotation_euler[2] = math.radians(10); root.keyframe_insert("rotation_euler", frame=168)
# pump press
cap.keyframe_insert("location", frame=52); cap.location.z -= 0.004; cap.keyframe_insert("location", frame=57)
cap.keyframe_insert("location", frame=70); cap.location.z += 0.004; cap.keyframe_insert("location", frame=78)

# ---------- mist burst from the nozzle
bpy.ops.mesh.primitive_ico_sphere_add(radius=1, subdivisions=2, location=(5, 5, -5)); puff = bpy.context.object; puff.name = "MistPuff"
add(puff, mist_m); bpy.ops.object.shade_smooth()
bpy.ops.mesh.primitive_circle_add(radius=0.0025, fill_type="NGON", location=(0.02, 0, 0.165), rotation=(0, math.radians(90), 0))
em_o = bpy.context.object; em_o.name = "Nozzle"; em_o.parent = root; em_o.location = (0.02, 0, 0.135)
ps = em_o.modifiers.new("mist", "PARTICLE_SYSTEM").particle_system.settings
ps.count = 2600; ps.frame_start = 56; ps.frame_end = 72; ps.lifetime = 90; ps.lifetime_random = 0.5
ps.emit_from = "FACE"; ps.normal_factor = 0.55; ps.factor_random = 0.16; ps.tangent_factor = 0.0
ps.object_align_factor = (0.0, -0.08, 0.0); ps.damping = 0.05
ps.effector_weights.gravity = 0.0; ps.drag_factor = 0.55; ps.brownian_factor = 0.02
ps.render_type = "OBJECT"; ps.instance_object = puff; ps.particle_size = 0.0022; ps.size_random = 0.7
ps.display_method = "DOT"

# ---------- slow-motion droplets drifting through frame
for i in range(34):
    r = random.uniform(0.0015, 0.006)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=24, ring_count=16)
    d = add(bpy.context.object, drop_m); bpy.ops.object.shade_smooth()
    p0 = Vector((random.uniform(-0.3, 0.3), random.uniform(-0.18, 0.25), random.uniform(0.0, 0.3)))
    if abs(p0.x) < 0.07 and abs(p0.y) < 0.05: p0.x += 0.12
    d.location = p0; d.keyframe_insert("location", frame=1)
    d.location = p0 + Vector((random.uniform(-0.02, 0.02), 0, random.uniform(0.02, 0.06))); d.keyframe_insert("location", frame=168)
    d.scale = (1, 1, 1.12)

# ---------- light: soft key + teal/pink rims + strip reflections
def area(name, loc, rot, size, power, col, shape="RECTANGLE", sy=None):
    bpy.ops.object.light_add(type="AREA", location=loc, rotation=[math.radians(a) for a in rot])
    l = bpy.context.object; l.name = name; l.data.energy = power; l.data.color = col
    l.data.shape = shape; l.data.size = size; l.data.size_y = sy or size; return l
area("Key", (-0.45, -0.5, 0.6), (55, 0, -40), 0.5, 40, (1, 0.96, 0.98))
area("RimTeal", (-0.35, 0.35, 0.25), (70, 0, -140), 0.08, 30, TEAL, sy=0.6)
area("RimPink", (0.35, 0.35, 0.25), (70, 0, 140), 0.08, 30, PINK, sy=0.6)
area("Top", (0, 0, 0.7), (0, 0, 0), 0.3, 18, LAV)
for sx in ():  # tall white strips that draw clean lines down the glass
    bpy.ops.mesh.primitive_plane_add(size=1, location=(sx * 0.42, 0.05, 0.2), rotation=(0, math.radians(90), math.radians(sx * 25)))
    st = bpy.context.object; st.scale = (0.22, 0.04, 1); st.visible_camera = False
    sm, sb = mat("Strip" + str(sx), (0, 0, 0), emit=(1, 1, 1), estr=9.0); st.data.materials.append(sm)
S.world = bpy.data.worlds.new("W"); S.world.use_nodes = True
S.world.node_tree.nodes["Background"].inputs[0].default_value = (0.03, 0.02, 0.05, 1)

# ---------- camera: slow push-in with a little orbit, shallow focus on the bottle
bpy.ops.object.camera_add(); cam = bpy.context.object; S.camera = cam
cam.data.lens = 55; cam.data.dof.use_dof = True; cam.data.dof.focus_object = body; cam.data.dof.aperture_fstop = 2.2
tt = cam.constraints.new("TRACK_TO"); bpy.ops.object.empty_add(location=(0.01, 0, 0.085)); aim = bpy.context.object; aim.location.z = 0.1; tt.target = aim
cam.location = (0.2, -0.9, 0.17); cam.keyframe_insert("location", frame=1)
cam.location = (-0.08, -0.6, 0.12); cam.keyframe_insert("location", frame=168)
for fc in (cam.animation_data.action.fcurves if hasattr(cam.animation_data.action, "fcurves") else []):
    for k in fc.keyframe_points: k.interpolation = "BEZIER"

bpy.ops.wm.save_as_mainfile(filepath=OUT.rstrip("/") + "/perfume_hero.blend")
for f in range(F0, F1 + 1):
    S.frame_set(f); S.render.filepath = OUT + "f%04d.png" % f
    bpy.ops.render.render(write_still=True)
print("DONE", F0, F1)
