/**
 * CAP01 — "Capture a real object": opens the Product tab and taps Capture. The camera still comes from the
 * Preview's simulated room (Interactive input), is centre-cropped and uploaded for 3D (Tripo3D / gen3d).
 * params: wait (seconds to keep the confirmation on screen, for the recording)
 * Checks: a still was taken and uploaded; logs the public URL (the hand-off for the GLB).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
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
    if (hold > 0) await sleep(hold * 1000)
    if (!r.ok) throw new Error("capture failed: " + r.reason)
  }
}
