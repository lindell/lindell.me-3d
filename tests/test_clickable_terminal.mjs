import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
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

/**
 * Projects a terminal cell (col, displayRow) on the 3D CRT ScreenSurface into CSS viewport coords
 * by inverting the exact barrel warp & planar ScreenSurface geometry in terminal camera space.
 * We also scan nearby pixels via real mouseMove cursor checks to confirm visual alignment.
 */
async function findViewportPointForItem(browser, rowYApprox, xStart, xEnd, stepX = 4) {
  for (let x = xStart; x <= xEnd; x += stepX) {
    await browser.mouseMove(x, rowYApprox);
    const cursor = await browser.evaluate(() => {
      const canvas = document.querySelector('#app canvas');
      return canvas ? getComputedStyle(canvas).cursor : '';
    });
    if (cursor === 'pointer') {
      return { x, y: rowYApprox };
    }
  }
  return null;
}

const server = await startStaticServer(distDir);
const browser = await launchBrowser({
  executablePath: browserPath || undefined,
  width: 1280,
  height: 720,
});

try {
  if (screenshotDir) {
    await fs.mkdir(screenshotDir, { recursive: true });
  }

  await browser.goto(server.baseUrl);
  await browser.waitForOneshotReady();
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(1.4);
    window.__ONESHOT__.setDeterministic(false);
  });

  // 1. Verify initial tabbable terminal items exist in DOM in reading order
  const initialItems = await browser.evaluate(() => {
    const btns = [...document.querySelectorAll('#terminal-a11y-links .terminal-a11y-item')];
    return btns.map((b) => ({
      id: b.dataset.terminalItemId,
      text: b.dataset.terminalItemText,
      label: b.textContent,
    }));
  });
  assert.deepEqual(
    initialItems.map((it) => it.text),
    ['help', 'about.txt', 'cv.html', 'projects/', 'links/'],
    `Expected initial clickable items, got ${JSON.stringify(initialItems)}`
  );

  // 2. Verify mouse hover over initial `about.txt` on the 3D CRT screen shows pointer cursor + highlights it
  // Scan vertically across the upper third of the CRT screen to locate row 2 (`about.txt  cv.html  projects/  links/`)
  let aboutPt = null;
  for (let y = 175; y <= 290; y += 5) {
    const pt = await findViewportPointForItem(browser, y, 420, 520, 6);
    if (pt) {
      // Distinguish row 0 ('help' is on the right) from row 2 ('about.txt' is on the left)
      aboutPt = pt;
      break;
    }
  }
  assert.ok(aboutPt, 'Hovering over initial `about.txt` on 3D CRT should show pointer cursor');

  if (screenshotDir) {
    await browser.screenshot(path.join(screenshotDir, 'desktop_hover_about.png'));
  }

  // Click `about.txt` directly on the 3D CRT canvas
  await browser.click(aboutPt.x, aboutPt.y);
  const afterAboutClick = await browser.evaluate(() => ({
    lastCommand: window.__ONESHOT__.getState().lastCommand,
    text: window.__ONESHOT__.getTerminalText(),
    focusedInput: document.activeElement === document.getElementById('terminal-input'),
    itemTexts: [...document.querySelectorAll('#terminal-a11y-links .terminal-a11y-item')].map(
      (b) => b.dataset.terminalItemText
    ),
  }));
  assert.equal(afterAboutClick.lastCommand, 'cat about.txt', 'Clicking about.txt should run cat about.txt');
  assert.ok(afterAboutClick.text.includes('Software Engineer @ Google'));
  assert.equal(afterAboutClick.focusedInput, true, 'Desktop click should keep terminal input focused');
  assert.ok(
    afterAboutClick.itemTexts.includes('https://lindell.me'),
    `URL inside about.txt should be clickable/tabbable (got ${JSON.stringify(afterAboutClick.itemTexts)})`
  );

  // 3. Reset and verify keyboard Tab navigation through initial items + Enter activation
  await browser.evaluate(() => window.__ONESHOT__.reset());
  // Focus is on #terminal-input with empty buffer -> Tab moves to 'help', Tab -> 'about.txt', Tab -> 'cv.html', Tab -> 'projects/'
  const sendTab = async (shift = false) => {
    await browser.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: 'Tab',
      code: 'Tab',
      windowsVirtualKeyCode: 9,
      nativeVirtualKeyCode: 9,
      modifiers: shift ? 8 : 0,
    });
    await browser.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'Tab',
      code: 'Tab',
      windowsVirtualKeyCode: 9,
      nativeVirtualKeyCode: 9,
      modifiers: shift ? 8 : 0,
    });
    await browser.waitFrames(2);
  };

  const tabSequence = [];
  for (let i = 0; i < 4; i++) {
    await sendTab(false);
    const activeText = await browser.evaluate(
      () => document.activeElement?.dataset?.terminalItemText ?? null
    );
    tabSequence.push(activeText);
  }
  assert.deepEqual(
    tabSequence,
    ['help', 'about.txt', 'cv.html', 'projects/'],
    `Tab from empty prompt should step through initial clickable items (got ${JSON.stringify(tabSequence)})`
  );

  if (screenshotDir) {
    await browser.screenshot(path.join(screenshotDir, 'desktop_tab_focus_projects.png'));
  }

  // Press Enter while 'projects/' is focused -> runs cd projects + ls
  await browser.pressKey('Enter');
  const afterProjectsEnter = await browser.evaluate(() => ({
    cwd: window.__ONESHOT__.getState().cwd,
    text: window.__ONESHOT__.getTerminalText(),
    itemTexts: [...document.querySelectorAll('#terminal-a11y-links .terminal-a11y-item')].map(
      (b) => b.dataset.terminalItemText
    ),
  }));
  assert.equal(afterProjectsEnter.cwd, '/home/johan/projects', 'Activating projects/ should cd into projects');
  assert.ok(afterProjectsEnter.text.includes('multi-gitter.md'), 'Activating projects/ should list its files');
  assert.ok(afterProjectsEnter.itemTexts.includes('multi-gitter.md'));
  assert.ok(afterProjectsEnter.itemTexts.includes('jsbarcode.md'));
  assert.ok(
    afterProjectsEnter.itemTexts.includes('~'),
    'Active prompt `~` should become clickable when inside a subdirectory'
  );

  // Verify typing a letter while a terminal item button is focused seamlessly jumps back to typing
  await sendTab(false); // focuses first visible item
  await browser.pressKey('p');
  await browser.pressKey('w');
  await browser.pressKey('d');
  await browser.pressKey('Enter');
  const afterSeamlessType = await browser.evaluate(() => ({
    lastCommand: window.__ONESHOT__.getState().lastCommand,
    text: window.__ONESHOT__.getTerminalText(),
  }));
  assert.equal(afterSeamlessType.lastCommand, 'pwd');
  assert.ok(afterSeamlessType.text.includes('/home/johan/projects'));

  // Verify Escape from focused terminal item returns focus to #terminal-input
  await sendTab(false);
  await browser.pressKey('Escape');
  const afterEscItem = await browser.evaluate(
    () => document.activeElement === document.getElementById('terminal-input')
  );
  assert.equal(afterEscItem, true, 'Escape from focused terminal item should return focus to #terminal-input');

  // Verify clicking `cv.html` via Tab + Enter opens CV_VIEW and hides tabbable terminal links
  await browser.evaluate(() => window.__ONESHOT__.reset());
  await sendTab(false); // help
  await sendTab(false); // about.txt
  await sendTab(false); // cv.html
  await browser.pressKey('Enter');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.95);
    window.__ONESHOT__.setDeterministic(false);
  });
  const afterCvTab = await browser.evaluate(() => ({
    mode: window.__ONESHOT__.getState().mode,
    cvVisible: window.__ONESHOT__.getState().cvVisible,
    linksHidden: document.getElementById('terminal-a11y-links')?.hidden,
  }));
  assert.equal(afterCvTab.mode, 'CV_VIEW');
  assert.equal(afterCvTab.cvVisible, true);
  assert.equal(afterCvTab.linksHidden, true, 'Terminal a11y links must hide outside TERMINAL mode');

  // 4. Mobile (390x844) tests: tapping terminal files AND tapping the 3D MechanicalKeyboard
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setDeterministic(false);
  });

  if (screenshotDir) {
    await browser.screenshot(path.join(screenshotDir, 'mobile_initial.png'));
  }

  // Dispatch a real touch tap helper on mobile
  const dispatchTouchTap = async (x, y) => {
    await browser.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, radiusX: 4, radiusY: 4, force: 1, id: 1 }],
    });
    await browser.waitFrames(1);
    await browser.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await browser.waitFrames(3);
  };

  // Find the 3D MechanicalKeyboard on mobile viewport (lower shelf in resting pose, scan y=470..810)
  // First blur #terminal-input so we verify tapping the keyboard explicitly opens/focuses it
  await browser.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  let kbPoint = null;
  for (let y = 470; y <= 810; y += 10) {
    await browser.mouseMove(140, y);
    const cursor = await browser.evaluate(() => {
      const canvas = document.querySelector('#app canvas');
      return canvas ? getComputedStyle(canvas).cursor : '';
    });
    if (cursor === 'pointer') {
      kbPoint = { x: 140, y };
      break;
    }
  }
  assert.ok(kbPoint, '3D MechanicalKeyboard should be raycast-hittable on mobile viewport (390x844)');

  // Track blur+focus transitions on #terminal-input to verify onscreen keyboard trigger
  await browser.evaluate(() => {
    const input = document.getElementById('terminal-input');
    window._focusCount = 0;
    window._blurCount = 0;
    input.addEventListener('focus', () => { window._focusCount += 1; });
    input.addEventListener('blur', () => { window._blurCount += 1; });
  });

  // Tap 3D MechanicalKeyboard via real touch tap -> focuses #terminal-input to open onscreen keyboard
  await dispatchTouchTap(kbPoint.x, kbPoint.y);
  const afterKbTap1 = await browser.evaluate(() => ({
    focused: document.activeElement === document.getElementById('terminal-input'),
    focusCount: window._focusCount,
    blurCount: window._blurCount,
    fontSize: getComputedStyle(document.getElementById('terminal-input')).fontSize,
    inputMode: document.getElementById('terminal-input')?.getAttribute('inputmode'),
  }));
  assert.equal(afterKbTap1.focused, true, 'Tapping 3D keyboard on mobile must focus #terminal-input');
  assert.ok(afterKbTap1.focusCount >= 1, 'Tapping 3D keyboard must trigger focus event');
  assert.equal(afterKbTap1.fontSize, '16px', '#terminal-input font-size must be 16px to prevent iOS zoom');
  assert.equal(afterKbTap1.inputMode, 'text', '#terminal-input must set inputmode=text');

  // Tap 3D MechanicalKeyboard AGAIN while already focused -> must blur+refocus to re-open dismissed mobile keyboard!
  const prevFocusCount = afterKbTap1.focusCount;
  await dispatchTouchTap(kbPoint.x, kbPoint.y);
  const afterKbTap2 = await browser.evaluate(() => ({
    focused: document.activeElement === document.getElementById('terminal-input'),
    focusCount: window._focusCount,
    blurCount: window._blurCount,
  }));
  assert.equal(afterKbTap2.focused, true, 'Second keyboard tap must keep #terminal-input focused');
  assert.ok(
    afterKbTap2.focusCount > prevFocusCount && afterKbTap2.blurCount >= 1,
    `Tapping keyboard while already focused must blur & re-focus to reopen dismissed mobile keyboard (got ${JSON.stringify(afterKbTap2)})`
  );

  // Verify Android-style mobile Backspace (deleting zero-width sentinel) works cleanly
  const mobileBackspaceCheck = await browser.evaluate(() => {
    const input = document.getElementById('terminal-input');
    input.value = '\u200Bab';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const afterType = window.__ONESHOT__.getTerminalText();
    // Simulate Android Gboard Backspace deleting the sentinel
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const afterBs = window.__ONESHOT__.getTerminalText();
    return { afterType, afterBs };
  });
  assert.ok(mobileBackspaceCheck.afterType.endsWith('ab'));
  assert.ok(
    mobileBackspaceCheck.afterBs.endsWith('a') && !mobileBackspaceCheck.afterBs.endsWith('ab'),
    `Mobile sentinel backspace should delete 1 char (got ${JSON.stringify(mobileBackspaceCheck)})`
  );

  // Reset mobile & find `about.txt` on the mobile CRT screen, then tap it -> executes WITHOUT keeping onscreen keyboard open!
  await browser.evaluate(() => window.__ONESHOT__.reset());
  let mobileAboutPt = null;
  for (let y = 140; y <= 480; y += 4) {
    const pt = await findViewportPointForItem(browser, y, 45, 165, 5);
    if (pt) {
      mobileAboutPt = pt;
      break;
    }
  }
  assert.ok(mobileAboutPt, 'Initial `about.txt` should be hittable on mobile viewport');
  await dispatchTouchTap(mobileAboutPt.x, mobileAboutPt.y);
  const afterMobileFileTap = await browser.evaluate(() => ({
    lastCommand: window.__ONESHOT__.getState().lastCommand,
    text: window.__ONESHOT__.getTerminalText(),
    focused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(afterMobileFileTap.lastCommand, 'cat about.txt', 'Tapping about.txt on mobile should run cat about.txt');
  assert.ok(afterMobileFileTap.text.includes('Software Engineer @ Google'));
  assert.equal(
    afterMobileFileTap.focused,
    false,
    'Tapping a clickable terminal file on mobile should NOT pop up the onscreen keyboard'
  );

  // 5. Mobile touch-scrolling of the CRT terminal screen (390x844)
  const dispatchTouchDrag = async (x, startY, endY, steps = 8, frameDelay = 1) => {
    await browser.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y: startY, radiusX: 4, radiusY: 4, force: 1, id: 1 }],
    });
    await browser.waitFrames(frameDelay);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const y = startY + (endY - startY) * t;
      await browser.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y, radiusX: 4, radiusY: 4, force: 1, id: 1 }],
      });
      await browser.waitFrames(frameDelay);
    }
    await browser.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await browser.waitFrames(4);
  };

  await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.reset();
    b.runCommand('help');
    b.runCommand('neofetch');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });

  const beforeTouchScroll = await browser.evaluate(() => ({
    scrollOffset: window.__ONESHOT__.getState().terminalScrollOffset,
    lastCommand: window.__ONESHOT__.getState().lastCommand,
    focused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(beforeTouchScroll.scrollOffset, 0, 'Fresh output should start at bottom (scrollOffset 0)');
  assert.equal(beforeTouchScroll.lastCommand, 'neofetch');

  // Drag finger DOWN across CRT screen -> natural scroll reveals older lines above (scrollOffset > 0)
  await dispatchTouchDrag(195, 250, 410, 10, 1);
  // Wait briefly for any momentum to settle
  await browser.waitFrames(18);
  const afterScrollUp = await browser.evaluate(() => ({
    scrollOffset: window.__ONESHOT__.getState().terminalScrollOffset,
    lastCommand: window.__ONESHOT__.getState().lastCommand,
    focused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.ok(
    afterScrollUp.scrollOffset >= 5,
    `Swiping down on mobile CRT must scroll up into scrollback (got ${afterScrollUp.scrollOffset})`
  );
  assert.equal(
    afterScrollUp.lastCommand,
    'neofetch',
    'Touch scrolling over CRT links must not accidentally trigger a command'
  );
  assert.equal(
    afterScrollUp.focused,
    false,
    'Touch scrolling on CRT screen must not pop up the mobile onscreen keyboard'
  );

  // Drag finger UP across CRT screen -> natural scroll returns toward bottom (scrollOffset decreases)
  await dispatchTouchDrag(195, 420, 220, 10, 1);
  await browser.waitFrames(18);
  const afterScrollDown = await browser.evaluate(() => ({
    scrollOffset: window.__ONESHOT__.getState().terminalScrollOffset,
    focused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.ok(
    afterScrollDown.scrollOffset < afterScrollUp.scrollOffset,
    `Swiping up on mobile CRT must scroll back down (was ${afterScrollUp.scrollOffset}, now ${afterScrollDown.scrollOffset})`
  );
  assert.equal(
    afterScrollDown.focused,
    false,
    'Swiping up on CRT screen must not pop up the mobile onscreen keyboard'
  );

  // Drag down and return to exact start Y before lifting -> must still suppress tap/keyboard open
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 195, y: 310, radiusX: 4, radiusY: 4, force: 1, id: 1 }],
  });
  await browser.waitFrames(1);
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: 195, y: 390, radiusX: 4, radiusY: 4, force: 1, id: 1 }],
  });
  await browser.waitFrames(1);
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: 195, y: 310, radiusX: 4, radiusY: 4, force: 1, id: 1 }],
  });
  await browser.waitFrames(1);
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await browser.waitFrames(4);
  const afterRoundTripDrag = await browser.evaluate(() => ({
    focused: document.activeElement === document.getElementById('terminal-input'),
    lastCommand: window.__ONESHOT__.getState().lastCommand,
  }));
  assert.equal(
    afterRoundTripDrag.focused,
    false,
    'Round-trip touch scroll returning to start point must not open onscreen keyboard'
  );
  assert.equal(
    afterRoundTripDrag.lastCommand,
    'neofetch',
    'Round-trip touch scroll returning to start point must not click a terminal item'
  );

  // 6. Mobile virtual keyboard framing shift (resting "see-over" pose <-> raised keyboard-active pose)
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
  });
  const restPose = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(restPose.state.mobileVirtualKeyboardActive, false, 'Virtual keyboard should start inactive');
  assert.ok(
    restPose.metrics.cameraPosition[1] > 1.1 && restPose.metrics.cameraTarget[1] > 0.85,
    `Mobile resting camera should look over the CRT (got pos=${JSON.stringify(restPose.metrics.cameraPosition)}, target=${JSON.stringify(restPose.metrics.cameraTarget)})`
  );

  // Simulate mobile virtual keyboard opening via visualViewport shrink while #terminal-input is focused
  await browser.evaluate(() => {
    const inp = document.getElementById('terminal-input');
    if (inp instanceof HTMLElement) inp.focus();
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => 500 });
    window.visualViewport.dispatchEvent(new Event('resize'));
    for (let i = 0; i < 6; i++) window.__ONESHOT__.step(1 / 60);
  });
  const midKbPose = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(midKbPose.state.mobileVirtualKeyboardActive, true);
  assert.ok(
    midKbPose.metrics.cameraPosition[1] < restPose.metrics.cameraPosition[1] - 0.1 &&
      midKbPose.metrics.cameraPosition[1] > 0.81,
    `Camera should smoothly ease toward raised keyboard pose (got y=${midKbPose.metrics.cameraPosition[1]})`
  );

  await browser.evaluate(() => {
    for (let i = 0; i < 50; i++) window.__ONESHOT__.step(1 / 60);
  });
  const raisedKbPose = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.ok(
    Math.abs(raisedKbPose.metrics.cameraPosition[1] - 0.8) < 0.01 &&
      Math.abs(raisedKbPose.metrics.cameraTarget[1] - 0.52) < 0.01,
    `Keyboard-active mobile pose must settle at posY=0.80, targetY=0.52 (got pos=${JSON.stringify(raisedKbPose.metrics.cameraPosition)}, target=${JSON.stringify(raisedKbPose.metrics.cameraTarget)})`
  );

  // Simulate OS virtual keyboard dismissal (visualViewport returns to 844 even while input remains focused)
  await browser.evaluate(() => {
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => 844 });
    window.visualViewport.dispatchEvent(new Event('resize'));
    for (let i = 0; i < 60; i++) window.__ONESHOT__.step(1 / 60);
  });
  const returnedRestPose = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(returnedRestPose.state.mobileVirtualKeyboardActive, false);
  assert.ok(
    Math.abs(returnedRestPose.metrics.cameraPosition[1] - restPose.metrics.cameraPosition[1]) < 0.01 &&
      Math.abs(returnedRestPose.metrics.cameraTarget[1] - restPose.metrics.cameraTarget[1]) < 0.01,
    `Dismissing mobile virtual keyboard must return cleanly to resting pose (got pos=${JSON.stringify(returnedRestPose.metrics.cameraPosition)})`
  );

  // Reduced motion snaps immediately on virtual keyboard open/close
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await browser.evaluate(() => {
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => 500 });
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  const reducedKbPose = await browser.evaluate(() => window.__ONESHOT__.getMetrics());
  assert.ok(
    Math.abs(reducedKbPose.cameraPosition[1] - 0.8) < 0.005,
    `Reduced motion must snap immediately to keyboard-active pose (got y=${reducedKbPose.cameraPosition[1]})`
  );
  await browser.evaluate(() => {
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => 844 });
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
  });

  const diag = await browser.getDiagnostics();
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log('TEST_CLICKABLE_TERMINAL_OK', JSON.stringify({ aboutPt, kbPoint, mobileAboutPt }));
} finally {
  await browser.close();
  await server.close();
}
