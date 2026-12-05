/**
 * HOV01 — hover-state check (fresh preview): hovers one of every button type for `hold` ms each and logs
 * "HOV01 step <name> t=<s>" so a frame grab shows each hover. Hover must keep the button's picture, icon and
 * label visible (the highlight is the bright border / slight lift only).
 * Order: onboarding product card → (studio) Presets "All": template thumbnail, preset tile "Ad camera",
 * category chip, Product panel thumbnail, a toolbar button, a tab-rail button.
 * params: fov / aspect / wide / pan / pitch / obFov / obPitch (as WALK01), grab, fps, hold, until ("preset_tile" / "chip" stop there).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {getInteractables} from "Leaf.lspkg/Interactors/InteractableUtils"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {SpecsFXFrameGrab} from "./SpecsFXFrameGrab"
import {SpecsFXWideView, hideLeafBannerWhile} from "./SpecsFXWideView"
import {SpecsFXInteractor, app, findIt, log, openTab, waitForIt} from "./SpecsFXLeafKit"

@component
export class HOV01_HoverStatesScenario extends Scenario {
  private wide = new SpecsFXWideView()
  private t0 = 0

  async run(config?: ScenarioConfig): Promise<void> {
    const tag = String(config?.get("grab") ?? "")
    const fg = tag ? new SpecsFXFrameGrab() : null
    this.t0 = getTime()
    const unhide: (() => void) | null = fg ? hideLeafBannerWhile() : null
    if (fg) fg.start(tag, Number(config?.get("fps") ?? "2"))
    try {
      await this.runInner(config)
      if (fg) await sleep(500)
    } finally {
      if (fg) {
        fg.stop()
        log("HOV01 grabbed " + fg.frames + " frames as " + tag)
      }
      this.wide.restore()
      if (unhide) unhide()
    }
  }

  private step(name: string): void {
    log("HOV01 step " + name + " t=" + (getTime() - this.t0).toFixed(2))
  }

  private num(config: ScenarioConfig | undefined, k: string): number {
    return Number(config?.get(k) ?? "0")
  }

  private async hover(ix: SpecsFXInteractor, it: Interactable | undefined, label: string, ms: number): Promise<void> {
    if (!it) {
      log("HOV01 missing " + label)
      return
    }
    this.step("hov_" + label)
    await ix.hover(it, ms)
    await sleep(300)
  }

  private byPrefix(prefix: string): Interactable | undefined {
    return getInteractables().find((i) => !isNull(i) && i.enabled && i.getSceneObject().isEnabledInHierarchy && i.getSceneObject().name.indexOf(prefix) === 0)
  }

  private async runInner(config?: ScenarioConfig): Promise<void> {
    const a = app()
    const ix = new SpecsFXInteractor()
    const hold = this.num(config, "hold") || 2000
    if (a.onboardingStep !== 0 || a.productPlaced) throw new Error("HOV01 needs a fresh preview")
    const asp = this.num(config, "aspect")
    if (this.num(config, "obFov") > 0) this.wide.on(this.num(config, "obFov"), asp, 0, 0, this.num(config, "obPitch"))
    await sleep(800)
    await ix.tap("Btn_Start", 1200)
    await ix.tap("Btn_Mode_studio", 1200)
    await this.hover(ix, await waitForIt("Btn_Product_can"), "product_card", hold)
    await ix.tap("Btn_Product_serum", 1200)
    await ix.tap("Btn_Look_empty", 1200)
    this.wide.on(this.num(config, "fov"), asp, this.num(config, "wide"), this.num(config, "pan"), this.num(config, "pitch"))
    await ix.tap("PlacementSpot", 1500)
    await waitUntil(() => a.productPlaced, 8000, () => "product not placed")
    await sleep(1500)
    if (a.currentTab !== "presets") await openTab(ix, "Presets")
    if (findIt("Chip_All")) await ix.tap("Chip_All", 800)
    await this.hover(ix, this.byPrefix("Btn_Template_"), "template_thumb", hold)
    await this.hover(ix, findIt("Tile_limecam"), "preset_tile", hold)
    if (String(config?.get("until") ?? "") === "preset_tile") return
    await this.hover(ix, findIt("Chip_Camera"), "chip", hold)
    if (String(config?.get("until") ?? "") === "chip") return
    await this.hover(ix, this.byPrefix("Btn_Edit_"), "toolbar", hold)
    await this.hover(ix, findIt("Tab_Lights"), "tab_rail", hold)
    await openTab(ix, "Product")
    await sleep(600)
    await this.hover(ix, this.byPrefix("Btn_ProductPick_"), "product_thumb", hold)
    this.step("done")
  }
}
