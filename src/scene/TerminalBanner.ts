import * as THREE from 'three';

export interface TerminalBannerController {
  texture: THREE.CanvasTexture;
  update(elapsedSeconds: number): void;
  reset(): void;
  dispose(): void;
}

const CANVAS_W = 340;
const CANVAS_H = 244;
const BLINK_PERIOD = 1.06;

/**
 * Creates the static vaporwave CRT welcome banner CanvasTexture for Step 01.
 * Uses flipY = false to match glTF ScreenSurface planar UV convention (v = 0 at top),
 * LinearFilter minification so glyphs remain crisp and legible inside the 480x270
 * low-res WebGL pass, and NearestFilter magnification.
 */
export function createTerminalBanner(): TerminalBannerController {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D canvas context for CRT terminal banner');
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;

  let lastCursorOn = true;

  const draw = (cursorOn: boolean): void => {
    // Deep midnight-violet CRT glass background (lifted slightly so ACES + scanlines land at #0D0618)
    ctx.fillStyle = '#150A26';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle dark-glass edge vignette
    const grad = ctx.createRadialGradient(
      CANVAS_W * 0.5,
      CANVAS_H * 0.5,
      CANVAS_H * 0.32,
      CANVAS_W * 0.5,
      CANVAS_H * 0.5,
      CANVAS_W * 0.72
    );
    grad.addColorStop(0, 'rgba(21, 10, 38, 0)');
    grad.addColorStop(1, 'rgba(8, 3, 16, 0.32)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    ctx.font = 'bold 14px "DejaVu Sans Mono", "Liberation Mono", "Courier New", monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    const padX = 16;
    const startY = 22;
    const lineH = 24;

    // Line 1: Pink OS banner
    ctx.fillStyle = '#FF8CC4';
    ctx.fillText("LINDELL.ME OS v1.0 // TYPE 'help'", padX, startY);

    // Line 2: Prompt + ls
    const prompt = 'johan@lindell:~$ ';
    const promptWidth = ctx.measureText(prompt).width;
    ctx.fillStyle = '#6CFFCC';
    ctx.fillText(prompt, padX, startY + lineH * 1.3);
    ctx.fillStyle = '#F5EEFF';
    ctx.fillText('ls', padX + promptWidth, startY + lineH * 1.3);

    // Line 3: Initial ls entries (fits cleanly within 340px width with right margin)
    let curX = padX;
    const entries: Array<{ text: string; color: string }> = [
      { text: 'about.txt  ', color: '#F5EEFF' },
      { text: 'cv.html  ', color: '#F5EEFF' },
      { text: 'projects/  ', color: '#BCA6FF' },
      { text: 'links/', color: '#BCA6FF' },
    ];
    for (const entry of entries) {
      ctx.fillStyle = entry.color;
      ctx.fillText(entry.text, curX, startY + lineH * 2.35);
      curX += ctx.measureText(entry.text).width;
    }

    // Line 4: Prompt + blinking mint block cursor
    const promptY = startY + lineH * 3.6;
    ctx.fillStyle = '#6CFFCC';
    ctx.fillText(prompt, padX, promptY);

    if (cursorOn) {
      ctx.fillStyle = '#6CFFCC';
      ctx.fillRect(Math.round(padX + promptWidth), promptY + 1, 9, 15);
    }

    texture.needsUpdate = true;
  };

  draw(true);

  return {
    texture,
    update(elapsedSeconds: number) {
      const phase = (elapsedSeconds % BLINK_PERIOD) / BLINK_PERIOD;
      const cursorOn = phase < 0.55;
      if (cursorOn !== lastCursorOn) {
        lastCursorOn = cursorOn;
        draw(cursorOn);
      }
    },
    reset() {
      lastCursorOn = true;
      draw(true);
    },
    dispose() {
      texture.dispose();
    },
  };
}
