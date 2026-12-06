# SpecsFX final demo video: plan

## What Devpost asks for (learn-specs.devpost.com, read 2026-12-06)

- Public on YouTube, **under 3 minutes**. Target 2:45 to stay safe.
- Must include a **screen recording of the Lens Studio Preview** that shows
  what using the app in SPECS is like. "Reviewers won't clone or run your
  project, so the video has to show it working."
- "If you can, also talk about your design process."
- No third-party trademarks and no copyrighted music.
- Judged equally on:
  - **Design:** a complete, coherent product, not a tech proof of concept.
  - **Technical:** how well it's built, and how well it uses CLAD, Lens
    Studio and the MCP.
  - **Innovation.**
  - **Presentation:** end to end, the problem, who it's for, why it matters,
    and easy to follow.
- The concept video stresses that good AR **shares your view**, **draws in the
  world** and **leaves your body free**. It shouldn't feel like a website
  floating in front of your face.

## What Round 1 winners did (Footlight 1st, SkyHangar 2nd, AcousticMirror 3rd)

- **One clear person and problem up front.** Footlight: people with
  Parkinson's who freeze in doorways. SkyHangar: anyone who looks up at a plane
  and wonders.
- **Why it belongs on glasses, said plainly.** For example, information that
  "lives on flat screens, far from the thing it describes".
- **The whole loop shown in the preview:** setup, the main moment, and the
  result or summary.
- **Design decisions made for glasses, named:** the field of view (about
  32×37°, so panels placed in view and not at chest height), near tap versus
  far pinch, and UI that stays dim until you look.
- **Proof of engineering.** Every "done" criterion in the brief is a LEAF
  scenario that passes. Real numbers are given, such as latency and test
  counts.
- **Honest limits and stand-ins.** What the preview can't do, what was
  simulated, and what's next on real Specs.
- **Built with:** the plan-lens brief, then CLAD through the MCP, then LEAF.

## Our story in one line

Small brands and creators can't afford CGI product ads. With SpecsFX they
direct one themselves, in their own room, with their hands, in minutes. They
can even capture their real product with Specs and make it the star.

## Shot list (16:9, 1920×1080, about 2:45)

| Time | Beat | On screen | Source |
|---|---|---|---|
| 0:00–0:08 | Hook | 3 or 4 hero ad moments: Ruby Frost sparkle, Emerald Soda splash, chair push-in. Title: SpecsFX | `1 Ads/` |
| 0:08–0:22 | Problem + who | "A CGI product ad costs an agency, weeks and thousands." Small brands, makers and creators. | Captions or voiceover over B-roll |
| 0:22–0:38 | Why glasses | Stand inside the shot at real size, place lights with your hands, the studio sits in your room. Specs see your real product. | Preview studio wide shot |
| 0:38–1:20 | **Live demo in the Lens Studio Preview (screen recording with the editor visible)** | Onboarding, pick product, change backdrop, lights, drag Orbit and Splash onto the timeline, title, Record, finished ad | New QuickTime screen recording of the Preview panel, plus the walkthrough |
| 1:20–1:55 | Capture to 3D (the innovation) | Crop box on a real chair, Generating 3D model…, Model ready, Import, room photo, chair ad | `2 Tutorials/5_CapturedObject_tutorial.mp4` + demo |
| 1:55–2:10 | Range | 5 looks: quick cuts, one product each | `1 Ads/` |
| 2:10–2:35 | Design process + build | plan-lens design brief (devpost/design-brief.md), then CLAD + Lens Studio MCP built it, LEAF scenarios passing (show the LEAF panel), Blender bake for the gem, Lens under 25 MB | Screen recording of the brief, LEAF run, repo |
| 2:35–2:45 | What's next + end card | Real surface detection on Specs, live Tripo generation, share to socials. "SpecsFX · github.com/reemshalak/specsfx" | End card |

## Must-dos before recording

1. **Lens Studio Preview screen recording.** Our clips so far are in-Lens
   frame grabs, so we still need a real screen recording with the Lens Studio
   window visible. QuickTime screen recording of the Preview panel works.
2. **Music:** only licensed or generated tracks. Options are the Lens Studio
   licensed music library, or an original track made with the build-music
   skill. No brand names or logos besides our own invented ones (Specs Fizz
   and the others are original).
3. **Voiceover or captions:** the user's own voice is best for "talk about
   your design process". Otherwise use clear burned-in captions.
4. **Numbers to state:** LEAF scenario count passing, Lens size (measure it in
   Project Settings), and the 5 looks plus capture.
5. **Honest limits slide:** the preview stands in for room surfaces, and
   capture uses a bundled model when there are no keys.
