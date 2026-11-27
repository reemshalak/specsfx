# Exports the "Lime Burst" assets for Lens Studio: branded can, lime/lemon halves, baked splash flipbook.
#   Blender -b --factory-startup <OUT>/fizz_lime.blend -P export_lens_assets.py -- <lens_assets dir>
import bpy, bmesh, math, os, sys
from mathutils import Vector
OUT = sys.argv[sys.argv.index("--") + 1]; os.makedirs(OUT, exist_ok=True)
S = bpy.context.scene
def pbr(name, col, metal=0.0, rough=0.3, emit=None):
    m = bpy.data.materials.new(name)
    if not m.node_tree: m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rough
    if emit: b.inputs["Emission Color"].default_value = (*emit, 1); b.inputs["Emission Strength"].default_value = 1.0
    return m
def export(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.hide_viewport = False; o.hide_set(False); o.hide_render = False; o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name), export_format="GLB", use_selection=True, export_apply=True, export_animations=False)
    print("EXPORTED", name)
S.frame_set(1)
can = bpy.data.objects["Can"]
# 1) can: replace the height-ramp shader with real material slots per band (GLB can't carry the ramp)
bands = [(0.0, 0.0122, "Silver", (0.8, 0.8, 0.83), 1.0, 0.2), (0.0122, 0.0305, "Green", (0.01, 0.16, 0.05), 0.35, 0.16),
         (0.0305, 0.0384, "Lime", (0.55, 1.0, 0.05), 0.35, 0.16), (0.0384, 0.0403, "Lemon", (1.0, 0.85, 0.05), 0.35, 0.16),
         (0.0403, 0.1049, "Green2", (0.01, 0.16, 0.05), 0.35, 0.16), (0.1049, 1.0, "Silver2", (0.8, 0.8, 0.83), 1.0, 0.2)]
can.data.materials.clear()
for lo, hi, n, c, me, r in bands: can.data.materials.append(pbr("Can" + n, c, me, r))
for p in can.data.polygons:
    z = sum(can.data.vertices[v].co.z for v in p.vertices) / len(p.vertices)
    p.material_index = next(i for i, b in enumerate(bands) if b[0] <= z < b[1])
kids = [o for o in can.children_recursive if o.type == "MESH" and o.name not in ("Cylinder",) and not any(m.type == "FLUID" for m in o.modifiers)]
can.rotation_euler = (0, 0, 0); can.location = (0, 0, 0)
export([can] + kids, "specsfizz_can.glb")
# 2) lime / lemon halves + whole (cut faces get a flat flesh colour)
flesh = {"LimeCut": (0.62, 0.86, 0.22), "LemonCut": (1.0, 0.86, 0.25)}
for o in bpy.data.objects:
    for i, m in enumerate(o.data.materials if o.type == "MESH" else []):
        if m and m.name in flesh: o.data.materials[i] = pbr(m.name + "Flat", flesh[m.name], 0, 0.15)
done = set()
for o in bpy.data.objects:
    if o.type != "MESH" or not o.data.materials: continue
    names = [m.name for m in o.data.materials if m]
    kind = ("lime" if any("lime" in n.lower() for n in names) else "lemon" if any("lemon" in n.lower() for n in names) else None)
    if not kind: continue
    half = any("Cut" in n for n in names); key = kind + ("_half" if half else "")
    if key in done or o.hide_render and not half and key in done: continue
    o.animation_data_clear(); o.location = (0, 0, 0); o.rotation_euler = (0, 0, 0); o.scale = (1, 1, 1)
    export([o], key + ".glb"); done.add(key)
# 3) splash flipbook: the baked liquid surface every 3 frames while the can plunges in (118 → 160)
dom = bpy.data.objects["Splash"]; dg = bpy.context.evaluated_depsgraph_get(); n = 0
for f in range(118, 158, 4):
    S.frame_set(f); dg = bpy.context.evaluated_depsgraph_get(); ev = dom.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev); o = bpy.data.objects.new("splash_%02d" % n, me); S.collection.objects.link(o)
    o.location = dom.matrix_world.translation * 0; o.matrix_world = dom.matrix_world.copy(); o.matrix_world.translation -= Vector((3.0, 0, 0))
    dc = o.modifiers.new("d", "DECIMATE"); dc.ratio = max(0.012, min(1.0, 5000 / max(1, len(me.polygons))))
    o.data.materials.clear(); o.data.materials.append(pbr("Juice", (0.35, 0.78, 0.02), 0, 0.02))
    export([o], "splash_%02d.glb" % n); print("SPLASH", f, len(me.polygons)); n += 1
print("ASSETS DONE", n)
