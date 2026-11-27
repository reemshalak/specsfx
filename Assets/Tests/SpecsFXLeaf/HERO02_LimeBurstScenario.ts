/**
 * HERO02 — the "Lime Burst" premium soda template, recorded from the preview.
 *  Applies the template (Specs Fizz can, emerald ad lighting, 4-shot ad camera, fruit burst, splash
 *  flipbook, SPECS FIZZ title) and then either:
 *   mode=record → presses "Record take" (3-2-1, clean take, 12 s) — record the Preview panel meanwhile;
 *   mode=still  → plays to `at` seconds and pauses there (for a framed screenshot).
 *  Also logs the frame rate during the burst (Specs perf check).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {nextFrame, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, log, obj} from "./SpecsFXLeafKit"

@component
export class HERO02_LimeBurstScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    const mode = String(config?.get("mode") ?? "still")
    const at = Number(config?.get("at") ?? "3.0")
    const tpl = String(config?.get("template") ?? "limeburst")
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    if (a.isRecording) await waitUntil(() => !a.isRecording, 20000)
    a.pause()
    a.applyTemplate(tpl)
    await sleep(600)
    if (tpl === "limeburst" && a.product !== "fizz") throw new Error("template did not switch to the Specs Fizz can (" + a.product + ")")
    if (tpl === "limeburst" && !obj("Product_Fizz").isEnabledInHierarchy) throw new Error("Specs Fizz can not shown")
    log("HERO02 template applied: clips=" + a.timelineClips.map((c) => c.pid).join(","))
    // perf: count frames over 2 s of the burst
    const fps = async () => {
      let n = 0
      const t0 = getTime()
      while (getTime() - t0 < 2) {
        await nextFrame()
        n++
      }
      return n / (getTime() - t0)
    }
    if (mode === "record") {
      await ix.tap("Btn_Record", 300)
      await waitUntil(() => !a.isCountingDown, 5000)
      await sleep(1500)
      log(`HERO02 burst fps ≈ ${(await fps()).toFixed(0)} (preview)`)
      await waitUntil(() => !a.isRecording, 20000, () => "take did not finish")
      log("HERO02 take recorded: " + a.shots[a.shots.length - 1].name)
      return
    }
    a.setCleanView(true) // framed still: no windows, guides, handles or LEAF overlay (ensureStudio turns it off again)
    a.seek(Math.max(0, at - 0.6))
    a.play()
    await waitUntil(() => a.timelineTime >= at, 8000)
    a.pause()
    await sleep(300)
    const burst = a.limeBurst
    log(`HERO02 ${tpl} still at ${a.timelineTime.toFixed(2)} s — look ${a.look ? a.look.activeId : "none"}`)
    if (tpl === "limeburst" && (!burst || !burst.isActive)) throw new Error("Lime Burst rig not active")
    if (!a.look || !a.look.activeId) throw new Error("no ad look active")
    if (!a.isCleanTake) log("HERO02 note: Clean is off in the Edit bar, so the UI stays in the still")
  }
}
