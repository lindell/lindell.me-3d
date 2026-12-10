export interface TouchOrbitGestureOptions {
  canvasEl: HTMLCanvasElement;
  isTerminalMode: () => boolean;
  isOrbitMode: () => boolean;
  getOrbitDistance: () => number;
  onDragPeek: (progress01: number, yawSign: number) => void;
  onCancelPeek: () => void;
  onSnapToOrbit: (yawSign: number) => void;
  onSnapToTerminal: () => void;
}

const SINGLE_DRAG_LOCK_PX = 10;
const FLICK_MIN_DIST_PX = 68;
const FLICK_MIN_VEL_PX_S = 380;
const PINCH_OUT_SCALE_TRIGGER = 0.76;
const PINCH_OUT_DELTA_PX = 48;
const PINCH_IN_DELTA_PX = 55;
const PINCH_IN_SCALE_TRIGGER = 1.35;
const PINCH_IN_NEAR_SCALE_TRIGGER = 1.18;
const PINCH_IN_NEAR_DISTANCE = 2.45;

type GestureState = 'idle' | 'pending_single' | 'drag_peek' | 'pinch_out' | 'orbit_pinch_in';

function touchDistance(a: Touch, b: Touch): number {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

/**
 * Touch gesture controller for natural mobile world exploration without HUD buttons:
 * - Single-finger horizontal drag in `TERMINAL` mode resists/pulls slowly at first,
 *   then snaps smoothly out into full 360° `ORBIT` overview past the breakaway threshold
 *   (or springs gently back to `TERMINAL` if released early).
 * - Two-finger pinch-out in `TERMINAL` pulls back resistively and snaps to `ORBIT`.
 * - Two-finger pinch-in in `ORBIT` glides smoothly back to zoomed-in `TERMINAL`.
 */
export class TouchOrbitGesture {
  private readonly opts: TouchOrbitGestureOptions;

  private state: GestureState = 'idle';
  private trackedTouchId: number | null = null;
  private startX = 0;
  private startY = 0;
  private lastX = 0;
  private lastTimeMs = 0;
  private velX = 0;
  private pinchStartDist = 0;
  private hasSnapped = false;
  private disposed = false;

  private readonly onTouchStartBound: (e: TouchEvent) => void;
  private readonly onTouchMoveBound: (e: TouchEvent) => void;
  private readonly onTouchEndBound: (e: TouchEvent) => void;

  constructor(opts: TouchOrbitGestureOptions) {
    this.opts = opts;

    this.onTouchStartBound = (e: TouchEvent) => {
      if (this.disposed) return;

      if (e.touches.length === 2) {
        if (this.state === 'drag_peek') {
          this.opts.onCancelPeek();
        }
        this.trackedTouchId = null;
        this.hasSnapped = false;
        this.pinchStartDist = touchDistance(e.touches[0], e.touches[1]);

        if (this.opts.isTerminalMode()) {
          this.state = 'pinch_out';
        } else if (this.opts.isOrbitMode()) {
          this.state = 'orbit_pinch_in';
        } else {
          this.state = 'idle';
        }
        return;
      }

      if (e.touches.length === 1 && !this.hasSnapped && this.opts.isTerminalMode()) {
        const t = e.touches[0];
        this.state = 'pending_single';
        this.trackedTouchId = t.identifier;
        this.startX = t.clientX;
        this.startY = t.clientY;
        this.lastX = t.clientX;
        this.lastTimeMs = performance.now();
        this.velX = 0;
        return;
      }

      if (e.touches.length > 2) {
        this.cancelActivePeek();
        this.state = 'idle';
      }
    };

    this.onTouchMoveBound = (e: TouchEvent) => {
      if (this.disposed || this.hasSnapped || this.state === 'idle') return;

      if (this.state === 'pinch_out') {
        if (!this.opts.isTerminalMode() || e.touches.length !== 2) {
          this.cancelActivePeek();
          this.state = 'idle';
          return;
        }
        if (e.cancelable) e.preventDefault();
        const dist = touchDistance(e.touches[0], e.touches[1]);
        const startDist = Math.max(1, this.pinchStartDist);
        const scale = dist / startDist;
        const deltaPx = startDist - dist;

        if (scale < 1) {
          const progressByScale = (1 - scale) / (1 - PINCH_OUT_SCALE_TRIGGER);
          const progressByPx = deltaPx / PINCH_OUT_DELTA_PX;
          const raw = Math.min(1, Math.max(0, Math.max(progressByScale, progressByPx)));
          this.opts.onDragPeek(raw, 0);
          if (scale <= PINCH_OUT_SCALE_TRIGGER || deltaPx >= PINCH_OUT_DELTA_PX) {
            this.hasSnapped = true;
            this.state = 'idle';
            this.opts.onSnapToOrbit(0);
          }
        } else {
          this.opts.onDragPeek(0, 0);
        }
        return;
      }

      if (this.state === 'orbit_pinch_in') {
        if (!this.opts.isOrbitMode() || e.touches.length !== 2) {
          this.state = 'idle';
          return;
        }
        const dist = touchDistance(e.touches[0], e.touches[1]);
        const startDist = Math.max(1, this.pinchStartDist);
        const scale = dist / startDist;
        const deltaPx = dist - startDist;
        const nearMonitor = this.opts.getOrbitDistance() <= PINCH_IN_NEAR_DISTANCE;

        if (
          deltaPx >= PINCH_IN_DELTA_PX &&
          (scale >= PINCH_IN_SCALE_TRIGGER || (nearMonitor && scale >= PINCH_IN_NEAR_SCALE_TRIGGER))
        ) {
          this.hasSnapped = true;
          this.state = 'idle';
          this.opts.onSnapToTerminal();
        }
        return;
      }

      if (this.state === 'pending_single' || this.state === 'drag_peek') {
        if (!this.opts.isTerminalMode() || e.touches.length !== 1) {
          this.cancelActivePeek();
          this.state = 'idle';
          return;
        }

        const t = this.findTrackedTouch(e.touches) ?? e.touches[0];
        const dx = t.clientX - this.startX;
        const dy = t.clientY - this.startY;
        const now = performance.now();

        if (this.state === 'pending_single') {
          if (Math.hypot(dx, dy) < SINGLE_DRAG_LOCK_PX) {
            return;
          }
          // Vertical-dominant swipe belongs to terminal scrollback in InputController.
          if (Math.abs(dy) >= Math.abs(dx)) {
            this.state = 'idle';
            this.trackedTouchId = null;
            return;
          }
          this.state = 'drag_peek';
        }

        if (e.cancelable) e.preventDefault();

        const dtMs = now - this.lastTimeMs;
        if (dtMs > 0 && dtMs < 160) {
          const instantVel = ((t.clientX - this.lastX) / dtMs) * 1000;
          this.velX = this.velX * 0.4 + instantVel * 0.6;
        } else if (dtMs >= 160) {
          this.velX = 0;
        }
        this.lastX = t.clientX;
        this.lastTimeMs = now;

        const snapThresholdPx = this.getSnapThresholdPx();
        const raw = Math.min(1, Math.abs(dx) / snapThresholdPx);
        const yawSign = dx >= 0 ? 1 : -1;
        this.opts.onDragPeek(raw, yawSign);

        if (raw >= 1) {
          this.hasSnapped = true;
          this.state = 'idle';
          this.trackedTouchId = null;
          this.opts.onSnapToOrbit(yawSign);
        }
      }
    };

    this.onTouchEndBound = (e: TouchEvent) => {
      if (this.disposed) return;

      if (this.state === 'drag_peek' && !this.hasSnapped) {
        const dx = this.lastX - this.startX;
        const staleMs = performance.now() - this.lastTimeMs;
        const canFlickSnap =
          e.type === 'touchend' &&
          staleMs <= 90 &&
          Math.abs(dx) >= FLICK_MIN_DIST_PX &&
          Math.abs(this.velX) >= FLICK_MIN_VEL_PX_S &&
          Math.sign(this.velX) === Math.sign(dx);

        this.state = 'idle';
        this.trackedTouchId = null;

        if (canFlickSnap && this.opts.isTerminalMode()) {
          this.hasSnapped = true;
          this.opts.onSnapToOrbit(dx >= 0 ? 1 : -1);
        } else {
          this.opts.onCancelPeek();
        }
      } else if (this.state === 'pinch_out' && e.touches.length < 2) {
        this.state = 'idle';
        if (!this.hasSnapped) {
          this.opts.onCancelPeek();
        }
      } else if (this.state === 'orbit_pinch_in' && e.touches.length < 2) {
        this.state = 'idle';
      } else if (this.state === 'pending_single' && e.touches.length === 0) {
        this.state = 'idle';
        this.trackedTouchId = null;
      }

      if (e.touches.length === 0) {
        this.hasSnapped = false;
        this.trackedTouchId = null;
      }
    };

    this.opts.canvasEl.addEventListener('touchstart', this.onTouchStartBound, { passive: true });
    this.opts.canvasEl.addEventListener('touchmove', this.onTouchMoveBound, { passive: false });
    this.opts.canvasEl.addEventListener('touchend', this.onTouchEndBound, { passive: true });
    this.opts.canvasEl.addEventListener('touchcancel', this.onTouchEndBound, { passive: true });
  }

  private getSnapThresholdPx(): number {
    const vw = Math.max(320, window.innerWidth || 390);
    return Math.min(115, Math.max(88, vw * 0.28));
  }

  private findTrackedTouch(touches: TouchList): Touch | null {
    if (this.trackedTouchId === null) return null;
    for (let i = 0; i < touches.length; i++) {
      if (touches[i].identifier === this.trackedTouchId) {
        return touches[i];
      }
    }
    return null;
  }

  private cancelActivePeek(): void {
    if (this.state === 'drag_peek' || this.state === 'pinch_out') {
      this.opts.onCancelPeek();
    }
  }

  public isClaimingTouch(): boolean {
    return this.state === 'drag_peek' || this.state === 'pinch_out';
  }

  public reset(): void {
    this.cancelActivePeek();
    this.state = 'idle';
    this.trackedTouchId = null;
    this.velX = 0;
    this.hasSnapped = false;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.state = 'idle';
    this.opts.canvasEl.removeEventListener('touchstart', this.onTouchStartBound);
    this.opts.canvasEl.removeEventListener('touchmove', this.onTouchMoveBound);
    this.opts.canvasEl.removeEventListener('touchend', this.onTouchEndBound);
    this.opts.canvasEl.removeEventListener('touchcancel', this.onTouchEndBound);
  }
}
