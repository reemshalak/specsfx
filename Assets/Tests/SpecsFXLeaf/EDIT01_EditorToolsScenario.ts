/**
 * EDIT01 — the edit layer, driven by real pinches on the Edit bar and the Outliner:
 *  undo / redo of a scale change and a clip removal, duplicate → delete → undo of a prop,
 *  deleting an effect removes its clips (undoable), shading Lit → Solid → Wire → Lit,
 *  Outliner eye and lock, Panels hide / show, Guide off / on, dragging the ghost (it stays put),
 *  and Clean take on (UI hidden while recording) vs off (UI kept).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {presetLibs} from "../../Scripts/SpecsFX/SpecsFXData"
import {SpecsFXInteractor, app, ensureStudio, findIt, log} from "./SpecsFXLeafKit"

@component
export class EDIT01_EditorToolsScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    if (a.isRecording) await waitUntil(() => !a.isRecording, 20000)
    const ed = a.editor!
    expect(!!ed, "editor built").toBe(true)
    const bar = findSceneObjectByName("Window_EditBar")
    expect(!!bar && bar.enabled, "edit bar shown after placement").toBe(true)
    const tap = (k: string) => ix.tap("Btn_Edit_" + k, 350)
    const product = a.selectables.filter((s) => s.label === "SpecsFX_Product")[0]

    // ---- undo / redo: scale slider ----
    a.select(product)
    const s0 = product.getScaleFactor()
    a.setSelectedScale(s0 * 1.5)
    await sleep(200)
    await tap("undo")
    log(`EDIT01 scale ${s0.toFixed(2)} → ${(s0 * 1.5).toFixed(2)} → undo ${product.getScaleFactor().toFixed(2)}`)
    expect(Math.abs(product.getScaleFactor() - s0), "undo restores scale").toBeLessThan(0.01)
    await tap("redo")
    expect(Math.abs(product.getScaleFactor() - s0 * 1.5), "redo re-applies scale").toBeLessThan(0.01)
    await tap("undo")

    // ---- undo: clip removal ----
    const c = a.addPreset("orbit", 0)
    expect(!!c, "orbit clip added").toBe(true)
    const n1 = a.timelineClips.length
    a.removeClip(c!.id)
    expect(a.timelineClips.length, "clip removed").toBe(n1 - 1)
    await tap("undo")
    expect(a.timelineClips.length, "undo brings the clip back").toBe(n1)

    // ---- duplicate → delete → undo ----
    a.select(product)
    const props0 = ed.liveProps.length
    await tap("duplicate", )
    expect(ed.liveProps.length, "duplicate adds a prop").toBe(props0 + 1)
    const prop = ed.liveProps[ed.liveProps.length - 1]
    const gap = prop.root.getTransform().getWorldPosition().distance(product.root.getTransform().getWorldPosition())
    log(`EDIT01 ${prop.label} placed ${gap.toFixed(1)} cm from the product; selected=${a.selectedName}`)
    expect(a.selectedName, "the copy is selected").toBe(prop.label)
    expect(gap, "copy sits beside the product").toBeGreaterThan(5)
    await tap("delete")
    expect(prop.root.enabled, "delete removes the prop").toBe(false)
    await tap("undo")
    expect(prop.root.enabled, "undo restores the prop").toBe(true)

    // ---- delete an effect = its clips, undoable ----
    a.addPreset("snow", 0)
    const fx = a.selectables.filter((s) => s.label === "FX_snow")[0]
    a.select(fx)
    const snowClips = () => a.timelineClips.filter((k) => presetLibs(k.pid).indexOf("snow") > -1).length
    expect(snowClips(), "snow clip present").toBeGreaterThan(0)
    await tap("delete")
    expect(snowClips(), "delete removes the effect's clips").toBe(0)
    await tap("undo")
    expect(snowClips(), "undo brings them back").toBeGreaterThan(0)

    // ---- shading ----
    await tap("shading")
    expect(ed.shading.mode, "Lit → Solid").toBe("solid")
    await tap("shading")
    log(`EDIT01 wireframe lines: ${ed.shading.wireCount}`)
    expect(ed.shading.mode, "Solid → Wire").toBe("wireframe")
    expect(ed.shading.wireCount, "wire meshes built").toBeGreaterThan(0)
    await sleep(400)
    await tap("shading")
    expect(ed.shading.mode, "Wire → Lit").toBe("rendered")
    expect(ed.shading.wireCount, "wires cleared").toBe(0)

    // ---- outliner eye + lock ----
    await tap("outliner")
    expect(ed.outliner.visible, "outliner open").toBe(true)
    const rows = ed.outliner.currentRows
    log(`EDIT01 outliner rows: ${rows.map((r) => r.name).join(", ")}`)
    expect(rows[0].id, "product is the first row").toBe("SpecsFX_Product")
    await ix.tap("Btn_Outliner_Eye0", 350)
    expect(ed.isVisible("SpecsFX_Product"), "eye hides the product").toBe(false)
    await ix.tap("Btn_Outliner_Eye0", 350)
    expect(ed.isVisible("SpecsFX_Product"), "eye shows it again").toBe(true)
    await ix.tap("Btn_Outliner_Lock0", 350)
    expect(product.locked, "lock from the outliner").toBe(true)
    await ix.tap("Btn_Outliner_Lock0", 350)
    expect(product.locked, "unlock").toBe(false)
    await ix.tap("Btn_Outliner_Name1", 350)
    expect(a.selectedName, "pinching a row selects it").toBe(rows[1].id)
    await tap("outliner")

    // ---- panels ----
    const left = findSceneObjectByName("Window_Left")
    await tap("panels")
    expect(left.isEnabledInHierarchy, "Panels hides the windows").toBe(false)
    expect(bar.enabled, "edit bar stays").toBe(true)
    await tap("panels")
    expect(left.isEnabledInHierarchy, "Panels brings them back").toBe(true)

    // ---- guide off / on, drag the ghost ----
    await tap("guide")
    expect(a.ghost.enabled, "Guide off hides the ghost").toBe(false)
    await tap("guide")
    expect(a.ghost.enabled, "Guide on shows it").toBe(true)
    const g0 = a.ghost.getTransform().getWorldPosition()
    const ghostIt = findIt("GhostGuide")
    expect(!!ghostIt, "ghost is grabbable").toBe(true)
    await ix.dragBy(ghostIt!, new vec3(14, 8, 0), 700)
    await sleep(1200)
    const g1 = a.ghost.getTransform().getWorldPosition()
    log(`EDIT01 ghost moved ${g0.distance(g1).toFixed(1)} cm and stayed`)
    expect(g0.distance(g1), "ghost stays where it was dragged").toBeGreaterThan(6)
    await tap("undo")
    await sleep(600)

    // ---- clean take: off keeps the UI, on hides it ----
    await tap("clean")
    expect(ed.cleanTake, "Clean off").toBe(false)
    await ix.tap("Btn_Record", 300)
    expect(a.isRecording, "recording").toBe(true)
    await sleep(500)
    expect(left.isEnabledInHierarchy && bar.enabled, "UI kept in the take").toBe(true)
    await waitUntil(() => !a.isRecording, 20000)
    await tap("clean")
    expect(ed.cleanTake, "Clean on").toBe(true)
    await ix.tap("Btn_Record", 300)
    await sleep(500)
    expect(left.isEnabledInHierarchy || bar.enabled, "UI hidden in a clean take").toBe(false)
    await waitUntil(() => !a.isRecording, 20000)
    await sleep(400)
    expect(left.isEnabledInHierarchy && bar.enabled, "UI back after the take").toBe(true)
  }
}
