/**
 * SpecsFXLook — product-agnostic "ad looks": the Blender lighting recipe rebuilt with Lens lights.
 * A look is pure data (LOOKS below) and works on any product in the studio:
 *   - key: a directional light with real-time projective shadows (Blender sun / key area light)
 *   - rims: directional lights from behind the product for edge highlights (Blender rim lights)
 *   - top + low ambient: soft fill, deep shadows
 *   - env: a procedural "studio HDRI" (dark room + bright softboxes) as the Envmap light, so glossy and
 *     metallic materials pick up softbox reflections like Blender's world/HDRI
 *   - backdrop: a camera-facing radial gradient (Blender's camera-ray vignette world)
 *   - floor: a PBR shadow-receiver ground under the product (Blender's shadow catcher / table)
 *   - sweep: an optional light that glides across the product at the start (Blender's animated sweep)
 * Lights sit relative to the product and the viewer, so the look holds from any angle.
 * A look is switched on by a "look_<id>" clip on the Lights track; the studio's own lights are
 * switched off while it runs and restored after.
 *
 * Owns: the look rig (lights, backdrop, floor, env textures). Must not: touch UI or timeline state.
 */
import {SpecsFXProductCards} from "./SpecsFXProductCards"
import {SpecsFXGemCam} from "./SpecsFXGemCam"
import {PlateShot, SpecsFXShotPlates} from "./SpecsFXShotPlates"
import {addVisual, child, planeMesh, pbrMaterial, unlitMaterial} from "./SpecsFXMeshes"
import {hexToVec3, hexToVec4} from "./SpecsFXData"
import {sfxLog} from "./SpecsFXLog"

/** offsets are in product-relative units: x = right, y = up, z = away from the viewer (behind) */
export interface LookLight {
  color: string
  intensity: number
  at: [number, number, number]
}

/** a set-dressing prop (Assets/SpecsFX/Sets: drape, window, boulder, branch …), placed in the set frame:
 *  at = [right, up from the floor, away from the viewer] in cm; colour omitted = keep its scanned textures */
export interface SetProp {
  obj: string
  at: [number, number, number]
  rotY?: number
  scale?: number
  color?: string
  rough?: number
  metal?: number
}

const PLATES: Record<string, Texture> = {
  blush: requireAsset("../../SpecsFX/Plates/plate_blush.png") as Texture,
  emerald: requireAsset("../../SpecsFX/Plates/plate_fizz.png") as Texture,
  sunset: requireAsset("../../SpecsFX/Plates/plate_sunset.png") as Texture,
  noir: requireAsset("../../SpecsFX/Plates/plate_perfume.png") as Texture
}


export interface LookDef {
  id: string
  name: string
  key: LookLight & {shadow: number}
  rims: LookLight[]
  top: number
  ambient: {color: string; intensity: number}
  /** envmap intensity + softbox tint / room tint for the procedural studio HDRI */
  env: {intensity: number; box: string; room: string}
  /** gobo = window-light pattern strength across the wall (0 = none) — soft "afternoon window" beauty light */
  backdrop: {hot: string; mid: string; edge: string; gobo?: number}
  floor: {color: string; rough: number; metal: number}
  sweep: number
  /** premade Blender set the product stands in (Assets/SpecsFX/Sets + Bloom): satin cloth, rippled water, or a podium on satin */
  set?: {kind: "satin" | "water" | "podium" | "blocks"; color: string; rough: number; metal: number; base?: string; under?: "satin" | "water"; props?: SetProp[]}
  /** ritual liquid colour (can-open ribbon / droplets) */
  liquid?: string
  /** Blender-rendered backdrop plate (Assets/SpecsFX/Plates) on the backdrop plane; hides the 3D set + floor */
  plate?: string
  /** show the product as Blender-rendered image cards (SpecsFXProductCards) while this look runs */
  cards?: boolean
  /** full-frame Blender shots (product + set together, 1080x1920) shown in clean takes instead of the card */
  shotPlates?: PlateShot[]
  /** product node hidden while the shot plates show */
  shotNode?: string
  /** optional product recolour (glossy tint over the product's own textures), e.g. a pink bottle */
  tint?: string
  /** optional glossy override that keeps the product's own textures (baked/AI meshes come in matte → flat, "plastic" label) */
  gloss?: {rough: number; metal: number}
  /** live jewellery: the ring's Silver / Diamond / Ruby meshes get studio PBR (lit by the look's lights + envmap) */
  jewel?: boolean
  /** baked equirect for the envmap (instead of the procedural studio HDRI) and a backdrop image (instead of the gradient) */
  envTex?: Texture
  backdropTex?: Texture
}

export const LOOKS: LookDef[] = [
  {
    id: "emerald",
    plate: "emerald",
    cards: true,
    name: "Emerald soda",
    key: {color: "#fff0d8", intensity: 2.0, at: [-60, 40, -12], shadow: 0.9},
    rims: [
      {color: "#8cff40", intensity: 1.5, at: [-24, 30, 48]},
      {color: "#d0e6ff", intensity: 1.2, at: [24, 34, 48]}
    ],
    top: 0.45,
    ambient: {color: "#b3e6cc", intensity: 0.08},
    env: {intensity: 0.9, box: "#f4fff0", room: "#04140a"},
    backdrop: {hot: "#2a9a5c", mid: "#167846", edge: "#000a05"},
    floor: {color: "#0c4a2a", rough: 0.6, metal: 0},
    set: {kind: "water", color: "#0c4a2a", rough: 0.14, metal: 0.35, props: [{obj: "boulder", at: [20, -2, 22], rotY: 2, scale: 1.1}]},
    liquid: "#b8ff6a",
    sweep: 10
  },
  {
    id: "noir",
    plate: "noir",
    cards: true,
    name: "Noir gold (perfume)",
    key: {color: "#ffd9a0", intensity: 1.7, at: [-45, 60, -20], shadow: 0.95},
    rims: [
      {color: "#ff9a3c", intensity: 1.6, at: [-26, 22, 44]},
      {color: "#ffffff", intensity: 1.0, at: [26, 30, 44]}
    ],
    top: 0.3,
    ambient: {color: "#ffe0c0", intensity: 0.05},
    env: {intensity: 1.1, box: "#fff0d0", room: "#050302"},
    backdrop: {hot: "#b8803f", mid: "#2a1b0e", edge: "#000000", gobo: 1},
    floor: {color: "#1a1612", rough: 0.4, metal: 0.4},
    set: {
      kind: "blocks", color: "#2b2724", rough: 0.85, metal: 0, base: "#1a1612", under: "water",
      props: [
        {obj: "drape", at: [-22, 0, 28], rotY: 0.6, scale: 0.55, color: "#4a3424", rough: 0.32},
        {obj: "branch", at: [16, 0, 22], rotY: 0.4},
        // hanging silk behind the product (Acqua di Gio anchor): catches the warm rim, frames the bottle from behind
        {obj: "curtain", at: [6, 0, 42], rotY: -0.25, scale: 0.75, color: "#3b2616", rough: 0.3, metal: 0.2},
        {obj: "window", at: [0, 0, 58], scale: 1.3, color: "#100b08", rough: 0.6}
      ]
    },
    sweep: 14
  },
  {
    id: "studio",
    name: "Clean studio (skincare)",
    key: {color: "#ffffff", intensity: 1.6, at: [-40, 70, -30], shadow: 0.75},
    rims: [
      {color: "#e8f4ff", intensity: 0.6, at: [-28, 26, 40]},
      {color: "#fff4ec", intensity: 0.6, at: [28, 26, 40]}
    ],
    top: 1.3,
    ambient: {color: "#ffffff", intensity: 0.5},
    env: {intensity: 1.0, box: "#ffffff", room: "#cfd6de"},
    backdrop: {hot: "#ffffff", mid: "#eef1f4", edge: "#b9c2cc"},
    floor: {color: "#f1f2f4", rough: 0.55, metal: 0},
    set: {kind: "podium", color: "#ffffff", rough: 0.35, metal: 0, base: "#e8ebef"},
    sweep: 6
  },
  {
    id: "sunset",
    plate: "sunset",
    cards: true,
    name: "Sunset pop",
    key: {color: "#ffd0a8", intensity: 1.2, at: [-55, 35, -15], shadow: 0.85},
    rims: [
      {color: "#ff4fa8", intensity: 2.3, at: [-24, 26, 46]},
      {color: "#4fd8ff", intensity: 2.1, at: [24, 30, 46]}
    ],
    top: 0.35,
    ambient: {color: "#ffc8e0", intensity: 0.04},
    env: {intensity: 0.9, box: "#fff2e6", room: "#2a0f3a"},
    backdrop: {hot: "#c0603a", mid: "#5a1838", edge: "#06020c"},
    floor: {color: "#3a1450", rough: 0.6, metal: 0},
    set: {kind: "podium", color: "#ffd6e8", rough: 0.3, metal: 0, base: "#3a1450", props: [{obj: "drape", at: [-22, 0, 28], rotY: 0.8, scale: 0.55, color: "#5a2a80", rough: 0.3}]},
    liquid: "#ff7a9a",
    gloss: {rough: 0.22, metal: 0.35},
    sweep: 10
  },
  {
    id: "frost",
    jewel: true,
    // the Cycles stills' world, baked from product_cards.py (ENVBAKE=1): snowy forest + scanned snow + tent sparkles,
    // and its horizon blurred as the backdrop (the real-time stand-in for the stills' depth of field)
    envTex: requireAsset("../../SpecsFX/Plates/env_snow_v3.jpg") as Texture,
    backdropTex: requireAsset("../../SpecsFX/Plates/bd_snow.jpg") as Texture,
    // live 3D: the real-time ring (RubyRing_v2.glb) in a scanned-snow bed (SnowBed.glb), lit by these lights and
    // filmed by the studio camera (limecam MOVES.frost); no pre-rendered plates
    name: "Ruby frost (jewellery)",
    key: {color: "#e8f0ff", intensity: 1.4, at: [-40, 50, -10], shadow: 0.9},
    rims: [
      {color: "#ff2a3c", intensity: 0.7, at: [-24, 26, 44]},
      {color: "#bcd8ff", intensity: 1.2, at: [24, 30, 44]}
    ],
    top: 0.3,
    ambient: {color: "#9ab4e0", intensity: 0.06},
    env: {intensity: 1.25, box: "#ffffff", room: "#c2cee4"}, // snow-lit night: silver and diamonds need a bright world to reflect
    backdrop: {hot: "#2a3a5a", mid: "#0e1a2e", edge: "#03060c"},
    floor: {color: "#b8c6dc", rough: 0.8, metal: 0},
    sweep: 6
  },
  {
    id: "blush",
    name: "Blush bloom (pink)",
    plate: "blush",
    key: {color: "#fff4f0", intensity: 2.3, at: [-50, 55, -20], shadow: 0.7},
    rims: [
      {color: "#ff7fb8", intensity: 1.5, at: [-24, 28, 46]},
      {color: "#fff4fa", intensity: 1.1, at: [24, 32, 46]}
    ],
    top: 0.6,
    ambient: {color: "#ffe6ef", intensity: 0.22},
    env: {intensity: 1.0, box: "#fff4f8", room: "#c98aa2"},
    backdrop: {hot: "#ffe3ec", mid: "#f3b9cc", edge: "#b9708c", gobo: 0.8},
    floor: {color: "#f9cbd9", rough: 0.5, metal: 0},
    set: {
      kind: "blocks", color: "#f5c9d6", rough: 0.55, metal: 0, base: "#f9cbd9", under: "satin",
      props: [
        {obj: "drape", at: [22, 0, 26], rotY: -0.5, scale: 0.55, color: "#fbd5e1", rough: 0.3},
        {obj: "curtain", at: [-8, 0, 44], rotY: 0.25, scale: 0.75, color: "#f6cdda", rough: 0.32},
        {obj: "window", at: [-6, 0, 60], scale: 1.4, color: "#f7dbe4", rough: 0.6}
      ]
    },
    sweep: 8
  }
]

export const LOOK_BY_ID: {[id: string]: LookDef} = {}
for (const l of LOOKS) LOOK_BY_ID[l.id] = l

const rgb = (hex: string): number[] => {
  const v = hexToVec4(hex)
  return [v.x * 255, v.y * 255, v.z * 255]
}
const mix = (a: number[], b: number[], t: number) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t)
const smooth = (v: number) => {
  const c = Math.max(0, Math.min(1, v))
  return c * c * (3 - 2 * c)
}

function makeTex(W: number, H: number, fn: (x: number, y: number) => number[]): Texture {
  const tex = ProceduralTextureProvider.createWithFormat(W, H, TextureFormat.RGBA8Unorm)
  const px = new Uint8Array(W * H * 4)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const c = fn(x, y)
      const i = (y * W + x) * 4
      for (let k = 0; k < 3; k++) px[i + k] = Math.max(0, Math.min(255, Math.round(c[k])))
      px[i + 3] = 255
    }
  ;(tex.control as ProceduralTextureProvider).setPixels(0, 0, W, H, px)
  return tex
}

/** texture row (0..1) at and below which the backdrop becomes floor-coloured (row 0 = bottom of the wall) */
const HORIZON_FADE_FROM = 0.74

/** camera-facing vignette: bright hot spot slightly above centre, falling to dark edges */
function backdropTex(d: LookDef): Texture {
  const hot = rgb(d.backdrop.hot), mid = rgb(d.backdrop.mid), edge = rgb(d.backdrop.edge)
  // the lit floor renders at roughly 55% of its base colour (measured in the preview), so the wall fades to that tone
  const floor = rgb(d.floor.color).map((x) => x * 0.55)
  return makeTex(64, 64, (x, y) => {
    const dx = (x + 0.5) / 64 - 0.5, dy = (y + 0.5) / 64 - 0.56
    const r = Math.sqrt(dx * dx * 2.2 + dy * dy * 1.4)
    const base = mix(edge, mid, smooth(1 - r / 0.62))
    let c = mix(base, hot, Math.pow(Math.max(0, 1 - r / 0.25), 2))
    const g = d.backdrop.gobo ?? 0
    if (g > 0) {
      // a soft window: diagonal light shaft broken by mullions, falling across the wall
      const u = (x + 0.5) / 64, w = (y + 0.5) / 64
      const sx = u * 0.8 + w * 0.6 - 0.55 // diagonal coordinate
      const shaft = smooth((0.22 - Math.abs(sx)) / 0.08)
      const mull = Math.abs(Math.sin((u * 0.6 - w * 0.8) * 22)) > 0.92 || Math.abs(sx) < 0.012 ? 0.35 : 1
      const lit = shaft * mull
      c = c.map((ch, i) => ch * (1 - g * 0.45) + Math.min(1, hot[i] * 1.15) * g * 0.75 * lit)
    }
    // seamless sweep: the lower part of the wall melts into the floor colour, so there is no hard horizon
    const v = (y + 0.5) / 64
    return mix(c, floor, smooth((HORIZON_FADE_FROM - v) / 0.22))
  })
}

/** equirect "studio HDRI": dark room, a big key softbox, two strip boxes behind, a soft top panel */
function envTex(d: LookDef): Texture {
  const room = rgb(d.env.room), box = rgb(d.env.box)
  const W = 256, H = 128
  // tall, narrow STRIP softboxes → long vertical highlights on cylinders (not round blobs); cgi-product-ad §3
  const boxes: [number, number, number, number, number][] = [
    // [azimuth deg, elevation deg, half-width deg, half-height deg, strength]
    [-65, 15, 7, 42, 1],
    [-40, 15, 3, 42, 0.55],
    [135, 12, 4, 45, 0.95],
    [-135, 12, 4, 45, 0.95],
    [0, 82, 50, 5, 0.5]
  ]
  return makeTex(W, H, (x, y) => {
    const az = ((x + 0.5) / W) * 360 - 180
    const el = 90 - ((y + 0.5) / H) * 180
    let c = mix(room, [room[0] * 0.4, room[1] * 0.4, room[2] * 0.4], el < 0 ? Math.min(1, -el / 30) : 0)
    for (const [bAz, bEl, hw, hh, s] of boxes) {
      let da = Math.abs(az - bAz)
      if (da > 180) da = 360 - da
      const fx = smooth((hw - da) / 1.5), fy = smooth((hh - Math.abs(el - bEl)) / 3)
      c = mix(c, box, fx * fy * s)
    }
    return c
  })
}

export class SpecsFXLook {
  private root: SceneObject
  private key: LightSource
  private rims: LightSource[] = []
  private top: LightSource
  private amb: LightSource
  private env: LightSource | null = null
  private sweep: LightSource
  private backdrop: SceneObject
  private backdropMat: Material
  private floor: SceneObject
  private floorMat: Material
  private others: {l: LightSource; on: boolean}[] = []
  private current: string | null = null
  private texCache: {[k: string]: Texture} = {}

  private cards: SpecsFXProductCards
  private plates: SpecsFXShotPlates
  private gemCam: SpecsFXGemCam
  /** set by the app each frame: true in clean takes / framed stills (full-frame shots only show then) */
  cleanView = false
  constructor(private product: SceneObject, private camera: SceneObject | null) {
    this.cards = new SpecsFXProductCards(product, () => this.camera)
    this.plates = new SpecsFXShotPlates(product, () => this.camera, "Product_Ring")
    this.gemCam = new SpecsFXGemCam(product, () => this.camera)
    this.root = global.scene.createSceneObject("SpecsFX_Look")
    const light = (name: string, type: LightType) => {
      const l = child(this.root, name).createComponent("Component.LightSource") as LightSource
      l.lightType = type
      return l
    }
    this.key = light("Key", LightType.Directional)
    try {
      const k = this.key as any
      k.shadowType = ShadowType.Projective
      k.autoLightSourcePosition = true
      k.autoShadowFrustumSize = true
      k.shadowBlurRadius = 4
      k.shadowColor = new vec4(0, 0, 0, 1)
    } catch (e) {
      sfxLog("VFX", "shadows unavailable: " + e)
    }
    for (let i = 0; i < 2; i++) this.rims.push(light("Rim" + i, LightType.Directional)) // directional: edge light without flooding the floor
    this.top = light("Top", LightType.Directional)
    this.amb = light("Ambient", LightType.Ambient)
    this.sweep = light("Sweep", LightType.Directional) // grazing directional: glides across the product without pooling on the floor
    try {
      this.env = light("Env", LightType.Envmap)
    } catch (e) {
      sfxLog("VFX", "envmap light unavailable: " + e)
    }
    this.backdrop = child(this.root, "Backdrop")
    this.backdropMat = unlitMaterial(new vec4(1, 1, 1, 1), {tex: this.texFor("bd", LOOKS[0]), twoSided: true})
    addVisual(this.backdrop, planeMesh(320, 240), this.backdropMat)
    this.floor = child(this.root, "Floor")
    this.floorMat = pbrMaterial(new vec4(0, 0, 0, 1), 0, 0.3)
    const fv = addVisual(this.floor, planeMesh(260, 260), this.floorMat)
    ;(fv as any).meshShadowMode = MeshShadowMode.Receiver
    this.root.enabled = false
  }

  private texFor(kind: string, d: LookDef): Texture {
    const k = kind + ":" + d.id
    if (!this.texCache[k]) this.texCache[k] = kind === "bd" ? backdropTex(d) : envTex(d)
    return this.texCache[k]
  }

  get activeId(): string | null {
    return this.current
  }

  /** Make every product mesh cast shadows (call after the product set changes). */
  private tinted: {v: RenderMeshVisual; m: Material}[] = []

  /** Recolour the product (null = restore its own materials). Generic: works on any product mesh. */
  /** Jewellery shading for the live ring: keeps the glTF PBR materials (they reflect the studio HDRI once the
   *  envmap is on; the simple studio PBR does not) and tunes them: mirror silver, diamonds as tiny mirrors that flash
   *  as the camera moves, the ruby half-metal so its facets catch the lights. Restored with the tint. */
  private jewelMaterials(): void {
    const tune: {[k: string]: [number, number]} = {Silver: [0.05, 1], Diamond: [0.0, 1], Ruby: [0.03, 0.8], Snow: [0.8, 0]} // [roughness, metallic]
    let n = 0
    const walk = (o: SceneObject) => {
      const t = tune[o.name]
      if (t) {
        for (const v of o.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) {
          if (!v.mainMaterial) continue
          const m = v.mainMaterial.clone()
          const mp = m.mainPass as any
          try {
            if (o.name === "Snow") {
              // the scanned snow reads grey under night light: lift it to fresh powder, a touch cool
              if (mp.baseColorFactor !== undefined) mp.baseColorFactor = new vec4(1, 1, 1, 1)
              if (mp.emissiveFactor !== undefined) mp.emissiveFactor = new vec3(0.32, 0.35, 0.42) // moonlit powder glow
              else sfxLog("VFX", "snow: no emissiveFactor")
            } else if (mp.roughnessFactor !== undefined) {
              mp.roughnessFactor = t[0]
              mp.metallicFactor = t[1]
            }
          } catch (e) {
            sfxLog("VFX", "jewel err " + e)
          }
          this.tinted.push({v, m: v.mainMaterial})
          v.mainMaterial = m
          n++
        }
      }
      for (let i = 0; i < o.getChildrenCount(); i++) walk(o.getChild(i))
    }
    for (let i = 0; i < this.product.getChildrenCount(); i++) walk(this.product.getChild(i))
    sfxLog("VFX", "jewel materials on " + n + " mesh(es)")
  }

  private tintProduct(hex: string | null, gloss?: {rough: number; metal: number}): void {
    this.tinted.forEach((x) => (x.v.mainMaterial = x.m))
    this.tinted = []
    if (!hex && gloss) {
      const walkG = (o: SceneObject) => {
        if (!o.enabled || /^(Handle|Edge|Unbox|SpecsFX_|LVFX|FX_|VFX_)/.test(o.name)) return
        for (const v of o.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) {
          if (!v.mainMaterial || !v.enabled) continue
          // glTF imports (AI / Blender meshes) use roughnessFactor × their MR map: clone and scale it, keeping the label art
          const m = v.mainMaterial.clone()
          const mp = m.mainPass as any
          try {
            if (mp.roughnessFactor !== undefined) {
              mp.roughnessFactor = gloss.rough
              mp.metallicFactor = gloss.metal
            } else {
              mp.roughness = gloss.rough
              mp.metallic = gloss.metal
            }
          } catch (e) {
            sfxLog("VFX", "gloss err " + e)
          }
          this.tinted.push({v, m: v.mainMaterial})
          v.mainMaterial = m
        }
        for (let i = 0; i < o.getChildrenCount(); i++) walkG(o.getChild(i))
      }
      for (let i = 0; i < this.product.getChildrenCount(); i++) walkG(this.product.getChild(i)) // the root itself is SpecsFX_*
      sfxLog("VFX", "gloss " + gloss.rough + "/" + gloss.metal + " on " + this.tinted.length + " product mesh(es)")
      return
    }
    if (!hex) return
    const col = hexToVec4(hex, 1)
    const walk = (o: SceneObject) => {
      if (!o.enabled || /^(Handle|Edge|Unbox|SpecsFX_|LVFX|FX_|VFX_)/.test(o.name)) return // only the product variant that is showing, not its edit handles
      for (const v of o.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) {
        if (!v.mainMaterial || !v.enabled) continue
        // glossy lacquered tint: drops the baked colour map, keeps the surface detail maps
        const m = pbrMaterial(col, 0.25, 0.12)
        for (const k of ["normalTex", "materialParamsTex"]) {
          try {
            const tex = (v.mainMaterial.mainPass as any)[k]
            if (tex) (m.mainPass as any)[k] = tex
          } catch (e) {}
        }
        this.tinted.push({v, m: v.mainMaterial})
        v.mainMaterial = m
      }
      for (let i = 0; i < o.getChildrenCount(); i++) walk(o.getChild(i))
    }
    for (let i = 0; i < this.product.getChildrenCount(); i++) walk(this.product.getChild(i))
    sfxLog("VFX", "tint " + hex + " on " + this.tinted.length + " product mesh(es)")
  }

  castFrom(o: SceneObject): void {
    if (o.name === "SpecsFX_SetRig") return // sets receive shadows (painted in showSet), they never cast
    for (const v of o.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) {
      if (o.name !== "Beads" && o.name.indexOf("_Hit") < 0) (v as any).meshShadowMode = MeshShadowMode.Caster
    }
    for (let i = 0; i < o.getChildrenCount(); i++) this.castFrom(o.getChild(i))
  }

  // ---------------------------------------------------------------- premade sets
  /** the set frame of the running look (product base, size, up, forward) for ritual effects */
  frame: {base: vec3; k: number; up: vec3; fwd: vec3} | null = null

  get activeLook(): LookDef | null {
    return this.current ? LOOK_BY_ID[this.current] : null
  }

  private setRig: SceneObject | null | undefined = undefined
  private setObjs: {[kind: string]: SceneObject} = {}
  private setMats: {[key: string]: Material} = {}

  private findSetRig(): SceneObject | null {
    if (this.setRig !== undefined) return this.setRig
    this.setRig = null
    for (let i = 0; i < this.product.getChildrenCount(); i++) if (this.product.getChild(i).name === "SpecsFX_SetRig") this.setRig = this.product.getChild(i)
    if (this.setRig) for (let i = 0; i < this.setRig.getChildrenCount(); i++) {
      const c = this.setRig.getChild(i)
      this.setObjs[c.name.replace("Set_", "").toLowerCase()] = c
    }
    return this.setRig
  }

  private paint(o: SceneObject, m: Material): void {
    const v = o.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
    if (v) {
      v.mainMaterial = m
      ;(v as any).meshShadowMode = MeshShadowMode.Receiver
    }
    for (let i = 0; i < o.getChildrenCount(); i++) this.paint(o.getChild(i), m)
  }

  private setMat(key: string, hex: string, rough: number, metal: number): Material {
    if (!this.setMats[key]) this.setMats[key] = pbrMaterial(hexToVec4(hex, 1), metal, rough)
    return this.setMats[key]
  }

  /** Show the look's set (or none) and give it the look's materials; the flat floor hides under a set. */
  private showSet(d: LookDef | null): void {
    const rig = this.findSetRig()
    if (!rig) return
    const s = d && !d.plate ? d.set : undefined
    rig.enabled = !!s
    for (const k of Object.keys(this.setObjs)) this.setObjs[k].enabled = false
    this.floor.enabled = !s && !(d && d.plate)
    if (!s || !d) return
    const raised = s.kind === "podium" || s.kind === "blocks"
    const main = raised ? s.under ?? "satin" : s.kind
    const mo = this.setObjs[main]
    if (mo) {
      mo.enabled = true
      this.paint(mo, raised ? this.setMat(d.id + "_base", s.base ?? d.floor.color, s.under === "water" ? 0.12 : 0.28, s.under === "water" ? 0.55 : 0) : this.setMat(d.id + "_set", s.color, s.rough, s.metal))
    }
    if (raised && this.setObjs[s.kind]) {
      this.setObjs[s.kind].enabled = true
      this.paint(this.setObjs[s.kind], this.setMat(d.id + "_pod", s.color, s.rough, s.metal))
    }
    for (const p of s.props ?? []) {
      const o = this.setObjs[p.obj]
      if (!o) continue
      o.enabled = true
      if (p.color) this.paint(o, this.setMat(d.id + "_" + p.obj, p.color, p.rough ?? 0.5, p.metal ?? 0))
    }
  }

  /** Lay the set under the product, riding the camera move's frame (water ripples spread slowly). */
  private placeSet(d: LookDef, t: number, base: vec3, k: number, up: vec3, fwd: vec3): void {
    const s = d.set
    if (!s || !this.setRig) return
    const u = 179 * k // Blender metres → cm at the studio product size
    const yaw = quat.angleAxis(0.5, vec3.up())
    const tilt = quat.rotationFromTo(vec3.up(), up)
    const podH = s.kind === "podium" || s.kind === "blocks" ? 0.06 * u : 0
    const lay = (o: SceneObject | undefined, y: number, scale: number) => {
      if (!o) return
      const tr = o.getTransform()
      tr.setWorldPosition(base.add(up.uniformScale(y)))
      tr.setWorldRotation(tilt.multiply(yaw))
      tr.setWorldScale(new vec3(scale, scale, scale))
    }
    const raised = s.kind === "podium" || s.kind === "blocks"
    const main = raised ? s.under ?? "satin" : s.kind
    lay(this.setObjs[main], -0.6 * k - podH, main === "water" ? u * (1 + 0.015 * t) : u)
    if (raised) lay(this.setObjs[s.kind], 0, u)
    // props: in the set frame (x right, y up from the floor, z away from the viewer)
    const right = fwd.cross(up).normalize()
    const face = quat.lookAt(fwd, up)
    for (const p of s.props ?? []) {
      const o = this.setObjs[p.obj]
      if (!o) continue
      const tr = o.getTransform()
      tr.setWorldPosition(base.add(right.uniformScale(p.at[0] * k)).add(up.uniformScale(p.at[1] * k - podH)).add(fwd.uniformScale(p.at[2] * k)))
      tr.setWorldRotation(face.multiply(quat.angleAxis(p.rotY ?? 0, vec3.up())))
      const sc = u * (p.scale ?? 1)
      tr.setWorldScale(new vec3(sc, sc, sc))
    }
  }

  private apply(d: LookDef): void {
    const c3 = hexToVec3
    this.key.color = c3(d.key.color)
    this.key.intensity = d.key.intensity
    try {
      ;(this.key as any).shadowDensity = d.key.shadow
    } catch (e) {}
    d.rims.forEach((r, i) => {
      this.rims[i].color = c3(r.color)
      this.rims[i].intensity = r.intensity
    })
    this.top.color = c3(d.key.color)
    this.top.intensity = d.top
    this.amb.color = c3(d.ambient.color)
    this.amb.intensity = d.ambient.intensity
    this.sweep.color = c3(d.key.color)
    if (this.env) {
      this.env.intensity = d.env.intensity
      // LightSource.useEnvmap defaults to false: without it nothing reflects the studio HDRI (metals render black).
      // Only jewellery looks turn it on, so the other looks keep the lighting they were tuned with.
      ;(this.env as any).useEnvmap = !!d.jewel
      try {
        const t = d.envTex ?? this.texFor("env", d)
        ;(this.env as any).diffuseEnvmapTexture = t
        ;(this.env as any).specularEnvmapTexture = t
      } catch (e) {
        sfxLog("VFX", "env texture not applied: " + e)
      }
    }
    this.backdropMat.mainPass.baseTex = d.plate && PLATES[d.plate] ? PLATES[d.plate] : d.backdropTex ?? this.texFor("bd", d)
    const fc = hexToVec4(d.floor.color)
    this.floorMat.mainPass.baseColor = fc
    this.floorMat.mainPass.roughness = d.floor.rough
    this.floorMat.mainPass.metallic = d.floor.metal
    this.castFrom(this.product)
    sfxLog("VFX", "look on: " + d.name)
  }

  private tick = 0

  private suppressStudioLights(): void {
    const walk = (o: SceneObject) => {
      if (o === this.root) return
      for (const l of o.getComponents("Component.LightSource") as LightSource[]) {
        if (l.enabled) {
          if (!this.others.some((x) => x.l === l)) this.others.push({l, on: true})
          l.enabled = false
        }
      }
      for (let i = 0; i < o.getChildrenCount(); i++) walk(o.getChild(i))
    }
    for (let i = 0; i < global.scene.getRootObjectsCount(); i++) walk(global.scene.getRootObject(i))
  }

  private swapStudioLights(on: boolean): void {
    if (on) {
      this.others = []
      const walk = (o: SceneObject) => {
        if (o === this.root) return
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
  }

  /** Per frame: `id` = active look (null = off), `t` = clip-local time. Returns true while a look runs. */
  update(id: string | null, t: number, frame: {fwd: vec3; up: vec3} | null = null): boolean {
    const d = id ? LOOK_BY_ID[id] : null
    const want = d ? d.id : null
    if (want !== this.current) {
      if (!this.current && want) this.swapStudioLights(true)
      if (this.current && !want) this.swapStudioLights(false)
      this.current = want
      this.root.enabled = !!want
      this.showSet(d)
      this.tintProduct(d && d.tint ? d.tint : null, d ? d.gloss : undefined)
      if (d && d.jewel) this.jewelMaterials()
      if (d) this.apply(d)
      else sfxLog("VFX", "look off")
    }
    if (d) {
      // a take can switch studio lights back on (lights panel / record UI): keep them off while the look runs
      if ((this.tick = (this.tick + 1) % 15) === 0) this.suppressStudioLights()
      this.place(d, t, frame)
    }
    this.cards.update(!!d && !!d.cards)
    this.plates.update(d && d.shotPlates ? d.shotPlates : null, t)
    this.gemCam.update(!!d && !!d.jewel)
    return !!d
  }

  private place(d: LookDef, t: number, frame: {fwd: vec3; up: vec3} | null): void {
    const eye = this.camera ? this.camera.getTransform().getWorldPosition() : vec3.zero()
    const ptr = this.product.getTransform()
    const k = Math.max(0.2, ptr.getWorldScale().y)
    const base = ptr.getWorldPosition()
    const pc = base.add((frame ? frame.up : vec3.up()).uniformScale(11 * k))
    const dd = pc.sub(eye)
    const flat = new vec3(dd.x, 0, dd.z)
    const view = flat.length > 0.001 ? flat.normalize() : new vec3(0, 0, -1)
    // during an ad camera move the lights + floor belong to the set (so an orbit makes highlights travel
    // and a dutch angle tilts the horizon); the backdrop always stays behind the product from the viewer
    const up = frame ? frame.up : vec3.up()
    const fwd = frame ? frame.fwd : view
    const right = fwd.cross(up).normalize()
    const at = (o: SceneObject, off: [number, number, number], aim: boolean) => {
      const pos = pc.add(right.uniformScale(off[0] * k)).add(up.uniformScale(off[1] * k)).add(fwd.uniformScale(off[2] * k))
      const tr = o.getTransform()
      tr.setWorldPosition(pos)
      if (aim) tr.setWorldRotation(quat.lookAt(pc.sub(pos).normalize(), up))
    }
    at(this.key.getSceneObject(), d.key.at, true)
    at(this.top.getSceneObject(), [0, 60, 5], true)
    d.rims.forEach((r, i) => at(this.rims[i].getSceneObject(), r.at, true))
    const u = Math.max(0, Math.min(1, t / 2.4))
    this.sweep.intensity = t < 2.4 ? (d.sweep / 7) * Math.sin(u * Math.PI) : 0
    at(this.sweep.getSceneObject(), [-30 + 60 * u, 3, -18], true) // near-horizontal, so the floor barely catches it
    const bt = this.backdrop.getTransform()
    const bf = dd.length > 0.001 ? dd.normalize() : view
    bt.setWorldPosition(pc.add(bf.uniformScale(70)))
    bt.setWorldRotation(quat.lookAt(bf.uniformScale(-1), up))
    const bs = d.plate ? 1.9 : 1 // plates must also fill low / high camera angles
    bt.setLocalScale(new vec3(bs, bs, bs))
    this.frame = {base, k, up, fwd}
    this.placeSet(d, t, base, k, up, fwd)
    const ft = this.floor.getTransform()
    ft.setWorldPosition(base.add(up.uniformScale(-0.3 * k)))
    ft.setWorldRotation(quat.rotationFromTo(vec3.up(), up).multiply(quat.angleAxis(-Math.PI / 2, new vec3(1, 0, 0))))
  }
}
