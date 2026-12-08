# Visual Review — step_04 (Wave 1, Wave Iter 1 / Global Iter 1)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 0
  - NORMAL: 3
  - NIT PICK: 1

## Findings

### CRITICAL
- None

### IMPORTANT
- None

### NORMAL
- [V1] `view_cv_view.png` / `comparison_vs_concept.png`: `CV_VIEW` camera framing and floating card proportions drift from `concepts/cv_floating_view.png` — `capture_manifest.json` reports `cameraPosition: [-0.85, 1.08, 1.55]` and `cameraTarget: [-2.5, 1.15, -0.29]` rather than a clean 90° left pan over open low hills, causing the left green hill to rise too high/close (~40% from top vs ~52% in concept), the floating lavender octahedron to appear oversized and too close to the card's upper-left corner, the right-side palm silhouette to sit nearly touching the card's right edge, and the CV card to occupy ~70% of viewport height (vs ~63% in concept). — Fix: Adjust the `CV_VIEW` camera pan (`pos` / `target`) and `FloatingCvView` card distance/scale so the card occupies ~60–64% of viewport height with balanced vertical breathing room, the left hill sits low with the octahedron framed smaller and cleanly separated in open pink sky (~18–20% X), and the distant palm silhouette sits cleanly separated to the right of the card (~73–75% X) above the low green hill.
- [V2] `view_orbit.png`: `ORBIT` camera height and downward pitch drift from `concepts/environment_style.png` — at `pos: [-2.6, 2.2, 4.8]` looking down at `[0.0, 0.95, 0.0]`, the CRT workstation shrinks (~22% of frame height vs ~33% in concept) and sits completely below the distant horizon line against checkered terrain, while the bottom tip of the floating octahedron overlaps the left green hill crest instead of hovering cleanly in open pink sky. — Fix: Lower the `ORBIT` default camera height and pitch (e.g., around `pos: [-2.25, 1.48, 3.75]`, `target: [-0.25, 1.05, 0.0]` tuned against `concepts/environment_style.png`) so the CRT monitor rises above the horizon line overlapping the edge of the yellow sun and the floating octahedron hovers cleanly in the pink sky above the left hill.
- [V3] `view_cv_view.png`: `#cv-floating-frame` outer rim lacks the crisp luminous 2px `#FF7EB6`/`#8B6CE0` gradient border from `STYLE_BRIEF` (its outer edge reads as a faint pale-white outline rather than a distinct pink-to-lavender neon border + soft pink/violet outer glow) and its perspective tilt feels slightly skewed compared to the gentle levitation tilt in `concepts/cv_floating_view.png`. — Fix: Apply a crisp 2px `#FF7EB6` → `#8B6CE0` border rim (e.g., gradient border-box or layered `#FF7EB6`/`#8B6CE0` border + soft neon outer `box-shadow` glow) and refine the CSS3D card's subtle yaw/roll levitation angle to match `concepts/cv_floating_view.png`.

### NIT PICK
- [V4] `view_intro_start.png` / `swoop_and_cv.mp4`: During `INTRO`, the disabled `[LOOK AROUND]` top-right HUD pill renders dark text on a dark gray-purple fill, making the label nearly illegible next to `[HELP]` and `[AUDIO]`. — Fix: Keep disabled HUD pill backgrounds transparent with reduced opacity (`opacity: 0.45`) or use light `#F0E6FF` text on `#0D0618` fill so the label stays readable while clearly indicating disabled state.

## Verification Notes
- **Aesthetic Fidelity Scorecard:**
  - Lighting, Shadows, IBL & Atmosphere: MATCH
  - Color Harmony, Tone Mapping & Value Contrast: CLOSE
  - Camera Composition, Framing & Proportions: DRIFT
  - Material Richness & Tactility: MATCH
  - Assembled Silhouette, UI Typography & Craft: DRIFT
- Inspected `.oneshot/specs/steps/step_04.md`, `references/rubric-visual.md`, `concepts/cv_floating_view.png`, `concepts/hero_mockup.png`, `concepts/environment_style.png`, `iter_1/comparison_vs_concept.png`, `iter_1/capture_manifest.json`, `iter_1/video_manifest.json`, `iter_1/view_cv_view.png`, `iter_1/view_terminal.png`, `iter_1/view_orbit.png`, `iter_1/view_intro_start.png`, and `iter_1/swoop_and_cv.mp4`.
- `view_terminal.png` preserves Step 02/03 fidelity cleanly against `concepts/hero_mockup.png`; `swoop_and_cv.mp4` (`56` frames, `is_frozen: false`, `is_blank: false`, `warnings: []`) plays smoothly through the rapid `1.35s` far-horizon quartic ease-out swoop-in, brief terminal hold, and `0.85s` 90° left pan suspending the live `https://lindell.me` CV iframe with zero flicker or clipping.
