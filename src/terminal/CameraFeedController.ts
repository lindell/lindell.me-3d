import { drawPixelGlyph } from './PixelFont';

export type CamFilterMode = 'vapor' | 'phosphor' | 'amber' | 'ascii';

export const CAM_FILTER_MODES: readonly CamFilterMode[] = [
  'vapor',
  'phosphor',
  'amber',
  'ascii',
];

export type CamHudAction = 'cycle_filter' | 'snapshot' | 'exit';

export interface CamStartResult {
  ok: boolean;
  error?: string;
}

const SAMPLE_W = 128;
const SAMPLE_H = 82;
const VIEWPORT_Y = 12;
const VIEWPORT_H = SAMPLE_H * 2; // 164px -> 12 + 164 + 12 = 188px exact

const ASCII_COLS = 40;
const ASCII_ROWS = 14;
const ASCII_RAMP = ' .:-=+*#%@';

// 4x4 Bayer ordered dithering matrix normalized to [-0.5, 0.5]
const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
].map((v) => v / 16 - 0.5);

type RgbTuple = readonly [number, number, number];

const FILTER_PALETTES: Record<Exclude<CamFilterMode, 'ascii'>, readonly RgbTuple[]> = {
  vapor: [
    [13, 6, 24],     // #0D0618 CRT midnight
    [59, 21, 100],   // #3B1564 deep violet
    [180, 155, 255], // #B49BFF lavender
    [255, 126, 182], // #FF7EB6 vapor pink
    [108, 255, 204], // #6CFFCC mint phosphor
  ],
  phosphor: [
    [4, 14, 9],
    [15, 58, 38],
    [41, 143, 98],
    [108, 255, 204],
    [217, 255, 240],
  ],
  amber: [
    [18, 8, 2],
    [74, 33, 6],
    [181, 88, 20],
    [255, 176, 59],
    [255, 240, 184],
  ],
};

const ASCII_COLOR_HEX = ['#4B2D7A', '#A794CF', '#B49BFF', '#FF7EB6', '#6CFFCC'] as const;

interface HudButtonRect {
  action: CamHudAction;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const HUD_BUTTONS: readonly HudButtonRect[] = [
  { action: 'cycle_filter', label: '[F] MODE', x: 8, y: 177, w: 52, h: 10 },
  { action: 'snapshot', label: '[S] SNAP', x: 96, y: 177, w: 52, h: 10 },
  { action: 'exit', label: '[Q] EXIT', x: 196, y: 177, w: 52, h: 10 },
];

export function isCamFilterMode(value: string): value is CamFilterMode {
  return (
    value === 'vapor' ||
    value === 'phosphor' ||
    value === 'amber' ||
    value === 'ascii'
  );
}

/**
 * Manages webcam capability detection (`enumerateDevices` + `devicechange`),
 * opt-in `getUserMedia` capture, zero-allocation CRT Bayer dithering / ASCII rendering,
 * and ASCII snapshot generation.
 */
export class CameraFeedController {
  private available = false;
  private active = false;
  private starting = false;
  private filter: CamFilterMode = 'vapor';
  private hoveredAction: CamHudAction | null = null;

  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;

  // Offscreen sampling buffers (reused every frame)
  private readonly sampleCanvas: HTMLCanvasElement;
  private readonly sampleCtx: CanvasRenderingContext2D;
  private readonly outCanvas: HTMLCanvasElement;
  private readonly outCtx: CanvasRenderingContext2D;
  private readonly outImageData: ImageData;

  private readonly asciiSampleCanvas: HTMLCanvasElement;
  private readonly asciiSampleCtx: CanvasRenderingContext2D;

  // Running auto-contrast envelope
  private runningMin = 24;
  private runningMax = 232;

  private startedAtSec = 0;
  private lastElapsedSec = 0;
  private flashRemainingSec = 0;
  private toastText = '';
  private toastRemainingSec = 0;
  private disposed = false;

  private onAvailabilityChange: ((available: boolean) => void) | null = null;
  private readonly onDeviceChangeBound: () => void;

  constructor(onAvailabilityChange?: (available: boolean) => void) {
    this.onAvailabilityChange = onAvailabilityChange ?? null;

    this.sampleCanvas = document.createElement('canvas');
    this.sampleCanvas.width = SAMPLE_W;
    this.sampleCanvas.height = SAMPLE_H;
    const sCtx = this.sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sCtx) throw new Error('Failed to create camera sample canvas');
    sCtx.imageSmoothingEnabled = true;
    this.sampleCtx = sCtx;

    this.outCanvas = document.createElement('canvas');
    this.outCanvas.width = SAMPLE_W;
    this.outCanvas.height = SAMPLE_H;
    const oCtx = this.outCanvas.getContext('2d');
    if (!oCtx) throw new Error('Failed to create camera output canvas');
    oCtx.imageSmoothingEnabled = false;
    this.outCtx = oCtx;
    this.outImageData = oCtx.createImageData(SAMPLE_W, SAMPLE_H);

    this.asciiSampleCanvas = document.createElement('canvas');
    this.asciiSampleCanvas.width = ASCII_COLS;
    this.asciiSampleCanvas.height = ASCII_ROWS;
    const aCtx = this.asciiSampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!aCtx) throw new Error('Failed to create ASCII sample canvas');
    aCtx.imageSmoothingEnabled = true;
    this.asciiSampleCtx = aCtx;

    this.onDeviceChangeBound = () => {
      void this.probeAvailability();
    };

    if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
      if (typeof navigator.mediaDevices.addEventListener === 'function') {
        navigator.mediaDevices.addEventListener('devicechange', this.onDeviceChangeBound);
      }
      void this.probeAvailability();
    }
  }

  public isAvailable(): boolean {
    return this.available;
  }

  public isActive(): boolean {
    return this.active;
  }

  public isStarting(): boolean {
    return this.starting;
  }

  public getFilter(): CamFilterMode {
    return this.filter;
  }

  public setFilter(mode: CamFilterMode): void {
    this.filter = mode;
  }

  public cycleFilter(step = 1): CamFilterMode {
    const idx = CAM_FILTER_MODES.indexOf(this.filter);
    const nextIdx = (idx + step + CAM_FILTER_MODES.length) % CAM_FILTER_MODES.length;
    this.filter = CAM_FILTER_MODES[nextIdx];
    return this.filter;
  }

  public setHoveredAction(action: CamHudAction | null): boolean {
    if (this.hoveredAction === action) return false;
    this.hoveredAction = action;
    return true;
  }

  public hitTestCanvasPoint(canvasX: number, canvasY: number, tolerancePx = 2): CamHudAction | null {
    for (const btn of HUD_BUTTONS) {
      if (
        canvasX >= btn.x - tolerancePx &&
        canvasX <= btn.x + btn.w + tolerancePx &&
        canvasY >= btn.y - tolerancePx &&
        canvasY <= btn.y + btn.h + tolerancePx
      ) {
        return btn.action;
      }
    }
    return null;
  }

  public async probeAvailability(): Promise<boolean> {
    if (this.disposed) return false;
    let nextAvailable = false;

    try {
      const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
      if (md && typeof md.getUserMedia === 'function' && typeof md.enumerateDevices === 'function') {
        const devices = await md.enumerateDevices();
        nextAvailable = devices.some((d) => d.kind === 'videoinput');
      }
    } catch {
      nextAvailable = false;
    }

    if (this.disposed) return false;
    if (nextAvailable !== this.available) {
      this.available = nextAvailable;
      this.onAvailabilityChange?.(this.available);
    }
    return this.available;
  }

  public async start(filter?: CamFilterMode): Promise<CamStartResult> {
    if (this.disposed) {
      return { ok: false, error: 'camera controller disposed' };
    }
    if (filter) {
      this.filter = filter;
    }
    if (this.active) {
      return { ok: true };
    }
    if (this.starting) {
      return { ok: true };
    }

    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md || typeof md.getUserMedia !== 'function') {
      return { ok: false, error: 'no camera detected' };
    }

    const detected = await this.probeAvailability();
    if (!detected) {
      return { ok: false, error: 'no camera detected' };
    }

    this.starting = true;
    try {
      const stream = await md.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 320 },
          height: { ideal: 240 },
        },
        audio: false,
      });

      if (this.disposed || !this.starting) {
        for (const track of stream.getTracks()) track.stop();
        return { ok: false, error: 'cancelled' };
      }

      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.srcObject = stream;

      try {
        await video.play();
      } catch {
        // Ignore autoplay promise rejection if already playing or mocked
      }

      if (this.disposed || !this.starting) {
        for (const track of stream.getTracks()) track.stop();
        video.srcObject = null;
        return { ok: false, error: 'cancelled' };
      }

      this.stream = stream;
      this.video = video;
      this.active = true;
      this.starting = false;
      this.startedAtSec = this.lastElapsedSec;
      this.runningMin = 24;
      this.runningMax = 232;
      this.flashRemainingSec = 0;
      this.toastText = '';
      this.toastRemainingSec = 0;
      return { ok: true };
    } catch (err) {
      this.starting = false;
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        return { ok: false, error: 'permission denied' };
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        this.available = false;
        this.onAvailabilityChange?.(false);
        return { ok: false, error: 'no camera detected' };
      }
      if (name === 'NotReadableError' || name === 'TrackStartError') {
        return { ok: false, error: 'camera is busy or unavailable' };
      }
      return { ok: false, error: 'failed to access camera' };
    }
  }

  public stop(): boolean {
    const wasActive = this.active || this.starting;
    this.starting = false;
    this.active = false;
    this.hoveredAction = null;
    this.flashRemainingSec = 0;
    this.toastText = '';
    this.toastRemainingSec = 0;

    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore stop errors
        }
      }
      this.stream = null;
    }

    if (this.video) {
      try {
        this.video.pause();
        this.video.srcObject = null;
      } catch {
        // Ignore video cleanup errors
      }
      this.video = null;
    }

    return wasActive;
  }

  public showToast(text: string, durationSec = 1.8): void {
    this.toastText = text;
    this.toastRemainingSec = durationSec;
  }

  public triggerFlash(): void {
    this.flashRemainingSec = 0.14;
  }

  public captureAsciiSnapshot(): string {
    const sampled = this.sampleVideoToCanvas(this.asciiSampleCtx, ASCII_COLS, ASCII_ROWS);
    if (!sampled) {
      return '[CRT-CAM SNAPSHOT — NO SIGNAL]';
    }
    const pixels = this.asciiSampleCtx.getImageData(0, 0, ASCII_COLS, ASCII_ROWS).data;
    const minVal = this.runningMin;
    const invSpan = 1 / Math.max(24, this.runningMax - minVal);
    const lines: string[] = [
      `--- CRT-CAM SNAP (${this.filter.toUpperCase()}) ---`,
    ];

    for (let y = 0; y < ASCII_ROWS; y++) {
      let row = '';
      for (let x = 0; x < ASCII_COLS; x++) {
        const idx = (y * ASCII_COLS + x) * 4;
        const lum = 0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2];
        const norm = Math.max(0, Math.min(1, (lum - minVal) * invSpan));
        const charIdx = Math.min(ASCII_RAMP.length - 1, Math.floor(norm * ASCII_RAMP.length));
        row += ASCII_RAMP[charIdx];
      }
      lines.push(row);
    }

    return lines.join('\n');
  }

  private sampleVideoToCanvas(
    ctx: CanvasRenderingContext2D,
    targetW: number,
    targetH: number
  ): boolean {
    const video = this.video;
    if (!video || video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
      return false;
    }

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const targetAspect = 256 / VIEWPORT_H;
    const srcAspect = vw / vh;

    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;
    if (srcAspect > targetAspect) {
      sw = vh * targetAspect;
      sx = (vw - sw) * 0.5;
    } else {
      sh = vw / targetAspect;
      sy = (vh - sh) * 0.5;
    }

    // Mirror horizontally like a natural webcam mirror
    ctx.save();
    ctx.translate(targetW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, targetW, targetH);
    ctx.restore();
    return true;
  }

  public renderToCrt(
    ctx: CanvasRenderingContext2D,
    canvasW: number,
    canvasH: number,
    elapsedSec: number
  ): void {
    const dt = Math.max(0, elapsedSec - this.lastElapsedSec);
    this.lastElapsedSec = elapsedSec;
    if (this.flashRemainingSec > 0) {
      this.flashRemainingSec = Math.max(0, this.flashRemainingSec - dt);
    }
    if (this.toastRemainingSec > 0) {
      this.toastRemainingSec = Math.max(0, this.toastRemainingSec - dt);
    }

    // Clear full CRT background
    ctx.fillStyle = '#0D0618';
    ctx.fillRect(0, 0, canvasW, canvasH);

    // 1. Render live video viewport
    if (this.filter === 'ascii') {
      this.renderAsciiViewport(ctx, canvasW);
    } else {
      this.renderDitheredViewport(ctx, canvasW);
    }

    // 2. Corner viewfinder brackets
    ctx.fillStyle = '#6CFFCC';
    const bx0 = 5;
    const bx1 = canvasW - 6;
    const by0 = VIEWPORT_Y + 4;
    const by1 = VIEWPORT_Y + VIEWPORT_H - 5;
    const bLen = 7;
    // Top-left
    ctx.fillRect(bx0, by0, bLen, 1);
    ctx.fillRect(bx0, by0, 1, bLen);
    // Top-right
    ctx.fillRect(bx1 - bLen + 1, by0, bLen, 1);
    ctx.fillRect(bx1, by0, 1, bLen);
    // Bottom-left
    ctx.fillRect(bx0, by1, bLen, 1);
    ctx.fillRect(bx0, by1 - bLen + 1, 1, bLen);
    // Bottom-right
    ctx.fillRect(bx1 - bLen + 1, by1, bLen, 1);
    ctx.fillRect(bx1, by1 - bLen + 1, 1, bLen);

    // 3. Top status bar
    ctx.fillStyle = '#0D0618';
    ctx.fillRect(0, 0, canvasW, VIEWPORT_Y);
    const recBlink = Math.floor((elapsedSec - this.startedAtSec) * 2) % 2 === 0;
    if (recBlink) {
      ctx.fillStyle = '#FF6E8A';
      ctx.fillRect(8, 3, 4, 5);
    }
    this.drawText(ctx, 'REC', 15, 2, '#FF7EB6');
    this.drawText(ctx, `CRT-CAM // ${this.filter.toUpperCase()}`, 44, 2, '#F0E6FF');

    const runSecs = Math.max(0, Math.floor(elapsedSec - this.startedAtSec));
    const mm = String(Math.floor(runSecs / 60)).padStart(2, '0');
    const ss = String(runSecs % 60).padStart(2, '0');
    this.drawText(ctx, `${mm}:${ss}`, canvasW - 38, 2, '#6CFFCC');

    // 4. Optional snapshot toast overlay
    if (this.toastRemainingSec > 0 && this.toastText) {
      const tw = this.toastText.length * 6 + 10;
      const tx = Math.max(4, Math.floor((canvasW - tw) * 0.5));
      const ty = VIEWPORT_Y + VIEWPORT_H - 18;
      ctx.fillStyle = '#0D0618';
      ctx.fillRect(tx, ty, tw, 12);
      ctx.fillStyle = '#6CFFCC';
      ctx.fillRect(tx, ty, tw, 1);
      ctx.fillRect(tx, ty + 11, tw, 1);
      this.drawText(ctx, this.toastText, tx + 5, ty + 2, '#6CFFCC');
    }

    // 5. Camera shutter flash
    if (this.flashRemainingSec > 0) {
      const alpha = Math.min(0.85, (this.flashRemainingSec / 0.14) * 0.85);
      ctx.fillStyle = `rgba(240, 230, 255, ${alpha.toFixed(3)})`;
      ctx.fillRect(0, VIEWPORT_Y, canvasW, VIEWPORT_H);
    }

    // 6. Bottom interactive HUD bar
    ctx.fillStyle = '#0D0618';
    ctx.fillRect(0, VIEWPORT_Y + VIEWPORT_H, canvasW, canvasH - (VIEWPORT_Y + VIEWPORT_H));
    for (const btn of HUD_BUTTONS) {
      const hovered = this.hoveredAction === btn.action;
      if (hovered) {
        ctx.fillStyle = '#6CFFCC';
        ctx.fillRect(btn.x - 1, btn.y, btn.w, btn.h);
      }
      this.drawText(ctx, btn.label, btn.x + 1, btn.y + 1, hovered ? '#0D0618' : '#6CFFCC');
    }
  }

  private renderDitheredViewport(ctx: CanvasRenderingContext2D, canvasW: number): void {
    const sampled = this.sampleVideoToCanvas(this.sampleCtx, SAMPLE_W, SAMPLE_H);
    if (!sampled) {
      this.drawText(ctx, 'WARMING UP CRT SENSOR...', 56, 88, '#A794CF');
      return;
    }

    const src = this.sampleCtx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
    const dst = this.outImageData.data;
    const palette = FILTER_PALETTES[this.filter === 'ascii' ? 'vapor' : this.filter];
    const maxIdx = palette.length - 1;

    // Fast sampled min/max for smooth auto-contrast
    let frameMin = 255;
    let frameMax = 0;
    for (let i = 0; i < src.length; i += 16) {
      const lum = 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
      if (lum < frameMin) frameMin = lum;
      if (lum > frameMax) frameMax = lum;
    }
    if (frameMax - frameMin > 12) {
      this.runningMin = this.runningMin * 0.88 + frameMin * 0.12;
      this.runningMax = this.runningMax * 0.88 + frameMax * 0.12;
    }
    const minVal = this.runningMin;
    const invSpan = 1 / Math.max(28, this.runningMax - minVal);

    for (let y = 0; y < SAMPLE_H; y++) {
      const bayerRow = (y & 3) * 4;
      for (let x = 0; x < SAMPLE_W; x++) {
        const idx = (y * SAMPLE_W + x) * 4;
        const lum = 0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2];
        const norm = Math.max(0, Math.min(1, (lum - minVal) * invSpan));
        const dither = BAYER_4X4[bayerRow + (x & 3)] * 0.22;
        const level = Math.max(0, Math.min(maxIdx, Math.round((norm + dither) * maxIdx)));
        const rgb = palette[level];
        dst[idx] = rgb[0];
        dst[idx + 1] = rgb[1];
        dst[idx + 2] = rgb[2];
        dst[idx + 3] = 255;
      }
    }

    this.outCtx.putImageData(this.outImageData, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.outCanvas, 0, 0, SAMPLE_W, SAMPLE_H, 0, VIEWPORT_Y, canvasW, VIEWPORT_H);
  }

  private renderAsciiViewport(ctx: CanvasRenderingContext2D, _canvasW: number): void {
    const sampled = this.sampleVideoToCanvas(this.asciiSampleCtx, ASCII_COLS, ASCII_ROWS);
    if (!sampled) {
      this.drawText(ctx, 'WARMING UP CRT SENSOR...', 56, 88, '#A794CF');
      return;
    }

    const src = this.asciiSampleCtx.getImageData(0, 0, ASCII_COLS, ASCII_ROWS).data;
    let frameMin = 255;
    let frameMax = 0;
    for (let i = 0; i < src.length; i += 8) {
      const lum = 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
      if (lum < frameMin) frameMin = lum;
      if (lum > frameMax) frameMax = lum;
    }
    if (frameMax - frameMin > 12) {
      this.runningMin = this.runningMin * 0.88 + frameMin * 0.12;
      this.runningMax = this.runningMax * 0.88 + frameMax * 0.12;
    }
    const minVal = this.runningMin;
    const invSpan = 1 / Math.max(28, this.runningMax - minVal);

    for (let row = 0; row < ASCII_ROWS; row++) {
      const y = VIEWPORT_Y + 6 + row * 11;
      for (let col = 0; col < ASCII_COLS; col++) {
        const idx = (row * ASCII_COLS + col) * 4;
        const lum = 0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2];
        const norm = Math.max(0, Math.min(1, (lum - minVal) * invSpan));
        const charIdx = Math.min(ASCII_RAMP.length - 1, Math.floor(norm * ASCII_RAMP.length));
        const ch = ASCII_RAMP[charIdx];
        if (ch === ' ') continue;
        const colorIdx = Math.min(
          ASCII_COLOR_HEX.length - 1,
          Math.floor(norm * ASCII_COLOR_HEX.length)
        );
        drawPixelGlyph(ctx, ch, 8 + col * 6, y, ASCII_COLOR_HEX[colorIdx], 6, 11);
      }
    }
  }

  private drawText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    color: string
  ): void {
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === ' ') continue;
      drawPixelGlyph(ctx, ch, x + i * 6, y, color, 6, 11);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.removeEventListener === 'function'
    ) {
      navigator.mediaDevices.removeEventListener('devicechange', this.onDeviceChangeBound);
    }
  }
}
