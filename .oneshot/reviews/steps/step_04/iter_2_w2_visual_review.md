# Visual Review — step_04 (Wave 2, Wave Iter 1 / Global Iter 2)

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
- [VIS-01] `view_orbit.png` & `view_terminal.png` (Lighting, Atmosphere & Desk Shading Contrast): The retro sunset sun sits too low and too small behind the right hill (cresting around `y ≈ 46%` of viewport height in both `orbit` and `terminal`), failing to reproduce the large, towering gradient sun halo behind the right side of the monitor in `concepts/hero_mockup.png` (`y ≈ 35%`) and `concepts/environment_style.png` (`y ≈ 29%`–`59%`, overlapping beside the monitor's right bezel). Additionally, in `view_orbit.png` the two-tier purple desk's top horizontal keyboard shelf and front vertical face have nearly identical luminance, flattening the stepped silhouette compared to `concepts/environment_style.png`, and the far green hill horizon edge lacks the soft rose-pink atmospheric mist transition. — Fix: Increase the sun mesh scale (~1.6–1.8×) and raise its Y elevation/halo reach so its glowing yellow-to-orange disc rises prominently behind the right bezel in `terminal` and towers above the monitor's horizon line beside its right edge in `orbit`; increase directional key-light elevation/contrast relative to ambient fill so the desk's top surfaces read noticeably brighter than its front/side faces; and soften far-distance rose-pink horizon haze/fog on the distant hills.
- [VIS-02] `view_orbit.png` (Camera Horizon & Workstation Framing vs `concepts/environment_style.png`): In `view_orbit.png`, the camera sits slightly lower/flatter relative to the horizon (`y ≈ 47%`) and pushes the workstation slightly further right (`x ≈ 56%`–`76%`), placing the monitor top (`y ≈ 42%`) above the sun instead of sitting cleanly astride the horizon (`y ≈ 52%`) with the workstation centered slightly further left (`x ≈ 52%`–`70%`) and the giant sun towering beside its right edge as in `concepts/environment_style.png`. — Fix: Nudge the `orbit` camera preset elevation/azimuth slightly (e.g. slightly higher Y and shifted target slightly right/lower, keeping within `step_04.md` orbit look-around framing) so the horizon line intersects the middle of the CRT bezel (`y ≈ 51%`–`53%`), more of the purple desk's top tier is revealed, and the monitor right edge overlaps cleanly beside the raised sun's left arc.
- [VIS-03] `view_cv_view.png`, `view_terminal.png` & `view_orbit.png` (Distant Palm Scale & Floating Octahedron Height vs Concepts): Across all three views, `vaporwave_palm` renders ~1.7–2× taller/closer (`~12%`–`14%` of viewport height) than the small, distant horizon silhouette (`~7%`–`8%` of viewport height) in `concepts/cv_floating_view.png`, `concepts/hero_mockup.png`, and `concepts/environment_style.png`. In `view_cv_view.png`, `floating_monolith` also hovers noticeably higher (`y ≈ 21%`–`31%`, near the CV header bar) than in `concepts/cv_floating_view.png` (`y ≈ 36%`–`47%`, balanced alongside the upper-middle body of the CV card). — Fix: Push `vaporwave_palm` slightly further back along the hill crest and/or scale it down (~`0.65×` current world scale) so its silhouette remains a delicate ~7–8% viewport-height distant landmark in `terminal`, `cv_view`, and `orbit`; lower `floating_monolith` base world Y (~`-0.35m` to `-0.45m`) so it frames cleanly alongside the mid-upper section of the floating CV card in `view_cv_view.png` while staying clearly above the hill crest in `orbit` and `intro_start`.

### NIT PICK
- [VIS-04] `view_cv_view.png` (Floating CV Inner Bezel Padding): In `#cv-floating-frame`, the white live `<iframe>` currently runs edge-to-edge right up to the 2px `#FF7EB6`/`#8B6CE0` glowing border, whereas `concepts/cv_floating_view.png` shows a subtle ~6–8px soft translucent light-lavender/white inner bezel margin framing the inner card. — Fix: Add a subtle ~6px translucent inner bezel padding (`rgba(248, 242, 255, 0.85)`) with `border-radius` clipping around the live scrollable `<iframe src="https://lindell.me">` inside `#cv-floating-frame`.

## Verification Notes
- **Aesthetic Fidelity Scorecard (Brutal Art Director Mode — `5/5 MATCH` required):**
  - Lighting, Shadows, IBL & Atmosphere: `CLOSE`
  - Color Harmony, Tone Mapping & Value Contrast: `MATCH`
  - Camera Composition, Framing & Proportions: `CLOSE`
  - Material Richness & Tactility: `MATCH`
  - Assembled Silhouette, UI Typography & Craft: `MATCH`
- **Inspected Artifacts:**
  - Specs & Rubric: `/home/lindell/DevZone/lindell_me_3d/.oneshot/specs/steps/step_04.md`, `/home/lindell/.gemini/config/skills/oneshot-three/references/rubric-visual.md`
  - Concepts: `/home/lindell/DevZone/lindell_me_3d/concepts/cv_floating_view.png`, `hero_mockup.png`, `environment_style.png`, `hero_subject.png`
  - Captures (`iter_2`): `comparison_vs_concept.png`, `capture_manifest.json` (`1280x720`, `renderWidth: 480`, `renderHeight: 270`, 0 console/page/network errors), `view_cv_view.png`, `view_terminal.png`, `view_orbit.png`, `view_intro_start.png`
  - Motion Capture (`iter_2`): `video_manifest.json` (`56` frames, `is_frozen: false`, `is_blank: false`, 0 warnings) and `swoop_and_cv.mp4` watched via `read_file` — confirmed smooth `1.35s` far-horizon quartic ease-out swoop-in, brief terminal rest, and smooth `0.85s` 90° left pan suspending the live `https://lindell.me` CV card with zero monitor/sun in frame.
