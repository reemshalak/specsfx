/**
 * DC06 — pinch each shot template tile (Presets panel) → backdrop, lights (key/fill/rim/rim
 * colour) and timeline clips match the template definition.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {TEMPLATES} from "../../Scripts/SpecsFX/SpecsFXData"
import {SpecsFXInteractor, app, ensureStudio, log, openTab} from "./SpecsFXLeafKit"

@component
export class DC06_TemplateScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    await openTab(ix, "Presets")
    await ix.tap("Chip_All", 500)
    const failures: string[] = []
    // order so every pinch changes something
    const order = ["neon", "clean", "golden", "dewy"]
    for (const id of order) {
      const t = TEMPLATES.filter((x) => x.id === id)[0]
      await ix.tap("Btn_Template_" + id, 600)
      const lv = a.lightValues
      const pids = a.timelineClips.map((c) => c.pid).join(",")
      const want = t.clips.map((c) => c[0]).join(",")
      log(`DC06 ${id}: backdrop=${a.currentBackdrop} key=${lv.key} fill=${lv.fill} rim=${lv.rim} rimColor=${lv.rimColor} clips=[${pids}]`)
      if (a.currentBackdrop !== t.backdrop) failures.push(`${id}: backdrop ${a.currentBackdrop} ≠ ${t.backdrop}`)
      if (lv.key !== t.key || lv.fill !== t.fill || lv.rim !== t.rim || lv.rimColor !== t.rimColor)
        failures.push(`${id}: lights ${lv.key}/${lv.fill}/${lv.rim}/${lv.rimColor} ≠ ${t.key}/${t.fill}/${t.rim}/${t.rimColor}`)
      if (pids !== want) failures.push(`${id}: clips [${pids}] ≠ [${want}]`)
      for (const c of t.clips) {
        const got = a.timelineClips.filter((x) => x.pid === c[0])[0]
        if (got && (Math.abs(got.start - c[1]) > 0.26 || Math.abs(got.len - c[2]) > 0.01)) failures.push(`${id}/${c[0]}: ${got.start}+${got.len} ≠ ${c[1]}+${c[2]}`)
      }
    }
    if (failures.length) throw new Error("DC06 failures: " + failures.join("; "))
  }
}
