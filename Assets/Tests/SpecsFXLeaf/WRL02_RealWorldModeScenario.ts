/**
 * WRL02 — Real-world mode: the Set-tab switch (real pinch) hides the virtual floor + backdrop;
 * "Place on a real surface" arms placement (real pinch); a surface ray then puts the product base on
 * the surface (virtual-floor fallback in the preview). Then Ocean flood, Floor break and Drop in play
 * on that surface. Leaves Ocean + Floor break playing for a capture (set stays placed).
 * Param keep=1 skips the cleanup (studio mode + home position) so the scene can be inspected.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, log, obj, openTab, v3} from "./SpecsFXLeafKit"

@component
export class WRL02_RealWorldModeScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    const keep = config?.get("keep") === "1"
    await sleep(400)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    a.pause()
    for (const c of a.timelineClips.slice()) a.removeClip(c.id)
    a.seek(0)
    const failures: string[] = []

    await openTab(ix, "Set")
    await ix.tap("Toggle_Real-worldmode", 600)
    if (!a.realWorld) failures.push("Real-world switch did not turn real-world mode on")
    if (obj("SpecsFX_Floor").enabled) failures.push("virtual floor still shown in real-world mode")
    if (obj("Backdrop").enabled) failures.push("backdrop still shown in real-world mode")

    await ix.tap("Btn_PlaceSurface", 500)
    if (!a.isPlacing) failures.push("Place on a real surface did not arm placement")

    // the surface pinch: a ray at the floor ~1.6 m ahead
    a.placeToward(new vec3(0, -142, -160))
    await sleep(900)
    const h = a.lastSurfaceHit
    const base = obj("SpecsFX_Product").getTransform().getWorldPosition()
    log(`WRL02 placed: hit ${h ? (h.real ? "REAL" : "fallback") + " " + v3(h.position) : "none"} → product base ${v3(base)}`)
    if (!h) failures.push("no surface hit")
    else if (base.distance(h.position) > 3) failures.push(`product base ${v3(base)} not on the hit ${v3(h.position)}`)
    if (a.isPlacing) failures.push("placement still armed after placing")

    // layout: timeline lifted out of the floor sight-line; ghost hovers beside the product
    const tlY = obj("Window_Timeline").getTransform().getLocalPosition().y
    const ghostD = obj("GhostGuide").getTransform().getWorldPosition().distance(base)
    log(`WRL02 layout: timeline y ${tlY.toFixed(1)} | ghost ${ghostD.toFixed(0)} cm from product`)
    if (tlY < -30) failures.push(`timeline not lifted in real-world mode (y ${tlY.toFixed(1)})`)
    if (ghostD > 60) failures.push(`ghost not beside the placed product (${ghostD.toFixed(0)} cm away)`)

    // world presets on the surface
    a.addPreset("ocean", 0)
    a.addPreset("floorbreak", 0)
    a.addPreset("drop", 0)
    a.seek(0.3) // mid-fall: real gravity reaches the water at ~0.55 s
    await sleep(300)
    const dropY = obj("ProductMotion").getTransform().getLocalPosition().y
    a.seek(2)
    await sleep(400)
    const oceanOn = obj("FX_world_ocean").isEnabledInHierarchy
    const breakOn = obj("FX_world_break").isEnabledInHierarchy
    const water = obj("Water").getTransform().getLocalScale().x
    const chunkY = obj("Chunk0").getTransform().getLocalPosition().y
    log(`WRL02 effects @2s: ocean=${oceanOn} water spread ${water.toFixed(2)} | break=${breakOn} chunk0 y ${chunkY.toFixed(1)} | drop y@0.3s ${dropY.toFixed(1)} cm`)
    if (!oceanOn) failures.push("Ocean flood not shown")
    if (!breakOn) failures.push("Floor break not shown")
    if (water < 0.5) failures.push(`ocean did not spread (scale ${water.toFixed(2)})`)
    if (chunkY < 2) failures.push(`floor chunks did not burst up (y ${chunkY.toFixed(1)})`)
    if (dropY < 20) failures.push(`Drop in did not start above the surface (y ${dropY.toFixed(1)})`)

    for (const c of a.timelineClips.slice()) if (c.pid === "drop") a.removeClip(c.id)
    a.seek(1.6)
    a.play()
    await sleep(700)
    if (!keep) {
      a.pause()
      for (const c of a.timelineClips.slice()) a.removeClip(c.id)
      a.resetPlacement()
      a.setRealWorld(false)
      await sleep(300)
      const tlBack = obj("Window_Timeline").getTransform().getLocalPosition().y
      log(`WRL02 studio again: timeline y ${tlBack.toFixed(1)}`)
      if (tlBack > -35) failures.push(`timeline not restored to the studio layout (y ${tlBack.toFixed(1)})`)
    }
    if (failures.length) throw new Error("WRL02 failures: " + failures.join("; "))
  }
}
