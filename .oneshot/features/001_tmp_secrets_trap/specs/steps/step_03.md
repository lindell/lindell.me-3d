# Canonical Step Spec: `step_03` — Procedural Ominous Audio Score, Edge-Case Hardening & Final E2E Polish

- **Feature ID:** `001_tmp_secrets_trap`
- **Step ID:** `step_03` (**Final Step**)
- **Step Flags:** `VISUAL_FIDELITY_GATE: false`, `MAJOR_VISUAL_STEP: false`, `FINAL_STEP: true` (`max_w1 = 4`, `max_w2 = 3`, **Wave 2 Brutal Art Director Mode**, up to `2` `[ASSET_REVISION]` escalations)
- **Relevant Concepts:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/001_tmp_secrets_trap/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/001_tmp_secrets_trap/swallow_climax_mockup.png`
- **Baseline Reference:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/001_tmp_secrets_trap/baseline/view_terminal.png`

---

## 1. Verbatim `AUDIO_STYLE_BRIEF` & `STYLE_BRIEF`
- **AUDIO_STYLE_BRIEF:** Extends `DESIGN.md` Section 8 (`100%` procedural Web Audio API, zero external audio files) with a dark, ominous lo-fi synth-horror sequence triggered exclusively by `/tmp/secrets.txt`. Unlocks `AudioContext` on the terminal `Enter` user gesture even when the `[AUDIO]` HUD toggle is OFF, ducks the ambient vaporwave pad cleanly if `[AUDIO]` is ON, and cleanly tears down all trap audio nodes on sequence completion, `Esc` abort, or `reset()` without altering the user's `[AUDIO]` pill state.
- **STYLE_BRIEF:** Preserves all verified Step 02 visual fidelity (`5/5 MATCH` vs. `hero_mockup.png` and `swallow_climax_mockup.png`, zero regression vs. `baseline/view_terminal.png`).

---

## 2. Scope & Deliverables
1. **Procedural Ominous Audio Score (`src/audio/VaporwaveAudio.ts`):**
   - Extend `AudioCueId` union with `'ominous_drone' | 'ominous_blink_tick' | 'ominous_jaw_swell' | 'ominous_chomp'`.
   - Implement clean, leak-free dedicated trap audio bus (`trapMasterGain` connected directly to `ctx.destination` — completely independent of `this.masterGain` / `this.enabled`!):
     - **`startOminousSequence()`:**
       - Lazily creates/resumes `AudioContext` (catching any autoplay/restricted errors cleanly so headless Chromium never throws).
       - If `this.enabled && this.padGraph`, smoothly ducks `padGraph.masterGain` down to `~0.0001` over `0.6s` (preserving `this.enabled === true`!).
       - Starts **`ominous_drone`** (`-16 dBFS` peak): deep detuned minor-2nd + tritone dark synth bass drone (`41.2Hz` E1 sawtooth + `43.65Hz` F1 triangle + `58.27Hz` Bb1 sine) routed through a slow-sweeping resonant low-pass filter (`90Hz -> 380Hz` over `7.5s`, `Q = 2.8`) modulated by a subtle ominous heartbeat pulse LFO (`0.65Hz`), fading in smoothly over `0.8s` and scheduling fade-out toward `t = 9.2s` (or immediate clean fade-out on `stopOminousSequence()`).
     - **`triggerOminousBlinkTick()`:**
       - Fires on each of the 3 blinks (`t = 3.30s`, `4.60s`, `5.80s`): quiet eerie hollow low-mid wooden/glitch thud (`110Hz -> 55Hz` filtered triangle, `65 ms`, `-18 dBFS`) routed into `trapMasterGain`.
     - **`triggerOminousMouthSwell()`:**
       - Fires at `t = 6.80s`: rising dissonant dark brass/sawtooth cluster (`82.4Hz` + `87.3Hz` + `116.5Hz`) with low-pass filter cutoff sweeping rapidly `180Hz -> 1400Hz` over `1.4s` + rising filtered pink-noise void rush (`-11 dBFS` peak).
     - **`triggerOminousChomp()`:**
       - Fires at `t = 8.20s`: visceral low-end sub-boom (`95Hz -> 28Hz` exponential sine drop) layered with short low-passed crunch noise burst (`500Hz` cutoff, `420 ms`, `-8 dBFS` peak) decaying into tense blackout silence (also smoothly cutting/fading the drone into silence for the `BLACKOUT` beat!).
     - **`stopOminousSequence()`:**
       - Stops and disconnects all active trap oscillators, LFOs, noise sources, filters, and `trapMasterGain` cleanly (cancelling any scheduled ramps/timers).
       - If `this.enabled && this.padGraph`, restores `padGraph.masterGain` smoothly back to `-24 dBFS`; if `!this.enabled`, leaves `this.enabled === false` and suspends `ctx` cleanly without altering the `[AUDIO]` pill!
     - Ensure `setEnabled(false)` and `dispose()` also stop/clean up any active ominous audio graph safely.

2. **Wire Audio Hooks & Hardened Edge Cases (`src/scene/SecretsTrapController.ts`, `src/scene/VaporwaveScene.ts`):**
   - Connect `SecretsTrapController` cue callbacks (`onBlink`, `onMouthSwell`, `onChomp`) so each cue fires **exactly once** per trap run (guarded by per-run boolean/index flags so scrubbing/stepping never double-fires!).
   - Verify & harden ALL edge cases from `FEATURE.md` Sections 3 & 7:
     - Triggering `cat /tmp/secrets.txt` or `open /tmp/secrets.txt` while already in `SECRETS_TRAP` is a safe no-op.
     - Triggering from `ORBIT` or `CV_VIEW` (e.g., via `runCommand('cat /tmp/secrets.txt')`) immediately hides `FloatingCvView`, disables `OrbitControls`, closes `helpOpen`, and begins `DARKENING` cleanly.
     - Pressing `Escape` during ANY sub-phase (`DARKENING`, `EYES_WARNING`, `MOUTH_SWALLOW`, `BLACKOUT`) immediately aborts the trap, calls `audio.stopOminousSequence()`, resets darkness/blackout to `0`, hides guardian & warning text, removes `body.is-secrets-trap`, logs `[CONNECTION ABORTED]`, and returns cleanly to `TERMINAL` with `#terminal-input` focused.
     - Clicking `[AUDIO]` or toggling audio before the trap: verify `audioEnabled: true` stays `true` after auto-reboot and `audioEnabled: false` stays `false` after auto-reboot!
     - Window resize mid-trap (desktop `1280x720` <-> mobile `390x844`) smoothly updates guardian framing distance, void camera aspect/FOV, pixel pass target size, and warning text layout with zero horizontal overflow.
     - `prefers-reduced-motion: reduce` completes cleanly without camera shake or FOV punch and snaps directly back to `TERMINAL` at `t >= 9.4s`.

3. **Comprehensive Final Regression & Feature Test Suite (`tests/test_feat_001_tmp_secrets_trap.mjs`):**
   - Verify all 8 acceptance items from `FEATURE.md` Section 7:
     1. `/tmp/secrets.txt` discoverable via `ls /tmp` and `cd /tmp && ls`, NOT in `#help-drawer` (12 chips).
     2. `cat --raw /tmp/secrets.txt` and `cat /tmp/secrets.txt | grep -i steal` output classified decoy text without triggering trap.
     3. Both `cat /tmp/secrets.txt` and `open /tmp/secrets.txt` (plus relative `cd /tmp` then `cat secrets.txt` via real typing!) trigger `SECRETS_TRAP`, emit `{ type: 'secrets_trap' }`, apply `body.is-secrets-trap` / fade `#hud-bar`, lock terminal typing, and ignore re-triggering while active.
     4. Full deterministic timeline verification (`t = 1.2s` darkening >40% luminance drop, `t = 3.38s` mid-blink luminance drop vs `t = 3.6s` bright amber-red eyes + `"Are you trying to steal?!"`, `t = 6.55s` warning text hidden while eyes stay bright, `t = 7.45s` `MOUTH_SWALLOW` with shadowed teeth & crimson throat below eyes, `t = 8.6s` `BLACKOUT` pitch-black `#05020A`, `t = 9.5s -> 10.9s` auto-reboot -> `TERMINAL` with HUD restored, `[AUDIO]` state preserved for both `false` AND `true` runs, `CONNECTION RESET BY GUARDIAN` in terminal, `#terminal-input` focused).
     5. Triggering from `CV_VIEW` and `ORBIT` cleanly dismisses overlays/controls and runs trap; `Escape` mid-trap cleanly aborts back to `TERMINAL` with `[CONNECTION ABORTED]` and zero stuck darkness.
     6. `prefers-reduced-motion: reduce` completes trap without shake/FOV punch and snaps cleanly to `TERMINAL`.
     7. Mobile `390x844` layout + mid-trap desktop<->mobile resize has zero horizontal overflow and warning text fits inside viewport.
     8. 3× full trap + `reset()` GPU memory leak check (`geometries` & `textures` identical) and zero console/page/network errors.

---

## 3. Backwards-Compatibility Guardrails
- All 6 historical `tests/test_*.mjs` + new `tests/test_feat_001_tmp_secrets_trap.mjs` MUST pass with `flagged_logs == []`.
- Visual appearance of both trap sequence AND resting base vaporwave site must preserve Step 02's `5/5 MATCH` and zero regression vs. `baseline/view_terminal.png`.
