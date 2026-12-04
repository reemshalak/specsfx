# Blender headless: build SpecsFX UI thumbnails (product cut-outs + template cards).
import bpy, numpy as np, os, sys, math
ROOT = "/Users/rs/Downloads/specy learn/specsfx/devpost/blender/exports"
OUT = sys.argv[sys.argv.index("--") + 1]
os.makedirs(OUT, exist_ok=True)

def load(path):
    im = bpy.data.images.load(path)
    w, h = im.size
    a = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)
    return a

def to_img(a, name):
    h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=True)
    im.pixels = a.ravel().tolist()
    return im

def resize(a, w, h):
    im = to_img(a, "tmp")
    im.scale(w, h)
    out = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)
    bpy.data.images.remove(im)
    return out

def crop_alpha(a, pad=4):
    ys, xs = np.where(a[:, :, 3] > 0.04)
    if len(xs) == 0:
        return a
    y0, y1 = max(0, ys.min() - pad), min(a.shape[0], ys.max() + pad)
    x0, x1 = max(0, xs.min() - pad), min(a.shape[1], xs.max() + pad)
    return a[y0:y1, x0:x1]

def fit(a, W, H):
    h, w = a.shape[:2]
    k = min(W / w, H / h)
    return resize(a, max(1, int(w * k)), max(1, int(h * k)))

def save(a, name):
    im = to_img(a, name)
    im.filepath_raw = os.path.join(OUT, name + ".png")
    im.file_format = "PNG"
    im.save()

def over(bg, fg, x, y):
    h, w = fg.shape[:2]
    region = bg[y:y + h, x:x + w]
    al = fg[:, :, 3:4]
    region[:, :, :3] = fg[:, :, :3] * al + region[:, :, :3] * (1 - al)
    region[:, :, 3:4] = al + region[:, :, 3:4] * (1 - al)

def hexc(s):
    s = s.lstrip("#")
    c = [int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x ** 2.2 for x in c]  # sRGB -> linear (Blender float pixels are linear)

def gradient(W, H, top, bot):
    t, b = np.array(hexc(top)), np.array(hexc(bot))
    a = np.ones((H, W, 4), dtype=np.float32)
    for y in range(H):  # row 0 is the bottom in Blender
        k = y / (H - 1)
        a[y, :, :3] = b * (1 - k) + t * k
    return a

# ---- serum: render the GLB on transparent film ----
def render_serum(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "SerumBottle_small.glb"))
    objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    mn = np.min([np.min([list(o.matrix_world @ v.co) for v in o.data.vertices], axis=0) for o in objs], axis=0)
    mx = np.max([np.max([list(o.matrix_world @ v.co) for v in o.data.vertices], axis=0) for o in objs], axis=0)
    c = (mn + mx) / 2
    size = float(np.max(mx - mn))
    cam_data = bpy.data.cameras.new("cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = size * 1.15
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = (c[0], c[1] - size * 3, c[2] + size * 0.15)
    cam.rotation_euler = (math.radians(87), 0, 0)
    bpy.context.scene.camera = cam
    for loc, e in [((size, -size * 2, size * 2), 600), ((-size * 2, -size, size), 250), ((0, size * 2, size * 2), 400)]:
        ld = bpy.data.lights.new("l", "AREA")
        ld.energy = e * size * size
        ld.size = size
        lo = bpy.data.objects.new("l", ld)
        lo.location = loc
        bpy.context.scene.collection.objects.link(lo)
        d = lo.location - __import__("mathutils").Vector(tuple(c))
        lo.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    bpy.context.scene.world = world
    sc = bpy.context.scene
    for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "CYCLES"):
        try:
            sc.render.engine = eng
            break
        except TypeError:
            pass
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = 320, 480
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)

serum_path = os.path.join(OUT, "_serum_raw.png")
render_serum(serum_path)

frames = {
    "serum": serum_path,
    "can": ROOT + "/cards/sunset/body_000.png",
    "perfume": ROOT + "/cards/perfume/body_000.png",
    "fizz": ROOT + "/cards/fizz/body_000.png",
    "lipstick": ROOT + "/lipcards/case_000.png",
    "ring": ROOT + "/cards/ring/body_000.png",
}
prod = {}
for k, p in frames.items():
    if not os.path.exists(p):
        print("MISSING", p)
        continue
    a = crop_alpha(load(p))
    prod[k] = a
    th = fit(a, 120, 180)
    canvas = np.zeros((192, 128, 4), dtype=np.float32)
    over(canvas, th, (128 - th.shape[1]) // 2, (192 - th.shape[0]) // 2)
    save(canvas, "prod_" + k)

SW = {"room": ("#c3b8a9", "#8b7863"), "studio": ("#fdfcfa", "#e9e4dc"), "irid": ("#ffd1ec", "#b8ecff"), "sunset": ("#ffb38a", "#b59cff")}
# template: (plate or backdrop gradient, product)
TPL = {
    "dewy": ("irid", "serum"), "neon": ("sunset", "serum"), "golden": ("sunset", "serum"), "clean": ("studio", "serum"),
    "limeburst": ("plate_fizz", "fizz"), "noirgold": ("plate_perfume", "perfume"), "blushbloom": ("plate_blush", "lipstick"),
    "rubyfrost": ("plate_ring", "ring"), "sunsetpop": ("plate_sunset", "can"), "crash": ("room", "can"), "winter": ("studio", "serum"),
}
W, H = 256, 160
for tid, (bg, pk) in TPL.items():
    if bg.startswith("plate_"):
        pa = load(ROOT + "/" + bg + ".png")
        ph, pw = pa.shape[:2]
        want = pw * H / W
        y0 = int((ph - want) / 2)
        base = resize(pa[y0:y0 + int(want)], W, H)
    else:
        base = gradient(W, H, *SW[bg])
    if pk in prod:
        th = fit(prod[pk], 110, 140)
        over(base, th, (W - th.shape[1]) // 2, 6)
    base[:, :, 3] = 1
    save(base, "tpl_" + tid)
os.remove(serum_path)
print("THUMBS DONE", sorted(os.listdir(OUT)))
