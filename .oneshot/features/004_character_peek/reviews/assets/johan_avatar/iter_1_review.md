# Asset Review — johan_avatar (Wave 1, Wave Iter 1 / Global Iter 1)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 3
  - NORMAL: 4
  - NIT PICK: 1

## Findings

### CRITICAL
- None

### IMPORTANT
- **[IMP-01] `HeadMesh` (`back.png`, `left.png`, `right.png`, `three_quarter.png`, `pose_waving_34.png`):** Protruding rectangular beard block wraps around the back of the head/neck (`center=(0.0, 0.042, 0.068)`, `size=(0.205, 0.138, 0.072)` in `assets_src/johan_avatar/build.py`), jutting sharply behind the jawline and ears. In `concepts/features/004_character_peek/johan_avatar.png` (rear 3/4 view), the beard stays along the front/side jaw and under-chin while the back of the neck is clean shaded peach skin beneath the chestnut hair nape. — Fix: Remove/move the rear beard box forward (`y <= -0.01`) so the beard wraps only around the chin, front jaw, and cheeks, leaving the back of the neck clean `Mat_Avatar_SkinShaded` and extending `rear_hair_rings` slightly lower to match `johan_avatar.png`.
- **[IMP-02] `TorsoSweater` / `ArmRightUpper` / `ArmLeftUpper` (`pose_waving_front.png`, `pose_waving_34.png`, `front.png`, `back.png`):** Raising `ArmRightPivot` in the waving pose exposes a pinched shoulder notch/gap between `ArmRightUpper` and `TorsoSweater`, while in the neutral pose (`front.png`, `back.png`) the flattened shoulder caps protrude as boxy horizontal shoulder pads separated by a sharp crease. In `johan_avatar.png` and `hero_mockup.png`, the sweater shoulders slope smoothly from the collar into the sleeves with zero gap or pinch when raised. — Fix: Taper the upper torso shoulders more smoothly inward, embed a fuller spherical shoulder socket cap (`radius ~0.048–0.052m`, centered near `(0, 0, 0)` of `Arm*Pivot`) cleanly inside the torso shoulder volume, and align the upper-sleeve fair-isle band UVs with the torso chest band so raising `ArmRightPivot` `-2.15 rad` keeps a continuous silhouette with zero gap.
- **[IMP-03] `HeadMesh` / `GlassesFrame` / `GlassesLenses` (`front.png`, `three_quarter.png`, `hero_angle.png`):** Three combined facial-readability issues vs. `johan_avatar.png` & `hero_mockup.png`:
  1. `GlassesLenses` uses a two-walled closed slab (`lens_back` + `lens_front`) with `#FFF7E8` and `roughness: 0.20`, washing the `#243A54` steel-blue eyes out into pale grey ovals instead of crisp dark steel-blue eyes.
  2. The eyebrows (`rot_euler=(0.0, side * -10°, 0.0)`) tilt downward toward the nose bridge (`\ /`), creating a furrowed/angry expression instead of the warm, friendly arched brows in `johan_avatar.png`.
  3. The glasses rims (`y_front = -0.159`) sit noticeably far forward in front of the nose bridge and cheeks, leaving a visible floating gap in `three_quarter.png`.
  — Fix: Reduce lens haze (`alpha: 0.08–0.10`, `roughness: 0.12`, `specular: 0.02` or thin single-layer/recessed lens) so `#243A54` eyes stay dark and crisp; invert/adjust eyebrow tilt to a gentle friendly arch; move `GlassesFrame` and `GlassesLenses` closer to the nose bridge (`y_back ≈ -0.136`, `y_front ≈ -0.148`).

### NORMAL
- **[NORM-01] `HeadMesh` (`front.png`, `three_quarter.png`):** The mustache is a straight horizontal brick (`0.114 x 0.024 x 0.022`) and the teeth form a flat horizontal bar, making the grin stiffer than the warm upward-curving smile and downturned mustache corners in `johan_avatar.png`. — Fix: Taper/angle the mustache outer corners slightly downward around the smile and curve/bevel the smile corners upward.
- **[NORM-02] `HeadMesh` (`front.png`, `three_quarter.png`, `left.png`, `right.png`, `top.png`):** The five crown hair tufts read as parallel rectangular wedges from above (`top.png`) and the side temple blocks form sharp horizontal steps above the ears (`left.png`, `right.png`). — Fix: Vary tuft widths/angles into a more organic asymmetric left-to-right tousled sweep matching `johan_avatar.png` and taper/blend the side temples smoothly into the rear hair helmet.
- **[NORM-03] `LegsLower` (`front.png`, `back.png`, `three_quarter.png`):** The `pelvis_rings` block creates a pointed V-wedge hanging between the upper thighs and a visible outer-thigh step seam where the leg cylinders exit the pelvis (`z ≈ 0.38–0.42`). — Fix: Blend the hip/pelvis block smoothly into the top of both pant legs around `z ≈ 0.36–0.42` without a narrow hanging cone below the inseam or protruding outer-thigh shelf.
- **[NORM-04] `ArmRightForearm` / `ArmLeftForearm` (`front.png`, `pose_waving_front.png`):** In neutral standing pose (`front.png`), the mitten thumbs splay outward at `34°` like little wings. — Fix: Reduce outward splay slightly (`~22°`) and tuck the thumb base slightly inward/forward (`x ≈ side * 0.034`, `y ≈ -0.015`) so resting hands hang naturally while preserving the inner/CRT-side thumb orientation when `ArmRightPivot` is raised.

### NIT PICK
- **[NIT-01] `LegsLower` (`front.png`, `three_quarter.png`):** The `#CFC8BC` sneaker lace bars are mostly buried inside the shoe upper geometry. — Fix: Offset the three lace-bar prisms slightly outward/upward (`+0.005m`) so they read cleanly on top of the sneakers as in `johan_avatar.png`.

## Verification Notes
- Inspected spec `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/specs/assets/johan_avatar.md`, rubric & addendum, `.oneshot/asset_metadata.json`, `assets_src/johan_avatar/build.py`, and concepts `johan_avatar.png`, `hero_mockup.png`, `hero_subject.png`.
- Inspected `iter_1/export_manifest.json`: all 16 required nodes present, `forward_axis_three: "+Z"`, `bounds_yup: {min: [-0.26654, 0.0, -0.142], max: [0.26654, 1.44046, 0.163]}`, `total_triangles: 2212` (`<= 2600`), `glb_bytes: 164612` (`<= 180000`), `is_fully_flat_shaded: true`, `degenerate_triangles: 0`, `sliver_triangles: 0`, `non_manifold_edges: 0`, `warnings: []`, all sRGB material hexes match spec.
- Inspected `iter_1/tex_johan_sweater.png`, `iter_1/contact_sheet.png`, `iter_1/front.png`, `iter_1/three_quarter.png`, `iter_1/hero_angle.png`, `iter_1/back.png`, `iter_1/left.png`, `iter_1/right.png`, `iter_1/pose_waving_front.png`, and `iter_1/pose_waving_34.png`.
- Verified right-mitten thumb orientation in `pose_waving_front.png` sits correctly on the inner/CRT side when raised.
