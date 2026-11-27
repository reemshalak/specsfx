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
import {addVisual, child, planeMesh, pbrMaterial, unlitMaterial} from "./SpecsFXMeshes"
import {hexToVec3, hexToVec4} from "./SpecsFXData"
import {sfxLog} from "./SpecsFXLog"

/** offsets are in product-relative units: x = right, y = up, z = away from the viewer (behind) */
export interface LookLight {
  color: string
  intensity: number
  at: [number, number, number]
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
  backdrop: {hot: string; mid: string; edge: string}
  floor: {color: string; rough: number; metal: number}
  sweep: number
}

export const LOOKS: LookDef[] = [
  {
    id: "emerald",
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
    floor: {color: "#05200f", rough: 0.6, metal: 0},
    sweep: 10
  },
  {
    id: "noir",
    name: "Noir gold (perfume)",
    key: {color: "#ffd9a0", intensity: 1.7, at: [-45, 60, -20], shadow: 0.95},
    rims: [
      {color: "#ff9a3c", intensity: 1.6, at: [-26, 22, 44]},
      {color: "#ffffff", intensity: 1.0, at: [26, 30, 44]}
    ],
    top: 0.3,
    ambient: {color: "#ffe0c0", intensity: 0.05},
    env: {intensity: 1.1, box: "#fff0d0", room: "#050302"},
    backdrop: {hot: "#5a3c1e", mid: "#24170b", edge: "#000000"},
    floor: {color: "#060504", rough: 0.4, metal: 0.4},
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
    sweep: 6
  },
  {
    id: "sunset",
    name: "Sunset pop",
    key: {color: "#ffd0a8", intensity: 1.8, at: [-55, 35, -15], shadow: 0.85},
    rims: [
      {color: "#ff4fa8", intensity: 1.6, at: [-24, 26, 46]},
      {color: "#4fd8ff", intensity: 1.4, at: [24, 30, 46]}
    ],
    top: 0.35,
    ambient: {color: "#ffc8e0", intensity: 0.12},
    env: {intensity: 0.9, box: "#fff2e6", room: "#2a0f3a"},
    backdrop: {hot: "#ffb38a", mid: "#d0607a", edge: "#2a0f50"},
    floor: {color: "#3a1230", rough: 0.6, metal: 0},
    sweep: 10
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
    const c = mix(base, hot, Math.pow(Math.max(0, 1 - r / 0.25), 2))
    // seamless sweep: the lower part of the wall melts into the floor colour, so there is no hard horizon
    const v = (y + 0.5) / 64
    return mix(c, floor, smooth((HORIZON_FADE_FROM - v) / 0.22))
  })
}

/** equirect "studio HDRI": dark room, a big key softbox, two strip boxes behind, a soft top panel */
function envTex(d: LookDef): Texture {
  const room = rgb(d.env.room), box = rgb(d.env.box)
  const W = 128, H = 64
  const boxes: [number, number, number, number, number][] = [
    // [azimuth deg, elevation deg, half-width deg, half-height deg, strength]
    [-60, 25, 28, 20, 1],
    [150, 15, 8, 35, 0.9],
    [-150, 15, 8, 35, 0.9],
    [0, 80, 60, 10, 0.6]
  ]
  return makeTex(W, H, (x, y) => {
    const az = ((x + 0.5) / W) * 360 - 180
    const el = 90 - ((y + 0.5) / H) * 180
    let c = mix(room, [room[0] * 0.4, room[1] * 0.4, room[2] * 0.4], el < 0 ? Math.min(1, -el / 30) : 0)
    for (const [bAz, bEl, hw, hh, s] of boxes) {
      let da = Math.abs(az - bAz)
      if (da > 180) da = 360 - da
      const fx = smooth((hw - da) / 4), fy = smooth((hh - Math.abs(el - bEl)) / 4)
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

  constructor(private product: SceneObject, private camera: SceneObject | null) {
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
    this.sweep = light("Sweep", LightType.Point)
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
  castFrom(o: SceneObject): void {
    for (const v of o.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) {
      if (o.name !== "Beads" && o.name.indexOf("_Hit") < 0) (v as any).meshShadowMode = MeshShadowMode.Caster
    }
    for (let i = 0; i < o.getChildrenCount(); i++) this.castFrom(o.getChild(i))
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
      try {
        const t = this.texFor("env", d)
        ;(this.env as any).diffuseEnvmapTexture = t
        ;(this.env as any).specularEnvmapTexture = t
      } catch (e) {
        sfxLog("VFX", "env texture not applied: " + e)
      }
    }
    this.backdropMat.mainPass.baseTex = this.texFor("bd", d)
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
  update(id: string | null, t: number): boolean {
    const d = id ? LOOK_BY_ID[id] : null
    const want = d ? d.id : null
    if (want !== this.current) {
      if (!this.current && want) this.swapStudioLights(true)
      if (this.current && !want) this.swapStudioLights(false)
      this.current = want
      this.root.enabled = !!want
      if (d) this.apply(d)
      else sfxLog("VFX", "look off")
    }
    if (d) {
      // a take can switch studio lights back on (lights panel / record UI): keep them off while the look runs
      if ((this.tick = (this.tick + 1) % 15) === 0) this.suppressStudioLights()
      this.place(d, t)
    }
    return !!d
  }

  private place(d: LookDef, t: number): void {
    const eye = this.camera ? this.camera.getTransform().getWorldPosition() : vec3.zero()
    const ptr = this.product.getTransform()
    const k = Math.max(0.2, ptr.getWorldScale().y)
    const base = ptr.getWorldPosition()
    const pc = base.add(new vec3(0, 11 * k, 0))
    const dd = pc.sub(eye)
    const flat = new vec3(dd.x, 0, dd.z)
    const fwd = flat.length > 0.001 ? flat.normalize() : new vec3(0, 0, -1)
    const up = vec3.up()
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
    this.sweep.intensity = t < 2.4 ? d.sweep * Math.sin(u * Math.PI) : 0
    at(this.sweep.getSceneObject(), [-26 + 52 * u, 6, -16], false)
    const bt = this.backdrop.getTransform()
    bt.setWorldPosition(pc.add(fwd.uniformScale(70)))
    bt.setWorldRotation(quat.lookAt(fwd.uniformScale(-1), up))
    const ft = this.floor.getTransform()
    ft.setWorldPosition(base.add(new vec3(0, -0.3 * k, 0)))
    ft.setWorldRotation(quat.angleAxis(-Math.PI / 2, new vec3(1, 0, 0)))
  }
}
