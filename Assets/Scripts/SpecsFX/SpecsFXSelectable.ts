/**
 * SpecsFXSelectable — makes any studio object selectable and manipulable with
 * SIK: a box collider + Interactable + InteractableManipulation (one-hand drag
 * to move, two-hand to rotate/scale — two-handed scaling is "feel unproven").
 * A selected object shows a handle frame (edge bars, corner handles, rotation
 * ring). Scale/rotation sliders in the Product tab act on the current selection.
 *
 * Owns: collider/interactable setup and the selection-frame visual for one object.
 * Must not: decide what selection means — it reports to the `onSelect` callback.
 */
import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {InteractableManipulation} from "SpectaclesInteractionKit.lspkg/Components/Interaction/InteractableManipulation/InteractableManipulation"
import {addVisual, boxMesh, child, sphereMesh, torusMesh, unlitMaterial} from "./SpecsFXMeshes"
import {hexToVec4} from "./SpecsFXData"

export interface SelectableOptions {
  /** collider size in cm (local, unit-scale root) */
  size: vec3
  /** collider centre offset in cm */
  center?: vec3
  canTranslate?: boolean
  canRotate?: boolean
  canScale?: boolean
  /** constrain translation to the horizontal plane (for table-top objects) */
  lockY?: boolean
}

/** Scale range for the Scale slider and two-hand pinch, relative to the authored scale. */
export const SCALE_MIN = 0.25
export const SCALE_MAX = 3

let frameMat: Material | null = null
let lockMat: Material | null = null
let handleMat: Material | null = null

export class SpecsFXSelectable {
  readonly root: SceneObject
  readonly label: string
  readonly interactable: Interactable
  readonly manipulation: InteractableManipulation
  private frame: SceneObject
  private baseScale: vec3
  private baseRotation: quat
  private size: vec3
  private center: vec3
  private hovered = false
  private hitHolder: SceneObject
  private collider: ColliderComponent
  private lockedFlag = false
  private pinPos: vec3 = vec3.zero()
  private pinRot: quat = quat.quatIdentity()
  private pinScale: vec3 = vec3.one()

  constructor(root: SceneObject, label: string, opts: SelectableOptions, onSelect: (s: SpecsFXSelectable) => void) {
    this.root = root
    this.label = label
    this.size = opts.size
    this.center = opts.center ?? vec3.zero()
    this.baseScale = root.getTransform().getLocalScale()
    this.baseRotation = root.getTransform().getLocalRotation()

    // collider on a child holder so it can be re-centred / resized later (e.g. text blocks)
    this.hitHolder = child(root, label + "_Hit", this.center)
    this.collider = this.hitHolder.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = opts.size
    this.collider.shape = shape
    this.collider.fitVisual = false

    this.interactable = root.createComponent(Interactable.getTypeName()) as Interactable
    this.manipulation = root.createComponent(InteractableManipulation.getTypeName()) as InteractableManipulation
    this.manipulation.setCanTranslate(opts.canTranslate ?? true)
    this.manipulation.setCanRotate(opts.canRotate ?? true)
    this.manipulation.setCanScale(opts.canScale ?? true)
    if (opts.lockY) this.manipulation.enableYTranslation = false
    // keep two-hand pinch scaling in the same range as the Scale slider (0.25–3×)
    this.manipulation.minimumScaleFactor = SCALE_MIN
    this.manipulation.maximumScaleFactor = SCALE_MAX

    this.interactable.onTriggerStart.add(() => onSelect(this))
    this.interactable.onHoverEnter.add(() => {
      this.hovered = true
      this.refreshFrame(false)
    })
    this.interactable.onHoverExit.add(() => {
      this.hovered = false
      this.refreshFrame(false)
    })

    this.frame = this.buildFrame()
    this.frame.enabled = false
  }

  private selectedFlag = false

  setSelected(on: boolean): void {
    this.selectedFlag = on
    this.refreshFrame(on)
  }

  private refreshFrame(_: boolean): void {
    if (isNull(this.frame)) return
    this.frame.enabled = this.selectedFlag || this.hovered
  }

  // ---------------- lock ----------------
  get locked(): boolean {
    return this.lockedFlag
  }

  /**
   * Lock in place: no grabbing / slider changes, and the object keeps its world pose even when
   * its parent moves (e.g. effects stay put while the product is dragged). Still selectable.
   */
  setLocked(on: boolean): void {
    this.lockedFlag = on
    this.manipulation.enabled = !on
    if (on) {
      const t = this.root.getTransform()
      this.pinPos = t.getWorldPosition()
      this.pinRot = t.getWorldRotation()
      this.pinScale = t.getWorldScale()
    }
    this.rebuildFrame()
  }

  /** Re-apply the pinned world pose (call every frame for locked objects). */
  enforceLock(): void {
    if (!this.lockedFlag) return
    const t = this.root.getTransform()
    if (t.getWorldPosition().distance(this.pinPos) > 0.01) t.setWorldPosition(this.pinPos)
    t.setWorldRotation(this.pinRot)
    t.setWorldScale(this.pinScale)
  }

  /** Resize / re-centre the grab box (and its selection frame), in the root's local cm. */
  resize(size: vec3, center: vec3): void {
    this.size = size
    this.center = center
    this.hitHolder.getTransform().setLocalPosition(center)
    const shape = Shape.createBoxShape()
    shape.size = size
    this.collider.shape = shape
    this.rebuildFrame()
  }

  private rebuildFrame(): void {
    const was = this.frame && !isNull(this.frame) ? this.frame.enabled : false
    if (this.frame && !isNull(this.frame)) this.frame.destroy()
    this.frame = this.buildFrame()
    this.frame.enabled = was || this.selectedFlag || this.hovered
  }

  /** Slider-driven uniform scale, 0.25..3 relative to the authored scale. */
  setScaleFactor(f: number): void {
    if (this.lockedFlag) return
    const s = this.baseScale.uniformScale(f)
    this.root.getTransform().setLocalScale(s)
  }

  getScaleFactor(): number {
    const cur = this.root.getTransform().getLocalScale()
    return this.baseScale.x !== 0 ? cur.x / this.baseScale.x : 1
  }

  /** Slider-driven yaw in degrees relative to the authored rotation. */
  setYawDeg(deg: number): void {
    if (this.lockedFlag) return
    const q = this.baseRotation.multiply(quat.fromEulerAngles(0, (deg * Math.PI) / 180, 0))
    this.root.getTransform().setLocalRotation(q)
  }

  getYawDeg(): number {
    const cur = this.root.getTransform().getLocalRotation()
    const rel = this.baseRotation.invert().multiply(cur)
    return Math.round((rel.toEulerAngles().y * 180) / Math.PI)
  }

  private buildFrame(): SceneObject {
    if (!frameMat) frameMat = unlitMaterial(new vec4(1, 1, 1, 0.9))
    if (!lockMat) lockMat = unlitMaterial(hexToVec4("#ff8fb8"))
    const edgeMat = this.lockedFlag ? lockMat : frameMat
    if (!handleMat) handleMat = unlitMaterial(hexToVec4("#FFFC00"))
    const f = child(this.root, this.label + "_HandleFrame", this.center)
    const hx = this.size.x / 2 + 0.6, hy = this.size.y / 2 + 0.6, hz = this.size.z / 2 + 0.6
    const t = 0.25
    const bars: [vec3, vec3][] = []
    for (const sy of [-1, 1]) for (const sz of [-1, 1]) bars.push([new vec3(0, sy * hy, sz * hz), new vec3(hx * 2, t, t)])
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bars.push([new vec3(sx * hx, 0, sz * hz), new vec3(t, hy * 2, t)])
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) bars.push([new vec3(sx * hx, sy * hy, 0), new vec3(t, t, hz * 2)])
    let i = 0
    for (const b of bars) {
      const o = child(f, "Edge" + i++, b[0])
      addVisual(o, boxMesh(b[1].x, b[1].y, b[1].z), edgeMat)
    }
    // corner scale handles (top corners)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const o = child(f, "ScaleHandle", new vec3(sx * hx, hy, sz * hz))
      addVisual(o, sphereMesh(0.9), handleMat)
    }
    // rotation ring at the base + move handle on top
    const ring = child(f, "RotateRing", new vec3(0, -hy, 0))
    addVisual(ring, torusMesh(Math.max(hx, hz) + 2, 0.3), frameMat)
    const grip = child(f, "MoveHandle", new vec3(0, hy + 2.2, 0))
    addVisual(grip, boxMesh(5, 0.8, 0.8), handleMat)
    return f
  }
}
