/**
 * SYNC01 — web live sync, Lens side, without keys:
 *  - no Supabase keys → sync is off quietly (status "not connected"), a 4-letter session code exists
 *    and is shown in the Shots panel;
 *  - sceneRow() describes the scene (product, pose, backdrop, lights, clips);
 *  - a web-written row (simulated, no network) eases the product to the new x / yaw / scale and
 *    switches the backdrop and key light.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, log, obj, openTab, textsUnder} from "./SpecsFXLeafKit"

@component
export class SYNC01_LiveSyncScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(300)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    const f: string[] = []
    const code = a.sync.code
    if (!/^[A-Z2-9]{4}$/.test(code)) f.push(`bad session code "${code}"`)
    if (a.sync.enabled) log("SYNC01 note: Supabase keys present — live network sync is on")
    else if (a.sync.status.indexOf("not connected") < 0) f.push(`no-key status "${a.sync.status}"`)
    await openTab(ix, "Shots")
    await sleep(300)
    const shots = textsUnder("Window_Left")
    if (shots.indexOf(code) < 0) f.push("session code not shown in the Shots panel")
    const row0 = a.sceneRow()
    log(`SYNC01 code=${code} status="${a.sync.status}" row: ${JSON.stringify(row0).substring(0, 160)}…`)
    if (row0.product !== a.product || row0.backdrop === undefined || !Array.isArray(row0.clips)) f.push("sceneRow incomplete")
    // web → Lens
    const pt = obj("SpecsFX_Product").getTransform()
    const x0 = pt.getLocalPosition().x
    const target = {x: row0.x + 25, y: row0.y, z: row0.z, rot_y: 40, scale: 1.4, backdrop: row0.backdrop === "sunset" ? "irid" : "sunset", key_light: 33}
    a.sync.simulateRemote(target as any)
    await sleep(150)
    const midX = pt.getLocalPosition().x - x0
    await sleep(1500)
    const r1 = a.sceneRow()
    log(`SYNC01 eased: x +${(r1.x - row0.x).toFixed(1)} (mid +${midX.toFixed(1)}), yaw ${r1.rot_y}°, scale ${r1.scale}, backdrop ${r1.backdrop}, key ${r1.key_light}`)
    if (Math.abs(r1.x - target.x) > 0.5) f.push(`x not eased to target (${r1.x} vs ${target.x})`)
    if (!(midX > 0.5 && midX < 24.5)) f.push(`no smooth easing (jumped to +${midX.toFixed(1)} at 0.15 s)`)
    if (Math.abs(r1.rot_y - 40) > 2) f.push(`yaw ${r1.rot_y}, expected 40`)
    if (Math.abs(r1.scale - 1.4) > 0.03) f.push(`scale ${r1.scale}, expected 1.4`)
    if (r1.backdrop !== target.backdrop) f.push(`backdrop ${r1.backdrop}, expected ${target.backdrop}`)
    if (r1.key_light !== 33) f.push(`key light ${r1.key_light}, expected 33`)
    // put it back
    a.sync.simulateRemote({x: row0.x, y: row0.y, z: row0.z, rot_y: row0.rot_y, scale: row0.scale, backdrop: row0.backdrop, key_light: row0.key_light} as any)
    await sleep(1200)
    if (f.length) throw new Error("SYNC01 failures: " + f.join("; "))
  }
}
