/**
 * SpecsFXEffects — plays the 18 presets as stylised VFX while the timeline runs:
 *  Camera  — orbit, dolly in, tilt, twist (move the virtual camera; up to 3 at once)
 *  Elements — droplets, fire, flowers, ripples, cream, explosion (pooled particles)
 *  Material — melt, drip;  Reveal — reveal, fade in, fade out, unbox
 *  Audio — beat sync (pulse + beat track);  Lights — rim glow (rim boost)
 * Particles spawn around the VFX emitter (a small, selectable gizmo above the product).
 *
 * @input  VFX emitter root (authored, movable) and the particle pool size.
 * Owns:  particle pool, per-preset spawn rules, computing ShotModifiers.
 * Must not: read UI or mutate SpecsFXState.
 */
import {Clip} from "./SpecsFXState"
import {ShotModifiers, neutralModifiers} from "./SpecsFXStudio"
import {SpecsFXSelectable} from "./SpecsFXSelectable"
import {addVisual, boxMesh, child, cylinderMesh, pbrMaterial, sphereMesh, torusMesh, unlitMaterial} from "./SpecsFXMeshes"
import {TEXT_BLOCKS, hexToVec4, presetLibs} from "./SpecsFXData"
import {sfxLog} from "./SpecsFXLog"
import {dropIntoWater, dropOnSurface, floatState, impactShake} from "./SpecsFXPhysics"

type Kind = "drop" | "fire" | "petal" | "ring" | "cream" | "boom" | "drip" | "spark"

interface Particle {
  obj: SceneObject
  rmv: RenderMeshVisual
  mat: Material
  alive: boolean
  kind: Kind
  pos: vec3
  vel: vec3
  g: number
  age: number
  life: number
  r: number
  spin: number
  ang: number
  floorY: number
  color: vec4
}

function text3dWidthGuess(t: Text3D): number {
  return Math.max(6, t.text.length * t.size * 0.03)
}

function ease(p: number): number {
  return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
}

@component
export class SpecsFXEffects extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFXEffects – preset playback + particles</span>')
  @ui.separator
  @ui.group_start("References")
  @input
  @hint("VFX emitter gizmo (child of the product). Particles spawn around it; drag it to move the effects.")
  emitter: SceneObject
  @ui.group_end
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Font for the 3D text blocks (Text presets)")
  @allowUndefined
  textFont: Font
  @input
  @hint("Second text font (elegant serif)")
  @allowUndefined
  textFont2: Font
  @input
  @hint("Third text font (bold display)")
  @allowUndefined
  textFont3: Font
  @input
  @hint("Maximum live particles (pool size)")
  @widget(new SliderWidget(40, 400, 10))
  poolSize: number = 180
  @input
  @hint("Global particle spawn-rate multiplier")
  @widget(new SliderWidget(0.2, 3, 0.1))
  density: number = 1
  @ui.group_end

  selectable: SpecsFXSelectable
  onSelect: (s: SpecsFXSelectable) => void = () => {}
  onSfx: (name: string) => void = () => {}

  private pool: Particle[] = []
  private sphere: RenderMesh
  private ring: RenderMesh
  private carry: {[k: string]: number} = {}
  private fired: {[id: number]: boolean} = {}
  private gizmoMat: Material
  private time = 0
  private emitterHeight = 32
  /** Asset Library VFX by registry name ("LVFX_<name>" under emitter/LibraryVFX) */
  private lib: {[name: string]: SceneObject} = {}
  private libOn: {[name: string]: boolean} = {}
  private libScale: {[name: string]: vec3} = {}
  /** library VFX that burst on a `spawnTime` parameter, re-fired every N seconds while on */
  private libRefire: {[name: string]: number} = {fireworks: 1.4}
  /** per-effect grab handle (FX_<name>): the library VFX is parented under it */
  private handles: {[name: string]: SceneObject} = {}
  /** selectables for the per-effect handles (move / rotate / scale like any studio object) */
  fxSelectables: SpecsFXSelectable[] = []
  /** current tint swatch per effect (-1 = original colours) */
  private tint: {[name: string]: number} = {}
  /** original colour values per effect, captured before the first tint */
  private tintOriginal: {[name: string]: {[key: string]: any}} = {}
  private libLastFire: {[name: string]: number} = {}
  private handleMat: Material | null = null
  private handleRingMat: Material | null = null

  onAwake(): void {
    this.emitterHeight = this.emitter.getTransform().getLocalPosition().y
    this.sphere = sphereMesh(1, 8, 12)
    this.ring = torusMesh(1, 0.06, 6, 40)
    const holder = child(this.sceneObject, "ParticlePool")
    for (let i = 0; i < this.poolSize; i++) {
      const o = child(holder, "P" + i)
      const mat = unlitMaterial(new vec4(1, 1, 1, 1), {blend: BlendMode.Normal, depthWrite: false})
      const rmv = addVisual(o, this.sphere, mat)
      o.enabled = false
      this.pool.push({obj: o, rmv, mat, alive: false, kind: "drop", pos: vec3.zero(), vel: vec3.zero(), g: 0, age: 0, life: 1, r: 1, spin: 0, ang: 0, floorY: -1e9, color: new vec4(1, 1, 1, 1)})
    }
    // emitter gizmo: a small iridescent spark the user can drag to move all VFX
    const g = child(this.emitter, "EmitterGizmo")
    this.gizmoMat = unlitMaterial(hexToVec4("#d9ccff"), {blend: BlendMode.Normal})
    addVisual(g, sphereMesh(1.4, 8, 12), this.gizmoMat)
    const gr = child(this.emitter, "EmitterRing")
    gr.getTransform().setLocalRotation(quat.fromEulerAngles(Math.PI / 2, 0, 0))
    addVisual(gr, torusMesh(2.4, 0.18, 6, 32), unlitMaterial(hexToVec4("#b8ecff")))
    this.collectLibrary()
    this.selectable = new SpecsFXSelectable(this.emitter, "VFX_Emitter", {size: new vec3(6, 6, 6), canScale: false}, (s) => this.onSelect(s))
    this.createEvent("UpdateEvent").bind(() => this.update())
  }

  /** Find the Asset Library VFX the registry (PresetDef.lib) points at. */
  private collectLibrary(): void {
    let root: SceneObject | null = null
    for (let i = 0; i < this.emitter.getChildrenCount(); i++) {
      const c = this.emitter.getChild(i)
      if (c.name === "LibraryVFX") root = c
    }
    if (!root) {
      sfxLog("VFX", "no LibraryVFX group under the emitter — built-in particles only")
      return
    }
    this.buildTextBlocks(root)
    this.buildWorldEffects(root)
    for (let i = 0; i < root.getChildrenCount(); i++) {
      const c = root.getChild(i)
      if (c.name.indexOf("LVFX_") === 0) {
        const name = c.name.substring(5)
        this.lib[name] = c
        this.libOn[name] = false
        this.libScale[name] = c.getTransform().getLocalScale()
        c.enabled = false
      }
    }
    // a grab handle per effect, at the effect's origin; the effect becomes its child so moving /
    // rotating / scaling the handle moves the effect. Handles show only while their effect plays.
    if (!this.handleMat) {
      this.handleMat = unlitMaterial(hexToVec4("#ffd1ec"), {blend: BlendMode.Normal})
      this.handleRingMat = unlitMaterial(hexToVec4("#b8ecff"))
    }
    for (const name of Object.keys(this.lib)) {
      const fx = this.lib[name]
      const h = child(root, "FX_" + name, fx.getTransform().getLocalPosition())
      fx.setParent(h)
      fx.getTransform().setLocalPosition(vec3.zero())
      const orb = child(h, "HandleOrb")
      addVisual(orb, sphereMesh(1.1, 8, 12), this.handleMat)
      const ring = child(h, "HandleRing")
      ring.getTransform().setLocalRotation(quat.fromEulerAngles(Math.PI / 2, 0, 0))
      addVisual(ring, torusMesh(2, 0.16, 6, 32), this.handleRingMat)
      this.handles[name] = h
      const sel = new SpecsFXSelectable(h, "FX_" + name, {size: new vec3(7, 7, 7)}, (s) => this.onSelect(s))
      this.fxSelectables.push(sel)
      this.selByName[name] = sel
      // real-world effects (flood, floor break) slide along the floor plane when dragged
      if (name.indexOf("world_") === 0) sel.manipulation.enableYTranslation = false
      if (this.textInner[name]) {
        // text blocks are grabbed by their words: no orb, grab box fitted to the text
        orb.enabled = false
        ring.enabled = false
        this.fitText(name)
      }
      fx.enabled = true
      h.enabled = false
    }
    // Hole In The Ground ships a cartoon rainbow material: re-skin the crater walls as rough rock
    const crater = this.lib["crater"]
    if (crater) {
      const rock = pbrMaterial(hexToVec4("#8a7f73"), 0, 0.95)
      const visit = (o: SceneObject) => {
        if (o.name === "Hole") {
          const r = o.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
          if (r) r.mainMaterial = rock
        }
        for (let i = 0; i < o.getChildrenCount(); i++) visit(o.getChild(i))
      }
      visit(crater)
    }
    // the water-waves material ships on a square plane; give it a round pool (Ø ~60 cm) instead
    const rip = this.lib["ripples"]
    if (rip) {
      const rmv = rip.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
      if (rmv) {
        rmv.mesh = cylinderMesh(30, 0.3, 72)
        const t = rip.getTransform()
        t.setLocalRotation(quat.quatIdentity())
        t.setLocalScale(vec3.one())
        this.libScale["ripples"] = vec3.one()
      }
    }
    sfxLog("VFX", "library effects: " + Object.keys(this.lib).join(", "))
  }

  /** inner Text3D object per text block (animated pop-in; the handle keeps the user's transform) */
  private textInner: {[name: string]: SceneObject} = {}
  private selByName: {[name: string]: SpecsFXSelectable} = {}
  private textFontIdx: {[name: string]: number} = {}
  private textDepth: {[name: string]: number} = {}

  private fontAt(i: number): Font | null {
    return [this.textFont, this.textFont2, this.textFont3][i] ?? null
  }

  private text3d(name: string): Text3D | null {
    const inner = this.textInner[name]
    return inner ? (inner.getComponent("Component.Text3D") as Text3D) : null
  }

  isText(name: string): boolean {
    return !!this.textInner[name]
  }

  /** Selectable (grab handle) of an effect / text block. */
  selectableOf(name: string): SpecsFXSelectable | null {
    return this.selByName[name] ?? null
  }

  // ---------------- real-world effects (built at runtime, animated by clip progress) ----------------
  private animators: {[name: string]: (p: number) => void} = {}
  /** timeline time of the current drop's first impact (null = no drop playing) */
  private impactT: number | null = null
  /** current ocean water level above the surface (cm), or null when no flood is playing */
  private waterY: number | null = null
  private contactFired: {[clipId: number]: number} = {}

  private buildWorldEffects(root: SceneObject): void {
    const base = new vec3(0, -this.emitterHeight, 0) // product base (on the surface in real-world mode)
    // Ocean flood: a water sheet spreads out from the product and rises a few cm
    const ocean = child(root, "LVFX_world_ocean", base)
    const sheet = child(ocean, "Water")
    const waterSrc = this.findWaterMaterial(root)
    const waterMat = waterSrc ? waterSrc.clone() : unlitMaterial(hexToVec4("#7fd6ff", 0.7), {blend: BlendMode.Normal})
    addVisual(sheet, cylinderMesh(220, 0.6, 96), waterMat)
    const foam = child(ocean, "Foam", new vec3(0, 0.6, 0))
    addVisual(foam, torusMesh(40, 1.2, 8, 72), unlitMaterial(hexToVec4("#e6fbff", 0.85), {blend: BlendMode.Normal}))
    this.animators["world_ocean"] = (p) => {
      const spread = 0.05 + 0.95 * ease(Math.min(1, p / 0.45))
      sheet.getTransform().setLocalScale(new vec3(spread, 1, spread))
      const level = -1 + 7 * ease(Math.min(1, p / 0.7))
      sheet.getTransform().setLocalPosition(new vec3(0, level, 0))
      this.waterY = level
      const r = 0.3 + 5.2 * ease(Math.min(1, p / 0.45))
      foam.getTransform().setLocalScale(new vec3(r, 1, r))
      foam.getTransform().setLocalPosition(new vec3(0, -0.5 + 7 * ease(Math.min(1, p / 0.7)), 0))
    }
    // Floor break: glowing cracks spread, a magma pit opens, floor chunks burst up and fall back.
    // (Glow, not darkness: the Specs display is additive, so a dark hole would be invisible.)
    const brk = child(root, "LVFX_world_break", base)
    const magmaMat = unlitMaterial(hexToVec4("#ff7a2e", 0.95), {blend: BlendMode.Add})
    // magma glows at the bottom of the crater (seen through the hole), not on the floor surface
    const pit = child(brk, "MagmaPit", new vec3(0, -38, 0))
    addVisual(pit, cylinderMesh(17, 0.4, 64), magmaMat)
    const core = child(brk, "MagmaCore", new vec3(0, -37.6, 0))
    addVisual(core, cylinderMesh(9, 0.4, 48), unlitMaterial(hexToVec4("#ffe08a", 1), {blend: BlendMode.Add}))
    const cracks: SceneObject[] = []
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + (i % 2) * 0.2
      const c = child(brk, "Crack" + i, new vec3(0, 0.3, 0))
      c.getTransform().setLocalRotation(quat.fromEulerAngles(0, a, 0))
      const bar = child(c, "Bar", new vec3(0, 0, -30))
      addVisual(bar, boxMesh(0.8, 0.3, 60), magmaMat)
      cracks.push(c)
    }
    const chunkMat = pbrMaterial(hexToVec4("#d9d2c8"), 0, 0.85)
    const chunks: {o: SceneObject; dir: vec3; spin: vec3; v: number}[] = []
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      const o = child(brk, "Chunk" + i)
      addVisual(o, boxMesh(4 + (i % 3) * 2, 2, 3 + (i % 2) * 3), chunkMat)
      chunks.push({o, dir: new vec3(Math.cos(a), 0, Math.sin(a)), spin: new vec3(1 + (i % 3), 2 - (i % 2), 0.5 * i), v: 90 + (i % 4) * 25})
    }
    this.animators["world_break"] = (p) => {
      const crackP = ease(Math.min(1, p / 0.3))
      for (const c of cracks) c.getTransform().setLocalScale(new vec3(1, 1, Math.max(0.001, crackP)))
      const open = ease(Math.max(0, Math.min(1, (p - 0.15) / 0.35)))
      pit.getTransform().setLocalScale(new vec3(Math.max(0.001, open), 1, Math.max(0.001, open)))
      // the crater (Hole In The Ground: hole mesh + floor occluder) opens with the pit
      const crater = this.lib["crater"]
      if (crater) {
        // the ground gives way fast: fully open within the first 20% of the break
        const c = p <= 0 ? 0 : 0.15 + 0.85 * ease(Math.min(1, p / 0.2))
        crater.getTransform().setLocalScale(this.libScale["crater"].uniformScale(Math.max(0.001, c)))
      }
      const pulse = 0.85 + 0.15 * Math.sin(p * 40)
      core.getTransform().setLocalScale(new vec3(Math.max(0.001, open * pulse), 1, Math.max(0.001, open * pulse)))
      // chunks: burst at 25% of the clip, arc up (peak ~0.5–0.8 m) and land by 75%, then rest
      const q = Math.max(0, Math.min(1, (p - 0.25) / 0.5))
      const tt = q * 2
      for (const ch of chunks) {
        if (p < 0.25) {
          ch.o.enabled = false
          continue
        }
        ch.o.enabled = true
        const r = 18 + 40 * q
        const y = Math.max(1, (ch.v * 0.6) * 4 * q * (1 - q))
        ch.o.getTransform().setLocalPosition(ch.dir.uniformScale(r).add(new vec3(0, y, 0)))
        ch.o.getTransform().setLocalRotation(quat.fromEulerAngles(ch.spin.x * tt, ch.spin.y * tt, ch.spin.z * tt))
      }
    }
  }

  /** The Dynamic Water Waves material (on the ripples effect), reused for the ocean sheet. */
  private findWaterMaterial(root: SceneObject): Material | null {
    for (let i = 0; i < root.getChildrenCount(); i++) {
      const c = root.getChild(i)
      if (c.name === "LVFX_ripples") {
        const r = c.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
        return r ? r.mainMaterial : null
      }
    }
    return null
  }

  /** Change a text block's words (refits its grab box). */
  setText(name: string, text: string): void {
    const t = this.text3d(name)
    if (!t) return
    t.text = text.length ? text : " "
    this.fitText(name)
  }

  /** Change a text block's font (index into TEXT_FONTS). */
  setFont(name: string, i: number): void {
    const t = this.text3d(name)
    const f = this.fontAt(i)
    if (!t || !f) return
    t.font = f
    this.textFontIdx[name] = i
    this.fitText(name)
  }

  fontOf(name: string): number {
    return this.textFontIdx[name] ?? 0
  }

  /** Extrusion depth in cm (0.1..4). */
  setDepth(name: string, d: number): void {
    const t = this.text3d(name)
    if (!t) return
    t.extrusionDepth = Math.max(0.1, Math.min(4, d))
    this.textDepth[name] = t.extrusionDepth
  }

  depthOf(name: string): number {
    return this.textDepth[name] ?? 0.8
  }

  /** Fit the grab box / selection frame to the text's bounds (Text3D local rect, cm). */
  private fitText(name: string): void {
    const t = this.text3d(name)
    const sel = this.selByName[name]
    if (!t || !sel) return
    try {
      const r = t.getBoundingBox()
      const w = Math.max(4, r.right - r.left + 2)
      const hgt = Math.max(3, r.top - r.bottom + 2)
      sel.resize(new vec3(w, hgt, Math.max(3, this.depthOf(name) + 2)), new vec3((r.left + r.right) / 2, (r.bottom + r.top) / 2, 0))
    } catch (e) {
      sel.resize(new vec3(text3dWidthGuess(t), 6, 3), vec3.zero())
    }
  }

  // ---------------------------------------------------------------- ad end-card title
  /** While an ad camera runs: the camera transform (the title becomes a flat, screen-locked end card). */
  adCam: Transform | null = null
  adTitleColor = "#ffffff"
  /** end-card nudge (cm, camera right / up) for looks framed off-centre (the chair ad is cropped from the left) */
  adTitleOffset = new vec2(0, 0)
  /** Preview director takes through a longer lens: shrink the end card's offset and size by this factor so it keeps
   *  its place on screen (1 = as designed for the device lens) */
  adTitleFit = 1
  private adLogged = false
  private adSaved: {pos: vec3; rot: quat; scale: vec3; depth: number; font: number; mat: Material} | null = null

  /** Flat serif title, centred in the lower third under the product, fading + settling in like an end card. */
  private placeAdTitle(lt: number, len: number): void {
    const name = "text_title"
    const holder = this.handles[name] ?? this.lib[name]
    const t = this.text3d(name)
    const inner = this.textInner[name]
    if (!holder || !t || !inner || !this.adCam) return
    const ht = holder.getTransform()
    if (!this.adSaved) {
      this.adSaved = {pos: ht.getWorldPosition(), rot: ht.getWorldRotation(), scale: ht.getWorldScale(), depth: t.extrusionDepth, font: this.fontOf(name), mat: t.mainMaterial}
      const f = this.fontAt(1) // Playfair Display
      if (f) t.font = f
      t.extrusionDepth = 0.02
      const m = unlitMaterial(hexToVec4(this.adTitleColor), {})
      m.mainPass.blendMode = BlendMode.PremultipliedAlphaAuto
      m.mainPass.depthTest = false // an end card overlays the set (never hidden by the floor / petals)
      m.mainPass.depthWrite = false
      t.mainMaterial = m
      try {
        ;(t as any).renderOrder = 1000
      } catch (e) {}
    }
    const cam = this.adCam
    const look = cam.forward.uniformScale(-1)
    const off = this.adTitleOffset
    const fit = this.adTitleFit
    ht.setWorldPosition(cam.getWorldPosition().add(look.uniformScale(60)).add(cam.up.uniformScale((-40 + off.y) * fit)).add(cam.right.uniformScale(off.x * fit)))
    ht.setWorldRotation(cam.getWorldRotation())
    ht.setWorldScale(new vec3(1.5 * fit, 1.5 * fit, 1.5 * fit))
    const a = Math.min(1, lt / 0.7) * (lt > len - 0.4 ? Math.max(0, (len - lt) / 0.4) : 1)
    const e = 1 - Math.pow(1 - Math.min(1, lt / 0.9), 3)
    const k = 0.94 + 0.06 * e
    inner.getTransform().setLocalScale(new vec3(k, k, k))
    inner.getTransform().setLocalPosition(new vec3(0, -1.5 * (1 - e), 0))
    if (!this.adLogged) {
      this.adLogged = true
      sfxLog("VFX", "ad title at " + ht.getWorldPosition().toString() + " cam " + cam.getWorldPosition().toString() + " on=" + holder.isEnabledInHierarchy + " inner=" + inner.isEnabledInHierarchy + " text=" + t.text)
    }
    const c = hexToVec4(this.adTitleColor)
    t.mainMaterial.mainPass.baseColor = new vec4(c.x * a, c.y * a, c.z * a, a)
  }

  /** Called when the ad camera ends: give the title back its editable 3D look and transform. */
  restoreAdTitle(): void {
    if (!this.adSaved) return
    const name = "text_title"
    const holder = this.handles[name] ?? this.lib[name]
    const t = this.text3d(name)
    if (holder) {
      const ht = holder.getTransform()
      ht.setWorldPosition(this.adSaved.pos)
      ht.setWorldRotation(this.adSaved.rot)
      ht.setWorldScale(this.adSaved.scale)
    }
    if (t) {
      t.extrusionDepth = this.adSaved.depth
      t.mainMaterial = this.adSaved.mat
      const f = this.fontAt(this.adSaved.font)
      if (f) t.font = f
    }
    const inner = this.textInner[name]
    if (inner) inner.getTransform().setLocalPosition(vec3.zero())
    this.adSaved = null
  }

  /** Build the Text presets' 3D text blocks as library effects (LVFX_text_<id>) under LibraryVFX. */
  private buildTextBlocks(root: SceneObject): void {
    for (const b of TEXT_BLOCKS) {
      const holder = child(root, "LVFX_" + b.id, new vec3(b.pos[0], b.pos[1], b.pos[2]))
      const inner = child(holder, "Text3D")
      const t = inner.createComponent("Component.Text3D") as Text3D
      if (this.textFont) t.font = this.textFont
      this.textFontIdx[b.id] = 0
      this.textDepth[b.id] = 0.8
      t.text = b.text
      t.size = b.size
      t.extrusionDepth = 0.8
      t.horizontalAlignment = HorizontalAlignment.Center
      t.verticalAlignment = VerticalAlignment.Center
      t.mainMaterial = pbrMaterial(hexToVec4(b.color), 0.15, 0.35)
      this.textInner[b.id] = inner
    }
  }

  /** Text block content (for UI / tests). */
  textOf(name: string): string {
    const inner = this.textInner[name]
    const t = inner ? (inner.getComponent("Component.Text3D") as Text3D) : null
    return t ? t.text : ""
  }

  private setLibVisible(name: string, on: boolean): void {
    const h = this.handles[name]
    if (h) h.enabled = on
    else this.lib[name].enabled = on
  }

  /** Show / hide the emitter's own gizmo meshes (ring + orb above the product), never its effects. */
  setEmitterGizmo(on: boolean): void {
    for (let i = 0; i < this.emitter.getChildrenCount(); i++) {
      const c = this.emitter.getChild(i)
      if (c.getChildrenCount() === 0 && c.getComponent("Component.RenderMeshVisual") && c.enabled !== on) c.enabled = on
    }
  }

  /** Show / hide the pink grab orbs + rings (hidden for a clean recorded take). */
  setHandlesVisible(on: boolean): void {
    for (const name of Object.keys(this.handles)) {
      const h = this.handles[name]
      const show = on && !this.textInner[name]
      for (let i = 0; i < h.getChildrenCount(); i++) {
        const c = h.getChild(i)
        if (c.name === "HandleOrb" || c.name === "HandleRing") c.enabled = show
      }
    }
  }

  /** Library effect names (for UI / tests). */
  get libraryNames(): string[] {
    return Object.keys(this.lib)
  }

  /** The grab handle of a library effect (FX_<name>), if any. */
  handleOf(name: string): SceneObject | null {
    return this.handles[name] ?? null
  }

  /** Outliner eye: effects hidden by the user stay off even while their clips play. */
  private libHidden: {[name: string]: boolean} = {}

  setLibHidden(name: string, hidden: boolean): void {
    this.libHidden[name] = hidden
    if (hidden && this.libOn[name]) {
      this.libOn[name] = false
      this.setLibVisible(name, false)
    } else if (!hidden) {
      // let the next evaluate turn it back on if a clip is active
      this.libOn[name] = false
    }
  }

  isLibHidden(name: string): boolean {
    return !!this.libHidden[name]
  }

  /** Is the effect currently playing (visible)? */
  isLibOn(name: string): boolean {
    return !!this.libOn[name]
  }

  // ---------------- colour tint ----------------
  /** colour parameters exposed by each library VFX graph / material (see the package .graphVfx files) */
  private static COLOR_PARAMS: {[name: string]: string[]} = {
    blizzard: ["Tweak_N19", "Tweak_N24", "Tweak_N43", "Tweak_N44"],
    bokeh: ["colorMin", "colorMax"],
    clouds: ["fogColor"],
    fire: ["Tweak_N26", "Tweak_N27"],
    explosion: ["Tweak_N79", "Tweak_N80"],
    unbox: ["colorA", "colorB", "colorC", "colorD", "colorE"]
  }
  /** effects tinted through their mesh material's baseColor */
  private static MATERIAL_TINT: string[] = ["electric", "ripples", "godrays", "bubbles"]

  /** Can this effect's colour be changed? */
  isTintable(name: string): boolean {
    return !!this.lib[name] && (!!SpecsFXEffects.COLOR_PARAMS[name] || SpecsFXEffects.MATERIAL_TINT.indexOf(name) >= 0 || !!this.textInner[name])
  }

  tintOf(name: string): number {
    return this.tint[name] ?? -1
  }

  /**
   * Tint an effect with a swatch colour (index into FX_COLORS), or -1 to restore its original
   * colours. VFX graphs: sets their exposed colour parameters; meshes: material baseColor.
   */
  setTint(name: string, idx: number, color: vec4 | null): boolean {
    if (!this.isTintable(name)) return false
    const orig = (this.tintOriginal[name] = this.tintOriginal[name] ?? {})
    const apply = (key: string, get: () => any, set: (v: any) => void) => {
      if (orig[key] === undefined) orig[key] = get()
      const o = orig[key]
      if (!color) set(o)
      else set(new vec4(color.x, color.y, color.z, o && o.w !== undefined ? o.w : 1))
    }
    let changed = 0
    const visit = (so: SceneObject) => {
      const params = SpecsFXEffects.COLOR_PARAMS[name]
      if (params) {
        for (const v of so.getComponents("Component.VFXComponent") as VFXComponent[]) {
          const props: any = v.asset ? (v.asset as any).properties : null
          if (!props) continue
          for (const p of params) {
            try {
              if (props[p] === undefined) continue
              apply(v.uniqueIdentifier + "/" + p, () => props[p], (val) => (props[p] = val))
              changed++
            } catch (e) {
              // parameter not settable on this graph
            }
          }
        }
      } else {
        const visuals = [...(so.getComponents("Component.RenderMeshVisual") as MaterialMeshVisual[]), ...(so.getComponents("Component.Text3D") as MaterialMeshVisual[])]
        for (const r of visuals) {
          const m = r.mainMaterial
          if (!m) continue
          try {
            if ((m.mainPass as any).baseColor === undefined) continue
            apply(r.uniqueIdentifier + "/baseColor", () => m.mainPass.baseColor, (val) => (m.mainPass.baseColor = val))
            changed++
          } catch (e) {
            // shader without baseColor
          }
        }
      }
      for (let i = 0; i < so.getChildrenCount(); i++) visit(so.getChild(i))
    }
    visit(this.lib[name])
    this.tint[name] = idx
    sfxLog("VFX", "tint " + name + " → " + (idx < 0 ? "original" : "swatch " + idx) + " (" + changed + " colour slots)")
    return changed > 0
  }

  /** True if this preset is played by an Asset Library VFX (so the built-in particles are skipped). */
  hasLibrary(pid: string): boolean {
    return presetLibs(pid).some((l) => !!this.lib[l])
  }

  /** Turn each library VFX on while any clip that uses it is active, off otherwise. */
  private syncLibrary(active: Clip[]): void {
    const want: {[name: string]: boolean} = {}
    for (const c of active) for (const l of presetLibs(c.pid)) if (this.lib[l]) want[l] = true
    for (const name of Object.keys(this.lib)) {
      const on = !!want[name] && !this.libHidden[name]
      if (on !== this.libOn[name]) {
        this.libOn[name] = on
        this.setLibVisible(name, on)
        if (on) this.fireBurst(name)
      } else if (on && this.libRefire[name] && getTime() - (this.libLastFire[name] ?? 0) > this.libRefire[name]) {
        this.fireBurst(name)
      }
    }
  }

  /**
   * Some library VFX graphs (e.g. Fireworks) only emit when their `spawnTime` parameter is set,
   * the way the package's own tap script does it. Set it on every VFXComponent under the effect.
   */
  private fireBurst(name: string): void {
    this.libLastFire[name] = getTime()
    const visit = (o: SceneObject) => {
      const comps = o.getComponents("Component.VFXComponent") as VFXComponent[]
      for (const v of comps) {
        try {
          const props: any = v.asset ? (v.asset as any).properties : null
          if (props && props["spawnTime"] !== undefined) props["spawnTime"] = getTime()
        } catch (e) {
          // graph without spawnTime: nothing to do
        }
      }
      for (let i = 0; i < o.getChildrenCount(); i++) visit(o.getChild(i))
    }
    visit(this.lib[name])
  }

  /** Base (product base) and top of the effect volume, from the emitter (which floats above the product base). */
  private anchor(): {base: vec3; top: vec3} {
    const e = this.emitter.getTransform().getWorldPosition()
    const base = e.add(new vec3(0, -this.emitterHeight, 0))
    return {base, top: base.add(new vec3(0, 26, 0))}
  }

  /**
   * Evaluate the active clips at time t. Spawns particles only while `playing`.
   * Returns the shot modifiers for the product + virtual camera.
   */
  evaluate(active: Clip[], allClips: Clip[], t: number, playing: boolean, dt: number): ShotModifiers {
    const m = neutralModifiers()
    for (const c of allClips) if (t < c.start) this.fired[c.id] = false
    const spawnKinds: {[k: string]: number} = {}
    this.syncLibrary(active)
    for (const c of allClips) if (t < c.start) this.contactFired[c.id] = -1
    // pre-pass: water level (ocean) and drop physics, so other effects can react to the impact
    this.waterY = null
    const ocean = active.filter((c) => c.pid === "ocean")[0]
    if (ocean && this.animators["world_ocean"]) this.animators["world_ocean"](Math.max(0, Math.min(1, (t - ocean.start) / ocean.len)))
    this.impactT = null
    const drop = active.filter((c) => c.pid === "drop")[0]
    if (drop) {
      const s = t - drop.start
      const st = this.waterY !== null ? dropIntoWater(s, this.waterY) : dropOnSurface(s)
      m.dropY += st.y
      m.tiltX += st.tiltX
      m.tiltZ += st.tiltZ
      m.squash += st.squash
      m.shake = Math.max(m.shake, impactShake(st.sinceImpact, this.waterY !== null ? 0.7 : 1.4))
      this.impactT = drop.start + st.impactAt
      // one burst per contact (first contact = big; later bounces = small)
      if (playing && st.contactIndex >= 0 && (this.contactFired[drop.id] ?? -1) < st.contactIndex) {
        this.contactFired[drop.id] = st.contactIndex
        if (this.waterY !== null) this.splashBurst(this.waterY)
        else this.dustBurst(st.contactIndex === 0 ? 1 : 0.35)
      }
    } else if (ocean && this.waterY !== null) {
      // no drop: the product floats on the flood (dip → bob → wave tilt)
      const f = floatState(t, this.waterY - 6)
      m.dropY += Math.max(0, f.y)
      m.tiltX += f.tiltX * Math.min(1, Math.max(0, this.waterY) / 4)
      m.tiltZ += f.tiltZ * Math.min(1, Math.max(0, this.waterY) / 4)
    }
    for (const c of active) {
      if (c.pid === "ocean" || c.pid === "drop") continue
      const usesLib = this.hasLibrary(c.pid)
      const libs = presetLibs(c.pid)
      if (libs.length && this.animators[libs[0]]) {
        let p = Math.max(0, Math.min(1, (t - c.start) / c.len))
        // floor break reacts to the drop: it starts at the moment of impact
        if (libs[0] === "world_break" && this.impactT !== null && this.impactT > c.start) {
          const span = Math.max(0.5, c.start + c.len - this.impactT)
          p = Math.max(0, Math.min(1, (t - this.impactT) / span))
          if (p > 0) {
            m.shake = Math.max(m.shake, impactShake(t - this.impactT, 2.2))
            // the product embeds into the crater it made
            m.dropY -= 9 * ease(Math.min(1, (t - this.impactT) / 0.3))
          }
        }
        this.animators[libs[0]](p)
        continue
      }
      if (this.textInner[c.pid] && this.adCam && c.pid === "text_title") {
        this.placeAdTitle(t - c.start, c.len)
        continue
      }
      if (this.textInner[c.pid]) {
        // text blocks pop in (soft overshoot) and shrink away at the end of their clip
        const p = Math.max(0, Math.min(1, (t - c.start) / c.len))
        const inP = Math.min(1, p / 0.12)
        const pop = inP < 1 ? 1 + 2.2 * Math.pow(inP - 1, 3) + 1.2 * Math.pow(inP - 1, 2) : 1
        const out = p > 0.9 ? 1 - (p - 0.9) / 0.1 : 1
        const k = Math.max(0.001, pop * out)
        this.textInner[c.pid].getTransform().setLocalScale(new vec3(k, k, k))
        continue
      }
      const p = Math.max(0, Math.min(1, (t - c.start) / c.len))
      switch (c.pid) {
        case "orbit":
          m.orbitDeg += 360 * ease(p)
          break
        case "dolly":
          m.dolly += ease(p)
          break
        case "tilt":
          m.tiltDeg += Math.sin(p * Math.PI) * 25
          break
        case "twist":
          m.twistDeg += Math.sin(p * Math.PI * 2) * 15
          break
        case "reveal":
          m.scaleMul *= 0.35 + 0.65 * ease(Math.min(1, p * 1.4))
          if (!usesLib) spawnKinds["spark"] = 14
          break
        case "fadein":
          m.opacity *= Math.min(1, p * 1.3)
          if (!usesLib) spawnKinds["spark"] = 8
          break
        case "fadeout":
          m.opacity *= 1 - p
          break
        case "melt":
          m.squash += Math.sin(p * Math.PI) * 0.32
          spawnKinds["drip"] = 6
          break
        case "drip":
          spawnKinds["drip"] = 9
          break
        case "beat":
          m.beatPulse += Math.max(0, Math.sin(t * Math.PI * 4)) * 0.05
          break
        case "rimup":
          // handled by SpecsFXApp via rimBoost(); still sparkle a little
          break
        case "unbox":
          // the library gift box (with its own lid animation + confetti) replaces the built-in box;
          // in the last 40% of the clip it shrinks away so the product is revealed
          if (!usesLib) {
            m.unboxP = p
            spawnKinds["spark"] = 6
          } else if (this.lib["giftbox"]) {
            const k = 1 - ease(Math.max(0, Math.min(1, (p - 0.6) / 0.4)))
            this.lib["giftbox"].getTransform().setLocalScale(this.libScale["giftbox"].uniformScale(Math.max(0.001, k)))
          }
          break
        case "droplets":
          spawnKinds["drop"] = 28
          break
        case "fire":
          if (!usesLib) spawnKinds["fire"] = 42
          break
        case "flowers":
          spawnKinds["petal"] = 30
          break
        case "ripples":
          if (!usesLib) spawnKinds["ring"] = 1.6
          break
        case "cream":
          spawnKinds["cream"] = 26
          break
        case "explosion":
          if (playing && !this.fired[c.id]) {
            this.fired[c.id] = true
            this.burst() // flash + debris; the library smoke plays alongside while the clip is active
          }
          break
      }
    }
    if (playing) {
      for (const k of Object.keys(spawnKinds)) {
        this.carry[k] = (this.carry[k] ?? 0) + spawnKinds[k] * this.density * dt
        while (this.carry[k] >= 1) {
          this.carry[k] -= 1
          this.spawn(k as Kind)
        }
      }
    }
    return m
  }

  /** Sum of rim-glow boosts at time t (0..50). */
  rimBoost(active: Clip[], t: number): number {
    let b = 0
    for (const c of active) if (c.pid === "rimup") b += Math.sin(Math.max(0, Math.min(1, (t - c.start) / c.len)) * Math.PI) * 50
    return b
  }

  /** Switch every Asset Library VFX off (timeline idle at 0 or cleared). */
  stopLibrary(): void {
    this.syncLibrary([])
  }

  clearParticles(): void {
    this.stopLibrary()
    for (const p of this.pool) {
      p.alive = false
      p.obj.enabled = false
    }
  }

  private take(): Particle | null {
    for (const p of this.pool) if (!p.alive) return p
    return null
  }

  private rnd(a: number, b: number): number {
    return a + Math.random() * (b - a)
  }

  private spawn(kind: Kind): void {
    const p = this.take()
    if (!p) return
    const {base, top} = this.anchor()
    p.kind = kind
    p.alive = true
    p.age = 0
    p.ang = Math.random() * Math.PI * 2
    p.spin = 0
    p.floorY = base.y
    p.rmv.mesh = kind === "ring" ? this.ring : this.sphere
    let blend = BlendMode.Normal
    switch (kind) {
      case "drop": {
        const a = Math.random() * Math.PI * 2, rr = this.rnd(0, 13)
        p.pos = top.add(new vec3(Math.cos(a) * rr, this.rnd(8, 16), Math.sin(a) * rr))
        p.vel = new vec3(0, this.rnd(-35, -20), 0)
        p.g = -60
        p.life = 2
        p.r = this.rnd(0.3, 0.55)
        p.color = hexToVec4("#c8ecff", 0.95)
        break
      }
      case "fire": {
        const a = Math.random() * Math.PI * 2, rr = this.rnd(0, 6.5)
        p.pos = base.add(new vec3(Math.cos(a) * rr, 1, Math.sin(a) * rr))
        p.vel = new vec3(this.rnd(-2, 2), this.rnd(16, 30), this.rnd(-2, 2))
        p.g = 4
        p.life = this.rnd(0.7, 1.1)
        p.r = this.rnd(0.8, 1.4)
        p.color = hexToVec4("#ffb35a", 0.9)
        break
      }
      case "petal": {
        // petals drift down through the whole frame, some passing close to the lens for depth
        p.pos = top.add(new vec3(this.rnd(-30, 30), this.rnd(8, 26), this.rnd(-22, 26)))
        p.vel = new vec3(this.rnd(2, 7), this.rnd(-9, -5), this.rnd(-2, 2))
        p.g = 0
        p.life = 5
        p.r = this.rnd(1.4, 2.6)
        p.spin = this.rnd(-3, 3)
        p.color = hexToVec4(["#ff8cc0", "#ffc6df", "#ffe0ef", "#e0508a"][Math.floor(Math.random() * 4)], 0.95)
        break
      }
      case "ring": {
        p.pos = base.add(new vec3(0, 0.6, 0))
        p.vel = vec3.zero()
        p.g = 0
        p.life = 1.9
        p.r = 3
        p.floorY = -1e9
        p.color = new vec4(1, 1, 1, 0.9)
        break
      }
      case "cream": {
        const rr = this.rnd(8, 12)
        p.pos = base.add(new vec3(Math.cos(p.ang) * rr, this.rnd(1, 4), Math.sin(p.ang) * rr))
        p.vel = new vec3(0, this.rnd(0, 2), 0)
        p.spin = this.rnd(1.6, 2.6)
        p.g = 0
        p.life = 1.5
        p.r = this.rnd(1.4, 2.4)
        p.color = hexToVec4("#fffaf3", 0.95)
        break
      }
      case "drip": {
        const a = Math.random() * Math.PI * 2, rr = this.rnd(3, 5.5)
        p.pos = base.add(new vec3(Math.cos(a) * rr, this.rnd(6, 16), Math.sin(a) * rr))
        p.vel = new vec3(0, -2, 0)
        p.g = -14
        p.life = 2
        p.r = this.rnd(0.5, 0.8)
        p.color = hexToVec4(Math.random() < 0.5 ? "#ffd6ee" : "#d9ccff", 0.95)
        break
      }
      case "spark": {
        p.pos = base.add(new vec3(this.rnd(-12, 12), this.rnd(0, 28), this.rnd(-12, 12)))
        p.vel = new vec3(0, this.rnd(3, 8), 0)
        p.g = 0
        p.life = 0.9
        p.r = this.rnd(0.35, 0.7)
        p.color = new vec4(1, 1, 1, 1)
        blend = BlendMode.Add
        break
      }
      case "boom":
        break
    }
    p.mat.mainPass.blendMode = blend
    p.obj.enabled = true
    this.place(p, 1)
  }

  /** Impact dust: low, radial, soft puffs + a ground ring (reads as weight hitting the floor). */
  private dustBurst(strength: number): void {
    this.onSfx("drop")
    const {base} = this.anchor()
    const n = Math.round(46 * strength)
    for (let i = 0; i < n; i++) {
      const p = this.take()
      if (!p) return
      const a = Math.random() * Math.PI * 2, sp = this.rnd(35, 90) * strength
      p.kind = "boom"
      p.alive = true
      p.age = 0
      p.rmv.mesh = this.sphere
      p.pos = base.add(new vec3(Math.cos(a) * 6, 1, Math.sin(a) * 6))
      p.vel = new vec3(Math.cos(a) * sp, this.rnd(8, 30) * strength, Math.sin(a) * sp)
      p.g = -30
      p.life = this.rnd(0.9, 1.6)
      p.r = this.rnd(1.2, 2.8) * (0.6 + strength * 0.4)
      p.floorY = base.y
      p.color = hexToVec4(Math.random() < 0.5 ? "#efe9df" : "#d9d2c8", 0.75)
      p.mat.mainPass.blendMode = BlendMode.Normal
      p.obj.enabled = true
      this.place(p, 1)
    }
    this.spawn("ring")
  }

  /** Water entry: a crown of droplets thrown up and out + expanding ripple rings on the surface. */
  private splashBurst(waterY: number): void {
    this.onSfx("drop")
    const {base} = this.anchor()
    const surf = base.add(new vec3(0, waterY, 0))
    for (let i = 0; i < 60; i++) {
      const p = this.take()
      if (!p) return
      const a = Math.random() * Math.PI * 2, out = this.rnd(25, 70)
      p.kind = "drop"
      p.alive = true
      p.age = 0
      p.rmv.mesh = this.sphere
      p.pos = surf.add(new vec3(Math.cos(a) * 7, 0.5, Math.sin(a) * 7))
      p.vel = new vec3(Math.cos(a) * out, this.rnd(110, 200), Math.sin(a) * out)
      p.g = -520
      p.life = this.rnd(0.6, 1)
      p.r = this.rnd(0.35, 0.8)
      p.floorY = surf.y - 1
      p.color = hexToVec4("#d6f1ff", 0.95)
      p.mat.mainPass.blendMode = BlendMode.Normal
      p.obj.enabled = true
      this.place(p, 1)
    }
    for (let i = 0; i < 3; i++) {
      const r = this.take()
      if (!r) return
      r.kind = "ring"
      r.alive = true
      r.age = -i * 0.25
      r.rmv.mesh = this.ring
      r.pos = surf.add(new vec3(0, 0.4, 0))
      r.vel = vec3.zero()
      r.g = 0
      r.life = 1.9
      r.r = 3
      r.floorY = -1e9
      r.color = new vec4(1, 1, 1, 0.9)
      r.obj.enabled = true
    }
  }

  private burst(): void {
    this.onSfx("explosion")
    const {base} = this.anchor()
    const c = base.add(new vec3(0, 14, 0))
    for (let i = 0; i < 70; i++) {
      const p = this.take()
      if (!p) return
      p.kind = "boom"
      p.alive = true
      p.age = 0
      p.rmv.mesh = this.sphere
      const th = Math.random() * Math.PI * 2, ph = Math.acos(this.rnd(-1, 1)), sp = this.rnd(40, 95)
      p.vel = new vec3(Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp * 0.8 + 15, Math.sin(ph) * Math.sin(th) * sp)
      p.pos = c
      p.g = -50
      p.life = this.rnd(0.8, 1.3)
      p.r = this.rnd(0.45, 1)
      p.floorY = base.y
      p.color = hexToVec4(Math.random() < 0.5 ? "#ffd278" : "#fff3c4", 1)
      p.mat.mainPass.blendMode = BlendMode.Add
      p.obj.enabled = true
      this.place(p, 1)
    }
  }

  private place(p: Particle, f: number): void {
    const t = p.obj.getTransform()
    t.setWorldPosition(p.pos)
    let s = new vec3(p.r, p.r, p.r)
    if (p.kind === "petal") s = new vec3(p.r, p.r * 0.22, p.r * 0.7)
    if (p.kind === "drip" || p.kind === "drop") s = new vec3(p.r, p.r * 1.8, p.r)
    if (p.kind === "fire") s = s.uniformScale(1 + (1 - f) * 0.9)
    if (p.kind === "ring") {
      const rr = 3 + (1 - f) * 28
      s = new vec3(rr, rr, rr)
    }
    t.setWorldScale(s)
    if (p.kind === "petal") t.setWorldRotation(quat.fromEulerAngles(p.ang, p.ang * 0.7, 0))
    const c = p.color
    let a = c.w * Math.min(1, f * 1.6)
    let col = new vec3(c.x, c.y, c.z)
    if (p.kind === "fire") {
      // orange core → pink tip
      const k = 1 - f
      col = new vec3(1, 0.62 - 0.3 * k, 0.25 + 0.35 * k)
      a = c.w * f
    }
    p.mat.mainPass.baseColor = new vec4(col.x, col.y, col.z, a)
  }

  private update(): void {
    const dt = Math.min(0.05, getDeltaTime())
    this.time += dt
    if (this.gizmoMat) {
      const k = 0.75 + 0.25 * Math.sin(this.time * 2.4)
      this.gizmoMat.mainPass.baseColor = new vec4(0.85 * k, 0.8 * k, 1 * k, 1)
    }
    const {base} = this.anchor()
    for (const p of this.pool) {
      if (!p.alive) continue
      p.age += dt
      if (p.age >= p.life) {
        p.alive = false
        p.obj.enabled = false
        continue
      }
      if (p.kind === "cream") {
        p.ang += p.spin * dt
        const rr = new vec3(p.pos.x - base.x, 0, p.pos.z - base.z).length
        p.pos = new vec3(base.x + Math.cos(p.ang) * rr, p.pos.y + p.vel.y * dt, base.z + Math.sin(p.ang) * rr)
      } else {
        p.vel = new vec3(p.vel.x, p.vel.y + p.g * dt, p.vel.z)
        p.pos = p.pos.add(p.vel.uniformScale(dt))
        if (p.kind === "petal") p.ang += p.spin * dt
      }
      if (p.pos.y < p.floorY) {
        if (p.kind === "drop" || p.kind === "drip") {
          p.alive = false
          p.obj.enabled = false
          continue
        }
        p.pos = new vec3(p.pos.x, p.floorY, p.pos.z)
        p.vel = new vec3(p.vel.x * 0.4, Math.abs(p.vel.y) * 0.25, p.vel.z * 0.4)
      }
      this.place(p, 1 - p.age / p.life)
    }
  }
}
