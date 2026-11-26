/**
 * SpecsFXEditBarUI — the edit toolbar, one glass bar with the editor controls a Blender / Unity /
 * After Effects user looks for first:
 *
 *   status line   ("Undid: move Product")
 *   [Undo] [Redo] [Duplicate] [Delete] [Shading]
 *   [Outliner] [Panels] [Guide] [Clean take]
 *
 * Big capsule targets (7.4 × 3.3 cm) for pinching at arm's length. Toggle buttons show their
 * state with a yellow label (on) or white (off), the same as the real-world toolbar.
 *
 * Passive view: built at runtime by SpecsFXEditor; taps flow out through onAction.
 */
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {FlexAlign, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {button, flexBox, flexChild, hex, makeText, roundedRect, so} from "./SpecsFXKitUI"

const ICONS: {[k: string]: Texture} = {
  undo: requireAsset("../../Icons/undo.png") as Texture,
  redo: requireAsset("../../Icons/redo.png") as Texture,
  duplicate: requireAsset("../../Icons/content_copy.png") as Texture,
  delete: requireAsset("../../Icons/delete.png") as Texture,
  shading: requireAsset("../../Icons/deployed_code.png") as Texture,
  outliner: requireAsset("../../Icons/account_tree.png") as Texture,
  panels: requireAsset("../../Icons/dashboard.png") as Texture,
  guide: requireAsset("../../Icons/sentiment_satisfied.png") as Texture,
  clean: requireAsset("../../Icons/hide_source.png") as Texture
}

export type EditAction = "undo" | "redo" | "duplicate" | "delete" | "shading" | "outliner" | "panels" | "guide" | "clean"

const W = 40
const BTN_W = 7.4
const BTN_H = 3.3

export class SpecsFXEditBarUI {
  readonly root: SceneObject
  private status: Text
  private buttons: {[k: string]: Button} = {}
  private labels: {[k: string]: Text} = {}
  onAction: (a: EditAction) => void = () => {}

  constructor(parent: SceneObject) {
    this.root = so(parent, "Window_EditBar")
    this.root.createComponent("Component.Canvas")
    const H = 13.4
    roundedRect(this.root, "EditBar_BG", W + 1.6, H, {colors: ["#ffffff", "#e9dcff", "#d6f5ff"], alpha: 0.22, radius: 1.6, borderColors: ["#ffd1ec", "#c9b8ff", "#b8ecff", "#fff6c2"], z: -0.2})
    const col = flexBox(this.root, "EditBar_Col", "col", W, H - 0.6, {gap: 0.6, justify: FlexJustify.Center, align: FlexAlign.Center})
    this.status = makeText(flexChild(col, "StatusCell", W, 2.6), "Edit · pinch an object, then a tool", "Subheadline", W, 2.6)
    const row = (name: string, items: [EditAction, string][]) => {
      const r = flexBox(flexChild(col, name + "Cell", W, BTN_H + 0.2), name, "row", W, BTN_H + 0.2, {gap: 0.5, justify: FlexJustify.Center, align: FlexAlign.Center})
      for (const it of items) {
        const b = button(flexChild(r, "Cell_" + it[0], BTN_W, BTN_H), "Btn_Edit_" + it[0], it[1], BTN_W, BTN_H, () => this.onAction(it[0]), {
          shape: "Capsule",
          icon: ICONS[it[0]],
          role: "Caption",
          iconSize: 1.7
        })
        this.buttons[it[0]] = b
        for (let i = 0; i < b.getSceneObject().getChildrenCount(); i++) {
          const t = b.getSceneObject().getChild(i).getComponent("Component.Text") as Text
          if (t) this.labels[it[0]] = t
        }
      }
    }
    row("EditBar_Edit", [["undo", "Undo"], ["redo", "Redo"], ["duplicate", "Copy"], ["delete", "Delete"], ["shading", "Lit"]])
    row("EditBar_View", [["outliner", "Outliner"], ["panels", "Panels"], ["guide", "Guide"], ["clean", "Clean"]])
  }

  setVisible(on: boolean): void {
    this.root.enabled = on
  }

  get visible(): boolean {
    return this.root.enabled
  }

  setStatus(s: string): void {
    if (this.status) this.status.text = s
  }

  get statusText(): string {
    return this.status ? this.status.text : ""
  }

  /** Reflect editor state on the buttons. */
  setState(s: {canUndo: boolean; canRedo: boolean; shading: string; outliner: boolean; panels: boolean; guide: boolean; clean: boolean}): void {
    const on = hex("#fff3a0"), off = new vec4(1, 1, 1, 1), dim = new vec4(1, 1, 1, 0.45)
    const set = (k: string, c: vec4, txt?: string) => {
      const t = this.labels[k]
      if (!t) return
      t.textFill.color = c
      if (txt !== undefined) t.text = txt
    }
    set("undo", s.canUndo ? off : dim)
    set("redo", s.canRedo ? off : dim)
    set("shading", s.shading === "rendered" ? off : on, s.shading === "rendered" ? "Lit" : s.shading === "solid" ? "Solid" : "Wire")
    set("outliner", s.outliner ? on : off)
    set("panels", s.panels ? on : off)
    set("guide", s.guide ? on : off)
    set("clean", s.clean ? on : off)
  }

  buttonObject(a: EditAction): SceneObject | null {
    const b = this.buttons[a]
    return b ? b.getSceneObject() : null
  }
}
