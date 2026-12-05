/**
 * TUT01 — "tutorial then output" recording: builds an ad template BY HAND in the studio UI, then records the clean
 * take. Record the Preview panel for the whole run:
 *   1. Product tab → pick the template's product
 *   2. Lights tab → drag the key and rim light orbs around the product (lights move live)
 *   3. Presets tab → drag each of the template's elements (look, ad camera, ritual / VFX, title) from its tile onto
 *      its timeline lane; the playhead scrubs so each element shows up as it lands
 *   4. Timeline → drag one clip a little (move) to show editing, play a few seconds with the editor visible
 *   5. Apply the exact template (same clips, so the output is the finished ad) and press Record take → clean 12 s take
 * params: template (limeburst | noirgold | blushbloom | sunsetpop | rubyfrost), record ("1" = finish with the clean take),
 *   fov / aspect / wide / pan / pitch: wide framing for the recording (see SpecsFXWideView; 0 = native), grab, fps, tail
 * Logs "TUT01 step <name> t=<s>" (seconds since the grab started) so each step's frame can be checked.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {SpecsFXFrameGrab} from "./SpecsFXFrameGrab"
import {SpecsFXWideView, hideLeafBannerWhile} from "./SpecsFXWideView"
import {getInteractables} from "Leaf.lspkg/Interactors/InteractableUtils"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {PRESETS, TEMPLATES} from "../../Scripts/SpecsFX/SpecsFXData"
import {SpecsFXInteractor, app, clearClips, ensureStudio, findIt, log, obj, openTab} from "./SpecsFXLeafKit"

/** hide the LEAF debug overlay (its own camera) for the recording; hand cursors stay visible to show the drags */
function leafOverlay(on: boolean): void {
  for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
    const r = global.scene.getRootObject(i)
    if (r.name === "LeafDebugUICamera") r.enabled = on
  }
}

function clipBodyOf(pid: string): Interactable | undefined {
  return getInteractables().filter((i) => {
    const so = i.getSceneObject()
    const p = so.getParent()
    return so.name === "ClipBody" && p && p.name.indexOf("Clip_") === 0 && p.name.indexOf(pid) > 0 && so.isEnabledInHierarchy
  })[0]
}

@component
export class TUT01_BuildAdScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    // grab=<tag>: record the main camera's frames into the log (see SpecsFXFrameGrab)
    const tag = String(config?.get("grab") ?? "")
    const fg = tag ? new SpecsFXFrameGrab() : null
    // the take starts once the studio already holds this look's product (no stray default product on screen)
    this.startGrab = () => {
      // the whole studio in frame (shelf, Presets, Camera panel, timeline, Record take)
      this.wide.on(Number(config?.get("fov") ?? "0"), Number(config?.get("aspect") ?? "0"), Number(config?.get("wide") ?? "0"), Number(config?.get("pan") ?? "0"), Number(config?.get("pitch") ?? "0"))
      this.t0 = getTime()
      if (fg) fg.start(tag, Number(config?.get("fps") ?? "30"))
    }
    let unhide: (() => void) | null = null
    try {
      if (fg) unhide = hideLeafBannerWhile()
      await this.runInner(config)
      if (fg) await sleep(Number(config?.get("tail") ?? "0.5") * 1000)
    } finally {
      if (fg) {
        fg.stop()
        log("TUT01 grabbed " + fg.frames + " frames as " + tag)
      }
      this.wide.restore()
      if (unhide) unhide()
    }
  }

  private wide = new SpecsFXWideView()
  private t0 = 0

  private step(name: string): void {
    log("TUT01 step " + name + " t=" + (getTime() - this.t0).toFixed(2))
  }

  private startGrab: () => void = () => {}

  private async runInner(config?: ScenarioConfig): Promise<void> {
    const tplId = String(config?.get("template") ?? "limeburst")
    const record = String(config?.get("record") ?? "1") === "1"
    const tpl = TEMPLATES.filter((t) => t.id === tplId)[0]
    if (!tpl) throw new Error("unknown template " + tplId)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    if (tpl.product) a.setProduct(tpl.product as any)
    await sleep(300)
    this.startGrab()
    if (a.isRecording) await waitUntil(() => !a.isRecording, 20000)
    a.pause()
    a.setCleanView(false)
    leafOverlay(false)
    await openTab(ix, "Presets")
    await clearClips(ix)
    a.seek(0)

    // 1. product
    this.step("product")
    await openTab(ix, "Product")
    await sleep(500)
    if (tpl.product) {
      const btn = findIt("Btn_ProductPick_" + tpl.product)
      if (btn) await ix.tap("Btn_ProductPick_" + tpl.product, 900)
      else a.setProduct(tpl.product as any)
    }
    await sleep(700)

    // 2. drag the template's elements onto their lanes — the look first, so its own hero product shows for the
    //    whole build (no stand-in product), then 3. the lights, then the rest
    await openTab(ix, "Presets")
    this.step("presets")
    const all = findIt("Chip_All")
    if (all) await ix.tap("Chip_All", 400)
    const ordered = tpl.clips.filter((c) => c[0].indexOf("look_") === 0).concat(tpl.clips.filter((c) => c[0].indexOf("look_") !== 0))
    let lit = false
    for (const [pid, start] of ordered) {
      const def = PRESETS.filter((p) => p.id === pid)[0]
      const tile = findIt("Tile_" + pid)
      if (!def || !tile) {
        log("TUT01 no tile for " + pid + " (added by the template at the end)")
        continue
      }
      const lane = obj("Lane_" + def.track).getTransform().getWorldPosition()
      this.step("drag_" + pid)
      await ix.dragBy(tile, lane.sub(tile.getTransform().getWorldPosition()), 1000)
      await sleep(250)
      a.seek(Math.min(11, Math.max(start, 0) + 2.5)) // scrub so the new element shows
      await sleep(650)
      if (!lit) {
        lit = true
        await this.lights(ix)
        await openTab(ix, "Presets")
        if (findIt("Chip_All")) await ix.tap("Chip_All", 400)
      }
    }
    if (!lit) await this.lights(ix)

    // 4. edit: nudge the look clip a little, then play a few seconds with the editor visible
    const look = tpl.clips.map((c) => c[0]).filter((p) => p.indexOf("look_") === 0)[0]
    this.step("edit")
    const body = look ? clipBodyOf(look) : undefined
    if (body) {
      await ix.dragBy(body, new vec3(3, 0, 0), 700)
      await sleep(300)
      await ix.dragBy(body, new vec3(-3, 0, 0), 700)
    }
    a.seek(0)
    this.step("play")
    a.play()
    await sleep(4500)
    a.pause()

    // 5. the finished ad: exact template, clean take
    a.applyTemplate(tplId)
    await sleep(800)
    leafOverlay(false)
    this.step("built")
    log("TUT01 built " + tplId + ": clips=" + a.timelineClips.map((c) => c.pid).join(","))
    if (!record) return
    this.step("record")
    await ix.tap("Btn_Record", 300)
    await waitUntil(() => !a.isCountingDown, 6000)
    this.step("take")
    await waitUntil(() => !a.isRecording, 45000, () => "take did not finish")
    log("TUT01 take recorded: " + a.shots[a.shots.length - 1].name)
    leafOverlay(false) // the take's clean view restores it; keep it off until the recording is stopped
  }

  /** drag the key light around, lift the rim (lights move live) */
  private async lights(ix: SpecsFXInteractor): Promise<void> {
    await openTab(ix, "Lights")
    this.step("lights")
    await sleep(400)
    for (const [name, d] of [
      ["Light_Key", new vec3(-10, 8, 0)],
      ["Light_Rim", new vec3(4, 10, 0)]
    ] as [string, vec3][]) {
      const it = findIt(name)
      if (it) await ix.dragBy(it, d, 1100)
      await sleep(300)
    }
  }
}
