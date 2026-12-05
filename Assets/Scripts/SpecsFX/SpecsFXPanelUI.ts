/**
 * SpecsFXPanelUI — the main left glass window; its content follows the tab bar:
 *  Presets: category chips + shot-template tiles + iridescent preset tiles
 *           (pinch a tile = add at playhead; drag a tile onto a timeline track
 *           or onto the product = add there)
 *  Product: product picker, "Photo to 3D with Tripo3D", scale/rotate sliders
 *           for the current selection
 *  Set:     backdrop swatches, Snap to surface / Mask to real wall toggles
 *  Lights:  Key / Fill / Rim sliders, rim colour swatches
 *  Shots:   shot planner list, "+ Plan next shot", "Send to my library" + link
 *
 * Passive view: SpecsFXApp pushes a PanelView via show(); intent flows out via events.
 * Ephemeral view state only (chosen category, drag preview).
 * Size note (>400 lines): five tab panes of one window share helpers and the drag preview.
 */
import Event, {PublicApi} from "SpectaclesInteractionKit.lspkg/Utils/Event"
import {Interactor} from "SpectaclesInteractionKit.lspkg/Core/Interactor/Interactor"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {FlexAlign, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {BACKDROPS, BackdropId, CATEGORIES, FX_COLORS, PRESETS, PICKER_PRODUCTS, PRESET_BY_ID, PRODUCTS, ProductId, QUICK_TEXTS, RIM_COLORS, TEMPLATES, TEXT_FONTS, TabId} from "./SpecsFXData"
import {SCALE_MAX, SCALE_MIN} from "./SpecsFXSelectable"
import {
  INK2,
  INK3,
  IRIDESCENT,
  ON_LIGHT,
  button,
  coverPicture,
  flexBox,
  flexChild,
  frameWindow,
  icon,
  makeText,
  roundedRect,
  slider,
  so,
  stack,
  toggleSwitch
} from "./SpecsFXKitUI"
import {CATEGORY_ICON, PRODUCT_THUMB, TEMPLATE_THUMB, picture, shortName} from "./SpecsFXThumbs"

const ICON_PRODUCT = requireAsset("../../Icons/deployed_code.png") as Texture
const ICON_PHOTO = requireAsset("../../Icons/add_a_photo.png") as Texture
const ICON_UPLOAD = requireAsset("../../Icons/download.png") as Texture

export interface PanelShot {
  name: string
  len: number
  ratio: string
  example: boolean
  libraryUrl: string
}

export interface PanelView {
  tab: TabId
  product: ProductId
  selectedName: string
  /** library effect name when an effect handle is selected, else "" */
  fxName: string
  fxTintable: boolean
  fxTint: number
  /** selected effect is a 3D text block */
  fxIsText: boolean
  fxText: string
  fxFont: number
  fxDepth: number
  /** current selection is locked in place */
  locked: boolean
  realWorld: boolean
  placing: boolean
  /** Scale slider max (10× in real world) */
  scaleMax: number
  /** keyframe times (s) on the current selection */
  keyTimes: number[]
  scaleFactor: number
  yawDeg: number
  backdrop: BackdropId
  snap: boolean
  mask: boolean
  key: number
  fill: number
  rim: number
  rimColor: number
  shots: PanelShot[]
  libraryUrl: string
  /** web live-sync pairing line, e.g. "Web sync code ABCD · connected" */
  syncLine?: string
}

export interface PresetDrop {
  pid: string
  origin: vec3
  dir: vec3
}

const ROOM_PHOTO_TEX = requireAsset("../../SpecsFX/Rooms/Room_Lounge.jpg") as Texture

@component
export class SpecsFXPanelUI extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFXPanelUI – main left window (tab content)</span>')
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Window inner width in cm")
  @widget(new SliderWidget(28, 60, 1))
  panelWidth: number = 38
  @input
  @hint("Window inner height in cm")
  @widget(new SliderWidget(24, 60, 1))
  panelHeight: number = 36
  @input
  @hint("Gap between preset tiles in cm")
  @widget(new SliderWidget(0.2, 2, 0.1))
  tileGap: number = 0.7
  @input
  @hint("Preset grid columns")
  @widget(new SliderWidget(3, 6, 1))
  columns: number = 5
  @ui.group_end

  private _onPresetTap = new Event<string>()
  private _onPresetDrop = new Event<PresetDrop>()
  private _onTemplate = new Event<string>()
  private _onProduct = new Event<ProductId>()
  private _onFromPhoto = new Event<void>()
  private _onCapture = new Event<void>()
  /** "Describe a product": a prompt, or "@voice" / "@keyboard" to capture one */
  private _onDescribe = new Event<string>()
  get onDescribe(): PublicApi<string> {
    return this._onDescribe.publicApi()
  }
  private _onScale = new Event<number>()
  private _onRotate = new Event<number>()
  private _onBackdrop = new Event<BackdropId>()
  private _onSnap = new Event<boolean>()
  private _onMask = new Event<boolean>()
  private _onLight = new Event<{which: "key" | "fill" | "rim"; value: number}>()
  private _onRimColor = new Event<number>()
  private _onFxColor = new Event<number>()
  private _onLock = new Event<boolean>()
  private _onRealWorld = new Event<boolean>()
  private _onSetKey = new Event<void>()
  private _onClearKeys = new Event<void>()
  get onSetKey(): PublicApi<void> {
    return this._onSetKey.publicApi()
  }
  get onClearKeys(): PublicApi<void> {
    return this._onClearKeys.publicApi()
  }
  private _onPlaceSurface = new Event<void>()
  private _onTextEdit = new Event<string>()
  private _onTextFont = new Event<number>()
  private _onTextDepth = new Event<number>()
  private _onSystemKeyboard = new Event<void>()
  /** text inspector mode: "style" (font, size, depth, colour) or "type" (keys + quick text) */
  private textMode: "style" | "type" = "style"
  private textModeFor = ""
  private draft = ""
  private draftUpper = true
  private draftText: Text | null = null
  private _onPlanShot = new Event<void>()
  private _onSendLibrary = new Event<number>()
  get onPresetTap(): PublicApi<string> {
    return this._onPresetTap.publicApi()
  }
  get onPresetDrop(): PublicApi<PresetDrop> {
    return this._onPresetDrop.publicApi()
  }
  get onTemplate(): PublicApi<string> {
    return this._onTemplate.publicApi()
  }
  get onProduct(): PublicApi<ProductId> {
    return this._onProduct.publicApi()
  }
  get onCapture(): PublicApi<void> {
    return this._onCapture.publicApi()
  }
  get onFromPhoto(): PublicApi<void> {
    return this._onFromPhoto.publicApi()
  }
  get onScale(): PublicApi<number> {
    return this._onScale.publicApi()
  }
  get onRotate(): PublicApi<number> {
    return this._onRotate.publicApi()
  }
  get onBackdrop(): PublicApi<BackdropId> {
    return this._onBackdrop.publicApi()
  }
  get onSnap(): PublicApi<boolean> {
    return this._onSnap.publicApi()
  }
  get onMask(): PublicApi<boolean> {
    return this._onMask.publicApi()
  }
  get onLight(): PublicApi<{which: "key" | "fill" | "rim"; value: number}> {
    return this._onLight.publicApi()
  }
  get onRealWorld(): PublicApi<boolean> {
    return this._onRealWorld.publicApi()
  }
  get onPlaceSurface(): PublicApi<void> {
    return this._onPlaceSurface.publicApi()
  }

  get onLock(): PublicApi<boolean> {
    return this._onLock.publicApi()
  }
  /** live text edits for the selected text block */
  get onTextEdit(): PublicApi<string> {
    return this._onTextEdit.publicApi()
  }
  get onTextFont(): PublicApi<number> {
    return this._onTextFont.publicApi()
  }
  get onTextDepth(): PublicApi<number> {
    return this._onTextDepth.publicApi()
  }
  get onSystemKeyboard(): PublicApi<void> {
    return this._onSystemKeyboard.publicApi()
  }

  /** colour swatch for the selected effect (-1 = original) */
  get onFxColor(): PublicApi<number> {
    return this._onFxColor.publicApi()
  }

  get onRimColor(): PublicApi<number> {
    return this._onRimColor.publicApi()
  }
  get onPlanShot(): PublicApi<void> {
    return this._onPlanShot.publicApi()
  }
  get onSendLibrary(): PublicApi<number> {
    return this._onSendLibrary.publicApi()
  }

  private content: SceneObject | null = null
  private pane: SceneObject | null = null
  private view: PanelView | null = null
  private category = "All"
  private dragChip: SceneObject
  private dragLabel: Text
  private dragDist = 60

  onAwake(): void {
    frameWindow(this.sceneObject, this.panelWidth, this.panelHeight, (content) => {
      this.content = content
      if (this.view) this.rebuild()
    })
    this.dragChip = so(this.sceneObject, "DragChip")
    this.dragChip.createComponent("Component.Canvas")
    roundedRect(this.dragChip, "ChipBg", 8, 3, {colors: IRIDESCENT, radius: 1.5})
    this.dragLabel = makeText(this.dragChip, "Preset", "Subheadline", 7.6, 2.6, {color: ON_LIGHT, z: 0.12})
    this.dragChip.enabled = false
  }

  show(view: PanelView): void {
    this.view = view
    if (this.content) this.rebuild()
  }

  get currentCategory(): string {
    return this.category
  }

  private rebuild(): void {
    if (!this.content || !this.view) return
    if (this.pane) this.pane.destroy()
    const W = this.panelWidth, H = this.panelHeight
    this.pane = flexBox(this.content, "Pane_" + this.view.tab, "col", W, H, {gap: 1, padX: 1.6, padY: 1.4, justify: FlexJustify.Start, align: FlexAlign.Center})
    switch (this.view.tab) {
      case "presets":
        this.buildPresets(this.pane)
        break
      case "product":
        this.buildProduct(this.pane)
        break
      case "set":
        this.buildSet(this.pane)
        break
      case "lights":
        this.buildLights(this.pane)
        break
      case "shots":
        this.buildShots(this.pane)
        break
    }
  }

  private inner(): number {
    return this.panelWidth - 3.2
  }

  private header(pane: SceneObject, title: string, sub: string): void {
    const row = flexBox(pane, "Header", "row", this.inner(), 3, {justify: FlexJustify.SpaceBetween, align: FlexAlign.Center})
    makeText(flexChild(row, "Title", 14, 3), title, "Headline1", 14, 3, {align: "left"})
    // the hint wraps to two lines (it ran past the window edge on one)
    makeText(flexChild(row, "Sub", this.inner() - 14.5, 3), sub, "Caption", this.inner() - 14.5, 3, {align: "right", color: INK3, wrap: true})
  }

  // ---------------- Presets ----------------
  private buildPresets(pane: SceneObject): void {
    this.header(pane, "Presets", "Pinch to add at the playhead · drag onto a track or the product")
    const chips = flexBox(pane, "Chips", "row", this.inner(), 2.6, {gap: 0.45, justify: FlexJustify.Start, align: FlexAlign.Center})
    for (const c of CATEGORIES) {
      const w = c.length * 0.34 + 1.5
      const cell = flexChild(chips, "Chip_" + c, w, 2.4)
      const b = button(cell, "Chip_" + c, c, w, 2.3, () => {
        this.category = c
        this.rebuild()
      }, {shape: "Capsule", toggle: true, role: "Caption"})
      b.onInitialized.add(() => (b.isOn = c === this.category))
    }
    const W = this.inner()
    if (this.category === "All" || this.category === "Templates") {
      const big = this.category === "Templates"
      // "All": one compact row of every template; "Templates": big 2-column cards
      const tCols = big ? 2 : Math.max(4, TEMPLATES.length)
      const tRows = Math.ceil(TEMPLATES.length / tCols)
      const tw = (W - (tCols - 1) * this.tileGap) / tCols - 0.05
      const th = big ? 9 : 4.4
      const tRow = flexBox(pane, "Templates", "row", W, tRows * th + (tRows - 1) * this.tileGap, {gap: this.tileGap, wrap: true, justify: FlexJustify.Start, align: FlexAlign.Center})
      for (const t of TEMPLATES) {
        const cell = flexChild(tRow, "Tpl_" + t.id, tw, th)
        roundedRect(cell, "TplBg", tw, th, {colors: [IRIDESCENT[0], IRIDESCENT[1], IRIDESCENT[2], IRIDESCENT[3]], radius: 1.2})
        const thumb = TEMPLATE_THUMB[t.id]
        if (thumb) {
          // the picture fills the card; on the big cards the name sits on a glass strip at the bottom
          // cover + crop to the card's rounded frame (a stretched picture squished the products and poked out of the pills)
          coverPicture(cell, "Thumb", thumb, tw - 0.3, th - 0.3, Math.max(0.2, Math.min(1.05, (Math.min(tw, th) - 0.3) / 2)))
          if (big) {
            const strip = so(cell, "NameStrip", new vec3(0, -th / 2 + 0.95, 0.08))
            roundedRect(strip, "StripBg", tw - 0.4, 1.7, {color: new vec4(0.12, 0.1, 0.2, 0.55), radius: 0.6})
          }
        }
        button(cell, "Btn_Template_" + t.id, "", tw, th, () => this._onTemplate.invoke(t.id), {style: "Ghost"})
        // the compact one-row strip: "Captured object" / "Captured chair" → "Object" / "Chair" (long names ran into the next tile)
        const label = big ? shortName(t.name) : shortName(t.name).replace(/^Captured (\w)/, (_m: string, c: string) => c.toUpperCase())
        const lines: any[] = [{text: label, role: big ? "Subheadline" : "Caption", h: 1.8, color: thumb ? new vec4(1, 1, 1, 1) : ON_LIGHT, align: big ? "left" : "center"}]
        if (big) lines.push({text: t.sub, role: "Caption", h: 1.8, color: thumb ? new vec4(1, 1, 1, 0.85) : new vec4(ON_LIGHT.x, ON_LIGHT.y, ON_LIGHT.z, 0.75), align: "left"})
        // the compact "All" row is ~2 cm a card: names there were unreadably small, the thumbnail says enough
        // (cards without a thumbnail, "Object" / "Chair", keep their name)
        if (thumb && big) {
          const at = so(cell, "NameAt", new vec3(0, -th / 2 + 2, 0))
          stack(at, tw - 1.2, 3.6, lines, 0.1)
        } else if (!thumb) stack(cell, tw - 1.2, th - 0.6, lines)
      }
    }
    if (this.category !== "Templates") {
      const list = PRESETS.filter((p) => this.category === "All" || p.cat === this.category)
      // long lists (e.g. "All" with the library VFX) switch to compact name-only tiles so
      // every preset stays on one page; tiles stay ≥ 3 cm tall for a comfortable pinch.
      const compact = list.length > 20
      // the grid must end inside the window: take what is left under the header, chips and templates and
      // pick the fewest columns whose rows fit with tiles ≥ 3 cm tall (compact tiles use a tighter gap)
      const tplH = this.category === "All" ? 4.4 + 1 : 0
      const avail = this.panelHeight - 2 * 1.4 - 3 - 1 - 2.6 - 1 - tplH
      const gap = compact ? 0.4 : this.tileGap
      const maxTh = compact ? 3.6 : 4.4
      let cols = compact ? this.columns + 2 : this.columns
      const rowsFor = (c: number) => Math.ceil(list.length / c)
      const thFor = (c: number) => Math.min(maxTh, (avail - (rowsFor(c) - 1) * gap) / rowsFor(c))
      while (thFor(cols) < 3.0 && cols < 12) cols++
      const th = thFor(cols)
      const tw = (W - (cols - 1) * gap) / cols - 0.05
      const rows = rowsFor(cols)
      const grid = flexBox(pane, "PresetGrid", "row", W, rows * th + (rows - 1) * gap, {gap, wrap: true, justify: FlexJustify.Start, align: FlexAlign.Start})
      for (const p of list) this.presetTile(grid, p.id, tw, th, compact)
    }
  }

  private presetTile(grid: SceneObject, pid: string, tw: number, th: number, compact: boolean = false): void {
    const p = PRESET_BY_ID[pid]
    const cell = flexChild(grid, "Tile_" + pid, tw, th)
    roundedRect(cell, "TileBg", tw, th, {colors: [p.h[0], p.h[1]], radius: 1.1, borderColors: IRIDESCENT, borderSize: 0.08})
    const b = button(cell, "Tile_" + pid, "", tw, th, () => {}, {style: "Ghost"})
    // category icon on the left (one meaning per icon), name (+ track) beside it;
    // compact tiles are narrow, so the icon moves to the top-left corner and the name gets the full width
    const ci = CATEGORY_ICON[p.cat]
    if (compact) {
      const isz = Math.min(1.0, th * 0.3)
      if (ci) icon(cell, ci, isz, new vec3(-tw / 2 + 0.35 + isz / 2, th / 2 - 0.3 - isz / 2, 0.15), ON_LIGHT)
      // long names ("Ritual: perfume spritz") wrap; one-word names shrink (wrapping broke them mid-word: "Revea|l")
      const nh = th - isz - 0.6
      const tx = so(cell, "TileText", new vec3(0, -isz / 2 + 0.05, 0))
      stack(tx, tw - 0.6, nh, [{text: p.name, role: "Caption", h: nh, color: ON_LIGHT, align: "center", wrap: p.name.indexOf(" ") > 0}])
    } else {
      const isz = Math.min(1.8, th * 0.5)
      if (ci) icon(cell, ci, isz, new vec3(-tw / 2 + 0.5 + isz / 2, 0, 0.15), ON_LIGHT)
      const lines: any[] = [
        {text: p.name, role: "Caption", h: 1.7, color: ON_LIGHT, align: "left"},
        {text: p.track, role: "Caption", h: 1.3, color: new vec4(ON_LIGHT.x, ON_LIGHT.y, ON_LIGHT.z, 0.6), align: "left"}
      ]
      const tx = so(cell, "TileText", new vec3(isz / 2 + 0.3, 0, 0))
      stack(tx, tw - isz - 1.2, th - 0.6, lines)
    }
    this.wireDrag(b, pid)
  }

  private wireDrag(b: Button, pid: string): void {
    let moved = false
    let startPos: vec3 | null = null
    // SIK fires trigger-up BEFORE drag-end, so `moved` must survive until onDragEnd
    // (resetting it here made every drop return early). It is cleared after the drop.
    b.onTriggerUp.add(() => {
      if (!moved) this._onPresetTap.invoke(pid)
    })
    b.onInitialized.add(() => {
      const it = b.interactable
      if (!it) return
      it.onDragStart.add((e) => {
        moved = false
        startPos = e.interactor.startPoint
        const tilePos = b.getSceneObject().getTransform().getWorldPosition()
        this.dragDist = startPos ? Math.max(30, startPos.distance(tilePos)) : 60
      })
      it.onDragUpdate.add((e) => {
        const o = e.interactor.startPoint, d = e.interactor.direction
        if (!o || !d) return
        const pt = o.add(d.uniformScale(this.dragDist))
        if (!moved) {
          const tilePos = b.getSceneObject().getTransform().getWorldPosition()
          if (pt.distance(tilePos) > 2.5) {
            moved = true
            this.dragLabel.text = PRESET_BY_ID[pid].name
            this.dragChip.enabled = true
          }
        }
        if (moved) {
          const t = this.dragChip.getTransform()
          t.setWorldPosition(pt.sub(d.uniformScale(2)))
          t.setWorldRotation(quat.lookAt(d.uniformScale(-1), vec3.up()))
        }
      })
      it.onDragEnd.add((e) => {
        this.dragChip.enabled = false
        if (!moved) return
        moved = false
        const inter: Interactor = e.interactor
        const o = inter.startPoint, d = inter.direction
        if (o && d) this._onPresetDrop.invoke({pid, origin: o, dir: d})
      })
    })
  }

  // ---------------- Product ----------------
  private buildProduct(pane: SceneObject): void {
    const v = this.view!
    if (v.fxName && v.fxIsText) {
      this.buildTextInspector(pane)
      return
    }
    this.header(pane, "Product", "Pick a product, or make one from a photo")
    const W = this.inner()
    const row = flexBox(pane, "Products", "row", W, 7.4, {gap: 0.8, justify: FlexJustify.Center, align: FlexAlign.Center})
    const nItems = PICKER_PRODUCTS.length
    const cw = (W - (nItems - 1) * 0.8) / nItems - 0.05
    const items: [ProductId, string, Texture][] = PICKER_PRODUCTS.map((p) => [p.id, p.name, PRODUCT_THUMB[p.id] ?? ICON_PRODUCT] as [ProductId, string, Texture])
    for (const it of items) {
      const cell = flexChild(row, "P_" + it[0], cw, 7)
      const b = button(cell, "Btn_ProductPick_" + it[0], "", cw, 7, () => this._onProduct.invoke(it[0]), {toggle: true})
      b.onInitialized.add(() => (b.isOn = it[0] === v.product))
      if (PRODUCT_THUMB[it[0]]) picture(cell, it[2], 2.9, 4.4, new vec3(0, 0.8, 0.15))
      else icon(cell, it[2], 2.6, new vec3(0, 0.8, 0.15))
      makeText(cell, it[1], "Caption", cw - 0.4, 1.8, {z: 0.15}).getSceneObject().getTransform().setLocalPosition(new vec3(0, -2.6, 0.15))
    }
    // make a product in 3D: from the sample photo, or describe it (voice / keyboard / idea chips)
    const gen = flexBox(flexChild(pane, "GenRow", W, 3), "Gen", "row", W, 3, {gap: 0.6, justify: FlexJustify.Center, align: FlexAlign.Center})
    const gw = (W - 1.8) / 4
    button(flexChild(gen, "CaptureCell", gw, 2.8), "Btn_CaptureObject", "Capture", gw, 2.8, () => this._onCapture.invoke(), {icon: ICON_PHOTO, shape: "Capsule", role: "Caption", iconSize: 1.4})
    button(flexChild(gen, "PhotoCell", gw, 2.8), "Btn_PhotoTo3D", "From photo", gw, 2.8, () => this._onFromPhoto.invoke(), {icon: ICON_PHOTO, shape: "Capsule", role: "Caption", iconSize: 1.4})
    button(flexChild(gen, "SpeakCell", gw, 2.8), "Btn_DescribeVoice", "Voice", gw, 2.8, () => this._onDescribe.invoke("@voice"), {shape: "Capsule", role: "Caption"})
    button(flexChild(gen, "KbCell", gw, 2.8), "Btn_DescribeKeyboard", "Type it", gw, 2.8, () => this._onDescribe.invoke("@keyboard"), {shape: "Capsule", role: "Caption"})
    const ideas = ["neon energy drink can", "matte black perfume", "glass skincare dropper"]
    const chips = flexBox(flexChild(pane, "IdeaRow", W, 2.8), "Ideas", "row", W, 2.8, {gap: 0.5, justify: FlexJustify.Center, align: FlexAlign.Center})
    ideas.forEach((t, i) => button(flexChild(chips, "Idea" + i, (W - 1) / 3, 2.6), "Btn_DescribeIdea_" + i, t, (W - 1) / 3, 2.4, () => this._onDescribe.invoke(t), {shape: "Capsule", style: "Ghost", role: "Caption"}))
    const selLabel = v.fxName ? "Effect: " + v.fxName + "  (drag its handle to move it)" : "Selected: " + (v.selectedName || "SpecsFX_Product") + "  (pinch any object or effect handle)"
    makeText(flexChild(pane, "Sel", W, 2.4), selLabel, "Caption", W, 2.4, {align: "left", color: INK2})
    this.toggleRow(pane, "Lock in place", v.locked, (b) => this._onLock.invoke(b))
    this.keyRow(pane, v.keyTimes)
    this.sliderRow(pane, "Scale", SCALE_MIN, v.scaleMax, v.scaleFactor, (x) => Math.round(x * 100) + "%", (x) => this._onScale.invoke(x))
    this.sliderRow(pane, "Rotate", -180, 180, v.yawDeg, (x) => Math.round(x) + "°", (x) => this._onRotate.invoke(x))
    if (v.fxName && v.fxTintable) this.fxColorRow(pane, v.fxTint)
    else if (v.fxName) makeText(flexChild(pane, "NoTint", W, 2.4), "This effect keeps its own colours.", "Caption", W, 2.4, {align: "left", color: INK3})
    if (!v.fxName) makeText(flexChild(pane, "Hint", W, 4), "Drag objects to move them. Two-hand pinch to scale/rotate is an extra for real glasses (feel unproven).", "Caption", W, 4, {
      wrap: true,
      color: INK3
    })
  }

  // ---------------- Text inspector (selected 3D text block) ----------------
  private buildTextInspector(pane: SceneObject): void {
    const v = this.view!
    const W = this.inner()
    if (this.textModeFor !== v.fxName) {
      this.textModeFor = v.fxName
      this.textMode = "style"
    }
    this.header(pane, "Text", v.locked ? "Locked in place" : "Pinch the words to grab · drag to move")
    // current words + mode buttons
    const top = flexBox(pane, "TextTop", "row", W, 3.6, {gap: 0.6, justify: FlexJustify.SpaceBetween, align: FlexAlign.Center})
    this.draft = v.fxText
    this.draftText = makeText(flexChild(top, "Words", W - 19, 3.2), '"' + v.fxText + '"', "Subheadline", W - 19, 3.2, {align: "left"})
    button(flexChild(top, "TypeCell", 9, 3), "Btn_TextType", this.textMode === "type" ? "Done" : "Edit text", 9, 3, () => {
      this.textMode = this.textMode === "type" ? "style" : "type"
      this.rebuild()
    }, {shape: "Capsule", role: "Caption"})
    button(flexChild(top, "KbCell", 8.4, 3), "Btn_SystemKeyboard", "Keyboard", 8.4, 3, () => this._onSystemKeyboard.invoke(), {shape: "Capsule", role: "Caption", style: "Ghost"})
    if (this.textMode === "type") this.buildTypeMode(pane)
    else this.buildStyleMode(pane)
  }

  private buildStyleMode(pane: SceneObject): void {
    const v = this.view!
    const W = this.inner()
    this.toggleRow(pane, "Lock in place", v.locked, (b) => this._onLock.invoke(b))
    this.keyRow(pane, v.keyTimes)
    const fonts = flexBox(pane, "Fonts", "row", W, 3.4, {gap: 0.6, justify: FlexJustify.Start, align: FlexAlign.Center})
    makeText(flexChild(fonts, "Label", 6, 2.6), "Font", "Subheadline", 6, 2.6, {align: "left"})
    const fw = (W - 6 - TEXT_FONTS.length * 0.6) / TEXT_FONTS.length
    TEXT_FONTS.forEach((f, i) => {
      const b = button(flexChild(fonts, "F_" + i, fw, 3), "Btn_TextFont_" + i, f, fw, 3, () => this._onTextFont.invoke(i), {shape: "Capsule", role: "Caption", toggle: true})
      b.onInitialized.add(() => (b.isOn = i === v.fxFont))
    })
    this.sliderRow(pane, "Size", SCALE_MIN, v.scaleMax, v.scaleFactor, (x) => Math.round(x * 100) + "%", (x) => this._onScale.invoke(x))
    this.sliderRow(pane, "Rotate", -180, 180, v.yawDeg, (x) => Math.round(x) + "°", (x) => this._onRotate.invoke(x))
    this.sliderRow(pane, "Depth", 0.1, 4, v.fxDepth, (x) => x.toFixed(1) + " cm", (x) => this._onTextDepth.invoke(x))
    this.fxColorRow(pane, v.fxTint)
  }

  /** Quick-text chips + an on-panel keyboard (works in the preview, where the Specs keyboard does not show). */
  private buildTypeMode(pane: SceneObject): void {
    const W = this.inner()
    const chips = flexBox(pane, "QuickTexts", "row", W, 5.3, {gap: 0.5, wrap: true, justify: FlexJustify.Start, align: FlexAlign.Center})
    const cw = (W - 3 * 0.5) / 4 - 0.05
    QUICK_TEXTS.forEach((q, i) => {
      button(flexChild(chips, "Q_" + i, cw, 2.4), "Btn_QuickText_" + i, q, cw, 2.4, () => this.setDraft(q), {shape: "Capsule", role: "Caption", style: "Ghost"})
    })
    const rows = ["1234567890", "QWERTYUIOP", "ASDFGHJKL-", "ZXCVBNM%!."]
    const kw = (W - 9 * 0.35) / 10 - 0.02
    for (const r of rows) {
      const row = flexBox(pane, "Keys_" + r.charAt(0), "row", W, 2.9, {gap: 0.35, justify: FlexJustify.Center, align: FlexAlign.Center})
      for (const ch of r.split("")) {
        const label = this.draftUpper ? ch : ch.toLowerCase()
        button(flexChild(row, "K_" + ch, kw, 2.7), "Key_" + ch, label, kw, 2.7, () => this.setDraft(this.draft + label), {role: "Caption"})
      }
    }
    const last = flexBox(pane, "Keys_last", "row", W, 2.9, {gap: 0.5, justify: FlexJustify.Center, align: FlexAlign.Center})
    button(flexChild(last, "K_case", 6, 2.7), "Key_Case", this.draftUpper ? "abc" : "ABC", 6, 2.7, () => {
      this.draftUpper = !this.draftUpper
      this.rebuild()
    }, {role: "Caption"})
    button(flexChild(last, "K_space", 13, 2.7), "Key_Space", "space", 13, 2.7, () => this.setDraft(this.draft + " "), {role: "Caption"})
    button(flexChild(last, "K_back", 6, 2.7), "Key_Back", "⌫", 6, 2.7, () => this.setDraft(this.draft.substring(0, Math.max(0, this.draft.length - 1))), {role: "Caption"})
    button(flexChild(last, "K_clear", 6, 2.7), "Key_Clear", "Clear", 6, 2.7, () => this.setDraft(""), {role: "Caption"})
  }

  /** Update the words live (no panel rebuild per key). */
  private setDraft(text: string): void {
    this.draft = text.substring(0, 40)
    if (this.draftText) this.draftText.text = '"' + this.draft + '"'
    this._onTextEdit.invoke(this.draft)
  }

  /** ◆ Set key at the playhead / Clear, with the existing key times. */
  private keyRow(pane: SceneObject, times: number[]): void {
    const W = this.inner()
    const row = flexBox(pane, "Row_Keys", "row", W, 3.2, {gap: 0.6, justify: FlexJustify.Start, align: FlexAlign.Center})
    button(flexChild(row, "SetKey", 9.6, 3), "Btn_SetKey", "◆ Set key", 9.6, 2.8, () => this._onSetKey.invoke(), {shape: "Capsule", role: "Caption", style: "Primary"})
    button(flexChild(row, "ClearKeys", 6.4, 3), "Btn_ClearKeys", "Clear", 6.4, 2.8, () => this._onClearKeys.invoke(), {shape: "Capsule", role: "Caption", style: "Ghost"})
    const label = times.length ? "◆ " + times.map((t) => t.toFixed(1) + "s").join(" · ") : "Move it, set keys at different times"
    makeText(flexChild(row, "KeyTimes", W - 17.6, 2.8), label, "Caption", W - 17.6, 2.8, {align: "left", color: INK2})
  }

  /** Colour swatches for the selected library effect: ↺ original + FX_COLORS. */
  private fxColorRow(pane: SceneObject, current: number): void {
    const W = this.inner()
    const row = flexBox(pane, "Row_FxColor", "row", W, 4, {gap: 0.6, justify: FlexJustify.Start, align: FlexAlign.Center})
    makeText(flexChild(row, "Label", 6, 2.6), "Colour", "Subheadline", 6, 2.6, {align: "left"})
    const d = 3.4
    const orig = flexChild(row, "Fx_orig", d, d)
    button(orig, "Btn_FxColor_orig", "↺", d, d, () => this._onFxColor.invoke(-1), {shape: "Round", role: "Caption", toggle: true}).onInitialized.add(() => {})
    for (let i = 0; i < FX_COLORS.length; i++) {
      const cell = flexChild(row, "Fx_" + i, d, d)
      roundedRect(cell, "Swatch", d, d, {colors: [FX_COLORS[i], FX_COLORS[i]], radius: d / 2, borderColors: i === current ? ["#ffffff", "#ffffff"] : undefined, borderSize: 0.3})
      button(cell, "Btn_FxColor_" + i, "", d, d, () => this._onFxColor.invoke(i), {shape: "Round", style: "Ghost"})
    }
  }

  private sliderRow(pane: SceneObject, label: string, min: number, max: number, val: number, fmt: (x: number) => string, cb: (x: number) => void): void {
    const W = this.inner()
    const row = flexBox(pane, "Row_" + label, "row", W, 3, {gap: 0.8, justify: FlexJustify.SpaceBetween, align: FlexAlign.Center})
    makeText(flexChild(row, "Label", 6, 2.6), label, "Subheadline", 6, 2.6, {align: "left"})
    const sw = W - 6 - 5.2 - 1.6
    let valueText: Text | null = null
    const sCell = flexChild(row, "Slider_" + label, sw, 2.4)
    slider(sCell, "Slider_" + label, sw, 1.8, (val - min) / (max - min), (u) => {
      const x = min + u * (max - min)
      if (valueText) valueText.text = fmt(x)
      cb(x)
    })
    valueText = makeText(flexChild(row, "Value", 5.2, 2.6), fmt(val), "Caption", 5.2, 2.6, {align: "right", color: INK2})
  }

  // ---------------- Set ----------------
  private buildSet(pane: SceneObject): void {
    const v = this.view!
    this.header(pane, "Backdrop", v.realWorld ? "Real world: your room is the set" : "Backdrop walls ~120 cm, behind the product")
    const W = this.inner()
    this.toggleRow(pane, "Real-world mode", v.realWorld, (b) => this._onRealWorld.invoke(b))
    if (v.realWorld) {
      button(flexChild(pane, "PlaceRow", W, 3.4), "Btn_PlaceSurface", v.placing ? "Pinch a floor or table…" : "Place on a real surface", W * 0.8, 3.2, () => this._onPlaceSurface.invoke(), {
        shape: "Capsule",
        role: "Caption"
      })
      makeText(flexChild(pane, "WorldNote", W, 4.4), "On Specs, placement uses your real floor and tables (World Query). In the preview it uses a virtual floor (feel unproven). Try Ocean flood, Floor break and Drop in.", "Caption", W, 4.4, {
        wrap: true,
        color: INK3
      })
      return
    }
    const row = flexBox(pane, "Backdrops", "row", W, 9, {gap: 0.7, justify: FlexJustify.Center, align: FlexAlign.Center})
    const nB = BACKDROPS.length
    const cw = (W - (nB - 1) * 0.7) / nB - 0.05
    for (const bd of BACKDROPS) {
      const cell = flexChild(row, "Bd_" + bd.id, cw, 8.6)
      const col = flexBox(cell, "Col", "col", cw, 8.6, {gap: 0.4, justify: FlexJustify.Center, align: FlexAlign.Center})
      const sw = flexChild(col, "Swatch", cw, 6)
      const colors = bd.id === "irid" ? IRIDESCENT : [bd.swatch[0], bd.swatch[1]]
      roundedRect(sw, "SwatchBg", cw, 6, {
        colors,
        radius: 1.2,
        borderColors: bd.id === v.backdrop ? ["#ffffff", "#ffffff"] : undefined,
        borderSize: 0.3
      })
      // photo rooms show the photo itself on the tile (a picture card)
      if (bd.id === "lounge") icon(sw, ROOM_PHOTO_TEX, 1, new vec3(0, 0, 0.06)).getSceneObject().getTransform().setLocalScale(new vec3(cw - 0.6, 5.4, 1))
      button(sw, "Btn_Backdrop_" + bd.id, "", cw, 6, () => this._onBackdrop.invoke(bd.id), {style: "Ghost"})
      makeText(flexChild(col, "Name", cw, 2), bd.name, "Caption", cw, 2, {color: bd.id === v.backdrop ? new vec4(1, 1, 1, 1) : INK2})
    }
    this.toggleRow(pane, "Snap to surface", v.snap, (b) => this._onSnap.invoke(b))
    this.toggleRow(pane, "Mask to real wall", v.mask, (b) => this._onMask.invoke(b))
    makeText(flexChild(pane, "Note", W, 4.4), "On glasses, the set snaps to your real floor and walls. In the preview the product floats in the studio and a virtual floor and wall stand in (feel unproven).", "Caption", W, 4.4, {
      wrap: true,
      color: INK3
    })
  }

  private toggleRow(pane: SceneObject, label: string, on: boolean, cb: (b: boolean) => void): void {
    const W = this.inner()
    const row = flexBox(pane, "Row_" + label, "row", W, 3, {justify: FlexJustify.SpaceBetween, align: FlexAlign.Center})
    makeText(flexChild(row, "Label", W - 6, 2.6), label, "Body", W - 6, 2.6, {align: "left"})
    toggleSwitch(flexChild(row, "Switch", 4.4, 2.4), "Toggle_" + label.replace(/ /g, ""), on, cb)
  }

  // ---------------- Lights ----------------
  private buildLights(pane: SceneObject): void {
    const v = this.view!
    this.header(pane, "Lights", "Grab the glowing orbs to move the lights")
    this.sliderRow(pane, "Key", 0, 100, v.key, (x) => "" + Math.round(x), (x) => this._onLight.invoke({which: "key", value: x}))
    this.sliderRow(pane, "Fill", 0, 100, v.fill, (x) => "" + Math.round(x), (x) => this._onLight.invoke({which: "fill", value: x}))
    this.sliderRow(pane, "Rim", 0, 100, v.rim, (x) => "" + Math.round(x), (x) => this._onLight.invoke({which: "rim", value: x}))
    const W = this.inner()
    makeText(flexChild(pane, "RimLabel", W, 2.4), "Rim colour", "Subheadline", W, 2.4, {align: "left"})
    const row = flexBox(pane, "RimColors", "row", W, 4, {gap: 1.2, justify: FlexJustify.Start, align: FlexAlign.Center})
    for (let i = 0; i < RIM_COLORS.length; i++) {
      const cell = flexChild(row, "Rim_" + i, 3.6, 3.6)
      roundedRect(cell, "Dot", 3.2, 3.2, {
        colors: [RIM_COLORS[i], RIM_COLORS[i]],
        radius: 1.6,
        borderColors: i === v.rimColor ? ["#ffffff", "#ffffff"] : ["#ffffff", "#bbbbbb"],
        borderSize: i === v.rimColor ? 0.35 : 0.12
      })
      button(cell, "Btn_RimColor_" + i, "", 3.6, 3.6, () => this._onRimColor.invoke(i), {shape: "Round", style: "Ghost"})
    }
    makeText(flexChild(pane, "Note", W, 4), "Lighting is stylised (not physically accurate). Dragging the orbs with real hands is feel unproven.", "Caption", W, 4, {wrap: true, color: INK3})
  }

  // ---------------- Shots ----------------
  private buildShots(pane: SceneObject): void {
    const v = this.view!
    this.header(pane, "Takes", "Your recorded takes, and shots you plan next")
    const W = this.inner()
    const shots = v.shots.slice(-4)
    const offset = v.shots.length - shots.length
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i]
      const idx = offset + i
      const cell = flexChild(pane, "Shot_" + idx, W, 4.6)
      roundedRect(cell, "RowBg", W, 4.6, {color: new vec4(1, 1, 1, 0.14), radius: 1.4})
      const row = flexBox(cell, "Row", "row", W - 1.2, 4.2, {gap: 0.8, justify: FlexJustify.Start, align: FlexAlign.Center})
      row.getTransform().setLocalPosition(new vec3(0, 0, 0.12))
      const th = flexChild(row, "Thumb", 6, 3.4)
      roundedRect(th, "ThumbBg", 6, 3.4, {colors: [IRIDESCENT[0], IRIDESCENT[2]], radius: 0.8})
      const info = flexChild(row, "Info", W - 1.2 - 6 - 10.2 - 1.6, 4)
      stack(info, W - 1.2 - 6 - 10.2 - 1.6, 4, [
        {text: "Shot " + (idx + 1) + " · " + s.name + (s.example ? " (Example)" : ""), role: "Caption", h: 1.8, align: "left"},
        {text: s.len + "s · " + s.ratio + (s.libraryUrl ? " · in library" : ""), role: "Caption", h: 1.6, align: "left", color: INK3}
      ])
      button(flexChild(row, "Send", 10.2, 3), "Btn_SendLibrary_Shot" + (idx + 1), "Save to library", 10.2, 2.8, () => this._onSendLibrary.invoke(idx), {
        icon: ICON_UPLOAD,
        shape: "Capsule",
        role: "Caption",
        iconSize: 1.4
      })
    }
    button(flexChild(pane, "Plan", W, 3), "Btn_PlanShot", "+ Plan next shot", 14, 2.8, () => this._onPlanShot.invoke(), {shape: "Capsule", role: "Caption"})
    if (v.syncLine) makeText(flexChild(pane, "SyncCode", W, 2.4), v.syncLine, "Caption", W, 2.4, {wrap: true})
    makeText(flexChild(pane, "Link", W, 4), v.libraryUrl ? "Download link: " + v.libraryUrl : "Record a shot, then send it to your library for a download link.", "Caption", W, 4, {
      wrap: true,
      color: v.libraryUrl ? new vec4(1, 1, 1, 1) : INK3
    })
  }
}
