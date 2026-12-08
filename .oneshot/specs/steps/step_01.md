# Canonical Step Spec: `step_01` — Core 3D Stage, Primary Hero Workstation & Initial Look-Dev

## 1. Metadata & Flags
- **Step ID:** `step_01`
- **VISUAL_FIDELITY_GATE:** `false`
- **MAJOR_VISUAL_STEP:** `false`
- **FINAL_STEP:** `false`
- **Tier & Caps:** Standard Step (`max_w1 = 4`, `max_w2 = 3`, Standard Art Director Mode)
- **Review Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_01`
- **Relevant Concepts:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_subject.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/environment_style.png`

## 2. Deliverables & Acceptance Criteria
1. **Project Bootstrap (`Vite + TypeScript strict: true + Three.js`):**
   - Create `package.json`, `tsconfig.json` (`strict: true`, `noUnusedLocals`, `noUnusedParameters`), `vite.config.ts` (`base: './'`), `index.html`, and modular `src/` layout (`src/main.ts`, `src/scene/`, `src/ui/`, `src/styles/`, `src/debug/oneshotBridge.ts`).
   - Clean `WebGLRenderer` with `SRGBColorSpace`, `ACESFilmicToneMapping` (exposure `1.05`), `PCFSoftShadowMap`, `Math.min(devicePixelRatio, 2)`, resize handler, WebGL2-unavailable graceful fallback, and clean GPU disposal (`dispose()`).
2. **Core Vaporwave 3D World & Shaders:**
   - `src/scene/TerrainShader.ts`: Procedural rolling checkered vaporwave heightfield (`160m × 160m`, smoothly flattened around central plateau `r < 5.0m` so `Y = 0` under the workstation), crisp world-space checker tiles transitioning smoothly from foreground `#230A3B` / `#B832D6` / `#7C1FA8` to mid/distant `#7AE582` / `#3B8675` / `#2A194D` hills with subtle sunset transition tint.
   - `src/scene/SkySunShader.ts`: Procedural horizontal-banded pink-magenta sunset sky dome (`#FF4FA0` -> `#FF7EB6` -> `#F8A9C2`) + giant glowing yellow-peach vaporwave sun (`#FFE46B` -> `#FF9B54`) low on the right horizon matching `concepts/hero_mockup.png` and `concepts/environment_style.png`.
   - Sunset directional key light (`#FFD6B8`, casting tight-frustum soft shadows), magenta-lavender hemisphere fill (`#FF9AC4` / `#3B1B66`), subtle violet rim light (`#9B7BFF`), procedural `PMREMGenerator` environment IBL, and atmospheric pink-violet horizon fog.
3. **Blender `.glb` Assets Loaded via `GLTFLoader` (`import.meta.env.BASE_URL`):**
   - Load `public/assets/models/retro_workstation.glb` at `(0, 0, 0)` facing `+Z`, binding named nodes (`ScreenSurface`, `PowerLED`, `CRT_MonitorBody`, `MechanicalKeyboard`).
   - Load `public/assets/models/vaporwave_palm.glb` on a left-horizon checkered hill ridge (seated accurately on `getTerrainHeight(x, z)` so zero floating!) and `public/assets/models/floating_monolith.glb` hovering softly to the left horizon.
   - Bind initial static crisp vaporwave welcome banner `CanvasTexture` (`NearestFilter`, `SRGBColorSpace`) onto `ScreenSurface` displaying:
     ```text
     LINDELL.ME OS v1.0 // TYPE 'help'
     johan@lindell:~$ ls
     about.txt  cv.html  projects/  links/
     johan@lindell:~$ █
     ```
4. **Full-Screen Low-Res Pixelation + CRT Scanline Post-Pass (`src/scene/PixelCrtPass.ts`):**
   - Render scene into a low-res `WebGLRenderTarget` (`480x270` default on 16:9, aspect-matched on resize, `NearestFilter`) and composite fullscreen with subtle horizontal CRT scanlines (~10% darkening) and subtle 4×4 Bayer dithering so BOTH the 3D world and CRT terminal share the cohesive retro pixel grid of `concepts/hero_mockup.png`.
5. **Initial Camera Framing, Ambient Motion & Top-Right HUD Frame:**
   - Default resting camera pose (`terminal`) framing the CRT monitor + bezel at ~78–82% viewport height with peeking keyboard/cable, sun on right, palm on left, matching `concepts/hero_mockup.png`.
   - Top-right pixel-pill HUD (`LOOK AROUND`, `HELP`, `AUDIO`) rendered cleanly in upper-right sky safe zone (`pointer-events: none` overlay wrapper, `pointer-events: auto` pills).
   - Minimal `#0D0618` loading overlay dismissing automatically once models load.
   - `window.__ONESHOT__` verification bridge exposing `ready`, `setDeterministic`, `step`, `render`, `getState`, `getMetrics`, `getViews` (`['intro_start', 'terminal', 'cv_view', 'orbit']`), `setView`, `setCamera`, `reset`.
   - Basic smoke test `tests/test_boot.mjs` verifying zero console/page errors, `ready === true`, `retro_workstation` loaded, and `setView('terminal')` / `setView('orbit')` work cleanly.

## 3. Out of Scope / Deferred to Later Steps
- Interactive typing / virtual filesystem / shell command parsing (deferred to `step_03`).
- Rapid far-horizon `INTRO` camera swoop animation on boot, `CSS3DRenderer` floating `https://lindell.me` CV panel, and interactive `OrbitControls` drag/raycast (deferred to `step_04`; `setView` in Step 01 simply moves the static camera to the preset coordinates for visual inspection).
- `palette` / `crt` runtime switching, interactive `[HELP]` drawer, mobile `390x844` layout polish, and procedural Web Audio (deferred to `step_05`).

## 4. Verbatim Style Brief (from DESIGN.md Section 2)
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room.
- **Color Palette:** Sky zenith `#FF4FA0` -> mid `#FF7EB6` -> horizon `#F8A9C2`; Sun `#FFE46B` -> `#FF9B54`; Foreground checkers `#230A3B` / `#B832D6` / `#7C1FA8`; Distant checkers `#7AE582` / `#3B8675` / `#2A194D`; Workstation CRT `#B8B4AC` / `#9E9A92`, Keyboard `#D6D0C4` / `#8E8A82`, Pedestal `#8B6CE0` / `#6E4FC2`, Bezel recess `#5E5B56`; Terminal screen `#0D0618` with mint prompt `#6CFFCC`, pink banner `#FF7EB6`, off-white text `#F0E6FF`; Palm `#4C2468`; Monolith `#6D54A8` / `#4A347E`; HUD pills 1px `#230A3B` border on translucent pink/violet fill.
- **Lighting & Post:** Warm sunset directional key `#FFD6B8` (shadows), magenta-lavender hemisphere `#FF9AC4`/`#3B1B66`, violet rim `#9B7BFF`, procedural PMREM IBL, pink-violet horizon fog, `ACESFilmicToneMapping` (exposure `1.05`), low-res `480x270` `NearestFilter` render target + horizontal CRT scanlines + subtle Bayer dithering.
- **Camera & Framing:** Desktop `1280x720`, FOV `42°`, resting `terminal` view puts CRT monitor + bezel at ~78–82% viewport height centered, keyboard edge & coiled cord peeking at bottom, sun peeking right, palm silhouette on left hill, HUD pills cleanly in top-right sky corner.
