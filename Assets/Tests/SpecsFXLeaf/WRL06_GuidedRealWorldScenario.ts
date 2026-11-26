/**
 * WRL06 — the guided real-world flow, driven like a user (real pinches and drags):
 *  Start → Real world → Soda can → Start new → floor reticle + pinch hint (no studio windows)
 *  → placed on the floor → only the compact toolbar shows, the product has move handles
 *  → drag the yellow floor square (slides on the floor) → drag the red X arrow
 *  → Rotate: drag the green ring (turns it) → Scale: pull the white cube (grows)
 *  → Effects / Timeline buttons open just those windows.
 * Param keep=1 leaves the scene as it ends (for screenshots).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, aabbOf, app, log, obj, v3, waitForIt} from "./SpecsFXLeafKit"

@component
export class WRL06_GuidedRealWorldScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    await sleep(500)
    const a = app()
    if (a.onboardingStep !== 0 || a.productPlaced) throw new Error("WRL06 needs a fresh preview (run it first after a reset)")
    const ix = new SpecsFXInteractor()
    const f: string[] = []
    const on = (n: string) => obj(n).isEnabledInHierarchy
    await ix.tap("Btn_Start", 600)
    await ix.tap("Btn_Mode_real", 600)
    await ix.tap("Btn_Product_can", 600)
    await ix.tap("Btn_Look_empty", 900)
    // 1) placing: reticle + hint, nothing else
    if (!a.isPlacing) f.push("placement not armed")
    if (!on("SpecsFX_PlaceReticle")) f.push("floor reticle not shown while placing")
    if (!on("RealHint_Tap")) f.push("pinch hint not shown while placing")
    for (const w of ["Window_Left", "Window_Timeline", "Window_Camera", "Window_TabBar"]) if (on(w)) f.push(w + " visible while placing")
    if (config?.get("stop") === "placing") {
      if (f.length) throw new Error("WRL06 failures: " + f.join("; "))
      return
    }
    a.placeToward(new vec3(0, -142, -150))
    await waitUntil(() => a.productPlaced, 6000, () => "product not placed")
    await sleep(900)
    // 2) after landing: compact toolbar only + handles on the product
    if (on("SpecsFX_PlaceReticle")) f.push("reticle still visible after placing")
    if (!on("Window_RealBar")) f.push("real-world toolbar not shown")
    for (const w of ["Window_Left", "Window_Timeline", "Window_Camera", "Window_TabBar"]) if (on(w)) f.push(w + " opened automatically in real world")
    const g = a.gizmo!
    if (!g.attached || g.attached.label !== "SpecsFX_Product") f.push("move handles not on the product (" + (g.attached ? g.attached.label : "none") + ")")
    const prod = obj("SpecsFX_Product").getTransform()
    // life size: a real soda can is 12.2 cm tall
    const canH = () => {
      const b = aabbOf(obj("Product_Can"))
      return b ? b.max.y - b.min.y : 0
    }
    // real world starts ad-size: Giant = 8× a real 12.2 cm can ≈ 98 cm
    log(`WRL06 starting can: ${canH().toFixed(1)} cm (expected ~97.6, ad-size)`)
    if (Math.abs(canH() - 12.2 * 8) > 6) f.push(`can starts ${canH().toFixed(1)} cm tall in real world, expected ad-size ~98 cm`)
    // 3) floor square: slide on the floor
    let p0 = prod.getWorldPosition()
    await ix.dragBy(await waitForIt("Gizmo_floor"), new vec3(20, 0, 0), 800)
    let p1 = prod.getWorldPosition()
    log(`WRL06 floor drag ${v3(p0)} → ${v3(p1)}`)
    if (Math.abs(p1.x - p0.x - 20) > 4 || Math.abs(p1.y - p0.y) > 0.5) f.push(`floor drag moved ${v3(p1.sub(p0))}, expected ~(20,0,0)`)
    // 4) red X arrow
    p0 = prod.getWorldPosition()
    await ix.dragBy(await waitForIt("Gizmo_axisX"), new vec3(-12, 0, 0), 700)
    p1 = prod.getWorldPosition()
    log(`WRL06 X-arrow drag Δ ${v3(p1.sub(p0))}`)
    if (Math.abs(p1.x - p0.x + 12) > 3 || Math.abs(p1.z - p0.z) > 0.5 || Math.abs(p1.y - p0.y) > 0.5) f.push(`X arrow moved ${v3(p1.sub(p0))}, expected ~(-12,0,0)`)
    // 5) rotate: green ring
    await ix.tap("Btn_Real_rotate", 400)
    if (g.mode !== "rotate") f.push("Rotate button did not switch handles")
    const yaw0 = prod.getWorldRotation().toEulerAngles().y
    const ring = await waitForIt("Gizmo_ringY")
    // drag about half the ring radius sideways (handles scale with the object / distance)
    const R = g.handlePosition("ringY")!.distance(g.attached!.centerWorld())
    await ix.dragBy(ring, new vec3(R * 0.5, 0, 0), 700)
    const yaw1 = prod.getWorldRotation().toEulerAngles().y
    let dYaw = ((yaw1 - yaw0) * 180) / Math.PI
    while (dYaw > 180) dYaw -= 360
    while (dYaw < -180) dYaw += 360
    log(`WRL06 ring drag turned the product ${dYaw.toFixed(1)}°`)
    if (Math.abs(dYaw) < 8) f.push(`ring drag only turned ${dYaw.toFixed(1)}°`)
    // 6) scale: white cube outward
    await ix.tap("Btn_Real_scale", 400)
    const s0 = g.attached!.getScaleFactor()
    const cube = await waitForIt("Gizmo_scale")
    const out = g.handlePosition("scale")!.sub(g.attached!.centerWorld()).normalize()
    const reach = g.handlePosition("scale")!.distance(g.attached!.centerWorld())
    await ix.dragBy(cube, out.uniformScale(reach * 0.4), 700)
    const s1 = g.attached!.getScaleFactor()
    log(`WRL06 scale cube ${s0.toFixed(2)}× → ${s1.toFixed(2)}×`)
    if (s1 < s0 * 1.15) f.push(`scale cube did not grow the product (${s0.toFixed(2)} → ${s1.toFixed(2)})`)
    // 6b) 1:1 = a real 12.2 cm can; Giant = back to the ad look (8× life ≈ 1 m)
    await ix.tap("Btn_Real_life", 1200)
    log(`WRL06 1:1 can: ${canH().toFixed(1)} cm`)
    if (Math.abs(canH() - 12.2) > 1) f.push(`1:1 made the can ${canH().toFixed(1)} cm, expected 12.2`)
    await ix.tap("Btn_Real_giant", 1200)
    log(`WRL06 giant can: ${canH().toFixed(1)} cm`)
    if (Math.abs(canH() - 12.2 * 8) > 6) f.push(`Giant made the can ${canH().toFixed(1)} cm, expected ~98 cm`)
    // 7) toolbar opens only what you ask for
    await ix.tap("Btn_Real_effects", 500)
    if (!on("Window_Left")) f.push("Effects did not open the gallery")
    if (on("Window_Timeline")) f.push("Effects also opened the timeline")
    await ix.tap("Btn_Real_timeline", 500)
    if (!on("Window_Timeline")) f.push("Timeline button did not open the timeline")
    await ix.tap("Btn_Real_move", 300)
    if (config?.get("keep") !== "1") {
      await ix.tap("Btn_Real_effects", 300)
      await ix.tap("Btn_Real_timeline", 300)
    }
    if (f.length) throw new Error("WRL06 failures: " + f.join("; "))
  }
}
