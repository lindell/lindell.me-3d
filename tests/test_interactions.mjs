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
  });

  // Helper to sample upper-left sky pixel RGB from the WebGL canvas
  const sampleSkyRgb = () =>
    browser.evaluate(() => {
      window.__ONESHOT__.render();
      const canvas = document.querySelector('#app canvas');
      if (!canvas) return null;
      const gl = canvas.getContext('webgl2');
      if (!gl) return null;
      const px = new Uint8Array(4);
      // Sample sky upper-left safe zone (x=80, y=canvas.height - 60)
      gl.readPixels(80, Math.max(0, canvas.height - 60), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return [px[0], px[1], px[2]];
    });

  // 1. Runtime Palettes: vaporwave -> midnight -> sunset -> vaporwave
  const defaultState = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    domPalette: document.documentElement.dataset.palette,
    paletteOut: window.__ONESHOT__.runCommand('palette'),
    crtOut: window.__ONESHOT__.runCommand('crt'),
  }));
  assert.equal(defaultState.state.palette, 'vaporwave');
  assert.equal(defaultState.domPalette, 'vaporwave');
  assert.ok(defaultState.paletteOut.includes('Active palette: vaporwave'));
  assert.ok(defaultState.crtOut.includes('Active CRT preset: mid'));
  const skyVaporwave = await sampleSkyRgb();
  assert.ok(skyVaporwave && skyVaporwave[0] > 180, `Expected pink vaporwave sky, got ${JSON.stringify(skyVaporwave)}`);

  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('palette midnight');
    window.__ONESHOT__.step(0.35);
  });
  const skyMidnightHalf = await sampleSkyRgb();
  await browser.evaluate(() => {
    window.__ONESHOT__.step(0.4);
  });
  const midnightCheck = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    domPalette: document.documentElement.dataset.palette,
    paletteOut: window.__ONESHOT__.runCommand('palette'),
  }));
  const skyMidnightFull = await sampleSkyRgb();
  assert.equal(midnightCheck.state.palette, 'midnight');
  assert.equal(midnightCheck.domPalette, 'midnight');
  assert.ok(midnightCheck.paletteOut.includes('Active palette: midnight'));
  assert.ok(
    skyMidnightFull[0] < skyVaporwave[0] - 80,
    `Midnight zenith sky should darken substantially (vaporwave=${skyVaporwave}, midnight=${skyMidnightFull})`
  );
  assert.ok(
    skyMidnightHalf[0] > skyMidnightFull[0] && skyMidnightHalf[0] < skyVaporwave[0],
    `Palette cross-fade at 0.35s should interpolate smoothly (half=${skyMidnightHalf})`
  );

  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('palette sunset');
    window.__ONESHOT__.step(0.75);
  });
  const sunsetCheck = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    domPalette: document.documentElement.dataset.palette,
    paletteOut: window.__ONESHOT__.runCommand('palette'),
  }));
  const skySunset = await sampleSkyRgb();
  assert.equal(sunsetCheck.state.palette, 'sunset');
  assert.equal(sunsetCheck.domPalette, 'sunset');
  assert.ok(sunsetCheck.paletteOut.includes('Active palette: sunset'));
  assert.ok(
    skySunset[0] > 180 && skySunset[2] < 120,
    `Sunset zenith sky should shift warm coral-orange (got ${JSON.stringify(skySunset)})`
  );

  const invalidPalOut = await browser.evaluate(() => ({
    out: window.__ONESHOT__.runCommand('palette neon'),
    palette: window.__ONESHOT__.getState().palette,
  }));
  assert.ok(invalidPalOut.out.includes('unknown theme'));
  assert.equal(invalidPalOut.palette, 'sunset');

  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('palette vaporwave');
    window.__ONESHOT__.step(0.75);
  });

  // 2. Runtime CRT presets + zero GPU leak across repeated switches
  const crtRes = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.runCommand('crt low');
    const lowM = b.getMetrics();
    const lowS = b.getState();
    const lowCrt = b.runCommand('crt');

    b.runCommand('crt high');
    const highM = b.getMetrics();
    const highS = b.getState();
    const highCrt = b.runCommand('crt');

    b.runCommand('crt mid');
    const midM = b.getMetrics();
    const midS = b.getState();

    for (let i = 0; i < 4; i++) {
      b.runCommand('crt low');
      b.runCommand('crt high');
      b.runCommand('crt mid');
    }
    const afterLoopM = b.getMetrics();
    return { lowM, lowS, lowCrt, highM, highS, highCrt, midM, midS, afterLoopM };
  });

  assert.equal(crtRes.lowS.crtPreset, 'low');
  assert.equal(crtRes.lowM.renderWidth, 320);
  assert.equal(crtRes.lowM.renderHeight, 180);
  assert.ok(crtRes.lowCrt.includes('Active CRT preset: low'));

  assert.equal(crtRes.highS.crtPreset, 'high');
  assert.equal(crtRes.highM.renderWidth, 640);
  assert.equal(crtRes.highM.renderHeight, 360);
  assert.ok(crtRes.highCrt.includes('Active CRT preset: high'));

  assert.equal(crtRes.midS.crtPreset, 'mid');
  assert.equal(crtRes.midM.renderWidth, 480);
  assert.equal(crtRes.midM.renderHeight, 270);
  assert.equal(crtRes.afterLoopM.textures, crtRes.midM.textures, 'CRT preset switching must dispose old RenderTargets');

  // 3. Top-right HUD bar removed; terminal `help` + `look`/`orbit` + `audio` parity
  await browser.evaluate(() => window.__ONESHOT__.setDeterministic(false));
  const hudRemoved = await browser.evaluate(() => ({
    hudBar: document.getElementById('hud-bar'),
    helpDrawer: document.getElementById('help-drawer'),
    oldPills: document.querySelectorAll('[data-action="orbit"],[data-action="help"],[data-action="audio"]').length,
    helpOut: window.__ONESHOT__.runCommand('help'),
    helpOpen: window.__ONESHOT__.getState().helpOpen,
  }));

  assert.equal(hudRemoved.hudBar, null, '#hud-bar must be removed');
  assert.equal(hudRemoved.helpDrawer, null, '#help-drawer must be removed');
  assert.equal(hudRemoved.oldPills, 0, 'Old HUD pill buttons must be removed');
  assert.equal(hudRemoved.helpOpen, false);
  assert.ok(hudRemoved.helpOut.includes('audio') && hudRemoved.helpOut.includes('look'));

  // Entering ORBIT via `look` command and returning via Escape
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('look');
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'ORBIT');

  await browser.pressKey('Escape');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.8);
    window.__ONESHOT__.setDeterministic(false);
  });
  const afterOrbitEsc = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    focused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(afterOrbitEsc.state.mode, 'TERMINAL', 'Escape from ORBIT should return to TERMINAL');
  assert.equal(afterOrbitEsc.focused, true);

  // 4. 3D Retro Speaker click + `audio` command + safe interactions while enabled
  const audioInitial = await browser.evaluate(() => ({
    audioEnabled: window.__ONESHOT__.getState().audioEnabled,
    ledState: window.__ONESHOT__.getState().speakerLedState,
    pressed: document.getElementById('speaker-a11y-toggle')?.getAttribute('aria-pressed'),
  }));
  assert.equal(audioInitial.audioEnabled, false, 'Audio must start muted by default');
  assert.equal(audioInitial.ledState, 'red');
  assert.equal(audioInitial.pressed, 'false');

  // Click 3D speaker on canvas (x=980, y=610 on 1280x720 desktop TERMINAL)
  await browser.mouseMove(980, 610);
  const speakerHoverCursor = await browser.evaluate(() => {
    const canvas = document.querySelector('#app canvas');
    return canvas ? getComputedStyle(canvas).cursor : '';
  });
  assert.equal(speakerHoverCursor, 'pointer', 'Hovering 3D speaker must show pointer cursor');

  await browser.click(980, 610);
  await browser.pressKey('l');
  await browser.pressKey('s');
  await browser.pressKey('Enter');
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('palette vaporwave');
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.75);
    window.__ONESHOT__.setDeterministic(false);
  });

  const audioActive = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    pressed: document.getElementById('speaker-a11y-toggle')?.getAttribute('aria-pressed'),
  }));
  assert.equal(audioActive.state.audioEnabled, true);
  assert.equal(audioActive.state.speakerLedState, 'green');
  assert.equal(audioActive.pressed, 'true');

  // Toggle audio off via `audio off` terminal command
  const audioOffOut = await browser.evaluate(() => window.__ONESHOT__.runCommand('audio off'));
  assert.ok(audioOffOut.includes('[AUDIO] Muted'));
  const audioMuted = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    pressed: document.getElementById('speaker-a11y-toggle')?.getAttribute('aria-pressed'),
  }));
  assert.equal(audioMuted.state.audioEnabled, false);
  assert.equal(audioMuted.state.speakerLedState, 'red');
  assert.equal(audioMuted.pressed, 'false');

  // 5. Responsive Mobile (390x844) layout, touch focus, and CV_VIEW
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setDeterministic(false);
  });

  const mobileTerm = await browser.evaluate(() => ({
    metrics: window.__ONESHOT__.getMetrics(),
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
    hasHudBar: document.getElementById('hud-bar') !== null,
  }));
  assert.equal(mobileTerm.overflowX, false, 'Mobile terminal must have zero horizontal overflow');
  assert.equal(mobileTerm.hasHudBar, false, 'Mobile must have zero top HUD bar');
  assert.ok(mobileTerm.metrics.cameraPosition[2] > 2.2, 'Mobile camera must adapt for portrait width');

  // Tap CRT canvas -> focuses hidden #terminal-input
  await browser.click(175, 360);
  const mobileFocused = await browser.evaluate(
    () => document.activeElement === document.getElementById('terminal-input')
  );
  assert.equal(mobileFocused, true, 'Tapping CRT on mobile should focus #terminal-input');

  // Open CV on mobile via terminal command and verify bounds
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('cat cv.html');
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.95);
    window.__ONESHOT__.setDeterministic(false);
  });

  const mobileCv = await browser.evaluate(() => {
    const frame = document.getElementById('cv-floating-frame');
    const r = frame?.getBoundingClientRect();
    return {
      state: window.__ONESHOT__.getState(),
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      frameRect: r ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height } : null,
      iframeSrc: document.getElementById('cv-iframe')?.getAttribute('src'),
    };
  });
  assert.equal(mobileCv.state.mode, 'CV_VIEW');
  assert.equal(mobileCv.state.cvVisible, true);
  assert.equal(mobileCv.overflowX, false, 'Mobile CV_VIEW must have zero horizontal overflow');
  assert.equal(mobileCv.iframeSrc, 'https://cv.lindell.me');
  assert.ok(
    mobileCv.frameRect &&
      mobileCv.frameRect.left >= 0 &&
      mobileCv.frameRect.right <= 390 &&
      mobileCv.frameRect.width > 300,
    `Mobile floating CV frame should fit cleanly inside 390px width (got ${JSON.stringify(mobileCv.frameRect)})`
  );

  await browser.clickSelector('[data-action="close-cv"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });

  // 6. GPU memory leak check across palette/crt/view switches and reset()
  await browser.setViewport(1280, 720, 1, false);
  const leak = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.setDeterministic(true);
    b.reset();
    const base = b.getMetrics();
    for (let i = 0; i < 4; i++) {
      b.runCommand('palette midnight');
      b.step(0.4);
      b.runCommand('crt low');
      b.setView('cv_view');
      b.step(0.2);
      b.runCommand('palette sunset');
      b.runCommand('crt high');
      b.setView('orbit');
      b.step(0.2);
      b.reset();
    }
    const final = b.getMetrics();
    const finalState = b.getState();
    const finalDomPalette = document.documentElement.dataset.palette;
    return { base, final, finalState, finalDomPalette };
  });

  assert.equal(leak.finalState.palette, 'vaporwave');
  assert.equal(leak.finalDomPalette, 'vaporwave');
  assert.equal(leak.finalState.crtPreset, 'mid');
  assert.equal(leak.final.renderWidth, 480);
  assert.equal(leak.final.renderHeight, 270);
  assert.equal(leak.final.geometries, leak.base.geometries, 'No geometry leaks across reset()');
  assert.equal(leak.final.textures, leak.base.textures, 'No texture leaks across reset()');

  const diag = await browser.getDiagnostics();
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log('TEST_INTERACTIONS_OK');
} finally {
  await browser.close();
  await server.close();
}
