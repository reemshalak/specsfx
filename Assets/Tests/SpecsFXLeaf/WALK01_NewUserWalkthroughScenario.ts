/**
 * WALK01 — paced new-user walkthrough for a screen recording (fresh preview):
 *  Welcome → Studio → pick Serum by its picture → page the look cards ‹ › → Start empty →
 *  pinch the glowing spot → first-run tour: 1 add an effect (pinch a tile), 2 Play, 3 Record.
 * Real pinches throughout; pauses are long enough to read each screen.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {SpecsFXFrameGrab} from "./SpecsFXFrameGrab"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXCoachUI} from "../../Scripts/SpecsFX/SpecsFXCoachUI"
import {SpecsFXInteractor, app, log} from "./SpecsFXLeafKit"

@component
export class WALK01_NewUserWalkthroughScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    // grab=<tag>: record the main camera's frames into the log (see SpecsFXFrameGrab)
    const tag = String(config?.get("grab") ?? "")
    const fg = tag ? new SpecsFXFrameGrab() : null
    if (fg) fg.start(tag, Number(config?.get("fps") ?? "30"))
    try {
      await this.runInner(config)
      if (fg) await sleep(Number(config?.get("tail") ?? "0.5") * 1000)
    } finally {
      if (fg) {
        fg.stop()
        log("WALK01 grabbed " + fg.frames + " frames as " + tag)
      }
    }
  }

  private async runInner(config?: ScenarioConfig): Promise<void> {
    await sleep(1500)
    const a = app()
    const ix = new SpecsFXInteractor()
    if (a.onboardingStep !== 0 || a.productPlaced) throw new Error("WALK01 needs a fresh preview")
    const beat = 1800

    await ix.tap("Btn_Start", beat)
    await ix.tap("Btn_Mode_studio", beat)
    await ix.tap("Btn_Product_serum", beat)
    await ix.tap("Btn_LookNext", 1400)
    await ix.tap("Btn_LookNext", 1400)
    await ix.tap("Btn_LookPrev", 1200)
    await ix.tap("Btn_LookPrev", 1400)
    await ix.tap("Btn_Look_empty", beat)
    await ix.tap("PlacementSpot", 100)
    await waitUntil(() => a.productPlaced, 6000)
    await sleep(2500)

    // first-run tour (tests keep it off by default)
    SpecsFXCoachUI.suppressed = false
    a.startCoach()
    await sleep(3500)
    await ix.tap("Tile_snow", 2500)
    expect(a.coach!.stepIndex, "effect added → step 2").toBe(1)
    await sleep(1000)
    await ix.tap("Btn_Play", 3000)
    expect(a.coach!.stepIndex, "Play → step 3").toBe(2)
    a.pause()
    await sleep(2500)
    await ix.tap("Btn_Record", 300)
    expect(a.coach!.active, "Record ends the tour").toBe(false)
    await sleep(5000)
    SpecsFXCoachUI.suppressed = true
    log("WALK01 done")
  }
}
