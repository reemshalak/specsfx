import bpy, math, os, sys, random
D = sys.argv[sys.argv.index("--") + 1]; OUT = sys.argv[sys.argv.index("--") + 2]
bpy.ops.wm.read_factory_settings(use_empty=True)
for f in ("Satin", "Lipstick", "Petal"):
    bpy.ops.import_scene.gltf(filepath=os.path.join(D, f + ".glb"))
pet = bpy.data.objects["Petal"]
random.seed(3)
for i in range(14):
    c = pet.copy(); c.data = pet.data; bpy.context.collection.objects.link(c)
    c.location = (random.uniform(-0.07, 0.09), random.uniform(-0.1, 0.06), random.uniform(0.02, 0.17))
    c.rotation_euler = (random.uniform(0, 6), random.uniform(0, 6), random.uniform(0, 6))
pet.location = (0.03, -0.02, 0.003)
sc = bpy.context.scene
cam = bpy.data.cameras.new("c"); cam.lens = 85; co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co)
co.location = (0.05, -0.30, 0.13); co.rotation_euler = (math.radians(80), 0, math.radians(9)); sc.camera = co
def light(n, loc, e, col, size=0.3):
    l = bpy.data.lights.new(n, "AREA"); l.energy = e; l.color = col; l.size = size
    o = bpy.data.objects.new(n, l); sc.collection.objects.link(o); o.location = loc
    d = -o.location; o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
light("key", (-0.35, -0.25, 0.4), 60, (1, 0.93, 0.95))
light("rimL", (-0.25, 0.3, 0.15), 40, (1, 0.45, 0.7), 0.15)
light("rimR", (0.25, 0.3, 0.2), 35, (1, 0.9, 0.95), 0.15)
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.005, 0.02, 1)
try: sc.render.engine = "BLENDER_EEVEE_NEXT"
except TypeError: sc.render.engine = "BLENDER_EEVEE"
sc.render.resolution_x, sc.render.resolution_y = 540, 960
sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
