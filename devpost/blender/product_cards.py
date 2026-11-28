"""Photoreal product image cards + backdrop plates for the SpecsFX ad looks (Emerald can, Sunset can, Noir perfume).
Same technique as lipstick_hero.py (Blush): Blender renders the product as a turntable atlas the Lens plays back on a
camera-facing card (SpecsFXCards.ts), and the set as a backdrop plate (SpecsFXLook `plate`).

  Blender -b --python devpost/blender/product_cards.py -- <product> <mode> <out> [yaw]
    product: fizz | sunset | perfume
    mode:    still  (one framed beauty still, 720x1280, for checking)
             layers (turntable frames into <out>/; packed by product_cards_pack.sh)
             plate  (the look's backdrop plate, 1600x1200, product hidden)
Units: dm, product base at z = 0.
"""
import bpy, bmesh, math, sys, os
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
PRODUCT, MODE, OUT = argv[0], argv[1], argv[2]
YAW = float(argv[3]) if len(argv) > 3 else 25.0
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def hexc(h):
    h = h.lstrip("#")
    return tuple(pow(int(h[i:i + 2], 16) / 255, 2.2) for i in (0, 2, 4))


def bsdf(m):
    m.use_nodes = True
    return next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def mat(name, color, rough, metal=0.0, coat=0.0, transmission=0.0, ior=1.45, alpha=1.0):
    m = bpy.data.materials.new(name)
    b = bsdf(m)
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if coat:
        b.inputs["Coat Weight"].default_value = coat
        b.inputs["Coat Roughness"].default_value = 0.06
    if transmission:
        b.inputs["Transmission Weight"].default_value = transmission
        b.inputs["IOR"].default_value = ior
    return m


# ------------------------------------------------------------------------------------------------ looks
LOOKS = {
    # wall/floor colour, key colour, rim colours, world colour, plate style
    "fizz": dict(wall="#0e3a22", floor="#0a2a18", key="#fff1dc", rims=("#9cff5a", "#d8ecff"), world="#06180d", plate="emerald"),
    "sunset": dict(wall="#f08a5c", floor="#e0704e", key="#fff0e0", rims=("#ff4fa0", "#7a5cff"), world="#3a1838", plate="sunset"),
    "perfume": dict(wall="#24170c", floor="#120c07", key="#ffd9a0", rims=("#ff9a3c", "#fff4e0"), world="#0a0604", plate="noir"),
}
LK = LOOKS[PRODUCT]

# ------------------------------------------------------------------------------------------------ products
parts = []


def build_can(recolor=None):
    """The Specs Fizz can (Assets/SpecsFX/LimeBurst/specsfizz_can.glb), re-shaded for Cycles. 1.22 dm tall."""
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "Assets/SpecsFX/LimeBurst/specsfizz_can.glb"))
    objs = [o for o in bpy.context.selected_objects if o.type == "MESH"]
    root = bpy.data.objects.new("CanRoot", None)
    sc.collection.objects.link(root)
    for o in bpy.context.selected_objects:
        if o.parent is None:
            o.parent = root
    root.scale = (10, 10, 10)
    for o in objs:
        for i, m in enumerate(o.data.materials):
            if not m:
                continue
            b = bsdf(m)
            n = m.name
            base = b.inputs["Base Color"].default_value
            if n.startswith("CanSilver") or n == "Lid":
                b.inputs["Metallic"].default_value = 1.0
                b.inputs["Roughness"].default_value = 0.2
                b.inputs["Base Color"].default_value = (0.82, 0.83, 0.85, 1)
            elif n.startswith("CanGreen"):
                if recolor:
                    b.inputs["Base Color"].default_value = (*hexc(recolor[0] if n == "CanGreen" else recolor[1]), 1)
                b.inputs["Metallic"].default_value = 0.75  # anodised colour over aluminium
                b.inputs["Roughness"].default_value = 0.26
                b.inputs["Coat Weight"].default_value = 0.6
                b.inputs["Coat Roughness"].default_value = 0.05
            elif n == "Water":  # condensation beads
                b.inputs["Base Color"].default_value = (1, 1, 1, 1)
                b.inputs["Roughness"].default_value = 0.02
                b.inputs["Transmission Weight"].default_value = 1.0
                b.inputs["IOR"].default_value = 1.33
            else:  # Ink / Sub / Ink2: printed lacquer
                b.inputs["Roughness"].default_value = 0.35
        parts.append(o)
    bpy.context.view_layer.update()


def build_perfume():
    """Heavy rectangular glass flacon, amber juice, gold collar, faceted gold cap. ~1.15 dm tall."""
    glass = mat("Glass", (1, 1, 1), 0.02, transmission=1.0, ior=1.5)
    juice = mat("Juice", (1, 1, 1), 0.03, transmission=1.0, ior=1.33)
    nt = juice.node_tree  # amber juice: clear surface + absorbing volume (darker where it is thicker)
    va = nt.nodes.new("ShaderNodeVolumeAbsorption")
    va.inputs["Color"].default_value = (*hexc("#e08a2a"), 1)
    va.inputs["Density"].default_value = 22.0
    nt.links.new(va.outputs[0], next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL").inputs["Volume"])
    gold = mat("Gold", hexc("#e8b25e"), 0.18, metal=1.0)
    gold_b = mat("GoldBrushed", hexc("#d9a04c"), 0.3, metal=1.0)
    label = mat("Label", hexc("#f2e6cf"), 0.4)

    def rbox(name, sx, sy, sz, z0, bev, m, seg=8):
        bpy.ops.mesh.primitive_cube_add(size=1)
        o = bpy.context.object
        o.name = name
        o.scale = (sx, sy, sz)
        o.location = (0, 0, z0 + sz / 2)
        bpy.ops.object.transform_apply(scale=True)
        b = o.modifiers.new("bv", "BEVEL")
        b.width, b.segments, b.limit_method = bev, seg, "NONE"
        o.data.materials.append(m)
        bpy.ops.object.shade_smooth()
        parts.append(o)
        return o

    rbox("Bottle", 0.62, 0.36, 0.74, 0.0, 0.06, glass)
    rbox("Juice", 0.50, 0.25, 0.50, 0.09, 0.04, juice)  # thick glass base, juice inside
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.075, depth=0.06, location=(0, 0, 0.77))
    c = bpy.context.object
    c.data.materials.append(gold)
    bpy.ops.object.shade_smooth()
    parts.append(c)
    # faceted cap: 8-sided prism, slightly tapered
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.16, depth=0.34, location=(0, 0, 0.8 + 0.17))
    cap = bpy.context.object
    cap.name = "Cap"
    bm = bmesh.new()
    bm.from_mesh(cap.data)
    for v in bm.verts:
        if v.co.z > 0:
            v.co.x *= 0.86
            v.co.y *= 0.86
    bm.to_mesh(cap.data)
    bm.free()
    b = cap.modifiers.new("bv", "BEVEL")
    b.width, b.segments = 0.012, 3
    cap.data.materials.append(gold_b)
    parts.append(cap)


if PRODUCT == "fizz":
    build_can()
elif PRODUCT == "sunset":
    build_can(recolor=("#ff6a3d", "#ff3d7f"))
else:
    build_perfume()


def set_yaw(deg):
    for o in parts:
        if o.parent is None:
            o.rotation_euler[2] = math.radians(deg)
    root = bpy.data.objects.get("CanRoot")
    if root:  # glTF front (Lens +Z) is Blender -Y: turn it to face the camera (+Y) at yaw 0
        root.rotation_euler[2] = math.radians(deg + 180)


set_yaw(YAW)

# ------------------------------------------------------------------------------------------------ set (sweep)
bpy.ops.mesh.primitive_plane_add(size=1)
sw = bpy.context.object
sw.name = "Sweep"
bm = bmesh.new()
bm.from_mesh(sw.data)
bmesh.ops.delete(bm, geom=list(bm.verts), context="VERTS")
prof = []
for i in range(40):
    t = i / 39
    if t < 0.5:
        prof.append((12 - 14 * (t / 0.5), 0.0))
    else:
        a = (t - 0.5) / 0.5 * (math.pi / 2)
        prof.append((-2 - 1.5 * math.sin(a), 1.5 - 1.5 * math.cos(a)))
prof.append((-3.5, 8.0))
rows = [[bm.verts.new((x, y, z)) for (y, z) in prof] for x in (-10, 10)]
for i in range(len(prof) - 1):
    bm.faces.new((rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1]))
bm.to_mesh(sw.data)
bm.free()
wallm = mat("Wall", hexc(LK["wall"]), 0.55)
if LK["plate"] == "emerald":  # glossy dark floor → long reflections, like the Coke anchor
    floor_m = mat("Floor", hexc(LK["floor"]), 0.12, coat=0.8)
else:
    floor_m = mat("Floor", hexc(LK["floor"]), 0.5)
sw.data.materials.append(wallm)
sw.data.materials.append(floor_m)
for f in sw.data.polygons:  # flat floor faces get the floor material (glossy on the emerald set)
    if all(sw.data.vertices[v].co.z < 0.01 for v in f.vertices):
        f.material_index = 1
bpy.ops.object.shade_smooth()


def aim(o, target):
    o.rotation_euler = (Vector(target) - o.location).to_track_quat("-Z", "Y").to_euler()


def area(name, loc, target, energy, size, color, sy=None, cam_visible=False):
    bpy.ops.object.light_add(type="AREA", location=loc)
    l = bpy.context.object
    l.name = name
    l.data.energy = energy
    if sy:
        l.data.shape = "RECTANGLE"
        l.data.size, l.data.size_y = size, sy
    else:
        l.data.size = size
    l.data.color = hexc(color)
    aim(l, target)
    l.visible_camera = cam_visible
    return l


H = 1.2 if PRODUCT != "perfume" else 1.15  # product height (dm)
mid = (0, 0, H * 0.5)
# product light: big soft key, two tall strip rims behind (long vertical highlights + bright edges), a top strip
key = area("Key", (-2.4, 2.2, 1.9), mid, 520, 1.6, LK["key"])
rim1 = area("RimL", (-1.1, -1.5, 1.1), mid, 380, 0.14, LK["rims"][0], sy=2.0)
rim2 = area("RimR", (1.1, -1.5, 1.1), mid, 300, 0.14, LK["rims"][1], sy=2.0)
top = area("Top", (0, 0.2, 2.6), mid, 120, 1.2, LK["key"], sy=0.15)
fill = area("Fill", (2.6, 2.4, 1.0), mid, 70, 2.5, LK["key"])
if PRODUCT == "perfume":  # backlight the juice so the glass glows
    area("Back", (0, -1.6, 0.5), (0, 0, 0.35), 45, 1.6, "#ffb060")

sc.world = bpy.data.worlds.new("W")
sc.world.use_nodes = True
bg = sc.world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (*hexc(LK["world"]), 1)
bg.inputs["Strength"].default_value = 0.5

# ------------------------------------------------------------------------------------------------ plate extras
if MODE == "plate":
    for o in parts:
        o.hide_render = True
    root = bpy.data.objects.get("CanRoot")
    for l in (key, rim1, rim2, top, fill):
        l.hide_render = True
    style = LK["plate"]
    if style == "emerald":
        # dark green studio: a soft light pool on the wall behind the product + two tall strip lights visible in
        # the glossy floor (reflections only), deep vignette
        area("Pool", (0, 1.5, 1.6), (0, -2.6, 1.1), 260, 1.0, "#7dff9a")
        for x in (-1.6, 1.6):
            s = area("Strip", (x, -1.2, 1.4), (x, 4, 0.6), 12, 0.12, "#d8ffe0", sy=2.4)
            s.visible_camera = False
            s.visible_glossy = False  # hard white bars in the floor read as UI, not light
        bg.inputs["Strength"].default_value = 0.08
    elif style == "sunset":
        # warm gradient wall: hot orange key from the right, violet fill from the left, a big round sun disc behind
        area("Warm", (3.2, 0.5, 1.4), (1.0, -3.0, 1.0), 700, 1.5, "#ff9a50")
        area("Violet", (-3.2, 0.5, 2.6), (-1.0, -3.0, 2.0), 650, 2.0, "#7a4cff")
        bpy.ops.mesh.primitive_circle_add(vertices=128, radius=0.42, fill_type="NGON", location=(0.0, -3.45, 1.05))
        disc = bpy.context.object
        disc.rotation_euler = (math.pi / 2, 0, 0)
        em = bpy.data.materials.new("Sun")
        em.use_nodes = True
        nt = em.node_tree
        for n in list(nt.nodes):
            if n.type == "BSDF_PRINCIPLED":
                nt.nodes.remove(n)
        e = nt.nodes.new("ShaderNodeEmission")
        e.inputs["Color"].default_value = (*hexc("#ffd27a"), 1)
        e.inputs["Strength"].default_value = 7.0
        nt.links.new(e.outputs[0], next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL").inputs[0])
        disc.data.materials.append(em)
        bg.inputs["Strength"].default_value = 0.12
    else:  # noir: dark warm room, hanging silk curtain backlit (Acqua di Gio anchor)
        cur = os.path.join(HERE, "exports/Curtain.glb")  # source copy (the Lens no longer ships it)
        bpy.ops.import_scene.gltf(filepath=cur)
        for o in bpy.context.selected_objects:
            if o.parent is None:
                o.location = (0.0, -2.1, 0)
                o.scale = (26, 26, 26)
            if o.type == "MESH":
                o.data.materials.clear()
                o.data.materials.append(mat("Silk", hexc("#3a2414"), 0.35))
        area("CurtainGraze", (-3.5, -1.0, 2.6), (0.5, -2.2, 1.2), 380, 0.8, "#ffd6a8")
        area("CurtainRim", (3.0, -0.8, 3.0), (-0.5, -2.2, 1.5), 110, 0.4, "#ff9a50")
        bg.inputs["Strength"].default_value = 0.15

# ------------------------------------------------------------------------------------------------ camera
bpy.ops.object.camera_add(location=(0.0, 4.6, H * 0.55))
cam = bpy.context.object
sc.camera = cam
cam.data.lens = 85
aim(cam, (0, 0, H * 0.5))

sc.render.engine = "CYCLES"
try:
    sc.cycles.device = "GPU"
except Exception:
    pass
sc.cycles.use_denoising = True
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.render.image_settings.file_format = "PNG"
sc.render.film_transparent = MODE == "layers"
sc.cycles.film_transparent_glass = False  # glass refracts the (look-coloured) world: juice stays rich amber
sc.render.image_settings.color_mode = "RGBA" if MODE == "layers" else "RGB"

if MODE == "glb":
    # light real-time mesh for the Lens product (replaces the 5 MB AI meshes): 0.22 m tall, base at 0, glTF front = -Y.
    # Transmission/volume do not survive glTF → Lens, so the glass becomes glossy amber and the juice is dropped.
    for o in list(bpy.data.objects):
        if o.type == "LIGHT" or o.name == "Sweep" or o.type == "CAMERA":
            bpy.data.objects.remove(o)
    if PRODUCT == "perfume":
        bpy.data.objects.remove(bpy.data.objects["Juice"])
        g = bpy.data.materials["Glass"]
        b = bsdf(g)
        b.inputs["Transmission Weight"].default_value = 0.0
        b.inputs["Base Color"].default_value = (*hexc("#b8661c"), 1)
        b.inputs["Roughness"].default_value = 0.06
        root = bpy.data.objects.new("PerfumeRoot", None)
        sc.collection.objects.link(root)
        for o in bpy.data.objects:
            if o.type == "MESH":
                o.parent = root
                o.rotation_euler[2] = 0
        k = 0.22 / 1.14
        root.scale = (k, k, k)
        root.rotation_euler[2] = math.pi  # our front (+Y) → glTF front (-Y)
    else:
        root = bpy.data.objects["CanRoot"]
        k = 0.22 / 1.22
        root.scale = (10 * k, 10 * k, 10 * k)
        root.rotation_euler[2] = 0
    for o in bpy.data.objects:
        if o.type == "MESH":
            for m in o.modifiers:
                bpy.context.view_layer.objects.active = o
                bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_apply=True)
    print("exported", OUT)
elif MODE == "still":
    sc.cycles.samples = 96
    sc.render.resolution_x, sc.render.resolution_y = 720, 1280
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = 4.6
    cam.data.dof.aperture_fstop = 2.8
    sc.render.filepath = OUT
    bpy.ops.render.render(write_still=True)
    print("rendered", OUT)
elif MODE == "plate":
    sc.cycles.samples = 96
    sc.render.resolution_x, sc.render.resolution_y = 1600, 1200
    cam.data.lens = 40
    cam.location = (0.0, 4.6, H * 0.5)
    aim(cam, (0, 0, H * 0.5))
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = 4.6
    cam.data.dof.aperture_fstop = 5.6
    sc.render.filepath = OUT
    bpy.ops.render.render(write_still=True)
    print("rendered", OUT)
else:
    # layers: one "body" layer, orthographic, small elevation; the sweep stays for reflections only
    sw.visible_camera = False
    sw.visible_shadow = False
    sw.visible_diffuse = False
    sw.visible_transmission = False
    # 36 frames packed 8x5 into one <=2048 atlas: 240x400 px per frame, window 0.78 x 1.30 dm
    W_, H_ = 0.78, 1.30
    ZC = 0.59
    ELEV = math.radians(6)
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = max(W_, H_)
    D = 6.0
    cam.location = (0, D * math.cos(ELEV), ZC + D * math.sin(ELEV))
    aim(cam, (0, 0, ZC))
    sc.render.resolution_x, sc.render.resolution_y = 240, 400
    sc.cycles.samples = 48
    os.makedirs(OUT, exist_ok=True)
    n = 0
    nmax = int(argv[4]) if len(argv) > 4 else 36
    for y in list(range(0, 360, 10))[:nmax]:  # 36 frames, 10° steps (the card cross-fades neighbours)
        set_yaw(y)
        sc.render.filepath = os.path.join(OUT, "body_%03d.png" % y)
        bpy.ops.render.render(write_still=True)
        n += 1
    print("layer body", n, "win", W_, H_, ZC)
