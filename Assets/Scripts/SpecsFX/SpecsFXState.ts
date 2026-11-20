/**
 * SpecsFXState — the single source of truth for SpecsFX Studio domain state
 * (onboarding step, product, set, lights, camera, timeline clips, shots, AI).
 *
 * Owns: every piece of shared state and its mutations.
 * Must not: touch the scene, UI, or network. Controllers read it and react to
 * `onChanged` (a coarse "what changed" tag) — UI modules are passive views fed by SpecsFXApp.
 */
import Event, {PublicApi} from "SpectaclesInteractionKit.lspkg/Utils/Event"
import {
  BackdropId,
  CameraRatio,
  MAX_CAMERA_MOVES,
  PRESET_BY_ID,
  ProductId,
  TEMPLATES,
  TIMELINE_LEN,
  TabId,
  TrackId
} from "./SpecsFXData"

export interface Clip {
  id: number
  pid: string
  name: string
  track: TrackId
  start: number
  len: number
}

export interface Shot {
  name: string
  len: number
  ratio: CameraRatio
  example: boolean
  libraryUrl: string
}

export interface Suggestion {
  text: string
  /** machine action applied by SpecsFXApp: e.g. "rim:78", "clip:droplets", "backdrop:irid", "ratio:9:16", "light:key:80", "stretch:orbit" */
  action: string
}

export type ChangeKind =
  | "onboarding"
  | "product"
  | "backdrop"
  | "lights"
  | "camera"
  | "clips"
  | "time"
  | "playing"
  | "shots"
  | "tab"
  | "selection"
  | "transform"
  | "ai"
  | "toggles"

export class SpecsFXState {
  onboardingStep = 0 // 0 welcome, 1 product, 2 look, 3 place, 4 studio
  productPlaced = false
  product: ProductId = "serum"
  photoModelReady = false
  vibe = "dewy"
  tab: TabId = "presets"
  category = "All"

  backdrop: BackdropId = "room"
  snapToSurface = true
  maskToWall = false

  key = 70
  fill = 45
  rim = 40
  rimColor = 0

  cameraRatio: CameraRatio = "16:9"
  lensMm = 35
  showFrame = true
  shotScore = -1

  productScalePct = 100
  productRotateDeg = 0

  clips: Clip[] = []
  time = 0
  playing = false
  recording = false

  shots: Shot[] = [{name: "Dewy reveal", len: TIMELINE_LEN, ratio: "9:16", example: true, libraryUrl: ""}]

  selectedName = ""
  lastSuggestions: Suggestion[] = []
  lastLoadingShown = ""
  lastFallbackUsed = ""
  lastLibraryUrl = ""
  askIndex = 0

  private nextClipId = 1
  private changed = new Event<ChangeKind>()
  get onChanged(): PublicApi<ChangeKind> {
    return this.changed.publicApi()
  }

  emit(kind: ChangeKind): void {
    this.changed.invoke(kind)
  }

  // ---------- timeline ----------
  cameraClipCountAt(start: number, len: number, ignoreId: number = -1): number {
    let n = 0
    for (const c of this.clips) {
      if (c.track !== "Camera" || c.id === ignoreId) continue
      if (c.start < start + len && start < c.start + c.len) n++
    }
    return n
  }

  /** Adds a preset clip. Returns the clip, or null when the camera track already has MAX_CAMERA_MOVES overlapping moves. */
  addClip(pid: string, start: number, len?: number, quiet: boolean = false): Clip | null {
    const p = PRESET_BY_ID[pid]
    if (!p) return null
    const l = Math.max(0.5, Math.min(len ?? p.len, TIMELINE_LEN))
    const s = Math.max(0, Math.min(TIMELINE_LEN - l, Math.round(start * 4) / 4))
    if (p.track === "Camera" && this.cameraClipCountAt(s, l) >= MAX_CAMERA_MOVES) return null
    const clip: Clip = {id: this.nextClipId++, pid: p.id, name: p.name, track: p.track, start: s, len: l}
    this.clips.push(clip)
    if (!quiet) this.emit("clips")
    return clip
  }

  findClip(id: number): Clip | null {
    for (const c of this.clips) if (c.id === id) return c
    return null
  }

  moveClip(id: number, start: number): void {
    const c = this.findClip(id)
    if (!c) return
    c.start = Math.max(0, Math.min(TIMELINE_LEN - c.len, Math.round(start * 4) / 4))
    this.emit("clips")
  }

  resizeClip(id: number, len: number): void {
    const c = this.findClip(id)
    if (!c) return
    c.len = Math.max(0.5, Math.min(TIMELINE_LEN - c.start, Math.round(len * 4) / 4))
    this.emit("clips")
  }

  removeClip(id: number): void {
    this.clips = this.clips.filter((c) => c.id !== id)
    this.emit("clips")
  }

  activeClips(t: number): Clip[] {
    return this.clips.filter((c) => t >= c.start && t <= c.start + c.len)
  }

  setTime(t: number): void {
    this.time = Math.max(0, Math.min(TIMELINE_LEN, t))
    this.emit("time")
  }

  // ---------- templates ----------
  applyTemplate(id: string): boolean {
    const t = TEMPLATES.filter((x) => x.id === id)[0]
    if (!t) return false
    this.backdrop = t.backdrop
    this.rimColor = t.rimColor
    this.key = t.key
    this.fill = t.fill
    this.rim = t.rim
    this.clips = []
    for (const c of t.clips) this.addClip(c[0], c[1], c[2], true)
    this.time = 0
    this.vibe = id
    this.emit("backdrop")
    this.emit("lights")
    this.emit("clips")
    this.emit("time")
    return true
  }

  // ---------- AI fallback suggestions (mirrors mockup suggestions()) ----------
  localSuggestions(): Suggestion[] {
    const out: Suggestion[] = []
    const has = (tr: TrackId) => this.clips.some((c) => c.track === tr)
    const elements = ["droplets", "flowers", "fire", "ripples", "cream", "explosion"]
    if (this.rim < 50) out.push({text: "Add a rim light so the product pops off the backdrop", action: "rim:78"})
    if (!this.clips.some((c) => elements.indexOf(c.pid) > -1))
      out.push({text: "Try Droplets for a fresh, dewy feel", action: "clip:droplets"})
    if (!has("Camera")) out.push({text: "Add a slow Orbit so we see the whole product", action: "clip:orbit"})
    if (this.backdrop === "room") out.push({text: "Use the iridescent sweep to match the product", action: "backdrop:irid"})
    if (this.cameraRatio === "16:9") out.push({text: "Switch to 9:16 for Reels and Spotlight", action: "ratio:9:16"})
    if (this.key < 55) out.push({text: "Raise the key light so the label reads clearly", action: "light:key:80"})
    return out
  }

  computeScore(): number {
    return Math.max(58, 96 - this.localSuggestions().length * 8)
  }

  /** A compact JSON description of the shot, used for AI prompts and uploads. */
  describe(): string {
    return JSON.stringify({
      product: this.product,
      backdrop: this.backdrop,
      lights: {key: this.key, fill: this.fill, rim: this.rim, rimColor: this.rimColor},
      camera: {ratio: this.cameraRatio, lensMm: this.lensMm},
      clips: this.clips.map((c) => ({preset: c.pid, track: c.track, start: c.start, len: c.len}))
    })
  }
}
