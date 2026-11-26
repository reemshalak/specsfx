/**
 * HERO01 — the demo hero shot: real world, Soda can placed on the floor, "Can crash" template.
 * Checks the timeline holds the drop + floor break + snow + title, the crater is closed before the
 * impact and open after, then leaves the shot at the given time (param at, s) for a capture.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, log, obj} from "./SpecsFXLeafKit"

@component
export class HERO01_CanCrashScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    const at = Number(config?.get("at") ?? "1.2")
    await sleep(300)
    const a = app()
    await ensureStudio(new SpecsFXInteractor())
    a.pause()
    a.setRealWorld(true)
    a.setProduct("can")
    a.placeToward(new vec3(0, -142, -150))
    await sleep(700)
    a.applyTemplate("crash")
    const pids = a.timelineClips.map((c) => c.pid).join(",")
    const failures: string[] = []
    for (const p of ["drop", "floorbreak", "snow", "text_title"]) if (pids.indexOf(p) < 0) failures.push("template missing " + p)
    a.seek(0.3)
    await sleep(150)
    const craterBefore = obj("LVFX_crater").getTransform().getLocalScale().x
    a.seek(1.6)
    await sleep(150)
    const craterAfter = obj("LVFX_crater").getTransform().getLocalScale().x
    log(`HERO01 clips=[${pids}] crater scale before impact ${craterBefore.toFixed(3)}, after ${craterAfter.toFixed(3)}`)
    if (craterBefore > 0.05) failures.push("crater open before the impact")
    if (craterAfter < 0.2) failures.push("crater did not open after the impact")
    a.seek(at)
    await sleep(200)
    if (failures.length) throw new Error("HERO01 failures: " + failures.join("; "))
  }
}
