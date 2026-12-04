/**
 * SpecsFXRitual — the "motive" beat of an ad: the product does its ritual (cgi-product-ad skill §1).
 *
 *  canopen  — mist "pop" at the tab, then a glossy liquid ribbon erupts out of the opening, arcs up and
 *             coils down around the can, shedding droplets (anchor ref: Coke Zero 3D product animation).
 *  lipstick — the gold cap pops off and flies away, then the bullet swivels up out of the case.
 *  spritz   — one perfume spray: a fine mist cone shoots from the nozzle, fast then slow-mo, and drifts.
 *
 * Pure function of clip time. Drawn in the set's frame (from SpecsFXLook.frame) so camera moves carry it.
 * Owns: SpecsFX_Ritual objects (ribbon mesh, particle pool, lipstick cap). Restores the lipstick parts.
 */
import {addVisual, child, cylinderMesh, pbrMaterial, planeMesh, sphereMesh, unlitMaterial} from "./SpecsFXMeshes"
import {sfxLog} from "./SpecsFXLog"
import {SpecsFXLipCards} from "./SpecsFXLipCards"
import {SpecsFXFrost} from "./SpecsFXFrost"

export interface SetFrame {
  base: vec3
  k: number
  up: vec3
  fwd: vec3
}

const RINGS = 90
const SIDES = 12
const N_MIST = 110
const N_DROP = 14
const clamp01 = (u: number) => Math.max(0, Math.min(1, u))
const ease = (u: number) => 1 - Math.pow(1 - clamp01(u), 3)
const smooth = (u: number) => {
  const x = clamp01(u)
  return x * x * (3 - 2 * x)
}
const hex = (h: string, a = 1) => new vec4(parseInt(h.substr(1, 2), 16) / 255, parseInt(h.substr(3, 2), 16) / 255, parseInt(h.substr(5, 2), 16) / 255, a)
// deterministic per-index random
const rnd = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

export class SpecsFXRitual {
  private root: SceneObject
  private ribbonObj: SceneObject
  private ribbon: MeshBuilder
  private ribbonMat: Material
  private mist: SceneObject[] = []
  private mistMat: Material[] = []
  private drops: SceneObject[] = []
  private cap: SceneObject | null = null
  private lipParts: {o: SceneObject; pos: vec3; rot: quat}[] | null = null
  /** photoreal Blender-rendered image cards replace the real-time lipstick mesh during the ritual */
  private lipCards = new SpecsFXLipCards()
  /** Ruby Frost: sprite snow, powder gust, ruby glints */
  private frost: SpecsFXFrost | null = null
  private current: string | null = null

  constructor(private productRoot: SceneObject) {
    this.root = child(productRoot, "SpecsFX_Ritual")
    // ribbon: fixed-topology tube; growth collapses the rings past the tip (no per-frame allocation)
    this.ribbon = new MeshBuilder([
      {name: "position", components: 3},
      {name: "normal", components: 3, normalized: true},
      {name: "texture0", components: 2}
    ])
    this.ribbon.topology = MeshTopology.Triangles
    this.ribbon.indexType = MeshIndexType.UInt16
    const idx: number[] = []
    for (let r = 0; r <= RINGS; r++) for (let s = 0; s <= SIDES; s++) this.ribbon.appendVerticesInterleaved([0, 0, 0, 0, 1, 0, s / SIDES, r / RINGS])
    for (let r = 0; r < RINGS; r++)
      for (let s = 0; s < SIDES; s++) {
        const a = r * (SIDES + 1) + s, b = a + SIDES + 1
        idx.push(a, b, a + 1, a + 1, b, b + 1)
      }
    this.ribbon.appendIndices(idx)
    this.ribbon.updateMesh()
    this.ribbonObj = child(this.root, "Ribbon")
    this.ribbonMat = pbrMaterial(hex("#ffcf4a"), 0.0, 0.03)
    try {
      this.ribbonMat.mainPass.twoSided = true
    } catch (e) {}
    addVisual(this.ribbonObj, this.ribbon.getMesh(), this.ribbonMat)
    const sph = sphereMesh(1, 6, 8)
    for (let i = 0; i < N_MIST; i++) {
      const o = child(this.root, "Mist" + i)
      const m = unlitMaterial(hex("#ffffff", 0.5), {blend: BlendMode.Normal, depthWrite: false})
      addVisual(o, sph, m)
      this.mist.push(o)
      this.mistMat.push(m)
    }
    for (let i = 0; i < N_DROP; i++) {
      const o = child(this.root, "Drop" + i)
      addVisual(o, sph, this.ribbonMat)
      this.drops.push(o)
    }
    this.root.enabled = false
  }

  /** Per frame: `kind` = active ritual (null = none), `t` = clip-local time, `f` = the set frame. */
  update(kind: string | null, t: number, f: SetFrame | null, liquid: string): void {
    if (kind !== this.current) {
      if (this.current === "lipstick") this.restoreLipstick()
      if (this.current === "lidopen") this.restoreLid()
      this.current = kind
      this.root.enabled = !!kind
      if (kind) sfxLog("VFX", "ritual: " + kind)
    }
    if (kind !== "ringreveal" && this.frost) this.frost.update(null, null)
    if (!kind || !f) return
    const tr = this.root.getTransform()
    tr.setWorldPosition(f.base)
    tr.setWorldRotation(quat.lookAt(f.fwd.uniformScale(-1), f.up)) // local +X = right, +Y = up, +Z = toward viewer
    tr.setWorldScale(new vec3(f.k, f.k, f.k))
    this.ribbonObj.enabled = kind === "canopen"
    for (const d of this.drops) d.enabled = false
    for (const m of this.mist) m.enabled = false
    if (kind === "canopen") this.canOpen(t, liquid)
    else if (kind === "spritz") this.spritz(t)
    else if (kind === "lipstick") this.lipstick(t)
    else if (kind === "lidopen") this.lidOpen(t)
    if (!this.frost) this.frost = new SpecsFXFrost(this.productRoot)
    this.frost.update(kind === "ringreveal" ? t : null, kind === "ringreveal" ? f : null)
  }

  // ------------------------------------------------------------------ can open + liquid ribbon
  private path(s: number, t: number): vec3 {
    // rise out of the opening, arc over, then coil down around the can (cm, base-relative)
    const spin = 0.35 * Math.max(0, t - 3.5) // keeps flowing after it has grown
    if (s < 0.22) {
      const u = s / 0.22
      return new vec3(3.2 * u * u, 22.5 + 10 * Math.sin(u * Math.PI * 0.55), 1.2 * u)
    }
    const u = (s - 0.22) / 0.78
    const th = 0.25 + u * Math.PI * 2 * 1.35 + spin
    const r = 3.4 + 5.2 * smooth(u / 0.25) + 0.6 * Math.sin(u * 17)
    return new vec3(Math.cos(th) * r, 32 - 27 * u + 0.8 * Math.sin(u * 11 + t), Math.sin(th) * r)
  }

  private canOpen(t: number, liquid: string): void {
    const c = hex(liquid)
    this.ribbonMat.mainPass.baseColor = c
    // eruption: exponential release (fast out of the tab) → slow-mo coil (cgi-product-ad §4, Coke Zero anchor)
    const gu = clamp01((t - 1.25) / 2.6)
    const g = gu >= 1 ? 1 : (1 - Math.pow(2, -9 * gu)) / (1 - Math.pow(2, -9))
    const tip = Math.max(0.0001, g)
    const tail = smooth((t - 9.5) / 1.5) * 0.98 // the stream drains away before the packshot
    const pts: vec3[] = []
    for (let r = 0; r <= RINGS; r++) {
      const s = tail + (tip - tail) * (r / RINGS)
      pts.push(this.path(s, t))
    }
    for (let r = 0; r <= RINGS; r++) {
      const p = pts[r]
      const q = pts[Math.min(RINGS, r + 1)].sub(pts[Math.max(0, r - 1)])
      const tan = q.length > 1e-5 ? q.normalize() : vec3.up()
      const ref = Math.abs(tan.y) > 0.9 ? new vec3(1, 0, 0) : vec3.up()
      const nA = tan.cross(ref).normalize()
      const nB = tan.cross(nA).normalize()
      const v = r / RINGS
      // thick at the source, tapering to a fine tip, with travelling bulges
      const rad = (1.25 * (1 - v) + 0.22) * (1 + 0.18 * Math.sin(v * 24 - t * 9)) * (g > 0.0002 ? 1 : 0)
      for (let s = 0; s <= SIDES; s++) {
        const a = (s / SIDES) * Math.PI * 2
        const n = nA.uniformScale(Math.cos(a)).add(nB.uniformScale(Math.sin(a)))
        const pos = p.add(n.uniformScale(rad))
        this.ribbon.setVertexInterleaved(r * (SIDES + 1) + s, [pos.x, pos.y, pos.z, n.x, n.y, n.z, s / SIDES, v])
      }
    }
    this.ribbon.updateMesh()
    // droplets shed from the travelling tip (ballistic, from fixed launch times)
    for (let i = 0; i < N_DROP; i++) {
      const t0 = 1.6 + i * 0.22
      const tau = t - t0
      const o = this.drops[i]
      if (tau < 0 || tau > 2.2 || t > 10) continue
      o.enabled = true
      const s0 = ease((t0 - 1.25) / 2.4)
      const p0 = this.path(s0, t0)
      const v0 = new vec3((rnd(i, 1) - 0.5) * 30, 10 + rnd(i, 2) * 20, (rnd(i, 3) - 0.5) * 30)
      const pos = p0.add(v0.uniformScale(tau)).add(new vec3(0, -0.5 * 60 * tau * tau, 0))
      const sc = 0.25 + 0.35 * rnd(i, 4)
      o.getTransform().setLocalPosition(pos)
      o.getTransform().setLocalScale(new vec3(sc, sc * 1.15, sc))
    }
    // the "pop": a short mist puff out of the tab as the can opens
    this.puff(t, 1.05, new vec3(0.8, 22.8, 0.6), new vec3(0, 1, 0.15), 0.65, 50, "#ffffff")
  }

  // ------------------------------------------------------------------ perfume spritz
  private spritz(t: number): void {
    // nozzle just under the cap; the ritual shot looks from yaw ≈ -70°, so this local direction crosses the frame
    const dir = new vec3(0.34, 0.1, -0.94)
    this.puff(t, 1.7, dir.uniformScale(1.8).add(new vec3(0, 17.5, 0)), dir, 0.3, 38, "#fff3dc")
  }

  /** A cone of mist from `p0` along `dir`: fast exponential exit, slow-mo drift, slight rise, fade. */
  private puff(t: number, t0: number, p0: vec3, dir: vec3, spread: number, speed: number, col: string): void {
    const d = dir.normalize()
    const ref = Math.abs(d.y) > 0.9 ? new vec3(1, 0, 0) : vec3.up()
    const a = d.cross(ref).normalize(), b = d.cross(a).normalize()
    const c = hex(col)
    for (let i = 0; i < N_MIST; i++) {
      const ts = t0 + rnd(i, 5) * 0.28
      const tau = t - ts
      if (tau < 0 || tau > 3.2) continue
      const o = this.mist[i]
      o.enabled = true
      const ang = rnd(i, 6) * Math.PI * 2, rr = Math.sqrt(rnd(i, 7)) * spread
      const v = d.add(a.uniformScale(Math.cos(ang) * rr)).add(b.uniformScale(Math.sin(ang) * rr)).normalize().uniformScale(speed * (0.5 + rnd(i, 8)))
      const drag = 3.2
      const travel = (1 - Math.exp(-drag * tau)) / drag
      const pos = p0.add(v.uniformScale(travel)).add(new vec3(0, 1.6 * tau, 0))
      const big = i % 7 === 0 // a few soft cloud puffs among the fine droplets
      const sc = (big ? 1.6 + 2.2 * tau : 0.22 + 0.3 * rnd(i, 9) + 0.25 * tau) * (1 + 0.6 * tau)
      const alpha = (big ? 0.16 : 0.75) * Math.min(1, tau / 0.05) * (1 - smooth(tau / 3.2))
      o.getTransform().setLocalPosition(pos)
      o.getTransform().setLocalScale(new vec3(sc, sc, sc))
      this.mistMat[i].mainPass.baseColor = new vec4(c.x, c.y, c.z, alpha) // straight alpha (premultiplying greyed the mist)
    }
  }

  // ------------------------------------------------------------------ lipstick: cap off, swivel up
  private lipFind(): {bullet: SceneObject[]; scene: SceneObject} | null {
    let lip: SceneObject | null = null
    const walk = (o: SceneObject) => {
      if (o.name === "Product_Lipstick") lip = o
      for (let i = 0; i < o.getChildrenCount() && !lip; i++) walk(o.getChild(i))
    }
    walk(this.productRoot)
    if (!lip) return null
    let scene: SceneObject | null = null
    const parts: SceneObject[] = []
    const walk2 = (o: SceneObject) => {
      if (o.name === "Bullet" || o.name === "Sleeve") {
        parts.push(o)
        scene = o.getParent()
      }
      for (let i = 0; i < o.getChildrenCount(); i++) walk2(o.getChild(i))
    }
    walk2(lip)
    return scene ? {bullet: parts, scene} : null
  }

  private lipstick(t: number): void {
    const f = this.lipFind()
    if (!f) return
    const up0 = ease((t - 1.25) / 0.9)
    const sq0 = t > 1.0 && t < 1.25 ? -0.0015 * Math.sin(((t - 1.0) / 0.25) * Math.PI) : 0
    const ru0 = clamp01((t - 1.7) / 2.0)
    const rise0 = ru0 >= 1 ? 1 : 1 + 2.2 * Math.pow(ru0 - 1, 3) + 1.2 * Math.pow(ru0 - 1, 2)
    this.lipCards.update(f.scene, t, rise0, up0, sq0)
    if (this.lipCards) return
    if (!this.lipParts) this.lipParts = f.bullet.map((o) => ({o, pos: o.getTransform().getLocalPosition(), rot: o.getTransform().getLocalRotation()}))
    if (!this.cap) {
      this.cap = child(f.scene, "SpecsFX_LipCap")
      addVisual(this.cap, cylinderMesh(0.0114, 0.074, 64), pbrMaterial(hex("#e2b46a"), 1, 0.2))
    }
    this.cap.enabled = true
    // cap: sits on → tiny anticipation squeeze → pops up, tilts and flies off to the side
    const up = ease((t - 1.25) / 0.9)
    const squeeze = t > 1.0 && t < 1.25 ? -0.0015 * Math.sin(((t - 1.0) / 0.25) * Math.PI) : 0
    const ct = this.cap.getTransform()
    ct.setLocalPosition(new vec3(0.06 * up * up, 0.094 + squeeze + 0.07 * up, 0.02 * up))
    ct.setLocalRotation(quat.angleAxis(-1.1 * up, new vec3(0, 0, 1)))
    this.cap.enabled = t < 2.6
    // bullet + sleeve: retracted inside the case, then swivel up (slow, satisfying), one full turn
    // fast start, long decelerating swivel with a tiny settle overshoot (lipstick anchor 5TD1: slow, satisfying)
    const ru = clamp01((t - 1.7) / 2.0)
    const rise = ru >= 1 ? 1 : 1 + 2.2 * Math.pow(ru - 1, 3) + 1.2 * Math.pow(ru - 1, 2)
    for (const p of this.lipParts) {
      const tr = p.o.getTransform()
      tr.setLocalPosition(p.pos.add(new vec3(0, -0.066 * (1 - rise), 0))) // fully hidden in the case when closed
      tr.setLocalRotation(quat.angleAxis(Math.PI * 2 * rise, vec3.up()).multiply(p.rot))
    }
  }

  private restoreLipstick(): void {
    this.lipCards.hide()
    if (this.lipParts) for (const p of this.lipParts) {
      p.o.getTransform().setLocalPosition(p.pos)
      p.o.getTransform().setLocalRotation(p.rot)
    }
    this.lipParts = null
    if (this.cap) this.cap.enabled = false
  }

  // ------------------------------------------------------------------ laptop: lid swings open, screen wakes
  // tools/prepare_captured_glb.py ... laptop splits the model into "Base" + "Lid_<deg>" (origin on the hinge,
  // hinge along local X, screen facing +Z); the lid starts folded flat and swings up to its modelled angle.
  private lid: {o: SceneObject; rot: quat; openRad: number; glow: SceneObject; glowMat: Material} | null = null

  private lidFind(): void {
    if (this.lid) return
    let lid: SceneObject | null = null
    const walk = (o: SceneObject) => {
      if (o.name.indexOf("Lid_") === 0) lid = o
      for (let i = 0; i < o.getChildrenCount() && !lid; i++) walk(o.getChild(i))
    }
    walk(this.productRoot)
    if (!lid) return
    const l = lid as SceneObject
    const deg = parseFloat(l.name.substring(4)) || 100
    // the screen glow: a cool additive card just in front of the lid's inner face, sized from the lid mesh
    let mn = new vec3(-0.15, 0, -0.01), mx = new vec3(0.15, 0.22, 0.01)
    const findMesh = (o: SceneObject): RenderMeshVisual | null => {
      const v = o.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
      if (v && v.mesh) return v
      for (let i = 0; i < o.getChildrenCount(); i++) {
        const r = findMesh(o.getChild(i))
        if (r) return r
      }
      return null
    }
    const mv = findMesh(l)
    if (mv) {
      mn = mv.mesh.aabbMin
      mx = mv.mesh.aabbMax
    }
    const glow = child(l, "SpecsFX_ScreenGlow", new vec3((mn.x + mx.x) / 2, mn.y + (mx.y - mn.y) * 0.55, mx.z + (mx.z - mn.z) * 0.08))
    const glowMat = unlitMaterial(new vec4(0, 0, 0, 0), {blend: BlendMode.Add, twoSided: true, depthWrite: false})
    addVisual(glow, planeMesh((mx.x - mn.x) * 0.86, (mx.y - mn.y) * 0.78), glowMat)
    this.lid = {o: l, rot: l.getTransform().getLocalRotation(), openRad: (deg * Math.PI) / 180, glow, glowMat}
    sfxLog("VFX", "lid found: " + l.name + " open " + deg + " deg")
  }

  private lidOpen(t: number): void {
    this.lidFind()
    if (!this.lid) return
    // closed for a beat, a small "unlatch" lift, then a long decelerating swing with a soft settle
    const u = clamp01((t - 0.6) / 2.2)
    const swing = u >= 1 ? 1 : 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2)
    const latch = t > 0.35 && t < 0.6 ? 0.05 * Math.sin(((t - 0.35) / 0.25) * Math.PI) : 0
    const closedBy = this.lid.openRad * (1 - swing) - latch // radians still to fold toward the front (+Z)
    this.lid.o.getTransform().setLocalRotation(quat.angleAxis(closedBy, new vec3(1, 0, 0)).multiply(this.lid.rot))
    // screen wakes once the lid is mostly up: quick bloom, then a steady cool glow that breathes slightly
    const wake = smooth((swing - 0.55) / 0.35) * (u > 0 ? 1 : 0)
    const flash = t > 2.2 && t < 3.0 ? 0.35 * Math.sin(((t - 2.2) / 0.8) * Math.PI) : 0
    const a = Math.min(1, wake * (0.55 + 0.04 * Math.sin(t * 2.1)) + flash)
    this.lid.glowMat.mainPass.baseColor = new vec4(0.55 * a, 0.72 * a, 1.0 * a, 1)
    this.lid.glow.enabled = a > 0.01
  }

  private restoreLid(): void {
    if (!this.lid) return
    this.lid.o.getTransform().setLocalRotation(this.lid.rot)
    this.lid.glow.enabled = false
  }
}
