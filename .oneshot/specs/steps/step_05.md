# Canonical Step Spec: `step_05` — World Commands, Quick-Command Help Drawer, Mobile & Procedural Audio

## 1. Metadata & Flags
- **Step ID:** `step_05`
- **VISUAL_FIDELITY_GATE:** `false`
- **MAJOR_VISUAL_STEP:** `false`
- **FINAL_STEP:** `false`
- **Tier & Caps:** Routine Step (`max_w1 = 4`, `max_w2 = 3`, Standard Art Director Mode)
- **Review Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_05`
- **Relevant Concepts:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/cv_floating_view.png`

## 2. Deliverables & Acceptance Criteria
1. **Runtime Vaporwave Palettes (`src/scene/Palettes.ts`):**
   - Wire `palette <vaporwave|midnight|sunset>` to smoothly cross-fade (`0.7s`) sky zenith/mid/horizon uniforms, sun color, horizon fog, key/hemisphere/rim light colors, and terrain near/far checker colors:
     - `vaporwave` (default): `#FF4FA0`–`#F8A9C2` sky, `#FFE46B` sun, `#230A3B`/`#B832D6` -> `#7AE582`/`#3B8675` checkers.
     - `midnight`: `#12072E`–`#4C1B7A` synthwave night sky, `#FF4FA0` neon magenta sun/moon, `#0E0624`/`#3D1D8A` -> `#30D5C8`/`#1F4E78` checkers.
     - `sunset`: `#FF5733`–`#FFB36B` warm coral sky, `#FFF08A` gold sun, `#2B0D2E`/`#D94E7A` -> `#FFB84D`/`#8C3559` checkers.
   - Reflect active palette in `neofetch` and `window.__ONESHOT__.getState().palette`.
2. **Runtime CRT Pixelation Presets (`crt <low|mid|high>`):**
   - Dynamically rebuilds `PixelCrtPass` low-res `WebGLRenderTarget` (`low = 320x180`, `mid = 480x270` default, `high = 640x360`, aspect-matched on resize) with complete disposal of previous `WebGLRenderTarget` (zero GPU leaks!).
   - Reflect active preset in `neofetch`, `getState().crtPreset`, and `getMetrics().renderWidth/renderHeight`.
3. **Interactive `[HELP]` Quick-Command Drawer (`src/ui/HelpDrawer.ts`, `src/ui/HudOverlay.ts`):**
   - Clicking `HELP` toggles `#help-drawer` (`top: 52px; right: 20px`, `width: 260px`, translucent `#0D0618` `rgba(13,6,24,0.92)`, crisp `1px solid #FF7EB6`, accessible keyboard focus states, `Esc` closes).
   - Displays clickable one-tap command chips (`ls`, `cat cv.html`, `cat about.txt`, `ls projects`, `open links/github.url`, `neofetch`, `palette midnight`, `palette sunset`, `palette vaporwave`, `crt low`, `crt mid`, `reboot`).
   - Clicking a chip closes the drawer, switches back to `TERMINAL` if needed, visibly runs the command in the terminal with tactile feedback, and restores focus.
4. **Responsive Portrait Mobile (`390x844`) Adaptation:**
   - Detect narrow portrait viewports (`aspect < 0.85`): adapt `terminal` camera (`pos: [0.0, 1.15, 2.35]`, `fov: 46`) so CRT monitor + bezel occupies ~88% of viewport width cleanly without horizontal clipping; adapt `CV_VIEW` CSS3D scale (`width: min(92vw, 420px); height: 70vh`) so live `https://lindell.me` stays crisp and scrollable; compact `#hud-bar` (`top: 12px; right: 12px`); tapping CRT screen focuses hidden `<input id="terminal-input">` to summon soft keyboard; `#help-drawer` fits cleanly within viewport width.
5. **Procedural Web Audio Soundscape (`src/audio/VaporwaveAudio.ts`):**
   - 100% Web Audio API synthesis (zero external audio files), muted by default until user clicks `[AUDIO]` (updates pill active indicator & unlocks `AudioContext` on user gesture).
   - Implements all 6 cues from `DESIGN.md` Section 8: `ambient_pad` (detuned triangle/sine `Fmaj7`->`Em7` low-pass LFO pad at `-24 dBFS`), `key_click` (`28ms` woody filtered noise+bandpass click with `±6%` pitch jitter), `cmd_enter` (`70ms` `520Hz->780Hz` chirp), `cmd_error` (`110ms` `190Hz->145Hz` buzz), `cam_whoosh` (`450ms` swept pink noise + sub-sine), `ui_tick` (`20ms` `1.2kHz` tick). Cleanly closes/suspends on mute & dispose.
6. **Automated Tests (`tests/test_interactions.mjs`):**
   - Tests `palette`, `crt` resolution changes, `[HELP]` drawer open + chip execution, `[AUDIO]` toggle state, mobile `390x844` layout + zero horizontal overflow, and `reset()`.

## 3. Out of Scope / Deferred to Later Steps
- Final end-to-end showcase video & Brutal Art Director final regression sweep (deferred to `step_06`).

## 4. Verbatim Style Brief & Audio Style Brief
- **Visual Style Brief:** Minimal low-res vaporwave 3D diorama (`#FF4FA0`–`#F8A9C2` sky, `#FFE46B` sun, purple-to-lime checkers, `#0D0618`/`#6CFFCC`/`#FF7EB6`/`#F0E6FF` terminal); crisp 1px `#230A3B` hairline pixel-pill HUD (`rgba(255, 198, 224, 0.28)` idle, `#0D0618` + `#6CFFCC` active) and translucent `#0D0618` `#FF7EB6`-bordered `[HELP]` drawer; `pointer-events: none` wrapper with `pointer-events: auto` controls.
- **Audio Style Brief (from DESIGN.md Section 8):** Subtle, nostalgic late-80s lo-fi vaporwave ambient soundscape paired with crisp tactile retro-computer micro-SFX—100% procedurally synthesized via Web Audio API. Starts muted on load, unlocks cleanly via `[AUDIO]`, gentle `-24 dBFS` ambient pad floor so terminal typing and chimes stay crisp and never fatiguing.
