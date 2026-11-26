/**
 * WRL01 — real-world surface probe: casts rays from the viewer at the floor ahead, a wall far
 * ahead and to the right, and reports whether WorldQueryModule returned a REAL surface hit or the
 * virtual-floor fallback. Passes when every probe gets some hit (real or fallback).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, log} from "./SpecsFXLeafKit"

@component
export class WRL01_SurfaceProbeScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(400)
    const a = app()
    await ensureStudio(new SpecsFXInteractor())
    const targets: [string, vec3][] = [
      ["floor ahead", new vec3(0, -150, -150)],
      ["far ahead", new vec3(0, -40, -500)],
      ["right side", new vec3(250, -60, -150)]
    ]
    const missing: string[] = []
    for (const [label, p] of targets) {
      a.lastSurfaceHit = null
      a.probeSurface(p)
      await sleep(2000)
      const h = a.lastSurfaceHit
      log(`WRL01 ${label}: ${h ? (h.real ? "REAL" : "fallback") + " at " + h.position.toString() : "none"}`)
      if (!h) missing.push(label)
    }
    if (missing.length) throw new Error("WRL01 no hit for: " + missing.join(", "))
  }
}
