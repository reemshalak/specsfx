/**
 * SpecsFX key config — TEMPLATE (committed). Never put real keys in this file.
 *
 * (Named ConfigExample/ConfigLocal because Lens Studio cannot load a TypeScript
 * module whose file name contains an extra dot, e.g. "Config.local.ts".)
 *
 * Setup: copy this file to `ConfigLocal.ts` (same folder; it is gitignored),
 * paste your keys there. SpecsFXConfig.ts loads it with require() (nothing in the
 * scene points at it, so a fresh clone without it opens cleanly). Every key may stay empty: SpecsFX then shows its loading card
 * briefly and uses the built-in fallback (bundled product model, hard-coded
 * suggestion cards, stand-in library link) and logs why.
 */
const KEYS = {
  /** Remote Service Gateway token for Google/Gemini (Lens Studio > Window > Remote Service Gateway Token Generator). Alternatively paste it into the RemoteServiceGatewayCredentials object in the scene. */
  RSG_GOOGLE_TOKEN: "",
  /** Gemini model name used through RSG for "Rate my shot" / "Ask Spec". */
  GEMINI_MODEL: "gemini-2.5-flash",
  /** Tripo3D API key (https://platform.tripo3d.ai). Empty = stand-in (bundled model kept). */
  TRIPO_API_KEY: "",
  /** Public URL of the sample product photo sent to Tripo3D image-to-3D. */
  TRIPO_SAMPLE_IMAGE_URL: "",
  /** Supabase project URL, e.g. https://xyzcompany.supabase.co */
  SUPABASE_URL: "",
  /** Supabase anon (public) key. */
  SUPABASE_ANON_KEY: "",
  /** Supabase Storage bucket that allows anon uploads (public read). */
  SUPABASE_BUCKET: "specsfx-library"
}

// Published on a global so SpecsFX can read it without importing this file by name.
;(global as any).SpecsFXKeys = KEYS

@component
export class SpecsFXKeysConfig extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFX keys</span><br/><span style="color: #94A3B8; font-size: 11px;">Keys live in this script file (gitignored ConfigLocal.ts). Empty keys = fallbacks.</span>')
  onAwake(): void {
    ;(global as any).SpecsFXKeys = KEYS
  }
}
