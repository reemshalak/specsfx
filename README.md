<p align="center">
  <a href="https://www.youtube.com/watch?v=qXdJOscf3BU"><img src="docs/media/thumbnail.png" width="820" alt="Watch the SpecsFX demo on YouTube"></a>
</p>

<h1 align="center">SpecsFX</h1>

<p align="center"><b>A CGI product-ad studio for Snap Specs.</b><br>
Put a product on your real table, pick a template, add camera moves and effects, and record the ad.</p>

<p align="center">
  <a href="https://www.youtube.com/watch?v=qXdJOscf3BU"><b>▶ Watch the demo (2:32)</b></a>
</p>

<p align="center"><img src="docs/media/ads.gif" width="820" alt="Five ad templates: Emerald Soda, Noir Gold, Blush Bloom, Sunset Pop, Ruby Frost"></p>

## What it does

Stand in your own room with Specs on. The studio opens around you: a 3D product
sits on your table at real size, and your hands stay free to frame the shot and
move things around.

1. **Pick a template.** The whole set changes around the product: backdrop,
   light and mood. Every template is its own ad style.
2. **Build the shot.** Drag camera moves and effects onto the timeline: a slow
   push-in, an orbit, falling limes, a puff of smoke, petals, a ribbon, a
   sparkle on the ruby.
3. **Record the take.** That's the final shot.
4. **Or capture your own product.** Frame any real object with the crop box,
   turn it into a 3D model, place it in your room, and shoot its ad.

| | |
|---|---|
| ![The studio, in your room](docs/media/studio_in_your_room.jpg) | ![Pick a template](docs/media/pick_a_template.jpg) |
| **The studio opens around you**, in your own room. | **Pick a template** and the whole set changes. |
| ![Five templates](docs/media/five_templates.jpg) | ![Studio to final ad](docs/media/studio_to_final_ad.jpg) |
| **Five ad templates**, each its own style. | **Push-in on the timeline** → the finished shot. |
| ![Noir Gold](docs/media/noir_gold_template.jpg) | ![Capture a real object](docs/media/capture_real_object.jpg) |
| **Noir Gold**: in the studio → final ad. | **Capture a real object** with the crop box. |

![Captured object ad](docs/media/captured_object_ad.jpg)
<p align="center"><i>The captured chair becomes a 3D model and the star of its own ad.</i></p>

## What's in it

- **Studio:** presets gallery, product picker, backdrops (studio sets and room
  photos), key / fill / rim lights, camera panel (9:16, 1:1, 16:9), and a
  timeline with Camera, VFX, Lights and Audio tracks.
- **Five ad templates:** Emerald Soda, Noir Gold perfume, Blush Bloom
  lipstick, Sunset Pop can and Ruby Frost ring.
- **Camera moves and effects:** push-in, orbit, falling limes, smoke, petals,
  ribbon, sparkle and more (52 motion and VFX presets, 6 backdrops).
- **Capture to 3D:** frame a real object with the Crop box, generate a 3D model
  (Tripo3D image-to-3D), import it, place it in a room, and shoot its ad.
- **Ghost guide:** onboarding, step tips and "Rate my shot" suggestions.

## Why glasses?

CGI is all about things you can't see yet. On Specs, the product is right there
on your table, at real size, and your hands stay free to frame the shot and
move things around.

## How it was built

Built for the Devpost **Learn AR with SPECS** hackathon with Claude Code and
Snap's **CLAD** tools in Lens Studio through the **Lens Studio MCP**. **LEAF**
tests checked every step in the preview: 44 scenarios, all passing.

| | |
|---|---|
| ![Built with CLAD](docs/media/built_with_clad.jpg) | ![LEAF tests](docs/media/leaf_tests.jpg) |
| A real LEAF scenario, written with CLAD. | 44 / 44 LEAF scenarios passing. |

![SpecsFX in numbers](docs/media/stats.jpg)

## Run it

1. Open `specsfx.esproj` in Lens Studio 5.23.2 or later.
2. Open the Preview and pick the Spectacles device.
3. Follow the onboarding cards.

The templates run out of the box. Capturing your own object uses a 3D
generation service, which needs your own API key: copy
`Assets/Scripts/ConfigExample.ts` to `Assets/Scripts/ConfigLocal.ts`
(gitignored) and fill it in. See `.env.example` for the names. Without a key,
capture falls back to the bundled sample model.

## What's next

SpecsFX started with product ads, but the same studio works for film:

- **Real-time VFX on set:** actors see the effects live through Specs while
  they perform, and react to something real instead of a green screen.
- **An AI director at your side:** instructions while you work (where to
  stand, when to react, which angle and light), and feedback after each take.
- **AI scene setup by voice:** "night scene, rain, neon lights", and the set
  builds itself around you.
- **Previs, shared scenes and export:** block scenes in a real room, share them
  across connected Specs, and export takes with the effects in place.

## Repo layout

- `Assets/`: the Lens Studio project (scripts in `Assets/Scripts/SpecsFX/`,
  LEAF scenarios in `Assets/Tests/SpecsFXLeaf/`).
- `devpost/`: planning documents from the skill pack (`design-brief.md`,
  `roadmap.md`, UX audit), plus Blender sources and references.
- `docs/media/`: screenshots and the demo thumbnail used in this README.
- `tools/`: helper scripts (model prep, frame extraction).

## License

**Copyright (c) 2026 RS (github.com/reemshalak). All rights reserved.**

This is **not** open source. The code, design, ghost character, product looks
and media are published for viewing and evaluation only, including judging in
the Devpost hackathon. You may not copy, reuse, rebrand or build on them
without written permission. Third-party packages (Snap SIK, UI Kit, Crop
sample, Asset Library packages, LEAF, fonts) keep their own licenses. See
[LICENSE](LICENSE) for the full terms.
