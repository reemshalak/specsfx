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
  /** longest side of the uploaded JPEG */
  maxSide = 768
  lastStill: Texture | null = null
  lastUrl = ""

  async capture(): Promise<CaptureResult> {
    let frame: Texture
    try {
      frame = await this.grabFrame()
    } catch (e) {
      sfxLog("Capture", "no camera frame: " + e)
      return {ok: false, url: "", still: null, reason: "no camera frame (" + e + ")"}
    }
    let still: Texture
    try {
      still = this.crop(frame)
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

  /** centre square crop, nearest-neighbour downscale to maxSide */
  private crop(src: Texture): Texture {
    const W = src.getWidth(), H = src.getHeight()
    const side = Math.floor(Math.min(W, H) * this.cropFraction)
    const x0 = Math.floor((W - side) / 2), y0 = Math.floor((H - side) / 2)
    const px = new Uint8Array(side * side * 4)
    ;(src.control as ProceduralTextureProvider).getPixels(x0, y0, side, side, px)
    const out = Math.min(side, this.maxSide)
    if (out === side) {
      const t = ProceduralTextureProvider.createWithFormat(side, side, TextureFormat.RGBA8Unorm)
      ;(t.control as ProceduralTextureProvider).setPixels(0, 0, side, side, px)
      return t
    }
    const dst = new Uint8Array(out * out * 4)
    const k = side / out
    for (let y = 0; y < out; y++) {
      const sy = Math.floor(y * k) * side
      for (let x = 0; x < out; x++) {
        const s = (sy + Math.floor(x * k)) * 4, d = (y * out + x) * 4
        dst[d] = px[s]
        dst[d + 1] = px[s + 1]
        dst[d + 2] = px[s + 2]
        dst[d + 3] = 255
      }
    }
    const t = ProceduralTextureProvider.createWithFormat(out, out, TextureFormat.RGBA8Unorm)
    ;(t.control as ProceduralTextureProvider).setPixels(0, 0, out, out, dst)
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
