import * as THREE from 'three';
import { prefersReducedMotion } from './motionPreference';

export type SpeakerLedState = 'red' | 'green';

const ANGLE_OFF_DEG = 145;
const ANGLE_ON_DEG = -45;

const TURN_DURATION_SEC = 0.32;
const RECOIL_DURATION_SEC = 0.16;
const RECOIL_DEPTH_M = 0.0045;
const RECOIL_PEAK_NORM = 0.25 * Math.pow(0.75, 3); // peak at u = 0.25 (t = 0.04s)

const LED_TRANSITION_DURATION_SEC = 0.18;
const FLASH_START_SEC = 0.08;
const FLASH_END_SEC = 0.22;
const FLASH_EMISSIVE_BOOST = 1.15;
const FLASH_HALO_SCALE_BOOST = 0.28;

const HOVER_EMISSIVE_BOOST = 0.28;
const HOVER_HALO_SCALE = 1.08;

const EASE_BACK_C1 = 2.55;
const EASE_BACK_C3 = EASE_BACK_C1 + 1;

const LOOP_OMEGA = (2 * Math.PI) / 3.0;

const LED_RED_BASE = new THREE.Color('#2B060D');
const LED_RED_EMISSIVE = new THREE.Color('#FF0032');
const HALO_RED_COLOR = new THREE.Color('#FF0A3A');

const LED_GREEN_BASE = new THREE.Color('#021A0D');
const LED_GREEN_EMISSIVE = new THREE.Color('#00FF98');
const HALO_GREEN_COLOR = new THREE.Color('#48FFB2');

function easeOutBack(t: number): number {
  const u = t - 1;
  return 1 + EASE_BACK_C3 * u * u * u + EASE_BACK_C1 * u * u;
}

function easeOutCubic(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

function applySpeakerMaterialTuning(mat: THREE.Material): void {
  if (!(mat instanceof THREE.MeshStandardMaterial)) return;
  if (mat.name === 'Mat_Speaker_Body') {
    mat.color.set('#C6C1B8');
  } else if (mat.name === 'Mat_Speaker_Shaded') {
    mat.color.set('#ABA69E');
  } else if (mat.name === 'Mat_Speaker_BezelDark') {
    mat.color.set('#726E68');
    mat.roughness = 0.68;
    mat.envMapIntensity = 0.24;
  } else if (mat.name === 'Mat_Speaker_Recess') {
    mat.color.set('#1E1629');
    mat.roughness = 0.85;
    mat.envMapIntensity = 0.08;
  }
}

/**
 * Self-contained controller for `retro_speaker.glb`:
 * binds `SpeakerBody`, `SpeakerDial`, and `SpeakerLED`, tunes hardware materials to match
 * `retro_workstation.glb`, attaches an additive `SpeakerLED_Halo`, and drives the
 * mechanical-detent spring-overshoot turn, axial press recoil, hover highlight, and
 * red <-> mint-green LED transitions.
 */
export class SpeakerDialController {
  private readonly root: THREE.Object3D;
  private dialObject: THREE.Object3D | null = null;
  private dialRestZ = 0;

  private ledMaterial: THREE.MeshStandardMaterial | null = null;
  private haloMesh: THREE.Mesh | null = null;
  private haloMaterial: THREE.MeshBasicMaterial | null = null;
  private haloTexture: THREE.CanvasTexture | null = null;

  private readonly hitTargets: THREE.Object3D[] = [];
  private readonly occluderMeshes: THREE.Mesh[] = [];

  private audioOn = false;
  private hovered = false;
  private focused = false;
  private disposed = false;

  private currentAngleDeg = ANGLE_OFF_DEG;
  private startAngleDeg = ANGLE_OFF_DEG;
  private targetAngleDeg = ANGLE_OFF_DEG;
  private turnElapsed = 0;
  private turnActive = false;

  private recoilElapsed = 0;
  private recoilOffsetZ = 0;
  private recoilStartZ = 0;
  private recoilActive = false;

  private ledElapsed = 0;
  private ledTransitionActive = false;
  private readonly startBaseColor = LED_RED_BASE.clone();
  private readonly targetBaseColor = LED_RED_BASE.clone();
  private readonly liveBaseColor = LED_RED_BASE.clone();

  private readonly startEmissiveColor = LED_RED_EMISSIVE.clone();
  private readonly targetEmissiveColor = LED_RED_EMISSIVE.clone();
  private readonly liveEmissiveColor = LED_RED_EMISSIVE.clone();

  private readonly startHaloColor = HALO_RED_COLOR.clone();
  private readonly targetHaloColor = HALO_RED_COLOR.clone();
  private readonly liveHaloColor = HALO_RED_COLOR.clone();

  private flashElapsed = 0;
  private flashActive = false;
  private lastElapsed = 0;

  constructor(speakerRoot: THREE.Object3D) {
    this.root = speakerRoot;
    this.bindNodes();
    this.attachLedHalo();
    this.setAudioOn(false, true);
  }

  private bindNodes(): void {
    const bodyObj = this.root.getObjectByName('SpeakerBody') ?? null;
    const dialObj = this.root.getObjectByName('SpeakerDial') ?? null;
    const ledObj = this.root.getObjectByName('SpeakerLED') ?? null;

    this.dialObject = dialObj;
    if (dialObj) {
      this.dialRestZ = dialObj.position.z;
    }

    const collectMeshes = (node: THREE.Object3D | null, isLed: boolean): void => {
      if (!node) return;
      node.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        this.hitTargets.push(obj);
        if (!isLed) {
          this.occluderMeshes.push(obj);
        }
        obj.castShadow = !isLed;
        obj.receiveShadow = true;

        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat) continue;
          applySpeakerMaterialTuning(mat);
          if (isLed && mat instanceof THREE.MeshStandardMaterial) {
            this.ledMaterial = mat;
            mat.roughness = 0.28;
            mat.envMapIntensity = 0.15;
            mat.toneMapped = false;
          }
        }
      });
    };

    collectMeshes(bodyObj, false);
    collectMeshes(dialObj, false);
    collectMeshes(ledObj, true);

    // Fallback in case GLTF exporter wrapped nodes unexpectedly
    if (this.hitTargets.length === 0) {
      this.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          this.hitTargets.push(obj);
        }
      });
    }
  }

  private attachLedHalo(): void {
    const ledObj = this.root.getObjectByName('SpeakerLED');
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 32;
    haloCanvas.height = 32;
    const ctx = haloCanvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.25, 'rgba(255, 255, 255, 0.78)');
      grad.addColorStop(0.50, 'rgba(255, 255, 255, 0.30)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 32, 32);
    }

    this.haloTexture = new THREE.CanvasTexture(haloCanvas);
    this.haloTexture.colorSpace = THREE.SRGBColorSpace;

    this.haloMaterial = new THREE.MeshBasicMaterial({
      map: this.haloTexture,
      color: HALO_RED_COLOR.clone(),
      transparent: true,
      opacity: 0.90,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    const haloGeo = new THREE.PlaneGeometry(0.044, 0.044);
    this.haloMesh = new THREE.Mesh(haloGeo, this.haloMaterial);
    this.haloMesh.name = 'SpeakerLED_Halo';
    if (ledObj) {
      this.haloMesh.position.set(
        ledObj.position.x,
        ledObj.position.y,
        ledObj.position.z + 0.0042
      );
    } else {
      this.haloMesh.position.set(0.043, 0.092, 0.0802);
    }
    this.haloMesh.castShadow = false;
    this.haloMesh.receiveShadow = false;
    this.root.add(this.haloMesh);
  }

  public getHitTargets(): readonly THREE.Object3D[] {
    return this.hitTargets;
  }

  public getOccluderMeshes(): readonly THREE.Mesh[] {
    return this.occluderMeshes;
  }

  public getAngleDeg(): number {
    return this.currentAngleDeg;
  }

  public getLedState(): SpeakerLedState {
    return this.audioOn ? 'green' : 'red';
  }

  public isTransitioning(): boolean {
    return this.turnActive || this.recoilActive || this.ledTransitionActive || this.flashActive;
  }

  public setHovered(hovered: boolean): void {
    if (this.disposed || this.hovered === hovered) return;
    this.hovered = hovered;
    this.applyVisuals(this.lastElapsed);
  }

  public setFocused(focused: boolean): void {
    if (this.disposed || this.focused === focused) return;
    this.focused = focused;
    this.applyVisuals(this.lastElapsed);
  }

  public setAudioOn(on: boolean, instant = false): void {
    if (this.disposed) return;

    const targetDeg = on ? ANGLE_ON_DEG : ANGLE_OFF_DEG;
    const nextBase = on ? LED_GREEN_BASE : LED_RED_BASE;
    const nextEmissive = on ? LED_GREEN_EMISSIVE : LED_RED_EMISSIVE;
    const nextHalo = on ? HALO_GREEN_COLOR : HALO_RED_COLOR;

    const snap = instant || prefersReducedMotion();
    this.audioOn = on;

    if (snap) {
      this.currentAngleDeg = targetDeg;
      this.startAngleDeg = targetDeg;
      this.targetAngleDeg = targetDeg;
      this.turnElapsed = 0;
      this.turnActive = false;

      this.recoilElapsed = 0;
      this.recoilOffsetZ = 0;
      this.recoilStartZ = 0;
      this.recoilActive = false;

      this.ledElapsed = 0;
      this.ledTransitionActive = false;
      this.startBaseColor.copy(nextBase);
      this.targetBaseColor.copy(nextBase);
      this.liveBaseColor.copy(nextBase);

      this.startEmissiveColor.copy(nextEmissive);
      this.targetEmissiveColor.copy(nextEmissive);
      this.liveEmissiveColor.copy(nextEmissive);

      this.startHaloColor.copy(nextHalo);
      this.targetHaloColor.copy(nextHalo);
      this.liveHaloColor.copy(nextHalo);

      this.flashElapsed = 0;
      this.flashActive = false;

      this.applyVisuals(this.lastElapsed);
      return;
    }

    this.startAngleDeg = this.currentAngleDeg;
    this.targetAngleDeg = targetDeg;
    this.turnElapsed = 0;
    this.turnActive = true;

    this.recoilElapsed = 0;
    this.recoilStartZ = this.recoilOffsetZ;
    this.recoilActive = true;

    this.startBaseColor.copy(this.liveBaseColor);
    this.targetBaseColor.copy(nextBase);
    this.startEmissiveColor.copy(this.liveEmissiveColor);
    this.targetEmissiveColor.copy(nextEmissive);
    this.startHaloColor.copy(this.liveHaloColor);
    this.targetHaloColor.copy(nextHalo);
    this.ledElapsed = 0;
    this.ledTransitionActive = true;

    this.flashElapsed = 0;
    this.flashActive = true;

    this.applyVisuals(this.lastElapsed);
  }

  public update(dtSeconds: number, elapsedSeconds: number): void {
    if (this.disposed) return;

    const dt = Number.isFinite(dtSeconds) ? Math.max(0, dtSeconds) : 0;
    const safeElapsed = Number.isFinite(elapsedSeconds) ? elapsedSeconds : this.lastElapsed;
    this.lastElapsed = safeElapsed;

    if (prefersReducedMotion()) {
      if (this.isTransitioning()) {
        this.setAudioOn(this.audioOn, true);
      } else {
        this.applyVisuals(0);
      }
      return;
    }

    if (this.turnActive) {
      this.turnElapsed += dt;
      if (this.turnElapsed >= TURN_DURATION_SEC) {
        this.currentAngleDeg = this.targetAngleDeg;
        this.turnActive = false;
      } else {
        const u = this.turnElapsed / TURN_DURATION_SEC;
        this.currentAngleDeg =
          this.startAngleDeg + (this.targetAngleDeg - this.startAngleDeg) * easeOutBack(u);
      }
    }

    if (this.recoilActive) {
      this.recoilElapsed += dt;
      if (this.recoilElapsed >= RECOIL_DURATION_SEC) {
        this.recoilOffsetZ = 0;
        this.recoilStartZ = 0;
        this.recoilActive = false;
      } else {
        const u = this.recoilElapsed / RECOIL_DURATION_SEC;
        const norm = (u * Math.pow(1 - u, 3)) / RECOIL_PEAK_NORM;
        this.recoilOffsetZ = this.recoilStartZ * (1 - u) - RECOIL_DEPTH_M * norm;
      }
    }

    if (this.ledTransitionActive) {
      this.ledElapsed += dt;
      if (this.ledElapsed >= LED_TRANSITION_DURATION_SEC) {
        this.liveBaseColor.copy(this.targetBaseColor);
        this.liveEmissiveColor.copy(this.targetEmissiveColor);
        this.liveHaloColor.copy(this.targetHaloColor);
        this.ledTransitionActive = false;
      } else {
        const p = this.ledElapsed / LED_TRANSITION_DURATION_SEC;
        const eased = easeOutCubic(p);
        this.liveBaseColor.copy(this.startBaseColor).lerp(this.targetBaseColor, eased);
        this.liveEmissiveColor.copy(this.startEmissiveColor).lerp(this.targetEmissiveColor, eased);
        this.liveHaloColor.copy(this.startHaloColor).lerp(this.targetHaloColor, eased);
      }
    }

    if (this.flashActive) {
      this.flashElapsed += dt;
      if (this.flashElapsed >= FLASH_END_SEC) {
        this.flashActive = false;
      }
    }

    this.applyVisuals(safeElapsed);
  }

  private applyVisuals(elapsedSeconds: number): void {
    const reduced = prefersReducedMotion();
    const animTime = reduced ? 0 : elapsedSeconds;

    if (this.dialObject) {
      this.dialObject.rotation.z = THREE.MathUtils.degToRad(this.currentAngleDeg);
      this.dialObject.position.z = this.dialRestZ + (reduced ? 0 : this.recoilOffsetZ);
    }

    let flashBell = 0;
    if (!reduced && this.flashActive && this.flashElapsed >= FLASH_START_SEC) {
      const span = FLASH_END_SEC - FLASH_START_SEC;
      const u = THREE.MathUtils.clamp((this.flashElapsed - FLASH_START_SEC) / span, 0, 1);
      flashBell = Math.sin(Math.PI * u);
    }

    const isHighlighted = this.hovered || this.focused;
    const hoverBoost = isHighlighted ? HOVER_EMISSIVE_BOOST : 0;
    const harmonicPulse =
      this.audioOn && !reduced ? Math.sin(animTime * LOOP_OMEGA * 2.0) : 0;

    const baseIntensity = this.audioOn ? 1.50 : 1.70;
    const emissiveIntensity =
      baseIntensity + harmonicPulse * 0.35 + flashBell * FLASH_EMISSIVE_BOOST + hoverBoost;

    if (this.ledMaterial) {
      this.ledMaterial.color.copy(this.liveBaseColor);
      this.ledMaterial.emissive.copy(this.liveEmissiveColor);
      this.ledMaterial.emissiveIntensity = emissiveIntensity;
    }

    if (this.haloMaterial && this.haloMesh) {
      this.haloMaterial.color.copy(this.liveHaloColor);
      const baseOpacity = this.audioOn
        ? 0.88 + harmonicPulse * 0.12
        : 0.90;
      this.haloMaterial.opacity = Math.min(1.0, baseOpacity + flashBell * 0.15);

      const scale =
        (1.0 + flashBell * FLASH_HALO_SCALE_BOOST) * (isHighlighted ? HOVER_HALO_SCALE : 1.0);
      this.haloMesh.scale.setScalar(scale);
    }
  }

  public reset(): void {
    if (this.disposed) return;
    this.hovered = false;
    this.focused = false;
    this.lastElapsed = 0;
    this.setAudioOn(false, true);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.hitTargets.length = 0;
    this.occluderMeshes.length = 0;

    if (this.haloMesh) {
      if (this.haloMesh.parent) {
        this.haloMesh.parent.remove(this.haloMesh);
      }
      this.haloMesh.geometry.dispose();
      this.haloMesh = null;
    }
    if (this.haloMaterial) {
      this.haloMaterial.dispose();
      this.haloMaterial = null;
    }
    if (this.haloTexture) {
      this.haloTexture.dispose();
      this.haloTexture = null;
    }
    this.dialObject = null;
    this.ledMaterial = null;
  }
}
