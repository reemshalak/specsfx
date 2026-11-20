/**
 * VFX06 — showcase: select the Title text block and open the on-panel keyboard (Edit text), then
 * leave it open for a visual check. Asserts the keys exist.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, findIt, waitForIt} from "./SpecsFXLeafKit"

@component
export class VFX06_TypeModeShowcaseScenario extends Scenario {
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
    await ix.trigger(await waitForIt("FX_text_title"))
    await sleep(500)
    await ix.tap("Btn_TextType", 600)
    const missing = ["Key_Q", "Key_Space", "Key_Back", "Btn_QuickText_0", "Btn_QuickText_7"].filter((k) => !findIt(k))
    if (missing.length) throw new Error("VFX06 missing keys: " + missing.join(","))
  }
}
