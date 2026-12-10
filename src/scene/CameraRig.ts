import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { prefersReducedMotion } from './motionPreference';

export type SceneMode =
  | 'LOADING'
  | 'INTRO'
  | 'TERMINAL'
  | 'CV_VIEW'
  | 'PROJECTS_VIEW'
  | 'ORBIT'
  | 'SECRETS_TRAP';
export type ViewName = 'intro_start' | 'terminal' | 'cv_view' | 'orbit';
export type CameraPresetName = ViewName | 'projects_view';

export interface CameraPreset {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export const PROJECTS_VIEW_PRESET: CameraPreset = {
  pos: [0.35, 1.08, 1.12],
  target: [2.59, 1.11, 0.07],
  fov: 36,
};

export const CAMERA_PRESETS: Record<CameraPresetName, CameraPreset> = {
  intro_start: {
    pos: [0.0, 4.6, 38.0],
    target: [0.0, 1.05, 0.0],
    fov: 42,
  },
  terminal: {
    pos: [0.0, 0.91, 1.52],
    target: [0.0, 0.822, 0.0],
    fov: 42,
  },
  cv_view: {
    pos: [-0.75, 1.14, 0.45],
    target: [-2.42, 1.14, -1.37],
    fov: 36,
  },
  projects_view: PROJECTS_VIEW_PRESET,
  orbit: {
    pos: [0.0, 1.18, 4.15],
    target: [0.0, 0.72, 0.0],
    fov: 54,
  },
};

const MOBILE_TERMINAL_FOV = 42;
const CRT_FRONT_PLASTIC_Z = 0.13;
// CRT ScreenSurface ends at |x| = 0.310 (z = 0.085); outer plastic casing ends at |x| = 0.420 (z = 0.122..0.130).
// Framing |x| = 0.370 at z = 0.130 keeps the CRT screen full-width on portrait mobile viewports.
// When the mobile virtual keyboard is active, raise the workstation into the upper half of the viewport
// (clear above the soft keyboard). When inactive, shift the camera higher so the workstation sits lower
// and the user can see over the monitor toward the hills, horizon, and vaporwave sun while keeping the
// keyboard and speaker comfortably inside the bottom edge across portrait aspect ratios.
const MOBILE_TARGET_HALF_WIDTH = 0.37;
const MOBILE_TERMINAL_KB_POS_Y = 0.80;
const MOBILE_TERMINAL_KB_TARGET_Y = 0.52;
const MOBILE_TERMINAL_REST_PITCH_DROP_Y = 0.26;
const MOBILE_TERMINAL_REST_MAX_POS_Y = 1.20;
const MOBILE_TERMINAL_REST_SHELF_FRONT_Z = 0.36;
const MOBILE_TERMINAL_REST_SHELF_MARGIN_Y = 0.23;
const MOBILE_KEYBOARD_BLEND_SPEED = 12.0;
const MOBILE_ORBIT_PRESET: CameraPreset = {
  pos: [0.0, 1.55, 5.45],
  target: [0.0, 0.72, 0.0],
  fov: 56,
};

const DRAG_PEEK_RETURN_SPEED = 11.0;
const DRAG_PEEK_FOLLOW_SPEED = 24.0;
const DRAG_PEEK_MAX_YAW_DEG = 12.0;
const DRAG_SNAP_ORBIT_YAW_DEG = 20.0;

const TILT_DAMP_SPEED = 5.5;
const TERMINAL_TILT_YAW_DEG = 3.2;
const TERMINAL_TILT_PITCH_DEG = 2.0;
const MOBILE_TILT_YAW_DEG = 2.2;
const MOBILE_TILT_PITCH_DEG = 1.6;
const OVERLAY_TILT_YAW_DEG = 1.4;
const OVERLAY_TILT_PITCH_DEG = 1.0;
const WORLD_UP = new THREE.Vector3(0, 1, 0);

type EasingKind = 'quartOut' | 'cubicInOut';

interface ActiveTransition {
  fromPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  fromFov: number;
  toView: CameraPresetName;
  toMode: SceneMode;
  duration: number;
  elapsed: number;
  easing: EasingKind;
  orbitYawOffsetRad?: number;
}

export interface CameraRigOptions {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLElement;
  onModeChanged?: (mode: SceneMode) => void;
}

function easeQuartOut(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv * inv;
}

function easeCubicInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Manages the full scene camera state machine (`LOADING -> INTRO -> TERMINAL <-> CV_VIEW / ORBIT`),
 * smooth eased camera transitions (`1.35s` quartic ease-out intro swoop, `0.85s` 90-deg CV pan,
 * `0.85s` / `0.75s` orbit glide), and damped OrbitControls in ORBIT mode.
 */
export class CameraRig {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly orbitControls: OrbitControls;
  private readonly basePosition = new THREE.Vector3(0.0, 0.91, 1.52);
  private readonly baseTarget = new THREE.Vector3(0.0, 0.822, 0.0);
  private readonly cameraTarget = new THREE.Vector3(0.0, 0.822, 0.0);
  private readonly tmpOffset = new THREE.Vector3();
  private readonly tmpForward = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpQuatYaw = new THREE.Quaternion();
  private readonly tmpQuatPitch = new THREE.Quaternion();
  private readonly onModeChanged?: (mode: SceneMode) => void;

  private mode: SceneMode = 'LOADING';
  private activeView: CameraPresetName = 'terminal';
  private customCameraActive = false;
  private transition: ActiveTransition | null = null;
  private targetTiltX = 0;
  private targetTiltY = 0;
  private tiltX = 0;
  private tiltY = 0;
  private dragPeekActive = false;
  private targetDragPeek = 0;
  private dragPeek = 0;
  private targetDragPeekYawSign = 0;
  private dragPeekYawSign = 0;
  private targetMobileKeyboardActive = false;
  private mobileKeyboardBlend = 0;
  private disposed = false;

  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerEndBound: (e: PointerEvent) => void;
  private readonly onTouchMoveBound: (e: TouchEvent) => void;
  private readonly onTouchEndBound: (e: TouchEvent) => void;
  private readonly onPointerLeaveBound: () => void;

  constructor(opts: CameraRigOptions) {
    this.camera = opts.camera;
    this.onModeChanged = opts.onModeChanged;

    this.orbitControls = new OrbitControls(this.camera, opts.domElement);
    this.orbitControls.enableDamping = true;
    this.orbitControls.dampingFactor = 0.06;
    this.orbitControls.minDistance = 2.0;
    this.orbitControls.maxDistance = 14.0;
    this.orbitControls.minPolarAngle = THREE.MathUtils.degToRad(15);
    this.orbitControls.maxPolarAngle = THREE.MathUtils.degToRad(89);
    this.orbitControls.enablePan = false;
    this.orbitControls.enabled = false;

    this.onPointerMoveBound = (e: PointerEvent) => {
      if (this.disposed) return;
      this.setTiltTargetFromClient(e.clientX, e.clientY);
    };

    this.onPointerEndBound = (e: PointerEvent) => {
      if (this.disposed) return;
      if (e.pointerType === 'touch') {
        this.targetTiltX = 0;
        this.targetTiltY = 0;
      }
    };

    this.onTouchMoveBound = (e: TouchEvent) => {
      if (this.disposed || e.touches.length !== 1 || this.dragPeekActive) return;
      const touch = e.touches[0];
      this.setTiltTargetFromClient(touch.clientX, touch.clientY);
    };

    this.onTouchEndBound = (e: TouchEvent) => {
      if (this.disposed || e.touches.length > 0) return;
      this.targetTiltX = 0;
      this.targetTiltY = 0;
    };

    this.onPointerLeaveBound = () => {
      this.targetTiltX = 0;
      this.targetTiltY = 0;
    };

    window.addEventListener('pointermove', this.onPointerMoveBound, { passive: true });
    window.addEventListener('pointerup', this.onPointerEndBound, { passive: true });
    window.addEventListener('pointercancel', this.onPointerEndBound, { passive: true });
    window.addEventListener('touchmove', this.onTouchMoveBound, { passive: true });
    window.addEventListener('touchend', this.onTouchEndBound, { passive: true });
    window.addEventListener('touchcancel', this.onTouchEndBound, { passive: true });
    document.addEventListener('mouseleave', this.onPointerLeaveBound);
    window.addEventListener('blur', this.onPointerLeaveBound);
  }

  private setTiltTargetFromClient(clientX: number, clientY: number): void {
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    this.targetTiltX = THREE.MathUtils.clamp((clientX / vw) * 2 - 1, -1, 1);
    this.targetTiltY = THREE.MathUtils.clamp((clientY / vh) * 2 - 1, -1, 1);
  }

  private getTiltAnglesDegForMode(mode: SceneMode): { yawDeg: number; pitchDeg: number } {
    if (mode === 'TERMINAL') {
      if (this.camera.aspect < 0.85) {
        return { yawDeg: MOBILE_TILT_YAW_DEG, pitchDeg: MOBILE_TILT_PITCH_DEG };
      }
      return { yawDeg: TERMINAL_TILT_YAW_DEG, pitchDeg: TERMINAL_TILT_PITCH_DEG };
    }
    if (mode === 'CV_VIEW' || mode === 'PROJECTS_VIEW') {
      return { yawDeg: OVERLAY_TILT_YAW_DEG, pitchDeg: OVERLAY_TILT_PITCH_DEG };
    }
    return { yawDeg: 0, pitchDeg: 0 };
  }

  private applyTiltedPose(activeMode: SceneMode = this.mode): void {
    const reduced = prefersReducedMotion();
    const hasDragPeek = !reduced && activeMode === 'TERMINAL' && this.dragPeek > 1e-4;

    if (hasDragPeek) {
      const p = THREE.MathUtils.clamp(this.dragPeek, 0, 1);
      // Heavy "go slow first" rubber-band resistance: barely budges on small drags,
      // then yields noticeably right before the breakaway snap into ORBIT overview.
      const resist = p * 0.08 + p * p * 0.18;
      const orbitDest = this.getPresetForViewport('orbit');
      const termPreset = this.getPresetForViewport('terminal');

      this.tmpForward.set(orbitDest.pos[0], orbitDest.pos[1], orbitDest.pos[2]);
      this.tmpRight.set(orbitDest.target[0], orbitDest.target[1], orbitDest.target[2]);

      this.cameraTarget.lerpVectors(this.baseTarget, this.tmpRight, resist);
      this.camera.position.lerpVectors(this.basePosition, this.tmpForward, resist);

      if (Math.abs(this.dragPeekYawSign) > 1e-4) {
        const yawDeg =
          this.dragPeekYawSign * (p * (DRAG_PEEK_MAX_YAW_DEG * 0.25) + p * p * (DRAG_PEEK_MAX_YAW_DEG * 0.75));
        this.tmpOffset.copy(this.camera.position).sub(this.cameraTarget);
        this.tmpQuatYaw.setFromAxisAngle(WORLD_UP, THREE.MathUtils.degToRad(yawDeg));
        this.tmpOffset.applyQuaternion(this.tmpQuatYaw);
        this.camera.position.copy(this.cameraTarget).add(this.tmpOffset);
      }

      const nextFov = THREE.MathUtils.lerp(termPreset.fov, orbitDest.fov, resist);
      if (Math.abs(this.camera.fov - nextFov) > 1e-3) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
      this.camera.lookAt(this.cameraTarget);
      return;
    }

    if (activeMode === 'TERMINAL') {
      const termFov = this.getPresetForViewport('terminal').fov;
      if (Math.abs(this.camera.fov - termFov) > 1e-3) {
        this.camera.fov = termFov;
        this.camera.updateProjectionMatrix();
      }
    }

    const { yawDeg, pitchDeg } = this.getTiltAnglesDegForMode(activeMode);
    const hasTilt =
      !reduced &&
      (yawDeg !== 0 || pitchDeg !== 0) &&
      (Math.abs(this.tiltX) > 1e-4 || Math.abs(this.tiltY) > 1e-4);

    this.cameraTarget.copy(this.baseTarget);

    if (!hasTilt) {
      this.camera.position.copy(this.basePosition);
      this.camera.lookAt(this.cameraTarget);
      return;
    }

    this.tmpOffset.copy(this.basePosition).sub(this.baseTarget);
    this.tmpForward.copy(this.baseTarget).sub(this.basePosition).normalize();
    this.tmpRight.crossVectors(this.tmpForward, WORLD_UP);
    if (this.tmpRight.lengthSq() < 1e-6) {
      this.tmpRight.set(1, 0, 0);
    } else {
      this.tmpRight.normalize();
    }

    const yawRad = THREE.MathUtils.degToRad(this.tiltX * yawDeg);
    const pitchRad = THREE.MathUtils.degToRad(this.tiltY * pitchDeg);

    this.tmpQuatYaw.setFromAxisAngle(WORLD_UP, yawRad);
    this.tmpQuatPitch.setFromAxisAngle(this.tmpRight, pitchRad);
    this.tmpOffset.applyQuaternion(this.tmpQuatPitch).applyQuaternion(this.tmpQuatYaw);

    this.camera.position.copy(this.baseTarget).add(this.tmpOffset);
    this.camera.lookAt(this.cameraTarget);
  }

  public setOrbitDragPeek(progress01: number, yawSign: number): void {
    if (this.disposed || this.mode !== 'TERMINAL' || this.transition || this.customCameraActive) return;
    this.dragPeekActive = true;
    this.targetDragPeek = THREE.MathUtils.clamp(progress01, 0, 1);
    this.targetDragPeekYawSign = THREE.MathUtils.clamp(yawSign, -1, 1);
    this.targetTiltX = 0;
    this.targetTiltY = 0;
    this.tiltX = 0;
    this.tiltY = 0;
    if (prefersReducedMotion()) {
      this.dragPeek = 0;
      this.dragPeekYawSign = 0;
      return;
    }
    this.dragPeek = this.targetDragPeek;
    this.dragPeekYawSign = this.targetDragPeekYawSign;
    this.applyTiltedPose('TERMINAL');
  }

  public releaseOrbitDragPeek(): void {
    this.dragPeekActive = false;
    this.targetDragPeek = 0;
    if (prefersReducedMotion()) {
      this.dragPeek = 0;
      this.dragPeekYawSign = 0;
      this.targetDragPeekYawSign = 0;
      if (!this.customCameraActive && !this.transition && this.mode === 'TERMINAL') {
        this.applyTiltedPose('TERMINAL');
      }
    }
  }

  public getOrbitDragPeek(): number {
    return this.dragPeek;
  }

  public getOrbitDistance(): number {
    return this.camera.position.distanceTo(this.orbitControls.target);
  }

  public resetPointerTilt(): void {
    this.targetTiltX = 0;
    this.targetTiltY = 0;
    this.tiltX = 0;
    this.tiltY = 0;
    this.dragPeekActive = false;
    this.targetDragPeek = 0;
    this.dragPeek = 0;
    this.targetDragPeekYawSign = 0;
    this.dragPeekYawSign = 0;
    if (
      !this.customCameraActive &&
      !this.transition &&
      (this.mode === 'TERMINAL' || this.mode === 'CV_VIEW' || this.mode === 'PROJECTS_VIEW')
    ) {
      this.applyTiltedPose();
    }
  }

  public getMode(): SceneMode {
    return this.mode;
  }

  public getActiveView(): CameraPresetName {
    return this.activeView;
  }

  public getTarget(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.cameraTarget);
  }

  public isTransitioning(): boolean {
    return this.transition !== null;
  }

  public isMobileKeyboardActive(): boolean {
    return this.targetMobileKeyboardActive;
  }

  public setMobileKeyboardActive(active: boolean, immediate = false): void {
    if (this.disposed) return;
    const changed = this.targetMobileKeyboardActive !== active;
    this.targetMobileKeyboardActive = active;
    const targetBlend = active ? 1 : 0;

    if (immediate || prefersReducedMotion()) {
      this.mobileKeyboardBlend = targetBlend;
      if (
        !this.customCameraActive &&
        !this.transition &&
        this.mode === 'TERMINAL' &&
        this.camera.aspect < 0.85
      ) {
        const preset = this.getPresetForViewport('terminal');
        this.camera.fov = preset.fov;
        this.basePosition.set(preset.pos[0], preset.pos[1], preset.pos[2]);
        this.baseTarget.set(preset.target[0], preset.target[1], preset.target[2]);
        this.applyTiltedPose('TERMINAL');
      }
      return;
    }

    if (changed && this.mode === 'TERMINAL' && this.camera.aspect < 0.85) {
      // Smooth damping in update() will glide basePosition/baseTarget to the new framing.
      this.targetTiltX = 0;
      this.targetTiltY = 0;
    }
  }

  public getPresetForViewport(viewName: CameraPresetName): CameraPreset {
    if (viewName === 'terminal' && this.camera.aspect < 0.85) {
      const safeAspect = THREE.MathUtils.clamp(this.camera.aspect || 0.462, 0.3, 0.85);
      const halfFovRad = THREE.MathUtils.degToRad(MOBILE_TERMINAL_FOV * 0.5);
      const tanHalfFov = Math.tan(halfFovRad);
      const distFromPlastic = MOBILE_TARGET_HALF_WIDTH / (tanHalfFov * safeAspect);
      const camZ = Math.max(CAMERA_PRESETS.terminal.pos[2], CRT_FRONT_PLASTIC_Z + distFromPlastic);

      const pitchRad = Math.atan2(MOBILE_TERMINAL_REST_PITCH_DROP_Y, camZ);
      const bottomRayTan = Math.tan(halfFovRad + pitchRad);
      const shelfDist = Math.max(0.4, camZ - MOBILE_TERMINAL_REST_SHELF_FRONT_Z);
      const maxSafePosY = MOBILE_TERMINAL_REST_SHELF_MARGIN_Y + shelfDist * bottomRayTan;
      const restPosY = THREE.MathUtils.clamp(
        maxSafePosY,
        MOBILE_TERMINAL_KB_POS_Y,
        MOBILE_TERMINAL_REST_MAX_POS_Y
      );
      const restTargetY = Math.max(
        MOBILE_TERMINAL_KB_TARGET_Y,
        restPosY - MOBILE_TERMINAL_REST_PITCH_DROP_Y
      );

      const kbBlend = THREE.MathUtils.clamp(this.mobileKeyboardBlend, 0, 1);
      const posY = THREE.MathUtils.lerp(restPosY, MOBILE_TERMINAL_KB_POS_Y, kbBlend);
      const targetY = THREE.MathUtils.lerp(restTargetY, MOBILE_TERMINAL_KB_TARGET_Y, kbBlend);

      return {
        pos: [0.0, posY, camZ],
        target: [0.0, targetY, 0.0],
        fov: MOBILE_TERMINAL_FOV,
      };
    }
    if (viewName === 'orbit' && this.camera.aspect < 0.85) {
      return MOBILE_ORBIT_PRESET;
    }
    return CAMERA_PRESETS[viewName];
  }

  private setMode(next: SceneMode): void {
    if (this.mode === next) return;
    this.mode = next;
    this.onModeChanged?.(next);
  }

  /**
   * Immediately snaps camera, target, FOV, and OrbitControls to the named preset.
   */
  public snapToView(viewName: CameraPresetName): void {
    this.transition = null;
    this.customCameraActive = false;
    this.activeView = viewName;
    this.targetTiltX = 0;
    this.targetTiltY = 0;
    this.tiltX = 0;
    this.tiltY = 0;
    this.dragPeekActive = false;
    this.targetDragPeek = 0;
    this.dragPeek = 0;
    this.targetDragPeekYawSign = 0;
    this.dragPeekYawSign = 0;
    this.mobileKeyboardBlend = this.targetMobileKeyboardActive ? 1 : 0;

    const preset = this.getPresetForViewport(viewName);
    this.camera.fov = preset.fov;
    this.basePosition.set(preset.pos[0], preset.pos[1], preset.pos[2]);
    this.baseTarget.set(preset.target[0], preset.target[1], preset.target[2]);
    this.camera.position.copy(this.basePosition);
    this.cameraTarget.copy(this.baseTarget);
    this.camera.lookAt(this.cameraTarget);
    this.camera.updateProjectionMatrix();

    if (viewName === 'orbit') {
      this.orbitControls.target.copy(this.cameraTarget);
      this.orbitControls.enabled = true;
      this.orbitControls.update();
      this.basePosition.copy(this.camera.position);
      this.baseTarget.copy(this.orbitControls.target);
      this.cameraTarget.copy(this.orbitControls.target);
      this.setMode('ORBIT');
    } else {
      this.orbitControls.enabled = false;
      if (viewName === 'intro_start') {
        this.setMode('INTRO');
      } else if (viewName === 'cv_view') {
        this.setMode('CV_VIEW');
      } else if (viewName === 'projects_view') {
        this.setMode('PROJECTS_VIEW');
      } else {
        this.setMode('TERMINAL');
      }
    }
  }

  /**
   * Sets a custom debug/verification camera pose without altering mode.
   */
  public setCustomCamera(pos: [number, number, number], target: [number, number, number]): void {
    this.transition = null;
    this.customCameraActive = true;
    this.orbitControls.enabled = false;
    this.tiltX = 0;
    this.tiltY = 0;
    this.basePosition.set(pos[0], pos[1], pos[2]);
    this.baseTarget.set(target[0], target[1], target[2]);
    this.camera.position.copy(this.basePosition);
    this.cameraTarget.copy(this.baseTarget);
    this.camera.lookAt(this.cameraTarget);
    this.camera.updateMatrixWorld();
  }

  /**
   * Jumps to `intro_start` and begins the rapid 1.35s quartic ease-out swoop-in to `terminal`.
   * Respects `prefers-reduced-motion: reduce` by snapping directly to `terminal`.
   */
  public startIntroSwoop(): void {
    if (prefersReducedMotion()) {
      this.snapToView('terminal');
      return;
    }
    this.snapToView('intro_start');
    this.transition = {
      fromPos: this.camera.position.clone(),
      fromTarget: this.cameraTarget.clone(),
      fromFov: this.camera.fov,
      toView: 'terminal',
      toMode: 'TERMINAL',
      duration: 1.35,
      elapsed: 0,
      easing: 'quartOut',
    };
  }

  /**
   * Smoothly transitions the camera into `TERMINAL`, `CV_VIEW`, `PROJECTS_VIEW`, or `ORBIT`.
   * Respects `prefers-reduced-motion: reduce` by snapping directly to `targetView`.
   */
  public transitionTo(
    targetView: 'terminal' | 'cv_view' | 'projects_view' | 'orbit',
    durationSeconds: number,
    orbitYawOffsetRad = 0
  ): void {
    this.dragPeekActive = false;
    this.targetDragPeek = 0;
    this.dragPeek = 0;
    this.targetDragPeekYawSign = 0;
    this.dragPeekYawSign = 0;
    if (prefersReducedMotion()) {
      this.snapToView(targetView);
      return;
    }
    this.customCameraActive = false;
    this.orbitControls.enabled = false;

    const targetMode: SceneMode =
      targetView === 'cv_view'
        ? 'CV_VIEW'
        : targetView === 'projects_view'
          ? 'PROJECTS_VIEW'
          : targetView === 'orbit'
            ? 'ORBIT'
            : 'TERMINAL';

    this.activeView = targetView;
    this.transition = {
      fromPos: this.camera.position.clone(),
      fromTarget: this.cameraTarget.clone(),
      fromFov: this.camera.fov,
      toView: targetView,
      toMode: targetMode,
      duration: Math.max(0.05, durationSeconds),
      elapsed: 0,
      easing: orbitYawOffsetRad !== 0 ? 'quartOut' : 'cubicInOut',
      orbitYawOffsetRad,
    };
    this.tiltX = 0;
    this.tiltY = 0;
    this.setMode(targetMode);
  }

  public transitionToOrbitFromDrag(yawSign: number, durationSeconds = 0.65): void {
    const yawRad = THREE.MathUtils.degToRad(
      THREE.MathUtils.clamp(yawSign, -1, 1) * DRAG_SNAP_ORBIT_YAW_DEG
    );
    this.transitionTo('orbit', durationSeconds, yawRad);
  }

  public transitionToProjectsView(durationSeconds = 0.85): void {
    this.transitionTo('projects_view', durationSeconds);
  }

  public snapToProjectsView(): void {
    this.snapToView('projects_view');
  }

  /**
   * Enters or exits the dedicated `SECRETS_TRAP` mode, disabling OrbitControls
   * and cancelling active camera transitions.
   */
  public setSecretsTrapActive(active: boolean): void {
    this.transition = null;
    this.customCameraActive = false;
    this.orbitControls.enabled = false;
    if (active) {
      this.setMode('SECRETS_TRAP');
    } else if (this.mode === 'SECRETS_TRAP') {
      this.snapToView('terminal');
    }
  }

  /**
   * Re-applies viewport-dependent framing when window resizes while not in a custom pose.
   */
  public handleResize(): void {
    if (
      this.customCameraActive ||
      this.transition ||
      this.mode === 'ORBIT' ||
      this.mode === 'SECRETS_TRAP'
    ) {
      this.camera.updateProjectionMatrix();
      return;
    }
    const preset = this.getPresetForViewport(this.activeView);
    this.camera.fov = preset.fov;
    this.basePosition.set(preset.pos[0], preset.pos[1], preset.pos[2]);
    this.baseTarget.set(preset.target[0], preset.target[1], preset.target[2]);
    this.applyTiltedPose();
    this.camera.updateProjectionMatrix();
  }

  /**
   * Advances active camera transitions, subtle pointer/touch camera tilt,
   * and OrbitControls damping by `dtSeconds`.
   */
  public update(dtSeconds: number): void {
    if (this.disposed || this.mode === 'SECRETS_TRAP') return;

    const dt = Math.max(0, dtSeconds);

    const targetKbBlend = this.targetMobileKeyboardActive ? 1 : 0;
    if (prefersReducedMotion()) {
      this.mobileKeyboardBlend = targetKbBlend;
    } else if (dt > 0 && Math.abs(this.mobileKeyboardBlend - targetKbBlend) > 1e-4) {
      const kbAlpha = 1 - Math.exp(-dt * MOBILE_KEYBOARD_BLEND_SPEED);
      this.mobileKeyboardBlend += (targetKbBlend - this.mobileKeyboardBlend) * kbAlpha;
      if (Math.abs(this.mobileKeyboardBlend - targetKbBlend) < 1e-3) {
        this.mobileKeyboardBlend = targetKbBlend;
      }
    }

    if (this.transition) {
      const tr = this.transition;
      tr.elapsed += dt;
      const rawT = Math.min(1, tr.elapsed / tr.duration);
      const eased = tr.easing === 'quartOut' ? easeQuartOut(rawT) : easeCubicInOut(rawT);

      const dest = this.getPresetForViewport(tr.toView);
      const toPos = new THREE.Vector3(dest.pos[0], dest.pos[1], dest.pos[2]);
      const toTarget = new THREE.Vector3(dest.target[0], dest.target[1], dest.target[2]);
      if (tr.orbitYawOffsetRad) {
        this.tmpOffset.copy(toPos).sub(toTarget);
        this.tmpQuatYaw.setFromAxisAngle(WORLD_UP, tr.orbitYawOffsetRad);
        this.tmpOffset.applyQuaternion(this.tmpQuatYaw);
        toPos.copy(toTarget).add(this.tmpOffset);
      }

      this.basePosition.lerpVectors(tr.fromPos, toPos, eased);
      this.baseTarget.lerpVectors(tr.fromTarget, toTarget, eased);
      this.camera.position.copy(this.basePosition);
      this.cameraTarget.copy(this.baseTarget);
      this.camera.fov = THREE.MathUtils.lerp(tr.fromFov, dest.fov, eased);
      this.camera.lookAt(this.cameraTarget);
      this.camera.updateProjectionMatrix();

      if (rawT >= 1) {
        this.transition = null;
        this.activeView = tr.toView;
        this.basePosition.copy(toPos);
        this.baseTarget.copy(toTarget);
        this.camera.position.copy(toPos);
        this.cameraTarget.copy(toTarget);
        this.camera.fov = dest.fov;
        this.camera.lookAt(this.cameraTarget);
        this.camera.updateProjectionMatrix();

        if (tr.toMode === 'ORBIT') {
          this.tiltX = 0;
          this.tiltY = 0;
          this.orbitControls.target.copy(this.cameraTarget);
          this.orbitControls.enabled = true;
          this.orbitControls.update();
          this.basePosition.copy(this.camera.position);
          this.baseTarget.copy(this.orbitControls.target);
          this.cameraTarget.copy(this.orbitControls.target);
        }
        this.setMode(tr.toMode);
      }
      return;
    }

    if (this.mode === 'ORBIT' && this.orbitControls.enabled && !this.customCameraActive) {
      this.tiltX = 0;
      this.tiltY = 0;
      this.orbitControls.update();
      this.basePosition.copy(this.camera.position);
      this.baseTarget.copy(this.orbitControls.target);
      this.cameraTarget.copy(this.orbitControls.target);
      return;
    }

    if (
      !this.customCameraActive &&
      (this.mode === 'TERMINAL' || this.mode === 'CV_VIEW' || this.mode === 'PROJECTS_VIEW')
    ) {
      if (this.mode === 'TERMINAL' && this.camera.aspect < 0.85) {
        const preset = this.getPresetForViewport('terminal');
        this.basePosition.set(preset.pos[0], preset.pos[1], preset.pos[2]);
        this.baseTarget.set(preset.target[0], preset.target[1], preset.target[2]);
      }
      if (prefersReducedMotion()) {
        this.tiltX = 0;
        this.tiltY = 0;
        this.dragPeek = 0;
        this.targetDragPeek = 0;
        this.dragPeekYawSign = 0;
        this.targetDragPeekYawSign = 0;
      } else if (dt > 0) {
        if (this.mode === 'TERMINAL' && (this.dragPeekActive || this.dragPeek > 1e-4)) {
          const speed = this.dragPeekActive ? DRAG_PEEK_FOLLOW_SPEED : DRAG_PEEK_RETURN_SPEED;
          const peekAlpha = 1 - Math.exp(-dt * speed);
          this.dragPeek += (this.targetDragPeek - this.dragPeek) * peekAlpha;
          this.dragPeekYawSign += (this.targetDragPeekYawSign - this.dragPeekYawSign) * peekAlpha;
          if (!this.dragPeekActive && this.dragPeek < 1e-3) {
            this.dragPeek = 0;
            this.dragPeekYawSign = 0;
            this.targetDragPeekYawSign = 0;
          }
        } else {
          const alpha = 1 - Math.exp(-dt * TILT_DAMP_SPEED);
          this.tiltX += (this.targetTiltX - this.tiltX) * alpha;
          this.tiltY += (this.targetTiltY - this.tiltY) * alpha;
          if (Math.abs(this.tiltX) < 1e-4 && this.targetTiltX === 0) this.tiltX = 0;
          if (Math.abs(this.tiltY) < 1e-4 && this.targetTiltY === 0) this.tiltY = 0;
        }
      }
      this.applyTiltedPose();
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.transition = null;
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerEndBound);
    window.removeEventListener('pointercancel', this.onPointerEndBound);
    window.removeEventListener('touchmove', this.onTouchMoveBound);
    window.removeEventListener('touchend', this.onTouchEndBound);
    window.removeEventListener('touchcancel', this.onTouchEndBound);
    document.removeEventListener('mouseleave', this.onPointerLeaveBound);
    window.removeEventListener('blur', this.onPointerLeaveBound);
    this.orbitControls.dispose();
  }
}
