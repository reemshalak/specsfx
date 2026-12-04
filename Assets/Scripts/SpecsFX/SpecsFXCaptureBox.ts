/**
 * SpecsFXCaptureBox — the "frame your object" box used by Capture ([SpecsFX][Capture]).
 * The look and feel follow the Spectacles Crop sample, rebuilt in code so no package is needed:
 *   white corner brackets around the object, a hint line under the box,
 *   the brackets close in ("lock on") with a 3-2-1, a white flash, then the still sits in the box.
 * It is world-space, placed where the user looks, and reports its screen rect so the still is
 * cropped to exactly what's inside the brackets.
 *
 * Owns: the box visuals and their animation. Must not: touch the camera, the network or the studio.
 */
import {addVisual, boxMesh, child, planeMesh, unlitMaterial} from "./SpecsFXMeshes"
import {makeText} from "./SpecsFXKitUI"

export interface ScreenRect {
  /** normalized screen coordinates, 0..1, x to the right, y down from the top */
  x0: number
  y0: number
  x1: number
  y1: number
}

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)

export class SpecsFXCaptureBox {
  readonly root: SceneObject
  private frame: SceneObject
  private corners: SceneObject[] = []
  private dim: SceneObject
  private flash: SceneObject
  private flashMat: Material
  private still: SceneObject
  private stillMat: Material | null = null
  private hint: Text
  private hintBg: SceneObject
  private size = 24
  private anim: ((dt: number) => boolean) | null = null

  constructor(parent: SceneObject, private script: ScriptComponent) {
    this.root = child(parent, "SpecsFX_CaptureBox")
    this.frame = child(this.root, "Frame")
    this.dim = child(this.root, "Dim", new vec3(0, 0, -0.2))
    this.still = child(this.root, "Still", new vec3(0, 0, -0.1))
    this.flash = child(this.root, "Flash", new vec3(0, 0, 0.05))
    this.flashMat = unlitMaterial(new vec4(1, 1, 1, 0), {blend: BlendMode.Normal, depthWrite: false, twoSided: true})
    this.hintBg = child(this.root, "Hint")
    this.hint = makeText(this.hintBg, "", "Headline2", 40, 3, {color: new vec4(1, 1, 1, 1), z: 0.12})
    this.script.createEvent("UpdateEvent").bind(() => {
      if (this.anim && !this.anim(getDeltaTime())) this.anim = null
    })
    this.root.enabled = false
  }

  /** Show the box `size` cm wide, `dist` cm in front of the camera, centred on the gaze. */
  show(cam: SceneObject, size: number = 24, dist: number = 60, hint: string = "Frame the object inside the corners"): void {
    this.size = size
    const t = cam.getTransform()
    const eye = t.getWorldPosition()
    const fwd = t.forward.uniformScale(-1)
    const pos = eye.add(fwd.uniformScale(dist))
    this.root.getTransform().setWorldPosition(pos)
    this.root.getTransform().setWorldRotation(quat.lookAt(eye.sub(pos).normalize(), t.up))
    this.build()
    this.still.enabled = false
    this.flashMat.mainPass.baseColor = new vec4(1, 1, 1, 0)
    this.setHint(hint)
    this.root.enabled = true
    // brackets glide in from wide, like the Crop sample's box opening
    let k = 0
    this.anim = (dt) => {
      k += dt / 0.45
      this.layoutCorners(1.35 - 0.35 * ease(k))
      return k < 1
    }
  }

  setHint(s: string): void {
    this.hint.text = s
    this.hintBg.getTransform().setLocalPosition(new vec3(0, -this.size / 2 - 3.6, 0))
  }

  /** 3-2-1 with the brackets tightening on each count; resolves at the shutter moment. */
  countdown(seconds: number = 3): Promise<void> {
    return new Promise((resolve) => {
      let t = 0
      let shown = -1
      this.anim = (dt) => {
        t += dt
        const left = Math.ceil(seconds - t)
        if (left !== shown && left > 0) {
          shown = left
          this.setHint("Hold still  " + left)
        }
        // each second: a small squeeze-and-release pulse, tightening overall
        const beat = t % 1
        const pulse = 0.04 * Math.sin(Math.min(1, beat / 0.35) * Math.PI)
        this.layoutCorners(1 + 0.06 * (1 - t / seconds) - pulse)
        if (t >= seconds) {
          this.layoutCorners(1)
          resolve()
          return false
        }
        return true
      }
    })
  }

  /** Shutter: white flash over the box, then the still appears inside the brackets. */
  shutter(still: Texture | null): void {
    if (still) {
      if (!this.stillMat) this.stillMat = unlitMaterial(new vec4(1, 1, 1, 1), {tex: still, twoSided: true})
      this.stillMat.mainPass.baseTex = still
      for (const v of this.still.getComponents("Component.RenderMeshVisual")) v.destroy()
      addVisual(this.still, planeMesh(this.size, this.size), this.stillMat)
    }
    let k = 0
    this.setHint(still ? "Captured" : "Capturing…")
    this.anim = (dt) => {
      k += dt / 0.6
      const a = k < 0.15 ? k / 0.15 : Math.max(0, 1 - (k - 0.15) / 0.85)
      this.flashMat.mainPass.baseColor = new vec4(1, 1, 1, 0.9 * a)
      if (still && k > 0.15) this.still.enabled = true
      return k < 1
    }
  }

  hide(): void {
    this.anim = null
    this.root.enabled = false
  }

  /** The box's screen rect through `camera` (to crop the still to what's inside the brackets). */
  screenRect(camera: Camera): ScreenRect {
    const t = this.root.getTransform()
    const h = this.size / 2
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const w = t.getWorldPosition().add(t.right.uniformScale(sx * h)).add(t.up.uniformScale(sy * h))
      const p = camera.worldSpaceToScreenSpace(w)
      x0 = Math.min(x0, p.x)
      x1 = Math.max(x1, p.x)
      y0 = Math.min(y0, p.y)
      y1 = Math.max(y1, p.y)
    }
    const c = (v: number) => Math.min(1, Math.max(0, v))
    return {x0: c(x0), y0: c(y0), x1: c(x1), y1: c(y1)}
  }

  // ---------- visuals ----------

  private build(): void {
    for (const o of [this.frame, this.dim, this.flash]) for (let i = o.getChildrenCount() - 1; i >= 0; i--) o.getChild(i).destroy()
    for (const o of [this.flash, this.dim]) for (const v of o.getComponents("Component.RenderMeshVisual")) v.destroy()
    const S = this.size
    // thin hairline border, the brackets carry the shape
    const hair = unlitMaterial(new vec4(1, 1, 1, 0.35), {blend: BlendMode.Normal, depthWrite: false, twoSided: true})
    const t = 0.08
    for (const [x, y, w, h] of [[0, S / 2, S, t], [0, -S / 2, S, t], [-S / 2, 0, t, S], [S / 2, 0, t, S]])
      addVisual(child(this.frame, "Hair", new vec3(x, y, 0)), boxMesh(w, h, 0.02), hair)
    // four L-shaped corner brackets
    const white = unlitMaterial(new vec4(1, 1, 1, 1))
    const L = S * 0.22, T = 0.55
    this.corners = []
    for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const c = child(this.frame, "Corner")
      addVisual(child(c, "H", new vec3((-sx * L) / 2 + (sx * T) / 2, 0, 0)), boxMesh(L, T, 0.3), white)
      addVisual(child(c, "V", new vec3(0, (-sy * L) / 2 + (sy * T) / 2, 0)), boxMesh(T, L, 0.3), white)
      c.name = "Corner_" + (sx < 0 ? "L" : "R") + (sy > 0 ? "T" : "B")
      this.corners.push(c)
    }
    this.layoutCorners(1)
    // (no dimming outside the box: Specs is an additive display, dark pixels are see-through)
    addVisual(this.flash, planeMesh(S, S), this.flashMat)
  }

  /** corners at `scale` × the box half-size (1 = on the box edge) */
  private layoutCorners(scale: number): void {
    const h = (this.size / 2) * scale
    const pos: [number, number][] = [[-h, h], [h, h], [-h, -h], [h, -h]]
    this.corners.forEach((c, i) => c.getTransform().setLocalPosition(new vec3(pos[i][0], pos[i][1], 0.1)))
  }
}
