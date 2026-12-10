import * as THREE from 'three';
import { drawPixelGlyph, GLYPH_W } from '../terminal/PixelFont';
import { CameraPreset } from './CameraRig';
import { prefersReducedMotion } from './motionPreference';
import { PixelCrtPass } from './PixelCrtPass';

export type SecretsTrapPhase =
  | 'IDLE'
  | 'DARKENING'
  | 'EYES_WARNING'
  | 'MOUTH_SWALLOW'
  | 'BLACKOUT';

const WARNING_TEXT = 'Are you trying to steal?!';
const DARKENING_END = 2.4;
const EYES_WARNING_END = 6.8;
const JAW_OPEN_DURATION = 0.12;
const LUNGE_DURATION = 0.75;
const BLACKOUT_RAMP_START = EYES_WARNING_END + 0.65;
const BLACKOUT_RAMP_DURATION = 0.15;
const CHOMP_TIME = EYES_WARNING_END + LUNGE_DURATION;
const MOUTH_SWALLOW_END = 7.75;
const BLACKOUT_END = 8.75;
const REBOOT_LIFT_DURATION = 0.45;

const BLINK_TIMES = [3.3, 4.6, 5.8] as const;
const BLINK_SHUT_SEC = 0.07;
const BLINK_HOLD_SEC = 0.04;
const BLINK_OPEN_SEC = 0.07;
const BLINK_TOTAL_SEC = BLINK_SHUT_SEC + BLINK_HOLD_SEC + BLINK_OPEN_SEC;

const THROAT_LIGHT_PEAK = 0.48;

interface NodeRestTransform {
  node: THREE.Object3D;
  position: THREE.Vector3;
  rotation: THREE.Euler;
  scale: THREE.Vector3;
}

export interface SecretsTrapControllerOptions {
  onComplete: () => void;
  onBlink?: (blinkIndex: number) => void;
  onMouthSwell?: () => void;
  onChomp?: () => void;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep01(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(v: number): number {
  const t = clamp01(v);
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

function easeInQuad(v: number): number {
  const t = clamp01(v);
  return t * t;
}

function configureNearestSrgbTexture(tex: THREE.Texture | null): void {
  if (!tex) return;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
}

/**
 * Orchestrates the 8.75s `/tmp/secrets.txt` dark-void guardian Easter egg:
 * isolated void stage, 3 eye blinks, pixel-art crimson warning overlay,
 * articulated jaw lunge, blackout, and clean auto-reboot recovery.
 */
export class SecretsTrapController {
  public readonly voidScene: THREE.Scene;
  public readonly voidCamera: THREE.PerspectiveCamera;

  private readonly onComplete: () => void;
  private readonly onBlink?: (blinkIndex: number) => void;
  private readonly onMouthSwell?: () => void;
  private readonly onChomp?: () => void;
  private readonly throatLight: THREE.PointLight;

  private guardianRoot: THREE.Object3D | null = null;
  private eyeLeft: THREE.Object3D | null = null;
  private eyeRight: THREE.Object3D | null = null;
  private eyelidUpperLeft: THREE.Object3D | null = null;
  private eyelidUpperRight: THREE.Object3D | null = null;
  private eyelidLowerLeft: THREE.Object3D | null = null;
  private eyelidLowerRight: THREE.Object3D | null = null;
  private upperJaw: THREE.Object3D | null = null;
  private lowerJaw: THREE.Object3D | null = null;
  private throatAbyss: THREE.Object3D | null = null;

  private readonly restTransforms: NodeRestTransform[] = [];
  private readonly eyeMaterials: Array<{ mat: THREE.MeshStandardMaterial; baseEmissive: number }> = [];
  private readonly teethMaterials: Array<{ mat: THREE.MeshStandardMaterial; peakEmissive: number }> = [];
  private readonly throatMaterials: Array<{ mat: THREE.MeshStandardMaterial; peakEmissive: number }> = [];

  private warningLayerEl: HTMLElement | null = null;
  private warningCanvasEl: HTMLCanvasElement | null = null;
  private warningSrEl: HTMLElement | null = null;

  private phase: SecretsTrapPhase = 'IDLE';
  private elapsed = 0;
  private rebootLiftRemaining = 0;
  private lastWarningOpacity = -1;
  private lastWarningVisible = false;
  private readonly firedBlinks = [false, false, false];
  private firedMouthSwell = false;
  private firedChomp = false;
  private disposed = false;

  constructor(opts: SecretsTrapControllerOptions) {
    this.onComplete = opts.onComplete;
    this.onBlink = opts.onBlink;
    this.onMouthSwell = opts.onMouthSwell;
    this.onChomp = opts.onChomp;

    this.voidScene = new THREE.Scene();
    this.voidScene.background = new THREE.Color('#05020A');

    this.voidCamera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 50);
    this.voidCamera.position.set(0, 0.235, 3.25);
    this.voidCamera.lookAt(0, 0.235, 0);

    this.throatLight = new THREE.PointLight('#991028', 0, 1.05, 2.0);
    this.throatLight.position.set(0.0, -0.10, -0.38);

    this.bindWarningOverlayDom();
    this.renderWarningCanvas();
  }

  private bindWarningOverlayDom(): void {
    this.warningLayerEl = document.getElementById('secrets-warning-layer');
    const canvas = document.getElementById('secrets-warning-canvas');
    this.warningCanvasEl = canvas instanceof HTMLCanvasElement ? canvas : null;
    this.warningSrEl = this.warningLayerEl?.querySelector('.sr-only') ?? null;
    if (this.warningSrEl) {
      this.warningSrEl.textContent = '';
    }
  }

  private renderWarningCanvas(): void {
    const canvas = this.warningCanvasEl;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const charStep = GLYPH_W + 1; // 6px cell
    const rawW = WARNING_TEXT.length * charStep - 1 + 2; // 151px
    const rawH = 10;

    const scratch = document.createElement('canvas');
    scratch.width = rawW;
    scratch.height = rawH;
    const sCtx = scratch.getContext('2d');
    if (!sCtx) return;

    sCtx.clearRect(0, 0, rawW, rawH);
    for (let i = 0; i < WARNING_TEXT.length; i++) {
      drawPixelGlyph(sCtx, WARNING_TEXT[i], 1 + i * charStep, 1, '#FF2A4B', charStep, 8);
    }

    canvas.width = rawW * 4;
    canvas.height = rawH * 4;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(scratch, 0, 0, canvas.width, canvas.height);

    // Subtle horizontal scanlines matching the world CRT pass
    ctx.fillStyle = 'rgba(5, 2, 10, 0.11)';
    for (let y = 2; y < canvas.height; y += 4) {
      ctx.fillRect(0, y, canvas.width, 1);
    }
  }

  public bindModel(root: THREE.Object3D): void {
    this.guardianRoot = root;
    this.guardianRoot.name = 'SecretsGuardian';
    this.guardianRoot.visible = false;
    this.guardianRoot.position.set(0, 0, 0);
    this.guardianRoot.rotation.set(0, 0, 0);
    this.guardianRoot.scale.set(1, 1, 1);

    this.restTransforms.length = 0;
    this.eyeMaterials.length = 0;
    this.teethMaterials.length = 0;
    this.throatMaterials.length = 0;

    const seenMats = new Set<THREE.Material>();

    root.traverse((obj) => {
      switch (obj.name) {
        case 'EyeLeft':
          this.eyeLeft = obj;
          break;
        case 'EyeRight':
          this.eyeRight = obj;
          break;
        case 'EyelidUpperLeft':
          this.eyelidUpperLeft = obj;
          break;
        case 'EyelidUpperRight':
          this.eyelidUpperRight = obj;
          break;
        case 'EyelidLowerLeft':
          this.eyelidLowerLeft = obj;
          break;
        case 'EyelidLowerRight':
          this.eyelidLowerRight = obj;
          break;
        case 'UpperJaw':
          this.upperJaw = obj;
          break;
        case 'LowerJaw':
          this.lowerJaw = obj;
          break;
        case 'ThroatAbyss':
          this.throatAbyss = obj;
          break;
        default:
          break;
      }

      if (obj !== root && obj.name) {
        this.restTransforms.push({
          node: obj,
          position: obj.position.clone(),
          rotation: obj.rotation.clone(),
          scale: obj.scale.clone(),
        });
      }

      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = false;
      obj.receiveShadow = false;

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || seenMats.has(m)) continue;
        seenMats.add(m);

        if (!(m instanceof THREE.MeshStandardMaterial)) continue;
        if (m.name === 'Mat_Guardian_Eye') {
          configureNearestSrgbTexture(m.map);
          configureNearestSrgbTexture(m.emissiveMap);
          m.toneMapped = false;
          m.emissive.set('#FFFFFF');
          this.eyeMaterials.push({ mat: m, baseEmissive: 1.0 });
        } else if (m.name === 'Mat_Guardian_Shell') {
          m.color.set('#05020A');
          m.emissive.set('#05020A');
          m.emissiveIntensity = 1.0;
          m.roughness = 0.96;
        } else if (m.name === 'Mat_Guardian_Teeth') {
          configureNearestSrgbTexture(m.map);
          configureNearestSrgbTexture(m.emissiveMap);
          m.emissive.set('#BAAEC4');
          m.emissiveIntensity = 0;
          this.teethMaterials.push({ mat: m, peakEmissive: 0.72 });
        } else if (m.name === 'Mat_Guardian_ThroatOuter') {
          m.color.set('#3D0614');
          m.emissive.set('#3D0614');
          m.emissiveIntensity = 0;
          this.throatMaterials.push({ mat: m, peakEmissive: 0.36 });
        } else if (m.name === 'Mat_Guardian_ThroatMid') {
          m.color.set('#1F030A');
          m.emissive.set('#1F030A');
          m.emissiveIntensity = 0;
          this.throatMaterials.push({ mat: m, peakEmissive: 0.16 });
        } else if (m.name === 'Mat_Guardian_ThroatDark') {
          m.color.set('#2B040E');
          m.emissive.set('#2B040E');
          m.emissiveIntensity = 0;
          this.throatMaterials.push({ mat: m, peakEmissive: 0.27 });
        } else if (m.name === 'Mat_Guardian_ThroatAbyss') {
          m.color.set('#000000');
          m.emissive.set('#05020A');
          m.emissiveIntensity = 1.0;
          m.roughness = 0.96;
        }
      }
    });

    this.guardianRoot.add(this.throatLight);
    this.voidScene.add(this.guardianRoot);
    this.restoreRestPose();
  }

  private restoreRestPose(): void {
    for (const entry of this.restTransforms) {
      entry.node.position.copy(entry.position);
      entry.node.rotation.copy(entry.rotation);
      entry.node.scale.copy(entry.scale);
      entry.node.visible = true;
    }
    this.throatLight.intensity = 0;
    this.setEyeGlow(0);
    for (const entry of this.teethMaterials) {
      entry.mat.emissiveIntensity = 0;
    }
    for (const entry of this.throatMaterials) {
      entry.mat.emissiveIntensity = 0;
    }
    if (this.guardianRoot) {
      this.guardianRoot.visible = false;
    }
    this.voidCamera.fov = 42;
    this.voidCamera.updateProjectionMatrix();
  }

  private resetCueFlags(): void {
    this.firedBlinks[0] = false;
    this.firedBlinks[1] = false;
    this.firedBlinks[2] = false;
    this.firedMouthSwell = false;
    this.firedChomp = false;
  }

  private setEyeGlow(factor01: number): void {
    const f = clamp01(factor01);
    for (const entry of this.eyeMaterials) {
      entry.mat.emissiveIntensity = entry.baseEmissive * f;
    }
  }

  private setJawVisibility(visible: boolean): void {
    if (this.upperJaw) this.upperJaw.visible = visible;
    if (this.lowerJaw) this.lowerJaw.visible = visible;
    if (this.throatAbyss) this.throatAbyss.visible = visible;
  }

  private setEyeVisibility(visible: boolean): void {
    if (this.eyeLeft) this.eyeLeft.visible = visible;
    if (this.eyeRight) this.eyeRight.visible = visible;
    if (this.eyelidUpperLeft) this.eyelidUpperLeft.visible = visible;
    if (this.eyelidUpperRight) this.eyelidUpperRight.visible = visible;
    if (this.eyelidLowerLeft) this.eyelidLowerLeft.visible = visible;
    if (this.eyelidLowerRight) this.eyelidLowerRight.visible = visible;
  }

  private applyEyelidBlink(blinkClose01: number): void {
    const upperScaleY = THREE.MathUtils.lerp(1.0, 2.6, blinkClose01);
    const lowerScaleY = THREE.MathUtils.lerp(1.0, 4.6, blinkClose01);

    for (const entry of this.restTransforms) {
      if (entry.node === this.eyelidUpperLeft || entry.node === this.eyelidUpperRight) {
        entry.node.scale.set(entry.scale.x, entry.scale.y * upperScaleY, entry.scale.z);
      } else if (entry.node === this.eyelidLowerLeft || entry.node === this.eyelidLowerRight) {
        entry.node.scale.set(entry.scale.x, entry.scale.y * lowerScaleY, entry.scale.z);
      }
    }
  }

  private applyJawOpen(jawOpen01: number): void {
    const upperAngle = THREE.MathUtils.degToRad(-21) * jawOpen01;
    const lowerAngle = THREE.MathUtils.degToRad(27) * jawOpen01;
    for (const entry of this.restTransforms) {
      if (entry.node === this.upperJaw) {
        entry.node.rotation.x = entry.rotation.x + upperAngle;
      } else if (entry.node === this.lowerJaw) {
        entry.node.rotation.x = entry.rotation.x + lowerAngle;
      }
    }
    this.throatLight.intensity = THROAT_LIGHT_PEAK * jawOpen01;
    for (const entry of this.teethMaterials) {
      entry.mat.emissiveIntensity = entry.peakEmissive * jawOpen01;
    }
    for (const entry of this.throatMaterials) {
      entry.mat.emissiveIntensity = entry.peakEmissive * jawOpen01;
    }
  }

  private computeBlinkAmount(t: number): number {
    for (const start of BLINK_TIMES) {
      const dt = t - start;
      if (dt < 0 || dt > BLINK_TOTAL_SEC) continue;
      if (dt < BLINK_SHUT_SEC) {
        return dt / BLINK_SHUT_SEC;
      }
      if (dt < BLINK_SHUT_SEC + BLINK_HOLD_SEC) {
        return 1.0;
      }
      return 1.0 - (dt - BLINK_SHUT_SEC - BLINK_HOLD_SEC) / BLINK_OPEN_SEC;
    }
    return 0.0;
  }

  private computeWarningOpacity(t: number): number {
    if (t < 3.2 || t >= 6.45) return 0;
    if (t < 3.55) return smoothstep01((t - 3.2) / 0.35);
    if (t < 5.95) return 1;
    return 1 - smoothstep01((t - 5.95) / 0.5);
  }

  private setWarningOverlay(visible: boolean, opacity: number): void {
    if (!this.warningLayerEl) return;
    if (visible !== this.lastWarningVisible) {
      this.lastWarningVisible = visible;
      this.warningLayerEl.classList.toggle('is-visible', visible);
      this.warningLayerEl.setAttribute('aria-hidden', String(!visible));
      if (this.warningSrEl) {
        this.warningSrEl.textContent = visible ? WARNING_TEXT : '';
      }
    }
    const rounded = Number(clamp01(opacity).toFixed(4));
    if (rounded !== this.lastWarningOpacity) {
      this.lastWarningOpacity = rounded;
      this.warningLayerEl.style.opacity = String(rounded);
    }
  }

  public isActive(): boolean {
    return this.phase !== 'IDLE';
  }

  public isVoidOverlayActive(): boolean {
    return (
      this.phase === 'EYES_WARNING' ||
      this.phase === 'MOUTH_SWALLOW' ||
      this.phase === 'BLACKOUT'
    );
  }

  public getPhase(): SecretsTrapPhase {
    return this.phase;
  }

  public getTime(): number {
    return this.elapsed;
  }

  public start(): void {
    if (this.disposed || this.phase !== 'IDLE') return;
    this.phase = 'DARKENING';
    this.elapsed = 0;
    this.rebootLiftRemaining = 0;
    this.resetCueFlags();
    this.restoreRestPose();
    this.setWarningOverlay(false, 0);
    document.body.classList.add('is-secrets-trap');
  }

  public abort(pixelPass: PixelCrtPass): void {
    if (this.phase === 'IDLE' && this.rebootLiftRemaining <= 0) return;
    this.phase = 'IDLE';
    this.elapsed = 0;
    this.rebootLiftRemaining = 0;
    this.resetCueFlags();
    this.restoreRestPose();
    this.setWarningOverlay(false, 0);
    document.body.classList.remove('is-secrets-trap');
    pixelPass.setDarkness(0, 0);
  }

  public reset(pixelPass: PixelCrtPass): void {
    this.abort(pixelPass);
  }

  public setAspect(aspect: number): void {
    this.voidCamera.aspect = aspect;
    this.voidCamera.updateProjectionMatrix();
  }

  public update(
    dtSeconds: number,
    mainCamera: THREE.PerspectiveCamera,
    terminalPreset: CameraPreset,
    pixelPass: PixelCrtPass
  ): void {
    if (this.disposed) return;
    const dt = Math.max(0, dtSeconds);

    if (this.phase === 'IDLE') {
      if (this.rebootLiftRemaining > 0) {
        this.rebootLiftRemaining = Math.max(0, this.rebootLiftRemaining - dt);
        const worldDarkness = smoothstep01(this.rebootLiftRemaining / REBOOT_LIFT_DURATION);
        pixelPass.setDarkness(worldDarkness, 0);
      }
      return;
    }

    this.elapsed += dt;
    const t = this.elapsed;
    const reduced = prefersReducedMotion();
    const isMobile = mainCamera.aspect < 0.85;
    this.voidCamera.aspect = mainCamera.aspect;

    if (t < DARKENING_END) {
      this.phase = 'DARKENING';
      const u = smoothstep01(t / DARKENING_END);
      pixelPass.setDarkness(u, 0);
      if (this.guardianRoot) this.guardianRoot.visible = false;
      this.setWarningOverlay(false, 0);

      // Subtle slow dread creep along Z on the main workstation camera
      const creepZ = reduced ? 0 : -0.08 * u;
      mainCamera.fov = terminalPreset.fov;
      mainCamera.position.set(
        terminalPreset.pos[0],
        terminalPreset.pos[1],
        terminalPreset.pos[2] + creepZ
      );
      mainCamera.lookAt(
        terminalPreset.target[0],
        terminalPreset.target[1],
        terminalPreset.target[2]
      );
      mainCamera.updateProjectionMatrix();
      return;
    }

    if (t < EYES_WARNING_END) {
      this.phase = 'EYES_WARNING';
      pixelPass.setDarkness(1.0, 0.0);

      if (this.guardianRoot) {
        this.guardianRoot.visible = true;
      }
      this.setEyeVisibility(true);
      this.setJawVisibility(false);
      this.applyJawOpen(0);

      const eyeFade = smoothstep01((t - DARKENING_END) / 0.6);
      this.setEyeGlow(eyeFade);

      const driftU = smoothstep01((t - DARKENING_END) / 1.4);
      const startDist = isMobile ? 3.85 : 3.15;
      const holdDist = isMobile ? 3.25 : 2.55;
      const dist = THREE.MathUtils.lerp(startDist, holdDist, driftU);

      this.applyEyelidBlink(this.computeBlinkAmount(t));
      for (let i = 0; i < BLINK_TIMES.length; i++) {
        if (!this.firedBlinks[i] && t >= BLINK_TIMES[i]) {
          this.firedBlinks[i] = true;
          this.onBlink?.(i);
        }
      }

      this.voidCamera.fov = isMobile ? 62 : 42;
      this.voidCamera.position.set(0, 0.235, dist);
      this.voidCamera.lookAt(0, 0.235, 0);
      this.voidCamera.updateProjectionMatrix();

      const warnOpacity = this.computeWarningOpacity(t);
      this.setWarningOverlay(warnOpacity > 0, warnOpacity);
      return;
    }

    if (t < MOUTH_SWALLOW_END) {
      this.phase = 'MOUTH_SWALLOW';
      this.setWarningOverlay(false, 0);

      if (this.guardianRoot) {
        this.guardianRoot.visible = true;
      }
      this.setEyeVisibility(true);
      this.setJawVisibility(true);
      this.setEyeGlow(1.0);
      this.applyEyelidBlink(0);

      if (!this.firedMouthSwell) {
        this.firedMouthSwell = true;
        this.onMouthSwell?.();
      }
      if (!this.firedChomp && t >= CHOMP_TIME) {
        this.firedChomp = true;
        this.onChomp?.();
      }

      const mouthElapsed = t - EYES_WARNING_END;
      const openU = easeOutCubic(mouthElapsed / JAW_OPEN_DURATION);

      let jawOpen = 1.0;
      if (mouthElapsed < JAW_OPEN_DURATION) {
        jawOpen = openU;
      } else if (t >= BLACKOUT_RAMP_START) {
        jawOpen = 1.0 - easeInQuad((t - BLACKOUT_RAMP_START) / (MOUTH_SWALLOW_END - BLACKOUT_RAMP_START));
      }
      this.applyJawOpen(jawOpen);

      // Immediately lunge toward the camera as the jaws snap open (zero pause/hesitation)
      const lungeU = clamp01(mouthElapsed / LUNGE_DURATION);
      const lungeEased = 0.45 * lungeU + 0.55 * lungeU * lungeU;

      const preDist = isMobile ? 3.25 : 2.55;
      const endDist = isMobile ? 0.22 : 0.18;
      const dist = THREE.MathUtils.lerp(preDist, endDist, lungeEased);

      const baseFov = isMobile ? 62 : 42;
      const maxFov = isMobile ? 78 : 58;
      this.voidCamera.fov = reduced ? baseFov : THREE.MathUtils.lerp(baseFov, maxFov, lungeEased);

      const targetCamY = isMobile ? -0.08 : -0.075;
      const camYU = easeOutCubic(mouthElapsed / 0.22);
      const camY = THREE.MathUtils.lerp(0.235, targetCamY, camYU);
      const shakeAmp = reduced ? 0 : 0.015 * lungeEased;
      const shakeX = shakeAmp * Math.sin(t * 53.0);
      const shakeY = shakeAmp * Math.cos(t * 67.0);

      this.voidCamera.position.set(shakeX, camY + shakeY, dist);
      this.voidCamera.lookAt(0, camY, 0);
      this.voidCamera.updateProjectionMatrix();

      const blackout =
        t >= BLACKOUT_RAMP_START
          ? clamp01((t - BLACKOUT_RAMP_START) / BLACKOUT_RAMP_DURATION)
          : 0.0;
      pixelPass.setDarkness(1.0, blackout);
      return;
    }

    if (t < BLACKOUT_END) {
      this.phase = 'BLACKOUT';
      this.setWarningOverlay(false, 0);
      this.restoreRestPose();
      if (this.guardianRoot) this.guardianRoot.visible = false;
      pixelPass.setDarkness(1.0, 1.0);
      return;
    }

    // t >= BLACKOUT_END: natural auto-reboot recovery
    const overshoot = Math.max(0, t - BLACKOUT_END);
    this.phase = 'IDLE';
    this.elapsed = 0;
    this.resetCueFlags();
    this.restoreRestPose();
    this.setWarningOverlay(false, 0);
    document.body.classList.remove('is-secrets-trap');
    if (reduced) {
      this.rebootLiftRemaining = 0;
      pixelPass.setDarkness(0.0, 0.0);
    } else {
      this.rebootLiftRemaining = Math.max(0, REBOOT_LIFT_DURATION - overshoot);
      const liftDarkness =
        this.rebootLiftRemaining > 0
          ? smoothstep01(this.rebootLiftRemaining / REBOOT_LIFT_DURATION)
          : 0;
      pixelPass.setDarkness(liftDarkness, 0.0);
    }
    this.onComplete();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.setWarningOverlay(false, 0);
    document.body.classList.remove('is-secrets-trap');

    if (this.guardianRoot) {
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      const disposedTexs = new Set<THREE.Texture>();

      this.guardianRoot.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat || disposedMats.has(mat)) continue;
          disposedMats.add(mat);
          for (const val of Object.values(mat)) {
            if (val instanceof THREE.Texture && !disposedTexs.has(val)) {
              disposedTexs.add(val);
              val.dispose();
            }
          }
          mat.dispose();
        }
      });

      this.voidScene.remove(this.guardianRoot);
      this.guardianRoot = null;
    }

    this.throatLight.dispose();
    this.restTransforms.length = 0;
    this.eyeMaterials.length = 0;
    this.teethMaterials.length = 0;
    this.throatMaterials.length = 0;
  }
}
