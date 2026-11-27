# SPECS FIZZ — "Strawberry Burst": 10 s vertical product ad, 4 shots, rendered headless.
#   Blender -b --factory-startup -P fizz_ad.py -- <outDir> [pct] [frames like 30,85 or 1-240]
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/fizz/"; PCT = int(argv[1]) if len(argv) > 1 else 100
spec = argv[2] if len(argv) > 2 else "1-240"
FRAMES = list(range(int(spec.split("-")[0]), int(spec.split("-")[1]) + 1)) if "-" in spec else [int(x) for x in spec.split(",")]
random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
    try: S.render.engine = eng; break
    except TypeError: pass
S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = 1080, 1920, PCT
S.render.fps = 24; S.frame_start, S.frame_end = 1, 240
S.eevee.taa_render_samples = 48
if hasattr(S.eevee, "use_raytracing"): S.eevee.use_raytracing = True
S.render.use_motion_blur = True
S.view_settings.view_transform = "AgX"
try: S.view_settings.look = "AgX - Punchy"
except TypeError: pass
S.render.image_settings.file_format = "PNG"

HOT, DEEP, JUICE = (1.0, 0.18, 0.42), (0.45, 0.02, 0.12), (0.95, 0.04, 0.18)
def mat(name, base=(1,1,1), metal=0.0, rough=0.3, trans=0.0, ior=1.45, emit=None, estr=0.0, coat=0.0, sss=0.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED") if m.node_tree else None
    if b is None:
        m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    i = b.inputs
    i["Base Color"].default_value = (*base, 1); i["Metallic"].default_value = metal; i["Roughness"].default_value = rough
    i["IOR"].default_value = ior; i["Transmission Weight"].default_value = trans; i["Coat Weight"].default_value = coat
    i["Subsurface Weight"].default_value = sss; i["Alpha"].default_value = alpha
    if emit: i["Emission Color"].default_value = (*emit, 1); i["Emission Strength"].default_value = estr
    if trans > 0 and hasattr(m, "use_raytrace_refraction"): m.use_raytrace_refraction = True
    return m, b
def link(o, m=None):
    if m: o.data.materials.append(m)
    return o
def obj_from_bm(name, bm, m=None, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    return link(o, m)
def key(o, path, f, v, interp="BEZIER"):
    setattr(o, path, v) if not isinstance(v, (int, float)) or path not in ("bevel_factor_end",) else None
    o.keyframe_insert(path, frame=f)

# ---------------- materials
can_m = bpy.data.materials.new("CanBody")
can_m.use_nodes = True if not can_m.node_tree else can_m.use_nodes
nt = can_m.node_tree; bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
geo = nt.nodes.new("ShaderNodeNewGeometry"); sep = nt.nodes.new("ShaderNodeSeparateXYZ")
tc = nt.nodes.new("ShaderNodeTexCoord"); ramp = nt.nodes.new("ShaderNodeValToRGB"); mr = nt.nodes.new("ShaderNodeValToRGB")
nt.links.new(tc.outputs["Object"], sep.inputs[0])
mpz = nt.nodes.new("ShaderNodeMapRange"); mpz.inputs["From Min"].default_value = 0.0; mpz.inputs["From Max"].default_value = 0.122
nt.links.new(sep.outputs["Z"], mpz.inputs["Value"])
cr = ramp.color_ramp; cr.interpolation = "CONSTANT"
cr.elements[0].position = 0.0; cr.elements[0].color = (0.8, 0.8, 0.84, 1)
for pos, col in ((0.1, (*HOT, 1)), (0.30, (1, 1, 1, 1)), (0.335, (*HOT, 1)), (0.86, (0.85, 0.85, 0.88, 1))):
    e = cr.elements.new(pos); e.color = col
cr.elements[-1].position = 0.999; cr.elements[-1].color = (0.85, 0.85, 0.88, 1)
mrr = mr.color_ramp; mrr.interpolation = "CONSTANT"
mrr.elements[0].color = (1, 1, 1, 1)
for pos, col in ((0.1, (0.55, 0.55, 0.55, 1)), (0.86, (1, 1, 1, 1))):
    e = mrr.elements.new(pos); e.color = col
nt.links.new(mpz.outputs[0], ramp.inputs[0]); nt.links.new(mpz.outputs[0], mr.inputs[0])
nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"]); nt.links.new(mr.outputs["Color"], bsdf.inputs["Metallic"])
bsdf.inputs["Roughness"].default_value = 0.17; bsdf.inputs["Coat Weight"].default_value = 0.7
lid_m, _ = mat("Lid", (0.82, 0.82, 0.86), metal=1, rough=0.22)
ink_m, _ = mat("Ink", (1, 1, 1), rough=0.3, coat=0.5)
drop_m, _ = mat("Water", (1, 1, 1), rough=0.0, trans=1.0, ior=1.33)
berry_m, _ = mat("Strawberry", (0.78, 0.02, 0.06), rough=0.22, coat=0.8, sss=0.25)
seed_m, _ = mat("Seed", (0.95, 0.78, 0.25), rough=0.4)
leaf_m, _ = mat("Leaf", (0.06, 0.42, 0.08), rough=0.45, sss=0.2)
ice_m, _ = mat("Ice", (0.92, 0.97, 1.0), rough=0.06, trans=1.0, ior=1.31)
juice_m, _ = mat("Juice", JUICE, rough=0.04, coat=1.0, sss=0.4, emit=(1, 0.1, 0.3), estr=0.25)
floor_m, _ = mat("Sweep", HOT, rough=0.55)
title_m, _ = mat("Title", (1, 1, 1), emit=(1, 1, 1), estr=2.5)

# ---------------- the can (lathe profile)
prof = [(0.0, 0.004), (0.024, 0.0005), (0.029, 0.003), (0.0325, 0.012), (0.033, 0.02), (0.033, 0.104), (0.0295, 0.114), (0.0272, 0.1185), (0.0278, 0.1215), (0.026, 0.1222), (0.0, 0.1205)]
bm = bmesh.new(); prev = None; vs = []
for r, z in prof: vs.append(bm.verts.new((r, 0, z)))
for a, b in zip(vs, vs[1:]): bm.edges.new((a, b))
bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=96, use_merge=True)
can = obj_from_bm("Can", bm, can_m)
bpy.ops.mesh.primitive_cylinder_add(radius=0.026, depth=0.0015, location=(0, 0, 0.1215), vertices=64)
lid = link(bpy.context.object, lid_m); lid.parent = can
bpy.ops.mesh.primitive_cube_add(size=1, location=(0.006, 0, 0.1228)); tab = link(bpy.context.object, lid_m)
tab.scale = (0.016, 0.009, 0.0008); tab.parent = can
# brand text wrapped around the can
def wrap_text(body, size, z, depth=0.00035, R=0.0331, extr=0.0002, m=ink_m):
    bpy.ops.object.text_add(); t = bpy.context.object; t.data.body = body; t.data.size = size
    t.data.align_x = "CENTER"; t.data.extrude = extr; bpy.ops.object.convert(target="MESH"); t = bpy.context.object
    for v in t.data.vertices:
        x, y, zz = v.co; th = x / R; rr = R + depth + zz * 0 + (y if False else 0)
        rr = R + depth + (extr + v.co.z) * 0.5
        v.co = Vector((rr * math.sin(th), -rr * math.cos(th), z + y))
    t.data.materials.clear(); t.data.materials.append(m); t.parent = can; return t
wrap_text("SPECS", 0.021, 0.064); wrap_text("FIZZ", 0.021, 0.043); wrap_text("STRAWBERRY  BURST", 0.0055, 0.031)
# cold condensation beads
bm = bmesh.new()
for i in range(420):
    th = random.uniform(0, math.tau); z = random.uniform(0.016, 0.104); r = random.choice((0.0004, 0.0006, 0.0008, 0.0011, 0.0016))
    m_ = bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=r)
    n = Vector((math.sin(th), -math.cos(th), 0))
    for v in m_["verts"]:
        local = v.co.copy(); radial = local.dot(Vector((0, -1, 0)))
        v.co = Matrix.Rotation(th, 4, "Z") @ Vector((local.x, local.y * 0.45, local.z * 1.15)) + n * 0.0332 + Vector((0, 0, z))
beads = obj_from_bm("Beads", bm, drop_m); beads.parent = can
# a drip that runs down
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.0019, segments=16, ring_count=10); drip = link(bpy.context.object, drop_m)
drip.scale = (1, 0.5, 1.6); drip.parent = can; bpy.ops.object.shade_smooth()
th0 = math.radians(-14); drip.rotation_euler = (0, 0, th0)
for f, z in ((1, 0.098), (48, 0.06)):
    drip.location = (0.0335 * math.sin(th0), -0.0335 * math.cos(th0), z); drip.keyframe_insert("location", frame=f)

# ---------------- ingredients
def strawberry():
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=20, radius=0.012)
    for v in bm.verts:
        v.co.z *= 1.2
        if v.co.z < 0: f = 1 + (v.co.z / 0.0144) * 0.55; v.co.x *= f; v.co.y *= f
        v.co += v.co.normalized() * random.uniform(-0.0003, 0.0003)
    o = obj_from_bm("Strawberry", bm, berry_m)
    sb = bmesh.new()
    for i in range(70):
        th = random.uniform(0, math.tau); zz = random.uniform(-0.013, 0.011)
        rr = 0.012 * math.sqrt(max(0.02, 1 - (zz / 0.0144) ** 2)) * (1 + min(0, zz / 0.0144) * 0.55)
        m_ = bmesh.ops.create_uvsphere(sb, u_segments=6, v_segments=4, radius=0.0007)
        for v in m_["verts"]: v.co.z *= 1.6; v.co = Matrix.Rotation(th, 4, "Z") @ v.co + Vector((rr * math.cos(th), rr * math.sin(th), zz))
    s = obj_from_bm("Seeds", sb, seed_m); s.parent = o
    lb = bmesh.new(); c = lb.verts.new((0, 0, 0.0148)); ring = []
    for k in range(10):
        a = k / 10 * math.tau; rad = 0.0125 if k % 2 == 0 else 0.004
        ring.append(lb.verts.new((rad * math.cos(a), rad * math.sin(a), 0.0128 + (0.002 if k % 2 == 0 else 0))))
    for k in range(10): lb.faces.new((c, ring[k], ring[(k + 1) % 10]))
    l = obj_from_bm("Leaf", lb, leaf_m); l.parent = o
    return o
def ice():
    bpy.ops.mesh.primitive_cube_add(size=0.016); o = link(bpy.context.object, ice_m)
    bv = o.modifiers.new("b", "BEVEL"); bv.width = 0.0022; bv.segments = 4; bpy.ops.object.shade_smooth(); return o

flyers = []
for i in range(16):
    o = strawberry() if i % 3 else ice()
    d = Vector((random.uniform(-1, 1), random.uniform(-0.8, 1.0), random.uniform(-0.3, 0.9))).normalized()
    end = d * random.uniform(0.07, 0.13) + Vector((0, 0.02, 0.07))
    o.location = Vector((0, 0.01, 0.06)); o.scale = (0.2, 0.2, 0.2); o.keyframe_insert("location", frame=52); o.keyframe_insert("scale", frame=52)
    o.location = Vector((0, 0.01, 0.06)) + (end - Vector((0, 0.01, 0.06))) * 0.8; o.scale = (1, 1, 1)
    o.keyframe_insert("location", frame=58); o.keyframe_insert("scale", frame=58)  # fast burst…
    o.location = end; o.keyframe_insert("location", frame=104)  # …then slow motion
    o.location = end + d * 0.03 + Vector((0, 0, 0.01)); o.keyframe_insert("location", frame=240)
    r0 = Vector((random.uniform(-3, 3), random.uniform(-3, 3), random.uniform(-3, 3)))
    o.rotation_euler = (0, 0, 0); o.keyframe_insert("rotation_euler", frame=52)
    o.rotation_euler = r0; o.keyframe_insert("rotation_euler", frame=240)
    flyers.append(o)

# juice ribbons spiralling round the can
for k in range(3):
    cd = bpy.data.curves.new("Ribbon%d" % k, "CURVE"); cd.dimensions = "3D"; sp = cd.splines.new("BEZIER")
    n = 9; sp.bezier_points.add(n - 1); ph = k * math.tau / 3
    for i, p in enumerate(sp.bezier_points):
        t = i / (n - 1); a = ph + t * math.tau * 1.25; r = 0.047 + 0.012 * math.sin(t * 5 + k)
        p.co = (r * math.cos(a), r * math.sin(a), 0.005 + t * 0.15); p.handle_left_type = p.handle_right_type = "AUTO"
    cd.bevel_depth = 0.0032 + 0.001 * k; cd.bevel_resolution = 6; cd.use_fill_caps = True
    ro = bpy.data.objects.new("Ribbon%d" % k, cd); S.collection.objects.link(ro); ro.data.materials.append(juice_m)
    cd.bevel_factor_start = 0.0; cd.bevel_factor_end = 0.0; cd.keyframe_insert("bevel_factor_end", frame=50 + k * 3)
    cd.bevel_factor_end = 1.0; cd.keyframe_insert("bevel_factor_end", frame=84 + k * 4)
    cd.bevel_factor_start = 0.0; cd.keyframe_insert("bevel_factor_start", frame=100)
    cd.bevel_factor_start = 1.0; cd.keyframe_insert("bevel_factor_start", frame=124)

# can motion: macro still → spin up with ease → drops into juice → packshot hero
can.rotation_euler = (0, 0, math.radians(-25)); can.keyframe_insert("rotation_euler", frame=1)
can.rotation_euler = (0, 0, math.radians(-5)); can.keyframe_insert("rotation_euler", frame=48)
can.rotation_euler = (math.radians(8), 0, math.radians(320)); can.keyframe_insert("rotation_euler", frame=60)
can.rotation_euler = (math.radians(10), 0, math.radians(355)); can.keyframe_insert("rotation_euler", frame=104)
can.rotation_euler = (0, 0, math.radians(360)); can.keyframe_insert("rotation_euler", frame=112)
can.location = (0, 0, 0.0); can.keyframe_insert("location", frame=104)
# shot 3 happens on the splash set (x = 1.0): the can falls in
POOL = Vector((1.0, 0, 0))
can.location = POOL + Vector((0, 0, 0.16)); can.keyframe_insert("location", frame=109)
can.location = POOL + Vector((0, 0, -0.01)); can.keyframe_insert("location", frame=121)
can.location = POOL + Vector((0, 0, 0.0)); can.keyframe_insert("location", frame=168)
can.location = (0, 0, 0.0); can.keyframe_insert("location", frame=169); can.keyframe_insert("location", frame=240)
can.rotation_euler = (0, 0, math.radians(372)); can.keyframe_insert("rotation_euler", frame=169)
can.rotation_euler = (0, 0, math.radians(392)); can.keyframe_insert("rotation_euler", frame=240)
for fc in can.animation_data.action.fcurves if hasattr(can.animation_data.action, "fcurves") else []:
    for kp in fc.keyframe_points:
        if kp.co.x in (104, 109, 168, 169): kp.interpolation = "CONSTANT"

# ---------------- splash set: pool + crown + droplets
bpy.ops.mesh.primitive_plane_add(size=0.8, location=POOL); pool = link(bpy.context.object, juice_m)
bpy.ops.object.modifier_add(type="SUBSURF"); pool.modifiers[-1].subdivision_type = "SIMPLE"; pool.modifiers[-1].levels = 6; pool.modifiers[-1].render_levels = 6
wv = pool.modifiers.new("ripple", "WAVE"); wv.height = 0.006; wv.width = 0.035; wv.speed = 0.012; wv.time_offset = 120; wv.narrowness = 1.2
wv.start_position_object = None; wv.use_normal = False; wv.damping_time = 60; wv.falloff_radius = 0.35
wv.start_position_x, wv.start_position_y = 0, 0
bpy.ops.object.shade_smooth()
crown = []
for i in range(26):
    a = i / 26 * math.tau; rr = 0.047
    bpy.ops.mesh.primitive_cone_add(radius1=0.0055, radius2=0.0012, depth=0.05, vertices=12, location=POOL + Vector((rr * math.cos(a), rr * math.sin(a), 0.0)))
    sp = link(bpy.context.object, juice_m); bpy.ops.object.shade_smooth()
    sp.rotation_euler = (math.radians(-22) * math.sin(0), 0, 0)
    sp.rotation_euler = (0, math.radians(18), a); sp.rotation_euler.rotate_axis("Z", 0)
    sp.rotation_mode = "ZYX"; sp.rotation_euler = (0, math.radians(20), a)
    h = random.uniform(0.6, 1.25)
    sp.scale = (1, 1, 0.01); sp.keyframe_insert("scale", frame=120)
    sp.scale = (1, 1, h); sp.keyframe_insert("scale", frame=130)
    sp.scale = (1, 1, h * 1.05); sp.keyframe_insert("scale", frame=150)
    sp.scale = (1, 1, 0.01); sp.keyframe_insert("scale", frame=166)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.0028, segments=16, ring_count=10); tip = link(bpy.context.object, juice_m); bpy.ops.object.shade_smooth()
    base = POOL + Vector((rr * math.cos(a), rr * math.sin(a), 0))
    outv = Vector((math.cos(a), math.sin(a), 0))
    tip.location = base; tip.keyframe_insert("location", frame=121)
    tip.location = base + outv * 0.02 + Vector((0, 0, 0.05 * h)); tip.keyframe_insert("location", frame=131)
    tip.location = base + outv * 0.06 + Vector((0, 0, 0.075 * h + random.uniform(0, 0.02))); tip.keyframe_insert("location", frame=158)
    tip.location = base + outv * 0.08 + Vector((0, 0, -0.01)); tip.keyframe_insert("location", frame=168)
bpy.ops.mesh.primitive_circle_add(radius=0.03, fill_type="NGON", location=POOL + Vector((0, 0, 0.001))); em = bpy.context.object
ps = em.modifiers.new("spray", "PARTICLE_SYSTEM").particle_system.settings
ps.count = 260; ps.frame_start = 120; ps.frame_end = 124; ps.lifetime = 60; ps.normal_factor = 0.9; ps.factor_random = 0.45
ps.effector_weights.gravity = 0.28; ps.render_type = "OBJECT"; ps.particle_size = 1.0; ps.size_random = 0.6
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.0018, segments=12, ring_count=8, location=(9, 9, -9)); dd = link(bpy.context.object, juice_m)
ps.instance_object = dd; em.visible_camera = False

# ---------------- studio: pink sweep, pink world, hard rims
bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, -0.02)); link(bpy.context.object, floor_m)
S.world = bpy.data.worlds.new("W")
wn = S.world.node_tree if S.world.node_tree else None
if wn is None: S.world.use_nodes = True; wn = S.world.node_tree
wn.nodes["Background"].inputs[0].default_value = (*HOT, 1); wn.nodes["Background"].inputs[1].default_value = 0.55
def area(name, loc, look, size, power, col=(1, 1, 1), sy=None):
    bpy.ops.object.light_add(type="AREA", location=loc); l = bpy.context.object; l.name = name
    l.data.energy = power; l.data.color = col; l.data.shape = "RECTANGLE"; l.data.size = size; l.data.size_y = sy or size
    d = Vector(look) - Vector(loc); l.rotation_euler = d.to_track_quat("-Z", "Y").to_euler(); return l
for base in (Vector((0, 0, 0)), POOL):
    area("Key", base + Vector((-0.25, -0.35, 0.4)), base + Vector((0, 0, 0.06)), 0.35, 28)
    area("RimL", base + Vector((-0.22, 0.25, 0.12)), base + Vector((0, 0, 0.07)), 0.03, 26, sy=0.4)
    area("RimR", base + Vector((0.22, 0.25, 0.12)), base + Vector((0, 0, 0.07)), 0.03, 26, sy=0.4)
    area("Top", base + Vector((0, 0.05, 0.45)), base + Vector((0, 0, 0)), 0.2, 10, (1, 0.85, 0.9))

# ---------------- packshot title
def title(body, size, loc, f0):
    bpy.ops.object.text_add(location=loc, rotation=(math.radians(90), 0, 0)); t = bpy.context.object
    t.data.body = body; t.data.size = size; t.data.align_x = "CENTER"; t.data.extrude = 0.0015; t.data.materials.append(title_m)
    t.scale = (0.001, 0.001, 0.001); t.keyframe_insert("scale", frame=f0)
    t.scale = (1.08, 1.08, 1.08); t.keyframe_insert("scale", frame=f0 + 7); t.scale = (1, 1, 1); t.keyframe_insert("scale", frame=f0 + 11)
    return t
title("SPECS FIZZ", 0.032, (0, -0.06, 0.16), 184)
title("strawberry burst  ·  planned in SpecsFX", 0.0068, (0, -0.06, -0.008), 194)

# ---------------- four cameras, cut by markers
def cam(name, lens, fstop, focus, keys):
    bpy.ops.object.camera_add(); c = bpy.context.object; c.name = name; c.data.lens = lens
    c.data.dof.use_dof = True; c.data.dof.focus_object = focus; c.data.dof.aperture_fstop = fstop
    bpy.ops.object.empty_add(); aim = bpy.context.object; aim.name = name + "Aim"
    tt = c.constraints.new("TRACK_TO"); tt.target = aim
    for f, loc, at in keys:
        c.location = loc; c.keyframe_insert("location", frame=f); aim.location = at; aim.keyframe_insert("location", frame=f)
    return c
c1 = cam("C1_macro", 100, 1.6, beads, [(1, (0.05, -0.12, 0.085), (0.0, 0, 0.07)), (48, (-0.045, -0.115, 0.06), (0.0, 0, 0.055))])
c2 = cam("C2_burst", 40, 3.2, can, [(49, (0.0, -0.36, 0.09), (0, 0, 0.075)), (108, (0.03, -0.3, 0.11), (0, 0, 0.08))])
c3 = cam("C3_splash", 32, 4.0, can, [(109, POOL + Vector((0.06, -0.28, 0.05)), POOL + Vector((0, 0, 0.05))), (168, POOL + Vector((-0.04, -0.25, 0.04)), POOL + Vector((0, 0, 0.04)))])
c4 = cam("C4_pack", 45, 3.5, can, [(169, (0.0, -0.42, 0.075), (0, 0, 0.075)), (240, (0.0, -0.36, 0.075), (0, 0, 0.075))])
for f, c in ((1, c1), (49, c2), (109, c3), (169, c4)):
    mk = S.timeline_markers.new(c.name, frame=f); mk.camera = c
S.camera = c1

bpy.ops.wm.save_as_mainfile(filepath=OUT.rstrip("/") + "/fizz_ad.blend")
for f in FRAMES:
    S.frame_set(f); S.render.filepath = OUT + "f%04d.png" % f
    bpy.ops.render.render(write_still=True)
print("DONE", FRAMES[0], FRAMES[-1])
