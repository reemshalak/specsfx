/**
 * SpecsFXConfig — reads the API keys published by the gitignored
 * Assets/Scripts/ConfigLocal.ts (loaded below with require(); template:
 * ConfigExample.ts — no scene object points at it, so a clone without it still opens). Read lazily so load order never matters.
 * Code must work with every key empty: callers check `hasX()` and fall back.
 */
export interface SpecsFXKeysShape {
  RSG_GOOGLE_TOKEN: string
  GEMINI_MODEL: string
  TRIPO_API_KEY: string
  TRIPO_SAMPLE_IMAGE_URL: string
  SUPABASE_URL: string
  SUPABASE_ANON_KEY: string
  SUPABASE_BUCKET: string
}

const DEFAULTS: SpecsFXKeysShape = {
  RSG_GOOGLE_TOKEN: "",
  GEMINI_MODEL: "gemini-2.5-flash",
  TRIPO_API_KEY: "",
  TRIPO_SAMPLE_IMAGE_URL: "",
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",
  SUPABASE_BUCKET: "specsfx-library"
}

let triedLocal = false
/** Loads the gitignored ConfigLocal.ts if this checkout has it (a fresh clone does not → empty keys, fallbacks). */
function loadLocalKeys(): void {
  if (triedLocal || (global as any).SpecsFXKeys) return
  triedLocal = true
  try {
    // a fresh clone has no ConfigLocal.ts: Lens Studio notes the unresolved dependency once and we fall back
    require("../ConfigLocal")
  } catch (e) {
    // no ConfigLocal.ts: every network feature uses its offline fallback
  }
}

export function keys(): SpecsFXKeysShape {
  loadLocalKeys()
  const g = (global as any).SpecsFXKeys as Partial<SpecsFXKeysShape> | undefined
  return Object.assign({}, DEFAULTS, g || {})
}

/** True when ConfigLocal.ts was found and published its keys. */
export function keysLoaded(): boolean {
  loadLocalKeys()
  return !!(global as any).SpecsFXKeys
}

function isReal(v: string): boolean {
  return !!v && v.length > 8 && v.indexOf("INSERT") < 0
}

export function hasGeminiKey(): boolean {
  return isReal(keys().RSG_GOOGLE_TOKEN)
}
export function hasTripoKey(): boolean {
  const k = keys()
  return isReal(k.TRIPO_API_KEY) && k.TRIPO_SAMPLE_IMAGE_URL.length > 0
}
export function hasSupabase(): boolean {
  const k = keys()
  return isReal(k.SUPABASE_ANON_KEY) && k.SUPABASE_URL.length > 8
}
