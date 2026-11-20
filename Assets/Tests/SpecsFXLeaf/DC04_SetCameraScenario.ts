/**
 * DC04 — Set tab: pinch each backdrop (green screen, studio white, iridescent, sunset) → backdrop
 * id and the sweep's material change. Camera window: pinch each ratio → cameraRatio, frame size
 * and the CameraFrame edge bars follow the ratio.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, log, obj, objUnder, openTab} from "./SpecsFXLeafKit"

const BACKDROPS = ["green", "studio", "irid", "sunset"]
const RATIOS: [string, string, number][] = [
  ["Btn_Ratio_9x16", "9:16", 9 / 16],
  ["Btn_Ratio_1x1", "1:1", 1],
  ["Btn_Ratio_16x9", "16:9", 16 / 9]
]

@component
export class DC04_SetCameraScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    await openTab(ix, "Set")
    const failures: string[] = []
    const sweep = objUnder("Backdrop", "Sweep")
    const rmv = sweep ? (sweep.getComponent("Component.RenderMeshVisual") as RenderMeshVisual) : null
    const mats: string[] = []
    for (const id of BACKDROPS) {
      await ix.tap("Btn_Backdrop_" + id, 500)
      const m = rmv && rmv.mainMaterial ? rmv.mainMaterial.uniqueIdentifier : "?"
      mats.push(m)
      log(`DC04 backdrop ${id} → currentBackdrop=${a.currentBackdrop} material=${m}`)
      if (a.currentBackdrop !== id) failures.push(`Btn_Backdrop_${id}: currentBackdrop=${a.currentBackdrop}`)
    }
    const distinct = mats.filter((m, i) => mats.indexOf(m) === i).length
    if (distinct !== BACKDROPS.length) failures.push(`backdrop sweep material did not change per backdrop (${distinct} distinct of ${BACKDROPS.length})`)

    const edge0 = objUnder("CameraFrame", "FrameEdge0")
    const edge2 = objUnder("CameraFrame", "FrameEdge2")
    for (const [btn, ratio, aspect] of RATIOS) {
      await ix.tap(btn, 500)
      const fs = a.frameSizeCm
      const w = edge0 ? edge0.getTransform().getLocalScale().x : -1
      const h = edge2 ? edge2.getTransform().getLocalScale().y : -1
      log(`DC04 ${btn}: ratio=${a.cameraRatio} frame=${fs.x.toFixed(1)}x${fs.y.toFixed(1)} edges w=${w.toFixed(1)} h=${h.toFixed(1)}`)
      if (a.cameraRatio !== ratio) failures.push(`${btn}: cameraRatio=${a.cameraRatio}`)
      if (Math.abs(fs.x / fs.y - aspect) > 0.08) failures.push(`${btn}: frame aspect ${(fs.x / fs.y).toFixed(2)} ≠ ${aspect.toFixed(2)}`)
      if (edge0 && edge2 && Math.abs(w / h - aspect) > 0.15) failures.push(`${btn}: CameraFrame bars aspect ${(w / h).toFixed(2)} ≠ ${aspect.toFixed(2)}`)
    }
    expect(failures.length, failures.join("; ")).toBe(0)
    if (failures.length) throw new Error("DC04 failures: " + failures.join("; "))
  }
}
