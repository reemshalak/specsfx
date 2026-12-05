/**
 * SpecsFXFrameGrab — records what the main camera renders without screen-recording permission: each frame the
 * camera's render target is JPEG-encoded and printed to the Lens Studio log in chunks
 * ("FG|tag|frame|t|chunk|chunks|base64"). tools/frames_from_log.py rebuilds the frames, ffmpeg the video.
 * Preview / tests only: the Spectacles Preview composites the camera feed outside the lens (additive), so the
 * frames are the lens layer on black; the feed is blended back in when the video is made.
 */
import {app} from "./SpecsFXLeafKit"

export class SpecsFXFrameGrab {
  private ev: SceneEvent | null = null
  private inFlight = 0
  /** encodes allowed in flight at once (the JPEG encode is the bottleneck) */
  parallel = 8
  private n = 0
  frames = 0

  start(tag: string, fps: number = 30): void {
    const a = app()
    const cam = a.mainCamera.getComponent("Component.Camera") as Camera
    const rt = cam.renderTarget
    // the display is additive: clear to opaque black so the JPEG keeps what the glasses would add over the room
    // (the encoder flattens transparent pixels to white)
    try {
      const crt = cam.colorRenderTargets[0]
      this.crt = crt
      this.savedOpt = crt.clearColorOption
      this.savedClear = crt.clearColor
      crt.clearColorOption = ClearColorOption.CustomColor
      crt.clearColor = new vec4(0, 0, 0, 1)
      cam.colorRenderTargets = [crt]
    } catch (e) {
      print("[SpecsFXLeaf] frame grab: clear colour not settable (" + e + ")")
    }
    const t0 = getTime()
    let last = -1
    this.ev = a.createEvent("UpdateEvent")
    this.ev.bind(() => {
      if (this.inFlight >= this.parallel) return
      const t = getTime() - t0
      if (t - last < 1 / fps - 0.002) return
      last = t
      this.inFlight++
      const idx = this.n++
      Base64.encodeTextureAsync(
        rt,
        (b64: string) => {
          const C = 12000
          const parts = Math.ceil(b64.length / C)
          for (let i = 0; i < parts; i++) print("FG|" + tag + "|" + idx + "|" + t.toFixed(4) + "|" + i + "|" + parts + "|" + b64.substr(i * C, C))
          this.frames++
          this.inFlight--
        },
        () => {
          this.inFlight--
        },
        CompressionQuality.IntermediateQuality,
        EncodingType.Jpg
      )
    })
  }

  private crt: Camera.ColorRenderTarget | null = null
  private savedOpt: ClearColorOption | null = null
  private savedClear: vec4 | null = null

  stop(): void {
    if (this.ev) app().removeEvent(this.ev)
    this.ev = null
    if (this.crt && this.savedClear && this.savedOpt !== null) {
      this.crt.clearColorOption = this.savedOpt
      this.crt.clearColor = this.savedClear
      const cam = app().mainCamera.getComponent("Component.Camera") as Camera
      cam.colorRenderTargets = [this.crt]
    }
  }
}
