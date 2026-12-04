/**
 * SpecsFXTabBarUI — the floating round tab bar left of the main window
 * (visionOS style): Presets, Product, Set, Lights, Shots. Each tab is a round
 * UIKit toggle Button with an icon; the active tab's name shows as a pill.
 *
 * Passive view: SpecsFXApp calls setActive(); taps flow out via onTab.
 */
import Event, {PublicApi} from "SpectaclesInteractionKit.lspkg/Utils/Event"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {FlexAlign, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {TabId} from "./SpecsFXData"
import {IRIDESCENT, button, flexBox, flexChild, makeText, roundedRect, so} from "./SpecsFXKitUI"

const TAB_ICONS: {[k: string]: Texture} = {
  presets: requireAsset("../../Icons/stars_2.png") as Texture,
  product: requireAsset("../../Icons/deployed_code.png") as Texture,
  set: requireAsset("../../Icons/landscape.png") as Texture,
  lights: requireAsset("../../Icons/lightbulb.png") as Texture,
  shots: requireAsset("../../Icons/video_library.png") as Texture
}

/** What the user reads (object names stay "Tab_Set" / "Tab_Shots" for tests and voice). */
const TAB_LABEL: {[k: string]: string} = {presets: "Effects", product: "Product", set: "Backdrop", lights: "Lights", shots: "Takes"}

const TABS: [TabId, string][] = [
  ["presets", "Presets"],
  ["product", "Product"],
  ["set", "Set"],
  ["lights", "Lights"],
  ["shots", "Shots"]
]

@component
export class SpecsFXTabBarUI extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFXTabBarUI – Presets / Product / Set / Lights / Shots</span>')
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Round tab button diameter in cm (targets ≥ 3 cm at 65 cm)")
  @widget(new SliderWidget(2.5, 6, 0.1))
  tabSize: number = 3.6
  @input
  @hint("Gap between tabs in cm")
  @widget(new SliderWidget(0.2, 2, 0.1))
  gap: number = 0.7
  @ui.group_end

  private _onTab = new Event<TabId>()
  get onTab(): PublicApi<TabId> {
    return this._onTab.publicApi()
  }

  private buttons: {[k: string]: Button} = {}
  private label: Text
  private active: TabId = "presets"

  onAwake(): void {
    this.sceneObject.createComponent("Component.Canvas")
    const h = TABS.length * this.tabSize + (TABS.length - 1) * this.gap + 1.6
    const w = this.tabSize + 1.4
    roundedRect(this.sceneObject, "TabBarGlass", w, h, {color: new vec4(1, 1, 1, 0.16), borderColors: IRIDESCENT, borderSize: 0.15, radius: w / 2})
    const col = flexBox(this.sceneObject, "Tabs", "col", w, h, {gap: this.gap, justify: FlexJustify.Center, align: FlexAlign.Center})
    col.getTransform().setLocalPosition(new vec3(0, 0, 0.3))
    for (const t of TABS) {
      const cell = flexChild(col, "Tab_" + t[0], this.tabSize, this.tabSize)
      const b = button(cell, "Tab_" + t[1], "", this.tabSize, this.tabSize, () => this._onTab.invoke(t[0]), {
        icon: TAB_ICONS[t[0]],
        shape: "Round",
        style: "PrimaryNeutral",
        toggle: true,
        iconSize: this.tabSize * 0.5
      })
      this.buttons[t[0]] = b
      b.onInitialized.add(() => (b.isOn = t[0] === this.active))
      // hovering a tab names it (icon-only tabs are otherwise guesswork for a new user)
      b.onHoverEnter.add(() => this.label && (this.label.text = TAB_LABEL[t[0]]))
      b.onHoverExit.add(() => this.label && (this.label.text = TAB_LABEL[this.active]))
    }
    const pill = so(this.sceneObject, "ActiveTabPill", new vec3(0, h / 2 + 2, 0.3))
    roundedRect(pill, "PillBg", 9, 2.6, {color: new vec4(1, 1, 1, 0.24), radius: 1.3})
    this.label = makeText(pill, TAB_LABEL.presets, "Subheadline", 8.6, 2.4)
  }

  setActive(tab: TabId): void {
    this.active = tab
    for (const t of TABS) {
      const b = this.buttons[t[0]]
      if (b && b.initialized) b.isOn = t[0] === tab
      if (t[0] === tab && this.label) this.label.text = TAB_LABEL[t[0]]
    }
  }
}
