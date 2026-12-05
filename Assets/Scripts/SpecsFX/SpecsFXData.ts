/**
 * SpecsFXData — static catalogs for SpecsFX Studio (presets, shot templates,
 * backdrops, products, rim colours). Pure data, no scene access.
 * Mirrors devpost/mockup/specsfx-studio.html so the Lens and the mockup agree.
 */

export type TrackId = "Camera" | "VFX" | "Lights" | "Audio"
export type PresetCategory = "Camera" | "Elements" | "Material" | "Reveal" | "Text" | "Audio" | "Lights"
export type ProductId = "serum" | "can" | "perfume" | "fizz" | "lipstick" | "ring" | "photo"
export type BackdropId = "room" | "green" | "studio" | "irid" | "sunset" | "lounge"
export type CameraRatio = "9:16" | "1:1" | "16:9"
export type TabId = "presets" | "product" | "set" | "lights" | "shots"

export interface PresetDef {
  id: string
  name: string
  cat: PresetCategory
  track: TrackId
  /** default clip length in seconds */
  len: number
  /** two pastel tile colours (hex) */
  h: [string, string]
  /**
   * Effect registry: name of the Asset Library VFX under VFX_Emitter/LibraryVFX
   * (scene object "LVFX_<lib>") that plays while this clip is active. Presets
   * without one use the built-in stylised particles. Several effects: comma-separated.
   */
  lib?: string
}

export const TIMELINE_LEN = 12
export const MAX_CAMERA_MOVES = 3

export const PRESETS: PresetDef[] = [
  {id: "orbit", name: "Orbit", cat: "Camera", track: "Camera", len: 5, h: ["#c4efff", "#ddd2ff"]},
  {id: "limecam", name: "Ad camera (4 shots)", cat: "Camera", track: "Camera", len: 12, h: ["#c8ff6a", "#3fd18a"]},
  {id: "ritual_lidopen", name: "Ritual: lid opens", cat: "Elements", track: "VFX", len: 4, h: ["#9cc8ff", "#ffffff"]},
  {id: "ritual_canopen", name: "Ritual: can opens", cat: "Elements", track: "VFX", len: 12, h: ["#ffd24a", "#ffffff"]},
  {id: "ritual_lipstick", name: "Ritual: lipstick swivel", cat: "Elements", track: "VFX", len: 12, h: ["#e23a78", "#e2b46a"]},
  {id: "ritual_ringreveal", name: "Ritual: snow gust + glints", cat: "Elements", track: "VFX", len: 12, h: ["#eef4ff", "#ff2a3c"]},
  {id: "ritual_spritz", name: "Ritual: perfume spritz", cat: "Elements", track: "VFX", len: 12, h: ["#fff3dc", "#e9cf96"]},
  {id: "bloom", name: "Petal bloom", cat: "Elements", track: "VFX", len: 12, h: ["#ff9cc4", "#7a0f3a"]},
  {id: "limeburst", name: "Lime burst", cat: "Elements", track: "VFX", len: 10.5, h: ["#d8ff7a", "#6fe08a"]},
  {id: "look_emerald", name: "Look: Emerald", cat: "Lights", track: "Lights", len: 12, h: ["#2a9a5c", "#0b3d1f"]},
  {id: "look_noir", name: "Look: Noir gold", cat: "Lights", track: "Lights", len: 12, h: ["#ffd9a0", "#24170b"]},
  {id: "look_studio", name: "Look: Clean studio", cat: "Lights", track: "Lights", len: 12, h: ["#ffffff", "#d8dde3"]},
  {id: "look_blush", name: "Look: Blush bloom", cat: "Lights", track: "Lights", len: 12, h: ["#ffc2dc", "#e0679e"]},
  {id: "look_sunset", name: "Look: Sunset pop", cat: "Lights", track: "Lights", len: 12, h: ["#ffb38a", "#6a3fd0"]},
  {id: "look_frost", name: "Look: Ruby frost", cat: "Lights", track: "Lights", len: 12, h: ["#bcd8ff", "#ff2a3c"]},
  {id: "dolly", name: "Dolly in", cat: "Camera", track: "Camera", len: 4, h: ["#c4efff", "#eef9ff"]},
  {id: "tilt", name: "Tilt", cat: "Camera", track: "Camera", len: 3, h: ["#ddd2ff", "#c4efff"]},
  {id: "twist", name: "Twist", cat: "Camera", track: "Camera", len: 3, h: ["#ddd2ff", "#ffd6ee"]},
  {id: "droplets", name: "Droplets", cat: "Elements", track: "VFX", len: 5, h: ["#c9ecff", "#eef9ff"]},
  {id: "fire", name: "Fire", cat: "Elements", track: "VFX", len: 4, h: ["#ffd9b3", "#ffc2d4"], lib: "fire"},
  {id: "flowers", name: "Flowers", cat: "Elements", track: "VFX", len: 5, h: ["#ffd6ee", "#fff0f7"]},
  {id: "ripples", name: "Ripples", cat: "Elements", track: "VFX", len: 4, h: ["#cdf3ef", "#ddd2ff"], lib: "ripples"},
  {id: "cream", name: "Cream", cat: "Elements", track: "VFX", len: 4, h: ["#fff6ea", "#ffe3ef"]},
  {id: "explosion", name: "Explosion", cat: "Elements", track: "VFX", len: 2, h: ["#ffeaa6", "#ffc4a8"], lib: "explosion"},
  {id: "snow", name: "Snow", cat: "Elements", track: "VFX", len: 8, h: ["#eef9ff", "#ffffff"], lib: "snow"},
  {id: "blizzard", name: "Blizzard", cat: "Elements", track: "VFX", len: 6, h: ["#dff3ff", "#c4d8ff"], lib: "blizzard"},
  {id: "ocean", name: "Ocean flood", cat: "Elements", track: "VFX", len: 8, h: ["#a8e4ff", "#c4fff0"], lib: "world_ocean"},
  {id: "floorbreak", name: "Floor break", cat: "Elements", track: "VFX", len: 4, h: ["#ffcf9e", "#ff9a8a"], lib: "world_break,crater"},
  {id: "rain", name: "Rain", cat: "Elements", track: "VFX", len: 6, h: ["#d6e8ff", "#eef4ff"], lib: "rain"},
  {id: "clouds", name: "Clouds", cat: "Elements", track: "VFX", len: 8, h: ["#f4f8ff", "#e2ecff"], lib: "clouds"},
  {id: "leaves", name: "Leaves", cat: "Elements", track: "VFX", len: 6, h: ["#ffe2b8", "#ffd0a8"], lib: "leaves"},
  {id: "splash", name: "Splash", cat: "Elements", track: "VFX", len: 4, h: ["#c4efff", "#e2f6ff"], lib: "splash"},
  {id: "bubbles", name: "Bubbles", cat: "Elements", track: "VFX", len: 6, h: ["#eaf8ff", "#ffe6f6"], lib: "bubbles"},
  {id: "fireworks", name: "Fireworks", cat: "Elements", track: "VFX", len: 4, h: ["#ffe9a8", "#ffc6e0"], lib: "fireworks"},
  {id: "galaxy", name: "Galaxy", cat: "Elements", track: "VFX", len: 6, h: ["#d9d0ff", "#c4e4ff"], lib: "galaxy"},
  {id: "trail", name: "Light trail", cat: "Elements", track: "VFX", len: 5, h: ["#fff3c4", "#d9f2ff"], lib: "trail"},
  {id: "melt", name: "Melt", cat: "Material", track: "VFX", len: 4, h: ["#ffd6ee", "#fff8c4"]},
  {id: "drip", name: "Drip", cat: "Material", track: "VFX", len: 4, h: ["#ddd2ff", "#ffd6ee"]},
  {id: "electric", name: "Electric", cat: "Material", track: "VFX", len: 4, h: ["#d0e4ff", "#efe0ff"], lib: "electric"},
  {id: "reveal", name: "Reveal", cat: "Reveal", track: "VFX", len: 2, h: ["#fff8c4", "#ddd2ff"], lib: "reveal"},
  {id: "fadein", name: "Fade in", cat: "Reveal", track: "VFX", len: 2, h: ["#eef9ff", "#fff8c4"], lib: "reveal"},
  {id: "fadeout", name: "Fade out", cat: "Reveal", track: "VFX", len: 2, h: ["#fff8c4", "#ffd6ee"]},
  {id: "drop", name: "Drop in", cat: "Reveal", track: "VFX", len: 3, h: ["#eef9ff", "#ffe6f6"]},
  {id: "unbox", name: "Unbox", cat: "Reveal", track: "VFX", len: 3, h: ["#f3ecff", "#c4efff"], lib: "giftbox,unbox"},
  {id: "text_title", name: "Title", cat: "Text", track: "VFX", len: 6, h: ["#ffffff", "#ffe6f6"], lib: "text_title"},
  {id: "text_new", name: "NEW badge", cat: "Text", track: "VFX", len: 4, h: ["#fff6b8", "#ffffff"], lib: "text_new"},
  {id: "text_sale", name: "Sale", cat: "Text", track: "VFX", len: 4, h: ["#ffd0d8", "#ffffff"], lib: "text_sale"},
  {id: "text_limited", name: "Limited", cat: "Text", track: "VFX", len: 5, h: ["#e6dcff", "#ffffff"], lib: "text_limited"},
  {id: "text_tagline", name: "Tagline", cat: "Text", track: "VFX", len: 6, h: ["#dff6ff", "#ffffff"], lib: "text_tagline"},
  {id: "beat", name: "Beat sync", cat: "Audio", track: "Audio", len: 12, h: ["#ddd2ff", "#c4efff"]},
  {id: "rimup", name: "Rim glow", cat: "Lights", track: "Lights", len: 4, h: ["#fff8c4", "#ffe3c4"]},
  {id: "godrays", name: "God rays", cat: "Lights", track: "Lights", len: 5, h: ["#fffbe0", "#fff0c4"], lib: "godrays"},
  {id: "bokeh", name: "Bokeh", cat: "Lights", track: "Lights", len: 6, h: ["#ffe6f6", "#e6e0ff"], lib: "bokeh"}
]

/** Library VFX names (LVFX_<name>) a preset plays; empty when it uses the built-in particles. */
export function presetLibs(pid: string): string[] {
  const l = PRESET_BY_ID[pid]?.lib
  return l ? l.split(",").map((x) => x.trim()).filter((x) => x.length > 0) : []
}

export const PRESET_BY_ID: {[id: string]: PresetDef} = {}
for (const p of PRESETS) PRESET_BY_ID[p.id] = p

export const CATEGORIES: string[] = ["All", "Templates", "Camera", "Elements", "Material", "Reveal", "Text", "Audio", "Lights"]

export interface TemplateDef {
  id: string
  name: string
  sub: string
  backdrop: BackdropId
  rimColor: number
  key: number
  fill: number
  rim: number
  /** [presetId, start, len] */
  clips: [string, number, number][]
  /** optional: switch to this product when the template is applied */
  product?: ProductId
  /** optional: text for the Title text block */
  title?: string
  /** effect tints this template applies: pid → FX_COLORS index */
  tints?: {[pid: string]: number}
}

export const TEMPLATES: TemplateDef[] = [
  {
    id: "dewy",
    name: "Dewy skincare",
    sub: "Reveal, droplets, slow orbit",
    backdrop: "irid",
    rimColor: 1,
    key: 72,
    fill: 45,
    rim: 70,
    clips: [
      ["reveal", 0, 2],
      ["droplets", 1.5, 7],
      ["orbit", 2, 10],
      ["rimup", 4, 5],
      ["beat", 0, 12]
    ]
  },
  {
    id: "neon",
    name: "Neon drop",
    sub: "Explosion, twist, fireworks",
    backdrop: "sunset",
    rimColor: 2,
    key: 60,
    fill: 30,
    rim: 85,
    clips: [
      ["fadein", 0, 1.5],
      ["explosion", 1.5, 2],
      ["twist", 3, 4],
      ["ripples", 4, 6],
      ["fireworks", 8, 4],
      ["beat", 0, 12]
    ]
  },
  {
    id: "golden",
    name: "Golden hour",
    sub: "Dolly in, god rays, flowers",
    backdrop: "sunset",
    rimColor: 3,
    key: 88,
    fill: 50,
    rim: 55,
    clips: [
      ["fadein", 0, 2],
      ["dolly", 0, 12],
      ["godrays", 0, 12],
      ["flowers", 2, 8]
    ]
  },
  {
    id: "clean",
    name: "Clean studio",
    sub: "White sweep, no effects yet",
    backdrop: "studio",
    rimColor: 0,
    key: 70,
    fill: 55,
    rim: 40,
    clips: []
  },
  {
    id: "limeburst",
    name: "Lime Burst (Soda)",
    sub: "Spin-in, splash, fruit burst, packshot",
    backdrop: "studio",
    rimColor: 0,
    key: 18,
    fill: 8,
    rim: 25,
    product: "fizz",
    title: "SPECS FIZZ",
    clips: [
      ["limecam", 0, 12],
      ["limeburst", 0, 12],
      ["look_emerald", 0, 12],
      ["text_title", 9.2, 2.8]
    ]
  },
  {
    id: "noirgold",
    name: "Noir Gold (Perfume)",
    sub: "Gold key, black floor, light sweep",
    backdrop: "studio",
    rimColor: 3,
    key: 18,
    fill: 8,
    rim: 25,
    product: "perfume",
    title: "NOIR",
    tints: {bokeh: 4},
    clips: [
      ["limecam", 0, 12],
      ["look_noir", 0, 12],
      ["ritual_spritz", 0, 12],
      ["bokeh", 3.6, 5],
      ["text_title", 9.2, 2.8]
    ]
  },
  {
    id: "blushbloom",
    name: "Blush Bloom (Pink perfume)",
    sub: "Pink bottle, falling petals, close macro moves",
    backdrop: "studio",
    rimColor: 4,
    key: 18,
    fill: 8,
    rim: 25,
    product: "lipstick",
    title: "BLOOM",
    clips: [
      ["limecam", 0, 12],
      ["look_blush", 0, 12],
      ["ritual_lipstick", 0, 12],
      ["bloom", 3.4, 8.6],
      ["text_title", 9.2, 2.8]
    ]
  },
  {
    id: "rubyfrost",
    name: "Ruby Frost (Jewellery)",
    sub: "Silver ring, ruby glints, snow gust, winter night",
    backdrop: "studio",
    rimColor: 0,
    key: 18,
    fill: 8,
    rim: 25,
    product: "ring",
    title: "RUBY FROST",
    clips: [
      ["limecam", 0, 12],
      ["look_frost", 0, 12],
      ["ritual_ringreveal", 0, 12],
      ["text_title", 9.2, 2.8]
    ]
  },
  {
    id: "sunsetpop",
    name: "Sunset Pop (Soda)",
    sub: "Pink and cyan rims, ad camera, fireworks",
    backdrop: "studio",
    rimColor: 1,
    key: 18,
    fill: 8,
    rim: 25,
    product: "can",
    title: "FRESH DROP",
    clips: [
      ["limecam", 0, 12],
      ["look_sunset", 0, 12],
      ["ritual_canopen", 0, 12],
      ["bubbles", 4.2, 4],
      ["fireworks", 8.5, 3],
      ["text_title", 9.2, 2.8]
    ]
  },
  {
    id: "crash",
    name: "Can crash (real world)",
    sub: "Drop, floor cracks open, snow",
    backdrop: "room",
    rimColor: 0,
    key: 80,
    fill: 55,
    rim: 80,
    clips: [
      ["drop", 0, 3],
      ["floorbreak", 0, 5],
      ["orbit", 0.8, 8],
      ["snow", 2.5, 9.5],
      ["text_title", 4, 6]
    ]
  },
  {
    id: "winter",
    name: "Winter wonderland",
    sub: "Snow, blizzard, slow orbit",
    backdrop: "studio",
    rimColor: 0,
    key: 65,
    fill: 60,
    rim: 75,
    clips: [
      ["reveal", 0, 2],
      ["snow", 0, 12],
      ["orbit", 1, 11],
      ["blizzard", 6, 4],
      ["unbox", 9, 3]
    ]
  },
  {
    id: "captured",
    name: "Captured object",
    sub: "Your real object: warm low-key light, slow orbit, push-in",
    backdrop: "studio",
    rimColor: 3,
    key: 30,
    fill: 12,
    rim: 45,
    product: "photo",
    title: "Captured with Specs",
    clips: [
      ["look_noir", 0, 12],
      ["reveal", 0, 2],
      ["orbit", 0.5, 7],
      ["dolly", 7.5, 4],
      ["text_title", 9, 3]
    ]
  },
  {
    id: "laptop",
    name: "Captured laptop",
    sub: "Lid opens, screen wakes, slow orbit, push-in on the keyboard",
    backdrop: "studio",
    rimColor: 3,
    key: 30,
    fill: 14,
    rim: 50,
    product: "photo",
    title: "Captured with Specs",
    clips: [
      ["look_noir", 0, 14],
      ["ritual_lidopen", 0, 14],
      ["orbit", 3.2, 7],
      ["dolly", 10, 4],
      ["text_title", 11.5, 2.5]
    ]
  },
  {
    id: "chair",
    name: "Captured chair",
    sub: "Warm lounge, low slow orbit past the gold legs, push-in on the fabric",
    backdrop: "lounge",
    rimColor: 3,
    key: 62,
    fill: 40,
    rim: 58,
    product: "photo",
    title: "Captured with Specs",
    clips: [
      ["reveal", 0, 1.6],
      ["orbit", 0.3, 7.5],
      ["dolly", 7.8, 4.2],
      ["text_title", 9.2, 2.8]
    ]
  }
]

export interface BackdropDef {
  id: BackdropId
  name: string
  /** swatch colours used by UI tiles (top, bottom) */
  swatch: [string, string]
}

export const BACKDROPS: BackdropDef[] = [
  {id: "room", name: "Your room", swatch: ["#c3b8a9", "#8b7863"]},
  {id: "lounge", name: "Lounge photo", swatch: ["#f3d2a8", "#c58d55"]},
  {id: "green", name: "Green screen", swatch: ["#5fe08a", "#2fb85c"]},
  {id: "studio", name: "Studio white", swatch: ["#fdfcfa", "#e9e4dc"]},
  {id: "irid", name: "Iridescent", swatch: ["#ffd1ec", "#b8ecff"]},
  {id: "sunset", name: "Sunset", swatch: ["#ffb38a", "#b59cff"]}
]

export interface ProductDef {
  id: ProductId
  name: string
  /** real-world height in cm (life size in real-world mode) */
  realHeightCm: number
}

export const PRODUCTS: ProductDef[] = [
  {id: "serum", name: "Serum", realHeightCm: 10},
  {id: "can", name: "Can (Sunset Pop)", realHeightCm: 12.2},
  {id: "perfume", name: "Perfume (Noir Gold)", realHeightCm: 11},
  {id: "fizz", name: "Can (Specs Fizz)", realHeightCm: 12.2},
  {id: "lipstick", name: "Lipstick (Blush)", realHeightCm: 8.5},
  {id: "ring", name: "Ring (Ruby Frost)", realHeightCm: 8}
]

/** Products in the studio Product tab: one per ad look (the generic Serum stays the default/fallback model). */
export const PICKER_PRODUCTS: ProductDef[] = PRODUCTS.filter((p) => p.id !== "serum")

/** Rim light colour swatches (hex), index 0 = default aqua. */
export const RIM_COLORS: string[] = ["#b8ecff", "#ffd1ec", "#d9ccff", "#fff8b0", "#ffffff"]

/**
 * 3D text blocks (Text3D, built at runtime as library effects "text_<id>"). Position is relative to
 * the VFX emitter (≈7 cm above the product top); size is the Text3D font size.
 */
export interface TextBlockDef {
  id: string
  text: string
  pos: [number, number, number]
  size: number
  color: string
}
export const TEXT_BLOCKS: TextBlockDef[] = [
  {id: "text_title", text: "GLOW SERUM", pos: [0, 10, 0], size: 140, color: "#ffffff"},
  {id: "text_new", text: "NEW", pos: [17, -8, 4], size: 100, color: "#fff27a"},
  {id: "text_sale", text: "SALE -30%", pos: [-20, -16, 4], size: 80, color: "#ff8fb8"},
  {id: "text_limited", text: "Limited edition", pos: [0, -50, 6], size: 70, color: "#d9ccff"},
  {id: "text_tagline", text: "Made to shine", pos: [0, -38, 6], size: 75, color: "#b8ecff"}
]

/** Fonts for 3D text, in the order of SpecsFXEffects' textFont / textFont2 / textFont3 inputs. */
export const TEXT_FONTS: string[] = ["Poppins", "Playfair", "Bebas"]

/** One-pinch text for text blocks (no keyboard needed). */
export const QUICK_TEXTS: string[] = ["GLOW SERUM", "NEW", "SALE -30%", "Limited edition", "Made to shine", "Fresh drop", "Only today", "SpecsFX"]

/** Tint swatches for library effects (index 0..n-1; -1 = the effect's original colours). */
export const FX_COLORS: string[] = ["#ffffff", "#ff8fb8", "#8fd8ff", "#b49cff", "#ffe27a", "#ff9a5c", "#7dffb5"]

export const TRACKS: TrackId[] = ["Camera", "VFX", "Lights", "Audio"]

export const TRACK_COLORS: {[k: string]: [string, string]} = {
  Camera: ["#c4efff", "#ddd2ff"],
  VFX: ["#ffd6ee", "#ddd2ff"],
  Lights: ["#fff8c4", "#ffe3c4"],
  Audio: ["#ddd2ff", "#c4efff"]
}

export const RATIOS: CameraRatio[] = ["9:16", "1:1", "16:9"]

/** Questions cycled when "Ask Spec" falls back to a canned voice query (preview has no mic transcript). */
export const ASK_FALLBACK_QUESTIONS: string[] = [
  "Make it feel more premium",
  "What should I add for a skincare ad?",
  "How do I make it pop on Reels?"
]

export function hexToVec4(hex: string, a: number = 1): vec4 {
  const h = hex.replace("#", "")
  const r = parseInt(h.substring(0, 2), 16) / 255
  const g = parseInt(h.substring(2, 4), 16) / 255
  const b = parseInt(h.substring(4, 6), 16) / 255
  return new vec4(r, g, b, a)
}

export function hexToVec3(hex: string): vec3 {
  const v = hexToVec4(hex)
  return new vec3(v.x, v.y, v.z)
}

export function fmtTime(t: number): string {
  const s = Math.floor(t)
  return "00:" + (s < 10 ? "0" : "") + s
}
