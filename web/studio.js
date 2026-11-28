/*
 * SpecsFX Studio web — the studio, library and shots storyboard, live-synced with the Lens through
 * one Supabase row (scene_state, code DEMO by default). Logs: [SpecsFX][Web].
 *
 * Coordinates match the Lens: product position is its local cm in the Lens set; the web scene is
 * centred on the Lens's default product spot (ORIGIN). Turn = degrees, size = Lens scale factor.
 */
import * as THREE from "three"
import {OrbitControls} from "three/addons/controls/OrbitControls.js"
import {TransformControls} from "three/addons/controls/TransformControls.js"
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js"

const D = window.SFX_DATA
const cfg = window.SPECSFX_CONFIG || {}
const $ = (id) => document.getElementById(id)
const log = (m) => console.log("[SpecsFX][Web] " + m)
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c])
const PRESET = Object.fromEntries(D.PRESETS.map((p) => [p.id, p]))
// "Your music": an uploaded track on the Audio lane (added with ♪ Your music, not from the preset list)
PRESET.music = PRESET.music || {id: "music", name: "Your music", cat: "Audio", track: "Audio", len: D.TIMELINE_LEN, h: ["#ffd166", "#ff7aa8"]}
const ORIGIN = {x: 0, y: -42, z: -110}
const MODEL_H = {can: 22, serum: 25, perfume: 22} // Lens model height (cm) at size 1 in the studio
const REAL_H = {can: 12.2, serum: 10, perfume: 11} // real world: size 1 = life size
const GLB = {can: "SodaCan", serum: "SerumBottle", perfume: "PerfumeBottle"}
const BACKDROP_COLORS = {room: ["#c3b8a9", "#8b7863"], green: ["#5fe08a", "#2fb85c"], studio: ["#fdfcfa", "#e9e4dc"], irid: ["#e9d4ff", "#b8ecff"], sunset: ["#ffb38a", "#b59cff"]}
const GHOST = '<svg viewBox="0 0 100 116" aria-hidden="true"><defs><linearGradient id="gb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#f7f2ff"/><stop offset="1" stop-color="#e6f5ff"/></linearGradient></defs><path d="M14 104V48a36 36 0 0 1 72 0v56l-12-9-12 9-12-9-12 9-12-9z" fill="url(#gb)" stroke="#fff" stroke-width="2"/><path d="M14 60a36 36 0 0 1 72 0" fill="none" stroke="#ffd1ec" stroke-opacity=".6" stroke-width="3"/><rect x="20" y="44" width="26" height="18" rx="7" fill="#3a3346"/><rect x="54" y="44" width="26" height="18" rx="7" fill="#3a3346"/><rect x="46" y="50" width="8" height="3" rx="1.5" fill="#3a3346"/><rect x="24" y="47" width="8" height="4" rx="2" fill="#b8ecff" opacity=".8"/><rect x="58" y="47" width="8" height="4" rx="2" fill="#d9ccff" opacity=".8"/><path d="M40 74q10 9 20 0" fill="none" stroke="#3a3346" stroke-width="3" stroke-linecap="round"/><ellipse cx="28" cy="72" rx="5" ry="3" fill="#ffc6df" opacity=".8"/><ellipse cx="72" cy="72" rx="5" ry="3" fill="#ffc6df" opacity=".8"/></svg>'
const PRODUCT_SVG = {
  can: '<svg viewBox="0 0 60 110" height="150"><rect x="8" y="10" width="44" height="92" rx="9" fill="#5fb8a8"/><rect x="8" y="40" width="44" height="34" fill="#f4c95d" opacity=".85"/><rect x="12" y="4" width="36" height="10" rx="4" fill="#cfd4d8"/></svg>',
  serum: '<svg viewBox="0 0 60 110" height="150"><rect x="25" y="2" width="10" height="20" rx="3" fill="#2b2530"/><rect x="21" y="18" width="18" height="10" rx="2" fill="#d8c8b8"/><rect x="10" y="28" width="40" height="78" rx="10" fill="#f3d6c4"/><rect x="16" y="56" width="28" height="22" rx="3" fill="#fff" opacity=".8"/></svg>',
  perfume: '<svg viewBox="0 0 60 110" height="150"><rect x="20" y="4" width="20" height="18" rx="4" fill="#c9a96e"/><rect x="26" y="20" width="8" height="10" fill="#c9a96e"/><rect x="6" y="30" width="48" height="74" rx="14" fill="#e6cfff"/><rect x="16" y="56" width="28" height="16" rx="3" fill="#fff" opacity=".75"/></svg>'
}

// ------------------------------------------------------------------ state
const scene = {product: "serum", x: 0, y: -42, z: -110, rot_y: 0, scale: 1, backdrop: "irid", key_light: 72, fill_light: 45, rim_light: 70, clips: [], real_world: false}
const ui = {rimColor: 0, ratio: "16:9", showFrame: true, time: 0, playing: false, cat: "All", mode: "translate", view: "studio", libFilter: "All", libQuery: ""}
let code = (localStorage.getItem("sfx_code") || "DEMO").toUpperCase()
let sb = null, channel = null, connected = false, sampleMode = true
let lastSentRev = 0, sendTimer = 0, pending = false, lastSendAt = 0, transforming = false
let takes = []

// ------------------------------------------------------------------ helpers
function toast(msg) {
  const t = $("toast"); t.textContent = msg; t.hidden = false
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 2600)
}
function say(msg) { $("bubble").textContent = msg }
function loading(on, line) {
  if (line) $("loadingLine").textContent = line
  $("loading").classList.toggle("hide", !on)
}
function setPill(state, text) {
  $("syncPill").className = "pill " + (state === "ok" ? "ok" : state === "idle" ? "idle" : "")
  $("syncText").textContent = text
}
function heightCm() { return (scene.real_world ? REAL_H : MODEL_H)[scene.product] * scene.scale }

// ------------------------------------------------------------------ 3D
let renderer, cam, s3, orbit, gizmo, prodRoot, prodModel, wallMat, floorMat, keyL, fillL, rimL, orbs = {}
const loader = new GLTFLoader(), modelCache = {}
function init3D() {
  const canvas = $("three")
  try { renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: false}) } catch (e) { $("noweb").hidden = false; log("WebGL unavailable"); return false }
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  s3 = new THREE.Scene()
  cam = new THREE.PerspectiveCamera(38, 1, 1, 5000)
  orbit = new OrbitControls(cam, canvas)
  orbit.enableDamping = true
  resetView()
  // room: curved backdrop + floor
  wallMat = new THREE.MeshStandardMaterial({color: "#c3b8a9", roughness: 0.95, side: THREE.DoubleSide})
  floorMat = new THREE.MeshStandardMaterial({color: "#8b7863", roughness: 0.9})
  const floor = new THREE.Mesh(new THREE.CircleGeometry(320, 64), floorMat)
  floor.rotation.x = -Math.PI / 2; floor.position.y = -40; s3.add(floor)
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(260, 260, 260, 64, 1, true, Math.PI * 0.75, Math.PI * 0.5), wallMat)
  wall.position.set(0, 90, 120); s3.add(wall)
  // table (the studio pedestal)
  const table = new THREE.Mesh(new THREE.CylinderGeometry(22, 24, 40, 48), new THREE.MeshStandardMaterial({color: "#efe7de", roughness: 0.6}))
  table.position.y = -20; s3.add(table)
  // lights + orbs
  s3.add(new THREE.HemisphereLight("#fff6ee", "#6b5b4b", 0.55))
  keyL = new THREE.DirectionalLight("#fff3e0", 2); keyL.position.set(-50, 70, 60)
  fillL = new THREE.DirectionalLight("#e8f0ff", 1); fillL.position.set(60, 30, 50)
  rimL = new THREE.PointLight(D.RIM_COLORS[0], 3, 0, 1.2); rimL.position.set(0, 50, -45)
  for (const [k, l, c] of [["key", keyL, "#fff3c4"], ["fill", fillL, "#d6e6ff"], ["rim", rimL, D.RIM_COLORS[0]]]) {
    s3.add(l)
    const orb = new THREE.Mesh(new THREE.SphereGeometry(2.6, 20, 14), new THREE.MeshBasicMaterial({color: c, transparent: true, opacity: 0.9}))
    orb.position.copy(l.position).multiplyScalar(0.55); s3.add(orb); orbs[k] = orb
  }
  // product
  prodRoot = new THREE.Group(); s3.add(prodRoot)
  gizmo = new TransformControls(cam, canvas)
  gizmo.setSize(0.85)
  gizmo.attach(prodRoot)
  gizmo.addEventListener("dragging-changed", (e) => { orbit.enabled = !e.value; transforming = e.value; if (!e.value) changed("gizmo") })
  gizmo.addEventListener("objectChange", () => { readGizmo(); changed("gizmo", true) })
  s3.add(gizmo)
  new ResizeObserver(resize).observe($("stage"))
  resize()
  renderer.setAnimationLoop(tick)
  return true
}
function resetView() { cam.position.set(0, 34, 120); orbit.target.set(0, 12, 0); orbit.update() }
function resize() {
  const st = $("stage"), w = st.clientWidth, h = st.clientHeight
  if (!renderer) return
  renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix()
  // camera frame overlay at the chosen ratio
  const [a, b] = ui.ratio.split(":").map(Number), r = a / b
  let fw = w * 0.78, fh = fw / r
  if (fh > h * 0.78) { fh = h * 0.78; fw = fh * r }
  Object.assign($("frame").style, {width: fw + "px", height: fh + "px"})
}
async function loadModel(id) {
  if (modelCache[id]) return modelCache[id]
  const urls = ["../Assets/GeneratedMeshes/" + GLB[id] + ".glb"]
  if (sb) urls.push(sb.storage.from(cfg.SUPABASE_BUCKET || "specsfx-library").getPublicUrl("products/" + GLB[id] + ".glb").data.publicUrl)
  for (const u of urls) {
    try {
      const g = await loader.loadAsync(u)
      const m = g.scene, box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3())
      const k = 1 / (size.y || 1) // normalise to 1 cm tall, base at 0
      m.scale.setScalar(k)
      const b2 = new THREE.Box3().setFromObject(m), c = b2.getCenter(new THREE.Vector3())
      m.position.set(-c.x, -b2.min.y, -c.z)
      const wrap = new THREE.Group(); wrap.add(m)
      log("model " + id + " from " + u)
      return (modelCache[id] = wrap)
    } catch (e) { /* try the next source */ }
  }
  // stand-in: a simple lathe shape, 1 cm tall
  const pts = id === "can" ? [[0, 0], [0.27, 0], [0.3, 0.05], [0.3, 0.95], [0.25, 1], [0, 1]] : [[0, 0], [0.24, 0], [0.26, 0.6], [0.12, 0.72], [0.08, 0.9], [0.06, 1], [0, 1]]
  const geo = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 40)
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({color: id === "can" ? "#5fb8a8" : id === "serum" ? "#f3d6c4" : "#e6cfff", roughness: 0.35, metalness: id === "can" ? 0.6 : 0}))
  const wrap = new THREE.Group(); wrap.add(mesh)
  log("model " + id + " stand-in (glb not reachable)")
  return (modelCache[id] = wrap)
}
async function showProduct() {
  if (!prodRoot) return
  const id = scene.product, m = await loadModel(id)
  if (id !== scene.product) return
  if (prodModel) prodRoot.remove(prodModel)
  prodModel = m; prodRoot.add(m)
  apply3D()
}
function apply3D() {
  if (!prodRoot) return
  if (!transforming) {
    prodRoot.position.set(scene.x - ORIGIN.x, scene.y - ORIGIN.y, scene.z - ORIGIN.z)
    prodRoot.rotation.set(0, THREE.MathUtils.degToRad(scene.rot_y), 0)
    prodRoot.scale.setScalar(heightCm())
  }
  const [wa, fa] = BACKDROP_COLORS[scene.backdrop] || BACKDROP_COLORS.room
  wallMat.color.set(wa); floorMat.color.set(fa)
  keyL.intensity = scene.key_light / 30; fillL.intensity = scene.fill_light / 40; rimL.intensity = scene.rim_light / 18
  rimL.color.set(D.RIM_COLORS[ui.rimColor]); orbs.rim.material.color.set(D.RIM_COLORS[ui.rimColor])
}
function readGizmo() {
  scene.x = round1(prodRoot.position.x + ORIGIN.x); scene.y = round1(prodRoot.position.y + ORIGIN.y); scene.z = round1(prodRoot.position.z + ORIGIN.z)
  scene.rot_y = Math.round(THREE.MathUtils.radToDeg(prodRoot.rotation.y))
  const base = (scene.real_world ? REAL_H : MODEL_H)[scene.product]
  scene.scale = Math.max(0.25, Math.min(40, Math.round((prodRoot.scale.y / base) * 100) / 100))
  prodRoot.scale.setScalar(base * scene.scale)
  renderInspector()
}
const round1 = (v) => Math.round(v * 10) / 10
let lastT = performance.now()
function tick(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now
  if (ui.playing) {
    ui.time += dt
    if (ui.time >= D.TIMELINE_LEN) { ui.time = D.TIMELINE_LEN; setPlaying(false) }
    renderPlayhead()
  }
  // preview motion while playing: orbit / dolly presets move the view, spin presets turn the product
  const act = activeClips()
  if (ui.playing && act.some((c) => c.preset === "orbit")) { orbit.autoRotate = true; orbit.autoRotateSpeed = 2.2 } else orbit.autoRotate = false
  if (prodModel) prodModel.rotation.y = ui.playing && act.some((c) => c.preset === "twist" || c.preset === "spin") ? prodModel.rotation.y + dt * 1.6 : 0
  orbit.update()
  renderer.render(s3, cam)
}

// ------------------------------------------------------------------ gallery, inspector, templates
function renderGallery() {
  $("cats").innerHTML = D.CATEGORIES.filter((c) => c !== "Templates").map((c) => `<button class="cat ${c === ui.cat ? "on" : ""}" role="tab" aria-selected="${c === ui.cat}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")
  const list = D.PRESETS.filter((p) => ui.cat === "All" || p.cat === ui.cat)
  $("tiles").innerHTML = list.map((p) => `<button class="tile" draggable="true" data-pid="${p.id}" style="background:linear-gradient(135deg,${p.h[0]},${p.h[1]})">${esc(p.name)}<small>${esc(p.track)} · ${p.len}s</small></button>`).join("")
}
$("cats").onclick = (e) => { const b = e.target.closest("[data-cat]"); if (b) { ui.cat = b.dataset.cat; renderGallery() } }
$("tiles").addEventListener("dragstart", (e) => { const t = e.target.closest("[data-pid]"); if (t) e.dataTransfer.setData("text/pid", t.dataset.pid) })
$("tiles").onclick = (e) => { const t = e.target.closest("[data-pid]"); if (t) addClip(t.dataset.pid, ui.time) }

function renderInspector() {
  $("products").innerHTML = D.PRODUCTS.map((p) => `<button class="${p.id === scene.product ? "on" : ""}" data-prod="${p.id}">${esc(p.name)}</button>`).join("")
  for (const [id, k] of [["px", "x"], ["py", "y"], ["pz", "z"], ["pr", "rot_y"], ["ps", "scale"]]) if (document.activeElement !== $(id)) $(id).value = scene[k]
  const h = heightCm()
  $("sizeLine").textContent = (scene.real_world ? (scene.scale === 1 ? "Life size" : scene.scale + "× life") : scene.scale + "×") + " · " + (h >= 100 ? (h / 100).toFixed(2) + " m" : Math.round(h) + " cm") + " tall" + (scene.real_world ? " · real world" : "")
  $("backdrops").innerHTML = D.BACKDROPS.map((b) => `<button class="sw ${b.id === scene.backdrop ? "on" : ""}" title="${esc(b.name)}" aria-label="${esc(b.name)}" aria-pressed="${b.id === scene.backdrop}" data-bd="${b.id}" style="background:linear-gradient(135deg,${b.swatch[0]},${b.swatch[1]})"></button>`).join("")
  for (const [id, k] of [["key", "key_light"], ["fill", "fill_light"], ["rim", "rim_light"]]) { $("l" + id).value = scene[k]; $("o" + id).textContent = Math.round(scene[k]) }
  $("rimColors").innerHTML = D.RIM_COLORS.map((c, i) => `<button class="sw ${i === ui.rimColor ? "on" : ""}" aria-label="Rim colour ${i + 1}" data-rim="${i}" style="background:${c}"></button>`).join("")
  $("ratios").innerHTML = D.RATIOS.map((r) => `<button class="${r === ui.ratio ? "on" : ""}" data-ratio="${r}">${r}</button>`).join("")
  $("frameLabel").textContent = "Camera 1 · " + ui.ratio
}
function renderTemplates() {
  $("templates").innerHTML = D.TEMPLATES.map((t) => `<button class="tpl" data-tpl="${t.id}"><b>${esc(t.name)}</b><small>${esc(t.sub)}</small></button>`).join("")
}
$("products").onclick = (e) => { const b = e.target.closest("[data-prod]"); if (b) { scene.product = b.dataset.prod; showProduct(); changed("product") } }
for (const [id, k] of [["px", "x"], ["py", "y"], ["pz", "z"], ["pr", "rot_y"], ["ps", "scale"]]) $(id).onchange = () => { const v = Number($(id).value); if (isFinite(v)) { scene[k] = k === "scale" ? Math.max(0.25, Math.min(40, v)) : v; changed("inspector") } }
$("backdrops").onclick = (e) => { const b = e.target.closest("[data-bd]"); if (b) { scene.backdrop = b.dataset.bd; changed("backdrop") } }
for (const [id, k] of [["key", "key_light"], ["fill", "fill_light"], ["rim", "rim_light"]]) $("l" + id).oninput = () => { scene[k] = Number($("l" + id).value); $("o" + id).textContent = scene[k]; changed("lights", true) }
$("rimColors").onclick = (e) => { const b = e.target.closest("[data-rim]"); if (b) { ui.rimColor = Number(b.dataset.rim); apply3D(); renderInspector() } }
$("ratios").onclick = (e) => { const b = e.target.closest("[data-ratio]"); if (b) { ui.ratio = b.dataset.ratio; resize(); renderInspector() } }
$("frameBtn").onclick = () => { ui.showFrame = !ui.showFrame; $("frame").classList.toggle("off", !ui.showFrame); $("frameBtn").setAttribute("aria-pressed", String(ui.showFrame)) }
$("resetView").onclick = () => cam && resetView()
$("templates").onclick = (e) => {
  const b = e.target.closest("[data-tpl]"); if (!b) return
  const t = D.TEMPLATES.find((x) => x.id === b.dataset.tpl)
  scene.backdrop = t.backdrop === "room" && !BACKDROP_COLORS[t.backdrop] ? "room" : t.backdrop
  scene.key_light = t.key; scene.fill_light = t.fill; scene.rim_light = t.rim; ui.rimColor = t.rimColor || 0
  scene.clips = t.clips.map(([pid, start, end]) => ({preset: pid, track: PRESET[pid]?.track || "VFX", start, len: Math.max(0.5, end - start)})).filter((c) => PRESET[c.preset])
  ui.time = 0
  changed("template"); say(t.name + " applied — press Play to preview, it's on the Lens too.")
}
function setMode(m) {
  ui.mode = m; if (gizmo) gizmo.setMode(m)
  document.querySelectorAll(".tool[data-mode]").forEach((b) => b.classList.toggle("on", b.dataset.mode === m))
}
document.querySelectorAll(".tool[data-mode]").forEach((b) => (b.onclick = () => setMode(b.dataset.mode)))

// ------------------------------------------------------------------ timeline
function activeClips() { return scene.clips.filter((c) => ui.time >= c.start && ui.time <= c.start + c.len) }
function snap(v) { return Math.round(v * 4) / 4 }
function addClip(pid, start) {
  const p = PRESET[pid]; if (!p) return
  const len = Math.min(p.len, D.TIMELINE_LEN)
  const s = Math.max(0, Math.min(D.TIMELINE_LEN - len, snap(start)))
  if (p.track === "Camera" && scene.clips.filter((c) => c.track === "Camera" && c.start < s + len && s < c.start + c.len).length >= D.MAX_CAMERA_MOVES) { toast("Up to " + D.MAX_CAMERA_MOVES + " camera moves at once"); return }
  scene.clips.push({preset: pid, track: p.track, start: s, len})
  changed("clips"); toast(p.name + " added at " + s.toFixed(2) + " s")
}
function renderTimeline() {
  const T = D.TIMELINE_LEN
  $("tracks").innerHTML = D.TRACKS.map((tr) => `<div class="track"><span class="tname">${tr}</span><div class="lane" data-track="${tr}">` +
    scene.clips.map((c, i) => c.track !== tr ? "" : `<div class="clip" data-i="${i}" style="left:${(c.start / T) * 100}%;width:${(c.len / T) * 100}%;background:linear-gradient(90deg,${(PRESET[c.preset] || {h: ["#fff", "#ddd"]}).h.join(",")})">${esc(PRESET[c.preset]?.name || c.preset)}<button class="x" data-del="${i}" aria-label="Remove clip">×</button><span class="rz" data-rz="${i}"></span></div>`).join("") +
    "</div></div>").join("") + '<div class="playhead" id="playhead"></div>'
  renderPlayhead()
}
function renderPlayhead() {
  const lane = document.querySelector(".lane"); if (!lane) return
  const tracks = $("tracks").getBoundingClientRect(), lr = lane.getBoundingClientRect()
  $("playhead").style.left = (lr.left - tracks.left + (ui.time / D.TIMELINE_LEN) * lr.width) + "px"
  $("time").textContent = ui.time.toFixed(1) + " s / " + D.TIMELINE_LEN + " s"
  const act = new Set(activeClips())
  document.querySelectorAll(".clip").forEach((el) => el.classList.toggle("active", act.has(scene.clips[Number(el.dataset.i)])))
}
$("tracks").addEventListener("dragover", (e) => { const l = e.target.closest(".lane"); if (l) { e.preventDefault(); l.classList.add("drop") } })
$("tracks").addEventListener("dragleave", (e) => { const l = e.target.closest(".lane"); if (l) l.classList.remove("drop") })
$("tracks").addEventListener("drop", (e) => {
  const l = e.target.closest(".lane"); if (!l) return
  e.preventDefault(); l.classList.remove("drop")
  const r = l.getBoundingClientRect()
  addClip(e.dataTransfer.getData("text/pid"), ((e.clientX - r.left) / r.width) * D.TIMELINE_LEN)
})
let clipDrag = null
$("tracks").addEventListener("pointerdown", (e) => {
  const del = e.target.closest("[data-del]")
  if (del) { scene.clips.splice(Number(del.dataset.del), 1); changed("clips"); return }
  const el = e.target.closest(".clip")
  if (!el) { const l = e.target.closest(".lane"); if (l) { const r = l.getBoundingClientRect(); ui.time = Math.max(0, Math.min(D.TIMELINE_LEN, ((e.clientX - r.left) / r.width) * D.TIMELINE_LEN)); renderPlayhead() } return }
  const i = Number(el.dataset.i), c = scene.clips[i], lane = el.parentElement.getBoundingClientRect()
  clipDrag = {i, resize: !!e.target.closest("[data-rz]"), x0: e.clientX, start: c.start, len: c.len, pxPerS: lane.width / D.TIMELINE_LEN, el}
  el.setPointerCapture(e.pointerId)
})
$("tracks").addEventListener("pointermove", (e) => {
  if (!clipDrag) return
  const c = scene.clips[clipDrag.i], d = (e.clientX - clipDrag.x0) / clipDrag.pxPerS, T = D.TIMELINE_LEN
  if (clipDrag.resize) c.len = Math.max(0.5, Math.min(T - c.start, snap(clipDrag.len + d)))
  else c.start = Math.max(0, Math.min(T - c.len, snap(clipDrag.start + d)))
  clipDrag.el.style.left = (c.start / T) * 100 + "%"; clipDrag.el.style.width = (c.len / T) * 100 + "%"
})
$("tracks").addEventListener("pointerup", () => { if (clipDrag) { clipDrag = null; changed("clips") } })
function setPlaying(on) {
  ui.playing = on; if (on && ui.time >= D.TIMELINE_LEN) ui.time = 0
  $("play").textContent = on ? "❚❚" : "▶"; $("play").setAttribute("aria-label", on ? "Pause" : "Play")
}
$("play").onclick = () => setPlaying(!ui.playing)

// ---------------------------------------------------------------------------------------------- your music
// Upload a track → Supabase Storage (shots/music/<code>-<time>.<ext>, public) → a "music" clip on the Audio lane
// carrying its URL. The clip syncs through scene_state like any clip, so the paired Lens downloads the same file
// (RemoteMediaModule) and plays it with the timeline. Without Supabase (sample mode) it plays only on this page.
const musicEl = new Audio()
musicEl.preload = "auto"
function musicClip() { return scene.clips.find((c) => c.preset === "music") }
$("musicBtn").onclick = () => $("musicFile").click()
$("musicFile").onchange = async (e) => {
  const f = e.target.files && e.target.files[0]
  e.target.value = ""
  if (!f) return
  if (f.size > 15 * 1024 * 1024) { toast("That file is over 15 MB — trim or compress it first"); return }
  let url = URL.createObjectURL(f)
  if (sb && !sampleMode) {
    const ext = (f.name.split(".").pop() || "mp3").toLowerCase().replace(/[^a-z0-9]/g, "")
    const bucket = cfg.SUPABASE_BUCKET || "specsfx-library", path = `shots/music/${code}-${Date.now()}.${ext}`
    toast("Uploading " + f.name + " …")
    const r = await sb.storage.from(bucket).upload(path, f, {contentType: f.type || "audio/mpeg", upsert: true})
    if (r.error) { toast("Upload failed: " + r.error.message); return }
    url = sb.storage.from(bucket).getPublicUrl(path).data.publicUrl
  }
  scene.clips = scene.clips.filter((c) => c.preset !== "music")
  scene.clips.push({preset: "music", track: "Audio", start: 0, len: D.TIMELINE_LEN, url, name: f.name.slice(0, 60)})
  musicEl.src = url
  changed("clips")
  toast(sb && !sampleMode ? "♪ " + f.name + " is on the timeline — the Specs will play it too" : "♪ " + f.name + " added (this page only: sync not connected)")
}
// keep the page's own playback in step with the timeline
setInterval(() => {
  const c = musicClip()
  if (!c || !c.url) { if (!musicEl.paused) musicEl.pause(); return }
  if (musicEl.src !== c.url) musicEl.src = c.url
  const inClip = ui.time >= c.start && ui.time < c.start + c.len
  if (ui.playing && inClip) {
    const want = ui.time - c.start
    if (musicEl.paused) { musicEl.currentTime = want; musicEl.play().catch(() => {}) }
    else if (Math.abs(musicEl.currentTime - want) > 0.35) musicEl.currentTime = want
  } else if (!musicEl.paused) musicEl.pause()
}, 120)
// Record take: captures the 3D view for the whole timeline as a video and saves it to the library (shots/<id>.mp4 + .json)
let recording = false
$("recBtn").onclick = async () => {
  if (recording) return
  const canvas = $("three")
  if (!canvas.captureStream || !window.MediaRecorder) { toast("This browser can't record video"); return }
  const type = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t))
  const rec = new MediaRecorder(canvas.captureStream(30), {mimeType: type, videoBitsPerSecond: 4e6}), chunks = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  const helper = gizmo?.getHelper ? gizmo.getHelper() : gizmo; if (helper) helper.visible = false
  recording = true; $("recBtn").classList.add("on"); $("recBtn").textContent = "● Recording"
  ui.time = 0; rec.start(250); setPlaying(true); log("record take: start " + type)
  await new Promise((ok) => { const t = setInterval(() => { if (!ui.playing || ui.time >= D.TIMELINE_LEN) { clearInterval(t); ok() } }, 100) })
  await new Promise((ok) => { rec.onstop = ok; rec.stop() })
  if (helper) helper.visible = true
  recording = false; $("recBtn").classList.remove("on"); $("recBtn").textContent = "● Rec"; setPlaying(false)
  const blob = new Blob(chunks, {type: type.split(";")[0]}), id = "web-" + Date.now().toString(36)
  log("record take: " + (blob.size / 1e6).toFixed(1) + " MB")
  if (!sb) { open(URL.createObjectURL(blob)); toast("Recorded — sample mode, not saved"); return }
  const bucket = cfg.SUPABASE_BUCKET || "specsfx-library", ext = /mp4/.test(type) ? "mp4" : "webm"
  const manifest = {takeId: id, status: "sent", recordedAt: new Date().toISOString(), source: "web", scene: {...scene, camera: {ratio: ui.ratio}}, shot: {name: "Web take " + new Date().toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"}), ratio: ui.ratio, len: D.TIMELINE_LEN}}
  toast("Hang on… saving your take")
  const v = await sb.storage.from(bucket).upload(`shots/${id}.${ext}`, blob, {contentType: blob.type, upsert: true})
  const m = await sb.storage.from(bucket).upload(`shots/${id}.json`, new Blob([JSON.stringify(manifest)], {type: "application/json"}), {contentType: "application/json", upsert: true})
  if (v.error || m.error) { log("record take upload: " + (v.error || m.error).message); toast("Couldn't save the take — " + (v.error || m.error).message); return }
  log("record take: saved shots/" + id + "." + ext); toast("Take saved to your library")
  await loadTakes(); if (typeof renderLibrary === "function") renderLibrary()
}
addEventListener("keydown", (e) => {
  if (e.target.matches("input")) return
  if (e.key === " " && ui.view === "studio") { e.preventDefault(); setPlaying(!ui.playing) }
  if (e.key === "w") setMode("translate"); if (e.key === "e") setMode("rotate"); if (e.key === "r") setMode("scale")
})

// ------------------------------------------------------------------ sync
function changed(why, live) {
  apply3D(); renderInspector()
  if (why === "clips" || why === "template") renderTimeline()
  if (!connected || (live && transforming && why !== "gizmo")) return
  pending = true
  if (!sendTimer) sendTimer = setTimeout(flush, Math.max(0, 200 - (Date.now() - lastSendAt))) // ≤ 5 writes/s
}
function flush() {
  sendTimer = 0
  if (!pending || !connected) return
  pending = false; lastSendAt = Date.now(); lastSentRev = Date.now()
  const row = Object.assign({}, scene, {code, updated_by: "web", rev: lastSentRev})
  sb.from("scene_state").upsert(row, {onConflict: "code"}).then((r) => {
    if (r.error) { setPill("warn", "Sync error — retrying"); log("write failed: " + r.error.message) }
    else setPill("ok", "Live · " + code)
  }, () => setPill("warn", "Offline — changes kept here"))
}
function applyRow(row, quiet) {
  if (!row) return
  if (row.updated_by === "web" && row.rev <= lastSentRev) return // our own echo
  if (transforming || clipDrag) return
  const prodChanged = row.product && row.product !== scene.product
  for (const k of ["product", "x", "y", "z", "rot_y", "scale", "backdrop", "key_light", "fill_light", "rim_light", "clips", "real_world"]) if (row[k] !== undefined && row[k] !== null) scene[k] = row[k]
  if (prodChanged) showProduct()
  apply3D(); renderInspector(); renderTimeline()
  if (!quiet) { say("The Lens just changed the scene — it follows you both ways."); log("row from " + row.updated_by + " rev " + row.rev) }
  ;(window.__sfxRows = window.__sfxRows || []).push({by: row.updated_by, x: row.x, backdrop: row.backdrop, at: Date.now()})
}
async function connect(newCode) {
  if (channel && sb) sb.removeChannel(channel)
  channel = null; connected = false
  code = (newCode || code).toUpperCase(); localStorage.setItem("sfx_code", code)
  if (!sb) { sampleMode = true; setPill("idle", "Sample mode · sync not connected"); return }
  setPill("warn", "Connecting to " + code + "…")
  const timeout = new Promise((r) => setTimeout(() => r({error: {message: "timeout"}}), 6000))
  const r = await Promise.race([sb.from("scene_state").select("*").eq("code", code).maybeSingle(), timeout]).catch((e) => ({error: {message: String(e)}}))
  if (r.error) { sampleMode = true; setPill("warn", "Offline — sample mode"); log("connect failed: " + r.error.message); toast("Couldn't reach your studio — working offline"); return }
  sampleMode = false; connected = true
  if (r.data) applyRow(Object.assign({}, r.data, {updated_by: "lens"}), true)
  else { pending = true; flush() }
  channel = sb.channel("scene_" + code)
    .on("postgres_changes", {event: "*", schema: "public", table: "scene_state", filter: "code=eq." + code}, (p) => applyRow(p.new))
    .subscribe((st) => log("realtime " + st))
  setPill("ok", "Live · " + code)
  log("paired with " + code)
}
$("codeBtn").onclick = () => { const f = $("codeForm"); f.hidden = !f.hidden; $("codeBtn").setAttribute("aria-expanded", String(!f.hidden)); if (!f.hidden) { $("codeIn").value = code; $("codeIn").focus() } }
$("codeForm").onsubmit = (e) => {
  e.preventDefault()
  const c = $("codeIn").value.trim().toUpperCase()
  if (!/^[A-Z0-9]{4}$/.test(c)) return toast("Codes are 4 letters or numbers")
  $("codeForm").hidden = true; connect(c).then(() => toast("Paired with " + c))
}

// ------------------------------------------------------------------ 3D generation (gen3d: Hunyuan 3D → bundled)
async function gen3d(body) {
  const r = await sb.functions.invoke("gen3d", {body})
  if (r.error) throw new Error(/not found|Failed to send/i.test(r.error.message || "") || r.error.context?.status === 404 ? "gen3d function not deployed or unreachable" : r.error.message)
  if (!r.data?.ok) throw new Error(r.data?.reason || "generation failed")
  return r.data
}
async function generateProduct(mode, prompt) {
  if (!sb) { toast("3D generation needs your Supabase keys — sample mode"); return }
  loading(true, mode === "text" ? "Making “" + prompt + "” in 3D…" : "Turning the sample photo into 3D…")
  log("gen3d " + mode + (prompt ? " “" + prompt + "”" : ""))
  try {
    const photo = cfg.SAMPLE_IMAGE_URL || sb.storage.from(cfg.SUPABASE_BUCKET || "specsfx-library").getPublicUrl("products/serum-sample.jpg").data.publicUrl
    const sub = await gen3d(mode === "text" ? {mode, prompt} : {mode, imageUrl: photo})
    const t0 = Date.now()
    let url = ""
    while (!url && Date.now() - t0 < 180000) {
      await new Promise((r) => setTimeout(r, 4000))
      const q = await gen3d({jobId: sub.jobId})
      $("loadingLine").textContent = "Hang on… building it on a free Hugging Face GPU (" + Math.round((Date.now() - t0) / 1000) + " s)"
      if (q.status === "DONE") url = q.url
    }
    if (!url) throw new Error("timed out")
    const g = await loader.loadAsync(url)
    const m = g.scene, box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3())
    m.scale.setScalar(1 / (size.y || 1))
    const b2 = new THREE.Box3().setFromObject(m), c = b2.getCenter(new THREE.Vector3())
    m.position.set(-c.x, -b2.min.y, -c.z)
    const wrap = new THREE.Group(); wrap.add(m)
    if (prodModel) prodRoot.remove(prodModel)
    prodModel = wrap; prodRoot.add(wrap); apply3D()
    $("genNote").innerHTML = 'Made with free 3D · <a href="' + esc(url) + '" download>download .glb</a>'
    toast("Your 3D product is ready")
    log("gen3d done → " + url)
  } catch (e) {
    log("gen3d fallback: " + e.message)
    $("genNote").textContent = "3D generation unavailable (" + e.message + ") — keeping the bundled " + scene.product + "."
    toast("3D generation unavailable — keeping the bundled model")
  } finally { loading(false) }
}
$("genForm").onsubmit = (e) => { e.preventDefault(); const p = $("genPrompt").value.trim(); if (p) generateProduct("text", p) }
$("genPhoto").onclick = () => generateProduct("image", "")

// ------------------------------------------------------------------ library
const SAMPLE_TAKES = [
  {name: "Take 1", product: "can", ratio: "9:16", len: 12, date: "2026-11-24", clips: ["drop", "floorbreak", "orbit", "snow", "text_title"], sample: true},
  {name: "Take 2", product: "serum", ratio: "16:9", len: 12, date: "2026-11-22", clips: ["reveal", "droplets", "orbit", "rimup"], sample: true},
  {name: "Take 3", product: "perfume", ratio: "1:1", len: 10, date: "2026-11-20", clips: ["godrays", "bokeh", "orbit"], sample: true}
]
async function loadTakes() {
  if (!sb || sampleMode) return (takes = SAMPLE_TAKES)
  const bucket = cfg.SUPABASE_BUCKET || "specsfx-library"
  try {
    const r = await sb.storage.from(bucket).list("shots", {limit: 80, sortBy: {column: "created_at", order: "desc"}})
    if (r.error) throw r.error
    const videos = {}
    for (const f of r.data || []) if (/\.(mp4|webm)$/.test(f.name)) videos[f.name.replace(/\.(mp4|webm)$/, "")] = sb.storage.from(bucket).getPublicUrl("shots/" + f.name).data.publicUrl
    const files = (r.data || []).filter((f) => /\.json$/.test(f.name))
    const got = await Promise.all(files.map(async (f) => {
      const url = sb.storage.from(bucket).getPublicUrl("shots/" + f.name).data.publicUrl
      try {
        const m = await (await fetch(url)).json(), sc = m.scene || {}, sh = m.shot || {}
        return {takeId: m.takeId || f.name, status: m.status || "sent", name: sh.name || f.name.replace(/\.json$/, ""), product: sc.product || "serum", ratio: sh.ratio || sc.camera?.ratio || "16:9", len: sh.len || 12, date: (m.recordedAt || f.created_at || "").slice(0, 16).replace("T", " "), clips: (sc.clips || []).map((c) => c.preset), manifestUrl: url, scene: sc}
      } catch (e) { return null }
    }))
    // one entry per take: a "sent" copy wins over the "recorded" mirror
    const byId = {}
    for (const t of got.filter(Boolean)) if (!byId[t.takeId] || t.status === "sent") byId[t.takeId] = t
    for (const t of Object.values(byId)) t.videoUrl = videos[t.takeId] || ""
    takes = Object.values(byId).sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    if (!takes.length) { takes = SAMPLE_TAKES; $("libNote").textContent = "No takes in your library yet — record in the Lens and tap “Send to library”. Showing samples." }
    else $("libNote").textContent = takes.length + " takes in your library."
  } catch (e) { log("library: " + (e.message || e)); takes = SAMPLE_TAKES; $("libNote").textContent = "Couldn't reach your library — showing samples." }
  return takes
}
function glbUrl(id) { return "../Assets/GeneratedMeshes/" + GLB[id] + ".glb" }
function renderLibrary() {
  const f = ui.libFilter, q = ui.libQuery.toLowerCase()
  $("libFilters").innerHTML = ["All", "Takes", "Products", "Soda can", "Serum", "Perfume"].map((x) => `<button class="${x === f ? "on" : ""}" data-f="${x}">${x}</button>`).join("")
  const items = []
  if (f !== "Products") takes.forEach((t, i) => items.push({kind: "take", i, t, title: t.name + " · " + (D.PRODUCTS.find((p) => p.id === t.product)?.name || t.product)}))
  if (f === "All" || f === "Products" || f === "Soda can" || f === "Serum" || f === "Perfume") D.PRODUCTS.forEach((p) => items.push({kind: "product", p, title: p.name}))
  const prodName = {"Soda can": "can", Serum: "serum", Perfume: "perfume"}[f]
  const list = items.filter((it) => {
    const pid = it.kind === "take" ? it.t.product : it.p.id
    if (prodName && pid !== prodName) return false
    const hay = (it.title + " " + (it.kind === "take" ? it.t.clips.join(" ") : "product")).toLowerCase()
    return !q || hay.includes(q)
  })
  $("libCards").innerHTML = list.map((it, n) => {
    if (it.kind === "take") {
      const t = it.t
      return `<button class="bcard" data-take="${it.i}"><span class="badge">${t.status === "recorded" ? "Recorded" : "Take"}</span>${t.sample ? '<span class="badge sample">Sample</span>' : ""}<div class="bthumb">${t.videoUrl ? `<video src="${esc(t.videoUrl)}" muted autoplay loop playsinline preload="metadata"></video>` : PRODUCT_SVG[t.product] || ""}</div><div class="bbody"><h3>${esc(it.title)}</h3><p class="meta">${esc(t.ratio)} · ${esc(t.len)} s · ${esc(t.date)}</p><div class="tags">${t.clips.slice(0, 6).map((c) => `<span class="tag">${esc(PRESET[c]?.name || c)}</span>`).join("")}</div></div></button>`
    }
    return `<button class="bcard" data-prod="${it.p.id}"><span class="badge">Product</span><div class="bthumb">${PRODUCT_SVG[it.p.id]}</div><div class="bbody"><h3>${esc(it.p.name)}</h3><p class="meta">${REAL_H[it.p.id]} cm real height · 3D model (.glb)</p><div class="tags"><span class="tag">Spins in 3D</span></div></div></button>`
  }).join("") || '<p class="tiny">Nothing matches that search.</p>'
}
$("libFilters").onclick = (e) => { const b = e.target.closest("[data-f]"); if (b) { ui.libFilter = b.dataset.f; renderLibrary() } }
$("libSearch").oninput = (e) => { ui.libQuery = e.target.value; renderLibrary() }
$("libCards").onclick = (e) => { const c = e.target.closest(".bcard"); if (!c) return; c.dataset.take !== undefined ? openDetail(takes[Number(c.dataset.take)]) : openDetail(null, c.dataset.prod) }

// detail modal with a spinning preview
let dR, dS, dC, dSpin, dCurrent
async function openDetail(take, prodId) {
  const id = take ? take.product : prodId
  dCurrent = {take, id}
  $("dTitle").textContent = take ? take.name + " · " + (D.PRODUCTS.find((p) => p.id === id)?.name || id) : D.PRODUCTS.find((p) => p.id === id).name
  $("dMeta").textContent = take ? `${take.ratio} · ${take.len} s · ${take.date}${take.sample ? " · sample" : ""}` : REAL_H[id] + " cm real height"
  $("dTags").innerHTML = take ? take.clips.map((c) => `<span class="tag">${esc(PRESET[c]?.name || c)}</span>`).join("") : ""
  $("dVideo").hidden = !take?.videoUrl
  $("dCanvas").hidden = !!take?.videoUrl
  if (take?.videoUrl) { $("dVideo").src = take.videoUrl; $("dVideo").play().catch(() => {}) } else $("dVideo").removeAttribute("src")
  $("dLinks").innerHTML = (take?.videoUrl ? `<a href="${esc(take.videoUrl)}" download>Video (.mp4)</a>` : "") + (take?.manifestUrl ? `<a href="${esc(take.manifestUrl)}" download>Shot manifest (.json)</a>` : take ? '<a aria-disabled="true">Manifest (sample)</a>' : "") + `<a href="${esc(glbUrl(id))}" download>Product model (.glb)</a>`
  $("dOpen").textContent = take ? "Open in studio" : "Use this product"
  $("detail").hidden = false
  if (!dR) {
    try { dR = new THREE.WebGLRenderer({canvas: $("dCanvas"), antialias: true, alpha: true}) } catch (e) { return }
    dR.outputColorSpace = THREE.SRGBColorSpace
    dS = new THREE.Scene(); dS.add(new THREE.HemisphereLight("#fff", "#b8a", 1.6)); const k = new THREE.DirectionalLight("#fff", 2.2); k.position.set(1, 2, 2); dS.add(k)
    dC = new THREE.PerspectiveCamera(30, 1, 0.01, 100); dC.position.set(0, 0.6, 3.4); dC.lookAt(0, 0.5, 0)
    dSpin = new THREE.Group(); dS.add(dSpin)
    dR.setAnimationLoop(() => { if ($("detail").hidden) return; dSpin.rotation.y += 0.012; dR.render(dS, dC) })
  }
  const cv = $("dCanvas"); dR.setSize(cv.clientWidth, cv.clientHeight, false); dC.aspect = cv.clientWidth / cv.clientHeight; dC.updateProjectionMatrix()
  dSpin.clear()
  const m = (await loadModel(id)).clone(); dSpin.add(m)
}
$("dClose").onclick = () => { $("detail").hidden = true; $("dVideo").pause() }
$("detail").onclick = (e) => { if (e.target === $("detail")) $("detail").hidden = true }
addEventListener("keydown", (e) => { if (e.key === "Escape") $("detail").hidden = true })
$("dOpen").onclick = () => {
  const {take, id} = dCurrent
  scene.product = id
  if (take) scene.clips = take.clips.filter((c) => PRESET[c]).map((c, i) => ({preset: c, track: PRESET[c].track, start: Math.min(i * 1.5, 10), len: Math.min(PRESET[c].len, D.TIMELINE_LEN - Math.min(i * 1.5, 10))}))
  if (take?.ratio) ui.ratio = take.ratio
  $("detail").hidden = true; showView("studio"); showProduct(); changed("clips"); resize()
}

// shots storyboard
function renderShots() {
  $("shotsNote").textContent = takes.some((t) => t.sample) ? "Sample storyboard — your recorded takes appear here." : takes.length + " takes"
  const T = D.TIMELINE_LEN
  $("board").innerHTML = takes.map((t, i) => {
    const [a, b] = String(t.ratio).split(":").map(Number), h = Math.round(150 * Math.min(1.6, b / a))
    const bars = (t.scene?.clips || t.clips.map((c, k) => ({preset: c, start: k * 1.5, len: PRESET[c]?.len || 3}))).map((c, k) => { const p = PRESET[c.preset] || {h: ["#fff", "#ddd"]}; return `<i style="left:${(c.start / T) * 100}%;width:${Math.max(3, (c.len / T) * 100)}%;top:${4 + (k % 4) * 6}px;background:linear-gradient(90deg,${p.h[0]},${p.h[1]})"></i>` }).join("")
    return `<article class="frameCard"><div class="shotno">Shot ${i + 1} · ${esc(t.name)}${t.sample ? " (sample)" : ""}</div><div class="pic" style="height:${h}px">${PRODUCT_SVG[t.product] || ""}</div><p class="meta">${esc(t.ratio)} · ${esc(t.len)} s · ${esc(t.date)}</p><div class="minitl" aria-label="Clip timing">${bars}</div></article>`
  }).join("")
}

// views
function showView(v) {
  ui.view = v
  for (const n of ["studio", "library", "shots"]) $("view-" + n).hidden = n !== v
  document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("on", b.dataset.view === v))
  if (v === "library") renderLibrary()
  if (v === "shots") renderShots()
  if (v === "studio") requestAnimationFrame(() => { resize(); renderPlayhead() })
}
document.querySelector(".tabbar").onclick = (e) => { const b = e.target.closest("[data-view]"); if (b) showView(b.dataset.view) }

// ------------------------------------------------------------------ start
async function start() {
  $("ghost").innerHTML = GHOST
  loading(true, "Setting up your studio.")
  // test hooks: ?sample=1 behaves as if there were no keys; ?offline=1 as if the network were down
  const qs = new URLSearchParams(location.search)
  const url = qs.get("offline") === "1" ? "https://offline.invalid" : cfg.SUPABASE_URL
  try { if (qs.get("sample") !== "1" && window.supabase && url && cfg.SUPABASE_ANON_KEY) sb = window.supabase.createClient(url, cfg.SUPABASE_ANON_KEY) } catch (e) { sb = null }
  if (!sb) log("no keys / sample mode — sync off")
  renderGallery(); renderInspector(); renderTemplates(); renderTimeline()
  const ok3d = init3D()
  loading(true, sb ? "Connecting to your Lens (code " + code + ")…" : "No keys found — opening sample mode.")
  await connect()
  loading(true, "Loading your product…")
  if (ok3d) await Promise.race([showProduct(), new Promise((r) => setTimeout(r, 8000))])
  await loadTakes()
  loading(false)
  say(connected ? "You're live with the Lens (code " + code + "). Drag the product, add presets, pick a template — the Lens follows." : "Sample mode: the studio works here; add Supabase keys to sync with the Lens.")
  log("ready (" + (connected ? "live " + code : "sample mode") + ")")
  // new takes recorded in the Lens show up here: refresh the library every 8 s while live
  setInterval(async () => {
    if (!connected) return
    const before = takes.map((t) => t.takeId + t.status).join()
    await loadTakes()
    if (takes.map((t) => t.takeId + t.status).join() !== before) {
      log("library: " + takes.length + " takes"); toast("New take from the Lens")
      if (ui.view === "library") renderLibrary(); if (ui.view === "shots") renderShots()
    }
  }, 8000)
  window.__sfx = {scene, ui, get connected() { return connected }, changed, applyRow, setTime: (t) => { ui.time = t; renderPlayhead() }}
}
start()
