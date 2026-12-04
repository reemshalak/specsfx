/**
 * SpecsFXCaptureBox — "frame your object" for Capture ([SpecsFX][Capture]), ported from Snap's Spectacles
 * Crop sample (PictureController / PictureBehavior / CropRegion):
 *   - pinch with both hands and pull: the left thumb tip is the top-left corner, the right thumb tip the
 *     bottom-right; the four corner circles and the frame follow, facing the camera
 *   - release both pinches: boxes under 8 cm are dropped, otherwise the camera image is clipped to the box's
 *     projected rect and the clip appears inside the frame, with a loader, then a caption above the box
 *   - Lens Studio Preview has no hands: the box draws itself out from the centre (the sample's editor path
 *     places it in front of the editor camera)
 * Rebuilt in code so no package (and none of its build breakage) is needed.
 *
 * Owns: the box visuals, hand tracking for the box, the box's screen rect. Must not: touch the camera,
 * the network or the studio.
 */
import {SIK} from "SpectaclesInteractionKit.lspkg/SIK"
import {addVisual, boxMesh, child, cylinderMesh, planeMesh, torusMesh, unlitMaterial} from "./SpecsFXMeshes"
import {makeText} from "./SpecsFXKitUI"

export interface ScreenRect {
  /** normalized screen coordinates, 0..1, x to the right, y down from the top */
  x0: number
  y0: number
  x1: number
  y1: number
}

/** the Crop sample's BOX_MIN_SIZE (cm) */
const BOX_MIN_SIZE = 8
const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)

export class SpecsFXCaptureBox {
  readonly root: SceneObject
  private frame: SceneObject
  private circles: SceneObject[] = []
  private edges: SceneObject[] = []
  private clip: SceneObject
  private clipMat: Material | null = null
  private flashMat: Material
  private flash: SceneObject
  private loader: SceneObject
  private caption: Text
  private captionObj: SceneObject
  private w = 20
  private h = 16
  private anim: ((dt: number) => boolean) | null = null
  private white = unlitMaterial(new vec4(1, 1, 1, 1))

  constructor(parent: SceneObject, private script: ScriptComponent) {
    this.root = child(parent, "SpecsFX_CaptureBox")
    this.frame = child(this.root, "Frame")
    for (let i = 0; i < 4; i++) {
      const c = child(this.frame, "Circle" + i)
      addVisual(c, cylinderMesh(0.9, 0.2, 28), this.white)
      c.getTransform().setLocalRotation(quat.fromEulerAngles(Math.PI / 2, 0, 0)) // disc faces the viewer
      this.circles.push(c)
      const e = child(this.frame, "Edge" + i)
      addVisual(e, boxMesh(1, 1, 1), this.white)
      this.edges.push(e)
    }
    this.clip = child(this.root, "Clip", new vec3(0, 0, -0.05))
    this.flash = child(this.root, "Flash", new vec3(0, 0, 0.05))
    this.flashMat = unlitMaterial(new vec4(1, 1, 1, 0), {blend: BlendMode.Normal, depthWrite: false, twoSided: true})
    addVisual(this.flash, planeMesh(1, 1), this.flashMat)
    this.loader = child(this.root, "Loader", new vec3(0, 0, 0.3))
    addVisual(this.loader, torusMesh(1.6, 0.18, 8, 40), this.white)
    const dot = child(this.loader, "Dot", new vec3(1.6, 0, 0.1))
    addVisual(dot, cylinderMesh(0.45, 0.2, 16), this.white)
    dot.getTransform().setLocalRotation(quat.fromEulerAngles(Math.PI / 2, 0, 0))
    this.captionObj = child(this.root, "Caption")
    this.caption = makeText(this.captionObj, "", "Headline1", 40, 3, {color: new vec4(1, 1, 1, 1), z: 0.12})
    this.script.createEvent("UpdateEvent").bind(() => {
      const dt = getDeltaTime()
      if (this.loader.enabled) this.loader.getTransform().setLocalRotation(this.loader.getTransform().getLocalRotation().multiply(quat.fromEulerAngles(0, 0, -dt * 5)))
      if (this.anim && !this.anim(dt)) this.anim = null
    })
    this.root.enabled = false
  }

  /** Place the box `dist` cm in front of the camera, centred on the gaze, collapsed, ready to draw. */
  open(cam: SceneObject, dist: number = 60): void {
    const t = cam.getTransform()
    const eye = t.getWorldPosition()
    const fwd = t.forward.uniformScale(-1)
    const pos = eye.add(fwd.uniformScale(dist))
    this.root.getTransform().setWorldPosition(pos)
    this.root.getTransform().setWorldRotation(quat.lookAt(eye.sub(pos).normalize(), t.up))
    this.clip.enabled = false
    this.loader.enabled = false
    this.frame.enabled = true
    this.flashMat.mainPass.baseColor = new vec4(1, 1, 1, 0)
    this.setCaption("")
    this.layout(0.5, 0.5)
    this.root.enabled = true
  }

  /** Preview / scripted: the box pulls out from the centre to w × h cm, like two hands drawing it. */
  drawTo(w: number, h: number, seconds: number = 1.1): Promise<void> {
    return new Promise((resolve) => {
      let k = 0
      this.anim = (dt) => {
        k += dt / seconds
        const e = ease(k)
        this.layout(0.5 + (w - 0.5) * e, 0.5 + (h - 0.5) * e)
        if (k >= 1) {
          resolve()
          return false
        }
        return true
      }
    })
  }

  /** Specs: both thumbs pinch and pull the box; resolves on release — false if it was under 8 cm. */
  drawWithHands(cam: SceneObject, timeoutS: number = 20): Promise<boolean> {
    const left = SIK.HandInputData.getHand("left")
    const right = SIK.HandInputData.getHand("right")
    return new Promise((resolve) => {
      let started = false
      let t = 0
      this.anim = (dt) => {
        t += dt
        const both = left.isTracked() && right.isTracked() && left.isPinching() && right.isPinching()
        if (both && left.thumbTip && right.thumbTip) {
          started = true
          this.fitToPoints(cam, left.thumbTip.position, right.thumbTip.position)
        } else if (started) {
          resolve(this.w >= BOX_MIN_SIZE && this.h >= BOX_MIN_SIZE)
          return false
        }
        if (t > timeoutS) {
          resolve(false)
          return false
        }
        return true
      }
    })
  }

  /** The Crop sample's rectangle: tl and br from the thumb tips, the other two corners in the camera's plane. */
  private fitToPoints(cam: SceneObject, tl: vec3, br: vec3): void {
    const ct = cam.getTransform()
    const centre = tl.add(br).uniformScale(0.5)
    const rot = quat.lookAt(ct.getWorldPosition().sub(centre).normalize(), ct.up)
    this.root.getTransform().setWorldPosition(centre)
    this.root.getTransform().setWorldRotation(rot)
    const d = rot.invert().multiplyVec3(br.sub(tl))
    this.layout(Math.abs(d.x), Math.abs(d.y))
  }

  setCaption(s: string): void {
    this.caption.text = s
    this.captionObj.enabled = s.length > 0
  }

  setLoading(on: boolean): void {
    this.loader.enabled = on
  }

  /** Shutter: a white flash over the box, then the clip sits inside the frame. */
  shutter(still: Texture | null): void {
    if (still) {
      if (!this.clipMat) this.clipMat = unlitMaterial(new vec4(1, 1, 1, 1), {tex: still, twoSided: true})
      this.clipMat.mainPass.baseTex = still
      for (const v of this.clip.getComponents("Component.RenderMeshVisual")) v.destroy()
      addVisual(this.clip, planeMesh(this.w, this.h), this.clipMat)
    }
    let k = 0
    this.anim = (dt) => {
      k += dt / 0.6
      const a = k < 0.15 ? k / 0.15 : Math.max(0, 1 - (k - 0.15) / 0.85)
      this.flashMat.mainPass.baseColor = new vec4(1, 1, 1, 0.9 * a)
      if (still && k > 0.15) this.clip.enabled = true
      return k < 1
    }
  }

  /** the frame (circles, edges, caption) on/off — off while the camera frame is grabbed */
  setFrameVisible(on: boolean): void {
    this.frame.enabled = on
    this.captionObj.enabled = on && this.caption.text.length > 0
  }

  hide(): void {
    this.anim = null
    this.root.enabled = false
  }

  /** The box's screen rect through `camera` (the Crop sample's CropRegion, in 0..1 screen space). */
  screenRect(camera: Camera): ScreenRect {
    const t = this.root.getTransform()
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const w = t.getWorldPosition().add(t.right.uniformScale((sx * this.w) / 2)).add(t.up.uniformScale((sy * this.h) / 2))
      const p = camera.worldSpaceToScreenSpace(w)
      x0 = Math.min(x0, p.x)
      x1 = Math.max(x1, p.x)
      y0 = Math.min(y0, p.y)
      y1 = Math.max(y1, p.y)
    }
    const c = (v: number) => Math.min(1, Math.max(0, v))
    return {x0: c(x0), y0: c(y0), x1: c(x1), y1: c(y1)}
  }

  /** corner circles at the box corners, 0.18 cm frame lines between them */
  private layout(w: number, h: number): void {
    this.w = w
    this.h = h
    const x = w / 2, y = h / 2, T = 0.18
    const corners: [number, number][] = [[-x, y], [x, y], [x, -y], [-x, -y]]
    this.circles.forEach((c, i) => c.getTransform().setLocalPosition(new vec3(corners[i][0], corners[i][1], 0.15)))
    const edges: [number, number, number, number][] = [[0, y, w, T], [x, 0, T, h], [0, -y, w, T], [-x, 0, T, h]]
    this.edges.forEach((e, i) => {
      e.getTransform().setLocalPosition(new vec3(edges[i][0], edges[i][1], 0.1))
      e.getTransform().setLocalScale(new vec3(Math.max(0.01, edges[i][2]), Math.max(0.01, edges[i][3]), 0.1))
    })
    this.flash.getTransform().setLocalScale(new vec3(Math.max(0.01, w), Math.max(0.01, h), 1))
    this.captionObj.getTransform().setLocalPosition(new vec3(0, y + 3, 0))
  }
}
