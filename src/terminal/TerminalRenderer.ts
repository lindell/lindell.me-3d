import * as THREE from 'three';
import { StyledLine, TerminalColorRole } from './ShellCommands';

export const TERMINAL_COLS = 40;
export const TERMINAL_ROWS = 16;
const MAX_SCROLLBACK_LINES = 200;

// ~2.35x projected CRT footprint (154x111 -> 368x266) with LinearFilter and
// generateMipmaps=false. Bold reinforced glyphs + solid fillRect box-drawing keep
// every stroke >= 1 full pixel wide in the 480x270 low-res WebGL pass.
const CANVAS_W = 368;
const CANVAS_H = 266;
const PAD_X = 8;
const CELL_W = 8.8;
const START_Y = 9;
const LINE_STEP = 15.5;
const BLINK_HALF_PERIOD = 0.53;
const BLINK_PERIOD = BLINK_HALF_PERIOD * 2;

const COLOR_HEX: Record<TerminalColorRole, string> = {
  header: '#FF5EA8', // Pre-ACES calibrated -> #FF7EB6
  prompt: '#2BFFB3', // Pre-ACES calibrated -> #6CFFCC
  text: '#F5EEFF',   // Pre-ACES calibrated -> #F0E6FF
  dir: '#C7B0FF',    // Pre-ACES calibrated -> #B49BFF
  error: '#FF7492',  // Pre-ACES calibrated -> #FF6E8A
  muted: '#B8A8DC',  // Secondary metadata
};

const BOX_DRAWING_CHARS = new Set(['├', '└', '─', '│']);

function drawBoxGlyph(
  ctx: CanvasRenderingContext2D,
  ch: string,
  cellX: number,
  cellY: number,
  color: string
): void {
  const x0 = Math.floor(cellX);
  const y0 = Math.floor(cellY);
  const w = Math.ceil(CELL_W);
  const h = Math.ceil(LINE_STEP);
  const midX = Math.round(cellX + CELL_W * 0.5) - 1;
  const midY = Math.round(cellY + LINE_STEP * 0.45);
  const stroke = 2;

  ctx.fillStyle = color;
  if (ch === '│') {
    ctx.fillRect(midX, y0, stroke, h);
  } else if (ch === '─') {
    ctx.fillRect(x0, midY, w, stroke);
  } else if (ch === '├') {
    ctx.fillRect(midX, y0, stroke, h);
    ctx.fillRect(midX, midY, x0 + w - midX, stroke);
  } else if (ch === '└') {
    ctx.fillRect(midX, y0, stroke, midY - y0 + stroke);
    ctx.fillRect(midX, midY, x0 + w - midX, stroke);
  }
}

function drawCrispGlyph(
  ctx: CanvasRenderingContext2D,
  ch: string,
  cellX: number,
  cellY: number,
  color: string
): void {
  if (BOX_DRAWING_CHARS.has(ch)) {
    drawBoxGlyph(ctx, ch, cellX, cellY, color);
    return;
  }

  ctx.save();
  ctx.translate(cellX + 0.4, cellY + 0.5);
  ctx.scale(0.89, 0.94);
  ctx.lineWidth = 0.35;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.strokeText(ch, 0, 0);
  ctx.fillText(ch, 0, 0);
  ctx.restore();
}

interface CellChar {
  ch: string;
  color: TerminalColorRole;
}

type WrappedRow = CellChar[];

function wrapStyledLine(styled: StyledLine, cols: number): WrappedRow[] {
  const flat: CellChar[] = [];
  for (const segment of styled) {
    for (let i = 0; i < segment.text.length; i++) {
      flat.push({ ch: segment.text[i], color: segment.color });
    }
  }

  if (flat.length === 0) {
    return [[]];
  }

  const rows: WrappedRow[] = [];
  for (let i = 0; i < flat.length; i += cols) {
    rows.push(flat.slice(i, i + cols));
  }
  return rows;
}

/**
 * Interactive 40x16 CanvasTexture terminal renderer mapped onto ScreenSurface.
 * Tracks dirty state so texture.needsUpdate is flagged only on visual changes.
 */
export class TerminalRenderer {
  public readonly texture: THREE.CanvasTexture;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  private scrollbackLines: StyledLine[] = [];
  private promptPrefix = 'johan@lindell:~$ ';
  private inputBuffer = '';
  private cursorPos = 0;
  private scrollOffset = 0;

  private blinkStartSeconds = 0;
  private lastElapsedSeconds = 0;
  private lastCursorOn = true;
  private dirty = true;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = CANVAS_W;
    this.canvas.height = CANVAS_H;

    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to acquire 2D canvas context for CRT terminal');
    }
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.anisotropy = 1;
    this.texture.colorSpace = THREE.SRGBColorSpace;

    this.reset();
  }

  public reset(): void {
    this.scrollbackLines = [
      [{ text: "LINDELL.ME OS v1.0 // TYPE 'help'", color: 'header' }],
      [
        { text: 'johan@lindell:~$ ', color: 'prompt' },
        { text: 'ls', color: 'text' },
      ],
      [{ text: 'about.txt  cv.html  projects/  links/', color: 'text' }],
    ];
    this.promptPrefix = 'johan@lindell:~$ ';
    this.inputBuffer = '';
    this.cursorPos = 0;
    this.scrollOffset = 0;
    this.blinkStartSeconds = this.lastElapsedSeconds;
    this.lastCursorOn = true;
    this.dirty = true;
    this.renderIfDirty();
  }

  public clearScreen(): void {
    this.scrollbackLines = [];
    this.scrollOffset = 0;
    this.dirty = true;
    this.resetBlink();
  }

  public setPromptPrefix(prefix: string): void {
    if (this.promptPrefix !== prefix) {
      this.promptPrefix = prefix;
      this.dirty = true;
    }
  }

  public setInputState(buffer: string, cursorPos: number): void {
    const clampedPos = Math.max(0, Math.min(buffer.length, cursorPos));
    if (this.inputBuffer !== buffer || this.cursorPos !== clampedPos) {
      this.inputBuffer = buffer;
      this.cursorPos = clampedPos;
      this.scrollOffset = 0;
      this.dirty = true;
    }
    this.resetBlink();
  }

  public appendLines(lines: StyledLine[]): void {
    for (const line of lines) {
      this.scrollbackLines.push(line);
    }
    if (this.scrollbackLines.length > MAX_SCROLLBACK_LINES) {
      this.scrollbackLines.splice(0, this.scrollbackLines.length - MAX_SCROLLBACK_LINES);
    }
    this.scrollOffset = 0;
    this.dirty = true;
    this.resetBlink();
  }

  public echoCommandLine(prompt: string, commandText: string): void {
    this.appendLines([
      [
        { text: prompt, color: 'prompt' },
        { text: commandText, color: 'text' },
      ],
    ]);
  }

  public scrollLines(deltaRows: number): void {
    const totalRows = this.buildAllDisplayRows().rows.length;
    const maxOffset = Math.max(0, totalRows - TERMINAL_ROWS);
    const next = Math.max(0, Math.min(maxOffset, this.scrollOffset + deltaRows));
    if (next !== this.scrollOffset) {
      this.scrollOffset = next;
      this.dirty = true;
    }
  }

  public getScrollOffset(): number {
    return this.scrollOffset;
  }

  public getBufferText(): string {
    const lines = this.scrollbackLines.map((l) => l.map((s) => s.text).join(''));
    lines.push(`${this.promptPrefix}${this.inputBuffer}`);
    return lines.join('\n');
  }

  private resetBlink(): void {
    this.blinkStartSeconds = this.lastElapsedSeconds;
    if (!this.lastCursorOn) {
      this.lastCursorOn = true;
      this.dirty = true;
    }
  }

  public update(elapsedSeconds: number): void {
    this.lastElapsedSeconds = elapsedSeconds;
    const phase = Math.max(0, elapsedSeconds - this.blinkStartSeconds) % BLINK_PERIOD;
    const cursorOn = phase < BLINK_HALF_PERIOD;
    if (cursorOn !== this.lastCursorOn) {
      this.lastCursorOn = cursorOn;
      this.dirty = true;
    }
    this.renderIfDirty();
  }

  private buildAllDisplayRows(): {
    rows: WrappedRow[];
    cursorRow: number;
    cursorCol: number;
  } {
    const rows: WrappedRow[] = [];
    for (const line of this.scrollbackLines) {
      rows.push(...wrapStyledLine(line, TERMINAL_COLS));
    }

    const promptStyled: StyledLine = [
      { text: this.promptPrefix, color: 'prompt' },
      { text: this.inputBuffer, color: 'text' },
    ];
    const promptStartRow = rows.length;
    const promptRows = wrapStyledLine(promptStyled, TERMINAL_COLS);

    const cursorLinearIdx = this.promptPrefix.length + this.cursorPos;
    const cursorRowOffset = Math.floor(cursorLinearIdx / TERMINAL_COLS);
    const cursorCol = cursorLinearIdx % TERMINAL_COLS;

    while (promptRows.length <= cursorRowOffset) {
      promptRows.push([]);
    }

    rows.push(...promptRows);
    return {
      rows,
      cursorRow: promptStartRow + cursorRowOffset,
      cursorCol,
    };
  }

  public renderIfDirty(): void {
    if (!this.dirty) return;
    this.dirty = false;
    this.draw();
    this.texture.needsUpdate = true;
  }

  private draw(): void {
    const ctx = this.ctx;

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
      '700 14px "DejaVu Sans Mono", "Liberation Mono", "Cascadia Mono", "Courier New", monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    const { rows, cursorRow, cursorCol } = this.buildAllDisplayRows();
    const totalRows = rows.length;
    const maxOffset = Math.max(0, totalRows - TERMINAL_ROWS);
    this.scrollOffset = Math.min(this.scrollOffset, maxOffset);

    const endRow = totalRows - this.scrollOffset;
    const startRow = Math.max(0, endRow - TERMINAL_ROWS);

    for (let r = startRow; r < endRow; r++) {
      const displayIdx = r - startRow;
      const y = START_Y + displayIdx * LINE_STEP;
      const rowCells = rows[r];

      for (let c = 0; c < rowCells.length; c++) {
        const cell = rowCells[c];
        if (cell.ch === ' ') continue;
        drawCrispGlyph(ctx, cell.ch, PAD_X + c * CELL_W, y, COLOR_HEX[cell.color]);
      }

      if (r === cursorRow && this.lastCursorOn) {
        const cx = Math.round(PAD_X + cursorCol * CELL_W);
        const cy = Math.round(y);
        const underChar = rowCells[cursorCol];
        ctx.fillStyle = COLOR_HEX.prompt;
        ctx.fillRect(cx, cy, 7, 13);
        if (underChar && underChar.ch !== ' ') {
          drawCrispGlyph(ctx, underChar.ch, PAD_X + cursorCol * CELL_W, y, '#180B29');
        }
      }
    }

    // Subtle vertical scroll thumb when viewing scrollback
    if (maxOffset > 0 && this.scrollOffset > 0) {
      const trackTop = START_Y;
      const trackH = TERMINAL_ROWS * LINE_STEP;
      const thumbH = Math.max(16, Math.round((TERMINAL_ROWS / totalRows) * trackH));
      const ratio = 1 - this.scrollOffset / maxOffset;
      const thumbY = trackTop + Math.round(ratio * (trackH - thumbH));
      ctx.fillStyle = 'rgba(0, 218, 142, 0.45)';
      ctx.fillRect(CANVAS_W - 4, thumbY, 2, thumbH);
    }
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
