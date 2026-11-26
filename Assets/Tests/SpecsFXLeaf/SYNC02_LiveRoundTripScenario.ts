/**
 * SYNC02 — real round trip with the live Supabase row (needs keys; the web page open on the same
 * code). Lens → web: the Lens moves the product +15 cm and switches the backdrop to green, which it
 * pushes. Web → Lens: waits (param wait, s) for a web change that sets x = -33.3, turn 30° and adds
 * a Snow clip, then checks the Lens eased to it.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, log, obj} from "./SpecsFXLeafKit"

@component
export class SYNC02_LiveRoundTripScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    const wait = Number(config?.get("wait") ?? "30") * 1000
    const a = app()
    await ensureStudio(new SpecsFXInteractor())
    if (!a.sync.enabled) throw new Error("SYNC02 needs Supabase keys in ConfigLocal.ts")
    await waitUntil(() => a.sync.status === "connected", 8000, () => "Lens never connected (" + a.sync.status + ")")
    // Lens → web
    const pt = obj("SpecsFX_Product").getTransform()
    pt.setLocalPosition(pt.getLocalPosition().add(new vec3(15, 0, 0)))
    a.setBackdrop("green")
    log(`SYNC02 lens change: x=${a.sceneRow().x} backdrop=green (pushing)`)
    await sleep(2500)
    // web → Lens
    const t0 = getTime()
    await waitUntil(() => Math.abs(a.sceneRow().x - -33.3) < 0.5, wait, () => `no web change arrived in ${wait / 1000}s (x=${a.sceneRow().x})`)
    await sleep(1200)
    const r = a.sceneRow()
    log(`SYNC02 web change applied after ${(getTime() - t0).toFixed(1)}s: x=${r.x} turn=${r.rot_y} backdrop=${r.backdrop} clips=${r.clips.map((c) => c.preset).join(",")}`)
    const f: string[] = []
    if (Math.abs(r.rot_y - 30) > 2) f.push("turn " + r.rot_y)
    if (!r.clips.some((c) => c.preset === "snow")) f.push("Snow clip missing")
    if (r.backdrop !== "studio") f.push("backdrop " + r.backdrop)
    if (f.length) throw new Error("SYNC02 failures: " + f.join("; "))
  }
}
