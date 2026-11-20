/**
 * DC02 (extra) — two-handed scale of the product with LEAF's simulated hands (both hands grab
 * the product and spread apart). The brief marks two-hand scaling "feel unproven"; this checks
 * the SIK wiring (InteractableManipulation canScale + allowMultipleInteractors) responds at all.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {LeafHandInteractor} from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor"
import {SpecsFXInteractor, app, ensureStudio, findIt, log, obj} from "./SpecsFXLeafKit"

@component
export class DC02_TwoHandScaleScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    const it = findIt("SpecsFX_Product")
    expect(!!it, "product interactable").toBe(true)
    log(`DC02b allowMultipleInteractors=${it!.allowMultipleInteractors}`)
    const t = obj("SpecsFX_Product").getTransform()
    const s0 = t.getWorldScale().x
    const left = LeafHandInteractor.get("left")
    const right = LeafHandInteractor.get("right")
    await Promise.all([right.drag(it!, vec3.right().uniformScale(0.4), 1200), left.drag(it!, vec3.left().uniformScale(0.4), 1200)])
    await sleep(500)
    const s1 = t.getWorldScale().x
    log(`DC02b two-hand scale ${s0.toFixed(3)} → ${s1.toFixed(3)}`)
    app().setSelectedScale(1) // restore (test cleanup)
    expect(Math.abs(s1 - s0) > 0.02, `two-hand spread should scale the product (${s0.toFixed(3)} → ${s1.toFixed(3)})`).toBe(true)
  }
}
