/** ONB01 — showcase: walk the onboarding to a step (param step=1 mode, 3 start-new/templates) and stop there. */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app} from "./SpecsFXLeafKit"

@component
export class ONB01_StepShowcaseScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    const step = Number(config?.get("step") ?? "3")
    await sleep(500)
    if (app().onboardingStep !== 0) throw new Error("ONB01 needs a fresh preview")
    const ix = new SpecsFXInteractor()
    await ix.tap("Btn_Start", 600)
    if (step >= 2) await ix.tap("Btn_Mode_real", 600)
    if (step >= 3) await ix.tap("Btn_Product_serum", 600)
  }
}
