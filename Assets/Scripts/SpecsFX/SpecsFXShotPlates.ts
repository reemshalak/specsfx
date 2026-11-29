/**
 * SpecsFXShotPlates — full-frame CGI shots for a look (Ruby Frost): instead of a low-res turntable card, each shot is a
 * 1080x1920 Blender render of product + set together (devpost/blender/product_cards.py, mode "shot"), shown on a
 * camera-locked layer that fills the frame. Motion = slow push-ins / drift on the frame (a macro rail, as in the
 * jewellery refs), never a spin; real-time snow (SpecsFXFrost) falls over it; four-point glints sit exactly on the
 * stone (its position in each render is written by Blender) and bloom on the beat.
 * Shown only in clean takes / stills — while editing, the studio keeps the live product.
 * Owns: SpecsFX_ShotPlates (child of the camera). Hides the product node while active.
 */
import {addVisual, child, planeMesh, unlitMaterial} from "./SpecsFXMeshes"
import {sfxLog} from "./SpecsFXLog"

export interface PlateShot {
  t0: number
  t1: number
  tex: Texture
  /** zoom (1 = frame filled) and vertical drift (fraction of frame height) at the start / end of the shot */
  z: [number, number]
  y: [number, number]
  /** sideways drift (fraction of frame width): a slide past the ring, as if the camera circles it */
  x?: [number, number]
  /** the stone's position in the render (u, v from bottom-left), and glint times (clip seconds) */
  gem: [number, number]
  glints: number[]
}

const TEX_STAR = requireAsset("../../SpecsFX/VFX/sprite_star.png") as Texture
const DIST = 80 // cm in front of the camera: behind the ad title (60 cm), in front of the hidden set
const ORDER = 180, ORDER_GLINT = 232

function ease(u: number): number {
  const x = Math.max(0, Math.min(1, u))
  return x * x * (3 - 2 * x)
}

export class SpecsFXShotPlates {
  private root: SceneObject | null = null
  private plate: SceneObject | null = null
  private mat: Material | null = null
  /** the outgoing shot, under the plate, during the dissolve at each cut */
  private prev: SceneObject | null = null
  private prevMat: Material | null = null
  private glint: SceneObject | null = null
  private glintMat: Material | null = null
  private w = 0
  private h = 0
  private hidden: SceneObject | null = null

  constructor(private productRoot: SceneObject, private camera: () => SceneObject | null, private productNode: string) {}

  private build(cam: SceneObject): void {
    this.root = child(cam, "SpecsFX_ShotPlates", new vec3(0, 0, -DIST))
    const c = cam.getComponent("Component.Camera") as Camera
    const fov = c ? c.fov : 1.4
    const aspect = c ? c.aspect : 9 / 16
    const viewH = 2 * DIST * Math.tan(fov / 2)
    const viewW = viewH * aspect
    // cover-fit a 9:16 render
    this.h = Math.max(viewH, viewW * 16 / 9) * 1.02
    this.w = this.h * 9 / 16
    this.prev = child(this.root, "PlatePrev")
    this.prevMat = unlitMaterial(new vec4(1, 1, 1, 1), {tex: TEX_STAR, twoSided: true, depthWrite: false})
    this.prevMat.mainPass.depthTest = false
    addVisual(this.prev, planeMesh(this.w, this.h), this.prevMat).setRenderOrder(ORDER - 1)
    this.plate = child(this.root, "Plate")
    this.mat = unlitMaterial(new vec4(1, 1, 1, 1), {tex: TEX_STAR, blend: BlendMode.Normal, twoSided: true, depthWrite: false})
    this.mat.mainPass.depthTest = false
    addVisual(this.plate, planeMesh(this.w, this.h), this.mat).setRenderOrder(ORDER)
    this.glint = child(this.plate, "Glint")
    this.glintMat = unlitMaterial(new vec4(1, 1, 1, 1), {tex: TEX_STAR, blend: BlendMode.Normal, twoSided: true, depthWrite: false})
    this.glintMat.mainPass.depthTest = false
    addVisual(this.glint, planeMesh(1, 1), this.glintMat).setRenderOrder(ORDER_GLINT)
    sfxLog("VFX", "shot plates ready: " + this.w.toFixed(1) + " x " + this.h.toFixed(1) + " cm at " + DIST + " cm")
  }

  private findNode(): SceneObject | null {
    let r: SceneObject | null = null
    const w = (o: SceneObject) => {
      if (o.name === this.productNode) r = o
      for (let i = 0; i < o.getChildrenCount() && !r; i++) w(o.getChild(i))
    }
    w(this.productRoot)
    return r
  }

  /** Per frame: `shots` = the look's shots (null = off), `t` = look clip time. */
  update(shots: PlateShot[] | null, t: number): void {
    if (!shots) {
      if (this.root) this.root.enabled = false
      if (this.hidden) {
        this.hidden.enabled = true
        this.hidden = null
      }
      return
    }
    const cam = this.camera()
    if (!cam) return
    if (!this.root) this.build(cam)
    this.root!.enabled = true
    if (!this.hidden) {
      const n = this.findNode()
      if (n && n.enabled) {
        n.enabled = false
        this.hidden = n
      }
    }
    let si = shots.findIndex((x) => t >= x.t0 && t < x.t1)
    if (si < 0) si = t < shots[0].t0 ? 0 : shots.length - 1
    const s = shots[si]
    if (this.mat!.mainPass.baseTex !== s.tex) this.mat!.mainPass.baseTex = s.tex
    // motion never stops at a cut: the incoming shot keeps pushing while the outgoing one (still moving) dissolves away
    const frame = (x: PlateShot, tt: number, o: SceneObject) => {
      const u = ease((tt - x.t0) / Math.max(0.01, x.t1 - x.t0))
      const zz = x.z[0] + (x.z[1] - x.z[0]) * u
      const tr = o.getTransform()
      tr.setLocalScale(new vec3(zz, zz, 1))
      const sx = x.x ? x.x[0] + (x.x[1] - x.x[0]) * u : 0
      tr.setLocalPosition(new vec3(sx * this.w, (x.y[0] + (x.y[1] - x.y[0]) * u) * this.h, 0))
      return zz
    }
    const z = frame(s, t, this.plate!)
    const DISSOLVE = 0.4
    const k = si > 0 ? (t - s.t0) / DISSOLVE : 1
    this.prev!.enabled = k < 1
    if (k < 1) {
      const p = shots[si - 1]
      this.prevMat!.mainPass.baseTex = p.tex
      frame(p, p.t1 + (t - s.t0) * 1.5, this.prev!)
    }
    this.mat!.mainPass.baseColor = new vec4(1, 1, 1, ease(k))
    // glint: a four-point star blooming on the stone on the beat
    let g = 0, rot = 0
    for (const g0 of s.glints) {
      const k = (t - g0) / 0.6
      if (k >= 0 && k <= 1) {
        g = Math.sin(k * Math.PI)
        rot = k * 0.5
      }
    }
    const gl = this.glint!
    gl.enabled = g > 0.01
    if (gl.enabled) {
      const tr = gl.getTransform()
      tr.setLocalPosition(new vec3((s.gem[0] - 0.5) * this.w, (s.gem[1] - 0.5) * this.h, 0.2))
      const size = this.w * 0.3 * g / z // keep the star's screen size steady while the frame zooms
      tr.setLocalScale(new vec3(size, size, 1))
      tr.setLocalRotation(quat.angleAxis(rot, vec3.forward()))
      this.glintMat!.mainPass.baseColor = new vec4(1, 0.96, 0.97, g)
    }
  }
}
