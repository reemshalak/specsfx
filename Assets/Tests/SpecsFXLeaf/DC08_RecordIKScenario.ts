/**
 * DC08 (reach check) — an IK avatar physically reaches for the Record pill and the Shots tab. A
 * failed reach (out of FoV / unreachable) is recorded by LEAF's DiagnosticRecorder and reported.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {createIKInteractor} from "Leaf.lspkg/Interactors/interactor/ik/visualizer/BitmojiAvatar"
import {DiagnosticRecorder} from "Leaf.lspkg/Diagnostic/DiagnosticRecorder"
import {SpecsFXInteractor, app, ensureStudio, log, waitForIt} from "./SpecsFXLeafKit"

@component
export class DC08_RecordIKScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    await ensureStudio(new SpecsFXInteractor())
    if (a.isRecording) await waitUntil(() => !a.isRecording, 20000)
    const rec = DiagnosticRecorder.getInstance()
    rec.reset()
    const ik = createIKInteractor()
    const n0 = a.shots.length
    await ik.trigger(await waitForIt("Btn_Record"))
    await sleep(500)
    const report = rec.getAll().length ? rec.toReport() : "none"
    log("DC08-IK diagnostics: " + report)
    expect(a.isRecording, "IK pinch on Record started recording").toBe(true)
    await waitUntil(() => !a.isRecording, 20000)
    await sleep(400)
    expect(a.shots.length).toBe(n0 + 1)
    expect(rec.getAll().length, "reach diagnostics for Btn_Record: " + report).toBe(0)
  }
}
