# Visual Review — step_01 (Wave 1, Wave Iter 1 / Global Iter 1)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 2
  - NORMAL: 1
  - NIT PICK: 1

## Findings

### CRITICAL
- None

### IMPORTANT
- `[MOBILE_CLIMAX_CLIPPING]` `feat_mobile_swallow_climax.png`: At the `MOUTH_SWALLOW` climax pose on portrait mobile (`390x844`, `aspect ≈ 0.462`), both `EyeLeft` and `EyeRight` are severely cropped off the left and right viewport edges (~30–40% of each eye cut off) along with the outer corner teeth, because `voidCamera.fov` (`46°` vertical) yields only `~22.5°` horizontal FOV at `climaxDist = 2.35`. Even in `feat_mobile_eyes_warning.png`, the eyes sit very close to the horizontal edges (~85% viewport width). — Fix: In `src/scene/SecretsTrapController.ts`, widen portrait `voidCamera` FOV and/or pull back mobile distances when `aspect < 0.85` (for example, compute `baseFov` dynamically from horizontal coverage or set portrait `baseFov = 64`, `maxFov = 80`, `startDist = 4.4`, `holdDist = 3.7`, `climaxDist = 3.05`) so both eyes and the full horseshoe tooth silhouette fit cleanly inside `390x844` with clear side margins in both `EYES_WARNING` and the `MOUTH_SWALLOW` climax pose before the final swallow lunge.
- `[THROAT_DARK_CUT]` `feat_swallow_climax.png` & `feat_mobile_swallow_climax.png` (vs. `swallow_climax_mockup.png` & `void_mouth_open.png`): During `MOUTH_SWALLOW`, the receding stepped octagonal `ThroatAbyss` disappears into a sharp pitch-black horizontal band across the middle of the open mouth, leaving only two thin crimson slivers along the upper roof and lower floor of the jaws. In `src/scene/SecretsTrapController.ts`, `throatLight` is placed at `(0.0, -0.22, -0.28)` with `THROAT_LIGHT_PEAK = 1.65` (`decay = 1.5`), and `Mat_Guardian_ThroatOuter` (`emissiveIntensity = 0.35`) / `Mat_Guardian_ThroatMid` (`0.22`) multiply tiny exported glTF emissive values (`0.14` / `0.07`), leaving the recessed throat rings below visible contrast. — Fix: In `src/scene/SecretsTrapController.ts`, move `throatLight` to `(0.0, -0.20, -0.14)` (matching Blender's mouth light position) with `THROAT_LIGHT_PEAK = 3.6`, `distance = 2.8`, `decay = 1.1`, and explicitly set `Mat_Guardian_ThroatOuter` (`emissive.set('#3D0614')`, `emissiveIntensity` scaled `0 -> 0.70` with `jawOpen01`), `Mat_Guardian_ThroatMid` (`emissive.set('#1F030A')`, scaled `0 -> 0.42`), and `Mat_Guardian_ThroatDark` (`emissive.set('#2B040E')`, scaled `0 -> 0.28`) so the stepped blood-crimson throat tunnel reads continuously inside the gaping jaws matching `swallow_climax_mockup.png`.

### NORMAL
- `[DESKTOP_CLIMAX_HEADROOM]` `feat_swallow_climax.png` (vs. `swallow_climax_mockup.png`): At `t = 7.30s` (`climaxDist = 1.85`, `camY = -0.10`), the top corners of `EyeLeft`/`EyeRight` sit almost flush against the top viewport edge with minimal headroom, crowding the framing compared to `swallow_climax_mockup.png`. — Fix: In `src/scene/SecretsTrapController.ts`, ease desktop `climaxDist` to `2.15` (instead of `1.85`) and `camY` from `0.22 -> -0.04` (instead of `-0.10`) at `t = 7.30s` before lunging inward to `0.18` (`t = 7.30 -> 8.20s`), restoring balanced top and bottom framing at the climax pose.

### NIT PICK
- `[EYE_CORE_ACES_DESAT]` `feat_eyes_warning.png` (vs. `hero_mockup.png`): Although `Mat_Guardian_Eye.toneMapped = false` is set in `SecretsTrapController.ts`, Pass 2 (`CRT_FRAGMENT_SHADER` in `src/scene/PixelCrtPass.ts`) still runs `#include <tonemapping_fragment>`, slightly shifting the warm `#FFAA2B` inner eye ring toward a paler straw-yellow. — Fix: Slightly warm/deepen `Mat_Guardian_Eye` color tint or lower `baseEmissive` from `1.02` to `~0.88` (deepening `#FFAA2B` saturation through Pass 2 ACES, with full shader/mesh polish reserved for `step_02`).

## Verification Notes
- **Aesthetic Fidelity Scorecard:**
  - Lighting, Shadows, IBL & Atmosphere: DRIFT
  - Color Harmony, Tone Mapping & Value Contrast: CLOSE
  - Camera Composition, Framing & Proportions: MISMATCH
  - Material Richness & Tactility: CLOSE
  - Assembled Silhouette, UI Typography & Craft: CLOSE
- **Inspected Comparisons, Manifests, Video & Screenshots (`iter_1/`):**
  - `comparison_before_after.png` (`baseline/view_terminal.png` vs `view_terminal.png`): Zero unintended visual regression on the resting vaporwave workstation, lighting, sun, palm, checkerboard horizon, CRT screen curvature/text, or HUD pills.
  - `comparison_vs_concept.png` (`hero_mockup.png` vs `feat_eyes_warning.png`): Pitch-black `#05020A` void, inward-slanted eyes, chunky uniform pixelation + scanlines, and crisp red `PixelFont` `"Are you trying to steal?!"` overlay align closely with `hero_mockup.png`.
  - `comparison_vs_swallow_concept.png` (`swallow_climax_mockup.png` vs `feat_swallow_climax.png`): Shadowed ash-lavender-to-plum teeth read well, but throat abyss is blacked out (`IMPORTANT`) and desktop climax headroom is slightly tight (`NORMAL`).
  - `secrets_trap_sequence.mp4` (`264 frames`, `11.0s` @ `24 fps`, `video_manifest.json`: `is_frozen: false`, `is_blank: false`, `warnings: []`): Smooth darkening, 3 clean blink closures (`feat_eyes_blink.png` confirms 100% occlusion with zero emissive leak), clean warning text fade-out (`feat_text_gone.png`), jaw open + lunge, pure `#05020A` blackout (`feat_blackout.png`), and clean auto-reboot back to `TERMINAL` (`feat_post_reboot_terminal.png`).
  - `capture_manifest.json` (`1280x720`, `480x270` render target, `57 fps`, `50` draw calls, `52,808` tris, `0` console/page/network errors) and mobile captures (`feat_mobile_eyes_warning.png`, `feat_mobile_swallow_climax.png`).
