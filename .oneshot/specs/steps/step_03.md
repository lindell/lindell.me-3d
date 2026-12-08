# Canonical Step Spec: `step_03` — Interactive POSIX-Style Terminal & Virtual Filesystem

## 1. Metadata & Flags
- **Step ID:** `step_03`
- **VISUAL_FIDELITY_GATE:** `false`
- **MAJOR_VISUAL_STEP:** `false`
- **FINAL_STEP:** `false`
- **Tier & Caps:** Routine Step (`max_w1 = 4`, `max_w2 = 3`, Standard Art Director Mode)
- **Review Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_03`
- **Relevant Concepts:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_mockup.png`

## 2. Deliverables & Acceptance Criteria
1. **In-Memory Read/Write Virtual Filesystem (`src/terminal/VirtualFs.ts`, `src/terminal/PortfolioContent.ts`):**
   - Full hierarchical Unix tree rooted at `/` with home directory `/home/johan` (`~`):
     - `~/about.txt` — Johan Lindell's real bio (Software Engineer at Google in Stockholm, Sweden; 15+ years building digital products; WebRTC & video conferencing; MSc Programming & Algorithms at Linköping University).
     - `~/cv.html` — Tagged as an **action-on-view** file (`action: { type: 'open_cv' }`), with clean plain-text CV summary when piped or called with `cat --raw cv.html`.
     - `~/projects/multi-gitter.md` — Summary + `https://github.com/lindell/multi-gitter` (`open` action opens URL externally).
     - `~/projects/jsbarcode.md` — Summary + `https://github.com/lindell/JsBarcode` (`open` action opens URL externally).
     - `~/links/github.url`, `~/links/linkedin.url`, `~/links/email.url` — Action-on-view `.url` files opening `https://github.com/lindell`, `https://www.linkedin.com/in/johan-lindell/`, `mailto:johan@lindell.me` on `cat` or `open`.
   - Full read/write support: `mkdir`, `touch`, `rm` (with `-r`/`-rf`, safely refusing `rm -rf /`), writing/appending files via `>` / `>>`, path normalization (`~`, `.`, `..`, `-`), and clean reset for `window.__ONESHOT__.reset()`.
2. **POSIX-Style Shell Parser & Built-in Commands (`src/terminal/ShellParser.ts`, `src/terminal/ShellCommands.ts`):**
   - Supports single/double quotes, escape characters, **pipes (`|`)**, and **output redirects (`>`, `>>`)**.
   - Commands: `ls` (`-l`, `-a`, `-la`), `cd`, `pwd`, `cat` (`--raw`, action-on-view unless piped/raw), `open` / `xdg-open`, `cv` (shortcut for `open ~/cv.html`), `tree`, `grep` (`-i`, stdin or file), `find` (`-name`), `echo`, `mkdir`, `touch`, `rm`, `clear`, `whoami` (`johan`), `uname` (`-a`), `history`, `help`, `man <cmd>`, `neofetch` (vaporwave ASCII + Johan Lindell system card).
   - Stub/event hooks cleanly emitted for world commands (`look`/`orbit`, `palette`, `crt`, `reboot`, `open_cv`, `open_url`) so Step 04 and Step 05 wire directly into them with zero refactoring; in Step 03, emit structured events + clear terminal feedback.
3. **Interactive CanvasTexture Terminal Renderer (`src/terminal/TerminalRenderer.ts`):**
   - Renders crisp 40 cols × 16 rows color-coded vaporwave output onto an offscreen canvas mapped to `ScreenSurface` (`NearestFilter`, `SRGBColorSpace`), only flagging `texture.needsUpdate = true` when dirty (typing, output, scroll, cursor blink toggle).
   - Initial state matches `concepts/hero_mockup.png` exactly (`LINDELL.ME OS v1.0 // TYPE 'help'`, `johan@lindell:~$ ls`, `about.txt  cv.html  projects/  links/`, active `johan@lindell:~$ █` prompt).
   - Scrollback buffer (`200` lines) with wheel & `Shift+PageUp`/`PageDown` scrolling, blinking mint block cursor (`530ms`), color-coded directories (`#B49BFF`), prompts (`#6CFFCC`), headers (`#FF7EB6`), errors (`#FF6E8A`), text (`#F0E6FF`).
4. **Live Keyboard Input, Editing & Autocomplete (`src/interaction/InputController.ts`):**
   - Hidden accessible `<input id="terminal-input">` auto-focused on desktop click/keydown so visitors type immediately with zero click friction; supports `Left`/`Right`/`Home`/`End`/`Backspace`/`Delete`, `Up`/`Down` history, `Tab` autocomplete (commands + FS paths with common-prefix expansion or candidate listing), `Ctrl+C`, `Ctrl+L`.
   - Subtle tactile feedback: micro-dip (`-0.004m` damped spring) on `MechanicalKeyboard` + subtle `PowerLED` flicker pulse on each keystroke.
5. **Verification & Tests:**
   - Expose `window.__ONESHOT__.runCommand(cmd)` and populate `cwd` + `lastCommand` in `getState()`.
   - Add automated tests (`tests/test_terminal.mjs`) verifying `ls -la`, `cd`, `pwd`, `mkdir`/`touch`/`echo >`/`cat`/`grep` pipes, `rm`, `Tab` completion, `neofetch`, `man`, action-on-view event emission on `cat cv.html` vs raw pipe `cat cv.html | grep Google`, and real browser keystroke typing + screenshot parity.

## 3. Out of Scope / Deferred to Later Steps
- Far-horizon swoop-in animation, 90° camera pan + `CSS3DRenderer` floating `lindell.me` CV, and interactive `OrbitControls` (deferred to `step_04`).
- `palette`/`crt` live visual switching, `[HELP]` clickable drawer UI, mobile `390x844` responsive tuning, and Web Audio sound synthesis (deferred to `step_05`).

## 4. Verbatim Style Brief (from DESIGN.md Section 2)
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid).
- **CRT Terminal Screen Palette:** Deep midnight-violet `#0D0618`, bright mint-cyan prompt & cursor `#6CFFCC`, soft pink headers/highlights `#FF7EB6`, crisp off-white/lavender output `#F0E6FF`, soft violet directory labels `#B49BFF`, muted error coral `#FF6E8A`.
- **Typography:** Pixel-aligned bold local monospace stack cleanly legible at 40 cols × 16 rows through the `480x270` low-res WebGL pixelation + CRT scanlines pass.
