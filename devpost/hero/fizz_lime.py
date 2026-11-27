# SPECS FIZZ — "Lime Burst": 10 s vertical product ad (4 shots), scanned fruit + real fluid splash.
#   Blender -b --factory-startup -P fizz_lime.py -- <outDir> [pct] [frames "30,85" or "1-240"]
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Matrix
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/fizz/"; PCT = int(argv[1]) if len(argv) > 1 else 100
spec = argv[2] if len(argv) > 2 else "1-240"
FRAMES = list(range(int(spec.split("-")[0]), int(spec.split("-")[1]) + 1)) if "-" in spec else [int(x) for x in spec.split(",")]
HERE = os.path.dirname(os.path.abspath(__file__)); ASSETS = os.path.join(HERE, "assets"); CACHE = os.path.join(OUT, "fluid_cache")
random.seed(5)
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

EMERALD, LIME, LEMON = (0.02, 0.55, 0.22), (0.55, 1.0, 0.05), (1.0, 0.85, 0.05)
def nodes(m):
    if not m.node_tree: m.use_nodes = True
    return m.node_tree
def mat(name, base=(1,1,1), metal=0.0, rough=0.3, trans=0.0, ior=1.45, emit=None, estr=0.0, coat=0.0, sss=0.0):
    m = bpy.data.materials.new(name); b = next(n for n in nodes(m).nodes if n.type == "BSDF_PRINCIPLED"); i = b.inputs
    i["Base Color"].default_value = (*base, 1); i["Metallic"].default_value = metal; i["Roughness"].default_value = rough
    i["IOR"].default_value = ior; i["Transmission Weight"].default_value = trans; i["Coat Weight"].default_value = coat
    i["Subsurface Weight"].default_value = sss
    if emit: i["Emission Color"].default_value = (*emit, 1); i["Emission Strength"].default_value = estr
    if trans > 0 and hasattr(m, "use_raytrace_refraction"): m.use_raytrace_refraction = True
    return m
def link(o, m=None):
    if m: o.data.materials.append(m)
    return o
def obj_from_bm(name, bm, m=None, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    return link(o, m)

# ---------------- can label: dark green body, lime band, silver ends (by height)
can_m = bpy.data.materials.new("CanBody"); nt = nodes(can_m); bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
tc = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(tc.outputs["Object"], sep.inputs[0])
mz = nt.nodes.new("ShaderNodeMapRange"); mz.inputs["From Max"].default_value = 0.122; nt.links.new(sep.outputs["Z"], mz.inputs["Value"])
def ramp(stops, out_to):
    r = nt.nodes.new("ShaderNodeValToRGB"); cr = r.color_ramp; cr.interpolation = "CONSTANT"
    cr.elements[0].position = 0; cr.elements[0].color = stops[0][1]
    for p, c in stops[1:]: e = cr.elements.new(p); e.color = c
    nt.links.new(mz.outputs[0], r.inputs[0]); nt.links.new(r.outputs["Color"], out_to); return r
SIL = (0.8, 0.8, 0.83, 1); GRN = (0.01, 0.16, 0.05, 1)
ramp([(0, SIL), (0.1, GRN), (0.25, (*LIME, 1)), (0.315, (*LEMON, 1)), (0.33, GRN), (0.86, SIL)], bsdf.inputs["Base Color"])
ramp([(0, (1, 1, 1, 1)), (0.1, (0.35, 0.35, 0.35, 1)), (0.86, (1, 1, 1, 1))], bsdf.inputs["Metallic"])
bsdf.inputs["Roughness"].default_value = 0.16; bsdf.inputs["Coat Weight"].default_value = 0.8
lid_m = mat("Lid", (0.82, 0.82, 0.86), metal=1, rough=0.2)
ink_m = mat("Ink", (1, 1, 1), rough=0.25, coat=0.6)
ink2_m = mat("Ink2", LIME, rough=0.3, emit=LIME, estr=0.3)
drop_m = mat("Water", (1, 1, 1), rough=0.0, trans=1.0, ior=1.33)
ice_m = mat("Ice", (0.9, 1.0, 0.95), rough=0.05, trans=1.0, ior=1.31)
juice_m = mat("Juice", (0.35, 0.78, 0.02), rough=0.0, trans=0.92, ior=1.34, coat=1.0)
title_m = mat("Title", (1, 1, 1), emit=(1, 1, 1), estr=3.0)
sub_m = mat("Sub", LIME, emit=LIME, estr=2.0)

# ---------------- can
prof = [(0.0, 0.004), (0.024, 0.0005), (0.029, 0.003), (0.0325, 0.012), (0.033, 0.02), (0.033, 0.104), (0.0295, 0.114), (0.0272, 0.1185), (0.0278, 0.1215), (0.026, 0.1222), (0.0, 0.1205)]
bm = bmesh.new(); vs = [bm.verts.new((r, 0, z)) for r, z in prof]
for a, b in zip(vs, vs[1:]): bm.edges.new((a, b))
bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=96, use_merge=True)
can = obj_from_bm("Can", bm, can_m)
bpy.ops.mesh.primitive_cylinder_add(radius=0.026, depth=0.0015, location=(0, 0, 0.1215), vertices=64); link(bpy.context.object, lid_m).parent = can
bpy.ops.mesh.primitive_cube_add(size=1, location=(0.006, 0, 0.1228)); t = link(bpy.context.object, lid_m); t.scale = (0.016, 0.009, 0.0008); t.parent = can
def wrap_text(body, size, z, m, R=0.0331, extr=0.00025, center_deg=0):
    bpy.ops.object.text_add(); t = bpy.context.object; t.data.body = body; t.data.size = size; t.data.align_x = "CENTER"
    t.data.extrude = extr; t.data.space_character = 1.05; bpy.ops.object.convert(target="MESH"); t = bpy.context.object
    for v in t.data.vertices:
        x, y, zz = v.co; th = x / R + math.radians(center_deg); rr = R + 0.0003 + (zz + extr)
        v.co = Vector((rr * math.sin(th), -rr * math.cos(th), z + y))
    t.data.materials.clear(); t.data.materials.append(m); t.parent = can
    for p in t.data.polygons: p.use_smooth = False
    return t
wrap_text("SPECS", 0.024, 0.07, ink_m); wrap_text("FIZZ", 0.024, 0.046, ink_m); wrap_text("LIME  ·  LEMON", 0.0062, 0.0425 - 0.006, sub_m)
wrap_text("SPARKLING", 0.0048, 0.0905, ink2_m)
bm = bmesh.new()
for i in range(300):
    th = random.uniform(0, math.tau); z = random.uniform(0.016, 0.104); r = random.choice((0.0003, 0.0005, 0.0007, 0.001, 0.0014))
    m_ = bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=r); n = Vector((math.sin(th), -math.cos(th), 0))
    for v in m_["verts"]: v.co = Matrix.Rotation(th, 4, "Z") @ Vector((v.co.x, v.co.y * 0.45, v.co.z * 1.15)) + n * 0.0332 + Vector((0, 0, z))
beads = obj_from_bm("Beads", bm, drop_m); beads.parent = can

# ---------------- scanned fruit (Poly Haven, CC0) + cut halves
def import_gltf(path):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path)
    o = [x for x in set(bpy.data.objects) - before if x.type == "MESH"][0]
    for x in set(bpy.data.objects) - before:
        if x is not o and x.type != "MESH": pass
    o.parent = None; o.location = (0, 0, 0); o.rotation_euler = (0, 0, 0)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS"); o.location = (0, 0, 0); o.hide_render = True; o.hide_viewport = True
    return o
def punch(o, sat=1.35, val=1.05):
    for m in o.data.materials:
        nt = nodes(m); b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"); ln = b.inputs["Base Color"].links
        if not ln: continue
        src = ln[0].from_socket; hs = nt.nodes.new("ShaderNodeHueSaturation"); hs.inputs["Saturation"].default_value = sat; hs.inputs["Value"].default_value = val
        nt.links.new(src, hs.inputs["Color"]); nt.links.new(hs.outputs["Color"], b.inputs["Base Color"]); b.inputs["Coat Weight"].default_value = 0.5
lime_src = import_gltf(os.path.join(ASSETS, "food_lime_01/food_lime_01.gltf"))
lemon_src = import_gltf(os.path.join(ASSETS, "lemon/lemon.gltf"))
punch(lime_src, 1.5, 1.0); punch(lemon_src, 1.4, 1.08)
def cut_mat(name, flesh, rind):
    m = bpy.data.materials.new(name); nt = nodes(m); b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tc = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(tc.outputs["Object"], sep.inputs[0])
    rad = nt.nodes.new("ShaderNodeVectorMath"); rad.operation = "LENGTH"
    cx = nt.nodes.new("ShaderNodeCombineXYZ"); nt.links.new(sep.outputs["X"], cx.inputs["X"]); nt.links.new(sep.outputs["Y"], cx.inputs["Y"])
    nt.links.new(cx.outputs[0], rad.inputs[0])
    ang = nt.nodes.new("ShaderNodeMath"); ang.operation = "ARCTAN2"; nt.links.new(sep.outputs["Y"], ang.inputs[0]); nt.links.new(sep.outputs["X"], ang.inputs[1])
    seg = nt.nodes.new("ShaderNodeMath"); seg.operation = "MULTIPLY"; seg.inputs[1].default_value = 10 / math.tau * 1.0; nt.links.new(ang.outputs[0], seg.inputs[0])
    fr = nt.nodes.new("ShaderNodeMath"); fr.operation = "PINGPONG"; fr.inputs[1].default_value = 0.5; nt.links.new(seg.outputs[0], fr.inputs[0])
    line = nt.nodes.new("ShaderNodeMath"); line.operation = "LESS_THAN"; line.inputs[1].default_value = 0.05; nt.links.new(fr.outputs[0], line.inputs[0])
    rr = nt.nodes.new("ShaderNodeValToRGB"); c = rr.color_ramp; c.interpolation = "LINEAR"
    c.elements[0].position = 0.0; c.elements[0].color = (0.95, 0.97, 0.85, 1)
    e = c.elements.new(0.12); e.color = (*flesh, 1); e = c.elements.new(0.78); e.color = (*flesh, 1)
    e = c.elements.new(0.84); e.color = (0.96, 0.98, 0.88, 1); c.elements[-1].position = 0.92; c.elements[-1].color = (*rind, 1)
    mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs["From Max"].default_value = 0.031; nt.links.new(rad.outputs["Value"], mr.inputs["Value"])
    nt.links.new(mr.outputs[0], rr.inputs[0])
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"; nt.links.new(line.outputs[0], mix.inputs["Factor"])
    nt.links.new(rr.outputs["Color"], mix.inputs[6]); mix.inputs[7].default_value = (0.95, 0.97, 0.88, 1)
    nt.links.new(mix.outputs[2], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.12; b.inputs["Subsurface Weight"].default_value = 0.6; b.inputs["Coat Weight"].default_value = 0.8
    nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 900; bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.25
    nt.links.new(nz.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return m
lime_cut = cut_mat("LimeCut", (0.62, 0.86, 0.22), (0.12, 0.42, 0.05))
lemon_cut = cut_mat("LemonCut", (1.0, 0.86, 0.25), (0.95, 0.72, 0.05))
def make(src, half, cutm):
    o = src.copy(); o.data = src.data.copy(); S.collection.objects.link(o); o.hide_render = False; o.hide_viewport = False
    if half:
        bm = bmesh.new(); bm.from_mesh(o.data)
        r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True)
        edges = [e for e in r["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        f = bmesh.ops.contextual_create(bm, geom=edges)
        nm = len(o.data.materials); o.data.materials.append(cutm)
        for face in f["faces"]: face.material_index = nm; face.smooth = False
        bm.to_mesh(o.data); bm.free()
        # map the cut face so its object coords run in the cut plane (x→axis): rotate mesh so cut faces +Z
        o.data.transform(Matrix.Rotation(math.radians(-90), 4, "Y"))
    return o
flyers = []
kinds = [(lime_src, True, lime_cut), (lemon_src, True, lemon_cut), (lime_src, False, None), (lemon_src, False, None)]
for i in range(15):
    if i % 5 == 4:
        bpy.ops.mesh.primitive_cube_add(size=0.02); o = link(bpy.context.object, ice_m)
        bv = o.modifiers.new("b", "BEVEL"); bv.width = 0.003; bv.segments = 4; bpy.ops.object.shade_smooth()
    else:
        src, half, cm = kinds[i % 4]; o = make(src, half, cm)
    s0 = random.uniform(0.75, 1.0)
    d = Vector((random.uniform(-1, 1), random.uniform(-0.6, 1.0), random.uniform(-0.5, 0.9))).normalized()
    end = d * random.uniform(0.09, 0.16) + Vector((0, 0.03, 0.06)); c0 = Vector((0, 0.01, 0.06))
    o.location = c0; o.scale = (0.15, 0.15, 0.15); o.keyframe_insert("location", frame=52); o.keyframe_insert("scale", frame=52)
    o.location = c0 + (end - c0) * 0.82; o.scale = (s0, s0, s0); o.keyframe_insert("location", frame=57); o.keyframe_insert("scale", frame=57)
    o.location = end; o.keyframe_insert("location", frame=104)
    o.location = end + d * 0.025 + Vector((0, 0, 0.008)); o.keyframe_insert("location", frame=240)
    r0 = Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1))) * 2.4
    o.rotation_euler = r0 * 0.2; o.keyframe_insert("rotation_euler", frame=52); o.rotation_euler = r0; o.keyframe_insert("rotation_euler", frame=240)
    flyers.append(o)

# ---------------- can motion
def kf(o, f, loc=None, rot=None):
    if loc is not None: o.location = loc; o.keyframe_insert("location", frame=f)
    if rot is not None: o.rotation_euler = [math.radians(a) for a in rot]; o.keyframe_insert("rotation_euler", frame=f)
POOL = Vector((3.0, 0, 0))
kf(can, 1, (0, 0, 0), (0, 0, -25)); kf(can, 48, (0, 0, 0), (0, 0, -8))
kf(can, 49, (0, 0, 0.0), (14, -6, -8)); kf(can, 58, (0, 0, 0.0), (14, -6, 300)); kf(can, 104, (0, 0, 0.0), (16, -8, 345)); kf(can, 108, None, (16, -8, 352))
kf(can, 109, POOL + Vector((0, 0, 0.2)), (4, 0, 352)); kf(can, 118, POOL + Vector((0, 0, -0.03)), (2, 0, 360)); kf(can, 168, POOL + Vector((0, 0, -0.035)), (0, 0, 362))
kf(can, 169, (0, 0, 0.0), (12, -10, 372)); kf(can, 240, (0, 0, 0.012), (12, -10, 388))
ad = can.animation_data.action
for fc in getattr(ad, "fcurves", []):
    for kp in fc.keyframe_points:
        if int(kp.co.x) in (48, 108, 168): kp.interpolation = "CONSTANT"
        if int(kp.co.x) == 52 or int(kp.co.x) == 49: kp.interpolation = "LINEAR"

# ---------------- splash set: real liquid (Mantaflow) with the can as effector
bpy.ops.mesh.primitive_cube_add(size=1, location=POOL + Vector((0, 0, 0.09))); dom = bpy.context.object; dom.name = "Splash"
dom.scale = (0.4, 0.4, 0.34)
fm = dom.modifiers.new("Fluid", "FLUID"); fm.fluid_type = "DOMAIN"; d = fm.domain_settings
d.domain_type = "LIQUID"; d.resolution_max = 128; d.use_mesh = True; d.mesh_scale = 2; d.cache_directory = CACHE; d.cache_type = "ALL"
d.cache_frame_start, d.cache_frame_end = 105, 170; d.time_scale = 0.45; d.use_spray_particles = False
dom.data.materials.append(juice_m)
bpy.ops.mesh.primitive_cube_add(size=1, location=POOL + Vector((0, 0, -0.045))); pool = bpy.context.object; pool.scale = (0.39, 0.39, 0.08)
pf = pool.modifiers.new("Fluid", "FLUID"); pf.fluid_type = "FLOW"; pf.flow_settings.flow_type = "LIQUID"; pf.flow_settings.flow_behavior = "GEOMETRY"
pool.hide_render = True
bpy.ops.mesh.primitive_cylinder_add(radius=0.034, depth=0.124, location=(0, 0, 0.061)); eff = bpy.context.object; eff.parent = can
em = eff.modifiers.new("Fluid", "FLUID"); em.fluid_type = "EFFECTOR"; em.effector_settings.use_effector = True; em.effector_settings.subframes = 2
eff.hide_render = True
# endless juice surface around the domain (a frame with a hole the size of the domain)
bm = bmesh.new(); H, O_, Z = 0.195, 3.0, -0.005
for (x0, x1, y0, y1) in ((-O_, O_, H, O_), (-O_, O_, -O_, -H), (-O_, -H, -H, H), (H, O_, -H, H)):
    vv = [bm.verts.new((POOL.x + x, POOL.y + y, Z)) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]; bm.faces.new(vv)
far = obj_from_bm("JuiceFar", bm, juice_m)
need_bake = any(105 <= f <= 170 for f in FRAMES) and not os.path.isdir(os.path.join(CACHE, "mesh"))
if need_bake:
    os.makedirs(CACHE, exist_ok=True)
    with bpy.context.temp_override(object=dom, active_object=dom, selected_objects=[dom]):
        print("BAKE", bpy.ops.fluid.bake_all())

# ---------------- void with an emerald glow, hard lights
S.world = bpy.data.worlds.new("W"); wn = nodes(S.world); wn.nodes["Background"].inputs[0].default_value = (0.0, 0.02, 0.01, 1); wn.nodes["Background"].inputs[1].default_value = 1.0
def glow(loc):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=(math.radians(90), 0, 0)); g = bpy.context.object; g.scale = (7, 7, 1)
    m = bpy.data.materials.new("Glow"); nt = nodes(m)
    for n in list(nt.nodes): nt.nodes.remove(n)
    o = nt.nodes.new("ShaderNodeOutputMaterial"); e = nt.nodes.new("ShaderNodeEmission"); tc = nt.nodes.new("ShaderNodeTexCoord")
    gr = nt.nodes.new("ShaderNodeTexGradient"); gr.gradient_type = "SPHERICAL"; mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (5.5, 5.5, 5.5)
    r = nt.nodes.new("ShaderNodeValToRGB"); c = r.color_ramp; c.elements[0].color = (0, 0.01, 0.005, 1); c.elements[1].position = 0.75; c.elements[1].color = (0.05, 0.75, 0.3, 1)
    e2 = c.elements.new(0.4); e2.color = (0.0, 0.22, 0.08, 1)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"]); nt.links.new(mp.outputs[0], gr.inputs[0]); nt.links.new(gr.outputs["Fac"], r.inputs[0])
    nt.links.new(r.outputs["Color"], e.inputs["Color"]); e.inputs["Strength"].default_value = 1.6; nt.links.new(e.outputs[0], o.inputs[0])
    g.data.materials.append(m)
# camera sees an emerald vignette; lighting sees near-black (no green wash)
wn.nodes.clear() if False else None
for n in list(wn.nodes): wn.nodes.remove(n)
wo = wn.nodes.new("ShaderNodeOutputWorld"); bg = wn.nodes.new("ShaderNodeBackground"); dark = wn.nodes.new("ShaderNodeBackground")
dark.inputs[0].default_value = (0.01, 0.02, 0.015, 1); dark.inputs[1].default_value = 1.0
lp = wn.nodes.new("ShaderNodeLightPath"); mx = wn.nodes.new("ShaderNodeMixShader")
tcw = wn.nodes.new("ShaderNodeTexCoord"); mpw = wn.nodes.new("ShaderNodeMapping"); mpw.inputs["Location"].default_value = (-0.5, -0.42, 0); mpw.inputs["Scale"].default_value = (1.5, 0.95, 1)
grw = wn.nodes.new("ShaderNodeTexGradient"); grw.gradient_type = "SPHERICAL"; rw = wn.nodes.new("ShaderNodeValToRGB"); cw = rw.color_ramp
cw.elements[0].color = (0.0, 0.012, 0.006, 1); cw.elements[1].position = 0.85; cw.elements[1].color = (0.06, 0.62, 0.26, 1); e = cw.elements.new(0.35); e.color = (0.0, 0.16, 0.06, 1)
wn.links.new(tcw.outputs["Window"], mpw.inputs["Vector"]); wn.links.new(mpw.outputs[0], grw.inputs[0]); wn.links.new(grw.outputs["Fac"], rw.inputs[0])
wn.links.new(rw.outputs["Color"], bg.inputs[0]); bg.inputs[1].default_value = 1.0
wn.links.new(lp.outputs["Is Camera Ray"], mx.inputs[0]); wn.links.new(dark.outputs[0], mx.inputs[1]); wn.links.new(bg.outputs[0], mx.inputs[2]); wn.links.new(mx.outputs[0], wo.inputs[0])
def area(name, loc, look, size, power, col=(1, 1, 1), sy=None):
    bpy.ops.object.light_add(type="AREA", location=loc); l = bpy.context.object; l.name = name
    l.data.energy = power; l.data.color = col; l.data.shape = "RECTANGLE"; l.data.size = size; l.data.size_y = sy or size
    l.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); return l
for base in (Vector((0, 0, 0)), POOL):
    area("Key", base + Vector((-0.3, -0.32, 0.34)), base + Vector((0, 0, 0.07)), 0.12, 22)
    area("RimL", base + Vector((-0.2, 0.22, 0.12)), base + Vector((0, 0, 0.07)), 0.02, 34, (0.75, 1, 0.55), sy=0.45)
    area("RimR", base + Vector((0.2, 0.22, 0.12)), base + Vector((0, 0, 0.07)), 0.02, 34, (1, 1, 1), sy=0.45)
    area("Top", base + Vector((0, 0.0, 0.42)), base + Vector((0, 0, 0)), 0.18, 9, (0.85, 1, 0.85))
sweep = area("Sweep", (-0.2, -0.22, 0.1), (0, 0, 0.06), 0.012, 5, (1, 1, 1), sy=0.3)
sweep.keyframe_insert("location", frame=1); sweep.location = (0.2, -0.22, 0.1); sweep.keyframe_insert("location", frame=48)

# ---------------- packshot titles
def title(body, size, loc, f0, m):
    bpy.ops.object.text_add(location=loc, rotation=(math.radians(90), 0, 0)); t = bpy.context.object
    t.data.body = body; t.data.size = size; t.data.align_x = "CENTER"; t.data.extrude = 0.0012; t.data.space_character = 1.1; t.data.materials.append(m)
    t.scale = (0.001,) * 3; t.keyframe_insert("scale", frame=f0)
    t.scale = (1.06,) * 3; t.keyframe_insert("scale", frame=f0 + 6); t.scale = (1,) * 3; t.keyframe_insert("scale", frame=f0 + 10)
title("SPECS FIZZ", 0.03, (0, -0.07, -0.03), 182, title_m)
title("LIME  ·  LEMON  ·  ZERO SUGAR", 0.0068, (0, -0.07, -0.043), 190, sub_m)
title("planned on Specs  ·  rendered with SpecsFX", 0.0048, (0, -0.07, -0.055), 198, title_m)

# ---------------- cameras + cuts
def cam(name, lens, fstop, focus, keys, roll=0):
    bpy.ops.object.camera_add(); c = bpy.context.object; c.name = name; c.data.lens = lens
    c.data.dof.use_dof = True; c.data.dof.focus_object = focus; c.data.dof.aperture_fstop = fstop; c.data.clip_start = 0.004
    bpy.ops.object.empty_add(); aim = bpy.context.object; tt = c.constraints.new("TRACK_TO"); tt.target = aim
    for f, loc, at in keys:
        c.location = loc; c.keyframe_insert("location", frame=f); aim.location = at; aim.keyframe_insert("location", frame=f)
    return c
bpy.ops.object.empty_add(location=(0, -0.034, 0.07)); fpt = bpy.context.object
c1 = cam("C1", 85, 4.0, fpt, [(1, (0.08, -0.21, 0.11), (0.0, 0, 0.075)), (48, (-0.07, -0.2, 0.085), (0.0, 0, 0.065))])
c2 = cam("C2", 38, 3.5, can, [(49, (0.02, -0.4, 0.1), (0, 0.02, 0.075)), (108, (0.05, -0.33, 0.12), (0, 0.02, 0.08))])
c3 = cam("C3", 30, 5.0, can, [(109, POOL + Vector((0.07, -0.3, 0.075)), POOL + Vector((0, 0, 0.06))), (168, POOL + Vector((-0.03, -0.26, 0.06)), POOL + Vector((0, 0, 0.05)))])
c4 = cam("C4", 45, 4.0, can, [(169, (0.0, -0.52, 0.05), (0, 0, 0.045)), (240, (0.0, -0.45, 0.05), (0, 0, 0.045))])
for f, c in ((1, c1), (49, c2), (109, c3), (169, c4)):
    mk = S.timeline_markers.new(c.name, frame=f); mk.camera = c
S.camera = c1
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "fizz_lime.blend"))
for f in FRAMES:
    S.frame_set(f); S.render.filepath = os.path.join(OUT, "f%04d.png" % f)
    bpy.ops.render.render(write_still=True)
print("DONE", FRAMES[0], FRAMES[-1])
