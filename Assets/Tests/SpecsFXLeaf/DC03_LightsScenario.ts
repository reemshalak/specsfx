/**
 * DC03 — grab and drag each light orb (real drag) → the point light moves relative to the
 * product; each Key/Fill/Rim slider (real slider drag) changes the value and the LightSource
 * intensity; a rim-colour swatch pinch changes the rim light colour.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, findIt, log, obj, openTab, v3, waitForIt} from "./SpecsFXLeafKit"

const ORBS: [string, "key" | "fill" | "rim", vec3][] = [
  ["Light_Key", "key", new vec3(-8, 6, 0)],
  ["Light_Fill", "fill", new vec3(8, 6, 0)],
  ["Light_Rim", "rim", new vec3(0, 8, 0)]
]

function lightOf(name: string): LightSource {
  return obj(name).getComponent("Component.LightSource") as LightSource
}

@component
export class DC03_LightsScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    await openTab(ix, "Lights")
    const failures: string[] = []
    const prodCenter = obj("SpecsFX_Product").getTransform().getWorldPosition().add(new vec3(0, 12, 0))

    for (let i = 0; i < ORBS.length; i++) {
      const [name, which, delta] = ORBS[i]
      const it = findIt(name)
      if (!it) {
        failures.push(`${name}: orb not interactable`)
        continue
      }
      const before = a.lightPositions[i]
      const d0 = before.distance(prodCenter)
      await ix.dragBy(it, delta, 800)
      const after = a.lightPositions[i]
      const d1 = after.distance(prodCenter)
      log(`DC03 ${name}: ${v3(before)} → ${v3(after)}; distance to product ${d0.toFixed(1)} → ${d1.toFixed(1)} cm`)
      if (after.distance(before) < 2) failures.push(`${name}: drag did not move the light (${v3(before)} → ${v3(after)})`)
      else if (after.distance(before) > delta.length * 3 + 3) failures.push(`${name}: drag of ${v3(delta)} jumped the light by ${v3(after.sub(before))}`)
      if (Math.abs(d1 - d0) < 0.5 && after.distance(before) >= 2) log(`DC03 ${name}: moved but distance to product unchanged`)
      const lightPos = obj(name).getTransform().getWorldPosition()
      if (lightPos.distance(after) > 0.01) failures.push(`${name}: LightSource object not at the orb`)
    }

    // sliders
    for (const [name, which] of ORBS.map((o) => [o[0], o[1]] as [string, "key" | "fill" | "rim"])) {
      const label = which.charAt(0).toUpperCase() + which.slice(1)
      const v0 = a.lightValues[which]
      const ls = lightOf(name)
      const i0 = ls.intensity
      const slider = await waitForIt("Slider_" + label)
      const dir = v0 > 50 ? -1 : 1
      await ix.dragBy(slider, slider.getTransform().right.uniformScale(6 * dir), 700)
      await sleep(300)
      const v1 = a.lightValues[which]
      const i1 = ls.intensity
      log(`DC03 Slider_${label}: value ${v0} → ${v1}, intensity ${i0.toFixed(2)} → ${i1.toFixed(2)}`)
      if (v1 === v0) failures.push(`Slider_${label}: drag did not change the ${which} value (${v0})`)
      else if (Math.sign(v1 - v0) !== dir) failures.push(`Slider_${label}: value moved the wrong way (${v0} → ${v1})`)
      if (Math.abs(i1 - i0) < 1e-3) failures.push(`Slider_${label}: LightSource intensity unchanged (${i0})`)
    }

    // rim colour swatch
    const rc0 = a.lightValues.rimColor
    const target = rc0 === 2 ? 3 : 2
    const col0 = lightOf("Light_Rim").color
    await ix.tap("Btn_RimColor_" + target, 500)
    const col1 = lightOf("Light_Rim").color
    log(`DC03 rim colour ${rc0} → ${a.lightValues.rimColor}; light colour ${v3(col0)} → ${v3(col1)}`)
    if (a.lightValues.rimColor !== target) failures.push(`Btn_RimColor_${target}: rimColor=${a.lightValues.rimColor}`)
    if (col0.distance(col1) < 1e-3) failures.push("rim LightSource colour unchanged")

    if (failures.length) throw new Error("DC03 failures: " + failures.join("; "))
  }
}
