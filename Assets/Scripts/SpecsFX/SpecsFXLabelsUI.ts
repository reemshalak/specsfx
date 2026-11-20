/**
 * SpecsFXLabelsUI — small world-space name tags that follow studio objects
 * (Key / Fill / Rim orbs, "Camera 1 · 9:16" above the frame, "VFX" by the
 * emitter) and turn to face the viewer. White text with a soft shadow.
 *
 * Passive view: SpecsFXApp calls attach()/setText()/setVisible().
 */
import {makeText, roundedRect, so} from "./SpecsFXKitUI"

interface Tag {
  root: SceneObject
  text: Text
  target: SceneObject
  offset: vec3
}

@component
export class SpecsFXLabelsUI extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFXLabelsUI – floating object name tags</span>')
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Reading distance the tag text is sized for (cm)")
  @widget(new SliderWidget(30, 150, 1))
  readDistance: number = 90
  @ui.group_end

  private tags: {[k: string]: Tag} = {}
  private camT: Transform | null = null

  onAwake(): void {
    this.sceneObject.createComponent("Component.Canvas")
    this.createEvent("LateUpdateEvent").bind(() => this.follow())
  }

  setCamera(cam: SceneObject): void {
    this.camT = cam.getTransform()
  }

  attach(key: string, target: SceneObject, label: string, offset: vec3): void {
    const root = so(this.sceneObject, "Tag_" + key)
    const k = this.readDistance / 65
    const w = Math.max(4, label.length * 0.32 + 2) * k
    roundedRect(root, "TagBg", w, 2.4 * k, {color: new vec4(1, 1, 1, 0.16), radius: 1.2 * k})
    const t = makeText(root, label, "Caption", w, 2.2 * k, {z: 0.1})
    t.size = t.size * k
    this.tags[key] = {root, text: t, target, offset}
  }

  setText(key: string, label: string): void {
    const tag = this.tags[key]
    if (tag) tag.text.text = label
  }

  setVisible(key: string, on: boolean): void {
    const tag = this.tags[key]
    if (tag) tag.root.enabled = on
  }

  private follow(): void {
    for (const k of Object.keys(this.tags)) {
      const tag = this.tags[k]
      const vis = tag.target.isEnabledInHierarchy
      if (tag.root.enabled !== vis && k.indexOf("Camera") < 0) tag.root.enabled = vis
      if (!tag.root.enabled) continue
      const p = tag.target.getTransform().getWorldPosition().add(tag.offset)
      const t = tag.root.getTransform()
      t.setWorldPosition(p)
      if (this.camT) {
        const d = this.camT.getWorldPosition().sub(p)
        t.setWorldRotation(quat.lookAt(new vec3(d.x, 0, d.z).normalize(), vec3.up()))
      }
    }
  }
}
