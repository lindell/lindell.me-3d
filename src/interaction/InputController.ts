import { BUILTIN_COMMANDS, StyledLine } from '../terminal/ShellCommands';
import { VirtualFs } from '../terminal/VirtualFs';
import { prefersReducedMotion } from '../scene/motionPreference';

export interface InputControllerOptions {
  canvasEl: HTMLCanvasElement;
  fs: VirtualFs;
  isTerminalActive: () => boolean;
  getPromptPrefix: () => string;
  onBufferChange: (buffer: string, cursorPos: number) => void;
  onSubmit: (commandText: string) => void;
  onInterrupt: (buffer: string) => void;
  onClearScreen: () => void;
  onScroll: (deltaLines: number) => boolean | void;
  onPrintCandidates: (lines: StyledLine[]) => void;
  onKeystrokeFeedback: (isSubmit?: boolean) => void;
  onEmptyTab?: (reverse: boolean) => boolean;
  isCameraAvailable?: () => boolean;
  isInteractiveOverlayActive?: () => boolean;
  onInteractiveKey?: (e: KeyboardEvent) => boolean;
  isTouchGestureClaimed?: () => boolean;
  isPointerOverScreen?: (clientX: number, clientY: number) => boolean;
  onWheelZoomOut?: () => void;
  onVirtualKeyboardActiveChange?: (active: boolean) => void;
}

interface VirtualKeyboardApi {
  show?: () => void;
  hide?: () => void;
  boundingRect?: DOMRectReadOnly;
  addEventListener?: (type: string, listener: EventListenerOrEventListenerObject) => void;
  removeEventListener?: (type: string, listener: EventListenerOrEventListenerObject) => void;
}

const MOBILE_SENTINEL = '\u200B';
const VIRTUAL_KEYBOARD_MIN_INSET_PX = 120;
const WHEEL_ZOOM_OUT_THRESHOLD_PX = 24;
const WHEEL_ZOOM_RESET_MS = 250;
const WHEEL_SCROLLBACK_BOTTOM_COOLDOWN_MS = 350;
const TOUCH_SCROLL_THRESHOLD_PX = 8;
const TOUCH_SCROLL_PX_PER_LINE = 16;
const TOUCH_VELOCITY_STALE_MS = 80;
const TOUCH_MOMENTUM_MIN_VELOCITY_PX_S = 140;
const TOUCH_MOMENTUM_MAX_VELOCITY_PX_S = 2200;
const TOUCH_MOMENTUM_STOP_VELOCITY_PX_S = 28;
const TOUCH_MOMENTUM_DECAY = 7.5;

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

function isTerminalA11yItem(el: Element | null): boolean {
  return Boolean(el && el.classList.contains('terminal-a11y-item'));
}

/**
 * Manages hidden accessible `#terminal-input`, line editing, history navigation,
 * Tab autocomplete, Ctrl+C/Ctrl+L shortcuts, wheel/touch scrollback, and tactile feedback.
 */
export class InputController {
  private readonly opts: InputControllerOptions;
  private readonly inputEl: HTMLInputElement;

  private buffer = '';
  private cursorPos = 0;
  private history: string[] = [];
  private historyIndex = -1;
  private draftBuffer = '';
  private mobileSentinelActive = false;
  private handledKeydownAction: 'backspace' | 'enter' | null = null;
  private touchActive = false;
  private touchIdentifier: number | null = null;
  private touchScrolling = false;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchLastY = 0;
  private touchLastTimeMs = 0;
  private touchScrollAccumPx = 0;
  private touchVelocityPxPerSec = 0;
  private momentumVelocityPxPerSec = 0;
  private momentumRafId: number | null = null;
  private momentumLastTimeMs = 0;
  private wheelZoomAccumPx = 0;
  private lastWheelZoomEventMs = -Infinity;
  private lastTerminalScrollDownMs = -Infinity;
  private virtualKeyboardActive = false;
  private suppressVkSync = false;
  private disposed = false;

  private readonly onWheelBound: (e: WheelEvent) => void;
  private readonly onTouchStartBound: (e: TouchEvent) => void;
  private readonly onTouchMoveBound: (e: TouchEvent) => void;
  private readonly onTouchEndBound: (e: TouchEvent) => void;
  private readonly onWindowKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onInputKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onBeforeInputBound: (e: Event) => void;
  private readonly onInputEventBound: () => void;
  private readonly onVirtualKeyboardSignalBound: () => void;

  constructor(opts: InputControllerOptions) {
    this.opts = opts;

    const existing = document.getElementById('terminal-input');
    if (existing instanceof HTMLInputElement) {
      this.inputEl = existing;
    } else {
      this.inputEl = document.createElement('input');
      this.inputEl.id = 'terminal-input';
      this.inputEl.type = 'text';
      const uiOverlay = document.getElementById('ui-overlay');
      const speakerBtn = document.getElementById('speaker-a11y-toggle');
      if (uiOverlay && speakerBtn && speakerBtn.parentElement === uiOverlay) {
        uiOverlay.insertBefore(this.inputEl, speakerBtn);
      } else if (uiOverlay) {
        uiOverlay.appendChild(this.inputEl);
      } else {
        document.body.appendChild(this.inputEl);
      }
    }

    this.inputEl.tabIndex = -1;
    this.inputEl.setAttribute('aria-label', 'Terminal command input');
    this.inputEl.setAttribute('aria-describedby', 'terminal-a11y-hint');
    this.inputEl.setAttribute('aria-autocomplete', 'list');
    this.inputEl.setAttribute('inputmode', 'text');
    this.inputEl.setAttribute('enterkeyhint', 'go');
    this.inputEl.setAttribute('autocomplete', 'off');
    this.inputEl.setAttribute('autocapitalize', 'off');
    this.inputEl.setAttribute('autocorrect', 'off');
    this.inputEl.setAttribute('spellcheck', 'false');
    this.inputEl.value = '';

    this.onWheelBound = (e: WheelEvent) => {
      if (!this.opts.isTerminalActive()) return;
      this.stopTouchMomentum();
      e.preventDefault();
      if (Math.abs(e.deltaY) < 0.5) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;

      const now = performance.now();

      if (e.deltaY < 0) {
        this.resetWheelZoomState();
        this.opts.onScroll(3);
        return;
      }

      const overScreen =
        !e.ctrlKey && (this.opts.isPointerOverScreen?.(e.clientX, e.clientY) ?? true);
      if (overScreen) {
        const scrolled = this.opts.onScroll(-3);
        if (scrolled) {
          this.lastTerminalScrollDownMs = now;
          this.wheelZoomAccumPx = 0;
          this.lastWheelZoomEventMs = -Infinity;
          return;
        }
        if (now - this.lastTerminalScrollDownMs < WHEEL_SCROLLBACK_BOTTOM_COOLDOWN_MS) {
          this.wheelZoomAccumPx = 0;
          return;
        }
      }

      if (now - this.lastWheelZoomEventMs > WHEEL_ZOOM_RESET_MS) {
        this.wheelZoomAccumPx = 0;
      }
      const deltaPx =
        e.deltaMode === 1
          ? e.deltaY * 32
          : e.deltaMode === 2
            ? e.deltaY * 240
            : e.deltaY;
      this.wheelZoomAccumPx += e.ctrlKey ? deltaPx * 2 : deltaPx;
      this.lastWheelZoomEventMs = now;

      if (this.wheelZoomAccumPx >= WHEEL_ZOOM_OUT_THRESHOLD_PX) {
        this.resetWheelZoomState();
        this.opts.onWheelZoomOut?.();
      }
    };

    this.onTouchStartBound = (e: TouchEvent) => {
      this.stopTouchMomentum();
      if (this.disposed || !this.opts.isTerminalActive() || e.touches.length !== 1) {
        this.resetTouchTracking();
        return;
      }
      const touch = e.touches[0];
      this.touchActive = true;
      this.touchIdentifier = touch.identifier;
      this.touchScrolling = false;
      this.touchStartX = touch.clientX;
      this.touchStartY = touch.clientY;
      this.touchLastY = touch.clientY;
      this.touchLastTimeMs = performance.now();
      this.touchScrollAccumPx = 0;
      this.touchVelocityPxPerSec = 0;
    };

    this.onTouchMoveBound = (e: TouchEvent) => {
      if (
        this.disposed ||
        !this.touchActive ||
        !this.opts.isTerminalActive() ||
        this.opts.isTouchGestureClaimed?.() ||
        e.touches.length !== 1
      ) {
        this.resetTouchTracking();
        return;
      }

      const touch = this.findTrackedTouch(e.touches) ?? e.touches[0];
      const now = performance.now();

      if (!this.touchScrolling) {
        const dxFromStart = touch.clientX - this.touchStartX;
        const dyFromStart = touch.clientY - this.touchStartY;
        if (
          Math.abs(dyFromStart) < TOUCH_SCROLL_THRESHOLD_PX ||
          Math.abs(dyFromStart) < Math.abs(dxFromStart)
        ) {
          return;
        }
        this.touchScrolling = true;
        this.touchScrollAccumPx = dyFromStart;
        const dtMs = now - this.touchLastTimeMs;
        if (dtMs > 0 && dtMs < 150) {
          this.touchVelocityPxPerSec = (dyFromStart / dtMs) * 1000;
        }
        this.touchLastY = touch.clientY;
        this.touchLastTimeMs = now;
      } else {
        const dy = touch.clientY - this.touchLastY;
        const dtMs = now - this.touchLastTimeMs;
        this.touchScrollAccumPx += dy;
        if (dtMs > 0 && dtMs < 150) {
          const instantVel = (dy / dtMs) * 1000;
          this.touchVelocityPxPerSec = this.touchVelocityPxPerSec * 0.45 + instantVel * 0.55;
        } else if (dtMs >= 150) {
          this.touchVelocityPxPerSec = 0;
        }
        this.touchLastY = touch.clientY;
        this.touchLastTimeMs = now;
      }

      if (e.cancelable) {
        e.preventDefault();
      }
      this.flushTouchScrollPx();
    };

    this.onTouchEndBound = (e: TouchEvent) => {
      if (!this.touchActive) return;
      if (this.touchIdentifier !== null && this.findTrackedTouch(e.touches) !== null) {
        return;
      }

      const wasScrolling = this.touchScrolling;
      const staleMs = performance.now() - this.touchLastTimeMs;
      const releaseVel =
        e.type === 'touchend' && staleMs <= TOUCH_VELOCITY_STALE_MS
          ? this.touchVelocityPxPerSec
          : 0;
      this.resetTouchTracking();

      if (
        wasScrolling &&
        this.opts.isTerminalActive() &&
        !prefersReducedMotion() &&
        Math.abs(releaseVel) >= TOUCH_MOMENTUM_MIN_VELOCITY_PX_S
      ) {
        this.startTouchMomentum(releaseVel);
      }
    };

    this.onWindowKeyDownBound = (e: KeyboardEvent) => {
      if (!this.opts.isTerminalActive()) return;
      if (e.target === this.inputEl) return;
      if (this.opts.onInteractiveKey?.(e)) {
        return;
      }

      const active = document.activeElement;
      if (isInteractiveElement(active)) {
        // When a tabbable terminal item button is focused, keep Tab/Enter/Space/Escape native,
        // but allow typing normal characters to jump straight back into the shell prompt.
        if (
          isTerminalA11yItem(active) &&
          e.key.length === 1 &&
          e.key !== ' ' &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.altKey
        ) {
          this.focus();
          e.preventDefault();
          this.insertText(e.key);
        }
        return;
      }

      if (e.key === 'Tab' && this.buffer.length === 0) {
        return;
      }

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
      if (this.opts.onInteractiveKey?.(e)) {
        return;
      }
      this.handledKeydownAction = null;
      if (e.key !== 'Unidentified' && e.key !== 'Process') {
        this.mobileSentinelActive = false;
      }
      this.handleSpecialKey(e);
    };

    this.onBeforeInputBound = (rawEvent: Event) => {
      if (!this.opts.isTerminalActive()) return;
      const e = rawEvent as InputEvent;
      if (e.inputType === 'deleteContentBackward') {
        if (this.handledKeydownAction === 'backspace') {
          this.handledKeydownAction = null;
          return;
        }
        e.preventDefault();
        this.deleteBackward();
        this.syncInputSentinel();
        return;
      }
      if (e.inputType === 'insertLineBreak') {
        if (this.handledKeydownAction === 'enter') {
          this.handledKeydownAction = null;
          return;
        }
        e.preventDefault();
        this.submitCurrentBuffer();
      }
    };

    this.onInputEventBound = () => {
      if (!this.opts.isTerminalActive() || this.opts.isInteractiveOverlayActive?.()) {
        this.inputEl.value = '';
        return;
      }
      const raw = this.inputEl.value;
      if (this.mobileSentinelActive) {
        if (raw === '') {
          if (this.handledKeydownAction !== 'backspace') {
            this.deleteBackward();
          }
          this.handledKeydownAction = null;
          this.syncInputSentinel();
          return;
        }
        const typed = raw.replace(/\u200B/g, '');
        this.syncInputSentinel();
        if (typed.length > 0) {
          this.insertText(typed);
        }
        return;
      }

      this.inputEl.value = '';
      const typed = raw.replace(/\u200B/g, '');
      if (typed.length > 0) {
        this.insertText(typed);
      }
    };

    this.onVirtualKeyboardSignalBound = () => {
      if (this.suppressVkSync) return;
      this.syncVirtualKeyboardState();
    };

    this.opts.canvasEl.addEventListener('wheel', this.onWheelBound, { passive: false });
    this.opts.canvasEl.addEventListener('touchstart', this.onTouchStartBound, { passive: true });
    this.opts.canvasEl.addEventListener('touchmove', this.onTouchMoveBound, { passive: false });
    this.opts.canvasEl.addEventListener('touchend', this.onTouchEndBound, { passive: true });
    this.opts.canvasEl.addEventListener('touchcancel', this.onTouchEndBound, { passive: true });
    window.addEventListener('keydown', this.onWindowKeyDownBound);
    window.addEventListener('resize', this.onVirtualKeyboardSignalBound);
    window.visualViewport?.addEventListener('resize', this.onVirtualKeyboardSignalBound);
    window.visualViewport?.addEventListener('scroll', this.onVirtualKeyboardSignalBound);
    this.getVirtualKeyboardApi()?.addEventListener?.(
      'geometrychange',
      this.onVirtualKeyboardSignalBound
    );
    this.inputEl.addEventListener('keydown', this.onInputKeyDownBound);
    this.inputEl.addEventListener('beforeinput', this.onBeforeInputBound);
    this.inputEl.addEventListener('input', this.onInputEventBound);
    this.inputEl.addEventListener('focus', this.onVirtualKeyboardSignalBound);
    this.inputEl.addEventListener('blur', this.onVirtualKeyboardSignalBound);
  }

  private getVirtualKeyboardApi(): VirtualKeyboardApi | undefined {
    return (navigator as Navigator & { virtualKeyboard?: VirtualKeyboardApi }).virtualKeyboard;
  }

  private computeVirtualKeyboardActive(): boolean {
    if (this.disposed || !this.opts.isTerminalActive()) {
      return false;
    }

    const vkHeight = this.getVirtualKeyboardApi()?.boundingRect?.height ?? 0;
    if (vkHeight > 0) {
      return true;
    }

    if (document.activeElement !== this.inputEl) {
      return false;
    }

    const vv = window.visualViewport;
    if (vv && vv.scale <= 1.05) {
      const layoutHeight = window.innerHeight || document.documentElement.clientHeight || 0;
      const insetPx = layoutHeight - vv.height;
      const minInsetPx = Math.max(VIRTUAL_KEYBOARD_MIN_INSET_PX, layoutHeight * 0.16);
      if (insetPx >= minInsetPx) {
        return true;
      }
    }

    return false;
  }

  public isVirtualKeyboardActive(): boolean {
    return this.virtualKeyboardActive;
  }

  public syncVirtualKeyboardState(): void {
    const next = this.computeVirtualKeyboardActive();
    if (next !== this.virtualKeyboardActive) {
      this.virtualKeyboardActive = next;
      this.opts.onVirtualKeyboardActiveChange?.(next);
    }
  }

  private findTrackedTouch(touches: TouchList): Touch | null {
    if (this.touchIdentifier === null) return null;
    for (let i = 0; i < touches.length; i++) {
      if (touches[i].identifier === this.touchIdentifier) {
        return touches[i];
      }
    }
    return null;
  }

  private resetTouchTracking(): void {
    this.touchActive = false;
    this.touchIdentifier = null;
    this.touchScrolling = false;
    this.touchScrollAccumPx = 0;
    this.touchVelocityPxPerSec = 0;
  }

  private stopTouchMomentum(): void {
    if (this.momentumRafId !== null) {
      cancelAnimationFrame(this.momentumRafId);
      this.momentumRafId = null;
    }
    this.momentumVelocityPxPerSec = 0;
    this.touchScrollAccumPx = 0;
  }

  private flushTouchScrollPx(): 'none' | 'scrolled' | 'clamped' {
    const wholeLines = Math.trunc(this.touchScrollAccumPx / TOUCH_SCROLL_PX_PER_LINE);
    if (wholeLines === 0) return 'none';
    this.touchScrollAccumPx -= wholeLines * TOUCH_SCROLL_PX_PER_LINE;
    const changed = this.opts.onScroll(wholeLines);
    return changed === false ? 'clamped' : 'scrolled';
  }

  private startTouchMomentum(initialVelocityPxPerSec: number): void {
    this.stopTouchMomentum();
    const clampedVel = Math.max(
      -TOUCH_MOMENTUM_MAX_VELOCITY_PX_S,
      Math.min(TOUCH_MOMENTUM_MAX_VELOCITY_PX_S, initialVelocityPxPerSec)
    );
    this.momentumVelocityPxPerSec = clampedVel;
    this.momentumLastTimeMs = performance.now();

    const tick = (nowMs: number): void => {
      this.momentumRafId = null;
      if (this.disposed || !this.opts.isTerminalActive()) {
        this.stopTouchMomentum();
        return;
      }

      const dt = Math.min(Math.max(0, (nowMs - this.momentumLastTimeMs) / 1000), 0.05);
      this.momentumLastTimeMs = nowMs;

      if (dt > 0) {
        this.touchScrollAccumPx += this.momentumVelocityPxPerSec * dt;
        const flushResult = this.flushTouchScrollPx();
        if (flushResult === 'clamped') {
          this.stopTouchMomentum();
          return;
        }
        this.momentumVelocityPxPerSec *= Math.exp(-dt * TOUCH_MOMENTUM_DECAY);
      }

      if (Math.abs(this.momentumVelocityPxPerSec) < TOUCH_MOMENTUM_STOP_VELOCITY_PX_S) {
        this.stopTouchMomentum();
        return;
      }

      this.momentumRafId = requestAnimationFrame(tick);
    };

    this.momentumRafId = requestAnimationFrame(tick);
  }

  private syncInputSentinel(): void {
    if (this.mobileSentinelActive) {
      this.inputEl.value = MOBILE_SENTINEL;
      try {
        this.inputEl.setSelectionRange(1, 1);
      } catch {
        // Ignore unsupported selection range
      }
    } else {
      this.inputEl.value = '';
    }
  }

  public setAriaHidden(hidden: boolean): void {
    if (this.disposed) return;
    this.inputEl.setAttribute('aria-hidden', String(hidden));
  }

  public focus(): void {
    if (this.disposed) return;
    try {
      this.inputEl.focus({ preventScroll: true });
    } catch {
      this.inputEl.focus();
    }
  }

  private resetWheelZoomState(): void {
    this.wheelZoomAccumPx = 0;
    this.lastWheelZoomEventMs = -Infinity;
    this.lastTerminalScrollDownMs = -Infinity;
  }

  public blur(): void {
    if (this.disposed) return;
    this.resetWheelZoomState();
    if (document.activeElement === this.inputEl) {
      this.inputEl.blur();
    }
    this.syncVirtualKeyboardState();
  }

  /**
   * Reliably opens the mobile onscreen keyboard from a user gesture (click/tap).
   * Blurs first if already focused so iOS Safari and Android Chrome re-show a
   * previously dismissed or programmatically-focused soft keyboard.
   */
  public openOnscreenKeyboard(useMobileSentinel = false): void {
    if (this.disposed) return;
    this.mobileSentinelActive = useMobileSentinel;
    this.suppressVkSync = true;
    try {
      if (document.activeElement === this.inputEl) {
        this.inputEl.blur();
      }
      try {
        this.inputEl.focus({ preventScroll: true });
      } catch {
        this.inputEl.focus();
      }
    } finally {
      this.suppressVkSync = false;
    }
    this.syncInputSentinel();
    const vk = this.getVirtualKeyboardApi();
    try {
      vk?.show?.();
    } catch {
      // Ignore unsupported VirtualKeyboard API
    }
    this.syncVirtualKeyboardState();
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
    this.resetTouchTracking();
    this.stopTouchMomentum();
    this.resetWheelZoomState();
    this.buffer = '';
    this.cursorPos = 0;
    this.history = [];
    this.historyIndex = -1;
    this.draftBuffer = '';
    this.mobileSentinelActive = false;
    this.handledKeydownAction = null;
    this.inputEl.value = '';
    this.syncVirtualKeyboardState();
    this.opts.onBufferChange(this.buffer, this.cursorPos);
  }

  private setBuffer(nextBuffer: string, nextCursor: number): void {
    this.stopTouchMomentum();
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

  private deleteBackward(): void {
    if (this.cursorPos > 0) {
      const next =
        this.buffer.slice(0, this.cursorPos - 1) + this.buffer.slice(this.cursorPos);
      this.setBuffer(next, this.cursorPos - 1);
      this.opts.onKeystrokeFeedback();
    }
  }

  private submitCurrentBuffer(): void {
    this.stopTouchMomentum();
    const submitted = this.buffer;
    this.buffer = '';
    this.cursorPos = 0;
    this.historyIndex = -1;
    this.draftBuffer = '';
    this.syncInputSentinel();
    this.pushHistory(submitted);
    this.opts.onSubmit(submitted);
    this.opts.onKeystrokeFeedback(true);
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
        this.handledKeydownAction = 'enter';
        this.submitCurrentBuffer();
        return true;
      }

      case 'Backspace': {
        e.preventDefault();
        this.handledKeydownAction = 'backspace';
        this.deleteBackward();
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
        if (this.buffer.length === 0) {
          if (this.opts.onEmptyTab?.(e.shiftKey)) {
            e.preventDefault();
            return true;
          }
          return false;
        }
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

    const lastSep = Math.max(
      beforeCursor.lastIndexOf(' '),
      beforeCursor.lastIndexOf('|'),
      beforeCursor.lastIndexOf('>')
    );
    const tokenStart = lastSep + 1;
    const token = beforeCursor.slice(tokenStart);
    const beforeToken = beforeCursor.slice(0, tokenStart).trimEnd();
    const isCommandPosition =
      (beforeToken === '' || beforeToken.endsWith('|')) && !token.includes('/');

    if (isCommandPosition) {
      const cmds = this.opts.isCameraAvailable?.()
        ? [...BUILTIN_COMMANDS, 'cam']
        : BUILTIN_COMMANDS;
      const matches = cmds.filter((cmd) => cmd.startsWith(token)).sort();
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
    this.resetTouchTracking();
    this.stopTouchMomentum();
    this.opts.canvasEl.removeEventListener('wheel', this.onWheelBound);
    this.opts.canvasEl.removeEventListener('touchstart', this.onTouchStartBound);
    this.opts.canvasEl.removeEventListener('touchmove', this.onTouchMoveBound);
    this.opts.canvasEl.removeEventListener('touchend', this.onTouchEndBound);
    this.opts.canvasEl.removeEventListener('touchcancel', this.onTouchEndBound);
    window.removeEventListener('keydown', this.onWindowKeyDownBound);
    window.removeEventListener('resize', this.onVirtualKeyboardSignalBound);
    window.visualViewport?.removeEventListener('resize', this.onVirtualKeyboardSignalBound);
    window.visualViewport?.removeEventListener('scroll', this.onVirtualKeyboardSignalBound);
    this.getVirtualKeyboardApi()?.removeEventListener?.(
      'geometrychange',
      this.onVirtualKeyboardSignalBound
    );
    this.inputEl.removeEventListener('keydown', this.onInputKeyDownBound);
    this.inputEl.removeEventListener('beforeinput', this.onBeforeInputBound);
    this.inputEl.removeEventListener('input', this.onInputEventBound);
    this.inputEl.removeEventListener('focus', this.onVirtualKeyboardSignalBound);
    this.inputEl.removeEventListener('blur', this.onVirtualKeyboardSignalBound);
    if (this.inputEl.parentElement) {
      this.inputEl.parentElement.removeChild(this.inputEl);
    }
  }
}
