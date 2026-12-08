# Canonical Step Spec: `step_04` — Cinematic Swoop-In Intro, 90° Floating Live CV & Orbit Mode (`MAJOR_VISUAL_STEP: true`)

## 1. Metadata & Flags
- **Step ID:** `step_04`
- **VISUAL_FIDELITY_GATE:** `false`
- **MAJOR_VISUAL_STEP:** `true` (Wave 2 visual reviewer runs in **Brutal Art Director Mode** to verify exact parity of `cv_view` against `concepts/cv_floating_view.png` and `orbit` against `concepts/environment_style.png`)
- **FINAL_STEP:** `false`
- **Tier & Caps:** Standard Step (`max_w1 = 4`, `max_w2 = 3`)
- **Review Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_04`
- **Relevant Concepts:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/cv_floating_view.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/environment_style.png`

## 2. Deliverables & Acceptance Criteria
1. **Camera Rig & State Machine (`src/scene/CameraRig.ts`):**
   - Full state machine: `LOADING` -> `INTRO` -> `TERMINAL` <-> `CV_VIEW` / `ORBIT` (plus `CV_VIEW` -> `ORBIT` clean dismissal, and any mode -> `INTRO` via `reboot`).
   - **Far-Horizon Rapid Swoop-In (`INTRO`):** Starts far out at `intro_start` (`pos: [0.0, 4.6, 38.0]`, `target: [0.0, 1.05, 0.0]`) so the computer is a tiny horizon silhouette, then swoops rapidly into `terminal` (`pos: [0.0, 1.15, 1.48]`, `target: [0.0, 1.12, 0.0]`) over **`1.35s`** with quartic ease-out (`1 - (1 - t)^4`). Deterministic stepping via `window.__ONESHOT__.step(dt)` works frame-accurately for MP4 video capture!
   - **`reboot` Command:** Jumps cleanly back to `intro_start` and replays the `1.35s` swoop-in.
2. **90° Left Pan & Floating Live `https://lindell.me` CV (`src/scene/FloatingCvView.ts`):**
   - Triggered by `cv`, `cat cv.html`, or `open cv.html` (non-piped, non-`--raw`).
   - Camera smoothly pans **90° left** over `0.85s` cubic ease-in-out (`pos: [0.0, 1.15, 1.48]`, `target: [-2.15, 1.15, 1.48]`) toward the open checkered hills, floating lavender octahedron (left), and distant palm silhouette (right) — ZERO monitor or sun in frame, matching `concepts/cv_floating_view.png`!
   - Renders a Three.js `CSS3DRenderer` layer synchronized to the WebGL camera, suspending a `CSS3DObject` (`#cv-floating-frame`) in mid-air at `[-2.15, 1.15, 1.48]` facing `+X` with gentle levitation bob (`±0.025m`), subtle floating perspective tilt (`±1.5°`), luminous pink/lavender neon rim glow (`#FF7EB6` / `#8B6CE0`), crisp dark-violet top bar (`lindell.me — CV`, `OPEN FULL`, `CLOSE · ESC`), and a **direct live scrollable `<iframe src="https://lindell.me" title="Johan Lindell CV">`** (strictly NO offline fallback snapshot!).
   - Closing via `Esc`, clicking `CLOSE · ESC`, or clicking the vaporwave backdrop outside the floating CV card smoothly fades/dismisses the CV, sets `CSS3DRenderer` pointer-events back to `none`, rotates 90° right (`0.85s`) back to `TERMINAL`, and restores keyboard focus.
3. **`[LOOK AROUND]` / `look` / `orbit` Mode & Raycast Return (`src/interaction/RaycastController.ts`):**
   - Clicking `[LOOK AROUND]` (which updates to `[TERMINAL]` while in `ORBIT`) or typing `look`/`orbit` glides camera smoothly (`0.85s`) to `orbit` (`pos: [-2.6, 2.2, 4.8]`, `target: [0.0, 0.95, 0.0]`) matching `concepts/environment_style.png`, enabling damped `OrbitControls` (`dampingFactor = 0.06`, `minDistance = 2.0`, `maxDistance = 14.0`, `minPolarAngle = 15°`, `maxPolarAngle = 82°`, `enablePan = false`).
   - Hovering the CRT monitor in `ORBIT` mode shows `cursor: pointer`; clicking the CRT monitor, clicking `[TERMINAL]`, or pressing `Esc` glides cleanly (`0.75s`) back to `TERMINAL` mode and re-focuses typing.
4. **Action-on-View External Links:**
   - Running `cat`/`open` on `links/github.url`, `links/linkedin.url`, `links/email.url` or `open` on `projects/multi-gitter.md` / `projects/jsbarcode.md` triggers `window.open(url, '_blank', 'noopener,noreferrer')` (or `mailto:` anchor click) and logs `[OPENING] <url>` cleanly in the terminal.
5. **Verification & Motion Capture (`tests/test_camera_cv.mjs`):**
   - Verify `INTRO` -> `TERMINAL` -> `CV_VIEW` (checking `cvVisible === true`, iframe `src === 'https://lindell.me'`, `Esc` & button close) -> `ORBIT` (mouse drag orbit + raycast CRT click return) -> `reboot`, plus recorded `.mp4` motion clip of the swoop-in & 90° CV pan!

## 3. Out of Scope / Deferred to Later Steps
- Runtime `palette` and `crt` switching, `[HELP]` quick-command drawer UI, responsive mobile `390x844` adaptation, and procedural Web Audio (deferred to `step_05`).

## 4. Verbatim Style Brief (from DESIGN.md Section 2)
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike, while the `CSS3DRenderer` floating live `https://lindell.me` CV composites razor-sharp above the pixelated vaporwave backdrop.
- **Floating CV Frame:** Header `#0D0618` with `#F0E6FF` crisp monospace `lindell.me — CV`, compact pill controls `OPEN FULL` and `CLOSE · ESC`, luminous 2px `#FF7EB6`/`#8B6CE0` border + soft neon pink/violet outer glow, gentle levitation tilt matching `concepts/cv_floating_view.png` 1:1.
- **90° Backdrop Composition:** Open purple-to-lime checkered hills, banded pink-magenta sunset sky, floating lavender octahedron framed cleanly to the left of the CV card, distant dark-violet palm silhouette framed cleanly to the right of the CV card, top-right HUD pills unobstructed.
