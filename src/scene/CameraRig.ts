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
  pos: [1.37, 1.07, 0.42],
  target: [1.51, 1.11, -2.06],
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
    pos: [-0.15, 1.18, 4.15],
    target: [-1.05, 1.06, 0.0],
    fov: 54,
  },
};

const MOBILE_TERMINAL_PRESET: CameraPreset = {
  pos: [0.0, 1.15, 2.58],
  target: [0.0, 0.72, 0.0],
  fov: 46,
};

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
  private readonly cameraTarget = new THREE.Vector3(0.0, 0.822, 0.0);
  private readonly onModeChanged?: (mode: SceneMode) => void;

  private mode: SceneMode = 'LOADING';
  private activeView: CameraPresetName = 'terminal';
  private customCameraActive = false;
  private transition: ActiveTransition | null = null;
  private disposed = false;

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

  public getPresetForViewport(viewName: CameraPresetName): CameraPreset {
    if (viewName === 'terminal' && this.camera.aspect < 0.85) {
      return MOBILE_TERMINAL_PRESET;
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

    const preset = this.getPresetForViewport(viewName);
    this.camera.fov = preset.fov;
    this.camera.position.set(preset.pos[0], preset.pos[1], preset.pos[2]);
    this.cameraTarget.set(preset.target[0], preset.target[1], preset.target[2]);
    this.camera.lookAt(this.cameraTarget);
    this.camera.updateProjectionMatrix();

    if (viewName === 'orbit') {
      this.orbitControls.target.copy(this.cameraTarget);
      this.orbitControls.enabled = true;
      this.orbitControls.update();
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
    this.camera.position.set(pos[0], pos[1], pos[2]);
    this.cameraTarget.set(target[0], target[1], target[2]);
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
    durationSeconds: number
  ): void {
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
      easing: 'cubicInOut',
    };
    this.setMode(targetMode);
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
    this.camera.position.set(preset.pos[0], preset.pos[1], preset.pos[2]);
    this.cameraTarget.set(preset.target[0], preset.target[1], preset.target[2]);
    this.camera.lookAt(this.cameraTarget);
    this.camera.updateProjectionMatrix();
  }

  /**
   * Advances active camera transitions and OrbitControls damping by `dtSeconds`.
   */
  public update(dtSeconds: number): void {
    if (this.disposed || this.mode === 'SECRETS_TRAP') return;

    if (this.transition) {
      const tr = this.transition;
      tr.elapsed += Math.max(0, dtSeconds);
      const rawT = Math.min(1, tr.elapsed / tr.duration);
      const eased = tr.easing === 'quartOut' ? easeQuartOut(rawT) : easeCubicInOut(rawT);

      const dest = this.getPresetForViewport(tr.toView);
      const toPos = new THREE.Vector3(dest.pos[0], dest.pos[1], dest.pos[2]);
      const toTarget = new THREE.Vector3(dest.target[0], dest.target[1], dest.target[2]);

      this.camera.position.lerpVectors(tr.fromPos, toPos, eased);
      this.cameraTarget.lerpVectors(tr.fromTarget, toTarget, eased);
      this.camera.fov = THREE.MathUtils.lerp(tr.fromFov, dest.fov, eased);
      this.camera.lookAt(this.cameraTarget);
      this.camera.updateProjectionMatrix();

      if (rawT >= 1) {
        this.transition = null;
        this.activeView = tr.toView;
        this.camera.position.copy(toPos);
        this.cameraTarget.copy(toTarget);
        this.camera.fov = dest.fov;
        this.camera.lookAt(this.cameraTarget);
        this.camera.updateProjectionMatrix();

        if (tr.toMode === 'ORBIT') {
          this.orbitControls.target.copy(this.cameraTarget);
          this.orbitControls.enabled = true;
          this.orbitControls.update();
          this.cameraTarget.copy(this.orbitControls.target);
        }
        this.setMode(tr.toMode);
      }
      return;
    }

    if (this.mode === 'ORBIT' && this.orbitControls.enabled && !this.customCameraActive) {
      this.orbitControls.update();
      this.cameraTarget.copy(this.orbitControls.target);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.transition = null;
    this.orbitControls.dispose();
  }
}
