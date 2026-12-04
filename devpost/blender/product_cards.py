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
HDRI_ROT = float(os.environ.get("HDRI_ROT", "206"))  # which part of the panorama sits behind the product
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
    "ring": dict(wall="#0e1a2e", floor="#dfe8f4", key="#eef4ff", rims=("#ff2a3c", "#bcd8ff"), world="#070c18", plate="frost"),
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


def gem_mat(name, color, ior, spread, density=0.0):
    """Faceted gem: RGB dispersion (three glass lobes at IOR-spread, IOR, IOR+spread, tinted R/G/B, added) for
    "fire", plus an absorbing volume for coloured stones (dark where thick, glowing at facet exits)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type == "BSDF_PRINCIPLED":
            nt.nodes.remove(n)
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    lobes = []
    for k, c in enumerate(((1, 0, 0), (0, 1, 0), (0, 0, 1))):
        g = nt.nodes.new("ShaderNodeBsdfGlass")
        g.inputs["IOR"].default_value = ior + (k - 1) * spread
        g.inputs["Roughness"].default_value = 0.0
        g.inputs["Color"].default_value = (*c, 1)
        lobes.append(g)
    a1 = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(lobes[0].outputs[0], a1.inputs[0])
    nt.links.new(lobes[1].outputs[0], a1.inputs[1])
    a2 = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(a1.outputs[0], a2.inputs[0])
    nt.links.new(lobes[2].outputs[0], a2.inputs[1])
    nt.links.new(a2.outputs[0], out.inputs["Surface"])
    if density:
        va = nt.nodes.new("ShaderNodeVolumeAbsorption")
        va.inputs["Color"].default_value = (*color, 1)
        va.inputs["Density"].default_value = density
        nt.links.new(va.outputs[0], out.inputs["Volume"])
    return m


def brilliant(name, r, m):
    """Round brilliant cut (table 56 %, crown 34.5 deg, pavilion 41 deg): table, 8 stars, 8 bezels, 16 upper girdle,
    thin girdle, 16 lower girdle, 8 pavilion mains, culet -- as the convex hull of the facet corners."""
    import math as M
    pts = []
    for i in range(8):  # table corners
        a = i * M.pi / 4
        pts.append((0.56 * r * M.cos(a), 0.56 * r * M.sin(a), 0.162 * r))
    for i in range(8):  # star / bezel junctions
        a = i * M.pi / 4 + M.pi / 8
        pts.append((0.80 * r * M.cos(a), 0.80 * r * M.sin(a), 0.095 * r))
    for i in range(32):  # girdle, top and bottom edges
        a = i * M.pi / 16
        pts.append((r * M.cos(a), r * M.sin(a), 0.012 * r))
        pts.append((r * M.cos(a), r * M.sin(a), -0.012 * r))
    for i in range(16):  # lower girdle points
        a = i * M.pi / 8 + M.pi / 16
        pts.append((0.62 * r * M.cos(a), 0.62 * r * M.sin(a), -0.17 * r))
    for i in range(8):  # pavilion mains
        a = i * M.pi / 4
        pts.append((0.24 * r * M.cos(a), 0.24 * r * M.sin(a), -0.33 * r))
    pts.append((0, 0, -0.43 * r))  # culet
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in pts]
    bmesh.ops.convex_hull(bm, input=vs)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    sc.collection.objects.link(o)
    o.data.materials.append(m)
    return o


def build_ring():
    """Ruby Frost: a halo engagement-style ring -- 57-facet round brilliant ruby, a halo of 18 diamonds, pave
    diamonds down both shoulders, four claws, a slim polished white-gold band. Base at z=0, ~0.95 dm tall."""
    silver = mat("Silver", (0.93, 0.93, 0.95), 0.05, metal=1.0)
    ruby = bpy.data.materials.new("Ruby")  # rubies show little fire: one red-tinted glass + light absorption
    ruby.use_nodes = True
    rn = ruby.node_tree
    for n in list(rn.nodes):
        if n.type == "BSDF_PRINCIPLED":
            rn.nodes.remove(n)
    rg = rn.nodes.new("ShaderNodeBsdfGlass")
    rg.inputs["IOR"].default_value = 1.77
    rg.inputs["Roughness"].default_value = 0.0
    rg.inputs["Color"].default_value = (*hexc("#e8102c"), 1)
    rout = next(n for n in rn.nodes if n.type == "OUTPUT_MATERIAL")
    rn.links.new(rg.outputs[0], rout.inputs["Surface"])
    rva = rn.nodes.new("ShaderNodeVolumeAbsorption")
    rva.inputs["Color"].default_value = (*hexc("#ff1838"), 1)
    rva.inputs["Density"].default_value = 14.0
    rn.links.new(rva.outputs[0], rout.inputs["Volume"])
    diamond = bpy.data.materials.new("Diamond")
    diamond.use_nodes = True
    dn = diamond.node_tree
    for n in list(dn.nodes):
        if n.type == "BSDF_PRINCIPLED":
            dn.nodes.remove(n)
    dg = dn.nodes.new("ShaderNodeBsdfGlass")
    dg.inputs["IOR"].default_value = 2.42
    dg.inputs["Roughness"].default_value = 0.0
    dn.links.new(dg.outputs[0], next(n for n in dn.nodes if n.type == "OUTPUT_MATERIAL").inputs["Surface"])
    R, r = 0.30, 0.022  # band: ring axis along Y (faces the camera at yaw 0)
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=192, minor_segments=32, location=(0, 0, R + r))
    band = bpy.context.object
    band.name = "Band"
    band.rotation_euler = (math.pi / 2, 0, 0)
    band.scale = (1, 1, 2.0)
    bpy.ops.object.transform_apply(rotation=True, scale=True)
    band.data.materials.append(silver)
    bpy.ops.object.shade_smooth()
    parts.append(band)
    top = 2 * (R + r)
    g = 0.14
    gz = top + 0.15
    stone = brilliant("Gem", g, ruby)
    stone.location = (0, 0, gz)
    parts.append(stone)
    # halo: a thin white-gold rim carrying 18 small brilliants around the ruby's girdle
    hr = g * 1.32
    bpy.ops.mesh.primitive_torus_add(major_radius=hr, minor_radius=0.03, major_segments=128, minor_segments=16, location=(0, 0, gz - 0.035))
    rim = bpy.context.object
    rim.scale = (1, 1, 0.7)
    rim.data.materials.append(silver)
    bpy.ops.object.shade_smooth()
    parts.append(rim)
    for i in range(18):
        a = i * 2 * math.pi / 18
        d = brilliant("Halo%d" % i, 0.026, diamond)
        d.location = (hr * math.cos(a), hr * math.sin(a), gz - 0.012)
        parts.append(d)
    # four claws over the ruby
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        p0 = Vector((g * 0.35 * math.cos(a), g * 0.35 * math.sin(a), top - 0.01))
        p1 = Vector((g * 0.98 * math.cos(a), g * 0.98 * math.sin(a), gz + 0.02))
        d = p1 - p0
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.013, depth=d.length, location=(p0 + p1) / 2)
        pr = bpy.context.object
        pr.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
        pr.data.materials.append(silver)
        bpy.ops.object.shade_smooth()
        parts.append(pr)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.016, location=p1)
        tip = bpy.context.object
        tip.data.materials.append(silver)
        bpy.ops.object.shade_smooth()
        parts.append(tip)
    # pave: two rows of tiny brilliants set flush into the top of the band, down both shoulders
    cy = R + r
    for side in (-1, 1):
        for j in range(9):
            ang = math.radians(20 + j * 6.5) * side  # from under the halo down the shoulder
            for row in (-1, 1):
                x = (R + r * 0.55) * math.sin(ang)
                z = cy + (R + r * 0.55) * math.cos(ang)
                d = brilliant("Pave", 0.011, diamond)
                d.location = (x, row * 0.014, z)
                n = Vector((math.sin(ang), 0, math.cos(ang)))
                d.rotation_euler = n.to_track_quat("Z", "Y").to_euler()
                parts.append(d)


if PRODUCT == "fizz":
    build_can()
elif PRODUCT == "sunset":
    build_can(recolor=("#ff6a3d", "#ff3d7f"))
elif PRODUCT == "ring":
    build_ring()
    # tilt the ring ~30 deg toward the viewer (crown visible, like a ring set in snow), then turn it on a yaw pivot
    tilt = bpy.data.objects.new("RingTiltInner", None)
    sc.collection.objects.link(tilt)
    tilt.rotation_euler = (math.radians(-30), 0, 0)
    pivot = bpy.data.objects.new("RingTilt", None)
    sc.collection.objects.link(pivot)
    tilt.parent = pivot
    for o in parts:
        if o.parent is None:
            o.parent = tilt
    parts[:] = [o for o in parts]
else:
    build_perfume()


def set_yaw(deg):
    for o in parts:
        if o.parent is None:
            o.rotation_euler[2] = math.radians(deg)
    rr = bpy.data.objects.get("RingTilt")
    if rr:
        rr.rotation_euler = (0, 0, math.radians(deg))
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


H = {"perfume": 1.15, "ring": 0.95}.get(PRODUCT, 1.2)  # product height (dm)
mid = (0, 0, H * 0.5)
# product light: big soft key, two tall strip rims behind (long vertical highlights + bright edges), a top strip
key = area("Key", (-2.4, 2.2, 1.9), mid, 520, 1.6, LK["key"])
rim1 = area("RimL", (-1.1, -1.5, 1.1), mid, 380, 0.14, LK["rims"][0], sy=2.0)
rim2 = area("RimR", (1.1, -1.5, 1.1), mid, 300, 0.14, LK["rims"][1], sy=2.0)
top = area("Top", (0, 0.2, 2.6), mid, 120, 1.2, LK["key"], sy=0.15)
fill = area("Fill", (2.6, 2.4, 1.0), mid, 70, 2.5, LK["key"])
if PRODUCT == "ring":
    # jewellery light tent: the gems need many small HARD sources against a dark world (each flashes in a facet),
    # the metal needs long bright/dark bands -- so: a dome of 14 tiny lights + two narrow strips, soft key turned down
    key.data.energy, key.data.size = 160, 0.6
    fill.data.energy = 25
    for i in range(14):
        az = i * 2 * math.pi / 14
        el = math.radians(25 + 35 * (i % 3) / 2)
        loc = (2.2 * math.cos(az) * math.cos(el), 2.2 * math.sin(az) * math.cos(el), H * 0.7 + 2.2 * math.sin(el))
        area("Spark%d" % i, loc, (0, 0, H * 0.75), 90 if i % 2 else 140, 0.1, "#ffffff")
    area("Table", (0.0, 0.9, 2.6), (0, 0, H * 0.8), 160, 0.35, "#ffffff")  # crown/table reflection
    area("GemBack", (0.0, -1.3, H * 0.9), (0, 0, H * 0.8), 220, 0.4, "#fff4f0")  # through the ruby: it glows
    area("StripL", (-1.3, 0.8, 1.0), mid, 90, 0.06, "#eef4ff", sy=1.8)
    area("StripR", (1.3, 0.8, 1.0), mid, 90, 0.06, "#eef4ff", sy=1.8)
if PRODUCT == "perfume":  # backlight the juice so the glass glows
    area("Back", (0, -1.6, 0.5), (0, 0, 0.35), 45, 1.6, "#ffb060")

sc.world = bpy.data.worlds.new("W")
sc.world.use_nodes = True
bg = sc.world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (*hexc(LK["world"]), 1)
bg.inputs["Strength"].default_value = 0.5
if PRODUCT == "ring":
    # Poly Haven "Snowy Forest Path 01" (CC0): real snowy spruces as backdrop + reflections, graded to cold twilight
    wn = sc.world.node_tree
    env = wn.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(os.path.join(HERE, "exports/hdri/snowy_forest_path_01_4k.hdr"))
    tc = wn.nodes.new("ShaderNodeTexCoord")
    mp = wn.nodes.new("ShaderNodeMapping")
    mp.inputs["Rotation"].default_value = (0, 0, math.radians(HDRI_ROT))
    wn.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
    wn.links.new(mp.outputs[0], env.inputs["Vector"])
    grade = wn.nodes.new("ShaderNodeMixRGB")
    grade.blend_type = "MULTIPLY"
    grade.inputs["Fac"].default_value = 1.0
    grade.inputs["Color2"].default_value = (*hexc("#7d96d8"), 1)  # cold blue twilight
    wn.links.new(env.outputs[0], grade.inputs["Color1"])
    wn.links.new(grade.outputs[0], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 0.55 if MODE == "plate" else 0.35  # layers: dim reflections, the tent does the sparkle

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
    elif style == "frost":
        # Christmas jewellery display (refs: velvet cuff + red berries, snow-dusted luxury flat-lays, Cartier holiday):
        # the ring stands on a navy velvet cuff dusted with fake snow, red winter berries blur into bokeh behind, dark
        # navy drapery, a warm spotlight pool + cool rim. The forest HDRI only lights/reflects; the camera sees navy.
        sw.hide_render = True
        wn = sc.world.node_tree
        lp = wn.nodes.new("ShaderNodeLightPath")
        cam_bg = wn.nodes.new("ShaderNodeBackground")
        cam_bg.inputs["Color"].default_value = (*hexc("#03060f"), 1)
        mix = wn.nodes.new("ShaderNodeMixShader")
        wout = next(n for n in wn.nodes if n.type == "OUTPUT_WORLD")
        wn.links.new(lp.outputs["Is Camera Ray"], mix.inputs["Fac"])
        wn.links.new(bg.outputs[0], mix.inputs[1])
        wn.links.new(cam_bg.outputs[0], mix.inputs[2])
        wn.links.new(mix.outputs[0], wout.inputs["Surface"])
        bg.inputs["Strength"].default_value = 0.1
        velvet = mat("Velvet", hexc("#07112a"), 0.9)
        vb = bsdf(velvet)
        vb.inputs["Sheen Weight"].default_value = 0.35
        vb.inputs["Sheen Roughness"].default_value = 0.35
        vb.inputs["Sheen Tint"].default_value = (*hexc("#7f9be0"), 1)
        bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=0.9, depth=7.0, location=(0, 0.15, -0.9), rotation=(0, math.pi / 2, 0))
        cuff = bpy.context.object
        cuff.data.materials.append(velvet)
        bpy.ops.object.shade_smooth()
        bpy.ops.mesh.primitive_plane_add(size=30, location=(0, -4.5, 3), rotation=(math.pi / 2, 0, 0))
        drape = bpy.context.object
        drape.modifiers.new("sub", "SUBSURF").levels = 5
        dtex = bpy.data.textures.new("folds", "WOOD")
        dtex.noise_scale = 0.6
        dd = drape.modifiers.new("disp", "DISPLACE")
        dd.texture = dtex
        dd.strength = 0.35
        drape.data.materials.append(mat("Drape", hexc("#081330"), 0.8))
        bpy.ops.object.shade_smooth()
        import random
        random.seed(5)
        berry = mat("Berry", hexc("#9a0814"), 0.15, coat=0.6)
        twig = mat("Twig", hexc("#3a2016"), 0.7)
        for cx, cz, n in ((-1.9, 1.7, 14), (-2.4, 1.0, 9), (2.3, 1.9, 8)):
            for k in range(n):
                p = Vector((cx * 0.62 + random.uniform(-0.45, 0.45), -3.4 + random.uniform(-0.4, 0.4), cz * 0.55 + 0.35 + random.uniform(-0.4, 0.4)))
                bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=random.uniform(0.09, 0.15), location=p)
                b = bpy.context.object
                b.data.materials.append(berry)
                bpy.ops.object.shade_smooth()
                base = Vector((cx * 0.62, -3.4, cz * 0.55 - 0.45))
                d = p - base
                bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.012, depth=d.length, location=(base + p) / 2)
                tw = bpy.context.object
                tw.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
                tw.data.materials.append(twig)
        flake = mat("SnowDust", hexc("#f4f8ff"), 0.4)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1)
        f0 = bpy.context.object
        f0.data.materials.append(flake)
        for i in range(3200):  # snow dusted over the cuff (not under the ring itself)
            x = random.uniform(-3.0, 3.0)
            if abs(x) < 0.35 and random.random() < 0.85:
                continue
            a = random.uniform(-1.1, 1.1)
            o = f0.copy()
            o.data = f0.data
            sc.collection.objects.link(o)
            o.location = (x, 0.15 + 0.9 * math.sin(a), -0.9 + 0.9 * math.cos(a) + 0.005)
            k = random.uniform(0.002, 0.007)
            o.scale = (k, k, k * 0.5)
        bpy.data.objects.remove(f0)
        bpy.ops.object.light_add(type="SPOT", location=(1.2, 2.4, 3.2))
        spot = bpy.context.object
        spot.data.energy = 650
        spot.data.spot_size = math.radians(17)
        spot.data.spot_blend = 0.6
        spot.data.shadow_soft_size = 0.15
        spot.data.color = hexc("#ffe2b8")
        aim(spot, (0, 0, 0.2))
        area("Rim", (0, -2.6, 1.6), (0, 0, 0.2), 120, 2.5, "#8fb0ff")
        area("Berries", (-1.0, -1.6, 2.8), (-2.0, -3.4, 1.8), 45, 1.0, "#ffd9c0")
    else:  # noir: dark warm room    else:  # noir: dark warm room    else:  # noir: dark warm room    else:  # noir: dark warm room, hanging silk curtain backlit (Acqua di Gio anchor)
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

if MODE == "shot":
    # FULL-FRAME hero shots (no turntable card): the ring nestled in a full snow surface, rendered at 1080x1920 so the
    # Lens shows it oversampled (crisp), not upscaled. SHOT = macro | hero | front | back | top | wide (env var). Writes <out>.json with the
    # ruby's position in frame (u, v from bottom-left) so the Lens can place glints exactly on the stone.
    import json
    from bpy_extras.object_utils import world_to_camera_view
    shot = os.environ.get("SHOT", "hero")
    sw.hide_render = True
    for o in list(sc.objects):  # generic product lights off; the jewellery tent (Spark*/Table/GemBack/Strip*) stays
        if o.type == "LIGHT" and o.name in ("Key", "RimL", "RimR", "Top", "Fill"):
            o.hide_render = True
    piv = bpy.data.objects.get("RingTilt")
    piv.location = (0, 0, -0.14)  # nestled: the lower band sinks into the snow
    piv.rotation_euler = (0, 0, math.radians(18))
    bpy.context.view_layer.update()
    # snow surface: Poly Haven "Snow 02" scan (CC0, devpost/blender/exports/tex/snow_02) -- colour, normal,
    # roughness + real displacement on a dense mesh; one 2k tile spans ~6 BU (macro-scale powder), plus ice sparkle
    TEXD = os.path.join(HERE, "exports/tex/snow_02")
    snow = bpy.data.materials.new("SnowSurf")
    snow.use_nodes = True
    nt = snow.node_tree
    sb = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (11 / 6, 11 / 6, 1)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
    def img(name, noncolor):
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(os.path.join(TEXD, name))
        if noncolor:
            n.image.colorspace_settings.name = "Non-Color"
        nt.links.new(mp.outputs[0], n.inputs["Vector"])
        return n
    diff = img("snow_02_diff_2k.jpg", False)
    tint = nt.nodes.new("ShaderNodeMixRGB")  # cool it slightly: winter light
    tint.blend_type = "MULTIPLY"
    tint.inputs["Fac"].default_value = 1.0
    tint.inputs["Color2"].default_value = (*hexc("#e6eeff"), 1)
    nt.links.new(diff.outputs["Color"], tint.inputs["Color1"])
    nt.links.new(tint.outputs[0], sb.inputs["Base Color"])
    rough = img("snow_02_rough_2k.jpg", True)
    vor = nt.nodes.new("ShaderNodeTexVoronoi")  # ice crystals: tiny mirror-smooth cells = sparkle
    vor.inputs["Scale"].default_value = 70.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[1].position = 0.08
    nt.links.new(vor.outputs["Distance"], ramp.inputs[0])
    rmin = nt.nodes.new("ShaderNodeMath")
    rmin.operation = "MINIMUM"
    nt.links.new(rough.outputs["Color"], rmin.inputs[0])
    nt.links.new(ramp.outputs[0], rmin.inputs[1])
    nt.links.new(rmin.outputs[0], sb.inputs["Roughness"])
    nor = img("snow_02_nor_gl_2k.jpg", True)
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = 1.2
    nt.links.new(nor.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], sb.inputs["Normal"])
    sb.inputs["Subsurface Weight"].default_value = 0.3
    sb.inputs["Subsurface Radius"].default_value = (0.012, 0.016, 0.024)
    bpy.ops.mesh.primitive_plane_add(size=11, location=(0, -1.5, 0))
    surf = bpy.context.object
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.subdivide(number_cuts=420)
    bpy.ops.object.mode_set(mode="OBJECT")
    dtex = bpy.data.textures.new("snowdisp", "IMAGE")
    dtex.image = bpy.data.images.load(os.path.join(TEXD, "snow_02_disp_2k.png"))
    dtex.extension = "REPEAT"
    dtex.repeat_x = dtex.repeat_y = 2  # 11 BU plane / ~6 BU tile
    dd = surf.modifiers.new("scan", "DISPLACE")
    dd.texture = dtex
    dd.texture_coords = "UV"
    dd.strength = 0.12
    dd.mid_level = 0.5
    t1 = bpy.data.textures.new("drift", "CLOUDS")
    t1.noise_scale = 0.9
    d1 = surf.modifiers.new("disp", "DISPLACE")
    d1.texture = t1
    d1.strength = 0.18
    d1.mid_level = 0.55
    surf.data.materials.append(snow)
    bpy.ops.object.shade_smooth()
    import random
    # (snow grains on the halo read as pearls at this scale: none)
    random.seed(3)
    gem = bpy.data.objects["Gem"]
    gpos = gem.matrix_world.translation.copy()
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1)
    g0 = bpy.context.object
    g0.data.materials.append(bpy.data.materials.get("SnowSurf"))
    for i in range(0):
        a = random.uniform(0, 2 * math.pi)
        rr = random.uniform(0.215, 0.25)
        o = g0.copy()
        o.data = g0.data
        sc.collection.objects.link(o)
        o.location = gpos + Vector((rr * math.cos(a), rr * math.sin(a), random.uniform(0.0, 0.035)))
        k = random.uniform(0.004, 0.011)
        o.scale = (k, k, k)
    bpy.data.objects.remove(g0)
    # light: soft overcast top light (refs A/B) + low cool rake for the snow's grain + the gem tent for sparkle
    area("Overcast", (0.4, 0.6, 4.0), (0, 0, 0), 90, 5.0, "#eef3ff")
    area("Rake", (-4.0, -0.5, 0.45), (0, 0, 0.05), 420, 1.2, "#b8ccff")
    area("Warm", (2.5, 1.5, 1.6), gpos, 90, 0.8, "#ffd8b0")  # Cartier warmth on the metal
    bg.inputs["Strength"].default_value = 0.15
    # diamonds only read white if they reflect something bright: glossy rays see the sky 10x brighter than diffuse
    wo = next(n for n in wn.nodes if n.type == "OUTPUT_WORLD")
    src = wo.inputs["Surface"].links[0].from_socket
    gl_bg = wn.nodes.new("ShaderNodeBackground")
    gl_bg.inputs["Strength"].default_value = 1.6
    wn.links.new(env.outputs[0], gl_bg.inputs["Color"])  # raw (neutral) sky: white diamonds, not blue beads
    glp = wn.nodes.new("ShaderNodeLightPath")
    gmix = wn.nodes.new("ShaderNodeMixShader")
    wn.links.new(glp.outputs["Is Glossy Ray"], gmix.inputs["Fac"])
    wn.links.new(src, gmix.inputs[1])
    wn.links.new(gl_bg.outputs[0], gmix.inputs[2])
    wn.links.new(gmix.outputs[0], wo.inputs["Surface"])
    for o in sc.objects:  # the gem tent is for the stone, not the snow: keep it small
        if o.type == "LIGHT" and o.name.startswith("Spark"):
            o.data.energy *= 0.5
    # cameras per shot (9:16, 1080x1920)
    if shot == "macro":
        target = gpos + Vector((0, 0, 0.0))
        cam.location = target + Vector((0.15, 0.85, 0.75))
        cam.data.lens = 105
        fstop = 0.6
    elif shot == "front":  # low, almost at snow level: the stone faces the lens, foreground snow melts into bokeh
        target = gpos + Vector((0, 0, 0.02))
        cam.location = target + Vector((0.12, 2.5, 0.42))
        cam.data.lens = 85
        fstop = 1.4
    elif shot == "back":  # from behind and above: the band and the back of the halo, light through the stone
        target = gpos - Vector((0, 0, 0.05))
        cam.location = target + Vector((-0.55, -2.3, 1.15))
        cam.data.lens = 70
        fstop = 2.0
    elif shot == "top":  # straight down (refs A/B: flat-lay in snow); ring in the upper half, the title sits below it
        target = gpos
        cam.location = gpos + Vector((0, -0.24, 2.7))
        cam.data.lens = 50
        fstop = 4.0
    elif shot == "wide":
        target = gpos - Vector((0, 0, 0.2))
        cam.location = target + Vector((0.3, 3.2, 3.0))
        cam.data.lens = 50
        fstop = 3.0
    else:
        target = gpos - Vector((0, 0, 0.12))
        cam.location = target + Vector((0.25, 2.3, 1.9))
        cam.data.lens = 58
        fstop = 2.4
    aim(cam, target)
    if shot == "top":
        cam.rotation_euler = (0, 0, 0)  # looks down -Z, image up = +Y (away from the hero side)
    if shot == "wide":  # leave the lower third for the title: aim a bit below the ring so it sits higher
        aim(cam, target - Vector((0, 0, 0.55)))
    cam.data.dof.use_dof = True
    cam.data.dof.focus_object = gem
    cam.data.dof.aperture_fstop = fstop
    sc.view_settings.exposure = -1.5  # snow is the brightest thing in frame: keep grain + the ruby's colour
    if os.environ.get("ENVBAKE") == "1":
        # the stills' world as an equirect for the live ring's reflections (SpecsFXLook jewel env): snow + HDRI + the
        # jewellery lights, seen from the stone, with the ring itself hidden
        for o in sc.objects:
            if o.type == "MESH" and any(m and m.name in ("Silver", "Ruby", "Diamond") for m in o.data.materials):
                o.hide_render = True
        cam.data.type = "PANO"
        try:
            cam.data.panorama_type = "EQUIRECTANGULAR"
        except Exception:
            cam.data.cycles.panorama_type = "EQUIRECTANGULAR"
        cam.data.dof.use_dof = False
        cam.location = gpos + Vector((0, 0, 0.05))
        cam.rotation_euler = (math.pi / 2, 0, 0)
    q = os.environ.get("QUICK") == "1"
    sc.render.resolution_x, sc.render.resolution_y = (512, 256) if os.environ.get("ENVBAKE") == "1" else (540, 960) if q else (1080, 1920)
    sc.cycles.samples = 48 if q else 128
    sc.render.filepath = OUT
    bpy.context.view_layer.update()
    uv = world_to_camera_view(sc, cam, gem.matrix_world.translation)
    json.dump({"shot": shot, "gem": [round(uv.x, 4), round(uv.y, 4)]}, open(os.path.splitext(OUT)[0] + ".json", "w"))
    bpy.ops.render.render(write_still=True)
    print("rendered", OUT, "gem uv", uv.x, uv.y)
elif MODE == "gem":
    # baked gem for the live Lens ring (SpecsFXGemCam): the real glass ruby (refraction, absorption, the tent's
    # facet flashes, the snowy-forest HDRI) rendered alone from GEM_EL x GEM_AZ view angles, transparent background.
    # A round brilliant repeats every 45 deg, so azimuth 0..45 covers every direction. Image up = the table normal
    # projected on the image (the Lens rolls its quad the same way). OUT = folder; writes gem_<el>_<az>.png
    for n in ("RingTilt", "RingTiltInner"):
        t = bpy.data.objects.get(n)
        if t:
            t.rotation_euler = (0, 0, 0)
            t.location = (0, 0, 0)
    bpy.context.view_layer.update()
    gem = bpy.data.objects["Gem"]
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o != gem:
            bpy.data.objects.remove(o)
    c = gem.matrix_world.translation.copy()
    rg = max(gem.dimensions.x, gem.dimensions.y) / 2
    # the stills' ruby glows because bright snow lights it from below and behind: thinner absorption + a big white
    # bounce under the stone (the live ring sits in white snow, so this is the matching light)
    va = next((n for n in bpy.data.materials["Ruby"].node_tree.nodes if n.type == "VOLUME_ABSORPTION"), None)
    if va:
        va.inputs["Density"].default_value = float(os.environ.get("GEM_DENSITY", "4"))
    if float(os.environ.get("GEM_BOUNCE", "0")) > 0:
        area("SnowBounce", tuple(c + Vector((0, 0, -1.2))), tuple(c), float(os.environ["GEM_BOUNCE"]), 2.5, "#f2f6ff")
    sc.render.film_transparent = True
    sc.render.image_settings.color_mode = "RGBA"  # without it the transparent film is written as black
    sc.render.resolution_x = sc.render.resolution_y = int(os.environ.get("GEM_PX", "192"))
    sc.cycles.samples = 160
    sc.cycles.max_bounces = sc.cycles.transmission_bounces = sc.cycles.glossy_bounces = 16
    sc.view_settings.exposure = 1.1  # the Lens shows it at night on snow: bright facets read, the body stays deep red
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = rg * 2.15
    cam.data.dof.use_dof = False
    os.makedirs(OUT, exist_ok=True)
    ELS = [int(x) for x in os.environ.get("GEM_EL", "10,26,42,58,74,90").split(",")]
    AZS = [float(x) for x in os.environ.get("GEM_AZ", "0,11.25,22.5,33.75").split(",")]
    for i, el in enumerate(ELS):  # el = angle from the table normal (0 = straight down on the table)
        for j, az in enumerate(AZS):
            e, a = math.radians(el), math.radians(az)
            d = Vector((math.sin(e) * math.cos(a), math.sin(e) * math.sin(a), math.cos(e)))
            cam.location = c + d * 3.0
            aim(cam, c)  # up reference = world Z = the table normal
            sc.render.filepath = os.path.join(OUT, "gem_%d_%d.png" % (i, j))
            bpy.ops.render.render(write_still=True)
    print("baked", len(ELS) * len(AZS), "gem frames to", OUT, "radius", rg)
elif MODE == "glb":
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
    elif PRODUCT == "ring":
        # glass/volume node setups do not export: plain glTF PBR stand-ins (the Lens swaps in its own jewellery shading)
        # real-time gem trick: facets are mirror-like (metallic) so they flash as the camera moves; the ruby keeps a
        # little red emission so it reads as a lit stone, not black chrome
        rt = {"Ruby": mat("Ruby_RT", hexc("#c40a22"), 0.06, metal=0.65), "Diamond": mat("Diamond_RT", (0.95, 0.97, 1.0), 0.03, metal=1.0),
              "Silver": mat("Silver_RT", (0.93, 0.93, 0.95), 0.14, metal=1.0)}
        eb = bsdf(rt["Ruby"])
        eb.inputs["Emission Color"].default_value = (*hexc("#5a0008"), 1)
        eb.inputs["Emission Strength"].default_value = 1.0
        for o in bpy.data.objects:
            if o.type == "MESH":
                for i, m in enumerate(o.data.materials):
                    key = "Ruby" if m and "Ruby" in m.name else "Diamond" if m and "Diamond" in m.name else "Silver"
                    o.data.materials[i] = rt[key]
        for n in ("RingTilt", "RingTiltInner"):  # upright in the Lens: the studio camera shows the stone, not a baked tilt
            t = bpy.data.objects.get(n)
            if t:
                t.rotation_euler = (0, 0, 0)
                t.location = (0, 0, 0)
        bpy.context.view_layer.update()
        root = bpy.data.objects.new("RingRoot", None)
        sc.collection.objects.link(root)
        for o in bpy.data.objects:
            if o.type == "MESH":
                mw = o.matrix_world.copy()
                o.parent = root
                o.matrix_world = mw
        # one mesh per material (3 draw calls instead of ~60)
        for o in list(bpy.data.objects):
            if o.type == "MESH":
                for m in list(o.modifiers):
                    bpy.context.view_layer.objects.active = o
                    bpy.ops.object.modifier_apply(modifier=m.name)
        for key in ("Silver", "Diamond", "Ruby"):
            obs = [o for o in bpy.data.objects if o.type == "MESH" and o.data.materials and o.data.materials[0] == rt[key]]
            if key != "Silver":  # facets must stay hard: flat normals, so each facet catches the light on its own
                for o in obs:
                    for p in o.data.polygons:
                        p.use_smooth = False
            if len(obs) > 1:
                bpy.ops.object.select_all(action="DESELECT")
                for o in obs:
                    o.select_set(True)
                bpy.context.view_layer.objects.active = obs[0]
                bpy.ops.object.join()
            if obs:
                obs[0].name = key
        k = 0.22 / 0.95
        root.scale = (k, k, k)
        root.rotation_euler[2] = math.pi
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
    aimz = 0.12 if LK["plate"] == "frost" else H * 0.5  # frost: velvet top meets the ring's base in the Lens
    cam.location = (0.0, 4.6, aimz)
    aim(cam, (0, 0, aimz))
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = 4.6
    cam.data.dof.aperture_fstop = 0.15 if LK["plate"] == "frost" else 5.6  # scene is ~10x real scale: macro-like bokeh needs a very wide aperture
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
    PX = (240, 400)
    STEP = 10
    if PRODUCT == "ring":  # jewellery needs detail: 24 frames (15 deg) at 340x468, 6x4 atlas, more samples
        W_, H_, ZC, PX, STEP = 0.80, 1.10, 0.49, (340, 468), 15
    ELEV = math.radians(6)
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = max(W_, H_)
    D = 6.0
    cam.location = (0, D * math.cos(ELEV), ZC + D * math.sin(ELEV))
    aim(cam, (0, 0, ZC))
    sc.render.resolution_x, sc.render.resolution_y = PX
    sc.cycles.samples = 128 if PRODUCT == "ring" else 48
    os.makedirs(OUT, exist_ok=True)
    n = 0
    nmax = int(argv[4]) if len(argv) > 4 else 360 // STEP
    for y in list(range(0, 360, STEP))[:nmax]:  # 36 frames, 10° steps (the card cross-fades neighbours)
        set_yaw(y)
        sc.render.filepath = os.path.join(OUT, "body_%03d.png" % y)
        bpy.ops.render.render(write_still=True)
        n += 1
    print("layer body", n, "win", W_, H_, ZC)
