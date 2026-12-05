/**
 * SpecsFXStudio — the physical studio set: light floor, a placement spot
 * ~1 m ahead with the product floating over it (serum / can / perfume /
 * from-photo slot), backdrop sweeps, the virtual camera + its frame overlay
 * and frustum lines, the unboxing box and the placement-spot "pinch me" glow.
 *
 * Stand-ins (feel unproven on glasses): the placement spot/floor/wall replace real
 * surface detection; "mask to real wall" toggles a pre-defined mask region.
 *
 * @input  authored roots (placement spot, floor, backdrop, product, camera, frame) + product textures.
 * Owns:  set visuals, product drop animation, applying per-frame shot modifiers.
 * Must not: own domain state (SpecsFXState does) or build UI/text.
 * Size note (>400 lines): one authored set unit (placement spot, product, backdrop, camera rig) whose parts
 * share the per-frame shot modifiers; splitting would scatter the camera/frame math.
 */
import animate, {CancelSet} from "SpectaclesInteractionKit.lspkg/Utils/animate"
import {BackdropId, CameraRatio, ProductId, hexToVec4} from "./SpecsFXData"
import {addVisual, boxMesh, child, cylinderMesh, pbrMaterial, planeMesh, sphereMesh, sweepMesh, torusMesh, unlitMaterial} from "./SpecsFXMeshes"
import {SpecsFXSelectable} from "./SpecsFXSelectable"
import {sfxLog} from "./SpecsFXLog"

export interface ShotModifiers {
  orbitDeg: number
  dolly: number
  tiltDeg: number
  twistDeg: number
  scaleMul: number
  squash: number
  yawDeg: number
  opacity: number
  unboxP: number
  beatPulse: number
  /** product height offset in cm (Drop in preset / floating) */
  dropY: number
  /** product tilt in degrees (tumble, settle, wave rock) */
  tiltX: number
  tiltZ: number
  /** virtual-camera shake amplitude in cm (impacts) */
  shake: number
}

export function neutralModifiers(): ShotModifiers {
  return {orbitDeg: 0, dolly: 0, tiltDeg: 0, twistDeg: 0, scaleMul: 1, squash: 0, yawDeg: 0, opacity: 1, unboxP: -1, beatPulse: 0, dropY: 0, tiltX: 0, tiltZ: 0, shake: 0}
}

const BACKDROP_TEX: {[k: string]: Texture} = {
  green: requireAsset("../../SpecsFX/Textures/Backdrop_Green.png") as Texture,
  studio: requireAsset("../../SpecsFX/Textures/Backdrop_Studio.png") as Texture,
  irid: requireAsset("../../SpecsFX/Textures/Backdrop_Iridescent.png") as Texture,
  sunset: requireAsset("../../SpecsFX/Textures/Backdrop_Sunset.png") as Texture,
  // a photo room (fake room): the sweep's floor + wall carry the photo; the user can swap in an uploaded room photo
  lounge: requireAsset("../../SpecsFX/Rooms/Room_Lounge.jpg") as Texture
}
const SHADOW_TEX = requireAsset("../../SpecsFX/Textures/GlowDot.png") as Texture
/** backdrops that are room photos: the photo's own floor replaces the studio floor, the set is scaled to room size */
const PHOTO_ROOMS = ["lounge"]

@component
export class SpecsFXStudio extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFXStudio – placement spot, product, backdrop, virtual camera</span>')
  @ui.separator
  @ui.group_start("References")
  @input
  @hint("Placement anchor (PlacementSpot): the floating product's base sits at local y = 0")
  table: SceneObject
  @input
  @hint("Studio floor root")
  floor: SceneObject
  @input
  @hint("Backdrop wall root (bottom-centre of the sweep)")
  backdrop: SceneObject
  @input
  @hint("Product root floating over the placement spot (manipulable)")
  product: SceneObject
  @input
  @hint("Child of the product that the timeline animates")
  productMotion: SceneObject
  @input
  @hint("Bundled serum bottle model")
  productSerum: SceneObject
  @input
  @hint("Bundled soda can model")
  productCan: SceneObject
  @input
  @hint("Bundled perfume bottle model")
  productPerfume: SceneObject
  @input
  @hint("Empty slot that receives the Tripo3D 'From photo' model")
  productPhoto: SceneObject
  @input
  @hint("Virtual camera rig (draggable)")
  virtualCamera: SceneObject
  private directorCam: SceneObject | null = null
  private directorDir: vec3 | null = null
  private directorDist = 60
  /** camera height over the product as a fraction of the distance (0.32 = a gentle top-down; low for chair legs) */
  private directorHeight = 0.32
  private directorOrbit = 1
  private directorYaw = 0
  private directorTracking: Component[] = []
  get directorActive(): boolean {
    return this.directorCam !== null
  }
  /** where the ad's virtual camera sits before any move (a director take can start its eye here, facing the set) */
  get adCameraHome(): vec3 {
    return this.camBasePos
  }
  /** Preview recordings: drive `cam` (the main camera) from the ad's camera moves, `dist` cm from the
   *  product; `orbitScale` scales the Orbit clip's turn. null hands the camera back to device tracking. */
  setDirector(cam: SceneObject | null, dist = 60, orbitScale = 1, startYaw = 0, height = 0.32): void {
    this.directorHeight = height
    if (this.directorCam && this.directorCam !== cam) for (const c of this.directorTracking) c.enabled = true
    this.directorTracking = []
    this.directorCam = cam
    this.directorDir = null
    this.directorDist = dist
    this.directorOrbit = orbitScale
    this.directorYaw = startYaw
    if (cam) {
      for (const c of cam.getComponents("Component.DeviceTracking")) {
        if (c.enabled) {
          c.enabled = false
          this.directorTracking.push(c)
        }
      }
    }
  }
  @input
  @hint("Camera frame overlay root")
  cameraFrame: SceneObject
  @ui.group_end

  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Radius in cm of the glowing placement ring the product floats over")
  @widget(new SliderWidget(8, 40, 1))
  spotRadius: number = 16
  @input("vec4", "{0.9,0.88,0.85,1}")
  @hint("Studio floor colour (light)")
  @widget(new ColorWidget())
  floorColor: vec4 = new vec4(0.9, 0.88, 0.85, 1)
  @input
  @hint("Backdrop wall width in cm (brief: about 120 cm)")
  @widget(new SliderWidget(60, 240, 1))
  backdropWidth: number = 120
  @input
  @hint("Backdrop wall height in cm")
  @widget(new SliderWidget(60, 240, 1))
  backdropHeight: number = 150
  @input
  @hint("Height the product drops from during placement (cm)")
  @widget(new SliderWidget(10, 80, 1))
  dropHeight: number = 35
  @ui.group_end

  selectables: SpecsFXSelectable[] = []
  onSelect: (s: SpecsFXSelectable) => void = () => {}

  private backdropVisual: RenderMeshVisual
  private backdropMats: {[k: string]: Material} = {}
  private maskRegion: SceneObject
  private tableGlow: SceneObject
  private glowMat: Material
  private unboxBox: SceneObject
  private frameBars: SceneObject[] = []
  private frustum: SceneObject[] = []
  /** inner 90% action-safe guide (like Blender's safe areas / AE's title-action safe) */
  private safeBars: SceneObject[] = []
  private frameMat: Material
  private tally: SceneObject
  private tallyMat: Material
  private activeProduct: ProductId = "serum"
  private productMats: Material[] = []
  /** each product material's own base colour (opacity changes only its alpha) */
  private productBase: vec4[] = []
  private productBlend: {blend: BlendMode; depth: boolean}[] = []
  private camBasePos: vec3
  private camBaseRot: quat
  private frameRatio: CameraRatio = "16:9"
  private frameLens = 35
  private frameVisible = false
  private glowCancel = new CancelSet()
  private dropCancel = new CancelSet()
  private t = 0
  private dropping = false
  private draggingCamera = false
  private mods: ShotModifiers = neutralModifiers()

  onAwake(): void {
    this.buildFloor()
    this.buildTable()
    this.buildBackdrop()
    this.buildCamera()
    this.buildSafeFrame()
    this.buildUnbox()
    this.selectables.push(
      new SpecsFXSelectable(this.product, "SpecsFX_Product", {size: new vec3(16, 27, 16), center: new vec3(0, 13.5, 0), lockY: true}, (s) => this.onSelect(s))
    )
    this.setProduct("serum")
    this.product.enabled = false
    this.cameraFrame.enabled = false
    this.virtualCamera.enabled = false
    this.createEvent("UpdateEvent").bind(() => this.update())
  }

  // ---------------- build ----------------
  private buildFloor(): void {
    const disc = child(this.floor, "FloorDisc")
    addVisual(disc, cylinderMesh(150, 1, 64), pbrMaterial(this.floorColor, 0, 0.85))
  }

  /**
   * No studio table (user's call): the product floats in the studio. `table` is now an
   * invisible placement anchor ("PlacementSpot") whose glowing ring is the onboarding
   * step-4 pinch target. On glasses this anchor would snap to a real surface (feel unproven).
   */
  private buildTable(): void {
    const r = this.spotRadius
    this.glowMat = unlitMaterial(new vec4(1, 1, 1, 0.9), {blend: BlendMode.Add})
    this.tableGlow = child(this.table, "PlacementGlow", new vec3(0, 0.4, 0))
    addVisual(this.tableGlow, torusMesh(r, 0.7, 10, 64), this.glowMat)
    this.tableGlow.enabled = false
    this.selectables.push(
      new SpecsFXSelectable(this.table, "PlacementSpot", {size: new vec3(r * 2 + 4, 30, r * 2 + 4), center: new vec3(0, 12, 0), lockY: true, canScale: false}, (s) =>
        this.onSelect(s)
      )
    )
  }

  /** Tap target used during onboarding step 4 ("Pinch the glowing spot"). */
  get tableSelectable(): SpecsFXSelectable {
    return this.selectables[0]
  }

  private buildBackdrop(): void {
    const sweep = child(this.backdrop, "Sweep")
    for (const k of Object.keys(BACKDROP_TEX)) {
      this.backdropMats[k] = unlitMaterial(new vec4(1, 1, 1, 1), {tex: BACKDROP_TEX[k], twoSided: true})
    }
    this.backdropVisual = addVisual(sweep, sweepMesh(this.backdropWidth, this.backdropHeight, 55, 18), this.backdropMats["studio"])
    // pre-defined mask region stand-in: a soft frame on the wall shown when "Mask to real wall" is on
    this.maskRegion = child(this.backdrop, "MaskRegion_StandIn", new vec3(0, this.backdropHeight * 0.62, 0.6))
    addVisual(this.maskRegion, planeMesh(this.backdropWidth * 0.8, this.backdropHeight * 0.55), unlitMaterial(new vec4(0.85, 0.95, 1, 0.22), {blend: BlendMode.Normal}))
    this.maskRegion.enabled = false
    this.backdrop.enabled = false
    this.selectables.push(
      new SpecsFXSelectable(this.backdrop, "Backdrop", {size: new vec3(this.backdropWidth, this.backdropHeight, 6), center: new vec3(0, this.backdropHeight / 2, 0)}, (s) => this.onSelect(s))
    )
  }

  private buildCamera(): void {
    const body = child(this.virtualCamera, "CameraBody")
    addVisual(body, boxMesh(9, 6, 5), pbrMaterial(new vec4(0.86, 0.86, 0.9, 1), 0.3, 0.35))
    const lens = child(this.virtualCamera, "CameraLens", new vec3(0, 0, -3.6))
    lens.getTransform().setLocalRotation(quat.fromEulerAngles(Math.PI / 2, 0, 0))
    addVisual(lens, cylinderMesh(2.2, 3, 28), pbrMaterial(new vec4(0.75, 0.8, 0.95, 1), 0.6, 0.25))
    this.tallyMat = unlitMaterial(new vec4(1, 0.36, 0.42, 1))
    this.tally = child(this.virtualCamera, "TallyLight", new vec3(3, 3.6, 0))
    addVisual(this.tally, sphereMesh(0.7), this.tallyMat)
    this.tally.enabled = false
    this.camBasePos = this.virtualCamera.getTransform().getWorldPosition()
    this.camBaseRot = this.virtualCamera.getTransform().getWorldRotation()
    this.selectables.push(
      new SpecsFXSelectable(this.virtualCamera, "VirtualCamera", {size: new vec3(10, 8, 9)}, (s) => {
        this.onSelect(s)
      })
    )
    const sel = this.selectables[this.selectables.length - 1]
    sel.manipulation.onManipulationStart.add(() => {
      this.draggingCamera = true
    })
    sel.manipulation.onManipulationEnd.add(() => {
      this.draggingCamera = false
      this.camBasePos = this.virtualCamera.getTransform().getWorldPosition()
    })

    this.frameMat = unlitMaterial(new vec4(1, 1, 1, 0.95))
    for (let i = 0; i < 4; i++) {
      const b = child(this.cameraFrame, "FrameEdge" + i)
      addVisual(b, boxMesh(1, 1, 1), this.frameMat)
      this.frameBars.push(b)
    }
    const cornerMat = unlitMaterial(hexToVec4("#FFFC00"))
    for (let i = 0; i < 4; i++) {
      const c = child(this.cameraFrame, "FrameCorner" + i)
      addVisual(c, sphereMesh(0.55), cornerMat)
      this.frameBars.push(c)
    }
    // frustum: lens → frame corners, thick and tinted so the shot volume reads at arm's length
    const lineMat = unlitMaterial(new vec4(0.72, 0.93, 1, 0.6), {blend: BlendMode.Normal, depthWrite: false})
    for (let i = 0; i < 4; i++) {
      const l = child(this.virtualCamera.getParent() ?? this.cameraFrame, "FrustumLine" + i)
      addVisual(l, boxMesh(0.28, 0.28, 1), lineMat)
      l.enabled = false
      this.frustum.push(l)
    }
  }

  private buildSafeFrame(): void {
    const safeMat = unlitMaterial(new vec4(1, 0.82, 0.93, 0.55), {blend: BlendMode.Normal, depthWrite: false})
    for (let i = 0; i < 4; i++) {
      const b = child(this.cameraFrame, "SafeEdge" + i)
      addVisual(b, boxMesh(1, 1, 1), safeMat)
      this.safeBars.push(b)
    }
  }

  private buildUnbox(): void {
    this.unboxBox = child(this.productMotion, "UnboxBox", new vec3(0, 14, 0))
    addVisual(this.unboxBox, boxMesh(16, 28, 16), pbrMaterial(hexToVec4("#f3ecff"), 0, 0.5))
    const band = child(this.unboxBox, "UnboxBand", new vec3(0, 4, 0))
    addVisual(band, boxMesh(16.4, 3, 16.4), pbrMaterial(hexToVec4("#d9ccff"), 0.2, 0.4))
    this.unboxBox.enabled = false
  }

  // ---------------- product ----------------
  /**
   * Height (cm) of the product mesh at product-root scale 1, from the meshes' local bounds mapped
   * into the product root's space (works while hidden, ignores the current scale).
   */
  /** Largest side (x, y or z) of the active product at scale 1, in product-local units. */
  productExtentAtUnit(): number {
    const root = this.rootFor(this.activeProduct)
    const inv = this.product.getTransform().getInvertedWorldTransform()
    const lo = new vec3(Infinity, Infinity, Infinity), hi = new vec3(-Infinity, -Infinity, -Infinity)
    const walk = (o: SceneObject) => {
      for (const v of o.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) {
        const a = v.localAabbMin(), b = v.localAabbMax()
        const m = inv.mult(o.getTransform().getWorldTransform())
        for (const x of [a.x, b.x]) for (const y of [a.y, b.y]) for (const z of [a.z, b.z]) {
          const p = m.multiplyPoint(new vec3(x, y, z))
          lo.x = Math.min(lo.x, p.x); lo.y = Math.min(lo.y, p.y); lo.z = Math.min(lo.z, p.z)
          hi.x = Math.max(hi.x, p.x); hi.y = Math.max(hi.y, p.y); hi.z = Math.max(hi.z, p.z)
        }
      }
      for (let i = 0; i < o.getChildrenCount(); i++) walk(o.getChild(i))
    }
    walk(root)
    return Math.max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z, 0)
  }

  productHeightAtUnit(): number {
    const root = this.rootFor(this.activeProduct)
    const inv = this.product.getTransform().getInvertedWorldTransform()
    let lo = Infinity, hi = -Infinity
    const walk = (o: SceneObject) => {
      for (const v of o.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) {
        const a = v.localAabbMin(), b = v.localAabbMax()
        const m = inv.mult(o.getTransform().getWorldTransform())
        for (const x of [a.x, b.x]) for (const y of [a.y, b.y]) for (const z of [a.z, b.z]) {
          const py = m.multiplyPoint(new vec3(x, y, z)).y
          lo = Math.min(lo, py)
          hi = Math.max(hi, py)
        }
      }
      for (let i = 0; i < o.getChildrenCount(); i++) walk(o.getChild(i))
    }
    walk(root)
    return hi > lo ? hi - lo : 0
  }

  /** the Specs Fizz can (Lime Burst), found by name under ProductMotion */
  private productFizzObj: SceneObject | null = null
  private get productFizz(): SceneObject {
    if (!this.productFizzObj) {
      for (let i = 0; i < this.productMotion.getChildrenCount(); i++) if (this.productMotion.getChild(i).name === "Product_Fizz") this.productFizzObj = this.productMotion.getChild(i)
    }
    return this.productFizzObj ?? this.productCan
  }

  /** the Blush Bloom lipstick (Blender-made), found by name under ProductMotion */
  private productLipstickObj: SceneObject | null = null
  private get productLipstick(): SceneObject {
    if (!this.productLipstickObj) {
      for (let i = 0; i < this.productMotion.getChildrenCount(); i++) if (this.productMotion.getChild(i).name === "Product_Lipstick") this.productLipstickObj = this.productMotion.getChild(i)
    }
    return this.productLipstickObj ?? this.productPerfume
  }

  /** the Ruby Frost ring (Blender-made), found by name under ProductMotion */
  private productRingObj: SceneObject | null = null
  private get productRing(): SceneObject {
    if (!this.productRingObj) {
      for (let i = 0; i < this.productMotion.getChildrenCount(); i++) if (this.productMotion.getChild(i).name === "Product_Ring") this.productRingObj = this.productMotion.getChild(i)
    }
    return this.productRingObj ?? this.productSerum
  }

  private rootFor(id: ProductId): SceneObject {
    return id === "serum" ? this.productSerum : id === "can" ? this.productCan : id === "perfume" ? this.productPerfume : id === "fizz" ? this.productFizz : id === "lipstick" ? this.productLipstick : id === "ring" ? this.productRing : this.productPhoto
  }

  setProduct(id: ProductId): void {
    this.activeProduct = id
    if (this.productFizz !== this.productCan) this.productFizz.enabled = id === "fizz"
    if (this.productRing !== this.productSerum) this.productRing.enabled = id === "ring"
    this.productSerum.enabled = id === "serum" || (id === "ring" && this.productRing === this.productSerum)
    this.productCan.enabled = id === "can" || (id === "fizz" && this.productFizz === this.productCan)
    if (this.productLipstick !== this.productPerfume) this.productLipstick.enabled = id === "lipstick"
    this.productPerfume.enabled = id === "perfume" || (id === "lipstick" && this.productLipstick === this.productPerfume)
    this.productPhoto.enabled = id === "photo"
    this.productMats = []
    this.productBase = []
    this.productBlend = []
    const root = this.rootFor(id)
    this.collectMaterials(root)
  }

  private collectMaterials(o: SceneObject): void {
    const visuals = o.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]
    for (const v of visuals) {
      if (!v.mainMaterial) continue
      const m = v.mainMaterial.clone()
      v.mainMaterial = m
      this.productMats.push(m)
      this.productBlend.push({blend: m.mainPass.blendMode, depth: m.mainPass.depthWrite})
      const pass = m.mainPass as any
      const c = pass.baseColorFactor !== undefined ? pass.baseColorFactor : pass.baseColor !== undefined ? pass.baseColor : new vec4(1, 1, 1, 1)
      this.productBase.push(c ? new vec4(c.x, c.y, c.z, c.w) : new vec4(1, 1, 1, 1))
    }
    for (let i = 0; i < o.getChildrenCount(); i++) this.collectMaterials(o.getChild(i))
  }

  /** Attach a Tripo3D GLTF result into the photo slot. */
  attachPhotoModel(asset: GltfAsset | ObjectPrefab, material: Material): boolean {
    try {
      for (let i = this.productPhoto.getChildrenCount() - 1; i >= 0; i--) this.productPhoto.getChild(i).destroy()
      // a .glb inside Assets is imported as a prefab; a downloaded GLB is a GltfAsset
      const o = (asset as any).tryInstantiate ? (asset as GltfAsset).tryInstantiate(this.productPhoto, material) : (asset as ObjectPrefab).instantiate(this.productPhoto)
      if (!o) return false
      // untextured meshes (e.g. Hunyuan3D-2 "white mesh") arrive without a material: give them the studio PBR
      const paint = (n: SceneObject) => {
        for (const v of n.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) if (!v.mainMaterial) v.mainMaterial = material
        for (let i = 0; i < n.getChildrenCount(); i++) paint(n.getChild(i))
      }
      paint(o)
      // generated models come in any size: normalise to the ~22 cm studio product height
      o.getTransform().setLocalScale(vec3.one())
      this.setProduct("photo")
      // ~22 cm tall, but a flat or wide object (a record player, a laptop) fits a 44 cm box instead
      const h = this.productHeightAtUnit()
      const e = this.productExtentAtUnit()
      const s = h > 0.001 ? Math.min(22 / h, e > 0.001 ? 44 / e : 1e9) : 25
      o.getTransform().setLocalScale(new vec3(s, s, s))
      return true
    } catch (e) {
      sfxLog("Tripo3D", "instantiate failed: " + e)
      return false
    }
  }

  get productId(): ProductId {
    return this.activeProduct
  }

  /** World-space centre of the product (for VFX, lights, AI framing). */
  productCenter(): vec3 {
    const base = this.product.getTransform().getWorldPosition()
    const s = this.product.getTransform().getWorldScale().y
    return base.add(new vec3(0, 12 * s, 0))
  }

  /** True if the ray passes within ~15 cm of the product (drop target for presets). */
  hitProduct(origin: vec3, dir: vec3): boolean {
    if (!this.product.enabled) return false
    const c = this.productCenter()
    const oc = c.sub(origin)
    const t = oc.dot(dir)
    if (t < 0) return false
    const closest = origin.add(dir.uniformScale(t))
    return closest.distance(c) < 15
  }

  private realWorld = false

  /** Real-world mode: hide the virtual floor + backdrop (the room is the set). */
  setRealWorld(on: boolean): void {
    this.realWorld = on
    this.floor.enabled = this.studioFloorOn()
    this.updateContactShadow()
    if (on) this.backdrop.enabled = false
    else if (this.product.enabled) this.backdrop.enabled = true
  }

  private adVoid = false
  /** Ad look (Lime Burst): hide the studio floor + backdrop so the template's own void and lights rule. */
  setAdVoid(on: boolean): void {
    // called every frame: while an ad look runs, keep the studio set hidden even if something re-enabled it
    if (on) {
      if (this.floor.enabled) this.floor.enabled = false
      if (this.backdrop.enabled) this.backdrop.enabled = false
    } else if (this.adVoid) {
      this.floor.enabled = this.studioFloorOn()
      this.backdrop.enabled = !this.realWorld && this.product.enabled
    }
    this.adVoid = on
  }

  get isRealWorld(): boolean {
    return this.realWorld
  }

  setTableGlow(on: boolean): void {
    this.glowCancel.cancel()
    this.tableGlow.enabled = on
    if (!on) return
    const pulse = () => {
      animate({
        duration: 1.6,
        easing: "ease-in-out-sine",
        cancelSet: this.glowCancel,
        update: (t) => {
          const k = 0.35 + 0.65 * Math.sin(t * Math.PI)
          this.glowMat.mainPass.baseColor = new vec4(k, k, k * 0.98, 1)
          const s = 1 + 0.03 * Math.sin(t * Math.PI)
          this.tableGlow.getTransform().setLocalScale(new vec3(s, 1, s))
        },
        ended: () => {
          if (this.tableGlow.enabled) pulse()
        }
      })
    }
    pulse()
  }

  /** Product drops in with a soft bounce. */
  placeProduct(onLanded: () => void): void {
    this.product.enabled = true
    this.backdrop.enabled = !this.realWorld
    const t = this.productMotion.getTransform()
    this.dropCancel.cancel()
    this.dropping = true
    animate({
      duration: 0.95,
      easing: "linear",
      cancelSet: this.dropCancel,
      update: (p) => {
        // ease-out-back style bounce
        const c1 = 1.70158, c3 = c1 + 1
        const e = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2)
        const y = this.dropHeight * (1 - e)
        const s = 0.6 + 0.4 * Math.min(1, p * 1.6)
        t.setLocalPosition(new vec3(0, Math.max(-1.5, y), 0))
        t.setLocalScale(new vec3(s, s, s))
      },
      ended: () => {
        this.dropping = false
        t.setLocalPosition(vec3.zero())
        t.setLocalScale(vec3.one())
        onLanded()
      }
    })
  }

  private camWanted = false
  private guidesHidden = false
  showCamera(on: boolean): void {
    this.camWanted = on
    this.virtualCamera.enabled = on && !this.guidesHidden
    this.layoutFrame()
  }

  /** Clean take: hide the authoring guides (virtual camera body, frame, frustum lines, red tally frame). */
  setGuidesHidden(on: boolean): void {
    if (on === this.guidesHidden) return
    if (on) this.camWanted = this.virtualCamera.enabled
    this.guidesHidden = on
    this.virtualCamera.enabled = this.camWanted && !on
    this.layoutFrame()
  }

  /** Recording look: tally light on and the camera frame turns red. */
  setTally(on: boolean): void {
    this.tally.enabled = on
    if (this.frameMat) this.frameMat.mainPass.baseColor = on ? new vec4(1, 0.36, 0.42, 1) : new vec4(1, 1, 1, 0.95)
  }

  // ---------------- set ----------------
  private photoRoom = false
  private backdropBaseScale: vec3 | null = null
  private backdropBasePos: vec3 | null = null
  private photoMesh: RenderMesh | null = null
  /** cm the photo room moves toward the viewer so its floor runs under the product */
  photoRoomForward = 22
  /** the studio floor shows in studio mode, except over a photo room (its photo has the floor) */
  private studioFloorOn(): boolean {
    return !this.realWorld && !this.photoRoom
  }

  setBackdrop(id: BackdropId): void {
    this.photoRoom = PHOTO_ROOMS.indexOf(id) >= 0
    const bt = this.backdrop.getTransform()
    if (!this.backdropBaseScale) {
      this.backdropBaseScale = bt.getLocalScale()
      this.backdropBasePos = bt.getLocalPosition()
    }
    bt.setLocalScale(this.backdropBaseScale.uniformScale(this.photoRoom ? this.photoRoomScale : 1))
    bt.setLocalPosition(this.backdropBasePos!)
    if (this.photoRoom) {
      // a photo room stands where the product stands: its floor meets the product's base, the wall just behind it
      const w = bt.getWorldPosition(), base = this.product.getTransform().getWorldPosition()
      bt.setWorldPosition(new vec3(w.x, base.y, w.z + this.photoRoomForward))
      if (!this.photoMesh) this.photoMesh = sweepMesh(this.backdropWidth * 2, this.backdropHeight, 95, 18, true)
      this.backdropVisual.mesh = this.photoMesh
    } else if (this.photoMesh) this.backdropVisual.mesh = sweepMesh(this.backdropWidth, this.backdropHeight, 55, 18)
    this.updateContactShadow()
    if (!this.adVoid) this.floor.enabled = this.studioFloorOn()
    if (id === "room") {
      this.backdrop.enabled = false
      return
    }
    this.backdrop.enabled = this.product.enabled && !this.realWorld
    const m = this.backdropMats[id]
    if (m) this.backdropVisual.mainMaterial = m
  }

  // ---- contact shadow: grounds the product on a photo room's floor (two soft layers, normal blend) ----
  private contactShadow: SceneObject | null = null
  /** footprint of the contact shadow in cm (product-local) */
  shadowSize = new vec2(44, 50)

  private updateContactShadow(): void {
    const on = this.photoRoom && !this.realWorld
    if (!this.contactShadow && !on) return
    if (!this.contactShadow) {
      const root = child(this.product, "ContactShadow", new vec3(0, 0.25, 0))
      root.getTransform().setLocalRotation(quat.fromEulerAngles(-Math.PI / 2, 0, 0))
      const wide = unlitMaterial(new vec4(0.05, 0.03, 0.02, 0.55), {tex: SHADOW_TEX, blend: BlendMode.Normal, depthWrite: false, twoSided: true})
      const core = unlitMaterial(new vec4(0.03, 0.02, 0.01, 0.75), {tex: SHADOW_TEX, blend: BlendMode.Normal, depthWrite: false, twoSided: true})
      addVisual(child(root, "Soft"), planeMesh(this.shadowSize.x * 1.5, this.shadowSize.y * 1.5), wide)
      addVisual(child(root, "Core", new vec3(0, 0, 0.05)), planeMesh(this.shadowSize.x * 0.85, this.shadowSize.y * 0.85), core)
      this.contactShadow = root
    }
    this.contactShadow.enabled = on
  }

  /** size of a photo room relative to the studio sweep (the photo's wall reads ~2.5 m at this scale) */
  photoRoomScale = 1.05

  /** Swap the photo room for the user's own room photo (uploaded / picked); keeps it until replaced. */
  setRoomPhoto(tex: Texture): void {
    const m = this.backdropMats["lounge"]
    if (m) m.mainPass.baseTex = tex
  }

  get isPhotoRoom(): boolean {
    return this.photoRoom
  }

  setMask(on: boolean): void {
    this.maskRegion.enabled = on
  }

  setFrame(ratio: CameraRatio, lensMm: number, visible: boolean): void {
    this.frameRatio = ratio
    this.frameLens = lensMm
    this.frameVisible = visible
    this.layoutFrame()
  }

  private layoutFrame(): void {
    const show = this.frameVisible && this.product.enabled && this.virtualCamera.enabled && !this.guidesHidden
    this.cameraFrame.enabled = show
    for (const l of this.frustum) l.enabled = show
    if (!show) return
    const base = this.frameRatio === "9:16" ? [21, 37] : this.frameRatio === "1:1" ? [31, 31] : [46, 26]
    const zoom = 35 / Math.max(18, this.frameLens)
    const w = base[0] * zoom * (1 - 0.35 * this.mods.dolly)
    const h = base[1] * zoom * (1 - 0.35 * this.mods.dolly)
    const th = 0.22
    const pos = [new vec3(0, h / 2, 0), new vec3(0, -h / 2, 0), new vec3(-w / 2, 0, 0), new vec3(w / 2, 0, 0)]
    const scl = [new vec3(w + th, th, th), new vec3(w + th, th, th), new vec3(th, h, th), new vec3(th, h, th)]
    for (let i = 0; i < 4; i++) {
      this.frameBars[i].getTransform().setLocalPosition(pos[i])
      this.frameBars[i].getTransform().setLocalScale(scl[i])
    }
    const corners = [new vec3(-w / 2, h / 2, 0), new vec3(w / 2, h / 2, 0), new vec3(-w / 2, -h / 2, 0), new vec3(w / 2, -h / 2, 0)]
    for (let i = 0; i < 4; i++) this.frameBars[4 + i].getTransform().setLocalPosition(corners[i])
    const sw = w * 0.9, sh = h * 0.9, st = th * 0.5
    const spos = [new vec3(0, sh / 2, 0), new vec3(0, -sh / 2, 0), new vec3(-sw / 2, 0, 0), new vec3(sw / 2, 0, 0)]
    const sscl = [new vec3(sw, st, st), new vec3(sw, st, st), new vec3(st, sh, st), new vec3(st, sh, st)]
    for (let i = 0; i < this.safeBars.length; i++) {
      this.safeBars[i].getTransform().setLocalPosition(spos[i])
      this.safeBars[i].getTransform().setLocalScale(sscl[i])
    }
  }

  /** Frame width/height in cm for the current ratio and lens (used by UI readouts/tests). */
  frameSize(): vec2 {
    const base = this.frameRatio === "9:16" ? [21, 37] : this.frameRatio === "1:1" ? [31, 31] : [46, 26]
    const zoom = 35 / Math.max(18, this.frameLens)
    return new vec2(base[0] * zoom, base[1] * zoom)
  }

  // ---------------- per-frame shot modifiers ----------------
  applyModifiers(m: ShotModifiers): void {
    this.mods = m
  }

  private update(): void {
    this.t += getDeltaTime()
    if (!this.product.enabled) return
    const m = this.mods
    // product motion (material/reveal/beat presets)
    const pm = this.productMotion.getTransform()
    const sxz = m.scaleMul * (1 + m.squash * 0.5) * (1 + m.beatPulse)
    const sy = m.scaleMul * (1 - m.squash) * (1 + m.beatPulse)
    if (!this.dropping) {
      // drop heights are real cm: a giant (scaled-up) product still falls from ~1.5 m, not 8× that
      const ws = Math.max(0.05, this.product.getTransform().getWorldScale().y)
      pm.setLocalPosition(new vec3(0, m.dropY / ws, 0))
      pm.setLocalScale(new vec3(sxz, sy, sxz))
      pm.setLocalRotation(quat.fromEulerAngles((m.tiltX * Math.PI) / 180, (m.yawDeg * Math.PI) / 180, (m.tiltZ * Math.PI) / 180))
    }
    for (let mi = 0; mi < this.productMats.length; mi++) {
      const mat = this.productMats[mi]
      const base = this.productBase[mi] ?? new vec4(1, 1, 1, 1)
      const pass = mat.mainPass as any
      if (m.opacity < 0.999) {
        pass.blendMode = BlendMode.Normal
        pass.depthWrite = false
      } else {
        const b = this.productBlend[mi] // back to the material's own blend (additive beads stay additive)
        pass.blendMode = b ? b.blend : BlendMode.Disabled
        pass.depthWrite = b ? b.depth : true
      }
      const col = new vec4(base.x, base.y, base.z, base.w * m.opacity)
      if (pass.baseColorFactor !== undefined) pass.baseColorFactor = col
      else if (pass.baseColor !== undefined) pass.baseColor = col
    }
    // unboxing: the box sinks below the product and fades as p → 1
    if (m.unboxP >= 0) {
      this.unboxBox.enabled = true
      this.unboxBox.getTransform().setLocalPosition(new vec3(0, 14 - m.unboxP * 30, 0))
    } else {
      this.unboxBox.enabled = false
    }
    // director view (Lens Studio Preview recordings only): the viewer's eye follows the ad camera's
    // orbit / push-in at close range, so a recorded take shows the moves the virtual camera makes
    if (this.directorCam) {
      const c = this.productCenter()
      const dt = this.directorCam.getTransform()
      if (!this.directorDir) {
        const d = dt.getWorldPosition().sub(c)
        this.directorDir = new vec3(d.x, 0, d.z).length > 0.001 ? new vec3(d.x, 0, d.z).normalize() : new vec3(0, 0, 1)
      }
      let off = this.directorDir.uniformScale(this.directorDist).add(new vec3(0, this.directorDist * this.directorHeight, 0))
      off = quat.fromEulerAngles(0, ((m.orbitDeg * this.directorOrbit + this.directorYaw) * Math.PI) / 180, 0).multiplyVec3(off)
      off = off.uniformScale(1 - 0.42 * m.dolly)
      dt.setWorldPosition(c.add(off))
      dt.setWorldRotation(quat.lookAt(off.normalize(), vec3.up()))
    }
    // virtual camera moves (orbit / dolly / tilt / twist) — up to three can run at once
    if (this.virtualCamera.enabled) {
      const c = this.productCenter()
      let off = this.camBasePos.sub(c)
      off = quat.fromEulerAngles(0, (m.orbitDeg * Math.PI) / 180, 0).multiplyVec3(off)
      const flat = new vec3(off.x, 0, off.z)
      const r = flat.length
      const tilt = (m.tiltDeg * Math.PI) / 180
      const yUp = off.y + Math.sin(tilt) * r * 0.6
      off = new vec3(off.x, yUp, off.z).uniformScale(1 - 0.45 * m.dolly)
      const ct = this.virtualCamera.getTransform()
      let camPos = c.add(off)
      if (m.shake > 0.01) {
        // impact shake: fast, irregular, decaying (sells the force of a hit)
        camPos = camPos.add(new vec3(Math.sin(this.t * 61) + 0.5 * Math.sin(this.t * 97), Math.sin(this.t * 73 + 1), Math.sin(this.t * 53 + 2) * 0.5).uniformScale(m.shake))
      }
      if (this.draggingCamera) camPos = ct.getWorldPosition()
      const fwd = camPos.sub(c).normalize()
      let rot = quat.lookAt(fwd, vec3.up())
      rot = rot.multiply(quat.fromEulerAngles(0, 0, (m.twistDeg * Math.PI) / 180))
      if (!this.draggingCamera) ct.setWorldPosition(camPos)
      ct.setWorldRotation(rot)
      // frame overlay sits on the product, facing the camera
      const ft = this.cameraFrame.getTransform()
      ft.setWorldPosition(c.add(fwd.uniformScale(9)))
      ft.setWorldRotation(rot)
      this.layoutFrame()
      // frustum lines from lens to frame corners
      if (this.cameraFrame.enabled) {
        const lensPos = camPos.sub(fwd.uniformScale(3.5))
        for (let i = 0; i < 4; i++) {
          const cw = this.frameBars[4 + i].getTransform().getWorldPosition()
          const d = cw.sub(lensPos)
          const lt = this.frustum[i].getTransform()
          lt.setWorldPosition(lensPos.add(d.uniformScale(0.5)))
          lt.setWorldRotation(quat.lookAt(d.normalize(), vec3.up()))
          lt.setWorldScale(new vec3(1, 1, d.length))
        }
      }
      if (this.tally.enabled) {
        const k = 0.6 + 0.4 * Math.sin(this.t * 8)
        this.tallyMat.mainPass.baseColor = new vec4(1, 0.36 * k, 0.42 * k, 1)
      }
    }
  }

}
