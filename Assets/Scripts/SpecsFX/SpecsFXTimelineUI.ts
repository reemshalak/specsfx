/**
 * SpecsFXTimelineUI — the bottom timeline window (Higgsfield / ImagineArt style):
 * Play, time readout, ruler with playhead, and Camera / VFX / Lights / Audio
 * tracks. Clips are dragged in time, resized from the right edge and removed
 * with ×. The Camera track has three sub-rows so up to three camera moves can
 * run at once. Clip and ruler positions are computed from time (data-driven).
 *
 * Passive view: SpecsFXApp calls setClips/setTime/setPlaying/setActive and
 * hitTest() for preset drops; edits flow out through events on release.
 */
import Event, {PublicApi} from "SpectaclesInteractionKit.lspkg/Utils/Event"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {RoundedRectangle} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {FlexAlign, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {MAX_CAMERA_MOVES, TIMELINE_LEN, TRACKS, TRACK_COLORS, TrackId, fmtTime} from "./SpecsFXData"
import {INK2, INK3, ON_LIGHT, button, flexBox, flexChild, frameWindow, icon, makeText, rayToLocal, roundedRect, so} from "./SpecsFXKitUI"

const ICON_PLAY = requireAsset("../../Icons/play_arrow.png") as Texture
const ICON_PAUSE = requireAsset("../../Icons/pause.png") as Texture
const ICON_CLOSE = requireAsset("../../Icons/close.png") as Texture

export interface ClipView {
  id: number
  name: string
  track: TrackId
  start: number
  len: number
}

/** Sub-rows per track so overlapping clips stay visible (Camera: up to 3 concurrent moves). */
const TRACK_ROWS: {[k: string]: number} = {Camera: MAX_CAMERA_MOVES, VFX: 3, Lights: 1, Audio: 1}

interface ClipVis {
  root: SceneObject
  bg: RoundedRectangle
  view: ClipView
  row: number
}

@component
export class SpecsFXTimelineUI extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFXTimelineUI – tracks, clips, ruler, playhead, Play</span>')
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Window inner width in cm")
  @widget(new SliderWidget(36, 90, 1))
  panelWidth: number = 60
  @input
  @hint("Width of the track-label column in cm")
  @widget(new SliderWidget(4, 12, 0.5))
  labelWidth: number = 7
  @input
  @hint("Height of one clip row in cm")
  @widget(new SliderWidget(1.4, 3.5, 0.1))
  rowHeight: number = 1.9
  @input
  @hint("Gap between tracks in cm")
  @widget(new SliderWidget(0.2, 1.5, 0.1))
  trackGap: number = 0.5
  @ui.group_end

  private _onPlayToggle = new Event<void>()
  private _onSeek = new Event<number>()
  private _onClipMove = new Event<{id: number; start: number}>()
  private _onClipResize = new Event<{id: number; len: number}>()
  private _onClipRemove = new Event<number>()
  get onPlayToggle(): PublicApi<void> {
    return this._onPlayToggle.publicApi()
  }
  get onSeek(): PublicApi<number> {
    return this._onSeek.publicApi()
  }
  get onClipMove(): PublicApi<{id: number; start: number}> {
    return this._onClipMove.publicApi()
  }
  get onClipResize(): PublicApi<{id: number; len: number}> {
    return this._onClipResize.publicApi()
  }
  get onClipRemove(): PublicApi<number> {
    return this._onClipRemove.publicApi()
  }

  private area: SceneObject | null = null
  private clipLayer: SceneObject | null = null
  private playhead: SceneObject | null = null
  private timeText: Text | null = null
  private playIconPlay: SceneObject | null = null
  private playIconPause: SceneObject | null = null
  private lanes: {track: TrackId; y0: number; y1: number; bg: RoundedRectangle}[] = []
  private clipVis: ClipVis[] = []
  private pendingClips: ClipView[] = []
  private time = 0
  private areaW = 40
  private areaH = 14
  private rulerH = 2

  get panelHeight(): number {
    return this.computeAreaH() + 3 + 1 + 2.6
  }

  private computeAreaH(): number {
    let h = this.rulerH + 4 * this.trackGap
    for (const tr of TRACKS) h += TRACK_ROWS[tr] * this.rowHeight + 0.2
    return h
  }

  onAwake(): void {
    this.areaH = this.computeAreaH()
    frameWindow(this.sceneObject, this.panelWidth, this.panelHeight, (content) => this.build(content))
  }

  private build(content: SceneObject): void {
    const W = this.panelWidth, IW = W - 3
    const col = flexBox(content, "TimelinePane", "col", W, this.panelHeight, {gap: 1, padX: 1.5, padY: 1.3, justify: FlexJustify.Start, align: FlexAlign.Center})
    const head = flexBox(col, "Header", "row", IW, 3, {gap: 1, justify: FlexJustify.Start, align: FlexAlign.Center})
    const playCell = flexChild(head, "PlayCell", 3.2, 3.2)
    button(playCell, "Btn_Play", "", 3.2, 3.2, () => this._onPlayToggle.invoke(), {shape: "Round"})
    this.playIconPlay = icon(playCell, ICON_PLAY, 1.8).getSceneObject()
    this.playIconPause = icon(playCell, ICON_PAUSE, 1.8).getSceneObject()
    this.playIconPause.enabled = false
    this.timeText = makeText(flexChild(head, "Time", 9, 3), fmtTime(this.time) + " / " + fmtTime(TIMELINE_LEN), "Subheadline", 9, 3, {align: "left"})
    makeText(flexChild(head, "Title", 8, 3), "Timeline", "Body", 8, 3, {align: "left", color: INK2})
    makeText(flexChild(head, "Help", IW - 3.2 - 9 - 8 - 3, 3), "Drag clips to move · drag the right edge to resize · × removes", "Caption", IW - 3.2 - 9 - 8 - 3, 3, {
      align: "right",
      color: INK3
    })

    const body = flexBox(col, "Body", "row", IW, this.areaH, {gap: 0.8, justify: FlexJustify.Start, align: FlexAlign.Center})
    const labels = flexChild(body, "Labels", this.labelWidth, this.areaH)
    this.areaW = IW - this.labelWidth - 0.8
    const area = flexChild(body, "Area", this.areaW, this.areaH)
    this.area = area

    // lanes, positioned by track geometry (top = +areaH/2)
    let y = this.areaH / 2 - this.rulerH - this.trackGap
    this.lanes = []
    for (const tr of TRACKS) {
      const h = TRACK_ROWS[tr] * this.rowHeight + 0.2
      const lane = so(area, "Lane_" + tr, new vec3(0, y - h / 2, 0))
      const bg = roundedRect(lane, "LaneBg", this.areaW, h, {color: new vec4(1, 1, 1, 0.1), radius: 0.8})
      this.lanes.push({track: tr, y0: y - h, y1: y, bg})
      const lab = so(labels, "Label_" + tr, new vec3(0, y - h / 2, 0))
      makeText(lab, tr, "Caption", this.labelWidth, 2, {align: "left", color: INK2})
      y -= h + this.trackGap
    }

    // ruler (tap/drag to move the playhead)
    const ruler = so(area, "Ruler", new vec3(0, this.areaH / 2 - this.rulerH / 2, 0))
    for (let s = 0; s <= TIMELINE_LEN; s += 2) {
      const tick = so(ruler, "Tick_" + s, new vec3(this.timeToX(s), 0.2, 0))
      makeText(tick, s + "s", "Caption", 3, 1.6, {color: INK3})
    }
    const rb = button(ruler, "Btn_Ruler", "", this.areaW, this.rulerH, () => {}, {style: "Ghost"})
    rb.onInitialized.add(() => {
      const it = rb.interactable
      if (!it) return
      const seek = (e: any) => {
        const p = rayToLocal(e.interactor, area.getTransform())
        if (p) this._onSeek.invoke(this.xToTime(p.x))
      }
      it.onTriggerStart.add(seek)
      it.onDragUpdate.add(seek)
    })

    this.clipLayer = so(area, "Clips", new vec3(0, 0, 0.15))
    this.playhead = so(area, "Playhead", new vec3(this.timeToX(this.time), 0, 0.4))
    roundedRect(this.playhead, "Line", 0.2, this.areaH, {color: new vec4(1, 1, 1, 0.95), radius: 0.1})
    const knob = so(this.playhead, "Knob", new vec3(0, this.areaH / 2 - 0.2, 0.05))
    roundedRect(knob, "KnobDot", 1, 1, {color: new vec4(1, 1, 1, 1), radius: 0.5})
    this.renderClips()
  }

  private timeToX(t: number): number {
    return -this.areaW / 2 + (t / TIMELINE_LEN) * this.areaW
  }

  private xToTime(x: number): number {
    return Math.max(0, Math.min(TIMELINE_LEN, ((x + this.areaW / 2) / this.areaW) * TIMELINE_LEN))
  }

  // ---------------- public API ----------------
  setClips(clips: ClipView[]): void {
    this.pendingClips = clips.map((c) => ({...c}))
    this.renderClips()
  }

  setTime(t: number): void {
    this.time = t
    if (this.playhead) this.playhead.getTransform().setLocalPosition(new vec3(this.timeToX(t), 0, 0.4))
    if (this.timeText) this.timeText.text = fmtTime(t) + " / " + fmtTime(TIMELINE_LEN)
  }

  setPlaying(on: boolean): void {
    if (this.playIconPlay) this.playIconPlay.enabled = !on
    if (this.playIconPause) this.playIconPause.enabled = on
  }

  /** Highlight clips under the playhead. */
  setActive(ids: number[]): void {
    for (const cv of this.clipVis) {
      const on = ids.indexOf(cv.view.id) >= 0
      if (cv.bg.border !== on) {
        cv.bg.border = on
        if (on) {
          cv.bg.borderType = "Color"
          cv.bg.borderColor = new vec4(1, 1, 1, 1)
          cv.bg.borderSize = 0.22
        }
      }
    }
  }

  /** Flash a lane after a drop. */
  flashTrack(track: TrackId): void {
    const lane = this.lanes.filter((l) => l.track === track)[0]
    if (!lane) return
    lane.bg.backgroundColor = new vec4(0.3, 0.3, 0.3, 0.3)
    const ev = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent
    ev.bind(() => (lane.bg.backgroundColor = new vec4(0.1, 0.1, 0.1, 0.1)))
    ev.reset(0.4)
  }

  /** Ray → {track, time} when it lands on a lane of this timeline, else null. */
  hitTest(origin: vec3, dir: vec3): {track: TrackId; time: number} | null {
    if (!this.area) return null
    const inv = this.area.getTransform().getInvertedWorldTransform()
    const lo = inv.multiplyPoint(origin), ld = inv.multiplyDirection(dir)
    if (Math.abs(ld.z) < 1e-5) return null
    const k = -lo.z / ld.z
    if (k < 0) return null
    const p = lo.add(ld.uniformScale(k))
    if (Math.abs(p.x) > this.areaW / 2 + 1 || Math.abs(p.y) > this.areaH / 2 + 1) return null
    for (const l of this.lanes) if (p.y <= l.y1 + 0.3 && p.y >= l.y0 - 0.3) return {track: l.track, time: this.xToTime(p.x)}
    return null
  }

  // ---------------- clips ----------------
  private renderClips(): void {
    if (!this.clipLayer) return
    for (let i = this.clipLayer.getChildrenCount() - 1; i >= 0; i--) this.clipLayer.getChild(i).destroy()
    this.clipVis = []
    // assign clips to sub-rows per track (greedy; overflow stacks on the last row)
    const rowEnd: {[k: string]: number[]} = {}
    for (const tr of TRACKS) rowEnd[tr] = new Array(TRACK_ROWS[tr]).fill(-1)
    const sorted = this.pendingClips.slice().sort((a, b) => a.start - b.start)
    for (const c of sorted) {
      const ends = rowEnd[c.track]
      let row = ends.findIndex((e) => e <= c.start + 1e-3)
      if (row < 0) row = ends.length - 1
      ends[row] = Math.max(ends[row], c.start + c.len)
      this.buildClip(c, row)
    }
  }

  private laneOf(track: TrackId): {y0: number; y1: number} {
    const l = this.lanes.filter((x) => x.track === track)[0]
    return l ? l : {y0: 0, y1: 0}
  }

  private buildClip(c: ClipView, row: number): void {
    const lane = this.laneOf(c.track)
    const h = this.rowHeight - 0.2
    const y = lane.y1 - 0.2 - row * this.rowHeight - h / 2
    const w = Math.max(1.2, (c.len / TIMELINE_LEN) * this.areaW)
    const root = so(this.clipLayer!, "Clip_" + c.id + "_" + c.name.replace(/ /g, ""), new vec3(this.timeToX(c.start) + w / 2, y, 0))
    const cols = TRACK_COLORS[c.track]
    const bg = roundedRect(root, "ClipBg", w, h, {colors: [cols[0], cols[1]], radius: h / 2})
    const body = button(root, "ClipBody", "", Math.max(0.6, w - 2.6), h, () => {}, {style: "Ghost"})
    body.getSceneObject().getTransform().setLocalPosition(new vec3(-1.3, 0, 0.05))
    makeText(root, c.name, "Caption", Math.max(1, w - 3), h, {align: "left", color: ON_LIGHT, z: 0.2}).getSceneObject().getTransform().setLocalPosition(new vec3(-1, 0, 0.2))
    const x = button(root, "ClipRemove_" + c.id, "", 1.3, 1.3, () => this._onClipRemove.invoke(c.id), {shape: "Round", style: "Ghost", icon: ICON_CLOSE, iconSize: 0.9})
    x.getSceneObject().getTransform().setLocalPosition(new vec3(w / 2 - 1.75, 0, 0.1))
    const rs = button(root, "ClipResize_" + c.id, "", 0.9, h, () => {}, {style: "Ghost"})
    rs.getSceneObject().getTransform().setLocalPosition(new vec3(w / 2 - 0.45, 0, 0.1))
    const grip = so(root, "ResizeGrip", new vec3(w / 2 - 0.45, 0, 0.18))
    roundedRect(grip, "Grip", 0.25, h * 0.6, {color: new vec4(ON_LIGHT.x, ON_LIGHT.y, ON_LIGHT.z, 0.5), radius: 0.12})
    const vis: ClipVis = {root, bg, view: c, row}
    this.clipVis.push(vis)
    this.wireMove(body, vis)
    this.wireResize(rs, vis)
  }

  private wireMove(b: Button, vis: ClipVis): void {
    b.onInitialized.add(() => {
      const it = b.interactable
      if (!it || !this.area) return
      let grabX = 0, start0 = 0, moved = false
      it.onDragStart.add((e) => {
        const p = rayToLocal(e.interactor, this.area!.getTransform())
        grabX = p ? p.x : 0
        start0 = vis.view.start
        moved = false
      })
      it.onDragUpdate.add((e) => {
        const p = rayToLocal(e.interactor, this.area!.getTransform())
        if (!p) return
        const dt = ((p.x - grabX) / this.areaW) * TIMELINE_LEN
        const ns = Math.max(0, Math.min(TIMELINE_LEN - vis.view.len, Math.round((start0 + dt) * 4) / 4))
        if (ns !== vis.view.start) moved = true
        vis.view.start = ns
        const w = Math.max(1.2, (vis.view.len / TIMELINE_LEN) * this.areaW)
        const pos = vis.root.getTransform().getLocalPosition()
        vis.root.getTransform().setLocalPosition(new vec3(this.timeToX(ns) + w / 2, pos.y, pos.z))
      })
      it.onDragEnd.add(() => {
        if (moved) this._onClipMove.invoke({id: vis.view.id, start: vis.view.start})
      })
    })
  }

  private wireResize(b: Button, vis: ClipVis): void {
    b.onInitialized.add(() => {
      const it = b.interactable
      if (!it || !this.area) return
      let changed = false
      it.onDragStart.add(() => (changed = false))
      it.onDragUpdate.add((e) => {
        const p = rayToLocal(e.interactor, this.area!.getTransform())
        if (!p) return
        const end = this.xToTime(p.x)
        const nl = Math.max(0.5, Math.min(TIMELINE_LEN - vis.view.start, Math.round((end - vis.view.start) * 4) / 4))
        if (nl === vis.view.len) return
        changed = true
        vis.view.len = nl
        const w = Math.max(1.2, (nl / TIMELINE_LEN) * this.areaW)
        const pos = vis.root.getTransform().getLocalPosition()
        vis.root.getTransform().setLocalPosition(new vec3(this.timeToX(vis.view.start) + w / 2, pos.y, pos.z))
        vis.bg.size = new vec2(w, vis.bg.size.y)
      })
      it.onDragEnd.add(() => {
        if (changed) this._onClipResize.invoke({id: vis.view.id, len: vis.view.len})
      })
    })
  }
}
