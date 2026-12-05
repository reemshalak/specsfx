/**
 * SpecsFXTheme — retints UI Kit (SnapOS 2) button states to the SpecsFX glass look.
 * The stock hover / pressed / toggled fills are near-white or Snap yellow, which wash out against the
 * light frosted windows. This replaces them with translucent iridescent glass (lilac → aqua hover,
 * pink → lilac pressed/toggled) and swaps the yellow Primary fill for a pastel gradient.
 * Capsule and Round buttons share ButtonParameters, so patching it covers every button shape.
 * Hover never covers content: the stock states push the plate 1 cm (hover) / 0.5 cm (press) towards the viewer, in
 * front of a tile's image / icon / label. Plates stay flat here; hover shows as the bright border, the tint and a
 * 1.04 scale-up of the plate behind the content.
 * Applied once at module load, before any button is created.
 */
import {ButtonParameters} from "SpectaclesUIKit.lspkg/Scripts/Themes/SnapOS-2.0/Styles/ButtonParameters"
import {GradientParameters} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"

function hex(h: string, a: number): vec4 {
  const n = parseInt(h.replace("#", ""), 16)
  return new vec4(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a)
}

function grad(c0: string, a0: number, c1: string, a1: number): GradientParameters {
  return {
    enabled: true,
    type: "Linear",
    start: new vec2(-0.7, 1),
    end: new vec2(0.7, -1),
    stop0: {percent: 0, color: hex(c0, a0)},
    stop1: {percent: 1, color: hex(c1, a1)}
  } as GradientParameters
}

const HOVER_BG = grad("#6f52d9", 0.62, "#2c86b8", 0.56)
const HOVER_BORDER = grad("#ffd1ec", 0.95, "#b8ecff", 0.95)
const PRESS_BG = grad("#e06aa8", 0.5, "#8b6cf0", 0.48)
const PRESS_BORDER = grad("#ffffff", 0.9, "#ffd1ec", 0.9)
const CLEAR = grad("#ffffff", 0, "#ffffff", 0)
const PRIMARY_BG = grad("#b06ae0", 0.72, "#3f9fe0", 0.7)
const PRIMARY_HOVER_BG = grad("#c27df0", 0.82, "#52b4f0", 0.8)

let applied = false

export function applyGlassTheme(): void {
  if (applied) return
  applied = true
  const params: any = ButtonParameters
  for (const styleName of Object.keys(params)) {
    const style = params[styleName]
    if (!style) continue
    const set = (state: string, bg: GradientParameters, border: GradientParameters) => {
      if (!style[state]) return
      style[state].baseGradient = bg
      style[state].borderGradient = border
    }
    set("hovered", HOVER_BG, HOVER_BORDER)
    set("triggered", PRESS_BG, PRESS_BORDER)
    set("toggledDefault", PRESS_BG, PRESS_BORDER)
    set("toggledHovered", PRESS_BG, HOVER_BORDER)
    set("toggledTriggered", PRESS_BG, PRESS_BORDER)
    const ONE = new vec3(1, 1, 1)
    const LIFT = new vec3(1.04, 1.04, 1)
    for (const state of Object.keys(style)) {
      const st = style[state]
      if (!st || typeof st !== "object") continue
      st.localPosition = new vec3(0, 0, 0)
      st.localScale = state === "hovered" || state === "toggledHovered" ? LIFT : ONE
      st.shouldPosition = false
      st.shouldScale = true
    }
    // Ghost buttons sit on top of a tile's own picture / icon / name (siblings drawn before the button): any fill
    // there would veil the content, so Ghost hover / press show only the bright border (plus the 1.04 lift)
    if (styleName === "Ghost") {
      set("hovered", CLEAR, HOVER_BORDER)
      set("triggered", CLEAR, PRESS_BORDER)
      set("toggledHovered", CLEAR, HOVER_BORDER)
      set("toggledTriggered", CLEAR, PRESS_BORDER)
    }
    if (styleName === "Primary") {
      set("default", PRIMARY_BG, HOVER_BORDER)
      set("hovered", PRIMARY_HOVER_BG, HOVER_BORDER)
    }
  }
}

applyGlassTheme()
