/**
 * SpecsFXLimeBurst — the "Lime Burst" premium template, rendered live in the Lens (no Blender at
 * runtime). Two timeline presets drive it:
 *
 *  "limeburst" (VFX) — the can spins in and plunges into a baked liquid splash (10-frame flipbook,
 *    one frame per ~0.12 s), 13 lime / lemon wholes + halves and ice cubes burst outward fast and
 *    settle in slow motion (exponential ease-out), the can turns slowly, then holds for the packshot.
 *    It also switches on the ad look: an emerald void, a hard white directional key, a white rim and a
 *    lime-tinted rim, low ambient, and an environment map for reflections on the glossy can.
 *  "limecam" (Camera) — a cinematic shot list. On Specs the camera is your head, so the "camera
 *    move" is done by moving the whole set relative to you: close label → burst wide → low splash →
 *    hero packshot (hard cuts, a slow push inside each shot). The set returns exactly when it ends.
 *
 * Everything is a pure function of the clip time, so scrubbing and Record replay exactly.
 * Owns: the LimeBurst rig objects + its lights. Must not: touch UI or app state.
 */
import {addVisual, child, sphereMesh, boxMesh, unlitMaterial, pbrMaterial} from "./SpecsFXMeshes"
import {sfxLog} from "./SpecsFXLog"

const ENVMAP = requireAsset("../../SpecsFX/LimeBurst/env_emerald.png") as Texture

interface Piece {
  obj: SceneObject
  dir: vec3
  dist: number
  spinAxis: vec3
  spin: number
  delay: number
  base: vec3
  scale: number
}

/** clip-local time windows (s) */
const IMPACT = 1.05 // can hits the liquid
const SPLASH_FRAME = 0.12
const BURST_LEN = 3.6

const easeOutExpo = (u: number) => (u >= 1 ? 1 : 1 - Math.pow(2, -10 * Math.max(0, u)))
const easeOutCubic = (u: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, u)), 3)
const clamp01 = (u: number) => Math.max(0, Math.min(1, u))

/** Shot list for "limecam": [start, end, distance cm, height cm (product centre vs eye), yaw deg, pitch deg, push cm] */
const SHOTS: [number, number, number, number, number, number, number][] = [
  [0, 2.6, 62, -4, 28, 0, 10], // close on the label as the can spins in
  [2.6, 6.2, 105, -12, 0, 6, 10], // wide: the burst
  [6.2, 9.0, 62, 6, -22, -12, 8], // low angle: splash + fruit drifting
  [9.0, 12.5, 66, -3, 0, 0, 10] // packshot push-in
]

export class SpecsFXLimeBurst {
  readonly rig: SceneObject | null
  private pieces: Piece[] = []
  private splash: SceneObject[] = []
  private ice: Piece[] = []
  private voidSphere: SceneObject | null = null
  private lights: SceneObject | null = null
  private active = false
  private camOn = false
  private camBase: {pos: vec3; rot: quat; eye: vec3; fwd: vec3; up: vec3; right: vec3; pivotLocal: vec3} | null = null

  constructor(private setRoot: SceneObject, private product: SceneObject, private camera: SceneObject | null) {
    this.rig = this.find(product, "LimeBurst")
    if (!this.rig) {
      sfxLog("VFX", "Lime Burst rig not found — template plays without it")
      return
    }
    this.build(this.rig)
    this.rig.enabled = false
  }

  private find(o: SceneObject, name: string): SceneObject | null {
    if (o.name === name) return o
    for (let i = 0; i < o.getChildrenCount(); i++) {
      const f = this.find(o.getChild(i), name)
      if (f) return f
    }
    return null
  }

  private build(rig: SceneObject): void {
    // deterministic pseudo-random layout
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const kids: SceneObject[] = []
    for (let i = 0; i < rig.getChildrenCount(); i++) kids.push(rig.getChild(i))
    for (const k of kids) {
      if (k.name.indexOf("Splash_") === 0) this.splash.push(k)
      else if (k.name.indexOf("Fruit_") === 0) {
        const a = rnd() * Math.PI * 2
        const up = -0.15 + rnd() * 0.9 // mostly sideways + upward
        const dir = new vec3(Math.cos(a), up, Math.sin(a)).normalize()
        const halves = k.name.indexOf("half") >= 0
        this.pieces.push({
          obj: k,
          dir,
          dist: 10 + rnd() * 10,
          spinAxis: new vec3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
          spin: (halves ? 2.2 : 1.4) * Math.PI * (0.6 + rnd()),
          delay: rnd() * 0.18,
          base: new vec3(0, 6.5, 0),
          scale: k.getTransform().getLocalScale().x
        })
        if (k.name.indexOf("limewhole") >= 0) this.tintLime(k)
      }
    }
    this.splash.sort((a, b) => (a.name < b.name ? -1 : 1))
    // ice cubes (glassy)
    const iceMat = pbrMaterial(new vec4(0.85, 1, 0.95, 0.55), 0, 0.04)
    iceMat.mainPass.blendMode = BlendMode.PremultipliedAlphaAuto
    for (let i = 0; i < 5; i++) {
      const o = child(rig, "Ice_" + i)
      addVisual(o, boxMesh(1.6, 1.6, 1.6), iceMat)
      const a = rnd() * Math.PI * 2
      this.ice.push({obj: o, dir: new vec3(Math.cos(a), 0.2 + rnd() * 0.6, Math.sin(a)).normalize(), dist: 10 + rnd() * 9, spinAxis: new vec3(rnd(), rnd(), rnd()).normalize(), spin: Math.PI * 3, delay: 0.05 + rnd() * 0.1, base: new vec3(0, 5, 0), scale: 1})
    }
    // emerald glow behind the can (additive: Specs can only add light, so the mood is a glow, not a dark wall)
    this.voidSphere = child(rig, "EmeraldGlow", new vec3(0, 7, -34))
    const glow = (r: number, a: number) => addVisual(child(this.voidSphere!, "Glow_" + r, vec3.zero()), sphereMesh(r, 16, 24), unlitMaterial(new vec4(0.05 * a, 0.42 * a, 0.22 * a, 1), {blend: BlendMode.Add, depthWrite: false}))
    for (const [r, k] of [[48, 0.07], [42, 0.08], [36, 0.09], [30, 0.1], [24, 0.12], [18, 0.14], [12, 0.16]]) glow(r, k)
    this.fixBeads(this.product)
    // ad lighting
    this.lights = child(rig, "AdLights")
    const light = (name: string, type: LightType, color: vec3, intensity: number, pos: vec3, look?: vec3) => {
      const o = child(this.lights!, name, pos)
      const l = o.createComponent("Component.LightSource") as LightSource
      l.lightType = type
      l.color = color
      l.intensity = intensity
      if (look) o.getTransform().setLocalRotation(quat.lookAt(look.sub(pos).normalize(), new vec3(0, 1, 0)))
      return l
    }
    light("Key_Hard", LightType.Directional, new vec3(1, 0.98, 0.95), 2.2, new vec3(-40, 60, 50), new vec3(0, 6, 0))
    light("Rim_White", LightType.Point, new vec3(1, 1, 1), 9, new vec3(-18, 22, -22))
    light("Rim_Lime", LightType.Point, new vec3(0.62, 1, 0.25), 9, new vec3(18, 18, -20))
    light("Ambient_Low", LightType.Ambient, new vec3(0.55, 0.8, 0.65), 0.18, vec3.zero())
    try {
      const env = light("Env_Reflections", LightType.Envmap, new vec3(1, 1, 1), 0.9, vec3.zero())
      ;(env as any).diffuseEnvmapTexture = ENVMAP
      ;(env as any).specularEnvmapTexture = ENVMAP
    } catch (e) {
      sfxLog("VFX", "Lime Burst envmap unavailable: " + e)
    }
  }

  /** The can's condensation beads import with a transmission material the Lens can't draw: use clear droplets. */
  private fixBeads(root: SceneObject): void {
    const drop = pbrMaterial(new vec4(0.9, 1, 0.95, 0.5), 0, 0.03)
    drop.mainPass.blendMode = BlendMode.PremultipliedAlphaAuto
    const walk = (o: SceneObject) => {
      if (o.name === "Beads") for (const v of o.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) v.mainMaterial = drop
      for (let i = 0; i < o.getChildrenCount(); i++) walk(o.getChild(i))
    }
    walk(root)
  }

  /** Whole limes: the lemon scan tinted lime green and a touch rounder (the exported lime.glb holds a can by mistake). */
  private tintLime(o: SceneObject): void {
    for (const v of o.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) {
      if (!v.mainMaterial) continue
      const m = v.mainMaterial.clone()
      try {
        m.mainPass.baseColor = new vec4(0.55, 0.85, 0.35, 1)
      } catch (e) {
        /* ignore */
      }
      v.mainMaterial = m
      v.getSceneObject().getTransform().setLocalScale(new vec3(0.82, 0.92, 0.82))
    }
    for (let i = 0; i < o.getChildrenCount(); i++) this.tintLime(o.getChild(i))
  }

  get isActive(): boolean {
    return this.active
  }

  /**
   * Per frame. `burst` / `cam` are the clip-local times of the limeburst / limecam clips (null when
   * not active). Returns extra product motion (yaw / drop) for the shot modifiers.
   */
  update(burst: number | null, cam: number | null): {yawDeg: number; dropY: number} {
    const out = {yawDeg: 0, dropY: 0}
    if (!this.rig) return out
    const on = burst !== null
    if (on !== this.active) {
      this.active = on
      this.rig.enabled = on
      sfxLog("VFX", on ? "Lime Burst on" : "Lime Burst off")
    }
    if (on) this.pose(burst!, out)
    this.updateCam(cam)
    return out
  }

  private pose(t: number, out: {yawDeg: number; dropY: number}): void {
    // can: drops in from above spinning, decelerates into the splash, then turns slowly
    const inU = clamp01(t / IMPACT)
    out.dropY = 28 * (1 - easeOutCubic(inU)) - (t > IMPACT && t < IMPACT + 0.5 ? 2.2 * Math.sin(((t - IMPACT) / 0.5) * Math.PI) : 0)
    out.yawDeg = t < IMPACT ? 540 * (1 - easeOutCubic(inU)) : 18 * Math.min(t - IMPACT, 7.5) // slow hero turn
    // splash flipbook from the impact, hold the last frame briefly, then gone
    const f = Math.floor((t - IMPACT) / SPLASH_FRAME)
    for (let i = 0; i < this.splash.length; i++) this.splash[i].enabled = t >= IMPACT && i === Math.min(f, this.splash.length - 1) && t < IMPACT + SPLASH_FRAME * (this.splash.length + 4)
    // burst: fast out then slow-mo drift (exponential ease-out), gentle fall later
    const burstPose = (p: Piece) => {
      const u = (t - IMPACT - p.delay) / BURST_LEN
      if (u <= 0) {
        p.obj.enabled = false
        return
      }
      p.obj.enabled = true
      const e = easeOutExpo(u)
      const drift = Math.max(0, t - IMPACT - BURST_LEN) // after the burst: slow drift + sink
      const pos = p.base.add(p.dir.uniformScale(p.dist * e + drift * 0.8)).add(new vec3(0, -0.6 * drift * drift, 0))
      const tr = p.obj.getTransform()
      tr.setLocalPosition(pos)
      tr.setLocalRotation(quat.angleAxis(p.spin * e + drift * 0.35, p.spinAxis))
      const pop = p.scale * clamp01(u * 8)
      tr.setLocalScale(new vec3(pop, pop, pop))
    }
    for (const p of this.pieces) burstPose(p)
    for (const p of this.ice) burstPose(p)
  }

  // ---------------------------------------------------------------- camera path
  private updateCam(t: number | null): void {
    const tr = this.setRoot.getTransform()
    if (t === null) {
      if (this.camOn && this.camBase) {
        tr.setWorldPosition(this.camBase.pos)
        tr.setWorldRotation(this.camBase.rot)
        sfxLog("VFX", "Ad camera off — set restored")
      }
      this.camOn = false
      this.camBase = null
      return
    }
    if (!this.camOn) {
      const cam = this.camera ? this.camera.getTransform() : null
      const eye = cam ? cam.getWorldPosition() : vec3.zero()
      const fwdRaw = cam ? cam.forward.uniformScale(-1) : new vec3(0, 0, -1)
      const fwd = new vec3(fwdRaw.x, 0, fwdRaw.z).normalize()
      const up = new vec3(0, 1, 0)
      const right = fwd.cross(up).normalize()
      const pos = tr.getWorldPosition(), rot = tr.getWorldRotation()
      // product centre (≈ half the can's height above its base) in set-local space
      const pc = this.product.getTransform().getWorldPosition().add(new vec3(0, 11, 0))
      const pivotLocal = rot.invert().multiplyVec3(pc.sub(pos))
      this.camBase = {pos, rot, eye, fwd, up, right, pivotLocal}
      this.camOn = true
      sfxLog("VFX", "Ad camera on — 4 shots")
    }
    const b = this.camBase!
    let shot = SHOTS[SHOTS.length - 1]
    for (const s of SHOTS) if (t >= s[0] && t < s[1]) shot = s
    const [s0, s1, dist, h, yaw, pitch, push] = shot
    const u = clamp01((t - s0) / (s1 - s0))
    const d = dist - push * easeOutCubic(u) // slow push-in within the shot
    // where the product centre should be: in front of the eye
    const target = b.eye.add(b.fwd.uniformScale(d)).add(b.up.uniformScale(h))
    const rot = quat.angleAxis((pitch * Math.PI) / 180, b.right).multiply(quat.angleAxis((yaw * Math.PI) / 180, b.up)).multiply(b.rot)
    tr.setWorldRotation(rot)
    tr.setWorldPosition(target.sub(rot.multiplyVec3(b.pivotLocal)))
  }
}
