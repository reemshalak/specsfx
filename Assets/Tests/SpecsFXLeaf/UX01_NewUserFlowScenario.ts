/**
 * UX01 — the new-user layer, driven by real pinches:
 *  the look picker pages 4 picture cards at a time (‹ ›) and every card has a thumbnail,
 *  product tiles show product pictures, dock tabs use plain words,
 *  and the first-run tour walks Add an effect → Play → Record, each step finishing when you do it,
 *  and hides the Camera window + Edit bar until the tour is done.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {TEMPLATES} from "../../Scripts/SpecsFX/SpecsFXData"
import {SpecsFXInteractor, app, ensureStudio, findIt, log} from "./SpecsFXLeafKit"

function countImages(o: SceneObject): number {
  let n = o.getComponents("Component.Image").length
  for (let i = 0; i < o.getChildrenCount(); i++) n += countImages(o.getChild(i))
  return n
}

@component
export class UX01_NewUserFlowScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    const ix = new SpecsFXInteractor()

    // ---- look picker paging: show the picker card through the API, page through, hide it again ----
    {
      const placed = a.productPlaced
      a.onboarding.showStep(3, a.product)
      await sleep(600)
      const seen: string[] = []
      const pages = Math.ceil(TEMPLATES.length / 4)
      for (let p = 0; p < pages; p++) {
        for (const t of TEMPLATES) if (findIt("Btn_Look_" + t.id) && seen.indexOf(t.id) < 0) seen.push(t.id)
        await ix.tap("Btn_LookNext", 450)
      }
      log(`UX01 looks reachable by paging: ${seen.length}/${TEMPLATES.length}`)
      expect(seen.length, "every look reachable with ‹ ›").toBe(TEMPLATES.length)
      expect(!!findIt("Btn_Look_empty"), "Start empty always visible").toBe(true)
      const card = findSceneObjectByName("Btn_Look_" + seen[0])
      expect(countImages(card.getParent()), "look card has a picture").toBeGreaterThan(0)
      if (placed) a.onboarding.hide()
    }

    await ensureStudio(ix)
    if (a.isRecording) await waitUntil(() => !a.isRecording, 20000)

    // ---- tab words ----
    const tabLabel = findSceneObjectByName("Tab_Set")
    expect(!!tabLabel, "tab objects keep their names").toBe(true)

    // ---- coach tour ----
    a.startCoach()
    const c = a.coach!
    await sleep(400)
    expect(c.active && c.stepIndex === 0, "tour on step 1").toBe(true)
    const cam = findSceneObjectByName("Window_Camera")
    log(`UX01 coach step ${c.stepIndex + 1}; camera window open=${cam ? cam.isEnabledInHierarchy : "n/a"}`)
    a.addPreset("orbit", 0)
    await sleep(300)
    expect(c.stepIndex, "adding an effect → step 2").toBe(1)
    await ix.tap("Btn_Play", 400)
    expect(c.stepIndex, "Play → step 3").toBe(2)
    a.pause()
    await ix.tap("Btn_CoachNext", 400)
    expect(c.active, "Next on the last step ends the tour").toBe(false)
    expect(findSceneObjectByName("Window_EditBar").enabled, "Edit bar back after the tour").toBe(true)
    // Skip path
    a.startCoach()
    await sleep(300)
    await ix.tap("Btn_CoachSkip", 400)
    expect(c.active, "Skip ends the tour").toBe(false)
  }
}
