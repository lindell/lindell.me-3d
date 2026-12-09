# Visual Review — step_02 (Wave 1, Wave Iter 3 / Global Iter 3)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 2
  - NORMAL: 1
  - NIT PICK: 0

## Findings

### CRITICAL
- None

### IMPORTANT
- [V1] `[ASSET_REVISION: secrets_guardian]` `feat_swallow_climax.png` vs. `swallow_climax_mockup.png` (`ThroatAbyss` Backface-Culled Tunnel Walls & Disconnected Throat Cavity): In `iter_3`, removing `DoubleSide` from `ThroatOuter`/`ThroatMid` exposed that the inner funnel walls of `ThroatAbyss` in `assets_src/secrets_guardian/build.py` have inverted/outward-flipped winding (due to `recalc_face_normals` over `u_coords` + the intersecting `_add_box_local` rear baffle at `y=0.68`) AND `Mat_Guardian_ThroatOuter` (`#440716` * `0.26` linear = `~0.015`) is too dim, so the entire middle and side walls of `ThroatAbyss` vanish in `feat_swallow_climax.png` leaving only two disconnected horizontal crimson bars (`UpperJaw` roof and `LowerJaw` floor) separated by a pitch-black gap. — Fix: In `assets_src/secrets_guardian/build.py` (`_build_throat_abyss`), separate or cleanly cap the rear baffle without overlapping `outer_box_back`, explicitly orient every `ThroatAbyss` funnel wall face normal **inward toward the throat axis** (verify `(face_center - axis_pt).dot(face.normal) < 0` in `build.py` before finalizing, with `mat.use_backface_culling = True`), and bring the curved stepped crimson U-funnel (`#52091C` -> `#340512` -> `#1C0209` -> `#05020A`) slightly closer forward (`y_front = 0.34`, `rx = 0.44`, `rz = 0.25`) so the curved dark-crimson side and back throat walls connect seamlessly with `UpperJaw` roof and `LowerJaw` floor; in `src/scene/SecretsTrapController.ts`, raise `Mat_Guardian_ThroatOuter` `peakEmissive` to `0.45` (`#4E081A`), `Mat_Guardian_ThroatDark` to `0.26` (`#2E0510`), and `Mat_Guardian_ThroatMid` to `0.16` (`#1C030A`).
- [V2] `[ASSET_REVISION: secrets_guardian]` `feat_swallow_climax.png` vs. `swallow_climax_mockup.png` (Dim Central Teeth Brightness, Stockiness & `0.62` Flat Tooth Emissive): In `feat_swallow_climax.png`, the central upper and lower fangs read dimmer grey-violet (`~#85748D`) and slightly tall/slender while still using `peakEmissive = 0.62` (`#DFD4E6`) in `SecretsTrapController.ts`, whereas `swallow_climax_mockup.png` shows chunkier, stockier triangular fangs whose central 4 upper & 4 lower tips/bodies reach bright muted ash-lavender `#B8ACBE` with crisp 3D faceted contrast and sharp falloff to `#28182E -> #05020A` on outer side teeth. — Fix: In `assets_src/secrets_guardian/build.py`, remove the `t_u` corner-darkening penalty for central teeth (`u < 0.16` uses `t_u = 0.0`) in `generate_tooth_texture` so central fangs hit true `#B8ACBE` on their lower body/tips while outer teeth (`u > 0.35`) fade deeply to `#4E3A4D -> #160D1C`, and slightly shorten/stocky-up the central upper fangs (`length ≈ 0.155–0.165m`, `half_width ≈ 0.088–0.094m`) so their silhouette matches `swallow_climax_mockup.png`'s chunky triangular teeth; in `src/scene/SecretsTrapController.ts`, lower `Mat_Guardian_Teeth` `peakEmissive` from `0.62` to `0.32` (`#B8ACBE`) and increase `throatLight` (`intensity = 2.4`, `distance = 1.9`, positioned at `(0.0, -0.20, 0.02)`) so the front tooth facets pop with 3D depth.

### NORMAL
- [V3] `[ASSET_REVISION: secrets_guardian]` `feat_eyes_warning.png` vs. `hero_mockup.png` (Eye Core-to-Rim Ratio): `feat_eyes_warning.png` and `"Are you trying to steal?!"` are very close to `hero_mockup.png`, except the `#FFAA2B` golden-amber core is slightly too small and the `#E62026` outer red band (`edge_dist == 1` on outer/bottom sides) is slightly too wide/heavy compared to `hero_mockup.png`'s hot glowing amber-orange interior with a thinner 1-texel red rim. — Fix: In `assets_src/secrets_guardian/build.py` (`generate_eye_texture`), expand the `#FFAA2B` golden-amber core slightly (`pupil_rad <= 4.1`), widen `#FF7E1A` (`pupil_rad <= 5.4`), and restrict `#E62026` / `#B81835` strictly to `edge_dist == 0` (outer 1 texel + outer-bottom corner step) so the glowing golden-orange core matches `hero_mockup.png` cleanly.

### NIT PICK
- None

## Verification Notes
- **Aesthetic Fidelity Scorecard (Brutal Art Director Mode):**
  - Lighting, Shadows, IBL & Atmosphere: **DRIFT** (`ThroatAbyss` inner funnel backface-culled/invisible leaving black middle gap; `0.62` tooth emissive flattens 3D facet depth)
  - Color Harmony, Tone Mapping & Value Contrast: **CLOSE** (eye hues + pure `#05020A` pupils + crimson warning text now look great; golden-amber core slightly small vs. red rim, central teeth slightly dim vs. `#B8ACBE`)
  - Camera Composition, Framing & Proportions: **MATCH** (desktop & mobile framing of `feat_eyes_warning.png`, `feat_swallow_climax.png`, `feat_mobile_eyes_warning.png`, `feat_mobile_swallow_climax.png`, and `496px` warning text match both concepts cleanly!)
  - Material Richness & Tactility: **CLOSE** (smooth 3D tooth texture resolved zebra striping; central teeth need brighter `#B8ACBE` front-facet contrast vs. dark outer corners)
  - Assembled Silhouette, UI Typography & Craft: **DRIFT** (upper/lower crimson mouth slabs look disconnected due to missing `ThroatAbyss` side/back funnel walls; `baseline/view_terminal.png` vs. `view_terminal.png` remains **0% regression**)
- **Inspected Files (`iter_3/`):**
  - Comparisons: `comparison_vs_concept.png`, `comparison_vs_swallow_concept.png`, `comparison_before_after.png` (0% regression vs. `baseline/view_terminal.png`)
  - Desktop & Mobile Screenshots: `feat_eyes_warning.png`, `feat_eyes_blink.png` (clean 100% blink closure), `feat_text_gone.png`, `feat_swallow_climax.png`, `feat_mobile_eyes_warning.png`, `feat_mobile_swallow_climax.png`, `view_terminal.png`
  - Video & Manifests: `secrets_trap_sequence.mp4` (264 frames / 11.0s smooth motion, `is_frozen: false`, `is_blank: false`), `capture_manifest.json` (zero console/page/network errors), `video_manifest.json`.
