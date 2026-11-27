# SpecsFX (Lens Studio 5.23, Specs) — where ad pieces live
Project: `/Users/rs/Downloads/specy learn/specsfx` · scripts in `Assets/Scripts/SpecsFX/`

- Looks (lights, env strips, backdrop, floor, premade set): `SpecsFXLook.ts` → `LOOKS` (LookDef: key/rims/top/ambient/env/backdrop/floor/set/tint).
  Sets come from `SpecsFX_SetRig` (Set_Satin / Set_Water / Set_Podium, built by `devpost/blender/*.py`).
- Shot lists: `SpecsFXLimeBurst.ts` → `MOVES[lookId]` = [start, end, fromPose, toPose, out, sway]; pose = [dist, height, yaw, pitch, roll].
  + pitch = high angle. Distances are scaled ×0.6 (CAM_SCALE) because the preview lens is ~80° vertical.
  The camera is the viewer's head: "camera moves" move the whole set; keep height small and use pitch for high/low angles.
- Rituals / elements: `SpecsFXLimeBurst.ts` (can plunge + fruit burst + splash flipbook), `SpecsFXBloom.ts` (petals),
  `SpecsFXRitual.ts` (can-open liquid ribbon, lipstick cap-off + swivel, perfume spritz). Each is a pure function of clip time.
- Templates (product + clips + title + tints): `SpecsFXData.ts` → `TEMPLATES`; presets in `PRESETS`.
- Title end card: `SpecsFXEffects.placeAdTitle` (flat Playfair, screen-locked, depthTest off).
- Record: LEAF scenario `HERO02_LimeBurst` with `parameters: {mode:"record", template:"<id>"}` (key is `parameters`, values strings);
  Preview input = Multimedia `devpost/preview/black.jpg`; toggle Preview "Record Video" (AXCheckBox) before/after; Save dialog → Save (915,555).
  Find take starts on a 1 fps contact sheet (UI frames between takes), cut 11.8 s each.

Gotchas already paid for: GLBs import Y-up (don't rotate planes again); Blender bmesh ops use mesh-local coords;
`// comments` inside chained calls break TS; end-card title needs depthTest=false; template params key is `parameters`;
recompile restarts the Lens (~20 s) — wait before running a scenario; VFX trail colour is baked (not tintable).
