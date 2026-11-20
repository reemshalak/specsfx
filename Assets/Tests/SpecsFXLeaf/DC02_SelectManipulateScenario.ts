/**
 * DC02 — product at real scale; select product, wall (Backdrop), VFX emitter, three lights and the
 * virtual camera with a real pinch, drag each with a real drag, and rotate/scale the selection
 * with the Product-tab sliders (real slider drags). PlacementSpot is deliberately not covered.
 * Positions are restored afterwards so later scenarios see the authored layout.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, aabbOf, app, ensureStudio, findIt, log, obj, openTab, v3, waitForIt} from "./SpecsFXLeafKit"

const TARGETS: [string, vec3][] = [
  ["SpecsFX_Product", new vec3(8, 0, 0)],
  ["Backdrop", new vec3(0, 6, 0)],
  ["VFX_Emitter", new vec3(5, 3, 0)],
  ["Light_Key", new vec3(-6, 5, 0)],
  ["Light_Fill", new vec3(6, 5, 0)],
  ["Light_Rim", new vec3(0, 6, 0)],
  ["VirtualCamera", new vec3(6, 0, 0)]
]

@component
export class DC02_SelectManipulateScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    const ix = new SpecsFXInteractor()
    log("DC02 studio via " + (await ensureStudio(ix)))

    // real scale: the product is a hand-sized object (cm)
    const box = aabbOf(obj("ProductMotion"))
    expect(!!box, "product has visible meshes").toBe(true)
    const h = box!.max.y - box!.min.y
    log(`DC02 product (${a.product}) height ${h.toFixed(1)} cm`)
    expect(h, "product height cm").toBeGreaterThan(5)
    expect(h, "product height cm").toBeLessThan(45)

    const failures: string[] = []
    for (const [name, delta] of TARGETS) {
      const it = findIt(name)
      if (!it) {
        failures.push(`${name}: no enabled interactable`)
        continue
      }
      const t = it.getSceneObject().getTransform()
      const p0 = t.getWorldPosition()
      await ix.trigger(it)
      await sleep(250)
      if (a.selectedName !== name) failures.push(`${name}: pinch did not select it (selectedName=${a.selectedName})`)
      await ix.dragBy(it, delta, 700)
      const p1 = t.getWorldPosition()
      const moved = p1.sub(p0)
      log(`DC02 ${name} drag ${v3(delta)} → moved ${v3(moved)}`)
      if (moved.length < 1) failures.push(`${name}: drag did not move it (moved ${v3(moved)})`)
      else {
        // SIK scales one-hand drags by distance (far objects move more than the hand); allow for it,
        // but still catch real jumps (e.g. the 2.6 m runaway seen once on the backdrop)
        const dist = p0.distance(new vec3(0, 0, 0))
        const limit = delta.length * 3 * Math.max(1, dist / 60) + 3
        if (moved.length > limit) failures.push(`${name}: drag of ${v3(delta)} jumped it by ${v3(moved)} (limit ${limit.toFixed(0)} cm at ${dist.toFixed(0)} cm away)`)
      }
      t.setWorldPosition(p0) // restore layout (test cleanup)
    }

    // rotate + scale the selected product with the Product-tab sliders
    await openTab(ix, "Product")
    const prodIt = findIt("SpecsFX_Product")!
    await ix.trigger(prodIt)
    await sleep(500)
    expect(a.selectedName).toBe("SpecsFX_Product")
    const pt = obj("SpecsFX_Product").getTransform()
    const s0 = pt.getLocalScale().x
    const r0 = pt.getLocalRotation()
    const scaleSlider = await waitForIt("Slider_Scale")
    await ix.dragBy(scaleSlider, scaleSlider.getTransform().right.uniformScale(5), 600)
    const s1 = pt.getLocalScale().x
    log(`DC02 scale slider: ${s0.toFixed(3)} → ${s1.toFixed(3)}`)
    if (Math.abs(s1 - s0) < 0.01) failures.push(`Slider_Scale drag did not scale the product (${s0} → ${s1})`)

    const rotSlider = await waitForIt("Slider_Rotate")
    await ix.dragBy(rotSlider, rotSlider.getTransform().right.uniformScale(5), 600)
    const r1 = pt.getLocalRotation()
    const ang = (Math.acos(Math.min(1, Math.abs(r0.dot(r1)))) * 2 * 180) / Math.PI
    log(`DC02 rotate slider: yaw change ${ang.toFixed(1)} deg`)
    if (ang < 2) failures.push(`Slider_Rotate drag did not rotate the product (${ang.toFixed(1)} deg)`)
    a.setSelectedScale(1) // restore (test cleanup)
    a.setSelectedYaw(0)

    if (failures.length) throw new Error("DC02 failures: " + failures.join("; "))
  }
}
