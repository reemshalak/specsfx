/**
 * SpecsFXPhysics — deterministic, scrubbable "real" motion for the CGI-ad style presets.
 * Everything is a pure function of time (seconds since the clip started), so the timeline can
 * seek/scrub and Record replays exactly. Units: cm, seconds, degrees.
 *
 * Realism notes (from FOOH / CGI product-ad practice): real gravity (no floaty fall), weight read
 * through squash + a short settle on impact, decaying bounces, an object that tumbles in the air
 * and rights itself, and buoyant float (dip, pop, bob, wave tilt) in water.
 */

export const GRAVITY = 980

export interface DropState {
  /** height of the product base above the surface (cm) */
  y: number
  tiltX: number
  tiltZ: number
  /** squash amount 0..~0.3 at impacts */
  squash: number
  /** seconds since the first impact (-1 before it) */
  sinceImpact: number
  /** time of the first impact, seconds from clip start */
  impactAt: number
  /** true on the frame window where a new contact happened (for dust / splash) */
  contactIndex: number
}

/** Drop from height h onto a hard surface with restitution e (bounces until tiny). */
export function dropOnSurface(s: number, h: number = 150, e: number = 0.36): DropState {
  const g = GRAVITY
  const t0 = Math.sqrt((2 * h) / g)
  const v0 = g * t0
  const tumbleX = 38, tumbleZ = -16
  if (s < t0) {
    const k = s / t0
    return {y: h - 0.5 * g * s * s, tiltX: tumbleX * k, tiltZ: tumbleZ * k, squash: 0, sinceImpact: -1, impactAt: t0, contactIndex: -1}
  }
  // bounces
  let tStart = t0
  let v = v0 * e
  let idx = 0
  let lastImpact = t0
  while (v > 25 && idx < 6) {
    const flight = (2 * v) / g
    if (s < tStart + flight) break
    tStart += flight
    v *= e
    idx++
    lastImpact = tStart
  }
  let y = 0
  if (v > 25) {
    const ts = s - tStart
    y = Math.max(0, v * ts - 0.5 * g * ts * ts)
  }
  const since = s - t0
  // righting: damped oscillation back to upright from the tumble angle
  const settle = Math.exp(-4.5 * since)
  const tiltX = tumbleX * settle * Math.cos(12 * since)
  const tiltZ = tumbleZ * settle * Math.cos(10 * since + 0.6)
  // squash at each contact, scaled by impact speed
  const dt = s - lastImpact
  const impactV = v0 * Math.pow(e, idx)
  const squash = 0.3 * (impactV / v0) * Math.exp(-22 * dt) * (dt < 0.25 ? 1 : 0)
  return {y, tiltX, tiltZ, squash, sinceImpact: since, impactAt: t0, contactIndex: idx}
}

/**
 * Drop into water whose surface sits waterY cm above the floor: plunge, dip under, pop up and
 * settle into a floating bob. floatDepth = how deep the base floats below the surface.
 */
export function dropIntoWater(s: number, waterY: number, h: number = 150, floatDepth: number = 6): DropState {
  const g = GRAVITY
  const fallH = Math.max(1, h - waterY)
  const t0 = Math.sqrt((2 * fallH) / g)
  if (s < t0) {
    const k = s / t0
    return {y: h - 0.5 * g * s * s, tiltX: 30 * k, tiltZ: -12 * k, squash: 0, sinceImpact: -1, impactAt: t0, contactIndex: -1}
  }
  const since = s - t0
  const rest = waterY - floatDepth
  // entry dip (~-16 cm under rest), buoyant pop, damped to rest
  const dip = -16 * Math.exp(-2.4 * since) * Math.cos(4.6 * since)
  const f = floatState(s, rest)
  const settle = Math.exp(-3 * since)
  return {
    y: rest + dip + f.y - rest,
    tiltX: 30 * settle * Math.cos(7 * since) + f.tiltX * (1 - settle),
    tiltZ: -12 * settle * Math.cos(6 * since) + f.tiltZ * (1 - settle),
    squash: 0,
    sinceImpact: since,
    impactAt: t0,
    contactIndex: 0
  }
}

/** Floating at rest height: slow bob + tilt from passing waves. */
export function floatState(s: number, restY: number): {y: number; tiltX: number; tiltZ: number} {
  return {
    y: restY + 1.6 * Math.sin(1.7 * s) + 0.6 * Math.sin(3.1 * s + 1),
    tiltX: 6 * Math.sin(1.1 * s + 0.4),
    tiltZ: 4.5 * Math.sin(0.83 * s + 1.7)
  }
}

/** Camera shake amplitude (cm) after an impact: a sharp hit that dies away. */
export function impactShake(sinceImpact: number, strength: number = 1.4): number {
  if (sinceImpact < 0) return 0
  return strength * Math.exp(-7 * sinceImpact)
}
