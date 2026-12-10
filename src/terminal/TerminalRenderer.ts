import * as THREE from 'three';
import { StyledLine, TerminalClickAction, TerminalColorRole } from './ShellCommands';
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

// Subtle dotted underline hues for clickable terminal segments at rest
const UNDERLINE_HEX: Record<TerminalColorRole, string> = {
  header: '#B85A8A',
  prompt: '#3EA88A',
  text: '#7D6BA8',
  dir: '#8A73CC',
  error: '#B85168',
  muted: '#6E5E91',
};

export interface VisibleTerminalSpan {
  displayRow: number;
  startCol: number;
  endCol: number; // exclusive
}

export interface VisibleTerminalItem {
  id: string;
  lineId: number;
  text: string;
  label: string;
  action: TerminalClickAction;
  spans: VisibleTerminalSpan[];
}

const PROMPT_LINE_ID = Number.MAX_SAFE_INTEGER;

interface ScrollbackEntry {
  lineId: number;
  styled: StyledLine;
}

interface CellChar {
  ch: string;
  color: TerminalColorRole;
  itemId: string | null;
  lineId: number;
  action?: TerminalClickAction;
}

type WrappedRow = CellChar[];

function describeActionLabel(text: string, action: TerminalClickAction): string {
  if (action.type === 'run_command') {
    return action.label ?? `Run ${action.command}`;
  }
  if (action.type === 'cd_and_ls') {
    if (action.displayPath === '~') {
      return 'Return to home directory ~';
    }
    return `Open directory ${action.displayPath}`;
  }
  if (action.type === 'open_file') {
    return `Open file ${action.displayPath}`;
  }
  if (action.url.startsWith('mailto:')) {
    return action.label
      ? `${action.label} (${action.url.slice(7)})`
      : `Send email to ${action.url.slice(7)}`;
  }
  const base = action.label ?? `Open ${text}`;
  return base.toLowerCase().includes('new tab') ? base : `${base} (opens in new tab)`;
}

function wrapStyledLine(
  styled: StyledLine,
  cols: number,
  lineKey: string,
  lineId: number
): WrappedRow[] {
  const flat: CellChar[] = [];
  for (let segIdx = 0; segIdx < styled.length; segIdx++) {
    const segment = styled[segIdx];
    const itemId = segment.action ? `${lineKey}_s${segIdx}` : null;
    for (let i = 0; i < segment.text.length; i++) {
      flat.push({
        ch: segment.text[i],
        color: segment.color,
        itemId,
        lineId,
        action: segment.action,
      });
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
 * Maps a raycast UV on `ScreenSurface` through the exact barrel curvature warp
 * used in `PixelCrtPass.ts` into `TerminalRenderer` 2D canvas pixel coordinates.
 */
export function screenUvToCanvasPoint(u: number, v: number): { x: number; y: number } {
  const cx = u * 2.0 - 1.0;
  const cy = v * 2.0 - 1.0;
  const warpedCx = cx * (0.99 + 0.024 * cy * cy);
  const warpedCy = cy * (0.99 + 0.03 * cx * cx);
  const warpedU = warpedCx * 0.5 + 0.5;
  const warpedV = warpedCy * 0.5 + 0.5;
  return {
    x: warpedU * TERMINAL_CANVAS_W,
    y: warpedV * TERMINAL_CANVAS_H,
  };
}

/**
 * Interactive 40x16 crisp pixel-art bitmap CanvasTexture terminal renderer
 * composited via the selective high-res CRT screen pass on ScreenSurface.
 */
export class TerminalRenderer {
  public readonly texture: THREE.CanvasTexture;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  private scrollbackLines: ScrollbackEntry[] = [];
  private nextLineId = 1;
  private promptPrefix = 'johan@lindell:~$ ';
  private inputBuffer = '';
  private cursorPos = 0;
  private scrollOffset = 0;

  private hoveredItemId: string | null = null;
  private focusedItemId: string | null = null;
  private tabAnchorLineId: number | null = null;
  private visibleItems: VisibleTerminalItem[] = [];
  private visibleItemsSignature = '';
  private onVisibleItemsChange: (() => void) | null = null;

  private blinkStartSeconds = 0;
  private lastElapsedSeconds = 0;
  private lastCursorOn = true;
  private dirty = true;
  private customFrameRenderer:
    | ((ctx: CanvasRenderingContext2D, w: number, h: number, elapsedSec: number) => void)
    | null = null;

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
    this.nextLineId = 1;
    this.scrollbackLines = [
      {
        lineId: this.nextLineId++,
        styled: [
          { text: "LINDELL.ME OS v1.0 // TYPE '", color: 'header' },
          {
            text: 'help',
            color: 'header',
            action: { type: 'run_command', command: 'help', label: 'Run help' },
          },
          { text: "'", color: 'header' },
        ],
      },
      {
        lineId: this.nextLineId++,
        styled: [
          { text: 'johan@lindell:~$ ', color: 'prompt' },
          { text: 'ls', color: 'text' },
        ],
      },
      {
        lineId: this.nextLineId++,
        styled: [
          {
            text: 'about.txt',
            color: 'text',
            action: { type: 'open_file', absPath: '/home/johan/about.txt', displayPath: 'about.txt' },
          },
          { text: '  ', color: 'text' },
          {
            text: 'cv.html',
            color: 'text',
            action: { type: 'open_file', absPath: '/home/johan/cv.html', displayPath: 'cv.html' },
          },
          { text: '  ', color: 'text' },
          {
            text: 'projects/',
            color: 'dir',
            action: { type: 'cd_and_ls', absPath: '/home/johan/projects', displayPath: 'projects/' },
          },
          { text: '  ', color: 'text' },
          {
            text: 'links/',
            color: 'dir',
            action: { type: 'cd_and_ls', absPath: '/home/johan/links', displayPath: 'links/' },
          },
        ],
      },
    ];
    this.promptPrefix = 'johan@lindell:~$ ';
    this.inputBuffer = '';
    this.cursorPos = 0;
    this.scrollOffset = 0;
    this.hoveredItemId = null;
    this.focusedItemId = null;
    this.tabAnchorLineId = null;
    this.customFrameRenderer = null;
    this.blinkStartSeconds = this.lastElapsedSeconds;
    this.lastCursorOn = true;
    this.dirty = true;
    this.renderIfDirty();
  }

  public clearScreen(): void {
    this.scrollbackLines = [];
    this.scrollOffset = 0;
    this.hoveredItemId = null;
    this.focusedItemId = null;
    this.tabAnchorLineId = null;
    this.dirty = true;
    this.resetBlink();
  }

  public setOnVisibleItemsChange(listener: (() => void) | null): void {
    this.onVisibleItemsChange = listener;
  }

  public getVisibleItems(): readonly VisibleTerminalItem[] {
    return this.visibleItems;
  }

  public getTabAnchorLineId(): number | null {
    return this.tabAnchorLineId;
  }

  public markCommandAnchorBeforeNextAppend(): void {
    this.tabAnchorLineId = this.nextLineId - 1;
  }

  public getHoveredItemId(): string | null {
    return this.hoveredItemId;
  }

  public getFocusedItemId(): string | null {
    return this.focusedItemId;
  }

  public setHoveredItemId(id: string | null): boolean {
    if (this.hoveredItemId === id) return false;
    this.hoveredItemId = id;
    this.dirty = true;
    return true;
  }

  public setFocusedItemId(id: string | null): boolean {
    if (this.focusedItemId === id) return false;
    this.focusedItemId = id;
    this.dirty = true;
    return true;
  }

  public hitTestScreenUv(u: number, v: number, tolerancePx = 0): VisibleTerminalItem | null {
    const pt = screenUvToCanvasPoint(u, v);
    return this.hitTestCanvasPoint(pt.x, pt.y, tolerancePx);
  }

  public hitTestCanvasPoint(
    canvasX: number,
    canvasY: number,
    tolerancePx = 0
  ): VisibleTerminalItem | null {
    let bestItem: VisibleTerminalItem | null = null;
    let bestDistSq = Infinity;

    for (const item of this.visibleItems) {
      for (const span of item.spans) {
        const x0 = PAD_X + span.startCol * CELL_W - 1;
        const x1 = PAD_X + span.endCol * CELL_W;
        const y0 = PAD_Y + span.displayRow * LINE_STEP - 1;
        const y1 = y0 + LINE_STEP;

        if (canvasX >= x0 && canvasX <= x1 && canvasY >= y0 && canvasY <= y1) {
          return item;
        }

        if (tolerancePx > 0) {
          const dx = canvasX < x0 ? x0 - canvasX : canvasX > x1 ? canvasX - x1 : 0;
          const dy = canvasY < y0 ? y0 - canvasY : canvasY > y1 ? canvasY - y1 : 0;
          const distSq = dx * dx + dy * dy;
          if (distSq <= tolerancePx * tolerancePx && distSq < bestDistSq) {
            bestDistSq = distSq;
            bestItem = item;
          }
        }
      }
    }

    return bestItem;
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
    for (const styled of lines) {
      this.scrollbackLines.push({ lineId: this.nextLineId++, styled });
    }
    if (this.scrollbackLines.length > MAX_SCROLLBACK_LINES) {
      this.scrollbackLines.splice(0, this.scrollbackLines.length - MAX_SCROLLBACK_LINES);
    }
    this.scrollOffset = 0;
    this.dirty = true;
    this.resetBlink();
  }

  public echoCommandLine(prompt: string, commandText: string, markAnchor = true): number {
    const lineId = this.nextLineId;
    this.appendLines([
      [
        { text: prompt, color: 'prompt' },
        { text: commandText, color: 'text' },
      ],
    ]);
    if (markAnchor) {
      this.tabAnchorLineId = lineId;
    }
    return lineId;
  }

  public scrollLines(deltaRows: number): boolean {
    const totalRows = this.buildAllDisplayRows().rows.length;
    const maxOffset = Math.max(0, totalRows - TERMINAL_ROWS);
    const next = Math.max(0, Math.min(maxOffset, this.scrollOffset + deltaRows));
    if (next !== this.scrollOffset) {
      this.scrollOffset = next;
      this.dirty = true;
      return true;
    }
    return false;
  }

  public getScrollOffset(): number {
    return this.scrollOffset;
  }

  public getBufferText(): string {
    const lines = this.scrollbackLines.map((l) => l.styled.map((s) => s.text).join(''));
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

  public setCustomFrameRenderer(
    renderer:
      | ((ctx: CanvasRenderingContext2D, w: number, h: number, elapsedSec: number) => void)
      | null
  ): void {
    this.customFrameRenderer = renderer;
    if (renderer) {
      this.hoveredItemId = null;
      this.focusedItemId = null;
      if (this.visibleItems.length > 0) {
        this.visibleItems = [];
        this.visibleItemsSignature = '';
        this.onVisibleItemsChange?.();
      }
    }
    this.dirty = true;
    this.renderIfDirty();
  }

  public hasCustomFrameRenderer(): boolean {
    return this.customFrameRenderer !== null;
  }

  public update(elapsedSeconds: number): void {
    this.lastElapsedSeconds = elapsedSeconds;
    if (this.customFrameRenderer) {
      this.dirty = true;
      this.renderIfDirty();
      return;
    }
    const phase = Math.max(0, elapsedSeconds - this.blinkStartSeconds) % BLINK_PERIOD;
    const cursorOn = phase < BLINK_HALF_PERIOD;
    if (cursorOn !== this.lastCursorOn) {
      this.lastCursorOn = cursorOn;
      this.dirty = true;
    }
    this.renderIfDirty();
  }

  private buildPromptStyledLine(): StyledLine {
    const segs: StyledLine = [];
    const colonIdx = this.promptPrefix.indexOf(':');
    const dollarIdx = this.promptPrefix.lastIndexOf('$ ');
    if (colonIdx >= 0 && dollarIdx > colonIdx + 1) {
      const userHost = this.promptPrefix.slice(0, colonIdx + 1);
      const cwdPart = this.promptPrefix.slice(colonIdx + 1, dollarIdx);
      const suffix = this.promptPrefix.slice(dollarIdx);

      // When navigated away from home (~), make `~` (or root path) clickable to jump back home
      if (cwdPart.startsWith('~/')) {
        segs.push({ text: userHost, color: 'prompt' });
        segs.push({
          text: '~',
          color: 'prompt',
          action: { type: 'cd_and_ls', absPath: '/home/johan', displayPath: '~' },
        });
        segs.push({ text: cwdPart.slice(1) + suffix, color: 'prompt' });
      } else if (cwdPart !== '~') {
        segs.push({ text: userHost, color: 'prompt' });
        segs.push({
          text: cwdPart,
          color: 'prompt',
          action: { type: 'cd_and_ls', absPath: '/home/johan', displayPath: '~' },
        });
        segs.push({ text: suffix, color: 'prompt' });
      } else {
        segs.push({ text: this.promptPrefix, color: 'prompt' });
      }
    } else {
      segs.push({ text: this.promptPrefix, color: 'prompt' });
    }

    segs.push({ text: this.inputBuffer, color: 'text' });
    return segs;
  }

  private buildAllDisplayRows(): {
    rows: WrappedRow[];
    cursorRow: number;
    cursorCol: number;
  } {
    const rows: WrappedRow[] = [];
    for (const entry of this.scrollbackLines) {
      rows.push(...wrapStyledLine(entry.styled, TERMINAL_COLS, `l${entry.lineId}`, entry.lineId));
    }

    const promptStyled = this.buildPromptStyledLine();
    const promptStartRow = rows.length;
    const promptRows = wrapStyledLine(promptStyled, TERMINAL_COLS, 'prompt', PROMPT_LINE_ID);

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

    if (this.customFrameRenderer) {
      this.customFrameRenderer(ctx, TERMINAL_CANVAS_W, TERMINAL_CANVAS_H, this.lastElapsedSeconds);
      return;
    }

    ctx.fillStyle = BG_HEX;
    ctx.fillRect(0, 0, TERMINAL_CANVAS_W, TERMINAL_CANVAS_H);

    const { rows, cursorRow, cursorCol } = this.buildAllDisplayRows();
    const totalRows = rows.length;
    const maxOffset = Math.max(0, totalRows - TERMINAL_ROWS);
    this.scrollOffset = Math.min(this.scrollOffset, maxOffset);

    const endRow = totalRows - this.scrollOffset;
    const startRow = Math.max(0, endRow - TERMINAL_ROWS);

    // Collect visible clickable items and their row/col spans in reading order
    const nextVisibleItems: VisibleTerminalItem[] = [];
    const itemsById = new Map<string, VisibleTerminalItem>();

    for (let r = startRow; r < endRow; r++) {
      const displayIdx = r - startRow;
      const rowCells = rows[r];

      let c = 0;
      while (c < rowCells.length) {
        const cell = rowCells[c];
        if (!cell.itemId || !cell.action) {
          c++;
          continue;
        }
        const id = cell.itemId;
        const startCol = c;
        let spanText = '';
        while (c < rowCells.length && rowCells[c].itemId === id) {
          spanText += rowCells[c].ch;
          c++;
        }
        let item = itemsById.get(id);
        if (!item) {
          item = {
            id,
            lineId: cell.lineId,
            text: spanText,
            label: describeActionLabel(spanText, cell.action),
            action: cell.action,
            spans: [],
          };
          itemsById.set(id, item);
          nextVisibleItems.push(item);
        } else {
          item.text += spanText;
          item.label = describeActionLabel(item.text, item.action);
        }
        item.spans.push({ displayRow: displayIdx, startCol, endCol: c });
      }
    }

    if (this.hoveredItemId && !itemsById.has(this.hoveredItemId)) {
      this.hoveredItemId = null;
    }
    if (this.focusedItemId && !itemsById.has(this.focusedItemId)) {
      this.focusedItemId = null;
    }

    // Draw hover/focus background highlights before glyphs
    const activeIds = new Set<string>();
    if (this.hoveredItemId) activeIds.add(this.hoveredItemId);
    if (this.focusedItemId) activeIds.add(this.focusedItemId);

    for (const item of nextVisibleItems) {
      const isHighlighted = activeIds.has(item.id);
      for (const span of item.spans) {
        const y = PAD_Y + span.displayRow * LINE_STEP;
        const x0 = PAD_X + span.startCol * CELL_W;
        const spanW = (span.endCol - span.startCol) * CELL_W - 1;
        if (isHighlighted) {
          ctx.fillStyle = COLOR_HEX.prompt;
          ctx.fillRect(Math.max(0, x0 - 1), Math.max(0, y - 1), spanW + 2, GLYPH_H + 2);
        } else {
          const sampleCell = rows[startRow + span.displayRow][span.startCol];
          ctx.fillStyle = UNDERLINE_HEX[sampleCell?.color ?? 'text'];
          const underlineY = y + 9;
          for (let px = x0; px < x0 + spanW; px += 2) {
            ctx.fillRect(px, underlineY, 1, 1);
          }
        }
      }
    }

    for (let r = startRow; r < endRow; r++) {
      const displayIdx = r - startRow;
      const y = PAD_Y + displayIdx * LINE_STEP;
      const rowCells = rows[r];

      for (let c = 0; c < rowCells.length; c++) {
        const cell = rowCells[c];
        if (cell.ch === ' ') continue;
        const isHighlighted = Boolean(cell.itemId && activeIds.has(cell.itemId));
        drawPixelGlyph(
          ctx,
          cell.ch,
          PAD_X + c * CELL_W,
          y,
          isHighlighted ? BG_HEX : COLOR_HEX[cell.color],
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

    const nextSig = nextVisibleItems.map((it) => `${it.id}:${it.text}`).join('|');
    this.visibleItems = nextVisibleItems;
    if (nextSig !== this.visibleItemsSignature) {
      this.visibleItemsSignature = nextSig;
      this.onVisibleItemsChange?.();
    }
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
