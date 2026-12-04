/**
 * SpecsFXCoachUI — first-run coach marks (the CapCut / Spline "one next action" pattern):
 *
 *   1  Add an effect   → points at the Effects window   (done when a clip is added)
 *   2  Preview it      → points at the timeline's Play   (done when Play is pressed)
 *   3  Record          → points at the Record pill       (done when recording starts)
 *
 * A small glass card with the step, a pulsing ring around the target, and Next / Skip. Each
 * step also finishes by itself when the user does the action. Shown once per device
 * (persistent storage); "replayTour()" shows it again.
 *
 * Owns: the card, the ring and tour progress. Must not: change app state; the app reports
 * actions through notify().
 */
import {FlexAlign, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {INK2, IRIDESCENT, button, flexBox, flexChild, makeText, roundedRect, so} from "./SpecsFXKitUI"
import {addVisual, child, torusMesh, unlitMaterial} from "./SpecsFXMeshes"

export type CoachEvent = "clip" | "play" | "record"

interface Step {
  title: string
  body: string
  target: () => SceneObject | null
  doneOn: CoachEvent
}

const STORE_KEY = "specsfx_coach_done_v1"
const W = 22
const H = 9.4

export class SpecsFXCoachUI {
  readonly root: SceneObject
  private card: SceneObject
  private ring: SceneObject
  private ringMat: Material
  private title: Text
  private body: Text
  private count: Text
  private steps: Step[]
  private index = -1
  private camera: SceneObject | null
  private t = 0
  onFinish: () => void = () => {}

  constructor(parent: SceneObject, camera: SceneObject | null, find: (name: string) => SceneObject | null) {
    this.camera = camera
    this.steps = [
      {title: "1 · Add an effect", body: "Drag an effect tile onto the timeline, or straight onto your product. A pinch adds it too.", target: () => find("Window_Left"), doneOn: "clip"},
      {title: "2 · Preview it", body: "Press Play to watch your shot.", target: () => find("Btn_Play") ?? find("Window_Timeline"), doneOn: "play"},
      {title: "3 · Record", body: "Press Record. The UI hides while it records, then the take is saved in Takes.", target: () => find("Btn_Record"), doneOn: "record"}
    ]
    this.root = so(parent, "SpecsFX_Coach")
    this.card = so(this.root, "CoachCard")
    this.card.createComponent("Component.Canvas")
    roundedRect(this.card, "CoachGlass", W, H, {color: new vec4(0.1, 0.08, 0.16, 0.88), radius: 1.6, borderColors: IRIDESCENT, borderSize: 0.25, z: -0.1})
    const col = flexBox(this.card, "CoachCol", "col", W - 2, H - 1.2, {gap: 0.4, justify: FlexJustify.Center, align: FlexAlign.Center})
    this.title = makeText(flexChild(col, "Title", W - 2, 2.4), "", "Headline2", W - 2, 2.4, {align: "left"})
    this.body = makeText(flexChild(col, "Body", W - 2, 3.2), "", "Body", W - 2, 3.2, {align: "left", wrap: true, color: INK2})
    const row = flexBox(flexChild(col, "BtnRow", W - 2, 2.8), "Btns", "row", W - 2, 2.8, {gap: 0.8, justify: FlexJustify.End, align: FlexAlign.Center})
    this.count = makeText(flexChild(row, "Count", 6, 2.4), "", "Caption", 6, 2.4, {align: "left", color: INK2})
    button(flexChild(row, "SkipCell", 6, 2.8), "Btn_CoachSkip", "Skip tour", 6, 2.6, () => this.finish(), {shape: "Capsule", style: "Ghost", role: "Caption"})
    button(flexChild(row, "NextCell", 6, 2.8), "Btn_CoachNext", "Next", 6, 2.6, () => this.next(), {shape: "Capsule", style: "Primary", role: "Subheadline"})
    this.ringMat = unlitMaterial(new vec4(1, 0.95, 0.6, 0.9), {twoSided: true})
    this.ring = child(this.root, "CoachRing")
    addVisual(this.ring, torusMesh(1, 0.06, 8, 48), this.ringMat)
    this.root.enabled = false
  }

  /** Tests set this so the tour doesn't cover the windows they drive (UX01 starts it explicitly). */
  static suppressed = false

  static get done(): boolean {
    if (SpecsFXCoachUI.suppressed) return true
    try {
      return global.persistentStorageSystem.store.getBool(STORE_KEY)
    } catch (e) {
      return false
    }
  }

  get active(): boolean {
    return this.index >= 0
  }

  get stepIndex(): number {
    return this.index
  }

  /** Start the tour (first run, or "replay"). */
  start(): void {
    this.index = -1
    this.root.enabled = true
    this.next()
  }

  /** The app reports what the user did; the matching step completes. */
  notify(e: CoachEvent): void {
    if (this.index < 0) return
    if (this.steps[this.index].doneOn === e) this.next()
  }

  next(): void {
    this.index++
    if (this.index >= this.steps.length) {
      this.finish()
      return
    }
    const s = this.steps[this.index]
    this.title.text = s.title
    this.body.text = s.body
    this.count.text = this.index + 1 + " of " + this.steps.length
    this.place()
  }

  finish(): void {
    this.index = -1
    this.root.enabled = false
    try {
      global.persistentStorageSystem.store.putBool(STORE_KEY, true)
    } catch (e) {
      // storage unavailable in some preview setups: the tour just shows again next time
    }
    this.onFinish()
  }

  /** Card in front of the viewer (low, centred, always in view); the ring marks the target. */
  private place(): void {
    const tgt = this.steps[this.index].target()
    const camT = this.camera ? this.camera.getTransform() : null
    const cam = camT ? camT.getWorldPosition() : vec3.zero()
    const fwd = camT ? camT.back.uniformScale(1) : new vec3(0, 0, -1) // camera looks down -Z: back = -forward
    const flat = new vec3(fwd.x, 0, fwd.z).normalize()
    const p = cam.add(flat.uniformScale(55)).add(new vec3(0, -13, 0))
    this.card.getTransform().setWorldPosition(p)
    this.card.getTransform().setWorldRotation(quat.lookAt(cam.sub(p).normalize(), vec3.up()))
    if (!tgt) {
      this.ring.enabled = false
      return
    }
    const tp = tgt.getTransform().getWorldPosition()
    const toCam = cam.sub(tp).normalize()
    this.ring.enabled = true
    const rp = tp.add(toCam.uniformScale(1.2))
    this.ring.getTransform().setWorldPosition(rp)
    this.ring.getTransform().setWorldRotation(quat.lookAt(toCam, vec3.up()).multiply(quat.fromEulerAngles(Math.PI / 2, 0, 0)))
    this.ringTargetSize = tgt.name === "Window_Left" ? 9 : 3.2
  }

  private ringTargetSize = 3

  /** Call every frame: pulses the ring. */
  update(dt: number): void {
    if (this.index < 0 || !this.ring.enabled) return
    this.t += dt
    const k = this.ringTargetSize * (1 + 0.12 * Math.sin(this.t * 5))
    this.ring.getTransform().setWorldScale(new vec3(k, k, k))
    this.ringMat.mainPass.baseColor = new vec4(1, 0.95, 0.6, 0.55 + 0.35 * (0.5 + 0.5 * Math.sin(this.t * 5)))
  }
}
