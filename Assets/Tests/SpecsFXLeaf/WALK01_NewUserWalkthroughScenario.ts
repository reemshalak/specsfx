/**
 * WALK01 — paced new-user walkthrough for a screen recording (fresh preview):
 *  Welcome → Studio → pick Serum by its picture → page the look cards ‹ › → Start empty →
 *  pinch the glowing spot → first-run tour: 1 add an effect (pinch a tile), 2 Play, 3 Record.
 * Real pinches throughout; pauses are long enough to read each screen.
 * params: fov / aspect / wide / pan / pitch — wide framing for the studio part (from placement on); obFov / obPitch — a
 *   tight lens with the same aspect aimed at the onboarding cards (0 = native lens), grab, fps, tail. Logs "WALK01 step <name> t=<s>".
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {SpecsFXFrameGrab} from "./SpecsFXFrameGrab"
import {SpecsFXWideView, hideLeafBannerWhile} from "./SpecsFXWideView"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXCoachUI} from "../../Scripts/SpecsFX/SpecsFXCoachUI"
import {SpecsFXInteractor, app, log} from "./SpecsFXLeafKit"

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
    const beat = 1800

    await ix.tap("Btn_Start", beat)
    this.step("mode")
    await ix.tap("Btn_Mode_studio", beat)
    this.step("product")
    await ix.tap("Btn_Product_serum", beat)
    this.step("looks")
    await ix.tap("Btn_LookNext", 1400)
    await ix.tap("Btn_LookNext", 1400)
    await ix.tap("Btn_LookPrev", 1200)
    await ix.tap("Btn_LookPrev", 1400)
    await ix.tap("Btn_Look_empty", beat)
    // the studio is open from here on: frame it wide (replaces the onboarding aim)
    this.wide.on(Number(config?.get("fov") ?? "0"), Number(config?.get("aspect") ?? "0"), Number(config?.get("wide") ?? "0"), Number(config?.get("pan") ?? "0"), Number(config?.get("pitch") ?? "0"))
    this.step("wide")
    this.step("place")
    await ix.tap("PlacementSpot", 100)
    await waitUntil(() => a.productPlaced, 6000)
    await sleep(2500)

    // first-run tour (tests keep it off by default)
    this.step("tour")
    SpecsFXCoachUI.suppressed = false
    a.startCoach()
    await sleep(3500)
    await ix.tap("Tile_snow", 2500)
    expect(a.coach!.stepIndex, "effect added → step 2").toBe(1)
    await sleep(1000)
    this.step("play")
    await ix.tap("Btn_Play", 3000)
    expect(a.coach!.stepIndex, "Play → step 3").toBe(2)
    a.pause()
    await sleep(2500)
    this.step("record")
    await ix.tap("Btn_Record", 300)
    expect(a.coach!.active, "Record ends the tour").toBe(false)
    await sleep(5000)
    SpecsFXCoachUI.suppressed = true
    log("WALK01 done")
  }
}
