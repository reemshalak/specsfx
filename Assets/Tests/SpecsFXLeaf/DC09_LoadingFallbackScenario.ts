/**
 * DC09 — every slow step shows the loading card, and with no keys (network-off condition) the
 * fallback is used: Rate (AI), Ask Spec (Voice → AI), Photo to 3D (Tripo3D) and Send to library
 * (Upload). The "[SpecsFX][...]" log lines are checked from the Lens log after the run.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, loadingCard, log, openTab, watch} from "./SpecsFXLeafKit"

@component
export class DC09_LoadingFallbackScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    const failures: string[] = []
    const card = loadingCard()
    if (!card) throw new Error("runtime LoadingCard child not found")

    const step = async (label: string, prep: () => Promise<void>, button: string, loadingKey: string, fallbackPrefix: string, timeoutMs: number) => {
      await prep()
      const fb0 = a.lastFallbackUsed
      const w = watch(() => card.isEnabledInHierarchy)
      await ix.tap(button, 100)
      try {
        await waitUntil(() => w.seen() && !card.enabled && a.lastFallbackUsed.indexOf(fallbackPrefix) === 0, timeoutMs, () => `card seen=${w.seen()} enabled=${card.enabled} fallback="${a.lastFallbackUsed}"`)
      } catch (e) {
        /* reported below */
      }
      w.stop()
      log(`DC09 ${label}: loadingShown=${a.lastLoadingShown} cardSeen=${w.seen()} fallback="${a.lastFallbackUsed}" (was "${fb0}")`)
      if (!w.seen()) failures.push(`${label}: loading card never shown`)
      if (a.lastLoadingShown !== loadingKey && !(loadingKey === "Voice" && a.lastLoadingShown === "AI")) failures.push(`${label}: lastLoadingShown=${a.lastLoadingShown} (want ${loadingKey})`)
      if (a.lastFallbackUsed.indexOf(fallbackPrefix) !== 0) failures.push(`${label}: fallback "${a.lastFallbackUsed}" (want ${fallbackPrefix}…)`)
      if (card.enabled) failures.push(`${label}: loading card still up after the fallback`)
      await sleep(500)
    }

    await step("AI rate", async () => {}, "Btn_RateShot", "AI", "AI:", 8000)
    // Ask Spec: Voice listens first, falls back to a sample question, then AI falls back
    let voiceFallback = ""
    const vw = watch(() => {
      if (a.lastFallbackUsed.indexOf("Voice:") === 0) voiceFallback = a.lastFallbackUsed
      return voiceFallback !== ""
    })
    await step("Ask Spec", async () => {}, "Btn_AskSpec", "Voice", "AI:", 20000)
    vw.stop()
    log(`DC09 voice fallback seen: "${voiceFallback}"`)
    if (voiceFallback === "") failures.push("Ask Spec: no Voice fallback recorded")
    await step("Tripo3D", async () => openTab(ix, "Product"), "Btn_PhotoTo3D", "Tripo3D", "Tripo3D:", 8000)
    if (a.sync.enabled) {
      // Supabase keys present: the upload really happens — loading card, then a real library link
      const w = watch(() => card.isEnabledInHierarchy)
      await ix.tap("Btn_SendLibrary", 100)
      await waitUntil(() => w.seen() && !card.enabled && a.lastLibraryUrl.indexOf("supabase.co") >= 0, 12000, () => `upload: card seen=${w.seen()} url="${a.lastLibraryUrl}"`).catch(() => {})
      w.stop()
      log(`DC09 Upload (keys present): cardSeen=${w.seen()} url=${a.lastLibraryUrl}`)
      if (!w.seen()) failures.push("Upload: loading card never shown")
      if (a.lastLibraryUrl.indexOf("supabase.co") < 0) failures.push("Upload: no real library link (" + a.lastFallbackUsed + ")")
    } else await step("Upload", async () => {}, "Btn_SendLibrary", "Upload", "Upload:", 8000)
    if (failures.length) throw new Error("DC09 failures: " + failures.join("; "))
  }
}
