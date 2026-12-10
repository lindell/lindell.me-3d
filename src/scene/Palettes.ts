import * as THREE from 'three';
import { prefersReducedMotion } from './motionPreference';

export type PaletteName = 'vaporwave' | 'midnight' | 'sunset';

export interface SkyPaletteColors {
  skyZenith: string;
  skyMid: string;
  skyHorizon: string;
  sunTop: string;
  sunBottom: string;
  sunTopScale?: number;
  sunBottomScale?: number;
  sunGlow: string;
}

export interface TerrainPaletteColors {
  nearDark: string;
  nearLightA: string;
  nearLightB: string;
  midTint: string;
  midDarkTint: string;
  farDark: string;
  farLightA: string;
  farLightB: string;
}

export interface LightingPaletteColors {
  fog: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyLight: string;
  keyIntensity: number;
  rimLight: string;
  rimIntensity: number;
  envIntensity: number;
}

export interface VaporwavePaletteSpec {
  name: PaletteName;
  sky: SkyPaletteColors;
  terrain: TerrainPaletteColors;
  lighting: LightingPaletteColors;
}

export const PALETTE_SPECS: Record<PaletteName, VaporwavePaletteSpec> = {
  vaporwave: {
    name: 'vaporwave',
    sky: {
      skyZenith: '#F22682',
      skyMid: '#FA559F',
      skyHorizon: '#FA88B6',
      sunTop: '#FFD218',
      sunTopScale: 0.92,
      sunBottom: '#FF5A24',
      sunBottomScale: 0.92,
      sunGlow: '#FF8C52',
    },
    terrain: {
      nearDark: '#3B1564',
      nearLightA: '#C436E0',
      nearLightB: '#8A24B4',
      midTint: '#FF8042',
      midDarkTint: '#70225A',
      farDark: '#3C266C',
      farLightA: '#7AE582',
      farLightB: '#3B8675',
    },
    lighting: {
      fog: '#F78FBD',
      hemiSky: '#FFDCEB',
      hemiGround: '#583896',
      hemiIntensity: 0.8,
      keyLight: '#FFE4CC',
      keyIntensity: 2.22,
      rimLight: '#9B7BFF',
      rimIntensity: 0.58,
      envIntensity: 0.24,
    },
  },
  midnight: {
    name: 'midnight',
    sky: {
      skyZenith: '#12072E',
      skyMid: '#2B1059',
      skyHorizon: '#4C1B7A',
      sunTop: '#FF4FA0',
      sunTopScale: 1.0,
      sunBottom: '#9A2BFF',
      sunBottomScale: 0.92,
      sunGlow: '#E642A8',
    },
    terrain: {
      nearDark: '#0E0624',
      nearLightA: '#3D1D8A',
      nearLightB: '#27125E',
      midTint: '#B438A8',
      midDarkTint: '#25124D',
      farDark: '#162B54',
      farLightA: '#30D5C8',
      farLightB: '#1F4E78',
    },
    lighting: {
      fog: '#3D1768',
      hemiSky: '#9872FF',
      hemiGround: '#180D3A',
      hemiIntensity: 0.78,
      keyLight: '#E2D0FF',
      keyIntensity: 1.98,
      rimLight: '#3CE6D8',
      rimIntensity: 0.72,
      envIntensity: 0.2,
    },
  },
  sunset: {
    name: 'sunset',
    sky: {
      skyZenith: '#E83F25',
      skyMid: '#FA6C3E',
      skyHorizon: '#FFB36B',
      sunTop: '#FFF08A',
      sunTopScale: 0.94,
      sunBottom: '#FF9436',
      sunBottomScale: 0.94,
      sunGlow: '#FFBC5A',
    },
    terrain: {
      nearDark: '#2B0D2E',
      nearLightA: '#D94E7A',
      nearLightB: '#9E2B5C',
      midTint: '#FF9E3D',
      midDarkTint: '#6A1F46',
      farDark: '#521E3E',
      farLightA: '#FFB84D',
      farLightB: '#8C3559',
    },
    lighting: {
      fog: '#F59B62',
      hemiSky: '#FFD2A6',
      hemiGround: '#54193E',
      hemiIntensity: 0.84,
      keyLight: '#FFE3B8',
      keyIntensity: 2.26,
      rimLight: '#FF70A2',
      rimIntensity: 0.62,
      envIntensity: 0.25,
    },
  },
};

export interface PaletteTargetBindings {
  applySky: (colors: {
    skyZenith: THREE.Color;
    skyMid: THREE.Color;
    skyHorizon: THREE.Color;
    sunTop: THREE.Color;
    sunBottom: THREE.Color;
    sunGlow: THREE.Color;
  }) => void;
  applyTerrain: (colors: {
    nearDark: THREE.Color;
    nearLightA: THREE.Color;
    nearLightB: THREE.Color;
    midTint: THREE.Color;
    midDarkTint: THREE.Color;
    farDark: THREE.Color;
    farLightA: THREE.Color;
    farLightB: THREE.Color;
  }) => void;
  scene: THREE.Scene;
  hemiLight: THREE.HemisphereLight;
  keyLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
}

interface ResolvedPaletteState {
  skyZenith: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  sunTop: THREE.Color;
  sunBottom: THREE.Color;
  sunGlow: THREE.Color;
  nearDark: THREE.Color;
  nearLightA: THREE.Color;
  nearLightB: THREE.Color;
  midTint: THREE.Color;
  midDarkTint: THREE.Color;
  farDark: THREE.Color;
  farLightA: THREE.Color;
  farLightB: THREE.Color;
  fog: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  keyLight: THREE.Color;
  keyIntensity: number;
  rimLight: THREE.Color;
  rimIntensity: number;
  envIntensity: number;
}

function resolvePalette(spec: VaporwavePaletteSpec): ResolvedPaletteState {
  const sunTop = new THREE.Color(spec.sky.sunTop).multiplyScalar(spec.sky.sunTopScale ?? 1.0);
  const sunBottom = new THREE.Color(spec.sky.sunBottom).multiplyScalar(spec.sky.sunBottomScale ?? 1.0);

  return {
    skyZenith: new THREE.Color(spec.sky.skyZenith),
    skyMid: new THREE.Color(spec.sky.skyMid),
    skyHorizon: new THREE.Color(spec.sky.skyHorizon),
    sunTop,
    sunBottom,
    sunGlow: new THREE.Color(spec.sky.sunGlow),
    nearDark: new THREE.Color(spec.terrain.nearDark),
    nearLightA: new THREE.Color(spec.terrain.nearLightA),
    nearLightB: new THREE.Color(spec.terrain.nearLightB),
    midTint: new THREE.Color(spec.terrain.midTint),
    midDarkTint: new THREE.Color(spec.terrain.midDarkTint),
    farDark: new THREE.Color(spec.terrain.farDark),
    farLightA: new THREE.Color(spec.terrain.farLightA),
    farLightB: new THREE.Color(spec.terrain.farLightB),
    fog: new THREE.Color(spec.lighting.fog),
    hemiSky: new THREE.Color(spec.lighting.hemiSky),
    hemiGround: new THREE.Color(spec.lighting.hemiGround),
    hemiIntensity: spec.lighting.hemiIntensity,
    keyLight: new THREE.Color(spec.lighting.keyLight),
    keyIntensity: spec.lighting.keyIntensity,
    rimLight: new THREE.Color(spec.lighting.rimLight),
    rimIntensity: spec.lighting.rimIntensity,
    envIntensity: spec.lighting.envIntensity,
  };
}

function cloneResolvedState(src: ResolvedPaletteState): ResolvedPaletteState {
  return {
    skyZenith: src.skyZenith.clone(),
    skyMid: src.skyMid.clone(),
    skyHorizon: src.skyHorizon.clone(),
    sunTop: src.sunTop.clone(),
    sunBottom: src.sunBottom.clone(),
    sunGlow: src.sunGlow.clone(),
    nearDark: src.nearDark.clone(),
    nearLightA: src.nearLightA.clone(),
    nearLightB: src.nearLightB.clone(),
    midTint: src.midTint.clone(),
    midDarkTint: src.midDarkTint.clone(),
    farDark: src.farDark.clone(),
    farLightA: src.farLightA.clone(),
    farLightB: src.farLightB.clone(),
    fog: src.fog.clone(),
    hemiSky: src.hemiSky.clone(),
    hemiGround: src.hemiGround.clone(),
    hemiIntensity: src.hemiIntensity,
    keyLight: src.keyLight.clone(),
    keyIntensity: src.keyIntensity,
    rimLight: src.rimLight.clone(),
    rimIntensity: src.rimIntensity,
    envIntensity: src.envIntensity,
  };
}

function lerpResolvedState(
  from: ResolvedPaletteState,
  to: ResolvedPaletteState,
  t: number,
  out: ResolvedPaletteState
): void {
  out.skyZenith.lerpColors(from.skyZenith, to.skyZenith, t);
  out.skyMid.lerpColors(from.skyMid, to.skyMid, t);
  out.skyHorizon.lerpColors(from.skyHorizon, to.skyHorizon, t);
  out.sunTop.lerpColors(from.sunTop, to.sunTop, t);
  out.sunBottom.lerpColors(from.sunBottom, to.sunBottom, t);
  out.sunGlow.lerpColors(from.sunGlow, to.sunGlow, t);
  out.nearDark.lerpColors(from.nearDark, to.nearDark, t);
  out.nearLightA.lerpColors(from.nearLightA, to.nearLightA, t);
  out.nearLightB.lerpColors(from.nearLightB, to.nearLightB, t);
  out.midTint.lerpColors(from.midTint, to.midTint, t);
  out.midDarkTint.lerpColors(from.midDarkTint, to.midDarkTint, t);
  out.farDark.lerpColors(from.farDark, to.farDark, t);
  out.farLightA.lerpColors(from.farLightA, to.farLightA, t);
  out.farLightB.lerpColors(from.farLightB, to.farLightB, t);
  out.fog.lerpColors(from.fog, to.fog, t);
  out.hemiSky.lerpColors(from.hemiSky, to.hemiSky, t);
  out.hemiGround.lerpColors(from.hemiGround, to.hemiGround, t);
  out.hemiIntensity = THREE.MathUtils.lerp(from.hemiIntensity, to.hemiIntensity, t);
  out.keyLight.lerpColors(from.keyLight, to.keyLight, t);
  out.keyIntensity = THREE.MathUtils.lerp(from.keyIntensity, to.keyIntensity, t);
  out.rimLight.lerpColors(from.rimLight, to.rimLight, t);
  out.rimIntensity = THREE.MathUtils.lerp(from.rimIntensity, to.rimIntensity, t);
  out.envIntensity = THREE.MathUtils.lerp(from.envIntensity, to.envIntensity, t);
}

function easeCubicInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export const PALETTE_TRANSITION_SECONDS = 0.7;

export function isPaletteName(value: string): value is PaletteName {
  return value === 'vaporwave' || value === 'midnight' || value === 'sunset';
}

/**
 * Manages smooth 0.7s cross-fades between vaporwave, midnight, and sunset palettes
 * across sky uniforms, sun disc, terrain checkers, fog, and scene lights.
 */
export class PaletteController {
  private readonly bindings: PaletteTargetBindings;
  private activeName: PaletteName = 'vaporwave';
  private fromState: ResolvedPaletteState;
  private toState: ResolvedPaletteState;
  private currentState: ResolvedPaletteState;
  private elapsed = PALETTE_TRANSITION_SECONDS;
  private transitioning = false;

  constructor(bindings: PaletteTargetBindings, initialPalette: PaletteName = 'vaporwave') {
    this.bindings = bindings;
    this.activeName = initialPalette;
    const initial = resolvePalette(PALETTE_SPECS[initialPalette]);
    this.fromState = cloneResolvedState(initial);
    this.toState = cloneResolvedState(initial);
    this.currentState = cloneResolvedState(initial);
    this.applyToScene(this.currentState);
  }

  public getActiveName(): PaletteName {
    return this.activeName;
  }

  public isTransitioning(): boolean {
    return this.transitioning;
  }

  public getCurrentSkyAndLighting(): {
    skyZenith: THREE.Color;
    skyMid: THREE.Color;
    skyHorizon: THREE.Color;
    fog: THREE.Color;
    hemiSky: THREE.Color;
    hemiIntensity: number;
    keyIntensity: number;
    rimIntensity: number;
  } {
    return {
      skyZenith: this.currentState.skyZenith,
      skyMid: this.currentState.skyMid,
      skyHorizon: this.currentState.skyHorizon,
      fog: this.currentState.fog,
      hemiSky: this.currentState.hemiSky,
      hemiIntensity: this.currentState.hemiIntensity,
      keyIntensity: this.currentState.keyIntensity,
      rimIntensity: this.currentState.rimIntensity,
    };
  }

  public setPalette(name: PaletteName, immediate = false): void {
    this.activeName = name;
    const nextTarget = resolvePalette(PALETTE_SPECS[name]);
    if (immediate || prefersReducedMotion()) {
      this.fromState = cloneResolvedState(nextTarget);
      this.toState = cloneResolvedState(nextTarget);
      this.currentState = cloneResolvedState(nextTarget);
      this.elapsed = PALETTE_TRANSITION_SECONDS;
      this.transitioning = false;
      this.applyToScene(this.currentState);
      return;
    }

    this.fromState = cloneResolvedState(this.currentState);
    this.toState = nextTarget;
    this.elapsed = 0;
    this.transitioning = true;
  }

  public update(dtSeconds: number): boolean {
    if (!this.transitioning) return false;
    this.elapsed += Math.max(0, dtSeconds);
    const rawT = Math.min(1, this.elapsed / PALETTE_TRANSITION_SECONDS);
    const eased = easeCubicInOut(rawT);
    lerpResolvedState(this.fromState, this.toState, eased, this.currentState);
    this.applyToScene(this.currentState);

    if (rawT >= 1) {
      this.transitioning = false;
      this.fromState = cloneResolvedState(this.toState);
    }
    return true;
  }

  private applyToScene(state: ResolvedPaletteState): void {
    this.bindings.applySky({
      skyZenith: state.skyZenith,
      skyMid: state.skyMid,
      skyHorizon: state.skyHorizon,
      sunTop: state.sunTop,
      sunBottom: state.sunBottom,
      sunGlow: state.sunGlow,
    });
    this.bindings.applyTerrain({
      nearDark: state.nearDark,
      nearLightA: state.nearLightA,
      nearLightB: state.nearLightB,
      midTint: state.midTint,
      midDarkTint: state.midDarkTint,
      farDark: state.farDark,
      farLightA: state.farLightA,
      farLightB: state.farLightB,
    });

    if (this.bindings.scene.fog instanceof THREE.Fog) {
      this.bindings.scene.fog.color.copy(state.fog);
    }
    this.bindings.scene.environmentIntensity = state.envIntensity;

    this.bindings.hemiLight.color.copy(state.hemiSky);
    this.bindings.hemiLight.groundColor.copy(state.hemiGround);
    this.bindings.hemiLight.intensity = state.hemiIntensity;

    this.bindings.keyLight.color.copy(state.keyLight);
    this.bindings.keyLight.intensity = state.keyIntensity;

    this.bindings.rimLight.color.copy(state.rimLight);
    this.bindings.rimLight.intensity = state.rimIntensity;
  }
}
