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
import {BACKDROPS, ProductId, TEMPLATES, TemplateDef} from "./SpecsFXData"
import {INK2, INK3, IRIDESCENT, ON_LIGHT, button, flexBox, flexChild, frameWindow, icon, makeText, roundedRect, so, stack} from "./SpecsFXKitUI"
import {ICON_CAPTURE, PRODUCT_THUMB, TEMPLATE_THUMB, picture, shortName} from "./SpecsFXThumbs"

const ICON_PHOTO = requireAsset("../../Icons/add_a_photo.png") as Texture
const ICON_WAND = requireAsset("../../Icons/stars_2.png") as Texture
const ICON_PREV = requireAsset("../../Icons/chevron_left.png") as Texture
const ICON_NEXT = requireAsset("../../Icons/chevron_right.png") as Texture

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
  welcomeBody: string = "Make a 12-second product ad in your room: pick a product and a look, then press Record."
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
        ["studio", "Studio", "A virtual set with backdrop and lights"],
        ["real", "My room", "Your real floor or table is the set"]
      ]
      for (const m of modes) {
        const cell = flexChild(row, "Mode_" + m[0], cw, 11)
        roundedRect(cell, "Bg", cw, 11, {colors: m[0] === "real" ? ["#c4efff", "#d9f7e8"] : [IRIDESCENT[0], IRIDESCENT[1]], radius: 1.6, alpha: 1})
        button(cell, "Btn_Mode_" + m[0], "", cw, 11, () => this._onMode.invoke(m[0]), {style: "Ghost"})
        // a picture of each mode: the clean studio set vs a can on your real floor
        picture(cell, TEMPLATE_THUMB[m[0] === "real" ? "crash" : "clean"], cw - 1.2, 5.4, new vec3(0, 2.4, 0.12))
        const txt = so(cell, "Txt", new vec3(0, -3, 0))
        stack(txt, cw - 2, 4.4, [
          {text: m[1], role: "Headline2", h: 2.2, color: ON_LIGHT},
          {text: m[2], role: "Caption", h: 2, color: new vec4(ON_LIGHT.x, ON_LIGHT.y, ON_LIGHT.z, 0.75), wrap: true}
        ])
      }
      this.dots(pane, 1)
    } else if (step === 2) {
      makeText(flexChild(pane, "Title", W - 4, 3), "What are we shooting?", "Headline1", W - 4, 3)
      makeText(flexChild(pane, "Body", W - 4, 2.6), "Pick a sample product, or turn a photo of yours into 3D.", "Body", W - 4, 2.6, {color: INK2})
      const row = flexBox(pane, "Choices", "row", W - 4, 9, {gap: 1.2, justify: FlexJustify.Center, align: FlexAlign.Center})
      const items: [ProductId, string, Texture][] = [
        ["serum", "Serum", PRODUCT_THUMB.serum],
        ["can", "Soda can", PRODUCT_THUMB.can],
        ["perfume", "Perfume", PRODUCT_THUMB.perfume],
        ["photo", "My photo", ICON_PHOTO]
      ]
      const cw = (W - 4 - 3 * 1.2) / 4
      for (const it of items) {
        const cell = flexChild(row, "Cell_" + it[0], cw, 8.4)
        const b = button(cell, "Btn_Product_" + it[0], "", cw, 8.4, () => this._onProduct.invoke(it[0]), {toggle: true})
        b.onInitialized.add(() => (b.isOn = it[0] === this.selected))
        if (it[0] === "photo") icon(cell, it[2], 3, new vec3(0, 1, 0.15))
        else picture(cell, it[2], 4, 6, new vec3(0, 0.9, 0.5))
        makeText(cell, it[1], "Subheadline", cw - 0.4, 2, {z: 0.15}).getSceneObject().getTransform().setLocalPosition(new vec3(0, -3.1, 0.15))
      }
      this.dots(pane, 2)
    } else {
      makeText(flexChild(pane, "Title", W - 4, 3), "Pick a look", "Headline1", W - 4, 3)
      makeText(flexChild(pane, "Body", W - 4, 1.8), "Each look sets the backdrop, lights and effects. You can change everything later.", "Caption", W - 4, 1.8, {color: INK2})
      // 4 looks per page (CapCut / Spline style picture cards), ‹ › to page
      const per = 4
      const looks = this.orderedLooks()
      const pages = Math.ceil(looks.length / per)
      this.lookPage = Math.max(0, Math.min(pages - 1, this.lookPage))
      const gap = 1
      const tw = (W - 4 - (per - 1) * gap) / per
      const ph = tw * 0.625
      const th = ph + 3.4
      const grid = flexBox(pane, "Looks", "row", W - 4, th, {gap, justify: FlexJustify.Start, align: FlexAlign.Center})
      for (const t of looks.slice(this.lookPage * per, this.lookPage * per + per)) {
        const cell = flexChild(grid, "Look_" + t.id, tw, th)
        roundedRect(cell, "Card", tw, th, {color: new vec4(1, 1, 1, 0.16), radius: 1.1, borderColors: IRIDESCENT, borderSize: 0.1})
        button(cell, "Btn_Look_" + t.id, "", tw, th, () => this._onLook.invoke(t.id), {style: "Ghost"})
        const thumb = TEMPLATE_THUMB[t.id]
        const py = th / 2 - 0.4 - ph / 2
        if (thumb) picture(cell, thumb, tw - 0.8, ph - 0.4, new vec3(0, py, 0.12))
        else {
          const bd = BACKDROPS.filter((b) => b.id === t.backdrop)[0]
          const ph0 = so(cell, "NoThumb", new vec3(0, py, 0.1))
          roundedRect(ph0, "Swatch", tw - 0.8, ph - 0.4, {colors: [bd.swatch[0], bd.swatch[1]], radius: 0.8})
          icon(ph0, ICON_CAPTURE, 2.6, new vec3(0, 0, 0.05), ON_LIGHT)
        }
        const txt = so(cell, "Txt", new vec3(0, -th / 2 + 1.7, 0))
        stack(txt, tw - 0.8, 3, [
          {text: shortName(t.name), role: "Subheadline", h: 1.6},
          {text: t.sub, role: "Caption", h: 1.3, color: INK2}
        ], 0.1)
      }
      const nav = flexBox(pane, "Pager", "row", W - 4, 3.6, {gap: 1, justify: FlexJustify.Center, align: FlexAlign.Center})
      button(flexChild(nav, "PrevCell", 3.6, 3.6), "Btn_LookPrev", "", 3.4, 3.4, () => this.pageLooks(-1), {shape: "Round", icon: ICON_PREV, iconSize: 1.8})
      makeText(flexChild(nav, "PageCell", 6, 3), this.lookPage + 1 + " / " + pages, "Subheadline", 6, 3)
      button(flexChild(nav, "NextCell", 3.6, 3.6), "Btn_LookNext", "", 3.4, 3.4, () => this.pageLooks(1), {shape: "Round", icon: ICON_NEXT, iconSize: 1.8})
      button(flexChild(nav, "NewCell", 13, 3.6), "Btn_Look_empty", "Start empty", 12.6, 3.4, () => this._onLook.invoke("empty"), {shape: "Capsule", style: "Ghost", role: "Subheadline"})
      this.dots(pane, 3)
    }
  }

  /** template picker page (4 looks per page) */
  private lookPage = 0

  /** Photoreal looks first (they have rendered thumbnails), then the rest in data order. */
  private orderedLooks(): TemplateDef[] {
    const first = ["limeburst", "noirgold", "sunsetpop", "rubyfrost", "blushbloom", "dewy", "golden", "neon"]
    const rank = (id: string) => (first.indexOf(id) < 0 ? 100 : first.indexOf(id))
    return TEMPLATES.slice().sort((a, b) => rank(a.id) - rank(b.id))
  }

  pageLooks(d: number): void {
    const pages = Math.ceil(TEMPLATES.length / 4)
    this.lookPage = (this.lookPage + d + pages) % pages
    this.build(3)
  }

  /** Page that holds a template (tests / voice). */
  showLook(id: string): void {
    const i = this.orderedLooks().map((t) => t.id).indexOf(id)
    if (i < 0) return
    this.lookPage = Math.floor(i / 4)
    this.build(3)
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

