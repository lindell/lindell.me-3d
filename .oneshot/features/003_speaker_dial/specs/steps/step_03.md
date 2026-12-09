# Canonical Step Spec: `step_03` — Dedicated Feature E2E Test Suite, Edge-Case Hardening & Final Showcase Capture

- **Feature ID:** `003_speaker_dial`
- **Step ID:** `step_03`
- **Title:** Feature E2E Test Suite, Edge-Case Hardening & Final Showcase Capture Update
- **VISUAL_FIDELITY_GATE:** `false`
- **MAJOR_VISUAL_STEP:** `false`
- **FINAL_STEP:** `true` (Wave 2 Visual Reviewer runs in Brutal Art Director Mode)
- **Tier:** Final Step (`max_w1: 4`, `max_w2: 3`)
- **Review Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/003_speaker_dial/reviews/steps/step_03/`

## Scoped Concept & Baseline Targets
- **Feature Concept Art:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/003_speaker_dial/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/003_speaker_dial/retro_speaker.png`
- **Baseline Reference:**
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/003_speaker_dial/baseline/view_terminal.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/003_speaker_dial/baseline/view_mobile.png`
- **Capture Script:** `/home/lindell/DevZone/lindell_me_3d/tests/capture_feat_003_speaker_dial.mjs` (plus `speaker_dial_toggle.mp4`)
- **Visual Comparisons:**
  - `comparison_vs_concept.png`: `concepts/features/003_speaker_dial/hero_mockup.png` vs `feat_terminal_off.png`
  - `comparison_before_after.png`: `.oneshot/features/003_speaker_dial/baseline/view_terminal.png` vs `feat_terminal_off.png`

## Verbatim Effective `STYLE_BRIEF`
- Maintain the `5/5 MATCH` visual fidelity verified in `step_02` across desktop (`1280x720`), closeups, rear orbit, mobile (`390x844`), and `speaker_dial_toggle.mp4` with zero top-bar HUD pills and zero regressions vs. `baseline/`.

## Deliverables (In Scope)
1. **Create Comprehensive Headless E2E Test (`tests/test_feat_003_speaker_dial.mjs`):**
   Must test EVERY acceptance criterion from `FEATURE.md` Section 7 cleanly and deterministically:
   1. **Top-Bar Removal & Clean Sky:** Assert `document.getElementById('hud-bar') === null`, `document.getElementById('help-drawer') === null`, and zero `[data-action="orbit"]`, `[data-action="help"]`, `[data-action="audio"]` buttons exist in DOM.
   2. **Initial Speaker State & Loaded Asset:** Assert `getMetrics().loadedAssets` includes `'retro_speaker'` and `activeAnimations` includes `'speaker_dial_turn'`; assert `audioEnabled === false`, `speakerLedState === 'red'`, `Math.abs(speakerDialAngleDeg - 145) < 1`, `speakerDialTransitioning === false`, and `helpOpen === false`.
   3. **3D Speaker Hover & Click Toggle (Desktop `TERMINAL`):** Project 3D speaker center into screen coordinates, dispatch mouse move (assert `canvas.style.cursor === 'pointer'`), click to turn ON, step deterministically across `t = 0.0, 0.16s, 0.36s` asserting:
      - `audioEnabled === true`, `speakerLedState === 'green'`, `speakerDialTransitioning === true` mid-turn, **overshoot past `-45°` (angle `< -50°`)** around `t = 0.16s`, and settled cleanly at **`-45° ± 0.5°`** by `t = 0.36s` (`speakerDialTransitioning === false`).
      - Click again to turn OFF: assert `audioEnabled === false`, `speakerLedState === 'red'`, **overshoot past `+145°` (angle `> +150°`)** around `t = 0.16s`, settled at **`+145° ± 0.5°`** by `t = 0.36s`.
      - Also verify rapid mid-turn re-click (click ON, step `0.10s`, click OFF immediately) smoothly reverses from live angle without snapping or NaN and settles cleanly at `+145° ± 0.5°`.
      - Verify desktop click keeps `#terminal-input` focused.
   4. **3D Speaker Click in `ORBIT` Mode:** Enter `ORBIT` via `runCommand('look')` + step `0.95s`, project speaker in orbit camera, click speaker -> assert `audioEnabled` toggles cleanly while `mode` remains `'ORBIT'` (does NOT return to `TERMINAL`).
   5. **Terminal `audio` / `music` Command Parity:** Run `audio`, `audio on`, `audio`, `audio off`, `music toggle`, `audio invalid` and assert terminal output + synchronized `audioEnabled`, `speakerLedState`, and settled `speakerDialAngleDeg` (`-45°` / `+145°`). Also verify `help` output mentions `audio` and `look`, and `man audio` / `man music` work.
   6. **Accessible Keyboard Toggle & `SECRETS_TRAP` Guard:** Verify `#speaker-a11y-toggle` exists with `.sr-only`, synced `aria-pressed`, activates cleanly via click/Enter/Space; enable audio (`audioEnabled === true`, green LED, `-45°`), trigger `cat /tmp/secrets.txt` -> verify clicks on 3D speaker and `#speaker-a11y-toggle` are ignored during `SECRETS_TRAP`, and after trap auto-reboot (`step` past `9.5s` + intro `1.4s`), `audioEnabled === true`, `speakerLedState === 'green'`, and `speakerDialAngleDeg ≈ -45°` persist cleanly!
   7. **Mobile `390x844` Visibility & Touch Tap:** Resize to `390x844`, project `retro_speaker` 3D bounding box corners into CSS viewport space -> assert 100% of corners fall inside `[0..390] × [0..844]` with bounding box width `>= 44px` and height `>= 60px`; blur `#terminal-input`, dispatch real CDP touch tap (`touchStart` + `touchEnd`) on speaker -> assert `audioEnabled` toggles cleanly WITHOUT focusing `#terminal-input` (no onscreen keyboard pop-up).
   8. **Reduced Motion & 3× GPU Reset Parity:** Emulate `prefers-reduced-motion: reduce`, toggle audio -> assert instant snap (`speakerDialTransitioning === false`, angle immediately at target); restore motion, run `window.__ONESHOT__.reset()` 3× and assert `audioEnabled === false`, `speakerLedState === 'red'`, `Math.abs(speakerDialAngleDeg - 145) < 1`, and zero geometry/texture/program leaks (`geometries`, `textures`, `programs` stable across all 3 resets).
   9. Zero `consoleErrors`, `pageErrors`, and `networkFailures`.

2. **Update `tests/capture_final_showcase.mjs`:**
   - Remove obsolete `#help-drawer` and `[data-action="orbit"]` pill clicks; use `setView('orbit')` / `runCommand('look')` cleanly and capture 3D speaker OFF and ON states so the site-wide showcase capture script works cleanly with `003_speaker_dial`.

3. **Edge-Case Hardening (Audit & Fix Any Gaps Discovered):**
   - Double-check rapid mid-turn clicks, `ORBIT` hover/cursor restore after leaving speaker, `SECRETS_TRAP` abort (`Esc`) preserving `audioEnabled` + speaker state, `VaporwaveAudio` 65ms mute-suspend timer cancellation on rapid OFF->ON toggle or `dispose()`, and `reset()` resetting mute state cleanly without audio clicks or GPU leaks.

## Out-of-Scope / Deferred
- Do NOT modify `DESIGN.md` or write `.oneshot/features/003_speaker_dial/SUMMARY.md` yet (handled in Phase 5 by the top-level orchestrator).
- Do NOT add any unrequested features (no volume slider, no equalizer, no second speaker).

## Backwards-Compatibility Guardrails
- ALL `tests/test_*.mjs` (including the brand-new `tests/test_feat_003_speaker_dial.mjs` — 11 total test scripts + main smoke = 12 entries) MUST pass 100% in `--smoke-suite` with `flagged_logs == []`.
