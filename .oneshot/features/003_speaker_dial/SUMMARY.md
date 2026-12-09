# Feature Summary: `003_speaker_dial` — Remove Top HUD Bar & Add 3D Retro Speaker Audio Dial

## 1. Shipped Feature Overview
- **Uncluttered Sunset Sky:** Removed the floating top-right `#hud-bar` (`LOOK AROUND`, `HELP`, `AUDIO`) and `#help-drawer` (deleted `src/ui/HelpDrawer.ts`, cleaned `index.html`, `src/ui/HudOverlay.ts`, and `src/styles/main.css`, and tightened `#projects-mobile-layer` top inset from `52px` to `12px`).
- **New 3D Blender Asset (`public/assets/models/retro_speaker.glb`):** Authored deterministically in `assets_src/retro_speaker/build.py` (`1,344` tris, `58.2 KB`, `0` warnings, `0` slivers, fully flat-shaded, `forward_axis_three: "+Z"`, plain smooth chamfered back face, 8 horizontal louvers over recessed circular cone, 4 rubber feet resting flush on `Y = 0.0`). Exposes 3 strict named nodes (`SpeakerBody`, `SpeakerDial` with local origin at rotational shaft pivot `(-0.024, 0.064, +0.075)`, `SpeakerLED`). Placed on the right side of the lavender pedestal upper deck at `[0.540, 0.420, 0.035]`, `rotation.y = -0.14`, `scale = 0.94`.
- **Tactile Mechanical-Detent Dial & LED (`src/scene/SpeakerDialController.ts`):**
  - Click/tap anywhere on the 3D speaker in `TERMINAL` or `ORBIT` mode (priority ahead of CRT/keyboard with CRT occlusion check), run `audio [on|off|toggle]` / `music [...]` in the terminal, or activate visually-hidden `#speaker-a11y-toggle` (`sr-only`, synced `aria-pressed` & `aria-label`).
  - Punchy `0.32s` `easeOutBack` (`c1 = 2.55`) mechanical-detent spring-overshoot rotation (`+145°` ~7 o'clock OFF <-> `-45°` ~1:30 ON) with smooth mid-turn re-targeting, `0.16s` `-0.0045m` axial press-in recoil, `0.18s` vivid red (`#FF0032` / halo `#FF0A3A`) <-> mint-green (`#00FF98` / halo `#48FFB2`) LED crossfade with detent switch flash spike, desktop hover highlight (`cursor: pointer` + LED boost), `prefers-reduced-motion: reduce` instant snap, and `SECRETS_TRAP` guard + state persistence across trap abort/auto-reboot.
- **Procedural `dial_click` Audio (`src/audio/VaporwaveAudio.ts`):** Bandpass noise snap (`2.8kHz`, `Q=3.2`, `12ms`) + woody detent thump (`420Hz -> 180Hz` ON; `260Hz -> 105Hz` OFF) played prior to a tracked `65ms` `ctx.suspend()` mute grace (cancelled cleanly on rapid toggle, silent reset, or `dispose()`).
- **Mobile `390x844` Framing (`src/scene/CameraRig.ts`):** Updated `MOBILE_TERMINAL_PRESET` to `{ pos: [0.09, 1.12, 3.24], target: [0.09, 0.72, 0.0], fov: 46 }` so both the CRT monitor, keyboard, and 3D speaker (`48×93.7px` touch target) fit 100% inside portrait mobile with zero clipping and touch taps toggle audio without summoning the onscreen keyboard.

---

## 2. Before vs. After Verification Summary
| Check | Baseline (Pre-Feature) | Final Shipped (`003_speaker_dial`) |
| :--- | :--- | :--- |
| TypeScript + Vite Build | PASS | PASS (`tsc --noEmit` 0 errors, Vite bundle clean) |
| Cumulative Smoke Suite | `10 / 10` PASS | **`11 / 11` PASS** (`flagged_logs: []`, incl. new `test_feat_003_speaker_dial.mjs`) |
| GPU Lifecycle Reset Parity | `geometries 25->25, textures 5->5` | **`geometries 34->34, textures 6->6, programs 9`** (0 leaks across 3× resets) |
| Loaded 3D Assets | `4` | **`5`** (`+ retro_speaker`) |
| Console / Page / Network Errors | `0 / 0 / 0` | **`0 / 0 / 0`** |
| Visual Fidelity Gate Score | N/A | **`5/5 MATCH`** (Brutal Art Director Mode on Step 2 W1/W2 & Step 3 W2) |
| Final Comparison Artifacts | `baseline/view_terminal.png` | `final_showcase/comparison_before_after.png`, `final_showcase/comparison_vs_concept.png`, `final_showcase/speaker_dial_toggle.mp4` |

---

## 3. Asset & Step Iteration Tables

### Assets
| Asset ID | Mode | Type | Final Metrics | Wave 1 | Wave 2 | Fidelity Revisions | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `retro_speaker` | `create` | `blender_3d` (Hero) | `1,344` tris, `58.2 KB`, `0` warnings, `0` slivers | `1` iter (`PASS`) | `1` iter (`PASS`) | `2` (`rev_step_02/iter_1..3`) | **PASSED** |

### Implementation Steps
| Step | Title | Art Director Mode | Wave 1 | Wave 2 | Total Iters | Suite Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `step_01` | Remove Top HUD Bar, Integrate 3D Retro Speaker, Dial Animation, Audio & Authorized Test Updates | Standard | `2` | `1` | `2` | `10 / 10` PASS | **PASSED** |
| `step_02` | Pure Visual Fidelity Gate: 3D Speaker Proportions, Grounding, LED/Dial Look-Dev & Motion Polish | **Brutal (W1 & W2)** | `2` | `2` | `3` | `10 / 10` PASS (`5/5 MATCH`) | **PASSED** |
| `step_03` | Feature E2E Test Suite, Edge-Case Hardening & Final Showcase Capture Update | Standard (W1) / **Brutal (W2)** | `1` | `1` | `1` | `11 / 11` PASS (`5/5 MATCH`) | **PASSED** |

---

## 4. Cumulative Regression Summary
All **11/11** suite entries in `.oneshot/features/003_speaker_dial/final_showcase/suite_summary.json` passed with zero errors:
- `MAIN` WebGL2 smoke & reset GPU leak check
- `tests/test_boot.mjs`
- `tests/test_camera_cv.mjs`
- `tests/test_clickable_terminal.mjs`
- `tests/test_e2e_showcase.mjs`
- `tests/test_feat_001_tmp_secrets_trap.mjs`
- `tests/test_feat_002_projects_showcase.mjs`
- `tests/test_feat_003_speaker_dial.mjs` *(new)*
- `tests/test_interactions.mjs`
- `tests/test_step_02.mjs`
- `tests/test_terminal.mjs`

## 5. Known Issues
None.

## 6. Launch Commands
```bash
npm run dev       # Local Vite dev server
npm run build     # TypeScript type-check + production Vite build
npm run preview   # Serve production dist/ preview locally
```
