/**
 * SpecsFXThumbs — the pictures and icons the UI shows for each choice, so a new user picks by
 * looking, not by reading:
 *  - product thumbnails (Blender renders of each product, cut out)
 *  - template thumbnails (the look's set plate or backdrop with its product)
 *  - one Material icon per preset category
 *
 * Thumbnails are built by devpost/ux/thumbs.py (Blender headless) into Assets/SpecsFX/Thumbs
 * (256×160 JPEG templates, 128×192 products, ≈ 0.5 MB in all).
 *
 * Owns: asset lookups + a non-square picture helper. Must not: hold UI state.
 */
import {icon} from "./SpecsFXKitUI"


export const PRODUCT_THUMB: {[id: string]: Texture} = {
  serum: requireAsset("../../SpecsFX/Thumbs/prod_serum.png") as Texture,
  can: requireAsset("../../SpecsFX/Thumbs/prod_can.png") as Texture,
  perfume: requireAsset("../../SpecsFX/Thumbs/prod_perfume.png") as Texture,
  fizz: requireAsset("../../SpecsFX/Thumbs/prod_fizz.png") as Texture,
  lipstick: requireAsset("../../SpecsFX/Thumbs/prod_lipstick.png") as Texture,
  ring: requireAsset("../../SpecsFX/Thumbs/prod_ring.png") as Texture
}

export const TEMPLATE_THUMB: {[id: string]: Texture} = {
  dewy: requireAsset("../../SpecsFX/Thumbs/tpl_dewy.jpg") as Texture,
  neon: requireAsset("../../SpecsFX/Thumbs/tpl_neon.jpg") as Texture,
  golden: requireAsset("../../SpecsFX/Thumbs/tpl_golden.jpg") as Texture,
  clean: requireAsset("../../SpecsFX/Thumbs/tpl_clean.jpg") as Texture,
  limeburst: requireAsset("../../SpecsFX/Thumbs/tpl_limeburst.jpg") as Texture,
  noirgold: requireAsset("../../SpecsFX/Thumbs/tpl_noirgold.jpg") as Texture,
  blushbloom: requireAsset("../../SpecsFX/Thumbs/tpl_blushbloom.jpg") as Texture,
  rubyfrost: requireAsset("../../SpecsFX/Thumbs/tpl_rubyfrost.jpg") as Texture,
  sunsetpop: requireAsset("../../SpecsFX/Thumbs/tpl_sunsetpop.jpg") as Texture,
  crash: requireAsset("../../SpecsFX/Thumbs/tpl_crash.jpg") as Texture,
  winter: requireAsset("../../SpecsFX/Thumbs/tpl_winter.jpg") as Texture
}

/** Icon for templates without a thumbnail (e.g. "Captured object"). */
export const ICON_CAPTURE = requireAsset("../../Icons/photo_camera.png") as Texture

/** One icon per preset category (one meaning per icon). */
export const CATEGORY_ICON: {[cat: string]: Texture} = {
  Camera: requireAsset("../../Icons/videocam.png") as Texture,
  Elements: requireAsset("../../Icons/stars_2.png") as Texture,
  Material: requireAsset("../../Icons/water_drop.png") as Texture,
  Reveal: requireAsset("../../Icons/visibility.png") as Texture,
  Text: requireAsset("../../Icons/title.png") as Texture,
  Lights: requireAsset("../../Icons/light_mode.png") as Texture,
  Audio: requireAsset("../../Icons/music_note.png") as Texture
}

/** Template names without the "(Soda)" product suffix, for small cards. */
export function shortName(name: string): string {
  const i = name.indexOf(" (")
  return i > 0 ? name.substring(0, i) : name
}

/** A picture of any aspect (icon() is square): w × h cm. */
export function picture(parent: SceneObject, tex: Texture, w: number, h: number, pos?: vec3): Image {
  const img = icon(parent, tex, 1, pos)
  img.getSceneObject().getTransform().setLocalScale(new vec3(w, h, 1))
  return img
}
