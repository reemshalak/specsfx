/**
 * SpecsFXGizmo — Unity/Blender-style transform handles on the selected object.
 *
 *  Move:   red X / green Y / blue Z arrows (slide along one axis) + a yellow floor square
 *          (slide along the floor — the main real-world move).
 *  Rotate: green ring = turn (yaw), red ring = tip forward/back, blue ring = roll.
 *  Scale:  a white cube on a diagonal stick — pull it out to grow, in to shrink (uniform).
 *
 * Drag maths uses the hand ray every frame (not the far-field-amplified drag vector), so a
 * handle tracks the ray exactly at any distance: axis = closest point between ray and axis line,
 * floor = ray/plane hit, ring = angle of the ray/plane hit around the axis, scale = distance ratio.
 *
 * Handles are drawn on top (no depth test) and sized by distance so they stay grabbable when the
 * product is 3 m away on the floor. World-aligned, like Unity's "Global" handle mode.
 *
 * Owns: the gizmo scene objects + drag state. Must not: decide selection; the app calls attach().
 */
import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {InteractorEvent} from "SpectaclesInteractionKit.lspkg/Core/Interactor/InteractorEvent"
import {addVisual, boxMesh, child, sphereMesh, torusMesh, unlitMaterial} from "./SpecsFXMeshes"
import {hexToVec4} from "./SpecsFXData"
import {SCALE_MIN, SpecsFXSelectable} from "./SpecsFXSelectable"

export type GizmoMode = "move" | "rotate" | "scale"
type HandleKind = "axisX" | "axisY" | "axisZ" | "floor" | "ringY" | "ringX" | "ringZ" | "scale"

const AXIS: {[k: string]: vec3} = {
  axisX: new vec3(1, 0, 0), axisY: new vec3(0, 1, 0), axisZ: new vec3(0, 0, 1),
  ringX: new vec3(1, 0, 0), ringY: new vec3(0, 1, 0), ringZ: new vec3(0, 0, 1)
}

interface Handle {
  kind: HandleKind
  obj: SceneObject
  vis: RenderMeshVisual[]
  mat: Material
  hot: Material
  interactable: Interactable
}

function onTop(m: Material): Material {
  m.mainPass.depthTest = false
  m.mainPass.depthWrite = false
  return m
}

export class SpecsFXGizmo {
  readonly root: SceneObject
  private camera: SceneObject | null
  private target: SpecsFXSelectable | null = null
  private handles: Handle[] = []
  private groups: {[m: string]: SceneObject} = {}
  private modeName: GizmoMode = "move"
  private scaleMax = 3
  /** called after a handle changes the target (refresh UI, keyframes…) */
  onChange: (kind: string) => void = () => {}
  /** called when a handle drag starts/ends (true while dragging) */
  onDragState: (dragging: boolean) => void = () => {}

  // drag state
  private dragKind: HandleKind | null = null
  private dragOrigin = vec3.zero()
  private dragStartPos = vec3.zero()
  private dragStartRot = quat.quatIdentity()
  private dragStartParam = 0
  private dragStartHit = vec3.zero()
  private dragStartVec = vec3.zero()
  private dragStartScale = 1
  private size = 10

  constructor(camera: SceneObject | null) {
    this.camera = camera
    this.root = global.scene.createSceneObject("SpecsFX_Gizmo")
    this.build()
    this.root.enabled = false
  }

  get mode(): GizmoMode {
    return this.modeName
  }

  get attached(): SpecsFXSelectable | null {
    return this.target
  }

  get isDragging(): boolean {
    return this.dragKind !== null
  }

  /** World position of a handle (tests): "axisX", "floor", "ringY", "scale"… */
  handlePosition(kind: string): vec3 | null {
    const h = this.handles.filter((x) => x.kind === kind)[0]
    if (!h) return null
    return h.obj.getTransform().getWorldPosition()
  }

  handleSceneObject(kind: string): SceneObject | null {
    const h = this.handles.filter((x) => x.kind === kind)[0]
    return h ? h.obj : null
  }

  setScaleMax(max: number): void {
    this.scaleMax = max
  }

  attach(sel: SpecsFXSelectable | null): void {
    this.target = sel && !sel.locked ? sel : null
    this.dragKind = null
    this.root.enabled = this.target !== null
    this.update()
  }

  setMode(m: GizmoMode): void {
    this.modeName = m
    for (const k of Object.keys(this.groups)) this.groups[k].enabled = k === m
  }

  // ---------------------------------------------------------------- build
  private build(): void {
    const red = hexToVec4("#ff5a6e"), green = hexToVec4("#6dff9a"), blue = hexToVec4("#5ab4ff")
    const yellow = hexToVec4("#ffe45a"), white = new vec4(1, 1, 1, 1), hot = hexToVec4("#fff7a8")
    const mat = (c: vec4, a: number = 1) => onTop(unlitMaterial(new vec4(c.x, c.y, c.z, a), {twoSided: true}))
    const hotMat = mat(hot)

    // ---- move (unit size 10: arrows 10 long; rescaled by update())
    const move = (this.groups.move = child(this.root, "Gizmo_Move"))
    const arrow = (kind: HandleKind, dir: vec3, c: vec4) => {
      const o = child(move, "Gizmo_" + kind)
      const m = mat(c)
      const vis: RenderMeshVisual[] = []
      // shaft + head along +Y, then rotated onto dir
      const holder = child(o, "Shape")
      const shaft = child(holder, "Shaft", new vec3(0, 4.6, 0))
      vis.push(addVisual(shaft, boxMesh(0.45, 8.2, 0.45), m))
      const head = child(holder, "Head", new vec3(0, 9.6, 0))
      vis.push(addVisual(head, boxMesh(1.6, 1.8, 1.6), m))
      holder.getTransform().setLocalRotation(quat.rotationFromTo(new vec3(0, 1, 0), dir))
      this.addHandle(kind, o, vis, m, hotMat, [[dir.uniformScale(5.5), boxSizeAlong(dir, 10, 2.6)]])
    }
    arrow("axisX", new vec3(1, 0, 0), red)
    arrow("axisY", new vec3(0, 1, 0), green)
    arrow("axisZ", new vec3(0, 0, 1), blue)
    // floor square (XZ plane), offset into the +X+Z quadrant like Unity's plane handles
    const fo = child(move, "Gizmo_floor")
    const fm = mat(yellow, 0.85)
    const fv = addVisual(child(fo, "Square", new vec3(3.2, 0, 3.2)), boxMesh(3.4, 0.25, 3.4), fm)
    this.addHandle("floor", fo, [fv], fm, hotMat, [[new vec3(3.2, 0, 3.2), new vec3(3.8, 1.4, 3.8)]])

    // ---- rotate: three rings radius 8
    const rot = (this.groups.rotate = child(this.root, "Gizmo_Rotate"))
    const ring = (kind: HandleKind, axis: vec3, c: vec4) => {
      const o = child(rot, "Gizmo_" + kind)
      const m = mat(c)
      const shape = child(o, "Shape")
      const v = addVisual(shape, torusMesh(8, 0.28, 8, 64), m)
      shape.getTransform().setLocalRotation(quat.rotationFromTo(new vec3(0, 1, 0), axis))
      // collider segments around the ring (keeps the middle free to pinch the object)
      const segs: [vec3, vec3][] = []
      const q = quat.rotationFromTo(new vec3(0, 1, 0), axis)
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2
        segs.push([q.multiplyVec3(new vec3(Math.cos(a) * 8, 0, Math.sin(a) * 8)), new vec3(2.2, 2.2, 2.2)])
      }
      this.addHandle(kind, o, [v], m, hotMat, segs, segs[2][0])
    }
    ring("ringY", new vec3(0, 1, 0), green)
    ring("ringX", new vec3(1, 0, 0), red)
    ring("ringZ", new vec3(0, 0, 1), blue)

    // ---- scale: diagonal stick + cube
    const sc = (this.groups.scale = child(this.root, "Gizmo_Scale"))
    const so = child(sc, "Gizmo_scale")
    const sm = mat(white)
    const diag = new vec3(1, 1, 1).normalize()
    const stick = child(so, "Stick", diag.uniformScale(4.5))
    stick.getTransform().setLocalRotation(quat.rotationFromTo(new vec3(0, 1, 0), diag))
    const sv1 = addVisual(stick, boxMesh(0.4, 9, 0.4), sm)
    const cube = child(so, "Cube", diag.uniformScale(9.5))
    const sv2 = addVisual(cube, boxMesh(2.4, 2.4, 2.4), sm)
    // dim reference ring so you can see how big it was
    addVisual(child(so, "Ref"), sphereMesh(0.6), mat(white, 0.6))
    this.addHandle("scale", so, [sv1, sv2], sm, hotMat, [[diag.uniformScale(9.5), new vec3(4, 4, 4)]], diag.uniformScale(9.5))

    this.setMode("move")
  }

  /**
   * grab = the point on the handle you naturally pinch (a spot on the ring, the cube). The handle
   * object sits there (children shifted back), so aiming at the handle aims at something grabbable.
   */
  private addHandle(kind: HandleKind, obj: SceneObject, vis: RenderMeshVisual[], mat: Material, hot: Material, colliders: [vec3, vec3][], grab?: vec3): void {
    if (grab) {
      for (let i = 0; i < obj.getChildrenCount(); i++) {
        const t = obj.getChild(i).getTransform()
        t.setLocalPosition(t.getLocalPosition().sub(grab))
      }
      obj.getTransform().setLocalPosition(obj.getTransform().getLocalPosition().add(grab))
    }
    const off = grab ?? vec3.zero()
    for (let i = 0; i < colliders.length; i++) {
      const c = child(obj, "Hit" + i, colliders[i][0].sub(off))
      const col = c.createComponent("Physics.ColliderComponent") as ColliderComponent
      const shape = Shape.createBoxShape()
      shape.size = colliders[i][1]
      col.shape = shape
      col.fitVisual = false
    }
    const it = obj.createComponent(Interactable.getTypeName()) as Interactable
    it.enableInstantDrag = true
    const h: Handle = {kind, obj, vis, mat, hot, interactable: it}
    const paint = (on: boolean) => {
      for (const v of h.vis) v.mainMaterial = on ? h.hot : h.mat
    }
    it.onHoverEnter.add(() => paint(true))
    it.onHoverExit.add(() => {
      if (this.dragKind !== kind) paint(false)
    })
    it.onTriggerStart.add((e: InteractorEvent) => {
      paint(true)
      this.beginDrag(kind, e)
    })
    it.onTriggerUpdate.add((e: InteractorEvent) => this.updateDrag(kind, e))
    const end = () => {
      paint(false)
      if (this.dragKind === kind) {
        this.dragKind = null
        this.onDragState(false)
        this.onChange(kind)
      }
    }
    it.onTriggerEnd.add(end)
    it.onTriggerEndOutside.add(end)
    it.onTriggerCanceled.add(end)
    this.handles.push(h)
  }

  // ---------------------------------------------------------------- per frame
  update(): void {
    if (!this.target) return
    const o = this.target.centerWorld()
    this.root.getTransform().setWorldPosition(o)
    this.root.getTransform().setWorldRotation(quat.quatIdentity())
    // size: clear of the object, and readable at distance
    const camPos = this.camera ? this.camera.getTransform().getWorldPosition() : o.add(new vec3(0, 0, 60))
    const dist = camPos.distance(o)
    const r = this.target.boundsRadius()
    if (!this.dragKind) this.size = Math.max(r * 1.35, dist * 0.13, 6)
    const s = this.size / 10
    this.root.getTransform().setWorldScale(new vec3(s, s, s))
  }

  // ---------------------------------------------------------------- drag
  private ray(e: InteractorEvent): {p: vec3; d: vec3} | null {
    const it = e.interactor
    if (!it || !it.startPoint || !it.direction) return null
    return {p: it.startPoint, d: it.direction.normalize()}
  }

  private beginDrag(kind: HandleKind, e: InteractorEvent): void {
    if (!this.target) return
    const r = this.ray(e)
    if (!r) return
    const tr = this.target.root.getTransform()
    this.dragKind = kind
    this.dragOrigin = this.target.centerWorld()
    this.dragStartPos = tr.getWorldPosition()
    this.dragStartRot = tr.getWorldRotation()
    this.dragStartScale = this.target.getScaleFactor()
    const ok = this.sample(kind, r)
    if (!ok) {
      this.dragKind = null
      return
    }
    this.dragStartParam = ok.param
    this.dragStartHit = ok.hit
    this.dragStartVec = ok.hit.sub(this.dragOrigin)
    this.onDragState(true)
  }

  /** Where the ray meets this handle's constraint: param (axis) or hit point (planes). */
  private sample(kind: HandleKind, r: {p: vec3; d: vec3}): {param: number; hit: vec3} | null {
    const o = this.dragOrigin
    if (kind === "axisX" || kind === "axisY" || kind === "axisZ") {
      const a = AXIS[kind]
      const w0 = o.sub(r.p)
      const b = a.dot(r.d)
      const den = 1 - b * b
      if (den < 1e-3) return null
      const s = (b * w0.dot(r.d) - w0.dot(a)) / den
      return {param: s, hit: o.add(a.uniformScale(s))}
    }
    let n: vec3
    if (kind === "floor") n = new vec3(0, 1, 0)
    else if (kind === "scale") {
      const cam = this.camera ? this.camera.getTransform().getWorldPosition() : r.p
      n = cam.sub(o).normalize()
    } else n = AXIS[kind]
    const den = n.dot(r.d)
    if (Math.abs(den) < 1e-3) return null
    const t = n.dot(o.sub(r.p)) / den
    if (t < 0) return null
    return {param: 0, hit: r.p.add(r.d.uniformScale(t))}
  }

  private updateDrag(kind: HandleKind, e: InteractorEvent): void {
    if (this.dragKind !== kind || !this.target) return
    const r = this.ray(e)
    if (!r) return
    const now = this.sample(kind, r)
    if (!now) return
    const tr = this.target.root.getTransform()
    if (kind === "axisX" || kind === "axisY" || kind === "axisZ") {
      const d = now.param - this.dragStartParam
      tr.setWorldPosition(this.dragStartPos.add(AXIS[kind].uniformScale(d)))
    } else if (kind === "floor") {
      const d = now.hit.sub(this.dragStartHit)
      tr.setWorldPosition(this.dragStartPos.add(new vec3(d.x, 0, d.z)))
    } else if (kind === "scale") {
      const d0 = Math.max(0.5, this.dragStartVec.length)
      const d1 = now.hit.sub(this.dragOrigin).length
      const f = Math.max(SCALE_MIN, Math.min(this.scaleMax, this.dragStartScale * (d1 / d0)))
      this.target.setScaleFactor(f)
    } else {
      const axis = AXIS[kind]
      const u = this.dragStartVec, v = now.hit.sub(this.dragOrigin)
      if (u.length < 0.2 || v.length < 0.2) return
      const ang = Math.atan2(u.cross(v).dot(axis), u.dot(v))
      const q = quat.angleAxis(ang, axis)
      tr.setWorldRotation(q.multiply(this.dragStartRot))
      // rotate around the visual centre, not the pivot (base) — keeps the object in place
      const pivotOff = this.dragStartPos.sub(this.dragOrigin)
      tr.setWorldPosition(this.dragOrigin.add(q.multiplyVec3(pivotOff)))
    }
    this.onChange(kind)
  }
}

/** Collider box that is long along dir and thick across. */
function boxSizeAlong(dir: vec3, len: number, thick: number): vec3 {
  return new vec3(Math.abs(dir.x) > 0.5 ? len : thick, Math.abs(dir.y) > 0.5 ? len : thick, Math.abs(dir.z) > 0.5 ? len : thick)
}
