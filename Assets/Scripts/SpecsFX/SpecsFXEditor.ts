/**
 * SpecsFXEditor — the editing layer a Blender / Unity / After Effects user expects, adapted to SPECS:
 *
 *  - Undo / redo: object moves (hand drag, gizmo, sliders), delete, duplicate, eye / lock, and
 *    timeline + set edits (clips, backdrop, lights). Slider bursts coalesce into one step.
 *  - Delete: effects lose their clips (undoable); duplicated props are removed; set pieces
 *    (product, camera, lights, backdrop) are hidden with the eye instead, never destroyed.
 *  - Duplicate: copies the product (or a prop) as a new selectable prop beside it.
 *  - Viewport shading: Lit → Solid → Wire (SpecsFXShading).
 *  - Outliner: every object with select, eye and lock.
 *  - Ghost guide: grab to move it out of the way; Guide toggle hides it and its idle chatter
 *    (suggestion cards from Rate my shot / Ask Spec still show).
 *  - Panels toggle: tuck every window away and bring it back as it was.
 *  - Clean take: the user's choice whether Record hides the UI (default on).
 *
 * Owns: undo stacks, props, edit toggles, the edit bar + outliner views.
 * Must not: own domain state (SpecsFXState) or selection rules (SpecsFXApp.select).
 */
import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {InteractableManipulation} from "SpectaclesInteractionKit.lspkg/Components/Interaction/InteractableManipulation/InteractableManipulation"
import {presetLibs} from "./SpecsFXData"
import {Clip} from "./SpecsFXState"
import {EditAction, SpecsFXEditBarUI} from "./SpecsFXEditBarUI"
import {OutlinerRow, SpecsFXOutlinerUI} from "./SpecsFXOutlinerUI"
import {SHADING_MODES, ShadingMode, SpecsFXShading} from "./SpecsFXShading"
import {SpecsFXSelectable} from "./SpecsFXSelectable"
import {child} from "./SpecsFXMeshes"
import {sfxLog} from "./SpecsFXLog"

/** What the editor needs from the app (SpecsFXApp satisfies this structurally). */
export interface EditorHost {
  readonly state: any
  readonly studio: any
  readonly lights: any
  readonly effects: any
  readonly guide: any
  readonly pills: any
  readonly floatInRoots: SceneObject[]
  readonly ghost: SceneObject
  readonly mainCamera: SceneObject
  readonly realBar: any
  readonly realWorld: boolean
  readonly selection: SpecsFXSelectable | null
  readonly selectables: SpecsFXSelectable[]
  select(s: SpecsFXSelectable): void
  deselect(): void
  registerSelectable(s: SpecsFXSelectable): void
  setLocked(label: string, on: boolean): boolean
  afterEdit(): void
  notify(msg: string): void
  setGhostBase(local: vec3): void
}

interface Pose {
  pos: vec3
  rot: quat
  scale: vec3
}

interface Entry {
  label: string
  key: string
  at: number
  undo: () => void
  redo: () => void
}

interface SetSnapshot {
  clips: Clip[]
  backdrop: string
  key: number
  fill: number
  rim: number
  rimColor: number
}

const MAX_UNDO = 60
const COALESCE_SEC = 1.5

function poseOf(o: SceneObject): Pose {
  const t = o.getTransform()
  return {pos: t.getLocalPosition(), rot: t.getLocalRotation(), scale: t.getLocalScale()}
}

function samePose(a: Pose, b: Pose): boolean {
  return a.pos.distance(b.pos) < 0.01 && a.scale.distance(b.scale) < 0.0005 && Math.abs(a.rot.dot(b.rot)) > 0.99999
}

function applyPose(o: SceneObject, p: Pose): void {
  const t = o.getTransform()
  t.setLocalPosition(p.pos)
  t.setLocalRotation(p.rot)
  t.setLocalScale(p.scale)
}

/** Human name for a selectable label. */
export function niceName(label: string): string {
  if (label === "SpecsFX_Product") return "Product"
  if (label === "VirtualCamera") return "Camera"
  if (label === "VFX_Emitter") return "VFX emitter"
  if (label.indexOf("Light_") === 0) return label.substring(6) + " light"
  if (label.indexOf("FX_text_") === 0) return "Text " + label.substring(8)
  if (label.indexOf("FX_") === 0) return label.charAt(3).toUpperCase() + label.substring(4).replace("_", " ")
  return label
}

export class SpecsFXEditor {
  readonly bar: SpecsFXEditBarUI
  readonly outliner: SpecsFXOutlinerUI
  readonly shading = new SpecsFXShading()
  private host: EditorHost
  private undoStack: Entry[] = []
  private redoStack: Entry[] = []
  private dragStart: {[label: string]: Pose} = {}
  private props: SpecsFXSelectable[] = []
  private removed: {[label: string]: boolean} = {}
  private propCount = 0
  /** Record hides the UI (true) or keeps it (false) */
  cleanTake = true
  guideOn = true
  panelsOn = true
  private panelSaved: {windows: boolean[]; pills: boolean; outliner: boolean} | null = null
  private chromeSaved: {bar: boolean; outliner: boolean} | null = null
  private ghostManip: InteractableManipulation | null = null
  private ghostHeld = false
  private shown = false

  constructor(host: EditorHost, parent: SceneObject) {
    this.host = host
    this.bar = new SpecsFXEditBarUI(parent)
    this.bar.onAction = (a) => this.action(a)
    this.bar.setVisible(false)
    this.outliner = new SpecsFXOutlinerUI(parent)
    this.outliner.onSelect = (id) => this.selectById(id)
    this.outliner.onEye = (id) => this.toggleVisible(id)
    this.outliner.onLock = (id) => this.toggleLock(id)
    for (const s of host.selectables) this.watch(s)
    // keep shading applied across product swaps
    const studio = host.studio
    const origSetProduct = studio.setProduct.bind(studio)
    studio.setProduct = (id: string) => {
      const m = this.shading.mode
      this.shading.restore()
      origSetProduct(id)
      if (m !== "rendered") this.applyShading(m)
    }
    // Guide off: drop the ghost's idle lines, keep answers that carry suggestion cards
    const guide = host.guide
    const origSay = guide.say.bind(guide)
    guide.say = (who: string, msg: string, cards: string[]) => {
      if (!this.guideOn && (!cards || cards.length === 0)) return
      origSay(who, msg, cards)
    }
    this.makeGhostGrabbable()
    this.refresh()
  }

  // ---------------- lifecycle / layout ----------------
  /** Show the edit bar (after the product is placed) and place it for the current mode. */
  show(): void {
    this.shown = true
    if (!this.chromeSaved) this.bar.setVisible(true)
    this.layout()
    this.refresh()
  }

  /** Place the bar and outliner: studio = fixed spots facing you; real world = beside the toolbar. */
  layout(): void {
    const cam = this.host.mainCamera ? this.host.mainCamera.getTransform().getWorldPosition() : vec3.zero()
    let barPos: vec3, outPos: vec3
    const rb = this.host.realWorld && this.host.realBar ? this.host.realBar.root : null
    if (rb && rb.enabled) {
      const t = rb.getTransform()
      barPos = t.getWorldPosition().add(t.up.uniformScale(15.5))
      outPos = t.getWorldPosition().add(t.right.uniformScale(36)).add(t.up.uniformScale(12))
    } else {
      barPos = new vec3(0, 24, -66)
      outPos = new vec3(54, -6, -50)
    }
    for (const [o, p] of [[this.bar.root, barPos], [this.outliner.root, outPos]] as [SceneObject, vec3][]) {
      const t = o.getTransform()
      t.setWorldPosition(p)
      t.setWorldRotation(quat.lookAt(cam.sub(p).normalize(), vec3.up()))
    }
  }

  get barShown(): boolean {
    return this.shown
  }

  // ---------------- toolbar ----------------
  action(a: EditAction): void {
    if (a === "undo") this.undo()
    else if (a === "redo") this.redo()
    else if (a === "duplicate") this.duplicateSelected()
    else if (a === "delete") this.deleteSelected()
    else if (a === "shading") this.cycleShading()
    else if (a === "outliner") this.setOutliner(!this.outliner.visible)
    else if (a === "panels") this.setPanels(!this.panelsOn)
    else if (a === "guide") this.setGuide(!this.guideOn)
    else if (a === "clean") this.setCleanTakePref(!this.cleanTake)
    this.refresh()
  }

  private status(msg: string): void {
    this.bar.setStatus(msg)
    sfxLog("Edit", msg)
  }

  /** Sync button states and the outliner rows. */
  refresh(): void {
    this.bar.setState({
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      shading: this.shading.mode,
      outliner: this.outliner.visible,
      panels: this.panelsOn,
      guide: this.guideOn,
      clean: this.cleanTake
    })
    if (this.outliner.visible) this.outliner.setRows(this.rows())
  }

  // ---------------- undo / redo ----------------
  get undoCount(): number {
    return this.undoStack.length
  }

  get redoCount(): number {
    return this.redoStack.length
  }

  get lastUndoLabel(): string {
    const e = this.undoStack[this.undoStack.length - 1]
    return e ? e.label : ""
  }

  private push(e: Entry): void {
    this.undoStack.push(e)
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift()
    this.redoStack = []
    this.refresh()
  }

  /** True when the top entry has the same coalesce key and is recent (it gets refreshed). */
  private coalesce(key: string): boolean {
    const top = this.undoStack[this.undoStack.length - 1]
    if (key && top && top.key === key && getTime() - top.at < COALESCE_SEC && this.redoStack.length === 0) {
      top.at = getTime()
      return true
    }
    return false
  }

  undo(): void {
    const e = this.undoStack.pop()
    if (!e) {
      this.status("Nothing to undo")
      return
    }
    e.undo()
    this.redoStack.push(e)
    this.host.afterEdit()
    this.status("Undid: " + e.label)
    this.refresh()
  }

  redo(): void {
    const e = this.redoStack.pop()
    if (!e) {
      this.status("Nothing to redo")
      return
    }
    e.redo()
    this.undoStack.push(e)
    this.host.afterEdit()
    this.status("Redid: " + e.label)
    this.refresh()
  }

  /** Record a pose change of `sel` that already happened, from `before`. `after` is read lazily at undo. */
  private pushPose(sel: SpecsFXSelectable, before: Pose, label: string, key: string = ""): void {
    let after: Pose | null = null
    this.push({
      label,
      key,
      at: getTime(),
      undo: () => {
        after = poseOf(sel.root)
        applyPose(sel.root, before)
      },
      redo: () => {
        if (after) applyPose(sel.root, after)
      }
    })
  }

  /** Watch hand manipulation (SIK drag / two-hand) of a selectable for undo. */
  watch(sel: SpecsFXSelectable): void {
    sel.manipulation.onManipulationStart.add(() => this.beginPose(sel))
    sel.manipulation.onManipulationEnd.add(() => this.endPose(sel, "move " + niceName(sel.label)))
  }

  beginPose(sel: SpecsFXSelectable | null): void {
    if (sel) this.dragStart[sel.label] = poseOf(sel.root)
  }

  endPose(sel: SpecsFXSelectable | null, label: string): void {
    if (!sel) return
    const before = this.dragStart[sel.label]
    delete this.dragStart[sel.label]
    if (!before || samePose(before, poseOf(sel.root))) return
    this.pushPose(sel, before, label)
  }

  /** Call BEFORE a slider / API changes the selection's pose (bursts coalesce). */
  notePose(sel: SpecsFXSelectable, what: string): void {
    const key = what + ":" + sel.label
    if (this.coalesce(key)) return
    this.pushPose(sel, poseOf(sel.root), what + " " + niceName(sel.label), key)
  }

  private snapshot(): SetSnapshot {
    const s = this.host.state
    return {clips: s.clips.map((c: Clip) => ({...c})), backdrop: s.backdrop, key: s.key, fill: s.fill, rim: s.rim, rimColor: s.rimColor}
  }

  private restoreSnapshot(snap: SetSnapshot): void {
    const s = this.host.state
    s.clips = snap.clips.map((c) => ({...c}))
    s.backdrop = snap.backdrop
    s.key = snap.key
    s.fill = snap.fill
    s.rim = snap.rim
    s.rimColor = snap.rimColor
    s.emit("clips")
    s.emit("backdrop")
    s.emit("lights")
  }

  /** Call BEFORE a timeline / set edit (clips, backdrop, lights, templates). */
  noteSet(label: string, key: string = ""): void {
    if (this.coalesce(key)) return
    const before = this.snapshot()
    let after: SetSnapshot | null = null
    this.push({
      label,
      key,
      at: getTime(),
      undo: () => {
        after = this.snapshot()
        this.restoreSnapshot(before)
      },
      redo: () => {
        if (after) this.restoreSnapshot(after)
      }
    })
  }

  // ---------------- delete / duplicate ----------------
  private isProp(sel: SpecsFXSelectable): boolean {
    return this.props.indexOf(sel) > -1
  }

  deleteSelected(): void {
    const sel = this.host.selection
    if (!sel) {
      this.status("Select something to delete")
      return
    }
    const name = niceName(sel.label)
    if (this.isProp(sel)) {
      this.setRemoved(sel, true)
      this.push({label: "delete " + name, key: "", at: getTime(), undo: () => this.setRemoved(sel, false), redo: () => this.setRemoved(sel, true)})
      this.status("Deleted " + name + " · Undo brings it back")
      return
    }
    if (sel.label.indexOf("FX_") === 0) {
      const lib = sel.label.substring(3)
      const s = this.host.state
      const keep = s.clips.filter((c: Clip) => presetLibs(c.pid).indexOf(lib) < 0)
      if (keep.length === s.clips.length) {
        this.status(name + " has no clips · use the eye to hide it")
        return
      }
      this.noteSet("delete " + name)
      s.clips = keep
      s.emit("clips")
      this.host.deselect()
      this.status("Deleted " + name + " (its clips) · Undo brings it back")
      return
    }
    this.status(name + " is part of the set · hide it with the eye")
    this.setOutliner(true)
  }

  private setRemoved(sel: SpecsFXSelectable, on: boolean): void {
    this.removed[sel.label] = on
    sel.root.enabled = !on
    if (on && this.host.selection === sel) this.host.deselect()
    this.refresh()
  }

  /** The visible mesh root of the product or a prop. */
  private meshOf(sel: SpecsFXSelectable): SceneObject | null {
    if (this.isProp(sel)) return sel.root.getChild(0)
    if (sel.label !== "SpecsFX_Product") return null
    const st = this.host.studio
    for (const o of [st.productSerum, st.productCan, st.productPerfume, st.productPhoto] as SceneObject[]) if (o && o.enabled) return o
    return null
  }

  duplicateSelected(): SpecsFXSelectable | null {
    const src = this.host.selection ?? this.host.selectables.filter((x) => x.label === "SpecsFX_Product")[0]
    const mesh = src ? this.meshOf(src) : null
    if (!src || !mesh) {
      this.status("Copy works on the product and props")
      return null
    }
    const n = ++this.propCount
    const root = global.scene.createSceneObject("Prop_" + n)
    root.setParent(this.host.studio.product.getParent())
    const st = src.root.getTransform(), rt = root.getTransform()
    rt.setWorldPosition(st.getWorldPosition())
    rt.setWorldRotation(st.getWorldRotation())
    rt.setWorldScale(st.getWorldScale())
    const copy = root.copyWholeHierarchy(mesh)
    copy.name = "Mesh"
    copy.enabled = true
    const mt = mesh.getTransform(), ct = copy.getTransform()
    ct.setWorldPosition(mt.getWorldPosition())
    ct.setWorldRotation(mt.getWorldRotation())
    ct.setWorldScale(mt.getWorldScale())
    // beside the source, toward your right
    const cam = this.host.mainCamera ? this.host.mainCamera.getTransform() : null
    let right = cam ? cam.right : vec3.right()
    right = new vec3(right.x, 0, right.z).normalize()
    rt.setWorldPosition(rt.getWorldPosition().add(right.uniformScale(src.boundsRadius() * 1.1 + 4)))
    const sel = new SpecsFXSelectable(root, "Prop " + n, {size: new vec3(16, 27, 16), center: new vec3(0, 13.5, 0), lockY: true}, (s) => this.host.select(s))
    this.props.push(sel)
    this.host.registerSelectable(sel)
    this.watch(sel)
    if (this.shading.mode !== "rendered") this.applyShading(this.shading.mode)
    this.host.select(sel)
    this.push({label: "copy " + niceName(src.label), key: "", at: getTime(), undo: () => this.setRemoved(sel, true), redo: () => this.setRemoved(sel, false)})
    this.status("Copied " + niceName(src.label) + " → " + sel.label)
    return sel
  }

  /** Live props (duplicates that are not deleted). */
  get liveProps(): SpecsFXSelectable[] {
    return this.props.filter((p) => !this.removed[p.label])
  }

  // ---------------- shading ----------------
  private shadingRoots(): SceneObject[] {
    const st = this.host.studio
    return [st.productMotion, st.backdrop, ...this.liveProps.map((p) => p.root)]
  }

  applyShading(m: ShadingMode): void {
    this.shading.setMode(m, this.shadingRoots())
    this.refresh()
  }

  cycleShading(): void {
    const next = SHADING_MODES[(SHADING_MODES.indexOf(this.shading.mode) + 1) % SHADING_MODES.length]
    this.applyShading(next)
    this.status(next === "rendered" ? "Viewport: Lit (final look)" : next === "solid" ? "Viewport: Solid (clay, no materials)" : "Viewport: Wireframe")
  }

  // ---------------- outliner ----------------
  setOutliner(on: boolean): void {
    this.outliner.setVisible(on && !this.chromeSaved)
    if (on) this.layout()
    this.refresh()
  }

  private find(id: string): SpecsFXSelectable | null {
    return this.host.selectables.filter((x) => x.label === id)[0] ?? null
  }

  /** Rows: product, props, camera, backdrop, lights, VFX emitter, effects that are in the shot. */
  rows(): OutlinerRow[] {
    const sel = this.host.selection
    const fx = this.host.effects
    const s = this.host.state
    const inShot: {[lib: string]: boolean} = {}
    for (const c of s.clips as Clip[]) for (const l of presetLibs(c.pid)) inShot[l] = true
    const order = (x: SpecsFXSelectable): number => {
      const l = x.label
      if (l === "SpecsFX_Product") return 0
      if (this.isProp(x)) return 1
      if (l === "VirtualCamera") return 2
      if (l === "Backdrop") return 3
      if (l.indexOf("Light_") === 0) return 4
      if (l === "VFX_Emitter") return 5
      return 6
    }
    const list = this.host.selectables.filter((x) => {
      if (x.label === "PlacementSpot" || this.removed[x.label]) return false
      if (x.label.indexOf("FX_") === 0) return !!inShot[x.label.substring(3)] || fx.isLibHidden(x.label.substring(3))
      return true
    })
    list.sort((a, b) => order(a) - order(b))
    return list.map((x) => ({id: x.label, name: niceName(x.label), selected: sel === x, visible: this.isVisible(x.label), locked: x.locked}))
  }

  selectById(id: string): void {
    const s = this.find(id)
    if (!s) return
    this.host.select(s)
    this.status(niceName(id) + " selected")
    this.refresh()
  }

  /** The object the eye hides (product: its mesh group, so placement and physics stay intact). */
  private eyeTarget(id: string): SceneObject | null {
    if (id === "SpecsFX_Product") return this.host.studio.productMotion
    const s = this.find(id)
    return s ? s.root : null
  }

  isVisible(id: string): boolean {
    if (id.indexOf("FX_") === 0) return !this.host.effects.isLibHidden(id.substring(3))
    const o = this.eyeTarget(id)
    return !!o && o.enabled
  }

  setVisible(id: string, on: boolean): void {
    if (id.indexOf("FX_") === 0) this.host.effects.setLibHidden(id.substring(3), !on)
    else {
      const o = this.eyeTarget(id)
      if (o) o.enabled = on
    }
    this.refresh()
  }

  toggleVisible(id: string): void {
    const on = !this.isVisible(id)
    this.setVisible(id, on)
    this.push({label: (on ? "show " : "hide ") + niceName(id), key: "", at: getTime(), undo: () => this.setVisible(id, !on), redo: () => this.setVisible(id, on)})
    this.status(niceName(id) + (on ? " shown" : " hidden"))
  }

  toggleLock(id: string): void {
    const s = this.find(id)
    if (!s) return
    const on = !s.locked
    const apply = (v: boolean) => {
      this.host.setLocked(id, v)
      this.host.afterEdit()
      this.refresh()
    }
    apply(on)
    this.push({label: (on ? "lock " : "unlock ") + niceName(id), key: "", at: getTime(), undo: () => apply(!on), redo: () => apply(on)})
    this.status(niceName(id) + (on ? " locked" : " unlocked"))
  }

  // ---------------- panels / guide / clean take ----------------
  setPanels(on: boolean): void {
    if (on === this.panelsOn) return
    this.panelsOn = on
    const h = this.host
    if (!on) {
      this.panelSaved = {windows: h.floatInRoots.map((r) => r.enabled), pills: h.pills ? h.pills.getSceneObject().enabled : false, outliner: this.outliner.visible}
      for (const r of h.floatInRoots) r.enabled = false
      if (h.pills) h.pills.getSceneObject().enabled = false
      this.outliner.setVisible(false)
      h.guide.hide()
      this.status("Panels hidden · tap Panels to bring them back")
    } else if (this.panelSaved) {
      h.floatInRoots.forEach((r, i) => (r.enabled = this.panelSaved!.windows[i]))
      if (h.pills) h.pills.getSceneObject().enabled = this.panelSaved.pills
      this.outliner.setVisible(this.panelSaved.outliner)
      this.panelSaved = null
      this.status("Panels back")
    }
    this.refresh()
  }

  setGuide(on: boolean): void {
    this.guideOn = on
    if (this.host.ghost) this.host.ghost.enabled = on
    if (!on) this.host.guide.hide()
    this.status(on ? "Guide on" : "Guide off · Rate my shot and Ask Spec still answer")
    this.refresh()
  }

  setCleanTakePref(on: boolean): void {
    this.cleanTake = on
    this.status(on ? "Clean take: Record hides the UI" : "Record keeps the UI in the take")
    this.refresh()
  }

  /** Hide / restore the edit bar and outliner (used by the clean take). */
  setChromeHidden(on: boolean): void {
    if (on && !this.chromeSaved) {
      this.chromeSaved = {bar: this.bar.visible, outliner: this.outliner.visible}
      this.bar.setVisible(false)
      this.outliner.setVisible(false)
    } else if (!on && this.chromeSaved) {
      this.bar.setVisible(this.chromeSaved.bar)
      this.outliner.setVisible(this.chromeSaved.outliner)
      this.chromeSaved = null
      this.refresh()
    }
  }

  // ---------------- ghost guide: grab to move ----------------
  private makeGhostGrabbable(): void {
    const g = this.host.ghost
    if (!g) return
    const hit = child(g, "Ghost_Hit", new vec3(0, 0, 0))
    const col = hit.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = new vec3(18, 20, 14)
    col.shape = shape
    col.fitVisual = false
    g.createComponent(Interactable.getTypeName())
    const m = g.createComponent(InteractableManipulation.getTypeName()) as InteractableManipulation
    m.setCanRotate(false)
    m.setCanScale(false)
    this.ghostManip = m
    let before: vec3 = vec3.zero()
    m.onManipulationStart.add(() => {
      this.ghostHeld = true
      before = g.getTransform().getLocalPosition()
    })
    m.onManipulationEnd.add(() => {
      this.ghostHeld = false
      const after = g.getTransform().getLocalPosition()
      this.host.setGhostBase(after)
      this.push({label: "move guide", key: "", at: getTime(), undo: () => this.host.setGhostBase(before), redo: () => this.host.setGhostBase(after)})
      this.status("Guide moved")
    })
  }

  /** True while the hand holds the ghost (the app pauses its bob). */
  get ghostDragging(): boolean {
    return this.ghostHeld
  }
}
