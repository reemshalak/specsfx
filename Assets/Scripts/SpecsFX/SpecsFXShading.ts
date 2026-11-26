/**
 * SpecsFXShading — viewport shading modes for set meshes, like Blender's Z menu:
 *   rendered  = the real materials (default)
 *   solid     = one matte clay material (judge silhouette and form without lights or VFX colour)
 *   wireframe = bright line edges built from each mesh's triangles; the surface is hidden
 *
 * Wire meshes are built once per RenderMesh (MeshTopology.Lines, deduplicated edges, capped for
 * very dense scans) and cached. Restore always puts back the exact materials it replaced.
 *
 * Owns: the swapped materials and wire objects. Must not: decide which roots are shaded.
 */
import {addVisual, child, pbrMaterial, unlitMaterial} from "./SpecsFXMeshes"
import {hexToVec4} from "./SpecsFXData"

export type ShadingMode = "rendered" | "solid" | "wireframe"
export const SHADING_MODES: ShadingMode[] = ["rendered", "solid", "wireframe"]

/** skip authoring aids (selection frames, hit boxes, effect handles) */
function skip(o: SceneObject): boolean {
  const n = o.name
  return n.indexOf("_HandleFrame") > -1 || n.indexOf("_Hit") > -1 || n.indexOf("FX_") === 0 || n === "Wire" || n.indexOf("Handle") === 0
}

const MAX_EDGES = 40000

export class SpecsFXShading {
  private modeName: ShadingMode = "rendered"
  private swapped: {v: RenderMeshVisual; mat: Material}[] = []
  private hidden: RenderMeshVisual[] = []
  private wires: SceneObject[] = []
  private wireCache = new Map<RenderMesh, RenderMesh>()
  private clay: Material | null = null
  private wireMat: Material | null = null

  get mode(): ShadingMode {
    return this.modeName
  }

  /** Number of wire line objects currently shown (tests). */
  get wireCount(): number {
    return this.wires.length
  }

  /** Apply a mode to every mesh under `roots` (enabled ones). */
  setMode(m: ShadingMode, roots: SceneObject[]): void {
    this.restore()
    this.modeName = m
    if (m === "rendered") return
    for (const r of roots) if (r && !isNull(r)) this.walk(r)
  }

  /** Put the real materials back (keeps the mode; call setMode again to re-apply). */
  restore(): void {
    for (const s of this.swapped) if (!isNull(s.v)) s.v.mainMaterial = s.mat
    for (const v of this.hidden) if (!isNull(v)) v.enabled = true
    for (const w of this.wires) if (!isNull(w)) w.destroy()
    this.swapped = []
    this.hidden = []
    this.wires = []
  }

  private walk(o: SceneObject): void {
    if (skip(o) || !o.enabled) return
    const visuals = o.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]
    for (const v of visuals) {
      if (!v.enabled || !v.mesh) continue
      if (this.modeName === "solid") {
        this.swapped.push({v, mat: v.mainMaterial})
        v.mainMaterial = this.clayMat()
      } else {
        const wire = this.wireOf(v.mesh)
        if (!wire) continue
        const w = child(o, "Wire")
        addVisual(w, wire, this.lineMat())
        this.wires.push(w)
        v.enabled = false
        this.hidden.push(v)
      }
    }
    for (let i = 0; i < o.getChildrenCount(); i++) this.walk(o.getChild(i))
  }

  private clayMat(): Material {
    if (!this.clay) this.clay = pbrMaterial(hexToVec4("#dcd6ea"), 0, 0.85)
    return this.clay
  }

  private lineMat(): Material {
    if (!this.wireMat) this.wireMat = unlitMaterial(hexToVec4("#b8f4ff"), {twoSided: true})
    return this.wireMat
  }

  private wireOf(mesh: RenderMesh): RenderMesh | null {
    const cached = this.wireCache.get(mesh)
    if (cached) return cached
    let pos: Float32Array
    let idx: Uint16Array | Uint32Array
    try {
      pos = mesh.getVertexDataForAttribute("position")
      idx = mesh.getIndexBuffer()
    } catch (e) {
      return null
    }
    if (!pos || pos.length < 9 || !idx || idx.length < 3) return null
    const b = new MeshBuilder([
      {name: "position", components: 3},
      {name: "normal", components: 3, normalized: true},
      {name: "texture0", components: 2}
    ])
    b.topology = MeshTopology.Lines
    b.indexType = MeshIndexType.UInt16
    const vcount = pos.length / 3
    if (vcount > 65000) return null
    const verts: number[] = []
    for (let i = 0; i < vcount; i++) verts.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], 0, 1, 0, 0, 0)
    b.appendVerticesInterleaved(verts)
    const seen: {[k: string]: boolean} = {}
    const lines: number[] = []
    const add = (a: number, c: number) => {
      const k = a < c ? a + "_" + c : c + "_" + a
      if (seen[k]) return
      seen[k] = true
      lines.push(a, c)
    }
    for (let t = 0; t + 2 < idx.length && lines.length < MAX_EDGES * 2; t += 3) {
      add(idx[t], idx[t + 1])
      add(idx[t + 1], idx[t + 2])
      add(idx[t + 2], idx[t])
    }
    b.appendIndices(lines)
    b.updateMesh()
    const out = b.getMesh()
    this.wireCache.set(mesh, out)
    return out
  }
}
