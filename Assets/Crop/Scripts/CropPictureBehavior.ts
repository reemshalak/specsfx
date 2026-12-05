/**
 * Specs Inc. 2026
 * Picture Behavior component for the Crop Spectacles lens.
 */
import { Logger } from "Utilities.lspkg/Scripts/Utils/Logger";
import {SIK} from "SpectaclesInteractionKit.lspkg/SIK"
import {SpecsFXCropRegion as CropRegion} from "./CropCropRegion"
import {addVisual, boxMesh, child, unlitMaterial} from "../../Scripts/SpecsFX/SpecsFXMeshes"

const BOX_MIN_SIZE = 8 //min size in cm for image capture

@component
export class SpecsFXCropPicture extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">PictureBehavior – positions crop area and triggers image capture</span><br/><span style="color: #94A3B8; font-size: 11px;">Tracks hand pinch positions to define the crop rectangle and hands the cropped still to SpecsFX on release.</span>')
  @ui.separator

  @ui.label('<span style="color: #60A5FA;">Scene References</span>')
  @input
  @hint("Corner objects defining the four crop boundary points")
  circleObjs: SceneObject[]

  @input
  @allowUndefined
  @hint("Camera object used for positioning in editor preview mode (SpecsFX: falls back to SpecsFXCropPicture.cameraObj)")
  editorCamObj: SceneObject

  @input
  @hint("Anchor transform that frames and scales the captured image")
  picAnchorObj: SceneObject

  @input
  @hint("Loading indicator shown while awaiting AI response")
  loadingObj: SceneObject

  @input
  @hint("Render mesh visual that displays the captured crop image")
  captureRendMesh: RenderMeshVisual

  @input
  @hint("Camera crop texture that provides the cropped region feed")
  screenCropTexture: Texture

  @ui.separator
  @ui.label('<span style="color: #60A5FA;">Dependencies</span>')
  @input
  @hint("CropRegion component that controls the crop rectangle texture")
  cropRegion: CropRegion



  @ui.separator
  @ui.label('<span style="color: #60A5FA;">Logging</span>')
  @input
  @hint("Enable general logging")
  enableLogging: boolean = false;

  @input
  @hint("Enable lifecycle logging (onAwake, onStart, onUpdate, onDestroy)")
  enableLoggingLifecycle: boolean = false;

  // [SpecsFX] no ChatGPT/caption: the cropped still goes to onCaptured (SpecsFXApp uploads it for image-to-3D)
  static cameraObj: SceneObject | null = null
  static onCaptured: ((still: Texture) => void) | null = null
  static onCancelled: (() => void) | null = null
  /** editor only: box size in cm (the editor has no hands) and the wait before the still is taken */
  static editorSize = new vec2(13.3, 10)
  static editorDelay = 0.6
  /** true: plain unlit clip instead of the template's CaptureVisual frame */
  static plainClip = false
  /** show the captured still inside the box (template look); SpecsFX keeps the box clear and shows the still on its progress card */
  static showStill = false
  /** corner bracket arm length (cm) */
  static bracketLength = 3.2
  /** editor only: move the box up/down (cm) to sit on the object in the Preview feed */
  static editorOffsetY = 0

  private logger: Logger;

  private isEditor = global.deviceInfoSystem.isEditor()

  private camTrans: Transform
  private loadingTrans: Transform

  private circleTrans: Transform[]

  private rightHand = SIK.HandInputData.getHand("right")
  private leftHand = SIK.HandInputData.getHand("left")

  private picAnchorTrans = null

  private leftDown = true
  private rightDown = true
  private rotMat = new mat3()

  private updateEvent = null

  onAwake() {
    this.logger = new Logger("PictureBehavior", this.enableLogging || this.enableLoggingLifecycle, true);
    if (this.enableLoggingLifecycle) this.logger.debug("LIFECYCLE: onAwake()");
    this.loadingObj.enabled = false
    this.loadingTrans = this.loadingObj.getTransform()
    // the template's own CaptureVisual frame: live Screen Crop Texture through PicMask while framing, the still after.
    // plainClip = true falls back to a plain unlit quad (only if the graph shader ever imports broken).
    if (!SpecsFXCropPicture.plainClip) this.captureRendMesh.mainMaterial = this.captureRendMesh.mainMaterial.clone()
    // framing reads as the template's box: clear inside, white corner brackets; the still shows once taken
    this.captureRendMesh.enabled = false

    this.camTrans = (this.editorCamObj || SpecsFXCropPicture.cameraObj).getTransform()

    this.picAnchorTrans = this.picAnchorObj.getTransform()
    this.circleTrans = this.circleObjs.map((obj) => obj.getTransform())
    this.addBrackets()

    this.rightHand.onPinchUp.add(this.rightPinchUp)
    this.rightHand.onPinchDown.add(this.rightPinchDown)
    this.leftHand.onPinchUp.add(this.leftPinchUp)
    this.leftHand.onPinchDown.add(this.leftPinchDown)

    if (this.isEditor) {
      //place this transform in front of camera for testing
      const trans = this.getSceneObject().getTransform()
      trans.setWorldPosition(this.camTrans.getWorldPosition().add(this.camTrans.forward.uniformScale(-60)))
      trans.setWorldRotation(quat.lookAt(this.camTrans.forward, vec3.up()))
      //wait for small delay and capture image
      const delayedEvent = this.createEvent("DelayedCallbackEvent")
      const W = SpecsFXCropPicture.editorSize.x, H = SpecsFXCropPicture.editorSize.y
      const draw = SpecsFXCropPicture.editorDelay - 0.5
      if (draw > 0.3) {
        // no hands in the Preview: pull the frame out from the centre, like two pinches drawing it
        let k = 0
        this.layoutEditor(W * 0.2, H * 0.2)
        const grow = this.createEvent("UpdateEvent")
        grow.bind(() => {
          k = Math.min(1, k + getDeltaTime() / draw)
          const e = 1 - Math.pow(1 - k, 3)
          this.layoutEditor(W * (0.2 + 0.8 * e), H * (0.2 + 0.8 * e))
          if (k >= 1) grow.enabled = false
        })
      } else {
        this.layoutEditor(W, H)
      }
      delayedEvent.bind(() => {
        this.lastClip = ProceduralTextureProvider.createFromTexture(this.screenCropTexture)
        this.showClip(this.lastClip)
        this.cropRegion.enabled = false
        this.deliver()
      })
      delayedEvent.reset(SpecsFXCropPicture.editorDelay)
    } else {
      //send offscreen
      this.getSceneObject().getTransform().setWorldPosition(vec3.up().uniformScale(1000))
      this.updateEvent = this.createEvent("UpdateEvent")
      this.updateEvent.bind(this.update.bind(this))
    }
  }

  private leftPinchDown = () => {
    this.logger.debug("LEFT Pinch down")
    this.leftDown = true
  }

  private leftPinchUp = () => {
    this.logger.debug("LEFT Pinch up")
    this.leftDown = false
    if (!this.rightDown) {
      this.processImage()
    }
  }

  private rightPinchDown = () => {
    this.logger.debug("RIGHT Pinch down")
    this.rightDown = true
  }

  private rightPinchUp = () => {
    this.logger.debug("RIGHT Pinch up")
    this.rightDown = false
    if (!this.leftDown) {
      this.processImage()
    }
  }

  /** loader on while SpecsFX uploads; the clip stays in the frame */
  setLoading(on: boolean) {
    this.loadingObj.enabled = false // SpecsFX shows its own progress; the template's gif shader is unreliable here
  }

  private clipMat: Material | null = null
  private showClip(tex: Texture) {
    if (!SpecsFXCropPicture.showStill) return
    if (!SpecsFXCropPicture.plainClip) {
      this.captureRendMesh.mainPass.captureImage = tex
      this.captureRendMesh.enabled = true
      return
    }
    if (!this.clipMat) {
      this.clipMat = unlitMaterial(new vec4(1, 1, 1, 1), {tex, twoSided: true})
      this.captureRendMesh.mainMaterial = this.clipMat
    }
    this.clipMat.mainPass.baseTex = tex
    this.captureRendMesh.enabled = true
  }

  private lastClip: Texture | null = null

  private deliver() {
    const clip = this.lastClip
    if (SpecsFXCropPicture.onCaptured) SpecsFXCropPicture.onCaptured(clip)
  }

  /** editor: corners and image anchor for a w x h cm box (the prefab's own layout, resized) */
  /** white L brackets on the four corners (TL, TR, BR, BL), arms pointing into the box */
  private addBrackets() {
    const mat = unlitMaterial(new vec4(1, 1, 1, 0.95))
    const L = SpecsFXCropPicture.bracketLength, t = 0.32
    this.circleObjs.forEach((o, i) => {
      const sx = i === 0 || i === 3 ? 1 : -1
      const sy = i < 2 ? -1 : 1
      const b = child(o, "Bracket")
      addVisual(child(b, "ArmX", new vec3((sx * (L - t)) / 2, 0, 0)), boxMesh(L, t, 0.1), mat)
      addVisual(child(b, "ArmY", new vec3(0, (sy * (L - t)) / 2, 0)), boxMesh(t, L, 0.1), mat)
    })
  }

  private layoutEditor(w: number, h: number) {
    const x = w / 2, y = h / 2
    const oy = SpecsFXCropPicture.editorOffsetY
    const pts = [new vec3(-x, y + oy, 0), new vec3(x, y + oy, 0), new vec3(x, -y + oy, 0), new vec3(-x, -y + oy, 0)]
    this.circleTrans.forEach((t, i) => t.setLocalPosition(pts[i]))
    this.picAnchorTrans.setLocalPosition(new vec3(x, -y + oy, 0.000001))
    this.picAnchorTrans.setLocalScale(new vec3(w, h, 1))
  }

  private processImage() {
    if (this.updateEvent != null) {
      //remove all events
      this.removeEvent(this.updateEvent)
      this.updateEvent = null
      this.rightHand.onPinchUp.remove(this.rightPinchUp)
      this.rightHand.onPinchDown.remove(this.rightPinchDown)
      this.leftHand.onPinchUp.remove(this.leftPinchUp)
      this.leftHand.onPinchDown.remove(this.leftPinchDown)
      //make sure image area is above threshold
      if (this.getHeight() < BOX_MIN_SIZE || this.getWidth() < BOX_MIN_SIZE) {
        this.logger.warn("too small, destroying.")
        if (SpecsFXCropPicture.onCancelled) SpecsFXCropPicture.onCancelled()
        this.getSceneObject().destroy()
        return
      }
      //remove update loop and process image
      this.cropRegion.enabled = false
      this.deliver()
    }
  }

  localTopLeft() {
    return this.camTrans.getInvertedWorldTransform().multiplyPoint(this.circleTrans[0].getWorldPosition())
  }

  localBottomRight() {
    return this.camTrans.getInvertedWorldTransform().multiplyPoint(this.circleTrans[2].getWorldPosition())
  }

  getWidth() {
    return Math.abs(this.localBottomRight().x - this.localTopLeft().x)
  }

  getHeight() {
    return Math.abs(this.localBottomRight().y - this.localTopLeft().y)
  }

  update() {
    if (this.rightDown || this.leftDown) {
      //have to do this or else it wont show up in capture
      if (this.screenCropTexture.getColorspace() == 3) {
        this.lastClip = ProceduralTextureProvider.createFromTexture(this.screenCropTexture)
        this.showClip(this.lastClip)
      }

      //set top left and bottom right to both pinch positions
      this.circleTrans[0].setWorldPosition(this.leftHand.thumbTip.position)
      this.circleTrans[2].setWorldPosition(this.rightHand.thumbTip.position)
      const topLeftPos = this.circleTrans[0].getWorldPosition()
      const bottomRightPos = this.circleTrans[2].getWorldPosition()
      const centerPos = topLeftPos.add(bottomRightPos).uniformScale(0.5)
      const camPos = this.camTrans.getWorldPosition()
      const directionToCenter = camPos.sub(centerPos).normalize()
      const right = this.camTrans.up.cross(directionToCenter).normalize()

      //set top right and bottom left to remaining points to form a rectangle relative to worldCameraForward
      const width = this.getWidth()
      const topRightPos = topLeftPos.add(right.uniformScale(width)) // Add width along the X-axis
      const bottomLeftPos = bottomRightPos.add(right.uniformScale(-width)) // Subtract height along the Y-axis

      // Set the positions for the remaining corners
      this.circleTrans[1].setWorldPosition(topRightPos) // Top right
      this.circleTrans[3].setWorldPosition(bottomLeftPos) // Bottom left

      // rotate the picAnchorTrans to stay aligned with the box formed by the circles
      this.picAnchorTrans.setWorldPosition(bottomRightPos)
      const worldWidth = bottomRightPos.distance(bottomLeftPos)
      const worldHeight = topRightPos.distance(bottomRightPos)
      this.picAnchorTrans.setWorldScale(new vec3(worldWidth, worldHeight, 1))
      const rectRight = topRightPos.sub(topLeftPos).normalize()
      const rectUp = topLeftPos.sub(bottomLeftPos).normalize()
      const rectForward = rectRight.cross(rectUp).normalize()
      this.rotMat.column0 = rectRight
      this.rotMat.column1 = rectUp
      this.rotMat.column2 = rectForward
      const rectRotation = quat.fromRotationMat(this.rotMat)
      this.picAnchorTrans.setWorldRotation(rectRotation)

      //set loader position to center of rectangle
      this.loadingTrans.setWorldPosition(centerPos.add(rectForward.uniformScale(0.2)))
      this.loadingTrans.setWorldRotation(rectRotation)
    }
  }
}

