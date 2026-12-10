# Visual Review — step_02 (Wave 1, Wave Iter 2 / Global Iter 2)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 2
  - NORMAL: 2
  - NIT PICK: 0

*(Active Mode: **BRUTAL ART DIRECTOR MODE** — `VISUAL_FIDELITY_GATE: true`. Major improvements confirmed in `iter_2`: glasses rim thickness/endpiece lugs/eye color, plump sleeves & seamless elbow/shoulder bends, upper-sleeve UV cleanup, rear hair dome continuity without pinprick artifacts, smile/nose readability, zero CRT edge sky gap, and balanced mobile horizontal centering. Remaining proportion, hand silhouette, sweater pattern, and pose alignment gaps prevent `5/5 MATCH` vs. `hero_mockup.png` and `johan_avatar.png`.)*

## Findings

### CRITICAL
- None

### IMPORTANT
- **[VID-10] `[ASSET_REVISION: johan_avatar]` + `CharacterPeekController.ts` — `comparison_vs_concept.png`, `feat_terminal_peek_wave.png` & `feat_orbit_rear_peek.png`: Head-to-Body Proportions & Vertical Alignment vs. CRT Bezel (`DRIFT` vs. `hero_mockup.png` & `johan_avatar.png`)** — Even with the `iter_2` head enlargement, `johan_avatar.glb` still has overly long legs (`TORSO_PIVOT_BL = 0.56m`) and tall leg-to-head vertical placement (`HeadPivot` at `1.00m` world Y), placing Johan's glasses/eyes at `~1.22m` (above/at the `1.18m` CRT top bezel edge) and showing too much lower leg above the `0.42m` pedestal, while his overall head/upper-body silhouette still reads ~15–20% smaller than `hero_mockup.png`. In `hero_mockup.png` and `johan_avatar.png`, Johan has squat, chunky ~1:3.5 vinyl-toy proportions: his sweater bottom hem meets the lavender pedestal top (`~0.42m`), his chin/beard sits beside the upper third of the CRT screen, his glasses/eyes sit *just below* the CRT top bezel edge (`~1.05–1.10m`), and his large tousled hair spikes crest cleanly above the CRT top bezel (`~1.30–1.34m`). — **Fix:**
  1. **Blender (`assets_src/johan_avatar/build.py`):** Re-proportion `johan_avatar` to true ~1:3.5 chunky proportions (total height `~1.34–1.38m`, sneakers still flush at `Z = 0.000`): shorten `LegsLower` so `TORSO_PIVOT_BL` sits at `0.42–0.44m`, make `TorsoSweater` compact & chunky (`HEAD_PIVOT_LOCAL_BL` around `0.36–0.38m` -> neck base at `~0.80m`), and scale up the chunky head/hair/glasses slightly further (`~0.48–0.52m` total head+hair height, `rx ~0.160–0.170m`) so eye level lands at `~1.04–1.08m` and hair spikes crest at `~1.30–1.34m`.
  2. **Three.js (`src/scene/CharacterPeekController.ts`):** Re-calibrate `DESKTOP_PEEK_POSE` (`posX`, `posZ` ~`-0.68` to `-0.72` clearing `PedestalBase` cleanly in `feat_orbit_rear_peek.png`, `torsoRotZ` ~`+0.18`–`+0.22`) so his cheek/sweater edge tucks right behind the left CRT bezel with zero sky gap, his glasses sit just below the CRT top bezel, and his head width (~38% of CRT bezel width) matches `hero_mockup.png`.
- **[VID-11] `[ASSET_REVISION: johan_avatar]` `feat_terminal_peek_wave.png`, `feat_avatar_closeup.png` & `feat_orbit_rear_peek.png`: Nordic Fair-Isle Motif Reads as Hollow Chain-Link Ovals (`CLOSE`/`DRIFT` vs. `hero_mockup.png` & `johan_avatar.png`)** — In `generate_sweater_texture` (`assets_src/johan_avatar/build.py`), the `diamond_pattern` (`1001` hollow center) renders across the torso front and back as horizontal `o-o-o-o` chain-link ovals rather than the crisp solid-diamond and sawtooth/zig-zag Nordic knit motifs in `hero_mockup.png` and `johan_avatar.png`. — **Fix (`assets_src/johan_avatar/build.py`):** Replace the hollow `o`-ring `diamond_pattern` with a solid/checkered Nordic diamond + zig-zag chevron pixel motif (filled taupe `#725A47` diamond centers accented with warm sand `#C2AF96`, flanked by crisp horizontal zig-zag/dot rows) so the sweater pattern reads unmistakably as classic Scandinavian knitwear from both front and rear at `480x270`.

### NORMAL
- **[VID-12] `[ASSET_REVISION: johan_avatar]` + `CharacterPeekController.ts` — `feat_terminal_peek_wave.png`, `feat_avatar_closeup.png`, `feat_mobile_peek_top.png` & `character_peek_wave.mp4`: Mitten Hand Paddle Silhouette & Palm-Forward Framing** — Although enlarged in `iter_2`, `hand_rings` (`ry: 0.021` thick with narrow `0.028` fingertips) still reads slightly like a thick stubby paw/fist in `feat_terminal_peek_wave.png` and `feat_mobile_peek_top.png` rather than the broader, flatter, friendly open cartoon mitten paddle seen in `hero_mockup.png` and `johan_avatar.png` (middle pose). — **Fix:** In `assets_src/johan_avatar/build.py`, widen the palm slightly and flatten its front-to-back depth (`ry ~0.015–0.016m`) with broader rounded-paddle upper rings (`0.048` -> `0.040`) and a clean flat front face so the open palm reads crisply at `480x270`; in `src/scene/CharacterPeekController.ts`, keep `armRightRotY` / `armRightForearmRotY` neutral/slightly outward (`0.0` to `+0.06`) so the palm faces the viewer cleanly on both desktop and mobile.
- **[VID-13] `feat_mobile_peek_top.png`: Mobile Top-of-CRT Fair-Isle Chest Visibility** — At `MOBILE_PEEK_POSE.posY: 0.365` in `iter_2`, the CRT top bezel cuts across Johan's upper chest/armpits, hiding most of his Nordic fair-isle chest band compared to `iter_1`. — **Fix (`src/scene/CharacterPeekController.ts`):** After updating `johan_avatar` to the ~1:3.5 compact proportions, tune `MOBILE_PEEK_POSE.posY` (~`0.42–0.46`) so his shoulders, crisp Nordic fair-isle chest band, head, glasses, and waving arm are all clearly visible above the CRT top bezel while keeping comfortable sky margin above his hair spikes inside `390x844`.

### NIT PICK
- None

## Verification Notes
- **Aesthetic Fidelity Scorecard:**
  - Lighting, Shadows, IBL & Atmosphere: MATCH *(Global scene lighting/shadows/sky/CRT 100% consistent with `baseline/`; `johan_avatar` crown pinprick artifact resolved and facial shading reads cleanly)*
  - Color Harmony, Tone Mapping & Value Contrast: CLOSE *(Glasses, steel-blue eyes, skin, and cream sweater values improved dramatically; hollow chain-link sweater pattern & slightly too-high head placement relative to bezel keep composition/value harmony from full `MATCH`)*
  - Camera Composition, Framing & Proportions: DRIFT *(Desktop Johan still ~15–20% smaller and perched higher than `hero_mockup.png` due to long-leg ~1:4.3 proportions; mobile `posY` clips the fair-isle chest band behind CRT top bezel)*
  - Material Richness & Tactility: CLOSE *(Glasses frames & matte sweater read well, but `tex_johan_sweater.png` hollow oval rings look unlike Nordic zig-zag/diamond knit in `hero_mockup.png` & `johan_avatar.png`)*
  - Assembled Silhouette, UI Typography & Craft: CLOSE *(Hair crown, beard curve, glasses lugs, elbow/shoulder seams, and rear crown craft are clean; overall ~1:3.5 squat vinyl-toy silhouette and open-paddle mitten silhouette need one final pass to match `johan_avatar.png` & `hero_mockup.png`)*
- **Inspected Files:**
  - `comparison_vs_concept.png` and `comparison_before_after.png` (inspected first)
  - Captures & Manifests (`iter_2`): `capture_manifest.json`, `feat_terminal_idle.png`, `feat_terminal_peek_wave.png`, `feat_avatar_closeup.png`, `feat_orbit_rear_peek.png`, `feat_mobile_peek_top.png`, `video_manifest.json`, and `character_peek_wave.mp4` (`115` frames, `30 fps`, `is_frozen: false`, `is_blank: false`, `warnings: []`, `consoleErrors: []`).
  - Reference implementation inspection (read-only): `src/scene/CharacterPeekController.ts`, `assets_src/johan_avatar/build.py`.
