/**
 * DC08 — pinch Record → the shot plays from 0 (recording on), and when the 12 s timeline ends it
 * is saved: shots count +1 and the Shots tab lists it with its own "Send to library" row.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {SpecsFXInteractor, app, ensureStudio, findIt, log, openTab, textsUnder, obj} from "./SpecsFXLeafKit"

@component
export class DC08_RecordScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    if (a.isRecording) await waitUntil(() => !a.isRecording, 15000)
    const n0 = a.shots.length
    await ix.tap("Btn_Record", 300)
    expect(a.isCountingDown, "3-2-1 countdown after Record take").toBe(true)
    const cd = obj("Countdown")
    expect(cd.isEnabledInHierarchy, "countdown visible").toBe(true)
    await waitUntil(() => !a.isCountingDown, 4500, () => "countdown never ended")
    expect(a.isRecording, "recording after the countdown").toBe(true)
    expect(a.isPlaying, "shot plays while recording").toBe(true)
    expect(obj("RecBar").isEnabledInHierarchy !== a.isCleanTake, "REC bar shown, or hidden for a clean take").toBe(true)
    await sleep(1000)
    expect(a.timelineTime, "playhead moving").toBeGreaterThan(0.3)
    await waitUntil(() => !a.isRecording, 16000, () => `still recording at t=${a.timelineTime.toFixed(2)}`)
    await sleep(500)
    log(`DC08 shots ${n0} → ${a.shots.length}: ${a.shots.map((s) => s.name).join(", ")}`)
    expect(a.shots.length, "shot saved").toBe(n0 + 1)
    expect(a.takeCardVisible, "end card with Replay / Send to library").toBe(true)
    expect(!!findIt("Btn_TakeReplay") && !!findIt("Btn_TakeSend"), "Replay and Send buttons").toBe(true)
    await ix.tap("Btn_TakeReplay", 600)
    expect(a.isReplaying && a.isPlaying, "Replay plays the take again").toBe(true)
    await waitUntil(() => !a.isReplaying, 14000, () => "replay never ended")
    expect(a.shots.length, "replay does not save another shot").toBe(n0 + 1)
    await ix.tap("Btn_TakeClose", 300)
    await openTab(ix, "Shots")
    await sleep(300)
    const row = "Btn_SendLibrary_Shot" + a.shots.length
    const listed = textsUnder("Window_Left")
    log(`DC08 Shots panel: "${listed.substring(0, 200)}"`)
    expect(!!findIt(row), `${row} listed in the Shots tab`).toBe(true)
    expect(listed.indexOf(a.shots[a.shots.length - 1].name) >= 0, "new take name shown in Shots list").toBe(true)
  }
}
