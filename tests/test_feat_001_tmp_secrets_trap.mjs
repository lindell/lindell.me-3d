import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function argVal(flag, fallback = '') {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const distDir = argVal('--dist-dir', path.resolve('dist'));
const browserPath = argVal('--browser', '');
const helperPath = argVal('--helper', '');

if (!helperPath) {
  throw new Error('Missing --helper path to cdp_browser.mjs');
}

const { startStaticServer, launchBrowser } = await import(pathToFileURL(helperPath).href);

const server = await startStaticServer(distDir);
const browser = await launchBrowser({
  executablePath: browserPath || undefined,
  width: 1280,
  height: 720,
});

try {
  await browser.goto(server.baseUrl);
  await browser.waitForOneshotReady();

  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__testEvents = [];
    window.addEventListener('lindell:shell-event', (ev) => {
      window.__testEvents.push(ev.detail);
    });
  });

  // 1. Guardrails + /tmp/secrets.txt discovery (clean sky, no #hud-bar/#help-drawer, hidden from `help`)
  const guardrails = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const views = b.getViews();
    const state = b.getState();
    const helpOut = b.runCommand('help');
    const lsTmp = b.runCommand('ls /tmp');
    b.runCommand('cd /tmp');
    const lsCwd = b.runCommand('ls');
    b.runCommand('cd ~');
    return {
      views,
      audioEnabled: state.audioEnabled,
      hasHudBar: document.getElementById('hud-bar') !== null,
      hasHelpDrawer: document.getElementById('help-drawer') !== null,
      helpOut,
      lsTmp,
      lsCwd,
      loadedAssets: b.getMetrics().loadedAssets,
    };
  });
  assert.deepEqual(guardrails.views, ['intro_start', 'terminal', 'cv_view', 'orbit']);
  assert.equal(guardrails.audioEnabled, false);
  assert.equal(guardrails.hasHudBar, false, '#hud-bar must be removed');
  assert.equal(guardrails.hasHelpDrawer, false, '#help-drawer must be removed');
  assert.equal(
    guardrails.helpOut.includes('secrets'),
    false,
    'secrets.txt must NOT appear in help output'
  );
  assert.ok(guardrails.lsTmp.includes('secrets.txt'), `Expected secrets.txt in ls /tmp, got: ${guardrails.lsTmp}`);
  assert.ok(guardrails.lsCwd.includes('secrets.txt'), `Expected secrets.txt in cd /tmp && ls, got: ${guardrails.lsCwd}`);
  assert.ok(
    !guardrails.loadedAssets.includes('secrets_guardian'),
    'secrets_guardian.glb must be lazy-loaded and NOT fetched on initial boot'
  );

  // 2. Safe inspection (--raw and pipe) must NOT trigger trap
  const safeCheck = await browser.evaluate(() => {
    window.__testEvents = [];
    const b = window.__ONESHOT__;
    const rawOut = b.runCommand('cat --raw /tmp/secrets.txt');
    const grepOut = b.runCommand('cat /tmp/secrets.txt | grep -i steal');
    return {
      rawOut,
      grepOut,
      events: window.__testEvents,
      state: b.getState(),
    };
  });
  assert.ok(safeCheck.rawOut.includes('Nice try. Nothing to steal here.'));
  assert.ok(safeCheck.grepOut.includes('Nice try. Nothing to steal here.'));
  assert.equal(safeCheck.events.length, 0, 'Safe --raw / piped inspection must not emit secrets_trap');
  assert.equal(safeCheck.state.mode, 'TERMINAL');
  assert.equal(safeCheck.state.secretsTrapPhase, 'IDLE');

  // Helper to sample region luminance from WebGL canvas
  const sampleRegionStats = (x0Norm, y0Norm, x1Norm, y1Norm, cols = 16, rows = 10) =>
    browser.evaluate(
      (x0N, y0N, x1N, y1N, cCount, rCount) => {
        window.__ONESHOT__.render();
        const canvas = document.querySelector('#app canvas');
        const gl = canvas?.getContext('webgl2');
        if (!canvas || !gl) return null;
        const w = canvas.width;
        const h = canvas.height;
        const px = new Uint8Array(4);
        let sumLum = 0;
        let maxLum = 0;
        let count = 0;
        let maxVoidDiff = 0;
        let amberRedCount = 0;
        let teethOrThroatCount = 0;

        for (let r = 0; r < rCount; r++) {
          const yNorm = y0N + ((r + 0.5) / rCount) * (y1N - y0N);
          const glY = Math.max(0, Math.min(h - 1, Math.floor((1 - yNorm) * h)));
          for (let c = 0; c < cCount; c++) {
            const xNorm = x0N + ((c + 0.5) / cCount) * (x1N - x0N);
            const glX = Math.max(0, Math.min(w - 1, Math.floor(xNorm * w)));
            gl.readPixels(glX, glY, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            const lum = (0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]) / 255;
            sumLum += lum;
            if (lum > maxLum) maxLum = lum;
            const voidDiff = Math.max(Math.abs(px[0] - 5), Math.abs(px[1] - 2), Math.abs(px[2] - 10));
            if (voidDiff > maxVoidDiff) maxVoidDiff = voidDiff;
            if (px[0] >= 160 && px[1] >= 25 && px[2] <= 110) {
              amberRedCount++;
            }
            if (voidDiff > 16 && (px[0] > 28 || px[2] > 28)) {
              teethOrThroatCount++;
            }
            count++;
          }
        }
        return {
          meanLum: sumLum / Math.max(1, count),
          maxLum,
          maxVoidDiff,
          amberRedCount,
          teethOrThroatCount,
        };
      },
      x0Norm,
      y0Norm,
      x1Norm,
      y1Norm,
      cols,
      rows
    );

  const baselineFull = await sampleRegionStats(0.05, 0.05, 0.95, 0.95, 20, 12);
  assert.ok(baselineFull && baselineFull.meanLum > 0.15, `Expected bright baseline scene, got ${JSON.stringify(baselineFull)}`);

  // Typing helper for real key events
  const typeText = async (text) => {
    for (const ch of text) {
      if (ch === '/') {
        await browser.send('Input.dispatchKeyEvent', {
          type: 'keyDown',
          key: '/',
          code: 'Slash',
          windowsVirtualKeyCode: 191,
          nativeVirtualKeyCode: 191,
          text: '/',
        });
        await browser.send('Input.dispatchKeyEvent', {
          type: 'keyUp',
          key: '/',
          code: 'Slash',
          windowsVirtualKeyCode: 191,
          nativeVirtualKeyCode: 191,
        });
      } else if (ch === '.') {
        await browser.send('Input.dispatchKeyEvent', {
          type: 'keyDown',
          key: '.',
          code: 'Period',
          windowsVirtualKeyCode: 190,
          nativeVirtualKeyCode: 190,
          text: '.',
        });
        await browser.send('Input.dispatchKeyEvent', {
          type: 'keyUp',
          key: '.',
          code: 'Period',
          windowsVirtualKeyCode: 190,
          nativeVirtualKeyCode: 190,
        });
      } else {
        await browser.pressKey(ch, { holdMs: 12 });
      }
    }
  };

  // 3. Real keyboard typing `cat /tmp/secrets.txt` + Enter triggers SECRETS_TRAP
  await browser.evaluate(() => {
    window.__testEvents = [];
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setDeterministic(false);
  });
  await browser.click(640, 360);
  await typeText('cat /tmp/secrets.txt');
  await browser.pressKey('Enter', { holdMs: 20 });

  const afterTrigger = await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    const speakerBtn = document.getElementById('speaker-a11y-toggle');
    return {
      state: window.__ONESHOT__.getState(),
      events: window.__testEvents,
      hasBodyClass: document.body.classList.contains('is-secrets-trap'),
      speakerBtnDisabled: speakerBtn?.disabled ?? false,
      speakerBtnPointerEvents: speakerBtn ? getComputedStyle(speakerBtn).pointerEvents : '',
      termText: window.__ONESHOT__.getTerminalText(),
    };
  });
  assert.equal(afterTrigger.state.mode, 'SECRETS_TRAP');
  assert.equal(afterTrigger.state.secretsTrapPhase, 'DARKENING');
  assert.equal(afterTrigger.hasBodyClass, true);
  assert.equal(afterTrigger.speakerBtnDisabled, true);
  assert.equal(afterTrigger.speakerBtnPointerEvents, 'none');
  assert.ok(afterTrigger.events.some((e) => e.type === 'secrets_trap'));
  assert.ok(afterTrigger.termText.includes('[ACCESSING /tmp/secrets.txt...]'));

  // Wait for lazy-loaded secrets_guardian.glb to finish binding once trap triggers
  let guardianLoaded = false;
  for (let i = 0; i < 40; i += 1) {
    guardianLoaded = await browser.evaluate(() =>
      window.__ONESHOT__.getMetrics().loadedAssets.includes('secrets_guardian')
    );
    if (guardianLoaded) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.equal(guardianLoaded, true, 'secrets_guardian.glb must lazy-load when trap triggers');

  // Typing & 3D speaker clicks during SECRETS_TRAP must be locked & re-triggering while active must be a no-op
  await browser.pressKey('l', { holdMs: 10 });
  await browser.pressKey('s', { holdMs: 10 });
  await browser.click(980, 610);
  const retriggerCheck = await browser.evaluate(() => {
    window.__testEvents = [];
    window.__ONESHOT__.step(0.5);
    const beforeTime = window.__ONESHOT__.getState().secretsTrapTime;
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    window.__ONESHOT__.runCommand('open /tmp/secrets.txt');
    return {
      beforeTime,
      stateAfter: window.__ONESHOT__.getState(),
      eventsAfter: window.__testEvents,
      termText: window.__ONESHOT__.getTerminalText(),
    };
  });
  assert.equal(retriggerCheck.termText, afterTrigger.termText, 'Typing & commands must be locked during SECRETS_TRAP');
  assert.equal(retriggerCheck.stateAfter.mode, 'SECRETS_TRAP');
  assert.equal(retriggerCheck.stateAfter.audioEnabled, false, 'Speaker click during SECRETS_TRAP must be ignored');
  assert.equal(retriggerCheck.stateAfter.secretsTrapTime, retriggerCheck.beforeTime);
  assert.equal(retriggerCheck.eventsAfter.length, 0, 'Re-triggering while in SECRETS_TRAP must be a safe no-op');

  // Relative `cd /tmp` then real typing `cat secrets.txt` triggers trap
  await browser.evaluate(() => {
    window.__testEvents = [];
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setDeterministic(false);
  });
  await browser.click(640, 360);
  await typeText('cd /tmp');
  await browser.pressKey('Enter', { holdMs: 16 });
  await typeText('cat secrets.txt');
  await browser.pressKey('Enter', { holdMs: 20 });
  const afterRelTrigger = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    events: window.__testEvents,
  }));
  assert.equal(afterRelTrigger.state.mode, 'SECRETS_TRAP');
  assert.ok(afterRelTrigger.events.some((e) => e.type === 'secrets_trap'));

  // Also verify `open /tmp/secrets.txt` triggers cleanly from reset
  await browser.evaluate(() => {
    window.__testEvents = [];
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('open /tmp/secrets.txt');
  });
  const afterOpenTrigger = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    events: window.__testEvents,
  }));
  assert.equal(afterOpenTrigger.state.mode, 'SECRETS_TRAP');
  assert.ok(afterOpenTrigger.events.some((e) => e.type === 'secrets_trap'));

  // 4. Deterministic stepping across the entire 8.75s timeline
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    window.__ONESHOT__.step(1.2);
  });
  const phaseDark = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(phaseDark.secretsTrapPhase, 'DARKENING');
  const darkStats = await sampleRegionStats(0.05, 0.05, 0.95, 0.95, 20, 12);
  assert.ok(
    darkStats.meanLum < baselineFull.meanLum * 0.6,
    `Expected >40% dimming at t=1.2s (base=${baselineFull.meanLum}, dark=${darkStats.meanLum})`
  );

  // Step to mid-blink #1 (t = 3.38s -> +2.18s)
  await browser.evaluate(() => window.__ONESHOT__.step(2.18));
  const blinkState = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(blinkState.secretsTrapPhase, 'EYES_WARNING');
  const eyeBoxBlink = await sampleRegionStats(0.32, 0.34, 0.68, 0.54, 24, 14);

  // Step to eyes open + warning text visible (t = 3.60s -> +0.22s)
  await browser.evaluate(() => window.__ONESHOT__.step(0.22));
  const eyesState = await browser.evaluate(() => {
    const layer = document.getElementById('secrets-warning-layer');
    return {
      state: window.__ONESHOT__.getState(),
      layerOpacity: Number(getComputedStyle(layer).opacity),
      layerText: layer.textContent,
    };
  });
  assert.equal(eyesState.state.secretsTrapPhase, 'EYES_WARNING');
  assert.equal(eyesState.layerOpacity, 1);
  assert.ok(eyesState.layerText.includes('Are you trying to steal?!'));

  const eyeBoxOpen = await sampleRegionStats(0.32, 0.34, 0.68, 0.54, 24, 14);
  const outerVoidCorner = await sampleRegionStats(0.04, 0.04, 0.22, 0.22, 10, 8);
  assert.ok(eyeBoxOpen.amberRedCount >= 8, `Expected glowing amber-red eye pixels, got ${JSON.stringify(eyeBoxOpen)}`);
  assert.ok(
    eyeBoxBlink.maxLum < eyeBoxOpen.maxLum * 0.45,
    `Expected sharp eye luminance drop mid-blink (blink=${eyeBoxBlink.maxLum}, open=${eyeBoxOpen.maxLum})`
  );
  assert.ok(
    outerVoidCorner.maxVoidDiff <= 12,
    `Expected #05020A void background in outer corner, got maxVoidDiff=${outerVoidCorner.maxVoidDiff}`
  );

  // Step to t = 6.55s (+2.95s): warning text vanished, eyes still glowing
  await browser.evaluate(() => window.__ONESHOT__.step(2.95));
  const textGone = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    layerOpacity: Number(getComputedStyle(document.getElementById('secrets-warning-layer')).opacity),
  }));
  assert.equal(textGone.state.secretsTrapPhase, 'EYES_WARNING');
  assert.equal(textGone.layerOpacity, 0);
  const eyeBoxStillBright = await sampleRegionStats(0.32, 0.34, 0.68, 0.54, 24, 14);
  assert.ok(eyeBoxStillBright.amberRedCount >= 8, `Expected eyes still glowing at t=6.55s, got ${JSON.stringify(eyeBoxStillBright)}`);

  // Step to t = 7.20s (+0.65s): MOUTH_SWALLOW climax
  await browser.evaluate(() => window.__ONESHOT__.step(0.65));
  const mouthState = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(mouthState.secretsTrapPhase, 'MOUTH_SWALLOW');
  const mouthLowerStats = await sampleRegionStats(0.28, 0.48, 0.72, 0.96, 22, 14);
  assert.ok(
    mouthLowerStats.teethOrThroatCount >= 6,
    `Expected shadowed teeth & crimson throat pixels in lower viewport, got ${JSON.stringify(mouthLowerStats)}`
  );

  // Step to t = 8.00s (+0.80s): BLACKOUT
  await browser.evaluate(() => window.__ONESHOT__.step(0.8));
  const blackoutState = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(blackoutState.secretsTrapPhase, 'BLACKOUT');
  const blackoutStats = await sampleRegionStats(0.05, 0.05, 0.95, 0.95, 20, 12);
  assert.ok(
    blackoutStats.maxVoidDiff <= 4,
    `Expected pure #05020A pitch-black blackout, got ${JSON.stringify(blackoutStats)}`
  );

  // Step to t = 8.85s (+0.85s): auto-reboot triggers INTRO swoop
  await browser.evaluate(() => window.__ONESHOT__.step(0.85));
  const rebootingState = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(rebootingState.secretsTrapPhase, 'IDLE');
  assert.equal(rebootingState.mode, 'INTRO');

  // Step to t = 10.25s (+1.40s): lands cleanly in TERMINAL
  await browser.evaluate(() => window.__ONESHOT__.step(1.4));
  await new Promise((r) => setTimeout(r, 650));
  const postReboot = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    hasBodyClass: document.body.classList.contains('is-secrets-trap'),
    speakerBtnDisabled: document.getElementById('speaker-a11y-toggle')?.disabled ?? false,
    termText: window.__ONESHOT__.getTerminalText(),
    focused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(postReboot.state.mode, 'TERMINAL');
  assert.equal(postReboot.state.audioEnabled, false);
  assert.equal(postReboot.hasBodyClass, false);
  assert.equal(postReboot.speakerBtnDisabled, false);
  assert.ok(postReboot.termText.includes('CONNECTION RESET BY GUARDIAN'));
  assert.equal(postReboot.focused, true);

  // 4b. Verify speaker audio enabled state is preserved across full trap + cue sequence + auto-reboot
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(false);
    window.__ONESHOT__.reset();
  });
  await browser.click(980, 610);
  const audioBeforeTrap = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    pressed: document.getElementById('speaker-a11y-toggle')?.getAttribute('aria-pressed'),
  }));
  assert.equal(audioBeforeTrap.state.audioEnabled, true);
  assert.equal(audioBeforeTrap.state.speakerLedState, 'green');
  assert.equal(audioBeforeTrap.pressed, 'true');

  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    // Step through every cue milestone (drone, blinks, mouth swell, chomp, blackout, reboot)
    const steps = [1.2, 2.2, 1.3, 1.2, 1.0, 1.4, 0.4, 1.0, 1.5];
    for (const dt of steps) {
      window.__ONESHOT__.step(dt);
    }
  });
  const audioAfterTrap = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    pressed: document.getElementById('speaker-a11y-toggle')?.getAttribute('aria-pressed'),
  }));
  assert.equal(audioAfterTrap.state.mode, 'TERMINAL');
  assert.equal(audioAfterTrap.state.secretsTrapPhase, 'IDLE');
  assert.equal(audioAfterTrap.state.audioEnabled, true, 'audioEnabled: true must remain true after auto-reboot');
  assert.equal(audioAfterTrap.state.speakerLedState, 'green');
  assert.ok(Math.abs(audioAfterTrap.state.speakerDialAngleDeg - -45) < 0.5);
  assert.equal(audioAfterTrap.pressed, 'true');

  // Toggle audio back off via 3D speaker click for remaining checks
  await browser.evaluate(() => window.__ONESHOT__.setDeterministic(false));
  await browser.click(980, 610);

  // 5. Triggering from CV_VIEW & ORBIT dismisses overlays/controls; Escape aborts cleanly across sub-phases
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setView('cv_view');
  });
  const fromCv = await browser.evaluate(() => {
    const before = window.__ONESHOT__.getState();
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    const after = window.__ONESHOT__.getState();
    return { before, after };
  });
  assert.equal(fromCv.before.mode, 'CV_VIEW');
  assert.equal(fromCv.before.cvVisible, true);
  assert.equal(fromCv.after.mode, 'SECRETS_TRAP');
  assert.equal(fromCv.after.cvVisible, false, 'CV overlay must immediately hide when trap starts');
  assert.equal(fromCv.after.secretsTrapPhase, 'DARKENING');

  // Trigger from ORBIT
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setView('orbit');
    window.__ONESHOT__.setDeterministic(false);
  });
  const fromOrbit = await browser.evaluate(() => {
    const before = window.__ONESHOT__.getState();
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.runCommand('open /tmp/secrets.txt');
    const after = window.__ONESHOT__.getState();
    return { before, after };
  });
  assert.equal(fromOrbit.before.mode, 'ORBIT');
  assert.equal(fromOrbit.before.helpOpen, false);
  assert.equal(fromOrbit.after.mode, 'SECRETS_TRAP');
  assert.equal(fromOrbit.after.helpOpen, false);
  assert.equal(fromOrbit.after.secretsTrapPhase, 'DARKENING');

  // Escape mid-trap across all 4 sub-phases restores TERMINAL + luminance cleanly
  for (const [stepSec, expectedPhase] of [
    [1.0, 'DARKENING'],
    [3.8, 'EYES_WARNING'],
    [7.2, 'MOUTH_SWALLOW'],
    [8.0, 'BLACKOUT'],
  ]) {
    await browser.evaluate((dt) => {
      window.__ONESHOT__.setDeterministic(true);
      window.__ONESHOT__.reset();
      window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
      window.__ONESHOT__.step(dt);
    }, stepSec);
    const midPhase = await browser.evaluate(() => window.__ONESHOT__.getState().secretsTrapPhase);
    assert.equal(midPhase, expectedPhase);
    await browser.evaluate(() => window.__ONESHOT__.setDeterministic(false));
    await browser.pressKey('Escape');
    const afterEsc = await browser.evaluate(() => ({
      state: window.__ONESHOT__.getState(),
      hasBodyClass: document.body.classList.contains('is-secrets-trap'),
      termText: window.__ONESHOT__.getTerminalText(),
      focused: document.activeElement === document.getElementById('terminal-input'),
    }));
    const restoredStats = await sampleRegionStats(0.05, 0.05, 0.95, 0.95, 14, 10);
    assert.equal(afterEsc.state.mode, 'TERMINAL');
    assert.equal(afterEsc.state.secretsTrapPhase, 'IDLE');
    assert.equal(afterEsc.hasBodyClass, false);
    assert.ok(afterEsc.termText.includes('[CONNECTION ABORTED]'));
    assert.equal(afterEsc.focused, true);
    assert.ok(
      restoredStats.meanLum > 0.15,
      `Expected bright restored luminance after Escape from ${expectedPhase}, got ${restoredStats.meanLum}`
    );
  }

  // 6. prefers-reduced-motion: reduce completes without swoop/shake and snaps cleanly at t >= 8.75s
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    window.__ONESHOT__.step(8.85);
  });
  const reducedPost = await browser.evaluate(() => window.__ONESHOT__.getState());
  const reducedStats = await sampleRegionStats(0.05, 0.05, 0.95, 0.95, 14, 10);
  assert.equal(reducedPost.secretsTrapPhase, 'IDLE');
  assert.equal(reducedPost.mode, 'TERMINAL', 'Reduced motion should snap straight to TERMINAL without swoop');
  assert.ok(reducedStats.meanLum > 0.15, 'Reduced motion should snap darkness straight to 0 at t >= 8.75s');
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: '' }],
  });

  // 7. Mobile 390x844 responsive check during EYES_WARNING and MOUTH_SWALLOW
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    window.__ONESHOT__.step(4.0);
  });
  const mobileEyes = await browser.evaluate(() => {
    const canvas = document.getElementById('secrets-warning-canvas');
    const r = canvas.getBoundingClientRect();
    return {
      state: window.__ONESHOT__.getState(),
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      rect: { left: r.left, right: r.right, width: r.width, bottom: r.bottom },
    };
  });
  assert.equal(mobileEyes.state.secretsTrapPhase, 'EYES_WARNING');
  assert.equal(mobileEyes.overflowX, false);
  assert.ok(
    mobileEyes.rect.left >= 0 &&
      mobileEyes.rect.right <= 390 &&
      mobileEyes.rect.width < 390 * 0.9 &&
      mobileEyes.rect.bottom <= 844,
    `Mobile warning canvas must fit cleanly inside 390x844, got ${JSON.stringify(mobileEyes.rect)}`
  );

  await browser.evaluate(() => window.__ONESHOT__.step(3.2));
  const mobileMouth = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
  }));
  assert.equal(mobileMouth.state.secretsTrapPhase, 'MOUTH_SWALLOW');
  assert.equal(mobileMouth.overflowX, false);

  // Mid-trap resize (desktop -> mobile -> desktop during active EYES_WARNING)
  await browser.setViewport(1280, 720, 1, false);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    window.__ONESHOT__.step(4.0);
  });
  await browser.setViewport(390, 844, 2, true);
  await new Promise((r) => setTimeout(r, 120));
  const midResizeMobile = await browser.evaluate(() => {
    const canvas = document.getElementById('secrets-warning-canvas');
    const r = canvas.getBoundingClientRect();
    return {
      state: window.__ONESHOT__.getState(),
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      rect: { left: r.left, right: r.right, width: r.width, bottom: r.bottom },
    };
  });
  assert.equal(midResizeMobile.state.secretsTrapPhase, 'EYES_WARNING');
  assert.equal(midResizeMobile.overflowX, false);
  assert.ok(midResizeMobile.rect.left >= 0 && midResizeMobile.rect.right <= 390 && midResizeMobile.rect.width < 390 * 0.9);
  await browser.setViewport(1280, 720, 1, false);
  await new Promise((r) => setTimeout(r, 120));
  const midResizeDesktop = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
  }));
  assert.equal(midResizeDesktop.state.secretsTrapPhase, 'EYES_WARNING');
  assert.equal(midResizeDesktop.overflowX, false);

  // 8. GPU memory leak check across 3 full trap + reset() cycles
  await browser.setViewport(1280, 720, 1, false);
  const leakCheck = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.setDeterministic(true);
    b.reset();
    const base = b.getMetrics();
    for (let i = 0; i < 3; i++) {
      b.runCommand('cat /tmp/secrets.txt');
      b.step(4.0);
      b.step(3.45);
      b.step(3.5);
      b.reset();
    }
    const final = b.getMetrics();
    return { base, final };
  });
  assert.equal(leakCheck.final.geometries, leakCheck.base.geometries, 'No geometry leaks across trap cycles');
  assert.equal(leakCheck.final.textures, leakCheck.base.textures, 'No texture leaks across trap cycles');

  const diag = await browser.getDiagnostics();
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log('TEST_FEAT_001_TMP_SECRETS_TRAP_OK');
} finally {
  await browser.close();
  await server.close();
}
