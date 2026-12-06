# SpecsFX: demo video script (draft 3: conversational, maker voice)

Target about 2:40 at 16:9 1080p. About 300 spoken words, so there is room for the demo
to breathe. Each `VO` block is one Fish Audio clip (`tools/fish_tts.py` makes
one file per block).

Order: **results first, then the walkthrough.** Open on the finished ads, so
judges see the payoff in the first 5 seconds. Then show how anyone makes one,
live in the Lens Studio Preview.

---

### 1. Hook (0:00–0:10)
**Picture:** a few short, calm moments from our ads: the ring sparkle, the soda
splash, the chair push-in.

VO1: I've always loved those dreamy product ads: a bottle slowly turning, a splash, a little sparkle. But making even a short one usually means learning heavy 3D software, or paying someone who already has.

### 2. Problem and who it's for (0:10–0:22)
**Picture:** slow close-ups from the ads, then a real room with Specs on the
table.

VO2: So I wondered: what if you could make one right where you are, with the product in front of you? That's SpecsFX, a little ad studio for Snap Specs.

### 3. Meet SpecsFX (0:22–0:32)
**Picture:** the Lens Studio Preview with the editor visible. The studio windows
float in around the product, and the ghost waves.

VO3: Here it is running in the Lens Studio preview.

### 4. Walkthrough: the core loop (0:32–1:15), live in the Preview
**Picture:** screen recording of the Preview: pick product, swap backdrops,
lights, drag Orbit and Splash onto the timeline, add a title, Record, 3-2-1,
the finished take.

VO4: I pick a product, and it sits on the table at real size, so I can walk around it. I try a few backdrops: a clean studio, a green screen, or just my own room.

VO5: Then I drag a camera move and an effect onto the timeline. They come from Lens Studio's VFX library, so there's already a lot to play with. Add a title, hit record, and that's my take.

### 5. Capture anything (1:15–1:50)
**Picture:** the chair tutorial: Crop box on the real chair, Generating 3D
model…, Model ready, Import, room photo, then the chair ad.

VO6: The part I'm most excited about is using your own things. Here I frame a chair with my hands and capture it. It turns into a 3D model, I import it, place it in a room, and give it its own little ad.

### 6. Why glasses, and how it was built (1:50–2:30)
**Picture:** the design brief scrolling, then a mock-up of an actor beside a
placed creature and a director framing with their hands, then Claude Code
driving Lens Studio, the LEAF panel with green ticks, the repo.

VO7: I planned it with the Devpost skill pack, which kept asking me one question: why does this belong on glasses? Because CGI is all about things you can't see yet. On glasses, the product, the creature or the explosion is right there in the room, at real size, and your hands stay free to move it. Actors and VFX artists can see exactly where a creature lands or an explosion hits, instead of imagining it in front of a green screen, and directors can block out a shot before anyone picks up a camera. Then Claude and Snap's CLAD tools built it with me in Lens Studio through the MCP, and LEAF tests let me check each step in the preview.

### 7. Close (2:30–2:40)
**Picture:** the ghost in its Specs, then the end card "SpecsFX · Make
the ad, right where you are." and the repo URL.

VO8: SpecsFX is a playful way to try an idea and see it in front of you. Like sketching, but with whatever's around you. That's SpecsFX.

### 8. Stats card (2:40–2:48, no voice, music only)
**Picture:** a clean end card in the SpecsFX UI style, numbers counting up:
- Lens size: **15.09 MB of the 25 MB limit**
- **52** motion and VFX presets · **6** backdrops · **5** looks + your own captured product
- **44** LEAF test scenarios
- **14,400+** lines of TypeScript, built with CLAD through the Lens Studio MCP
- Runs fully in the Lens Studio preview, with no API keys needed
- github.com/reemshalak/specsfx

---

**Notes**
- No third-party brand names on screen or in the VO. The product names (Specs
  Fizz and the others) are our own inventions. The image-to-3D service is
  described, not named.
- Music: an original track (build-music skill) or one from the Lens Studio
  licensed library, ducked under the voice.
- Captions: burn in short key words, not the full VO.
