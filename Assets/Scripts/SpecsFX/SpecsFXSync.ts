/**
 * SpecsFXSync — live two-way sync between the Lens and the SpecsFX web library page through one
 * Supabase row (`scene_state`, one row per short session code).
 *
 *  - Pairing: a 4-letter code (no look-alike letters), shown in the Shots panel, typed on the web.
 *  - Lens → web: the app's scene snapshot is upserted (POST … Prefer: merge-duplicates) at most
 *    once a second, only when it changed.
 *  - Web → Lens: the row is polled about once a second (REST via InternetModule — works in the
 *    preview; Supabase Realtime over WebSocket is the on-device upgrade). A row written by the web
 *    (`updated_by = 'web'`) newer than the last one seen is handed to `onRemote`, which eases to it.
 *  - Offline / no keys: disabled quietly; network errors back off (5 s → 30 s) and log once.
 *
 * Owns: HTTP + timing. Must not: touch the scene — the app applies rows via onRemote.
 * Logs with [SpecsFX][Sync].
 */
import {keys, hasSupabase} from "./SpecsFXConfig"
import {sfxLog} from "./SpecsFXLog"

const internet = require("LensStudio:InternetModule") as InternetModule

/** The synced scene, as stored in scene_state (cm / degrees / factor). */
export interface SceneRow {
  code: string
  product: string
  x: number
  y: number
  z: number
  rot_y: number
  scale: number
  backdrop: string
  key_light: number
  fill_light: number
  rim_light: number
  clips: {preset: string; track: string; start: number; len: number}[]
  real_world: boolean
  updated_by: "lens" | "web"
  rev: number
}

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

export function makeSessionCode(): string {
  let s = ""
  for (let i = 0; i < 4; i++) s += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length))
  return s
}

export class SpecsFXSync {
  /** shared pairing code: everyone defaults to DEMO so nothing has to be typed (setCode to change) */
  code = "DEMO"
  /** called with a row the web wrote (newer than the last seen) */
  onRemote: (row: SceneRow) => void = () => {}
  /** last status line for the UI: "connected", "not connected (no Supabase keys)", "offline — retrying" */
  status = "not connected"
  pollSec = 1
  /** test hook: behave as if the network is down (requests fail, quiet back-off) */
  forceOffline = false
  pushSec = 1

  private lastSeenRev = 0
  private lastPushedJson = ""
  private pending: SceneRow | null = null
  private nextPoll = 0
  private nextPush = 0
  private backoff = 0
  private inFlight = false
  private loggedOffline = false

  get enabled(): boolean {
    return hasSupabase()
  }

  private headers(extra?: {[k: string]: string}): {[k: string]: string} {
    const k = keys()
    return Object.assign({apikey: k.SUPABASE_ANON_KEY, Authorization: "Bearer " + k.SUPABASE_ANON_KEY, "Content-Type": "application/json"}, extra || {})
  }

  private base(): string {
    return keys().SUPABASE_URL.replace(/\/+$/, "") + "/rest/v1/scene_state"
  }

  start(): void {
    if (!this.enabled) {
      this.status = "not connected (add Supabase keys)"
      sfxLog("Sync", "session code " + this.code + " — no Supabase keys, live sync off (web uses sample mode)")
      return
    }
    this.status = "connecting…"
    sfxLog("Sync", "session code " + this.code + " — polling scene_state every " + this.pollSec + " s")
  }

  /** Queue the Lens's current scene; sent at most once per pushSec and only when it changed. */
  offer(row: SceneRow): void {
    const json = JSON.stringify(Object.assign({}, row, {rev: 0}))
    if (json === this.lastPushedJson) return
    this.pending = row
  }

  /** Call every frame with the current time (s). */
  tick(now: number): void {
    if (!this.enabled || this.inFlight || now < this.backoff) return
    if (this.pending && now >= this.nextPush) {
      this.nextPush = now + this.pushSec
      this.push(this.pending)
      this.pending = null
      return
    }
    if (now >= this.nextPoll) {
      this.nextPoll = now + this.pollSec
      if (this.forceOffline) this.fail(now, "poll (no network)")
      else this.poll(now)
    }
  }

  private fail(now: number, what: string): void {
    this.inFlight = false
    const wait = this.backoff > 0 ? 30 : 5
    this.backoff = now + wait
    this.status = "offline — retrying"
    if (!this.loggedOffline) sfxLog("Sync", what + " failed — offline? retrying quietly every " + wait + "–30 s")
    this.loggedOffline = true
  }

  private ok(): void {
    this.inFlight = false
    this.backoff = 0
    if (this.status !== "connected") sfxLog("Sync", "connected (code " + this.code + ")")
    this.status = "connected"
    this.loggedOffline = false
  }

  private poll(now: number): void {
    this.inFlight = true
    const req = new Request(this.base() + "?code=eq." + this.code + "&select=*", {method: "GET", headers: this.headers()})
    internet
      .fetch(req)
      .then((r) => (r.status >= 200 && r.status < 300 ? r.text() : Promise.reject("HTTP " + r.status)))
      .then((txt) => {
        this.ok()
        const rows = JSON.parse(txt || "[]") as SceneRow[]
        const row = rows[0]
        if (!row || row.updated_by !== "web" || !(row.rev > this.lastSeenRev)) return
        this.lastSeenRev = row.rev
        sfxLog("Sync", "web change rev " + row.rev + " → easing product / backdrop / lights")
        this.onRemote(row)
      })
      .catch(() => this.fail(now, "poll"))
  }

  private push(row: SceneRow): void {
    const now = getTime()
    this.inFlight = true
    const body = Object.assign({}, row, {code: this.code, updated_by: "lens", rev: Date.now()})
    this.lastPushedJson = JSON.stringify(Object.assign({}, row, {rev: 0}))
    const req = new Request(this.base() + "?on_conflict=code", {
      method: "POST",
      headers: this.headers({Prefer: "resolution=merge-duplicates,return=minimal"}),
      body: JSON.stringify(body)
    })
    internet
      .fetch(req)
      .then((r) => {
        if (r.status >= 200 && r.status < 300) this.ok()
        else this.fail(now, "push (HTTP " + r.status + ")")
      })
      .catch(() => this.fail(now, "push"))
  }

  /** Pair with another session code (4 letters / digits). */
  setCode(c: string): void {
    const up = (c || "").toUpperCase()
    if (!/^[A-Z0-9]{4}$/.test(up) || up === this.code) return
    this.code = up
    this.lastSeenRev = 0
    this.lastPushedJson = ""
    sfxLog("Sync", "session code changed to " + up)
  }

  /** Test hook: treat a row as if the web had just written it (LEAF, no network). */
  simulateRemote(row: Partial<SceneRow>): void {
    const full = Object.assign({code: this.code, updated_by: "web", rev: this.lastSeenRev + 1}, row) as SceneRow
    this.lastSeenRev = full.rev
    this.onRemote(full)
  }
}
