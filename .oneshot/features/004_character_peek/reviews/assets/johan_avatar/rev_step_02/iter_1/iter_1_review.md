# Asset Review — johan_avatar (Wave 1, Wave Iter 1 / Global Iter 1)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 0
  - NORMAL: 1
  - NIT PICK: 0

## Findings

### CRITICAL
- None

### IMPORTANT
- None

### NORMAL
- **[REV-01] `three_quarter.png` & `contact_sheet.png` (`TOP`) (`assets_src/johan_avatar/build.py` lines 471-479, 992-1007): Un-tapered Front-to-Back Hair Tuft Ridges (`VID-03` Silhouette Craft)** — In `_add_prism_box`, `taper_top` is accepted as a 2-tuple `(taper_x, taper_y)` and passed as `taper_top=(0.14, 0.22)` for the 5 crown `tufts`, but lines 474-478 only apply `taper_top[0]` to `hx` and ignore `taper_top[1]` on `ty`. As a result, each hair tuft retains its full `0.112–0.148m` front-to-back Y length at the top edge, producing 4–5 parallel flat-edged vertical fins/plates with visible slots between them in `three_quarter.png` and the `TOP` panel of `contact_sheet.png` instead of chunky, sculpted, swept hair spikes matching `johan_avatar.png` and `hero_mockup.png`. — **Fix (`assets_src/johan_avatar/build.py`):** Apply `taper_top[1]` to `ty` on the top (`+hz`) vertices inside `_add_prism_box` (`ty * taper_top[1]`), and tune the crown `tufts` `taper_top` around `(0.20, 0.34)`–`(0.26, 0.42)` (overlapping their bases cleanly inside the cranial dome) so the top hair tufts taper into cohesive chunky faceted spikes in 3/4, top, and orbit views without affecting standing height (`~1.45m`), triangle budget (`<= 2,600`), or `bounds_yup.min[1]`.

### NIT PICK
- None

## Verification Notes
- **Preservation Invariants & Manifest Audit (`export_manifest.json` vs. `feature_asset_metadata.json`):**
  - **All 16 exact node names preserved & verified (`pivot_nodes_verified: true`):** `AvatarRoot`, `LegsLower`, `TorsoPivot`, `TorsoSweater`, `HeadPivot`, `HeadMesh`, `GlassesFrame`, `GlassesLenses`, `ArmRightPivot`, `ArmRightUpper`, `ArmRightForearmPivot`, `ArmRightForearm`, `ArmLeftPivot`, `ArmLeftUpper`, `ArmLeftForearmPivot`, `ArmLeftForearm`.
  - **`forward_axis_three`:** `"+Z"` (`Blender -Y -> Three.js +Z front`).
  - **Bounds:** `bounds_yup.min = [-0.25092, 0.0, -0.158]`, `bounds_yup.max = [0.25092, 1.44799, 0.174]` (grounded flush at `Y = 0.0`, standing height `1.448m` within `1.45 ± 0.03m`).
  - **Budgets & Mesh Quality:** `total_triangles: 2328` (`<= 2600`), `glb_bytes: 172244` (`<= 180000`), `warnings: []`, `camera_count: 0`, `light_count: 0`, `leaked_studio_nodes: []`, `degenerate_triangles: 0`, `sliver_triangles: 0`, `non_manifold_edges: 0`, `smooth_shaded_triangles: 0`, `is_fully_flat_shaded: true`.
  - **Materials:** All 16 named materials preserved with `doubleSided: false` and embedded `tex_johan_sweater`.
- **Resolution of Triggering Findings (`VID-03` through `VID-08`):**
  - `VID-03` (proportions/beard): Head/body proportion (~1:3.6–1:3.8), rounded-tapered ginger beard (`#B56A38`), and hair width/height are substantially improved; only the un-tapered Y-ridge hair tuft issue noted in `[REV-01]` remains.
  - `VID-04` (arms/mittens): `ArmRightUpper`/`ArmRightForearm` thickness (`0.048–0.051m`), shoulder/elbow overlap spheres (`0.049m`), and enlarged open-paddle mitten hand + inner thumb read cleanly and seamlessly in `pose_waving_front.png` and `pose_waving_34.png`.
  - `VID-05` (glasses/eyes): Chunky `0.0145m` honey-amber rims (`#DC9D46`), thicker keyhole bridge, flush endpiece lugs, and clear steel-blue oval eyes (`#1F4B7A`) behind `alpha: 0.12` lenses look crisp in `front.png` and `three_quarter.png`.
  - `VID-06` (sweater): `tex_johan_sweater.png` uses brighter cream (`#F2ECE0`) and bolder 10-repeat fair-isle diamonds (~4–5 across chest front), with clean upper-sleeve striping and no squashed diamond noise.
  - `VID-07` (rear crown): `back.png` shows a cohesive golden-brown rear dome (`#C48E3D`) with `hair_base` (`#8E5F24`) cleanly limited to the nape/temples and zero dark facet pinpricks.
  - `VID-08` (nose/smile): Nose underside dark shadow bar is eliminated (`Mat_Avatar_Skin`) and the arched mustache frames a taller, crisp white teeth crescent (`#F7F3EC`) and coral mouth cavity (`#A8444A`).
- **Files Inspected:**
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/specs/assets/johan_avatar.md`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/feature_asset_metadata.json`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_02/iter_1/iter_1_visual_review.md`
  - `/home/lindell/DevZone/lindell_me_3d/assets_src/johan_avatar/build.py`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/004_character_peek/johan_avatar.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/004_character_peek/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/assets/johan_avatar/rev_step_02/iter_1/export_manifest.json`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/assets/johan_avatar/rev_step_02/iter_1/contact_sheet.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/assets/johan_avatar/rev_step_02/iter_1/front.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/assets/johan_avatar/rev_step_02/iter_1/three_quarter.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/assets/johan_avatar/rev_step_02/iter_1/hero_angle.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/assets/johan_avatar/rev_step_02/iter_1/back.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/assets/johan_avatar/rev_step_02/iter_1/pose_waving_front.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/assets/johan_avatar/rev_step_02/iter_1/pose_waving_34.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/assets/johan_avatar/rev_step_02/iter_1/tex_johan_sweater.png`
