/**
 * SpecsFXGhostSpecs — puts a pair of Spectacles on the ghost guide.
 *
 * The ghost's baked purple glasses were painted out of GhostGuide.glb (original in devpost/backup/removed_assets),
 * so this is the only pair it wears. Built at runtime (no asset, 0 KB): two slim black rounded-square lens rims with smoked lenses,
 * a bridge, hinge blocks with a small white light at the outer corner and thin temples. Sized to sit
 * over the ghost's baked round glasses. Coordinates are in the GhostGuide object's local space (cm);
 * the ghost mesh (GhostModel ×100) has its eyes at y≈2.75, x≈±2.75 around x=0.15, its face front at z≈5;
 * the baked rims are ≈4.8 cm across and their arms run back at y≈2.55.
 * The frame sits cocked by TILT degrees around the eye line.
 * Must not: animate anything — it rides on the GhostGuide transform.
 */
import {addVisual, boxMesh, child, pbrMaterial, unlitMaterial} from "./SpecsFXMeshes"

const CX = 0.15 // frame centre x (the baked glasses sit a little right of 0)
const EY = 2.75 // eye line y
const FZ = 5.95 // front face of the rims
const LX = 2.75 // lens centre offset from CX
const TILT = 5 // degrees the frame is cocked (right side down)

/** Points of a rounded rectangle (half sizes hw, hh, corner radius r), counter-clockwise from +x. */
function roundedRect(hw: number, hh: number, r: number, seg: number): number[][] {
  const pts: number[][] = []
  const corners = [
    [hw - r, hh - r, 0],
    [-hw + r, hh - r, Math.PI / 2],
    [-hw + r, -hh + r, Math.PI],
    [hw - r, -hh + r, (3 * Math.PI) / 2]
  ]
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (Math.PI / 2)
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
    }
  }
  return pts
}

function builder(): MeshBuilder {
  const b = new MeshBuilder([
    {name: "position", components: 3},
    {name: "normal", components: 3, normalized: true},
    {name: "texture0", components: 2}
  ])
  b.topology = MeshTopology.Triangles
  b.indexType = MeshIndexType.UInt16
  return b
}

/** A rounded-square ring (lens rim): outer/inner contours extruded from z=0 (front) back to -depth. */
function rimMesh(hw: number, hh: number, r: number, t: number, depth: number): RenderMesh {
  const b = builder()
  const o = roundedRect(hw, hh, r, 6)
  const i = roundedRect(hw - t, hh - t, Math.max(r - t, 0.05), 6)
  const n = o.length
  const idx: number[] = []
  let v = 0
  const quad = (p: number[][], nrm: number[]) => {
    b.appendVerticesInterleaved([...p[0], ...nrm, 0, 0, ...p[1], ...nrm, 1, 0, ...p[2], ...nrm, 1, 1, ...p[3], ...nrm, 0, 1])
    idx.push(v, v + 1, v + 2, v, v + 2, v + 3)
    v += 4
  }
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n
    const [ox0, oy0] = o[k], [ox1, oy1] = o[k2], [ix0, iy0] = i[k], [ix1, iy1] = i[k2]
    // front (+z) and back (-z) faces
    quad([[ox0, oy0, 0], [ox1, oy1, 0], [ix1, iy1, 0], [ix0, iy0, 0]], [0, 0, 1])
    quad([[ix0, iy0, -depth], [ix1, iy1, -depth], [ox1, oy1, -depth], [ox0, oy0, -depth]], [0, 0, -1])
    // outer wall faces out, inner wall faces in (towards the lens)
    const mx = (ox0 + ox1) / 2, my = (oy0 + oy1) / 2, ml = Math.hypot(mx, my) || 1
    quad([[ox0, oy0, -depth], [ox1, oy1, -depth], [ox1, oy1, 0], [ox0, oy0, 0]], [mx / ml, my / ml, 0])
    const jx = (ix0 + ix1) / 2, jy = (iy0 + iy1) / 2, jl = Math.hypot(jx, jy) || 1
    quad([[ix0, iy0, 0], [ix1, iy1, 0], [ix1, iy1, -depth], [ix0, iy0, -depth]], [-jx / jl, -jy / jl, 0])
  }
  b.appendIndices(idx)
  b.updateMesh()
  return b.getMesh()
}

/** Flat rounded-square lens facing +z. */
function lensMesh(hw: number, hh: number, r: number): RenderMesh {
  const b = builder()
  const p = roundedRect(hw, hh, r, 6)
  b.appendVerticesInterleaved([0, 0, 0, 0, 0, 1, 0.5, 0.5])
  for (const [x, y] of p) b.appendVerticesInterleaved([x, y, 0, 0, 0, 1, 0.5, 0.5])
  const idx: number[] = []
  for (let k = 0; k < p.length; k++) idx.push(0, 1 + k, 1 + ((k + 1) % p.length))
  b.appendIndices(idx)
  b.updateMesh()
  return b.getMesh()
}

export function addGhostSpecs(ghost: SceneObject): SceneObject {
  // pivot on the eye line and cock the frame a few degrees: a little jaunty, still cute
  const root = child(ghost, "GhostSpecs", new vec3(CX, EY, 0))
  root.getTransform().setLocalRotation(quat.fromEulerAngles(0, 0, -TILT * MathUtils.DegToRad))
  const frame = pbrMaterial(new vec4(0.03, 0.03, 0.035, 1), 0.15, 0.3)
  const lens = unlitMaterial(new vec4(0.04, 0.06, 0.1, 0.7), {blend: BlendMode.Normal, depthWrite: false})
  const light = unlitMaterial(new vec4(1, 1, 1, 1))
  const at = (name: string, x: number, y: number, z: number) => child(root, name, new vec3(x, y, z))

  // lens rims: rounded squares over the baked round rims (Ø≈4.8 cm), slim black profile
  const hw = 2.5, hh = 2.52, r = 1.35, t = 0.8, depth = 0.6
  const rim = rimMesh(hw, hh, r, t, depth)
  const glass = lensMesh(hw - t + 0.02, hh - t + 0.02, r - t)
  for (const s of [-1, 1]) {
    addVisual(at(s < 0 ? "RimL" : "RimR", s * LX, 0, FZ), rim, frame)
    addVisual(at(s < 0 ? "LensL" : "LensR", s * LX, 0, FZ - 0.2), glass, lens)
  }
  // bridge between the rims, set high like Spectacles
  const bridgeW = 2 * (LX - hw) + 1.0
  addVisual(at("Bridge", 0, 0.9, FZ - 0.2), boxMesh(bridgeW, 0.5, 0.4), frame)
  // hinge blocks at the outer corners (cover the baked arms) + a small white light on the right one
  const hingeX = LX + hw - 0.1
  for (const s of [-1, 1]) addVisual(at(s < 0 ? "HingeL" : "HingeR", s * (hingeX + 0.4), 0, FZ - 0.4), boxMesh(0.9, 1.5, 0.8), frame)
  addVisual(at("Light", hingeX + 0.4, 0.2, FZ + 0.01), boxMesh(0.24, 0.24, 0.05), light)
  // thin temples running back along the head
  const tl = 7.0
  for (const s of [-1, 1]) addVisual(at(s < 0 ? "TempleL" : "TempleR", s * (hingeX + 0.6), 0, FZ - 0.8 - tl / 2), boxMesh(0.5, 1.4, tl), frame)
  return root
}
