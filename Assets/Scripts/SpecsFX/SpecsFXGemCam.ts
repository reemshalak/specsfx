/**
 * SpecsFXGemCam — baked gem shading for the live jewellery ring (Ruby Frost).
 *
 * A real-time Lens cannot refract light through a cut stone, so the live ruby rendered as flat red paint. Here the
 * stone shows the REAL glass ruby instead: devpost/blender/product_cards.py (mode "gem") renders it in Cycles —
 * refraction, absorption, the jewellery tent's facet flashes, the snowy-forest HDRI — from 6 elevations x 4 azimuths
 * (a round brilliant repeats every 45 deg) into Assets/SpecsFX/Cards/gem_ruby_v3.png, graded by devpost/blender/gem_grade.sh (192 px cells, rows = elevation).
 * Every frame the view direction is measured against the live stone's table normal; the matching cells are shown on
 * a quad in the camera's image plane, rolled so the table normal points "up" as in the bake, and the two nearest
 * elevations cross-fade. As the studio camera orbits, the facets light up and go dark like a real stone.
 * The 18 halo diamonds get view-dependent twinkles (each flashes at its own angles).
 * Owns: SpecsFX_GemCam objects; hides the "Ruby" mesh of the ring while active.
 */
import {addVisual, child, planeMesh, unlitMaterial} from "./SpecsFXMeshes"
import {sfxLog} from "./SpecsFXLog"

const TEX_GEM = requireAsset("../../SpecsFX/Cards/gem_ruby_v3.png") as Texture
const TEX_STAR = requireAsset("../../SpecsFX/VFX/sprite_star.png") as Texture
const TEX_SOFT = requireAsset("../../SpecsFX/VFX/sprite_soft.png") as Texture
/** soft contact shadow where the band enters the snow: snow-bed mound top + footprint, in Product_Ring units */
const SNOW_TOP = 0.031, SHADOW_W = 0.16, SHADOW_D = 0.09
// must match product_cards.py gem mode (GEM_EL / GEM_AZ) and the atlas packing (4 columns x 6 rows)
const ELS = [10, 26, 42, 58, 74, 90]
const N_AZ = 4, AZ_STEP = 11.25, COLS = 4, ROWS = 6
/** bake ortho_scale = 2.15 x stone radius */
const CELL = 2.15
const HALO_N = 18, HALO_R = 1.32, HALO_Y = -0.086 // halo stones: radius and height in stone radii (product_cards.py)
const ORDER = 205, ORDER_TWINKLE = 226

interface Quad {
  obj: SceneObject
  mb: MeshBuilder
  mat: Material
  cell: number
}

const deg = (r: number) => (r * 180) / Math.PI
const mod = (a: number, n: number) => ((a % n) + n) % n

export class SpecsFXGemCam {
  private root: SceneObject | null = null
  private quads: Quad[] = []
  private twinkles: {obj: SceneObject; mat: Material}[] = []
  private shadow: SceneObject | null = null
  private gem: SceneObject | null = null
  private gemVis: RenderMeshVisual | null = null
  private on = false

  constructor(private productRoot: SceneObject, private camera: () => SceneObject | null) {}

  private find(o: SceneObject, name: string): SceneObject | null {
    if (o.name === name) return o
    for (let i = 0; i < o.getChildrenCount(); i++) {
      const r = this.find(o.getChild(i), name)
      if (r) return r
    }
    return null
  }

  private build(): void {
    this.root = global.scene.createSceneObject("SpecsFX_GemCam")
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
      const o = child(this.root, "Gem" + k)
      const mat = unlitMaterial(new vec4(1, 1, 1, 1), {tex: TEX_GEM, blend: BlendMode.Normal, twoSided: true, depthWrite: false})
      addVisual(o, mb.getMesh(), mat).setRenderOrder(ORDER + k)
      this.quads.push({obj: o, mb, mat, cell: -1})
    }
    this.shadow = child(this.root, "ContactShadow")
    const sm = unlitMaterial(new vec4(0.02, 0.03, 0.08, 0.42), {tex: TEX_SOFT, blend: BlendMode.Normal, twoSided: true, depthWrite: false})
    addVisual(this.shadow, planeMesh(1, 1), sm).setRenderOrder(ORDER - 20)
    for (let i = 0; i < HALO_N; i++) {
      const o = child(this.root, "Twinkle" + i)
      const mat = unlitMaterial(new vec4(1, 1, 1, 0), {tex: TEX_STAR, blend: BlendMode.Normal, twoSided: true, depthWrite: false})
      addVisual(o, planeMesh(1, 1), mat).setRenderOrder(ORDER_TWINKLE)
      this.twinkles.push({obj: o, mat})
    }
  }

  private setCell(q: Quad, i: number, s: number): void {
    if (q.cell === i) return
    q.cell = i
    const col = i % COLS, row = Math.floor(i / COLS)
    const u0 = col / COLS, u1 = (col + 1) / COLS
    const v1 = 1 - row / ROWS, v0 = 1 - (row + 1) / ROWS
    const h = s / 2
    q.mb.setVertexInterleaved(0, [-h, -h, 0, 0, 0, 1, u0, v0])
    q.mb.setVertexInterleaved(1, [h, -h, 0, 0, 0, 1, u1, v0])
    q.mb.setVertexInterleaved(2, [h, h, 0, 0, 0, 1, u1, v1])
    q.mb.setVertexInterleaved(3, [-h, h, 0, 0, 0, 1, u0, v1])
    q.mb.updateMesh()
  }

  private off(): void {
    if (this.root) this.root.enabled = false
    if (this.gemVis) this.gemVis.enabled = true
    this.on = false
  }

  /** Per frame: `active` = the running look is jewellery (LookDef.jewel). */
  update(active: boolean): void {
    if (!active) {
      if (this.on) this.off()
      return
    }
    if (!this.gem) {
      this.gem = this.find(this.productRoot, "Ruby")
      this.gemVis = this.gem ? (this.gem.getComponent("Component.RenderMeshVisual") as RenderMeshVisual) : null
      if (!this.gemVis) return
      sfxLog("VFX", "gem cam on the live ruby")
    }
    const cam = this.camera()
    if (!cam || !this.gemVis || !this.gem.isEnabledInHierarchy) {
      if (this.on) this.off()
      return
    }
    if (!this.root) this.build()
    this.root!.enabled = true
    this.gemVis.enabled = false
    this.on = true

    // the live stone: centre, table normal (glTF +Y = Blender +Z), azimuth reference (+X), radius
    const gt = this.gem.getTransform()
    const m = this.gemVis.mesh
    const lc = m.aabbMin.add(m.aabbMax).uniformScale(0.5)
    const c = gt.getWorldTransform().multiplyPoint(lc)
    const rot = gt.getWorldRotation()
    const n = rot.multiplyVec3(vec3.up()).normalize()
    const ax = rot.multiplyVec3(vec3.right()).normalize()
    const ws = gt.getWorldScale().x
    const r = 0.5 * Math.max(m.aabbMax.x - m.aabbMin.x, m.aabbMax.z - m.aabbMin.z) * ws

    const ct = cam.getTransform()
    const eye = ct.getWorldPosition()
    const back = ct.getWorldRotation().multiplyVec3(vec3.forward())
    const v = eye.sub(c).normalize()
    // elevation from the table normal, azimuth around it (8-fold symmetric cut: mod 45)
    const el = Math.min(90, deg(Math.acos(Math.max(-1, Math.min(1, v.dot(n))))))
    const vp = v.sub(n.uniformScale(v.dot(n)))
    const ay = n.cross(ax)
    const az = mod(deg(Math.atan2(vp.dot(ay), vp.dot(ax))), 45)
    const j = Math.round(az / AZ_STEP) % N_AZ
    let i0 = 0
    while (i0 < ELS.length - 2 && el > ELS[i0 + 1]) i0++
    const f = Math.max(0, Math.min(1, (el - ELS[i0]) / (ELS[i0 + 1] - ELS[i0])))

    // image plane, rolled so the projected table normal is up (as in the bake); top-down falls back to +X
    let up = n.sub(back.uniformScale(n.dot(back)))
    if (up.length < 0.15) up = ax.sub(back.uniformScale(ax.dot(back)))
    const face = quat.lookAt(back, up.normalize())
    const s = CELL * r
    for (let k = 0; k < 2; k++) {
      const q = this.quads[k]
      this.setCell(q, (i0 + k) * COLS + j, s)
      const tr = q.obj.getTransform()
      tr.setWorldPosition(c.add(back.uniformScale(0.01 * k * r))) // in the stone's plane: the prongs in front still cover it
      tr.setWorldRotation(face)
      tr.setWorldScale(vec3.one())
    }
    const sm = f * f * (3 - 2 * f)
    this.quads[0].mat.mainPass.baseColor = new vec4(1, 1, 1, 1)
    this.quads[1].mat.mainPass.baseColor = new vec4(1, 1, 1, sm)

    // contact shadow: a soft dark ellipse on the snow under the ring (the stills' snow is shadowed where the band sinks)
    let ringNode: SceneObject | null = this.gem
    while (ringNode && ringNode.name !== "Product_Ring") ringNode = ringNode.getParent()
    if (ringNode && this.shadow) {
      const rt = ringNode.getTransform()
      const rr = rt.getWorldRotation()
      const ks = rt.getWorldScale().y
      const st = this.shadow.getTransform()
      st.setWorldPosition(rt.getWorldPosition().add(rr.multiplyVec3(vec3.up()).uniformScale(SNOW_TOP * ks)))
      st.setWorldRotation(rr.multiply(quat.angleAxis(-Math.PI / 2, vec3.right())))
      st.setWorldScale(new vec3(SHADOW_W * ks, SHADOW_D * ks, 1))
    }
    // halo diamonds: each twinkles at its own viewing angles (a hard flash, like a facet catching the light)
    for (let i = 0; i < HALO_N; i++) {
      const a = (i * 2 * Math.PI) / HALO_N
      const p = c.add(ax.uniformScale(Math.cos(a) * HALO_R * r)).add(ay.uniformScale(Math.sin(a) * HALO_R * r)).add(n.uniformScale(HALO_Y * r))
      const phase = Math.sin(i * 12.9898) * 43758.5453
      const w = Math.sin(deg(Math.atan2(vp.dot(ay), vp.dot(ax))) * 0.21 + el * 0.13 + (phase - Math.floor(phase)) * 6.283)
      const g = Math.pow(Math.max(0, w), 7) // bright white sparkle, as in the stills
      const t = this.twinkles[i]
      t.obj.enabled = g > 0.02
      if (!t.obj.enabled) continue
      const tr = t.obj.getTransform()
      tr.setWorldPosition(p.add(v.uniformScale(0.15 * r)))
      tr.setWorldRotation(ct.getWorldRotation().multiply(quat.angleAxis(i * 0.7, vec3.forward())))
      const sz = 0.8 * r * (0.45 + 0.55 * g)
      tr.setWorldScale(new vec3(sz, sz, sz))
      t.mat.mainPass.baseColor = new vec4(1, 1, 1, g)
    }
  }
}
