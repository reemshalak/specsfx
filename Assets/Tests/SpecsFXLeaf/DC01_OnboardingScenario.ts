/**
 * DC01 — onboarding: welcome → pick product → pick look → pinch the glowing PlacementSpot →
 * product drops in and the studio windows float in. All steps via real pinches.
 * Needs a fresh preview (onboarding step 0): run it first after a preview reset.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, aabbOf, app, log, obj, v3} from "./SpecsFXLeafKit"
import {TEMPLATES} from "../../Scripts/SpecsFX/SpecsFXData"

const WINDOWS = ["LeftDock", "Window_Camera", "Window_Timeline", "Pills", "GuideBubble"]

@component
export class DC01_OnboardingScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1000)
    const a = app()
    const ix = new SpecsFXInteractor()
    if (a.onboardingStep !== 0 || a.productPlaced) {
      throw new Error(`DC01 needs a fresh preview (onboardingStep=${a.onboardingStep}, productPlaced=${a.productPlaced}); reset the preview and run DC01 first`)
    }
    for (const w of WINDOWS) expect(obj(w).enabled, `${w} should be hidden before placement`).toBe(false)
    expect(obj("SpecsFX_Product").enabled, "product hidden before placement").toBe(false)

    await ix.tap("Btn_Start", 600)
    expect(a.onboardingStep, "Start → step 1").toBe(1)
    await ix.tap("Btn_Mode_studio", 600)
    expect(a.onboardingStep, "mode pick → still choosing").toBe(1)

    await ix.tap("Btn_Product_can", 600)
    expect(a.onboardingStep, "product pick → step 2").toBe(2)
    expect(a.product, "picked product").toBe("can")

    app().onboarding.showLook("neon")
    await ix.tap("Btn_Look_neon", 600)
    expect(a.onboardingStep, "look pick → step 3").toBe(3)
    expect(obj("PlacementGlow").isEnabledInHierarchy, "PlacementGlow ring visible at step 3").toBe(true)
    expect(a.productPlaced).toBe(false)

    const spot0 = obj("PlacementSpot").getTransform().getWorldPosition()
    await ix.tap("PlacementSpot", 100)
    await waitUntil(() => a.productPlaced, 6000, () => `productPlaced still false (step=${a.onboardingStep})`)
    await sleep(2000) // windows float in with a stagger

    expect(a.onboardingStep).toBe(4)
    expect(obj("SpecsFX_Product").enabled, "product visible").toBe(true)
    expect(obj("PlacementGlow").isEnabledInHierarchy, "glow off after placement").toBe(false)
    for (const w of WINDOWS) expect(obj(w).enabled, `${w} floated in`).toBe(true)
    // the picked look's template was applied (neon → sunset backdrop, 5 clips)
    expect(a.currentBackdrop, "neon template backdrop").toBe("sunset")
    expect(a.timelineClips.length, "neon template clips").toBe(TEMPLATES.filter((t) => t.id === "neon")[0].clips.length)
    expect(obj("Product_Can").isEnabledInHierarchy, "Product_Can mesh shown").toBe(true)

    const spot = obj("PlacementSpot").getTransform().getWorldPosition()
    const prod = obj("SpecsFX_Product").getTransform().getWorldPosition()
    log(`DC01 spot before pinch=${v3(spot0)} after=${v3(spot)} (drift ${spot.distance(spot0).toFixed(1)} cm) product=${v3(prod)} step=${a.onboardingStep}`)
    // product base floats at the spot where the user pinched it (horizontal distance, product floats above)
    const flat = new vec3(prod.x - spot0.x, 0, prod.z - spot0.z)
    expect(flat.length < 5, `product sits over the pinched spot (spot ${v3(spot0)}, product ${v3(prod)})`).toBe(true)
    // nothing under the product: no table mesh left under PlacementSpot
    const tableMesh = aabbOf(obj("PlacementSpot"))
    log(`DC01 visible meshes under PlacementSpot: ${tableMesh ? v3(tableMesh.min) + "–" + v3(tableMesh.max) : "none"}`)
    expect(tableMesh === null, "no visible mesh (table) under the product after placement").toBe(true)
  }
}
