/**
 * WRL05 — real-world authoring: giant scale range (8× life size and up) and pose keyframes set with the real
 * "◆ Set key" button. Key at 0 s, product moved +40 cm, key at 3 s → at 1.5 s it sits halfway;
 * Clear removes the keys.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {PRODUCTS} from "../../Scripts/SpecsFX/SpecsFXData"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, findIt, log, obj, openTab} from "./SpecsFXLeafKit"

@component
export class WRL05_KeyframesScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(300)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    a.pause()
    a.seek(0)
    a.setRealWorld(true)
    const failures: string[] = []
    await ix.trigger(findIt("SpecsFX_Product")!)
    await sleep(300)
    await openTab(ix, "Product")
    const pt = obj("SpecsFX_Product").getTransform()
    const x0 = pt.getLocalPosition().x
    await ix.tap("Btn_SetKey", 400)
    a.seek(3)
    pt.setLocalPosition(pt.getLocalPosition().add(new vec3(40, 0, 0)))
    await ix.tap("Btn_SetKey", 400)
    const keys = a.keyframeTimes("SpecsFX_Product")
    a.seek(1.5)
    await sleep(200)
    const mid = pt.getLocalPosition().x - x0
    a.setSelectedScale(8)
    await sleep(100)
    // 8× life size (real world scale is relative to the product's real height)
    const lifeH = PRODUCTS.filter((p) => p.id === a.product)[0].realHeightCm
    const bigH = a.productHeightCm()
    log(`WRL05 keys=[${keys.map((k) => k.toFixed(1)).join(",")}] x@1.5s=+${mid.toFixed(1)} cm, giant ${bigH.toFixed(0)} cm (life ${lifeH} cm)`)
    if (keys.length !== 2) failures.push(`expected 2 keys, got ${keys.length}`)
    if (Math.abs(mid - 20) > 2) failures.push(`at 1.5 s the product is +${mid.toFixed(1)} cm, expected ~+20`)
    if (bigH < lifeH * 7.5) failures.push(`giant scale not allowed in real world (${bigH.toFixed(0)} cm)`)
    await ix.tap("Btn_ClearKeys", 400)
    if (a.keyframeTimes("SpecsFX_Product").length !== 0) failures.push("Clear did not remove the keys")
    a.setSelectedScale(1)
    a.seek(0)
    pt.setLocalPosition(new vec3(x0, pt.getLocalPosition().y, pt.getLocalPosition().z))
    a.setRealWorld(false)
    if (failures.length) throw new Error("WRL05 failures: " + failures.join("; "))
  }
}
