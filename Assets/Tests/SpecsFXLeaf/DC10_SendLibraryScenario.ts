/**
 * DC10 — pinch "Send to library" (pill and Shots-tab row) → a download link appears (stand-in
 * link with no Supabase key): lastLibraryUrl non-empty, shown in the guide bubble and the Shots tab.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, findIt, log, openTab, textsUnder} from "./SpecsFXLeafKit"

@component
export class DC10_SendLibraryScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    const url0 = a.lastLibraryUrl
    await ix.tap("Btn_SendLibrary", 100)
    await waitUntil(() => a.lastLibraryUrl !== "" && a.lastLibraryUrl !== url0, 8000, () => `lastLibraryUrl="${a.lastLibraryUrl}"`)
    await sleep(500)
    const url = a.lastLibraryUrl
    const bubble = textsUnder("GuideBubble")
    log(`DC10 pill: url=${url} bubble="${bubble.substring(0, 200)}"`)
    expect(url.indexOf("https://") === 0, "library url is a https link: " + url).toBe(true)
    expect(bubble.indexOf(url) >= 0, "guide bubble shows the download link").toBe(true)

    // Shots-tab row (if any shot exists)
    if (a.shots.length > 0) {
      await openTab(ix, "Shots")
      const row = "Btn_SendLibrary_Shot" + a.shots.length
      if (findIt(row)) {
        const u1 = a.lastLibraryUrl
        await ix.tap(row, 100)
        await waitUntil(() => a.lastLibraryUrl !== u1, 8000, () => "row send did not produce a new link")
        await sleep(500)
        const last = a.shots[a.shots.length - 1]
        log(`DC10 row: url=${a.lastLibraryUrl} shot.libraryUrl=${last.libraryUrl}`)
        expect(last.libraryUrl, "shot row stores its link").toBe(a.lastLibraryUrl)
        expect(textsUnder("Window_Left").indexOf("specsfx.app") >= 0 || textsUnder("Window_Left").indexOf(a.lastLibraryUrl) >= 0, "Shots tab shows the link").toBe(true)
      } else {
        log(`DC10 ${row} not found; row path not exercised`)
      }
    }
  }
}
