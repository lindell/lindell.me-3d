# Asset Review — secrets_guardian (Wave 1, Wave Iter 1 / Global Iter 1)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 3
  - NORMAL: 1
  - NIT PICK: 1

## Findings

### CRITICAL
- None

### IMPORTANT
- [SG-01] `void_mouth_open.png`, `front.png`, `assets_src/secrets_guardian/build.py` (`_build_throat_abyss`): `ThroatAbyss` reads as a small, bright-crimson octagonal tablet floating inside a pitch-black moat (`#08050E` `bezel_quads` frame around `rx=0.38, rz=0.16`), with harsh horizontal specular/lit bars under the internal mouth light in `void_mouth_open.png` and nearly invisible black throat depth in `front.png`, failing to match the continuous dark blood-crimson throat cavity (`#3D0614` -> `#1F030A` -> `#05020A`) spanning from upper gums to lower jaw floor in `swallow_climax_mockup.png` and `secrets_guardian.png` — Fix: Enlarge and center `ThroatAbyss` to fill the open mouth cavity cleanly behind the upper and lower jaws, replace the pitch-black `#08050E` front bezel with dark crimson throat material (`Mat_Guardian_ThroatDark`/`Mat_Guardian_ThroatOuter`) so no black moat isolates the throat rings, and rebalance the throat ring depth/point-light placement so `void_mouth_open.png` shows a smooth stepped dark-crimson-to-black abyss without a bright floating horizontal bar while remaining legible in studio `front.png`.
- [SG-02] `assets_src/secrets_guardian/build.py` (`_build_upper_jaw`, `_build_lower_jaw`), `void_mouth_open.png`, `front.png`: Two related jaw/teeth issues: (1) At the exported `0°` closed rest pose, `LowerJaw` front teeth (`base_Z = -0.272`, `length = 0.138` -> tip `Z = -0.134`) penetrate ~3.3 cm into the `UpperJaw` roof plate (`r_bot` `Z = -0.150..-0.167`), and `UpperJaw` front teeth (`Y = -0.445..-0.462`, `half_depth = 0.040`) graze/clip the `LowerJaw` outer chin bevel (`Y ≈ -0.458`), violating the zero self-intersection requirement at `0°` closed pose. (2) In `void_mouth_open.png` and `front.png`, the lower teeth look noticeably shorter, foreshortened forward (due to `+36°` jaw tilt with near-vertical local `tip_dir`), and narrower (`X = ±0.475` vs eye outer edges `±0.48`) than the prominent upward-pointing lower fangs and wide flared jaws in `swallow_climax_mockup.png` and `secrets_guardian.png` — Fix: Increase vertical/radial clearance between `UpperJaw` roof/rim and `LowerJaw` teeth/chin so all 20 fangs interleave with zero self-intersection at `0°` closed pose, flare the jaw arches slightly wider than the eyes (`swallow_climax_mockup.png`), and lengthen/angle `LowerJaw` teeth (`tip_dir` angled slightly back toward `-Y` in local space) so they stand tall and jagged upward when the jaw opens `+36°`.
- [SG-03] `front.png`, `three_quarter.png`, `left.png`, `right.png`, `back.png`, `assets_src/secrets_guardian/build.py` (`_build_upper_eyelid`, `_build_eye`): `EyelidUpperLeft` and `EyelidUpperRight` extend up to `Z = +0.625` (`16.5 cm` above the `Z = +0.46` eye top) as tall vertical rectangular flaps, with a wide empty U-gap between the two eye towers (`back.png`) and a stepped silhouette gap in side views (`left.png`/`right.png`), diverging from the sleek, low-profile inward-slanted brow shutters and connected boxy cranium bridge in `secrets_guardian.png` — Fix: Reduce `EyelidUpperLeft`/`EyelidUpperRight` top height to hug the eye tops cleanly (`Z_max ≈ +0.52`) matching `secrets_guardian.png`, bridge the central nose/cranium gap between the eye sockets cleanly (without blocking `UpperJaw` at `-24°`), and update `blink_animation_hint` (and `void_eyes_blink.png`) to combine eyelid slide with Y-scale/hinge closure from the top mount so `void_eyes_blink.png` still achieves 100% zero-leak occlusion.

### NORMAL
- [SG-04] `tex_guardian_eye.png`, `void_eyes_only.png`, `front.png`: In `tex_guardian_eye.png`, the bright `#FFAA2B` / `#FF961E` core occupies ~65–70% of the eye square, causing Cycles Filmic (`emission_strength = 1.6`) to wash the eye centers toward pale yellow-cream in `void_eyes_only.png` and `front.png` instead of the richer fiery amber-orange-red stepped bands seen in `hero_mockup.png`, `swallow_climax_mockup.png`, and `secrets_guardian.png` — Fix: Tighten the inner `#FFAA2B` amber halo around the `5x5` pupil in `generate_eye_texture` and broaden the fiery-orange `#FF5E2B` and crimson-red `#FF2A4B` / `#B81835` outer pixel bands.

### NIT PICK
- [SG-05] `export_manifest.json` (`mesh_quality.sliver_triangles: 4`): 4 sliver triangles are reported in `mesh_quality` (likely from the `ThroatAbyss` front bezel triangles or jaw end-caps) — Fix: Clean up the degenerate-aspect quads/tris when revising `ThroatAbyss` and jaw geometry so `sliver_triangles == 0`.

## Verification Notes
- Inspected canonical spec `.oneshot/features/001_tmp_secrets_trap/specs/assets/secrets_guardian.md`, `rubric-asset.md`, `iterative-review-addendum.md`, `.oneshot/asset_metadata.json`, and generator `assets_src/secrets_guardian/build.py`.
- Inspected all 3 approved concept images: `concepts/features/001_tmp_secrets_trap/secrets_guardian.png`, `hero_mockup.png`, and `swallow_climax_mockup.png`.
- Inspected `.oneshot/features/001_tmp_secrets_trap/reviews/assets/secrets_guardian/iter_1/export_manifest.json` (716 tris, 66,940 bytes, `forward_axis_three: "+Z"`, all 9 required named nodes present, `camera_count: 0`, `light_count: 0`, `leaked_studio_nodes: []`, `warnings: []`, `sliver_triangles: 4`).
- Inspected raw textures `tex_guardian_eye.png` and `tex_guardian_tooth.png`, studio renders `contact_sheet.png`, `front.png`, `three_quarter.png`, `left.png`, `right.png`, `back.png`, `top.png`, and dark-void verification frames `void_eyes_only.png`, `void_mouth_open.png`, and `void_eyes_blink.png` (`void_eyes_blink.png` confirmed 100% eye occlusion with zero emissive leak).
