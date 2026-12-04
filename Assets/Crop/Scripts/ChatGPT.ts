/** [SpecsFX] no-op stub: Lens Studio's cached copy of the original Crop PictureBehavior still imports this.
 *  SpecsFX sends no image to an AI; unused once Lens Studio restarts. */
@component
export class ChatGPT extends BaseScriptComponent {
  makeImageRequest(_image: Texture, _cb: (response: string) => void): void {}
}
