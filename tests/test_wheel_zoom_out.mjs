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

  const initial = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(initial.state.mode, 'TERMINAL');
  assert.equal(initial.state.terminalScrollOffset, 0);
  const terminalZ = initial.metrics.cameraPosition[2];
  assert.ok(terminalZ < 2.0, `Expected TERMINAL z < 2.0, got ${terminalZ}`);

  // 1. Scroll wheel down over CRT when at bottom of scrollback -> zooms out to ORBIT
  await browser.wheel(640, 360, 120, { steps: 1 });
  await browser.evaluate(() => {
    window.__ONESHOT__.step(0.95);
  });

  const afterWheelOut = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
    focused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(afterWheelOut.state.mode, 'ORBIT', 'Scrolling down at bottom of terminal must zoom out to ORBIT');
  assert.equal(afterWheelOut.focused, false, 'Entering ORBIT via scroll wheel must blur #terminal-input');
  const orbitDist1 = Math.hypot(
    afterWheelOut.metrics.cameraPosition[0] - afterWheelOut.metrics.cameraTarget[0],
    afterWheelOut.metrics.cameraPosition[1] - afterWheelOut.metrics.cameraTarget[1],
    afterWheelOut.metrics.cameraPosition[2] - afterWheelOut.metrics.cameraTarget[2]
  );
  assert.ok(orbitDist1 > 3.8, `Expected ORBIT distance > 3.8, got ${orbitDist1.toFixed(3)}`);

  // 2. Continue scrolling down in ORBIT -> OrbitControls zooms out even further
  await browser.wheel(640, 360, 360, { steps: 3 });
  await browser.evaluate(() => {
    for (let i = 0; i < 30; i++) window.__ONESHOT__.step(1 / 60);
  });
  const afterOrbitWheelOut = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(afterOrbitWheelOut.state.mode, 'ORBIT');
  const orbitDist2 = Math.hypot(
    afterOrbitWheelOut.metrics.cameraPosition[0] - afterOrbitWheelOut.metrics.cameraTarget[0],
    afterOrbitWheelOut.metrics.cameraPosition[1] - afterOrbitWheelOut.metrics.cameraTarget[1],
    afterOrbitWheelOut.metrics.cameraPosition[2] - afterOrbitWheelOut.metrics.cameraTarget[2]
  );
  assert.ok(
    orbitDist2 > orbitDist1 + 0.15,
    `Scrolling down in ORBIT must zoom further out (was ${orbitDist1.toFixed(3)}, now ${orbitDist2.toFixed(3)})`
  );

  // 3. Scrollback preservation: when scrolled UP in TERMINAL, scrolling DOWN over CRT scrolls terminal first
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('help');
    window.__ONESHOT__.runCommand('neofetch');
  });
  await browser.wheel(640, 360, -240, { steps: 2 });
  const afterScrollUp = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(afterScrollUp.mode, 'TERMINAL');
  assert.ok(
    afterScrollUp.terminalScrollOffset >= 6,
    `Scrolling up should enter scrollback (got ${afterScrollUp.terminalScrollOffset})`
  );

  // Scroll down once over CRT -> must scroll terminal down, stay in TERMINAL
  await browser.wheel(640, 360, 120, { steps: 1 });
  const afterScrollDown1 = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(afterScrollDown1.mode, 'TERMINAL', 'Scrolling down while in scrollback must stay in TERMINAL');
  assert.ok(
    afterScrollDown1.terminalScrollOffset < afterScrollUp.terminalScrollOffset,
    `Scrollback offset must decrease (was ${afterScrollUp.terminalScrollOffset}, now ${afterScrollDown1.terminalScrollOffset})`
  );

  // Scroll down to bottom + immediate extra tick -> cooldown keeps us in TERMINAL
  await browser.wheel(640, 360, 360, { steps: 3 });
  const afterReachBottom = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(afterReachBottom.terminalScrollOffset, 0);
  assert.equal(
    afterReachBottom.mode,
    'TERMINAL',
    'Immediate trailing wheel ticks after reaching scrollback bottom must not eject to ORBIT'
  );

  // Pause past cooldown (420ms), then scroll down -> zooms out to ORBIT
  await new Promise((r) => setTimeout(r, 420));
  await browser.wheel(640, 360, 120, { steps: 1 });
  await browser.evaluate(() => {
    window.__ONESHOT__.step(0.95);
  });
  const afterCooldownWheelOut = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(
    afterCooldownWheelOut.mode,
    'ORBIT',
    'Scrolling down after brief pause at terminal bottom must zoom out to ORBIT'
  );

  // 4. Scrolling down OUTSIDE the CRT screen zooms out immediately even if scrolled up in terminal
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('help');
    window.__ONESHOT__.runCommand('neofetch');
  });
  await browser.wheel(640, 360, -240, { steps: 2 });
  const beforeOutsideWheel = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(beforeOutsideWheel.mode, 'TERMINAL');
  assert.ok(beforeOutsideWheel.terminalScrollOffset > 0);

  await browser.wheel(80, 120, 120, { steps: 1 });
  await browser.evaluate(() => {
    window.__ONESHOT__.step(0.95);
  });
  const afterOutsideWheel = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(
    afterOutsideWheel.mode,
    'ORBIT',
    'Scrolling down outside the CRT screen must zoom out directly to ORBIT'
  );

  const diag = await browser.getDiagnostics();
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log(
    'TEST_WHEEL_ZOOM_OUT_OK',
    JSON.stringify({
      terminalZ: Number(terminalZ.toFixed(3)),
      orbitDist1: Number(orbitDist1.toFixed(3)),
      orbitDist2: Number(orbitDist2.toFixed(3)),
    })
  );
} finally {
  await browser.close();
  await server.close();
}
