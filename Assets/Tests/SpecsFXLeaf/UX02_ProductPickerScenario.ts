/**
 * UX02 — every product tile in the studio Product tab can be pinched and switches the product
 * (real pinch, after the panel rebuilds). Logs any tile the hand cannot reach.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {PICKER_PRODUCTS} from "../../Scripts/SpecsFX/SpecsFXData"
import {SpecsFXInteractor, app, ensureStudio, findIt, log, openTab} from "./SpecsFXLeafKit"

@component
export class UX02_ProductPickerScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    const holdMs = Number(config?.get("hold") ?? "0") // > 0: keep the Product tab up for a screenshot
    await sleep(500)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    await openTab(ix, "Product")
    const bad: string[] = []
    for (const p of PICKER_PRODUCTS.slice().reverse()) {
      const name = "Btn_ProductPick_" + p.id
      if (!findIt(name)) {
        bad.push(p.id + " (no interactable)")
        continue
      }
      try {
        await ix.tap(name, 900)
      } catch (e) {
        bad.push(p.id + " (tap failed: " + e + ")")
        continue
      }
      log(`UX02 ${p.id} → product=${a.product}`)
      if (a.product !== p.id) bad.push(p.id + " (pinch did nothing, product=" + a.product + ")")
    }
    log("UX02 unpressable: " + (bad.length ? bad.join("; ") : "none"))
    expect(bad.length, "every product tile works: " + bad.join("; ")).toBe(0)
    if (holdMs > 0) await sleep(holdMs)
  }
}
