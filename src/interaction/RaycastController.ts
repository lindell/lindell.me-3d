import * as THREE from 'three';

export interface RaycastControllerOptions {
  canvasEl: HTMLCanvasElement;
  camera: THREE.Camera;
  getHitTargets: () => readonly THREE.Object3D[];
  getScreenTarget: () => THREE.Object3D | null;
  getKeyboardHitTargets: () => readonly THREE.Object3D[];
  getSpeakerHitTargets: () => readonly THREE.Object3D[];
  isOrbitMode: () => boolean;
  isTerminalMode: () => boolean;
  onMonitorClick: (isTouch: boolean) => void;
  onOrbitKeyboardClick: (isTouch: boolean) => void;
  onScreenHover: (u: number, v: number) => boolean;
  onScreenHoverLeave: () => void;
  onScreenClick: (u: number, v: number, isTouch: boolean) => void;
  onKeyboardClick: (isTouch: boolean) => void;
  onSpeakerHoverChange: (hovered: boolean) => void;
  onSpeakerClick: (isTouch: boolean) => void;
  onBackgroundClick: (isTouch: boolean) => void;
}

const CLICK_DRAG_THRESHOLD_PX = 6;
const TOUCH_DRAG_THRESHOLD_PX = 12;

/**
 * Unified 3D raycast interaction controller:
 * - Priority 1 (in `TERMINAL` and `ORBIT` modes): 3D `retro_speaker` hover/click/tap.
 * - In `ORBIT` mode: CRT monitor & keyboard hover (`pointer` vs `grab`) and click-to-return.
 * - In `TERMINAL` mode: CRT screen UV hover/click for clickable terminal items,
 *   3D `MechanicalKeyboard` hover/click/tap (opening the onscreen keyboard on mobile),
 *   and background click/tap handling.
 */
export class RaycastController {
  private readonly opts: RaycastControllerOptions;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private downX = 0;
  private downY = 0;
  private pointerDownActive = false;
  private pointerDragged = false;
  private pointerDownType = '';
  private touchStartX = 0;
  private touchStartY = 0;
  private touchTracking = false;
  private touchDragged = false;
  private lastTouchTapAt = -Infinity;
  private suppressClickUntilMs = -Infinity;
  private speakerHovered = false;
  private disposed = false;

  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerLeaveBound: () => void;
  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;
  private readonly onPointerCancelBound: () => void;
  private readonly onTouchStartBound: (e: TouchEvent) => void;
  private readonly onTouchMoveBound: (e: TouchEvent) => void;
  private readonly onTouchEndBound: (e: TouchEvent) => void;
  private readonly onTouchCancelBound: () => void;
  private readonly onClickBound: (e: MouseEvent) => void;

  constructor(opts: RaycastControllerOptions) {
    this.opts = opts;

    this.onPointerMoveBound = (e: PointerEvent) => {
      if (this.disposed) return;

      if (this.pointerDownActive && !this.pointerDragged) {
        const maxDist =
          this.pointerDownType === 'touch' ? TOUCH_DRAG_THRESHOLD_PX : CLICK_DRAG_THRESHOLD_PX;
        if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > maxDist) {
          this.pointerDragged = true;
          this.suppressClickUntilMs = performance.now() + 400;
        }
      }

      if (this.opts.isOrbitMode()) {
        this.opts.onScreenHoverLeave();
        if (this.raycastSpeaker(e.clientX, e.clientY)) {
          this.setSpeakerHovered(true);
          this.opts.canvasEl.style.cursor = 'pointer';
          return;
        }
        this.setSpeakerHovered(false);
        const hit =
          this.raycastObjects(e.clientX, e.clientY, this.opts.getHitTargets()) !== null ||
          this.raycastObjects(e.clientX, e.clientY, this.opts.getKeyboardHitTargets()) !== null;
        this.opts.canvasEl.style.cursor = hit ? 'pointer' : 'grab';
        return;
      }

      if (this.opts.isTerminalMode()) {
        if (e.pointerType === 'touch') return;
        if (this.raycastSpeaker(e.clientX, e.clientY)) {
          this.opts.onScreenHoverLeave();
          this.setSpeakerHovered(true);
          this.opts.canvasEl.style.cursor = 'pointer';
          return;
        }
        this.setSpeakerHovered(false);
        const screenHit = this.raycastScreen(e.clientX, e.clientY);
        if (screenHit && screenHit.uv) {
          const hoveredItem = this.opts.onScreenHover(screenHit.uv.x, screenHit.uv.y);
          this.opts.canvasEl.style.cursor = hoveredItem ? 'pointer' : '';
          return;
        }
        this.opts.onScreenHoverLeave();
        const kbHit = this.raycastObjects(e.clientX, e.clientY, this.opts.getKeyboardHitTargets());
        this.opts.canvasEl.style.cursor = kbHit ? 'pointer' : '';
        return;
      }

      this.setSpeakerHovered(false);
      this.opts.onScreenHoverLeave();
      if (this.opts.canvasEl.style.cursor !== '') {
        this.opts.canvasEl.style.cursor = '';
      }
    };

    this.onPointerLeaveBound = () => {
      if (this.disposed) return;
      this.setSpeakerHovered(false);
      this.opts.onScreenHoverLeave();
      this.resetCursor();
    };

    this.onPointerDownBound = (e: PointerEvent) => {
      if (this.disposed) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.pointerDownActive = true;
      this.pointerDragged = false;
      this.suppressClickUntilMs = -Infinity;
      this.pointerDownType = e.pointerType;
      this.downX = e.clientX;
      this.downY = e.clientY;
    };

    this.onPointerUpBound = (e: PointerEvent) => {
      if (this.disposed || !this.pointerDownActive) return;
      const pointerType = this.pointerDownType || e.pointerType;
      const isTouch = pointerType === 'touch';
      const maxDist = isTouch ? TOUCH_DRAG_THRESHOLD_PX : CLICK_DRAG_THRESHOLD_PX;
      const dist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
      const dragged = this.pointerDragged || dist > maxDist;

      if (!this.opts.isOrbitMode()) {
        // Terminal clicks are handled synchronously inside the trusted `click` event
        // (ensuring iOS Safari & Android Chrome open the onscreen keyboard reliably).
        if (dragged) {
          this.pointerDownActive = false;
          this.pointerDragged = false;
          this.suppressClickUntilMs = performance.now() + 400;
        }
        return;
      }

      this.pointerDownActive = false;
      this.pointerDragged = false;
      if (dragged) return;

      if (this.raycastSpeaker(e.clientX, e.clientY)) {
        this.opts.onSpeakerClick(isTouch);
        return;
      }

      if (this.raycastObjects(e.clientX, e.clientY, this.opts.getKeyboardHitTargets())) {
        this.resetCursor();
        this.opts.onOrbitKeyboardClick(isTouch);
        return;
      }

      if (this.raycastObjects(e.clientX, e.clientY, this.opts.getHitTargets())) {
        this.resetCursor();
        this.opts.onMonitorClick(isTouch);
      }
    };

    this.onPointerCancelBound = () => {
      if (this.pointerDragged) {
        this.suppressClickUntilMs = performance.now() + 400;
      }
      this.pointerDownActive = false;
      this.pointerDragged = false;
    };

    this.onTouchStartBound = (e: TouchEvent) => {
      if (this.disposed || e.touches.length !== 1) {
        if (e.touches.length > 1) {
          this.touchDragged = true;
          this.suppressClickUntilMs = performance.now() + 400;
        }
        this.touchTracking = false;
        return;
      }
      this.touchTracking = true;
      this.touchDragged = false;
      this.suppressClickUntilMs = -Infinity;
      this.touchStartX = e.touches[0].clientX;
      this.touchStartY = e.touches[0].clientY;
    };

    this.onTouchMoveBound = (e: TouchEvent) => {
      if (this.disposed || !this.touchTracking || this.touchDragged) return;
      if (e.touches.length !== 1) {
        this.touchDragged = true;
        this.suppressClickUntilMs = performance.now() + 400;
        return;
      }
      const touch = e.touches[0];
      if (Math.hypot(touch.clientX - this.touchStartX, touch.clientY - this.touchStartY) > TOUCH_DRAG_THRESHOLD_PX) {
        this.touchDragged = true;
        this.suppressClickUntilMs = performance.now() + 400;
      }
    };

    this.onTouchEndBound = (e: TouchEvent) => {
      if (this.disposed || !this.touchTracking) {
        this.touchTracking = false;
        return;
      }
      this.touchTracking = false;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dist = Math.hypot(touch.clientX - this.touchStartX, touch.clientY - this.touchStartY);
      if (this.touchDragged || dist > TOUCH_DRAG_THRESHOLD_PX) {
        this.suppressClickUntilMs = performance.now() + 400;
      } else {
        this.lastTouchTapAt = performance.now();
      }
    };

    this.onTouchCancelBound = () => {
      if (this.touchDragged) {
        this.suppressClickUntilMs = performance.now() + 400;
      }
      this.touchTracking = false;
      this.touchDragged = false;
    };

    this.onClickBound = (e: MouseEvent) => {
      if (this.disposed || !this.opts.isTerminalMode()) return;

      const now = performance.now();
      if (now <= this.suppressClickUntilMs) {
        this.suppressClickUntilMs = -Infinity;
        this.pointerDownActive = false;
        this.pointerDragged = false;
        return;
      }

      const isTouch =
        this.pointerDownType === 'touch' || now - this.lastTouchTapAt < 500;
      const maxDist = isTouch ? TOUCH_DRAG_THRESHOLD_PX : CLICK_DRAG_THRESHOLD_PX;

      if (this.pointerDownActive) {
        const dist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
        const dragged = this.pointerDragged || dist > maxDist;
        this.pointerDownActive = false;
        this.pointerDragged = false;
        if (dragged) return;
      }

      if (this.raycastSpeaker(e.clientX, e.clientY)) {
        this.opts.onSpeakerClick(isTouch);
        return;
      }

      const screenHit = this.raycastScreen(e.clientX, e.clientY);
      if (screenHit && screenHit.uv) {
        this.opts.onScreenClick(screenHit.uv.x, screenHit.uv.y, isTouch);
        return;
      }

      const kbHit = this.raycastObjects(e.clientX, e.clientY, this.opts.getKeyboardHitTargets());
      if (kbHit) {
        this.opts.onKeyboardClick(isTouch);
        return;
      }

      this.opts.onBackgroundClick(isTouch);
    };

    this.opts.canvasEl.addEventListener('pointermove', this.onPointerMoveBound);
    this.opts.canvasEl.addEventListener('pointerleave', this.onPointerLeaveBound);
    this.opts.canvasEl.addEventListener('pointerdown', this.onPointerDownBound);
    this.opts.canvasEl.addEventListener('pointerup', this.onPointerUpBound);
    this.opts.canvasEl.addEventListener('pointercancel', this.onPointerCancelBound);
    this.opts.canvasEl.addEventListener('touchstart', this.onTouchStartBound, { passive: true });
    this.opts.canvasEl.addEventListener('touchmove', this.onTouchMoveBound, { passive: true });
    this.opts.canvasEl.addEventListener('touchend', this.onTouchEndBound, { passive: true });
    this.opts.canvasEl.addEventListener('touchcancel', this.onTouchCancelBound, { passive: true });
    this.opts.canvasEl.addEventListener('click', this.onClickBound);
  }

  private setSpeakerHovered(next: boolean): void {
    if (next === this.speakerHovered) return;
    this.speakerHovered = next;
    this.opts.onSpeakerHoverChange(next);
  }

  private setRayFromClient(clientX: number, clientY: number): boolean {
    const rect = this.opts.canvasEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.opts.camera);
    return true;
  }

  private raycastSpeaker(clientX: number, clientY: number): THREE.Intersection | null {
    const speakerHit = this.raycastObjects(clientX, clientY, this.opts.getSpeakerHitTargets());
    if (!speakerHit) return null;
    const crtHit = this.raycastObjects(clientX, clientY, this.opts.getHitTargets());
    if (crtHit && crtHit.distance < speakerHit.distance) return null;
    const kbHit = this.raycastObjects(clientX, clientY, this.opts.getKeyboardHitTargets());
    if (kbHit && kbHit.distance < speakerHit.distance) return null;
    return speakerHit;
  }

  private raycastObjects(
    clientX: number,
    clientY: number,
    targets: readonly THREE.Object3D[]
  ): THREE.Intersection | null {
    if (targets.length === 0) return null;
    if (!this.setRayFromClient(clientX, clientY)) return null;
    const hits = this.raycaster.intersectObjects(targets as THREE.Object3D[], false);
    return hits.length > 0 ? hits[0] : null;
  }

  private raycastScreen(clientX: number, clientY: number): THREE.Intersection | null {
    const screenTarget = this.opts.getScreenTarget();
    if (!screenTarget) return null;
    if (!this.setRayFromClient(clientX, clientY)) return null;
    const hits = this.raycaster.intersectObject(screenTarget, false);
    return hits.length > 0 ? hits[0] : null;
  }

  public isPointOverScreen(clientX: number, clientY: number): boolean {
    return this.raycastScreen(clientX, clientY) !== null;
  }

  public resetCursor(): void {
    this.setSpeakerHovered(false);
    this.opts.canvasEl.style.cursor = '';
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resetCursor();
    this.opts.canvasEl.removeEventListener('pointermove', this.onPointerMoveBound);
    this.opts.canvasEl.removeEventListener('pointerleave', this.onPointerLeaveBound);
    this.opts.canvasEl.removeEventListener('pointerdown', this.onPointerDownBound);
    this.opts.canvasEl.removeEventListener('pointerup', this.onPointerUpBound);
    this.opts.canvasEl.removeEventListener('pointercancel', this.onPointerCancelBound);
    this.opts.canvasEl.removeEventListener('touchstart', this.onTouchStartBound);
    this.opts.canvasEl.removeEventListener('touchmove', this.onTouchMoveBound);
    this.opts.canvasEl.removeEventListener('touchend', this.onTouchEndBound);
    this.opts.canvasEl.removeEventListener('touchcancel', this.onTouchCancelBound);
    this.opts.canvasEl.removeEventListener('click', this.onClickBound);
  }
}
