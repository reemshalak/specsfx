/**
 * SpecsFXNet — slow network steps with timeouts and fallbacks:
 *  - Tripo3D image-to-3D from a bundled sample image URL ([SpecsFX][Tripo3D]).
 *    The bundled model stays visible while it runs and is kept on failure.
 *  - "Send to my library": uploads the shot manifest to Supabase Storage
 *    ([SpecsFX][Upload]); falls back to a clearly-labelled stand-in link.
 *
 * Owns: HTTP calls, polling, timeouts. Must not: touch UI — reports progress via callbacks.
 */
import {setTimeout} from "SpectaclesInteractionKit.lspkg/Utils/FunctionTimingUtils"
import {keys, hasSupabase, hasTripoKey} from "./SpecsFXConfig"
import {sfxLog} from "./SpecsFXLog"

const internet = require("LensStudio:InternetModule") as InternetModule
const remoteMedia = require("LensStudio:RemoteMediaModule") as RemoteMediaModule

export interface TripoResult {
  ok: boolean
  asset: GltfAsset | null
  reason: string
}

export interface UploadResult {
  ok: boolean
  url: string
  standIn: boolean
  reason: string
}

function timeoutPromise<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let done = false
    setTimeout(() => {
      if (done) return
      done = true
      reject(label + " timed out after " + ms + " ms")
    }, ms)
    p.then(
      (v) => {
        if (done) return
        done = true
        resolve(v)
      },
      (e) => {
        if (done) return
        done = true
        reject(e)
      }
    )
  })
}

function wait(ms: number): Promise<void> {
  return new Promise<void>((r) => setTimeout(() => r(), ms))
}

export class SpecsFXNet {
  tripoTimeoutMs = 150000
  uploadTimeoutMs = 12000

  /** Tripo3D image→3D. onProgress(0..1, line). Never throws; resolves ok=false on any failure. */
  async tripoFromSample(onProgress: (p: number, line: string) => void): Promise<TripoResult> {
    if (!hasTripoKey()) {
      onProgress(0.4, "Looking for a Tripo3D key…")
      await wait(1500)
      sfxLog("Tripo3D", "no TRIPO_API_KEY / sample image URL configured → fallback: bundled model kept")
      return {ok: false, asset: null, reason: "no Tripo3D key"}
    }
    const started = Date.now()
    try {
      sfxLog("Tripo3D", "POST /v2/openapi/task (image_to_model)")
      onProgress(0.05, "Sending your photo to Tripo3D…")
      const createResp = await timeoutPromise(
        internet.fetch(
          new Request("https://api.tripo3d.ai/v2/openapi/task", {
            method: "POST",
            headers: {"Content-Type": "application/json", Authorization: "Bearer " + keys().TRIPO_API_KEY},
            body: JSON.stringify({type: "image_to_model", file: {type: "jpg", url: keys().TRIPO_SAMPLE_IMAGE_URL}})
          })
        ),
        15000,
        "Tripo3D create"
      )
      const created = await createResp.json()
      const taskId = created?.data?.task_id
      if (!createResp.ok || !taskId) {
        sfxLog("Tripo3D", "create failed: HTTP " + createResp.status + " " + JSON.stringify(created).substring(0, 200))
        return {ok: false, asset: null, reason: "Tripo3D refused the request"}
      }
      sfxLog("Tripo3D", "task " + taskId + " created; polling")
      let modelUrl = ""
      while (Date.now() - started < this.tripoTimeoutMs) {
        await wait(4000)
        const r = await timeoutPromise(
          internet.fetch(
            new Request("https://api.tripo3d.ai/v2/openapi/task/" + taskId, {
              method: "GET",
              headers: {Authorization: "Bearer " + keys().TRIPO_API_KEY}
            })
          ),
          15000,
          "Tripo3D poll"
        )
        const j = await r.json()
        const st = j?.data?.status
        const prog = Number(j?.data?.progress) || 0
        onProgress(0.1 + 0.8 * (prog / 100), "Building your 3D product… " + prog + "%")
        if (st === "success") {
          const out = j.data.output || {}
          modelUrl = out.pbr_model || out.model || out.base_model || j?.data?.result?.pbr_model?.url || ""
          break
        }
        if (st === "failed" || st === "cancelled" || st === "banned" || st === "expired") {
          sfxLog("Tripo3D", "task ended with status " + st)
          return {ok: false, asset: null, reason: "Tripo3D task " + st}
        }
      }
      if (!modelUrl) {
        sfxLog("Tripo3D", "timeout after " + this.tripoTimeoutMs + " ms")
        return {ok: false, asset: null, reason: "Tripo3D timed out"}
      }
      onProgress(0.92, "Downloading the model…")
      sfxLog("Tripo3D", "downloading GLB")
      const asset = await timeoutPromise(
        new Promise<GltfAsset>((resolve, reject) => {
          const res = internet.makeResourceFromUrl(modelUrl)
          remoteMedia.loadResourceAsGltfAsset(res, (g) => resolve(g), (err) => reject(err))
        }),
        30000,
        "Tripo3D download"
      )
      sfxLog("Tripo3D", "model ready in " + Math.round((Date.now() - started) / 1000) + " s")
      return {ok: true, asset, reason: ""}
    } catch (e) {
      sfxLog("Tripo3D", "error: " + e + " → fallback: bundled model kept")
      return {ok: false, asset: null, reason: "network error"}
    }
  }

  /** Upload a shot manifest; resolves with a public URL or a stand-in link. */
  async uploadShot(manifest: string, productId: string, fileId?: string): Promise<UploadResult> {
    const id = fileId || productId + "-" + Date.now().toString(36)
    const standIn = "https://specsfx.app/library/" + id + ".glb"
    if (!hasSupabase()) {
      await wait(1400)
      sfxLog("Upload", "no Supabase URL/anon key configured → stand-in link " + standIn)
      return {ok: false, url: standIn, standIn: true, reason: "no Supabase key"}
    }
    const base = keys().SUPABASE_URL.replace(/\/$/, "")
    const path = "shots/" + id + ".json"
    try {
      sfxLog("Upload", "PUT storage/v1/object/" + keys().SUPABASE_BUCKET + "/" + path)
      const resp = await timeoutPromise(
        internet.fetch(
          new Request(base + "/storage/v1/object/" + keys().SUPABASE_BUCKET + "/" + path, {
            method: "POST",
            headers: {
              apikey: keys().SUPABASE_ANON_KEY,
              Authorization: "Bearer " + keys().SUPABASE_ANON_KEY,
              "Content-Type": "application/json",
              "x-upsert": "true"
            },
            body: manifest
          })
        ),
        this.uploadTimeoutMs,
        "Supabase upload"
      )
      if (!resp.ok) {
        const txt = await resp.text()
        sfxLog("Upload", "HTTP " + resp.status + " " + txt.substring(0, 160) + " → stand-in link")
        return {ok: false, url: standIn, standIn: true, reason: "upload refused (" + resp.status + ")"}
      }
      const url = base + "/storage/v1/object/public/" + keys().SUPABASE_BUCKET + "/" + path
      sfxLog("Upload", "uploaded → " + url)
      return {ok: true, url, standIn: false, reason: ""}
    } catch (e) {
      sfxLog("Upload", "error: " + e + " → stand-in link " + standIn)
      return {ok: false, url: standIn, standIn: true, reason: "network error"}
    }
  }
}
