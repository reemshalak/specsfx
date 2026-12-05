/**
 * CAP01 — "Capture a real object": opens the Product tab and taps Capture. The camera still comes from the
 * Preview's simulated room (Interactive input), is centre-cropped and uploaded for 3D (Tripo3D / gen3d).
 * params: wait (seconds to keep the confirmation on screen, for the recording); flow=1 (default) runs
 *   Generating 3D model… → Model ready → taps Import (chair drops in); room=1 then shows the Lounge photo room
 * Checks: a still was taken and uploaded; logs the public URL (the hand-off for the GLB).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXFrameGrab} from "./SpecsFXFrameGrab"
import {SpecsFXInteractor, app, ensureStudio, log, openTab} from "./SpecsFXLeafKit"
import {SpecsFXCropPicture} from "../../Crop/Scripts/CropPictureBehavior"

function setEditorDelay(s: number): void {
  SpecsFXCropPicture.editorDelay = s
}

function leafOverlay(on: boolean): void {
  for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
    const r = global.scene.getRootObject(i)
    if (r.name === "LeafDebugUICamera") r.enabled = on
  }
}

/** put a UI window in front of the viewer at (right, up) cm offsets, ~60 cm away, facing them */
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
export class CAP01_CaptureObjectScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    // grab=<tag>: record the main camera's frames into the log (see SpecsFXFrameGrab)
    const tag = String(config?.get("grab") ?? "")
    const fg = tag ? new SpecsFXFrameGrab() : null
    if (fg) fg.start(tag, Number(config?.get("fps") ?? "30"))
    try {
      await this.runInner(config)
      if (fg) await sleep(Number(config?.get("tail") ?? "0.5") * 1000)
    } finally {
      if (fg) {
        fg.stop()
        log("CAP01 grabbed " + fg.frames + " frames as " + tag)
      }
    }
  }

  private async runInner(config?: ScenarioConfig): Promise<void> {
    const hold = Number(config?.get("wait") ?? "3")
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    a.pause()
    a.setCleanView(false)
    leafOverlay(false)
    // bring the studio windows to where the viewer is now looking (the room object stays in the middle)
    if (String(config?.get("place") ?? "1") === "1") {
      const cam = a.mainCamera.getTransform()
      placeAt(a.panel.getSceneObject(), cam, -62, 2, 120)
    }
    await openTab(ix, "Product")
    await sleep(900)
    a.captureBoxW = Number(config?.get("box") ?? "20")
    const bh = Number(config?.get("boxh") ?? "0")
    a.captureBoxH = bh > 0 ? bh : Math.round(a.captureBoxW * 0.8)
    SpecsFXCropPicture.editorOffsetY = Number(config?.get("boxy") ?? "0")
    a.lastCapture = null
    // Preview: how long the frame takes to draw out before the clip (0.6 s = instant)
    setEditorDelay(Number(config?.get("draw") ?? "0.6"))
    await ix.tap("Btn_CaptureObject", 900)
    await waitUntil(() => a.lastCapture !== null, 30000, () => "capture did not finish")
    const r = a.lastCapture!
    log("CAP01 capture ok=" + r.ok + " still=" + (r.still ? r.still.getWidth() + "x" + r.still.getHeight() : "none") + " url=" + r.url + " reason=" + r.reason)
    if (String(config?.get("gen") ?? "0") === "1") {
      a.lastGen3D = null
      await waitUntil(() => a.lastGen3D !== null, 300000, () => "3D generation did not finish")
      log("CAP01 gen3d provider=" + a.lastGen3D!.provider + " url=" + a.lastGen3D!.url + " reasons=" + a.lastGen3D!.reasons.join("; "))
    }
    if (String(config?.get("flow") ?? "1") === "1" && !(String(config?.get("gen") ?? "0") === "1")) {
      // after Capture: Generating 3D model… → Model ready (+ Generated models) → Import → the chair drops in
      await waitUntil(() => a.flowStage === "ready", 30000, () => "model ready card did not show (stage " + a.flowStage + ")")
      log("CAP01 model ready, library=" + a.libraryItems().length)
      await sleep(Number(config?.get("readyhold") ?? "2.5") * 1000)
      await ix.tap("ImportButton", 900)
      await waitUntil(() => a.flowStage === "imported", 15000, () => "import did not land")
      log("CAP01 imported, template=" + a.state.vibe + " product=" + a.state.product)
      if (String(config?.get("room") ?? "0") === "1") {
        await sleep(Number(config?.get("roomwait") ?? "2") * 1000)
        await a.showRoomView(String(config?.get("roomurl") ?? ""))
        log("CAP01 room view on, backdrop=" + a.state.backdrop)
      }
    }
    if (hold > 0) await sleep(hold * 1000)
    if (!r.ok && a.flowStage !== "imported") throw new Error("capture failed: " + r.reason)
  }
}
