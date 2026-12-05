/**
 * SpecsFXGhostSpecs — puts a pair of Spectacles-style glasses on the ghost guide.
 *
 * Built at runtime from boxes (no asset, 0 KB): a chunky black frame with wide
 * rounded-rectangle smoked lenses and thick temples, sized to cover the ghost's
 * baked round glasses. Coordinates are in the GhostGuide object's local space (cm);
 * the ghost mesh (GhostModel ×100) has its eyes at y≈2.75, its face front at z≈5.
 * Must not: animate anything — it rides on the GhostGuide transform.
 */
import {addVisual, boxMesh, child, pbrMaterial, unlitMaterial} from "./SpecsFXMeshes"

const CX = 0.15 // frame centre x (the baked glasses sit a little right of 0)
const EY = 2.75 // eye line y
const FZ = 5.5 // frame centre z (front face at 6.0)

export function addGhostSpecs(ghost: SceneObject): SceneObject {
  const root = child(ghost, "GhostSpecs")
  const frame = pbrMaterial(new vec4(0.035, 0.035, 0.04, 1), 0.1, 0.32)
  const lens = unlitMaterial(new vec4(0.05, 0.07, 0.12, 0.5), {blend: BlendMode.Normal, depthWrite: false})
  const box = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, mat: Material) =>
    addVisual(child(root, name, new vec3(CX + x, EY + y, z)), boxMesh(w, h, d), mat)

  const lensW = 3.4, lensH = 2.9, gap = 2.1, side = 2.0, top = 1.3, bottom = 0.8, depth = 1.2
  const halfW = gap / 2 + lensW + side // 6.45
  const width = halfW * 2
  // top brow bar (thick, like Spectacles) and bottom bar across the full width
  box("Brow", 0, lensH / 2 + top / 2, FZ, width, top, depth, frame)
  box("Bottom", 0, -lensH / 2 - bottom / 2, FZ, width, bottom, depth, frame)
  // bridge and the two outer end pieces between the bars
  box("Bridge", 0, 0, FZ, gap, lensH, depth, frame)
  box("EndL", -(halfW - side / 2), 0, FZ, side, lensH, depth, frame)
  box("EndR", halfW - side / 2, 0, FZ, side, lensH, depth, frame)
  // smoked lenses (eyes show through)
  const lx = gap / 2 + lensW / 2
  box("LensL", -lx, 0, FZ + 0.2, lensW, lensH, 0.12, lens)
  box("LensR", lx, 0, FZ + 0.2, lensW, lensH, 0.12, lens)
  // thick temples running back over the head
  const tl = 7.0
  box("TempleL", -(halfW - 0.45), 0.75, FZ - 0.5 - tl / 2, 0.8, 1.15, tl, frame)
  box("TempleR", halfW - 0.45, 0.75, FZ - 0.5 - tl / 2, 0.8, 1.15, tl, frame)
  return root
}
