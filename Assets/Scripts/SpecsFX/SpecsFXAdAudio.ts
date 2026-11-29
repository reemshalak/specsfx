/**
 * SpecsFXAdAudio — sound for the ad looks:
 * one-shot cues on the story beats (Glitter / UI SFX packs from the Lens Studio asset library).
 *
 * Cues fire when the take's clip time crosses their time (so they follow play / record, not scrubbing).
 * Sound sources: the GlitterSFX / UISFX scene objects the packs installed (their AudioComponents).
 */
import {sfxLog} from "./SpecsFXLog"

// Lens Studio rules: a Lens may hold ONE licensed music track and cannot mix licensed with non-licensed audio.
// The studio's UI sounds + these SFX packs are non-licensed, so the music bed is added to the recorded videos in
// post (devpost/sound), and the Lens plays the cues only.
/** [time s, cue scene-object name] per look — on the beats of each look's ritual (see SpecsFXRitual / Frost) */
const CUES: Record<string, [number, string][]> = {
  frost: [[1.5, "Glitter Long 1"], [3.6, "Glitter Short 1"], [6.0, "Glitter Short 2"], [8.6, "Glitter Long 2"], [10.8, "Glitter Short 3"]], // on the shot-plate glints (SpecsFXLook SHOTS_FROST)
  blush: [[1.25, "Tap Jump"], [1.7, "Glitter Long 3"], [3.4, "Glitter Short 4"], [9.2, "Glitter Long 2"]],
  noir: [[1.7, "Bubble High"], [4.4, "Glitter Short 2"], [9.2, "Glitter Long 1"]],
  emerald: [[0.9, "Tap Click 3"], [1.8, "Bubble Low"], [4.0, "Bubble Mid"], [8.6, "Upgrade"]],
  sunset: [[1.25, "Tap Click 3"], [1.6, "Bubble Mid"], [4.2, "Bubble High"], [9.0, "Upgrade"]]
}

export class SpecsFXAdAudio {
  private music!: AudioComponent
  private cues: Record<string, AudioComponent> = {}
  private look: string | null = null
  private lastT = 0
  private wasPlaying = false
  musicVolume = 0.55
  cueVolume = 0.85

  constructor(owner: SceneObject) {
    const o = global.scene.createSceneObject("Music_Ad")
    o.setParent(owner)
    this.music = o.createComponent("Component.AudioComponent") as AudioComponent
    const want = new Set<string>()
    for (const k of Object.keys(CUES)) for (const c of CUES[k]) want.add(c[1])
    const walk = (s: SceneObject) => {
      if (want.has(s.name)) {
        const a = s.getComponent("Component.AudioComponent") as AudioComponent
        if (a) this.cues[s.name] = a
      }
      for (let i = 0; i < s.getChildrenCount(); i++) walk(s.getChild(i))
    }
    for (let i = 0; i < global.scene.getRootObjectsCount(); i++) walk(global.scene.getRootObject(i))
    sfxLog("VFX", "ad audio: " + Object.keys(this.cues).length + "/" + want.size + " cues found")
  }

  private fire(name: string): void {
    const a = this.cues[name]
    if (!a) return
    try {
      a.volume = this.cueVolume
      if (a.isPlaying()) a.stop(false)
      a.play(1)
    } catch (e) {
      // audio not ready yet
    }
  }

  private stopMusic(): void {
    try {
      if (this.music && this.music.isPlaying()) this.music.stop(true)
    } catch (e) {}
  }

  /** Per frame: `look` = running ad look id (null = none), `t` = look clip time, `playing` = timeline playing. */
  update(look: string | null, t: number, playing: boolean): void {
    if (look !== this.look || !playing) {
      if (look !== this.look || this.wasPlaying) this.stopMusic()
      this.look = look
      this.lastT = t
    }
    if (look && playing) {
      for (const [ct, name] of CUES[look] ?? []) if (this.lastT < ct && t >= ct) this.fire(name)
    }
    this.lastT = t
    this.wasPlaying = playing
  }
}
