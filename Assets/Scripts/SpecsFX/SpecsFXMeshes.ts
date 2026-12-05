/**
 * SpecsFXMeshes — procedural primitive meshes (box, lathe/cylinder/sphere/torus,
 * plane, curved backdrop sweep) and material helpers for the studio set.
 *
 * Owns: geometry generation (CCW winding from outside, per-face normals) and
 * cloning of the two base materials (PBR lit, Unlit). Cached per shape key.
 * Must not: hold scene state. Callers own the RenderMeshVisuals they create.
 */

const PBR_BASE = requireAsset("../../SpecsFX/Materials/SFX_SimplePBR.mat") as Material
const UNLIT_BASE = requireAsset("../../SpecsFX/Materials/SFX_Unlit.mat") as Material
const UNLIT_TEX_BASE = requireAsset("../../SpecsFX/Materials/SFX_UnlitTex.mat") as Material

const meshCache: {[key: string]: RenderMesh} = {}

function newBuilder(): MeshBuilder {
  const b = new MeshBuilder([
    {name: "position", components: 3},
    {name: "normal", components: 3, normalized: true},
    {name: "texture0", components: 2}
  ])
  b.topology = MeshTopology.Triangles
  b.indexType = MeshIndexType.UInt16
  return b
}

function finish(b: MeshBuilder, indices: number[]): RenderMesh {
  b.appendIndices(indices)
  b.updateMesh()
  return b.getMesh()
}

/** Axis-aligned box centred at origin, size w×h×d cm. */
export function boxMesh(w: number, h: number, d: number): RenderMesh {
  const key = "box" + w + "_" + h + "_" + d
  if (meshCache[key]) return meshCache[key]
  const b = newBuilder()
  const idx: number[] = []
  let vi = 0
  const x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2, z0 = -d / 2, z1 = d / 2
  const face = (p0: number[], p1: number[], p2: number[], p3: number[], n: number[]) => {
    b.appendVerticesInterleaved([...p0, ...n, 0, 0, ...p1, ...n, 1, 0, ...p2, ...n, 1, 1, ...p3, ...n, 0, 1])
    idx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3)
    vi += 4
  }
  face([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0])
  face([x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], [-1, 0, 0])
  face([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0])
  face([x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [0, -1, 0])
  face([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1])
  face([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1])
  meshCache[key] = finish(b, idx)
  return meshCache[key]
}

/** Revolve a [radius, y] profile (bottom→top) around Y. Caps added for non-zero endpoints unless closed. */
export function latheMesh(key: string, profile: number[][], segments: number, caps: boolean = true): RenderMesh {
  if (meshCache[key]) return meshCache[key]
  const b = newBuilder()
  const idx: number[] = []
  const P = profile.length
  let vi = 0
  const n2: number[][] = []
  for (let j = 0; j < P; j++) {
    const prev = profile[Math.max(0, j - 1)]
    const next = profile[Math.min(P - 1, j + 1)]
    const dx = next[0] - prev[0], dy = next[1] - prev[1]
    const len = Math.sqrt(dy * dy + dx * dx) || 1
    n2.push([dy / len, -dx / len])
  }
  for (let i = 0; i <= segments; i++) {
    const th = (i / segments) * Math.PI * 2
    const c = Math.cos(th), s = Math.sin(th)
    for (let j = 0; j < P; j++) {
      const r = profile[j][0], y = profile[j][1]
      b.appendVerticesInterleaved([r * c, y, r * s, n2[j][0] * c, n2[j][1], n2[j][0] * s, i / segments, j / (P - 1)])
      vi++
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < P - 1; j++) {
      const bl = i * P + j, br = i * P + j + 1, tl = (i + 1) * P + j, tr = (i + 1) * P + j + 1
      idx.push(bl, br, tr, bl, tr, tl)
    }
  }
  if (caps && profile[0][0] > 1e-6) {
    const y = profile[0][1], r = profile[0][0]
    const center = vi
    b.appendVerticesInterleaved([0, y, 0, 0, -1, 0, 0.5, 0.5]); vi++
    const ring = vi
    for (let i = 0; i <= segments; i++) {
      const th = (i / segments) * Math.PI * 2
      b.appendVerticesInterleaved([r * Math.cos(th), y, r * Math.sin(th), 0, -1, 0, 0.5 + 0.5 * Math.cos(th), 0.5 + 0.5 * Math.sin(th)]); vi++
    }
    for (let i = 0; i < segments; i++) idx.push(center, ring + i, ring + i + 1)
  }
  if (caps && profile[P - 1][0] > 1e-6) {
    const y = profile[P - 1][1], r = profile[P - 1][0]
    const center = vi
    b.appendVerticesInterleaved([0, y, 0, 0, 1, 0, 0.5, 0.5]); vi++
    const ring = vi
    for (let i = 0; i <= segments; i++) {
      const th = (i / segments) * Math.PI * 2
      b.appendVerticesInterleaved([r * Math.cos(th), y, r * Math.sin(th), 0, 1, 0, 0.5 + 0.5 * Math.cos(th), 0.5 + 0.5 * Math.sin(th)]); vi++
    }
    for (let i = 0; i < segments; i++) idx.push(center, ring + i + 1, ring + i)
  }
  meshCache[key] = finish(b, idx)
  return meshCache[key]
}

export function cylinderMesh(radius: number, height: number, segments: number = 40): RenderMesh {
  return latheMesh("cyl" + radius + "_" + height, [[radius, -height / 2], [radius, height / 2]], segments)
}

export function sphereMesh(radius: number, rings: number = 14, segments: number = 20): RenderMesh {
  const prof: number[][] = []
  for (let j = 0; j <= rings; j++) {
    const a = -Math.PI / 2 + (j / rings) * Math.PI
    prof.push([Math.cos(a) * radius, Math.sin(a) * radius])
  }
  prof[0][0] = 0
  prof[rings][0] = 0
  return latheMesh("sph" + radius, prof, segments, false)
}

/** Torus lying flat (axis = Y). */
export function torusMesh(majorR: number, minorR: number, tubeSegs: number = 12, segments: number = 48): RenderMesh {
  const prof: number[][] = []
  // start at bottom, go outward/up the outer side, over the top, down the inner side (outward normal on the right)
  for (let j = 0; j <= tubeSegs; j++) {
    const a = -Math.PI / 2 + (j / tubeSegs) * Math.PI * 2
    prof.push([majorR + Math.cos(a) * minorR, Math.sin(a) * minorR])
  }
  return latheMesh("tor" + majorR + "_" + minorR, prof, segments, false)
}

/** Quad in the XY plane facing +Z (towards the user when placed in front of them). */
export function planeMesh(w: number, h: number): RenderMesh {
  const key = "plane" + w + "_" + h
  if (meshCache[key]) return meshCache[key]
  const b = newBuilder()
  b.appendVerticesInterleaved([
    -w / 2, -h / 2, 0, 0, 0, 1, 0, 0,
    w / 2, -h / 2, 0, 0, 0, 1, 1, 0,
    w / 2, h / 2, 0, 0, 0, 1, 1, 1,
    -w / 2, h / 2, 0, 0, 0, 1, 0, 1
  ])
  meshCache[key] = finish(b, [0, 1, 2, 0, 2, 3])
  return meshCache[key]
}

/**
 * Cyclorama sweep: a floor lip that curves up into a vertical wall. Origin at
 * the bottom-centre of the wall; floor extends toward +Z by `floorDepth`.
 * Faces +Z/+Y (toward the user). Material should be two-sided for safety.
 */
export function sweepMesh(width: number, height: number, floorDepth: number, radius: number, photoUV: boolean = false): RenderMesh {
  const key = "sweep" + width + "_" + height + "_" + floorDepth + "_" + radius + (photoUV ? "_photo" : "")
  if (meshCache[key]) return meshCache[key]
  const prof: number[][] = [] // [z, y] from floor front to wall top
  prof.push([floorDepth, 0])
  prof.push([radius, 0])
  const arc = 8
  for (let k = 1; k < arc; k++) {
    const a = (k / arc) * (Math.PI / 2)
    prof.push([radius - Math.sin(a) * radius, radius - Math.cos(a) * radius])
  }
  prof.push([0, radius])
  prof.push([0, height])
  const b = newBuilder()
  const idx: number[] = []
  const P = prof.length
  const cols = 2
  let total = 0
  const lens: number[] = [0]
  for (let j = 1; j < P; j++) {
    const dz = prof[j][0] - prof[j - 1][0], dy = prof[j][1] - prof[j - 1][1]
    total += Math.sqrt(dz * dz + dy * dy)
    lens.push(total)
  }
  for (let i = 0; i < cols; i++) {
    const x = -width / 2 + (i / (cols - 1)) * width
    for (let j = 0; j < P; j++) {
      const prev = prof[Math.max(0, j - 1)], next = prof[Math.min(P - 1, j + 1)]
      const tz = next[0] - prev[0], ty = next[1] - prev[1]
      const l = Math.sqrt(tz * tz + ty * ty) || 1
      // normal pointing toward the user side: rotate tangent (tz,ty) → (ny=-tz?, ...)
      const ny = -tz / l, nz = ty / l
      b.appendVerticesInterleaved([x, prof[j][1], prof[j][0], 0, ny, nz, i / (cols - 1), photoUV ? lens[j] / total : 1 - lens[j] / total])
    }
  }
  for (let j = 0; j < P - 1; j++) {
    const a = j, bb = j + 1, c = P + j, d = P + j + 1
    // a(x0,j) b(x0,j+1) c(x1,j) d(x1,j+1); front side faces +Y on floor, +Z on wall
    idx.push(a, c, d, a, d, bb)
  }
  meshCache[key] = finish(b, idx)
  return meshCache[key]
}

// ---------- materials ----------

export function pbrMaterial(color: vec4, metallic: number = 0, roughness: number = 0.6): Material {
  const m = PBR_BASE.clone()
  m.mainPass.baseColor = color
  m.mainPass.metallic = metallic
  m.mainPass.roughness = roughness
  return m
}

export function unlitMaterial(color: vec4, opts?: {tex?: Texture; blend?: BlendMode; twoSided?: boolean; depthWrite?: boolean}): Material {
  const m = opts?.tex ? UNLIT_TEX_BASE.clone() : UNLIT_BASE.clone()
  m.mainPass.baseColor = color
  if (opts?.tex) {
    m.mainPass.baseTex = opts.tex
  }
  if (opts?.blend !== undefined) m.mainPass.blendMode = opts.blend
  if (opts?.twoSided !== undefined) m.mainPass.twoSided = opts.twoSided
  if (opts?.depthWrite !== undefined) m.mainPass.depthWrite = opts.depthWrite
  return m
}

export function addVisual(obj: SceneObject, mesh: RenderMesh, mat: Material): RenderMeshVisual {
  const rmv = obj.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
  rmv.mesh = mesh
  rmv.mainMaterial = mat
  return rmv
}

export function child(parent: SceneObject, name: string, pos?: vec3): SceneObject {
  const o = global.scene.createSceneObject(name)
  o.setParent(parent)
  if (pos) o.getTransform().setLocalPosition(pos)
  return o
}
