/**
 * SpecsFXLipCards — the Blush lipstick as photoreal IMAGE CARDS (2.5D impostor) instead of the real-time mesh.
 *
 * Blender renders three turntable layers (devpost/blender/lipstick_hero.py, mode "layers"), packed into one atlas
 * each (Assets/SpecsFX/LipCards): case (+ contact shadow), bullet (risen), cap. Here each layer is a quad under the
 * product's model node that turns to face the viewer about the product's up axis; its UVs pick the atlas cell for the
 * current viewing angle, so camera moves and the hero turn still read as a real turn (lights stay fixed to the
 * viewer, like the Blender render). Draw order bullet → case → cap gives the occlusion (the bullet rises out of the
 * case; the cap hides both). Pure function of clip time via update().
 * Owns: SpecsFX_LipCards objects; toggles the lipstick's own RenderMeshVisuals while active.
 */
import {addVisual, child, unlitMaterial} from "./SpecsFXMeshes"
import {sfxLog} from "./SpecsFXLog"

type LayerId = "case" | "bullet" | "cap"
interface Layer {
  /** frame window in Blender units: width, height, centre height */
  win: [number, number, number]
  n: number
  cols: number
  /** yaw period (deg): the square case and cap repeat every 90° */
  period: number
  order: number
}
// must match LAYERS in devpost/blender/lipstick_hero.py (step 5°)
const LAYERS: Record<LayerId, Layer> = {
  bullet: {win: [0.2, 0.32, 0.79], n: 72, cols: 11, period: 360, order: 0},
  case: {win: [0.4, 0.8, 0.34], n: 18, cols: 6, period: 90, order: 1},
  cap: {win: [0.3, 0.46, 0.7], n: 18, cols: 7, period: 90, order: 2}
}
const STEP = 5
/** Blender units (dm) → lipstick model units (Product_Lipstick/Scenes/Scene). Calibrated against the old mesh. */
const M = 0.115
const RENDER_ORDER = 200

const TEX: Record<LayerId, Texture> = {
  case: requireAsset("../../SpecsFX/LipCards/lip_case.png") as Texture,
  bullet: requireAsset("../../SpecsFX/LipCards/lip_bullet.png") as Texture,
  cap: requireAsset("../../SpecsFX/LipCards/lip_cap.png") as Texture
}

interface Card {
  id: LayerId
  obj: SceneObject
  mb: MeshBuilder
  cell: number
}

function mod(a: number, n: number): number {
  return ((a % n) + n) % n
}

export class SpecsFXLipCards {
  private root: SceneObject | null = null
  private cards: Card[] = []
  private hidden: RenderMeshVisual[] = []
  private cam: SceneObject | null = null

  private findCam(): SceneObject | null {
    if (this.cam) return this.cam
    const walk = (o: SceneObject): SceneObject | null => {
      if (o.name === "Camera Object") return o
      for (let i = 0; i < o.getChildrenCount(); i++) {
        const r = walk(o.getChild(i))
        if (r) return r
      }
      return null
    }
    for (let i = 0; i < global.scene.getRootObjectsCount() && !this.cam; i++) this.cam = walk(global.scene.getRootObject(i))
    return this.cam
  }

  private build(model: SceneObject): void {
    this.root = child(model, "SpecsFX_LipCards")
    for (const id of ["bullet", "case", "cap"] as LayerId[]) {
      const L = LAYERS[id]
      const w = L.win[0] * M, h = L.win[1] * M
      const mb = new MeshBuilder([
        {name: "position", components: 3},
        {name: "normal", components: 3, normalized: true},
        {name: "texture0", components: 2}
      ])
      mb.topology = MeshTopology.Triangles
      mb.indexType = MeshIndexType.UInt16
      mb.appendVerticesInterleaved([-w / 2, -h / 2, 0, 0, 0, 1, 0, 0, w / 2, -h / 2, 0, 0, 0, 1, 1, 0, w / 2, h / 2, 0, 0, 0, 1, 1, 1, -w / 2, h / 2, 0, 0, 0, 1, 0, 1])
      mb.appendIndices([0, 1, 2, 0, 2, 3])
      mb.updateMesh()
      const o = child(this.root, "Card_" + id)
      const mat = unlitMaterial(new vec4(1, 1, 1, 1), {tex: TEX[id], blend: BlendMode.Normal, twoSided: true, depthWrite: false})
      const v = addVisual(o, mb.getMesh(), mat)
      v.setRenderOrder(RENDER_ORDER + L.order)
      this.cards.push({id, obj: o, mb, cell: -1})
    }
    sfxLog("VFX", "lipstick image cards ready")
  }

  private setCell(c: Card, i: number): void {
    if (c.cell === i) return
    c.cell = i
    const L = LAYERS[c.id]
    const rows = Math.ceil(L.n / L.cols)
    const col = i % L.cols, row = Math.floor(i / L.cols)
    const u0 = col / L.cols, u1 = (col + 1) / L.cols
    const v1 = 1 - row / rows, v0 = 1 - (row + 1) / rows
    const w = L.win[0] * M, h = L.win[1] * M
    c.mb.setVertexInterleaved(0, [-w / 2, -h / 2, 0, 0, 0, 1, u0, v0])
    c.mb.setVertexInterleaved(1, [w / 2, -h / 2, 0, 0, 0, 1, u1, v0])
    c.mb.setVertexInterleaved(2, [w / 2, h / 2, 0, 0, 0, 1, u1, v1])
    c.mb.setVertexInterleaved(3, [-w / 2, h / 2, 0, 0, 0, 1, u0, v1])
    c.mb.updateMesh()
  }

  /**
   * `model` = the lipstick's model node (parent of Base/Sleeve/Bullet), `t` = ritual clip time,
   * `rise` 0..1 bullet swivel, `capUp` 0..1 cap pop, `squeeze` cap anticipation (model units).
   */
  update(model: SceneObject, t: number, rise: number, capUp: number, squeeze: number): void {
    if (!this.root) this.build(model)
    if (this.hidden.length === 0) {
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
      walk(model)
    }
    this.root.enabled = true
    const cam = this.findCam()
    const mt = model.getTransform()
    const mRot = mt.getWorldRotation()
    const up = mRot.multiplyVec3(vec3.up())
    const s = mt.getWorldScale().x
    const origin = mt.getWorldPosition()
    const toEye = cam ? cam.getTransform().getWorldPosition().sub(origin) : mRot.multiplyVec3(vec3.forward())
    let toCam = toEye.sub(up.uniformScale(toEye.dot(up)))
    if (toCam.length < 1e-5) toCam = mRot.multiplyVec3(vec3.forward())
    // screen-aligned billboard (parallel to the camera's image plane): a card turned toward the eye still
    // keystones into a taper when the product sits low/high in frame
    // ... rolled with the product's up so dutch angles still tilt it
    const back = cam ? cam.getTransform().getWorldRotation().multiplyVec3(vec3.forward()) : toCam.normalize()
    let upP = up.sub(back.uniformScale(up.dot(back)))
    if (upP.length < 1e-4) upP = vec3.up()
    const face = quat.lookAt(back, upP.normalize())
    const cardUp = face.multiplyVec3(vec3.up())
    const local = mRot.invert().multiplyVec3(toCam)
    const phi = (Math.atan2(local.x, local.z) * 180) / Math.PI
    const yaw = -phi // Blender turns the product; the viewer orbiting by +phi = product turned by -phi
    const right = face.multiplyVec3(vec3.right())
    for (const c of this.cards) {
      const L = LAYERS[c.id]
      let a = yaw
      let lift = 0
      let side = 0
      let roll = 0
      if (c.id === "bullet") {
        a = yaw + 360 * rise // the swivel turns the bullet one full turn
        lift = -0.27 * M * (1 - rise) // fully inside the case when closed
      } else if (c.id === "cap") {
        c.obj.enabled = t < 2.6
        lift = squeeze + 0.07 * capUp
        side = 0.06 * capUp * capUp
        roll = -1.1 * capUp
      }
      this.setCell(c, Math.round(mod(a, L.period) / STEP) % L.n)
      const tr = c.obj.getTransform()
      const p = origin.add(cardUp.uniformScale((L.win[2] * M + lift) * s)).add(right.uniformScale(side * s))
      tr.setWorldPosition(p)
      tr.setWorldRotation(face.multiply(quat.angleAxis(roll, vec3.forward())))
    }
  }

  hide(): void {
    if (this.root) this.root.enabled = false
    for (const v of this.hidden) v.enabled = true
    this.hidden = []
  }
}
