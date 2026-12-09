# Step 03 — Edge-Case Hardening, Accessibility Polish, Full Regression Matrix & Final Showcase Verification

- **Feature ID:** `002_projects_showcase`
- **Step ID:** `step_03`
- **VISUAL_FIDELITY_GATE:** `false`
- **MAJOR_VISUAL_STEP:** `false`
- **FINAL_STEP:** `true`
- **Review Caps:** `max_w1 = 4`, `max_w2 = 3`, **Brutal Art Director Mode on Wave 2**
- **Relevant Concepts:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/002_projects_showcase/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/cv_floating_view.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_mockup.png`
- **Baseline Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/002_projects_showcase/baseline`

---

## 1. Effective STYLE_BRIEF (Verbatim from `FEATURE.md` Section 2)

- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world (`480x270` default `PixelCrtPass`). The 3D floating project cards composite crisply above the WebGL canvas via `CSS3DRenderer` without pixelation so titles, descriptions, links, and the live CODE128 barcode clock stay razor-sharp and scannable while the rolling checkered hills, pink sunset sky, and giant sun behind and between the cards remain authentically pixelated with horizontal scanlines.
- **Color Palette:** Exact continuity with `DESIGN.md` Section 2 and `FEATURE.md` Section 2 (`#0D0618` cards, `#6CFFCC` mint JsBarcode border/glow, `#FF7EB6` -> `#8B6CE0` sibling borders/glows, `#F7F4FF` barcode strip with `#0D0618` CODE128 bars, standalone `CLOSE · ESC` pill).
- **Authorized Text Delta vs `hero_mockup.png`:** `sr-restored` card footer displays `github.com/lindell/sr-restored ↗` and links to `https://github.com/lindell/sr-restored`.

---

## 2. Scope & Deliverables

1. **Edge-Case & Mode-Transition Hardening:**
   - Verify & harden rapid switching between `TERMINAL`, `PROJECTS_VIEW`, `CV_VIEW`, `ORBIT`, and `SECRETS_TRAP`:
     - Running `projects` from `CV_VIEW` or `ORBIT` via `[HELP]` drawer cleanly dismisses `CV_VIEW` / disables `OrbitControls` and transitions smoothly to `PROJECTS_VIEW`.
     - Clicking `[LOOK AROUND]` while in `PROJECTS_VIEW` cleanly dismisses `FloatingProjectsView` and enters `ORBIT`.
     - Triggering `cat /tmp/secrets.txt` while in `PROJECTS_VIEW` immediately hides `FloatingProjectsView` (`setVisible(false, true)`) with zero lingering DOM/pointer-events leakage.
     - Running `palette midnight` / `palette sunset` / `crt low` via bridge or `[HELP]` while in `PROJECTS_VIEW` keeps rendering clean and responsive.
     - Clicking any `.md` file inside `~/projects/` on the CRT screen (after `cd projects && ls`) runs `cat <file>.md`, opens `PROJECTS_VIEW`, and triggers the brief `1.2s` `.is-focused-project` highlight pulse on the targeted card while keeping all 4 cards visible.
   - Verify `prefers-reduced-motion: reduce` disables bob/sway and reveals/dismisses cards instantaneously.
   - Verify `setSize()` resize transitions between desktop (`1280x720`) and mobile (`390x844`) while `PROJECTS_VIEW` is open AND while closed, with zero lost listeners, zero duplicate DOM nodes, and zero overflow.
2. **Keyboard Accessibility & Focus Hygiene:**
   - When `PROJECTS_VIEW` is inactive: all project cards, inline pills, and `CLOSE · ESC` have `tabindex="-1"` and container has `aria-hidden="true"` and `pointer-events: none`; `#terminal-a11y-links` works normally in `TERMINAL` mode and hides in `PROJECTS_VIEW`.
   - When `PROJECTS_VIEW` is active: cards, inline pills (`SVT Play ↗`, `TV4 Play ↗`), and `CLOSE · ESC` are cleanly keyboard-focusable (`Tab` / `Shift+Tab` / `Enter` / `Space`) with crisp `:focus-visible` mint outline; `Escape` dismisses `PROJECTS_VIEW` and restores focus to `#terminal-input`.
3. **Complete Headless Test & Capture Coverage (`tests/test_feat_002_projects_showcase.mjs` & `tests/capture_feat_002_projects_showcase.mjs`):**
   - Confirm every single item in `FEATURE.md` Section 7 is asserted with real browser input events (keyboard, clicks, touch/mobile viewport, `window.open` spy, CODE128 mod-103 checksum + SVG bar count/geometry verification, `step(1.0)` tick verification, GPU memory parity across repeated cycles, zero console/page/network errors).
   - Confirm full cumulative `--smoke-suite` (`MAIN` + all `tests/test_*.mjs`) passes 100% with `flagged_logs: []`.

---

## 3. Backwards-Compatibility Guardrails
- Preserve the Step 02 visual fidelity (`5/5 MATCH` on Wave 2 Brutal Art Director Mode).
- `window.__ONESHOT__.getViews()` MUST remain `['intro_start', 'terminal', 'cv_view', 'orbit']`.
- `#help-drawer` MUST remain 12 chips; all 4 `.glb` assets untouched; zero regressions in any historical test or `baseline/view_main.png`.
