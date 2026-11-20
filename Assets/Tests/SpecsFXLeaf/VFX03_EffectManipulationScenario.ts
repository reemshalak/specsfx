/**
 * VFX03 — per-effect manipulation: with Fire playing, pinch its grab handle (FX_fire) → it is
 * selected and the Product tab opens; drag the handle → the effect moves with it; the Scale /
 * Rotate sliders scale / rotate the effect; colour swatches tint it and ↺ restores the original.
 * All via real pinches / drags.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, findIt, log, obj, v3, waitForIt} from "./SpecsFXLeafKit"

@component
export class VFX03_EffectManipulationScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(400)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    a.pause()
    for (const c of a.timelineClips.slice()) a.removeClip(c.id)
    a.addPreset("fire", 0)
    a.addPreset("snow", 0)
    a.seek(2)
    await sleep(400)
    const failures: string[] = []

    const handle = obj("FX_fire")
    const fx = obj("LVFX_fire")
    if (!handle.isEnabledInHierarchy) failures.push("FX_fire handle not shown while Fire plays")

    // pinch the handle → selected, Product tab opens
    const it = await waitForIt("FX_fire")
    await ix.trigger(it)
    await sleep(500)
    log(`VFX03 select: selectedName=${a.selectedName} tab=${a.currentTab}`)
    if (a.selectedName !== "FX_fire") failures.push(`pinch did not select FX_fire (got ${a.selectedName})`)
    if (a.currentTab !== "product") failures.push(`Product tab did not open (tab=${a.currentTab})`)

    // drag → the effect follows its handle
    const h0 = handle.getTransform().getWorldPosition()
    const f0 = fx.getTransform().getWorldPosition()
    await ix.dragBy(it, new vec3(8, 0, 0), 700)
    const hMoved = handle.getTransform().getWorldPosition().sub(h0)
    const fMoved = fx.getTransform().getWorldPosition().sub(f0)
    log(`VFX03 drag: handle moved ${v3(hMoved)} effect moved ${v3(fMoved)}`)
    if (hMoved.length < 1) failures.push(`drag did not move the handle (${v3(hMoved)})`)
    if (fMoved.sub(hMoved).length > 0.5) failures.push(`effect did not follow its handle (${v3(fMoved)} vs ${v3(hMoved)})`)

    // sliders act on the selected effect
    const s0 = handle.getTransform().getLocalScale().x
    const scaleSlider = await waitForIt("Slider_Scale")
    await ix.dragBy(scaleSlider, scaleSlider.getTransform().right.uniformScale(5), 600)
    const s1 = handle.getTransform().getLocalScale().x
    const r0 = handle.getTransform().getLocalRotation()
    const rotSlider = await waitForIt("Slider_Rotate")
    await ix.dragBy(rotSlider, rotSlider.getTransform().right.uniformScale(5), 600)
    const ang = (quat.angleBetween(r0, handle.getTransform().getLocalRotation()) * 180) / Math.PI
    log(`VFX03 sliders: scale ${s0.toFixed(2)} → ${s1.toFixed(2)}, rotated ${ang.toFixed(1)}°`)
    if (Math.abs(s1 - s0) < 0.01) failures.push(`Scale slider did not scale the effect (${s0} → ${s1})`)
    if (ang < 2) failures.push(`Rotate slider did not rotate the effect (${ang.toFixed(1)}°)`)

    // colour swatch → tinted; ↺ → original
    await ix.tap("Btn_FxColor_1", 500)
    const t1 = a.effectTint("fire")
    await ix.tap("Btn_FxColor_orig", 500)
    const t2 = a.effectTint("fire")
    log(`VFX03 colour: swatch → ${t1}, original → ${t2}`)
    if (t1 !== 1) failures.push(`colour swatch 1 did not tint Fire (tint=${t1})`)
    if (t2 !== -1) failures.push(`↺ did not restore Fire's colours (tint=${t2})`)

    // a non-tintable effect selects too (no colour row)
    const snowIt = findIt("FX_snow")
    if (!snowIt) failures.push("FX_snow handle not pinchable while Snow plays")
    else {
      await ix.trigger(snowIt)
      await sleep(400)
      if (a.selectedName !== "FX_snow") failures.push(`pinch did not select FX_snow (got ${a.selectedName})`)
    }

    // cleanup: put the fire handle back
    handle.getTransform().setWorldPosition(h0)
    if (failures.length) throw new Error("VFX03 failures: " + failures.join("; "))
  }
}
