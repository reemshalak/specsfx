/**
 * DC07 — pinch "Rate my shot" → suggestion cards appear (fallback: no AI key); pinch Apply on the
 * first card → the scene state changes. Then pinch "Ask Spec" (voice → sample-question fallback in
 * preview) → cards again → Apply changes the scene.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, findIt, log, openTab, textsUnder} from "./SpecsFXLeafKit"

@component
export class DC07_GuideSuggestionsScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    const failures: string[] = []
    await openTab(ix, "Presets")
    await ix.tap("Chip_All", 400)
    await ix.tap("Btn_Template_clean", 600) // setup via real pinch: a plain shot so the guide has ideas

    const round = async (label: string, button: string, timeoutMs: number) => {
      const before = a.lastSuggestions.length
      let aiEvents = 0
      const unsub = a.state.onChanged.add((k) => {
        if (k === "ai") aiEvents++
      })
      await ix.tap(button, 200)
      try {
        await waitUntil(() => aiEvents > 0 && a.lastSuggestions.length > 0, timeoutMs, () => `suggestions=${a.lastSuggestions.length}`)
        unsub()
      } catch (e) {
        unsub()
        failures.push(`${label}: no suggestion cards within ${timeoutMs} ms (had ${before})`)
        return
      }
      await sleep(400)
      const cards = a.lastSuggestions.map((s) => s.action)
      const bubble = textsUnder("GuideBubble")
      log(`DC07 ${label}: cards=[${cards.join(" | ")}] fallback="${a.lastFallbackUsed}" bubble="${bubble.substring(0, 160)}"`)
      if (!findIt("Btn_Apply_0")) {
        failures.push(`${label}: no Btn_Apply_0 in the guide bubble`)
        return
      }
      const s0 = a.state.describe()
      const n0 = a.lastSuggestions.length
      await ix.tap("Btn_Apply_0", 600)
      const s1 = a.state.describe()
      log(`DC07 ${label}: applied "${cards[0]}"; scene changed=${s0 !== s1}; cards ${n0}→${a.lastSuggestions.length}`)
      if (s0 === s1) failures.push(`${label}: Apply "${cards[0]}" did not change the scene`)
      if (a.lastSuggestions.length !== n0 - 1) failures.push(`${label}: applied card not removed`)
    }

    await round("Rate my shot", "Btn_RateShot", 8000)
    await ix.tap("Btn_Template_clean", 600)
    await round("Ask Spec", "Btn_AskSpec", 20000)
    if (failures.length) throw new Error("DC07 failures: " + failures.join("; "))
  }
}
