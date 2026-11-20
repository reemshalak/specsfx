/**
 * DC05 (part 1) — real drags: drag preset tiles from the Presets panel onto the matching timeline
 * lane (VFX, Camera, Audio) and onto the product; each adds a clip on the preset's own track.
 * Then drag a clip body to move it (start changes) and drag its resize handle (length changes).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {getInteractables} from "Leaf.lspkg/Interactors/InteractableUtils"
import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {SpecsFXInteractor, app, clearClips, ensureStudio, log, obj, openTab, textsUnder, v3, waitForIt} from "./SpecsFXLeafKit"

const LANE_DROPS: [string, string][] = [
  ["fire", "VFX"],
  ["orbit", "Camera"],
  ["beat", "Audio"]
]

function clipBody(id: number): Interactable | undefined {
  return getInteractables().filter((i) => {
    const so = i.getSceneObject()
    const p = so.getParent()
    return so.name === "ClipBody" && p && p.name.indexOf("Clip_" + id + "_") === 0 && so.isEnabledInHierarchy
  })[0]
}

@component
export class DC05_TimelineScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const a = app()
    const ix = new SpecsFXInteractor()
    await ensureStudio(ix)
    await openTab(ix, "Presets")
    await ix.tap("Chip_All", 500)
    const removed = await clearClips(ix)
    log(`DC05 cleared timeline (${removed} via ClipRemove pinch)`)
    expect(a.timelineClips.length, "timeline empty after removing clips").toBe(0)
    a.seek(0) // setup: playhead to 0
    const failures: string[] = []

    for (const [pid, track] of LANE_DROPS) {
      const tile = await waitForIt("Tile_" + pid)
      const lane = obj("Lane_" + track).getTransform().getWorldPosition()
      const delta = lane.sub(tile.getTransform().getWorldPosition())
      const n0 = a.timelineClips.length
      const ev = {ds: 0, du: 0, de: 0, te: 0, drop: "", chip: false}
      const u1 = tile.onDragStart.add(() => ev.ds++)
      const u2 = tile.onDragUpdate.add(() => {
        ev.du++
        const chip = findSceneObjectByName("DragChip")
        if (chip && chip.enabled) ev.chip = true
      })
      const u3 = tile.onDragEnd.add((e) => {
        ev.de++
        ev.drop = e.interactor ? `${v3(e.interactor.startPoint)} dir ${v3(e.interactor.direction)}` : "no interactor"
        // what the Lens's own drop handler would have computed for this ray (diagnostic only)
        const tl = (a as any).timeline
        const hit = e.interactor && tl ? tl.hitTest(e.interactor.startPoint, e.interactor.direction) : null
        ev.drop += hit ? ` → timeline.hitTest=${hit.track}@${hit.time.toFixed(2)}s` : " → timeline.hitTest=null"
      })
      const u4 = tile.onTriggerEnd.add(() => ev.te++)
      await ix.dragBy(tile, delta, 900)
      u1()
      u2()
      u3()
      u4()
      log(`DC05 Tile_${pid} events: dragStart=${ev.ds} dragUpdate=${ev.du} dragEnd=${ev.de} triggerEnd=${ev.te} chipShown=${ev.chip} ray@end=${ev.drop} lane=${v3(lane)}`)
      await sleep(300)
      const added = a.timelineClips.filter((c) => c.pid === pid)
      log(`DC05 drag Tile_${pid} by ${v3(delta)} → clips ${n0}→${a.timelineClips.length} ${added.map((c) => c.track + "@" + c.start).join(",")}`)
      if (added.length !== 1) failures.push(`Tile_${pid} → ${track} lane: expected 1 clip, got ${added.length}`)
      else if (added[0].track !== track) failures.push(`Tile_${pid}: clip on track ${added[0].track}, expected ${track}`)
    }

    // drop onto the product → clip at the playhead (0)
    {
      const tile = await waitForIt("Tile_rimup")
      const center = obj("SpecsFX_Product").getTransform().getWorldPosition().add(new vec3(0, 12, 0))
      await ix.dragBy(tile, center.sub(tile.getTransform().getWorldPosition()), 900)
      await sleep(300)
      const c = a.timelineClips.filter((x) => x.pid === "rimup")
      const toast = textsUnder("LoadingCard")
      log(`DC05 drop Tile_rimup on product → ${c.map((x) => x.track + "@" + x.start).join(",")} toast="${toast}"`)
      if (c.length !== 1) failures.push(`Tile_rimup on product: expected 1 clip, got ${c.length}`)
      else {
        if (c[0].track !== "Lights") failures.push(`rimup on track ${c[0].track}`)
        if (toast.indexOf("applied to the product") < 0) failures.push(`product drop not recognised as a product drop (toast "${toast}")`)
      }
    }

    // move + resize the fire clip
    if (!a.timelineClips.some((c) => c.pid === "fire")) {
      // drop path failed above; add the clip with a real tile pinch so move/resize can still be tested
      a.seek(2)
      await ix.tap("Tile_fire", 400)
      log("DC05 fire clip added by Tile_fire pinch (drop failed) → " + a.timelineClips.filter((c) => c.pid === "fire").map((c) => c.track + "@" + c.start).join(","))
    }
    const fire = a.timelineClips.filter((c) => c.pid === "fire")[0]
    if (!fire) failures.push("could not get a fire clip to move/resize")
    if (fire) {
      const area = obj("Lane_VFX").getParent()!.getTransform()
      const body = clipBody(fire.id)
      if (!body) failures.push("fire clip body not found")
      else {
        const dir = fire.start > 6 ? -1 : 1
        await ix.dragBy(body, area.right.uniformScale(6 * dir), 800)
        await sleep(300)
        const f1 = a.timelineClips.filter((c) => c.id === fire.id)[0]
        log(`DC05 move clip ${fire.id}: start ${fire.start} → ${f1 ? f1.start : "gone"}`)
        if (!f1 || f1.start === fire.start) failures.push(`clip move: start unchanged (${fire.start})`)
        else if (Math.sign(f1.start - fire.start) !== dir) failures.push(`clip moved the wrong way`)
      }
      const f2 = a.timelineClips.filter((c) => c.id === fire.id)[0]
      if (f2) {
        const rs = await waitForIt("ClipResize_" + fire.id)
        const grow = f2.start + f2.len < 10 ? 1 : -1
        await ix.dragBy(rs, area.right.uniformScale(4 * grow), 800)
        await sleep(300)
        const f3 = a.timelineClips.filter((c) => c.id === fire.id)[0]
        log(`DC05 resize clip ${fire.id}: len ${f2.len} → ${f3 ? f3.len : "gone"}`)
        if (!f3 || f3.len === f2.len) failures.push(`clip resize: len unchanged (${f2.len})`)
        else if (Math.sign(f3.len - f2.len) !== grow) failures.push(`clip resized the wrong way`)
      }
    }

    if (failures.length) throw new Error("DC05 failures: " + failures.join("; "))
  }
}
