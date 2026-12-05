/**
 * CAP03 — the captured-chair tutorial, whole flow (record with grab=<tag>), 16:9 like the other tutorials:
 *   1. Frame it: the Crop box drawn round the real chair (Preview feed: a photo of the chair)
 *   2. Generating 3D model…   3. Model ready → Import   (native lens; the edit crops tight round the box / cards)
 *   4. the chair lands in the studio: from the import on, SpecsFXWideView's 16:9 lens (fov 42, eye 30 cm back, pan -4,
 *      pitch 11° down) fills the frame with the tab rail, shelf/Presets, Camera panel, the timeline (header, playhead,
 *      clip lanes) and Record; the Edit bar sits just above the frame and the room photo fills the frame
 *   5. Set tab → the Lounge room photo as the background
 *   6. Presets → drag reveal, orbit, push-in (dolly) and the title onto the timeline, scrub, play a little
 *   7. Record take → the 3-2-1 countdown (the finished ad itself is cut in from CAP02's take)
 * Logs "CAP03 step <name> t=<s>" (seconds since the grab started) for the edit's captions.
 * params: boxy / box / boxh (Crop box in the Preview), fov / aspect / wide / pan / pitch (studio framing), grab, fps, tail
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {PRESETS, TEMPLATES} from "../../Scripts/SpecsFX/SpecsFXData"
import {SpecsFXFrameGrab} from "./SpecsFXFrameGrab"
import {SpecsFXInteractor, app, clearClips, ensureStudio, findIt, log, obj, openTab} from "./SpecsFXLeafKit"
import {SpecsFXCropPicture} from "../../Crop/Scripts/CropPictureBehavior"
import {SpecsFXWideView, hideLeafBannerWhile} from "./SpecsFXWideView"

/** put a UI window in front of the viewer at (right, up) cm offsets, `dist` cm away, facing them */
function placeAt(o: SceneObject, cam: Transform, right: number, up: number, dist: number): void {
  const eye = cam.getWorldPosition()
  const fwd = cam.forward.uniformScale(-1)
  const flat = new vec3(fwd.x, 0, fwd.z).normalize()
  const r = flat.cross(vec3.up()).normalize()
  const pos = eye.add(flat.uniformScale(dist)).add(r.uniformScale(right)).add(vec3.up().uniformScale(up))
  o.getTransform().setWorldPosition(pos)
  o.getTransform().setWorldRotation(quat.lookAt(eye.sub(pos).normalize(), vec3.up()))
}

@component
export class CAP03_ChairTutorialScenario extends Scenario {
  private t0 = 0
  private wide = new SpecsFXWideView()

  private step(name: string): void {
    log("CAP03 step " + name + " t=" + (getTime() - this.t0).toFixed(2))
  }

  async run(config?: ScenarioConfig): Promise<void> {
    const tag = String(config?.get("grab") ?? "")
    const fg = tag ? new SpecsFXFrameGrab() : null
    const unhide = hideLeafBannerWhile()
    try {
      this.t0 = getTime()
      if (fg) fg.start(tag, Number(config?.get("fps") ?? "30"))
      await this.runInner(config)
      if (fg) await sleep(Number(config?.get("tail") ?? "0.5") * 1000)
    } finally {
      if (fg) {
        fg.stop()
        log("CAP03 grabbed " + fg.frames + " frames as " + tag)
      }
      unhide()
      this.wide.restore()
    }
  }

  private async runInner(config?: ScenarioConfig): Promise<void> {
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    if (a.isRecording) await waitUntil(() => !a.isRecording, 20000)
    a.pause()
    a.setCleanView(false)
    await openTab(ix, "Presets")
    await clearClips(ix)
    const cam = a.mainCamera.getTransform()
    placeAt(a.panel.getSceneObject(), cam, -62, 2, 120)
    await openTab(ix, "Product")
    await sleep(700)

    // 1. frame it
    a.captureBoxW = Number(config?.get("box") ?? "68")
    a.captureBoxH = Number(config?.get("boxh") ?? "60")
    SpecsFXCropPicture.editorOffsetY = Number(config?.get("boxy") ?? "-16")
    SpecsFXCropPicture.editorDelay = 3.5
    a.lastCapture = null
    a.flowStage = ""
    this.step("frame")
    await ix.tap("Btn_CaptureObject", 900)
    await waitUntil(() => a.lastCapture !== null, 30000, () => "capture did not finish")
    this.step("capture")
    // 2. Generating 3D model…  3. Model ready → Import
    await waitUntil(() => a.flowStage === "generating" || a.flowStage === "ready", 10000, () => "no generating stage")
    this.step("generate")
    await waitUntil(() => a.flowStage === "ready", 30000, () => "model ready card did not show")
    this.step("ready")
    await sleep(2500)
    await ix.tap("ImportButton", 900)
    await waitUntil(() => a.flowStage === "imported", 15000, () => "import did not land")
    // 4. the whole studio in a 16:9 lens from here on (the capture steps keep the native lens; the edit crops them)
    const num = (k: string, d: string) => Number(config?.get(k) ?? d)
    this.wide.on(num("fov", "54.7"), num("aspect", "1.778"), num("wide", "30"), num("pan", "-6"), num("pitch", "10"))
    this.step("imported")
    await sleep(2200)
    // start from a plain studio and an empty timeline
    a.setBackdrop("studio")
    await openTab(ix, "Presets")
    await clearClips(ix)
    a.seek(0)
    this.step("studio")
    await sleep(2500)

    // 5. background: the room photo
    await openTab(ix, "Set")
    await sleep(900)
    this.step("room")
    if (findIt("Btn_Backdrop_lounge")) await ix.tap("Btn_Backdrop_lounge", 900)
    // the room view: studio mode (not real world) + the Lounge photo behind the chair
    await a.showRoomView("")
    await sleep(2500)

    // 6. timeline: drag the chair ad's moves and title onto their lanes
    await openTab(ix, "Presets")
    if (findIt("Chip_All")) await ix.tap("Chip_All", 400)
    this.step("timeline")
    const tpl = TEMPLATES.filter((t) => t.id === "chair")[0]
    for (const [pid, start] of tpl.clips) {
      const def = PRESETS.filter((p) => p.id === pid)[0]
      const tile = findIt("Tile_" + pid)
      if (!def || !tile) {
        log("CAP03 no tile for " + pid)
        continue
      }
      const lane = obj("Lane_" + def.track).getTransform().getWorldPosition()
      await ix.dragBy(tile, lane.sub(tile.getTransform().getWorldPosition()), 1000)
      await sleep(250)
      a.seek(Math.min(11, Math.max(start, 0) + 1.5))
      await sleep(700)
    }
    a.seek(0)
    a.play()
    await sleep(3500)
    a.pause()

    // 7. the exact chair ad (same clips, room and lights), then Record take → countdown
    a.applyTemplate("chair")
    await sleep(900)
    this.step("record")
    await ix.tap("Btn_Record", 300)
    await waitUntil(() => !a.isCountingDown, 6000)
    this.step("take")
    await sleep(1500)
    await waitUntil(() => !a.isRecording, 30000, () => "take did not finish")
    log("CAP03 done: clips=" + a.timelineClips.map((c) => c.pid).join(","))
  }
}
