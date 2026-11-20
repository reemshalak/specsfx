/**
 * SpecsFXCameraUI — the right "Camera" window: output ratio (9:16 / 1:1 / 16:9),
 * lens, Show frame toggle, and "Rate my shot" with the shot score ring.
 *
 * Passive view: SpecsFXApp pushes CameraView via show(); intent flows out via events.
 */
import Event, {PublicApi} from "SpectaclesInteractionKit.lspkg/Utils/Event"
import {FlexAlign, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {CameraRatio, RATIOS} from "./SpecsFXData"
import {INK2, INK3, IRIDESCENT, button, flexBox, flexChild, frameWindow, makeText, roundedRect, slider, stack, toggleSwitch} from "./SpecsFXKitUI"

const ICON_WAND = requireAsset("../../Icons/wand_stars.png") as Texture

export interface CameraView {
  ratio: CameraRatio
  lensMm: number
  showFrame: boolean
  score: number
  shotNumber: number
}

@component
export class SpecsFXCameraUI extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFXCameraUI – ratio, lens, frame, Rate my shot</span>')
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Window inner width in cm")
  @widget(new SliderWidget(18, 40, 1))
  panelWidth: number = 25
  @input
  @hint("Window inner height in cm")
  @widget(new SliderWidget(16, 40, 1))
  panelHeight: number = 24
  @input
  @hint("Lens range minimum (mm)")
  lensMin: number = 18
  @input
  @hint("Lens range maximum (mm)")
  lensMax: number = 85
  @ui.group_end

  private _onRatio = new Event<CameraRatio>()
  private _onLens = new Event<number>()
  private _onShowFrame = new Event<boolean>()
  private _onRate = new Event<void>()
  get onRatio(): PublicApi<CameraRatio> {
    return this._onRatio.publicApi()
  }
  get onLens(): PublicApi<number> {
    return this._onLens.publicApi()
  }
  get onShowFrame(): PublicApi<boolean> {
    return this._onShowFrame.publicApi()
  }
  get onRate(): PublicApi<void> {
    return this._onRate.publicApi()
  }

  private content: SceneObject | null = null
  private pane: SceneObject | null = null
  private view: CameraView = {ratio: "16:9", lensMm: 35, showFrame: true, score: -1, shotNumber: 2}

  onAwake(): void {
    frameWindow(this.sceneObject, this.panelWidth, this.panelHeight, (content) => {
      this.content = content
      this.rebuild()
    })
  }

  show(view: CameraView): void {
    this.view = view
    this.rebuild()
  }

  private rebuild(): void {
    if (!this.content) return
    if (this.pane) this.pane.destroy()
    const W = this.panelWidth, H = this.panelHeight, IW = W - 3
    const v = this.view
    const pane = flexBox(this.content, "CameraPane", "col", W, H, {gap: 1, padX: 1.5, padY: 1.4, justify: FlexJustify.Start, align: FlexAlign.Center})
    this.pane = pane
    const head = flexBox(pane, "Header", "row", IW, 3, {justify: FlexJustify.SpaceBetween, align: FlexAlign.Center})
    makeText(flexChild(head, "Title", 12, 3), "Camera", "Headline1", 12, 3, {align: "left"})
    const tag = flexChild(head, "Tag", 6, 2.2)
    roundedRect(tag, "TagBg", 6, 2.2, {color: new vec4(1, 1, 1, 0.2), radius: 1.1})
    makeText(tag, "Shot " + v.shotNumber, "Caption", 5.6, 2, {color: INK2})

    makeText(flexChild(pane, "RatioLabel", IW, 2), "Output ratio", "Caption", IW, 2, {align: "left", color: INK3})
    const seg = flexBox(pane, "Ratio", "row", IW, 3, {gap: 0.5, justify: FlexJustify.Center, align: FlexAlign.Center})
    const bw = (IW - 1) / 3 - 0.05
    for (const r of RATIOS) {
      const b = button(flexChild(seg, "R_" + r, bw, 2.8), "Btn_Ratio_" + r.replace(":", "x"), r, bw, 2.6, () => this._onRatio.invoke(r), {
        shape: "Capsule",
        toggle: true,
        role: "Button"
      })
      b.onInitialized.add(() => (b.isOn = r === v.ratio))
    }

    const lensRow = flexBox(pane, "Lens", "row", IW, 3, {gap: 0.6, justify: FlexJustify.SpaceBetween, align: FlexAlign.Center})
    makeText(flexChild(lensRow, "L", 4.2, 2.6), "Lens", "Body", 4.2, 2.6, {align: "left"})
    let lensText: Text | null = null
    const sw = IW - 4.2 - 5 - 1.2
    slider(flexChild(lensRow, "Slider_Lens", sw, 2.4), "Slider_Lens", sw, 1.8, (v.lensMm - this.lensMin) / (this.lensMax - this.lensMin), (u) => {
      const mm = Math.round(this.lensMin + u * (this.lensMax - this.lensMin))
      if (lensText) lensText.text = mm + "mm"
      this._onLens.invoke(mm)
    })
    lensText = makeText(flexChild(lensRow, "V", 5, 2.6), v.lensMm + "mm", "Caption", 5, 2.6, {align: "right", color: INK2})

    const frameRow = flexBox(pane, "FrameRow", "row", IW, 3, {justify: FlexJustify.SpaceBetween, align: FlexAlign.Center})
    makeText(flexChild(frameRow, "L", IW - 6, 2.6), "Show frame", "Body", IW - 6, 2.6, {align: "left"})
    toggleSwitch(flexChild(frameRow, "Switch", 4.4, 2.4), "Toggle_ShowFrame", v.showFrame, (b) => this._onShowFrame.invoke(b))

    const rateRow = flexBox(pane, "RateRow", "row", IW, 4.6, {gap: 1, justify: FlexJustify.SpaceBetween, align: FlexAlign.Center})
    if (v.score >= 0) {
      const ring = flexChild(rateRow, "Score", 4.4, 4.4)
      roundedRect(ring, "Ring", 4.4, 4.4, {color: new vec4(0.47, 0.41, 0.37, 0.55), radius: 2.2, borderColors: IRIDESCENT, borderSize: 0.35})
      makeText(ring, "" + v.score, "Headline2", 4, 3, {z: 0.15})
      const info = flexChild(rateRow, "ScoreInfo", 6, 4.4)
      stack(info, 6, 4.2, [
        {text: "Shot score", role: "Caption", h: 1.8, align: "left"},
        {text: "out of 100", role: "Caption", h: 1.6, align: "left", color: INK3}
      ])
    }
    const rw = v.score >= 0 ? IW - 11.4 - 1 : IW
    const rateCell = flexChild(rateRow, "RateCell", rw, 4)
    roundedRect(rateCell, "CtaBg", rw, 3.6, {colors: IRIDESCENT, radius: 1.8, z: -0.05})
    button(rateCell, "Btn_RateShot", v.score >= 0 ? "Rate again" : "Rate my shot", rw, 3.6, () => this._onRate.invoke(), {
      shape: "Capsule",
      style: "Ghost",
      icon: ICON_WAND,
      role: "Subheadline",
      labelColor: new vec4(0.17, 0.145, 0.19, 1)
    })
  }
}

