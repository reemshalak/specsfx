/**
 * VFX05 — text editing + lock, all via real pinches / drags:
 *  - pinch the Title text → Text inspector; Edit text → on-panel keys type "HI"; a quick-text chip
 *    sets "Fresh drop"; Done → font Bebas, Size slider beyond the old 1.6× cap, Depth slider.
 *  - Lock in place → dragging the text does nothing, and dragging the product leaves the text put.
 *  - Unlock → the text can be dragged again.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, findIt, log, obj, v3, waitForIt} from "./SpecsFXLeafKit"

@component
export class VFX05_TextEditLockScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(400)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    a.pause()
    for (const c of a.timelineClips.slice()) a.removeClip(c.id)
    a.addPreset("text_title", 0)
    a.seek(2)
    await sleep(400)
    const failures: string[] = []
    const name = "text_title"

    // select by pinching the words
    const it = await waitForIt("FX_" + name)
    await ix.trigger(it)
    await sleep(500)
    if (a.selectedName !== "FX_" + name) failures.push(`pinch did not select the title (got ${a.selectedName})`)

    // type on the on-panel keyboard
    await ix.tap("Btn_TextType", 500)
    await ix.tap("Key_Clear", 250)
    await ix.tap("Key_H", 250)
    await ix.tap("Key_I", 250)
    const typed = a.effectText(name)
    log(`VFX05 typed "${typed}"`)
    if (typed !== "HI") failures.push(`on-panel keys typed "${typed}", expected "HI"`)
    await ix.tap("Btn_QuickText_5", 300)
    const quick = a.effectText(name)
    if (quick !== "Fresh drop") failures.push(`quick text gave "${quick}", expected "Fresh drop"`)
    await ix.tap("Btn_TextType", 500) // Done → style mode

    // font, size beyond the old cap, depth
    await ix.tap("Btn_TextFont_2", 500)
    if (a.effectFont(name) !== 2) failures.push(`font button did not switch to Bebas (font=${a.effectFont(name)})`)
    const h = obj("FX_" + name).getTransform()
    const sizeSlider = await waitForIt("Slider_Size")
    await ix.dragBy(sizeSlider, sizeSlider.getTransform().right.uniformScale(12), 700)
    const sc = h.getLocalScale().x
    const d0 = a.effectDepth(name)
    const depthSlider = await waitForIt("Slider_Depth")
    await ix.dragBy(depthSlider, depthSlider.getTransform().right.uniformScale(6), 600)
    const d1 = a.effectDepth(name)
    log(`VFX05 size ${sc.toFixed(2)}×, depth ${d0.toFixed(1)} → ${d1.toFixed(1)} cm`)
    if (sc <= 1.6) failures.push(`Size slider did not go past the old 1.6× cap (${sc.toFixed(2)})`)
    if (Math.abs(d1 - d0) < 0.1) failures.push(`Depth slider did not change depth (${d0} → ${d1})`)

    // lock: dragging the text or the product leaves the text where it is
    await ix.tap("Toggle_Lockinplace", 500)
    if (!a.isLocked("FX_" + name)) failures.push("Lock in place did not lock the text")
    const p0 = h.getWorldPosition()
    const it2 = findIt("FX_" + name)
    if (it2) await ix.dragBy(it2, new vec3(6, 0, 0), 600)
    const prodIt = findIt("SpecsFX_Product")!
    const prodT = obj("SpecsFX_Product").getTransform()
    const prod0 = prodT.getWorldPosition()
    await ix.trigger(prodIt)
    await sleep(300)
    await ix.dragBy(prodIt, new vec3(-8, 0, 0), 700)
    await sleep(200)
    const prodMoved = prodT.getWorldPosition().sub(prod0)
    const textMoved = h.getWorldPosition().sub(p0)
    log(`VFX05 locked: product moved ${v3(prodMoved)}, text moved ${v3(textMoved)}`)
    if (prodMoved.length < 1) failures.push(`product drag did not move the product (${v3(prodMoved)})`)
    if (textMoved.length > 0.5) failures.push(`locked text moved by ${v3(textMoved)}`)
    prodT.setWorldPosition(prod0)

    // unlock → draggable again
    a.setLocked("FX_" + name, false)
    const p1 = h.getWorldPosition()
    const it3 = findIt("FX_" + name)
    if (it3) await ix.dragBy(it3, new vec3(5, 0, 0), 600)
    const unlockedMoved = h.getWorldPosition().sub(p1)
    log(`VFX05 unlocked drag moved ${v3(unlockedMoved)}`)
    if (unlockedMoved.length < 1) failures.push(`unlocked text did not move (${v3(unlockedMoved)})`)
    h.setWorldPosition(p0)
    a.setEffectText(name, "GLOW SERUM")
    if (failures.length) throw new Error("VFX05 failures: " + failures.join("; "))
  }
}
