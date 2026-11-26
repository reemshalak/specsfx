/**
 * SpecsFXOutlinerUI — a scene list like Blender's Outliner / Unity's Hierarchy / AE's layer panel:
 * one row per object with its name (pinch = select), an eye (show / hide) and a lock.
 *
 * Fixed row slots are built once (UI Kit buttons are costly to rebuild); setRows() only updates
 * names, icons and which slots show. The selected row's name is yellow.
 *
 * Passive view: built at runtime by SpecsFXEditor; taps flow out through the callbacks.
 */
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {FlexAlign, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {button, flexBox, flexChild, hex, makeText, roundedRect, so} from "./SpecsFXKitUI"

const ICON_EYE = requireAsset("../../Icons/visibility.png") as Texture
const ICON_EYE_OFF = requireAsset("../../Icons/visibility_off.png") as Texture
const ICON_LOCK = requireAsset("../../Icons/lock.png") as Texture
const ICON_UNLOCK = requireAsset("../../Icons/lock_open.png") as Texture

export interface OutlinerRow {
  id: string
  name: string
  selected: boolean
  visible: boolean
  locked: boolean
}

export const OUTLINER_SLOTS = 12
const W = 26
const ROW_H = 3
const NAME_W = 17.6

interface Slot {
  cell: SceneObject
  name: Button
  nameText: Text | null
  eye: Button
  eyeImg: Image | null
  lock: Button
  lockImg: Image | null
  id: string
}

function findIn<T extends Component>(o: SceneObject, type: string): T | null {
  for (let i = 0; i < o.getChildrenCount(); i++) {
    const c = o.getChild(i).getComponent(type as any) as T
    if (c) return c
  }
  return null
}

export class SpecsFXOutlinerUI {
  readonly root: SceneObject
  private slots: Slot[] = []
  private rows: OutlinerRow[] = []
  onSelect: (id: string) => void = () => {}
  onEye: (id: string) => void = () => {}
  onLock: (id: string) => void = () => {}

  constructor(parent: SceneObject) {
    this.root = so(parent, "Window_Outliner")
    this.root.createComponent("Component.Canvas")
    const H = 4 + OUTLINER_SLOTS * (ROW_H + 0.4) + 1
    roundedRect(this.root, "Outliner_BG", W + 1.6, H, {colors: ["#ffffff", "#e9dcff", "#d6f5ff"], alpha: 0.22, radius: 1.6, borderColors: ["#ffd1ec", "#c9b8ff", "#b8ecff", "#fff6c2"], z: -0.2})
    const col = flexBox(this.root, "Outliner_Col", "col", W, H - 1, {gap: 0.4, justify: FlexJustify.Start, align: FlexAlign.Center})
    makeText(flexChild(col, "Title", W, 3.2), "Outliner", "Headline2", W, 3.2, {align: "left"})
    for (let i = 0; i < OUTLINER_SLOTS; i++) {
      const cell = flexChild(col, "Row" + i, W, ROW_H)
      const r = flexBox(cell, "RowBox" + i, "row", W, ROW_H, {gap: 0.5, justify: FlexJustify.Start, align: FlexAlign.Center})
      const slot: Slot = {cell, id: ""} as Slot
      slot.name = button(flexChild(r, "NameCell", NAME_W, ROW_H), "Btn_Outliner_Name" + i, "Object", NAME_W, ROW_H, () => this.onSelect(slot.id), {style: "Ghost", role: "Caption"})
      slot.nameText = findIn<Text>(slot.name.getSceneObject(), "Component.Text")
      if (slot.nameText) slot.nameText.horizontalAlignment = HorizontalAlignment.Left
      slot.eye = button(flexChild(r, "EyeCell", ROW_H, ROW_H), "Btn_Outliner_Eye" + i, "", ROW_H, ROW_H, () => this.onEye(slot.id), {shape: "Round", style: "Ghost", icon: ICON_EYE, iconSize: 1.7})
      slot.eyeImg = findIn<Image>(slot.eye.getSceneObject(), "Component.Image")
      slot.lock = button(flexChild(r, "LockCell", ROW_H, ROW_H), "Btn_Outliner_Lock" + i, "", ROW_H, ROW_H, () => this.onLock(slot.id), {shape: "Round", style: "Ghost", icon: ICON_UNLOCK, iconSize: 1.6})
      slot.lockImg = findIn<Image>(slot.lock.getSceneObject(), "Component.Image")
      this.slots.push(slot)
    }
    this.root.enabled = false
  }

  setVisible(on: boolean): void {
    this.root.enabled = on
  }

  get visible(): boolean {
    return this.root.enabled
  }

  get currentRows(): OutlinerRow[] {
    return this.rows
  }

  /** Row slot buttons for tests: "name" | "eye" | "lock". */
  slotButton(i: number, part: "name" | "eye" | "lock"): SceneObject | null {
    const s = this.slots[i]
    if (!s) return null
    return (part === "name" ? s.name : part === "eye" ? s.eye : s.lock).getSceneObject()
  }

  setRows(rows: OutlinerRow[]): void {
    this.rows = rows.slice(0, OUTLINER_SLOTS)
    const sel = hex("#fff3a0"), ink = new vec4(1, 1, 1, 1), faint = new vec4(1, 1, 1, 0.45)
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i]
      const r = this.rows[i]
      s.cell.enabled = !!r
      if (!r) continue
      s.id = r.id
      if (s.nameText) {
        s.nameText.text = (r.selected ? "▸ " : "  ") + r.name
        s.nameText.textFill.color = r.selected ? sel : r.visible ? ink : faint
      }
      if (s.eyeImg) {
        s.eyeImg.mainMaterial.mainPass.baseTex = r.visible ? ICON_EYE : ICON_EYE_OFF
        s.eyeImg.mainMaterial.mainPass.baseColor = r.visible ? ink : faint
      }
      if (s.lockImg) {
        s.lockImg.mainMaterial.mainPass.baseTex = r.locked ? ICON_LOCK : ICON_UNLOCK
        s.lockImg.mainMaterial.mainPass.baseColor = r.locked ? hex("#ff8fb8") : faint
      }
    }
  }
}
