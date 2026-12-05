/**
 * SpecsFXLoadingUI — the floating glass loading card used by every slow step
 * (Tripo3D, AI feedback, voice, upload): title, progress bar and a friendly
 * "Hang on…" line from the ghost guide; plus a short toast line for results and
 * fallback notices ("Network is off — showing the bundled model"). Never blocks input.
 *
 * Passive view: SpecsFXApp calls showLoading/setProgress/hideLoading/toast.
 */
import {FlexAlign, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {RoundedRectangle} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import animate, {CancelSet} from "SpectaclesInteractionKit.lspkg/Utils/animate"
import {INK2, INK3, IRIDESCENT, button, flexBox, flexChild, icon, makeText, roundedRect, so} from "./SpecsFXKitUI"
import {addVisual, boxMesh, child, planeMesh, unlitMaterial} from "./SpecsFXMeshes"

const ICON_WAND = requireAsset("../../Icons/hourglass_top.png") as Texture
const ICON_CHECK = requireAsset("../../Icons/check.png") as Texture
const ICON_MODEL = requireAsset("../../Icons/deployed_code.png") as Texture
const ICON_IMPORT = requireAsset("../../Icons/download.png") as Texture
const ICON_LIBRARY = requireAsset("../../Icons/inventory_2.png") as Texture

/** one row of the "Generated models" library (bundled sample capture or a model the API made) */
export interface LibraryItem {
  name: string
  sub: string
  thumb: Texture | null
  load: () => void
}

@component
export class SpecsFXLoadingUI extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFXLoadingUI – loading card + toast</span>')
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Loading card width in cm")
  @widget(new SliderWidget(16, 40, 1))
  cardWidth: number = 26
  @input
  @hint("Seconds a toast stays visible")
  @widget(new SliderWidget(1, 8, 0.5))
  toastSeconds: number = 3.2
  @input("vec3", "{0,8,0}")
  @hint("Toast offset from the loading card (cm)")
  toastOffset: vec3 = new vec3(0, 8, 0)
  @ui.group_end

  private card: SceneObject
  private titleText: Text
  private lineText: Text
  private fill: RoundedRectangle
  private toastRoot: SceneObject
  private toastText: Text
  private toastBg: RoundedRectangle
  private toastTimer: DelayedCallbackEvent
  private spin = new CancelSet()
  private barW = 20
  private progress = 0

  lastTitle = ""
  lastToast = ""

  onAwake(): void {
    this.sceneObject.createComponent("Component.Canvas")
    const W = this.cardWidth, H = 10.5
    this.barW = W - 4
    this.card = so(this.sceneObject, "LoadingCard")
    roundedRect(this.card, "CardGlass", W, H, {color: new vec4(1, 1, 1, 0.2), radius: 2, borderColors: IRIDESCENT, borderSize: 0.18})
    const col = flexBox(this.card, "CardContent", "col", W, H, {gap: 0.7, padX: 2, padY: 1.3, justify: FlexJustify.Center, align: FlexAlign.Center})
    col.getTransform().setLocalPosition(new vec3(0, 0, 0.2))
    const head = flexBox(col, "Head", "row", this.barW, 2.6, {gap: 0.6, justify: FlexJustify.Start, align: FlexAlign.Center})
    icon(flexChild(head, "Wand", 2.2, 2.2), ICON_WAND, 2)
    this.titleText = makeText(flexChild(head, "Title", this.barW - 2.8, 2.6), "Working…", "Subheadline", this.barW - 2.8, 2.6, {align: "left"})
    const bar = flexChild(col, "Bar", this.barW, 1.2)
    roundedRect(bar, "Track", this.barW, 1, {color: new vec4(1, 1, 1, 0.22), radius: 0.5})
    this.fill = roundedRect(bar, "Fill", this.barW, 1, {colors: IRIDESCENT, radius: 0.5, z: 0.05})
    this.lineText = makeText(flexChild(col, "Ghost", this.barW, 2.4), "Hang on…", "Caption", this.barW, 2.4, {align: "left", color: INK2, wrap: true})
    this.card.enabled = false

    this.toastRoot = so(this.sceneObject, "Toast", this.toastOffset)
    this.toastBg = roundedRect(this.toastRoot, "ToastBg", 30, 3.4, {color: new vec4(1, 1, 1, 0.24), radius: 1.7})
    icon(this.toastRoot, ICON_CHECK, 1.6, new vec3(-13.4, 0, 0.12))
    this.toastText = makeText(this.toastRoot, "", "Caption", 26, 3, {z: 0.12})
    this.toastRoot.enabled = false
    this.toastTimer = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent
    this.toastTimer.bind(() => (this.toastRoot.enabled = false))
    this.setFill(0)
  }

  private setFill(p: number): void {
    this.progress = Math.max(0.02, Math.min(1, p))
    const w = Math.max(1, this.barW * this.progress)
    this.fill.size = new vec2(w, 1)
    this.fill.getSceneObject().getTransform().setLocalPosition(new vec3(-this.barW / 2 + w / 2, 0, 0.05))
  }

  /** Show the loading card. When `progress` < 0 the bar creeps on its own (indeterminate). */
  showLoading(title: string, ghostLine: string, progress: number = -1): void {
    this.lastTitle = title
    this.card.enabled = true
    this.titleText.text = title
    this.lineText.text = ghostLine
    this.spin.cancel()
    if (progress >= 0) {
      this.setFill(progress)
    } else {
      this.setFill(0.05)
      animate({
        duration: 6,
        easing: "ease-out-cubic",
        cancelSet: this.spin,
        update: (t) => this.setFill(0.05 + 0.85 * t)
      })
    }
  }

  setProgress(p: number, ghostLine?: string): void {
    this.spin.cancel()
    this.setFill(p)
    if (ghostLine) this.lineText.text = ghostLine
  }

  hideLoading(): void {
    this.hideViewfinder()
    this.spin.cancel()
    this.setFill(1)
    this.card.enabled = false
  }

  // ---- capture viewfinder: the live camera view above the card, with the capture square marked ----
  private finder: SceneObject | null = null
  private finderMat: Material | null = null
  private finderFrame: SceneObject | null = null

  /** Show a texture (live camera stream or the captured still) above the card. frac = capture square / short side; 0 hides the square. */
  showViewfinder(tex: Texture, frac: number): void {
    const w = tex.getWidth(), h = tex.getHeight()
    const H = 16, W = h > 0 ? (H * w) / h : H
    if (!this.finder) {
      this.finder = child(this.card, "Viewfinder", new vec3(0, 5.25 + 1.2 + H / 2, 0.1))
      this.finderMat = unlitMaterial(new vec4(1, 1, 1, 1), {tex})
      this.finderFrame = child(this.finder, "CaptureSquare", new vec3(0, 0, 0.05))
    }
    this.finderMat!.mainPass.baseTex = tex
    for (const v of this.finder.getComponents("Component.RenderMeshVisual")) v.destroy()
    addVisual(this.finder, planeMesh(W, H), this.finderMat!)
    const f = this.finderFrame!
    for (let i = f.getChildrenCount() - 1; i >= 0; i--) f.getChild(i).destroy()
    if (frac > 0) {
      const side = Math.min(W, H) * frac, t = 0.25
      const mat = unlitMaterial(new vec4(1, 1, 1, 0.95))
      for (const [x, y, bw, bh] of [[0, side / 2, side, t], [0, -side / 2, side, t], [-side / 2, 0, t, side], [side / 2, 0, t, side]])
        addVisual(child(f, "Edge", new vec3(x, y, 0)), boxMesh(bw, bh, 0.05), mat)
    }
    this.finder.enabled = true
  }

  hideViewfinder(): void {
    if (this.finder) this.finder.enabled = false
  }


  // ---- "Model ready" card: the captured photo as a picture card, Import, and the Generated models library ----
  private ready: SceneObject | null = null
  lastReady = ""

  /** After generation: picture card of the capture, title + line, an Import button, then the library rows. */
  showReady(title: string, line: string, thumb: Texture | null, onImport: () => void, library: LibraryItem[]): void {
    this.hideReady()
    this.card.enabled = false
    this.lastReady = title
    const W = 36, TOP = 13.5, ROW = 4.6
    const libH = library.length > 0 ? 3.4 + library.length * ROW + 0.8 : 0
    const H = TOP + libH
    const root = so(this.sceneObject, "ReadyCard", new vec3(0, -libH / 2, 0))
    this.ready = root
    roundedRect(root, "CardGlass", W, H, {color: new vec4(1, 1, 1, 0.2), radius: 2, borderColors: IRIDESCENT, borderSize: 0.18})
    const yTop = H / 2
    // picture card: white mat + the captured photo
    const pw = 12, ph = 9, px = -W / 2 + 2 + pw / 2, py = yTop - TOP / 2
    roundedRect(root, "PictureMat", pw + 0.8, ph + 0.8, {color: new vec4(1, 1, 1, 0.92), radius: 0.8, z: 0.1}).getSceneObject().getTransform().setLocalPosition(new vec3(px, py, 0.1))
    if (thumb) {
      const img = icon(root, thumb, 1, new vec3(px, py, 0.2))
      img.getSceneObject().getTransform().setLocalScale(new vec3(pw, ph, 1))
    } else icon(root, ICON_MODEL, 5, new vec3(px, py, 0.2), new vec4(0.3, 0.27, 0.33, 1))
    // badge: the model is ready
    icon(root, ICON_CHECK, 1.6, new vec3(px + pw / 2 - 0.4, py + ph / 2 - 0.4, 0.3))
    // right column
    const cx0 = px + pw / 2 + 1.6, cw = W / 2 - 1.6 - cx0, cx = cx0 + cw / 2
    const head = so(root, "Head", new vec3(cx, py + 2.9, 0.2))
    icon(head, ICON_MODEL, 2, new vec3(-cw / 2 + 1, 0, 0))
    makeText(head, title, "Subheadline", cw - 2.6, 2.6, {align: "left"}).getSceneObject().getTransform().setLocalPosition(new vec3(1.3, 0, 0.08))
    makeText(root, line, "Caption", cw, 2.4, {align: "left", color: INK2, z: 0.2, wrap: true}).getSceneObject().getTransform().setLocalPosition(new vec3(cx, py + 0.4, 0.2))
    const b = so(root, "ImportRow", new vec3(cx, py - 2.9, 0.3))
    button(b, "ImportButton", "Import into scene", cw, 3.4, () => onImport(), {icon: ICON_IMPORT, shape: "Capsule", style: "Primary"})
    // library
    if (library.length > 0) {
      let y = yTop - TOP - 1.4
      const lh = so(root, "LibraryHead", new vec3(0, y, 0.2))
      icon(lh, ICON_LIBRARY, 1.8, new vec3(-W / 2 + 3, 0, 0))
      makeText(lh, "Generated models", "Caption", W - 8, 2.4, {align: "left", color: INK2}).getSceneObject().getTransform().setLocalPosition(new vec3(1.2, 0, 0.08))
      y -= 1.2 + ROW / 2
      library.forEach((it, i) => {
        const r = so(root, "LibraryRow" + i, new vec3(0, y - i * ROW, 0.2))
        roundedRect(r, "RowGlass", W - 3, ROW - 0.6, {color: new vec4(1, 1, 1, 0.14), radius: 1})
        const tx = -W / 2 + 3.6
        roundedRect(r, "ThumbMat", 3.6, 3.2, {color: new vec4(1, 1, 1, 0.92), radius: 0.5, z: 0.05}).getSceneObject().getTransform().setLocalPosition(new vec3(tx, 0, 0.05))
        if (it.thumb) icon(r, it.thumb, 1, new vec3(tx, 0, 0.12)).getSceneObject().getTransform().setLocalScale(new vec3(3.2, 2.8, 1))
        else icon(r, ICON_MODEL, 2.2, new vec3(tx, 0, 0.12), new vec4(0.3, 0.27, 0.33, 1))
        const tw = W - 3 - 4.4 - 8.5
        const tc = tx + 2.4 + tw / 2
        makeText(r, it.name, "Caption", tw, 1.8, {align: "left", z: 0.12}).getSceneObject().getTransform().setLocalPosition(new vec3(tc, 0.75, 0.12))
        makeText(r, it.sub, "Caption", tw, 1.6, {align: "left", color: INK3, z: 0.12}).getSceneObject().getTransform().setLocalPosition(new vec3(tc, -0.85, 0.12))
        const lb = so(r, "Load", new vec3(W / 2 - 1.5 - 4, 0, 0.15))
        button(lb, "LoadButton", "Load", 6.4, 2.8, () => it.load(), {shape: "Capsule"})
      })
    }
  }

  hideReady(): void {
    if (this.ready) this.ready.destroy()
    this.ready = null
  }

  get isReadyShown(): boolean {
    return !!this.ready
  }

  get isLoading(): boolean {
    return this.card && this.card.enabled
  }

  toast(msg: string): void {
    this.lastToast = msg
    this.toastText.text = msg
    // one line up to 44 cm; longer toasts wrap to two lines in a taller pill. The text box follows the
    // pill (it stayed 26 cm wide, so long toasts shrank or ran past the glass)
    const oneLine = msg.length * 0.34 + 5
    const w = Math.min(44, Math.max(14, oneLine))
    const h = oneLine > 44 ? 5.4 : 3.4
    this.toastBg.size = new vec2(w, h)
    this.toastText.horizontalOverflow = oneLine > 44 ? HorizontalOverflow.Wrap : HorizontalOverflow.Shrink
    this.toastText.verticalOverflow = VerticalOverflow.Shrink
    this.toastText.layoutRect = Rect.create(-(w - 3.6) / 2, (w - 3.6) / 2, -(h - 0.6) / 2, (h - 0.6) / 2)
    this.toastText.getSceneObject().getTransform().setLocalPosition(new vec3(1, 0, 0.12))
    const ic = this.toastRoot.getChild(1)
    if (ic) ic.getTransform().setLocalPosition(new vec3(-w / 2 + 1.6, 0, 0.12))
    this.toastRoot.enabled = true
    this.toastTimer.reset(this.toastSeconds)
  }
}
