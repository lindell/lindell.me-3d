import * as THREE from 'three';

export interface TerminalBannerController {
  texture: THREE.CanvasTexture;
  update(elapsedSeconds: number): void;
  reset(): void;
  dispose(): void;
}

// ~2.2x projected CRT footprint (154x111 -> 340x246) with LinearFilter and
// generateMipmaps=false so ~2:1 GPU downsampling keeps every stroke solid and crisp.
const CANVAS_W = 340;
const CANVAS_H = 246;
const BLINK_PERIOD = 1.0;

/**
 * Draws crisp regular/medium monospace text with explicit extra tracking so adjacent
 * glyphs retain clean dark separation after the 480x270 CRT post-pass.
 */
function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  startX: number,
  baselineY: number,
  color: string,
  extraTrackingPx: number
): number {
  ctx.fillStyle = color;
  let x = startX;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    ctx.fillText(ch, Math.round(x), baselineY);
    x += ctx.measureText(ch).width + extraTrackingPx;
  }
  return x;
}

/**
 * Creates the crisp CRT welcome banner CanvasTexture.
 * Uses 336x244 (~2x screen pixel footprint) with LinearFilter and generateMipmaps=false
 * so strokes ($ a o l e c v) stay razor-sharp without mipmap smearing or stem dropout.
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
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.anisotropy = 1;
  texture.colorSpace = THREE.SRGBColorSpace;

  let lastCursorOn = true;

  const draw = (cursorOn: boolean): void => {
    // Compensated pre-ACES deep midnight-violet so rendered glass lands on #0D0618
    ctx.fillStyle = '#26163A';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle diagonal dark-glass sheen matching hero_subject.png / hero_mockup.png
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(CANVAS_W * 0.72, 0);
    ctx.lineTo(CANVAS_W * 0.28, CANVAS_H);
    ctx.lineTo(0, CANVAS_H);
    ctx.closePath();
    ctx.fillStyle = 'rgba(170, 130, 225, 0.055)';
    ctx.fill();
    ctx.restore();

    // Subtle dark-glass edge vignette
    const grad = ctx.createRadialGradient(
      CANVAS_W * 0.5,
      CANVAS_H * 0.5,
      CANVAS_H * 0.3,
      CANVAS_W * 0.5,
      CANVAS_H * 0.5,
      CANVAS_W * 0.72
    );
    grad.addColorStop(0, 'rgba(38, 22, 58, 0)');
    grad.addColorStop(1, 'rgba(14, 6, 26, 0.52)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    ctx.font =
      '600 13px "DejaVu Sans Mono", "Liberation Mono", "Cascadia Mono", "Courier New", monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    const padX = 16;
    const startY = 24;
    const lineStep = 26;
    const tracking = 1.0;

    const headerPink = '#FA4296';
    const promptMint = '#00DA8E';
    const outputWhite = '#EFE6FF';

    // Line 1: Pink OS banner
    drawTrackedText(ctx, "LINDELL.ME OS v1.0 // TYPE 'help'", padX, startY, headerPink, tracking);

    // Line 2: Mint prompt + off-white ls
    const prompt = 'johan@lindell:~$ ';
    const afterPromptX = drawTrackedText(
      ctx,
      prompt,
      padX,
      startY + lineStep,
      promptMint,
      tracking
    );
    drawTrackedText(ctx, 'ls', afterPromptX, startY + lineStep, outputWhite, tracking);

    // Line 3: Initial ls entries in uniform crisp #F0E6FF off-white matching hero_mockup.png
    drawTrackedText(
      ctx,
      'about.txt  cv.html  projects/  links/',
      padX,
      startY + lineStep * 2,
      outputWhite,
      0.7
    );

    // Line 4: Prompt + blinking saturated mint block cursor
    const promptY = startY + lineStep * 3 + 1;
    const cursorX = drawTrackedText(ctx, prompt, padX, promptY, promptMint, tracking);
    if (cursorOn) {
      ctx.fillStyle = promptMint;
      ctx.fillRect(Math.round(cursorX + 1), promptY, 7, 13);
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
