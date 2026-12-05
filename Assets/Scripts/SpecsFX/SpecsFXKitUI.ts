/**
 * SpecsFXKitUI — shared UIKit composition helpers for every SpecsFX *UI.ts
 * module: type scale (calibrated for ~65 cm windows), Frame windows,
 * FlexLayout boxes/children, Buttons with width-budgeted labels and icons,
 * Sliders, Switches, iridescent RoundedRectangles and icon Images.
 *
 * Owns: how SpecsFX UI looks (light glass, white text, iridescent accents,
 * Snap yellow only as a tiny highlight). Must not: hold app state.
 * Only UI modules import this file (Hard Rule 3: UIKit lives in *UI.ts).
 */
import "./SpecsFXTheme"
import {FlexLayout} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexAlign, FlexDirection, FlexJustify, FlexWrap} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {Frame} from "SpectaclesUIKit.lspkg/Scripts/Components/Frame/Frame"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {Slider} from "SpectaclesUIKit.lspkg/Scripts/Components/Slider/Slider"
import {Switch} from "SpectaclesUIKit.lspkg/Scripts/Components/Switch/Switch"
import {RoundedRectangle, GradientParameters} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {Interactor} from "SpectaclesInteractionKit.lspkg/Core/Interactor/Interactor"

const imageMaterial = requireAsset("../../Materials/ImageMaterial.mat") as Material

// ── Type scale — single source of truth (patterns.md → Typography), calibrated per distance
const FONT_SIZE_SCALE = 1.0
export type TextRole =
  | "Title1" | "Title2" | "HeadlineXL" | "Headline1" | "Headline2"
  | "Subheadline" | "Button" | "Callout" | "Body" | "Caption"
const TYPE_SCALE: Record<TextRole, {size: number; weight: number}> = {
  Title1: {size: 105, weight: 700}, Title2: {size: 93, weight: 700},
  HeadlineXL: {size: 62, weight: 700}, Headline1: {size: 54, weight: 700},
  Headline2: {size: 48, weight: 700}, Subheadline: {size: 41, weight: 700},
  Button: {size: 39, weight: 500}, Callout: {size: 39, weight: 700},
  Body: {size: 39, weight: 500}, Caption: {size: 38, weight: 500}
}
/** SpecsFX windows float ~65 cm from the user (brief: "about 70 cm"). */
export const UI_DIST = 65
export function roleSize(role: TextRole, distanceCm: number = UI_DIST): number {
  return TYPE_SCALE[role].size * FONT_SIZE_SCALE * (distanceCm / 110)
}
export function applyTextRole(t: Text, role: TextRole, distanceCm: number = UI_DIST): void {
  t.size = roleSize(role, distanceCm)
  ;(t as Text & {weight?: number}).weight = TYPE_SCALE[role].weight
}

// ── Palette (light glass, white ink, iridescent accents, Snap yellow as a tiny highlight)
export const INK = new vec4(1, 1, 1, 1)
export const INK2 = new vec4(1, 1, 1, 0.82)
export const INK3 = new vec4(1, 1, 1, 0.6)
export const ON_LIGHT = new vec4(0.17, 0.145, 0.19, 1)
export const SNAP_YELLOW = new vec4(1, 0.988, 0, 1)
export const IRIDESCENT = ["#ffd1ec", "#d9ccff", "#b8ecff", "#fff8b0"]

export const LABEL_Z = 0.08
export const CONTENT_Z = 0.6
export const LAYOUT_Z = 0.02
/** labels draw after the glass, plates and pictures (render order 0): with the default order the transparent sort
 *  could draw a window's glass over its text, so chip / tile labels vanished one by one (seen from a stepped-back eye) */
export const TEXT_RENDER_ORDER = 1

export function hex(h: string, a: number = 1): vec4 {
  const s = h.replace("#", "")
  return new vec4(parseInt(s.substring(0, 2), 16) / 255, parseInt(s.substring(2, 4), 16) / 255, parseInt(s.substring(4, 6), 16) / 255, a)
}

export function so(parent: SceneObject, name: string, pos?: vec3): SceneObject {
  const o = global.scene.createSceneObject(name)
  o.setParent(parent)
  if (pos) o.getTransform().setLocalPosition(pos)
  return o
}

export interface TextOpts {
  align?: "left" | "center" | "right"
  color?: vec4
  wrap?: boolean
  z?: number
  vAlign?: "top" | "center"
}

/** Raw Text sized to an explicit rect (the canonical row/label helper). */
export function makeText(parent: SceneObject, str: string, role: TextRole, w: number, h: number, opts?: TextOpts): Text {
  const o = so(parent, "Text", new vec3(0, 0, opts?.z ?? LABEL_Z))
  const t = o.createComponent("Component.Text") as Text
  t.text = str
  t.depthTest = true
  t.setRenderOrder(TEXT_RENDER_ORDER)
  applyTextRole(t, role)
  const a = opts?.align ?? "center"
  t.horizontalAlignment = a === "left" ? HorizontalAlignment.Left : a === "right" ? HorizontalAlignment.Right : HorizontalAlignment.Center
  t.verticalAlignment = opts?.vAlign === "top" ? VerticalAlignment.Top : VerticalAlignment.Center
  // every string stays inside its box: one-liners shrink only when too wide, wrapped text shrinks only
  // when its lines outgrow the height (vertical Shrink on one-liners shrank every label: boxes are tight)
  t.horizontalOverflow = opts?.wrap ? HorizontalOverflow.Wrap : HorizontalOverflow.Shrink
  t.verticalOverflow = opts?.wrap ? VerticalOverflow.Shrink : VerticalOverflow.Overflow
  t.layoutRect = Rect.create(-w / 2, w / 2, -h / 2, h / 2)
  t.textFill.color = opts?.color ?? INK
  // gentle shadow for readability over the room
  try {
    t.dropshadowSettings.enabled = true
    t.dropshadowSettings.fill.color = new vec4(0.16, 0.1, 0.05, 0.45)
    t.dropshadowSettings.offset = new vec2(0.03, -0.03)
  } catch (e) {
    // dropshadow not available on this runtime — text stays readable without it
  }
  return t
}

export interface FlexOpts {
  gap?: number
  padX?: number
  padY?: number
  justify?: FlexJustify
  align?: FlexAlign
  wrap?: boolean
}

/** A FlexLayout container (also a FlexItem of its parent). */
export function flexBox(parent: SceneObject, name: string, dir: "row" | "col", w: number, h: number, opts?: FlexOpts): SceneObject {
  const c = so(parent, name, new vec3(0, 0, LAYOUT_Z))
  const layout = c.createComponent(FlexLayout.getTypeName()) as FlexLayout
  // children are registered explicitly (in creation order) via addItems
  layout.autoDiscoverItemsOnStart = false
  const item = c.createComponent(FlexItem.getTypeName()) as FlexItem
  if (w > 0) item.overrideWidth = w
  if (h > 0) item.overrideHeight = h
  item.flexShrink = 0
  const direction = dir === "row" ? FlexDirection.Row : FlexDirection.Column
  const configure = () => {
    layout.width = w
    layout.height = h
    layout.direction = direction
    if (direction === FlexDirection.Row) layout.columnGap = opts?.gap ?? 0
    else layout.rowGap = opts?.gap ?? 0
    if (opts?.wrap) {
      layout.wrap = FlexWrap.Wrap
      layout.rowGap = opts?.gap ?? 0
      layout.columnGap = opts?.gap ?? 0
    }
    layout.paddingTop = opts?.padY ?? 0
    layout.paddingBottom = opts?.padY ?? 0
    layout.paddingLeft = opts?.padX ?? 0
    layout.paddingRight = opts?.padX ?? 0
    layout.justifyContent = opts?.justify ?? FlexJustify.Start
    layout.alignItems = opts?.align ?? FlexAlign.Center
  }
  configure()
  layout.onInitialized.add(configure)
  const parentLayout = parent.getComponent(FlexLayout.getTypeName()) as FlexLayout | null
  if (parentLayout) parentLayout.addItems([item])
  return c
}

/** A fixed-size child cell of a FlexLayout; build content inside it at local origin. */
export function flexChild(parent: SceneObject, name: string, w: number, h: number, grow: number = 0): SceneObject {
  const c = so(parent, name, new vec3(0, 0, LAYOUT_Z))
  const item = c.createComponent(FlexItem.getTypeName()) as FlexItem
  if (w > 0) item.overrideWidth = w
  if (h > 0) item.overrideHeight = h
  item.flexGrow = grow
  item.flexShrink = 0
  const parentLayout = parent.getComponent(FlexLayout.getTypeName()) as FlexLayout | null
  if (parentLayout) parentLayout.addItems([item])
  return c
}

/** Movable glass window (UIKit Frame). `onReady` receives the content host (already lifted +0.6 cm). */
export function frameWindow(root: SceneObject, w: number, h: number, onReady: (content: SceneObject, frame: Frame) => void): Frame {
  if (!root.getComponent("Component.Canvas")) root.createComponent("Component.Canvas")
  const frame = root.createComponent(Frame.getTypeName()) as Frame
  frame.autoShowHide = false
  frame.autoScaleContent = false
  frame.allowScaling = false
  frame.onInitialized.add(() => {
    frame.innerSize = new vec2(w, h)
    frame.padding = new vec2(1.2, 1.2)
    const host = frame.contentTransform.getSceneObject()
    // Light frosted glass (brief: no dark heavy UI): hide the default dark frame body and draw a
    // translucent lilac-white glass with an iridescent edge. Frame keeps drag/billboard behaviour.
    try {
      frame.frameVisual.setEnabled(false)
    } catch (e) {
      // older UIKit: keep the default body
    }
    roundedRect(host, "GlassTint", w + 2.4, h + 2.4, {colors: ["#b9a9c9", "#8f84a6", "#7f93a8"], alpha: 0.55, radius: 2.4, borderColors: IRIDESCENT, borderSize: 0.2, z: 0.3})
    const content = so(host, "Content", new vec3(0, 0, CONTENT_Z))
    onReady(content, frame)
  })
  return frame
}

export interface ButtonOpts {
  icon?: Texture
  shape?: "Rectangle" | "Capsule" | "Round"
  style?: string
  toggle?: boolean
  role?: TextRole
  labelColor?: vec4
  iconSize?: number
  wrap?: boolean
}

/** UIKit Button with a width-budgeted raw-Text label (and optional leading icon). */
export function button(parent: SceneObject, name: string, label: string, w: number, h: number, onClick: () => void, opts?: ButtonOpts): Button {
  const o = so(parent, name)
  const btn = o.createComponent(Button.getTypeName()) as Button
  if (opts?.shape || opts?.style) {
    btn.setVariant({theme: "SnapOS2", shape: opts?.shape ?? "Rectangle", style: opts?.style ?? "PrimaryNeutral"})
  }
  if (opts?.toggle) btn.setIsToggleable(true)
  btn.size = new vec3(w, h, 1)
  btn.onInitialized.add(() => {
    btn.size = new vec3(w, h, 1)
  })
  const iconSize = opts?.iconSize ?? Math.min(h * 0.6, 2.2)
  if (opts?.icon && label.length === 0) {
    icon(o, opts.icon, iconSize, new vec3(0, 0, LABEL_Z))
  } else if (opts?.icon) {
    const textW = w - iconSize - 1.2
    const groupW = Math.min(w - 0.6, iconSize + 0.5 + label.length * roleSize(opts?.role ?? "Button") * 0.0125 + 0.4)
    const left = -groupW / 2
    icon(o, opts.icon, iconSize, new vec3(left + iconSize / 2, 0, LABEL_Z))
    const t = makeText(o, label, opts?.role ?? "Button", textW, h, {align: "left", color: opts?.labelColor})
    t.getSceneObject().getTransform().setLocalPosition(new vec3(left + iconSize + 0.5 + textW / 2, 0, LABEL_Z))
  } else if (label.length > 0) {
    makeText(o, label, opts?.role ?? "Button", w - 0.5, h, {color: opts?.labelColor})
  }
  btn.onTriggerUp.add(() => onClick())
  return btn
}

/** UIKit Slider (size set before init — see gotchas). Value is 0..1. */
export function slider(parent: SceneObject, name: string, w: number, h: number, value01: number, onChange: (v: number) => void): Slider {
  const o = so(parent, name, new vec3(0, 0, LABEL_Z))
  const s = o.createComponent(Slider.getTypeName()) as Slider
  s.size = new vec3(w, h, 1)
  s.currentValue = Math.max(0, Math.min(1, value01))
  s.onValueChange.add((v: number) => onChange(v))
  return s
}

/** UIKit Switch (toggle). */
export function toggleSwitch(parent: SceneObject, name: string, initial: boolean, onChange: (on: boolean) => void): Switch {
  const o = so(parent, name, new vec3(0, 0, LABEL_Z))
  const sw = o.createComponent(Switch.getTypeName()) as Switch
  ;(sw as any)._size = new vec3(4.2, 2.1, 1)
  sw.initialize()
  sw.isOn = initial
  sw.onFinished.add((on: boolean) => onChange(on))
  return sw
}

/** UIKit RoundedRectangle — solid colour, or a soft multi-stop (iridescent) gradient, optional border. */
export function roundedRect(
  parent: SceneObject,
  name: string,
  w: number,
  h: number,
  opts: {colors?: string[]; color?: vec4; radius?: number; borderColors?: string[]; borderSize?: number; alpha?: number; z?: number}
): RoundedRectangle {
  const o = so(parent, name, new vec3(0, 0, opts.z ?? 0))
  const rr = o.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
  rr.size = new vec2(w, h)
  rr.initialize()
  // translucent glass needs premultiplied blending (same as UIKit BackPlate)
  rr.renderMeshVisual.mainPass.blendMode = BlendMode.PremultipliedAlphaAuto
  rr.cornerRadius = opts.radius ?? Math.min(w, h) / 2
  const a = opts.alpha ?? 1
  if (opts.colors && opts.colors.length >= 2) {
    rr.gradient = true
    rr.setBackgroundGradient(gradientFrom(opts.colors, a))
  } else {
    rr.gradient = false
    rr.backgroundColor = premul(opts.color ?? new vec4(1, 1, 1, 0.2))
  }
  if (opts.borderColors && opts.borderColors.length >= 2) {
    rr.border = true
    rr.borderSize = opts.borderSize ?? 0.18
    rr.borderType = "Gradient"
    rr.setBorderGradient(gradientFrom(opts.borderColors, 1))
  }
  return rr
}

/**
 * A picture that keeps its aspect: it covers a w x h rounded rect (centre crop, like CSS object-fit: cover) and is
 * clipped to the rect's rounded corners, so nothing pokes out of a pill / card frame.
 */
export function coverPicture(parent: SceneObject, name: string, tex: Texture, w: number, h: number, radius: number, z: number = 0.05): RoundedRectangle {
  const o = so(parent, name, new vec3(0, 0, z))
  const rr = o.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
  rr.size = new vec2(w, h)
  rr.initialize()
  rr.renderMeshVisual.mainPass.blendMode = BlendMode.PremultipliedAlphaAuto
  rr.cornerRadius = radius
  rr.gradient = false
  rr.backgroundColor = new vec4(1, 1, 1, 1)
  rr.useTexture = true
  rr.texture = tex
  // wider than the box -> fill the height and crop the sides; taller -> fill the width and crop top / bottom
  const texAspect = tex.control.getAspect()
  rr.textureMode = texAspect > w / h ? "Fill Height" : "Fill Width"
  rr.textureWrap = "None"
  return rr
}

/** Premultiply a straight-alpha colour (UIKit rounded rects blend premultiplied). */
export function premul(c: vec4): vec4 {
  return new vec4(c.x * c.w, c.y * c.w, c.z * c.w, c.w)
}

export function gradientFrom(colors: string[], alpha: number): GradientParameters {
  const p: GradientParameters = {enabled: true, type: "Linear", start: new vec2(-1, 1), end: new vec2(1, -1)}
  const n = Math.min(colors.length, 7)
  const stops: any = p
  for (let i = 0; i < n; i++) {
    stops["stop" + i] = {enabled: true, color: premul(hex(colors[i], alpha)), percent: n === 1 ? 0 : i / (n - 1)}
  }
  return p
}

/** Icon image (Component.Image + cloned ImageMaterial; depth-test on, depth-write off). */
export function icon(parent: SceneObject, tex: Texture, size: number, pos?: vec3, color?: vec4): Image {
  const o = so(parent, "Icon", pos ?? new vec3(0, 0, LABEL_Z))
  const img = o.createComponent("Component.Image") as Image
  const mat = imageMaterial.clone()
  mat.mainPass.baseTex = tex
  mat.mainPass.depthTest = true
  mat.mainPass.depthWrite = false
  if (color) mat.mainPass.baseColor = color
  img.clearMaterials()
  img.addMaterial(mat)
  o.getTransform().setLocalScale(new vec3(size, size, 1))
  return img
}

/** Intersect an interactor ray with the z=0 plane of `t`; returns the local hit point (cm) or null. */
export function rayToLocal(interactor: Interactor | null, t: Transform): vec3 | null {
  if (!interactor) return null
  const o = interactor.startPoint
  const d = interactor.direction
  if (!o || !d) return null
  const inv = t.getInvertedWorldTransform()
  const lo = inv.multiplyPoint(o)
  const ld = inv.multiplyDirection(d)
  if (Math.abs(ld.z) < 1e-5) return null
  const k = -lo.z / ld.z
  if (k < 0) return null
  return lo.add(ld.uniformScale(k))
}

export interface StackLine {
  text: string
  role: TextRole
  h: number
  color?: vec4
  align?: "left" | "center" | "right"
  icon?: Texture
  iconSize?: number
  wrap?: boolean
}

/**
 * A FlexLayout column of lines (icons and/or texts) drawn on top of a card or
 * button face. Lines are placed by the layout — never by hand-picked Y offsets.
 * Returns the Text components in order (null for icon lines).
 */
export function stack(parent: SceneObject, w: number, h: number, lines: StackLine[], gap: number = 0.3, z: number = 0.15): (Text | null)[] {
  const col = flexBox(parent, "Stack", "col", w, h, {gap, justify: FlexJustify.Center, align: FlexAlign.Center})
  col.getTransform().setLocalPosition(new vec3(0, 0, z))
  const out: (Text | null)[] = []
  for (const l of lines) {
    const cell = flexChild(col, "Line", w, l.h)
    if (l.icon) {
      icon(cell, l.icon, l.iconSize ?? l.h)
      out.push(null)
    } else {
      out.push(makeText(cell, l.text, l.role, w, l.h, {align: l.align, color: l.color, wrap: l.wrap}))
    }
  }
  return out
}
