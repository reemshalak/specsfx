/**
 * REC00 — room plate for tutorial videos: switches the lens camera (and the LEAF overlay) off for `hold`
 * seconds so the Preview shows only the simulated room, from the same reset pose the tutorials start in.
 * A Preview screenshot taken meanwhile is the background the frame-grabbed lens layer is blended over.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {log} from "./SpecsFXLeafKit"

@component
export class REC00_RoomPlateScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    const hold = Number(config?.get("hold") ?? "8")
    const off: SceneObject[] = []
    for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
      const r = global.scene.getRootObject(i)
      if ((r.name === "Camera Object" || r.name === "LeafDebugUICamera") && r.enabled) {
        r.enabled = false
        off.push(r)
      }
    }
    log("REC00 room plate: lens hidden for " + hold + " s")
    try {
      await sleep(hold * 1000)
    } finally {
      for (const r of off) r.enabled = true
    }
  }
}
