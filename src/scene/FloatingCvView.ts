import * as THREE from 'three';
import { CSS3DObject, CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { CAMERA_PRESETS } from './CameraRig';
import { prefersReducedMotion } from './motionPreference';

export const LIVE_CV_URL = 'https://lindell.me';

export interface FloatingCvViewOptions {
  width: number;
  height: number;
  onClose: () => void;
  onOpenFull?: () => void;
}

/**
 * Renders the 90-degree left floating live `https://lindell.me` CV panel inside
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
  private readonly cssObject: CSS3DObject;

  private readonly anchorPos = new THREE.Vector3(
    CAMERA_PRESETS.cv_view.target[0],
    CAMERA_PRESETS.cv_view.target[1] - 0.01,
    CAMERA_PRESETS.cv_view.target[2]
  );
  private readonly cameraPos = new THREE.Vector3(...CAMERA_PRESETS.cv_view.pos);
  private readonly baseQuat = new THREE.Quaternion();
  private readonly tiltQuat = new THREE.Quaternion();
  private readonly tiltEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  private readonly onClose: () => void;
  private readonly onOpenFull?: () => void;

  private visible = false;
  private revealProgress = 0;
  private elapsedSeconds = 0;
  private disposed = false;

  private readonly onOpenFullClickBound: (e: MouseEvent) => void;
  private readonly onCloseClickBound: (e: MouseEvent) => void;
  private readonly onFrameClickBound: (e: MouseEvent) => void;
  private readonly onBackdropClickBound: (e: MouseEvent) => void;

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

    const inner = document.createElement('div');
    inner.className = 'cv-inner';

    const header = document.createElement('div');
    header.className = 'cv-header';

    const title = document.createElement('span');
    title.className = 'cv-title';
    title.textContent = 'lindell.me — CV';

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
    this.iframeElement.src = LIVE_CV_URL;
    this.iframeElement.title = 'Johan Lindell CV';
    this.iframeElement.loading = 'eager';

    body.appendChild(this.iframeElement);
    inner.append(header, body);
    this.frameElement.appendChild(inner);

    this.cssScene = new THREE.Scene();
    this.cssObject = new CSS3DObject(this.frameElement);
    this.cssObject.position.copy(this.anchorPos);
    this.cssScene.add(this.cssObject);

    // Orient the floating frame to face the cv_view camera
    const helperObj = new THREE.Object3D();
    helperObj.position.copy(this.anchorPos);
    helperObj.lookAt(this.cameraPos);
    this.baseQuat.copy(helperObj.quaternion);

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

    this.openFullBtn.addEventListener('click', this.onOpenFullClickBound);
    this.closeBtn.addEventListener('click', this.onCloseClickBound);
    this.frameElement.addEventListener('click', this.onFrameClickBound);
    this.rootElement.addEventListener('click', this.onBackdropClickBound);

    this.applyResponsiveScale(opts.width, opts.height);
    this.syncVisibilityDom();
    this.updateTransform();
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public setVisible(nextVisible: boolean, immediate = false): void {
    if (this.disposed) return;
    this.visible = nextVisible;
    if (immediate || prefersReducedMotion()) {
      this.revealProgress = nextVisible ? 1 : 0;
    }
    this.syncVisibilityDom();
    this.updateTransform();
  }

  private syncVisibilityDom(): void {
    const active = this.visible || this.revealProgress > 0.01;
    this.rootElement.style.pointerEvents = this.visible ? 'auto' : 'none';
    this.rootElement.setAttribute('aria-hidden', String(!this.visible));
    this.frameElement.style.visibility = active ? 'visible' : 'hidden';
    this.frameElement.style.pointerEvents = this.visible ? 'auto' : 'none';
    this.frameElement.setAttribute('aria-hidden', String(!active));
    this.frameElement.style.opacity = this.revealProgress.toFixed(3);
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
    } else {
      const speed = this.visible ? 3.2 : 4.5;
      if (dtSeconds > 0) {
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
    const bobY = reduced ? 0 : Math.sin(this.elapsedSeconds * loopOmega) * 0.025;
    const riseOffset = reduced ? 0 : (1 - this.revealProgress) * -0.1;

    this.cssObject.position.set(
      this.anchorPos.x,
      this.anchorPos.y + bobY + riseOffset,
      this.anchorPos.z
    );

    // Subtle floating perspective tilt matching concepts/cv_floating_view.png + gentle breathing oscillation
    const yawTilt = THREE.MathUtils.degToRad(
      reduced ? 2.2 : 2.2 + Math.sin(this.elapsedSeconds * loopOmega * 0.5) * 0.4
    );
    const pitchTilt = THREE.MathUtils.degToRad(
      reduced ? -0.45 : -0.45 + Math.cos(this.elapsedSeconds * loopOmega * 0.5) * 0.3
    );
    const rollTilt = THREE.MathUtils.degToRad(
      reduced ? 0.35 : 0.35 + Math.sin(this.elapsedSeconds * loopOmega) * 0.25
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
    if (this.rootElement.parentElement) {
      this.rootElement.parentElement.removeChild(this.rootElement);
    }
  }
}
