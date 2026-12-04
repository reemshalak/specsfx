# SpecsFX: new-user UX, flow and icon audit

Date: 2026-12-04. Read-only pass. Two other sessions were using the Preview, so I didn't drive it. Findings come from the UI scripts (`Assets/Scripts/SpecsFX/*UI.ts`, `SpecsFXApp.ts`, `SpecsFXData.ts`) plus one passive screenshot (`preview-studio-2026-12-04.jpg`). Earlier editor audit: `devpost/ux-audit.md`.

Score: 5 = obvious on the first try · 3 = works once someone explains it · 1 = a new user gets stuck.

## 1. Our flow as a brand-new user

| # | Step | What the user sees | Score | Why |
|---|------|--------------------|-------|-----|
| 1 | Welcome | Ghost + "Welcome to SpecsFX" + Start / Skip intro | 4 | Clear. The single line doesn't say what you'll make, e.g. "a 12-second product ad". |
| 2 | Studio or Real world | Two text cards on colour gradients | 3 | No picture of either mode; the "drops, floods, breaks" jargon only makes sense afterwards. |
| 3 | What are we shooting? | 4 tiles: Serum, Soda can, Perfume, From photo | **2** | The three products use the **same box icon** (`inventory_2`), so the choice is made by reading. "Tripo3D" in the body text means nothing to a new user. |
| 4 | How do you want to start? | "Start new" + **13 templates** as colour-swatch text cards | **1** | 13 cards in a 3-column grid sized for 10 cm (it needs about 23 cm), so cards overflow. There are no thumbnails, although every look has a rendered plate or product card in `Assets/SpecsFX/{Plates,Cards}`. The names mix product and mood ("Lime Burst (Soda)"). |
| 5 | Pinch the glowing spot | Ring + hint pill | 4 | Fine; a hand hint sprite already exists for real world. |
| 6 | Studio opens | 5 windows + tab bar + pills + Edit bar + 3 light orbs + camera + ghost bubble, all at once | **1** | About 60 targets appear in one second, with no "do this first" step. The ghost bubble text competes with everything else. |
| 7 | Add an effect | Presets tab: 9 chips + up to 48 **text-only** gradient tiles | **2** | No icon or preview on any tile; the "compact" mode shrinks names. The two ways to use a tile (drag onto a track or onto the product, or pinch to add at the playhead) are never shown. |
| 8 | Play / Record | Play on the timeline, Record on the pills, Record again on the real-world bar | 3 | Two Records with different labels ("Record take", "Record"). Clean take hides everything without warning the first time. |
| 9 | Share | "Send to library" pill uses the cloud-upload icon | 3 | Fine, though the user constraint is "no uploads", and the label reads like it uploads. |
| 10 | Find a tool later | Tabs: Presets / Product / Set / Lights / Shots | 3 | "Set" and "Shots" are film jargon. The tab label pill shows only the active tab, so the other four are icon-only. |

**Overall new-user clarity: 2.6 / 5.** The heaviest steps are 3, 4, 6 and 7, which all need pictures and a single next action.

## 2. How similar apps handle the same moments

| Moment | CapCut / InShot templates | Spline / Reality Composer / Adobe Aero | AR product viewers (IKEA Place, Shopify AR) | Snap Specs samples / UI Kit | What we should do |
|---|---|---|---|---|---|
| First choice | A big **video thumbnail** grid; tap → preview → "Use template" | Start screen with **thumbnail** cards + "Blank" | Product photo first | One card with one primary button | Template cards with the rendered plate as a thumbnail, 2 per row, paged at 4 |
| Product pick | — | Object library with **3D thumbnails** | Product **photo** | Image buttons | Use each product's own picture, not one shared box icon |
| After setup | Opens on a **single timeline** with one highlighted next action | Tooltip coach marks, one at a time | A single "Place" button | Progressive disclosure: one window, the others on demand | Open with the timeline + one Presets window; other windows on demand, plus a 3-step coach-mark tour |
| Effects browser | Icon or animated preview per effect, category tabs | Behaviour list with icons | — | `GridLayout` of image tiles | A category icon on every tile, ≥ 3.5 cm tall |
| Tool labels | Icon + short word under it | Icon + tooltip on hover | — | Icon + caption, Body size at 50 cm | Bigger labels; nothing smaller than Caption at 1 m |
| Record | One red button, countdown 3-2-1 | — | — | — | One Record; first time, a "UI hides during the take" toast + countdown |

## 3. Icons and pictures that don't fit (and their replacements)

| Where | Now | Problem | Replace with |
|---|---|---|---|
| Onboarding product tiles (Serum, Can, Perfume) | `inventory_2` (a box) ×3 | Three identical icons | Thumbnails from the product renders (`Assets/SpecsFX/Cards`), or Material `water_bottle` / `local_drink` / `spa` |
| Product tab | `inventory_2` | Box reads as "shipping" | `deployed_code` (3D object) |
| Set tab | `wallpaper` | Reads as "desktop wallpaper" | `landscape` (backdrop) |
| Shots tab | `movie` | Same icon as the Timeline button on the real-world bar | `video_library` |
| Presets tab / Effects button / Camera "Rate" / Loading | `wand_stars` ×4 meanings | One icon for presets, effects, AI rating and loading | Presets/Effects: `auto_awesome`; Rate my shot: `grade` (star); Loading: no icon (bar only) |
| Real bar "Windows" | `wallpaper` | Same as the Set tab, and the wrong meaning | `dashboard` |
| Real bar "Key" | `diamond` | Fine for After Effects users, unclear to others | `diamond` + label "Keyframe" |
| Real bar "Giant" / "1:1" | `zoom_out_map` / `straighten` | OK | keep |
| Pills "Crop" | `crop` | It switches the output ratio, it doesn't crop | `aspect_ratio` |
| Pills / Record UI "Send" | `cloud_upload` | Fine, but reads as upload | `download` + "Save to library" (stand-in link) |
| Edit bar "Guide" | `sentiment_satisfied` | Generic smiley | Ghost thumbnail, or `support_agent` |
| Edit bar "Clean" | `hide_source` | Reads as a broken link | `visibility_off` + "Clean take" |
| Edit bar "Lit / Solid / Wire" | `deployed_code` | OK; the label changes | keep |
| Template tiles (onboarding + Presets "All") | Colour gradient + text | No picture | The look's plate PNG at 256 px (≈ 40 KB each) |
| Preset tiles (48) | Colour gradient + text | No picture | One category icon per tile: Camera `videocam`, Elements `auto_awesome`, Material `water_drop`, Reveal `visibility`, Text `title`, Lights `light_mode`, Audio `music_note` |

## 4. Consistency issues (from the screenshot and the code)
- **Label size:** Edit bar, real bar and pill captions render at about 1 cm cap height at 60–70 cm and are hard to read (see screenshot). Raise them to Subheadline, or go icon-only with a caption under the icon.
- **Glass tone:** windows render dark grey in the preview, against the agreed light frosted glass. The Edit bar is lighter, so the two styles clash.
- **Button heights:** 2.3 cm chips, 2.4 cm tool capsules, 3.3 cm bar buttons, 3.4 cm pills. Pick two: 3.2 cm (tools) and 4 cm (primary).
- **Active state:** the real bar and Edit bar use a yellow label; the tabs use a UIKit toggle fill; chips use a toggle. Use one: a tinted fill plus a white label.
- **Copy:** jargon ("Set", "Shots", "Tripo3D", "Rim", "Key") with no explanation.

## 5. Prioritised fix list

| P | Fix | Steps it helps | Size budget |
|---|-----|---------|------|
| 1 | Template picker: thumbnails (rendered plates), 2 columns, **4 per page** with ‹ › paging, "Start new" kept as the first card | 4 | +≈ 0.4 MB (13 × 256 px) |
| 2 | Studio opens **calm**: timeline + Presets window + Record; Camera and Lights windows and the Edit bar open on demand. A first-run **3-step coach-mark tour** from the ghost (1 Drag an effect → 2 Press Play → 3 Record), with Next / Skip | 6, 7, 8 | none |
| 3 | Product tiles show each product's own picture | 3 | +≈ 0.1 MB |
| 4 | Preset tiles get category icons; the compact tile height goes up to 3.5 cm | 7 | 7 icons ≈ 0.1 MB |
| 5 | Icon swaps from §3; one icon = one meaning | all | ≈ 0.1 MB |
| 6 | Bigger tool labels; consistent button heights and active state | all | none |
| 7 | Plain-language labels: Set → "Backdrop", Shots → "Takes", "Turn a photo into 3D", Crop → "Ratio", Send → "Save to library" | 3, 9, 10 | none |
| 8 | First Record: a 3-2-1 countdown + "UI hides while recording" toast (once) | 8 | none |
| 9 | Mode cards (Studio / Real world) get a thumbnail each | 2 | +≈ 0.1 MB |
| Later | Animated preset previews, hover tooltips on every tool | — | Too heavy for 25 MB |

## 6. Feel unproven
Label legibility and target comfort at arm's length, and whether the coach marks land in view without the user turning their head, can only be judged on glasses.

## 7. What shipped (Phase 2, 2026-12-04)

| P | Shipped | Where |
|---|---------|-------|
| 1 | Look picker: picture cards (rendered plate + product), 4 per page with ‹ › and "N / M", "Start empty" always visible; best looks first | `SpecsFXOnboardingUI`, `SpecsFXThumbs`, `Assets/SpecsFX/Thumbs` |
| 2 | Calm first open + 3-step coach tour (Add an effect → Play → Record, each step ends when you do it; Next / Skip; once per device). Camera window and Edit bar wait until the tour ends | `SpecsFXCoachUI`, `SpecsFXApp.startCoach()` |
| 3 | Product tiles show each product's own picture; 4th tile "My photo" | onboarding + Product tab |
| 4 | Preset tiles get a category icon (Camera, Elements, Material, Reveal, Text, Lights, Audio), taller compact tiles | `SpecsFXPanelUI` |
| 5 | One icon = one meaning: Effects `stars_2`, Product `deployed_code`, Backdrop `landscape`, Takes `video_library`, Rate `star`, Ratio `aspect_ratio`, Save `download`, Windows `dashboard`, Timeline `view_timeline`, Guide `support_agent`, Clean take `visibility_off`, Loading `hourglass_top` | all bars |
| 6 | Bar labels Caption → Callout; hovering a tab shows its name | RealBar, EditBar, TabBar |
| 7 | Plain words: Presets → Effects, Set → Backdrop, Shots → Takes, Key → Keyframe, Send → Save to library (object names unchanged for tests/voice) | TabBar, Panel, Pills, RecordUI |
| 9 | Mode cards (Studio / My room) get a picture | onboarding |
| — | Size: all UI icons 512 → 128 px (each was ≈ 262 KB in the Lens, now ≈ 16 KB): ≈ −4.9 MB; thumbnails + new icons ≈ +0.64 MB | `Assets/Icons` |

Not done: P8 (first-Record toast — the countdown already exists), unified button heights/active state (P6 second half), glass tone.
Tests: UX01_NewUserFlow (paging reaches all looks, pictures present, tour advances/skips), WALK01_NewUserWalkthrough (paced recording run). DC01/E2E01/DEMO01 page to their look first; tests keep the tour off (`SpecsFXCoachUI.suppressed`).
Thumbnails rebuild: `Blender -b -P devpost/ux/thumbs.py -- <outdir>` (templates then saved as JPEG).
