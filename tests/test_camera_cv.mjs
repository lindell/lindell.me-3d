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

async function typeText(browser, text) {
  for (const ch of text) {
    if (ch === '.') {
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
      await browser.waitFrames(2);
    } else {
      await browser.pressKey(ch, { holdMs: 12 });
    }
  }
}

const server = await startStaticServer(distDir);
const browser = await launchBrowser({
  executablePath: browserPath || undefined,
  width: 1280,
  height: 720,
});

try {
  await browser.goto(server.baseUrl);
  await browser.waitForOneshotReady();

  // 1. Verify boot starts in INTRO and stepping 1.35s lands cleanly in TERMINAL
  const boot = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const initialMode = b.getState().mode;
    b.setDeterministic(true);
    // Replay reboot cleanly to measure exact 1.35s quartic ease-out curve from t=0
    b.runCommand('reboot');
    const atZero = {
      state: b.getState(),
      metrics: b.getMetrics(),
    };
    b.step(0.35);
    const atMid = {
      state: b.getState(),
      metrics: b.getMetrics(),
    };
    b.step(1.05);
    const atEnd = {
      state: b.getState(),
      metrics: b.getMetrics(),
    };
    b.setDeterministic(false);
    return { initialMode, atZero, atMid, atEnd };
  });

  assert.ok(['INTRO', 'TERMINAL'].includes(boot.initialMode), 'Boot should start in INTRO');
  assert.equal(boot.atZero.state.mode, 'INTRO', 'reboot should enter INTRO');
  assert.ok(boot.atZero.metrics.cameraPosition[2] > 35, 'intro_start should be at far horizon z=38');
  assert.equal(boot.atMid.state.mode, 'INTRO', 'Mid-swoop (0.35s) should still be in INTRO');
  assert.ok(
    boot.atMid.metrics.cameraPosition[2] < 18 && boot.atMid.metrics.cameraPosition[2] > 1.52,
    `Quartic ease-out at 0.35s should swoop rapidly (got z=${boot.atMid.metrics.cameraPosition[2]})`
  );
  assert.equal(boot.atEnd.state.mode, 'TERMINAL', 'At 1.40s mode should land in TERMINAL');
  assert.ok(
    Math.abs(boot.atEnd.metrics.cameraPosition[2] - 1.52) < 0.02,
    `Terminal resting Z should be ~1.52 (got ${boot.atEnd.metrics.cameraPosition[2]})`
  );

  // Verify CV iframe is lazy-loaded (no src fetched before opening CV)
  const preOpenIframeSrc = await browser.evaluate(
    () => document.getElementById('cv-iframe')?.getAttribute('src') ?? null
  );
  assert.equal(preOpenIframeSrc, null, 'CV iframe src must remain unset until CV view is opened');

  // 2. Type `cv` + Enter -> 90-deg left floating CV view
  await browser.click(640, 360);
  await typeText(browser, 'cv');
  await browser.pressKey('Enter');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });

  const cvOpened = await browser.evaluate(() => {
    const state = window.__ONESHOT__.getState();
    const metrics = window.__ONESHOT__.getMetrics();
    const layer = document.getElementById('cv-css3d-layer');
    const frame = document.getElementById('cv-floating-frame');
    const iframe = document.getElementById('cv-iframe');
    const openBtn = document.querySelector('[data-action="open-cv"]');
    const closeBtn = document.querySelector('[data-action="close-cv"]');
    return {
      state,
      metrics,
      layerPointerEvents: layer ? getComputedStyle(layer).pointerEvents : null,
      frameVisible: frame ? getComputedStyle(frame).visibility : null,
      iframeSrc: iframe?.getAttribute('src'),
      hasOpenBtn: Boolean(openBtn),
      hasCloseBtn: Boolean(closeBtn),
    };
  });

  assert.equal(cvOpened.state.mode, 'CV_VIEW');
  assert.equal(cvOpened.state.cvVisible, true);
  assert.equal(cvOpened.layerPointerEvents, 'auto', 'CSS3D layer should accept pointer events in CV_VIEW');
  assert.equal(cvOpened.frameVisible, 'visible', '#cv-floating-frame should be visible');
  assert.equal(cvOpened.iframeSrc, 'https://cv.lindell.me', 'Iframe must load live https://cv.lindell.me');
  assert.equal(cvOpened.hasOpenBtn, true, 'OPEN FULL button must exist');
  assert.equal(cvOpened.hasCloseBtn, true, 'CLOSE · ESC button must exist');
  assert.ok(cvOpened.metrics.cameraTarget[0] < -2.0, 'Camera should pan 90-deg left toward -X');

  // 3. Esc dismisses CV and returns to TERMINAL with keyboard focus restored
  await browser.pressKey('Escape');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  const afterEscCv = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    layerPointerEvents: getComputedStyle(document.getElementById('cv-css3d-layer')).pointerEvents,
    inputFocused: document.activeElement === document.getElementById('terminal-input'),
    activeTag: document.activeElement?.tagName,
    activeId: document.activeElement?.id,
  }));
  assert.equal(afterEscCv.state.mode, 'TERMINAL');
  assert.equal(afterEscCv.state.cvVisible, false);
  assert.equal(afterEscCv.layerPointerEvents, 'none', 'CSS3D layer must disable pointer-events on close');
  assert.equal(
    afterEscCv.inputFocused,
    true,
    `Terminal input must regain focus on CV close (active=${afterEscCv.activeTag}#${afterEscCv.activeId})`
  );

  // 4. Open via `open cv.html` and close via CLOSE · ESC button click
  await typeText(browser, 'open cv.html');
  await browser.pressKey('Enter');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().cvVisible)), true);
  await browser.clickSelector('[data-action="close-cv"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'TERMINAL');

  // 5. Open via `cat cv.html` and close via backdrop click outside frame
  await typeText(browser, 'cat cv.html');
  await browser.pressKey('Enter');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().cvVisible)), true);
  await browser.click(70, 360);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'TERMINAL');

  // 6. CV_VIEW -> `look` command cleanly dismisses CV and enters ORBIT
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('cv');
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('look');
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  const orbitFromCv = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(orbitFromCv.state.mode, 'ORBIT');
  assert.equal(orbitFromCv.state.cvVisible, false, 'Entering ORBIT from CV_VIEW must dismiss CV');
  assert.ok(orbitFromCv.metrics.cameraPosition[2] > 3.5);

  // 7. Real mouse drag orbits camera via OrbitControls
  const beforeDrag = orbitFromCv.metrics.cameraPosition;
  await browser.drag(640, 360, 440, 300, { steps: 10 });
  const afterDrag = await browser.evaluate(() => window.__ONESHOT__.getMetrics().cameraPosition);
  const dragDelta = Math.hypot(
    afterDrag[0] - beforeDrag[0],
    afterDrag[1] - beforeDrag[1],
    afterDrag[2] - beforeDrag[2]
  );
  assert.ok(dragDelta > 0.15, `OrbitControls mouse drag should move camera (delta=${dragDelta})`);

  // 8. Reset to clean ORBIT pose and verify hover cursor + raycast click on CRT monitor returns to TERMINAL
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('orbit');
  });
  // Project CRT screen center [0, 0.88, 0.09] in orbit view -> (~640, ~334)
  await browser.mouseMove(640, 334);
  const hoverCursor = await browser.evaluate(() => {
    const canvas = document.querySelector('#app canvas');
    return canvas ? getComputedStyle(canvas).cursor : '';
  });
  assert.equal(hoverCursor, 'pointer', 'Hovering CRT monitor in ORBIT mode should show pointer cursor');

  await browser.click(640, 334);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.8);
    window.__ONESHOT__.setDeterministic(false);
  });
  const afterMonitorClick = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    inputFocused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(afterMonitorClick.state.mode, 'TERMINAL', 'Clicking CRT monitor in ORBIT should return to TERMINAL');
  assert.equal(afterMonitorClick.inputFocused, true, 'Returning from ORBIT should re-focus terminal');

  // 9. Esc from ORBIT returns to TERMINAL
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('orbit');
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
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'TERMINAL');

  // 10. Action-on-view external links, mailto & projects showcase transition
  const linkRes = await browser.evaluate(() => {
    const openedUrls = [];
    const origOpen = window.open;
    window.open = (url) => {
      openedUrls.push(String(url));
      return null;
    };
    const b = window.__ONESHOT__;
    const ghOut = b.runCommand('cat links/github.url');
    const liOut = b.runCommand('open links/linkedin.url');
    const mailOut = b.runCommand('cat links/email.url');
    const mgOut = b.runCommand('open projects/multi-gitter.md');
    const mgState = b.getState();
    const jsbOut = b.runCommand('open projects/jsbarcode.md');
    const jsbState = b.getState();
    document.querySelector('[data-project-card="multi-gitter"]')?.click();
    document.querySelector('[data-project-card="jsbarcode"]')?.click();
    b.setView('terminal');
    window.open = origOpen;
    return { openedUrls, ghOut, liOut, mgOut, mgState, jsbOut, jsbState, mailOut };
  });

  assert.equal(linkRes.mgState.mode, 'PROJECTS_VIEW');
  assert.equal(linkRes.mgState.projectsVisible, true);
  assert.equal(linkRes.jsbState.mode, 'PROJECTS_VIEW');
  assert.equal(linkRes.jsbState.projectsVisible, true);
  assert.deepEqual(linkRes.openedUrls, [
    'https://github.com/lindell',
    'https://www.linkedin.com/in/johan-lindell/',
    'https://github.com/lindell/multi-gitter',
    'https://github.com/lindell/JsBarcode',
  ]);
  assert.ok(linkRes.ghOut.includes('[OPENING] https://github.com/lindell'));
  assert.ok(linkRes.mailOut.includes('[OPENING] mailto:johan@lindell.me'));

  // 11. GPU memory leak check across repeated view changes and reset()
  const leak = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.setDeterministic(true);
    b.reset();
    const base = b.getMetrics();
    for (let i = 0; i < 4; i++) {
      b.setView('cv_view');
      b.step(0.2);
      b.setView('orbit');
      b.step(0.2);
      b.setView('intro_start');
      b.step(0.2);
      b.reset();
    }
    const final = b.getMetrics();
    return { base, final };
  });
  assert.equal(leak.final.geometries, leak.base.geometries, 'No geometry leaks across reset()');
  assert.equal(leak.final.textures, leak.base.textures, 'No texture leaks across reset()');

  const diag = await browser.getDiagnostics();
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log('TEST_CAMERA_CV_OK');
} finally {
  await browser.close();
  await server.close();
}
