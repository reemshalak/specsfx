/**
 * SYNC03 — offline fallback: with the network "down" (sync.forceOffline), the Lens keeps working,
 * the sync status says "offline — retrying", one [Sync] log line is written and nothing throws;
 * turning the network back on reconnects.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, log} from "./SpecsFXLeafKit"

@component
export class SYNC03_OfflineScenario extends Scenario {
  async run(): Promise<void> {
    const a = app()
    await ensureStudio(new SpecsFXInteractor())
    if (!a.sync.enabled) {
      log("SYNC03: no keys — sample mode (status: " + a.sync.status + ")")
      if (a.sync.status.indexOf("not connected") < 0) throw new Error("no-key status wrong")
      return
    }
    a.sync.forceOffline = true
    await waitUntil(() => a.sync.status.indexOf("offline") >= 0, 8000, () => "never went offline (" + a.sync.status + ")")
    a.play()
    await sleep(1200)
    a.pause()
    log("SYNC03 offline: status '" + a.sync.status + "', timeline still plays (t=" + a.timelineTime.toFixed(1) + ")")
    if (a.timelineTime < 0.5) throw new Error("studio stopped working offline")
    a.sync.forceOffline = false
    await waitUntil(() => a.sync.status === "connected", 40000, () => "did not reconnect (" + a.sync.status + ")")
    log("SYNC03 back online: " + a.sync.status)
  }
}
