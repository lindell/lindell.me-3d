export interface HelpCommandChipSpec {
  cmd: string;
  label: string;
  hint: string;
}

export const HELP_DRAWER_CHIPS: readonly HelpCommandChipSpec[] = [
  { cmd: 'ls', label: 'ls', hint: 'list files' },
  { cmd: 'cat cv.html', label: 'cat cv.html', hint: 'float CV' },
  { cmd: 'cat about.txt', label: 'cat about.txt', hint: 'bio' },
  { cmd: 'projects', label: 'projects', hint: 'float projects' },
  { cmd: 'open links/github.url', label: 'open links/github.url', hint: 'GitHub' },
  { cmd: 'neofetch', label: 'neofetch', hint: 'sys info' },
  { cmd: 'palette midnight', label: 'palette midnight', hint: 'night' },
  { cmd: 'palette sunset', label: 'palette sunset', hint: 'amber' },
  { cmd: 'palette vaporwave', label: 'palette vaporwave', hint: 'default' },
  { cmd: 'crt low', label: 'crt low', hint: '180p' },
  { cmd: 'crt mid', label: 'crt mid', hint: '270p' },
  { cmd: 'reboot', label: 'reboot', hint: 'swoop' },
];

export interface HelpDrawerOptions {
  container: HTMLElement;
  onSelectCommand: (cmd: string) => void;
  onChipHover?: () => void;
}

/**
 * Interactive `[HELP]` quick-command drawer anchored beneath `#hud-bar`.
 * Renders clickable one-tap chips for files, world palettes, CRT presets, and reboot.
 */
export class HelpDrawer {
  private readonly drawerEl: HTMLDivElement;
  private readonly chips: HTMLButtonElement[] = [];
  private readonly onSelectCommand: (cmd: string) => void;
  private readonly onChipHover?: () => void;

  private open = false;
  private disposed = false;

  private readonly onChipClickBound: (e: MouseEvent) => void;
  private readonly onChipEnterBound: () => void;

  constructor(opts: HelpDrawerOptions) {
    this.onSelectCommand = opts.onSelectCommand;
    this.onChipHover = opts.onChipHover;

    this.drawerEl = document.createElement('div');
    this.drawerEl.id = 'help-drawer';
    this.drawerEl.setAttribute('role', 'region');
    this.drawerEl.setAttribute('aria-label', 'Quick terminal commands');
    this.drawerEl.setAttribute('aria-hidden', 'true');
    this.drawerEl.hidden = true;

    const header = document.createElement('div');
    header.className = 'help-drawer-header';

    const title = document.createElement('span');
    title.className = 'help-drawer-title';
    title.textContent = 'QUICK COMMANDS';

    const escHint = document.createElement('span');
    escHint.className = 'help-drawer-esc';
    escHint.textContent = 'ESC';

    header.append(title, escHint);

    const list = document.createElement('div');
    list.className = 'help-chip-list';

    this.onChipClickBound = (e: MouseEvent) => {
      if (this.disposed) return;
      const btn = e.currentTarget as HTMLButtonElement;
      const cmd = btn.dataset.cmd;
      if (!cmd) return;
      this.onSelectCommand(cmd);
    };

    this.onChipEnterBound = () => {
      if (this.disposed) return;
      this.onChipHover?.();
    };

    for (const item of HELP_DRAWER_CHIPS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'help-chip';
      btn.dataset.cmd = item.cmd;

      const cmdSpan = document.createElement('span');
      cmdSpan.className = 'help-chip-cmd';
      cmdSpan.textContent = item.label;

      const hintSpan = document.createElement('span');
      hintSpan.className = 'help-chip-hint';
      hintSpan.textContent = item.hint;

      btn.append(cmdSpan, hintSpan);
      btn.addEventListener('click', this.onChipClickBound);
      btn.addEventListener('pointerenter', this.onChipEnterBound);

      this.chips.push(btn);
      list.appendChild(btn);
    }

    this.drawerEl.append(header, list);
    opts.container.appendChild(this.drawerEl);
  }

  public isOpen(): boolean {
    return this.open;
  }

  public setOpen(nextOpen: boolean): void {
    if (this.disposed || this.open === nextOpen) return;
    this.open = nextOpen;
    this.drawerEl.hidden = !nextOpen;
    this.drawerEl.classList.toggle('is-open', nextOpen);
    this.drawerEl.setAttribute('aria-hidden', String(!nextOpen));
  }

  public focusFirstChip(): void {
    if (!this.open || this.chips.length === 0) return;
    this.chips[0].focus({ preventScroll: true });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const btn of this.chips) {
      btn.removeEventListener('click', this.onChipClickBound);
      btn.removeEventListener('pointerenter', this.onChipEnterBound);
    }
    this.chips.length = 0;
    if (this.drawerEl.parentElement) {
      this.drawerEl.parentElement.removeChild(this.drawerEl);
    }
  }
}
