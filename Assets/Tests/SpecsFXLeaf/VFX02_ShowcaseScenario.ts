/**
 * VFX02 — showcase one preset for a visual check: clears the timeline, adds the preset given
 * by the `pid` parameter at 0 s, and leaves it playing. Asserts its library VFX turns on.
 * Used to capture each Asset Library effect in the preview.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {PRESET_BY_ID, presetLibs} from "../../Scripts/SpecsFX/SpecsFXData"
import {SpecsFXInteractor, app, ensureStudio, log, objUnder} from "./SpecsFXLeafKit"

@component
export class VFX02_ShowcaseScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    const pid = config?.get("pid") ?? "rain"
    if (!PRESET_BY_ID[pid]) throw new Error("unknown preset " + pid)
    await sleep(300)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    a.pause()
    for (const c of a.timelineClips.slice()) a.removeClip(c.id)
    a.addPreset(pid, 0)
    a.seek(0.3)
    a.play()
    await sleep(1200)
    const off = presetLibs(pid).filter((l) => {
      const o = objUnder("LibraryVFX", "FX_" + l)
      return !o || !o.enabled
    })
    log(`VFX02 ${pid}: libs=[${presetLibs(pid).join(",")}] off=[${off.join(",")}]`)
    if (off.length) throw new Error(`VFX02 ${pid}: library effect(s) not on: ${off.join(",")}`)
  }
}
