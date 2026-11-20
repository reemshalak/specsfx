/**
 * SpecsFXAudio — every SpecsFX sound in one place: UI click, soft chime when AI
 * cards arrive, record start / shot saved, window whoosh, product drop,
 * explosion, droplet, and the Beat sync music track used by the timeline.
 *
 * @input  volumes. Owns: AudioComponents (LowLatency for cues, LowPower for the beat bed).
 * Must not: decide when sounds play — SpecsFXApp calls play()/setBeat().
 */
@component
export class SpecsFXAudio extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFXAudio – UI cues + beat track</span>')
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Volume for short UI / VFX cues")
  @widget(new SliderWidget(0, 1, 0.05))
  sfxVolume: number = 0.7
  @input
  @hint("Volume for the Beat sync music track")
  @widget(new SliderWidget(0, 1, 0.05))
  beatVolume: number = 0.45
  @ui.group_end

  private cues: {[k: string]: AudioComponent} = {}
  private beat: AudioComponent

  onAwake(): void {
    const tracks: {[k: string]: AudioTrackAsset} = {
      click: requireAsset("../../GeneratedSFX/SpecsFX_Click.wav") as AudioTrackAsset,
      chime: requireAsset("../../GeneratedSFX/SpecsFX_Chime.wav") as AudioTrackAsset,
      record: requireAsset("../../GeneratedSFX/SpecsFX_RecordStart.wav") as AudioTrackAsset,
      saved: requireAsset("../../GeneratedSFX/SpecsFX_ShotSaved.wav") as AudioTrackAsset,
      whoosh: requireAsset("../../GeneratedSFX/SpecsFX_WindowIn.wav") as AudioTrackAsset,
      drop: requireAsset("../../GeneratedSFX/SpecsFX_Drop.wav") as AudioTrackAsset,
      explosion: requireAsset("../../GeneratedSFX/SpecsFX_Explosion.wav") as AudioTrackAsset,
      droplet: requireAsset("../../GeneratedSFX/SpecsFX_Droplet.wav") as AudioTrackAsset
    }
    for (const k of Object.keys(tracks)) {
      const o = global.scene.createSceneObject("Sfx_" + k)
      o.setParent(this.sceneObject)
      const a = o.createComponent("Component.AudioComponent") as AudioComponent
      a.audioTrack = tracks[k]
      a.volume = this.sfxVolume
      try {
        a.playbackMode = Audio.PlaybackMode.LowLatency
      } catch (e) {
        // playback mode is Specs-only; ignore in older runtimes
      }
      this.cues[k] = a
    }
    const bo = global.scene.createSceneObject("Music_BeatSync")
    bo.setParent(this.sceneObject)
    this.beat = bo.createComponent("Component.AudioComponent") as AudioComponent
    this.beat.audioTrack = requireAsset("../../GeneratedSFX/SpecsFX_BeatSync.wav") as AudioTrackAsset
    this.beat.volume = this.beatVolume
  }

  play(name: string): void {
    const a = this.cues[name]
    if (!a) return
    try {
      if (a.isPlaying()) a.stop(false)
      a.play(1)
    } catch (e) {
      // audio not ready yet
    }
  }

  /** Start/stop the beat track (loops while a Beat sync clip is active and the timeline plays). */
  setBeat(on: boolean): void {
    if (!this.beat) return
    const playing = this.beat.isPlaying()
    if (on && !playing) this.beat.play(-1)
    else if (!on && playing) this.beat.stop(true)
  }
}
