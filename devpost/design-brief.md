---
status: approved
---

# Design brief: SpecsFX Studio

<!-- Written with plan-lens from the learner's description and interview. Values they didn't choose are marked (default). Restored on 2026-11-20 after the original devpost/ folder went missing; content matches the version approved in the planning chat. -->

## The one spatial moment
You stand in a virtual studio in your own room with a 3D product on a table. You pick a backdrop (for example a green screen wall), move the key, fill and rim lights with your hands, place a camera and frame the shot. You then drag motion and VFX presets onto a timeline (for example a slow orbit with water droplets), play it and record the shot. An AI guide, which you can talk to by voice (for example Gemini Live) or by text, gives feedback on the shot as suggestion cards you can apply.

The same studio also lets VFX artists, directors and actors visualise a scene instantly with the glasses. They can plan a whole film idea and each shot directly in the room: drop in walls (green screen or backgrounds), drag 3D products and VFX where they want them, set up a camera and capture exactly that shot.

## Why it belongs on glasses
- Uses: draws in the world, leaves your body free, and shares your view (the studio sits in your real room).
- Why it's better than the phone or laptop version for VFX and film planning: you and the actors stand inside the planned shot at real size, and the camera captures what you set up.
- Why it's better than a 2D editor for product shots: you walk around a product at real size and place lights in 3D space with your hands.

## Product or overlay
- Type: both. The studio is the product, and it also overlays the real scene: VFX and objects are placed on real surfaces (table, floor, wall) in your room, and VFX can be masked to real things in the scene.
- What the real version would sense: real surfaces (table, floor, wall) so objects, backdrops and VFX snap onto them at real size, and real objects in the scene so a VFX can be masked to or around them. It could also turn a photo of your product into 3D.
- Stand-in for the preview:
  - Surfaces: the preview has no real room, so a virtual table, floor and wall at real size act as the surfaces. VFX and objects snap to them with the same placement logic that real surface detection would use on glasses.
  - Masking: the preview can't read real camera frames, so mask regions are pre-defined shapes on the virtual set (for example a masked wall or a masked object) that you toggle with a button.
  - Product: a pre-generated 3D model is bundled in the Lens (default: a serum bottle, plus a soda can and a perfume bottle). "Photo to 3D" calls Tripo3D image-to-3D from a bundled sample image. The bundled model is shown while it runs, and kept if the call fails.
  - AI guide: uses an AI API (for example Gemini) by voice or text. Hard-coded suggestion cards are the fallback.

## Onboarding
1. Welcome card with the ghost guide: "Welcome to SpecsFX", one line about the studio, and a Start button.
2. "What are we shooting?": pick a sample product, or "From photo" (Tripo3D).
3. "Pick a starting look": Dewy skincare, Neon drop, Golden hour, Clean studio. Each is a shot template (backdrop, lights and timeline clips).
4. "Pinch the table to place your product": the table glows, the product drops in with a soft bounce, and the studio windows float in one after another.

## Navigation and layout
- Floating round tab bar on the left, outside the windows (visionOS style): Presets, Product, Set, Lights, Shots. Each tab changes the main left window.
- Left window: the active tab's content (preset gallery, product picker and transform sliders, backdrops, light sliders, shot list).
- Right window: Camera: output ratio (9:16, 1:1, 16:9), lens, show-frame toggle, and "Rate my shot" with a shot score.
- Timeline window along the bottom (inspired by Higgsfield and ImagineArt editors): tracks for Camera, VFX, Lights and Audio, a ruler, a playhead, a time readout and Play. Presets are dragged from the gallery onto a track (or straight onto the product) and become clips. Clips can be dragged in time, resized from the right edge and removed. Several camera movements can run at once (up to three).
- Floating pill buttons at the bottom: Record, crop ratio, and "Ask Spec" (voice).
- AI guide: an original ghost character with glasses (default; a small robot is the alternative) at the bottom right, with a speech bubble showing suggestion cards and Apply buttons.
- A camera frame overlay shows the chosen ratio around the product and dims the area outside it.

## Visual style (agreed)
- Apple visionOS-like glass: light, frosted, translucent panels with background blur and soft white highlights, slightly tinted so white text stays readable. No solid flat colour blocks and no dark, heavy UI.
- Iridescent accents: a soft pink, lilac, aqua and pale yellow shimmer on panel edges, selected states, template tiles and timeline clips, like holographic foil. Snap yellow #FFFC00 is a small highlight only.
- Icons and text: white with a gentle shadow for readability over the room.
- Each window has a grabber bar under it, like visionOS.
- Preset gallery like ImagineArt's: large visual tiles filtered by category chips (All, Templates, Camera, Elements, Material, Reveal, Audio, Lights) and search. Each tile will later use a real preview image or looping clip of the effect. Until then, use iridescent glass placeholder tiles.
- Smooth, floating interactions: windows ease in from depth, tiles lift on hover, the product drops in with a soft bounce, the ghost bobs gently.

## Visual reference
- Interactive mockup: `devpost/mockup/specsfx-studio.html` (also published as a private artifact). Follow its onboarding flow, window layout, preset gallery, timeline and ghost guide. Treat it as the target look and flow, adapted to SPECS (SIK and UI Kit, real-world scale).

## Preset library (inspired by Higgsfield, OpenArt and ImagineArt)
- One-click named presets grouped in tabs:
  - Camera: orbit, dolly in, tilt, twist.
  - Elements: water droplets, fire, flowers, ripples, cream, explosion.
  - Material: melting, dripping.
  - Reveal: reveal, fade in, fade out, unboxing.
  - Audio: beat sync.
  - Lights: rim glow.
- Green screen is a backdrop option in Set.
- Mix: two or more presets can run on the same shot (for example orbit plus droplets).
- Shot templates: ready-made starting setups (Dewy skincare, Neon drop, Golden hour, Clean studio), each filling in the backdrop, lights and timeline clips.
- Shot planner: shot cards in the Shots tab, so a film or ad is planned shot by shot.
- The AI guide suggests which preset or template to use for the product.
- Lens Studio's VFX and shader tools make these straightforward to set up. All of them are in scope.

## Where things live
- Where the user is looking during the main task: at the product, then at the light handles and the timeline.
- All sizes and positions below are starting values, because the user can move, rotate and scale everything.
- Studio table: a round table about 80 cm wide at about waist height, 1 m in front of the user (default).
- Product: about 25 cm tall, centered on the table (default).
- Backdrop walls: draggable wall panels (green screen, studio white, iridescent, sunset) about 120 cm wide, behind the table (default).
- Virtual camera: drag it around the product. The frame overlay shows the shot (default).
- Light handles: three glowing orbs (key, fill, rim), each about 8 cm, floating 30 to 50 cm from the product. They can be grabbed and moved.
- Windows: about 70 cm from the user, slightly below eye level, to the left and right of the table, with the timeline below (default).

## Hands and input
- Everything in the scene (the product, backdrop walls, VFX objects, lights, the camera, set pieces) can be selected, dragged and moved, rotated and scaled. A selected object shows a handle frame with corner handles for scale, a ring for rotation, and a drag handle for move. Scale and rotation also have sliders, so they work with the mouse in the preview. Two-handed pinch to scale is an extra for real glasses and is labelled "feel unproven".
- Lights: grab an orb and drag it. Brightness: Key, Fill and Rim sliders, plus rim colour swatches.
- Set: pinch a backdrop swatch. Toggles for snap to surface and mask to real wall.
- Presets: drag a tile onto a timeline track or onto the product, or pinch a tile to add it at the playhead.
- Timeline: drag clips to move them, drag the right edge to resize, pinch × to remove, pinch the ruler to move the playhead, pinch Play.
- AI feedback: pinch "Rate my shot" or "Ask Spec" (or speak). The AI replies with suggestion cards, for example "Add a rim light" or "Try water droplets". Pinch Apply to apply it to the scene. Standalone lessons are left for later and may come through this feedback.
- Record: pinch Record. The timeline plays from the start and the shot is saved to Shots.
- Save/share: pinch "Send to my library" to upload the product asset and shot and show a download link.
- Voice: talk to the AI guide by voice (for example Gemini Live). The learner has tried voice in the preview and it works. A button also does each action, as a backup.
- Targets are big and highlight when aimed at.

## When things show
- Onboarding cards: one at a time, then gone once the product is placed.
- Studio windows: float in after placement and stay, but can be moved.
- AI suggestion cards: appear after Rate my shot or a voice question, two at a time, and are applied or dismissed.
- Camera frame: shown while "Show frame" is on.
- Record indicator: only while recording.
- If something needs attention out of view: a soft chime when new AI suggestion cards arrive (default).

## Loading, fallbacks and logs
- Every slow step (Tripo3D generation, AI feedback, voice, upload) shows a floating glass loading card with a progress bar and a friendly "Hang on…" line from the ghost guide, and never freezes the scene.
- Each slow step has a timeout. If it fails or times out, the Lens switches to the fallback (bundled model, hard-coded suggestion cards, stand-in link) and says so in one short line.
- Log every API call, timeout and fallback with a clear prefix (for example `[SpecsFX][Tripo3D]`, `[SpecsFX][AI]`, `[SpecsFX][Upload]`) so problems are easy to find in Lens Studio logs.
- Floating, smooth interactions and animations are wanted. Polish them after the basic flow works.

## Web library and sync

A companion web page (`web/`) holds the creator's takes and mirrors the live scene.

- **Library:** every take sent with "Send to library" shows as a card with the product, ratio, length, date and preset clips. Each card has downloads for the manifest and the product `.glb`. It uses the same frosted-glass look as the mockup.
- **Live studio, both ways:**
  - The Lens shows a 4-letter session code in Shots; type it on the page to pair.
  - Dragging, turning or resizing the product on the page, or changing the backdrop, moves the Lens scene within about a second, with easing.
  - Changes made in the Lens show up on the page.
  - Both sides share one Supabase row per session.
- **Works without keys:** the page shows labelled sample cards and "Sync not connected", and the Lens hides sync quietly. Offline, both keep working locally and retry in the background.
- **Logic proven:** pairing, easing, the write throttle and the offline fallback are covered by the LEAF test `SYNC01_LiveSync` and `web/sync-test.html`.
- **Needs keys to prove:** the real round trip to Supabase, and Realtime on device.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. The onboarding runs: welcome, pick a product, pick a starting look, pinch the table, and the product drops in with the studio windows floating in.
2. A 3D product stands on the virtual table at real scale and you can walk around it. You can select the product, walls, VFX objects, lights and camera, and drag, rotate and scale each one.
3. Grabbing and dragging each of the three light orbs visibly changes how the product is lit, and each slider works.
4. You can swap the backdrop (green screen, studio white, iridescent, sunset), and the camera frame updates when you change the ratio.
5. Dragging a preset onto the timeline (or onto the product) adds a clip on the right track. The clip can be moved and resized, and Play shows each preset (orbit, dolly, tilt, twist, droplets, fire, flowers, ripples, cream, explosion, melt, drip, reveal, fade in, fade out, unbox, beat sync, rim glow).
6. Picking a shot template sets the backdrop, lights and timeline clips.
7. Speaking to the guide, or pinching "Rate my shot", shows suggestion cards (from the AI API, or the fallback), and pinching Apply changes the scene.
8. Pinching Record plays the shot, and it appears in the Shots list.
9. Every slow step shows the loading card, and when the network is off the fallback appears with a log line.
10. Pinching "Send to my library" shows a download link for the product asset (live upload, or a stand-in link).

## Out of scope
- Real product scanning from the live camera.
- Live Tripo3D generation as a required step (it is optional, with a fallback).
- User accounts and logins.
- A separate lessons or tutorial section. Teaching is left for later and may come through the AI feedback cards.
- Accurate physically based lighting simulation. The lighting is stylised.
- Editing or exporting a full video file from inside the Lens.

## Risks and open questions
- Recording: the learner says the preview can record an experience. Test this first. If it can't save a clip, record the preview window for the demo video.
- Build order (the learner has said there is enough time): onboarding and placement, then lighting, then set and camera, then the timeline and presets, then the AI guide with voice, then recording, and then Tripo3D and the upload.
- Tripo3D: generation takes minutes and may need a key or credits, so the bundled model must always work.
- AI feedback (Gemini or another API): may be slow or rate-limited. The hard-coded cards have to carry the demo.
- Supabase upload: needs an anon key, a bucket and permissive rules. Never commit keys. "Send to my library" shows a stand-in link if the upload fails.
- Real-world recognition (surface detection, masking real objects) can't be proven in the preview and is built with stand-ins. Label it "feel unproven" until it is tried on real glasses.
- Feel unproven: comfort of dragging lights and objects with real hand tracking, and two-handed scaling.
- Memory across sessions can't be shown in the preview.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands. A product that is mostly black will disappear, so default to lighter products and a light studio floor.
- Keys (Tripo3D, AI API, Supabase) go in a gitignored local config script such as `Assets/Scripts/Config.local.ts`, plus a committed `Config.example.ts` and `.env.example`. Don't commit keys.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people. The recording is of the studio only.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
