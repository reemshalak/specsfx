/**
 * SpecsFXWideView — Preview-only wide framing for tutorial recordings (same recipe as CAP03): a wider square lens
 * (fov / aspect, re-applied every frame because the device camera resets it) and the eye stepped `wide` cm straight
 * back and `pan` cm sideways, device tracking off, so the shelf, Presets, Camera panel, timeline with its playhead
 * and Record take are all in frame together. The compact real-world bar is hidden while stepped back (it floats a
 * hand's length in front of the original eye and would fill the frame). restore() puts lens and eye back.
 * The full-studio take: fov 80, aspect 1, wide 30, pan -4.
 */
import {app} from "./SpecsFXLeafKit"

/** the LEAF debug banner ("RUNS: …", its own camera) comes back now and then: hide it every frame while recording */
export function hideLeafBannerWhile(): () => void {
  const a = app()
  const off = () => {
    for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
      const r = global.scene.getRootObject(i)
      if (r.name === "LeafDebugUICamera" && r.enabled) r.enabled = false
    }
  }
  off()
  const ev = a.createEvent("UpdateEvent")
  ev.bind(off)
  return () => a.removeEvent(ev)
}

export class SpecsFXWideView {
  private ev: SceneEvent | null = null
  private cam: Camera | null = null
  private fovSaved = -1
  private aspSaved = -1
  private fovWant = -1
  private aspWant = -1
  private posSaved: vec3 | null = null
  private tracking: Component[] = []

  /** fovDeg / aspect 0 = keep the native value; wide / pan in cm (0 = stay put) */
  on(fovDeg: number, aspect: number, wide: number, pan: number): void {
    const a = app()
    const camObj = a.mainCamera
    if (!camObj) return
    const cam = camObj.getComponent("Component.Camera") as Camera
    this.cam = cam
    if (this.fovSaved < 0) {
      this.fovSaved = cam.fov
      this.aspSaved = cam.aspect
    }
    this.fovWant = fovDeg > 0 ? (fovDeg * Math.PI) / 180 : -1
    this.aspWant = aspect > 0 ? aspect : -1
    if (!this.ev) {
      this.ev = a.createEvent("UpdateEvent")
      this.ev.bind(() => {
        const c = this.cam
        if (!c) return
        if (this.posSaved && a.realBar && a.realBar.root.enabled) a.realBar.setVisible(false)
        if (this.fovWant > 0 && Math.abs(c.fov - this.fovWant) > 1e-4) c.fov = this.fovWant
        if (this.aspWant > 0 && Math.abs(c.aspect - this.aspWant) > 1e-4) c.aspect = this.aspWant
      })
    }
    if (wide > 0 && !this.posSaved) {
      for (const c of camObj.getComponents("Component.DeviceTracking"))
        if (c.enabled) {
          c.enabled = false
          this.tracking.push(c)
        }
      if (a.realBar) a.realBar.setVisible(false)
      const t = camObj.getTransform()
      this.posSaved = t.getWorldPosition()
      t.setWorldPosition(t.getWorldPosition().add(t.forward.uniformScale(wide)).add(vec3.up().uniformScale(wide * 0.08)).add(t.right.uniformScale(pan)))
    }
  }

  /** back to the native lens for a step whose text would be too small (the eye stays where it is) */
  native(): void {
    if (this.cam && this.fovSaved > 0) {
      this.cam.fov = this.fovSaved
      this.cam.aspect = this.aspSaved
    }
    this.fovWant = -1
    this.aspWant = -1
  }

  get active(): boolean {
    return this.fovWant > 0 || this.posSaved !== null
  }

  restore(): void {
    const a = app()
    if (this.ev) a.removeEvent(this.ev)
    this.ev = null
    this.native()
    const camObj = a.mainCamera
    if (camObj && this.posSaved) camObj.getTransform().setWorldPosition(this.posSaved)
    this.posSaved = null
    for (const c of this.tracking) c.enabled = true
    this.tracking = []
  }
}
