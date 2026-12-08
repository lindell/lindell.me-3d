# Visual Review — step_01 (Wave 1, Wave Iter 1 / Global Iter 1)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 1
  - NORMAL: 3
  - NIT PICK: 1

## Findings

### CRITICAL
- None

### IMPORTANT
- [VIS-01] `view_main.png` / `view_terminal.png` / `comparison_vs_concept.png`: Terminal screen typography on `ScreenSurface` (`LINDELL.ME OS v1.0 // TYPE 'help'`, `johan@lindell:~$ ls`, `about.txt  cv.html  projects/  links/`) is severely crushed and mostly illegible in the `480x270` low-resolution `NearestFilter` render target (thin glyphs break into unreadable pixel blobs, unlike the crisp, readable monospace text in `concepts/hero_mockup.png`), and the CRT screen background is crushed to `#000000` instead of `#0D0618`. — Fix: Increase the terminal `CanvasTexture` font size, stroke weight/pixel-alignment, and horizontal fill so the 4 lines span ~78–82% of screen width (yielding >= 6–8 screen pixels per glyph height in the `480x270` buffer), lift the screen fill color to `#0D0618`, and move the `terminal` camera closer per `VIS-02` so `ScreenSurface` occupies enough screen-space pixels to stay crisp.

### NORMAL
- [VIS-02] `view_main.png` / `comparison_vs_concept.png`: Resting `terminal` camera (`[0, 0.9, 1.68]`, target `[0, 0.8, 0]`) is pulled too far back and positioned too high compared to `concepts/hero_mockup.png` and `step_01.md` ("CRT monitor + bezel at ~78–82% viewport height centered, keyboard edge & coiled cord peeking at bottom"). Currently the monitor+stand occupies ~58.5% viewport height (bezel ~47%), sits too close to the top edge of the sky, exposes too much vertical purple pedestal front wall, and crops off nearly the entire keyboard. — Fix: Bring the `terminal` camera closer and slightly lower/angled (targeting roughly the monitor center-lower bezel) so the monitor + bezel fills ~75–80% viewport height with balanced top sky headroom and the top 2–3 rows of keyboard keys plus the coiled cord clearly peeking at the bottom edge.
- [VIS-03] `view_main.png` / `view_orbit.png` / `view_intro_start.png` / `comparison_vs_concept.png`: Sun and terrain color/atmosphere drift from `concepts/hero_mockup.png` and `concepts/environment_style.png`. The sun renders as a flat pale-yellow disc lacking the warm `#FFE46B` -> `#FF9B54` vertical gradient and soft glowing atmospheric corona; the foreground checkerboard reads as overly neon-magenta/near-black instead of `#B832D6` / `#7C1FA8` / `#230A3B`; and the rolling green-teal distant hills (`#7AE582` / `#3B8675`) sit slightly too far back/flat with minimal warm sunset transition band. — Fix: Add the `#FFE46B -> #FF9B54` vertical gradient and radial glow halo to the sun in `src/scene/SkySunShader.ts`; calibrate foreground checker hues toward `#B832D6` / `#230A3B` under ACES Filmic tone mapping, strengthen the warm sunset transition tint between purple and mint-green tiles, and bring the flanking green hill silhouettes slightly closer/taller in `src/scene/TerrainShader.ts`.
- [VIS-04] `view_orbit_left.png` / `view_orbit_right.png` / `view_orbit_back.png`: Top-right HUD pills (`LOOK AROUND`, `HELP`, `AUDIO`) have too transparent a fill, so when orbiting puts dark `#230A3B` checkerboard tiles behind the top-right corner, the `#230A3B` pill text loses contrast and becomes hard to read. — Fix: Increase the HUD pill fill opacity (e.g., `rgba(255, 175, 215, 0.78)`) so dark text remains crisp over dark terrain while staying cohesive against the pink sky.

### NIT PICK
- [VIS-05] `view_main.png`: `PowerLED` on the lower-right CRT bezel reads as a faint 3px cyan cross rather than the soft glowing mint-green indicator dot in `concepts/hero_mockup.png`, and the monitor casing picks up a slightly rosy cast compared to `#B8B4AC` retro putty-beige. — Fix: Boost `PowerLED` emissive intensity/glow color (`#6CFFCC`) and slightly balance key vs pink hemisphere intensity so the CRT casing reads warmer putty-beige.

## Verification Notes
- **Aesthetic Fidelity Scorecard:**
  - Lighting, Shadows, IBL & Atmosphere: DRIFT
  - Color Harmony, Tone Mapping & Value Contrast: DRIFT
  - Camera Composition, Framing & Proportions: DRIFT
  - Material Richness & Tactility: CLOSE
  - Assembled Silhouette, UI Typography & Craft: MISMATCH
- **Inspected:**
  - Spec & Rubric: `.oneshot/specs/steps/step_01.md`, `rubric-visual.md`
  - Concepts: `concepts/hero_mockup.png`, `concepts/hero_subject.png`, `concepts/environment_style.png`
  - Manifests: `.oneshot/reviews/steps/step_01/iter_1/capture_manifest.json`, `.oneshot/reviews/steps/step_01/iter_1/video_manifest.json`
  - Screenshots: `comparison_vs_concept.png`, `view_main.png`, `view_terminal.png`, `view_orbit.png`, `view_cv_view.png`, `view_intro_start.png`, `view_orbit_left.png`, `view_orbit_right.png`, `view_orbit_back.png`, `view_orbit_high.png`
  - Video: `main_motion.mp4` (ambient cursor blink plays cleanly with zero flicker or clipping; `MOSTLY_STATIC` warning is expected in `step_01` since `INTRO` swoop and interactive modes are deferred to later steps)
  - Note: All 3 Blender `.glb` models (`retro_workstation`, `vaporwave_palm`, `floating_monolith`) are cleanly modeled, accurately grounded, and require no `[ASSET_REVISION]`.