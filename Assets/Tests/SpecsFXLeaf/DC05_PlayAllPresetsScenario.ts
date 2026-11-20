/**
 * DC05 (part 2) — for each of the 18 presets: pinch its tile (adds a clip at the playhead on its
 * own track), pinch Play, let it run, pinch Play again to pause. Asserts the clip track, that the
 * playhead advanced while the clip was active, and that playback stopped. Runtime errors are
 * checked from the Lens log after the run (LEAF cannot read the log).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {PRESETS} from "../../Scripts/SpecsFX/SpecsFXData"
import {SpecsFXInteractor, app, ensureStudio, log, openTab} from "./SpecsFXLeafKit"

@component
export class DC05_PlayAllPresetsScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    await openTab(ix, "Presets")
    await ix.tap("Chip_All", 500)
    const failures: string[] = []
    log("DC05b presets: " + PRESETS.length)
    for (const p of PRESETS) {
      for (const c of a.timelineClips) a.removeClip(c.id) // setup: empty timeline
      a.seek(0)
      await sleep(150)
      await ix.tap("Tile_" + p.id, 250)
      const clips = a.timelineClips.filter((c) => c.pid === p.id)
      if (clips.length !== 1 || clips[0].track !== p.track) {
        failures.push(`${p.id}: tile pinch gave ${clips.length} clip(s) ${clips.map((c) => c.track).join(",")} (want 1 on ${p.track})`)
        continue
      }
      await ix.tap("Btn_Play", 0)
      if (!a.isPlaying) {
        failures.push(`${p.id}: Btn_Play did not start playback`)
        continue
      }
      const runFor = Math.min(p.len, 2.5)
      try {
        await waitUntil(() => a.timelineTime >= runFor, (runFor + 3) * 1000, () => `time=${a.timelineTime}`)
      } catch (e) {
        failures.push(`${p.id}: playhead stuck at ${a.timelineTime.toFixed(2)}`)
      }
      await ix.tap("Btn_Play", 200)
      if (a.isPlaying) failures.push(`${p.id}: second Btn_Play pinch did not pause`)
      log(`DC05b ${p.id} (${p.track}) played to ${a.timelineTime.toFixed(2)}s`)
    }
    a.seek(0)
    if (failures.length) throw new Error("DC05b failures: " + failures.join("; "))
  }
}
