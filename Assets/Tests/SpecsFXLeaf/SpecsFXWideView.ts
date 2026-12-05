/**
 * SpecsFXWideView — Preview-only wide framing for tutorial recordings (same recipe as CAP03): a wider square lens
 * (fov / aspect, re-applied every frame because the device camera resets it) and the eye stepped `wide` cm straight
 * back and `pan` cm sideways, device tracking off, so the shelf, Presets, Camera panel, timeline with its playhead
 * and Record take are all in frame together. The compact real-world bar is hidden while stepped back (it floats a
 * hand's length in front of the original eye and would fill the frame). restore() puts lens and eye back.
 * The device camera's devicePropertyUsage is switched off while framing (the simulated Specs otherwise keep their own
 * fov / aspect, e.g. during onboarding) and restored afterwards.
 * CAP03's square take: fov 80, aspect 1, wide 30, pan -4. The 16:9 tutorials (1920x1080): TUT01 fov 54.7, aspect 1.778,
 * wide 30, pan -6, pitch 10; WALK01 the same with pitch 10.5, plus obFov 27 / obPitch 5 for the onboarding cards.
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
  private lateEv: SceneEvent | null = null
  private dpuSaved: Camera.DeviceProperty | null = null
  private cam: Camera | null = null
  private fovSaved = -1
  private aspSaved = -1
  private fovWant = -1
  private aspWant = -1
  private posSaved: vec3 | null = null
  private rotSaved: quat | null = null
  private tracking: Component[] = []
  private stepped = false

  /** fovDeg / aspect 0 = keep the native value; wide / pan in cm (0 = stay put); pitch in degrees (down > 0)
   *  aims the eye at the UI cluster's centre (the timeline sits low, so the studio fills the frame) */
  on(fovDeg: number, aspect: number, wide: number, pan: number, pitch: number = 0): void {
    const a = app()
    const camObj = a.mainCamera
    if (!camObj) return
    const cam = camObj.getComponent("Component.Camera") as Camera
    this.cam = cam
    if (this.fovSaved < 0) {
      this.fovSaved = cam.fov
      this.aspSaved = cam.aspect
      this.dpuSaved = cam.devicePropertyUsage
    }
    // the simulated device owns the lens during onboarding: take it over while framing
    if (fovDeg > 0 || aspect > 0) cam.devicePropertyUsage = Camera.DeviceProperty.None
    this.fovWant = fovDeg > 0 ? (fovDeg * Math.PI) / 180 : -1
    this.aspWant = aspect > 0 ? aspect : -1
    if (!this.ev) {
      const enforce = () => {
        const c = this.cam
        if (!c) return
        if (this.stepped && a.realBar && a.realBar.root.enabled) a.realBar.setVisible(false)
        if (this.fovWant > 0 && Math.abs(c.fov - this.fovWant) > 1e-4) c.fov = this.fovWant
        if (this.aspWant > 0 && Math.abs(c.aspect - this.aspWant) > 1e-4) c.aspect = this.aspWant
      }
      this.ev = a.createEvent("UpdateEvent")
      this.ev.bind(enforce)
      // the device camera can reset the lens after Update (seen during onboarding): enforce again late in the frame
      this.lateEv = a.createEvent("LateUpdateEvent")
      this.lateEv.bind(enforce)
    }
    if (wide > 0 || pitch !== 0) {
      const t = camObj.getTransform()
      if (!this.posSaved) {
        for (const c of camObj.getComponents("Component.DeviceTracking"))
          if (c.enabled) {
            c.enabled = false
            this.tracking.push(c)
          }
        this.posSaved = t.getWorldPosition()
        this.rotSaved = t.getWorldRotation()
      }
      // every call frames from the original eye: a later call (onboarding aim -> studio wide) replaces the earlier one
      t.setWorldPosition(this.posSaved)
      t.setWorldRotation(this.rotSaved)
      this.stepped = wide > 0
      if (this.stepped && a.realBar) a.realBar.setVisible(false)
      t.setWorldPosition(this.posSaved.add(t.forward.uniformScale(wide)).add(vec3.up().uniformScale(wide * 0.08)).add(t.right.uniformScale(pan)))
      if (pitch !== 0) t.setWorldRotation(quat.angleAxis((-pitch * Math.PI) / 180, t.right).multiply(this.rotSaved))
    }
  }

  /** back to the native lens for a step whose text would be too small (the eye stays where it is) */
  native(): void {
    if (this.cam && this.dpuSaved !== null) this.cam.devicePropertyUsage = this.dpuSaved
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
    if (this.lateEv) a.removeEvent(this.lateEv)
    this.ev = null
    this.lateEv = null
    this.native()
    const camObj = a.mainCamera
    if (camObj && this.posSaved) camObj.getTransform().setWorldPosition(this.posSaved)
    if (camObj && this.rotSaved) camObj.getTransform().setWorldRotation(this.rotSaved)
    this.posSaved = null
    this.rotSaved = null
    this.stepped = false
    for (const c of this.tracking) c.enabled = true
    this.tracking = []
  }
}
