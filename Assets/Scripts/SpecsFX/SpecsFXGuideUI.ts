/**
 * SpecsFXGuideUI — the ghost guide's speech bubble (bottom right): who is
 * speaking, a short message, and up to two suggestion cards with Apply and ×.
 * Cards come from the AI (Gemini via RSG) or the hard-coded fallback.
 *
 * Passive view: SpecsFXApp calls say()/hide(); Apply/dismiss flow out via events.
 */
import Event, {PublicApi} from "SpectaclesInteractionKit.lspkg/Utils/Event"
import {FlexAlign, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {INK2, INK3, IRIDESCENT, button, flexBox, flexChild, makeText, roundedRect, so} from "./SpecsFXKitUI"

const ICON_CHECK = requireAsset("../../Icons/check.png") as Texture
const ICON_CLOSE = requireAsset("../../Icons/close.png") as Texture

@component
export class SpecsFXGuideUI extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFXGuideUI – ghost speech bubble + suggestion cards</span>')
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Bubble width in cm")
  @widget(new SliderWidget(18, 40, 1))
  bubbleWidth: number = 27
  @input("vec4", "{0.62,0.57,0.7,0.62}")
  @hint("Bubble glass tint (straight alpha)")
  @widget(new ColorWidget())
  glassTint: vec4 = new vec4(0.62, 0.57, 0.7, 0.62)
  @ui.group_end

  private _onApply = new Event<number>()
  private _onDismiss = new Event<number>()
  private _onClose = new Event<void>()
  get onApply(): PublicApi<number> {
    return this._onApply.publicApi()
  }
  get onDismiss(): PublicApi<number> {
    return this._onDismiss.publicApi()
  }
  get onClose(): PublicApi<void> {
    return this._onClose.publicApi()
  }

  private bubble: SceneObject | null = null
  visibleCards = 0

  onAwake(): void {
    this.sceneObject.createComponent("Component.Canvas")
  }

  say(who: string, message: string, cards: string[]): void {
    if (this.bubble) this.bubble.destroy()
    const W = this.bubbleWidth, IW = W - 3
    const cardH = 6.6
    const msgH = message.length > 70 ? 4.6 : message.length > 34 ? 3.4 : 2.2
    const H = 1.4 * 2 + 2 + 0.8 + msgH + cards.length * (cardH + 0.8)
    const b = so(this.sceneObject, "Bubble")
    this.bubble = b
    // a near-opaque plate under the tinted glass: open panels behind the card ("Lens", "Show frame")
    // showed through and mixed with the guide's text
    roundedRect(b, "BubblePlate", W - 0.2, H - 0.2, {color: new vec4(0.2, 0.18, 0.25, 0.9), radius: 2.1, z: -0.05})
    roundedRect(b, "BubbleGlass", W, H, {color: this.glassTint, radius: 2.2, borderColors: IRIDESCENT, borderSize: 0.18})
    const col = flexBox(b, "BubbleContent", "col", W, H, {gap: 0.8, padX: 1.5, padY: 1.4, justify: FlexJustify.Start, align: FlexAlign.Center})
    col.getTransform().setLocalPosition(new vec3(0, 0, 0.2))
    const head = flexBox(col, "Head", "row", IW, 2, {justify: FlexJustify.SpaceBetween, align: FlexAlign.Center})
    makeText(flexChild(head, "Who", IW - 2.4, 2), who, "Caption", IW - 2.4, 2, {align: "left", color: INK3})
    button(flexChild(head, "Close", 2, 2), "Btn_GuideClose", "", 2, 2, () => this._onClose.invoke(), {shape: "Round", style: "Ghost", icon: ICON_CLOSE, iconSize: 1.1})
    makeText(flexChild(col, "Message", IW, msgH), message, "Body", IW, msgH, {align: "left", wrap: true})
    for (let i = 0; i < cards.length; i++) {
      const cell = flexChild(col, "Suggestion_" + i, IW, cardH)
      roundedRect(cell, "CardBg", IW, cardH, {color: new vec4(1, 1, 1, 0.16), radius: 1.6})
      const inner = flexBox(cell, "CardCol", "col", IW - 1.2, cardH - 0.6, {gap: 0.3, justify: FlexJustify.Center, align: FlexAlign.Center})
      inner.getTransform().setLocalPosition(new vec3(0, 0, 0.12))
      makeText(flexChild(inner, "Text", IW - 1.2, 3.2), cards[i], "Caption", IW - 1.2, 3.2, {align: "left", wrap: true, color: INK2})
      const row = flexBox(inner, "Actions", "row", IW - 1.2, 2.8, {gap: 0.6, justify: FlexJustify.Start, align: FlexAlign.Center})
      button(flexChild(row, "Apply", 7.6, 2.6), "Btn_Apply_" + i, "Apply", 7.6, 2.6, () => this._onApply.invoke(i), {
        shape: "Capsule",
        style: "Primary",
        icon: ICON_CHECK,
        role: "Button",
        iconSize: 1.3
      })
      button(flexChild(row, "Dismiss", 2.4, 2.4), "Btn_Dismiss_" + i, "", 2.4, 2.4, () => this._onDismiss.invoke(i), {
        shape: "Round",
        style: "Ghost",
        icon: ICON_CLOSE,
        iconSize: 1.1
      })
    }
    this.visibleCards = cards.length
    // bubble grows downward from the anchor so it never covers the ghost
    b.getTransform().setLocalPosition(new vec3(0, -H / 2, 0))
  }

  hide(): void {
    if (this.bubble) this.bubble.destroy()
    this.bubble = null
    this.visibleCards = 0
  }

  get isShowing(): boolean {
    return this.bubble !== null
  }
}
