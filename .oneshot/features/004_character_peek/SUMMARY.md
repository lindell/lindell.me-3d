# Feature `004_character_peek` Summary — Lazy-Loaded Low-Poly Character Peek & Wave

## 1. Shipped Feature Overview
Implemented an on-demand, lazy-loaded ultra-low-poly 3D full-body avatar of Johan Lindell (`public/assets/models/johan_avatar.glb`) that keeps the default `TERMINAL` view and initial boot payload **100% uncluttered and unchanged** (`0` network fetches of `johan_avatar.glb` on boot).

When a visitor runs `cat about.txt`, `open about.txt` (`xdg-open about.txt`), clicks `about.txt` on the 3D CRT screen, or runs `whoami`, `hi`, or `hello` (without `--raw` or piping/redirection):
- `VaporwaveScene` lazily fetches and caches `public/assets/models/johan_avatar.glb` via `GLTFLoader` (`ensureCharacterAvatarLoaded()` with concurrent promise deduplication).
- `CharacterPeekController` animates a crisp **`3.20s` peek-and-wave cycle** (`0.42s` `easeOutBack` peek-in -> `2.40s` `2.4 Hz` friendly mitten-hand wave with shoulder follow-through, gentle torso bob, and head sway -> `0.38s` `easeInCubic` duck-back) rendered through the existing `PixelCrtPass` (`480x270` CRT pixelation + horizontal scanlines):
  - **Desktop / Landscape (`aspect >= 0.85`):** Leans playfully out from behind the left edge of the CRT monitor, balancing the 3D retro speaker on the right pedestal.
  - **Mobile Portrait (`aspect < 0.85`, e.g. `390x844`):** Automatically switches to a top-of-CRT pop-up pose, rising straight up from behind the top CRT bezel into the open pink sunset sky with zero clipping.
- Subsequent triggers start instantaneously (`0ms` network delay) from the cached hidden model; mid-wave triggers smoothly extend `WAVING`, mid-`PEEK_OUT` triggers seamlessly reverse back into `PEEK_IN`, incompatible modes (`CV_VIEW`, `PROJECTS_VIEW`, `SECRETS_TRAP`, `INTRO`) cancel immediately, `ORBIT` mode works cleanly with grounded sneakers at `Y = 0.0`, and `prefers-reduced-motion: reduce` snaps cleanly to a static `2.40s` waving hold.

---

## 2. Before vs. After Verification Summary
- **Baseline (`baseline/`):** `16/16` historical tests passed (`geometries 34->34`, `textures 6->6`, `loadedAssets = 4`).
- **Final Showcase (`final_showcase/`):**
  - Build (`npx tsc --noEmit` + `vite build`): **PASSED** (`0` errors).
  - Default Idle Arrival (`feat_terminal_idle.png`, `view_main.png`, `view_mobile.png`): **100% identical** to pre-feature baseline (`characterAvatarLoaded: false`, `loadedAssets = 4`, `0` network requests for `johan_avatar.glb`, `geometries 34->34`, `textures 6->6`).
  - Active Peek & Wave (`feat_terminal_peek_wave.png`, `feat_avatar_closeup.png`, `feat_orbit_rear_peek.png`, `feat_mobile_peek_top.png`, `character_peek_wave.mp4`): **`5/5 MATCH`** in Brutal Art Director Mode against `concepts/features/004_character_peek/hero_mockup.png` and `johan_avatar.png` with zero regressions vs. `baseline/view_terminal.png` (`comparison_vs_concept.png`, `comparison_before_after.png`).
  - GPU Memory Lifecycle Parity: 3× `window.__ONESHOT__.reset()` (both before and after lazy-loading `johan_avatar.glb`) verified zero leaks (`geometries 34->34, textures 6->6` on boot smoke; `geometries 58->58, textures 7->7, programs 12->12` post-lazy-load).

---

## 3. Asset & Step Iteration Tables

### Asset Creation & Gate Revisions
| Asset ID | Mode | Source / Export | Stats | Phase 3 (W1 / W2) | Step 02 Gate Revisions | Final Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `johan_avatar` | `create` | `assets_src/johan_avatar/build.py` -> `public/assets/models/johan_avatar.glb` | `2,420` tris, `176.9 KB`, `16` hierarchical pivot nodes, flat-shaded, packed `256×256` `tex_johan_sweater.png`, `warnings: []` | `3` / `1` (`PASS`, `0` findings) | 3 targeted Blender revisions (`rev_step_02`, `rev_step_02_b`, `rev_step_02_c` — all W1 & W2 `PASS` `0/0/0/0`) | **PASSED** |

### Implementation Steps
| Step ID | Title | Visual Gate | Wave 1 | Wave 2 | Code Review | Visual Review | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `step_01` | Shell Triggers, Lazy-Load Pipeline & Character Peek Controller | Standard | 2 | 1 | `PASS` (0/0/0/0) | `PASS` (0/0/0/0) | **PASSED** |
| `step_02` | Pure Visual Fidelity Gate: Character Peek Composition, Look-Dev & Wave Motion Polish | **Brutal Gate (W1+W2)** | 3 | 2 | `PASS` (0/0/0/0) | **`5/5 MATCH`** (0/0/0/0) | **PASSED** |
| `step_03` | Comprehensive E2E Test Suite & Edge-Case Hardening | **Final Brutal (W2)** | 1 | 1 | `PASS` (0/0/0/0) | **`5/5 MATCH`** (0/0/0/0) | **PASSED** |

---

## 4. Cumulative Regression Summary (`final_showcase/suite_summary.json`)
- **Total Passed:** **`17 / 17`** (`0` failed, `flagged_logs: []`)
  - Built-in boot / WebGL2 / GPU reset smoke (`smoke.log`)
  - All 15 untouched historical tests (`test_accessibility`, `test_boot`, `test_cam_command`, `test_camera_cv`, `test_clickable_terminal`, `test_dev_world_devices`, `test_e2e_showcase`, `test_feat_001_tmp_secrets_trap`, `test_feat_002_projects_showcase`, `test_feat_003_speaker_dial`, `test_interactions`, `test_mobile_orbit_gestures`, `test_step_02`, `test_terminal`, `test_wheel_zoom_out`)
  - New feature E2E suite (`tests/test_feat_004_character_peek.mjs` — all 7 invariants: zero boot fetch, raw/piped bypass, lazy-load & desktop peek lifecycle, instant cached repeats + real CRT click + mid-cycle re-triggers, mode interruptions + `ORBIT`, mobile `390x844` top-of-CRT screen bounds, `prefers-reduced-motion: reduce` + 3× GPU reset parity)

---

## 5. Known Issues & Follow-Ups
- **Known Issues:** None (`0` unresolved findings across all assets, steps, and tests).
- **Living Spec Sync:** Updated `DESIGN.md` Sections 1, 2, 3, 5, 9, 10, and `Iteration History`.

---

## 6. Launch & Verification Commands
```bash
# Local development server
npm run dev

# Typecheck & production build
npm run build

# Preview production build
npm run preview
```
