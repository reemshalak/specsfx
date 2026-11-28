---
name: cgi-product-ad
description: Direct and build a viral-quality CGI product ad (beverage, perfume, lipstick/makeup, skincare, any product) — story with a motive, shot list, anti-plastic lighting, VFX motion, and a reference side-by-side loop until it matches. Use whenever making, fixing or judging a CGI/3D product commercial, product-ad template, "make it look like those CGI videos", Specs/Lens Studio ad looks, Blender product renders, or when a result "looks basic / plasticky / has no meaning".
---

# CGI Product Ad — direct it, then build it

A CGI ad is not "product + effects + camera moves". It is ONE small story about the product, told in
4–6 shots, lit like a photograph, ending on a packshot. Work in this order and do not skip the gates.

## 0. Gate: references first (never build blind)
1. Collect 5–8 refs for the category (YouTube "CGI <product> commercial 3D animation", "<brand> 3D product animation").
   `yt-dlp -f "bv*[height<=480][ext=mp4]" -o "%(id)s.%(ext)s" URL` into `devpost/cgi_refs/` (gitignored, study only).
2. Cuts: `ffmpeg -i f -vf "select='gt(scene,0.35)',showinfo" -f null - 2>&1 | grep -o pts_time:[0-9.]*`
   Contact sheet: `ffmpeg -i f -vf "fps=2,scale=-2:100,tile=16x3" -frames:v 1 sheet.jpg`
3. Fill `references/breakdown-template.md` for the 2–3 closest refs: per shot → time, framing, camera move,
   key/rim/fill, surface, element, and the BEAT it serves. Pick one "anchor ref" to match.

## 1. The motive (the part that gives it meaning)
Every ad dramatises ONE ritual or ONE promise. Choose it before anything else; every shot must serve it.

| Category | Ritual (action beat) | Ingredient / world | Promise beat (text or visual) |
|---|---|---|---|
| Soda / energy can | tab cracks → hiss mist → liquid ribbon erupts out of the opening and coils | fruit, ice, bubbles | "0 sugar", "real lime" — fruit halves + condensation |
| Juice / bottle | cap twists off, pour arc into glass | fruit slices falling in slow-mo | freshness: dewy condensation, splash crown |
| Perfume | cap lifts, ONE spritz: fine mist cone + droplets catching rim light | notes: flowers, wood, citrus, silk | the scent world blooms around the bottle |
| Lipstick | cap pops off, bullet swivels up out of the case (slow, satisfying) | petals, pigment swatch smear, satin | "24H", "6 shades" — row of bullets |
| Compact / palette | lid hinges open, mirror flash, powder puff of pigment dust | pigment clouds, pressed texture macro | shade lineup |
| Skincare jar / serum | lid unscrews / dropper lifts, one drop falls, ripple | flower opens to reveal the product, water, gel smear texture | glow, hydration — droplets on skin-like satin |
| Sneaker / tech | part assembles in mid-air (exploded view → snap together) | materials floating apart | spec callouts |

Story arc for 10–15 s (map beats → shots):
1. HOOK 0–1.5 s: extreme macro of a signature detail already in motion (tab, cap knurl, bullet tip, logo emboss).
2. RITUAL 1.5–5 s: the action above, with anticipation (tiny pause/compress) → release (fast) → slow-mo follow-through.
3. WORLD 5–8.5 s: the ingredient/benefit world reacts to the ritual (liquid coils, petals burst, mist blooms).
4. PROMISE 8.5–10 s (optional): one short benefit word/number on screen, or the lineup.
5. PACKSHOT 10–12.5 s: centred hero, slow push or settle, flat end-card title in the lower third.
Cut ON the motion (a whip, a liquid passing the lens, a petal wipe) — never cut on a static frame.

## 2. Shot list rules
- 4–6 shots, 1.5–3 s each. One idea per shot. At least one extreme macro, one wide/world, one hero orbit.
- Product fills ≥ 60 % of frame height except in the world shot. Vertical 9:16: product centred, lower third kept clear for the title in the packshot.
- Camera grammar: slow push-in, lateral macro slide, orbit 20–60°, crane down into packshot, match cut on a shape. Whip / snap zoom only as transitions, max twice per ad.
- Never show the underside of a product unless it is the beat. Never let a set element (podium top, floor) fill the frame.

## 3. Lighting that is NOT plastic
Plastic = uniform roughness + flat ambient + dot highlights + no separation. Fix all four:
- Key:fill ratio 4:1–8:1; ambient ≤ 0.12. Shadows must exist (soft, contact shadow under the product).
- Two rims behind at 120–160° (one warm, one cool or brand-coloured) → bright silhouette edges; this is what makes cans/bottles read on dark sets (Coke ref).
- Reflections sell material: environment = dark room + long thin STRIP softboxes (tall, narrow) → long vertical highlights on cylinders; one top strip for caps. Avoid round blob highlights.
- Material roughness ranges: chrome/gold 0.15–0.3 (brushed), glass 0.02–0.08, lacquer 0.1, label paper 0.55–0.7, satin 0.25–0.35, petals 0.45. Albedo never 0 or 1; saturated colours ≤ 0.85.
- Soft-light alternative (beauty): tone-on-tone set (product colour family), big soft key + window "gobo" shadow pattern across the set; low contrast but clear shadow shapes.
- Backlight translucent things (glass, liquid, petals) so they glow.

## 4. VFX motion rules
- Nothing linear. Burst = fast-out exponential ease → slow-mo drift → gentle fall. Speed-ramp the ritual (real → 25 % → real).
- Liquids: ribbons/arcs that grow along a curve and thin out at the tip; crowns; droplets with gravity + spin; catch the rim lights.
- Petals/leaves: pendulum sway + bank into the swing + slow spin; some pass close to the lens for depth.
- Particles have drag and secondary motion; stagger starts (no two elements start on the same frame).
- One hero effect per beat; density low enough that the product always reads.

## 5. Gate: side-by-side with the anchor ref (repeat until it passes)
For each beat grab our frame and the ref frame at the matching beat and stack them:
`ffmpeg -i ours.mp4 -i ref.mp4 -filter_complex "[0]trim=start=T1,setpts=PTS-STARTPTS,scale=-2:400[a];[1]trim=start=T2,setpts=PTS-STARTPTS,scale=-2:400[b];[a][b]hstack" -frames:v 1 cmp_beatN.jpg`
Score each 0–2 (pass = all ≥ 1, total ≥ 10/14):
framing/fill · key:fill contrast · highlight shape (strips, not dots) · product/background separation (rims) · surface/set believability · element density & motion · the beat reads in < 1 s.
Write the scores + the one biggest gap; fix that gap first (one variable per pass — `lookdev` rule); re-render; re-score.

## 6. Deliverable checklist
- [ ] Motive stated in one sentence; every shot listed with the beat it serves
- [ ] Ref breakdown + anchor ref + per-beat comparison images saved in `devpost/cgi_refs/compare/`
- [ ] No editor gizmos/cursors/UI in frame; title flat, lower third, readable
- [ ] Each clip trimmed to the take; reel stitched; nothing uploaded unless asked

## Companion skills (load the one the step needs; this skill stays the director)
| Step | Load | What to take from it here |
|---|---|---|
| Premade asset shading (Blender) | `lookdev` + `materials` | grey/clay pass first → base materials → beauty light → screenshot → gap list; change ONE variable per pass (material OR light OR camera); PBR ranges table (polished metal 0.1–0.3, glass 0 + transmission, fabric 0.7–0.9 + sheen) |
| Light rig for a hero render | `lighting` (references/cinematic-light-rigs.md "Product Hero Shot") | big 2 m² key, two rims L/R behind for edges, gradient/seamless backdrop, 85 mm + shallow DoF; motivate every light; never flat ambient |
| Drapes, silk, tablecloths on plinths | `cloth-sim` (worked example: `devpost/blender/curtain.py`) | pin the top edge with a SOFT-falloff pin group so it hangs (curtain look), or "tablecloth" preset over a plinth; silk bending 0.1–0.5, quality 8–10; pre-roll settle 20–60 frames; export the still final frame |
| Fruit / ice / debris bursts, collapses | `physics-sim` | rigid bodies with simplified colliders, trigger frame, bake → export the baked poses (Lens plays them back as a pure function of time) |
| Shot language, lens feel | `camera-cinematography` | macro/hero = 85–135 mm compression, product = 35–50 mm, establish = 18–28 mm; check framing at start/mid/end of every move. In Lens the lens is fixed (~80° vertical), so get "tele" compression by keeping distance and cropping tighter, never by moving closer with a wide lens |
| Procedural premade geometry / headless renders / grading previews | `blender-3d-modeling`, `blender-render-automation`, `blender-compositing` | bpy + bmesh recipes (modifiers, booleans, arrays) for set pieces; `blender -b` render configs (Eevee preview, Cycles final) for the lookdev screenshots; compositor glare/colour balance for reference-matching previews |
| The demo / launch film around the Lens takes | `motionboard` (HyperFrames) | Mode B: storyboard open → reveal → 1–3 features → ending from `recipes/index.md`; cut our Lens recordings in as the feature shots; same brand/type across shots; per-shot quality check vs the recipe preview; music only if asked (credit CC BY track) |

These Blender skills are written for the Blender MCP; when it is disconnected, apply the same steps in a headless
`blender -b --python` script (see `devpost/blender/*.py`).

## Project map (SpecsFX Lens Studio project)
See `references/specsfx-lens-map.md` for where each piece lives (LookDef lights/sets, MOVES shot lists,
ritual modules, recording procedure) and the gotchas already paid for.
