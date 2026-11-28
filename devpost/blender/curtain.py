# Hanging silk curtain for the ad sets (cloth-sim skill): pleated top edge pinned with a SOFT falloff,
# silk settings, floor collider so the hem pools, 60-frame settle, export the settled final frame.
# Scale: hero product = 0.124 m tall; the curtain hangs from 0.55 m and is 0.62 m long (pools on the floor).
import bpy, math, os, sys
OUT = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
W, L, TOP, PLEATS = 0.42, 0.62, 0.55, 9
bpy.ops.mesh.primitive_grid_add(x_subdivisions=48, y_subdivisions=72, size=1)
c = bpy.context.object; c.name = "Curtain"
for v in c.data.vertices:  # stand the grid up: x across, z down from the rod; pleat the top edge in depth
    x, y = v.co.x, v.co.y + 0.5  # y 0 (bottom) .. 1 (top)
    v.co.x = x * W
    v.co.z = TOP - (1 - y) * L
    v.co.y = 0.018 * math.sin(x * math.pi * 2 * PLEATS) * (0.4 + 0.6 * y)  # gathered pleats, strongest at the rod
pin = c.vertex_groups.new(name="PIN_Cloth")
for v in c.data.vertices:  # soft falloff over the top ~6 % (hard binary pins crease badly)
    w = max(0.0, min(1.0, (v.co.z - (TOP - 0.035)) / 0.035))
    if w > 0: pin.add([v.index], w, "REPLACE")
bpy.ops.mesh.primitive_plane_add(size=3, location=(0, 0, 0))
floor = bpy.context.object; floor.modifiers.new("col", "COLLISION")
bpy.context.view_layer.objects.active = c
cm = c.modifiers.new("cloth", "CLOTH"); st = cm.settings
st.quality = 10; st.mass = 0.15; st.bending_stiffness = 0.2; st.air_damping = 1.5
st.vertex_group_mass = "PIN_Cloth"; st.pin_stiffness = 1.0
cm.collision_settings.distance_min = 0.002; cm.collision_settings.use_self_collision = False
sc = bpy.context.scene; sc.frame_start = 1; sc.frame_end = 60; cm.point_cache.frame_end = 60
# a soft breeze during the pre-roll swings the folds, then it settles
bpy.ops.object.effector_add(type="WIND", location=(0, -0.5, 0.3), rotation=(math.radians(90), 0, 0))
wind = bpy.context.object; wind.field.strength = 0.6; wind.field.flow = 0.5
wind.field.strength = 0.6; wind.keyframe_insert('field.strength' if False else 'location', frame=1)
for f in range(1, 61):
    wind.field.strength = 0.6 if f < 25 else 0.0
    sc.frame_set(f)
bpy.ops.object.select_all(action="DESELECT"); c.select_set(True); bpy.context.view_layer.objects.active = c
bpy.ops.object.modifier_apply(modifier="cloth")
sm = c.modifiers.new("sm", "SMOOTH"); sm.iterations = 3
sol = c.modifiers.new("s", "SOLIDIFY"); sol.thickness = 0.0012
sub = c.modifiers.new("sub", "SUBSURF"); sub.levels = 1
bpy.ops.object.shade_smooth()
m = bpy.data.materials.new("Silk"); m.use_nodes = True; c.data.materials.append(m)
for o in (floor, wind): bpy.data.objects.remove(o)
lo = min((c.matrix_world @ v.co).z for v in c.data.vertices)
print("CURTAIN lowest z", round(lo, 4), "verts", len(c.data.vertices))
bpy.ops.object.select_all(action="DESELECT"); c.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "Curtain.glb"), use_selection=True, export_apply=True, export_yup=True)
print("CURTAIN_OK")
