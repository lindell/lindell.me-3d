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
    neo: window.__ONESHOT__.runCommand('neofetch'),
  }));
  assert.equal(defaultState.state.palette, 'vaporwave');
  assert.equal(defaultState.domPalette, 'vaporwave');
  assert.ok(defaultState.neo.includes('Theme: vaporwave'));
  assert.ok(defaultState.neo.includes('CRT: mid'));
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
    neo: window.__ONESHOT__.runCommand('neofetch'),
  }));
  const skyMidnightFull = await sampleSkyRgb();
  assert.equal(midnightCheck.state.palette, 'midnight');
  assert.equal(midnightCheck.domPalette, 'midnight');
  assert.ok(midnightCheck.neo.includes('Theme: midnight'));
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
    neo: window.__ONESHOT__.runCommand('neofetch'),
  }));
  const skySunset = await sampleSkyRgb();
  assert.equal(sunsetCheck.state.palette, 'sunset');
  assert.equal(sunsetCheck.domPalette, 'sunset');
  assert.ok(sunsetCheck.neo.includes('Theme: sunset'));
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
    const lowNeo = b.runCommand('neofetch');

    b.runCommand('crt high');
    const highM = b.getMetrics();
    const highS = b.getState();
    const highNeo = b.runCommand('neofetch');

    b.runCommand('crt mid');
    const midM = b.getMetrics();
    const midS = b.getState();

    for (let i = 0; i < 4; i++) {
      b.runCommand('crt low');
      b.runCommand('crt high');
      b.runCommand('crt mid');
    }
    const afterLoopM = b.getMetrics();
    return { lowM, lowS, lowNeo, highM, highS, highNeo, midM, midS, afterLoopM };
  });

  assert.equal(crtRes.lowS.crtPreset, 'low');
  assert.equal(crtRes.lowM.renderWidth, 320);
  assert.equal(crtRes.lowM.renderHeight, 180);
  assert.ok(crtRes.lowNeo.includes('CRT: low'));

  assert.equal(crtRes.highS.crtPreset, 'high');
  assert.equal(crtRes.highM.renderWidth, 640);
  assert.equal(crtRes.highM.renderHeight, 360);
  assert.ok(crtRes.highNeo.includes('CRT: high'));

  assert.equal(crtRes.midS.crtPreset, 'mid');
  assert.equal(crtRes.midM.renderWidth, 480);
  assert.equal(crtRes.midM.renderHeight, 270);
  assert.equal(crtRes.afterLoopM.textures, crtRes.midM.textures, 'CRT preset switching must dispose old RenderTargets');

  // 3. Interactive [HELP] Quick-Command Drawer
  await browser.evaluate(() => window.__ONESHOT__.setDeterministic(false));
  await browser.clickSelector('[data-action="help"]');
  const helpOpened = await browser.evaluate(() => {
    const drawer = document.getElementById('help-drawer');
    const chips = [...document.querySelectorAll('#help-drawer .help-chip')].map((el) => el.dataset.cmd);
    const rect = drawer?.getBoundingClientRect();
    return {
      helpOpen: window.__ONESHOT__.getState().helpOpen,
      hidden: drawer?.hidden,
      pointerEvents: drawer ? getComputedStyle(drawer).pointerEvents : null,
      chips,
      rect: rect ? { left: rect.left, right: rect.right, top: rect.top, width: rect.width } : null,
    };
  });

  assert.equal(helpOpened.helpOpen, true);
  assert.equal(helpOpened.hidden, false);
  assert.equal(helpOpened.pointerEvents, 'auto');
  assert.equal(helpOpened.chips.length, 12);
  assert.ok(helpOpened.chips.includes('cat cv.html'));
  assert.ok(helpOpened.chips.includes('palette midnight'));
  assert.ok(helpOpened.chips.includes('crt low'));
  assert.ok(helpOpened.rect.width >= 250 && helpOpened.rect.right <= 1280);

  // Esc closes help drawer
  await browser.pressKey('Escape');
  const afterEscHelp = await browser.evaluate(() => ({
    helpOpen: window.__ONESHOT__.getState().helpOpen,
    hidden: document.getElementById('help-drawer')?.hidden,
  }));
  assert.equal(afterEscHelp.helpOpen, false);
  assert.equal(afterEscHelp.hidden, true);

  // Clicking a chip closes drawer, runs command in terminal, and restores focus
  await browser.clickSelector('[data-action="help"]');
  await browser.clickSelector('#help-drawer [data-cmd="cat about.txt"]');
  const afterAboutChip = await browser.evaluate(() => ({
    helpOpen: window.__ONESHOT__.getState().helpOpen,
    lastCommand: window.__ONESHOT__.getState().lastCommand,
    buf: window.__ONESHOT__.getTerminalText(),
    focused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(afterAboutChip.helpOpen, false);
  assert.equal(afterAboutChip.lastCommand, 'cat about.txt');
  assert.ok(afterAboutChip.buf.includes('Google'));
  assert.equal(afterAboutChip.focused, true);

  // Clicking a chip while in ORBIT mode returns to TERMINAL and executes the command
  await browser.clickSelector('[data-action="orbit"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'ORBIT');

  await browser.clickSelector('[data-action="help"]');
  await browser.clickSelector('#help-drawer [data-cmd="palette midnight"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.8);
    window.__ONESHOT__.setDeterministic(false);
  });
  const afterOrbitChip = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    focused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(afterOrbitChip.state.mode, 'TERMINAL', 'Help chip from ORBIT should return to TERMINAL');
  assert.equal(afterOrbitChip.state.palette, 'midnight');
  assert.equal(afterOrbitChip.state.helpOpen, false);
  assert.equal(afterOrbitChip.focused, true);

  // 4. [AUDIO] Procedural Web Audio toggle + safe interactions while enabled
  const audioInitial = await browser.evaluate(() => ({
    audioEnabled: window.__ONESHOT__.getState().audioEnabled,
    pressed: document.querySelector('[data-action="audio"]')?.getAttribute('aria-pressed'),
  }));
  assert.equal(audioInitial.audioEnabled, false, 'Audio must start muted by default');
  assert.equal(audioInitial.pressed, 'false');

  await browser.clickSelector('[data-action="audio"]');
  await browser.pressKey('l');
  await browser.pressKey('s');
  await browser.pressKey('Enter');
  await browser.clickSelector('[data-action="help"]');
  await browser.clickSelector('#help-drawer [data-cmd="palette vaporwave"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.75);
    window.__ONESHOT__.setDeterministic(false);
  });

  const audioActive = await browser.evaluate(() => ({
    audioEnabled: window.__ONESHOT__.getState().audioEnabled,
    pressed: document.querySelector('[data-action="audio"]')?.getAttribute('aria-pressed'),
  }));
  assert.equal(audioActive.audioEnabled, true);
  assert.equal(audioActive.pressed, 'true');

  await browser.clickSelector('[data-action="audio"]');
  const audioMuted = await browser.evaluate(() => ({
    audioEnabled: window.__ONESHOT__.getState().audioEnabled,
    pressed: document.querySelector('[data-action="audio"]')?.getAttribute('aria-pressed'),
  }));
  assert.equal(audioMuted.audioEnabled, false);
  assert.equal(audioMuted.pressed, 'false');

  // 5. Responsive Mobile (390x844) layout, touch focus, help drawer, and CV_VIEW
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setDeterministic(false);
  });

  const mobileTerm = await browser.evaluate(() => {
    const hud = document.getElementById('hud-bar')?.getBoundingClientRect();
    return {
      metrics: window.__ONESHOT__.getMetrics(),
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      hud: hud ? { top: hud.top, left: hud.left, right: hud.right } : null,
    };
  });
  assert.equal(mobileTerm.overflowX, false, 'Mobile terminal must have zero horizontal overflow');
  assert.ok(mobileTerm.metrics.cameraPosition[2] > 2.2, 'Mobile camera must adapt for portrait width');
  assert.ok(mobileTerm.hud && mobileTerm.hud.left >= 0 && mobileTerm.hud.right <= 390, 'Mobile HUD must fit in 390px');

  // Tap CRT canvas -> focuses hidden #terminal-input
  await browser.click(195, 422);
  const mobileFocused = await browser.evaluate(
    () => document.activeElement === document.getElementById('terminal-input')
  );
  assert.equal(mobileFocused, true, 'Tapping CRT on mobile should focus #terminal-input');

  // Open HELP drawer on mobile and verify bounds + tap `cat cv.html`
  await browser.clickSelector('[data-action="help"]');
  const mobileDrawer = await browser.evaluate(() => {
    const r = document.getElementById('help-drawer')?.getBoundingClientRect();
    return r ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom } : null;
  });
  assert.ok(
    mobileDrawer && mobileDrawer.left >= 0 && mobileDrawer.right <= 390 && mobileDrawer.bottom <= 844,
    `Mobile #help-drawer must fit cleanly within 390x844 (got ${JSON.stringify(mobileDrawer)})`
  );

  await browser.clickSelector('#help-drawer [data-cmd="cat cv.html"]');
  await browser.evaluate(() => {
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
  assert.equal(mobileCv.iframeSrc, 'https://lindell.me');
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
