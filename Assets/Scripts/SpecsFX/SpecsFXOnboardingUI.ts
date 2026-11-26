/**
 * SpecsFXOnboardingUI — the four onboarding steps from the mockup, one glass
 * card at a time: 1 Welcome (Start), 2 "What are we shooting?" (Serum / Soda can /
 * Perfume / From photo), 3 "Pick a starting look" (4 shot templates),
 * 4 the "Pinch the glowing spot to place your product" hint pill.
 *
 * Passive view: SpecsFXApp calls showStep()/showHint()/hide(); user intent
 * flows out through the Event emitters. Holds no domain state.
 */
import Event, {PublicApi} from "SpectaclesInteractionKit.lspkg/Utils/Event"
import {FlexAlign, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import animate from "SpectaclesInteractionKit.lspkg/Utils/animate"
import {BACKDROPS, ProductId, TEMPLATES} from "./SpecsFXData"
import {INK2, INK3, IRIDESCENT, ON_LIGHT, button, flexBox, flexChild, frameWindow, icon, makeText, roundedRect, so, stack} from "./SpecsFXKitUI"

const ICON_PRODUCT = requireAsset("../../Icons/inventory_2.png") as Texture
const ICON_PHOTO = requireAsset("../../Icons/add_a_photo.png") as Texture
const ICON_WAND = requireAsset("../../Icons/wand_stars.png") as Texture

@component
export class SpecsFXOnboardingUI extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFXOnboardingUI – welcome → product → look → place</span>')
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Card width in cm")
  @widget(new SliderWidget(24, 60, 1))
  cardWidth: number = 38
  @input
  @hint("Card height in cm")
  @widget(new SliderWidget(18, 50, 1))
  cardHeight: number = 27
  @input
  @hint("Welcome title")
  welcomeTitle: string = "Welcome to SpecsFX"
  @input
  @hint("Welcome line under the title")
  welcomeBody: string = "A spatial CGI studio for your glasses. Put a product in your room, light it, add VFX and shoot it."
  @input
  @hint("Placement hint text (step 4)")
  placeHint: string = "Pinch the glowing spot to place your product"
  @input("vec3", "{0,-16,-22}")
  @hint("Where the placement hint pill floats, relative to this card (cm)")
  hintOffset: vec3 = new vec3(0, -16, -22)
  @ui.group_end

  private _onStart = new Event<void>()
  private _onProduct = new Event<ProductId>()
  private _onLook = new Event<string>()
  private _onSkip = new Event<void>()
  private _onMode = new Event<"studio" | "real">()
  get onMode(): PublicApi<"studio" | "real"> {
    return this._onMode.publicApi()
  }
  private hintText: Text | null = null

  /** Change the placement hint (studio spot vs real floor/table). */
  setHintText(text: string): void {
    if (this.hintText) this.hintText.text = text
  }
  get onStart(): PublicApi<void> {
    return this._onStart.publicApi()
  }
  get onProduct(): PublicApi<ProductId> {
    return this._onProduct.publicApi()
  }
  get onLook(): PublicApi<string> {
    return this._onLook.publicApi()
  }
  get onSkip(): PublicApi<void> {
    return this._onSkip.publicApi()
  }

  private card: SceneObject
  private content: SceneObject | null = null
  private pane: SceneObject | null = null
  private hint: SceneObject
  private pendingStep = 0
  private ready = false

  onAwake(): void {
    this.card = so(this.sceneObject, "OnboardingCard")
    frameWindow(this.card, this.cardWidth, this.cardHeight, (content) => {
      this.content = content
      this.ready = true
      this.build(this.pendingStep)
    })
    this.hint = so(this.sceneObject, "PlaceHint", this.hintOffset)
    this.hint.createComponent("Component.Canvas")
    const w = this.placeHint.length * 0.32 + 5
    roundedRect(this.hint, "HintPill", w, 4, {color: new vec4(1, 1, 1, 0.22), borderColors: IRIDESCENT, borderSize: 0.2})
    icon(this.hint, ICON_WAND, 1.8, new vec3(-w / 2 + 2, 0, 0.1))
    this.hintText = makeText(this.hint, this.placeHint, "Subheadline", w - 4, 3, {z: 0.1})
    this.hintText.getSceneObject().getTransform().setLocalPosition(new vec3(1, 0, 0.1))
    this.hint.enabled = false
  }

  /** 0 welcome, 1 mode (studio / real world), 2 product, 3 start new or template. */
  showStep(step: number, selectedProduct: ProductId = "serum"): void {
    this.card.enabled = true
    this.hint.enabled = false
    this.pendingStep = step
    this.selected = selectedProduct
    if (this.ready) this.build(step)
    this.floatIn(this.card)
  }

  showHint(on: boolean): void {
    this.card.enabled = !on && this.card.enabled
    this.hint.enabled = on
    if (on) this.floatIn(this.hint)
  }

  hide(): void {
    this.card.enabled = false
    this.hint.enabled = false
  }

  private selected: ProductId = "serum"

  private floatIn(o: SceneObject): void {
    const t = o.getTransform()
    const base = o === this.hint ? this.hintOffset : vec3.zero()
    animate({
      duration: 0.5,
      easing: "ease-out-cubic",
      update: (p) => t.setLocalPosition(base.add(new vec3(0, -1.5 * (1 - p), -6 * (1 - p))))
    })
  }

  private build(step: number): void {
    if (!this.content) return
    if (this.pane) this.pane.destroy()
    const W = this.cardWidth, H = this.cardHeight
    const pane = flexBox(this.content, "Step" + step, "col", W, H, {gap: step === 3 ? 0.6 : 1.1, padX: 2, padY: 1.6, justify: FlexJustify.Center, align: FlexAlign.Center})
    this.pane = pane
    if (step === 0) {
      const g = flexChild(pane, "Brand", 6, 4)
      icon(g, ICON_WAND, 3.4)
      makeText(flexChild(pane, "Title", W - 4, 3.2), this.welcomeTitle, "HeadlineXL", W - 4, 3.2)
      makeText(flexChild(pane, "Body", W - 6, 4.4), this.welcomeBody, "Body", W - 6, 4.4, {wrap: true, color: INK2})
      button(flexChild(pane, "StartRow", 14, 4), "Btn_Start", "Start", 14, 3.6, () => this._onStart.invoke(), {shape: "Capsule", style: "Primary", role: "Subheadline"})
      button(flexChild(pane, "SkipRow", 12, 2.6), "Btn_SkipIntro", "Skip intro", 12, 2.4, () => this._onSkip.invoke(), {shape: "Capsule", style: "Ghost", role: "Caption"})
      this.dots(pane, 0)
    } else if (step === 1) {
      makeText(flexChild(pane, "Title", W - 4, 3), "Where are we shooting?", "Headline1", W - 4, 3)
      makeText(flexChild(pane, "Body", W - 4, 2.6), "Build in a virtual studio, or direct the shot in your real room.", "Body", W - 4, 2.6, {color: INK2})
      const row = flexBox(pane, "Modes", "row", W - 4, 12, {gap: 1.4, justify: FlexJustify.Center, align: FlexAlign.Center})
      const cw = (W - 4 - 1.4) / 2
      const modes: ["studio" | "real", string, string][] = [
        ["studio", "Studio", "Backdrop walls, studio lights, a clean set"],
        ["real", "Real world", "Your floor and tables: drops, floods, breaks"]
      ]
      for (const m of modes) {
        const cell = flexChild(row, "Mode_" + m[0], cw, 11)
        roundedRect(cell, "Bg", cw, 11, {colors: m[0] === "real" ? ["#c4efff", "#d9f7e8"] : [IRIDESCENT[0], IRIDESCENT[1]], radius: 1.6, alpha: 1})
        button(cell, "Btn_Mode_" + m[0], "", cw, 11, () => this._onMode.invoke(m[0]), {style: "Ghost"})
        stack(cell, cw - 2, 9, [
          {text: m[1], role: "Headline1", h: 3, color: ON_LIGHT},
          {text: m[2], role: "Caption", h: 3.4, color: new vec4(ON_LIGHT.x, ON_LIGHT.y, ON_LIGHT.z, 0.75), wrap: true}
        ])
      }
      this.dots(pane, 1)
    } else if (step === 2) {
      makeText(flexChild(pane, "Title", W - 4, 3), "What are we shooting?", "Headline1", W - 4, 3)
      makeText(flexChild(pane, "Body", W - 4, 2.6), "Pick a sample, or turn a product photo into 3D (Tripo3D).", "Body", W - 4, 2.6, {color: INK2})
      const row = flexBox(pane, "Choices", "row", W - 4, 9, {gap: 1.2, justify: FlexJustify.Center, align: FlexAlign.Center})
      const items: [ProductId, string, Texture][] = [
        ["serum", "Serum", ICON_PRODUCT],
        ["can", "Soda can", ICON_PRODUCT],
        ["perfume", "Perfume", ICON_PRODUCT],
        ["photo", "From photo", ICON_PHOTO]
      ]
      const cw = (W - 4 - 3 * 1.2) / 4
      for (const it of items) {
        const cell = flexChild(row, "Cell_" + it[0], cw, 8.4)
        const b = button(cell, "Btn_Product_" + it[0], "", cw, 8.4, () => this._onProduct.invoke(it[0]), {toggle: true})
        b.onInitialized.add(() => (b.isOn = it[0] === this.selected))
        stack(cell, cw - 0.4, 7, [
          {text: "", role: "Caption", h: 3.2, icon: it[2], iconSize: 3},
          {text: it[1], role: "Caption", h: 2}
        ])
      }
      this.dots(pane, 2)
    } else {
      makeText(flexChild(pane, "Title", W - 4, 3), "How do you want to start?", "Headline1", W - 4, 3)
      button(flexChild(pane, "NewRow", W - 4, 3.6), "Btn_Look_empty", "+  Start new (empty timeline)", W - 10, 3.4, () => this._onLook.invoke("empty"), {
        shape: "Capsule",
        style: "Primary",
        role: "Subheadline"
      })
      makeText(flexChild(pane, "Body", W - 4, 1.8), "or start from a template", "Caption", W - 4, 1.8, {color: INK2})
      const grid = flexBox(pane, "Looks", "row", W - 4, 10.2, {gap: 1, wrap: true, justify: FlexJustify.Center, align: FlexAlign.Center})
      const lookCols = TEMPLATES.length > 4 ? 3 : 2
      const tw = (W - 4 - (lookCols - 1)) / lookCols - 0.1
      for (const t of TEMPLATES) {
        const cell = flexChild(grid, "Look_" + t.id, tw, 4.6)
        const bd = BACKDROPS.filter((b) => b.id === t.backdrop)[0]
        const colors = t.backdrop === "irid" ? IRIDESCENT : [bd.swatch[0], bd.swatch[1]]
        roundedRect(cell, "Swatch", tw, 4.6, {colors, radius: 1.2, alpha: 1})
        button(cell, "Btn_Look_" + t.id, "", tw, 4.6, () => this._onLook.invoke(t.id), {style: "Ghost"})
        stack(cell, tw - 1.6, 4.2, [
          {text: t.name, role: "Subheadline", h: 2, align: "left", color: ON_LIGHT},
          {text: t.sub, role: "Caption", h: 1.8, align: "left", color: new vec4(ON_LIGHT.x, ON_LIGHT.y, ON_LIGHT.z, 0.75)}
        ])
      }
      this.dots(pane, 3)
    }
  }

  private dots(pane: SceneObject, idx: number): void {
    const row = flexBox(pane, "Dots", "row", 10, 1.2, {gap: 0.6, justify: FlexJustify.Center, align: FlexAlign.Center})
    for (let i = 0; i < 4; i++) {
      const w = i === idx ? 2.4 : 0.8
      const c = flexChild(row, "Dot" + i, w, 0.8)
      roundedRect(c, "D", w, 0.8, {color: i === idx ? new vec4(1, 1, 1, 1) : INK3, radius: 0.4, z: 0.1})
    }
  }
}

