import { BUILTIN_COMMANDS, StyledLine } from '../terminal/ShellCommands';
import { VirtualFs } from '../terminal/VirtualFs';

export interface InputControllerOptions {
  canvasEl: HTMLCanvasElement;
  fs: VirtualFs;
  isTerminalActive: () => boolean;
  getPromptPrefix: () => string;
  onBufferChange: (buffer: string, cursorPos: number) => void;
  onSubmit: (commandText: string) => void;
  onInterrupt: (buffer: string) => void;
  onClearScreen: () => void;
  onScroll: (deltaLines: number) => void;
  onPrintCandidates: (lines: StyledLine[]) => void;
  onKeystrokeFeedback: (isSubmit?: boolean) => void;
}

function longestCommonPrefix(items: string[]): string {
  if (items.length === 0) return '';
  let prefix = items[0];
  for (let i = 1; i < items.length; i++) {
    while (!items[i].startsWith(prefix)) {
      prefix = prefix.slice(0, -1);
      if (!prefix) return '';
    }
  }
  return prefix;
}

function isInteractiveElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'BUTTON' || tag === 'A' || tag === 'SELECT' || tag === 'TEXTAREA';
}

/**
 * Manages hidden accessible `#terminal-input`, line editing, history navigation,
 * Tab autocomplete, Ctrl+C/Ctrl+L shortcuts, wheel scrollback, and tactile feedback.
 */
export class InputController {
  private readonly opts: InputControllerOptions;
  private readonly inputEl: HTMLInputElement;

  private buffer = '';
  private cursorPos = 0;
  private history: string[] = [];
  private historyIndex = -1;
  private draftBuffer = '';
  private disposed = false;

  private readonly onCanvasClickBound: () => void;
  private readonly onTouchStartBound: (e: TouchEvent) => void;
  private readonly onTouchEndBound: (e: TouchEvent) => void;
  private readonly onWheelBound: (e: WheelEvent) => void;
  private readonly onWindowKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onInputKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onInputEventBound: () => void;

  private touchStartX = 0;
  private touchStartY = 0;
  private touchTracking = false;

  constructor(opts: InputControllerOptions) {
    this.opts = opts;

    const existing = document.getElementById('terminal-input');
    if (existing instanceof HTMLInputElement) {
      this.inputEl = existing;
    } else {
      this.inputEl = document.createElement('input');
      this.inputEl.id = 'terminal-input';
      this.inputEl.type = 'text';
      document.body.appendChild(this.inputEl);
    }

    this.inputEl.tabIndex = -1;
    this.inputEl.setAttribute('aria-label', 'Terminal command input');
    this.inputEl.setAttribute('autocomplete', 'off');
    this.inputEl.setAttribute('autocapitalize', 'off');
    this.inputEl.setAttribute('autocorrect', 'off');
    this.inputEl.setAttribute('spellcheck', 'false');
    this.inputEl.value = '';

    this.onCanvasClickBound = () => {
      if (this.opts.isTerminalActive()) {
        this.focus();
      }
    };

    this.onTouchStartBound = (e: TouchEvent) => {
      if (!this.opts.isTerminalActive() || e.touches.length !== 1) {
        this.touchTracking = false;
        return;
      }
      this.touchTracking = true;
      this.touchStartX = e.touches[0].clientX;
      this.touchStartY = e.touches[0].clientY;
    };

    this.onTouchEndBound = (e: TouchEvent) => {
      if (!this.touchTracking || !this.opts.isTerminalActive()) {
        this.touchTracking = false;
        return;
      }
      this.touchTracking = false;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dist = Math.hypot(touch.clientX - this.touchStartX, touch.clientY - this.touchStartY);
      if (dist <= 12) {
        this.focus();
      }
    };

    this.onWheelBound = (e: WheelEvent) => {
      if (!this.opts.isTerminalActive()) return;
      e.preventDefault();
      if (Math.abs(e.deltaY) < 0.5) return;
      const lines = e.deltaY < 0 ? 3 : -3;
      this.opts.onScroll(lines);
    };

    this.onWindowKeyDownBound = (e: KeyboardEvent) => {
      if (!this.opts.isTerminalActive()) return;
      if (e.target === this.inputEl) return;
      if (isInteractiveElement(document.activeElement)) return;

      // Focus input and handle immediately so the very first keystroke is never lost
      this.focus();
      if (this.handleSpecialKey(e)) {
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        this.insertText(e.key);
      }
    };

    this.onInputKeyDownBound = (e: KeyboardEvent) => {
      if (!this.opts.isTerminalActive()) return;
      this.handleSpecialKey(e);
    };

    this.onInputEventBound = () => {
      if (!this.opts.isTerminalActive()) {
        this.inputEl.value = '';
        return;
      }
      const typed = this.inputEl.value;
      this.inputEl.value = '';
      if (typed.length > 0) {
        this.insertText(typed);
      }
    };

    this.opts.canvasEl.addEventListener('click', this.onCanvasClickBound);
    this.opts.canvasEl.addEventListener('touchstart', this.onTouchStartBound, { passive: true });
    this.opts.canvasEl.addEventListener('touchend', this.onTouchEndBound, { passive: true });
    this.opts.canvasEl.addEventListener('wheel', this.onWheelBound, { passive: false });
    window.addEventListener('keydown', this.onWindowKeyDownBound);
    this.inputEl.addEventListener('keydown', this.onInputKeyDownBound);
    this.inputEl.addEventListener('input', this.onInputEventBound);
  }

  public focus(): void {
    if (this.disposed) return;
    try {
      this.inputEl.focus({ preventScroll: true });
    } catch {
      this.inputEl.focus();
    }
  }

  public getHistory(): readonly string[] {
    return this.history;
  }

  public pushHistory(commandText: string): void {
    const trimmed = commandText.trim();
    if (!trimmed) return;
    if (this.history[this.history.length - 1] !== trimmed) {
      this.history.push(trimmed);
    }
    this.historyIndex = -1;
    this.draftBuffer = '';
  }

  public reset(): void {
    this.buffer = '';
    this.cursorPos = 0;
    this.history = [];
    this.historyIndex = -1;
    this.draftBuffer = '';
    this.inputEl.value = '';
    this.opts.onBufferChange(this.buffer, this.cursorPos);
  }

  private setBuffer(nextBuffer: string, nextCursor: number): void {
    this.buffer = nextBuffer;
    this.cursorPos = Math.max(0, Math.min(nextBuffer.length, nextCursor));
    this.opts.onBufferChange(this.buffer, this.cursorPos);
  }

  private insertText(raw: string): void {
    const clean = raw.replace(/[\r\n]/g, '');
    if (!clean) return;
    const before = this.buffer.slice(0, this.cursorPos);
    const after = this.buffer.slice(this.cursorPos);
    this.setBuffer(before + clean + after, this.cursorPos + clean.length);
    this.opts.onKeystrokeFeedback();
  }

  private handleSpecialKey(e: KeyboardEvent): boolean {
    if (e.ctrlKey && !e.metaKey && !e.altKey) {
      const lower = e.key.toLowerCase();
      if (lower === 'c') {
        e.preventDefault();
        const prev = this.buffer;
        this.buffer = '';
        this.cursorPos = 0;
        this.historyIndex = -1;
        this.draftBuffer = '';
        this.opts.onInterrupt(prev);
        this.opts.onKeystrokeFeedback();
        return true;
      }
      if (lower === 'l') {
        e.preventDefault();
        this.opts.onClearScreen();
        this.opts.onBufferChange(this.buffer, this.cursorPos);
        this.opts.onKeystrokeFeedback();
        return true;
      }
      if (lower === 'a') {
        e.preventDefault();
        this.setBuffer(this.buffer, 0);
        return true;
      }
      if (lower === 'e') {
        e.preventDefault();
        this.setBuffer(this.buffer, this.buffer.length);
        return true;
      }
    }

    switch (e.key) {
      case 'Enter': {
        e.preventDefault();
        const submitted = this.buffer;
        this.buffer = '';
        this.cursorPos = 0;
        this.historyIndex = -1;
        this.draftBuffer = '';
        this.inputEl.value = '';
        this.pushHistory(submitted);
        this.opts.onSubmit(submitted);
        this.opts.onKeystrokeFeedback(true);
        return true;
      }

      case 'Backspace': {
        e.preventDefault();
        if (this.cursorPos > 0) {
          const next =
            this.buffer.slice(0, this.cursorPos - 1) + this.buffer.slice(this.cursorPos);
          this.setBuffer(next, this.cursorPos - 1);
          this.opts.onKeystrokeFeedback();
        }
        return true;
      }

      case 'Delete': {
        e.preventDefault();
        if (this.cursorPos < this.buffer.length) {
          const next =
            this.buffer.slice(0, this.cursorPos) + this.buffer.slice(this.cursorPos + 1);
          this.setBuffer(next, this.cursorPos);
          this.opts.onKeystrokeFeedback();
        }
        return true;
      }

      case 'ArrowLeft': {
        e.preventDefault();
        if (this.cursorPos > 0) {
          this.setBuffer(this.buffer, this.cursorPos - 1);
        }
        return true;
      }

      case 'ArrowRight': {
        e.preventDefault();
        if (this.cursorPos < this.buffer.length) {
          this.setBuffer(this.buffer, this.cursorPos + 1);
        }
        return true;
      }

      case 'Home': {
        e.preventDefault();
        this.setBuffer(this.buffer, 0);
        return true;
      }

      case 'End': {
        e.preventDefault();
        this.setBuffer(this.buffer, this.buffer.length);
        return true;
      }

      case 'ArrowUp': {
        e.preventDefault();
        if (this.history.length === 0) return true;
        if (this.historyIndex === -1) {
          this.draftBuffer = this.buffer;
          this.historyIndex = this.history.length - 1;
        } else if (this.historyIndex > 0) {
          this.historyIndex -= 1;
        }
        const entry = this.history[this.historyIndex];
        this.setBuffer(entry, entry.length);
        this.opts.onKeystrokeFeedback();
        return true;
      }

      case 'ArrowDown': {
        e.preventDefault();
        if (this.historyIndex === -1) return true;
        if (this.historyIndex < this.history.length - 1) {
          this.historyIndex += 1;
          const entry = this.history[this.historyIndex];
          this.setBuffer(entry, entry.length);
        } else {
          this.historyIndex = -1;
          this.setBuffer(this.draftBuffer, this.draftBuffer.length);
        }
        this.opts.onKeystrokeFeedback();
        return true;
      }

      case 'Tab': {
        e.preventDefault();
        this.handleTabCompletion();
        this.opts.onKeystrokeFeedback();
        return true;
      }

      case 'PageUp': {
        if (e.shiftKey) {
          e.preventDefault();
          this.opts.onScroll(6);
          return true;
        }
        return false;
      }

      case 'PageDown': {
        if (e.shiftKey) {
          e.preventDefault();
          this.opts.onScroll(-6);
          return true;
        }
        return false;
      }

      default:
        return false;
    }
  }

  private handleTabCompletion(): void {
    const beforeCursor = this.buffer.slice(0, this.cursorPos);
    const afterCursor = this.buffer.slice(this.cursorPos);

    const lastSep = Math.max(beforeCursor.lastIndexOf(' '), beforeCursor.lastIndexOf('|'));
    const tokenStart = lastSep + 1;
    const token = beforeCursor.slice(tokenStart);
    const beforeToken = beforeCursor.slice(0, tokenStart).trimEnd();
    const isCommandPosition =
      (beforeToken === '' || beforeToken.endsWith('|')) && !token.includes('/');

    if (isCommandPosition) {
      const matches = BUILTIN_COMMANDS.filter((cmd) => cmd.startsWith(token)).sort();
      this.applyCompletions(token, tokenStart, afterCursor, matches, true);
      return;
    }

    const slashIdx = token.lastIndexOf('/');
    const dirPart = slashIdx >= 0 ? token.slice(0, slashIdx + 1) : '';
    const namePrefix = slashIdx >= 0 ? token.slice(slashIdx + 1) : token;
    const lookupDir = dirPart === '' ? '.' : dirPart;

    const dirRes = this.opts.fs.readDir(lookupDir, namePrefix.startsWith('.'));
    if (!dirRes.ok || !dirRes.value) return;

    const matches = dirRes.value
      .filter((node) => node.name.startsWith(namePrefix))
      .map((node) => `${dirPart}${node.name}${node.type === 'dir' ? '/' : ''}`);

    this.applyCompletions(token, tokenStart, afterCursor, matches, false);
  }

  private applyCompletions(
    token: string,
    tokenStart: number,
    afterCursor: string,
    matches: string[],
    isCommand: boolean
  ): void {
    if (matches.length === 0) return;

    if (matches.length === 1) {
      const match = matches[0];
      const suffix = isCommand || !match.endsWith('/') ? ' ' : '';
      const nextBefore = this.buffer.slice(0, tokenStart) + match + suffix;
      this.setBuffer(nextBefore + afterCursor, nextBefore.length);
      return;
    }

    const lcp = longestCommonPrefix(matches);
    if (lcp.length > token.length) {
      const nextBefore = this.buffer.slice(0, tokenStart) + lcp;
      this.setBuffer(nextBefore + afterCursor, nextBefore.length);
      return;
    }

    // Multiple ambiguous candidates: echo current line and print candidate list
    const prompt = this.opts.getPromptPrefix();
    const candidateNames = matches.map((m) => {
      const clean = m.endsWith('/') ? m.slice(0, -1) : m;
      const slash = clean.lastIndexOf('/');
      const base = slash >= 0 ? clean.slice(slash + 1) : clean;
      return m.endsWith('/') ? `${base}/` : base;
    });

    const lines: StyledLine[] = [
      [
        { text: prompt, color: 'prompt' },
        { text: this.buffer, color: 'text' },
      ],
      [{ text: candidateNames.join('  '), color: 'muted' }],
    ];
    this.opts.onPrintCandidates(lines);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.opts.canvasEl.removeEventListener('click', this.onCanvasClickBound);
    this.opts.canvasEl.removeEventListener('touchstart', this.onTouchStartBound);
    this.opts.canvasEl.removeEventListener('touchend', this.onTouchEndBound);
    this.opts.canvasEl.removeEventListener('wheel', this.onWheelBound);
    window.removeEventListener('keydown', this.onWindowKeyDownBound);
    this.inputEl.removeEventListener('keydown', this.onInputKeyDownBound);
    this.inputEl.removeEventListener('input', this.onInputEventBound);
    if (this.inputEl.parentElement) {
      this.inputEl.parentElement.removeChild(this.inputEl);
    }
  }
}
