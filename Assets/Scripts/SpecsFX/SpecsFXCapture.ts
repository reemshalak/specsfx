/**
 * SpecsFXCapture — "Capture a real object" ([SpecsFX][Capture]):
 *   1. a camera still (Specs: CameraModule.requestImage; Lens Studio Preview: a frame of the camera
 *      stream, which shows the Preview's simulated room — not a black screen)
 *   2. a centre crop around what the user is looking at (the object), as a JPEG
 *   3. upload to the Supabase bucket (captures/<id>.jpg) → a public URL for image-to-3D (SpecsFXGen3D)
 * Never throws: resolves {ok:false, reason} so the caller can toast and keep the current product.
 *
 * Owns: camera access, crop, encode, upload. Must not: touch the scene or UI.
 */
import {setTimeout} from "SpectaclesInteractionKit.lspkg/Utils/FunctionTimingUtils"
import {hasSupabase, keys} from "./SpecsFXConfig"
import {ScreenRect} from "./SpecsFXCaptureBox"
import {sfxLog} from "./SpecsFXLog"

const cameraModule = require("LensStudio:CameraModule") as CameraModule
const internet = require("LensStudio:InternetModule") as InternetModule

export interface CaptureResult {
  ok: boolean
  url: string
  /** the cropped still (shown on the loading card while the mesh builds) */
  still: Texture | null
  reason: string
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(() => r(), ms))

export class SpecsFXCapture {
  /** fraction of the frame's short side kept around the centre (the object the user looks at) */
  cropFraction = 0.65
  /** longest side of the uploaded JPEG (full crop resolution up to this) */
  maxSide = 2048
  lastStill: Texture | null = null
  lastUrl = ""

  /** `rect`: the capture box's screen rect (0..1, y down); omitted = centre square of cropFraction. */
  async capture(rect?: ScreenRect): Promise<CaptureResult> {
    let frame: Texture
    try {
      frame = await this.grabFrame()
    } catch (e) {
      sfxLog("Capture", "no camera frame: " + e)
      return {ok: false, url: "", still: null, reason: "no camera frame (" + e + ")"}
    }
    let still: Texture
    try {
      still = this.crop(frame, rect)
    } catch (e) {
      sfxLog("Capture", "crop failed (" + e + ") → full frame")
      still = frame
    }
    this.lastStill = still
    sfxLog("Capture", "still " + still.getWidth() + "x" + still.getHeight() + " (from " + frame.getWidth() + "x" + frame.getHeight() + ")")
    if (!hasSupabase()) return {ok: false, url: "", still, reason: "no Supabase key for the upload"}
    try {
      const url = await this.upload(still)
      this.lastUrl = url
      return {ok: true, url, still, reason: ""}
    } catch (e) {
      sfxLog("Capture", "upload failed: " + e)
      return {ok: false, url: "", still, reason: "upload failed (" + e + ")"}
    }
  }

  /** Snap Crop scanner path: the clip is already cropped (Screen Crop Texture); copy it and upload it. */
  async captureStill(clip: Texture): Promise<CaptureResult> {
    let still: Texture = clip
    try {
      still = ProceduralTextureProvider.createFromTexture(clip)
    } catch (e) {
      sfxLog("Capture", "clip copy failed (" + e + "), using it as is")
    }
    this.lastStill = still
    sfxLog("Capture", "still " + still.getWidth() + "x" + still.getHeight() + " (Crop scanner)")
    if (!hasSupabase()) return {ok: false, url: "", still, reason: "no Supabase key for the upload"}
    try {
      const url = await this.upload(still)
      this.lastUrl = url
      return {ok: true, url, still, reason: ""}
    } catch (e) {
      sfxLog("Capture", "upload failed: " + e)
      return {ok: false, url: "", still, reason: "upload failed (" + e + ")"}
    }
  }

  private stream: Texture | null = null
  /** The live camera stream (Preview: the simulated room) for the viewfinder. */
  liveTexture(): Texture {
    if (!this.stream) {
      const req = CameraModule.createCameraRequest()
      req.cameraId = CameraModule.CameraId.Default_Color
      this.stream = cameraModule.requestCamera(req)
    }
    return this.stream
  }

  /** Specs still first; the camera stream (Preview room) when stills aren't supported or time out. */
  private async grabFrame(): Promise<Texture> {
    const isEditor = global.deviceInfoSystem.isEditor()
    if (!isEditor) {
      try {
        const req = CameraModule.createImageRequest()
        const img = await Promise.race([cameraModule.requestImage(req), wait(6000).then(() => null)])
        if (img && img.texture) return ProceduralTextureProvider.createFromTexture(img.texture)
        sfxLog("Capture", "still request timed out → stream frame")
      } catch (e) {
        sfxLog("Capture", "still unavailable (" + e + ") → stream frame")
      }
    }
    const tex = this.liveTexture()
    const ctl = tex.control as CameraTextureProvider
    return new Promise<Texture>((resolve, reject) => {
      let frames = 0
      let done = false
      // skip the first frames: the stream starts dark while exposure settles
      const reg = ctl.onNewFrame.add(() => {
        if (done || ++frames < 8) return
        done = true
        ctl.onNewFrame.remove(reg)
        try {
          resolve(ProceduralTextureProvider.createFromTexture(tex))
        } catch (e) {
          reject(String(e))
        }
      })
      setTimeout(() => {
        if (done) return
        done = true
        ctl.onNewFrame.remove(reg)
        reject("camera stream gave no frames")
      }, 5000)
    })
  }

  /** clip to the box rect (the Crop sample's CropRegion) or a centre square; nearest downscale to maxSide */
  private crop(src: Texture, rect?: ScreenRect): Texture {
    const W = src.getWidth(), H = src.getHeight()
    let cw: number, ch: number, x0: number, y0: number
    if (rect) {
      cw = Math.max(8, Math.floor((rect.x1 - rect.x0) * W))
      ch = Math.max(8, Math.floor((rect.y1 - rect.y0) * H))
      x0 = Math.floor(rect.x0 * W)
      y0 = Math.floor((1 - rect.y1) * H) // texture rows start at the bottom
    } else {
      cw = ch = Math.floor(Math.min(W, H) * this.cropFraction)
      x0 = Math.floor((W - cw) / 2)
      y0 = Math.floor((H - ch) / 2)
    }
    x0 = Math.min(Math.max(0, x0), W - cw)
    y0 = Math.min(Math.max(0, y0), H - ch)
    const px = new Uint8Array(cw * ch * 4)
    ;(src.control as ProceduralTextureProvider).getPixels(x0, y0, cw, ch, px)
    const k = Math.max(1, Math.max(cw, ch) / this.maxSide)
    const ow = Math.floor(cw / k), oh = Math.floor(ch / k)
    let out = px
    if (k > 1) {
      out = new Uint8Array(ow * oh * 4)
      for (let y = 0; y < oh; y++) {
        const sy = Math.floor(y * k) * cw
        for (let x = 0; x < ow; x++) {
          const s = (sy + Math.floor(x * k)) * 4, d = (y * ow + x) * 4
          out[d] = px[s]
          out[d + 1] = px[s + 1]
          out[d + 2] = px[s + 2]
          out[d + 3] = 255
        }
      }
    }
    const t = ProceduralTextureProvider.createWithFormat(ow, oh, TextureFormat.RGBA8Unorm)
    ;(t.control as ProceduralTextureProvider).setPixels(0, 0, ow, oh, out)
    return t
  }

  private encodeJpeg(tex: Texture): Promise<Uint8Array> {
    return new Promise((resolve, reject) =>
      Base64.encodeTextureAsync(tex, (b64) => resolve(Base64.decode(b64)), () => reject("JPEG encode failed"), CompressionQuality.HighQuality, EncodingType.Jpg)
    )
  }

  private async upload(tex: Texture): Promise<string> {
    const bytes = await this.encodeJpeg(tex)
    const k = keys()
    const base = k.SUPABASE_URL.replace(/\/$/, "")
    const path = "shots/capture-" + Date.now().toString(36) + ".jpg"
    sfxLog("Capture", "PUT " + k.SUPABASE_BUCKET + "/" + path + " (" + Math.round(bytes.length / 1024) + " KB)")
    const resp = await internet.fetch(
      new Request(base + "/storage/v1/object/" + k.SUPABASE_BUCKET + "/" + path, {
        method: "POST",
        headers: {apikey: k.SUPABASE_ANON_KEY, Authorization: "Bearer " + k.SUPABASE_ANON_KEY, "Content-Type": "image/jpeg", "x-upsert": "true"},
        body: bytes
      })
    )
    if (!resp.ok) throw "HTTP " + resp.status + " " + (await resp.text()).substring(0, 120)
    const url = base + "/storage/v1/object/public/" + k.SUPABASE_BUCKET + "/" + path
    sfxLog("Capture", "uploaded → " + url)
    return url
  }
}
