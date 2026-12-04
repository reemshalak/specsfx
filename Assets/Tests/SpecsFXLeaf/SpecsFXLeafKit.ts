/**
 * SpecsFXLeafKit — shared helpers for the SpecsFX Studio LEAF scenarios (test-only; no Lens behaviour).
 *
 * SpecsFXInteractor drives real SIK interactions (hover → trigger → drag) through LEAF's scripted
 * interactor. Two test-side additions, both on the interactor only:
 *  - dragBy(): translates the interactor ray by an exact world-space delta over the drag, so a drag
 *    ends where the test wants (a timeline lane, the product, a new orb position).
 *  - planecastPoint follows the ray end point. LEAF's DefaultSikInteractor pins planecastPoint to
 *    the target's own position, so UIKit Sliders (which read planecastPoint) would never move.
 */
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractablesByName, getInteractables} from "Leaf.lspkg/Interactors/InteractableUtils"
import {findSceneObject, findSceneObjectByName, matchSceneObjectName, nextFrame, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {SpecsFXApp} from "../../Scripts/SpecsFX/SpecsFXApp"
import {SpecsFXCoachUI} from "../../Scripts/SpecsFX/SpecsFXCoachUI"

export function app(): SpecsFXApp {
  const a = SpecsFXApp.instance
  if (!a) throw new Error("SpecsFXApp.instance is null — is the SpecsFX object enabled?")
  SpecsFXCoachUI.suppressed = true // first-run tour off in tests; UX01 starts it explicitly
  return a
}

function enabledInteractable(i: Interactable): boolean {
  return !isNull(i) && i.enabled && i.getSceneObject().isEnabledInHierarchy && i.colliders.length > 0
}

/** Finds an enabled Interactable by object name, or (fallback) the first one below an object of that name. */
export function findIt(name: string): Interactable | undefined {
  const direct = findInteractablesByName(name).filter(enabledInteractable)
  if (direct.length > 0) return direct[0]
  const below = getInteractables({ancestorName: name}).filter(enabledInteractable)
  return below[0]
}

export async function waitForIt(name: string, timeoutMs: number = 5000): Promise<Interactable> {
  let found: Interactable | undefined
  await waitUntil(
    () => {
      found = findIt(name)
      return !!found
    },
    timeoutMs,
    () => `interactable "${name}" not found / not enabled`
  )
  return found!
}

export class SpecsFXInteractor extends DefaultLeafInteractor {
  constructor() {
    super("SpecsFXLeafInteractor")
    this.eventTimeoutMs = 8000
    Object.defineProperty(this.sikInteractor, "planecastPoint", {
      get: () => (isNull(this.overrideInteractable) ? null : this.endPoint),
      configurable: true
    })
    // LEAF's DefaultSikInteractor reports maxRaycastDistance = 0. SIK InteractableManipulation uses it
    // for the indirect z-stretch clamp, so with 0 every grabbed object gets yanked ~1.5 m toward the
    // camera. Report a hand-like far-field reach instead (SIK hand rays are several metres).
    Object.defineProperty(this.sikInteractor, "maxRaycastDistance", {get: () => 500, configurable: true})
  }

  /**
   * Many SpecsFX buttons rebuild their own panel on release, destroying the button. LEAF then
   * throws "Object is null" from its post-trigger log line (target.getSceneObject() on a destroyed
   * target). The interaction itself completed, so a destroyed target is treated as success.
   */
  async trigger(target: Interactable, config?: any): Promise<void> {
    try {
      await super.trigger(target, config)
    } catch (e) {
      if (isNull(target)) {
        this.overrideInteractable = undefined
        return
      }
      throw e
    }
  }

  async drag(target: Interactable, dragVector: vec3, dragDurationMs: number, beforeTrigger?: () => Promise<void>): Promise<void> {
    try {
      await super.drag(target, dragVector, dragDurationMs, beforeTrigger)
    } catch (e) {
      if (isNull(target)) {
        this.overrideInteractable = undefined
        return
      }
      throw e
    }
  }

  /** Real pinch (hover → trigger start → trigger end) on the named interactable. */
  async tap(name: string, settleMs: number = 300): Promise<void> {
    const it = await waitForIt(name)
    await this.trigger(it)
    if (settleMs > 0) await sleep(settleMs)
    else await nextFrame()
  }

  /** Real drag: grabs `target` and moves the interactor ray by `delta` (world cm) over `ms`. */
  async dragBy(target: Interactable, delta: vec3, ms: number = 700): Promise<void> {
    const len = delta.length
    const step = len > 1e-4 ? delta.uniformScale(0.25 / len) : new vec3(0.25, 0, 0)
    let base: {s: vec3; e: vec3} | null = null
    let t0 = 0
    const p = this.drag(target, step, ms + 150)
    const unsub = target.onDragUpdate.add(() => {
      if (!base) {
        base = {s: this.startPoint.sub(step), e: this.endPoint.sub(step)}
        t0 = getTime()
      }
      const k = Math.min(1, ((getTime() - t0) * 1000) / ms)
      this.startPoint = base.s.add(delta.uniformScale(k))
      this.endPoint = base.e.add(delta.uniformScale(k))
    })
    try {
      await p
    } finally {
      unsub()
    }
    await sleep(250)
  }

  /** Point the ray end currently used for a target (camera→target probe), for computing drop deltas. */
  aimPointFor(target: Interactable): vec3 {
    return target.getTransform().getWorldPosition()
  }
}

/** Gets into the studio. Prefers the real "Skip intro" pinch; returns how it got there. */
export async function ensureStudio(ix: SpecsFXInteractor): Promise<string> {
  const a = app()
  if (!a.isRecording && a.isCleanTake) a.setCleanView(false) // a still from HERO02 may have left the clean view on
  if (a.productPlaced) return "already placed"
  if (a.onboardingStep === 0 && findIt("Btn_SkipIntro")) {
    await ix.tap("Btn_SkipIntro")
    await waitUntil(() => a.productPlaced, 5000, () => "product not placed after Skip intro")
    await sleep(600)
    return "pinch Btn_SkipIntro"
  }
  a.skipOnboarding()
  await waitUntil(() => a.productPlaced, 5000, () => "product not placed after skipOnboarding()")
  await sleep(600)
  return "API skipOnboarding()"
}

/** Real pinch on a dock tab, then wait for the panel to rebuild. */
export async function openTab(ix: SpecsFXInteractor, tab: "Presets" | "Product" | "Set" | "Lights" | "Shots"): Promise<void> {
  await ix.tap("Tab_" + tab, 500)
  const id = tab.toLowerCase()
  if (app().currentTab !== id) throw new Error(`Tab_${tab} pinch did not switch the tab (currentTab=${app().currentTab})`)
}

/** The runtime loading card (child "LoadingCard" of the LoadingCard UI root). */
export function loadingCard(): SceneObject | null {
  const root = findSceneObjectByName("LoadingCard")
  if (!root) return null
  for (let i = 0; i < root.getChildrenCount(); i++) {
    const c = root.getChild(i)
    if (c.name === "LoadingCard") return c
  }
  return null
}

/** Starts polling every frame and records whether `pred` was ever true. Call stop() to end. */
export function watch(pred: () => boolean): {seen: () => boolean; stop: () => void} {
  let seen = false
  let running = true
  ;(async () => {
    while (running) {
      try {
        if (pred()) seen = true
      } catch (e) {}
      await nextFrame()
    }
  })()
  return {seen: () => seen, stop: () => (running = false)}
}

/** All Text strings below an object (enabled only). */
export function textsUnder(name: string): string {
  const root = findSceneObjectByName(name)
  if (!root) return ""
  const out: string[] = []
  const walk = (o: SceneObject) => {
    if (!o.enabled) return
    const ts = o.getComponents("Component.Text") as Text[]
    for (const t of ts) out.push(t.text)
    for (let i = 0; i < o.getChildrenCount(); i++) walk(o.getChild(i))
  }
  walk(root)
  return out.join(" | ")
}

/** World AABB height of every enabled RenderMeshVisual under an object. */
export function aabbOf(o: SceneObject): {min: vec3; max: vec3} | null {
  let mn: vec3 | null = null
  let mx: vec3 | null = null
  const walk = (s: SceneObject) => {
    if (!s.isEnabledInHierarchy) return
    const r = s.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
    if (r && r.mesh) {
      const a = r.worldAabbMin(), b = r.worldAabbMax()
      mn = mn ? vec3.min(mn, a) : a
      mx = mx ? vec3.max(mx, b) : b
    }
    for (let i = 0; i < s.getChildrenCount(); i++) walk(s.getChild(i))
  }
  walk(o)
  return mn && mx ? {min: mn, max: mx} : null
}

export function obj(name: string): SceneObject {
  const o = findSceneObjectByName(name)
  if (!o) throw new Error(`scene object "${name}" not found`)
  return o
}

export function objUnder(parentName: string, name: string): SceneObject | null {
  return findSceneObject((s) => (matchSceneObjectName(name)(s) && s.getParent() && s.getParent().name === parentName ? s : undefined)) ?? null
}

export function v3(v: vec3): string {
  return `(${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)})`
}

/** Removes every timeline clip by real pinches on ClipRemove_<id>; falls back to the API if a button is missing. */
export async function clearClips(ix: SpecsFXInteractor): Promise<number> {
  const a = app()
  let pinched = 0
  for (const c of a.timelineClips) {
    const b = findIt("ClipRemove_" + c.id)
    if (b) {
      await ix.trigger(b)
      await sleep(150)
      pinched++
    }
    if (a.timelineClips.some((x) => x.id === c.id)) a.removeClip(c.id)
  }
  await sleep(200)
  return pinched
}

export function log(msg: string): void {
  print("[SpecsFXLeaf] " + msg)
}
