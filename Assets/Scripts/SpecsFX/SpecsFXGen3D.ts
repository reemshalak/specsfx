/**
 * SpecsFXGen3D — product 3D generation with a fallback chain ([SpecsFX][Gen3D]):
 *   1. free Hugging Face Spaces (Hunyuan3D-2, TRELLIS; FLUX for text) through the Supabase Edge Function `gen3d`
 *      (text-to-3D and image-to-3D; the function runs the job and stores the GLB in the bucket)
 *   2. text: Snap3D through the Remote Service Gateway · photo: Tripo3D when TRIPO_API_KEY has credits
 *   3. the bundled product model (nothing changes)
 * Never throws; resolves with which provider worked and why the others didn't.
 *
 * Owns: HTTP + polling for generation. Must not: touch UI (progress via callback).
 */
import {setTimeout} from "SpectaclesInteractionKit.lspkg/Utils/FunctionTimingUtils"
import {Snap3D} from "RemoteServiceGateway.lspkg/HostedSnap/Snap3D"
import {Snap3DTypes} from "RemoteServiceGateway.lspkg/HostedSnap/Snap3DTypes"
import {hasSupabase, hasTripoKey, keys} from "./SpecsFXConfig"
import {sfxLog} from "./SpecsFXLog"
import {SpecsFXNet} from "./SpecsFXNet"

const internet = require("LensStudio:InternetModule") as InternetModule
const remoteMedia = require("LensStudio:RemoteMediaModule") as RemoteMediaModule

export type Gen3DMode = "text" | "image"
export interface Gen3DResult {
  ok: boolean
  asset: GltfAsset | null
  provider: "hunyuan" | "snap3d" | "tripo" | "bundled"
  url: string
  reasons: string[]
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(() => r(), ms))

export class SpecsFXGen3D {
  hunyuanTimeoutMs = 180000
  snap3dTimeoutMs = 90000
  constructor(private net: SpecsFXNet) {}

  /** The sample product photo used for image-to-3D (the uploaded one in the bucket). */
  samplePhotoUrl(): string {
    const k = keys()
    if (k.TRIPO_SAMPLE_IMAGE_URL) return k.TRIPO_SAMPLE_IMAGE_URL
    return k.SUPABASE_URL.replace(/\/$/, "") + "/storage/v1/object/public/" + k.SUPABASE_BUCKET + "/products/serum-sample.jpg"
  }

  async generate(mode: Gen3DMode, prompt: string, onProgress: (p: number, line: string) => void, imageUrl: string = ""): Promise<Gen3DResult> {
    const reasons: string[] = []
    const what = mode === "text" ? '"' + prompt + '"' : imageUrl ? "the captured object " + imageUrl : "the sample photo"
    sfxLog("Gen3D", mode + "-to-3D for " + what)
    // 1. Hunyuan via gen3d
    if (hasSupabase()) {
      try {
        onProgress(0.05, "Sending to the free 3D generator…")
        const url = await this.hunyuan(mode, prompt, onProgress, imageUrl)
        onProgress(0.9, "Loading your model…")
        const asset = await this.loadGlb(url)
        sfxLog("Gen3D", "Hunyuan 3D ok → " + url)
        return {ok: true, asset, provider: "hunyuan", url, reasons}
      } catch (e) {
        reasons.push("Hunyuan: " + e)
        sfxLog("Gen3D", "Hunyuan 3D unavailable (" + e + ") → next provider")
      }
    } else reasons.push("Hunyuan: no Supabase keys")
    // 2a. text → Snap3D
    if (mode === "text") {
      try {
        onProgress(0.3, "Trying Snap3D…")
        const asset = await this.snap3d(prompt)
        sfxLog("Gen3D", "Snap3D ok")
        return {ok: true, asset, provider: "snap3d", url: "", reasons}
      } catch (e) {
        reasons.push("Snap3D: " + e)
        sfxLog("Gen3D", "Snap3D unavailable (" + e + ") → bundled model")
      }
    }
    // 2b. photo → Tripo3D (optional, only with a key)
    if (mode === "image" && !imageUrl && hasTripoKey()) {
      const r = await this.net.tripoFromSample(onProgress)
      if (r.ok && r.asset) return {ok: true, asset: r.asset, provider: "tripo", url: "", reasons}
      reasons.push("Tripo3D: " + r.reason)
    }
    sfxLog("Gen3D", "all providers failed → keeping the bundled model (" + reasons.join("; ") + ")")
    return {ok: false, asset: null, provider: "bundled", url: "", reasons}
  }

  private async call(body: object): Promise<any> {
    const k = keys()
    const resp = await internet.fetch(
      new Request(k.SUPABASE_URL.replace(/\/$/, "") + "/functions/v1/gen3d", {
        method: "POST",
        headers: {"Content-Type": "application/json", apikey: k.SUPABASE_ANON_KEY, Authorization: "Bearer " + k.SUPABASE_ANON_KEY},
        body: JSON.stringify(body)
      })
    )
    const txt = await resp.text()
    if (resp.status === 404) throw "gen3d function not deployed"
    let j: any = null
    try {
      j = JSON.parse(txt)
    } catch (e) {
      throw "HTTP " + resp.status
    }
    if (!j.ok) throw j.reason || "HTTP " + resp.status
    return j
  }

  private async hunyuan(mode: Gen3DMode, prompt: string, onProgress: (p: number, line: string) => void, imageUrl: string = ""): Promise<string> {
    const start = Date.now()
    const sub = await this.call(mode === "text" ? {mode, prompt} : {mode, imageUrl: imageUrl || this.samplePhotoUrl()})
    sfxLog("Gen3D", "Hunyuan job " + sub.jobId)
    while (Date.now() - start < this.hunyuanTimeoutMs) {
      await wait(4000)
      const q = await this.call({jobId: sub.jobId})
      const el = (Date.now() - start) / 1000
      onProgress(Math.min(0.85, 0.1 + el / 120), "Building it on a free GPU… " + Math.round(el) + " s")
      if (q.status === "DONE" && q.url) return q.url
    }
    throw "timed out"
  }

  loadGlb(url: string): Promise<GltfAsset> {
    return new Promise((resolve, reject) => {
      const res = internet.makeResourceFromUrl(url)
      remoteMedia.loadResourceAsGltfAsset(res, (g) => resolve(g), (err) => reject("GLB load: " + err))
    })
  }

  private snap3d(prompt: string): Promise<GltfAsset> {
    return new Promise((resolve, reject) => {
      let done = false
      setTimeout(() => {
        if (!done) reject("timed out")
        done = true
      }, this.snap3dTimeoutMs)
      try {
        Snap3D.submitAndGetStatus({prompt, format: "glb", refine: false, use_vertex_color: false})
          .then((r) => {
            r.event.add(([value, data]) => {
              if (done) return
              if (value === "base_mesh" || value === "refined_mesh") {
                done = true
                resolve((data as Snap3DTypes.GltfAssetData).gltfAsset)
              } else if (value === "failed") {
                done = true
                reject((data as Snap3DTypes.ErrorData).errorMsg || "failed")
              }
            })
          })
          .catch((e) => {
            if (!done) reject(String(e))
            done = true
          })
      } catch (e) {
        done = true
        reject(String(e))
      }
    })
  }
}
