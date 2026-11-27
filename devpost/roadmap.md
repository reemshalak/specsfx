# SpecsFX Studio: roadmap after the first build

Written 2026-11-20 from the learner's ideas after the first build. Deadline: Dec 7, 2026.

## Already built (first pass)
Onboarding, a floating product (no table), lights, backdrops, the camera frame, 18 stylised presets on a timeline, shot templates, the ghost guide with fallback cards, Record → Shots, and loading cards with fallbacks. LEAF tests are in progress.

## 1. Real VFX from the Asset Library
Replace the hand-made stand-in particles with Asset Library packages. Make our own only where nothing fits.

| Preset / idea | Asset Library candidate |
|---|---|
| Water droplets | Water Drops, Magic Dew |
| Ripples, ocean | Ocean Tool, Ocean Water Material, Dynamic Water Wave |
| Fire | Embers VFX, Cartoon Fire, Fire Caustics |
| Explosion | Smoke VFX + Fireworks VFX / Fireworks Effect |
| Snow, blizzard (Xmas) | Blizzard VFX, Snow VFX, Snowflakes VFX |
| Rain, clouds, fog | Rain VFX, Clouds VFX, 3D Fog |
| Melt, reveal, fade | Mesh Dissolve VFX, Flowmap Deformation Material |
| Sparkle, glam | Sparkles VFX, Glitter VFX, SDF Volumetric Glitter, Bokeh VFX |
| Celebration | Confetti VFX / Confetti Particles |
| Unboxing | Gift Box (Animated) |
| Breaking apart | Breakable Chick (shows the technique) |
| VFX hitting real surfaces | Depth Collision VFX |
| Material looks | Iridescence Material, Gem Material, Rainbow Material |

**Status (2026-11-20):** first batch done.
- Snow, Blizzard, Embers (fire), Smoke (explosion), Sparkles (reveal and fade in) and Confetti (unbox) are installed. Each sits under `SpecsFX_Product > VFX_Emitter > LibraryVFX` as `LVFX_<name>`.
- Each preset's `lib` field in `SpecsFXData.ts` (the registry) names its library effect, and `SpecsFXEffects.ts` turns it on while its clip is active.
- New presets: Snow, Blizzard. New template: Winter wonderland.
- LEAF test: `VFX01_LibraryEffects`.
- Water Drops is a full-screen post effect ("rain on a window"), not product droplets, so it's not used. Droplets, flowers, ripples, cream, melt and drip still use the built-in particles.

**Status, batch 2 (2026-11-20):** 19 library effects in all.
- New presets: Rain, Clouds, Leaves, Splash (Fountain), Bubbles, Fireworks, Galaxy, Light trail, Electric (Electric material on a sphere aura), God rays (3D Fog light cone), Bokeh.
- Ripples now uses the Dynamic Water Waves material on a water disc.
- Unbox now uses the animated Gift Box (lid pops, confetti, then the box shrinks away to reveal the product).
- `lib` can list several effects ("giftbox,unbox").
- The gallery switches to compact name-only tiles (7 columns) when more than 20 presets show, so "All" still fits on one page.
- Golden hour gained god rays; Neon drop gained fireworks.
- Not used: Glitter VFX (face filter with its own camera), Hearts (a game HUD), Water Drops (full-screen filter).
- Mesh Dissolve (for melt) is a full demo rig. It still needs its mesh encoder pointed at our product; to do.
- Visual check (all in preview):
  - Look good: snow, blizzard, confetti, gift box, rain, leaves, bubbles, galaxy (scaled down), light trail, electric (made additive so the black disappears), ripples (now a round water pool).
  - Fireworks only burst when the graph's `spawnTime` parameter is set, so `SpecsFXEffects` now sets it on start and every 1.4 s.
  - Clouds were sky-sized and are now scaled down.
  - Subtle against the pale backdrop: splash, god rays.
  - Needs tuning: bokeh. It's built to float near the viewer and is barely visible in short clips.
- The preview stalls while Lens Studio is in the background.

How: one **effect registry** (data: id → prefab, category, track, default length, placement rule). The gallery, timeline, templates and AI agent all read the same registry. Watch the Specs performance budget: cap how many GPU particle systems run at once.

## 1b. Per-effect control and 3D text (done 2026-11-20)
- **Grab handles:** every library effect has a grab handle (`FX_<name>`, a pink orb with a ring and a label) that shows while the effect plays.
- **Selecting:** pinching a handle selects it and opens the Product tab.
- **Moving and resizing:** drag the handle to move the effect. The Scale and Rotate sliders and two-hand pinch work on it.
- **Colour:** effects with a colour parameter or a tintable material get colour swatches plus ↺ (original):
  - blizzard, bokeh, clouds, fire, explosion, confetti
  - electric, ripples, god rays, bubbles
  - all text
- **3D text:** a Text category with Title, NEW badge, Sale, Limited and Tagline, as extruded Text3D in Poppins. Each block pops in when its clip starts. Text blocks use the same handles, sliders and colours.
- **Tests:** `VFX03_EffectManipulation` and `VFX04_TextBlocks` pass with real pinches and drags. Play-all (36 presets) passes.
- **Text editing (done):**
  - Pinch the words to grab them; the grab box fits the text.
  - The Text inspector has a Style mode (Lock, three fonts: Poppins, Playfair, Bebas; Size 25–300%, Rotate, Depth 0.1–4 cm, colour) and a Type mode (8 quick-text chips and an on-panel keyboard that works in the preview).
  - "Keyboard" opens the Specs system keyboard on glasses; it doesn't show in the preview.
- **Lock in place (done):** works for any selected object. It can't be grabbed or changed by the sliders, and it keeps its world position when the product moves. A locked object's frame turns pink.
- **Wider scale range:** 0.25–3× on the slider and with two-hand pinch, for all objects.
- **Tests:** `VFX05_TextEditLock`; `VFX06_TypeModeShowcase` is a visual check.
- **Record pill overlap:** fixed (pills moved to the lower right).

## 2. Moving and rotating objects
- Make grab-to-move, the rotate ring and the scale handles solid with real pinches and drags (LEAF will show what fails).
- Motion paths: drag the product along a path and record it as a timeline clip.

## 3. Unboxing ideas
Gift box lid pops off with confetti; the box dissolves away (Mesh Dissolve) and the product rises and spins; a slow reveal from fog; a drop from the ceiling with a bounce and dust.

## 4. "Do this…" director agent
Voice or text ("make it snow and orbit the bottle slowly") → Gemini function calling via Remote Service Gateway. The tools are the existing app actions (addPreset, setBackdrop, setLight, placeEffect, applyTemplate, record) and the effect registry is the map of what it can use. Offline fallback: a keyword matcher over the same registry, so the demo works without a key. Needs an RSG token in `ConfigLocal.ts` for the live path.

## 5. Better sound
- Generate sounds before the build and bundle them (no calls at runtime): the local SFX generator, ElevenLabs Sound Effects (needs your key, used only at build time), or the Glitter SFX Pack.
- Each registry effect gets its own sound.

## 6. Real-world mode (first pass done 2026-11-20)
- **Real-world mode switch** (Set tab) hides the virtual floor and backdrop. **Place on a real surface** arms placement: the next pinch on empty space casts a ray, and the set (product, lights, effects) moves so the product base sits on the hit, capped at 4 m.
- **World Query:** `SpecsFXWorld` uses WorldQueryModule. Test WRL01 showed it returns **no real hits in Lens Studio's preview**, so the preview falls back to a virtual floor plane (y = -142). Real surfaces are feel unproven until tried on Specs.
- **New presets:**
  - Ocean flood: a water sheet spreads 4.4 m wide and rises.
  - Floor break: glowing cracks, a magma pit (glow, not a dark hole, because of the additive display), and 14 chunks arcing up to about 0.5–0.8 m.
  - Drop in: falls from 1.2 m with bounces and a dust ring.
- **Tests:** `WRL01_SurfaceProbe` and `WRL02_RealWorldMode` (param keep=1 leaves the scene placed).
- **Layout (fixed):**
  - The studio pill row (Record, crop, Ask Spec, Send) moved to the lower right, under the Camera window. It no longer covers the left window or the ghost.
  - In real-world mode, `applyLayout()` lifts the timeline from y -44 to -26, out of the floor sight-line, and turns the whole window group (yaw) to face where the product was placed. The ghost hovers beside the placed product.
  - Studio mode and resetPlacement restore the authored layout.
  - WRL02 checks all of this.
- **Ideas from the learner:**
A toggle between **Studio** and **Real world**. Real world hides the backdrop and floor and places things on real surfaces with World Query hit tests. Ideas:
- the product falls from above onto your real floor;
- an ocean floods across the floor;
- the floor cracks and breaks (crack decal, falling chunks, a dark hole);
- a blizzard fills the room;
- fireworks over the table.

First, test whether World Query works in Lens Studio's preview. If it doesn't, use the preview's simulated room as the stand-in. Label it "feel unproven" until it's tried on real glasses.

## 7. Seasonal templates
Xmas blizzard, New Year fireworks, summer ocean, Valentine's glitter. Each one sets the backdrop or real-world mode, lights and clips.

## Skill files?
- Inside the Lens: the effect registry plus motion "recipes" as data. This does the guided-motion job.
- A Claude skill file only pays off if you'll repeat this workflow in other projects. It can wait until after the hackathon.

## Suggested order
1. Finish the LEAF tests and fix what fails.
2. Effect registry + Asset Library VFX (biggest visual win for the video).
3. Movement/rotation polish + unboxing.
4. Real-world mode (test World Query in the preview first).
5. Director agent.
6. Sound upgrade + seasonal templates.
7. Demo video + public repo.


## Update 2026-11-23
- Rain uses a lighter copy of the package graph (`Assets/SpecsFX/VFX/VFX_RainLite.graphVfx`): 3,000 particles/s and 450 max, down from 7,000/s and 1,000.
- Pills moved closer, to (22,-28,-55), after the arm-reach test showed the far-right spot was out of reach.
- The arm-reach test (DC08_RecordIKReach) is still untested at the new spot: the run never reports in the preview.
- All other LEAF tests pass.

## Update 2026-11-24: real-world UX rebuild
- **Guided start:**
  - Real world no longer opens the studio windows.
  - Start → Real world → product → template / Start new, then a floor reticle (pink ring + dot) follows your hand ray or gaze on the surface.
  - It has the Asset Library "Tap" hint (Hint Variety Pack) and a "Pinch to place it here" label.
  - Pinch → the product drops onto the spot.
- **Transform handles (SpecsFXGizmo):** Unity/Blender-style handles on whatever is selected.
  - Move: red X / green Y / blue Z arrows plus a yellow floor square.
  - Rotate: three rings.
  - Scale: a white cube.
  - Drawn on top, sized by distance, driven by the exact hand ray (axis/plane maths, no far-field drift).
  - The old frame's corner spheres and ring were decoration only and are gone.
- **Compact real-world toolbar (SpecsFXRealBarUI):** one small glass bar beside the product with a status line.
  - Move / Rotate / Scale / Set key / Effects / Timeline / Record / Windows.
  - Effects and Timeline open only that window.
- **Clean take:** Record in real world hides every authoring aid until the take ends (toolbar, handles, outline, effect orbs, labels, ghost, windows).
- **Tests:**
  - `WRL06_GuidedRealWorld` (place, floor drag, X arrow, ring, scale cube, toolbar) passes.
  - `DEMO01_RealWorldShot` (the demo run, 40 s) passes.
  - Regression: DC01, DC02, VFX03, VFX05, WRL02, WRL04, WRL05 and HERO01 pass.
- **Demo video:**
  - `tools/record_demo.sh` screen-records the Lens Studio window while DEMO01 runs and writes `~/Desktop/SpecsFX_CanCrash_demo.mp4`.
  - Lens Studio has no way to save its preview as video.
  - Needs macOS Screen Recording permission for the app that runs it.
- **Real-world size (2026-11-24):**
  - In real world the product's 1.0× is life size: the can is 12.2 cm, the serum 10 cm and the perfume 11 cm.
  - How: each product's model height is measured from its mesh bounds; the models are about 2× life.
  - Toolbar **1:1** snaps to life size; **Giant** animates to 8× life (the CGI-ad look, a ~1 m can). The scale cube goes up to 25× life (~3 m). The status line shows the height, e.g. "8.0× life · 98 cm tall".
  - Effects parented to the product scale with it.
  - The Asset Library has no "real-world scale" setting: Specs units are already cm.
  - Tests: WRL06 checks 12.2 cm / ~98 cm / back to 12.2 cm.
- **Record take (2026-11-26):**
  - "Record take" counts 3-2-1, then plays the take clean, with a red camera frame, a REC bar and a progress fill.
  - It ends on a card with a still of the shot and two buttons: Replay (plays the take again without saving) and Send to library.
  - Takes mirror to the web Shots tab and library through the bucket: `shots/<code>-<take>-recorded|sent.json`. The page refreshes every 8 s and shows one card per take.
- **Live web studio:** `web/` is the full studio (three.js), library and storyboard, paired on code DEMO. The real round trip is tested by SYNC02. End to end by E2E01. Offline by SYNC03 and `?offline=1`.

## Update 2026-11-27: Lime Burst premium template
- **Template "Lime Burst (Soda)":**
  - Product "Can (Specs Fizz)", 12.2 cm, from `Assets/SpecsFX/LimeBurst/`, using the GLBs from `devpost/hero/lens_assets`.
  - The can drops and spins in (540°).
  - On impact, 13 lemon and lime pieces (wholes and halves) and 5 ice cubes burst out fast, then drift in slow motion.
  - The splash flipbook (10 meshes, 0.12 s a frame) plays under the can.
  - It ends on a packshot with the title "SPECS FIZZ".
  - Code: `SpecsFXLimeBurst.ts`.
- **Look:**
  - Lights: a hard directional key, white and lime point rims, low ambient, and an emerald env map for reflections.
  - The glossy can and clear condensation beads are glossy PBR.
  - The Specs display is additive, so black is see-through and a dark void doesn't read. The mood comes from an additive emerald glow behind the can instead, and the studio floor and backdrop hide while the effect plays.
- **Ad camera (4 shots):** close label → wide burst → low splash → packshot.
  - On Specs the head is the camera, so the whole set moves around a fixed eye pose and returns when the clip ends.
- **Known asset issue:** `lime.glb` holds a can, not a lime, so whole limes use the lemon mesh tinted green.
- **Perf:**
  - Triangles: the can has 36k, each fruit 2.5k–5k, each splash frame 5k (one visible at a time).
  - The preview runs at about 23 fps during the burst.
  - Not yet measured on device.
- **Test:** `HERO02_LimeBurst`.
  - `mode=still at=<s>` freezes a frame for screenshots.
  - `mode=record` presses Record and plays the whole take ("Take 2" in the last run).
  - Regression: DC01, DC06 and SYNC01 pass.
