# SpecsFX Studio

A virtual CGI product-ad studio for Snap Spectacles. Stand in your own room, drop
a 3D product on the table, pick a backdrop, move the lights with your hands,
frame the shot, drag motion and VFX presets onto a timeline, and record a
finished product ad. A ghost guide (with its own Specs) helps along the way.

Capture a real object with Specs, turn it into a 3D model, and it becomes the
star of its own ad.

Built for the Devpost **Learn AR with SPECS** hackathon: planned with the
Devpost Learn skill pack, built by a coding agent through CLAD and the Lens
Studio MCP, and tested with LEAF.

## What's in it

- **Studio:** presets gallery, product picker, backdrops (studio sets and room
  photos), key / fill / rim lights, camera panel (9:16, 1:1, 16:9), and a
  timeline with Camera, VFX, Lights and Audio tracks.
- **Five ready-made looks:** Emerald Soda, Noir Gold perfume, Blush Bloom
  lipstick, Sunset Pop can and Ruby Frost ring.
- **Capture to 3D:** frame a real object with the Crop box, generate a 3D model
  (Tripo3D image-to-3D), import it, place it in a room, and shoot its ad.
- **Ghost guide:** onboarding, step tips and "Rate my shot" suggestions.

## Run it

1. Open `specsfx.esproj` in Lens Studio 5.23.2 or later.
2. Open the Preview and pick the Spectacles device.
3. Follow the onboarding cards.

It runs without any API keys: the captured model and the music fall back to the
bundled sample model and the built-in track. To use live services, copy
`Assets/Scripts/ConfigExample.ts` to `Assets/Scripts/ConfigLocal.ts`
(gitignored) and fill in your own keys. See `.env.example` for the names.

## Repo layout

- `Assets/`: the Lens Studio project (scripts in `Assets/Scripts/SpecsFX/`,
  LEAF scenarios in `Assets/Tests/SpecsFXLeaf/`).
- `devpost/`: planning documents from the skill pack (`design-brief.md`,
  `roadmap.md`, UX audit), plus Blender sources and references.
- `tools/`: helper scripts (model prep, frame extraction).

## License

**Copyright (c) 2026 RS (github.com/reemshalak). All rights reserved.**

This is **not** open source. The code, design, ghost character, product looks
and media are published for viewing and evaluation only, including judging in
the Devpost hackathon. You may not copy, reuse, rebrand or build on them
without written permission. Third-party packages (Snap SIK, UI Kit, Crop
sample, Asset Library packages, LEAF, fonts) keep their own licenses. See
[LICENSE](LICENSE) for the full terms.
