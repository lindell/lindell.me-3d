# Asset Review — johan_avatar (Wave 1, Wave Iter 2 / Global Iter 2)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 1
  - NORMAL: 0
  - NIT PICK: 1

## Findings

### CRITICAL
- None

### IMPORTANT
- **[IMP-02] `TorsoSweater` / `ArmRightUpper` / `ArmLeftUpper` (`front.png`, `back.png`, `pose_waving_front.png`, `pose_waving_34.png`):** The shoulder transition still shows two linked issues from Iter 1:
  1. In `pose_waving_front.png` and `pose_waving_34.png`, raising `ArmRightPivot` (`rot_y = +2.15 rad`) exposes a visible pinched notch/indentation at the upper-shoulder/armpit junction between `TorsoSweater` and `ArmRightUpper`, because `ArmUpper`'s shoulder sphere is offset downward (`center=(0.0, 0.0, -0.008)`) and `sleeve_rings[0]` starts below the pivot (`z = -0.005`) while `TorsoSweater` tapers narrower (`rx = 0.162` at `z = 0.394`) than the pivot (`x = ±0.20`).
  2. In `front.png` and `back.png`, the outer upper-arm shoulder spheres protrude upward/outward above the sloped torso line as boxy, detached shoulder-pad humps with a sharp horizontal crease, and `TorsoSweater`'s collar-base ring (`v = 0.850` / `0.835`) places a dark stripe across the top shoulder/collarbone instead of clean cream knit smoothly sloping into the sleeves as in `johan_avatar.png`.
  — **Fix:** Widen `TorsoSweater` slightly at the shoulder socket (`z ≈ 0.355`, `rx ≈ 0.194`) before sloping cleanly up to the collar (`z = 0.424`, `rx = 0.088`); center the `ArmUpper` shoulder socket ball on the pivot (or slightly inward at `(-side * 0.014, 0.0, 0.0)` with `radii ≈ (0.052, 0.044, 0.042)`) so it sits cleanly inside the sloped torso shoulder outline at rest and stays continuously embedded when rotated `+2.15 rad`; and start `sleeve_rings[0]` at `z = +0.010` (overlapping the pivot sphere) so the raised sleeve forms a smooth, gap-free, notch-free silhouette matching `johan_avatar.png` and `hero_mockup.png`.

### NORMAL
- None

### NIT PICK
- **[NIT-01] `LegsLower` (`front.png`, `three_quarter.png`, `left.png`, `right.png`):** The `#CFC8BC` sneaker lace bars (`ly_off = -0.054, -0.036, -0.018`, `lz = 0.072, 0.081, 0.090`) remain buried inside the off-white sneaker upper (`upper_rings` front slope sits at `y ≈ -0.097..-0.060` across `z = 0.058..0.092`), making them invisible in renders. *(Optional piggyback tweak alongside `[IMP-02]`: shift `ly_off` forward to `~ -0.076, -0.062, -0.048` / raise `lz` so the lace bars sit proud on the instep surface.)*

## Verification Notes
- Inspected `iter_2/export_manifest.json`: all 16 required nodes present, `forward_axis_three: "+Z"`, `bounds_yup: {min: [-0.25464, 0.0, -0.14], max: [0.25464, 1.44598, 0.155]}`, `total_triangles: 2312` (`<= 2600`), `glb_bytes: 171516` (`<= 180000`), `is_fully_flat_shaded: true`, `degenerate_triangles: 0`, `sliver_triangles: 0`, `non_manifold_edges: 0`, `warnings: []`.
- Verified `GlassesLenses` single-layer front-facing (`-Y`) polygon fix: `doubleSided: false`, `alphaMode: "BLEND"`, `alpha: 0.08`, `roughnessFactor: 0.12` — `#243A54` eyes now read dark and crisp in `front.png` and `three_quarter.png`.
- Verified Iter 1 items `IMP-01` (rear beard removed, clean nape), `IMP-03` (crisp eyes, friendly brows, snug glasses), `NORM-01` (curved smile & contoured mustache), `NORM-02` (organic hair sweep & blended temples), `NORM-03` (clean pelvis/thighs), and `NORM-04` (natural resting mitten thumb splay + inner/CRT-side waving thumb) are all cleanly resolved.
- Inspected `iter_2/contact_sheet.png`, `iter_2/front.png`, `iter_2/three_quarter.png`, `iter_2/hero_angle.png`, `iter_2/back.png`, `iter_2/left.png`, `iter_2/right.png`, `iter_2/top.png`, `iter_2/pose_waving_front.png`, `iter_2/pose_waving_34.png`, `iter_2/tex_johan_sweater.png`, and `assets_src/johan_avatar/build.py`.
