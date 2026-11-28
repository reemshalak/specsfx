"""Ref-style lipstick hero (anchor: 5TD1Hv8xgsc) — square satin rose-gold case, coral bullet with angled tip,
tone-on-tone pink sweep, window-gobo light. Headless:
  /Applications/Blender.app/Contents/MacOS/Blender -b --python devpost/blender/lipstick_hero.py -- OUT.png [yaw_deg] [mode]
mode: "full" (set + product) | "product" (transparent bg, product only, for Lens image cards) | "plate" (set only)
"""
import bpy, bmesh, math, sys
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/lipstick.png"
YAW = float(argv[1]) if len(argv) > 1 else 25.0
MODE = argv[2] if len(argv) > 2 else "full"

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def mat(name, color, rough, metal=0.0, coat=0.0, sss=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if coat:
        b.inputs["Coat Weight"].default_value = coat
        b.inputs["Coat Roughness"].default_value = 0.08
    if sss:
        b.inputs["Subsurface Weight"].default_value = sss
        b.inputs["Subsurface Radius"].default_value = (0.6, 0.2, 0.15)
    return m


def box(name, sx, sy, sz, z0, bevel, m):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    o.name = name
    o.scale = (sx, sy, sz)
    o.location = (0, 0, z0 + sz / 2)
    bpy.ops.object.transform_apply(scale=True)
    bv = o.modifiers.new("bv", "BEVEL")
    bv.width = bevel
    bv.segments = 6
    bv.limit_method = "NONE"
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return o


# --- materials (cgi-product-ad §3 ranges; albedo never 0/1) ---
case_m = mat("CaseSatin", (0.86, 0.62, 0.56), 0.32, 0.85)          # satin rose-gold metal
ring_m = mat("Ring", (0.95, 0.72, 0.52), 0.16, 1.0)                 # polished gold ring
bullet_m = mat("Bullet", (0.62, 0.09, 0.1), 0.28, 0.0, coat=0.5, sss=0.15)  # coral-red creamy bullet
set_m = mat("SetPink", (0.78, 0.55, 0.52), 0.6)                     # tone-on-tone sweep

# --- product (units: dm; ~8.5 cm tall) ---
parts = []
W = 0.22
parts.append(box("Base", W, W, 0.48, 0.0, 0.025, case_m))
parts.append(box("Ring", W * 0.97, W * 0.97, 0.018, 0.48, 0.006, ring_m))
parts.append(box("Sleeve", W * 0.86, W * 0.86, 0.17, 0.498, 0.02, case_m))
# bullet: cylinder with an angled cut tip
bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=0.072, depth=0.26, location=(0, 0, 0.66 + 0.13))
bul = bpy.context.object
bul.name = "Bullet"
bm = bmesh.new()
bm.from_mesh(bul.data)
top = 0.66 + 0.26
for v in bm.verts:
    if v.co.z > 0:  # local: top cap; slant across X
        v.co.z = 0.13 - 0.09 * (v.co.x / 0.072 + 1) / 2
bm.to_mesh(bul.data)
bm.free()
bv = bul.modifiers.new("bv", "BEVEL")
bv.width = 0.012
bv.segments = 5
bpy.ops.object.shade_smooth()
bul.data.materials.append(bullet_m)
parts.append(bul)
for p in parts:
    p.rotation_euler[2] = math.radians(YAW)
    p.hide_render = MODE == "plate"

# --- set: seamless sweep (floor curving into wall) ---
if MODE != "product":
    bpy.ops.mesh.primitive_plane_add(size=1)
    sw = bpy.context.object
    sw.name = "Sweep"
    bm = bmesh.new()
    bm.from_mesh(sw.data)
    bmesh.ops.delete(bm, geom=list(bm.verts), context="VERTS")
    prof = []
    for i in range(40):  # floor from front to the curve, then up the wall
        t = i / 39
        if t < 0.5:
            prof.append((0, 12 - 14 * (t / 0.5), 0.0))
        else:
            a = (t - 0.5) / 0.5 * (math.pi / 2)
            r = 1.5
            prof.append((0, -2 - r * math.sin(a), r - r * math.cos(a)))
    prof.append((0, -3.5, 6.0))
    rows = []
    for x in (-6, 6):
        rows.append([bm.verts.new((x, y, z)) for (_, y, z) in prof])
    for i in range(len(prof) - 1):
        bm.faces.new((rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1]))
    bm.to_mesh(sw.data)
    bm.free()
    sw.data.materials.append(set_m)
    bpy.ops.object.shade_smooth()

# --- light: big warm window key through a gobo (window mullions) → diagonal shadow bars across the set ---
bpy.ops.object.light_add(type="AREA", location=(2.6, 1.4, 2.4))
key = bpy.context.object
key.data.energy = 420
key.data.size = 0.45
key.data.color = (1.0, 0.9, 0.8)
key.rotation_euler = (Vector((0, -0.4, 0.4)) - key.location).to_track_quat("-Z", "Y").to_euler()
# gobo: window frame of bars between the key and the set
if MODE != "product":
    # afternoon sun through a window: a big occluder wall with a 2x2-pane window between the sun and the set →
    # a bright, crisp, diagonal window patch with mullion shadows across the sweep (5TD1 lipstick packshot)
    bpy.ops.object.light_add(type="SUN")
    sun = bpy.context.object
    sun.data.energy = 6.0
    sun.data.angle = math.radians(0.3)
    sun.data.color = (1.0, 0.88, 0.75)
    sdir = Vector((-0.75, -1.0, -0.42)).normalized()
    sun.rotation_euler = sdir.to_track_quat("-Z", "Y").to_euler()
    hit = Vector((0.35, -2.6, 1.05))  # where the window patch lands: on the wall, up-right behind the product
    c = hit - sdir * 9.0  # window wall beyond the whole set on the sun side
    q = (-sdir).to_track_quat("Z", "Y")
    ww, wh, bar = 1.6, 2.2, 0.05
    def blocker(cx, cy, sx, sy):
        bpy.ops.mesh.primitive_cube_add(size=1)
        b = bpy.context.object
        b.scale = (sx, sy, 0.02)
        b.rotation_euler = q.to_euler()
        b.location = c + q @ Vector((cx, cy, 0))
        b.visible_camera = False
        b.visible_glossy = False
        b.visible_diffuse = False
    big = 12
    blocker(-(ww / 2 + big / 2), 0, big, big * 2)   # left of window
    blocker(ww / 2 + big / 2, 0, big, big * 2)      # right
    blocker(0, wh / 2 + big / 2, ww, big)           # above
    blocker(0, -(wh / 2 + big / 2), ww, big)        # below
    blocker(0, 0, bar, wh)                          # mullion
    blocker(0, 0, ww, bar)                          # transom
    key.data.energy = 120  # the sun is the key on the set; the area key stays as a soft product light

# soft fill (tone-on-tone beauty light: low contrast, but shadows keep their shape)
bpy.ops.object.light_add(type="AREA", location=(-2.5, 2.0, 1.2))
fill = bpy.context.object
fill.data.energy = 45
fill.data.size = 3.0
fill.data.color = (1.0, 0.86, 0.86)
fill.rotation_euler = (Vector((0, 0, 0.4)) - fill.location).to_track_quat("-Z", "Y").to_euler()
# tall strip rims behind (long vertical highlights on the case edges)
for x, e in ((-0.9, 220), (0.9, 160)):
    bpy.ops.object.light_add(type="AREA", location=(x, -1.6, 0.9))
    r = bpy.context.object
    r.data.shape = "RECTANGLE"
    r.data.size = 0.12
    r.data.size_y = 1.6
    r.data.energy = e
    r.rotation_euler = (Vector((0, 0, 0.45)) - r.location).to_track_quat("-Z", "Y").to_euler()
    r.visible_camera = False

# world: dim pink so reflections are never black
sc.world = bpy.data.worlds.new("W")
sc.world.use_nodes = True
sc.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.32, 0.2, 0.2, 1)
sc.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.12

# --- camera: 85 mm, slightly low, vertical 9:16, product off-centre right like the ref packshot ---
bpy.ops.object.camera_add(location=(0.0, 4.2, 0.62))
cam = bpy.context.object
cam.data.lens = 85
cam.rotation_euler = (Vector((0, 0, 0.5)) - cam.location).to_track_quat("-Z", "Y").to_euler()
cam.data.dof.use_dof = True
cam.data.dof.focus_object = parts[0]
cam.data.dof.aperture_fstop = 2.8
sc.camera = cam

sc.render.engine = "CYCLES"
try:
    sc.cycles.device = "GPU"
except Exception:
    pass
sc.cycles.samples = 96
sc.cycles.use_denoising = True
sc.render.resolution_x = 720
sc.render.resolution_y = 1280
sc.render.film_transparent = MODE in ("product", "layers")
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGBA" if MODE in ("product", "layers") else "RGB"
sc.render.filepath = OUT
# ---------------------------------------------------------------------------------------------------
# "layers": image-card turntables for the Lens (SpecsFXLipCards.ts). Ortho camera at a small elevation,
# lights fixed to the camera (so highlights move like a real turn), one atlas per layer:
#   case   (base + ring + sleeve, with a shadow-catcher contact shadow)  yaw 0..85 step 5  (square → 90° symmetric)
#   bullet (risen position)                                              yaw 0..355 step 5
#   cap    (closed cap over sleeve + bullet)                             yaw 0..85 step 5
# Frame windows in Blender units (dm): [width, height, centre z]; pixel density is the same for all layers.
LAYERS = {
    "case": dict(win=(0.40, 0.80, 0.34), px=(340, 680), yaws=range(0, 90, 5), cols=6),
    "bullet": dict(win=(0.20, 0.32, 0.79), px=(170, 272), yaws=range(0, 360, 5), cols=11),
    "cap": dict(win=(0.30, 0.46, 0.70), px=(255, 391), yaws=range(0, 90, 5), cols=7),
}
ELEV = math.radians(6)


def render_layers(out_dir):
    import os
    os.makedirs(out_dir, exist_ok=True)
    cap = box("Cap", W * 1.0, W * 1.0, 0.40, 0.50, 0.025, case_m)
    bpy.ops.mesh.primitive_plane_add(size=1.2, location=(0, 0, 0))
    catcher = bpy.context.object
    catcher.location.z = 0.002
    # keep the pink set for reflections/bounce (that is where the satin gets its colour), but not in frame or shadows
    sw = bpy.data.objects.get("Sweep")
    if sw:
        sw.visible_camera = False
        sw.visible_shadow = False
        sw.visible_diffuse = False  # reflections only: no occlusion/bounce for the shadow catcher to pick up
        sw.visible_transmission = False
    for o in sc.objects:  # the window sun + its blocker wall are for the plate only
        if (o.type == "LIGHT" and o.data.type == "SUN") or (o.type == "MESH" and o.name.startswith("Cube") and not o.visible_camera):
            o.hide_render = True
    catcher.is_shadow_catcher = True
    groups = {"case": [o for o in parts if o.name != "Bullet"], "bullet": [bul], "cap": [cap]}
    cam.data.type = "ORTHO"
    cam.data.dof.use_dof = False
    sc.cycles.samples = 48
    meta = {}
    only = argv[3].split(",") if len(argv) > 3 else list(LAYERS)
    for name, L in LAYERS.items():
        if name not in only:
            continue
        w, h, zc = L["win"]
        sc.render.resolution_x, sc.render.resolution_y = L["px"]
        cam.data.ortho_scale = max(w, h)
        D = 6.0
        cam.location = (0, D * math.cos(ELEV), zc + D * math.sin(ELEV))
        cam.rotation_euler = (Vector((0, 0, zc)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        catcher.hide_render = True  # contact shadow is painted in post (lipcards_pack.sh): the catcher picked up set occlusion
        for g, objs in groups.items():
            for o in objs:
                o.hide_render = g != name
        files = []
        for y in L["yaws"]:
            for o in groups[name]:
                o.rotation_euler[2] = math.radians(y)
            fp = os.path.join(out_dir, "%s_%03d.png" % (name, y))
            sc.render.filepath = fp
            bpy.ops.render.render(write_still=True)
            files.append(fp)
        meta[name] = dict(win=L["win"], px=L["px"], n=len(files), cols=L["cols"], step=5)
        print("layer", name, len(files))
    import json
    json.dump(meta, open(os.path.join(out_dir, "layers.json"), "w"))


if MODE == "plate":
    # Lens backdrop plate (SpecsFXLook backdrop plane, 4:3): wider lens, aimed level at the product's middle so the
    # image centre = product centre; product itself hidden; soft focus as if focused on the product
    sc.render.resolution_x, sc.render.resolution_y = 1600, 1200
    cam.data.lens = 40
    cam.location = (0.0, 4.2, 0.45)
    cam.rotation_euler = (Vector((0, 0, 0.45)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.dof.focus_object = None
    cam.data.dof.focus_distance = 4.2
    fill.data.energy = 380
    fill.data.size = 5.0
    fill.location = (-1.5, 5.0, 2.8)
    fill.rotation_euler = (Vector((0, -2.5, 0.8)) - fill.location).to_track_quat("-Z", "Y").to_euler()
    sc.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.2
    cam.data.dof.aperture_fstop = 8.0
    for o in sc.objects:  # product lights off: no product here, they only flood the floor
        if o.type == "LIGHT" and o.data.type == "AREA" and o is not fill:
            o.hide_render = True
if MODE != "layers":
    bpy.ops.render.render(write_still=True)
    print("rendered", OUT)
else:
    render_layers(OUT)
