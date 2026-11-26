# SpecsFX Studio: UX audit

Date: 2026-11-26. Method: read every script in `Assets/Scripts/SpecsFX/`, the brief and the mockup, and inspected the live preview (scene graph and runtime captures). The build session was running LEAF tests in the same preview, so the audit did not drive pinches; every finding below is traced to the code path that produces it.

Severity: **S1** blocks a goal or loses work · **S2** a pro expects it and will hunt for it · **S3** polish.

## 1. Goals tried

| # | Goal | Persona | Expected | What happens | Stuck? | Sev |
|---|------|---------|----------|--------------|--------|-----|
| G1 | Place and move the product | New | Pinch spot, then drag | Works. Studio: SIK drag. Real world: Unity-style gizmo (red/green/blue arrows, yellow floor square) | No | — |
| G2 | Delete something, then undo | Both | Delete key / ✕ on selection, Ctrl+Z | No delete for scene objects. Only timeline clips have ✕. No undo anywhere | **Yes** | **S1** |
| G3 | Duplicate the product | Pro | Ctrl+D / Alt-drag | Not possible | **Yes** | S2 |
| G4 | Insert a new object | Both | "Add" menu | Only through presets (VFX, text blocks). No "Add product" while editing | Partly | S2 |
| G5 | Scale, rotate, snap | Pro | Gizmo + increments | Gizmo and sliders work. Snap to surface toggle exists; no rotate/scale increments | Partly | S3 |
| G6 | Frame the camera, see its frustum | Pro | Camera body, frustum, safe frame | Body and frame exist, but frustum lines are 0.08 cm thick at 18% white: invisible at 1 m. No safe-area guide | **Yes** (can't read the shot volume) | **S2** |
| G7 | Wireframe / solid view | Pro | Viewport shading switch (Z in Blender) | None | **Yes** | S2 |
| G8 | Move, hide or turn off the ghost guide | Both | Grab it, or a toggle | Ghost position is rewritten every frame by the bob, so it can't be moved. No hide. Only the speech bubble has ✕ | **Yes** | **S1** |
| G9 | Hide or show panels | Both | One toggle (Tab in Blender, Shift+Space in Unity) | Studio mode: no way to hide windows. Real world: "Windows" button on the toolbar | **Yes** (studio) | **S1** |
| G10 | Record a clean take (my choice) | Both | Option: hide UI or keep it | Clean take is forced on in real world and never happens in studio mode. No choice | **Yes** | **S1** |
| G11 | Reorder or remove clips | Pro | Drag clip, ✕, Delete | Drag in time, resize, ✕ work. No undo after ✕ | Partly | S2 |
| G12 | Find a feature | New | Labels, one place for scene tools | Tools are split across 5 tabs + pills + toolbar (real world only). No scene list | Partly | S2 |
| G13 | Recover from a mistake | New | Undo, reset | Only "reset placement" (real world). No undo | **Yes** | **S1** |
| G14 | See and pick objects by name | Pro | Outliner with eye + lock | None. Lock exists but only inside the Product tab for the selection | **Yes** | S2 |

## 2. Feature-by-feature versus Blender, Unity, After Effects

| Feature | Blender | Unity | After Effects | SpecsFX today | SPECS adaptation |
|---|---|---|---|---|---|
| Transform gizmo, X/Y/Z colours | G/R/S, red/green/blue | W/E/R, red/green/blue | Anchor + axis arrows | ✅ Red/green/blue arrows, rings, scale cube, drawn on top, sized by distance | Keep. Handles already big; fine |
| Selection outline | Orange outline | Orange outline | Bounding box | ✅ Frame on select/hover; lock shows a different frame | Keep |
| Outliner, eye + lock | Outliner: eye, camera, lock | Hierarchy: eye, pick lock | Layers: eye, solo, lock | ❌ | Glass list of scene objects, big rows: name (pinch to select), 👁 and 🔒 buttons |
| Delete / duplicate / undo-redo | X, Shift+D, Ctrl+Z | Del, Ctrl+D, Ctrl+Z | Del, Ctrl+D, Ctrl+Z | ❌ (clip ✕ only) | Toolbar buttons: Undo, Redo, Duplicate, Delete, 3 cm+ targets. Delete is soft (hide + undo) |
| Viewport shading | Z: wire/solid/material/rendered | Shading mode dropdown | Draft 3D / fast previews | ❌ | One "Shading" button cycling Rendered → Solid → Wireframe |
| Camera gizmo, frustum, safe frame | Camera + passepartout + safe areas | Frustum gizmo | Comp safe guides | ⚠️ Frame yes, frustum invisible, no safe guide | Thick tinted frustum lines + inner 90% safe frame |
| Keyframes + scrubbing | Dope sheet, I key | Animation window | ◆ stopwatch, J/K | ✅ ◆ Set key, ruler scrubbing, eased playback | Show ◆ on the timeline ruler (later) |
| Grid + snapping | Ctrl snap, increments | V-snap, grid snap | Snapping toggle | ⚠️ Snap to surface only | Add 15° / 10% steps (later) |
| Context menus | Right-click, W, Shift+A | Right-click | Right-click | ❌ | Long-pinch on an object → radial menu (later; feel unproven) |
| Panel dock / move / hide | Drag editors, Ctrl+Space | Dock tabs | Workspaces | ⚠️ visionOS grabbers move windows; no hide in studio | "Panels" toggle; windows tuck away and come back where you left them |
| Frame selected | Numpad . | F | — | ❌ | "Frame" button: moves the virtual camera to face the selection (later) |
| Guide / assistant | — | — | — | ⚠️ Can't move or hide the ghost | Grab to move, "Guide" toggle to hide |
| Record / render | F12 render | Recorder | Render queue | ⚠️ Clean take forced in real world, absent in studio | Clean-take switch next to Record (default on) |

## 3. Findings by persona

**First-time user**
- The ghost floats right of the windows and can't be moved out of the way (G8). The first thing new users try with a character in AR is to grab it.
- No undo makes every tap feel risky (G2, G13). A wrong template replaces the whole timeline with no way back.
- In studio mode the four windows fill the view and there is no "hide panels" to look at the shot (G9).

**Pro VFX / 3D artist**
- Expects Del, Ctrl+D, Ctrl+Z on the selection; none exist (G2, G3).
- Wants to read the shot volume: the camera frustum is effectively invisible (G6), and there is no safe frame.
- Wants wireframe to see through VFX to the product, and solid to judge silhouette without lights (G7).
- Wants a scene list with eye and lock to isolate one effect (G14).
- Wants a render without UI that it controls itself (G10).

## 4. Prioritized fix list

| P | Fix | Goals | Status |
|---|-----|-------|--------|
| 1 | Undo / redo stack (transforms, deletes, duplicates, clip removals, backdrop/light changes) | G2, G13, G11 | Done |
| 2 | Delete (soft, undoable) and Duplicate for the selection | G2, G3 | Done |
| 3 | Ghost guide: grab to move (bob stays around the new spot), Guide toggle to hide/show | G8 | Done |
| 4 | Panels show/hide toggle in both modes | G9 | Done |
| 5 | Clean-take switch for Record (hide UI, or keep it), works in studio and real world | G10 | Done |
| 6 | Viewport shading: Rendered → Solid → Wireframe | G7 | Done |
| 7 | Visible camera frustum + safe frame | G6 | Done |
| 8 | Outliner with select, eye and lock per object | G14, G12 | Done |
| 9 | Frame selected (virtual camera faces the selection) | — | Later |
| 10 | Long-pinch radial context menu | — | Later (feel unproven) |
| 11 | Rotate/scale increments, ◆ markers on the ruler | G5 | Later |
| 12 | "Add" menu for a second product | G4 | Later |

All of 1–8 sit on one new **Edit toolbar** (glass bar, white icons) under the timeline in studio mode and beside the real-world toolbar in real world, so pros find them in one place.

## 5. Feel unproven
Grabbing the ghost with real hands, the size of toolbar targets at arm's length, and whether wireframe reads well on an additive display (wire lines are bright, so they should) can only be judged on glasses.

## 6. What shipped (2026-11-26)

- **Edit bar** (`SpecsFXEditBarUI.ts`): Undo · Redo · Copy · Delete · Lit/Solid/Wire, then Outliner · Panels · Guide · Clean. Light frosted glass, iridescent border, white icons; a header above the windows in the studio, above the toolbar in real world. Its status line says what just happened ("Undid: move Product").
- **Undo / redo** (`SpecsFXEditor.ts`, 60 steps): hand drags, gizmo drags, scale/rotate sliders (a burst of slider moves is one step), copy, delete, eye, lock, ghost move, and timeline/set edits (add/move/resize/remove clip, templates, backdrop, light sliders, rim colour).
- **Delete**: copies are removed; an effect loses its clips; set pieces (product, camera, lights, backdrop) point you to the eye instead of being destroyed. Everything can be undone.
- **Copy**: duplicates the product (or a copy) as a selectable prop beside it, toward your right.
- **Shading** (`SpecsFXShading.ts`): Lit → Solid (clay) → Wire (line edges built from the mesh triangles) for the product, copies and backdrop. It stays on when you swap products.
- **Outliner** (`SpecsFXOutlinerUI.ts`): product, copies, camera, backdrop, lights, VFX emitter, and the effects in the shot. Pinch a name to select it, the eye to show or hide it, the lock to pin it. The eye on an effect keeps it off even while its clip plays.
- **Ghost guide**: grab it to move it (the bob continues from the new spot in both modes; undoable). Guide off hides the ghost and its idle lines; Rate my shot and Ask Spec still show their cards.
- **Panels**: tucks away every window, the pills and the outliner, then brings back exactly what was open.
- **Clean take**: your choice, in both studio and real world. On (default) hides all UI, handles and the ghost while recording. Off keeps them and says so.
- **Camera**: the frustum lines are about 3× thicker and tinted aqua. A pink inner 90% safe-frame guide is added.

Tests: new LEAF `EDIT01_EditorTools` passes twice with real pinches on the bar and outliner (about 60 s). Regressions pass: DC02_SelectManipulate, DC04_SetCamera, DC05_TimelineDragMoveResize, DC06_Templates, DC08_Record, WRL06_GuidedRealWorld.
Feel unproven: grabbing the ghost with real hands, and how easy the 7.4 × 3.3 cm bar targets and 3 cm outliner icons are to hit at arm's length.
