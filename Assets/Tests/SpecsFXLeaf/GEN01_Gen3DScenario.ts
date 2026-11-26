/**
 * GEN01 — product 3D generation, both entry points, real taps:
 *  - "Describe a product" idea chip → text-to-3D, "From photo" → image-to-3D (uploaded sample photo).
 *  - Each shows the "Hang on…" loading card, then either loads a generated GLB (Hunyuan / Snap3D /
 *    Tripo) into the product slot, or falls back to the bundled model with the reasons logged.
 * Passes either way as long as the chain ends cleanly; the log says which provider answered.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, loadingCard, log, openTab, watch} from "./SpecsFXLeafKit"

@component
export class GEN01_Gen3DScenario extends Scenario {
  async run(): Promise<void> {
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    const f: string[] = []
    for (const [label, btn] of [["text", "Btn_DescribeIdea_0"], ["photo", "Btn_PhotoTo3D"]]) {
      await openTab(ix, "Product")
      a.lastGen3D = null
      const card = loadingCard()
      const w = watch(() => !!card && card.isEnabledInHierarchy)
      await ix.tap(btn, 200)
      await waitUntil(() => a.lastGen3D !== null, 200000, () => label + ": generation never finished")
      w.stop()
      await sleep(500)
      const g = a.lastGen3D!
      log(`GEN01 ${label}: provider=${g.provider} product=${a.product} url=${g.url || "-"} reasons=[${g.reasons.join(" | ")}] loadingCard=${w.seen()}`)
      if (!w.seen()) f.push(label + ": no loading card")
      if (g.provider === "bundled" && a.product === "photo") f.push(label + ": fallback left an empty photo slot")
      if (g.provider !== "bundled" && a.product !== "photo") f.push(label + ": generated model not shown")
    }
    if (f.length) throw new Error("GEN01 failures: " + f.join("; "))
  }
}
