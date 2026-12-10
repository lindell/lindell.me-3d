# Code Review — step_01 (Wave 1, Wave Iter 1 / Global Iter 1)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 0
  - NORMAL: 1
  - NIT PICK: 1

## Findings

### CRITICAL
- None

### IMPORTANT
- None

### NORMAL
- [N-01] `src/scene/CharacterPeekController.ts:317-342`: `update(dt)` double-counts `clampedDt` into `this.waveTime` on the frame `PEEK_IN` transitions into `WAVING`. Line 322 initializes `this.waveTime = overflow`, then control falls directly into `if (this.phase === 'WAVING')` where line 330 executes `this.waveTime += clampedDt`. In normal rAF playback this introduces a `dt` phase jump at the start of `WAVING`; under deterministic `step(dt)` calls (e.g., `step(1.05)` in `tests/capture_feat_004_character_peek.mjs`), `waveTime` jumps to `1.68s` instead of `0.63s`, and a large `step(>= 2.82)` causes `this.waveTime - overflow` at line 334 to sample the wrong wave phase for `outStartPose` (`PEEK_OUT` start). — Fix: Track `let enteredWavingThisStep = false;` in the `PEEK_IN` transition block and guard line 330 with `if (!enteredWavingThisStep) { this.waveTime += clampedDt; }`.

### NIT PICK
- [NP-01] `src/scene/VaporwaveScene.ts:1543-1546`: `handleShellEvent()` returns early on `event.type === 'character_peek'`, calling `this.stateChangeListener?.()` redundantly (since `triggerCharacterPeek()` already invokes it) and skipping `window.dispatchEvent(new CustomEvent('lindell:shell-event', { detail: event }))` that every other `ShellEvent` branch emits. — Fix: Call `this.triggerCharacterPeek();` without the early `return;` and redundant `stateChangeListener?.()` call so it falls through uniformly.

## Verification Notes
- **Specs & Rubrics Inspected:**
  - `.oneshot/features/004_character_peek/specs/steps/step_01.md`
  - `.oneshot/features/004_character_peek/FEATURE.md`
  - `.oneshot/features/004_character_peek/feature_asset_metadata.json` (`johan_avatar` verified: `forward_axis_three: "+Z"`, 16 pivot/mesh nodes, 2,312 tris, 172,564 bytes)
  - `rubric-code.md` and `iterative-review-addendum.md`
- **Diff & Source Files Inspected:**
  - `.oneshot/features/004_character_peek/reviews/steps/step_01/iter_1/step_diff.patch`
  - `src/scene/CharacterPeekController.ts`, `src/scene/VaporwaveScene.ts`, `src/terminal/PortfolioContent.ts`, `src/terminal/VirtualFs.ts`, `src/terminal/ShellCommands.ts`, `src/debug/oneshotBridge.ts`, `src/ui/HudOverlay.ts`, `tests/capture_feat_004_character_peek.mjs`
  - Confirmed zero collateral edits to existing `.glb` assets, `CAMERA_PRESETS`, `VaporwaveAudio.ts`, `index.html`, `HudOverlay.ts`, `main.css`, or any historical `tests/test_*.mjs` file (`tests/test_feat_004_character_peek.mjs` properly deferred to `step_03`).
  - Confirmed strict zero initial boot load (`johan_avatar.glb` absent from `loadAssets()`), deduplicated lazy-load via `characterAvatarLoadPromise`, GPU disposal parity in `dispose()` / `disposeObjectTree()`, reset parity in `reset()`, mode-interruption `cancel()` across `CV_VIEW`/`PROJECTS_VIEW`/`INTRO`/`SECRETS_TRAP`/`applyCameraPreset()`, and Phase 3.5 bent-elbow wave calibration (`ArmRightPivot: -0.80`, `ArmRightForearmPivot: -1.80`).
- **Logs & Suite Manifest Inspected:**
  - `build.log`: `tsc --noEmit` and `vite build` passed cleanly (38 modules, 834ms).
  - `smoke.log`: `SMOKE_PASS` with `loadedAssets=4` (`johan_avatar` unloaded on boot) and `geometries 34->34, textures 6->6` on reset.
  - `suite_summary.json`: `all_passed: true`, `passed_count: 16`, `failed_count: 0`, `flagged_logs: []` (all 15 historical `tests/test_*.mjs` + `MAIN` smoke passed cleanly with 0 errors/warnings/leaks).
  - `capture_feat_004_character_peek.log`: `CAPTURE_FEAT_004_OK`.