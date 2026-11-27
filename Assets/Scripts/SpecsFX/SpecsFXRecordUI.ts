/**
 * SpecsFXRecordUI — the "Record take" moments, placed in front of you when a take starts:
 *  - a big 3 · 2 · 1 countdown,
 *  - a REC bar with a red progress fill over the 12 s take (plus a red outline around the view),
 *  - the end card: a still of the shot, "Take N · 12 s · 16:9", and Replay / Send to library.
 *
 * Passive view: built at runtime by SpecsFXApp; taps flow out through the callbacks.
 */
import {FlexAlign, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {button, flexBox, flexChild, icon, makeText, roundedRect, so} from "./SpecsFXKitUI"
import {addVisual, boxMesh, child, unlitMaterial} from "./SpecsFXMeshes"

const ICON_REPLAY = requireAsset("../../Icons/play_arrow.png") as Texture
const ICON_UPLOAD = requireAsset("../../Icons/cloud_upload.png") as Texture
const ICON_CLOSE = requireAsset("../../Icons/close.png") as Texture
const RED = new vec4(1, 0.36, 0.42, 1)

export class SpecsFXRecordUI {
  readonly root: SceneObject
  private countText: Text
  private countObj: SceneObject
  private recObj: SceneObject
  private recText: Text
  private fill: SceneObject
  private outline: SceneObject
  private card: SceneObject | null = null
  onReplay: () => void = () => {}
  onSend: () => void = () => {}
  onClose: () => void = () => {}

  constructor() {
    this.root = global.scene.createSceneObject("SpecsFX_RecordUI")
    this.root.createComponent("Component.Canvas")
    // countdown
    this.countObj = so(this.root, "Countdown", new vec3(0, 0, 0))
    roundedRect(this.countObj, "CountBg", 12, 12, {colors: ["#ff6b7a", "#b06ae0"], alpha: 0.55, radius: 6, borderColors: ["#ffd1ec", "#b8ecff"]})
    this.countText = makeText(this.countObj, "3", "Title1", 12, 12)
    this.countText.size = this.countText.size * 2.2
    // REC bar (top of view)
    this.recObj = so(this.root, "RecBar", new vec3(0, 13, 0))
    roundedRect(this.recObj, "RecBg", 26, 4, {color: new vec4(0.15, 0.1, 0.14, 0.55), radius: 2, borderColors: ["#ff6b7a", "#ffd1ec"]})
    this.recText = makeText(this.recObj, "● REC 0.0 s / 12 s", "Caption", 24, 2, {color: RED})
    this.recText.getSceneObject().getTransform().setLocalPosition(new vec3(0, 0.6, 0.1))
    const track = child(this.recObj, "ProgressTrack", new vec3(0, -1.1, 0.1))
    addVisual(track, boxMesh(22, 0.5, 0.05), unlitMaterial(new vec4(1, 1, 1, 0.25)))
    this.fill = child(this.recObj, "ProgressFill", new vec3(-11, -1.1, 0.15))
    addVisual(child(this.fill, "Bar", new vec3(0.5, 0, 0)), boxMesh(1, 0.55, 0.06), unlitMaterial(RED))
    // red outline around the shot (the "camera frame" while recording)
    this.outline = child(this.root, "RecOutline", new vec3(0, 0, -2))
    const mat = unlitMaterial(RED)
    const W = 56, H = 32, t = 0.35
    for (const [x, y, w, h] of [[0, H / 2, W, t], [0, -H / 2, W, t], [-W / 2, 0, t, H], [W / 2, 0, t, H]]) addVisual(child(this.outline, "Edge", new vec3(x, y, 0)), boxMesh(w, h, 0.05), mat)
    this.hideAll()
  }

  /** Put the HUD ~60 cm in front of the viewer, facing them (world-locked so its buttons are easy to pinch). */
  placeInFront(cam: Transform): void {
    const eye = cam.getWorldPosition()
    const fwd = cam.forward.uniformScale(-1)
    const flat = new vec3(fwd.x, Math.max(-0.35, Math.min(0.2, fwd.y)), fwd.z).normalize()
    const pos = eye.add(flat.uniformScale(62))
    const t = this.root.getTransform()
    t.setWorldPosition(pos)
    t.setWorldRotation(quat.lookAt(eye.sub(pos).normalize(), new vec3(0, 1, 0)))
  }

  hideAll(): void {
    this.countObj.enabled = false
    this.recObj.enabled = false
    this.outline.enabled = false
    if (this.card) this.card.enabled = false
  }

  showCount(n: number): void {
    this.hideAll()
    this.root.enabled = true
    this.countObj.enabled = true
    this.countText.text = String(n)
  }

  /** During the take: REC bar + red outline — both stay hidden in a clean take, so the recording is only the shot. */
  showRecording(on: boolean, clean = false): void {
    this.countObj.enabled = false
    this.recObj.enabled = on && !clean
    this.outline.enabled = on && !clean
  }

  setProgress(t: number, len: number): void {
    const p = Math.max(0, Math.min(1, t / len))
    this.fill.getTransform().setLocalScale(new vec3(Math.max(0.001, p * 22), 1, 1))
    this.recText.text = "● REC " + t.toFixed(1) + " s / " + len + " s"
  }

  /** End card: still + title + Replay / Send to library. */
  showCard(title: string, meta: string, still: Texture | null): void {
    this.hideAll()
    if (this.card) this.card.destroy()
    const W = 34, H = 15
    const c = (this.card = so(this.root, "TakeCard", new vec3(0, -2, 0)))
    roundedRect(c, "CardBg", W, H, {colors: ["#5a4a8a", "#3d5f8a"], alpha: 0.6, radius: 2.2, borderColors: ["#ffd1ec", "#d9ccff", "#b8ecff"]})
    const row = flexBox(c, "CardRow", "row", W - 2, H - 2, {gap: 1, justify: FlexJustify.Start, align: FlexAlign.Center})
    row.getTransform().setLocalPosition(new vec3(0, 0, 0.15))
    const thumbCell = flexChild(row, "Thumb", 16, 9)
    roundedRect(thumbCell, "ThumbBg", 16, 9, {colors: ["#ffd1ec", "#b8ecff"], radius: 1})
    if (still) {
      const img = icon(thumbCell, still, 1, new vec3(0, 0, 0.1))
      img.getSceneObject().getTransform().setLocalScale(new vec3(15.4, 8.66, 1))
    } else makeText(thumbCell, "▶ take", "Headline2", 16, 9, {color: new vec4(0.17, 0.145, 0.19, 1), z: 0.1})
    const col = flexBox(flexChild(row, "Info", W - 2 - 16 - 1, H - 2), "InfoCol", "col", W - 2 - 16 - 1, H - 2, {gap: 0.6, justify: FlexJustify.Center, align: FlexAlign.Start})
    const IW = W - 2 - 16 - 1
    makeText(flexChild(col, "Title", IW, 2.4), title, "Headline2", IW, 2.4, {align: "left"})
    makeText(flexChild(col, "Meta", IW, 2), meta, "Caption", IW, 2, {align: "left", color: new vec4(1, 1, 1, 0.75)})
    button(flexChild(col, "Replay", IW, 3), "Btn_TakeReplay", "Replay", IW, 2.8, () => this.onReplay(), {shape: "Capsule", icon: ICON_REPLAY, role: "Caption", iconSize: 1.4})
    button(flexChild(col, "Send", IW, 3), "Btn_TakeSend", "Send to library", IW, 2.8, () => this.onSend(), {shape: "Capsule", style: "Primary", icon: ICON_UPLOAD, role: "Caption", iconSize: 1.4})
    const close = so(c, "CloseCell", new vec3(W / 2 - 1.6, H / 2 - 1.6, 0.2))
    button(close, "Btn_TakeClose", "", 2.2, 2.2, () => this.onClose(), {shape: "Round", style: "Ghost", icon: ICON_CLOSE, iconSize: 1.1})
    this.root.enabled = true
  }

  get cardVisible(): boolean {
    return !!this.card && this.card.enabled
  }
}
