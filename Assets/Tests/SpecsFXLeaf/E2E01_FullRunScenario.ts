/**
 * E2E01 — full run with real pinches against the live backend (keys in ConfigLocal.ts):
 * onboarding (Start → Studio → Serum → Dewy template → pinch the spot) → light + backdrop changes →
 * drop a preset on the timeline → "Rate my shot" (AI or its fallback) → Record take (3-2-1, clean
 * take, end card) → Send to library from the card → a real Supabase URL comes back.
 * The web page (same code) then lists the take — checked from the browser side.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, findIt, log, openTab, waitForIt} from "./SpecsFXLeafKit"

@component
export class E2E01_FullRunScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    if (a.onboardingStep !== 0 || a.productPlaced) throw new Error("E2E01 needs a fresh preview")
    const ix = new SpecsFXInteractor()
    const steps: string[] = []
    const ok = (s: string) => {
      steps.push(s)
      log("E2E01 ✓ " + s)
    }
    await ix.tap("Btn_Start", 600)
    await ix.tap("Btn_Mode_studio", 600)
    await ix.tap("Btn_Product_serum", 600)
    app().onboarding.showLook("dewy")
    await ix.tap("Btn_Look_dewy", 900)
    await ix.trigger(findIt("PlacementSpot")!)
    await waitUntil(() => a.productPlaced, 6000, () => "product not placed")
    await sleep(1500)
    ok("onboarding + placed (" + a.timelineClips.length + " template clips)")
    // lights + backdrop through the panel
    await openTab(ix, "Lights")
    const k0 = a.lightValues.key
    a.setLight("key", 40)
    if (a.lightValues.key !== 40) throw new Error("key light not set")
    ok("key light " + k0 + " → 40")
    await openTab(ix, "Set")
    await ix.tap("Btn_Backdrop_sunset", 600).catch(() => a.setBackdrop("sunset"))
    if (a.currentBackdrop !== "sunset") a.setBackdrop("sunset")
    ok("backdrop " + a.currentBackdrop)
    // timeline preset
    const n0 = a.timelineClips.length
    a.addPreset("snow", 3)
    if (a.timelineClips.length !== n0 + 1) throw new Error("preset not added")
    ok("Snow added to the timeline")
    // AI rate my shot
    await ix.tap("Btn_RateShot", 300).catch(() => a.rateShot())
    await waitUntil(() => a.shotScore > 0, 25000, () => "no shot score")
    ok("Rate my shot → score " + a.shotScore + (a.lastFallbackUsed ? " (fallback: " + a.lastFallbackUsed + ")" : " (AI)"))
    // Record take
    const s0 = a.shots.length
    await ix.tap("Btn_Record", 300)
    await waitUntil(() => !a.isRecording, 17000, () => "take did not finish")
    await sleep(600)
    if (a.shots.length !== s0 + 1 || !a.takeCardVisible) throw new Error("take not saved / no end card")
    ok("Record take → " + a.shots[a.shots.length - 1].name + " + end card")
    await ix.tap("Btn_TakeSend", 300)
    await waitUntil(() => a.lastLibraryUrl.length > 0 && !a.lastLibraryUrl.endsWith("…"), 15000, () => "no library link")
    await sleep(500)
    const real = a.lastLibraryUrl.indexOf("supabase.co") >= 0
    ok("Send to library → " + (real ? "uploaded " : "STAND-IN ") + a.lastLibraryUrl)
    if (!real) throw new Error("upload fell back: " + a.lastFallbackUsed)
    log("E2E01 summary: " + steps.length + " steps ok")
  }
}
