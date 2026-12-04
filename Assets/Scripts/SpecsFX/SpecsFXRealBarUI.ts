/**
 * SpecsFXRealBarUI — the compact real-world toolbar. In real world the room is the set, so the
 * big studio windows stay hidden and this one small glass bar floats between you and the product:
 *
 *   status line  ("Product selected · drag an arrow to move")
 *   [Move] [Rotate] [Scale] [1:1] [Giant]
 *   [Key] [Effects] [Timeline] [Record] [Windows]
 * 1:1 = life size (a real 12 cm can); Giant = the CGI-ad look (8× life).
 *
 * Move / Rotate / Scale pick which gizmo handles show (like W / E / R in Unity). Effects, Timeline
 * and Studio open the studio windows only when you ask for them.
 *
 * Passive view: built at runtime by SpecsFXApp; taps flow out through the callbacks.
 */
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {FlexAlign, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {button, flexBox, flexChild, hex, makeText, roundedRect, so} from "./SpecsFXKitUI"

const ICON_MOVE = requireAsset("../../Icons/open_with.png") as Texture
const ICON_ROTATE = requireAsset("../../Icons/3d_rotation.png") as Texture
const ICON_SCALE = requireAsset("../../Icons/open_in_full.png") as Texture
const ICON_KEY = requireAsset("../../Icons/diamond.png") as Texture
const ICON_FX = requireAsset("../../Icons/stars_2.png") as Texture
const ICON_TIMELINE = requireAsset("../../Icons/view_timeline.png") as Texture
const ICON_REC = requireAsset("../../Icons/fiber_manual_record.png") as Texture
const ICON_STUDIO = requireAsset("../../Icons/dashboard.png") as Texture
const ICON_LIFE = requireAsset("../../Icons/straighten.png") as Texture
const ICON_GIANT = requireAsset("../../Icons/zoom_out_map.png") as Texture

export type RealBarAction = "move" | "rotate" | "scale" | "life" | "giant" | "key" | "effects" | "timeline" | "record" | "studio"

const W = 40
const BTN_W = 7.4
const BTN_H = 3.3

export class SpecsFXRealBarUI {
  readonly root: SceneObject
  private status: Text
  private buttons: {[k: string]: Button} = {}
  private labels: {[k: string]: Text} = {}
  onAction: (a: RealBarAction) => void = () => {}
  /** floating "Pinch to place here" label used beside the floor reticle */
  readonly placeLabel: SceneObject

  constructor(parent: SceneObject) {
    this.root = so(parent, "Window_RealBar")
    this.root.createComponent("Component.Canvas")
    const H = 13.4
    roundedRect(this.root, "RealBar_BG", W + 1.6, H, {colors: ["#5a4a8a", "#3d5f8a"], alpha: 0.55, radius: 1.6, borderColors: ["#ffd1ec", "#b8ecff"], z: -0.2})
    const col = flexBox(this.root, "RealBar_Col", "col", W, H - 0.6, {gap: 0.6, justify: FlexJustify.Center, align: FlexAlign.Center})
    this.status = makeText(flexChild(col, "StatusCell", W, 2.6), "Pinch your product to select it", "Subheadline", W, 2.6)
    const row = (name: string, items: [RealBarAction, string, Texture][]) => {
      const r = flexBox(flexChild(col, name + "Cell", W, BTN_H + 0.2), name, "row", W, BTN_H + 0.2, {gap: 0.5, justify: FlexJustify.Center, align: FlexAlign.Center})
      for (const it of items) {
        const b = button(flexChild(r, "Cell_" + it[0], BTN_W, BTN_H), "Btn_Real_" + it[0], it[1], BTN_W, BTN_H, () => this.onAction(it[0]), {
          shape: "Capsule",
          icon: it[2],
          role: "Callout",
          iconSize: 1.7
        })
        this.buttons[it[0]] = b
        const t = this.findText(b.getSceneObject())
        if (t) this.labels[it[0]] = t
      }
    }
    row("RealBar_Tools", [["move", "Move", ICON_MOVE], ["rotate", "Rotate", ICON_ROTATE], ["scale", "Scale", ICON_SCALE], ["life", "1:1", ICON_LIFE], ["giant", "Giant", ICON_GIANT]])
    row("RealBar_Shot", [["key", "Keyframe", ICON_KEY], ["effects", "Effects", ICON_FX], ["timeline", "Timeline", ICON_TIMELINE], ["record", "Record take", ICON_REC], ["studio", "Windows", ICON_STUDIO]])
    this.root.enabled = false
    this.placeLabel = global.scene.createSceneObject("RealHint_Label")
    this.placeLabel.createComponent("Component.Canvas")
    roundedRect(this.placeLabel, "Label_BG", 22, 4.4, {colors: ["#5a4a8a", "#3d5f8a"], alpha: 0.6, radius: 2.2, borderColors: ["#ffd1ec", "#b8ecff"], z: -0.1})
    makeText(this.placeLabel, "Pinch to place it here", "Title1", 21, 4)
    this.placeLabel.enabled = false
  }

  private findText(o: SceneObject): Text | null {
    for (let i = 0; i < o.getChildrenCount(); i++) {
      const t = o.getChild(i).getComponent("Component.Text") as Text
      if (t) return t
    }
    return null
  }

  setVisible(on: boolean): void {
    this.root.enabled = on
  }

  setStatus(s: string): void {
    if (this.status) this.status.text = s
  }

  /** Highlight the active gizmo tool (yellow label) and the windows that are open. */
  setActive(tool: string, open: {effects: boolean; timeline: boolean; studio: boolean}, recording: boolean): void {
    const on = hex("#fff3a0"), off = new vec4(1, 1, 1, 1)
    for (const k of ["move", "rotate", "scale"]) if (this.labels[k]) this.labels[k].textFill.color = k === tool ? on : off
    if (this.labels.effects) this.labels.effects.textFill.color = open.effects ? on : off
    if (this.labels.timeline) this.labels.timeline.textFill.color = open.timeline ? on : off
    if (this.labels.studio) this.labels.studio.textFill.color = open.studio ? on : off
    if (this.labels.record) {
      this.labels.record.text = recording ? "REC…" : "Record take"
      this.labels.record.textFill.color = recording ? hex("#ff6b7a") : off
    }
  }

  buttonObject(a: RealBarAction): SceneObject | null {
    const b = this.buttons[a]
    return b ? b.getSceneObject() : null
  }
}
