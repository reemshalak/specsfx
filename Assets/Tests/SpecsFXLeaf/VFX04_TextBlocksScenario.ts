/**
 * VFX04 — 3D text blocks: pinch the Title, NEW and Sale tiles (Text category) → clips on the VFX
 * track and their Text3D blocks show while playing; pinch the NEW block's handle → selected;
 * drag it → it moves; colour swatch → tinted. Leaves the three blocks playing for a capture.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, log, obj, openTab, v3, waitForIt} from "./SpecsFXLeafKit"

const IDS = ["text_title", "text_new", "text_sale"]

@component
export class VFX04_TextBlocksScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(400)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    a.pause()
    for (const c of a.timelineClips.slice()) a.removeClip(c.id)
    a.seek(0)
    await openTab(ix, "Presets")
    await ix.tap("Chip_Text", 500)
    for (const id of IDS) await ix.tap("Tile_" + id, 400)
    const failures: string[] = []
    const clips = a.timelineClips.map((c) => c.pid + "@" + c.track)
    log("VFX04 clips " + clips.join(","))
    for (const id of IDS) if (!a.timelineClips.some((c) => c.pid === id && c.track === "VFX")) failures.push(`no VFX clip for ${id}`)

    a.seek(0)
    for (const c of a.timelineClips) a.moveClip(c.id, 0)
    a.seek(1.5)
    await sleep(500)
    for (const id of IDS) {
      const h = obj("FX_" + id)
      if (!h.isEnabledInHierarchy) failures.push(`${id} block not shown at 1.5 s`)
      log(`VFX04 ${id}: "${a.effectText(id)}" shown=${h.isEnabledInHierarchy}`)
      if (!a.effectText(id)) failures.push(`${id} has no text`)
    }

    const it = await waitForIt("FX_text_new")
    await ix.trigger(it)
    await sleep(500)
    if (a.selectedName !== "FX_text_new") failures.push(`pinch did not select FX_text_new (got ${a.selectedName})`)
    const h = obj("FX_text_new").getTransform()
    const p0 = h.getWorldPosition()
    await ix.dragBy(it, new vec3(0, 5, 0), 600)
    const moved = h.getWorldPosition().sub(p0)
    log(`VFX04 drag NEW → moved ${v3(moved)}`)
    if (moved.length < 1) failures.push(`drag did not move the NEW block (${v3(moved)})`)
    await ix.tap("Btn_FxColor_2", 500)
    if (a.effectTint("text_new") !== 2) failures.push(`swatch 2 did not tint NEW (tint=${a.effectTint("text_new")})`)
    h.setWorldPosition(p0)
    a.play()
    await sleep(800)
    if (failures.length) throw new Error("VFX04 failures: " + failures.join("; "))
  }
}
