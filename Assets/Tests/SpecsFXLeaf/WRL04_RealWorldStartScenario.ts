/**
 * WRL04 — onboarding into Real world with an empty project (real pinches): Start → "Real world"
 * → Soda can → "Start new" → placement armed (the floor/table hint) → a floor pinch places the
 * product on the surface, real-world mode is on, the timeline is empty.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, log, obj, v3} from "./SpecsFXLeafKit"

@component
export class WRL04_RealWorldStartScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    if (a.onboardingStep !== 0 || a.productPlaced) throw new Error("WRL04 needs a fresh preview (run it first after a reset)")
    const ix = new SpecsFXInteractor()
    const failures: string[] = []
    await ix.tap("Btn_Start", 600)
    await ix.tap("Btn_Mode_real", 600)
    await ix.tap("Btn_Product_can", 600)
    await ix.tap("Btn_Look_empty", 700)
    if (!a.realWorld) failures.push("Real world start did not turn real-world mode on")
    if (!a.isPlacing) failures.push("floor/table placement not armed")
    if (obj("Backdrop").enabled) failures.push("studio backdrop shown in real world")
    a.placeToward(new vec3(0, -142, -150))
    await waitUntil(() => a.productPlaced, 6000, () => "product not placed")
    await sleep(400)
    const base = obj("SpecsFX_Product").getTransform().getWorldPosition()
    log(`WRL04 placed at ${v3(base)}; realWorld=${a.realWorld}; clips=${a.timelineClips.length}; product=${a.product}`)
    const hit = a.lastSurfaceHit
    log(`WRL04 surface hit: ${hit ? (hit.real ? "REAL (World Query)" : "fallback floor") + " " + v3(hit.position) : "none"}`)
    if (!hit) failures.push("no surface hit")
    else {
      // placement is capped at 4 m from you (a far hit is pulled in along the same line, same floor height)
      const cam = a.mainCamera.getTransform().getWorldPosition()
      const far = new vec3(hit.position.x - cam.x, 0, hit.position.z - cam.z).length > 400
      const placedFlat = new vec3(base.x - cam.x, 0, base.z - cam.z).length
      if (!far && base.distance(hit.position) > 3) failures.push(`product base ${v3(base)} not on the surface hit ${v3(hit.position)}`)
      if (far && (Math.abs(base.y - hit.position.y) > 3 || Math.abs(placedFlat - 400) > 5)) failures.push(`far hit not clamped to 4 m on the floor (base ${v3(base)}, ${placedFlat.toFixed(0)} cm)`)
      if (far) log("WRL04 far real hit → clamped to " + placedFlat.toFixed(0) + " cm")
    }
    if (a.timelineClips.length !== 0) failures.push(`Start new should leave the timeline empty (${a.timelineClips.length} clips)`)
    if (a.product !== "can") failures.push(`product ${a.product}, expected can`)
    if (failures.length) throw new Error("WRL04 failures: " + failures.join("; "))
  }
}
