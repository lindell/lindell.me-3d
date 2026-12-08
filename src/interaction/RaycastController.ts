import * as THREE from 'three';

export interface RaycastControllerOptions {
  canvasEl: HTMLCanvasElement;
  camera: THREE.Camera;
  getHitTargets: () => readonly THREE.Object3D[];
  isOrbitMode: () => boolean;
  onMonitorClick: () => void;
}

const CLICK_DRAG_THRESHOLD_PX = 6;

/**
 * Handles CRT monitor hover cursor feedback (`pointer`) and raycast click-to-return
 * from `ORBIT` mode back to `TERMINAL` mode, ignoring OrbitControls drag gestures.
 */
export class RaycastController {
  private readonly opts: RaycastControllerOptions;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private downX = 0;
  private downY = 0;
  private pointerDownActive = false;
  private disposed = false;

  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;

  constructor(opts: RaycastControllerOptions) {
    this.opts = opts;

    this.onPointerMoveBound = (e: PointerEvent) => {
      if (this.disposed || !this.opts.isOrbitMode()) {
        if (this.opts.canvasEl.style.cursor !== '') {
          this.opts.canvasEl.style.cursor = '';
        }
        return;
      }
      const hit = this.raycastMonitor(e.clientX, e.clientY);
      this.opts.canvasEl.style.cursor = hit ? 'pointer' : 'grab';
    };

    this.onPointerDownBound = (e: PointerEvent) => {
      if (this.disposed || !this.opts.isOrbitMode()) {
        this.pointerDownActive = false;
        return;
      }
      if (e.button !== 0) return;
      this.pointerDownActive = true;
      this.downX = e.clientX;
      this.downY = e.clientY;
    };

    this.onPointerUpBound = (e: PointerEvent) => {
      if (this.disposed || !this.pointerDownActive) return;
      this.pointerDownActive = false;
      if (!this.opts.isOrbitMode()) return;

      const dist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
      if (dist > CLICK_DRAG_THRESHOLD_PX) return;

      if (this.raycastMonitor(e.clientX, e.clientY)) {
        this.opts.canvasEl.style.cursor = '';
        this.opts.onMonitorClick();
      }
    };

    this.opts.canvasEl.addEventListener('pointermove', this.onPointerMoveBound);
    this.opts.canvasEl.addEventListener('pointerdown', this.onPointerDownBound);
    this.opts.canvasEl.addEventListener('pointerup', this.onPointerUpBound);
  }

  private raycastMonitor(clientX: number, clientY: number): boolean {
    const targets = this.opts.getHitTargets();
    if (targets.length === 0) return false;

    const rect = this.opts.canvasEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.opts.camera);
    const hits = this.raycaster.intersectObjects(targets as THREE.Object3D[], false);
    return hits.length > 0;
  }

  public resetCursor(): void {
    this.opts.canvasEl.style.cursor = '';
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resetCursor();
    this.opts.canvasEl.removeEventListener('pointermove', this.onPointerMoveBound);
    this.opts.canvasEl.removeEventListener('pointerdown', this.onPointerDownBound);
    this.opts.canvasEl.removeEventListener('pointerup', this.onPointerUpBound);
  }
}
