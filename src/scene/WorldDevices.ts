import * as THREE from 'three';
import { StyledLine, TerminalClickAction, TerminalColorRole } from '../terminal/ShellCommands';
import { PaletteController } from './Palettes';
import { SkySunController } from './SkySunShader';
import { prefersReducedMotion } from './motionPreference';

export type WorldDevicePath = '/dev/sun' | '/dev/waves' | '/dev/sky';

export const WORLD_DEVICE_PATHS: readonly WorldDevicePath[] = [
  '/dev/sun',
  '/dev/waves',
  '/dev/sky',
];

export function isWorldDevicePath(absPath: string): absPath is WorldDevicePath {
  return absPath === '/dev/sun' || absPath === '/dev/waves' || absPath === '/dev/sky';
}

export interface WorldDeviceWriteResult {
  ok: boolean;
  lines: StyledLine[];
  device: WorldDevicePath;
  summary: string;
}

export interface WorldDevicesSnapshot {
  sun: {
    mode: 'normal' | 'eclipse' | 'set' | 'high';
    size: number;
    elevation: number;
    eclipse: number;
  };
  waves: {
    amplitude: number;
    speed: number;
    direction: 'forward' | 'reverse' | 'flat';
  };
  sky: {
    mode: 'palette' | 'color' | 'rainbow';
    value: string;
    blend: number;
  };
}

interface DerivedSkyColors {
  skyZenith: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  fog: THREE.Color;
  hemiSky: THREE.Color;
}

const DEFAULT_SUN_X = 0.28;
const DEFAULT_SUN_Y = 0.056;
const DEFAULT_SUN_Z = -0.958;
const DEFAULT_SUN_RADIUS = 0.14;
const SET_SUN_Y = -0.17;
const HIGH_SUN_Y = 0.24;
const ECLIPSE_MIN_SUN_Y = 0.085;

const SKY_PRESETS: Record<string, { hex: string; label: string }> = {
  cyber: { hex: '#00F0B5', label: 'cyber (#00F0B5)' },
  blood: { hex: '#FF1E42', label: 'blood (#FF1E42)' },
  gold: { hex: '#FFB82E', label: 'gold (#FFB82E)' },
  indigo: { hex: '#4B4EFF', label: 'indigo (#4B4EFF)' },
  void: { hex: '#0A0418', label: 'void (#0A0418)' },
};

function seg(
  text: string,
  color: TerminalColorRole = 'text',
  action?: TerminalClickAction
): { text: string; color: TerminalColorRole; action?: TerminalClickAction } {
  return action ? { text, color, action } : { text, color };
}

function runCmdSeg(command: string, displayText?: string, color: TerminalColorRole = 'text') {
  return seg(displayText ?? command, color, {
    type: 'run_command',
    command,
    label: `Run ${command}`,
  });
}

function parseHexColor(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = cleaned[0] + cleaned[0];
    const g = cleaned[1] + cleaned[1];
    const b = cleaned[2] + cleaned[2];
    return `#${(r + g + b).toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

function deriveSkyFromHsl(h: number, s: number, l: number, out: DerivedSkyColors): void {
  const hue = ((h % 1) + 1) % 1;
  const sat = THREE.MathUtils.clamp(s, 0, 1);
  const lit = THREE.MathUtils.clamp(l, 0, 1);

  if (lit < 0.1) {
    // Deep void / near-black sky without muddy grey lift
    out.skyZenith.setHSL(hue, sat * 0.7, Math.max(0.01, lit * 0.45));
    out.skyMid.setHSL(hue, sat * 0.85, Math.max(0.02, lit * 0.85));
    out.skyHorizon.setHSL((hue + 0.02) % 1, sat * 0.8, Math.max(0.035, lit * 1.4));
    out.fog.copy(out.skyHorizon);
    out.hemiSky.setHSL(hue, sat * 0.55, Math.max(0.28, lit * 3.0 + 0.25));
    return;
  }

  const midL = THREE.MathUtils.clamp(lit, 0.16, 0.62);
  const zenL = THREE.MathUtils.clamp(midL * 0.6, 0.05, 0.44);
  const horL = THREE.MathUtils.clamp(midL * 1.24 + 0.05, 0.16, 0.78);

  out.skyZenith.setHSL((hue - 0.04 + 1) % 1, Math.min(1, sat * 1.06), zenL);
  out.skyMid.setHSL(hue, sat, midL);
  out.skyHorizon.setHSL((hue + 0.03) % 1, sat * 0.9, horL);
  out.fog.copy(out.skyHorizon);
  out.hemiSky.copy(out.skyHorizon).lerp(new THREE.Color('#FFFFFF'), 0.42);
}

function deriveSkyFromHex(hex: string, out: DerivedSkyColors): void {
  const base = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl);
  deriveSkyFromHsl(hsl.h, hsl.s, hsl.l, out);
}

function createDerivedSkyColors(): DerivedSkyColors {
  return {
    skyZenith: new THREE.Color(),
    skyMid: new THREE.Color(),
    skyHorizon: new THREE.Color(),
    fog: new THREE.Color(),
    hemiSky: new THREE.Color(),
  };
}

function copyDerivedSky(dst: DerivedSkyColors, src: DerivedSkyColors): void {
  dst.skyZenith.copy(src.skyZenith);
  dst.skyMid.copy(src.skyMid);
  dst.skyHorizon.copy(src.skyHorizon);
  dst.fog.copy(src.fog);
  dst.hemiSky.copy(src.hemiSky);
}

function lerpDerivedSky(dst: DerivedSkyColors, target: DerivedSkyColors, alpha: number): void {
  dst.skyZenith.lerp(target.skyZenith, alpha);
  dst.skyMid.lerp(target.skyMid, alpha);
  dst.skyHorizon.lerp(target.skyHorizon, alpha);
  dst.fog.lerp(target.fog, alpha);
  dst.hemiSky.lerp(target.hemiSky, alpha);
}

/**
 * Manages Unix-style live 3D world device files (`/dev/sun`, `/dev/waves`, `/dev/sky`)
 * with smooth shader interpolation, palette layering, and clickable CRT status cards.
 */
export class WorldDevicesController {
  // /dev/sun state
  private sunTargetSize = 1.0;
  private sunCurrentSize = 1.0;
  private sunTargetY = DEFAULT_SUN_Y;
  private sunCurrentY = DEFAULT_SUN_Y;
  private sunTargetEclipse = 0.0;
  private sunCurrentEclipse = 0.0;
  private readonly sunDirScratch = new THREE.Vector3(
    DEFAULT_SUN_X,
    DEFAULT_SUN_Y,
    DEFAULT_SUN_Z
  ).normalize();

  // /dev/waves state
  private waveTargetAmp = 1.0;
  private waveCurrentAmp = 1.0;
  private waveTargetSpeed = 1.0;
  private waveCurrentSpeed = 1.0;
  private wavePhase = 0.0;

  // /dev/sky state
  private skyMode: 'palette' | 'color' | 'rainbow' = 'palette';
  private skyLabel = 'palette';
  private skyRainbowHue = 0.92;
  private skyTargetBlend = 0.0;
  private skyCurrentBlend = 0.0;
  private readonly skyTargetColors = createDerivedSkyColors();
  private readonly skyCurrentColors = createDerivedSkyColors();
  private readonly skyBlendedColors = createDerivedSkyColors();
  private readonly skyRainbowScratch = createDerivedSkyColors();

  // Track whether sky/light overrides were applied on the previous frame so returning
  // to baseline cleanly restores palette values once.
  private hadVisualOverride = false;

  public reset(): void {
    this.sunTargetSize = 1.0;
    this.sunCurrentSize = 1.0;
    this.sunTargetY = DEFAULT_SUN_Y;
    this.sunCurrentY = DEFAULT_SUN_Y;
    this.sunTargetEclipse = 0.0;
    this.sunCurrentEclipse = 0.0;

    this.waveTargetAmp = 1.0;
    this.waveCurrentAmp = 1.0;
    this.waveTargetSpeed = 1.0;
    this.waveCurrentSpeed = 1.0;
    this.wavePhase = 0.0;

    this.skyMode = 'palette';
    this.skyLabel = 'palette';
    this.skyRainbowHue = 0.92;
    this.skyTargetBlend = 0.0;
    this.skyCurrentBlend = 0.0;
    this.hadVisualOverride = true;
  }

  public clearSkyOverride(): void {
    this.skyMode = 'palette';
    this.skyLabel = 'palette';
    this.skyTargetBlend = 0.0;
    if (prefersReducedMotion()) {
      this.skyCurrentBlend = 0.0;
    }
  }

  public getWaveAmplitude(): number {
    return this.waveCurrentAmp;
  }

  public getWavePhase(): number {
    return this.wavePhase;
  }

  public getSunMode(): 'normal' | 'eclipse' | 'set' | 'high' {
    if (this.sunTargetEclipse > 0.5) return 'eclipse';
    if (this.sunTargetY < -0.05) return 'set';
    if (this.sunTargetY > 0.14) return 'high';
    return 'normal';
  }

  public getSnapshot(): WorldDevicesSnapshot {
    const dir =
      this.waveTargetAmp <= 0.001
        ? 'flat'
        : this.waveTargetSpeed < 0
          ? 'reverse'
          : 'forward';
    return {
      sun: {
        mode: this.getSunMode(),
        size: Number(this.sunTargetSize.toFixed(2)),
        elevation: Number(
          THREE.MathUtils.radToDeg(Math.atan2(this.sunTargetY, Math.hypot(DEFAULT_SUN_X, DEFAULT_SUN_Z))).toFixed(1)
        ),
        eclipse: Number(this.sunCurrentEclipse.toFixed(3)),
      },
      waves: {
        amplitude: Number(this.waveTargetAmp.toFixed(2)),
        speed: Number(this.waveTargetSpeed.toFixed(2)),
        direction: dir,
      },
      sky: {
        mode: this.skyMode,
        value: this.skyLabel,
        blend: Number(this.skyCurrentBlend.toFixed(3)),
      },
    };
  }

  public readDevice(
    absPath: WorldDevicePath,
    raw: boolean,
    activePaletteName: string
  ): StyledLine[] {
    if (absPath === '/dev/sun') {
      return this.formatSunRead(raw);
    }
    if (absPath === '/dev/waves') {
      return this.formatWavesRead(raw);
    }
    return this.formatSkyRead(raw, activePaletteName);
  }

  private formatSunRead(raw: boolean): StyledLine[] {
    const snap = this.getSnapshot().sun;
    if (raw) {
      return [
        [seg(`mode=${snap.mode}`, 'text')],
        [seg(`size=${snap.size}`, 'text')],
        [seg(`elevation=${snap.elevation}deg`, 'text')],
        [seg(`eclipse=${this.sunTargetEclipse > 0.5 ? 1 : 0}`, 'text')],
      ];
    }

    const elevRounded = Math.round(snap.elevation);
    return [
      [seg('[DEV] /dev/sun', 'header')],
      [
        seg('State: ', 'prompt'),
        seg(`${snap.mode} | ${snap.size.toFixed(1)}x | ${elevRounded}deg`, 'text'),
      ],
      [seg('Try: ', 'muted'), runCmdSeg('echo eclipse > /dev/sun')],
      [
        seg('     ', 'muted'),
        runCmdSeg('echo 2.5 > /dev/sun'),
        seg(' | ', 'muted'),
        runCmdSeg('echo high > /dev/sun', 'high'),
      ],
      [
        seg('     ', 'muted'),
        runCmdSeg('echo set > /dev/sun'),
        seg(' | ', 'muted'),
        runCmdSeg('echo reset > /dev/sun', 'reset'),
      ],
    ];
  }

  private formatWavesRead(raw: boolean): StyledLine[] {
    const snap = this.getSnapshot().waves;
    if (raw) {
      return [
        [seg(`amplitude=${snap.amplitude}`, 'text')],
        [seg(`speed=${snap.speed}`, 'text')],
        [seg(`direction=${snap.direction}`, 'text')],
      ];
    }

    return [
      [seg('[DEV] /dev/waves', 'header')],
      [
        seg('Waves: ', 'prompt'),
        seg(`${snap.amplitude.toFixed(1)}x | ${snap.direction}`, 'text'),
      ],
      [seg('Try: ', 'muted'), runCmdSeg('echo storm > /dev/waves')],
      [
        seg('     ', 'muted'),
        runCmdSeg('echo 0 > /dev/waves'),
        seg(' | ', 'muted'),
        runCmdSeg('echo calm > /dev/waves', 'calm'),
      ],
      [
        seg('     ', 'muted'),
        runCmdSeg('echo -2 > /dev/waves'),
        seg(' | ', 'muted'),
        runCmdSeg('echo reset > /dev/waves', 'reset'),
      ],
    ];
  }

  private formatSkyRead(raw: boolean, activePaletteName: string): StyledLine[] {
    const snap = this.getSnapshot().sky;
    const displayVal =
      snap.mode === 'palette' ? `palette (${activePaletteName})` : snap.value;
    if (raw) {
      return [
        [seg(`mode=${snap.mode}`, 'text')],
        [seg(`value=${snap.mode === 'palette' ? activePaletteName : snap.value}`, 'text')],
      ];
    }

    return [
      [seg('[DEV] /dev/sky', 'header')],
      [seg('Sky: ', 'prompt'), seg(displayVal, 'text')],
      [seg('Try: ', 'muted'), runCmdSeg('echo #00ffaa > /dev/sky')],
      [
        seg('     ', 'muted'),
        runCmdSeg('echo cyber > /dev/sky'),
        seg(' | ', 'muted'),
        runCmdSeg('echo void > /dev/sky', 'void'),
      ],
      [
        seg('     ', 'muted'),
        runCmdSeg('echo rainbow > /dev/sky'),
        seg(' | ', 'muted'),
        runCmdSeg('echo reset > /dev/sky', 'reset'),
      ],
    ];
  }

  public writeDevice(absPath: WorldDevicePath, rawValue: string): WorldDeviceWriteResult {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      return {
        ok: false,
        device: absPath,
        summary: 'empty input',
        lines: [[seg(`${absPath}: empty value`, 'error')]],
      };
    }

    if (absPath === '/dev/sun') {
      return this.writeSun(trimmed);
    }
    if (absPath === '/dev/waves') {
      return this.writeWaves(trimmed);
    }
    return this.writeSky(trimmed);
  }

  private writeSun(rawValue: string): WorldDeviceWriteResult {
    const tokens = rawValue.toLowerCase().split(/\s+/).filter(Boolean);
    const changes: string[] = [];

    for (const token of tokens) {
      if (token === 'reset' || token === 'normal' || token === 'default') {
        this.sunTargetSize = 1.0;
        this.sunTargetY = DEFAULT_SUN_Y;
        this.sunTargetEclipse = 0.0;
        changes.push('normal (1.0x)');
      } else if (token === 'eclipse') {
        this.sunTargetEclipse = 1.0;
        if (this.sunTargetY < ECLIPSE_MIN_SUN_Y) {
          this.sunTargetY = ECLIPSE_MIN_SUN_Y;
        }
        changes.push('solar eclipse');
      } else if (token === 'set' || token === 'sunset' || token === 'down') {
        this.sunTargetY = SET_SUN_Y;
        this.sunTargetEclipse = 0.0;
        changes.push('sinking below horizon');
      } else if (token === 'high' || token === 'rise' || token === 'up' || token === 'noon') {
        this.sunTargetY = HIGH_SUN_Y;
        changes.push('high elevation');
      } else {
        const cleaned = token.replace(/^size=/, '').replace(/x$/, '');
        const num = Number(cleaned);
        if (!Number.isFinite(num)) {
          return {
            ok: false,
            device: '/dev/sun',
            summary: `invalid sun value '${token}'`,
            lines: [
              [seg(`sun: unknown value '${token}'`, 'error')],
              [
                seg('Try: ', 'muted'),
                runCmdSeg('echo eclipse > /dev/sun', 'eclipse'),
                seg(', ', 'muted'),
                runCmdSeg('echo 2.5 > /dev/sun', '2.5'),
                seg(', ', 'muted'),
                runCmdSeg('echo set > /dev/sun', 'set'),
                seg(', ', 'muted'),
                runCmdSeg('echo high > /dev/sun', 'high'),
                seg(', ', 'muted'),
                runCmdSeg('echo reset > /dev/sun', 'reset'),
              ],
            ],
          };
        }
        const clamped = THREE.MathUtils.clamp(num, 0.2, 3.5);
        this.sunTargetSize = clamped;
        changes.push(`size ${clamped.toFixed(1)}x`);
      }
    }

    if (prefersReducedMotion()) {
      this.sunCurrentSize = this.sunTargetSize;
      this.sunCurrentY = this.sunTargetY;
      this.sunCurrentEclipse = this.sunTargetEclipse;
    }

    const summary = changes.join(', ');
    return {
      ok: true,
      device: '/dev/sun',
      summary,
      lines: [[seg(`[DEV/SUN] ${summary}`, 'prompt')]],
    };
  }

  private writeWaves(rawValue: string): WorldDeviceWriteResult {
    const token = rawValue.toLowerCase().split(/\s+/)[0];
    let summary = '';

    if (token === 'reset' || token === 'normal' || token === 'default') {
      this.waveTargetAmp = 1.0;
      this.waveTargetSpeed = 1.0;
      summary = 'normal (1.0x forward)';
    } else if (token === 'flat' || token === 'off' || token === 'none') {
      this.waveTargetAmp = 0.0;
      this.waveTargetSpeed = 1.0;
      summary = 'flat (0.0x)';
    } else if (token === 'calm' || token === 'gentle') {
      this.waveTargetAmp = 0.25;
      this.waveTargetSpeed = 0.6;
      summary = 'calm (0.25x)';
    } else if (token === 'storm' || token === 'ocean' || token === 'high') {
      this.waveTargetAmp = 4.0;
      this.waveTargetSpeed = 1.75;
      summary = 'storm (4.0x)';
    } else if (token === 'reverse' || token === 'rev') {
      if (this.waveTargetAmp < 0.05) {
        this.waveTargetAmp = 1.5;
        this.waveTargetSpeed = -1.2;
      } else {
        this.waveTargetSpeed = -Math.abs(this.waveTargetSpeed || 1.0);
      }
      summary = `reverse (${this.waveTargetAmp.toFixed(1)}x)`;
    } else {
      const cleaned = token.replace(/x$/, '');
      const num = Number(cleaned);
      if (!Number.isFinite(num)) {
        return {
          ok: false,
          device: '/dev/waves',
          summary: `invalid waves value '${token}'`,
          lines: [
            [seg(`waves: unknown value '${token}'`, 'error')],
            [
              seg('Try: ', 'muted'),
              runCmdSeg('echo storm > /dev/waves', 'storm'),
              seg(', ', 'muted'),
              runCmdSeg('echo 0 > /dev/waves', '0'),
              seg(', ', 'muted'),
              runCmdSeg('echo -2 > /dev/waves', '-2'),
              seg(', ', 'muted'),
              runCmdSeg('echo calm > /dev/waves', 'calm'),
              seg(', ', 'muted'),
              runCmdSeg('echo reset > /dev/waves', 'reset'),
            ],
          ],
        };
      }

      const clamped = THREE.MathUtils.clamp(num, -6.0, 6.0);
      if (Math.abs(clamped) < 0.001) {
        this.waveTargetAmp = 0.0;
        this.waveTargetSpeed = 1.0;
        summary = 'flat (0.0x)';
      } else {
        const mag = Math.abs(clamped);
        const speedMag = 1.0 + Math.max(0, mag - 1.0) * 0.25;
        this.waveTargetAmp = mag;
        this.waveTargetSpeed = clamped < 0 ? -speedMag : speedMag;
        summary = `${mag.toFixed(1)}x (${clamped < 0 ? 'reverse' : 'forward'})`;
      }
    }

    if (prefersReducedMotion()) {
      this.waveCurrentAmp = this.waveTargetAmp;
      this.waveCurrentSpeed = this.waveTargetSpeed;
    }

    return {
      ok: true,
      device: '/dev/waves',
      summary,
      lines: [[seg(`[DEV/WAVES] ${summary}`, 'prompt')]],
    };
  }

  private writeSky(rawValue: string): WorldDeviceWriteResult {
    const token = rawValue.toLowerCase().split(/\s+/)[0];

    if (token === 'reset' || token === 'default' || token === 'palette' || token === 'normal') {
      this.clearSkyOverride();
      return {
        ok: true,
        device: '/dev/sky',
        summary: 'restored palette sky',
        lines: [[seg('[DEV/SKY] Restored palette sky', 'prompt')]],
      };
    }

    if (token === 'rainbow' || token === 'prism' || token === 'cycle') {
      const wasActive = this.skyCurrentBlend > 0.05;
      this.skyMode = 'rainbow';
      this.skyLabel = 'rainbow';
      this.skyTargetBlend = 1.0;
      deriveSkyFromHsl(this.skyRainbowHue, 0.88, 0.48, this.skyTargetColors);
      if (!wasActive || prefersReducedMotion()) {
        copyDerivedSky(this.skyCurrentColors, this.skyTargetColors);
      }
      if (prefersReducedMotion()) {
        this.skyCurrentBlend = 1.0;
      }
      return {
        ok: true,
        device: '/dev/sky',
        summary: 'rainbow prism cycle',
        lines: [[seg('[DEV/SKY] Rainbow prism engaged', 'prompt')]],
      };
    }

    const preset = SKY_PRESETS[token];
    const hex = preset ? preset.hex : parseHexColor(token);
    if (!hex) {
      return {
        ok: false,
        device: '/dev/sky',
        summary: `invalid sky value '${token}'`,
        lines: [
          [seg(`sky: expected #RRGGBB or preset`, 'error')],
          [
            seg('Try: ', 'muted'),
            runCmdSeg('echo #00ffaa > /dev/sky', '#00ffaa'),
            seg(', ', 'muted'),
            runCmdSeg('echo cyber > /dev/sky', 'cyber'),
            seg(', ', 'muted'),
            runCmdSeg('echo void > /dev/sky', 'void'),
            seg(', ', 'muted'),
            runCmdSeg('echo rainbow > /dev/sky', 'rainbow'),
          ],
        ],
      };
    }

    const wasActive = this.skyCurrentBlend > 0.05;
    this.skyMode = 'color';
    this.skyLabel = preset ? preset.label : hex;
    this.skyTargetBlend = 1.0;
    deriveSkyFromHex(hex, this.skyTargetColors);
    if (!wasActive || prefersReducedMotion()) {
      copyDerivedSky(this.skyCurrentColors, this.skyTargetColors);
    }
    if (prefersReducedMotion()) {
      this.skyCurrentBlend = 1.0;
    }

    return {
      ok: true,
      device: '/dev/sky',
      summary: this.skyLabel,
      lines: [[seg(`[DEV/SKY] Tinted sky -> ${this.skyLabel}`, 'prompt')]],
    };
  }

  public update(
    dt: number,
    skySun: SkySunController,
    paletteController: PaletteController,
    scene: THREE.Scene,
    hemiLight: THREE.HemisphereLight,
    keyLight: THREE.DirectionalLight,
    rimLight: THREE.DirectionalLight
  ): void {
    const reduced = prefersReducedMotion();
    const safeDt = Math.max(0, dt);
    const lerpAlpha = reduced || safeDt <= 0 ? 1 : 1 - Math.exp(-safeDt * 3.8);
    const eclipseAlpha = reduced || safeDt <= 0 ? 1 : 1 - Math.exp(-safeDt * 2.4);

    // 1. Update /dev/sun interpolation
    this.sunCurrentSize = THREE.MathUtils.lerp(this.sunCurrentSize, this.sunTargetSize, lerpAlpha);
    this.sunCurrentY = THREE.MathUtils.lerp(this.sunCurrentY, this.sunTargetY, lerpAlpha);
    this.sunCurrentEclipse = THREE.MathUtils.lerp(
      this.sunCurrentEclipse,
      this.sunTargetEclipse,
      eclipseAlpha
    );

    if (Math.abs(this.sunCurrentSize - this.sunTargetSize) < 0.0005) {
      this.sunCurrentSize = this.sunTargetSize;
    }
    if (Math.abs(this.sunCurrentY - this.sunTargetY) < 0.0005) {
      this.sunCurrentY = this.sunTargetY;
    }
    if (Math.abs(this.sunCurrentEclipse - this.sunTargetEclipse) < 0.0005) {
      this.sunCurrentEclipse = this.sunTargetEclipse;
    }

    this.sunDirScratch.set(DEFAULT_SUN_X, this.sunCurrentY, DEFAULT_SUN_Z).normalize();
    skySun.setSunDirection(this.sunDirScratch);
    skySun.setSunRadius(DEFAULT_SUN_RADIUS * this.sunCurrentSize);
    skySun.setEclipse(this.sunCurrentEclipse);

    // 2. Update /dev/waves interpolation & phase
    this.waveCurrentAmp = THREE.MathUtils.lerp(this.waveCurrentAmp, this.waveTargetAmp, lerpAlpha);
    this.waveCurrentSpeed = THREE.MathUtils.lerp(
      this.waveCurrentSpeed,
      this.waveTargetSpeed,
      lerpAlpha
    );
    if (Math.abs(this.waveCurrentAmp - this.waveTargetAmp) < 0.0005) {
      this.waveCurrentAmp = this.waveTargetAmp;
    }
    if (Math.abs(this.waveCurrentSpeed - this.waveTargetSpeed) < 0.0005) {
      this.waveCurrentSpeed = this.waveTargetSpeed;
    }
    if (!reduced) {
      this.wavePhase += safeDt * this.waveCurrentSpeed;
    }

    // 3. Update /dev/sky interpolation
    if (this.skyMode === 'rainbow' && !reduced) {
      this.skyRainbowHue = (this.skyRainbowHue + safeDt * 0.055) % 1.0;
      deriveSkyFromHsl(this.skyRainbowHue, 0.88, 0.48, this.skyRainbowScratch);
      copyDerivedSky(this.skyTargetColors, this.skyRainbowScratch);
    }

    this.skyCurrentBlend = THREE.MathUtils.lerp(
      this.skyCurrentBlend,
      this.skyTargetBlend,
      lerpAlpha
    );
    if (Math.abs(this.skyCurrentBlend - this.skyTargetBlend) < 0.0005) {
      this.skyCurrentBlend = this.skyTargetBlend;
    }
    if (this.skyCurrentBlend > 0.0005) {
      lerpDerivedSky(this.skyCurrentColors, this.skyTargetColors, lerpAlpha);
    }

    // 4. Compute atmospheric dimming from eclipse or sunken sun
    const sunsetDim = THREE.MathUtils.clamp((0.02 - this.sunCurrentY) / 0.19, 0, 1) * 0.48;
    const eclipseDim = this.sunCurrentEclipse * 0.88;
    const skyDim = Math.max(sunsetDim, eclipseDim);
    skySun.setSkyDim(skyDim);

    const hasActiveOverride = this.skyCurrentBlend > 0.0005 || skyDim > 0.0005;
    if (!hasActiveOverride && !this.hadVisualOverride) {
      return;
    }
    this.hadVisualOverride = hasActiveOverride;

    const base = paletteController.getCurrentSkyAndLighting();

    // Blend sky/fog/hemi colors smoothly over the active palette
    if (this.skyCurrentBlend > 0.0005) {
      this.skyBlendedColors.skyZenith
        .copy(base.skyZenith)
        .lerp(this.skyCurrentColors.skyZenith, this.skyCurrentBlend);
      this.skyBlendedColors.skyMid
        .copy(base.skyMid)
        .lerp(this.skyCurrentColors.skyMid, this.skyCurrentBlend);
      this.skyBlendedColors.skyHorizon
        .copy(base.skyHorizon)
        .lerp(this.skyCurrentColors.skyHorizon, this.skyCurrentBlend);
      this.skyBlendedColors.fog
        .copy(base.fog)
        .lerp(this.skyCurrentColors.fog, this.skyCurrentBlend);
      this.skyBlendedColors.hemiSky
        .copy(base.hemiSky)
        .lerp(this.skyCurrentColors.hemiSky, this.skyCurrentBlend);
    } else {
      this.skyBlendedColors.skyZenith.copy(base.skyZenith);
      this.skyBlendedColors.skyMid.copy(base.skyMid);
      this.skyBlendedColors.skyHorizon.copy(base.skyHorizon);
      this.skyBlendedColors.fog.copy(base.fog);
      this.skyBlendedColors.hemiSky.copy(base.hemiSky);
    }

    // Apply twilight fog dimming during eclipse / deep sunset so horizon matches dimmed sky
    if (skyDim > 0.0005) {
      const fogDimFactor = THREE.MathUtils.lerp(1.0, 0.44, skyDim);
      this.skyBlendedColors.fog.multiplyScalar(fogDimFactor);
    }

    skySun.setSkyColors(this.skyBlendedColors);
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(this.skyBlendedColors.fog);
    }
    hemiLight.color.copy(this.skyBlendedColors.hemiSky);

    // Apply atmospheric lighting modulation during eclipse or sunset
    const keyScale = THREE.MathUtils.lerp(1.0, 0.42, skyDim);
    const hemiScale = THREE.MathUtils.lerp(1.0, 0.72, skyDim);
    const rimScale = THREE.MathUtils.lerp(1.0, 1.24, this.sunCurrentEclipse);
    keyLight.intensity = base.keyIntensity * keyScale;
    hemiLight.intensity = base.hemiIntensity * hemiScale;
    rimLight.intensity = base.rimIntensity * rimScale;
  }
}
