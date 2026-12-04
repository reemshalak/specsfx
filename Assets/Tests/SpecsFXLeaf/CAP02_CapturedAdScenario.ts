/**
 * CAP02 — the captured object's ad: loads the GLB made from a capture (gen3d / Tripo3D URL), plays the
 * "Captured object" template (reveal, hero orbit, god rays, push-in, title) and records a clean take.
 * params: url (GLB), record ("1" = record the take with Btn_Record), dist (cm; > 0 = director view: the
 *   Preview eye follows the ad camera that close to the product), orbit (scale of the Orbit clip's turn)
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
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
    const ok = url === "laptop" ? a.loadCapturedLaptop() : url === "local" ? a.loadCapturedLocal() : await a.loadCapturedFromUrl(url)
    if (!ok) throw new Error("captured GLB not shown: " + url)
    await sleep(800)
    a.seek(0)
    log("CAP02 template captured: clips=" + a.timelineClips.map((c) => c.pid).join(","))
    if (!record) return
    // Preview only: the eye follows the ad camera (orbit / push-in) close to the product for the recorded take
    const dist = Number(config?.get("dist") ?? "0")
    if (dist > 0) a.studio.setDirector(a.mainCamera, dist, Number(config?.get("orbit") ?? "0.2"), -28)
    await ix.tap("Btn_Record", 300)
    await waitUntil(() => !a.isCountingDown, 6000)
    await waitUntil(() => !a.isRecording, 30000, () => "take did not finish")
    log("CAP02 take recorded: " + a.shots[a.shots.length - 1].name)
    if (dist > 0) {
      await sleep(1500)
      a.studio.setDirector(null)
    }
    leafOverlay(false)
  }
}
