/**
 * CAP02 — the captured object's ad: loads the GLB made from a capture (gen3d / Tripo3D URL), plays the
 * "Captured object" template (reveal, hero orbit, god rays, push-in, title) and records a clean take.
 * params: url (GLB), record ("1" = record the take with Btn_Record), dist (cm; > 0 = director view: the
 *   Preview eye follows the ad camera that close to the product), orbit (scale of the Orbit clip's turn),
 *   yaw (start angle), height (camera height / distance; low ~0.1 shows the chair's legs); url=chair: the chair
 *   capture in the Lounge photo room with the chair template
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXFrameGrab} from "./SpecsFXFrameGrab"
import {SpecsFXInteractor, app, clearClips, ensureStudio, log, openTab} from "./SpecsFXLeafKit"

function leafOverlay(on: boolean): void {
  for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
    const r = global.scene.getRootObject(i)
    if (r.name === "LeafDebugUICamera") r.enabled = on
  }
}

@component
export class CAP02_CapturedAdScenario extends Scenario {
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
        log("CAP02 grabbed " + fg.frames + " frames as " + tag)
      }
    }
  }

  private async runInner(config?: ScenarioConfig): Promise<void> {
    const url = String(config?.get("url") ?? "")
    const record = String(config?.get("record") ?? "1") === "1"
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    if (a.isRecording) await waitUntil(() => !a.isRecording, 20000)
    a.pause()
    leafOverlay(false)
    await openTab(ix, "Presets")
    await clearClips(ix)
    // url "local": the user's own model imported as Assets/Captured/Captured_Object.glb (Tripo3D)
    let ok = false
    if (url === "chair") {
      // the user's Tripo3D chair: import (drop), then the warm Lounge photo room + the chair ad template
      // straight on from CAP01 (chair already imported): keep it; otherwise import it now
      ok = a.flowStage === "imported" && a.state.vibe === "chair"
      if (!ok) {
        a.flowStage = ""
        ok = a.importCapturedChair()
        if (ok) await waitUntil(() => a.flowStage === "imported", 15000, () => "chair import did not land")
      }
      const rdist = Number(config?.get("dist") ?? "0")
      const roomHold = Number(config?.get("roomhold") ?? "0")
      if (ok && rdist > 0 && roomHold > 0) {
        // the room reveal: clean view, the ad camera on the chair, then the Lounge photo room comes in
        a.setCleanView(true)
        a.lights.setOrbVisuals(false)
        a.seek(0)
        a.studio.setDirector(a.mainCamera, rdist, Number(config?.get("orbit") ?? "0.2"), Number(config?.get("yaw") ?? "-28"), Number(config?.get("height") ?? "0.32"))
        await sleep(1200)
      }
      if (ok) await a.showRoomView(String(config?.get("roomurl") ?? ""))
      if (ok && rdist > 0 && roomHold > 0) {
        await sleep(roomHold * 1000)
        a.setCleanView(false)
      }
    } else ok = url === "laptop" ? a.loadCapturedLaptop() : url === "local" ? a.loadCapturedLocal() : await a.loadCapturedFromUrl(url)
    if (!ok) throw new Error("captured GLB not shown: " + url)
    await sleep(800)
    a.seek(0)
    log("CAP02 template captured: clips=" + a.timelineClips.map((c) => c.pid).join(","))
    const dist = Number(config?.get("dist") ?? "0")
    if (!record) {
      // framing check: leave the director view on at clip time `seek` (no take)
      if (dist > 0) {
        a.studio.setDirector(a.mainCamera, dist, Number(config?.get("orbit") ?? "0.2"), Number(config?.get("yaw") ?? "-28"), Number(config?.get("height") ?? "0.32"))
        a.seek(Number(config?.get("seek") ?? "0"))
        a.setCleanView(true)
        if (url === "chair") a.lights.setOrbVisuals(false)
      }
      return
    }
    // Preview only: the eye follows the ad camera (orbit / push-in) close to the product for the recorded take
    if (dist > 0) a.studio.setDirector(a.mainCamera, dist, Number(config?.get("orbit") ?? "0.2"), Number(config?.get("yaw") ?? "-28"), Number(config?.get("height") ?? "0.32"))
    if (url === "chair") a.lights.setOrbVisuals(false)
    await ix.tap("Btn_Record", 300)
    await waitUntil(() => !a.isCountingDown, 6000)
    await waitUntil(() => !a.isRecording, 30000, () => "take did not finish")
    log("CAP02 take recorded: " + a.shots[a.shots.length - 1].name)
    if (url === "chair") a.lights.setOrbVisuals(true)
    if (dist > 0) {
      await sleep(1500)
      a.studio.setDirector(null)
    }
    leafOverlay(false)
  }
}
