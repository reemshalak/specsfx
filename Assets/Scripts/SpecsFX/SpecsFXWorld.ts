/**
 * SpecsFXWorld — real-world surface queries for Real-world mode.
 * Wraps WorldQueryModule hit testing (Specs depth; in Lens Studio's preview it hits the simulated
 * room if the preview provides depth). Every query falls back to a virtual floor plane so the mode
 * still works when there is no hit (feel unproven until tried on real glasses).
 *
 * Owns: the hit-test session and the fallback floor height.
 * Must not: create scene content or read UI.
 */
import {sfxLog} from "./SpecsFXLog"

export interface SurfaceHit {
  position: vec3
  normal: vec3
  /** true when the hit came from WorldQueryModule; false = fallback virtual floor */
  real: boolean
}

export class SpecsFXWorld {
  private session: HitTestSession | null = null
  /** fallback floor height (world y, cm) used when the hit test returns nothing */
  floorY: number
  realHits = 0
  fallbackHits = 0

  constructor(floorY: number) {
    this.floorY = floorY
    try {
      const wq = require("LensStudio:WorldQueryModule") as WorldQueryModule
      const options = HitTestSessionOptions.create()
      options.filter = true
      this.session = wq.createHitTestSessionWithOptions(options)
      this.session.start()
      sfxLog("World", "hit-test session started")
    } catch (e) {
      this.session = null
      sfxLog("World", "WorldQueryModule unavailable (" + e + ") — virtual floor fallback")
    }
  }

  /** Intersect a ray with the fallback floor plane. */
  private floorHit(start: vec3, end: vec3): SurfaceHit | null {
    const d = end.sub(start)
    if (Math.abs(d.y) < 1e-4) return null
    const t = (this.floorY - start.y) / d.y
    if (t < 0) return null
    return {position: start.add(d.uniformScale(Math.min(t, 50))), normal: vec3.up(), real: false}
  }

  /**
   * Hit test a ray (world cm). Calls back once with a real surface hit, or the fallback floor hit
   * after `timeoutMs` if the real query returns nothing.
   */
  hit(start: vec3, end: vec3, cb: (h: SurfaceHit | null) => void, timeoutMs: number = 400): void {
    let done = false
    const finish = (h: SurfaceHit | null) => {
      if (done) return
      done = true
      if (h && h.real) this.realHits++
      else if (h) this.fallbackHits++
      cb(h)
    }
    if (this.session) {
      try {
        this.session.hitTest(start, end, (r: WorldQueryHitTestResult | null) => {
          if (r) finish({position: r.position, normal: r.normal, real: true})
          else finish(this.floorHit(start, end))
        })
      } catch (e) {
        finish(this.floorHit(start, end))
      }
    }
    // fallback if the session never answers
    this.later(timeoutMs, () => finish(this.floorHit(start, end)))
  }

  private laterHost: BaseScriptComponent | null = null
  /** The App passes a script so delayed callbacks can use its events. */
  setHost(host: BaseScriptComponent): void {
    this.laterHost = host
  }

  private later(ms: number, fn: () => void): void {
    if (!this.laterHost) {
      fn()
      return
    }
    const ev = this.laterHost.createEvent("DelayedCallbackEvent")
    ev.bind(() => fn())
    ev.reset(ms / 1000)
  }
}
