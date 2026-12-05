/**
 * WALK01 — paced new-user walkthrough for a screen recording (fresh preview), the core loop in ~40 s:
 *  1 pick a product (Serum, on the "What are we shooting?" card) → Start empty → pinch the glowing spot
 *  2 change the set: Studio white → Sunset → Iridescent (ends on the pastel set that suits the serum)
 *  3 add a camera move (Orbit) and play it   4 add a fitting effect (Splash: a dewy serum) and play it
 *  5 add the title ("GLOW SERUM")            6 Record → 3-2-1 → the finished take plays clean
 * The ghost guide says each step in its bubble. Real pinches throughout.
 * params: fov / aspect / wide / pan / pitch — wide framing for the studio part (from placement on); obFov / obPitch — a
 *   tight lens with the same aspect aimed at the onboarding cards (0 = native lens), grab, fps, tail.
 *   Logs "WALK01 step <name> t=<s>" (product, place, set, camera, effect, title, record, take, done).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {SpecsFXFrameGrab} from "./SpecsFXFrameGrab"
import {SpecsFXWideView, hideLeafBannerWhile} from "./SpecsFXWideView"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, findIt, log, openTab} from "./SpecsFXLeafKit"

@component
export class WALK01_NewUserWalkthroughScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    // grab=<tag>: record the main camera's frames into the log (see SpecsFXFrameGrab)
    const tag = String(config?.get("grab") ?? "")
    const fg = tag ? new SpecsFXFrameGrab() : null
    this.t0 = getTime()
    const unhide: (() => void) | null = fg ? hideLeafBannerWhile() : null
    if (fg) fg.start(tag, Number(config?.get("fps") ?? "30"))
    try {
      await this.runInner(config)
      if (fg) await sleep(Number(config?.get("tail") ?? "0.5") * 1000)
    } finally {
      if (fg) {
        fg.stop()
        log("WALK01 grabbed " + fg.frames + " frames as " + tag)
      }
      this.wide.restore()
      if (unhide) unhide()
    }
  }

  private wide = new SpecsFXWideView()
  private t0 = 0

  private step(name: string): void {
    log("WALK01 step " + name + " t=" + (getTime() - this.t0).toFixed(2))
  }

  private async runInner(config?: ScenarioConfig): Promise<void> {
    // onboarding cards: a tight landscape lens aimed at the card and the ghost (no step back), when obFov is set
    const asp = Number(config?.get("aspect") ?? "0")
    const obFov = Number(config?.get("obFov") ?? "0")
    if (obFov > 0) this.wide.on(obFov, asp, 0, 0, Number(config?.get("obPitch") ?? "0"))
    this.step("welcome")
    await sleep(1500)
    const cam0 = app().mainCamera
    if (cam0 && obFov > 0) log("WALK01 onboarding lens fov=" + (((cam0.getComponent("Component.Camera") as Camera).fov * 180) / Math.PI).toFixed(1))
    const a = app()
    const ix = new SpecsFXInteractor()
    if (a.onboardingStep !== 0 || a.productPlaced) throw new Error("WALK01 needs a fresh preview")
    const say = (n: number, msg: string) => a.guide.say("Ghost · step " + n + " of 6", msg, [])

    // 1. product (the onboarding cards)
    await ix.tap("Btn_Start", 1300)
    await ix.tap("Btn_Mode_studio", 1300)
    this.step("product")
    await sleep(1600)
    await ix.tap("Btn_Product_serum", 1300)
    this.step("looks")
    await ix.tap("Btn_Look_empty", 700)
    // the studio is open from here on: frame it wide (replaces the onboarding aim)
    this.wide.on(Number(config?.get("fov") ?? "0"), asp, Number(config?.get("wide") ?? "0"), Number(config?.get("pan") ?? "0"), Number(config?.get("pitch") ?? "0"))
    this.step("place")
    await ix.tap("PlacementSpot", 100)
    await waitUntil(() => a.productPlaced, 6000)
    await sleep(1100)

    // 2. the set: try two backdrops, keep the third
    await openTab(ix, "Set")
    this.step("set")
    say(2, "Pick a backdrop. Try a few and keep the one that suits your product.")
    await sleep(500)
    for (const [bd, ms] of [["studio", 1150], ["sunset", 1150], ["irid", 1700]] as [string, number][]) await ix.tap("Btn_Backdrop_" + bd, ms)

    // 3. a camera move, played so it reads
    await openTab(ix, "Presets")
    if (findIt("Chip_All")) await ix.tap("Chip_All", 400)
    this.step("camera")
    say(3, "Add a camera move. Orbit circles the product.")
    a.seek(0)
    await ix.tap("Tile_orbit", 300)
    a.seek(0)
    a.play()
    await sleep(2300)
    a.pause()

    // 4. an effect that fits a dewy serum
    this.step("effect")
    say(4, "Add an effect that fits. Splash suits a fresh serum.")
    a.seek(1)
    await ix.tap("Tile_splash", 300)
    a.seek(1)
    a.play()
    await sleep(2300)
    a.pause()

    // 5. the title
    this.step("title")
    say(5, "Add your title.")
    a.seek(4)
    await ix.tap("Tile_text_title", 300)
    a.seek(5.5)
    await sleep(2200)

    // 6. record: 3-2-1, then the take plays clean
    this.step("record")
    say(6, "Hit Record. Your ad is shot for you.")
    await sleep(1000)
    a.guide.hide()
    a.seek(0)
    // Preview only: for the take the eye follows the ad camera (the Orbit) close to the serum, orbs hidden
    const dist = Number(config?.get("dist") ?? "45")
    a.lights.setOrbVisuals(false)
    a.studio.setDirector(a.mainCamera, dist, 0.2, -36, 0.25) // a gentle ±36° arc that stays in front of the set
    await ix.tap("Btn_Record", 300)
    await waitUntil(() => !a.isCountingDown, 6000)
    this.step("take")
    await waitUntil(() => !a.isRecording, 45000, () => "take did not finish")
    this.step("done")
    a.studio.setDirector(null)
    a.lights.setOrbVisuals(true)
    log("WALK01 done: clips=" + a.timelineClips.map((c) => c.pid).join(","))
  }
}
