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
const screenshotDir = argVal('--screenshot-dir', '');

if (!helperPath) {
  throw new Error('Missing --helper path to cdp_browser.mjs');
}

const { startStaticServer, launchBrowser } = await import(pathToFileURL(helperPath).href);

const server = await startStaticServer(distDir);
const browser = await launchBrowser({
  executablePath: browserPath || undefined,
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
});

try {
  await browser.goto(server.baseUrl);
  await browser.waitForOneshotReady();
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });

  const restMetrics = await browser.evaluate(() => window.__ONESHOT__.getMetrics());
  const restZ = restMetrics.cameraPosition[2];
  assert.ok(restZ < 2.5, `Mobile TERMINAL must start zoomed in (z < 2.5), got ${restZ}`);

  // 1. Short 1-finger horizontal drag: resists ("go slow first"), stays in TERMINAL, springs back on release
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 180, y: 660, radiusX: 4, radiusY: 4, force: 1, id: 1 }],
  });
  for (let i = 1; i <= 5; i++) {
    await browser.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 180 + i * 10, y: 660, radiusX: 4, radiusY: 4, force: 1, id: 1 }],
    });
    await browser.waitFrames(1);
  }

  const midPeek = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(midPeek.state.mode, 'TERMINAL', 'Short 50px horizontal drag must stay in TERMINAL');
  assert.ok(
    midPeek.state.orbitDragPeek > 0.2 && midPeek.state.orbitDragPeek < 0.75,
    `Expected partial resistive drag peek (0.2..0.75), got ${midPeek.state.orbitDragPeek}`
  );
  const peekDeltaZ = midPeek.metrics.cameraPosition[2] - restZ;
  assert.ok(
    peekDeltaZ > 0.04 && peekDeltaZ < 0.55,
    `Resistive peek should pull camera back slowly (0.04..0.55m), got ${peekDeltaZ.toFixed(3)}m`
  );
  if (screenshotDir) {
    await browser.screenshot(path.join(screenshotDir, 'mobile_drag_peek.png'));
  }

  // Release early -> must smoothly spring back to TERMINAL rest pose
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await browser.evaluate(() => {
    for (let i = 0; i < 45; i++) window.__ONESHOT__.step(1 / 60);
  });
  const afterCancel = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
    focused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(afterCancel.state.mode, 'TERMINAL');
  assert.equal(afterCancel.state.orbitDragPeek, 0, 'Cancelling drag peek must spring back to 0');
  assert.ok(Math.abs(afterCancel.metrics.cameraPosition[2] - restZ) < 0.02);
  assert.equal(afterCancel.focused, false, 'Releasing drag peek must not focus terminal input');

  // 2. Sustained 1-finger horizontal drag past breakaway threshold -> snaps out smoothly to ORBIT overview!
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 100, y: 660, radiusX: 4, radiusY: 4, force: 1, id: 2 }],
  });
  let slowModeChecked = false;
  for (let i = 1; i <= 14; i++) {
    const x = 100 + i * 10;
    await browser.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: 660, radiusX: 4, radiusY: 4, force: 1, id: 2 }],
    });
    await browser.waitFrames(1);
    if (i === 5) {
      const st = await browser.evaluate(() => window.__ONESHOT__.getState());
      assert.equal(st.mode, 'TERMINAL', 'At 50px drag should still be resisting in TERMINAL');
      assert.ok(st.orbitDragPeek > 0.25);
      slowModeChecked = true;
    }
  }
  assert.equal(slowModeChecked, true);
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await browser.evaluate(() => {
    window.__ONESHOT__.step(0.75);
  });

  const afterDragSnap = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
    focused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(afterDragSnap.state.mode, 'ORBIT', 'Sustained 1-finger drag must snap out to ORBIT overview');
  assert.ok(
    afterDragSnap.metrics.cameraPosition[2] > 4.2,
    `Mobile ORBIT overview should pull back cleanly (z > 4.2), got ${afterDragSnap.metrics.cameraPosition[2]}`
  );
  assert.equal(afterDragSnap.focused, false);

  if (screenshotDir) {
    await browser.screenshot(path.join(screenshotDir, 'mobile_orbit_overview.png'));
  }

  // 3. Two-finger pinch-in in ORBIT mode -> glides smoothly back to TERMINAL!
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: 165, y: 420, radiusX: 4, radiusY: 4, force: 1, id: 10 },
      { x: 225, y: 420, radiusX: 4, radiusY: 4, force: 1, id: 11 },
    ],
  });
  for (let i = 1; i <= 8; i++) {
    await browser.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x: 165 - i * 10, y: 420, radiusX: 4, radiusY: 4, force: 1, id: 10 },
        { x: 225 + i * 10, y: 420, radiusX: 4, radiusY: 4, force: 1, id: 11 },
      ],
    });
    await browser.waitFrames(1);
  }
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await browser.evaluate(() => {
    window.__ONESHOT__.step(0.9);
  });

  const afterPinchIn = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(afterPinchIn.state.mode, 'TERMINAL', 'Two-finger pinch-in from ORBIT must return to TERMINAL');
  assert.ok(afterPinchIn.metrics.cameraPosition[2] < 2.5);

  // 4. Two-finger pinch-out in TERMINAL mode -> snaps smoothly out to ORBIT!
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: 90, y: 420, radiusX: 4, radiusY: 4, force: 1, id: 20 },
      { x: 300, y: 420, radiusX: 4, radiusY: 4, force: 1, id: 21 },
    ],
  });
  for (let i = 1; i <= 8; i++) {
    await browser.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x: 90 + i * 8, y: 420, radiusX: 4, radiusY: 4, force: 1, id: 20 },
        { x: 300 - i * 8, y: 420, radiusX: 4, radiusY: 4, force: 1, id: 21 },
      ],
    });
    await browser.waitFrames(1);
  }
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await browser.evaluate(() => {
    window.__ONESHOT__.step(0.75);
  });

  const afterPinchOut = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(afterPinchOut.state.mode, 'ORBIT', 'Two-finger pinch-out from TERMINAL must snap out to ORBIT');
  assert.ok(afterPinchOut.metrics.cameraPosition[2] > 4.2);

  const diag = await browser.getDiagnostics();
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log(
    'TEST_MOBILE_ORBIT_GESTURES_OK',
    JSON.stringify({
      restZ,
      midPeek: { peek: midPeek.state.orbitDragPeek, deltaZ: Number(peekDeltaZ.toFixed(3)) },
      orbitZ: afterDragSnap.metrics.cameraPosition[2],
    })
  );
} finally {
  await browser.close();
  await server.close();
}
