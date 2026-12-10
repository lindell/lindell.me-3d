import { VisibleTerminalItem } from '../terminal/TerminalRenderer';

export interface TerminalA11yLinksOptions {
  container: HTMLElement;
  onFocusItem: (itemId: string | null) => void;
  onActivateItem: (itemId: string) => void;
}

/**
 * Visually-hidden keyboard-tabbable button list mirroring the currently visible
 * clickable items on the 3D CRT terminal screen. Focusing any button highlights
 * the corresponding item directly on the CRT canvas; Enter/Space activates it.
 */
export class TerminalA11yLinks {
  private readonly root: HTMLDivElement;
  private readonly opts: TerminalA11yLinksOptions;
  private items: VisibleTerminalItem[] = [];
  private buttons: HTMLButtonElement[] = [];
  private disposed = false;

  constructor(opts: TerminalA11yLinksOptions) {
    this.opts = opts;
    this.root = document.createElement('div');
    this.root.id = 'terminal-a11y-links';
    this.root.setAttribute('role', 'region');
    this.root.setAttribute('aria-label', 'Interactive terminal items');
    this.root.setAttribute('aria-hidden', 'true');
    this.root.hidden = true;
    const terminalInput = opts.container.querySelector('#terminal-input');
    if (terminalInput) {
      opts.container.insertBefore(this.root, terminalInput);
    } else if (opts.container.firstChild) {
      opts.container.insertBefore(this.root, opts.container.firstChild);
    } else {
      opts.container.appendChild(this.root);
    }
  }

  public sync(items: readonly VisibleTerminalItem[], enabled: boolean): void {
    if (this.disposed) return;

    const prevFocusedId =
      document.activeElement instanceof HTMLButtonElement &&
      document.activeElement.classList.contains('terminal-a11y-item')
        ? document.activeElement.dataset.terminalItemId ?? null
        : null;

    this.root.hidden = !enabled || items.length === 0;
    this.root.setAttribute('aria-hidden', String(this.root.hidden));
    this.root.textContent = '';
    this.items = [];
    this.buttons = [];

    if (!enabled || items.length === 0) {
      if (prevFocusedId) {
        this.opts.onFocusItem(null);
      }
      return;
    }

    let restoredBtn: HTMLButtonElement | null = null;

    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'terminal-a11y-item';
      btn.dataset.terminalItemId = item.id;
      btn.dataset.terminalItemText = item.text;
      btn.dataset.terminalLineId = String(item.lineId);
      btn.textContent = item.label;

      btn.addEventListener('focus', () => {
        if (!this.disposed) {
          this.opts.onFocusItem(item.id);
        }
      });

      btn.addEventListener('blur', (e: FocusEvent) => {
        if (!this.disposed) {
          const next = e.relatedTarget;
          if (!(next instanceof HTMLElement && next.classList.contains('terminal-a11y-item'))) {
            this.opts.onFocusItem(null);
          }
        }
      });

      btn.addEventListener('click', () => {
        if (!this.disposed) {
          this.opts.onActivateItem(item.id);
        }
      });

      this.root.appendChild(btn);
      this.items.push(item);
      this.buttons.push(btn);

      if (prevFocusedId && item.id === prevFocusedId) {
        restoredBtn = btn;
      }
    }

    if (restoredBtn) {
      try {
        restoredBtn.focus({ preventScroll: true });
      } catch {
        restoredBtn.focus();
      }
    } else if (prevFocusedId) {
      this.opts.onFocusItem(null);
    }
  }

  private focusButton(target: HTMLButtonElement | undefined): boolean {
    if (!target) return false;
    try {
      target.focus({ preventScroll: true });
    } catch {
      target.focus();
    }
    return document.activeElement === target;
  }

  public focusFromCommand(
    reverse: boolean,
    anchorLineId: number | null,
    isScrolledBack: boolean
  ): boolean {
    if (this.disposed || this.root.hidden || this.buttons.length === 0) {
      return false;
    }

    if (reverse) {
      return this.focusButton(this.buttons[this.buttons.length - 1]);
    }

    if (anchorLineId === null) {
      return this.focusButton(this.buttons[0]);
    }

    const firstAfterAnchor = this.items.findIndex((item) => item.lineId > anchorLineId);
    if (firstAfterAnchor >= 0) {
      return this.focusButton(this.buttons[firstAfterAnchor]);
    }

    if (isScrolledBack) {
      return this.focusButton(this.buttons[0]);
    }

    return false;
  }

  public focusEdge(last: boolean): boolean {
    return this.focusFromCommand(last, null, false);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.items = [];
    this.buttons = [];
    if (this.root.parentElement) {
      this.root.parentElement.removeChild(this.root);
    }
  }
}
