import * as THREE from 'three';
import { prefersReducedMotion } from './motionPreference';

export type CharacterPeekPhase = 'IDLE' | 'LOADING' | 'PEEK_IN' | 'WAVING' | 'PEEK_OUT';

export interface CharacterPeekScreenBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
}

interface NodeBaseTransform {
  node: THREE.Object3D;
  position: THREE.Vector3;
  rotation: THREE.Euler;
  scale: THREE.Vector3;
}

interface CharacterPose {
  posX: number;
  posY: number;
  posZ: number;
  scale: number;
  rotY: number;
  torsoPosYOffset: number;
  torsoRotZ: number;
  headRotZ: number;
  headRotY: number;
  armRightRotZ: number;
  armRightRotY: number;
  armRightRotX: number;
  armRightForearmRotZ: number;
  armRightForearmRotY: number;
  armLeftRotZ: number;
}

const PEEK_IN_DURATION_SEC = 0.42;
const WAVE_DURATION_SEC = 2.4;
const PEEK_OUT_DURATION_SEC = 0.38;
const WAVE_RAMP_IN_SEC = 0.1;

const EASE_BACK_C1 = 1.70158;
const EASE_BACK_C3 = EASE_BACK_C1 + 1.0;

const DESKTOP_HIDDEN_POSE: CharacterPose = {
  posX: -0.08,
  posY: -0.28,
  posZ: -0.768,
  scale: 1.05,
  rotY: 0.0,
  torsoPosYOffset: 0.0,
  torsoRotZ: 0.0,
  headRotZ: 0.0,
  headRotY: 0.0,
  armRightRotZ: 0.0,
  armRightRotY: 0.0,
  armRightRotX: 0.0,
  armRightForearmRotZ: 0.0,
  armRightForearmRotY: 0.0,
  armLeftRotZ: 0.0,
};

const DESKTOP_PEEK_POSE: CharacterPose = {
  posX: -0.615,
  posY: 0.0,
  posZ: -0.768,
  scale: 1.05,
  rotY: 0.16,
  torsoPosYOffset: 0.0,
  torsoRotZ: 0.22,
  headRotZ: 0.04,
  headRotY: 0.04,
  armRightRotZ: -1.44,
  armRightRotY: 0.12,
  armRightRotX: 0.04,
  armRightForearmRotZ: -1.32,
  armRightForearmRotY: 0.0,
  armLeftRotZ: 0.12,
};

const MOBILE_HIDDEN_POSE: CharacterPose = {
  posX: 0.05,
  posY: -0.36,
  posZ: -0.58,
  scale: 0.85,
  rotY: 0.0,
  torsoPosYOffset: 0.0,
  torsoRotZ: 0.0,
  headRotZ: 0.0,
  headRotY: 0.0,
  armRightRotZ: 0.0,
  armRightRotY: 0.0,
  armRightRotX: 0.0,
  armRightForearmRotZ: 0.0,
  armRightForearmRotY: 0.0,
  armLeftRotZ: 0.0,
};

const MOBILE_PEEK_POSE: CharacterPose = {
  posX: 0.05,
  posY: 0.59,
  posZ: -0.58,
  scale: 0.85,
  rotY: 0.04,
  torsoPosYOffset: 0.0,
  torsoRotZ: 0.04,
  headRotZ: 0.03,
  headRotY: 0.0,
  armRightRotZ: -1.28,
  armRightRotY: 0.08,
  armRightRotX: 0.02,
  armRightForearmRotZ: -1.36,
  armRightForearmRotY: 0.04,
  armLeftRotZ: 0.12,
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function easeOutBack(t: number): number {
  const p = clamp01(t);
  const u = p - 1;
  return 1 + EASE_BACK_C3 * u * u * u + EASE_BACK_C1 * u * u;
}

function easeInCubic(t: number): number {
  const p = clamp01(t);
  return p * p * p;
}

function lerpPose(a: CharacterPose, b: CharacterPose, t: number): CharacterPose {
  return {
    posX: THREE.MathUtils.lerp(a.posX, b.posX, t),
    posY: THREE.MathUtils.lerp(a.posY, b.posY, t),
    posZ: THREE.MathUtils.lerp(a.posZ, b.posZ, t),
    scale: THREE.MathUtils.lerp(a.scale, b.scale, t),
    rotY: THREE.MathUtils.lerp(a.rotY, b.rotY, t),
    torsoPosYOffset: THREE.MathUtils.lerp(a.torsoPosYOffset, b.torsoPosYOffset, t),
    torsoRotZ: THREE.MathUtils.lerp(a.torsoRotZ, b.torsoRotZ, t),
    headRotZ: THREE.MathUtils.lerp(a.headRotZ, b.headRotZ, t),
    headRotY: THREE.MathUtils.lerp(a.headRotY, b.headRotY, t),
    armRightRotZ: THREE.MathUtils.lerp(a.armRightRotZ, b.armRightRotZ, t),
    armRightRotY: THREE.MathUtils.lerp(a.armRightRotY, b.armRightRotY, t),
    armRightRotX: THREE.MathUtils.lerp(a.armRightRotX, b.armRightRotX, t),
    armRightForearmRotZ: THREE.MathUtils.lerp(a.armRightForearmRotZ, b.armRightForearmRotZ, t),
    armRightForearmRotY: THREE.MathUtils.lerp(a.armRightForearmRotY, b.armRightForearmRotY, t),
    armLeftRotZ: THREE.MathUtils.lerp(a.armLeftRotZ, b.armLeftRotZ, t),
  };
}

function isObjectOrAncestorNamed(obj: THREE.Object3D, name: string): boolean {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (curr.name === name) return true;
    curr = curr.parent;
  }
  return false;
}

/**
 * Procedural animation controller for lazy-loaded `johan_avatar.glb`.
 * Handles desktop left-of-CRT peek vs. portrait-mobile top-of-CRT peek,
 * `PEEK_IN -> WAVING -> PEEK_OUT` state machine, smooth mid-cycle re-triggers,
 * and `prefers-reduced-motion: reduce`.
 */
export class CharacterPeekController {
  private modelRoot: THREE.Object3D | null = null;
  private avatarRootBase: NodeBaseTransform | null = null;
  private torsoBase: NodeBaseTransform | null = null;
  private headBase: NodeBaseTransform | null = null;
  private armRightBase: NodeBaseTransform | null = null;
  private armRightForearmBase: NodeBaseTransform | null = null;
  private armLeftBase: NodeBaseTransform | null = null;
  private armLeftForearmBase: NodeBaseTransform | null = null;

  private phase: CharacterPeekPhase = 'IDLE';
  private phaseElapsed = 0;
  private waveTime = 0;
  private isMobilePortrait = false;
  private reducedMotionHold = false;
  private disposed = false;

  private currentPose: CharacterPose = { ...DESKTOP_HIDDEN_POSE };
  private outStartPose: CharacterPose = { ...DESKTOP_PEEK_POSE };

  private readonly tmpBox = new THREE.Box3();
  private readonly tmpCorner = new THREE.Vector3();

  /**
   * Binds named joint nodes from `johan_avatar.glb`, caches base local transforms,
   * configures shadow casting (skipping transparent `GlassesLenses`), and starts hidden.
   */
  public bindModel(modelRoot: THREE.Object3D): void {
    this.modelRoot = modelRoot;
    this.modelRoot.position.set(0, 0, 0);
    this.modelRoot.rotation.set(0, 0, 0);
    this.modelRoot.scale.set(1, 1, 1);

    const capture = (name: string, fallback?: THREE.Object3D): NodeBaseTransform | null => {
      const node = modelRoot.getObjectByName(name) ?? fallback ?? null;
      if (!node) return null;
      return {
        node,
        position: node.position.clone(),
        rotation: node.rotation.clone(),
        scale: node.scale.clone(),
      };
    };

    this.avatarRootBase = capture('AvatarRoot', modelRoot);
    this.torsoBase = capture('TorsoPivot');
    this.headBase = capture('HeadPivot');
    this.armRightBase = capture('ArmRightPivot');
    this.armRightForearmBase = capture('ArmRightForearmPivot');
    this.armLeftBase = capture('ArmLeftPivot');
    this.armLeftForearmBase = capture('ArmLeftForearmPivot');

    modelRoot.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const isLens = isObjectOrAncestorNamed(obj, 'GlassesLenses');
      obj.castShadow = !isLens;
      obj.receiveShadow = true;
    });

    this.applyPose(this.getHiddenPose());
    this.modelRoot.visible = false;
    if (this.phase !== 'LOADING') {
      this.phase = 'IDLE';
      this.phaseElapsed = 0;
      this.waveTime = 0;
      this.reducedMotionHold = false;
    }
  }

  public setViewportAspect(aspect: number): void {
    const nextMobile = aspect < 0.85;
    if (nextMobile === this.isMobilePortrait) return;
    this.isMobilePortrait = nextMobile;
    if (this.modelRoot && this.phase !== 'LOADING') {
      this.applyCurrentPhasePose();
    }
  }

  public setLoading(): void {
    if (this.disposed) return;
    if (this.phase === 'IDLE') {
      this.phase = 'LOADING';
      this.phaseElapsed = 0;
      this.waveTime = 0;
    }
  }

  public trigger(): void {
    if (this.disposed || !this.modelRoot) return;

    if (prefersReducedMotion()) {
      this.reducedMotionHold = true;
      this.phase = 'WAVING';
      this.phaseElapsed = 0;
      this.waveTime = 0;
      this.modelRoot.visible = true;
      this.applyPose(this.getPeekPose());
      return;
    }

    this.reducedMotionHold = false;

    if (this.phase === 'WAVING') {
      this.phaseElapsed = 0;
      this.modelRoot.visible = true;
      return;
    }

    if (this.phase === 'PEEK_OUT') {
      const outProgress = clamp01(this.phaseElapsed / PEEK_OUT_DURATION_SEC);
      const reversedProgress = 1 - outProgress;
      this.phase = 'PEEK_IN';
      this.phaseElapsed = reversedProgress * PEEK_IN_DURATION_SEC;
      this.modelRoot.visible = true;
      this.applyCurrentPhasePose();
      return;
    }

    if (this.phase === 'PEEK_IN') {
      this.modelRoot.visible = true;
      return;
    }

    this.phase = 'PEEK_IN';
    this.phaseElapsed = 0;
    this.waveTime = 0;
    this.modelRoot.visible = true;
    this.applyPose(this.getHiddenPose());
  }

  public cancel(): void {
    if (this.disposed) return;
    this.phase = 'IDLE';
    this.phaseElapsed = 0;
    this.waveTime = 0;
    this.reducedMotionHold = false;
    if (this.modelRoot) {
      this.applyPose(this.getHiddenPose());
      this.modelRoot.visible = false;
    }
  }

  public reset(): void {
    this.cancel();
  }

  public update(dt: number): void {
    if (this.disposed || !this.modelRoot) return;
    if (this.phase === 'IDLE' || this.phase === 'LOADING') return;

    const clampedDt = Math.max(0, dt);

    if (this.reducedMotionHold || prefersReducedMotion()) {
      this.reducedMotionHold = true;
      this.phaseElapsed += clampedDt;
      if (this.phaseElapsed >= WAVE_DURATION_SEC) {
        this.cancel();
        return;
      }
      this.phase = 'WAVING';
      this.modelRoot.visible = true;
      this.applyPose(this.getPeekPose());
      return;
    }

    this.phaseElapsed += clampedDt;
    let enteredWavingThisStep = false;

    if (this.phase === 'PEEK_IN') {
      if (this.phaseElapsed >= PEEK_IN_DURATION_SEC) {
        const overflow = this.phaseElapsed - PEEK_IN_DURATION_SEC;
        this.phase = 'WAVING';
        this.phaseElapsed = overflow;
        this.waveTime = overflow;
        enteredWavingThisStep = true;
      } else {
        this.applyCurrentPhasePose();
        return;
      }
    }

    if (this.phase === 'WAVING') {
      if (!enteredWavingThisStep) {
        this.waveTime += clampedDt;
      }
      if (this.phaseElapsed >= WAVE_DURATION_SEC) {
        const overflow = this.phaseElapsed - WAVE_DURATION_SEC;
        // Sample exact pose at end of WAVING so PEEK_OUT starts with zero pop.
        this.applyWavingPose(this.waveTime - overflow);
        this.outStartPose = { ...this.currentPose };
        this.phase = 'PEEK_OUT';
        this.phaseElapsed = overflow;
      } else {
        this.applyWavingPose(this.waveTime);
        return;
      }
    }

    if (this.phase === 'PEEK_OUT') {
      if (this.phaseElapsed >= PEEK_OUT_DURATION_SEC) {
        this.cancel();
        return;
      }
      this.applyCurrentPhasePose();
    }
  }

  public getPhase(): CharacterPeekPhase {
    return this.phase;
  }

  public isVisible(): boolean {
    return Boolean(this.modelRoot && this.modelRoot.visible);
  }

  public isActive(): boolean {
    return this.phase !== 'IDLE';
  }

  public getProgress(): number {
    switch (this.phase) {
      case 'PEEK_IN':
        return clamp01(this.phaseElapsed / PEEK_IN_DURATION_SEC);
      case 'WAVING':
        return clamp01(this.phaseElapsed / WAVE_DURATION_SEC);
      case 'PEEK_OUT':
        return clamp01(this.phaseElapsed / PEEK_OUT_DURATION_SEC);
      default:
        return 0;
    }
  }

  public getScreenBounds(
    camera: THREE.Camera,
    width: number,
    height: number
  ): CharacterPeekScreenBounds | null {
    if (!this.modelRoot || !this.modelRoot.visible || width <= 0 || height <= 0) {
      return null;
    }

    this.modelRoot.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    this.tmpBox.setFromObject(this.modelRoot);
    if (this.tmpBox.isEmpty()) {
      return null;
    }

    const { min, max } = this.tmpBox;
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    let projectedAny = false;

    for (let ix = 0; ix < 2; ix++) {
      for (let iy = 0; iy < 2; iy++) {
        for (let iz = 0; iz < 2; iz++) {
          this.tmpCorner.set(
            ix === 0 ? min.x : max.x,
            iy === 0 ? min.y : max.y,
            iz === 0 ? min.z : max.z
          );
          this.tmpCorner.project(camera);
          if (this.tmpCorner.z < -1 || this.tmpCorner.z > 1) continue;
          const sx = (this.tmpCorner.x * 0.5 + 0.5) * width;
          const sy = (1 - (this.tmpCorner.y * 0.5 + 0.5)) * height;
          minX = Math.min(minX, sx);
          maxX = Math.max(maxX, sx);
          minY = Math.min(minY, sy);
          maxY = Math.max(maxY, sy);
          projectedAny = true;
        }
      }
    }

    if (!projectedAny) return null;
    return {
      minX: Number(minX.toFixed(1)),
      maxX: Number(maxX.toFixed(1)),
      minY: Number(minY.toFixed(1)),
      maxY: Number(maxY.toFixed(1)),
      width: Number((maxX - minX).toFixed(1)),
      height: Number((maxY - minY).toFixed(1)),
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.cancel();
    this.disposed = true;
    this.modelRoot = null;
    this.avatarRootBase = null;
    this.torsoBase = null;
    this.headBase = null;
    this.armRightBase = null;
    this.armRightForearmBase = null;
    this.armLeftBase = null;
    this.armLeftForearmBase = null;
  }

  private getHiddenPose(): CharacterPose {
    return this.isMobilePortrait ? MOBILE_HIDDEN_POSE : DESKTOP_HIDDEN_POSE;
  }

  private getPeekPose(): CharacterPose {
    return this.isMobilePortrait ? MOBILE_PEEK_POSE : DESKTOP_PEEK_POSE;
  }

  private applyCurrentPhasePose(): void {
    if (!this.modelRoot) return;
    if (this.phase === 'IDLE') {
      this.applyPose(this.getHiddenPose());
      this.modelRoot.visible = false;
      return;
    }
    if (this.phase === 'PEEK_IN') {
      const p = clamp01(this.phaseElapsed / PEEK_IN_DURATION_SEC);
      this.applyPose(lerpPose(this.getHiddenPose(), this.getPeekPose(), easeOutBack(p)));
      return;
    }
    if (this.phase === 'WAVING') {
      if (this.reducedMotionHold) {
        this.applyPose(this.getPeekPose());
      } else {
        this.applyWavingPose(this.waveTime);
      }
      return;
    }
    if (this.phase === 'PEEK_OUT') {
      const p = clamp01(this.phaseElapsed / PEEK_OUT_DURATION_SEC);
      this.applyPose(lerpPose(this.outStartPose, this.getHiddenPose(), easeInCubic(p)));
    }
  }

  private applyWavingPose(waveTimeSec: number): void {
    const peek = this.getPeekPose();
    const env = clamp01(waveTimeSec / WAVE_RAMP_IN_SEC);
    const waveCycle = waveTimeSec * Math.PI * 2.0 * 2.4;
    const forearmAmp = this.isMobilePortrait ? 0.34 : 0.42;

    const pose: CharacterPose = {
      ...peek,
      armRightForearmRotZ: peek.armRightForearmRotZ + Math.sin(waveCycle) * forearmAmp * env,
      armRightRotZ: peek.armRightRotZ + Math.sin(waveCycle - 0.5) * 0.08 * env,
      torsoPosYOffset: Math.abs(Math.sin(waveTimeSec * Math.PI * 2.4)) * 0.016 * env,
      headRotZ: peek.headRotZ + Math.sin(waveTimeSec * Math.PI * 2.0 * 1.2) * 0.05 * env,
    };
    this.applyPose(pose);
  }

  private applyPose(pose: CharacterPose): void {
    this.currentPose = { ...pose };

    if (this.avatarRootBase) {
      this.avatarRootBase.node.position.set(
        this.avatarRootBase.position.x + pose.posX,
        this.avatarRootBase.position.y + pose.posY,
        this.avatarRootBase.position.z + pose.posZ
      );
      this.avatarRootBase.node.scale.set(
        this.avatarRootBase.scale.x * pose.scale,
        this.avatarRootBase.scale.y * pose.scale,
        this.avatarRootBase.scale.z * pose.scale
      );
      this.avatarRootBase.node.rotation.y = this.avatarRootBase.rotation.y + pose.rotY;
    }

    if (this.torsoBase) {
      this.torsoBase.node.position.y = this.torsoBase.position.y + pose.torsoPosYOffset;
      this.torsoBase.node.rotation.z = this.torsoBase.rotation.z + pose.torsoRotZ;
    }

    if (this.headBase) {
      this.headBase.node.rotation.z = this.headBase.rotation.z + pose.headRotZ;
      this.headBase.node.rotation.y = this.headBase.rotation.y + pose.headRotY;
    }

    if (this.armRightBase) {
      this.armRightBase.node.rotation.z = this.armRightBase.rotation.z + pose.armRightRotZ;
      this.armRightBase.node.rotation.y = this.armRightBase.rotation.y + pose.armRightRotY;
      this.armRightBase.node.rotation.x = this.armRightBase.rotation.x + pose.armRightRotX;
    }

    if (this.armRightForearmBase) {
      this.armRightForearmBase.node.rotation.z =
        this.armRightForearmBase.rotation.z + pose.armRightForearmRotZ;
      this.armRightForearmBase.node.rotation.y =
        this.armRightForearmBase.rotation.y + pose.armRightForearmRotY;
    }

    if (this.armLeftBase) {
      this.armLeftBase.node.rotation.z = this.armLeftBase.rotation.z + pose.armLeftRotZ;
    }

    if (this.armLeftForearmBase) {
      this.armLeftForearmBase.node.rotation.z = this.armLeftForearmBase.rotation.z;
    }

    this.modelRoot?.updateMatrixWorld(true);
  }
}
