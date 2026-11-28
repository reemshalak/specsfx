/**
 * SpecsFXUserMusic — the user's own music track, uploaded on the web studio (♪ Your music) and synced through
 * scene_state as a "music" clip carrying a public Supabase Storage URL. The Lens downloads it at runtime
 * (InternetModule.makeResourceFromUrl → RemoteMediaModule.loadResourceAsAudioTrackAsset) and plays it with the
 * timeline (start of the clip → end, paused with the timeline). Nothing is bundled, so it does not count against
 * the Lens size and does not collide with Lens Studio's licensed-music rules.
 * Owns: one AudioComponent. Logs with [SpecsFX][Sync].
 */
import {sfxLog} from "./SpecsFXLog"

const internet = require("LensStudio:InternetModule") as InternetModule
const remoteMedia = require("LensStudio:RemoteMediaModule") as RemoteMediaModule

export interface MusicClip {
  url: string
  name: string
  start: number
  len: number
}

export class SpecsFXUserMusic {
  /** the clip as last synced (null = no music) — written by the app, echoed back in the Lens's sync row */
  clip: MusicClip | null = null
  private audio: AudioComponent
  private loadedUrl = ""
  private loading = false
  private ready = false
  private wasOn = false

  constructor(owner: SceneObject) {
    const o = global.scene.createSceneObject("Music_User")
    o.setParent(owner)
    this.audio = o.createComponent("Component.AudioComponent") as AudioComponent
    this.audio.volume = 0.8
  }

  /** set / replace / clear the user's track (from a web row) */
  set(clip: MusicClip | null): void {
    this.clip = clip
    if (!clip) {
      this.stop()
      return
    }
    if (clip.url === this.loadedUrl || this.loading) return
    this.stop()
    this.ready = false
    this.loading = true
    sfxLog("Sync", "music: downloading " + clip.name)
    try {
      const res = internet.makeResourceFromUrl(clip.url)
      remoteMedia.loadResourceAsAudioTrackAsset(
        res,
        (track) => {
          this.loading = false
          this.loadedUrl = clip.url
          this.audio.audioTrack = track
          this.ready = true
          sfxLog("Sync", "music ready: " + clip.name)
        },
        (err) => {
          this.loading = false
          sfxLog("Sync", "music failed: " + err)
        }
      )
    } catch (e) {
      this.loading = false
      sfxLog("Sync", "music unavailable: " + e)
    }
  }

  private stop(): void {
    try {
      if (this.audio.isPlaying()) this.audio.stop(false)
    } catch (e) {}
    this.wasOn = false
  }

  /** per frame: play while the timeline plays inside the clip (restarts at the clip start) */
  update(playing: boolean, time: number): void {
    const c = this.clip
    const on = !!c && this.ready && playing && time >= c.start && time < c.start + c.len
    if (on && !this.wasOn) {
      try {
        this.audio.play(1)
      } catch (e) {}
    } else if (!on && this.wasOn) this.stop()
    this.wasOn = on
  }
}
