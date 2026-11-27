/**
 * SpecsFXBloom — the "Petal bloom" element (Blush Bloom template), using Blender-made premade assets
 * (Assets/SpecsFX/Bloom: a cupped rose-petal mesh and a satin cloth, built by devpost/blender/bloom_assets.py).
 *
 *  - Satin: the product sits on a folded satin sheet (the reference ads' velvet / satin set).
 *  - Petals: they swirl up out of the product's base, then fall like real petals: a slow drift down with
 *    a pendulum sway, the petal banking into each swing, a lazy spin, and some passing right by the lens.
 *
 * Pure function of clip time (scrub / record replay exactly). Owns: the BloomRig children.
 */
import {addVisual, child, pbrMaterial} from "./SpecsFXMeshes"
import {sfxLog} from "./SpecsFXLog"

interface Petal {
  obj: SceneObject
  x: number // set-local start offset from the product centre (cm)
  z: number
  y0: number // height where its fall starts
  fall: number // cm/s
  sway: number // pendulum amplitude (cm)
  w: number // pendulum rate (rad/s)
  ph: number
  spin: number
  size: number
  delay: number
}

const N = 34
const TINTS = ["#ff8fbc", "#f25a92", "#ffc2da", "#e0457b", "#ffd8e6"]
const clamp01 = (u: number) => Math.max(0, Math.min(1, u))
const smooth = (u: number) => {
  const x = clamp01(u)
  return x * x * (3 - 2 * x)
}
const hex = (h: string, a = 1) => new vec4(parseInt(h.substr(1, 2), 16) / 255, parseInt(h.substr(3, 2), 16) / 255, parseInt(h.substr(5, 2), 16) / 255, a)

export class SpecsFXBloom {
  private rig: SceneObject | null = null
  private satin: SceneObject | null = null
  private petals: Petal[] = []
  private active = false

  constructor(private productRoot: SceneObject, private product: SceneObject) {
    const find = (o: SceneObject, n: string): SceneObject | null => {
      if (o.name === n) return o
      for (let i = 0; i < o.getChildrenCount(); i++) {
        const r = find(o.getChild(i), n)
        if (r) return r
      }
      return null
    }
    this.rig = find(productRoot, "SpecsFX_BloomRig")
    if (!this.rig) {
      sfxLog("VFX", "Bloom rig missing (SpecsFX_BloomRig)")
      return
    }
    this.satin = find(this.rig, "Bloom_Satin")
    if (this.satin) {
      // glossy satin sheen (the imported material shades flat): low roughness so the folds catch the rims + env
      const sm = pbrMaterial(hex("#8c1446"), 0, 0.26)
      const paint = (o: SceneObject) => {
        const v = o.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
        if (v) v.mainMaterial = sm
        for (let i = 0; i < o.getChildrenCount(); i++) paint(o.getChild(i))
      }
      paint(this.satin)
    }
    const src = find(this.rig, "Bloom_Petal")
    const mesh = src ? this.meshOf(src) : null
    if (src) src.enabled = false
    if (!mesh) {
      sfxLog("VFX", "Bloom petal mesh missing")
      return
    }
    // a petal material per tint: soft satin sheen, two-sided, slightly translucent edges read via the rims
    const mats = TINTS.map((t) => {
      const m = pbrMaterial(hex(t), 0, 0.42)
      try {
        m.mainPass.twoSided = true
      } catch (e) {}
      return m
    })
    let seed = 7
    const rnd = (a: number, b: number) => {
      seed = (seed * 16807) % 2147483647
      return a + ((seed - 1) / 2147483646) * (b - a)
    }
    for (let i = 0; i < N; i++) {
      const o = child(this.rig, "Petal" + i)
      addVisual(o, mesh, mats[i % mats.length])
      // a third of them close to the lens side (+z toward the viewer at set start) for foreground depth
      const near = i % 3 === 0
      this.petals.push({
        obj: o,
        x: rnd(-34, 34),
        z: near ? rnd(10, 20) : rnd(-30, 8),
        y0: rnd(10, 46),
        fall: rnd(4.5, 8),
        sway: rnd(3, 7),
        w: rnd(1.4, 2.4),
        ph: rnd(0, 6.28),
        spin: rnd(-0.9, 0.9),
        size: rnd(0.45, 0.7),
        delay: rnd(0, 1.2)
      })
    }
    this.rig.enabled = false
    sfxLog("VFX", "Bloom ready: " + N + " petals" + (this.satin ? " + satin" : ""))
  }

  private meshOf(o: SceneObject): RenderMesh | null {
    const v = o.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
    if (v && v.mesh) return v.mesh
    for (let i = 0; i < o.getChildrenCount(); i++) {
      const m = this.meshOf(o.getChild(i))
      if (m) return m
    }
    return null
  }

  get isActive(): boolean {
    return this.active
  }

  /** Per frame: `t` = clip-local time of the "bloom" clip (null = off). Returns the product's hero turn (deg). */
  update(t: number | null): number {
    if (!this.rig) return 0
    const on = t !== null
    if (on !== this.active) {
      this.active = on
      this.rig.enabled = on
      sfxLog("VFX", on ? "Bloom on" : "Bloom off")
    }
    if (!on) return 0
    const pt = this.product.getTransform()
    const k = Math.max(0.2, pt.getWorldScale().y) // studio product size (1 = the authored ~22 cm hero)
    const rt = this.rig.getTransform()
    const inv = rt.getInvertedWorldTransform()
    const base = inv.multiplyPoint(pt.getWorldPosition())
    const ws = rt.getWorldScale().y || 1
    const u = (179 * k) / ws // Blender metres → local units (×179: same import scale as the hero products)
    const cm = k / ws // 1 cm in rig-local units
    if (this.satin) {
      const st = this.satin.getTransform()
      st.setLocalPosition(base.add(new vec3(0, -0.6 * cm, 0)))
      st.setLocalRotation(quat.angleAxis(0.5, new vec3(0, 1, 0))) // GLB is already Y-up: lies flat, folds run diagonally
      st.setLocalScale(new vec3(u, u, u))
    }
    const centre = base.add(new vec3(0, 11 * cm, 0))
    for (const p of this.petals) {
      const tt = t! - p.delay
      if (tt <= 0) {
        p.obj.enabled = false
        continue
      }
      p.obj.enabled = true
      // phase 1 (0..1.6 s): spiral up out of the base; phase 2: the flutter fall
      const s = smooth(tt / 1.6)
      const ang = p.ph + tt * 2.6
      const rad = 4 + 20 * s
      const swirl = new vec3(Math.cos(ang) * rad, -9 + (p.y0 + 9) * s, Math.sin(ang) * rad)
      const ft = Math.max(0, tt - 1.2)
      const sw = Math.sin(p.w * ft + p.ph)
      let y = p.y0 - p.fall * ft
      y = ((((y + 22) % 72) + 72) % 72) - 22 // recycle: fallen petals re-enter from above
      const fall = new vec3(p.x + p.sway * sw, y, p.z + p.sway * 0.5 * Math.cos(p.w * ft + p.ph))
      const m = smooth((tt - 1.0) / 0.9)
      const pos = swirl.uniformScale(1 - m).add(fall.uniformScale(m))
      const tr = p.obj.getTransform()
      tr.setLocalPosition(centre.add(pos.uniformScale(cm)))
      // bank into the swing (pendulum), lazy spin, slight pitch flutter
      const bank = 0.75 * Math.cos(p.w * ft + p.ph)
      tr.setLocalRotation(
        quat
          .angleAxis(p.spin * tt + p.ph, new vec3(0, 1, 0))
          .multiply(quat.angleAxis(bank, new vec3(0, 0, 1)))
          .multiply(quat.angleAxis(0.35 * Math.sin(p.w * 2 * ft), new vec3(1, 0, 0)))
      )
      const sc = u * p.size * smooth(tt / 0.25)
      tr.setLocalScale(new vec3(sc, sc, sc))
    }
    return 10 * t! // slow hero turn
  }
}
