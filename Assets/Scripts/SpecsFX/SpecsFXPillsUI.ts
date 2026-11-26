/**
 * SpecsFXPillsUI — floating pill buttons along the bottom: Record (shows
 * "REC 00:04" with a red dot while recording), crop ratio (cycles 9:16 / 1:1 /
 * 16:9), "Ask Spec" (voice) and "Send to my library".
 *
 * Passive view: SpecsFXApp calls setRecording/setRatio/setListening; taps flow out via events.
 */
import Event, {PublicApi} from "SpectaclesInteractionKit.lspkg/Utils/Event"
import {FlexAlign, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {CameraRatio, fmtTime} from "./SpecsFXData"
import {button, flexBox, flexChild, makeText, so} from "./SpecsFXKitUI"

const ICON_REC = requireAsset("../../Icons/fiber_manual_record.png") as Texture
const ICON_CROP = requireAsset("../../Icons/crop.png") as Texture
const ICON_MIC = requireAsset("../../Icons/mic.png") as Texture
const ICON_UPLOAD = requireAsset("../../Icons/cloud_upload.png") as Texture

@component
export class SpecsFXPillsUI extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFXPillsUI – Record / ratio / Ask Spec / Send to library</span>')
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Pill height in cm")
  @widget(new SliderWidget(2.4, 5, 0.1))
  pillHeight: number = 3.4
  @input
  @hint("Gap between pills in cm")
  @widget(new SliderWidget(0.4, 3, 0.1))
  gap: number = 1.2
  @input("vec4", "{1,0.36,0.42,1}")
  @hint("Record dot colour")
  @widget(new ColorWidget())
  recordColor: vec4 = new vec4(1, 0.36, 0.42, 1)
  @ui.group_end

  private _onRecord = new Event<void>()
  private _onCrop = new Event<void>()
  private _onAsk = new Event<void>()
  private _onSend = new Event<void>()
  get onRecord(): PublicApi<void> {
    return this._onRecord.publicApi()
  }
  get onCrop(): PublicApi<void> {
    return this._onCrop.publicApi()
  }
  get onAsk(): PublicApi<void> {
    return this._onAsk.publicApi()
  }
  get onSend(): PublicApi<void> {
    return this._onSend.publicApi()
  }

  private recText: Text
  private cropText: Text
  private askText: Text

  onAwake(): void {
    this.sceneObject.createComponent("Component.Canvas")
    const h = this.pillHeight
    const widths = [13.5, 8, 10.5, 14.5]
    const total = widths.reduce((a, b) => a + b, 0) + this.gap * 3
    const row = flexBox(this.sceneObject, "Pills", "row", total, h + 0.4, {gap: this.gap, justify: FlexJustify.Center, align: FlexAlign.Center})
    const rec = button(flexChild(row, "RecordCell", widths[0], h), "Btn_Record", "Record take", widths[0], h, () => this._onRecord.invoke(), {
      shape: "Capsule",
      icon: ICON_REC,
      role: "Subheadline"
    })
    this.recText = this.labelOf(rec.getSceneObject())
    const crop = button(flexChild(row, "CropCell", widths[1], h), "Btn_Crop", "16:9", widths[1], h, () => this._onCrop.invoke(), {
      shape: "Capsule",
      icon: ICON_CROP,
      role: "Subheadline"
    })
    this.cropText = this.labelOf(crop.getSceneObject())
    const ask = button(flexChild(row, "AskCell", widths[2], h), "Btn_AskSpec", "Ask Spec", widths[2], h, () => this._onAsk.invoke(), {
      shape: "Capsule",
      icon: ICON_MIC,
      role: "Subheadline"
    })
    this.askText = this.labelOf(ask.getSceneObject())
    button(flexChild(row, "SendCell", widths[3], h), "Btn_SendLibrary", "Send to library", widths[3], h, () => this._onSend.invoke(), {
      shape: "Capsule",
      icon: ICON_UPLOAD,
      role: "Subheadline"
    })
  }

  private labelOf(o: SceneObject): Text {
    for (let i = 0; i < o.getChildrenCount(); i++) {
      const t = o.getChild(i).getComponent("Component.Text") as Text
      if (t) return t
    }
    return makeText(so(o, "Fallback"), "", "Caption", 4, 2)
  }

  setRecording(on: boolean, t: number): void {
    if (!this.recText) return
    this.recText.text = on ? "REC " + fmtTime(t) : "Record take"
    this.recText.textFill.color = on ? this.recordColor : new vec4(1, 1, 1, 1)
  }

  setRatio(r: CameraRatio): void {
    if (this.cropText) this.cropText.text = r
  }

  setListening(on: boolean): void {
    if (this.askText) this.askText.text = on ? "Listening…" : "Ask Spec"
  }
}
