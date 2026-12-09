# Feature `002_projects_showcase`: 90° Right Floating Projects Showcase with Live JsBarcode Clock

## 1. Feature Summary & Scope
- **Feature ID:** `002_projects_showcase`
- **Category:** Interactive Feature & Spatial Portfolio UI Expansion (90° Right Floating 3D Project Cards + Live CODE128 Barcode Clock + Terminal Action-on-View Triggers)
- **Elevator Pitch:** Extends the spatial portfolio workstation with a symmetric **90° right** camera pan (`PROJECTS_VIEW`) that frames **four independently floating, glowing dark-violet 3D project cards** (`JsBarcode` featuring a live updating scannable CODE128 barcode clock, `multi-gitter`, `sr-restored`, and `Home Assistant` for SVT Play & TV4 Play) hovering over the giant vaporwave sunset sun and rolling checkered hills. Triggered via `projects`, `cat`/`open` on the `projects` folder or any file inside `~/projects/`, or the `[HELP]` quick-command drawer—while `ls projects` and `cd projects` keep browsing cleanly in the terminal—and clicking any floating card opens its corresponding GitHub repository in a new tab.
- **Base Site Reference:** [DESIGN.md](../../../DESIGN.md)
- **Rendering Pipeline:** `No Blender Changes` (Pure Three.js `CameraRig` + `CSS3DRenderer` 4-card spatial constellation + local TypeScript CODE128 SVG barcode generator + VirtualFs/Shell expansion + modular HTML/CSS)
- **Requires Pure Visual Fidelity Gate:** `Yes` (`VISUAL_FIDELITY_GATE: true`)

---

## 2. Visual Direction, Style Continuity & Approved Concept Art
*(Note: `iterate-three` passes this verbatim Style Brief to every visual and implementation subagent.)*
- **Style Continuity:** `Strict match to existing DESIGN.md Section 2 STYLE_BRIEF` (Zero changes to sky/sun/terrain shaders, lighting, tone mapping, or existing Blender models; the 4 floating project cards reuse the exact `#0D0618` midnight-violet glass, `#6CFFCC` mint highlight, `#FF7EB6` / `#8B6CE0` luminous neon outer glow, and `CSS3DRenderer` crisp un-pixelated overlay aesthetic established in `DESIGN.md` Section 2 and `concepts/cv_floating_view.png`.)
- **STYLE_BRIEF (Effective for this Feature):**
  - **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world (`480x270` default `PixelCrtPass`). The 3D floating project cards composite crisply above the WebGL canvas via `CSS3DRenderer` without pixelation so titles, descriptions, links, and the live CODE128 barcode clock stay razor-sharp and scannable while the rolling checkered hills, pink sunset sky, and giant sun behind and between the cards remain authentically pixelated with horizontal scanlines.
  - **Color Palette:**
    - **3D World (Unchanged from `DESIGN.md` Section 2):** Sky `#FF4FA0` -> `#FF7EB6` -> `#F8A9C2`, Vaporwave Sun `#FFE46B` -> `#FF9B54`, Checkered Terrain near `#230A3B`/`#B832D6`/`#7C1FA8` to distant `#7AE582`/`#3B8675`/`#2A194D` (adapts automatically across `vaporwave`, `midnight`, and `sunset` palettes).
    - **Floating Project Cards (Dark Midnight-Violet Harmony):** Card interior `#0D0618` / `rgba(13, 6, 24, 0.94)`, primary headings `#F0E6FF`, body copy `#D8CCF0`, subtle footer link text `#B49BFF`, external link arrow `↗` in `#6CFFCC` (on `JsBarcode`) or `#FF7EB6` / `#B49BFF` (on sibling cards).
    - **Card Luminous Borders & Glows:**
      - `JsBarcode` Hero Card: Crisp `1.5px` mint `#6CFFCC` border with luminous mint outer halo (`box-shadow: 0 0 18px rgba(108, 255, 204, 0.55), 0 0 36px rgba(108, 255, 204, 0.28)`), mint pill badge `JS · LIBRARY` (`#6CFFCC` fill with `#0D0618` bold text), and crisp high-contrast `#F7F4FF` white-lavender barcode strip housing pure `#0D0618` black CODE128 bars + `● LIVE CLOCK` mint pill indicator.
      - `multi-gitter`, `sr-restored`, `Home Assistant` Cards: Crisp `1.5px` pink-to-lavender gradient border (`linear-gradient(135deg, #FF7EB6 0%, #B77BFF 55%, #8B6CE0 100%)`) with matching soft outer neon halo (`box-shadow: 0 0 16px rgba(255, 126, 182, 0.45), 0 0 32px rgba(139, 108, 224, 0.34)`), pastel category pills (`GO · CLI` in `#B49BFF`, `WEB · RSS` in `#FF7EB6`, `PYTHON · HA` in `#B49BFF`), and crisp inline hover highlight (`border-color: #6CFFCC`, subtle upward hover lift).
    - **Standalone `CLOSE · ESC` Pill:** Deep `#0D0618` pill with `1px solid rgba(255, 126, 182, 0.65)` and soft glow, centered cleanly beneath the 4-card constellation, flipping to `#6CFFCC` border/text on hover/focus.
  - **Lighting, Shadows & IBL Character:** 100% preserved from `DESIGN.md` Section 2 (`ACESFilmicToneMapping` exposure `1.05`, `SRGBColorSpace`, warm sunset directional key + magenta-lavender hemisphere + cool violet rim + procedural PMREM IBL).
  - **Material, Shader & Post-Processing Look-Dev Strategy:** 100% preserved (`PixelCrtPass` renders the WebGL sunset/sun/checkered terrain; `FloatingProjectsView` composites cleanly above WebGL at `z-index: 10`, matching `#cv-css3d-layer`, with zero pixelation on cards/barcode).
  - **Typography & UI Overlay Aesthetic:** Crisp system monospace stack (`var(--font-mono)`), bold card titles (`18px`), clean `12.5px` body copy (`line-height: 1.45`), uppercase `9.5px` pill badges (`letter-spacing: 0.07em`), and `#hud-bar` top-right pills (`LOOK AROUND`, `HELP`, `AUDIO`) unchanged in the upper-right sky safe zone.
  - **Camera, Framing, Negative Space & Proportions:**
    - Desktop `1280x720`: Camera glides smoothly right past the CRT workstation (`pos: [1.45, 1.14, 0.40]`, `target: [1.65, 1.14, -2.06]`, `fov: 36`) so the CRT monitor, keyboard, palm, and monolith are completely off-screen to the left, the giant glowing yellow-peach vaporwave sun peeks prominently behind the upper-right `multi-gitter` card (~68% across from left), and the **4 independently floating cards** form a spacious, slightly angled 2×2 spatial constellation (~56% viewport width × ~64% viewport height including the standalone `CLOSE · ESC` pill) with open pink sky, sun glow, and checkered hills clearly visible between and around all 4 cards.
- **Explicit Visual Delta:** None — strict continuity with `DESIGN.md` Section 2.

### Approved Concept Images
- **Feature Hero Mockup:** [hero_mockup.png](../../../concepts/features/002_projects_showcase/hero_mockup.png) — Establishes the exact 90°-right backdrop (giant glowing vaporwave sun behind the upper-right card, pink horizontal-banded sky, rolling purple-to-lime checkered hills, zero workstation/palm/monolith), the 4 independently floating dark-violet cards with individual subtle 3D tilts and neon rim glows (`JsBarcode` mint border + live barcode clock `16:29:12` + `● LIVE CLOCK`, `multi-gitter` `GO · CLI`, `sr-restored` `WEB · RSS`, `Home Assistant` `PYTHON · HA` with `SVT Play ↗` & `TV4 Play ↗` pills), open sky/terrain gaps between all 4 cards, standalone centered `CLOSE · ESC` pill below, and top-right HUD pills.
- **Base Site Anchor Concepts:** [concepts/cv_floating_view.png](../../../concepts/cv_floating_view.png), [concepts/environment_style.png](../../../concepts/environment_style.png), [concepts/hero_mockup.png](../../../concepts/hero_mockup.png)

---

## 3. Interaction, UI & Behavioral Specification

### 3.1 Trigger / Entry Points
- **New Virtual Filesystem Entries (`~/projects/`):**
  Extend `PORTFOLIO_FILES` in `src/terminal/PortfolioContent.ts` so `/home/johan/projects/` contains all 4 project files (each with `action: { type: 'open_projects', projectId }` so both `cat` and `open` trigger `PROJECTS_VIEW` unless piped or invoked with `cat --raw`):
  1. `/home/johan/projects/jsbarcode.md` (`projectId: 'jsbarcode'`) — Repo: `https://github.com/lindell/JsBarcode`
  2. `/home/johan/projects/multi-gitter.md` (`projectId: 'multi-gitter'`) — Repo: `https://github.com/lindell/multi-gitter`
  3. `/home/johan/projects/sr-restored.md` (`projectId: 'sr-restored'`) — Repo: `https://github.com/lindell/sr-restored` (describes restoring open RSS podcast feeds for Sveriges Radio programs via `sr-restored.se`)
  4. `/home/johan/projects/home-assistant.md` (`projectId: 'home-assistant'`) — Repos: `https://github.com/lindell/home-assistant-svt-play` & `https://github.com/lindell/home-assistant-tv4-play` (describes custom Home Assistant media player integrations for SVT Play and TV4 Play)
- **Terminal Commands That Trigger `PROJECTS_VIEW` (90° Right Pan):**
  - `projects` (new built-in command in `BUILTIN_COMMANDS`, `help`, `man projects`, and tab-completion) -> emits `{ type: 'open_projects' }`.
  - `cat projects` / `cat projects/` / `cat ~/projects` / `open projects` / `open projects/` / `xdg-open projects` (when resolving to the `/home/johan/projects` directory, NOT piped and NOT `--raw`) -> emits `{ type: 'open_projects' }` and prints `[PROJECTS] Opening floating projects showcase...` instead of `Is a directory`.
  - `cat projects/<file>.md` / `open projects/<file>.md` / `xdg-open projects/<file>.md` (and relative `cat jsbarcode.md`, `open sr-restored.md`, etc. while inside `/home/johan/projects`, plus clicking any of those `.md` files on the CRT screen!) -> when NOT piped and NOT `--raw`, emits `{ type: 'open_projects', projectId }` and pans 90° right into `PROJECTS_VIEW`.
  - **Action-on-View Pipeline Preservation (Strictly Enforced):**
    - `cat --raw projects/<file>.md` or piped `cat projects/<file>.md | grep ...` does **NOT** trigger `PROJECTS_VIEW`; it emits plain-text markdown to stdout cleanly.
    - `ls projects`, `ls ~/projects`, `cd projects`, `tree`, `find`, and clicking `projects/` on the CRT screen do **NOT** trigger `PROJECTS_VIEW` — they list/navigate `/home/johan/projects` inside the terminal normally.
- **`[HELP]` Drawer Trigger:**
  - Replace the 4th chip in `HELP_DRAWER_CHIPS` (`src/ui/HelpDrawer.ts`) from `{ cmd: 'ls projects', label: 'ls projects', hint: 'repos' }` to `{ cmd: 'projects', label: 'projects', hint: 'float projects' }`. Total chip count remains **12**. Clicking it executes `projects` in the terminal and pans 90° right to the 4 floating cards (closing the drawer and restoring cleanly from `ORBIT` or `CV_VIEW` as well).

### 3.2 States, Presets & Numeric Parameters
- **New `SceneMode` Member:** `'PROJECTS_VIEW'` added to `SceneMode = 'LOADING' | 'INTRO' | 'TERMINAL' | 'CV_VIEW' | 'PROJECTS_VIEW' | 'ORBIT' | 'SECRETS_TRAP'`.
- **New Camera Preset (`projects_view` in `CameraRig.ts`):**
  - `pos: [1.45, 1.14, 0.40]`
  - `target: [1.65, 1.14, -2.06]`
  - `fov: 36`
  - **Transition Timing:** `0.85s` `cubicInOut` glide from `TERMINAL` (or `CV_VIEW` / `ORBIT`) to `PROJECTS_VIEW`; `0.85s` `cubicInOut` glide back to `TERMINAL` on close (`cam_whoosh` procedural SFX played on enter and exit, matching `CV_VIEW`).
  - **Verification:** From `[1.45, 1.14, 0.40]` looking toward `[1.65, 1.14, -2.06]` (`distance = 2.47m`, azimuth `+4.6°` right of `-Z`, `fov = 36°` -> 16:9 horizontal half-FOV `30.0°`):
    - Workstation max corner `(+0.65, y, -0.545)` lies at azimuth `-40.2°` (`14.8°` clear of the `-25.4°` left frustum edge — zero CRT visible).
    - Distant palm `(-24.5, y, -46.0)` lies at `-29.2°` (`3.8°` clear of left frustum edge — zero palm visible).
    - Giant vaporwave sun (`uSunDir = normalize(0.28, 0.056, -0.958)`, azimuth `+16.3°`, elevation `+3.2°`, radius `8.0°`) sits centered at `~68%` viewport X and `~41%` viewport Y, peeking prominently behind the upper-right `multi-gitter` card exactly as in `hero_mockup.png`.
- **4 Independently Floating `CSS3DObject` Cards + Standalone `CLOSE · ESC` Pill (`FloatingProjectsView.ts`):**
  - Anchored around `anchorPos = [1.65, 1.14, -2.06]` facing `cameraPos = [1.45, 1.14, 0.40]` via orthonormal basis (`right`, `up`, `forward`).
  - **Desktop (`aspect >= 0.85`) CSS3D Layout (`scale = 0.00192`, 5 separate `CSS3DObject`s in `cssScene`):**

| Element ID | Logical DOM Size | Local Anchor Offset `(right, up, fwd)` | Static Tilt `(yaw, pitch, roll)` | Bob Phase & Amp (`3.0s` harmonic loop) | Click Target URL (`window.open(..., '_blank', 'noopener,noreferrer')`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `project-card-jsbarcode` | `388px × 218px` | `(-0.395m, +0.220m, +0.020m)` | `(+2.6°, -0.5°, -0.45°)` | phase `0.00 rad`, `±0.020m` | `https://github.com/lindell/JsBarcode` |
| `project-card-multi-gitter` | `388px × 218px` | `(+0.395m, +0.210m, -0.010m)` | `(-2.3°, -0.5°, +0.40°)` | phase `1.35 rad`, `±0.020m` | `https://github.com/lindell/multi-gitter` |
| `project-card-sr-restored` | `388px × 186px` | `(-0.395m, -0.205m, +0.000m)` | `(+2.0°, +0.5°, +0.35°)` | phase `2.70 rad`, `±0.018m` | `https://github.com/lindell/sr-restored` |
| `project-card-home-assistant` | `388px × 186px` | `(+0.395m, -0.205m, +0.015m)` | `(-2.1°, +0.5°, -0.35°)` | phase `4.05 rad`, `±0.018m` | Card body & `SVT Play ↗` pill -> `https://github.com/lindell/home-assistant-svt-play`; `TV4 Play ↗` pill -> `https://github.com/lindell/home-assistant-tv4-play` |
| `projects-close-pill` | `132px × 34px` | `(0.000m, -0.455m, +0.030m)` | `(0.0°, 0.0°, 0.0°)` | phase `0.65 rad`, `±0.010m` | Closes `PROJECTS_VIEW` and glides smoothly back to `TERMINAL` |

  - **Card Content Details (Exact Text Matching `hero_mockup.png`, with updated `sr-restored` GitHub link):**
    1. **`JsBarcode`** (`JS · LIBRARY`, mint `#6CFFCC` border & glow): *"Barcode generator for browsers & Node.js."* + crisp `#F7F4FF` live barcode strip containing the live CODE128 SVG barcode, monospace `HH:MM:SS` readout below the bars, and `● LIVE CLOCK` pill.
    2. **`multi-gitter`** (`GO · CLI`, pink-lavender border & glow): *"Update multiple Git repositories in bulk with automated pull requests across GitHub, GitLab & Bitbucket."* + footer `github.com/lindell/multi-gitter ↗`.
    3. **`sr-restored`** (`WEB · RSS`, pink-lavender border & glow): *"Restores open RSS podcast feeds for Sveriges Radio programs so you can listen in any podcast app."* + footer `github.com/lindell/sr-restored ↗`.
    4. **`Home Assistant`** (`PYTHON · HA`, pink-lavender border & glow): *"Custom media player integrations for streaming Swedish TV directly in Home Assistant."* + two distinct interactive pills `SVT Play ↗` (`data-project-link="svt-play"`) and `TV4 Play ↗` (`data-project-link="tv4-play"`).
  - **Optional Subtle Focus Pulse When Opened via Specific File:** If opened via `cat projects/sr-restored.md` (passing `projectId`), apply a brief `1.2s` focus highlight class (`is-focused-project`) to that card while keeping all 4 cards visible and independently floating.
  - **Reveal & Dismissal Animation:** Mirrors `FloatingCvView` (`revealProgress` ramps `0 -> 1` at `3.2/s` with `-0.10m` vertical rise, `1 -> 0` at `4.5/s` on close; instantaneous under `prefers-reduced-motion: reduce`, with bob & dynamic sway disabled under reduced motion).

### 3.3 Live Updating Scannable CODE128 Barcode Clock (`src/ui/Code128Barcode.ts`)
- **Zero External Dependencies:** Pure TypeScript **CODE 128B** encoder (`src/ui/Code128Barcode.ts`) implementing the full standard ISO/IEC 15417 Code 128B module table (Start Code B = `104`, ASCII `32–126` glyph patterns, weighted modulo-103 check digit, Stop pattern `106` with 13-module bar/space termination, and `10`-module quiet zones on both ends) so the rendered `<svg>` is a **genuinely scannable** CODE128 barcode!
- **Clock Formatting & Update Cadence:**
  - Formats local wall-clock time as 24-hour `HH:MM:SS` (e.g., `16:29:12`).
  - Updates whenever `PROJECTS_VIEW` is visible and the formatted second string changes (checked cleanly inside `FloatingProjectsView.update(...)` — zero stray `setInterval` timers to leak!).
  - **Deterministic Verification Mode:** When `window.__ONESHOT__.setDeterministic(true)` is active, the clock formats a deterministic base timestamp starting at **`16:29:12`** plus `Math.floor(elapsedDeterministicSeconds)` (so `setDeterministic(true)` + `step(0)` always renders `16:29:12` matching `hero_mockup.png` for reproducible pixel comparisons, and calling `step(1.0)` deterministically advances the live barcode to `16:29:13` so automated tests can verify live bar-pattern mutations!).

### 3.4 Controls & Input Modes (Desktop + Mobile `390x844`)
| Input / Control | Binding / Selector | Mobile / Touch (`390x844`) | Behavior & Parameters |
| :--- | :--- | :--- | :--- |
| Open Projects Showcase | `projects`, `cat projects`, `open projects`, `cat/open projects/*.md`, or `[HELP]` chip `[data-cmd="projects"]` | Tap CRT / `[HELP]` chip `projects` | Glides camera (`0.85s`) to `PROJECTS_VIEW`, fades in the 4 independently floating cards, disables terminal typing while active |
| Open Project Repo | Click card `[data-project-card="<id>"]` or inline pill `[data-project-link="svt-play"\|"tv4-play"]` | Tap card / pill | Plays `ui_tick` SFX and calls `window.open(url, '_blank', 'noopener,noreferrer')` without closing `PROJECTS_VIEW` (stopping propagation so backdrop click does not fire) |
| Close Projects Showcase | `Esc`, click `[data-action="close-projects"]`, or click open vaporwave sky/hills backdrop | Tap `CLOSE · ESC` pill or tap backdrop | Fades out cards and smoothly glides camera (`0.85s`) back to `TERMINAL` mode, restoring focus to `#terminal-input` |
| Switch to Look Around | Click `[data-action="orbit"]` (`LOOK AROUND`) while in `PROJECTS_VIEW` | Tap `LOOK AROUND` pill | Dismisses floating cards cleanly and glides directly into `ORBIT` mode |
| Switch from `CV_VIEW` / `ORBIT` | Run `projects` via `[HELP]` drawer or bridge | Tap `[HELP]` -> `projects` | Cleanly dismisses `CV_VIEW` / disables `OrbitControls` before gliding to `PROJECTS_VIEW` |
| Keyboard Navigation (A11y) | `Tab` / `Shift+Tab` / `Enter` on floating cards & pills while in `PROJECTS_VIEW` | Screen reader / switch access | Cards use semantic `<a href="..." target="_blank" rel="noopener noreferrer">` or accessible `<button>`/`role="link"` elements with crisp `:focus-visible` mint outline; `tabindex="-1"` / `aria-hidden="true"` when inactive |

### 3.5 HTML/CSS UI & Responsive Adaptation
- **Desktop (`aspect >= 0.85`, e.g., `1280x720`):**
  - Dedicated `#projects-css3d-layer` (`position: fixed; inset: 0; z-index: 10; pointer-events: none;`) managed by `FloatingProjectsView`. Only becomes `pointer-events: auto` while `PROJECTS_VIEW` is active (never overlapping or intercepting clicks during `TERMINAL`, `ORBIT`, `CV_VIEW`, or `SECRETS_TRAP`).
  - All 4 cards and the `CLOSE · ESC` pill are distinct `CSS3DObject` elements floating freely with zero outer wrapper window, preserving generous negative space and clear gaps between all 4 cards.
- **Mobile Portrait (`aspect < 0.85`, e.g., `390x844`):**
  - Automatically switches from the 2×2 3D CSS3D constellation to a sleek centered **scrollable floating card stack** (`#projects-mobile-layer`, `position: fixed; inset: 54px 0 0 0; z-index: 15; overflow-y: auto; padding: 12px 16px 24px;`) displaying the exact same 4 independently glowing dark-violet cards stacked vertically (`max-width: 356px`, `gap: 14px`) with transparent open vaporwave sky/sun/checkered hills visible behind and between the cards, zero horizontal overflow, full-width scannable JsBarcode live clock, and the centered `CLOSE · ESC` pill cleanly reachable (tapping open margin/backdrop or `CLOSE · ESC` returns to `TERMINAL`).
- **Safe Zones & Pointer-Events Hygiene:**
  - `#ui-overlay` remains `pointer-events: none`; `#hud-bar` remains `z-index: 20` cleanly above `#projects-css3d-layer` (`z-index: 10`) and `#projects-mobile-layer` (`z-index: 15`) so `LOOK AROUND`, `HELP`, and `AUDIO` stay clickable in `PROJECTS_VIEW`.
  - During `SECRETS_TRAP`, `FloatingProjectsView` immediately hides (`setVisible(false, true)`).

### 3.6 Lifecycle & GPU Reset Parity
- `FloatingProjectsView` allocates zero WebGL geometries/textures (pure DOM + `CSS3DRenderer`) and owns no background `setInterval` timers (clock ticks inside `update()`).
- `VaporwaveScene.reset()` hides `FloatingProjectsView` immediately (`setVisible(false, true)`), resets the deterministic clock base, and restores `INTRO -> TERMINAL`.
- `VaporwaveScene.dispose()` calls `floatingProjectsView.dispose()`, removing all DOM event listeners and detaching `#projects-css3d-layer` / `#projects-mobile-layer` cleanly. Repeated open/close/`reset()` cycles leave WebGL `geometries`, `textures`, and `programs` counts 100% invariant.

---

## 4. Codebase Integration Map & Backwards Compatibility

### Files & Modules to Extend / Create
- `src/ui/Code128Barcode.ts` *(new module)* — Pure TypeScript ISO/IEC 15417 **Code 128B** encoder & SVG renderer (`encodeCode128B(text)` + `renderCode128Svg(text)`), zero external dependencies, deterministic unit-testable bar module output.
- `src/scene/FloatingProjectsView.ts` *(new module)* — Manages the 4 independently floating `CSS3DObject` project cards + standalone `CLOSE · ESC` pill on desktop (`aspect >= 0.85`), responsive vertically scrollable floating stack on mobile portrait (`aspect < 0.85`), live `1s` CODE128 clock update (deterministic `16:29:12` + `floor(elapsed)` when deterministic), card hover/click SFX + `window.open(..., '_blank', 'noopener,noreferrer')`, backdrop click dismissal, `prefers-reduced-motion` support, and clean `dispose()`.
- `src/terminal/PortfolioContent.ts` — Add `{ type: 'open_projects'; projectId?: ProjectCardId }` to `FileAction` union; update `multi-gitter.md` and `jsbarcode.md` to use `action: { type: 'open_projects', projectId }` (while keeping rich markdown `content` for `cat --raw` and pipes); add `/home/johan/projects/sr-restored.md` and `/home/johan/projects/home-assistant.md`.
- `src/terminal/ShellCommands.ts` — Add `{ type: 'open_projects'; projectId?: ProjectCardId }` to `ShellEvent` union; add `'projects'` to `BUILTIN_COMMANDS`, `MAN_PAGES`, and `help` output; handle `cat` and `open`/`xdg-open` targeting the `/home/johan/projects` directory (when not piped and not `--raw`) by emitting `{ type: 'open_projects' }`; handle `action.type === 'open_projects'` in `triggerFileAction()`. Keep `ls projects` and `cd projects` strictly in-terminal.
- `src/scene/CameraRig.ts` — Extend `SceneMode` with `'PROJECTS_VIEW'`; add `projects_view` preset (`pos: [1.45, 1.14, 0.40]`, `target: [1.65, 1.14, -2.06]`, `fov: 36`) and `transitionToProjectsView()` / `snapToProjectsView()` helpers while keeping `BASE_VIEWS` / `ViewName` return list for `getViews()` strictly unchanged (`['intro_start', 'terminal', 'cv_view', 'orbit']`) and accepting `'projects_view'` in `setView(...)`.
- `src/scene/VaporwaveScene.ts` — Instantiate and resize/update/render/dispose `FloatingProjectsView`; handle `'open_projects'` shell event via `openProjectsView(projectId?)`; wire `Escape` dismissal, `[LOOK AROUND]` handoff from `PROJECTS_VIEW` to `ORBIT`, mutual exclusivity with `CV_VIEW` and `SECRETS_TRAP`, deterministic clock forwarding in `setDeterministic()`, `reset()` cleanup, and expose `projectsVisible: boolean` and `barcodeClockText: string` in `getState()`.
- `src/ui/HelpDrawer.ts` — Replace `{ cmd: 'ls projects', label: 'ls projects', hint: 'repos' }` with `{ cmd: 'projects', label: 'projects', hint: 'float projects' }` (preserving exact 12-chip count).
- `src/styles/main.css` — Add styles for `#projects-css3d-layer`, `#projects-mobile-layer`, `.project-card`, `.project-card--jsbarcode`, `.project-badge`, `.barcode-clock-box`, `.barcode-clock-svg`, `.barcode-clock-meta`, `.project-pill-row`, `.project-inline-link`, and `.projects-close-pill` (plus `@media (prefers-reduced-motion: reduce)` and `@media (max-width: 600px)` rules).
- `src/debug/oneshotBridge.ts` — Preserve `getViews()` returning `['intro_start', 'terminal', 'cv_view', 'orbit']` verbatim; allow `setView('projects_view')` for deterministic visual QA; surface `projectsVisible` and `barcodeClockText` through `getState()`.

### Backwards Compatibility & Regression Guardrails
- **Untouched Invariants (MUST remain 100% green without edits):**
  - `window.__ONESHOT__.getViews()` returns `['intro_start', 'terminal', 'cv_view', 'orbit']` verbatim (`tests/test_boot.mjs`, `tests/test_feat_001_tmp_secrets_trap.mjs`).
  - All 4 existing Blender `.glb` assets (`retro_workstation.glb`, `vaporwave_palm.glb`, `floating_monolith.glb`, `secrets_guardian.glb`) remain byte-for-byte untouched.
  - `#help-drawer` keeps exact count `12` chips (`tests/test_interactions.mjs`).
  - Clicking `projects/` on the CRT screen runs `cd projects && ls` and lists `multi-gitter.md`, `jsbarcode.md`, `sr-restored.md`, `home-assistant.md` (`tests/test_clickable_terminal.mjs`).
  - `ls projects`, `cd projects`, `cat --raw projects/<file>.md`, and piped `cat projects/<file>.md | grep ...` never trigger `PROJECTS_VIEW`.
  - `CV_VIEW` (`cat cv.html`), `ORBIT` (`[LOOK AROUND]`), `SECRETS_TRAP` (`cat /tmp/secrets.txt`), palettes (`vaporwave`, `midnight`, `sunset`), CRT presets (`low`, `mid`, `high`), and `[AUDIO]` defaults remain 100% intact.
- **Authorized Regression Test Updates (Strictly Scoped to the Intentional `cat`/`open projects/*.md` Behavior Change):**
  1. `tests/test_terminal.mjs` (around lines 116–183): Update the old assertions that expected `cat projects/multi-gitter.md` to print directly and `open projects/multi-gitter.md` to emit `open_url` — instead assert that `cat --raw projects/multi-gitter.md` prints its markdown without triggering `open_projects`, and that `cat projects/multi-gitter.md`, `open projects/multi-gitter.md`, `cat projects`, `open projects`, and `projects` emit `{ type: 'open_projects' }`.
  2. `tests/test_camera_cv.mjs` (around lines 276–288): Keep direct `window.open` assertions for `links/github.url`, `links/linkedin.url`, and `links/email.url`, and update `open projects/multi-gitter.md` / `open projects/jsbarcode.md` assertions to verify they transition cleanly to `PROJECTS_VIEW` (while card clicks open the exact GitHub URLs).

---

## 5. Asset Delta Manifest (`create` vs. `revise`)
None — zero new or modified Blender/2D/audio binary assets. All 4 existing `.glb` models (`retro_workstation`, `vaporwave_palm`, `floating_monolith`, `secrets_guardian`) remain untouched.

---

## 6. Audio Specification Delta
- **AUDIO_STYLE_BRIEF (Effective for this Feature):** Unchanged from `DESIGN.md` Section 8 (100% procedural Web Audio API, muted by default).
- **New / Revised Audio Assets:** None — reuses existing procedural cues:
  - `cam_whoosh`: played when gliding into `PROJECTS_VIEW` and returning to `TERMINAL`.
  - `ui_tick`: played on floating project card / inline pill / `CLOSE · ESC` hover and click.
  - `cmd_enter`: played when submitting `projects`, `cat projects`, or `open projects/...` in the terminal.

---

## 7. Verification, Visual Comparison & Acceptance Criteria
- **New Headless Tests (`tests/test_feat_002_projects_showcase.mjs`):**
  1. **Terminal Trigger Matrix:** Verify `projects`, `cat projects`, `open projects`, `cat projects/jsbarcode.md`, `open projects/sr-restored.md`, `cat projects/home-assistant.md`, and `open projects/multi-gitter.md` all transition to `mode === 'PROJECTS_VIEW'` with `projectsVisible === true`; verify `ls projects`, `cd projects`, `cat --raw projects/multi-gitter.md`, and `cat projects/jsbarcode.md | grep CODE128` stay in `TERMINAL` mode and output clean text.
  2. **4 Independently Floating Cards & DOM Bounds:** Verify all 4 project cards (`JsBarcode`, `multi-gitter`, `sr-restored`, `Home Assistant`) and standalone `CLOSE · ESC` pill render as separate visible elements with clear non-overlapping gaps between them, zero CRT monitor occlusion, and crisp readability at desktop `1280x720`.
  3. **Live CODE128 Barcode Clock Verification:** In deterministic mode, assert initial barcode label is `16:29:12` with valid non-empty `<svg>` CODE128 `<rect>` bars (Start B + encoded `16:29:12` + valid mod-103 checksum + Stop pattern); call `window.__ONESHOT__.step(1.0)` and assert the label advances to `16:29:13` AND the rendered SVG bar geometry changes cleanly.
  4. **Exact Click Destinations:** Stub `window.open` and click each card/pill:
     - `JsBarcode` card -> `https://github.com/lindell/JsBarcode`
     - `multi-gitter` card -> `https://github.com/lindell/multi-gitter`
     - `sr-restored` card -> `https://github.com/lindell/sr-restored`
     - `Home Assistant` `SVT Play ↗` pill -> `https://github.com/lindell/home-assistant-svt-play`
     - `Home Assistant` `TV4 Play ↗` pill -> `https://github.com/lindell/home-assistant-tv4-play`
     - `Home Assistant` card body -> `https://github.com/lindell/home-assistant-svt-play`
  5. **Dismissal & Mode Transitions:** Verify `Esc`, clicking `CLOSE · ESC`, and clicking the open vaporwave backdrop all glide back to `TERMINAL` and restore focus to `#terminal-input`; verify `[HELP]` chip `projects` opens `PROJECTS_VIEW` even from `ORBIT` and `CV_VIEW`; verify `[LOOK AROUND]` exits `PROJECTS_VIEW` cleanly into `ORBIT`; verify `cat /tmp/secrets.txt` hides `PROJECTS_VIEW` cleanly.
  6. **Mobile (`390x844`) & GPU Reset Parity:** Verify all 4 cards and `CLOSE · ESC` stack cleanly with zero horizontal overflow (`scrollWidth <= clientWidth`), barcode remains legible, and repeated `PROJECTS_VIEW` + `reset()` cycles leak zero WebGL geometries/textures/programs.
- **Feature Capture Script (`tests/capture_feat_002_projects_showcase.mjs`):**
  - Desktop `1280x720`: `view_projects_desktop.png` (deterministic `16:29:12`, default `vaporwave` palette), `view_projects_midnight.png` (`midnight` palette), `view_projects_clock_tick.png` (after `+1s` showing `16:29:13` updated barcode).
  - Mobile `390x844`: `view_projects_mobile.png` (top of stack showing JsBarcode live clock + multi-gitter) and `view_projects_mobile_scrolled.png` (lower cards + `CLOSE · ESC`).
  - Motion Clip (`_video_frames/projects_pan/` -> MP4): Smooth `TERMINAL` -> `0.85s` 90° right pan into `PROJECTS_VIEW` -> 3 seconds of live floating bob + live barcode clock ticking (`16:29:12` -> `16:29:13` -> `16:29:14`) -> smooth pan back to `TERMINAL`.
- **Visual Comparison Targets:**
  - `comparison_vs_concept.png`: Side-by-side comparison of live desktop `view_projects_desktop.png` against `concepts/features/002_projects_showcase/hero_mockup.png`.
  - `comparison_before_after.png`: Comparison of `.oneshot/features/002_projects_showcase/baseline/` against post-feature renders confirming zero unintended visual drift in `TERMINAL`, `CV_VIEW`, and `ORBIT`.
- **Living Spec Sync (`DESIGN.md`):**
  - Update `DESIGN.md` Sections 1, 3, 4, 7, and 10 during Phase 5 of `iterate-three` to document `PROJECTS_VIEW`, the 4-file `~/projects/` directory (`jsbarcode.md`, `multi-gitter.md`, `sr-restored.md`, `home-assistant.md`), `FloatingProjectsView`, `Code128Barcode`, and updated `[HELP]` chip.

---

## 8. Explicit Out of Scope
- New or modified Blender `.glb` 3D models or right-horizon physical sculptures (strictly pure Three.js + `CSS3DRenderer` over the existing sunset sun and checkered hills).
- External barcode libraries or CDN dependencies (`JsBarcode` npm/CDN script is NOT loaded; CODE128B encoding is implemented locally in TypeScript to keep the build self-contained and offline-safe).
- Interactive text input boxes inside the JsBarcode card or live network/GitHub API star fetching (the JsBarcode card specifically showcases a live updating barcode clock; the other 3 cards are clean, brief, clickable cards).
- Including other Home Assistant repos beyond SVT Play and TV4 Play (e.g., `hasl-platform` is intentionally excluded from the Home Assistant card).
- Clicking `ls projects` or `projects/` directory in the CRT to open `PROJECTS_VIEW` (`ls projects` and `cd projects` strictly stay in-terminal).
