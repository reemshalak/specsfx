/**
 * SpecsFXLights — key, fill and rim lights as three glowing ~8 cm orbs, each a
 * real point LightSource that lights the product's PBR material. Grab and drag
 * an orb (SIK InteractableManipulation) and the product shading follows; the
 * Key/Fill/Rim sliders set intensity and the swatches set the rim colour.
 * The template's ambient directional light is dimmed so the studio lights read.
 *
 * @input  three authored orb roots + the template light to dim.
 * Owns:  light components, orb visuals, intensity/colour mapping, rim-glow boost.
 * Must not: own the slider values (SpecsFXState does).
 */
import {SpecsFXSelectable} from "./SpecsFXSelectable"
import {RIM_COLORS, hexToVec3, hexToVec4} from "./SpecsFXData"
import {addVisual, child, sphereMesh, unlitMaterial} from "./SpecsFXMeshes"

@component
export class SpecsFXLights extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFXLights – key / fill / rim orbs</span>')
  @ui.separator
  @ui.group_start("References")
  @input
  @hint("Key light orb root")
  keyOrb: SceneObject
  @input
  @hint("Fill light orb root")
  fillOrb: SceneObject
  @input
  @hint("Rim light orb root")
  rimOrb: SceneObject
  @input
  @hint("Template ambient light (dimmed so the studio lights are visible)")
  @allowUndefined
  ambientLight: SceneObject
  @ui.group_end

  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Light intensity at slider 100 for the key light")
  @widget(new SliderWidget(0.5, 8, 0.1))
  keyMax: number = 3.2
  @input
  @hint("Light intensity at slider 100 for the fill light")
  @widget(new SliderWidget(0.5, 8, 0.1))
  fillMax: number = 1.8
  @input
  @hint("Light intensity at slider 100 for the rim light")
  @widget(new SliderWidget(0.5, 8, 0.1))
  rimMax: number = 4.5
  @input
  @hint("Intensity kept on the template's directional light")
  @widget(new SliderWidget(0, 1, 0.05))
  ambientIntensity: number = 0.25
  @input
  @hint("Orb diameter in cm (brief: about 8 cm)")
  @widget(new SliderWidget(4, 14, 0.5))
  orbDiameter: number = 8
  @ui.group_end

  selectables: SpecsFXSelectable[] = []
  onSelect: (s: SpecsFXSelectable) => void = () => {}

  private lights: LightSource[] = []
  private orbMats: Material[] = []
  private haloMats: Material[] = []
  private values = [70, 45, 40]
  private rimBoost = 0
  private rimColorIdx = 0
  private baseColors: vec3[] = [new vec3(1, 0.96, 0.9), new vec3(0.85, 0.9, 1), hexToVec3(RIM_COLORS[0])]

  onAwake(): void {
    const orbs = [this.keyOrb, this.fillOrb, this.rimOrb]
    const names = ["Light_Key", "Light_Fill", "Light_Rim"]
    for (let i = 0; i < 3; i++) {
      const o = orbs[i]
      const core = child(o, "OrbCore")
      const mat = unlitMaterial(new vec4(1, 1, 1, 1))
      addVisual(core, sphereMesh(this.orbDiameter / 2, 16, 24), mat)
      this.orbMats.push(mat)
      const halo = child(o, "OrbHalo")
      const hm = unlitMaterial(new vec4(1, 1, 1, 0.18), {blend: BlendMode.Add, depthWrite: false})
      addVisual(halo, sphereMesh(this.orbDiameter * 0.72, 12, 20), hm)
      this.haloMats.push(hm)
      const ls = o.createComponent("Component.LightSource") as LightSource
      ls.lightType = LightType.Point
      this.lights.push(ls)
      this.selectables.push(
        new SpecsFXSelectable(o, names[i], {size: new vec3(this.orbDiameter + 3, this.orbDiameter + 3, this.orbDiameter + 3), canScale: false, canRotate: false}, (s) =>
          this.onSelect(s)
        )
      )
    }
    if (this.ambientLight) {
      const amb = this.ambientLight.getComponent("Component.LightSource") as LightSource
      if (amb) amb.intensity = this.ambientIntensity
    }
    this.setVisible(false)
    this.apply()
  }

  /** Show or hide just the orb spheres (the lights keep shining): for clean product shots. */
  setOrbVisuals(on: boolean): void {
    for (const o of [this.keyOrb, this.fillOrb, this.rimOrb])
      for (let i = 0; i < o.getChildrenCount(); i++) {
        const c = o.getChild(i)
        if (c.name === "OrbCore" || c.name === "OrbHalo") c.enabled = on
      }
  }

  setVisible(on: boolean): void {
    this.keyOrb.enabled = on
    this.fillOrb.enabled = on
    this.rimOrb.enabled = on
  }

  setValues(key: number, fill: number, rim: number, rimColorIdx: number): void {
    this.values = [key, fill, rim]
    this.rimColorIdx = rimColorIdx
    this.baseColors[2] = hexToVec3(RIM_COLORS[rimColorIdx] ?? RIM_COLORS[0])
    this.apply()
  }

  /** Extra rim intensity from the "Rim glow" timeline preset (0..50). */
  setRimBoost(b: number): void {
    if (Math.abs(b - this.rimBoost) < 0.01) return
    this.rimBoost = b
    this.apply()
  }

  private apply(): void {
    const maxes = [this.keyMax, this.fillMax, this.rimMax]
    for (let i = 0; i < 3; i++) {
      const v = Math.min(100, this.values[i] + (i === 2 ? this.rimBoost : 0)) / 100
      if (this.lights[i]) {
        this.lights[i].intensity = v * maxes[i]
        this.lights[i].color = this.baseColors[i]
      }
      const c = this.baseColors[i]
      const k = 0.45 + 0.55 * v
      if (this.orbMats[i]) this.orbMats[i].mainPass.baseColor = new vec4(c.x * k, c.y * k, c.z * k, 1)
      if (this.haloMats[i]) this.haloMats[i].mainPass.baseColor = new vec4(c.x, c.y, c.z, 0.03 + 0.09 * v)
    }
  }

  orbPositions(): vec3[] {
    return [this.keyOrb, this.fillOrb, this.rimOrb].map((o) => o.getTransform().getWorldPosition())
  }
}

export const RIM_SWATCH_COLORS = RIM_COLORS.map((h) => hexToVec4(h))
