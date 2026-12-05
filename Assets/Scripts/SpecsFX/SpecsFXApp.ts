/**
 * SpecsFXApp — main orchestrator and test-facing singleton for SpecsFX Studio.
 *
 * Owns: SpecsFXState (single source of truth), the onboarding flow, timeline
 *       playback + recording, AI guide / voice / Tripo3D / upload flows, and
 *       pushing state into the passive UI modules.
 * @input: the studio controllers (set, lights, effects, audio), every UI module,
 *         and the authored window roots that float in after placement.
 * Must not: build UI (UI modules do) or own geometry (controllers do).
 *
 * LEAF/test API: SpecsFXApp.instance + getters (onboardingStep, productPlaced,
 * currentBackdrop, cameraRatio, timelineClips, shots, lastSuggestions,
 * lastLoadingShown, lastFallbackUsed, …) and action methods (start(), pickProduct(),
 * pickLook(), placeProduct(), addPreset(), play(), record(), rateShot(), …).
 * Size note (>400 lines): this is the single test-facing facade LEAF asserts against — every
 * getter/action lives here on purpose; the heavy lifting is in the controllers and service modules.
 */
import {setTimeout} from "SpectaclesInteractionKit.lspkg/Utils/FunctionTimingUtils"
import animate from "SpectaclesInteractionKit.lspkg/Utils/animate"
import {SpecsFXState, Suggestion, Clip, Shot} from "./SpecsFXState"
import {ASK_FALLBACK_QUESTIONS, BackdropId, CameraRatio, FX_COLORS, PRESET_BY_ID, PRODUCTS, ProductId, RATIOS, TEMPLATES, TIMELINE_LEN, TabId, hexToVec4} from "./SpecsFXData"
import {SpecsFXStudio, neutralModifiers} from "./SpecsFXStudio"
import {SpecsFXLights} from "./SpecsFXLights"
import {SpecsFXEffects} from "./SpecsFXEffects"
import {SpecsFXAudio} from "./SpecsFXAudio"
import {GIANT_SCALE, SCALE_MAX, SCALE_MAX_REAL, SCALE_MIN, SpecsFXSelectable} from "./SpecsFXSelectable"
import {SpecsFXWorld, SurfaceHit} from "./SpecsFXWorld"
import {SIK} from "SpectaclesInteractionKit.lspkg/SIK"
import {InteractorTriggerType} from "SpectaclesInteractionKit.lspkg/Core/Interactor/Interactor"
import {SpecsFXAI, configureGateway} from "./SpecsFXAI"
import {SpecsFXVoice} from "./SpecsFXVoice"
import {SpecsFXNet} from "./SpecsFXNet"
import {sfxLog} from "./SpecsFXLog"
import {hasGeminiKey, hasSupabase, hasTripoKey, keysLoaded} from "./SpecsFXConfig"
import {SpecsFXOnboardingUI} from "./SpecsFXOnboardingUI"
import {SpecsFXTabBarUI} from "./SpecsFXTabBarUI"
import {SpecsFXPanelUI, PresetDrop} from "./SpecsFXPanelUI"
import {SpecsFXCameraUI} from "./SpecsFXCameraUI"
import {SpecsFXTimelineUI} from "./SpecsFXTimelineUI"
import {SpecsFXPillsUI} from "./SpecsFXPillsUI"
import {SpecsFXGuideUI} from "./SpecsFXGuideUI"
import {LibraryItem, SpecsFXLoadingUI} from "./SpecsFXLoadingUI"
import {SpecsFXLabelsUI} from "./SpecsFXLabelsUI"
import {GizmoMode, SpecsFXGizmo} from "./SpecsFXGizmo"
import {SceneRow, SpecsFXSync} from "./SpecsFXSync"
import {SpecsFXRecordUI} from "./SpecsFXRecordUI"
import {Gen3DMode, SpecsFXGen3D} from "./SpecsFXGen3D"
import {addGhostSpecs} from "./SpecsFXGhostSpecs"
import {CaptureResult, SpecsFXCapture} from "./SpecsFXCapture"
import {SpecsFXCropCamera as CameraService} from "../../Crop/Scripts/CameraServiceCrop"
import {SpecsFXCropPicture as PictureBehavior} from "../../Crop/Scripts/CropPictureBehavior"
import {SpecsFXLimeBurst} from "./SpecsFXLimeBurst"
import {SpecsFXBloom} from "./SpecsFXBloom"
import {SpecsFXAdAudio} from "./SpecsFXAdAudio"
import {SpecsFXUserMusic} from "./SpecsFXUserMusic"
import {SpecsFXRitual} from "./SpecsFXRitual"
import {SpecsFXLook} from "./SpecsFXLook"
import {SpecsFXEditor} from "./SpecsFXEditor"
import {SpecsFXCoachUI} from "./SpecsFXCoachUI"
import {RealBarAction, SpecsFXRealBarUI} from "./SpecsFXRealBarUI"
import {addVisual, child, sphereMesh, torusMesh, unlitMaterial} from "./SpecsFXMeshes"

const roomInternet = require("LensStudio:InternetModule") as InternetModule
const roomMedia = require("LensStudio:RemoteMediaModule") as RemoteMediaModule

@component
export class SpecsFXApp extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">SpecsFXApp – SpecsFX Studio orchestrator (singleton)</span>')
  @ui.separator
  @ui.group_start("Studio controllers")
  @input
  @hint("Studio set controller (placement spot, product, backdrop, virtual camera)")
  studio: SpecsFXStudio
  @input
  @hint("Key / fill / rim light rig")
  lights: SpecsFXLights
  @input
  @hint("Preset playback + particles")
  effects: SpecsFXEffects
  @input
  @hint("Sound cues + beat track")
  audio: SpecsFXAudio
  @ui.group_end

  @ui.group_start("UI modules")
  @input
  @hint("Onboarding cards")
  onboarding: SpecsFXOnboardingUI
  @input
  @hint("Round tab bar")
  tabBar: SpecsFXTabBarUI
  @input
  @hint("Main left window")
  panel: SpecsFXPanelUI
  @input
  @hint("Right Camera window")
  cameraWindow: SpecsFXCameraUI
  @input
  @hint("Bottom timeline window")
  timeline: SpecsFXTimelineUI
  @input
  @hint("Bottom pill buttons")
  pills: SpecsFXPillsUI
  @input
  @hint("Ghost speech bubble")
  guide: SpecsFXGuideUI
  @input
  @hint("Loading card + toast")
  loading: SpecsFXLoadingUI
  @input
  @hint("Floating object name tags")
  labels: SpecsFXLabelsUI
  @ui.group_end

  @ui.group_start("Scene roots")
  @input
  @hint("Window roots that float in after placement, in order")
  floatInRoots: SceneObject[] = []
  @input
  @hint("Ghost guide character root (bobs gently)")
  ghost: SceneObject
  @input
  @hint("The user's camera (for name tags facing the viewer)")
  mainCamera: SceneObject
  @input
  @hint("Captured model: the user's own GLB of the captured object (Tripo3D), shown by the Captured-object ad")
  @allowUndefined
  capturedGlb: GltfAsset
  @input
  @hint("Material used to instantiate a Tripo3D GLB")
  gltfMaterial: Material
  @ui.group_end

  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Seconds between windows floating in")
  @widget(new SliderWidget(0, 0.6, 0.02))
  floatInStagger: number = 0.14
  @input
  @hint("Ghost bob height in cm")
  @widget(new SliderWidget(0, 4, 0.1))
  ghostBob: number = 1.4
  @input
  @hint("AI request timeout in seconds")
  @widget(new SliderWidget(3, 30, 1))
  aiTimeoutSec: number = 9
  @input
  @hint("Voice listening timeout in seconds")
  @widget(new SliderWidget(3, 20, 1))
  voiceTimeoutSec: number = 7
  @input
  @hint("Skip onboarding on launch (debug)")
  debugSkipOnboarding: boolean = false
  @input
  @hint("Debug: auto-run the onboarding (Start → Serum → Dewy → pinch spot) through the public API on launch")
  debugAutoFlow: boolean = false
  @ui.group_end

  static instance: SpecsFXApp | null = null

  readonly state = new SpecsFXState()
  private ai = new SpecsFXAI()
  private voice = new SpecsFXVoice()
  private net = new SpecsFXNet()
  private selected: SpecsFXSelectable | null = null
  private allSelectables: SpecsFXSelectable[] = []
  private world: SpecsFXWorld | null = null
  /** last surface probe (tests / debugging) */
  lastSurfaceHit: SurfaceHit | null = null
  private realWorldOn = false
  private placing = false
  /** placement only accepts a pinch that STARTS after arming (not the release of the arming tap) */
  private placingArmedAt = 0
  private placingSawPress = false
  /** max distance (cm, horizontal) a real-surface placement may move the set from the viewer */
  private maxPlaceDistance = 400
  private homePositions: vec3[] = []
  /**
   * Real-world window layout overrides (local pos, cm) by window name. The product sits on the floor
   * ~40° below the horizon, which is where the studio timeline hangs, so the timeline is lifted to
   * just under the side windows.
   */
  private realLayout: {[name: string]: vec3} = {Window_Timeline: new vec3(0, -26, -74)}
  /** yaw (rad) the window group is turned to face the placed product */
  private layoutYaw = 0
  private floatBase: {pos: vec3; rot: quat}[] = []
  /** live sync with the web library page (Supabase scene_state row) */
  readonly sync = new SpecsFXSync()
  private syncTarget: {pos: vec3; rot: quat; scale: number} | null = null
  private nextSyncOffer = 0
  /** Unity-style move / rotate / scale handles on the selection */
  gizmo: SpecsFXGizmo | null = null
  /** compact real-world toolbar (the studio windows stay hidden until asked for) */
  realBar: SpecsFXRealBarUI | null = null
  /** edit layer: undo/redo, delete, duplicate, shading, outliner, panels, guide, clean take */
  editor: SpecsFXEditor | null = null
  /** First-run coach marks (null once done). */
  coach: SpecsFXCoachUI | null = null
  /** the user moved the ghost: keep it where they put it */
  private ghostPinned = false
  /** floor reticle shown while placing in real world */
  private reticle: SceneObject | null = null
  private reticleHit: vec3 | null = null
  private reticleBusy = false
  private hintTap: SceneObject | null = null
  private hintDrag: SceneObject | null = null
  private hintDragUntil = 0
  /** which studio windows are open in real world */
  realOpen = {effects: false, timeline: false, studio: false}
  private ghostBase = vec3.zero()
  private ghostStudioBase = vec3.zero()
  private clock = 0
  private lastActiveKey = ""
  private lastTimeShown = -1
  private busy: {[k: string]: boolean} = {}

  // ======================= public test API (getters) =======================
  get onboardingStep(): number {
    return this.state.onboardingStep
  }
  get productPlaced(): boolean {
    return this.state.productPlaced
  }
  get product(): ProductId {
    return this.state.product
  }
  get currentBackdrop(): BackdropId {
    return this.state.backdrop
  }
  get cameraRatio(): CameraRatio {
    return this.state.cameraRatio
  }
  get lensMm(): number {
    return this.state.lensMm
  }
  get showFrame(): boolean {
    return this.state.showFrame
  }
  get frameSizeCm(): vec2 {
    return this.studio.frameSize()
  }
  get timelineClips(): Clip[] {
    return this.state.clips.map((c) => ({...c}))
  }
  get timelineTime(): number {
    return this.state.time
  }
  get isPlaying(): boolean {
    return this.state.playing
  }
  /** true from the 3-2-1 countdown until the take ends */
  get isRecording(): boolean {
    return this.state.recording || this.countingDown
  }
  get isCountingDown(): boolean {
    return this.countingDown
  }
  get takeCardVisible(): boolean {
    return !!this.recordUI && this.recordUI.cardVisible
  }
  recordUI: SpecsFXRecordUI | null = null
  private countingDown = false
  private replaying = false
  private takeStill: Texture | null = null
  private takeStillTried = false
  get shots(): Shot[] {
    return this.state.shots.slice()
  }
  get shotScore(): number {
    return this.state.shotScore
  }
  get lastSuggestions(): Suggestion[] {
    return this.state.lastSuggestions.slice()
  }
  get lastLoadingShown(): string {
    return this.state.lastLoadingShown
  }
  get lastFallbackUsed(): string {
    return this.state.lastFallbackUsed
  }
  get lastLibraryUrl(): string {
    return this.state.lastLibraryUrl
  }
  get selectedName(): string {
    return this.state.selectedName
  }
  get currentTab(): TabId {
    return this.state.tab
  }
  get lightValues(): {key: number; fill: number; rim: number; rimColor: number} {
    return {key: this.state.key, fill: this.state.fill, rim: this.state.rim, rimColor: this.state.rimColor}
  }
  get lightPositions(): vec3[] {
    return this.lights.orbPositions()
  }

  // ======================= lifecycle =======================
  onAwake(): void {
    SpecsFXApp.instance = this
    this.ai.timeoutMs = this.aiTimeoutSec * 1000
    this.voice.timeoutMs = this.voiceTimeoutSec * 1000
    this.createEvent("OnStartEvent").bind(() => this.onStart())
    this.createEvent("UpdateEvent").bind(() => this.update())
    // locked objects keep their world pose even when a parent (e.g. the product) moves
    this.createEvent("LateUpdateEvent").bind(() => {
      for (const sel of this.allSelectables) if (sel.locked) sel.enforceLock()
      if (this.placing) this.pollPlacementPinch()
      if (this.gizmo) this.gizmo.update()
      this.updateRealHints()
    })
  }

  private validateRefs(): void {
    const req: [string, any][] = [
      ["studio", this.studio], ["lights", this.lights], ["effects", this.effects], ["audio", this.audio],
      ["onboarding", this.onboarding], ["tabBar", this.tabBar], ["panel", this.panel], ["cameraWindow", this.cameraWindow],
      ["timeline", this.timeline], ["pills", this.pills], ["guide", this.guide], ["loading", this.loading], ["labels", this.labels]
    ]
    for (const r of req) if (!r[1]) sfxLog("App", "MISSING @input '" + r[0] + "' — wire it on the SpecsFX root")
  }

  private onStart(): void {
    // other components are only fully awake after every onAwake has run → wire here
    this.validateRefs()
    this.wireUI()
    configureGateway()
    if (!keysLoaded()) sfxLog("App", "no API keys (Assets/Scripts/ConfigLocal.ts not in this checkout) — sample mode: bundled models, built-in music, offline tips")
    // selectables from every controller
    this.world = new SpecsFXWorld(this.studio.floor.getTransform().getWorldPosition().y)
    this.homePositions = [this.studio.getSceneObject(), this.lights.getSceneObject()].map((o) => o.getTransform().getWorldPosition())
    this.world.setHost(this)
    this.allSelectables = [...this.studio.selectables, ...this.lights.selectables, this.effects.selectable, ...this.effects.fxSelectables]
    for (const s of this.allSelectables) s.interactable.onTriggerStart.add(() => this.select(s))
    this.studio.tableSelectable.interactable.onTriggerEnd.add(() => {
      if (this.state.onboardingStep === 3) this.placeProduct()
    })
    this.effects.onSfx = (n) => this.audio.play(n)
    if (this.ghost) {
      addGhostSpecs(this.ghost) // the guide wears Spectacles
      this.ghostBase = this.ghost.getTransform().getLocalPosition()
      this.ghostStudioBase = this.ghostBase
    }
    for (const r of this.floatInRoots) {
      this.floatBase.push({pos: r.getTransform().getLocalPosition(), rot: r.getTransform().getLocalRotation()})
      r.enabled = false
    }
    if (this.mainCamera) this.labels.setCamera(this.mainCamera)
    this.labels.attach("Key", this.lights.keyOrb, "Key", new vec3(0, 7, 0))
    this.labels.attach("Fill", this.lights.fillOrb, "Fill", new vec3(0, 7, 0))
    this.labels.attach("Rim", this.lights.rimOrb, "Rim", new vec3(0, 7, 0))
    this.labels.attach("VFX", this.effects.emitter, "VFX", new vec3(0, 4.5, 0))
    for (const name of this.effects.libraryNames) {
      const h = this.effects.handleOf(name)
      if (h) this.labels.attach("FX_" + name, h, name.charAt(0).toUpperCase() + name.substring(1), new vec3(0, 3.6, 0))
    }
    this.labels.attach("Camera", this.studio.virtualCamera, "Camera 1 · 16:9", new vec3(0, 7, 0))
    this.labels.setVisible("Camera", false)
    this.lights.setValues(this.state.key, this.state.fill, this.state.rim, this.state.rimColor)
    this.buildRealWorldUI()
    this.limeBurst = new SpecsFXLimeBurst(this.studio.getSceneObject(), this.studio.product, this.mainCamera ?? null)
    this.look = new SpecsFXLook(this.studio.product, this.mainCamera ?? null)
    this.adAudio = new SpecsFXAdAudio(this.getSceneObject())
    this.userMusic = new SpecsFXUserMusic(this.getSceneObject())
    this.bloom = new SpecsFXBloom(this.studio.getSceneObject(), this.studio.product)
    this.ritual = new SpecsFXRitual(this.studio.product)
    this.sync.onRemote = (row) => this.applyRemoteScene(row)
    this.sync.start()
    this.guide.hide()
    if (this.debugSkipOnboarding) {
      this.skipOnboarding()
    } else {
      this.onboarding.showStep(0, this.state.product)
      if (this.debugAutoFlow) this.runAutoFlow()
    }
    sfxLog("App", "SpecsFX Studio ready (onboarding step " + this.state.onboardingStep + ")")
  }

  private wireUI(): void {
    // onboarding
    this.onboarding.onStart.add(() => this.start())
    this.onboarding.onProduct.add((id) => this.pickProduct(id))
    this.onboarding.onLook.add((id) => this.pickLook(id))
    this.onboarding.onSkip.add(() => this.skipOnboarding())
    this.onboarding.onMode.add((m) => this.pickMode(m))
    // tabs + panel
    this.tabBar.onTab.add((t) => this.setTab(t))
    this.panel.onPresetTap.add((pid) => this.addPreset(pid))
    this.panel.onPresetDrop.add((d) => this.dropPreset(d))
    this.panel.onTemplate.add((id) => this.applyTemplate(id))
    this.panel.onProduct.add((id) => this.setProduct(id))
    this.panel.onFromPhoto.add(() => this.fromPhoto())
    this.panel.onCapture.add(() => this.captureObject())
    this.panel.onDescribe.add((p) => this.describeProduct(p))
    this.panel.onScale.add((f) => this.setSelectedScale(f))
    this.panel.onRotate.add((d) => this.setSelectedYaw(d))
    this.panel.onBackdrop.add((b) => this.setBackdrop(b))
    this.panel.onSnap.add((b) => {
      this.state.snapToSurface = b
      this.toast(b ? "Snap to surface on" : "Snap to surface off (objects float freely)")
    })
    this.panel.onMask.add((b) => this.setMask(b))
    this.panel.onLight.add((l) => this.setLight(l.which, l.value, false))
    this.panel.onRimColor.add((i) => this.setRimColor(i))
    this.panel.onFxColor.add((i) => this.setSelectedEffectTint(i))
    this.panel.onLock.add((on) => this.setSelectedLocked(on))
    this.panel.onSetKey.add(() => this.setKeyframe())
    this.panel.onClearKeys.add(() => this.clearKeyframes())
    this.panel.onRealWorld.add((on) => this.setRealWorld(on))
    this.panel.onPlaceSurface.add(() => this.armPlacement())
    this.panel.onTextEdit.add((txt) => this.setEffectText(this.selectedEffectName(), txt, false))
    this.panel.onTextFont.add((i) => this.setEffectFont(this.selectedEffectName(), i))
    this.panel.onTextDepth.add((d) => this.setEffectDepth(this.selectedEffectName(), d))
    this.panel.onSystemKeyboard.add(() => this.openSystemKeyboard())
    this.panel.onPlanShot.add(() => this.planShot())
    this.panel.onSendLibrary.add((i) => this.sendToLibrary(i))
    // camera window
    this.cameraWindow.onRatio.add((r) => this.setRatio(r))
    this.cameraWindow.onLens.add((mm) => this.setLens(mm))
    this.cameraWindow.onShowFrame.add((b) => this.setShowFrame(b))
    this.cameraWindow.onRate.add(() => this.rateShot())
    // timeline
    this.timeline.onPlayToggle.add(() => (this.state.playing ? this.pause() : this.play()))
    this.timeline.onSeek.add((t) => this.seek(t))
    this.timeline.onClipMove.add((e) => this.moveClip(e.id, e.start))
    this.timeline.onClipResize.add((e) => this.resizeClip(e.id, e.len))
    this.timeline.onClipRemove.add((id) => {
      this.audio.play("click")
      this.removeClip(id)
    })
    // pills
    this.pills.onRecord.add(() => this.record())
    this.pills.onCrop.add(() => this.setRatio(RATIOS[(RATIOS.indexOf(this.state.cameraRatio) + 1) % RATIOS.length]))
    this.pills.onAsk.add(() => this.askSpec())
    this.pills.onSend.add(() => this.sendToLibrary(this.state.shots.length - 1))
    // guide
    this.guide.onApply.add((i) => this.applySuggestion(i))
    this.guide.onDismiss.add((i) => this.dismissSuggestion(i))
    this.guide.onClose.add(() => this.guide.hide())
    // state → views
    this.state.onChanged.add((k) => this.onStateChanged(k))
  }

  private onStateChanged(kind: string): void {
    switch (kind) {
      case "clips":
        this.timeline.setClips(this.state.clips)
        this.lastActiveKey = "?"
        break
      case "backdrop":
        this.studio.setBackdrop(this.state.backdrop)
        break
      case "lights":
        this.lights.setValues(this.state.key, this.state.fill, this.state.rim, this.state.rimColor)
        break
      case "time":
        break
    }
  }

  /** Debug: drive the onboarding through the same API the buttons use (preview checks / demos). */
  private runAutoFlow(): void {
    const steps: [number, () => void][] = [
      [1.5, () => this.start()],
      [3.0, () => this.pickProduct("serum")],
      [4.5, () => this.pickLook("dewy")],
      [6.0, () => this.placeProduct()],
      [8.5, () => this.play()],
      [9.5, () => this.askSpec()],
      [12.0, () => sfxLog("App", "auto: t=" + this.state.time.toFixed(1) + " clips=" + this.state.clips.map((c) => c.pid).join(","))],
      [13.0, () => {
        this.setBackdrop("green")
        this.setRatio("9:16")
        this.setLight("key", 90)
        sfxLog("App", "auto: backdrop=" + this.currentBackdrop + " ratio=" + this.cameraRatio + " frame=" + this.frameSizeCm.x.toFixed(1) + "x" + this.frameSizeCm.y.toFixed(1) + " key=" + this.state.key)
      }],
      [14.0, () => {
        const c = this.addPreset("fire")
        sfxLog("App", "auto: added " + (c ? c.pid + "@" + c.start.toFixed(2) + " track=" + c.track : "none") + " total=" + this.state.clips.length)
      }],
      [21.5, () => this.rateShot()],
      [23.5, () => {
        const before = this.state.lastSuggestions.map((x) => x.action).join("|")
        this.applySuggestion(0)
        sfxLog("App", "auto: applied first card (" + before + ") → backdrop=" + this.currentBackdrop + " ratio=" + this.cameraRatio + " rim=" + this.state.rim + " clips=" + this.state.clips.length)
      }],
      [25.0, () => this.sendToLibrary(this.state.shots.length - 1)],
      [27.0, () => this.record()],
      [40.0, () => sfxLog("App", "auto: shots=" + this.state.shots.map((x) => x.name).join(",") + " recording=" + this.state.recording + " link=" + this.state.lastLibraryUrl)]
    ]
    for (const st of steps) {
      const ev = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent
      ev.bind(st[1])
      ev.reset(st[0])
    }
  }

  // ======================= onboarding =======================
  start(): void {
    this.audio.play("click")
    this.state.onboardingStep = 1
    this.onboarding.showStep(1, this.state.product)
    this.state.emit("onboarding")
  }

  /** "studio" or "real" (real world), chosen at the start. */
  startMode: "studio" | "real" = "studio"

  /** Onboarding: where are we shooting? */
  pickMode(m: "studio" | "real"): void {
    this.audio.play("click")
    this.startMode = m
    this.state.onboardingStep = 1
    this.onboarding.showStep(2, this.state.product)
    this.state.emit("onboarding")
    sfxLog("App", "start mode: " + m)
  }

  pickProduct(id: ProductId): void {
    this.audio.play("click")
    if (id === "photo") {
      this.fromPhoto()
    } else {
      this.setProduct(id)
    }
    this.state.onboardingStep = 2
    this.onboarding.showStep(3, this.state.product)
    this.state.emit("onboarding")
  }

  pickLook(id: string): void {
    this.audio.play("click")
    this.state.vibe = id
    this.state.onboardingStep = 3
    if (this.startMode === "real") {
      // real world: the room is the set — place on the floor / a table with a pinch
      // the room is the set: no studio windows yet — just a reticle on your floor and a pinch hint
      this.onboarding.hide()
      this.setRealWorld(true) // also sizes the product to life size
      this.beginPlacing()
      this.showPlacementHints(true)
    } else {
      this.onboarding.setHintText("Pinch the glowing spot to place your product")
      this.onboarding.showHint(true)
      this.studio.setTableGlow(true)
    }
    this.state.emit("onboarding")
    sfxLog("App", "look '" + id + "' picked — waiting for the placement-spot pinch")
  }

  /** Step 4: the product drops in and floats over the spot, then the studio windows float in. */
  placeProduct(): void {
    if (this.state.productPlaced) return
    this.state.onboardingStep = 4
    this.studio.setTableGlow(false)
    this.onboarding.hide()
    this.studio.placeProduct(() => {
      this.audio.play("drop")
      this.state.productPlaced = true
      this.state.applyTemplate(this.state.vibe)
      this.applyTemplateExtras(this.state.vibe)
      this.syncAll()
      if (this.realWorldOn) this.openRealWorld()
      else this.openStudio(false)
      this.state.emit("onboarding")
      sfxLog("App", "product placed; template '" + this.state.vibe + "' applied")
    })
  }

  skipOnboarding(): void {
    this.onboarding.hide()
    this.studio.setTableGlow(false)
    this.state.onboardingStep = 4
    this.studio.placeProduct(() => {
      this.state.productPlaced = true
      this.state.applyTemplate("dewy")
      this.syncAll()
      this.openStudio(true)
      this.state.emit("onboarding")
    })
  }

  private openStudio(instant: boolean): void {
    this.lights.setVisible(true)
    this.studio.showCamera(true)
    this.studio.setFrame(this.state.cameraRatio, this.state.lensMm, this.state.showFrame)
    this.labels.setVisible("Camera", this.state.showFrame)
    for (let i = 0; i < this.floatInRoots.length; i++) {
      const r = this.floatInRoots[i]
      const base = this.floatBase[i]
      const delay = instant ? 0 : this.floatInStagger * i
      const ev = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent
      ev.bind(() => {
        r.enabled = true
        if (!instant) this.audio.play("whoosh")
        const back = base.rot.multiplyVec3(new vec3(0, -3, -22))
        animate({
          duration: instant ? 0.01 : 0.85,
          easing: "ease-out-cubic",
          update: (p) => {
            r.getTransform().setLocalPosition(base.pos.add(back.uniformScale(1 - p)))
            const s = 0.92 + 0.08 * p
            r.getTransform().setLocalScale(new vec3(s, s, s))
          }
        })
      })
      ev.reset(delay + 0.01)
    }
    const firstRun = !SpecsFXCoachUI.done
    if (this.editor && !firstRun) this.editor.show()
    const ev2 = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent
    ev2.bind(() => {
      if (firstRun) this.startCoach()
      else this.guide.say("Spec, your guide", "Your studio is ready. Drag any effect onto the timeline or straight onto the product, then press Record.", [])
    })
    ev2.reset(instant ? 0.1 : 1.1)
    // calm first open: the Camera window waits until the tour is done
    if (firstRun) this.setWindowOpen("Window_Camera", false)
  }

  private syncAll(): void {
    this.studio.setProduct(this.state.product)
    this.studio.setBackdrop(this.state.backdrop)
    this.studio.setMask(this.state.maskToWall)
    this.lights.setValues(this.state.key, this.state.fill, this.state.rim, this.state.rimColor)
    this.timeline.setClips(this.state.clips)
    this.timeline.setTime(this.state.time)
    this.pills.setRatio(this.state.cameraRatio)
    this.tabBar.setActive(this.state.tab)
    this.refreshPanel()
    this.refreshCamera()
  }

  // ======================= tabs / panel =======================
  setTab(t: TabId): void {
    this.audio.play("click")
    this.state.tab = t
    this.tabBar.setActive(t)
    this.refreshPanel()
  }

  refreshPanel(): void {
    const s = this.state
    const sel = this.selected ?? this.studio.selectables[3]
    this.panel.show({
      tab: s.tab,
      product: s.product,
      selectedName: s.selectedName || "SpecsFX_Product",
      fxName: this.selectedEffectName(),
      fxTintable: this.effects.isTintable(this.selectedEffectName()),
      fxTint: this.effects.tintOf(this.selectedEffectName()),
      fxIsText: this.effects.isText(this.selectedEffectName()),
      fxText: this.effects.textOf(this.selectedEffectName()),
      fxFont: this.effects.fontOf(this.selectedEffectName()),
      fxDepth: this.effects.depthOf(this.selectedEffectName()),
      locked: sel ? sel.locked : false,
      scaleMax: this.realWorldOn ? SCALE_MAX_REAL : SCALE_MAX,
      keyTimes: sel ? this.keyframeTimes(sel.label) : [],
      realWorld: this.realWorldOn,
      placing: this.placing,
      scaleFactor: sel ? sel.getScaleFactor() : 1,
      yawDeg: sel ? sel.getYawDeg() : 0,
      backdrop: s.backdrop,
      snap: s.snapToSurface,
      mask: s.maskToWall,
      key: s.key,
      fill: s.fill,
      rim: s.rim,
      rimColor: s.rimColor,
      shots: s.shots.map((x) => ({name: x.name, len: x.len, ratio: x.ratio, example: x.example, libraryUrl: x.libraryUrl})),
      libraryUrl: s.lastLibraryUrl,
      syncLine: "Web sync code " + this.sync.code + " · " + this.sync.status
    })
  }

  private refreshCamera(): void {
    this.cameraWindow.show({ratio: this.state.cameraRatio, lensMm: this.state.lensMm, showFrame: this.state.showFrame, score: this.state.shotScore, shotNumber: this.state.shots.length + 1})
  }

  // ======================= selection =======================
  select(s: SpecsFXSelectable): void {
    if (this.state.onboardingStep < 4) return
    if (this.selected && this.selected !== s) this.selected.setSelected(false)
    this.selected = s
    s.setSelected(true)
    this.state.selectedName = s.label
    this.attachGizmo(s)
    this.state.emit("selection")
    if (this.editor) this.editor.refresh()
    // effect handles open the Product tab, where the Scale / Rotate sliders and colour swatches live
    if (s.label.indexOf("FX_") === 0 && this.state.tab !== "product") this.setTab("product")
    else if (this.state.tab === "product") this.refreshPanel()
  }

  /** Library effect name of the current selection ("" when it is not an effect handle). */
  selectedEffectName(): string {
    const n = this.state.selectedName || ""
    return n.indexOf("FX_") === 0 ? n.substring(3) : ""
  }

  /** Select a library effect's grab handle by effect name (same as pinching its handle). */
  selectEffect(name: string): boolean {
    const s = this.effects.fxSelectables.filter((x) => x.label === "FX_" + name)[0]
    if (!s) return false
    this.select(s)
    return true
  }

  /** Tint the selected effect with FX_COLORS[i] (-1 = original colours). */
  setSelectedEffectTint(i: number): void {
    const name = this.selectedEffectName()
    if (!name) return
    this.setEffectTint(name, i)
  }

  setEffectTint(name: string, i: number): boolean {
    this.audio.play("click")
    const ok = this.effects.setTint(name, i, i >= 0 ? hexToVec4(FX_COLORS[i]) : null)
    this.state.emit("transform")
    if (this.state.tab === "product") this.refreshPanel()
    return ok
  }

  effectTint(name: string): number {
    return this.effects.tintOf(name)
  }

  // ======================= text blocks =======================
  /** Change a text block's words; its label follows. */
  setEffectText(name: string, text: string, refresh: boolean = true): void {
    if (!this.effects.isText(name)) return
    this.effects.setText(name, text)
    this.labels.setText("FX_" + name, text.length > 18 ? text.substring(0, 17) + "…" : text || " ")
    this.state.emit("transform")
    if (refresh && this.state.tab === "product") this.refreshPanel()
  }

  setEffectFont(name: string, i: number): void {
    if (!this.effects.isText(name)) return
    this.audio.play("click")
    this.effects.setFont(name, i)
    if (this.state.tab === "product") this.refreshPanel()
  }

  setEffectDepth(name: string, d: number): void {
    this.effects.setDepth(name, d)
  }

  effectFont(name: string): number {
    return this.effects.fontOf(name)
  }

  effectDepth(name: string): number {
    return this.effects.depthOf(name)
  }

  /**
   * On Specs: open the system keyboard to edit the selected text block (it does not appear in the
   * Lens Studio preview — the on-panel keyboard covers that).
   */
  openSystemKeyboard(): void {
    const name = this.selectedEffectName()
    if (!this.effects.isText(name)) return
    try {
      require("LensStudio:TextInputModule")
      const options = new TextInputSystem.KeyboardOptions()
      options.enablePreview = true
      options.keyboardType = TextInputSystem.KeyboardType.Text
      options.returnKeyType = TextInputSystem.ReturnKeyType.Done
      options.initialText = this.effects.textOf(name)
      options.onTextChanged = (text: string) => this.setEffectText(name, text, false)
      options.onReturnKeyPressed = () => {
        global.textInputSystem.dismissKeyboard()
        if (this.state.tab === "product") this.refreshPanel()
      }
      global.textInputSystem.requestKeyboard(options)
      sfxLog("App", "system keyboard requested for " + name)
    } catch (e) {
      sfxLog("App", "system keyboard unavailable here (" + e + ") — use the on-panel keys")
    }
  }

  // ======================= real world =======================
  /** Cast a ray from the viewer toward a world point and report the surface hit (real or fallback). */
  probeSurface(toward: vec3, cb?: (h: SurfaceHit | null) => void): void {
    if (!this.world || !this.mainCamera) return
    const start = this.mainCamera.getTransform().getWorldPosition()
    const dir = toward.sub(start).normalize()
    this.world.hit(start, start.add(dir.uniformScale(600)), (h) => {
      this.lastSurfaceHit = h
      sfxLog("World", h ? (h.real ? "REAL surface" : "fallback floor") + " hit at " + h.position + " normal " + h.normal : "no hit")
      if (cb) cb(h)
    })
  }

  get realWorld(): boolean {
    return this.realWorldOn
  }

  get isPlacing(): boolean {
    return this.placing
  }

  /** Studio ↔ Real world: real-world mode hides the virtual floor + backdrop; the room is the set. */
  setRealWorld(on: boolean): void {
    this.realWorldOn = on
    this.studio.setRealWorld(on)
    for (const s of this.allSelectables) s.setScaleRange(SCALE_MIN, on ? SCALE_MAX_REAL : SCALE_MAX)
    if (!on) {
      this.layoutYaw = 0
      if (this.realBar) this.realBar.setVisible(false)
      this.showPlacementHints(false)
    }
    if (this.gizmo) this.gizmo.setScaleMax(on ? SCALE_MAX_REAL : SCALE_MAX)
    this.applyLifeSize()
    this.applyLayout()
    this.audio.play("click")
    sfxLog("World", on ? "real-world mode ON (virtual floor + backdrop hidden)" : "studio mode")
    this.toast(on ? "Real-world mode. Tap “Place on a real surface”, then pinch your floor or table." : "Back in the studio.")
    this.state.emit("transform")
    if (this.state.tab === "set") this.refreshPanel()
  }

  /** Arm placement: the next pinch on empty space (not on UI) places the set on the surface hit. */
  /** Arm surface placement: the next fresh pinch on empty space places the set. */
  private beginPlacing(): void {
    this.placing = true
    this.placingArmedAt = getTime()
    this.placingSawPress = false
  }

  armPlacement(): void {
    this.beginPlacing()
    this.audio.play("click")
    this.toast("Pinch the spot on your floor or table where the product should go.")
    sfxLog("World", "placement armed — waiting for a pinch on a surface")
    if (this.state.tab === "set") this.refreshPanel()
  }

  private pollPlacementPinch(): void {
    if (getTime() - this.placingArmedAt < 0.35) return
    for (const it of SIK.InteractionManager.getTargetingInteractors()) {
      const pressed = it.previousTrigger === InteractorTriggerType.None && it.currentTrigger !== InteractorTriggerType.None
      if (pressed && !it.currentInteractable) this.placingSawPress = true
      const released = this.placingSawPress && it.previousTrigger !== InteractorTriggerType.None && it.currentTrigger === InteractorTriggerType.None
      if (!released || it.currentInteractable || !it.startPoint || !it.direction) continue
      const start = it.startPoint
      this.placing = false
      this.world?.hit(start, start.add(it.direction.uniformScale(600)), (h) => {
        if (h) this.placeOnSurface(h)
        else this.toast("No surface there — try pinching the floor again.")
      })
      return
    }
  }

  /** Place the set (product, lights, effects) so the product base sits on a surface hit. */
  placeOnSurface(h: SurfaceHit): void {
    this.placing = false
    this.showPlacementHints(false)
    this.lastSurfaceHit = h
    const cam = this.mainCamera ? this.mainCamera.getTransform().getWorldPosition() : vec3.zero()
    let target = h.position
    const flat = new vec3(target.x - cam.x, 0, target.z - cam.z)
    if (flat.length > this.maxPlaceDistance) {
      const f = flat.normalize().uniformScale(this.maxPlaceDistance)
      target = new vec3(cam.x + f.x, target.y, cam.z + f.z)
    }
    const base = this.studio.product.getTransform().getWorldPosition()
    const offset = target.sub(base)
    for (const root of [this.studio.getSceneObject(), this.lights.getSceneObject()]) {
      const t = root.getTransform()
      t.setWorldPosition(t.getWorldPosition().add(offset))
    }
    this.layoutYaw = this.realWorldOn ? this.yawTowardProduct() : 0
    this.applyLayout()
    this.audio.play("drop")
    sfxLog("World", "set placed on " + (h.real ? "REAL surface" : "virtual floor (fallback)") + " at " + target)
    if (this.state.onboardingStep === 3 && !this.state.productPlaced) this.placeProduct()
    else this.toast(h.real ? "Placed on your surface." : "Placed on the virtual floor (real surfaces work on Specs).")
    this.state.emit("transform")
    if (this.state.tab === "set") this.refreshPanel()
  }

  /**
   * Lay the windows out for the current mode: studio = authored layout; real world = timeline lifted
   * out of the floor sight-line, and the whole group turned (yaw) to face the placed product.
   */
  applyLayout(): void {
    const yawQ = quat.fromEulerAngles(0, this.layoutYaw, 0)
    for (let i = 0; i < this.floatInRoots.length; i++) {
      const r = this.floatInRoots[i]
      const base = this.floatBase[i]
      if (!r || !base) continue
      const over = this.realWorldOn ? this.realLayout[r.name] : undefined
      const pos = yawQ.multiplyVec3(over ?? base.pos)
      const t = r.getTransform()
      t.setLocalPosition(pos)
      t.setLocalRotation(yawQ.multiply(base.rot))
    }
    // the ghost guide: beside the windows in the studio; hovering beside the placed product in real world
    if (this.ghost && !this.ghostPinned) {
      if (!this.realWorldOn) this.ghostBase = this.ghostStudioBase
      else {
        const side = yawQ.multiplyVec3(new vec3(-34, 26, 0))
        const world = this.studio.product.getTransform().getWorldPosition().add(side)
        const parent = this.ghost.getParent()
        this.ghostBase = parent ? parent.getTransform().getInvertedWorldTransform().multiplyPoint(world) : world
      }
    }
    if (this.editor && this.editor.barShown) this.editor.layout()
  }

  /** Horizontal yaw (rad) from the viewer toward the product; 0 = straight ahead (-Z). */
  private yawTowardProduct(): number {
    if (!this.mainCamera) return 0
    const d = this.studio.product.getTransform().getWorldPosition().sub(this.mainCamera.getTransform().getWorldPosition())
    if (Math.abs(d.x) + Math.abs(d.z) < 1) return 0
    return Math.atan2(-d.x, -d.z)
  }

  /** Put the set back where the studio started (undo real-surface placement). */
  resetPlacement(): void {
    const roots = [this.studio.getSceneObject(), this.lights.getSceneObject()]
    roots.forEach((r, i) => r.getTransform().setWorldPosition(this.homePositions[i]))
    this.layoutYaw = 0
    this.applyLayout()
    sfxLog("World", "set returned to the studio spot")
    this.state.emit("transform")
  }

  /** Place by casting a ray from the viewer toward a world point (tests / voice). */
  placeToward(point: vec3): void {
    this.probeSurface(point, (h) => {
      if (h) this.placeOnSurface(h)
    })
  }

  // ======================= web live sync =======================
  /** The Lens's scene as a scene_state row (product pose is local to the set, cm / deg / factor). */
  sceneRow(): SceneRow {
    const s = this.state
    const prod = this.productSelectable()
    const p = this.studio.product.getTransform().getLocalPosition()
    return {
      code: this.sync.code,
      product: s.product,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      z: Math.round(p.z * 10) / 10,
      rot_y: prod ? prod.getYawDeg() : 0,
      scale: prod ? Math.round(prod.getScaleFactor() * 100) / 100 : 1,
      backdrop: s.backdrop,
      key_light: s.key,
      fill_light: s.fill,
      rim_light: s.rim,
      clips: (s.clips.map((c) => ({preset: c.pid, track: c.track, start: c.start, len: c.len})) as any[]).concat(
        this.userMusic && this.userMusic.clip ? [{preset: "music", track: "Audio", ...this.userMusic.clip}] : []
      ),
      real_world: this.realWorldOn,
      updated_by: "lens",
      rev: 0
    }
  }

  /** A row the web wrote: switch product / backdrop / lights now, ease the pose over ~0.5 s. */
  private lastRoomPhoto = ""
  applyRemoteScene(row: SceneRow): void {
    const s = this.state
    if (row.product && row.product !== s.product && (row.product === "serum" || row.product === "can" || row.product === "perfume" || row.product === "fizz" || row.product === "ring" || row.product === "lipstick")) this.setProduct(row.product as ProductId)
    if (row.backdrop && row.backdrop !== s.backdrop && !this.realWorldOn) this.setBackdrop(row.backdrop as BackdropId)
    const roomPhoto = (row as any).room_photo as string
    if (roomPhoto && roomPhoto !== this.lastRoomPhoto) {
      this.lastRoomPhoto = roomPhoto
      this.showRoomView(roomPhoto)
    }
    if (typeof row.key_light === "number" && row.key_light !== s.key) this.setLight("key", row.key_light, false)
    if (typeof row.fill_light === "number" && row.fill_light !== s.fill) this.setLight("fill", row.fill_light, false)
    if (typeof row.rim_light === "number" && row.rim_light !== s.rim) this.setLight("rim", row.rim_light, false)
    if (Array.isArray(row.clips) && this.userMusic) {
      const m = (row.clips as any[]).filter((c) => c && c.preset === "music" && typeof c.url === "string")[0]
      this.userMusic.set(m ? {url: m.url, name: String(m.name || "Your music"), start: num(m.start, 0), len: num(m.len, TIMELINE_LEN)} : null)
    }
    if (Array.isArray(row.clips)) {
      const want = JSON.stringify(row.clips.filter((c) => c && c.preset !== "music").map((c) => [c.preset, Math.round(c.start * 100), Math.round(c.len * 100)]))
      const have = JSON.stringify(s.clips.map((c) => [c.pid, Math.round(c.start * 100), Math.round(c.len * 100)]))
      if (want !== have) {
        s.clips = []
        for (const c of row.clips) if (c && c.preset !== "music" && PRESET_BY_ID[c.preset]) s.addClip(c.preset, num(c.start, 0), num(c.len, PRESET_BY_ID[c.preset].len), true)
        this.timeline.setClips(s.clips)
        s.emit("clips")
        sfxLog("Sync", "timeline from web: " + s.clips.length + " clips")
      }
    }
    const prod = this.productSelectable()
    if (!prod || prod.locked) return
    const cur = this.studio.product.getTransform().getLocalPosition()
    const pos = new vec3(num(row.x, cur.x), num(row.y, cur.y), num(row.z, cur.z))
    const yaw = num(row.rot_y, prod.getYawDeg())
    // target rotation = authored rotation + yaw (same convention as setYawDeg)
    const before = this.studio.product.getTransform().getLocalRotation()
    prod.setYawDeg(yaw)
    const rot = this.studio.product.getTransform().getLocalRotation()
    this.studio.product.getTransform().setLocalRotation(before)
    this.syncTarget = {pos, rot, scale: num(row.scale, prod.getScaleFactor())}
  }

  private updateSync(dt: number): void {
    const prod = this.productSelectable()
    if (this.syncTarget && prod) {
      const t = this.studio.product.getTransform()
      const k = 1 - Math.exp(-dt * 7)
      const pos = vec3.lerp(t.getLocalPosition(), this.syncTarget.pos, k)
      t.setLocalPosition(pos)
      t.setLocalRotation(quat.slerp(t.getLocalRotation(), this.syncTarget.rot, k))
      const f = prod.getScaleFactor()
      prod.setScaleFactor(f + (this.syncTarget.scale - f) * k)
      if (pos.distance(this.syncTarget.pos) < 0.05 && Math.abs(prod.getScaleFactor() - this.syncTarget.scale) < 0.005) this.syncTarget = null
      return // don't echo the web's change back while easing
    }
    if (!this.state.productPlaced || !this.sync.enabled) return
    if (this.clock >= this.nextSyncOffer) {
      this.nextSyncOffer = this.clock + 0.5
      this.sync.offer(this.sceneRow())
    }
    this.sync.tick(getTime())
  }

  get isSyncEasing(): boolean {
    return this.syncTarget !== null
  }

  // ======================= real-world authoring UI =======================
  private buildRealWorldUI(): void {
    this.gizmo = new SpecsFXGizmo(this.mainCamera ?? null)
    this.gizmo.onChange = (kind) => this.onGizmoChange(kind)
    this.gizmo.onDragState = (on) => {
      if (on) this.audio.play("click")
      if (!this.editor || !this.gizmo) return
      if (on) this.editor.beginPose(this.gizmo.attached)
      else if (this.gizmo.attached) this.editor.endPose(this.gizmo.attached, this.gizmo.mode + " " + this.gizmo.attached.label.replace("SpecsFX_", ""))
    }
    this.realBar = new SpecsFXRealBarUI(this.sceneObject)
    this.recordUI = new SpecsFXRecordUI()
    this.recordUI.onReplay = () => this.replayTake()
    this.recordUI.onSend = () => {
      this.recordUI!.hideAll()
      this.sendToLibrary(this.state.shots.length - 1)
    }
    this.recordUI.onClose = () => this.recordUI!.hideAll()
    this.realBar.onAction = (a) => this.realAction(a)
    this.editor = new SpecsFXEditor(this, this.sceneObject)
    // floor reticle: a glowing ring + dot that lies on the surface you are pointing at
    const r = (this.reticle = global.scene.createSceneObject("SpecsFX_PlaceReticle"))
    const ringMat = unlitMaterial(new vec4(1, 0.82, 0.93, 0.95), {twoSided: true})
    addVisual(child(r, "Ring"), torusMesh(9, 0.45, 8, 56), ringMat)
    addVisual(child(r, "Ring2"), torusMesh(5, 0.25, 8, 40), unlitMaterial(new vec4(0.72, 0.92, 1, 0.9), {twoSided: true}))
    addVisual(child(r, "Dot"), sphereMesh(0.9), unlitMaterial(new vec4(1, 1, 1, 1)))
    r.enabled = false
    // Asset Library hint sprites (Hint Variety Pack): animated pinch "Tap" and "Drag" hands
    this.hintTap = this.findByName("RealHint_Tap")
    this.hintDrag = this.findByName("RealHint_Drag")
    for (const h of [this.hintTap, this.hintDrag]) if (h) h.enabled = false
    const holder = this.findByName("SpecsFX_RealHints")
    if (holder) holder.enabled = true
  }

  private findByName(name: string): SceneObject | null {
    const walk = (o: SceneObject): SceneObject | null => {
      if (o.name === name) return o
      for (let i = 0; i < o.getChildrenCount(); i++) {
        const f = walk(o.getChild(i))
        if (f) return f
      }
      return null
    }
    for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
      const f = walk(global.scene.getRootObject(i))
      if (f) return f
    }
    return null
  }

  private showPlacementHints(on: boolean): void {
    if (this.reticle) this.reticle.enabled = on
    if (this.hintTap) this.hintTap.enabled = on
    if (this.realBar) this.realBar.placeLabel.enabled = on
    if (on) {
      this.reticleHit = null
      this.toast("Look at your floor (or a table) and pinch where the product should land.")
    }
  }

  /** Reticle follows the hand ray (or your gaze) onto the surface; hint sprites face you. */
  private updateRealHints(): void {
    const cam = this.mainCamera ? this.mainCamera.getTransform() : null
    if (this.placing && this.reticle && this.reticle.enabled && this.world && cam && !this.reticleBusy) {
      let start = cam.getWorldPosition()
      let dir = cam.forward.uniformScale(-1)
      for (const it of SIK.InteractionManager.getTargetingInteractors()) {
        if (it.startPoint && it.direction && it.isActive()) {
          start = it.startPoint
          dir = it.direction
          break
        }
      }
      this.reticleBusy = true
      this.world.hit(start, start.add(dir.normalize().uniformScale(600)), (h) => {
        this.reticleBusy = false
        if (!h || !this.reticle) return
        this.reticleHit = h.position
        const t = this.reticle.getTransform()
        t.setWorldPosition(h.position.add(h.normal.uniformScale(0.6)))
        t.setWorldRotation(quat.rotationFromTo(new vec3(0, 1, 0), h.normal))
        // constant on-screen size: ~9 cm ring at 1 m, bigger further away
        const k = Math.max(0.6, cam.getWorldPosition().distance(h.position) / 100) * (1 + 0.12 * Math.sin(this.clock * 5))
        t.setWorldScale(new vec3(k, k, k))
      })
    }
    const face = (o: SceneObject | null, at: vec3, size: number) => {
      if (!o || !o.enabled || !cam) return
      const t = o.getTransform()
      t.setWorldPosition(at)
      const d = cam.getWorldPosition().sub(at)
      t.setWorldRotation(quat.lookAt(d.normalize(), new vec3(0, 1, 0)))
      t.setWorldScale(new vec3(size, size, size))
    }
    if (this.reticle && this.reticle.enabled && cam) {
      const base = this.reticle.getTransform().getWorldPosition()
      const k = Math.max(0.6, cam.getWorldPosition().distance(base) / 100)
      face(this.hintTap, base.add(new vec3(0, (14 + 2 * Math.sin(this.clock * 3)) * k, 0)), 9 * k)
      if (this.realBar) face(this.realBar.placeLabel, base.add(new vec3(0, 26 * k, 0)), k)
    }
    if (this.hintDrag && this.hintDrag.enabled) {
      if (getTime() > this.hintDragUntil || !this.gizmo || !this.gizmo.attached) this.hintDrag.enabled = false
      else {
        const p = this.gizmo.handlePosition(this.gizmo.mode === "move" ? "floor" : this.gizmo.mode === "rotate" ? "ringY" : "scale")
        if (p && cam) face(this.hintDrag, p.add(new vec3(0, 9, 0)), 9 * Math.max(0.6, cam.getWorldPosition().distance(p) / 100))
      }
    }
  }

  /** After the product lands in real world: compact toolbar + handles on the product. */
  private openRealWorld(): void {
    this.lights.setVisible(false)
    this.studio.showCamera(false)
    for (const r of this.floatInRoots) r.enabled = false
    if (this.pills) this.pills.getSceneObject().enabled = false
    this.realOpen = {effects: false, timeline: false, studio: false}
    this.applyLifeSize()
    this.placeRealBar()
    if (this.realBar) this.realBar.setVisible(true)
    if (this.editor) this.editor.show()
    const prod = this.productSelectable()
    if (prod) this.select(prod)
    this.setGizmoMode("move")
    if (this.hintDrag) {
      this.hintDrag.enabled = true
      this.hintDragUntil = getTime() + 6
    }
    this.refreshRealBar()
    this.guide.say("Spec", "It's on your floor, ad-size. Drag the yellow square to slide it, pull the white cube (Scale) to make it even bigger, 1:1 for real size.", [])
  }

  /** Float the toolbar between you and the product, a little below eye level, facing you. */
  private placeRealBar(): void {
    if (!this.realBar || !this.mainCamera) return
    const cam = this.mainCamera.getTransform()
    const eye = cam.getWorldPosition()
    const prod = this.studio.product.getTransform().getWorldPosition()
    let flat = new vec3(prod.x - eye.x, 0, prod.z - eye.z)
    if (flat.length < 1) flat = new vec3(0, 0, -1)
    flat = flat.normalize()
    const side = new vec3(0, 1, 0).cross(flat).normalize()
    const pos = eye.add(flat.uniformScale(48)).add(new vec3(0, -24, 0)).add(side.uniformScale(-24))
    const t = this.realBar.root.getTransform()
    t.setWorldPosition(pos)
    const toEye = eye.sub(pos).normalize()
    t.setWorldRotation(quat.lookAt(toEye, new vec3(0, 1, 0)))
  }

  // ---------------- real-world size ----------------
  private unitHeights: {[id: string]: number} = {}

  /** Life-size multiplier for the current product: real height ÷ modelled height. */
  lifeSizeMultiplier(): number {
    const id = this.state.product
    const def = PRODUCTS.filter((p) => p.id === id)[0]
    const prod = this.productSelectable()
    if (!def || !prod) return 1
    if (!this.unitHeights[id]) {
      const h = this.studio.productHeightAtUnit() // mesh height at product-root scale 1
      if (h > 0) this.unitHeights[id] = h
    }
    const h = this.unitHeights[id]
    return h > 0 ? def.realHeightCm / (h * prod.authoredScaleX()) : 1
  }


  /** Real world: the product's 1.0× is life size. Studio: the authored size. */
  applyLifeSize(): void {
    const prod = this.productSelectable()
    if (!prod) return
    const k = this.realWorldOn ? this.lifeSizeMultiplier() : 1
    prod.setBaseMultiplier(k)
    // CGI / FOOH ads show the product huge: real world starts at the Giant size (1:1 = life size)
    if (this.realWorldOn) prod.setScaleFactor(GIANT_SCALE)
    this.state.productScalePct = Math.round(prod.getScaleFactor() * 100)
    sfxLog("World", this.realWorldOn ? "giant start: " + this.productHeightCm().toFixed(0) + " cm tall (" + GIANT_SCALE + "× life; model ×" + k.toFixed(2) + ")" : "studio size")
  }

  /** Current product height in cm. */
  productHeightCm(): number {
    const prod = this.productSelectable()
    const id = this.state.product
    const def = PRODUCTS.filter((p) => p.id === id)[0]
    if (!prod || !def) return 0
    return this.realWorldOn ? def.realHeightCm * prod.getScaleFactor() : this.studio.productHeightAtUnit() * prod.root.getTransform().getWorldScale().y
  }

  private sizeText(sel: SpecsFXSelectable): string {
    if (sel.label === "SpecsFX_Product" && this.realWorldOn) {
      const f = sel.getScaleFactor()
      const h = this.productHeightCm()
      const hs = h >= 100 ? (h / 100).toFixed(2) + " m" : Math.round(h) + " cm"
      return (Math.abs(f - 1) < 0.03 ? "Life size" : f.toFixed(1) + "× life") + " · " + hs + " tall"
    }
    return "Scale " + sel.getScaleFactor().toFixed(1) + "×"
  }

  /** Smoothly scale the product to `f` × life size (1:1 / Giant buttons). */
  scaleProductTo(f: number): void {
    const prod = this.productSelectable()
    if (!prod || prod.locked) return
    const from = prod.getScaleFactor()
    animate({
      duration: 0.8,
      easing: "ease-in-out-cubic",
      update: (p) => {
        prod.setScaleFactor(from + (f - from) * p)
        this.state.emit("transform")
        if (this.realBar) this.realBar.setStatus(this.sizeText(prod))
      }
    })
    this.audio.play("whoosh")
  }

  private productSelectable(): SpecsFXSelectable | null {
    return this.allSelectables.filter((x) => x.label === "SpecsFX_Product")[0] ?? null
  }

  private attachGizmo(s: SpecsFXSelectable | null): void {
    if (!this.gizmo) return
    // the backdrop and virtual camera keep their own controls; everything else gets handles
    const ok = s && s.label !== "Backdrop" && s.label !== "PlacementSpot"
    this.gizmo.setScaleMax(this.realWorldOn ? SCALE_MAX_REAL : SCALE_MAX)
    this.gizmo.attach(ok ? s : null)
    this.refreshRealBar()
  }

  setGizmoMode(m: GizmoMode): void {
    if (!this.gizmo) return
    this.gizmo.setMode(m)
    if (!this.gizmo.attached) this.attachGizmo(this.selected ?? this.productSelectable())
    this.refreshRealBar()
  }

  private lastGizmoRefresh = 0
  private onGizmoChange(kind: string): void {
    this.state.emit("transform")
    const sel = this.selectedOrProduct()
    if (sel && sel.label === "SpecsFX_Product") this.state.productScalePct = Math.round(sel.getScaleFactor() * 100)
    // keep the inspector sliders in step, at most ~6×/s while dragging
    if (this.state.tab === "product" && getTime() - this.lastGizmoRefresh > 0.16) {
      this.lastGizmoRefresh = getTime()
      this.refreshPanel()
    }
    if (kind === "scale" && this.realBar) this.realBar.setStatus(this.sizeText(sel))
  }

  private refreshRealBar(): void {
    if (!this.realBar) return
    const sel = this.gizmo && this.gizmo.attached ? this.gizmo.attached : null
    const nice = (l: string) => (l === "SpecsFX_Product" ? "Product" : l.indexOf("FX_") === 0 ? l.substring(3).replace("text_", "Text ") : l)
    const tool = this.gizmo ? this.gizmo.mode : "move"
    const how =
      tool === "move" ? "drag the yellow square or an arrow" : tool === "rotate" ? "drag a ring to turn it" : "pull the white cube to resize"
    let msg = sel ? nice(sel.label) + " · " + how : "Pinch your product or an effect to select it"
    if (this.selected && this.selected.locked) msg = nice(this.selected.label) + " is locked"
    this.realBar.setStatus(msg)
    this.realBar.setActive(tool, this.realOpen, this.state.recording)
  }

  /** The float-in root that holds a window (Window_Left / Window_TabBar live under LeftDock). */
  private windowRoot(name: string): SceneObject | null {
    for (const r of this.floatInRoots) {
      if (r.name === name) return r
      for (let i = 0; i < r.getChildrenCount(); i++) if (r.getChild(i).name === name) return r
    }
    return null
  }

  /** First-run tour: one next action at a time (Add an effect → Play → Record). */
  startCoach(): void {
    if (!this.coach) {
      this.coach = new SpecsFXCoachUI(this.sceneObject, this.mainCamera, (n) => this.findByName(n) ?? this.windowRoot(n))
      this.coach.onFinish = () => {
        this.setWindowOpen("Window_Camera", true)
        if (this.editor) this.editor.show()
        sfxLog("App", "coach tour finished")
      }
    }
    this.guide.hide()
    this.coach.start()
    sfxLog("App", "coach tour started")
  }

  private setWindowOpen(name: string, on: boolean): void {
    const r = this.windowRoot(name)
    if (r) r.enabled = on
  }

  /** Toolbar taps. */
  realAction(a: RealBarAction): void {
    this.audio.play("click")
    if (a === "move" || a === "rotate" || a === "scale") this.setGizmoMode(a)
    else if (a === "key") this.setKeyframe()
    else if (a === "life") this.scaleProductTo(1)
    else if (a === "giant") this.scaleProductTo(GIANT_SCALE)
    else if (a === "record") this.record()
    else if (a === "effects") {
      this.realOpen.effects = !this.realOpen.effects
      if (this.realOpen.effects) this.setTab("presets")
    } else if (a === "timeline") {
      this.realOpen.timeline = !this.realOpen.timeline
    } else if (a === "studio") {
      this.realOpen.studio = !this.realOpen.studio
      const on = this.realOpen.studio
      if (this.pills) this.pills.getSceneObject().enabled = on
      this.lights.setVisible(on)
      this.studio.showCamera(on)
    }
    if (a === "effects" || a === "timeline" || a === "studio") {
      const o = this.realOpen
      for (const r of this.floatInRoots) r.enabled = o.studio
      if (o.effects) this.setWindowOpen("Window_Left", true)
      if (o.timeline) this.setWindowOpen("Window_Timeline", true)
    }
    this.applyLayout()
    this.refreshRealBar()
  }

  /**
   * Clean take: while recording in real world, hide every authoring aid (toolbar, handles, outline,
   * effect grab orbs, labels, the ghost guide, open windows) so the recorded shot is just the
   * product, the effects and the room. Everything comes back when the take ends.
   */
  private cleanTick = 0
  private cleanSaved: {windows: boolean[]; ghost: boolean; pills: boolean} | null = null
  private setCleanTake(on: boolean): void {
    // the user's choice (Edit bar → Clean): hide the UI for the take, or keep it in
    if (on && this.editor && !this.editor.cleanTake) return
    if (on) {
      this.cleanSaved = {windows: this.floatInRoots.map((r) => r.enabled), ghost: this.ghost ? this.ghost.enabled : false, pills: this.pills ? this.pills.getSceneObject().enabled : false}
      for (const r of this.floatInRoots) r.enabled = false
      if (this.pills) this.pills.getSceneObject().enabled = false
      if (this.editor) this.editor.setChromeHidden(true)
      if (this.realBar) this.realBar.setVisible(false)
      if (this.gizmo) this.gizmo.root.enabled = false
      if (this.selected) this.selected.setSelected(false)
      this.effects.setHandlesVisible(false)
      this.labels.getSceneObject().enabled = false
      if (this.ghost) this.ghost.enabled = false
      if (this.hintDrag) this.hintDrag.enabled = false
      this.guide.hide()
      this.studio.setGuidesHidden(true)
      this.setLeafOverlay(false)
    } else if (this.cleanSaved) {
      this.studio.setGuidesHidden(false)
      this.setLeafOverlay(true)
      this.floatInRoots.forEach((r, i) => (r.enabled = this.cleanSaved!.windows[i]))
      if (this.realBar) this.realBar.setVisible(true)
      if (this.gizmo) this.gizmo.attach(this.selected)
      if (this.selected) this.selected.setSelected(true)
      this.effects.setHandlesVisible(true)
      this.labels.getSceneObject().enabled = true
      if (this.ghost) this.ghost.enabled = this.cleanSaved.ghost
      if (this.pills) this.pills.getSceneObject().enabled = this.cleanSaved.pills
      if (this.editor) this.editor.setChromeHidden(false)
      this.cleanSaved = null
    }
  }

  /** Test/preview hook: the same clean view a take uses (for framed stills). */
  setCleanView(on: boolean): void {
    this.setCleanTake(on)
  }

  /** The LEAF test overlay (its own camera) would end up in a recorded preview: hide it during clean takes. */
  private setLeafOverlay(on: boolean): void {
    for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
      const r = global.scene.getRootObject(i)
      if (r.name === "LeafDebugUICamera") r.enabled = on
      // hand cursors / ray dots and hand meshes: hidden in clean takes and stills
      if (r.name === "SpectaclesInteractionKit")
        for (let j = 0; j < r.getChildrenCount(); j++) if (r.getChild(j).name.indexOf("Visuals") >= 0) r.getChild(j).enabled = on
    }
  }

  get isCleanTake(): boolean {
    return this.cleanSaved !== null
  }

  // ======================= keyframes =======================
  /** pose keyframes per selectable label, sorted by time (local transform of the object) */
  private keyframes: {[label: string]: {t: number; pos: vec3; rot: quat; scale: vec3}[]} = {}

  /** Record the selected object's pose at the playhead (replaces a key within 0.05 s). */
  setKeyframe(): void {
    const s = this.selectedOrProduct()
    const t = s.root.getTransform()
    const time = this.state.time
    const list = (this.keyframes[s.label] = (this.keyframes[s.label] ?? []).filter((k) => Math.abs(k.t - time) > 0.05))
    list.push({t: time, pos: t.getLocalPosition(), rot: t.getLocalRotation(), scale: t.getLocalScale()})
    list.sort((a, b) => a.t - b.t)
    this.audio.play("click")
    this.toast("◆ Key set on " + s.label + " at " + time.toFixed(1) + " s (" + list.length + " keys)")
    sfxLog("Timeline", "keyframe " + s.label + " @" + time.toFixed(2) + "s → " + list.length + " keys")
    if (this.state.tab === "product") this.refreshPanel()
  }

  clearKeyframes(): void {
    const s = this.selectedOrProduct()
    delete this.keyframes[s.label]
    this.toast("Keys cleared on " + s.label)
    if (this.state.tab === "product") this.refreshPanel()
  }

  keyframeTimes(label: string): number[] {
    return (this.keyframes[label] ?? []).map((k) => k.t)
  }

  /** Pose every keyframed object at timeline time t (linear position/scale, slerped rotation). */
  private applyKeyframes(t: number): void {
    for (const label of Object.keys(this.keyframes)) {
      const keys = this.keyframes[label]
      const sel = this.allSelectables.filter((x) => x.label === label)[0]
      if (!sel || keys.length === 0 || sel.locked) continue
      let a = keys[0], b = keys[keys.length - 1]
      for (let i = 0; i < keys.length - 1; i++) if (t >= keys[i].t && t <= keys[i + 1].t) {
        a = keys[i]
        b = keys[i + 1]
      }
      let u = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0
      if (t <= keys[0].t) (a = keys[0]), (b = keys[0]), (u = 0)
      if (t >= keys[keys.length - 1].t) (a = keys[keys.length - 1]), (b = a), (u = 0)
      const e = u * u * (3 - 2 * u) // ease in/out between keys
      const tr = sel.root.getTransform()
      tr.setLocalPosition(vec3.lerp(a.pos, b.pos, e))
      tr.setLocalScale(vec3.lerp(a.scale, b.scale, e))
      tr.setLocalRotation(quat.slerp(a.rot, b.rot, e))
    }
  }

  // ======================= editor host API (SpecsFXEditor) =======================
  get selection(): SpecsFXSelectable | null {
    return this.selected
  }

  get selectables(): SpecsFXSelectable[] {
    return this.allSelectables
  }

  /** Add a runtime selectable (duplicated props). */
  registerSelectable(s: SpecsFXSelectable): void {
    this.allSelectables.push(s)
    s.setScaleRange(SCALE_MIN, this.realWorldOn ? SCALE_MAX_REAL : SCALE_MAX)
  }

  deselect(): void {
    if (this.selected) this.selected.setSelected(false)
    this.selected = null
    this.state.selectedName = ""
    this.attachGizmo(null)
    this.state.emit("selection")
    if (this.editor) this.editor.refresh()
  }

  /** After undo / redo / lock: keep sliders, toolbar and the product size readout in step. */
  afterEdit(): void {
    const p = this.productSelectable()
    if (p) this.state.productScalePct = Math.round(p.getScaleFactor() * 100)
    this.state.emit("transform")
    if (this.state.onboardingStep >= 4) this.refreshPanel()
    this.refreshRealBar()
  }

  notify(msg: string): void {
    this.toast(msg)
  }

  /** Where the ghost hovers (local to its parent); it then stays there in both modes. */
  setGhostBase(local: vec3): void {
    this.ghostBase = local
    this.ghostStudioBase = local
    this.ghostPinned = true
  }

  // ======================= lock =======================
  /** Lock / unlock the current selection in place. */
  setSelectedLocked(on: boolean): void {
    const s = this.selectedOrProduct()
    s.setLocked(on)
    this.attachGizmo(s)
    this.audio.play("click")
    sfxLog("App", (on ? "locked " : "unlocked ") + s.label)
    this.state.emit("transform")
    if (this.state.tab === "product") this.refreshPanel()
  }

  /** Lock / unlock any selectable by label (e.g. "FX_text_title", "SpecsFX_Product"). */
  setLocked(label: string, on: boolean): boolean {
    const s = this.allSelectables.filter((x) => x.label === label)[0]
    if (!s) return false
    s.setLocked(on)
    return true
  }

  isLocked(label: string): boolean {
    const s = this.allSelectables.filter((x) => x.label === label)[0]
    return !!s && s.locked
  }

  /** Content of a 3D text block (e.g. "text_title"). */
  effectText(name: string): string {
    return this.effects.textOf(name)
  }

  private selectedOrProduct(): SpecsFXSelectable {
    return this.selected ?? this.studio.selectables[3]
  }

  setSelectedScale(f: number): void {
    if (this.editor) this.editor.notePose(this.selectedOrProduct(), "scale")
    this.selectedOrProduct().setScaleFactor(f)
    if (this.selectedOrProduct().label === "SpecsFX_Product") this.state.productScalePct = Math.round(f * 100)
    this.state.emit("transform")
  }

  setSelectedYaw(deg: number): void {
    if (this.editor) this.editor.notePose(this.selectedOrProduct(), "rotate")
    this.selectedOrProduct().setYawDeg(deg)
    if (this.selectedOrProduct().label === "SpecsFX_Product") this.state.productRotateDeg = Math.round(deg)
    this.state.emit("transform")
  }

  // ======================= product / set / lights / camera =======================
  setProduct(id: ProductId): void {
    this.state.product = id
    this.studio.setProduct(id)
    if (this.realWorldOn) this.applyLifeSize()
    this.state.emit("product")
    if (this.state.onboardingStep >= 4) this.refreshPanel()
  }

  setBackdrop(id: BackdropId): void {
    if (this.editor && id !== this.state.backdrop) this.editor.noteSet("backdrop " + id)
    this.audio.play("click")
    this.state.backdrop = id
    this.studio.setBackdrop(id)
    this.state.emit("backdrop")
    this.refreshPanel()
  }

  setMask(on: boolean): void {
    this.state.maskToWall = on
    this.studio.setMask(on)
    this.toast(on ? "Mask to real wall on (stand-in mask region)" : "Mask off")
    this.state.emit("toggles")
  }

  setLight(which: "key" | "fill" | "rim", v: number, refreshPanel: boolean = true): void {
    if (this.editor) this.editor.noteSet(which + " light", "light:" + which)
    this.state[which] = Math.round(Math.max(0, Math.min(100, v)))
    this.lights.setValues(this.state.key, this.state.fill, this.state.rim, this.state.rimColor)
    this.state.emit("lights")
    if (refreshPanel && this.state.tab === "lights") this.refreshPanel()
  }

  setRimColor(i: number): void {
    if (this.editor) this.editor.noteSet("rim colour")
    this.audio.play("click")
    this.state.rimColor = i
    this.lights.setValues(this.state.key, this.state.fill, this.state.rim, this.state.rimColor)
    this.state.emit("lights")
    this.refreshPanel()
  }

  setRatio(r: CameraRatio): void {
    this.audio.play("click")
    this.state.cameraRatio = r
    this.studio.setFrame(r, this.state.lensMm, this.state.showFrame)
    this.labels.setText("Camera", "Camera 1 · " + r)
    this.pills.setRatio(r)
    this.refreshCamera()
    this.state.emit("camera")
  }

  setLens(mm: number): void {
    this.state.lensMm = mm
    this.studio.setFrame(this.state.cameraRatio, mm, this.state.showFrame)
    this.state.emit("camera")
  }

  setShowFrame(on: boolean): void {
    this.state.showFrame = on
    this.studio.setFrame(this.state.cameraRatio, this.state.lensMm, on)
    this.labels.setVisible("Camera", on)
    this.state.emit("camera")
  }

  // ======================= presets / timeline =======================
  /** Add a preset as a clip at `start` (defaults to the playhead). Returns the clip or null. */
  addPreset(pid: string, start?: number): Clip | null {
    const p = PRESET_BY_ID[pid]
    if (!p) return null
    const s = start ?? this.state.time
    if (this.editor) this.editor.noteSet("add " + p.name)
    const c = this.state.addClip(pid, Math.min(s, TIMELINE_LEN - Math.min(p.len, TIMELINE_LEN)))
    if (!c) {
      this.toast("Up to three camera moves can run at once")
      return null
    }
    this.audio.play("click")
    this.timeline.flashTrack(p.track)
    if (this.coach) this.coach.notify("clip")
    this.toast(p.name + " added at " + c.start.toFixed(1) + "s on " + p.track)
    return c
  }

  private dropPreset(d: PresetDrop): void {
    const p = PRESET_BY_ID[d.pid]
    if (!p) return
    const hit = this.timeline.hitTest(d.origin, d.dir)
    if (hit) {
      if (hit.track !== p.track) this.toast(p.name + " lives on the " + p.track + " track")
      this.addPreset(d.pid, Math.max(0, hit.time - p.len / 2))
      return
    }
    if (this.studio.hitProduct(d.origin, d.dir)) {
      const c = this.addPreset(d.pid)
      if (c) this.toast(p.name + " applied to the product at " + c.start.toFixed(1) + "s")
      return
    }
    this.toast("Drop a preset on a timeline track or on the product")
  }

  applyTemplate(id: string): void {
    if (this.editor) this.editor.noteSet("template " + id)
    if (!this.state.applyTemplate(id)) return
    this.audio.play("click")
    this.applyTemplateExtras(id)
    this.syncAll()
    const t = TEMPLATES.filter((x) => x.id === id)[0]
    this.toast((t ? t.name : id) + " applied")
  }

  /** Template extras: its product (e.g. the Specs Fizz can) and its title text. */
  private applyTemplateExtras(id: string): void {
    const t = TEMPLATES.filter((x) => x.id === id)[0]
    if (!t) return
    if (t.product && t.product !== this.state.product) this.setProduct(t.product)
    if (t.title) this.setEffectText("text_title", t.title, false)
    if (t.tints) for (const pid of Object.keys(t.tints)) this.setEffectTint(pid, t.tints[pid])
  }

  /** the Lime Burst rig (premium soda ad template) */
  limeBurst: SpecsFXLimeBurst | null = null
  bloom: SpecsFXBloom | null = null
  ritual: SpecsFXRitual | null = null
  look: SpecsFXLook | null = null
  adAudio: SpecsFXAdAudio | null = null
  /** the user's own track (uploaded on the web, synced as a "music" clip) */
  userMusic: SpecsFXUserMusic | null = null
  private orbsSaved: boolean[] | null = null

  play(): void {
    if (this.state.time >= TIMELINE_LEN - 0.01) this.state.time = 0
    this.state.playing = true
    this.timeline.setPlaying(true)
    this.state.emit("playing")
    if (this.coach) this.coach.notify("play")
  }

  pause(): void {
    this.state.playing = false
    this.timeline.setPlaying(false)
    this.audio.setBeat(false)
    this.state.emit("playing")
  }

  seek(t: number): void {
    this.state.setTime(t)
    this.effects.clearParticles()
    if (this.state.productPlaced) this.applyKeyframes(this.state.time)
  }

  moveClip(id: number, start: number): void {
    if (this.editor) this.editor.noteSet("move clip", "clipmove:" + id)
    this.state.moveClip(id, start)
  }
  resizeClip(id: number, len: number): void {
    if (this.editor) this.editor.noteSet("resize clip", "clipsize:" + id)
    this.state.resizeClip(id, len)
  }
  removeClip(id: number): void {
    const c = this.state.clips.filter((x) => x.id === id)[0]
    if (this.editor && c) this.editor.noteSet("remove " + c.name)
    this.state.removeClip(id)
  }

  // ======================= record / shots =======================
  /** "Record take": 3 · 2 · 1, then the take plays clean from 0 with a red frame and progress. */
  record(): void {
    if (this.state.recording || this.countingDown) return
    if (!this.state.productPlaced) {
      this.toast("Place your product first")
      return
    }
    this.countingDown = true
    if (this.coach) this.coach.notify("record")
    this.setCleanTake(true) // clean take starts with the countdown so the shot is framed clean
    this.pause()
    this.guide.hide()
    if (this.recordUI && this.mainCamera) this.recordUI.placeInFront(this.mainCamera.getTransform())
    this.refreshRealBar()
    sfxLog("App", "record take: countdown 3-2-1")
    for (let i = 0; i < 3; i++) {
      const ev = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent
      ev.bind(() => {
        if (this.recordUI) this.recordUI.showCount(3 - i)
        this.audio.play("click")
      })
      ev.reset(i * 1.0 + 0.01)
    }
    const go = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent
    go.bind(() => this.startTake())
    go.reset(3.0)
  }

  private startTake(): void {
    this.countingDown = false
    this.takeStill = null
    this.takeStillTried = false
    if (this.recordUI) this.recordUI.showRecording(true, this.isCleanTake)
    this.state.recording = true
    this.state.time = 0
    this.effects.clearParticles()
    this.studio.setTally(true)
    this.audio.play("record")
    this.play()
    if (!this.isCleanTake) {
      this.guide.say("Spec", "Recording with the UI in the take. I'll save it when the timeline ends.", [])
      this.toast("Recording · UI kept (Clean is off)")
    }
    this.refreshRealBar()
    sfxLog("App", "recording started")
  }

  private finishRecording(): void {
    this.state.recording = false
    this.setCleanTake(false)
    this.refreshRealBar()
    this.studio.setTally(false)
    const n = this.state.shots.length + 1
    this.state.shots.push({name: "Take " + n, len: TIMELINE_LEN, ratio: this.state.cameraRatio, example: false, libraryUrl: ""})
    this.audio.play("saved")
    this.showTakeCard()
    this.mirrorTake(this.state.shots.length - 1, "recorded")
    this.state.emit("shots")
    this.refreshPanel()
    this.refreshCamera()
    sfxLog("App", "recording saved as shot " + n)
  }

  private showTakeCard(): void {
    const shot = this.state.shots[this.state.shots.length - 1]
    if (!this.recordUI || !shot) return
    const prod = PRODUCTS.filter((p) => p.id === this.state.product)[0]
    this.recordUI.showCard(shot.name + " saved", shot.len + " s · " + shot.ratio + " · " + (prod ? prod.name : this.state.product) + " · in Shots", this.takeStill)
  }

  /** Grab a still of the shot mid-take for the end card (main camera render target copy; may be unavailable). */
  private captureTakeStill(): void {
    this.takeStillTried = true
    try {
      const cam = this.mainCamera ? (this.mainCamera.getComponent("Component.Camera") as Camera) : null
      const rt = cam ? cam.renderTarget : null
      if (rt) this.takeStill = ProceduralTextureProvider.createFromTexture(rt)
      sfxLog("App", this.takeStill ? "take still captured" : "no render target for a take still")
    } catch (e) {
      this.takeStill = null
      sfxLog("App", "take still unavailable: " + e)
    }
  }

  /** Play the last take again, clean, without saving a new shot. */
  replayTake(): void {
    if (this.state.recording || this.countingDown) return
    if (this.recordUI) this.recordUI.hideAll()
    this.replaying = true
    this.state.time = 0
    this.effects.clearParticles()
    this.setCleanTake(true)
    this.play()
    sfxLog("App", "replaying take")
  }

  get isReplaying(): boolean {
    return this.replaying
  }

  /** Mirror a take to the web (Shots + library) as shots/<code>-<take>-<status>.json in the bucket. */
  private takeIds: {[i: number]: string} = {}
  private mirrorTake(idx: number, status: "recorded" | "sent"): void {
    const shot = this.state.shots[idx]
    if (!shot || !this.sync.enabled) return
    const takeId = (this.takeIds[idx] = this.takeIds[idx] || this.sync.code + "-" + Date.now().toString(36))
    this.net.uploadShot(this.takeManifest(idx, takeId, status), this.state.product, takeId + "-" + status).then((r) => {
      sfxLog("Sync", "take " + shot.name + " mirrored to the web (" + status + ") shots/" + takeId + "-" + status + ".json" + (r.ok ? "" : " — " + r.reason))
    })
  }

  private takeManifest(idx: number, takeId: string, status: string): string {
    const shot = this.state.shots[idx]
    return JSON.stringify({
      app: "SpecsFX Studio",
      takeId,
      status,
      code: this.sync.code,
      recordedAt: new Date().toISOString(),
      shot: shot ? {name: shot.name, len: shot.len, ratio: shot.ratio} : null,
      productAsset: "GeneratedMeshes/" + (this.state.product === "can" ? "SunsetCan" : this.state.product === "perfume" ? "NoirPerfume" : "SerumBottle") + ".glb",
      scene: JSON.parse(this.state.describe())
    })
  }

  planShot(): void {
    this.state.shots.push({name: "Planned", len: TIMELINE_LEN, ratio: this.state.cameraRatio, example: false, libraryUrl: ""})
    this.state.emit("shots")
    this.refreshPanel()
  }

  // ======================= AI guide =======================
  rateShot(): void {
    if (this.busy["ai"]) return
    this.busy["ai"] = true
    this.audio.play("click")
    this.state.lastLoadingShown = "AI"
    this.showLoading("Rating your shot…", "Hang on… Spec is checking your light, set and framing.")
    this.ai.timeoutMs = this.aiTimeoutSec * 1000
    this.ai.rate(this.state).then((r) => {
      this.busy["ai"] = false
      this.loading.hideLoading()
      this.state.shotScore = r.score
      this.showCards("Spec, shot feedback", "Score " + r.score + ". " + r.message, r.suggestions, r.source, r.fallbackReason)
      this.refreshCamera()
    })
  }

  askSpec(question?: string): void {
    if (this.busy["ai"]) return
    this.busy["ai"] = true
    const ask = (q: string) => {
      this.state.lastLoadingShown = "AI"
      this.showLoading("Thinking…", 'Hang on… "' + q + '"')
      this.ai.ask(q, this.state).then((r) => {
        this.busy["ai"] = false
        this.loading.hideLoading()
        this.showCards("Spec", 'You said: "' + q + '". ' + r.message, r.suggestions, r.source, r.fallbackReason)
      })
    }
    if (question) {
      ask(question)
      return
    }
    this.pills.setListening(true)
    this.state.lastLoadingShown = "Voice"
    this.showLoading("Listening…", "Hang on… ask Spec anything about your shot.")
    this.voice.timeoutMs = this.voiceTimeoutSec * 1000
    this.voice
      .listen()
      .then((q) => {
        this.pills.setListening(false)
        ask(q)
      })
      .catch((reason) => {
        this.pills.setListening(false)
        const q = ASK_FALLBACK_QUESTIONS[this.state.askIndex++ % ASK_FALLBACK_QUESTIONS.length]
        this.state.lastFallbackUsed = "Voice: " + reason
        sfxLog("Voice", "fallback to sample question '" + q + "' (" + reason + ")")
        this.toast("Voice unavailable here — using a sample question")
        ask(q)
      })
  }

  private showCards(who: string, msg: string, cards: Suggestion[], source: string, reason: string): void {
    this.state.lastSuggestions = cards.slice(0, 2)
    if (source === "fallback") {
      this.state.lastFallbackUsed = "AI: " + reason
      this.toast("Offline tips (" + reason + ")")
    }
    this.guide.say(who, msg, this.state.lastSuggestions.map((s) => s.text))
    this.audio.play("chime")
    this.state.emit("ai")
  }

  /** Apply suggestion card `index` from the last AI reply. */
  applySuggestion(index: number): void {
    const s = this.state.lastSuggestions[index]
    if (!s) return
    this.applyAction(s.action)
    this.state.lastSuggestions.splice(index, 1)
    this.state.shotScore = this.state.computeScore()
    this.toast("Applied: " + s.text)
    if (this.state.lastSuggestions.length > 0) {
      this.guide.say("Spec", "Done. Score " + this.state.shotScore + " now. One more idea:", this.state.lastSuggestions.map((x) => x.text))
    } else {
      this.guide.say("Spec", "Done. Score " + this.state.shotScore + ". Press Record when you're ready.", [])
    }
    this.refreshCamera()
    this.state.emit("ai")
  }

  private dismissSuggestion(index: number): void {
    this.state.lastSuggestions.splice(index, 1)
    if (this.state.lastSuggestions.length === 0) this.guide.hide()
    else this.guide.say("Spec", "Okay. Here's the other idea:", this.state.lastSuggestions.map((x) => x.text))
  }

  /** Executes a machine action from a suggestion card. */
  applyAction(action: string): void {
    const parts = action.split(":")
    sfxLog("AI", "apply action " + action)
    switch (parts[0]) {
      case "rim":
        this.setLight("rim", Number(parts[1]))
        this.addPreset("rimup", this.state.time)
        break
      case "clip":
        this.addPreset(parts[1], PRESET_BY_ID[parts[1]]?.track === "Camera" ? 0 : this.state.time)
        break
      case "backdrop":
        this.setBackdrop(parts[1] as BackdropId)
        break
      case "ratio":
        this.setRatio((parts[1] + ":" + parts[2]) as CameraRatio)
        break
      case "light":
        this.setLight(parts[1] as "key" | "fill" | "rim", Number(parts[2]))
        break
      case "stretch": {
        const c = this.state.clips.filter((x) => x.pid === parts[1])[0]
        if (c) {
          c.start = 0
          c.len = TIMELINE_LEN
          this.state.emit("clips")
        } else {
          this.state.addClip(parts[1], 0, TIMELINE_LEN)
        }
        break
      }
      case "template":
        this.applyTemplate(parts[1])
        break
    }
    this.refreshPanel()
  }

  // ======================= 3D generation (Hunyuan → Snap3D / Tripo → bundled) + upload =======================
  private gen3d: SpecsFXGen3D | null = null
  /** last generation result, for tests: provider + reasons */
  lastGen3D: {provider: string; reasons: string[]; url: string} | null = null

  /** Load a generated GLB by URL into the product slot (e.g. a finished gen3d job). Resolves true when shown. */
  loadProductFromUrl(url: string): Promise<boolean> {
    if (!this.gen3d) this.gen3d = new SpecsFXGen3D(this.net)
    return this.gen3d
      .loadGlb(url)
      .then((asset) => {
        const ok = this.studio.attachPhotoModel(asset, this.gltfMaterial)
        if (ok) {
          this.state.product = "photo"
          this.state.photoModelReady = true
          this.state.emit("product")
        }
        sfxLog("Gen3D", (ok ? "loaded " : "could not show ") + url)
        return ok
      })
      .catch((e) => {
        sfxLog("Gen3D", "GLB load failed: " + e)
        return false
      })
  }

  // ======================= Capture a real object (camera still → upload → 3D) =======================
  private capturer: SpecsFXCapture | null = null
  /** last capture, for tests and the hand-off: url of the uploaded still */
  lastCapture: CaptureResult | null = null
  /** when true the uploaded still goes straight to the free image-to-3D chain; off = the GLB comes back later (Tripo3D) */
  /** off: the user makes the 3D model themselves (Tripo3D) and loads the GLB */
  captureAutoGenerate = false

  /** Capture with Snap's Crop template scanner (Assets/Crop: Scanner.prefab, PictureBehavior, CropRegion,
   *  CameraService — its AI/caption parts left out). Specs: bring both pinches together, pull the frame open
   *  around the object, release; the Screen Crop Texture clip is uploaded. Preview (no hands): the scanner opens
   *  60 cm ahead at captureBoxW x captureBoxH cm and takes the clip itself. With captureAutoGenerate it goes on
   *  to image-to-3D; otherwise the user makes the model (Tripo3D) and loads the GLB (loadCapturedLocal / URL). */
  captureBoxW = 13.3
  captureBoxH = 10
  private scannerPrefab: ObjectPrefab = requireAsset("../../Crop/Prefabs/CropScanner.prefab") as ObjectPrefab
  private screenCropTexture: Texture = requireAsset("../../Crop/Rendering/Screen Crop Texture.screenCropTexture") as Texture
  private deviceCamTexture: Texture = requireAsset("../../Render/Device Camera Texture.deviceCameraTexture") as Texture
  private cropService: CameraService | null = null
  private scanner: SceneObject | null = null

  /** the Crop template's CameraService, made once in code (editor camera = mainCamera; Specs: tracking-camera twins) */
  private ensureCropService(): void {
    if (this.cropService) return
    const holder = global.scene.createSceneObject("SpecsFX_CropCameraService")
    holder.setParent(this.mainCamera)
    const twin = (name: string) => {
      const o = global.scene.createSceneObject(name)
      o.setParent(this.mainCamera)
      const c = o.createComponent("Component.Camera") as Camera
      c.enabled = false // only used for worldSpaceToScreenSpace
      return c
    }
    const svc = holder.createComponent(CameraService.getTypeName()) as CameraService
    svc.editorCamera = this.mainCamera.getComponent("Component.Camera") as Camera
    if (!global.deviceInfoSystem.isEditor()) {
      svc.specsLeftCamera = twin("SpecsFX_CropLeftCam")
      svc.specsRightCamera = twin("SpecsFX_CropRightCam")
    }
    svc.screenCropTexture = this.screenCropTexture
    svc.deviceCamTexture = this.deviceCamTexture
    this.cropService = svc
  }

  /** Specs: resolves when both pinches come down with the thumbs close (the template's PictureController) */
  private waitForDualPinch(timeoutS: number): Promise<boolean> {
    const l = SIK.HandInputData.getHand("left"), r = SIK.HandInputData.getHand("right")
    return new Promise((resolve) => {
      let t = 0
      const ev = this.createEvent("UpdateEvent")
      ev.bind(() => {
        t += getDeltaTime()
        const go = l.isPinching() && r.isPinching() && l.thumbTip && r.thumbTip && l.thumbTip.position.distance(r.thumbTip.position) < 10
        if (go || t > timeoutS) {
          this.removeEvent(ev)
          resolve(!!go)
        }
      })
    })
  }

  captureObject(): Promise<CaptureResult> {
    if (this.busy["capture"]) return Promise.resolve(this.lastCapture as CaptureResult)
    this.busy["capture"] = true
    if (!this.capturer) this.capturer = new SpecsFXCapture()
    const cap = this.capturer
    this.audio.play("click")
    // see the real room while framing: set and current product step aside, restored after the capture
    const wasReal = this.studio.isRealWorld
    const wasProduct = this.studio.product.enabled
    this.studio.setRealWorld(true)
    this.studio.product.enabled = false
    const prefClean = this.editor ? this.editor.cleanTake : true
    if (this.editor) this.editor.cleanTake = true
    this.setCleanTake(true)
    if (this.editor) this.editor.cleanTake = prefClean
    const restore = () => {
      if (this.scanner) this.scanner.destroy()
      this.scanner = null
      PictureBehavior.onCaptured = null
      PictureBehavior.onCancelled = null
      this.setCleanTake(false)
      this.studio.product.enabled = wasProduct
      this.studio.setRealWorld(wasReal)
    }
    const done = (r: CaptureResult, wait: number): CaptureResult => {
      this.lastCapture = r
      this.busy["capture"] = false
      setTimeout(restore, wait)
      return r
    }
    this.ensureCropService()
    PictureBehavior.cameraObj = this.mainCamera
    PictureBehavior.editorSize = new vec2(this.captureBoxW, this.captureBoxH)
    const onSpecs = !global.deviceInfoSystem.isEditor()
    if (onSpecs) this.toast("Pinch both hands together, pull a frame around it, let go")
    const clip = new Promise<Texture | null>((resolve) => {
      PictureBehavior.onCaptured = (t) => resolve(t)
      PictureBehavior.onCancelled = () => resolve(null)
    })
    const ready: Promise<boolean> = onSpecs ? this.waitForDualPinch(30) : new Promise((r) => setTimeout(() => r(true), 300))
    return ready.then((go) => {
      if (!go) return done({ok: false, url: "", still: null, reason: "no frame drawn"}, 0)
      this.scanner = this.scannerPrefab.instantiate(this.getSceneObject())
      return clip.then((t) => {
        if (!t) {
          this.toast("Frame too small — pull it wider")
          return done({ok: false, url: "", still: null, reason: "frame too small"}, 0)
        }
        this.audio.play("chime")
        return cap.captureStill(t).then((r) => {
          const pb = this.scanner ? (this.scanner.getComponent(PictureBehavior.getTypeName()) as PictureBehavior) : null
          if (pb) pb.setLoading(false)
          if (!r.ok) {
            this.state.lastFallbackUsed = "Capture: " + r.reason
            if (hasSupabase()) {
              this.toast("Capture failed — " + r.reason)
              return done(r, 1800)
            }
            // judges' clone (no keys): the same generate → ready → import flow, with the bundled sample capture
          }
          if (r.ok && this.captureAutoGenerate) {
            setTimeout(() => this.generateProduct("image", "", r.url), 1900)
            return done(r, 3200)
          }
          // no snap back to the studio here (that was the flash after Capture): the room stays, the scanner
          // holds the still for a beat, then the generation card takes over and the model drops into the room
          this.lastCapture = r
          this.busy["capture"] = false
          setTimeout(() => this.runModelFlow(r.still || t), this.flowHoldSeconds * 1000)
          return r
        })
      })
    })
  }

  // ======================= after Capture: Generating 3D model… → Model ready → Import → room view =======================
  /** seconds the scanner keeps the still before the generation card; seconds the (stand-in) generation takes */
  flowHoldSeconds = 1.3
  flowGenerateSeconds = 5
  /** "generating" | "ready" | "imported" — for tests */
  flowStage = ""
  private captureStill: Texture | null = null
  /** models the API made this session (Gen3D / Tripo URLs), listed under "Generated models" */
  private generatedModels: {name: string; sub: string; url: string}[] = []

  private runModelFlow(still: Texture | null): void {
    if (this.scanner) this.scanner.destroy()
    this.scanner = null
    PictureBehavior.onCaptured = null
    PictureBehavior.onCancelled = null
    this.captureStill = still
    this.flowStage = "generating"
    this.showLoading("Generating 3D model…", "Reading your photo…", 0)
    if (still) this.loading.showViewfinder(still, 0)
    const lines = ["Reading your photo…", "Building the mesh…", "Painting the texture…", "Almost there…"]
    let t = 0
    const ev = this.createEvent("UpdateEvent")
    ev.bind(() => {
      t += getDeltaTime()
      const k = Math.min(1, t / this.flowGenerateSeconds)
      const e = 1 - (1 - k) * (1 - k)
      this.loading.setProgress(Math.max(0.03, e), lines[Math.min(3, Math.floor(e * 4))])
      if (k >= 1) {
        this.removeEvent(ev)
        this.showModelReady()
      }
    })
    sfxLog("Capture", "generation card (Tripo3D image-to-3D stand-in, " + this.flowGenerateSeconds + " s)")
  }

  private showModelReady(): void {
    this.loading.hideLoading()
    this.audio.play("chime")
    this.flowStage = "ready"
    this.loading.showReady("Model ready", "Red lounge chair · Tripo3D · 12k tris", this.captureStill, () => this.importCapturedChair(), this.libraryItems())
    sfxLog("Capture", "model ready card shown (" + this.libraryItems().length + " in the library)")
  }

  /** The "Generated models" library: the bundled chair capture, then any model the API made this session. */
  libraryItems(): LibraryItem[] {
    const items: LibraryItem[] = [{name: "Red lounge chair", sub: "Tripo3D · from your capture", thumb: this.captureStill, load: () => this.importCapturedChair()}]
    for (const m of this.generatedModels) items.push({name: m.name, sub: m.sub, thumb: null, load: () => this.loadCapturedFromUrl(m.url)})
    return items.slice(0, 4)
  }

  /** Import: the chair drops into the room with a soft bounce, then the chair ad template is set up. */
  importCapturedChair(): boolean {
    this.loading.hideReady()
    const asset = requireAsset("../../Captured/Captured_Chair.glb") as ObjectPrefab
    const ok = this.studio.attachPhotoModel(asset, this.gltfMaterial)
    if (!ok) {
      this.toast("Couldn't import the model")
      return false
    }
    // Tripo's own baked texture stays (no satin pass: its material keeps the texture under a different param name)
    // furniture reads a little larger than a bottle on the set
    const o = this.studio.productPhoto.getChild(0)
    if (o) o.getTransform().setLocalScale(o.getTransform().getLocalScale().uniformScale(this.chairScale))
    this.state.product = "photo"
    this.state.photoModelReady = true
    this.state.emit("product")
    this.studio.product.enabled = false
    this.audio.play("whoosh")
    this.studio.placeProduct(() => {
      this.audio.play("drop")
      this.state.productPlaced = true
      this.applyTemplate("chair")
      this.flowStage = "imported"
      this.setCleanTake(false)
      this.toast("Chair imported · try it in a room: Set → Lounge photo")
      sfxLog("Capture", "chair imported (drop) and chair template applied")
    })
    return true
  }
  chairScale = 1.35

  /** Room view: the chair in a photo room (the bundled Lounge photo, or the user's own room photo by URL). */
  showRoomView(photoUrl: string = ""): Promise<boolean> {
    const go = (): boolean => {
      this.studio.setRealWorld(false)
      this.realWorldOn = false
      this.setBackdrop("lounge")
      this.toast("Room view · " + (photoUrl ? "your room photo" : "Lounge photo"))
      return true
    }
    if (!photoUrl) return Promise.resolve(go())
    return new Promise((resolve) => {
      roomMedia.loadResourceAsImageTexture(
        roomInternet.makeResourceFromUrl(photoUrl),
        (tex) => {
          this.studio.setRoomPhoto(tex)
          resolve(go())
        },
        (err) => {
          sfxLog("Capture", "room photo load failed: " + err)
          this.toast("That room photo didn't load — showing the Lounge photo")
          resolve(go())
        }
      )
    })
  }

  /** The user's own model of the capture (e.g. from Tripo3D): import it (tools/prepare_captured_glb.py →
   *  Assets/Captured/Captured_Object.glb) and set it on the App's "Captured model" input. */
  loadCapturedLocal(): boolean {
    const asset = this.capturedGlb ?? null
    if (!asset) {
      sfxLog("Capture", "no captured model on the App input yet")
      this.toast("No captured model yet — add Captured_Object.glb")
      return false
    }
    return this.showCapturedModel(asset, false)
  }


  private capturedMat: Material | null = null
  /** Untextured capture meshes (e.g. Hunyuan's white mesh) get a dark satin finish so they read on any set,
   *  and flat objects (height < 40% of width) tilt ~20° toward the viewer so their top face shows. */
  private styleCapturedModel(untextured: boolean = false): void {
    const root = this.studio.productPhoto
    if (!this.capturedMat) {
      this.capturedMat = this.gltfMaterial.clone()
      const pass = this.capturedMat.mainPass as any
      try {
        // glTF PBR material: the *Factor params (plain PBR names as a fallback)
        if (pass.baseColorFactor !== undefined) {
          pass.baseColorFactor = new vec4(0.07, 0.07, 0.08, 1)
          pass.metallicFactor = 0.55
          pass.roughnessFactor = 0.32
        } else {
          pass.baseColor = new vec4(0.07, 0.07, 0.08, 1)
          pass.metallic = 0.55
          pass.roughness = 0.32
        }
      } catch (e) {
        sfxLog("Capture", "satin params not on this material: " + e)
      }
    }
    const paint = (n: SceneObject) => {
      for (const v of n.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]) {
        const tex = (v.mainMaterial && (v.mainMaterial.mainPass as any).baseTex) || null
        if (untextured || v.mainMaterial === this.gltfMaterial || !tex) v.mainMaterial = this.capturedMat!
      }
      for (let i = 0; i < n.getChildrenCount(); i++) paint(n.getChild(i))
    }
    paint(root)
    sfxLog("Capture", "satin finish " + (untextured ? "forced" : "on untextured parts") + " (" + this.capturedMat!.name + ")")
    const h = this.studio.productHeightAtUnit(), e = this.studio.productExtentAtUnit()
    if (root.getChildrenCount() > 0 && e > 0 && h / e < 0.4) {
      const t = root.getChild(0).getTransform()
      t.setLocalRotation(t.getLocalRotation().multiply(quat.fromEulerAngles(0.35, 0, 0)))
    }
  }

  /** A GLB made from a capture, by URL (gen3d result, or the user's Tripo3D export uploaded to the bucket). */
  loadCapturedFromUrl(url: string): Promise<boolean> {
    if (!this.gen3d) this.gen3d = new SpecsFXGen3D(this.net)
    return this.gen3d
      .loadGlb(url)
      .then((asset) => this.showCapturedModel(asset, url.indexOf("/gen-") >= 0))
      .catch((e) => {
        sfxLog("Capture", "captured GLB load failed: " + e)
        return false
      })
  }

  /** The captured object comes back as a GLB (asset or URL): put it under ProductMotion and play the "captured" ad. */
  showCapturedModel(asset: GltfAsset | ObjectPrefab, untextured: boolean = false, template: string = "captured"): boolean {
    const ok = this.studio.attachPhotoModel(asset, this.gltfMaterial)
    if (ok) {
      this.styleCapturedModel(untextured)
      this.state.product = "photo"
      this.state.photoModelReady = true
      this.state.emit("product")
      this.applyTemplate(template)
    }
    sfxLog("Capture", ok ? "captured model shown, template " + template : "captured model could not be instantiated")
    return ok
  }

  /** Image-to-3D from the uploaded sample product photo. */
  fromPhoto(): void {
    this.generateProduct("image", "")
  }

  /** "Describe a product": a prompt, or "@voice" / "@keyboard" to capture one first. */
  describeProduct(p: string): void {
    if (p === "@voice") {
      this.showLoading("Describe your product…", "Hang on… listening. Say something like “a neon energy drink can”.")
      this.voice
        .listen()
        .then((t) => this.generateProduct("text", t))
        .catch((e) => {
          this.loading.hideLoading()
          sfxLog("Gen3D", "no voice prompt (" + e + ") — try Type it or an idea chip")
          this.toast("Couldn't hear a description — tap Type it or an idea")
        })
      return
    }
    if (p === "@keyboard") {
      try {
        require("LensStudio:TextInputModule")
        const options = new TextInputSystem.KeyboardOptions()
        options.enablePreview = true
        options.keyboardType = TextInputSystem.KeyboardType.Text
        options.returnKeyType = TextInputSystem.ReturnKeyType.Done
        let typed = ""
        options.onTextChanged = (text: string) => (typed = text)
        options.onReturnKeyPressed = () => {
          global.textInputSystem.dismissKeyboard()
          if (typed.trim()) this.generateProduct("text", typed.trim())
        }
        global.textInputSystem.requestKeyboard(options)
      } catch (e) {
        sfxLog("Gen3D", "system keyboard unavailable here (" + e + ") — use an idea chip or voice")
        this.toast("Keyboard opens on Specs — tap an idea here")
      }
      return
    }
    if (p.trim()) this.generateProduct("text", p.trim())
  }

  private generateProduct(mode: Gen3DMode, prompt: string, imageUrl: string = ""): void {
    if (this.busy["gen3d"]) return
    if (!hasSupabase() && !hasTripoKey() && !hasGeminiKey()) {
      // no keys (fresh clone): skip the network and show the bundled sample model
      this.state.lastFallbackUsed = "Gen3D: no API keys — bundled sample"
      this.toast("3D generation needs API keys — showing the bundled sample model")
      this.runModelFlow(null)
      return
    }
    this.busy["gen3d"] = true
    if (!this.gen3d) this.gen3d = new SpecsFXGen3D(this.net)
    this.state.lastLoadingShown = "Tripo3D"
    this.showLoading(mode === "text" ? "Making “" + prompt + "” in 3D…" : "Turning your photo into 3D…", "Hang on… this takes about a minute. The current model stays in place.", 0.02)
    this.gen3d.generate(mode, prompt, (p, line) => this.loading.setProgress(p, line), imageUrl).then((r) => {
      this.busy["gen3d"] = false
      this.loading.hideLoading()
      this.lastGen3D = {provider: r.provider, reasons: r.reasons, url: r.url}
      if (r.ok && r.url) this.generatedModels.unshift({name: mode === "text" ? prompt : "Model from your photo", sub: (r.provider === "hunyuan" ? "Hunyuan 3D" : r.provider === "snap3d" ? "Snap3D" : "Tripo3D") + " · generated", url: r.url})
      if (r.ok && r.asset && this.studio.attachPhotoModel(r.asset, this.gltfMaterial)) {
        this.state.product = "photo"
        this.state.photoModelReady = true
        const who = r.provider === "hunyuan" ? "Hunyuan 3D" : r.provider === "snap3d" ? "Snap3D" : "Tripo3D"
        this.toast("Your 3D product is ready (" + who + ")")
        this.state.emit("product")
        if (imageUrl) {
          this.styleCapturedModel(r.provider === "hunyuan")
          this.applyTemplate("captured")
        }
      } else {
        const why = r.reasons.join("; ") || "instantiate failed"
        // keep the old "Tripo3D:" prefix for the photo path so the fallback card / tests read the same
        this.state.lastFallbackUsed = (mode === "image" ? "Tripo3D: " : "Gen3D: ") + why
        this.toast("3D generation unavailable — keeping the bundled " + (this.state.product === "photo" ? "serum" : this.state.product))
        if (this.state.product === "photo") this.setProduct("serum")
      }
      if (this.state.onboardingStep >= 4) this.refreshPanel()
    })
  }

  sendToLibrary(shotIndex: number): void {
    if (this.busy["upload"]) return
    this.busy["upload"] = true
    const idx = Math.max(0, Math.min(this.state.shots.length - 1, shotIndex))
    const shot = this.state.shots[idx]
    this.state.lastLoadingShown = "Upload"
    this.showLoading("Sending to your library…", "Hang on… uploading the product asset and the shot.")
    const takeId = (this.takeIds[idx] = this.takeIds[idx] || this.sync.code + "-" + Date.now().toString(36))
    const manifest = this.takeManifest(idx, takeId, "sent")
    this.net.uploadShot(manifest, this.state.product, takeId + "-sent").then((r) => {
      this.busy["upload"] = false
      this.loading.hideLoading()
      this.state.lastLibraryUrl = r.url
      if (shot) shot.libraryUrl = r.url
      if (r.standIn) {
        this.state.lastFallbackUsed = "Upload: " + r.reason
        this.toast("Upload unavailable (" + r.reason + ") — stand-in link shown")
      } else {
        this.toast("Uploaded to your library")
      }
      this.guide.say("Spec", "Download link" + (r.standIn ? " (stand-in)" : "") + ": " + r.url, [])
      this.audio.play("chime")
      this.state.emit("shots")
      this.refreshPanel()
    })
  }

  /** Every slow step shows the glass loading card (the guide bubble steps aside meanwhile). */
  private showLoading(title: string, line: string, progress: number = -1): void {
    this.guide.hide()
    this.loading.showLoading(title, line, progress)
  }

  private toast(msg: string): void {
    this.loading.toast(msg)
  }

  // ======================= frame loop =======================
  private update(): void {
    const dt = Math.min(0.05, getDeltaTime())
    this.clock += dt
    if (this.coach) this.coach.update(dt)
    const s = this.state
    if (s.playing) {
      s.time += dt
      if (s.time >= TIMELINE_LEN) {
        s.time = TIMELINE_LEN
        this.pause()
        if (s.recording) this.finishRecording()
        else if (this.replaying) {
          this.replaying = false
          this.setCleanTake(false)
          this.showTakeCard()
        }
      }
    }
    if (s.productPlaced && s.playing) this.applyKeyframes(s.time)
    if (s.recording && this.recordUI) {
      this.recordUI.setProgress(s.time, TIMELINE_LEN)
      if (!this.takeStillTried && s.time >= TIMELINE_LEN * 0.5) this.captureTakeStill()
    }
    if (this.isCleanTake && (this.cleanTick = (this.cleanTick + 1) % 30) === 0) this.setLeafOverlay(false) // overlay may be created mid-take
    if (s.productPlaced) {
      const active = s.activeClips(s.time)
      const live = s.playing || s.time > 0.001
      // ad camera running → the title is a flat end card locked to the camera (colour per look)
      // (the captured-chair ad has no limecam: its director orbit + dolly is the ad camera; so is any director take)
      const adOn = live && (active.some((c) => c.pid === "limecam") || this.state.vibe === "chair" || (s.recording && this.studio.directorActive))
      const lk0 = active.filter((c) => c.pid.indexOf("look_") === 0)[0]
      const camT = this.mainCamera ? this.mainCamera.getTransform() : null
      this.effects.adCam = adOn ? camT : null
      this.effects.adTitleColor = lk0 && lk0.pid === "look_noir" ? "#e9cf96" : lk0 && lk0.pid === "look_frost" ? "#9a0f22" : this.state.vibe === "chair" ? "#4a140d" : this.state.backdrop === "irid" || this.state.backdrop === "studio" ? "#4b2e66" : "#fff6fa" // frost: ruby red on white snow; light sets: deep plum (white vanished on them)
      this.effects.adTitleOffset = this.state.vibe === "chair" ? new vec2(-6, 8) : new vec2(0, 0)
      // Preview director takes may use a longer lens than the device's (~87° tall): keep the end card in frame
      const mc = this.studio.directorActive && camT ? (camT.getSceneObject().getComponent("Component.Camera") as Camera) : null
      this.effects.adTitleFit = mc ? Math.max(0.2, Math.min(1, Math.tan(mc.fov / 2) / 0.95)) : 1
      if (!adOn) this.effects.restoreAdTitle()
      const mods = live ? this.effects.evaluate(active, s.clips, s.time, s.playing, dt) : neutralModifiers()
      if (!live) this.effects.stopLibrary()
      const lk = active.filter((c) => c.pid.indexOf("look_") === 0)[0]
      if (this.limeBurst) {
        if (lk) this.limeBurst.camStyle = lk.pid.substring(5)
        const lb = active.filter((c) => c.pid === "limeburst")[0]
        const lc = active.filter((c) => c.pid === "limecam")[0]
        const extra = this.limeBurst.update(live && lb ? s.time - lb.start : null, live && lc ? s.time - lc.start : null)
        mods.yawDeg += extra.yawDeg
        mods.dropY += extra.dropY
      }
      if (this.bloom) {
        const bc = active.filter((c) => c.pid === "bloom")[0]
        mods.yawDeg += this.bloom.update(live && bc ? s.time - bc.start : null)
      }
      let lookOn = false
      if (this.look) {
        this.look.cleanView = this.isCleanTake
        lookOn = this.look.update(live && lk ? lk.pid.substring(5) : null, lk ? s.time - lk.start : 0, this.limeBurst ? this.limeBurst.camFrame : null)
      }
      if (this.userMusic) this.userMusic.update(s.playing, s.time)
      if (this.adAudio) this.adAudio.update(lookOn && lk ? lk.pid.substring(5) : null, lk ? s.time - lk.start : 0, s.playing)
      if (this.ritual && this.look) {
        const rc = active.filter((c) => c.pid.indexOf("ritual_") === 0)[0]
        const lookDef = this.look.activeLook
        this.ritual.update(live && rc && lookOn ? rc.pid.substring(7) : null, rc ? s.time - rc.start : 0, this.look.frame, (lookDef && lookDef.liquid) || "#ffd24a")
      }
      this.studio.setAdVoid(lookOn || (!!this.limeBurst && this.limeBurst.isActive) || (!!this.bloom && this.bloom.isActive))
      // the studio's light-orb handles are part of the editing set, not the ad: hide them while a look runs
      const orbs = [this.lights.keyOrb, this.lights.fillOrb, this.lights.rimOrb]
      if (lookOn && !this.orbsSaved) {
        this.orbsSaved = orbs.map((o) => o.enabled)
        orbs.forEach((o) => (o.enabled = false))
      } else if (!lookOn && this.orbsSaved) {
        orbs.forEach((o, i) => (o.enabled = this.orbsSaved![i]))
        this.orbsSaved = null
      } else if (lookOn) orbs.forEach((o) => o.enabled && (o.enabled = false))
      this.effects.setEmitterGizmo(!lookOn && !this.isCleanTake) // clean takes (recorded ads) hide it too // the emitter ring + dot are editing gizmos, not part of the ad
      this.studio.applyModifiers(mods)
      this.lights.setRimBoost(live ? this.effects.rimBoost(active, s.time) : 0)
      this.audio.setBeat(s.playing && active.some((c) => c.pid === "beat"))
      const key = active.map((c) => c.id).join(",")
      if (key !== this.lastActiveKey) {
        this.lastActiveKey = key
        this.timeline.setActive(active.map((c) => c.id))
      }
      if (Math.abs(s.time - this.lastTimeShown) > 0.03) {
        this.lastTimeShown = s.time
        this.timeline.setTime(s.time)
      }
      this.pills.setRecording(s.recording, s.time)
    }
    this.updateSync(dt)
    if (this.ghost && !(this.editor && this.editor.ghostDragging)) {
      const b = Math.sin(this.clock * 1.96) * this.ghostBob
      this.ghost.getTransform().setLocalPosition(this.ghostBase.add(new vec3(0, b, 0)))
      this.ghost.getTransform().setLocalRotation(quat.fromEulerAngles(0, -0.5 + Math.sin(this.clock * 0.7) * 0.15, Math.sin(this.clock * 1.96) * 0.035))
    }
  }
}

function num(v: any, fallback: number): number {
  return typeof v === "number" && isFinite(v) ? v : fallback
}
