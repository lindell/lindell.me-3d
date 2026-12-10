import * as THREE from 'three';
import { CSS3DObject, CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { CAMERA_PRESETS } from './CameraRig';
import { prefersReducedMotion } from './motionPreference';

export const LIVE_CV_URL = 'https://cv.lindell.me';

const BOB_AMP_M = 0.008;
const SWAY_YAW_DEG = 0.06;
const SWAY_PITCH_DEG = 0.04;
const SWAY_ROLL_DEG = 0.03;

const POINTER_DAMP_SPEED = 6.5;
const POINTER_SHIFT_X_M = 0.012;
const POINTER_SHIFT_Y_M = 0.009;
const POINTER_YAW_DEG = 0.45;
const POINTER_PITCH_DEG = 0.35;

export interface FloatingCvViewOptions {
  width: number;
  height: number;
  onClose: () => void;
  onOpenFull?: () => void;
}

/**
 * Renders the 90-degree left floating live `https://cv.lindell.me` CV panel inside
 * Three.js CSS3DRenderer, synchronized to the WebGL camera with gentle levitation bob,
 * subtle perspective tilt, crisp dark-violet top bar, and clean pointer-events hygiene.
 */
export class FloatingCvView {
  private readonly css3dRenderer: CSS3DRenderer;
  private readonly cssScene: THREE.Scene;
  private readonly rootElement: HTMLElement;
  private readonly frameElement: HTMLDivElement;
  private readonly iframeElement: HTMLIFrameElement;
  private readonly openFullBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly endFocusSentinel: HTMLSpanElement;
  private readonly cssObject: CSS3DObject;

  private readonly anchorPos = new THREE.Vector3(
    CAMERA_PRESETS.cv_view.target[0],
    CAMERA_PRESETS.cv_view.target[1] - 0.01,
    CAMERA_PRESETS.cv_view.target[2]
  );
  private readonly cameraPos = new THREE.Vector3(...CAMERA_PRESETS.cv_view.pos);
  private readonly baseQuat = new THREE.Quaternion();
  private readonly rightVec = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3();
  private readonly tiltQuat = new THREE.Quaternion();
  private readonly tiltEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  private readonly onClose: () => void;
  private readonly onOpenFull?: () => void;

  private visible = false;
  private iframeLoaded = false;
  private revealProgress = 0;
  private elapsedSeconds = 0;
  private targetPointerX = 0;
  private targetPointerY = 0;
  private pointerX = 0;
  private pointerY = 0;
  private disposed = false;

  private readonly onOpenFullClickBound: (e: MouseEvent) => void;
  private readonly onCloseClickBound: (e: MouseEvent) => void;
  private readonly onFrameClickBound: (e: MouseEvent) => void;
  private readonly onBackdropClickBound: (e: MouseEvent) => void;
  private readonly onKeyDownTrapBound: (e: KeyboardEvent) => void;
  private readonly onFocusInBound: (e: FocusEvent) => void;
  private readonly onSentinelFocusBound: () => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerLeaveBound: () => void;

  constructor(opts: FloatingCvViewOptions) {
    this.onClose = opts.onClose;
    this.onOpenFull = opts.onOpenFull;

    this.css3dRenderer = new CSS3DRenderer();
    this.css3dRenderer.setSize(opts.width, opts.height);

    this.rootElement = this.css3dRenderer.domElement;
    this.rootElement.id = 'cv-css3d-layer';
    this.rootElement.setAttribute('aria-hidden', 'true');
    document.body.appendChild(this.rootElement);

    this.frameElement = document.createElement('div');
    this.frameElement.id = 'cv-floating-frame';
    this.frameElement.setAttribute('role', 'dialog');
    this.frameElement.setAttribute('aria-modal', 'true');
    this.frameElement.setAttribute('aria-label', 'Johan Lindell Live CV');
    this.frameElement.tabIndex = -1;

    const inner = document.createElement('div');
    inner.className = 'cv-inner';

    const header = document.createElement('div');
    header.className = 'cv-header';

    const title = document.createElement('span');
    title.className = 'cv-title';
    title.textContent = 'cv.lindell.me — CV';

    const actions = document.createElement('div');
    actions.className = 'cv-actions';

    this.openFullBtn = document.createElement('button');
    this.openFullBtn.type = 'button';
    this.openFullBtn.className = 'cv-btn';
    this.openFullBtn.dataset.action = 'open-cv';
    this.openFullBtn.setAttribute('aria-label', 'Open full CV in new tab');
    this.openFullBtn.textContent = 'OPEN FULL';

    this.closeBtn = document.createElement('button');
    this.closeBtn.type = 'button';
    this.closeBtn.className = 'cv-btn';
    this.closeBtn.dataset.action = 'close-cv';
    this.closeBtn.setAttribute('aria-label', 'Close CV and return to terminal');
    this.closeBtn.textContent = 'CLOSE · ESC';

    actions.append(this.openFullBtn, this.closeBtn);
    header.append(title, actions);

    const body = document.createElement('div');
    body.className = 'cv-body';

    this.iframeElement = document.createElement('iframe');
    this.iframeElement.id = 'cv-iframe';
    this.iframeElement.title = 'Johan Lindell CV';
    this.iframeElement.loading = 'lazy';

    body.appendChild(this.iframeElement);
    inner.append(header, body);
    this.frameElement.appendChild(inner);

    this.endFocusSentinel = document.createElement('span');
    this.endFocusSentinel.className = 'sr-only';
    this.endFocusSentinel.setAttribute('aria-hidden', 'true');
    this.endFocusSentinel.tabIndex = -1;
    this.frameElement.appendChild(this.endFocusSentinel);

    this.cssScene = new THREE.Scene();
    this.cssObject = new CSS3DObject(this.frameElement);
    this.cssObject.position.copy(this.anchorPos);
    this.cssScene.add(this.cssObject);
    const cameraMountEl =
      this.rootElement.firstElementChild?.firstElementChild ?? this.rootElement;
    cameraMountEl.appendChild(this.frameElement);

    // Orient the floating frame to face the cv_view camera
    const helperObj = new THREE.Object3D();
    helperObj.position.copy(this.anchorPos);
    helperObj.lookAt(this.cameraPos);
    this.baseQuat.copy(helperObj.quaternion);
    this.rightVec.set(1, 0, 0).applyQuaternion(this.baseQuat).normalize();
    this.upVec.set(0, 1, 0).applyQuaternion(this.baseQuat).normalize();

    this.onOpenFullClickBound = (e: MouseEvent) => {
      e.stopPropagation();
      this.onOpenFull?.();
      try {
        window.open(LIVE_CV_URL, '_blank', 'noopener,noreferrer');
      } catch {
        // Ignore popup restrictions
      }
    };

    this.onCloseClickBound = (e: MouseEvent) => {
      e.stopPropagation();
      this.onClose();
    };

    this.onFrameClickBound = (e: MouseEvent) => {
      e.stopPropagation();
    };

    this.onBackdropClickBound = (e: MouseEvent) => {
      if (!this.visible) return;
      const target = e.target as Node | null;
      if (target && this.frameElement.contains(target)) {
        return;
      }
      this.onClose();
    };

    this.onKeyDownTrapBound = (e: KeyboardEvent) => {
      if (this.disposed || !this.visible || e.key !== 'Tab') return;
      const first = this.openFullBtn;
      const lastHeaderBtn = this.closeBtn;
      const active = document.activeElement;
      const inside = active instanceof Node && this.frameElement.contains(active);

      if (active === this.frameElement || !inside) {
        if (e.shiftKey) {
          e.preventDefault();
          this.focusElement(lastHeaderBtn);
        } else if (active !== this.frameElement) {
          e.preventDefault();
          this.focusElement(first);
        }
        return;
      }

      if (e.shiftKey && active === first) {
        e.preventDefault();
        this.focusElement(lastHeaderBtn);
      }
    };

    this.onSentinelFocusBound = () => {
      if (this.disposed || !this.visible) return;
      this.focusElement(this.openFullBtn);
    };

    this.onFocusInBound = (e: FocusEvent) => {
      if (this.disposed || !this.visible) return;
      const target = e.target;
      if (target instanceof Node && !this.frameElement.contains(target)) {
        this.focusElement(this.openFullBtn);
      }
    };

    this.onPointerMoveBound = (e: PointerEvent) => {
      if (this.disposed || e.pointerType === 'touch') return;
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      this.targetPointerX = THREE.MathUtils.clamp((e.clientX / vw) * 2 - 1, -1, 1);
      this.targetPointerY = THREE.MathUtils.clamp((e.clientY / vh) * 2 - 1, -1, 1);
    };

    this.onPointerLeaveBound = () => {
      this.targetPointerX = 0;
      this.targetPointerY = 0;
    };

    this.openFullBtn.addEventListener('click', this.onOpenFullClickBound);
    this.closeBtn.addEventListener('click', this.onCloseClickBound);
    this.frameElement.addEventListener('click', this.onFrameClickBound);
    this.rootElement.addEventListener('click', this.onBackdropClickBound);
    this.endFocusSentinel.addEventListener('focus', this.onSentinelFocusBound);
    window.addEventListener('keydown', this.onKeyDownTrapBound);
    document.addEventListener('focusin', this.onFocusInBound);
    window.addEventListener('pointermove', this.onPointerMoveBound, { passive: true });
    document.addEventListener('mouseleave', this.onPointerLeaveBound);

    this.applyResponsiveScale(opts.width, opts.height);
    this.syncVisibilityDom();
    this.updateTransform();
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public resetPointerOffset(): void {
    this.targetPointerX = 0;
    this.targetPointerY = 0;
    this.pointerX = 0;
    this.pointerY = 0;
    this.updateTransform();
  }

  private focusElement(el: HTMLElement): void {
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
  }

  public setVisible(nextVisible: boolean, immediate = false): void {
    if (this.disposed) return;
    const wasVisible = this.visible;
    if (nextVisible && !this.iframeLoaded) {
      this.iframeLoaded = true;
      this.iframeElement.src = LIVE_CV_URL;
    }
    this.visible = nextVisible;
    if (!nextVisible) {
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLElement && this.rootElement.contains(activeEl)) {
        activeEl.blur();
      }
    }
    if (immediate || prefersReducedMotion()) {
      this.revealProgress = nextVisible ? 1 : 0;
      if (!nextVisible) {
        this.targetPointerX = 0;
        this.targetPointerY = 0;
        this.pointerX = 0;
        this.pointerY = 0;
      }
    }
    this.syncVisibilityDom();
    this.updateTransform();
    if (nextVisible && !wasVisible) {
      this.focusElement(this.frameElement);
    }
  }

  private syncVisibilityDom(): void {
    const active = this.visible || this.revealProgress > 0.01;
    this.rootElement.style.pointerEvents = this.visible ? 'auto' : 'none';
    this.rootElement.setAttribute('aria-hidden', String(!this.visible));
    this.frameElement.style.visibility = active ? 'visible' : 'hidden';
    this.frameElement.style.pointerEvents = this.visible ? 'auto' : 'none';
    this.frameElement.setAttribute('aria-hidden', String(!this.visible));
    this.frameElement.style.opacity = this.revealProgress.toFixed(3);

    const interactiveTab = this.visible ? 0 : -1;
    this.openFullBtn.tabIndex = interactiveTab;
    this.closeBtn.tabIndex = interactiveTab;
    this.iframeElement.tabIndex = interactiveTab;
    this.endFocusSentinel.tabIndex = interactiveTab;
  }

  private applyResponsiveScale(viewportWidth: number, viewportHeight: number): void {
    const aspect = viewportWidth / Math.max(1, viewportHeight);
    if (aspect < 0.85) {
      this.frameElement.style.width = 'min(92vw, 420px)';
      this.frameElement.style.height = '70vh';
      this.cssObject.scale.setScalar(0.00188);
    } else {
      this.frameElement.style.width = '580px';
      this.frameElement.style.height = '560px';
      this.cssObject.scale.setScalar(0.00178);
    }
  }

  public setSize(width: number, height: number): void {
    if (this.disposed) return;
    this.css3dRenderer.setSize(width, height);
    this.applyResponsiveScale(width, height);
  }

  public update(dtSeconds: number, elapsedSeconds: number): void {
    if (this.disposed) return;
    this.elapsedSeconds = elapsedSeconds;

    const target = this.visible ? 1 : 0;
    if (prefersReducedMotion()) {
      this.revealProgress = target;
      this.pointerX = 0;
      this.pointerY = 0;
    } else {
      const speed = this.visible ? 3.2 : 4.5;
      if (dtSeconds > 0) {
        const pointerGoalX = this.visible ? this.targetPointerX : 0;
        const pointerGoalY = this.visible ? this.targetPointerY : 0;
        const alpha = 1 - Math.exp(-dtSeconds * POINTER_DAMP_SPEED);
        this.pointerX += (pointerGoalX - this.pointerX) * alpha;
        this.pointerY += (pointerGoalY - this.pointerY) * alpha;

        if (this.revealProgress < target) {
          this.revealProgress = Math.min(1, this.revealProgress + dtSeconds * speed);
        } else if (this.revealProgress > target) {
          this.revealProgress = Math.max(0, this.revealProgress - dtSeconds * speed);
        }
      }
    }

    this.syncVisibilityDom();
    this.updateTransform();
  }

  private updateTransform(): void {
    const reduced = prefersReducedMotion();
    const loopOmega = (2 * Math.PI) / 3.0;
    const bobY = reduced ? 0 : Math.sin(this.elapsedSeconds * loopOmega) * BOB_AMP_M;
    const riseOffset = reduced ? 0 : (1 - this.revealProgress) * -0.1;
    const parallaxX = reduced ? 0 : -this.pointerX * POINTER_SHIFT_X_M;
    const parallaxY = reduced ? 0 : this.pointerY * POINTER_SHIFT_Y_M;

    this.cssObject.position
      .copy(this.anchorPos)
      .addScaledVector(this.rightVec, parallaxX)
      .addScaledVector(this.upVec, bobY + riseOffset + parallaxY);

    // Subtle floating perspective tilt matching concepts/cv_floating_view.png + very gentle breathing & mouse parallax
    const yawTilt = THREE.MathUtils.degToRad(
      (reduced ? 2.2 : 2.2 + Math.sin(this.elapsedSeconds * loopOmega * 0.5) * SWAY_YAW_DEG) +
        (reduced ? 0 : this.pointerX * POINTER_YAW_DEG)
    );
    const pitchTilt = THREE.MathUtils.degToRad(
      (reduced ? -0.45 : -0.45 + Math.cos(this.elapsedSeconds * loopOmega * 0.5) * SWAY_PITCH_DEG) +
        (reduced ? 0 : this.pointerY * POINTER_PITCH_DEG)
    );
    const rollTilt = THREE.MathUtils.degToRad(
      reduced ? 0.35 : 0.35 + Math.sin(this.elapsedSeconds * loopOmega) * SWAY_ROLL_DEG
    );

    this.tiltEuler.set(pitchTilt, yawTilt, rollTilt, 'YXZ');
    this.tiltQuat.setFromEuler(this.tiltEuler);
    this.cssObject.quaternion.copy(this.baseQuat).multiply(this.tiltQuat);
  }

  public render(camera: THREE.Camera): void {
    if (this.disposed) return;
    if (!this.visible && this.revealProgress <= 0.01) return;
    this.css3dRenderer.render(this.cssScene, camera);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.openFullBtn.removeEventListener('click', this.onOpenFullClickBound);
    this.closeBtn.removeEventListener('click', this.onCloseClickBound);
    this.frameElement.removeEventListener('click', this.onFrameClickBound);
    this.rootElement.removeEventListener('click', this.onBackdropClickBound);
    this.endFocusSentinel.removeEventListener('focus', this.onSentinelFocusBound);
    window.removeEventListener('keydown', this.onKeyDownTrapBound);
    document.removeEventListener('focusin', this.onFocusInBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    document.removeEventListener('mouseleave', this.onPointerLeaveBound);
    if (this.rootElement.parentElement) {
      this.rootElement.parentElement.removeChild(this.rootElement);
    }
  }
}
