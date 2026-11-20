/**
 * SpecsFXConfig — reads the API keys published by the gitignored
 * Assets/Scripts/ConfigLocal.ts (attached to the `SpecsFX_Config` scene object;
 * template: ConfigExample.ts). Read lazily so load order never matters.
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

export function keys(): SpecsFXKeysShape {
  const g = (global as any).SpecsFXKeys as Partial<SpecsFXKeysShape> | undefined
  return Object.assign({}, DEFAULTS, g || {})
}

/** True when ConfigLocal.ts (or the example) was loaded by the SpecsFX_Config object. */
export function keysLoaded(): boolean {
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
