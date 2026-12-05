/**
 * CAP03 — the captured-chair tutorial, whole flow on the full Preview frame (record with grab=<tag>):
 *   1. Frame it: the Crop box drawn round the real chair (Preview feed: a photo of the chair)
 *   2. Generating 3D model…   3. Model ready → Import   4. the chair lands in the studio
 *   then the eye steps back (`wide` cm) so the whole studio shows (shelf, timeline, Record):
 *   5. Set tab → the Lounge room photo as the background
 *   6. Presets → drag reveal, orbit, push-in (dolly) and the title onto the timeline, scrub, play a little
 *   7. Record take → the 3-2-1 countdown (the finished ad itself is cut in from CAP02's take)
 * Logs "CAP03 step <name> t=<s>" (seconds since the grab started) for the edit's captions.
 * params: boxy / box / boxh (Crop box in the Preview), fov / aspect (wider lens for the studio steps; 0 = as is),
 *   wide (cm the eye steps back), pan (cm it shifts right), grab, fps, tail
 * The full-studio take: fov 80, aspect 1, wide 30, pan -4 (every window, the timeline and Record in frame).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {PRESETS, TEMPLATES} from "../../Scripts/SpecsFX/SpecsFXData"
import {SpecsFXFrameGrab} from "./SpecsFXFrameGrab"
import {SpecsFXInteractor, app, clearClips, ensureStudio, findIt, log, obj, openTab} from "./SpecsFXLeafKit"
import {SpecsFXCropPicture} from "../../Crop/Scripts/CropPictureBehavior"

function leafOverlay(on: boolean): void {
  for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
    const r = global.scene.getRootObject(i)
    if (r.name === "LeafDebugUICamera") r.enabled = on
  }
}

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
  private tracking: Component[] = []
  private camSaved: {pos: vec3; rot: quat} | null = null
  private fovSaved = -1
  private fovWant = -1
  private fovWide = -1
  private aspSaved = -1
  private aspWant = -1
  private aspWide = -1

  private step(name: string): void {
    log("CAP03 step " + name + " t=" + (getTime() - this.t0).toFixed(2))
  }

  async run(config?: ScenarioConfig): Promise<void> {
    const tag = String(config?.get("grab") ?? "")
    const fg = tag ? new SpecsFXFrameGrab() : null
    // the LEAF banner (its own camera) comes back now and then: keep it hidden for the whole recording
    const hide = this.createEvent("UpdateEvent")
    const cam = app().mainCamera.getComponent("Component.Camera") as Camera
    this.fovSaved = cam.fov
    // a wider lens so the whole studio (shelf, Presets, timeline, Record) is in frame; re-applied every frame
    const fovDeg = Number(config?.get("fov") ?? "0")
    this.fovWide = fovDeg > 0 ? (fovDeg * Math.PI) / 180 : -1
    this.aspSaved = cam.aspect
    this.aspWide = Number(config?.get("aspect") ?? "0")
    log("CAP03 fov was " + ((this.fovSaved * 180) / Math.PI).toFixed(1) + " deg, aspect " + cam.aspect.toFixed(3) +
      ", studio steps at fov " + (fovDeg > 0 ? fovDeg : "same") + " aspect " + (this.aspWide > 0 ? this.aspWide : "same"))
    hide.bind(() => {
      leafOverlay(false)
      const rb = app().realBar
      if (this.camSaved && rb && rb.root.enabled) rb.setVisible(false)
      if (this.fovWant > 0 && Math.abs(cam.fov - this.fovWant) > 1e-4) cam.fov = this.fovWant
      if (this.aspWant > 0 && Math.abs(cam.aspect - this.aspWant) > 1e-4) cam.aspect = this.aspWant
    })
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
      hide.enabled = false
      if (this.fovWant > 0) cam.fov = this.fovSaved
      if (this.aspWant > 0) cam.aspect = this.aspSaved
      this.fovWant = -1
      this.aspWant = -1
      this.stepIn()
    }
  }

  /** Preview only: the eye steps straight back `cm` so the whole studio fits the frame (device tracking off). */
  private stepBack(cm: number, pan = 0): void {
    const cam = app().mainCamera
    if (!cam || cm <= 0) return
    for (const c of cam.getComponents("Component.DeviceTracking"))
      if (c.enabled) {
        c.enabled = false
        this.tracking.push(c)
      }
    // the compact real-world bar floats a hand's length in front of the original eye: once the eye steps
    // back it would fill the frame, so it stays hidden for the wide studio steps
    const a = app()
    if (a.realBar) a.realBar.setVisible(false)
    const t = cam.getTransform()
    this.camSaved = {pos: t.getWorldPosition(), rot: t.getWorldRotation()}
    t.setWorldPosition(t.getWorldPosition().add(t.forward.uniformScale(cm)).add(vec3.up().uniformScale(cm * 0.08)).add(t.right.uniformScale(pan)))
  }

  private stepIn(): void {
    const cam = app().mainCamera
    if (cam && this.camSaved) cam.getTransform().setWorldPosition(this.camSaved.pos)
    this.camSaved = null
    for (const c of this.tracking) c.enabled = true
    this.tracking = []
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
    this.step("imported")
    await sleep(2200)

    // 4. the whole studio: step back, start from a plain studio and an empty timeline
    this.stepBack(Number(config?.get("wide") ?? "0"), Number(config?.get("pan") ?? "0"))
    // the studio steps use the wider lens (the capture steps keep the native one, so their cards stay readable)
    this.fovWant = this.fovWide
    this.aspWant = this.aspWide > 0 ? this.aspWide : -1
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
