/**
 * SpecsFXProductCards — photoreal Blender-rendered IMAGE CARDS for the ad products (Emerald can, Sunset can, Noir
 * perfume), same 2.5D technique as SpecsFXLipCards (Blush lipstick).
 *
 * devpost/blender/product_cards.py renders each product as a 36-frame turntable (10° steps, 240x400 per frame, packed
 * 8x5 into Assets/SpecsFX/Cards/card_<id>.png, contact shadow painted in). Here the product's real-time meshes are
 * hidden while a look with `cards` runs, and a quad under the product node shows the cell for the current viewing
 * angle; a second quad cross-fades to the next cell so slow hero turns stay smooth. The quad lies in the camera's
 * image plane (no keystone), rolled with the product's up axis (dutch angles still tilt the product).
 * Owns: SpecsFX_Cards objects; toggles the product's own RenderMeshVisuals while active.
 */
import {addVisual, child, unlitMaterial} from "./SpecsFXMeshes"
import {sfxLog} from "./SpecsFXLog"

export type CardProduct = "fizz" | "can" | "perfume" | "ring"

interface CardDef {
  node: string
  tex: Texture
  /** Blender units (dm) → product-node units */
  m: number
  /** atlas layout + frame window, when it differs from the default 36 x 240x400 (8x5) layout */
  n?: number
  cols?: number
  rows?: number
  step?: number
  win?: [number, number, number]
  /** cross-fade neighbouring frames (off for products whose frames differ a lot, e.g. the tilted ring) */
  blend?: boolean
}
// atlas layout + frame window: must match product_cards.py / product_cards_pack.sh
const N = 36, COLS = 8, ROWS = 5, STEP = 10
const WIN: [number, number, number] = [0.78, 1.3, 0.59]
const RENDER_ORDER = 200

const DEFS: Record<CardProduct, CardDef> = {
  fizz: {node: "Product_Fizz", tex: requireAsset("../../SpecsFX/Cards/card_fizz.png") as Texture, m: 0.1},
  can: {node: "Product_Can", tex: requireAsset("../../SpecsFX/Cards/card_sunset.png") as Texture, m: 0.22 / 1.22},
  perfume: {node: "Product_Perfume", tex: requireAsset("../../SpecsFX/Cards/card_perfume.png") as Texture, m: 0.22 / 1.14},
  ring: {node: "Product_Ring", tex: requireAsset("../../SpecsFX/Cards/card_ring.png") as Texture, m: 0.22 / 0.95, n: 24, cols: 6, rows: 4, step: 15, win: [0.8, 1.1, 0.49], blend: false}
}

interface Quad {
  obj: SceneObject
  mb: MeshBuilder
  mat: Material
  cell: number
}

function mod(a: number, n: number): number {
  return ((a % n) + n) % n
}

export class SpecsFXProductCards {
  private root: SceneObject | null = null
  private quads: Quad[] = []
  private active: CardProduct | null = null
  private node: SceneObject | null = null
  private hidden: RenderMeshVisual[] = []

  constructor(private productRoot: SceneObject, private camera: () => SceneObject | null) {}

  private find(name: string): SceneObject | null {
    let r: SceneObject | null = null
    const w = (o: SceneObject) => {
      if (o.name === name) r = o
      for (let i = 0; i < o.getChildrenCount() && !r; i++) w(o.getChild(i))
    }
    w(this.productRoot)
    return r
  }

  private build(): void {
    this.root = global.scene.createSceneObject("SpecsFX_Cards")
    for (let k = 0; k < 2; k++) {
      const mb = new MeshBuilder([
        {name: "position", components: 3},
        {name: "normal", components: 3, normalized: true},
        {name: "texture0", components: 2}
      ])
      mb.topology = MeshTopology.Triangles
      mb.indexType = MeshIndexType.UInt16
      mb.appendVerticesInterleaved(new Array(32).fill(0))
      mb.appendIndices([0, 1, 2, 0, 2, 3])
      mb.updateMesh()
      const o = child(this.root, "Card" + k)
      const mat = unlitMaterial(new vec4(1, 1, 1, 1), {tex: DEFS.fizz.tex, blend: BlendMode.Normal, twoSided: true, depthWrite: false})
      addVisual(o, mb.getMesh(), mat).setRenderOrder(RENDER_ORDER + k)
      this.quads.push({obj: o, mb, mat, cell: -1})
    }
  }

  private setCell(q: Quad, i: number, w: number, h: number, cols: number, rows: number): void {
    if (q.cell === i) return
    q.cell = i
    const col = i % cols, row = Math.floor(i / cols)
    const u0 = col / cols, u1 = (col + 1) / cols
    const v1 = 1 - row / rows, v0 = 1 - (row + 1) / rows
    q.mb.setVertexInterleaved(0, [-w / 2, -h / 2, 0, 0, 0, 1, u0, v0])
    q.mb.setVertexInterleaved(1, [w / 2, -h / 2, 0, 0, 0, 1, u1, v0])
    q.mb.setVertexInterleaved(2, [w / 2, h / 2, 0, 0, 0, 1, u1, v1])
    q.mb.setVertexInterleaved(3, [-w / 2, h / 2, 0, 0, 0, 1, u0, v1])
    q.mb.updateMesh()
  }

  private restore(): void {
    for (const v of this.hidden) v.enabled = true
    this.hidden = []
  }

  private nodes: Partial<Record<CardProduct, SceneObject | null>> = {}

  /** Per frame: `on` = the running look wants cards; they replace whichever card product is on screen. */
  update(on: boolean): void {
    let id: CardProduct | null = null
    if (on) {
      for (const k of Object.keys(DEFS) as CardProduct[]) {
        if (this.nodes[k] === undefined) this.nodes[k] = this.find(DEFS[k].node)
        const n = this.nodes[k]
        if (n && n.isEnabledInHierarchy) id = k
      }
    }
    if (id !== this.active) {
      this.restore()
      this.active = id
      this.node = id ? this.nodes[id] ?? null : null
      if (id && !this.node) sfxLog("VFX", "cards: product node missing " + DEFS[id].node)
      if (this.node) {
        if (!this.root) this.build()
        this.root!.setParent(this.node)
        for (const q of this.quads) {
          q.mat.mainPass.baseTex = DEFS[id!].tex
          q.cell = -1
        }
        const walk = (o: SceneObject) => {
          if (o === this.root) return
          for (const v of o.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) {
            if (v.enabled) {
              v.enabled = false
              this.hidden.push(v)
            }
          }
          for (let i = 0; i < o.getChildrenCount(); i++) walk(o.getChild(i))
        }
        walk(this.node)
        sfxLog("VFX", "cards on: " + id)
      }
      if (this.root) this.root.enabled = !!this.node
    }
    if (!this.node || !id || !this.root) return
    const d = DEFS[id]
    const nt = this.node.getTransform()
    const nRot = nt.getWorldRotation()
    const up = nRot.multiplyVec3(vec3.up())
    const s = nt.getWorldScale().x
    const origin = nt.getWorldPosition()
    const cam = this.camera()
    const back = cam ? cam.getTransform().getWorldRotation().multiplyVec3(vec3.forward()) : nRot.multiplyVec3(vec3.forward())
    // image-plane card, rolled with the product's up (projected into the image plane)
    let upP = up.sub(back.uniformScale(up.dot(back)))
    if (upP.length < 1e-4) upP = vec3.up()
    const face = quat.lookAt(back, upP.normalize())
    // viewing angle around the product's up axis → turntable frame
    const toEye = cam ? cam.getTransform().getWorldPosition().sub(origin) : back
    const local = nRot.invert().multiplyVec3(toEye)
    const yaw = mod(-(Math.atan2(local.x, local.z) * 180) / Math.PI, 360)
    const n = d.n ?? N, cols = d.cols ?? COLS, rows = d.rows ?? ROWS, step = d.step ?? STEP, win = d.win ?? WIN
    const f = yaw / step
    const i0 = (d.blend === false ? Math.round(f) : Math.floor(f)) % n, i1 = (i0 + 1) % n, frac = f - Math.floor(f)
    const w = win[0] * d.m, h = win[1] * d.m
    this.setCell(this.quads[0], i0, w, h, cols, rows)
    this.setCell(this.quads[1], i1, w, h, cols, rows)
    // blend only in a short window around the switch: a long cross-fade ghosts the label lettering
    const x = d.blend === false ? 0 : Math.max(0, Math.min(1, (frac - 0.38) / 0.24))
    this.quads[1].mat.mainPass.baseColor = new vec4(1, 1, 1, x * x * (3 - 2 * x))
    const cardUp = face.multiplyVec3(vec3.up())
    const p = origin.add(cardUp.uniformScale(win[2] * d.m * s))
    for (let k = 0; k < 2; k++) {
      const tr = this.quads[k].obj.getTransform()
      tr.setWorldPosition(p.add(back.uniformScale(0.01 * k)))
      tr.setWorldRotation(face)
    }
  }
}
