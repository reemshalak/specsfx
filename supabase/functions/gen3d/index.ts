// gen3d — free SpecsFX 3D generation through Hugging Face Spaces (no card, no paid API).
//
//   POST {mode: "text", prompt}     → {ok, status: "RUN", jobId}
//   POST {mode: "image", imageUrl}  → {ok, status: "RUN", jobId}
//   POST {jobId}                    → {ok, status: "RUN"} | {ok, status: "DONE", url, provider} | {ok: false, status: "FAIL", reason}
//
// Chain (all free Spaces, ZeroGPU quota; HF_TOKEN secret optional = more quota):
//   image → tencent/Hunyuan3D-2 /shape_generation → trellis-community/TRELLIS /generate_and_extract_glb
//   text  → black-forest-labs/FLUX.1-schnell /infer (product image) → the image chain above
// (The official Hunyuan Space has text-to-3D switched off and its texture step is currently broken,
//  so text goes through FLUX and the mesh is untextured — the apps give it a material.)
//
// The job runs in the background (EdgeRuntime.waitUntil). Its result is written once to the bucket as
// products/jobs/<jobId>.done.json or .fail.json (insert-only, so the anon policy is enough); polls read it.
// The GLB lands in specsfx-library/products/gen-<jobId>.glb.
import {Client, handle_file} from "npm:@gradio/client@1.8.0"

const BUCKET = Deno.env.get("SPECSFX_BUCKET") ?? "specsfx-library"
const HF_TOKEN = Deno.env.get("HF_TOKEN") || undefined
const SPACES = {hunyuan: "tencent/Hunyuan3D-2", trellis: "trellis-community/TRELLIS", flux: "black-forest-labs/FLUX.1-schnell"}
const JOB_TIMEOUT_MS = 6 * 60 * 1000
const cors = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS"}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status, headers: {...cors, "Content-Type": "application/json"}})
const log = (m: string) => console.log("[SpecsFX][Gen3D] " + m)

function storage() {
  const base = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "")
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? ""
  if (!base || !key) throw new Error("SUPABASE_URL / key missing")
  const pub = (p: string) => `${base}/storage/v1/object/public/${BUCKET}/${p}`
  const put = async (p: string, body: BodyInit, type: string) => {
    const r = await fetch(`${base}/storage/v1/object/${BUCKET}/${p}`, {method: "POST", headers: {Authorization: "Bearer " + key, apikey: key, "Content-Type": type}, body})
    if (!r.ok) throw new Error("storage " + r.status + " " + (await r.text()).slice(0, 120))
    return pub(p)
  }
  return {pub, put}
}

const connect = (id: string) => Client.connect(id, HF_TOKEN ? {hf_token: HF_TOKEN as `hf_${string}`} : {})
const firstGlb = (data: any[]): string | null => {
  for (const d of data ?? []) {
    const v = d?.value ?? d
    const u = v?.url ?? v?.path
    if (typeof u === "string" && /\.glb($|\?)/i.test(u)) return v.url ?? u
  }
  return null
}
const errText = (e: unknown) => (typeof e === "object" && e && "message" in (e as any) ? String((e as any).message) : String(e)).slice(0, 160)

async function hunyuan(imageUrl: string): Promise<string> {
  const c = await connect(SPACES.hunyuan)
  const r: any = await c.predict("/shape_generation", {image: handle_file(imageUrl), steps: 30, octree_resolution: 256, check_box_rembg: true, randomize_seed: true})
  const u = firstGlb(r.data)
  if (!u) throw new Error("no GLB in Hunyuan result")
  return u
}

async function trellis(imageUrl: string): Promise<string> {
  const c = await connect(SPACES.trellis)
  try { await c.predict("/start_session", {}) } catch { /* older builds have no session step */ }
  const r: any = await c.predict("/generate_and_extract_glb", {image: handle_file(imageUrl), multiimages: [], seed: 0, mesh_simplify: 0.95, texture_size: 1024})
  const u = firstGlb(r.data)
  if (!u) throw new Error("no GLB in TRELLIS result")
  return u
}

async function fluxImage(prompt: string): Promise<string> {
  const c = await connect(SPACES.flux)
  const r: any = await c.predict("/infer", {prompt: `product photo of ${prompt}, single object, centered, full view, plain white background, soft studio lighting`, width: 768, height: 768, num_inference_steps: 4, randomize_seed: true})
  const u = r.data?.[0]?.url
  if (!u) throw new Error("no image from FLUX")
  return u
}

/** The whole job; never throws — writes a .done or .fail marker. */
async function runJob(jobId: string, mode: "text" | "image", input: {prompt?: string; imageUrl?: string}) {
  const st = storage()
  const reasons: string[] = []
  try {
    let image = input.imageUrl ?? ""
    if (mode === "text") {
      image = await fluxImage(input.prompt!)
      log(jobId + " FLUX image ready")
    }
    let glbUrl = "", provider = ""
    for (const [name, fn] of [["hunyuan3d-2", hunyuan], ["trellis", trellis]] as const) {
      try {
        glbUrl = await fn(image)
        provider = name
        break
      } catch (e) {
        reasons.push(name + ": " + errText(e))
        log(jobId + " " + name + " failed: " + errText(e))
      }
    }
    if (!glbUrl) throw new Error(reasons.join("; ") || "no provider answered")
    const g = await fetch(glbUrl, {headers: HF_TOKEN ? {Authorization: "Bearer " + HF_TOKEN} : {}})
    if (!g.ok) throw new Error("GLB download " + g.status)
    const url = await st.put(`products/gen-${jobId}.glb`, await g.arrayBuffer(), "model/gltf-binary")
    await st.put(`products/jobs/${jobId}.done.json`, JSON.stringify({url, provider, mode, prompt: input.prompt ?? null}), "application/json")
    log(jobId + " done via " + provider + " → " + url)
  } catch (e) {
    const reason = errText(e)
    log(jobId + " FAIL " + reason)
    try { await st.put(`products/jobs/${jobId}.fail.json`, JSON.stringify({reason}), "application/json") } catch { /* nothing more to do */ }
  }
}

async function poll(jobId: string) {
  if (!/^[a-z0-9-]{6,40}$/.test(jobId)) return json({ok: false, status: "FAIL", reason: "bad jobId"}, 400)
  const st = storage()
  const done = await fetch(st.pub(`products/jobs/${jobId}.done.json`))
  if (done.ok) {
    const d = await done.json()
    return json({ok: true, status: "DONE", url: d.url, provider: d.provider})
  }
  const fail = await fetch(st.pub(`products/jobs/${jobId}.fail.json`))
  if (fail.ok) return json({ok: false, status: "FAIL", reason: (await fail.json()).reason})
  const started = parseInt(jobId.split("-")[0], 36)
  if (Date.now() - started > JOB_TIMEOUT_MS) return json({ok: false, status: "FAIL", reason: "timed out (free Spaces busy)"})
  return json({ok: true, status: "RUN", jobId})
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", {headers: cors})
  if (req.method !== "POST") return json({ok: false, reason: "POST only"}, 405)
  let input: any
  try { input = await req.json() } catch { return json({ok: false, reason: "bad JSON"}, 400) }
  try {
    if (input.jobId) return await poll(String(input.jobId))
    const mode = input.mode === "image" ? "image" : "text"
    const prompt = String(input.prompt ?? "").trim().slice(0, 200)
    if (mode === "text" && !prompt) return json({ok: false, reason: "prompt required"}, 400)
    if (mode === "image" && !input.imageUrl) return json({ok: false, reason: "imageUrl required"}, 400)
    storage() // fail fast if the function can't write results
    const jobId = Date.now().toString(36) + "-" + crypto.randomUUID().slice(0, 8)
    const job = runJob(jobId, mode, {prompt, imageUrl: input.imageUrl})
    // keep working after we answer (Supabase Edge Runtime); plain Deno just keeps the promise alive
    const rt = (globalThis as any).EdgeRuntime
    if (rt?.waitUntil) rt.waitUntil(job)
    log(mode + " job " + jobId + " started" + (HF_TOKEN ? " (HF token)" : " (anonymous)"))
    return json({ok: true, status: "RUN", jobId, provider: "hf-spaces"})
  } catch (e) {
    log("error: " + errText(e))
    return json({ok: false, reason: errText(e)})
  }
})
