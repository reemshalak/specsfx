/**
 * WRL03 — CGI-ad physics in real-world mode (scrubbed on the timeline, so it is deterministic):
 *  - Drop in alone: real-gravity fall with tumble, impact (squash + camera shake), settles upright
 *    on the surface.
 *  - Drop in + Floor break: the break stays closed until the impact, then chunks fly.
 *  - Drop in + Ocean flood: plunges, then floats bobbing at the water surface.
 * Param keep=1 leaves the last setup (ocean + drop) playing for a capture.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, log, obj} from "./SpecsFXLeafKit"

@component
export class WRL03_PhysicsScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    const keep = config?.get("keep") === "1"
    await sleep(300)
    const a = app()
    await ensureStudio(new SpecsFXInteractor())
    a.pause()
    const clear = () => {
      for (const c of a.timelineClips.slice()) a.removeClip(c.id)
    }
    clear()
    a.setRealWorld(true)
    a.placeToward(new vec3(0, -142, -160))
    await sleep(700)
    const pm = obj("ProductMotion").getTransform()
    const cam = obj("VirtualCamera").getTransform()
    const failures: string[] = []
    const at = async (time: number) => {
      a.seek(time)
      await sleep(120)
      const r = pm.getLocalRotation().toEulerAngles()
      return {y: pm.getLocalPosition().y * obj("SpecsFX_Product").getTransform().getWorldScale().y /* world cm: drop heights are real cm */, sy: pm.getLocalScale().y, tilt: ((d: number) => Math.min(d, 360 - d))((((r.x * 180) / Math.PI) % 360 + 360) % 360), cam: cam.getWorldPosition()}
    }

    // 1) drop on the surface (impact at ~0.55 s from 150 cm)
    a.addPreset("drop", 0)
    const f1 = await at(0.3)
    const hit = await at(0.565)
    const calm = await at(2.9)
    log(`WRL03 drop: y@0.3=${f1.y.toFixed(1)} tilt=${f1.tilt.toFixed(0)}° | impact squashY=${hit.sy.toFixed(2)} | y@2.9=${calm.y.toFixed(1)} tilt=${calm.tilt.toFixed(1)}°`)
    if (!(f1.y > 60 && f1.y < 140)) failures.push(`fall height at 0.3 s not gravity-like (${f1.y.toFixed(1)} cm)`)
    if (f1.tilt < 5) failures.push("no tumble while falling")
    if (hit.sy > 0.97) failures.push(`no squash at impact (scaleY ${hit.sy.toFixed(2)})`)
    if (calm.y > 1 || calm.tilt > 4) failures.push(`did not settle upright on the surface (y ${calm.y.toFixed(1)}, tilt ${calm.tilt.toFixed(1)}°)`)

    // 2) drop + floor break: closed before impact, open after
    a.addPreset("floorbreak", 0)
    await at(0.4)
    const before = obj("Chunk0").enabled
    await at(1.5)
    const after = obj("Chunk0").enabled
    const chunkY = obj("Chunk0").getTransform().getLocalPosition().y
    log(`WRL03 break: chunks before impact=${before}, after=${after} (y ${chunkY.toFixed(1)})`)
    if (before) failures.push("floor broke before the product hit it")
    if (!after) failures.push("floor did not break after the impact")
    clear()

    // 3) drop into the ocean → floats
    a.addPreset("ocean", 0)
    a.addPreset("drop", 0)
    const fl1 = await at(5)
    const fl2 = await at(5.6)
    log(`WRL03 float: y@5=${fl1.y.toFixed(1)} y@5.6=${fl2.y.toFixed(1)} tilt=${fl1.tilt.toFixed(1)}°`)
    if (fl1.y < -2 || fl1.y > 6) failures.push(`not floating at the water surface (y ${fl1.y.toFixed(1)})`)
    if (Math.abs(fl1.y - fl2.y) < 0.2 && fl1.tilt < 0.5) failures.push("floating product is not bobbing")

    if (keep) {
      a.seek(0)
      a.play()
      await sleep(400)
    } else {
      clear()
      a.seek(0)
      a.resetPlacement()
      a.setRealWorld(false)
    }
    if (failures.length) throw new Error("WRL03 failures: " + failures.join("; "))
  }
}
