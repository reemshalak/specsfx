"""Ruby Frost snow bed: a real-time snow mound the live ring sits in (Lens GLB, same frame as RubyRing_v2.glb).

Poly Haven "Snow 02" scan (CC0, exports/tex/snow_02, 512 px copies in 512/): colour + normal map, scan displacement
baked into a 100x100 grid, a soft mound around the ring (its band sinks into the snow) that dips below the studio
floor at the edges so there is no visible rim.

  blender -b --python devpost/blender/snowbed.py -- <out.glb>
"""
import math
import os
import sys

import bpy

OUT = sys.argv[sys.argv.index("--") + 1]
HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, "exports/tex/snow_02")

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# ring units (the ring is 0.95 tall, band bottom at z=0); exported with the ring's scale so both share a frame
R = 2.6
bpy.ops.mesh.primitive_grid_add(x_subdivisions=int(os.environ.get("SNOW_GRID", "100")), y_subdivisions=int(os.environ.get("SNOW_GRID", "100")), size=2 * R)
snow = bpy.context.object
snow.name = "Snow"
me = snow.data
uv = me.uv_layers.active.data
for d in uv:  # 2x2 tiles across the bed: grain at a believable size next to the ring
    d.uv = (d.uv[0] * 2.0, d.uv[1] * 2.0)

# scan displacement (fine crust) + a mound that buries the lower band and falls away below the floor at the edge
dimg = bpy.data.images.load(os.path.join(TEX, "snow_02_disp_2k.png"))
dimg.colorspace_settings.name = "Non-Color"
W, H = dimg.size
px = list(dimg.pixels)
loops_uv = {}
for poly in me.polygons:
    for li in poly.loop_indices:
        loops_uv[me.loops[li].vertex_index] = uv[li].uv.copy()
for v in me.vertices:
    x, y = v.co.x, v.co.y
    r = math.hypot(x, y)
    u, w = loops_uv[v.index]
    ix, iy = int((u % 1.0) * (W - 1)), int((w % 1.0) * (H - 1))
    disp = px[(iy * W + ix) * 4] - 0.5
    mound = 0.13 * math.exp(-(r / 1.3) ** 2)  # buries ~0.1 of the band
    edge = -0.08 * max(0.0, (r - 1.6) / (R - 1.6)) ** 1.5  # dips under the studio floor
    drift = 0.025 * math.sin(1.7 * x + 0.6) * math.cos(1.3 * y - 0.4)
    v.co.z = mound + edge + drift + 0.045 * disp
for p in me.polygons:
    p.use_smooth = True

m = bpy.data.materials.new("Snow_RT")
m.use_nodes = True
nt = m.node_tree
b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
di = nt.nodes.new("ShaderNodeTexImage")
di.image = bpy.data.images.load(os.path.join(TEX, os.environ.get("SNOW_TEX", "512") + "/diff.jpg"))
nt.links.new(di.outputs["Color"], b.inputs["Base Color"])
ni = nt.nodes.new("ShaderNodeTexImage")
ni.image = bpy.data.images.load(os.path.join(TEX, os.environ.get("SNOW_TEX", "512") + "/nor.jpg"))
ni.image.colorspace_settings.name = "Non-Color"
nm = nt.nodes.new("ShaderNodeNormalMap")
nt.links.new(ni.outputs["Color"], nm.inputs["Color"])
if os.environ.get("SNOW_NORMAL", "1") == "1":  # off: low-res normal maps drew bright veins in the Lens
    nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
else:
    nt.nodes.remove(nm)
    nt.nodes.remove(ni)
b.inputs["Roughness"].default_value = 0.75
me.materials.append(m)

root = bpy.data.objects.new("SnowRoot", None)
sc.collection.objects.link(root)
snow.parent = root
k = 0.22 / 0.95  # same as RingRoot in product_cards.py glb mode
root.scale = (k, k, k)
root.rotation_euler[2] = math.pi
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_image_format="JPEG")
print("exported", OUT, len(me.polygons) * 2, "tris")
