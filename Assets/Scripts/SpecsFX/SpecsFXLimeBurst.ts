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
import {addVisual, child, boxMesh, planeMesh, unlitMaterial, pbrMaterial} from "./SpecsFXMeshes"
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
  private backdrop: SceneObject | null = null
  private ground: SceneObject | null = null
  private lights: SceneObject | null = null
  private sweep: LightSource | null = null
  private keyLight: SceneObject | null = null
  private topLight: SceneObject | null = null
  private rimLime: SceneObject | null = null
  private rimCool: SceneObject | null = null
  private others: {l: LightSource; on: boolean}[] = []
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
    this.styleCan()
    this.styleFruit()
    this.buildBackdrop()
    this.buildLights()
    // shadows: everything in the burst + the can casts onto a glossy emerald ground
    const cast = (o: SceneObject) => {
      for (const v of this.visuals(o)) if (v.getSceneObject().name !== "Beads") (v as any).meshShadowMode = MeshShadowMode.Caster
    }
    cast(rig)
    cast(this.product)
    this.ground = global.scene.createSceneObject("LimeBurst_Ground")
    // the shadow receiver always draws white-with-shadows, so tint it with an emerald multiply layer just above
    const gv = addVisual(this.ground, planeMesh(260, 260), pbrMaterial(new vec4(1, 1, 1, 1), 0, 1))
    const tint = child(this.ground, "FloorTint")
    tint.getTransform().setLocalPosition(new vec3(0, 0, 0.08))
    addVisual(tint, planeMesh(260, 260), unlitMaterial(new vec4(0.06, 0.4, 0.2, 0.6), {blend: BlendMode.Normal, depthWrite: false}))
    ;(gv as any).meshShadowMode = MeshShadowMode.Receiver
    this.ground.enabled = false
  }

  /** The can's condensation beads import with a transmission material the Lens can't draw: use bright additive droplets. */
  private fixBeads(root: SceneObject): void {
    // additive specks: on Specs light only adds, so bright beads read as the sparkling highlights a bloom pass would give
    const drop = unlitMaterial(new vec4(0.8, 0.95, 0.85, 1), {blend: BlendMode.Add, depthWrite: false})
    const walk = (o: SceneObject) => {
      if (o.name === "Beads") for (const v of o.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) v.mainMaterial = drop
      for (let i = 0; i < o.getChildrenCount(); i++) walk(o.getChild(i))
    }
    walk(root)
  }

  private visuals(o: SceneObject, out: RenderMeshVisual[] = []): RenderMeshVisual[] {
    for (const v of o.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) out.push(v)
    for (let i = 0; i < o.getChildrenCount(); i++) this.visuals(o.getChild(i), out)
    return out
  }

  /** Can look from the Blender reference: deep emerald metallic label, lime bands on the stripes, silver ends. */
  private styleCan(): void {
    const can = this.find(this.product, "Product_Fizz")
    if (!can) return
    const emerald = pbrMaterial(new vec4(0.12, 0.62, 0.3, 1), 0.15, 0.22)
    const silver = pbrMaterial(new vec4(0.86, 0.87, 0.9, 1), 1, 0.2)
    const lime = pbrMaterial(new vec4(0.62, 1, 0.14, 1), 0.1, 0.3)
    const ink = pbrMaterial(new vec4(0.95, 0.97, 0.95, 1), 0, 0.35)
    const seen: string[] = []
    for (const v of this.visuals(can)) {
      const n = v.mainMaterial ? v.mainMaterial.name : ""
      if (seen.indexOf(n) < 0) seen.push(n)
      if (n.indexOf("CanGreen") >= 0) v.mainMaterial = emerald
      else if (n.indexOf("CanSilver") >= 0 || n.indexOf("Lid") >= 0) v.mainMaterial = silver
      else if (n.indexOf("Sub") >= 0 || n.indexOf("Ink2") >= 0) v.mainMaterial = lime
      else if (n.indexOf("Ink") >= 0) v.mainMaterial = ink
    }
    this.fixBeads(can)
    sfxLog("VFX", "Lime Burst can materials: " + seen.join(", "))
  }

  /**
   * Fruit: keep the Poly Haven scans' colour / normal / roughness textures, roughness ~0.35.
   * Whole limes are the lemon scan tinted green (the exported lime.glb holds a can by mistake);
   * cut faces get a lighter, juicy flesh colour.
   */
  private styleFruit(): void {
    const set = (m: Material, k: string, val: any) => {
      try {
        ;(m.mainPass as any)[k] = val
      } catch (e) {
        /* property not on this material */
      }
    }
    const cache: {[k: string]: Material} = {}
    let idx = 0
    for (const p of this.pieces) {
      idx++
      const isLime = p.obj.name.indexOf("lime") >= 0
      const whole = p.obj.name.indexOf("limewhole") >= 0 || (!isLime && p.obj.name.indexOf("half") < 0 && idx % 2 === 0)
      for (const v of this.visuals(p.obj)) {
        if (!v.mainMaterial) continue
        const n = v.mainMaterial.name
        const key = n + (whole ? "#lime" : "")
        if (!cache[key]) {
          if (n.indexOf("CutFlat") >= 0) {
            cache[key] = isLime ? pbrMaterial(new vec4(0.8, 0.97, 0.52, 1), 0, 0.18) : pbrMaterial(new vec4(1, 0.94, 0.6, 1), 0, 0.18)
          } else {
            const src = v.mainMaterial.mainPass as any
            const m = pbrMaterial(whole ? new vec4(0.42, 0.85, 0.3, 1) : new vec4(1, 0.86, 0.42, 1), 0, 0.3)
            for (const k of ["baseTex", "normalTex", "materialParamsTex"]) {
              try {
                if (src[k]) set(m, k, src[k])
              } catch (e) {
                /* no such slot */
              }
            }
            cache[key] = m
          }
        }
        v.mainMaterial = cache[key]
        if (whole) v.getSceneObject().getTransform().setLocalScale(new vec3(0.82, 0.92, 0.82))
      }
    }
  }

  /** Camera-facing emerald vignette behind the product (procedural radial gradient, bright centre, dark edges). */
  private buildBackdrop(): void {
    const W = 64, H = 64
    const tex = ProceduralTextureProvider.createWithFormat(W, H, TextureFormat.RGBA8Unorm)
    const px = new Uint8Array(W * H * 4)
    const dark = [0, 10, 5], mid = [22, 120, 70], hi = [38, 150, 92]
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = (x + 0.5) / W - 0.5, dy = (y + 0.5) / H - 0.56
        const r = Math.sqrt(dx * dx * 2.2 + dy * dy * 1.4)
        const v = Math.max(0, 1 - r / 0.62)
        const e = v * v * (3 - 2 * v) // smoothstep falloff
        const h = Math.max(0, 1 - r / 0.25)
        const i = (y * W + x) * 4
        for (let c = 0; c < 3; c++) px[i + c] = Math.round(dark[c] + (mid[c] - dark[c]) * e + (hi[c] - mid[c]) * h * h)
        px[i + 3] = 255
      }
    ;(tex.control as ProceduralTextureProvider).setPixels(0, 0, W, H, px)
    this.backdrop = global.scene.createSceneObject("LimeBurst_Backdrop")
    addVisual(this.backdrop, planeMesh(320, 240), unlitMaterial(new vec4(1, 1, 1, 1), {tex, twoSided: true}))
    this.backdrop.enabled = false
  }

  /** Ad light rig (matches the Blender board): warm key upper-front-left, lime rim back-left, cool rim back-right, soft top, low ambient, emerald env map, an intro sweep. */
  private buildLights(): void {
    this.lights = global.scene.createSceneObject("LimeBurst_AdLights")
    const light = (name: string, type: LightType, color: vec3, intensity: number) => {
      const o = child(this.lights!, name)
      const l = o.createComponent("Component.LightSource") as LightSource
      l.lightType = type
      l.color = color
      l.intensity = intensity
      return l
    }
    this.keyLight = light("Key_Warm", LightType.Directional, new vec3(1, 0.93, 0.82), 2.0).getSceneObject()
    try {
      const kl = this.keyLight.getComponent("Component.LightSource") as any
      kl.shadowType = ShadowType.Projective
      kl.autoLightSourcePosition = true
      kl.shadowColor = new vec4(0, 0.03, 0.01, 1)
      kl.shadowDensity = 0.85
      kl.shadowBlurRadius = 4
      kl.autoShadowFrustumSize = true
    } catch (e) {
      sfxLog("VFX", "Lime Burst shadows unavailable: " + e)
    }
    this.topLight = light("Top_Soft", LightType.Directional, new vec3(0.9, 1, 0.95), 0.45).getSceneObject()
    this.rimLime = light("Rim_Lime", LightType.Point, new vec3(0.55, 1, 0.25), 55).getSceneObject()
    this.rimCool = light("Rim_Cool", LightType.Point, new vec3(0.82, 0.9, 1), 45).getSceneObject()
    this.sweep = light("Sweep", LightType.Point, new vec3(1, 0.97, 0.9), 0)
    light("Ambient_Low", LightType.Ambient, new vec3(0.7, 0.9, 0.8), 0.08)
    try {
      const env = light("Env_Reflections", LightType.Envmap, new vec3(1, 1, 1), 0.55)
      ;(env as any).diffuseEnvmapTexture = ENVMAP
      ;(env as any).specularEnvmapTexture = ENVMAP
    } catch (e) {
      sfxLog("VFX", "Lime Burst envmap unavailable: " + e)
    }
    this.lights.enabled = false
  }

  /** Swap the studio's own lights out while the ad look runs, and back in after. */
  private swapLights(on: boolean): void {
    if (on) {
      this.others = []
      const walk = (o: SceneObject) => {
        if (o === this.lights) return
        for (const l of o.getComponents("Component.LightSource") as LightSource[]) {
          this.others.push({l, on: l.enabled})
          l.enabled = false
        }
        for (let i = 0; i < o.getChildrenCount(); i++) walk(o.getChild(i))
      }
      for (let i = 0; i < global.scene.getRootObjectsCount(); i++) walk(global.scene.getRootObject(i))
    } else {
      for (const o of this.others) o.l.enabled = o.on
      this.others = []
    }
    if (this.lights) this.lights.enabled = on
    if (this.backdrop) this.backdrop.enabled = on
    if (this.ground) this.ground.enabled = on
  }

  /** Place the camera-relative pieces (lights, backdrop) for the current view. */
  private placeLook(t: number): void {
    const cam = this.camera ? this.camera.getTransform() : null
    const eye = cam ? cam.getWorldPosition() : vec3.zero()
    const k = Math.max(0.2, this.product.getTransform().getWorldScale().y)
    const pc = this.product.getTransform().getWorldPosition().add(new vec3(0, 11 * k, 0))
    const d = pc.sub(eye)
    const fwd = new vec3(d.x, 0, d.z).length > 0.001 ? new vec3(d.x, 0, d.z).normalize() : new vec3(0, 0, -1)
    const up = new vec3(0, 1, 0)
    const right = fwd.cross(up).normalize()
    const at = (o: SceneObject | null, off: vec3, aim: boolean) => {
      if (!o) return
      const pos = pc.add(right.uniformScale(off.x * k)).add(up.uniformScale(off.y * k)).add(fwd.uniformScale(off.z * k))
      const tr = o.getTransform()
      tr.setWorldPosition(pos)
      if (aim) tr.setWorldRotation(quat.lookAt(pc.sub(pos).normalize(), up))
    }
    at(this.keyLight, new vec3(-60, 40, -12), true) // upper front-left (z<0 = toward the viewer)
    at(this.topLight, new vec3(0, 60, 5), true)
    at(this.rimLime, new vec3(-24, 30, 48), false) // back-left
    at(this.rimCool, new vec3(24, 34, 48), false) // back-right
    // intro sweep: a warm light glides across the front of the can while it spins in
    const u = clamp01(t / 2.4)
    if (this.sweep) {
      this.sweep.intensity = t < 2.4 ? 10 * Math.sin(u * Math.PI) : 0
      at(this.sweep.getSceneObject(), new vec3(-26 + 52 * u, 6, -16), false)
    }
    if (this.ground) {
      const gt = this.ground.getTransform()
      gt.setWorldPosition(this.product.getTransform().getWorldPosition().add(new vec3(0, -0.3 * k, 0)))
      gt.setWorldRotation(quat.angleAxis(-Math.PI / 2, new vec3(1, 0, 0)))
    }
    if (this.backdrop) {
      const bp = pc.add(fwd.uniformScale(70))
      const tr = this.backdrop.getTransform()
      tr.setWorldPosition(bp)
      tr.setWorldRotation(quat.lookAt(fwd.uniformScale(-1), up))
    }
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
      this.swapLights(on)
      sfxLog("VFX", on ? "Lime Burst on" : "Lime Burst off")
    }
    if (on) {
      this.pose(burst!, out)
      this.placeLook(burst!)
    }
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
