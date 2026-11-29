/**
 * SpecsFXFrost — the "Ruby Frost" ritual (ring in a winter night) as soft SPRITE particles (camera-facing textured
 * quads), not mesh spheres:
 *   - falling snow around the ring for the whole clip (depth-sorted around the product card, sway, near flakes bigger)
 *   - the gust (≈1.5 s): powder bursts off the ring — fast exponential exit, slow-mo drift down-wind, grows and fades
 *   - glints: a four-point star blooms on the ruby on the beat (3.3 / 7.2 / 10.8 s) with two small prong sparkles
 * Pure function of clip time (scrub / record replay exactly). Sprites: Assets/SpecsFX/VFX/sprite_{soft,flake,star}.png.
 * Owns: SpecsFX_Frost objects.
 */
import {addVisual, child, planeMesh, unlitMaterial} from "./SpecsFXMeshes"
import {sfxLog} from "./SpecsFXLog"

const TEX_SOFT = requireAsset("../../SpecsFX/VFX/sprite_soft.png") as Texture
const TEX_FLAKE = requireAsset("../../SpecsFX/VFX/sprite_flake.png") as Texture
const TEX_STAR = requireAsset("../../SpecsFX/VFX/sprite_star.png") as Texture

const N_FALL = 170
/** the first N_NEAR falling sprites are big soft out-of-focus flakes passing close to the lens */
const N_NEAR = 26
const N_GUST = 60
const N_GLINT = 3
const GLINTS = [3.3, 7.2, 10.8]
/** gem centre on the ring model: 0.79 of the 0.95 dm Blender ring, which is 0.22 product-node units tall */
const GEM_H = 0.22 * (0.79 / 0.95)
const ORDER_BEHIND = 150, ORDER_FRONT = 220

interface Sprite {
  obj: SceneObject
  rmv: RenderMeshVisual
  mat: Material
}

function rnd(i: number, k: number): number {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return x - Math.floor(x)
}
function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x))
}

export class SpecsFXFrost {
  private root: SceneObject | null = null
  private fall: Sprite[] = []
  private gust: Sprite[] = []
  private glint: Sprite[] = []
  private cam: SceneObject | null = null
  private ring: SceneObject | null = null

  constructor(private productRoot: SceneObject) {}

  private find(root: SceneObject | null, name: string): SceneObject | null {
    let r: SceneObject | null = null
    const w = (o: SceneObject) => {
      if (o.name === name) r = o
      for (let i = 0; i < o.getChildrenCount() && !r; i++) w(o.getChild(i))
    }
    if (root) w(root)
    else for (let i = 0; i < global.scene.getRootObjectsCount() && !r; i++) w(global.scene.getRootObject(i))
    return r
  }

  private sprite(name: string, tex: Texture): Sprite {
    const o = child(this.root!, name)
    const mat = unlitMaterial(new vec4(1, 1, 1, 1), {tex, blend: BlendMode.Normal, twoSided: true, depthWrite: false})
    const rmv = addVisual(o, planeMesh(1, 1), mat)
    return {obj: o, rmv, mat}
  }

  private build(): void {
    this.root = global.scene.createSceneObject("SpecsFX_Frost")
    for (let i = 0; i < N_FALL; i++) this.fall.push(this.sprite("Flake" + i, i < N_NEAR ? TEX_SOFT : TEX_FLAKE))
    for (let i = 0; i < N_GUST; i++) this.gust.push(this.sprite("Powder" + i, TEX_SOFT))
    for (let i = 0; i < N_GLINT; i++) this.glint.push(this.sprite("Glint" + i, TEX_STAR))
    this.cam = this.find(null, "Camera Object")
    this.ring = this.find(this.productRoot, "Product_Ring")
    sfxLog("VFX", "frost ready: " + (N_FALL + N_GUST + N_GLINT) + " sprites" + (this.ring ? "" : " (no Product_Ring)"))
  }

  /** `t` = clip time of the ritual (null = off), `f` = the ad's set frame (product base, cm scale k, up, forward). */
  update(t: number | null, f: {base: vec3; k: number; up: vec3; fwd: vec3} | null): void {
    if (t === null || !f) {
      if (this.root) this.root.enabled = false
      return
    }
    if (!this.root) this.build()
    this.root!.enabled = true
    const camT = this.cam ? this.cam.getTransform() : null
    const camRot = camT ? camT.getWorldRotation() : quat.lookAt(f.fwd.uniformScale(-1), f.up)
    const eye = camT ? camT.getWorldPosition() : f.base.add(f.fwd.uniformScale(-60 * f.k))
    const right = f.fwd.cross(f.up).normalize()
    const k = f.k
    const toEye = eye.sub(f.base).normalize()
    // product-relative frame point (cm) → world
    const at = (x: number, y: number, z: number) => f.base.add(right.uniformScale(x * k)).add(f.up.uniformScale(y * k)).add(f.fwd.uniformScale(z * k))
    const place = (s: Sprite, p: vec3, size: number, alpha: number, col: vec3, roll: number = 0, stretch: number = 1) => {
      const on = alpha > 0.003 && size > 0
      s.obj.enabled = on
      if (!on) return
      const tr = s.obj.getTransform()
      tr.setWorldPosition(p)
      tr.setWorldRotation(roll ? camRot.multiply(quat.angleAxis(roll, vec3.forward())) : camRot)
      tr.setWorldScale(new vec3(size * k, size * k * stretch, size * k))
      s.mat.mainPass.baseColor = new vec4(col.x, col.y, col.z, alpha) // straight alpha: premultiplying here greyed the powder
      // in front of the product card when nearer the eye than the product, else behind it
      s.rmv.setRenderOrder(p.sub(f.base).dot(toEye) > 0 ? ORDER_FRONT : ORDER_BEHIND)
    }
    const snow = new vec3(0.92, 0.95, 1.0)

    // 1. falling snow in three depths, one wind field (gusts sway everything together):
    //    near = big soft out-of-focus flakes sweeping past the lens (stretched = motion blur),
    //    mid = flakes around the ring, far = small crisp flakes drifting behind it
    const wind = 2.5 * Math.sin(t * 0.7) + 1.2 * Math.sin(t * 1.9 + 1.3)
    for (let i = 0; i < N_FALL; i++) {
      const near = i < N_NEAR
      const far = !near && i % 3 === 0
      const zr = near ? -18 - rnd(i, 5) * 14 : far ? 12 + rnd(i, 5) * 30 : (rnd(i, 5) - 0.5) * 22 // − = toward the camera
      const span = near ? 60 : 48
      const sp = (near ? 11 : far ? 3.5 : 6) * (0.7 + 0.6 * rnd(i, 1)) // cm/s
      const y = span - ((rnd(i, 2) * span + sp * t) % span) - 6
      const x = (rnd(i, 3) - 0.5) * (near ? 46 : 70) + Math.sin(t * (0.5 + rnd(i, 4)) + i) * 1.8 + wind * (near ? 1.6 : 1) * (0.5 + rnd(i, 7))
      const size = near ? 3.2 + 3.5 * rnd(i, 6) : far ? 0.35 + 0.35 * rnd(i, 6) : 0.6 + 0.7 * rnd(i, 6)
      const fade = clamp01((y + 6) / 5) * clamp01((span - 6 - y) / 6)
      const a = (near ? 0.38 : far ? 0.7 : 0.9) * fade
      place(this.fall[i], at(x, y, zr), size, a, snow, 0, near ? 1.5 : 1.15)
    }

    // 2. the gust: powder bursts off the ring and drifts down-wind (+x)
    const T0 = 1.5
    for (let i = 0; i < N_GUST; i++) {
      const ts = T0 + rnd(i, 10) * 0.25
      const tau = t - ts
      if (tau < 0 || tau > 4) {
        this.gust[i].obj.enabled = false
        continue
      }
      const ang = rnd(i, 11) * Math.PI * 2
      const lift = 0.35 + 0.65 * rnd(i, 12)
      const v = new vec3(Math.cos(ang) * 0.7 + 0.9, lift * 1.1, Math.sin(ang) * 0.7).uniformScale(9 + 10 * rnd(i, 13))
      const drag = 3.0
      const travel = (1 - Math.exp(-drag * tau)) / drag
      const p0 = new vec3((rnd(i, 14) - 0.5) * 4, 0.5 + rnd(i, 15) * 3, (rnd(i, 16) - 0.5) * 3)
      const p = p0.add(v.uniformScale(travel)).add(new vec3(2.2 * tau, -0.6 * tau * tau, 0))
      const size = (2.0 + 4.0 * rnd(i, 17)) * (1 + 1.1 * tau)
      const a = 0.85 * clamp01(tau / 0.06) * (1 - clamp01(tau / 4)) * (1 - clamp01(tau / 4))
      place(this.gust[i], at(p.x, p.y, p.z), size, a, snow)
    }

    // 3. glints on the ruby (and two prongs), on the beat
    let gem = at(0, 7.2, 0)
    if (this.ring) {
      const rt = this.ring.getTransform()
      gem = rt.getWorldPosition().add(rt.getWorldRotation().multiplyVec3(vec3.up()).uniformScale(GEM_H * rt.getWorldScale().y))
    }
    gem = gem.add(toEye.uniformScale(1.0 * k)) // just in front of the stone
    for (let g = 0; g < N_GLINT; g++) {
      let best = 0, rot = 0
      for (const t0 of GLINTS) {
        const u = (t - t0 - g * 0.12) / 0.55
        if (u >= 0 && u <= 1) {
          best = Math.sin(u * Math.PI)
          rot = u * 0.6
        }
      }
      const off = g === 0 ? vec3.zero() : right.uniformScale((g === 1 ? -1.6 : 1.7) * k).add(f.up.uniformScale((g === 1 ? -0.6 : 0.5) * k))
      const size = (g === 0 ? 15 : 5) * best
      this.glint[g].rmv.setRenderOrder(ORDER_FRONT + 5)
      place(this.glint[g], gem.add(off), size, best, g === 0 ? new vec3(1, 0.93, 0.95) : new vec3(0.9, 0.95, 1), rot)
      this.glint[g].rmv.setRenderOrder(ORDER_FRONT + 5)
    }
  }
}
