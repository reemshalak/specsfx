/**
 * GEN02 — a real Hugging Face Space result (Hunyuan3D-2 mesh stored in the bucket by gen3d) loads
 * into the product slot and is resized to the studio product height (~22 cm). Param url.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, aabbOf, app, ensureStudio, log, obj} from "./SpecsFXLeafKit"

@component
export class GEN02_LoadGeneratedScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    const a = app()
    await ensureStudio(new SpecsFXInteractor())
    const url = String(config?.get("url") ?? "")
    const ok = await a.loadProductFromUrl(url)
    await sleep(800)
    const b = aabbOf(obj("Product_FromPhoto"))
    const h = b ? b.max.y - b.min.y : 0
    const s = obj("SpecsFX_Product").getTransform().getWorldScale().y
    log(`GEN02 loaded=${ok} product=${a.product} height=${(h / s).toFixed(1)} cm (at size 1)`)
    if (!ok || a.product !== "photo") throw new Error("generated GLB not shown")
    if (Math.abs(h / s - 22) > 3) throw new Error("generated model not normalised (" + (h / s).toFixed(1) + " cm)")
    a.setProduct("serum")
  }
}
