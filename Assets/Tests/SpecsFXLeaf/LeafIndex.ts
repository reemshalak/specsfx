import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {DC01_OnboardingScenario} from "./DC01_OnboardingScenario"
import {EDIT01_EditorToolsScenario} from "./EDIT01_EditorToolsScenario"
import {UX01_NewUserFlowScenario} from "./UX01_NewUserFlowScenario"
import {UX02_ProductPickerScenario} from "./UX02_ProductPickerScenario"
import {WALK01_NewUserWalkthroughScenario} from "./WALK01_NewUserWalkthroughScenario"
import {DC02_SelectManipulateScenario} from "./DC02_SelectManipulateScenario"
import {DC02_TwoHandScaleScenario} from "./DC02_TwoHandScaleScenario"
import {DC03_LightsScenario} from "./DC03_LightsScenario"
import {DC04_SetCameraScenario} from "./DC04_SetCameraScenario"
import {DC05_TimelineScenario} from "./DC05_TimelineScenario"
import {DC05_PlayAllPresetsScenario} from "./DC05_PlayAllPresetsScenario"
import {DC06_TemplateScenario} from "./DC06_TemplateScenario"
import {DC07_GuideSuggestionsScenario} from "./DC07_GuideSuggestionsScenario"
import {DC08_RecordScenario} from "./DC08_RecordScenario"
import {DC08_RecordIKScenario} from "./DC08_RecordIKScenario"
import {DC09_LoadingFallbackScenario} from "./DC09_LoadingFallbackScenario"
import {DC10_SendLibraryScenario} from "./DC10_SendLibraryScenario"
import {VFX01_LibraryEffectsScenario} from "./VFX01_LibraryEffectsScenario"
import {VFX02_ShowcaseScenario} from "./VFX02_ShowcaseScenario"
import {VFX03_EffectManipulationScenario} from "./VFX03_EffectManipulationScenario"
import {VFX04_TextBlocksScenario} from "./VFX04_TextBlocksScenario"
import {VFX05_TextEditLockScenario} from "./VFX05_TextEditLockScenario"
import {VFX06_TypeModeShowcaseScenario} from "./VFX06_TypeModeShowcaseScenario"
import {WRL01_SurfaceProbeScenario} from "./WRL01_SurfaceProbeScenario"
import {WRL02_RealWorldModeScenario} from "./WRL02_RealWorldModeScenario"
import {WRL03_PhysicsScenario} from "./WRL03_PhysicsScenario"
import {WRL04_RealWorldStartScenario} from "./WRL04_RealWorldStartScenario"
import {ONB01_StepShowcaseScenario} from "./ONB01_StepShowcaseScenario"
import {WRL05_KeyframesScenario} from "./WRL05_KeyframesScenario"
import {HERO01_CanCrashScenario} from "./HERO01_CanCrashScenario"
import {WRL06_GuidedRealWorldScenario} from "./WRL06_GuidedRealWorldScenario"
import {DEMO01_RealWorldShotScenario} from "./DEMO01_RealWorldShotScenario"
import {SYNC01_LiveSyncScenario} from "./SYNC01_LiveSyncScenario"
import {SYNC02_LiveRoundTripScenario} from "./SYNC02_LiveRoundTripScenario"
import {E2E01_FullRunScenario} from "./E2E01_FullRunScenario"
import {SYNC03_OfflineScenario} from "./SYNC03_OfflineScenario"
import {GEN01_Gen3DScenario} from "./GEN01_Gen3DScenario"
import {GEN02_LoadGeneratedScenario} from "./GEN02_LoadGeneratedScenario"
import {HERO02_LimeBurstScenario} from "./HERO02_LimeBurstScenario"
import {TUT01_BuildAdScenario} from "./TUT01_BuildAdScenario"
import {HOV01_HoverStatesScenario} from "./HOV01_HoverStatesScenario"
import {CAP01_CaptureObjectScenario} from "./CAP01_CaptureObjectScenario"
import {CAP02_CapturedAdScenario} from "./CAP02_CapturedAdScenario"
import {CAP03_ChairTutorialScenario} from "./CAP03_ChairTutorialScenario"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "DC01_Onboarding", typename: DC01_OnboardingScenario.getTypeName()},
    {id: "DC02_SelectManipulate", typename: DC02_SelectManipulateScenario.getTypeName()},
    {id: "DC02_TwoHandScale", typename: DC02_TwoHandScaleScenario.getTypeName()},
    {id: "DC03_Lights", typename: DC03_LightsScenario.getTypeName()},
    {id: "DC04_SetCamera", typename: DC04_SetCameraScenario.getTypeName()},
    {id: "DC05_TimelineDragMoveResize", typename: DC05_TimelineScenario.getTypeName()},
    {id: "DC05_PlayAllPresets", typename: DC05_PlayAllPresetsScenario.getTypeName()},
    {id: "DC06_Templates", typename: DC06_TemplateScenario.getTypeName()},
    {id: "DC07_GuideSuggestions", typename: DC07_GuideSuggestionsScenario.getTypeName()},
    {id: "DC08_Record", typename: DC08_RecordScenario.getTypeName()},
    {id: "DC08_RecordIKReach", typename: DC08_RecordIKScenario.getTypeName()},
    {id: "DC09_LoadingFallback", typename: DC09_LoadingFallbackScenario.getTypeName()},
    {id: "DC10_SendLibrary", typename: DC10_SendLibraryScenario.getTypeName()},
    {id: "VFX01_LibraryEffects", typename: VFX01_LibraryEffectsScenario.getTypeName()},
    {id: "VFX02_Showcase", typename: VFX02_ShowcaseScenario.getTypeName(), parameters: {pid: "rain"}},
    {id: "VFX03_EffectManipulation", typename: VFX03_EffectManipulationScenario.getTypeName()},
    {id: "VFX04_TextBlocks", typename: VFX04_TextBlocksScenario.getTypeName()},
    {id: "VFX05_TextEditLock", typename: VFX05_TextEditLockScenario.getTypeName()},
    {id: "VFX06_TypeModeShowcase", typename: VFX06_TypeModeShowcaseScenario.getTypeName()},
    {id: "WRL01_SurfaceProbe", typename: WRL01_SurfaceProbeScenario.getTypeName()},
    {id: "WRL02_RealWorldMode", typename: WRL02_RealWorldModeScenario.getTypeName(), parameters: {keep: "0"}},
    {id: "WRL03_Physics", typename: WRL03_PhysicsScenario.getTypeName(), parameters: {keep: "0"}},
    {id: "WRL04_RealWorldStart", typename: WRL04_RealWorldStartScenario.getTypeName()},
    {id: "ONB01_StepShowcase", typename: ONB01_StepShowcaseScenario.getTypeName(), parameters: {step: "3"}},
    {id: "WRL05_Keyframes", typename: WRL05_KeyframesScenario.getTypeName()},
    {id: "HERO01_CanCrash", typename: HERO01_CanCrashScenario.getTypeName(), parameters: {at: "1.2"}},
    {id: "WRL06_GuidedRealWorld", typename: WRL06_GuidedRealWorldScenario.getTypeName(), parameters: {keep: "1", stop: "none"}},
    {id: "DEMO01_RealWorldShot", typename: DEMO01_RealWorldShotScenario.getTypeName(), parameters: {pace: "1.2"}},
    {id: "SYNC01_LiveSync", typename: SYNC01_LiveSyncScenario.getTypeName()},
    {id: "SYNC02_LiveRoundTrip", typename: SYNC02_LiveRoundTripScenario.getTypeName(), parameters: {wait: "30"}},
    {id: "E2E01_FullRun", typename: E2E01_FullRunScenario.getTypeName()},
    {id: "SYNC03_Offline", typename: SYNC03_OfflineScenario.getTypeName()},
    {id: "GEN01_Gen3D", typename: GEN01_Gen3DScenario.getTypeName()},
    {id: "GEN02_LoadGenerated", typename: GEN02_LoadGeneratedScenario.getTypeName(), parameters: {url: "https://cchapydovpouxbedfdmb.supabase.co/storage/v1/object/public/specsfx-library/products/gen-mwy1wrd4-selftest.glb"}},
    {id: "HERO02_LimeBurst", typename: HERO02_LimeBurstScenario.getTypeName(), parameters: {mode: "still", at: "3.0", template: "limeburst"}},
    {id: "EDIT01_EditorTools", typename: EDIT01_EditorToolsScenario.getTypeName()},
    {id: "UX01_NewUserFlow", typename: UX01_NewUserFlowScenario.getTypeName()},
    {id: "UX02_ProductPicker", typename: UX02_ProductPickerScenario.getTypeName(), parameters: {hold: "0"}},
    {id: "WALK01_NewUserWalkthrough", typename: WALK01_NewUserWalkthroughScenario.getTypeName(), parameters: {fov: "0", aspect: "0", wide: "0", pan: "0", pitch: "0", obFov: "0", obPitch: "0", sFov: "0", sPan: "0", sPitch: "0", dist: "100", orbit: "0.08", yaw: "-12", height: "0.12", takeFov: "26", takeAspect: "0.5625", grab: "", fps: "30", tail: "0.5"}},
    {id: "HOV01_HoverStates", typename: HOV01_HoverStatesScenario.getTypeName(), parameters: {fov: "0", aspect: "0", wide: "0", pan: "0", pitch: "0", obFov: "0", obPitch: "0", grab: "", fps: "2", hold: "2000", until: ""}},
    {id: "TUT01_BuildAd", typename: TUT01_BuildAdScenario.getTypeName(), parameters: {template: "limeburst", record: "1", fov: "0", aspect: "0", wide: "0", pan: "0", pitch: "0", grab: "", fps: "30", tail: "0.5"}},
    {id: "CAP01_CaptureObject", typename: CAP01_CaptureObjectScenario.getTypeName(), parameters: {wait: "3", place: "1", gen: "0", box: "24", boxh: "0", boxy: "0", draw: "0.6", flow: "1", readyhold: "2.5", room: "0", grab: "", fps: "30", tail: "0.5"}},
    {id: "CAP02_CapturedAd", typename: CAP02_CapturedAdScenario.getTypeName(), parameters: {url: "chair", record: "1", dist: "0", orbit: "0.2", yaw: "-28", height: "0.32", seek: "0", roomhold: "0", grab: "", fps: "30", tail: "0.5"}},
    {id: "CAP03_ChairTutorial", typename: CAP03_ChairTutorialScenario.getTypeName(), parameters: {box: "68", boxh: "58", boxy: "-14", fov: "42", aspect: "1.778", wide: "30", pan: "-4", pitch: "11", grab: "", fps: "20", tail: "0.5"}}
  ]
}
