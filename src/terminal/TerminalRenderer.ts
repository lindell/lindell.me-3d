import * as THREE from 'three';
import { StyledLine, TerminalColorRole } from './ShellCommands';
import { drawPixelGlyph, GLYPH_H, GLYPH_W } from './PixelFont';

export const TERMINAL_COLS = 40;
export const TERMINAL_ROWS = 16;
const MAX_SCROLLBACK_LINES = 200;

// Exact integer pixel-art canvas: 40 cols x 6px = 240px (+16px pad = 256px),
// 16 rows x 11px = 176px (+12px pad = 188px). Aspect 256/188 = 1.362 matches
// ScreenSurface physical aspect (0.62 / 0.45 = 1.378) within ~1% for crisp square pixels.
export const TERMINAL_CANVAS_W = 256;
export const TERMINAL_CANVAS_H = 188;
const PAD_X = 8;
const PAD_Y = 7;
const CELL_W = 6;
const LINE_STEP = 11;
const BLINK_HALF_PERIOD = 0.53;
const BLINK_PERIOD = BLINK_HALF_PERIOD * 2;

const BG_HEX = '#0D0618';

// Exact canonical DESIGN.md vaporwave terminal palette (rendered directly in sRGB by the high-res screen pass)
const COLOR_HEX: Record<TerminalColorRole, string> = {
  header: '#FF7EB6',
  prompt: '#6CFFCC',
  text: '#F0E6FF',
  dir: '#B49BFF',
  error: '#FF6E8A',
  muted: '#A794CF',
};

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
 * Interactive 40x16 crisp pixel-art bitmap CanvasTexture terminal renderer
 * composited via the selective high-res CRT screen pass on ScreenSurface.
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
    this.canvas.width = TERMINAL_CANVAS_W;
    this.canvas.height = TERMINAL_CANVAS_H;

    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to acquire 2D canvas context for CRT terminal');
    }
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;
    // LinearFilter paired with fwidth sharp-texel shader in PixelCrtPass yields uniform
    // crisp pixel-art dots at any zoom/DPR without non-integer nearest-neighbor shimmer.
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

    ctx.fillStyle = BG_HEX;
    ctx.fillRect(0, 0, TERMINAL_CANVAS_W, TERMINAL_CANVAS_H);

    const { rows, cursorRow, cursorCol } = this.buildAllDisplayRows();
    const totalRows = rows.length;
    const maxOffset = Math.max(0, totalRows - TERMINAL_ROWS);
    this.scrollOffset = Math.min(this.scrollOffset, maxOffset);

    const endRow = totalRows - this.scrollOffset;
    const startRow = Math.max(0, endRow - TERMINAL_ROWS);

    for (let r = startRow; r < endRow; r++) {
      const displayIdx = r - startRow;
      const y = PAD_Y + displayIdx * LINE_STEP;
      const rowCells = rows[r];

      for (let c = 0; c < rowCells.length; c++) {
        const cell = rowCells[c];
        if (cell.ch === ' ') continue;
        drawPixelGlyph(
          ctx,
          cell.ch,
          PAD_X + c * CELL_W,
          y,
          COLOR_HEX[cell.color],
          CELL_W,
          LINE_STEP
        );
      }

      if (r === cursorRow && this.lastCursorOn) {
        const cx = PAD_X + cursorCol * CELL_W;
        const underChar = rowCells[cursorCol];
        ctx.fillStyle = COLOR_HEX.prompt;
        ctx.fillRect(cx, y, GLYPH_W, GLYPH_H);
        if (underChar && underChar.ch !== ' ') {
          drawPixelGlyph(ctx, underChar.ch, cx, y, BG_HEX, CELL_W, LINE_STEP);
        }
      }
    }

    // Subtle vertical scroll thumb when viewing scrollback
    if (maxOffset > 0 && this.scrollOffset > 0) {
      const trackTop = PAD_Y;
      const trackH = TERMINAL_ROWS * LINE_STEP;
      const thumbH = Math.max(12, Math.round((TERMINAL_ROWS / totalRows) * trackH));
      const ratio = 1 - this.scrollOffset / maxOffset;
      const thumbY = trackTop + Math.round(ratio * (trackH - thumbH));
      ctx.fillStyle = '#6CFFCC';
      ctx.fillRect(TERMINAL_CANVAS_W - 3, thumbY, 2, thumbH);
    }
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
