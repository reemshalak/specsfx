/**
 * DEMO01 — the demo-video run, played at human pace with real pinches and drags, then a clean
 * recorded take. Start → Real world → Soda can → "Can crash" template → floor reticle → place →
 * Giant (8× life) + pull the scale cube → turn it with the ring → back to Move → Record (toolbar,
 * handles, guide hide for the take) → take saved in Shots.
 * Params: pace (seconds between steps, default 1.2).
 * Screen-record the preview panel while this runs to get the video.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, log, obj, waitForIt} from "./SpecsFXLeafKit"

@component
export class DEMO01_RealWorldShotScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    const pace = Number(config?.get("pace") ?? "1.2") * 1000
    const a = app()
    if (a.onboardingStep !== 0 || a.productPlaced) throw new Error("DEMO01 needs a fresh preview")
    const ix = new SpecsFXInteractor()
    await sleep(pace * 1.5)
    await ix.tap("Btn_Start", pace)
    await ix.tap("Btn_Mode_real", pace)
    await ix.tap("Btn_Product_can", pace)
    app().onboarding.showLook("crash")
    await ix.tap("Btn_Look_crash", pace * 2)
    // the floor reticle follows the view; place where it shows
    await waitUntil(() => obj("SpecsFX_PlaceReticle").enabled, 4000, () => "reticle not shown")
    const spot = obj("SpecsFX_PlaceReticle").getTransform().getWorldPosition()
    a.placeToward(spot)
    await waitUntil(() => a.productPlaced, 6000, () => "product not placed")
    await sleep(pace * 2)
    // it lands ad-size (Giant, ~1 m); pull the white cube to make it even bigger
    await ix.tap("Btn_Real_scale", pace)
    const g = a.gizmo!
    const out = g.handlePosition("scale")!.sub(g.attached!.centerWorld()).normalize()
    const reach = g.handlePosition("scale")!.distance(g.attached!.centerWorld())
    await ix.dragBy(await waitForIt("Gizmo_scale"), out.uniformScale(reach * 0.35), 1100)
    log(`DEMO01 scale ${g.attached!.getScaleFactor().toFixed(2)}× life (${a.productHeightCm().toFixed(0)} cm)`)
    await sleep(pace)
    // turn it a little toward the viewer
    await ix.tap("Btn_Real_rotate", pace)
    const R = g.handlePosition("ringY")!.distance(g.attached!.centerWorld())
    await ix.dragBy(await waitForIt("Gizmo_ringY"), new vec3(-R * 0.35, 0, 0), 1100)
    await sleep(pace)
    await ix.tap("Btn_Real_move", pace)
    // clean take
    await ix.tap("Btn_Real_record", 300)
    if (!a.isCountingDown) throw new Error("Record take did not count down")
    await waitUntil(() => !a.isCountingDown, 4500, () => "countdown never ended")
    if (!a.isRecording) throw new Error("Record did not start")
    if (obj("Window_RealBar").enabled) throw new Error("toolbar still visible during the take")
    await waitUntil(() => !a.isRecording, 20000, () => "take did not finish")
    await sleep(pace * 1.5)
    log(`DEMO01 take saved; shots=${a.shots.length}`)
    if (a.shots.length < 1) throw new Error("no shot saved")
  }
}
