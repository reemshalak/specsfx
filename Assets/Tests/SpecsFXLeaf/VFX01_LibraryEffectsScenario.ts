/**
 * VFX01 — Asset Library VFX layer: pinch the "Winter wonderland" template, then check that
 * each library effect (LVFX_<name> under VFX_Emitter/LibraryVFX) is on exactly while a clip
 * that uses it is active, and that everything is off with the timeline idle at 0.
 * Leaves the shot playing from 6 s so the preview shows snow + blizzard for a capture.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {TEMPLATES, presetLibs} from "../../Scripts/SpecsFX/SpecsFXData"
import {SpecsFXInteractor, app, ensureStudio, log, objUnder, openTab} from "./SpecsFXLeafKit"

const LIB_NAMES = [
  "snow", "blizzard", "fire", "explosion", "reveal", "unbox", "rain", "fireworks", "bokeh", "clouds",
  "splash", "godrays", "electric", "ripples", "bubbles", "leaves", "galaxy", "trail", "giftbox"
]

@component
export class VFX01_LibraryEffectsScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    await openTab(ix, "Presets")
    await ix.tap("Chip_All", 500)
    await ix.tap("Btn_Template_winter", 600)
    const failures: string[] = []
    const t = TEMPLATES.filter((x) => x.id === "winter")[0]
    const pids = a.timelineClips.map((c) => c.pid).join(",")
    const want = t.clips.map((c) => c[0]).join(",")
    if (pids !== want) failures.push(`winter clips [${pids}] ≠ [${want}]`)

    const libObj = (n: string) => objUnder("LibraryVFX", "FX_" + n)
    for (const n of LIB_NAMES) if (!libObj(n)) failures.push(`missing FX_${n} handle`)

    // at each probe time, a library effect must be on iff an active clip uses it
    for (const time of [1, 3, 7, 10.5, 0]) {
      a.seek(time)
      await sleep(250)
      const activeLibs: {[n: string]: boolean} = {}
      if (time > 0.001)
        for (const c of a.timelineClips) {
          if (time >= c.start && time < c.start + c.len) for (const l of presetLibs(c.pid)) activeLibs[l] = true
        }
      const on = LIB_NAMES.filter((n) => {
        const o = libObj(n)
        return !!o && o.enabled
      })
      log(`VFX01 t=${time}: on=[${on.join(",")}] expected=[${Object.keys(activeLibs).join(",")}]`)
      for (const n of LIB_NAMES) {
        const o = libObj(n)
        if (o && o.enabled !== !!activeLibs[n]) failures.push(`t=${time}: FX_${n} (effect) enabled=${o.enabled}, expected ${!!activeLibs[n]}`)
      }
    }
    // leave it playing in the snow for a capture
    a.seek(6)
    a.play()
    await sleep(1500)
    if (failures.length) throw new Error("VFX01 failures: " + failures.join("; "))
  }
}
