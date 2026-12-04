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

/**
 * Camera move sets for "limecam", one per look (CGI product-ad grammar: macro slides, continuous
 * orbits, crane rises, dutch angles, whip-pan transitions, a settling packshot push).
 * A shot = [start, end, from pose, to pose, out transition]; pose = [distance cm, height cm
 * (product centre vs eye; + = low camera), yaw deg (orbit), pitch deg (- = looking up), roll deg (dutch)].
 * Within a shot the pose glides with an ease-in-out; "whip" adds a fast pan across the cut.
 */
type Pose = [number, number, number, number, number]
type Out = "cut" | "whip" | "snap" | "spin"
/** [start, end, from, to, out transition, handheld float (0 = locked-off)] */
type Shot = [number, number, Pose, Pose, Out, number]
// Shot grammar taken from reference CGI ads (devpost/cgi_refs): 4-5 shots of ~2-2.5 s, the product
// filling the frame (11-18 cm = extreme macro on a detail, ~28 cm = full product), one idea per shot,
// and a centred packshot that leaves the lower third for the end-card title.
const MOVES: {[style: string]: Shot[]} = {
  // soda: catch the plunge → macro label as fruit flies past → low dutch hero → top-down on the settling fruit → packshot
  emerald: [
    [0, 1.8, [40, -6, 10, 4, 0], [36, -4, 0, 2, 0], "snap", 0],
    [1.8, 3.8, [17, -1, 40, 0, 0], [18, -1, 15, 0, 0], "whip", 0],
    [3.8, 6.0, [26, 2, -35, -6, 8], [28, 2, -15, -5, 4], "cut", 0.4], // pitch capped: products are image cards rendered at ~6°
    [6.0, 8.6, [40, -2, 0, 14, 0], [38, -2, 30, 10, 0], "cut", 0],
    [8.6, 12.5, [40, 2, 20, 0, 0], [34, 2, 0, 0, 0], "cut", 0]
  ],
  // perfume (anchor: Grasse / Acqua di Gio): HOOK cap macro → RITUAL side-on spritz → WORLD orbit in gold bokeh → crane to packshot
  noir: [
    [0, 1.6, [12, -12, 40, 6, 0], [13, -11, 20, 6, 0], "cut", 0],
    [1.6, 4.4, [40, -6, -78, 0, 0], [38, -6, -62, 0, 0], "cut", 0],
    [4.4, 7.8, [30, 2, 40, -6, 0], [28, 2, -10, -5, 0], "cut", 0],
    [7.8, 12.5, [44, -2, -6, 12, 0], [34, 2, 0, 0, 0], "cut", 0]
  ],
  // lipstick (anchor: CGI lipstick 5TD1): HOOK cap macro → RITUAL cap pops + bullet swivels up → WORLD petals burst (high angle) → bullet macro → packshot
  blush: [
    [0, 1.3, [14, -6, 30, 4, 0], [15, -6, 15, 4, 0], "cut", 0],
    [1.3, 4.2, [27, -1, 14, 4, 0], [24, -1, -8, 4, 0], "cut", 0],
    [4.2, 6.8, [42, -2, 10, 10, 0], [38, -2, 40, 6, 0], "cut", 0], // low: the lipstick is a Blender image card rendered at ~6° elevation
    [6.8, 9.2, [12, -9, 70, 4, 0], [13, -9, 35, 4, 0], "cut", 0.5],
    [9.2, 12.5, [33, 6, 10, 2, 0], [29, 6, 0, 2, 0], "cut", 0] // + height: the short lipstick rides up, clear of the title
  ],
  studio: [
    [0, 2.4, [14, -8, 40, 4, 0], [15, -8, 15, 4, 0], "cut", 0],
    [2.4, 5.0, [40, -2, 0, 55, 0], [36, -2, 25, 38, 0], "cut", 0],
    [5.0, 8.0, [26, 0, -40, 0, 0], [26, 0, 10, 0, 0], "cut", 0.4],
    [8.0, 12.5, [38, 2, 12, 0, 0], [32, 2, 0, 0, 0], "cut", 0]
  ],
  // jewellery (Ruby Frost, live 3D ring in a snow bed): HOOK macro push on the stone → the camera circles the ring:
  // low across the front → round the back (light through the halo) → crane up to a high packshot, ring above the title.
  // One continuous orbit direction so the cuts feel like one camera moving around the piece.
  frost: [
    // high angles are NEGATIVE pitch here (positive pitch drops the eye below the snow line)
    // framing copied from the Cycles stills: macro with the ruby filling the frame, the ring at ~60% of the frame
    // low in the snow, a 3/4 from behind, then the top-down end card (ring upper half, title below)
    [0, 2.4, [8.5, 0, 25, -44, 0], [7, 0, 8, -48, 0], "cut", 0],
    [2.4, 5.0, [19, 0, -25, -34, 0], [17, 0, 10, -36, 0], "cut", 0],
    [5.0, 7.6, [24, 1, 160, -8, 0], [23, 1, 200, -10, 0], "cut", 0],
    [7.6, 12.5, [34, 0, 350, -60, 0], [32, 4, 360, -84, 0], "cut", 0]
  ],
  // can (anchor: Coke Zero 3D): HOOK macro on the tab → RITUAL can opens, ribbon erupts → WORLD coil + bubbles orbit → low hero → packshot
  sunset: [
    [0, 1.3, [14, -9, 20, 12, 0], [15, -9, 6, 12, 0], "cut", 0],
    [1.3, 4.2, [40, -6, -30, 8, 0], [36, -4, 15, 6, 0], "cut", 0],
    [4.2, 7.4, [28, 0, 60, -6, 0], [26, 0, 100, -6, 0], "whip", 0.4],
    [7.4, 9.0, [30, 2, -20, -6, 4], [28, 2, 0, -5, 0], "cut", 0],
    [9.0, 12.5, [40, 2, 16, 0, 0], [36, 2, 0, 0, 0], "cut", 0]
  ]
}
const CAM_SCALE = 0.6
const WHIP = 0.2 // s each side of a whip / spin cut
const WHIP_DEG = 75
const SNAP = 0.18 // s: snap-zoom punch-in before the cut
const easeInOut = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(u))

export class SpecsFXLimeBurst {
  readonly rig: SceneObject | null
  private pieces: Piece[] = []
  private splash: SceneObject[] = []
  private ice: Piece[] = []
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
  }

  /** The can's condensation beads import with a transmission material the Lens can't draw: use bright additive droplets. */
  private fixBeads(root: SceneObject): void {
    // additive specks: on Specs light only adds, so bright beads read as the sparkling highlights a bloom pass would give
    // water beads: clear (label shows through), very glossy so the key + softboxes put a bright highlight on each bead
    const drop = pbrMaterial(new vec4(0.72, 0.96, 0.8, 0.5), 0.15, 0.03)
    drop.mainPass.blendMode = BlendMode.PremultipliedAlphaAuto
    drop.mainPass.depthWrite = false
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

  /** which MOVES set limecam plays (the active look's id) */
  camStyle = "emerald"

  /** The set's current frame (its fwd / up in world), so studio lights + floor ride with the camera move. */
  get camFrame(): {fwd: vec3; up: vec3} | null {
    if (!this.camOn || !this.camBase) return null
    const d = this.setRoot.getTransform().getWorldRotation().multiply(this.camBase.rot.invert())
    return {fwd: d.multiplyVec3(this.camBase.fwd), up: d.multiplyVec3(this.camBase.up)}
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
    if (on) {
      this.pose(burst!, out)
    }
    this.updateCam(cam)
    return out
  }

  private pose(t: number, out: {yawDeg: number; dropY: number}): void {
    // can: drops in from above spinning, decelerates into the splash, then turns slowly
    const inU = clamp01(t / IMPACT)
    out.dropY = 28 * (1 - easeOutCubic(inU)) - (t > IMPACT && t < IMPACT + 0.5 ? 2.2 * Math.sin(((t - IMPACT) / 0.5) * Math.PI) : 0)
    out.yawDeg = (t < IMPACT ? 540 * (1 - easeOutCubic(inU)) : 18 * Math.min(t - IMPACT, 7.5)) - 135 // slow hero turn, ends label-front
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
      sfxLog("VFX", "Ad camera on — " + this.camStyle + " moves")
    }
    const b = this.camBase!
    const shots = MOVES[this.camStyle] || MOVES.emerald
    let i = shots.length - 1
    for (let j = 0; j < shots.length; j++) if (t >= shots[j][0] && t < shots[j][1]) i = j
    const [s0, s1, from, to, out, sway] = shots[i]
    const e = easeInOut((t - s0) / (s1 - s0))
    const p = from.map((v, k) => v + (to[k] - v) * e)
    const prev = i > 0 ? shots[i - 1][4] : "cut"
    // whip pan (yaw) / roll-spin: accelerate out of the shot, decelerate into the next one
    const axis = (o: Out) => (o === "spin" ? 4 : 2)
    if ((out === "whip" || out === "spin") && t > s1 - WHIP) p[axis(out)] += WHIP_DEG * Math.pow((t - (s1 - WHIP)) / WHIP, 2)
    if ((prev === "whip" || prev === "spin") && t < s0 + WHIP) p[axis(prev)] -= WHIP_DEG * Math.pow(1 - (t - s0) / WHIP, 2)
    // snap zoom: a fast punch-in right before the cut
    if (out === "snap" && t > s1 - SNAP) p[0] *= 1 - 0.35 * Math.pow((t - (s1 - SNAP)) / SNAP, 2)
    // handheld float: slow layered sway, like an operator breathing
    if (sway > 0) {
      p[2] += sway * (1.6 * Math.sin(t * 1.3) + 0.7 * Math.sin(t * 2.9 + 1))
      p[3] += sway * (1.0 * Math.sin(t * 1.7 + 2) + 0.5 * Math.sin(t * 3.4))
      p[4] += sway * 0.8 * Math.sin(t * 1.1 + 0.5)
    }
    const [d0, h0, yaw, pitch, roll] = p
    // the preview lens is wide (~80° vertical): pull every shot in so the product fills the frame like the references
    const d = Math.max(8.5, d0 * CAM_SCALE)
    const h = h0 * CAM_SCALE
    const R = Math.PI / 180
    // where the product centre should be: in front of the eye
    const target = b.eye.add(b.fwd.uniformScale(d)).add(b.up.uniformScale(h))
    const rot = quat
      .angleAxis(roll * R, b.fwd)
      .multiply(quat.angleAxis(-pitch * R, b.right))
      .multiply(quat.angleAxis(yaw * R, b.up))
      .multiply(b.rot)
    tr.setWorldRotation(rot)
    tr.setWorldPosition(target.sub(rot.multiplyVec3(b.pivotLocal)))
  }
}
