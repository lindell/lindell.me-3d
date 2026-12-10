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
      await browser.waitFrames(2);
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
      await browser.waitFrames(2);
    } else {
      await browser.pressKey(ch, { holdMs: 12 });
    }
  }
}

function rectsOverlap(a, b, minGapPx = 1) {
  return !(
    a.right + minGapPx <= b.left ||
    b.right + minGapPx <= a.left ||
    a.bottom + minGapPx <= b.top ||
    b.bottom + minGapPx <= a.top
  );
}

const CODE128_PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

function verifyRenderedCode128B(rects, totalModules, expectedText) {
  const bits = Array(totalModules).fill('0');
  for (const r of rects) {
    for (let x = r.x; x < r.x + r.w; x++) {
      assert.ok(x >= 10 && x < totalModules - 10, `Bar module ${x} encroaches into 10-module quiet zone`);
      bits[x] = '1';
    }
  }
  const body = bits.slice(10, totalModules - 10).join('');
  assert.equal(body.length, 11 * (expectedText.length + 2) + 13);

  const startBits = CODE128_PATTERNS[104]
    .split('')
    .map((w, i) => (i % 2 === 0 ? '1' : '0').repeat(Number(w)))
    .join('');
  assert.equal(body.slice(0, 11), startBits, 'Must begin with Start Code B (104)');

  let weightedSum = 104;
  for (let idx = 0; idx < expectedText.length; idx++) {
    const val = expectedText.charCodeAt(idx) - 32;
    weightedSum += (idx + 1) * val;
    const expectedBits = CODE128_PATTERNS[val]
      .split('')
      .map((w, i) => (i % 2 === 0 ? '1' : '0').repeat(Number(w)))
      .join('');
    const slice = body.slice(11 * (idx + 1), 11 * (idx + 2));
    assert.equal(slice, expectedBits, `Symbol ${idx} for '${expectedText[idx]}' mismatch`);
  }

  const checksum = weightedSum % 103;
  const checksumBits = CODE128_PATTERNS[checksum]
    .split('')
    .map((w, i) => (i % 2 === 0 ? '1' : '0').repeat(Number(w)))
    .join('');
  const checkSlice = body.slice(11 * (expectedText.length + 1), 11 * (expectedText.length + 2));
  assert.equal(checkSlice, checksumBits, `Weighted mod-103 checksum (${checksum}) mismatch`);

  const stopBits = CODE128_PATTERNS[106]
    .split('')
    .map((w, i) => (i % 2 === 0 ? '1' : '0').repeat(Number(w)))
    .join('');
  assert.equal(body.slice(-13), stopBits, 'Stop pattern (106) mismatch');
}

async function sendTab(browser, shift = false) {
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

  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
  });

  // 1. Guardrails: getViews(), clean HUD removal, `help` includes `projects` & `audio`
  const guardrails = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const helpOut = b.runCommand('help');
    return {
      views: b.getViews(),
      helpOut,
      hasHudBar: document.getElementById('hud-bar') !== null,
      hasHelpDrawer: document.getElementById('help-drawer') !== null,
    };
  });
  assert.deepEqual(guardrails.views, ['intro_start', 'terminal', 'cv_view', 'orbit']);
  assert.equal(guardrails.hasHudBar, false);
  assert.equal(guardrails.hasHelpDrawer, false);
  assert.ok(guardrails.helpOut.includes('projects'));
  assert.ok(guardrails.helpOut.includes('audio'));

  // 2. Terminal Trigger Matrix
  const triggerCommands = [
    'projects',
    'cat projects',
    'open projects',
    'cat projects/jsbarcode.md',
    'open projects/sr-restored.md',
    'cat projects/home-assistant.md',
    'open projects/multi-gitter.md',
  ];

  for (const cmd of triggerCommands) {
    const res = await browser.evaluate((c) => {
      const b = window.__ONESHOT__;
      b.reset();
      const out = b.runCommand(c);
      const immediate = b.getState();
      b.step(0.9);
      const settled = b.getState();
      const focusedCards = [...document.querySelectorAll('.project-card.is-focused-project')].map(
        (el) => el.getAttribute('data-project-card')
      );
      b.step(1.3);
      const focusedAfterWait = [...document.querySelectorAll('.project-card.is-focused-project')].length;
      return { out, immediate, settled, focusedCards, focusedAfterWait };
    }, cmd);

    assert.ok(
      res.out.includes('[PROJECTS] Opening floating projects showcase...'),
      `Command '${cmd}' should print showcase message, got '${res.out}'`
    );
    assert.equal(res.settled.mode, 'PROJECTS_VIEW', `Command '${cmd}' should enter PROJECTS_VIEW`);
    assert.equal(res.settled.projectsVisible, true, `Command '${cmd}' should show floating projects`);
    assert.equal(res.focusedAfterWait, 0, 'Focus highlight timer should clear after 1.2s');
    if (cmd.includes('sr-restored.md')) {
      assert.deepEqual(res.focusedCards, ['sr-restored']);
    }
  }

  // Non-triggering terminal commands MUST stay in TERMINAL mode
  const nonTriggers = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.reset();
    const lsProj = b.runCommand('ls projects');
    const lsState = b.getState();
    const cdProj = b.runCommand('cd projects');
    const cdState = b.getState();
    b.runCommand('cd ~');
    const rawMg = b.runCommand('cat --raw projects/multi-gitter.md');
    const rawState = b.getState();
    const grepJsb = b.runCommand('cat projects/jsbarcode.md | grep CODE128');
    const grepState = b.getState();
    return { lsProj, lsState, cdProj, cdState, rawMg, rawState, grepJsb, grepState };
  });
  assert.ok(nonTriggers.lsProj.includes('jsbarcode.md') && nonTriggers.lsProj.includes('sr-restored.md'));
  assert.ok(nonTriggers.lsProj.includes('home-assistant.md') && nonTriggers.lsProj.includes('multi-gitter.md'));
  assert.equal(nonTriggers.lsState.mode, 'TERMINAL');
  assert.equal(nonTriggers.lsState.projectsVisible, false);
  assert.equal(nonTriggers.cdState.cwd, '/home/johan/projects');
  assert.equal(nonTriggers.cdState.mode, 'TERMINAL');
  assert.ok(nonTriggers.rawMg.includes('https://github.com/lindell/multi-gitter'));
  assert.equal(nonTriggers.rawState.mode, 'TERMINAL');
  assert.ok(nonTriggers.grepJsb.includes('CODE128'));
  assert.equal(nonTriggers.grepState.mode, 'TERMINAL');

  // Real keyboard typing `projects` + Enter from TERMINAL
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setDeterministic(false);
  });
  await browser.click(640, 360);
  await typeText(browser, 'projects');
  await browser.pressKey('Enter');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
  });

  // 3. 4 Independently Floating Cards + CLOSE · ESC Bounds & Non-Overlap at 1280x720
  const desktopBounds = await browser.evaluate(() => {
    const state = window.__ONESHOT__.getState();
    const metrics = window.__ONESHOT__.getMetrics();
    const layer = document.getElementById('projects-css3d-layer');
    const mobileLayer = document.getElementById('projects-mobile-layer');
    const selectors = [
      '[data-project-card="jsbarcode"]',
      '[data-project-card="multi-gitter"]',
      '[data-project-card="sr-restored"]',
      '[data-project-card="home-assistant"]',
      '[data-action="close-projects"]',
    ];
    const items = selectors.map((sel) => {
      const matches = [...document.querySelectorAll(sel)];
      const el = matches[0];
      const r = el?.getBoundingClientRect();
      const cs = el ? getComputedStyle(el) : null;
      return {
        sel,
        count: matches.length,
        visibility: cs?.visibility,
        opacity: cs?.opacity,
        tabIndex: el?.getAttribute('tabindex'),
        rect: r
          ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }
          : null,
      };
    });
    return {
      state,
      metrics,
      desktopPointerEvents: layer ? getComputedStyle(layer).pointerEvents : null,
      mobileHidden: mobileLayer?.hidden,
      items,
    };
  });

  assert.equal(desktopBounds.state.mode, 'PROJECTS_VIEW');
  assert.equal(desktopBounds.state.projectsVisible, true);
  assert.equal(desktopBounds.desktopPointerEvents, 'auto');
  assert.equal(desktopBounds.mobileHidden, true);
  const panDx = desktopBounds.metrics.cameraTarget[0] - desktopBounds.metrics.cameraPosition[0];
  const panDz = desktopBounds.metrics.cameraTarget[2] - desktopBounds.metrics.cameraPosition[2];
  const panYawDeg = (Math.atan2(panDx, -panDz) * 180) / Math.PI;
  assert.ok(panYawDeg > 50, `Camera should genuinely rotate right (>50 deg yaw), got ${panYawDeg.toFixed(1)} deg`);
  assert.ok(desktopBounds.metrics.cameraTarget[0] > 2.0, 'Camera target should aim far right (+X)');

  for (const item of desktopBounds.items) {
    assert.equal(item.count, 1, `Expected unique element for ${item.sel}`);
    assert.equal(item.visibility, 'visible', `${item.sel} must be visible`);
    assert.equal(item.tabIndex, '0', `${item.sel} must be keyboard focusable when visible`);
    assert.ok(
      item.rect &&
        item.rect.width > 80 &&
        item.rect.height > 20 &&
        item.rect.left >= 0 &&
        item.rect.right <= 1280 &&
        item.rect.top >= 0 &&
        item.rect.bottom <= 720,
      `${item.sel} out of viewport bounds: ${JSON.stringify(item.rect)}`
    );
  }

  for (let i = 0; i < desktopBounds.items.length; i++) {
    for (let j = i + 1; j < desktopBounds.items.length; j++) {
      assert.equal(
        rectsOverlap(desktopBounds.items[i].rect, desktopBounds.items[j].rect, 4),
        false,
        `${desktopBounds.items[i].sel} and ${desktopBounds.items[j].sel} must have clear non-overlapping gap`
      );
    }
  }

  // 4. Live CODE128 Barcode Clock Deterministic Verification (`16:29:12` -> `16:29:13`)
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.setView('projects_view');
  });

  const barcodeT0 = await browser.evaluate(() => {
    const svg = document.querySelector('.barcode-clock-svg');
    const timeEl = document.querySelector('.barcode-clock-time');
    const rects = [...(svg?.querySelectorAll('rect') ?? [])].map((r) => ({
      x: Number(r.getAttribute('x')),
      w: Number(r.getAttribute('width')),
    }));
    return {
      stateClock: window.__ONESHOT__.getState().barcodeClockText,
      domClock: timeEl?.textContent?.trim(),
      viewBox: svg?.getAttribute('viewBox'),
      rects,
    };
  });

  assert.equal(barcodeT0.stateClock, '16:29:12');
  assert.equal(barcodeT0.domClock, '16:29:12');
  assert.equal(barcodeT0.viewBox, '0 0 143 44');
  assert.ok(barcodeT0.rects.length >= 20, 'Code 128B SVG must render bar rects');
  assert.equal(barcodeT0.rects[0].x, 10, 'Left quiet zone must be exactly 10 modules');
  assert.equal(barcodeT0.rects[0].w, 2, 'Start Code B begins with 2-module bar');
  const lastRectT0 = barcodeT0.rects[barcodeT0.rects.length - 1];
  assert.equal(
    lastRectT0.x + lastRectT0.w,
    133,
    'Stop pattern must terminate at module 133 (leaving 10-module right quiet zone to 143)'
  );
  verifyRenderedCode128B(barcodeT0.rects, 143, '16:29:12');

  await browser.evaluate(() => window.__ONESHOT__.step(1.0));
  const barcodeT1 = await browser.evaluate(() => {
    const svg = document.querySelector('.barcode-clock-svg');
    const timeEl = document.querySelector('.barcode-clock-time');
    const rects = [...(svg?.querySelectorAll('rect') ?? [])].map((r) => ({
      x: Number(r.getAttribute('x')),
      w: Number(r.getAttribute('width')),
    }));
    return {
      stateClock: window.__ONESHOT__.getState().barcodeClockText,
      domClock: timeEl?.textContent?.trim(),
      rects,
    };
  });

  assert.equal(barcodeT1.stateClock, '16:29:13');
  assert.equal(barcodeT1.domClock, '16:29:13');
  assert.notDeepEqual(
    barcodeT1.rects,
    barcodeT0.rects,
    'Advancing clock 16:29:12 -> 16:29:13 must mutate CODE128 bar geometry'
  );
  verifyRenderedCode128B(barcodeT1.rects, 143, '16:29:13');

  // 5. Exact Click Destinations via Real CDP Pointer Clicks (without closing PROJECTS_VIEW)
  await browser.evaluate(() => {
    window.__openedProjectUrls = [];
    window.__origWindowOpen = window.open;
    window.open = (url) => {
      window.__openedProjectUrls.push(String(url));
      return null;
    };
  });

  await browser.clickSelector('[data-project-card="jsbarcode"]');
  await browser.clickSelector('[data-project-card="multi-gitter"]');
  await browser.clickSelector('[data-project-card="sr-restored"]');
  await browser.clickSelector('[data-project-link="svt-play"]');
  await browser.clickSelector('[data-project-link="tv4-play"]');

  // Click Home Assistant card body (upper area clear of the two bottom pills)
  const haHeaderPt = await browser.evaluate(() => {
    const el = document.querySelector('[data-project-card="home-assistant"]');
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + r.width * 0.5), y: Math.round(r.top + 28) };
  });
  await browser.click(haHeaderPt.x, haHeaderPt.y);

  const clickCheck = await browser.evaluate(() => {
    const urls = [...window.__openedProjectUrls];
    window.open = window.__origWindowOpen;
    return {
      urls,
      state: window.__ONESHOT__.getState(),
    };
  });
  assert.deepEqual(clickCheck.urls, [
    'https://github.com/lindell/JsBarcode',
    'https://github.com/lindell/multi-gitter',
    'https://github.com/lindell/sr-restored',
    'https://github.com/lindell/home-assistant-svt-play',
    'https://github.com/lindell/home-assistant-tv4-play',
    'https://github.com/lindell/home-assistant-svt-play',
  ]);
  assert.equal(
    clickCheck.state.mode,
    'PROJECTS_VIEW',
    'Clicking project cards/pills must stop propagation and keep PROJECTS_VIEW open'
  );

  // 5b. Keyboard Accessibility & Focus Hygiene (Tab / Shift+Tab / Enter / Space / :focus-visible / aria-hidden)
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setDeterministic(false);
  });

  const inactiveA11y = await browser.evaluate(() => {
    const desktopLayer = document.getElementById('projects-css3d-layer');
    const mobileLayer = document.getElementById('projects-mobile-layer');
    const a11yLinks = document.getElementById('terminal-a11y-links');
    const interactive = [
      document.querySelector('[data-project-card="jsbarcode"]'),
      document.querySelector('[data-project-card="multi-gitter"]'),
      document.querySelector('[data-project-card="sr-restored"]'),
      document.querySelector('[data-project-card="home-assistant"]'),
      document.querySelector('[data-project-link="svt-play"]'),
      document.querySelector('[data-project-link="tv4-play"]'),
      document.querySelector('[data-action="close-projects"]'),
    ];
    return {
      desktopAriaHidden: desktopLayer?.getAttribute('aria-hidden'),
      desktopPE: desktopLayer ? getComputedStyle(desktopLayer).pointerEvents : null,
      mobileAriaHidden: mobileLayer?.getAttribute('aria-hidden'),
      mobileHidden: mobileLayer?.hidden,
      a11yHidden: a11yLinks?.hidden,
      a11yAriaHidden: a11yLinks?.getAttribute('aria-hidden'),
      tabIndices: interactive.map((el) => el?.getAttribute('tabindex')),
      ariaHiddens: interactive.map((el) => el?.getAttribute('aria-hidden')),
    };
  });
  assert.equal(inactiveA11y.desktopAriaHidden, 'true');
  assert.equal(inactiveA11y.desktopPE, 'none');
  assert.equal(inactiveA11y.mobileAriaHidden, 'true');
  assert.equal(inactiveA11y.mobileHidden, true);
  assert.equal(inactiveA11y.a11yHidden, false, '#terminal-a11y-links must remain active in TERMINAL');
  assert.equal(inactiveA11y.a11yAriaHidden, 'false');
  assert.deepEqual(inactiveA11y.tabIndices, ['-1', '-1', '-1', '-1', '-1', '-1', '-1']);
  assert.deepEqual(inactiveA11y.ariaHiddens, ['true', 'true', 'true', 'true', 'true', 'true', 'true']);

  await browser.evaluate(() => {
    window.__ONESHOT__.setView('projects_view');
    window.__ONESHOT__.setDeterministic(false);
    window.__kbOpenedUrls = [];
    window.__origKbOpen = window.open;
    window.open = (url) => {
      window.__kbOpenedUrls.push(String(url));
      return null;
    };
  });

  const activeA11y = await browser.evaluate(() => {
    const a11yLinks = document.getElementById('terminal-a11y-links');
    const desktopLayer = document.getElementById('projects-css3d-layer');
    const interactive = [
      document.querySelector('[data-project-card="jsbarcode"]'),
      document.querySelector('[data-project-card="multi-gitter"]'),
      document.querySelector('[data-project-card="sr-restored"]'),
      document.querySelector('[data-project-card="home-assistant"]'),
      document.querySelector('[data-project-link="svt-play"]'),
      document.querySelector('[data-project-link="tv4-play"]'),
      document.querySelector('[data-action="close-projects"]'),
    ];
    return {
      a11yHidden: a11yLinks?.hidden,
      a11yAriaHidden: a11yLinks?.getAttribute('aria-hidden'),
      desktopAriaHidden: desktopLayer?.getAttribute('aria-hidden'),
      tabIndices: interactive.map((el) => el?.getAttribute('tabindex')),
      ariaHiddens: interactive.map((el) => el?.getAttribute('aria-hidden')),
    };
  });
  assert.equal(activeA11y.a11yHidden, true, '#terminal-a11y-links must hide in PROJECTS_VIEW');
  assert.equal(activeA11y.a11yAriaHidden, 'true');
  assert.equal(activeA11y.desktopAriaHidden, 'false');
  assert.deepEqual(activeA11y.tabIndices, ['0', '0', '0', '0', '0', '0', '0']);
  assert.deepEqual(activeA11y.ariaHiddens, [null, null, null, null, null, null, null]);

  // Tab through HUD + all 7 interactive elements inside PROJECTS_VIEW
  const visitedIds = [];
  let focusVisibleMintOk = false;
  for (let i = 0; i < 12; i++) {
    await sendTab(browser, false);
    const info = await browser.evaluate(() => {
      const el = document.activeElement;
      if (!el) return null;
      const cs = getComputedStyle(el);
      return {
        id: el.id || el.getAttribute('data-project-link') || el.getAttribute('data-action') || '',
        matchesFocusVisible: el.matches(':focus-visible'),
        outlineColor: cs.outlineColor,
        outlineStyle: cs.outlineStyle,
      };
    });
    if (info?.id) {
      visitedIds.push(info.id);
      if (info.id === 'project-card-jsbarcode') {
        focusVisibleMintOk =
          info.matchesFocusVisible &&
          info.outlineStyle === 'solid' &&
          info.outlineColor === 'rgb(108, 255, 204)';
        await browser.pressKey('Enter');
      } else if (info.id === 'tv4-play') {
        await browser.pressKey('Space');
      }
    }
    if (visitedIds.includes('projects-close-pill')) break;
  }

  for (const expectedId of [
    'project-card-jsbarcode',
    'project-card-multi-gitter',
    'project-card-sr-restored',
    'project-card-home-assistant',
    'svt-play',
    'tv4-play',
    'projects-close-pill',
  ]) {
    assert.ok(visitedIds.includes(expectedId), `Tab order must reach ${expectedId}; visited=${JSON.stringify(visitedIds)}`);
  }
  assert.equal(focusVisibleMintOk, true, 'Focused project card must display crisp mint :focus-visible outline');

  // Shift+Tab backwards from close pill to tv4-play
  await sendTab(browser, true);
  const shiftTabTarget = await browser.evaluate(
    () => document.activeElement?.getAttribute('data-project-link') ?? null
  );
  assert.equal(shiftTabTarget, 'tv4-play', 'Shift+Tab from CLOSE · ESC should focus TV4 Play pill');

  // Tab forward back to CLOSE · ESC and activate via Space
  await sendTab(browser, false);
  const backOnClose = await browser.evaluate(() => document.activeElement?.id);
  assert.equal(backOnClose, 'projects-close-pill');
  await browser.pressKey('Space');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
  });

  const kbAfterClose = await browser.evaluate(() => {
    const urls = [...window.__kbOpenedUrls];
    window.open = window.__origKbOpen;
    return {
      urls,
      state: window.__ONESHOT__.getState(),
      inputFocused: document.activeElement === document.getElementById('terminal-input'),
    };
  });
  assert.deepEqual(kbAfterClose.urls, [
    'https://github.com/lindell/JsBarcode',
    'https://github.com/lindell/home-assistant-tv4-play',
  ]);
  assert.equal(kbAfterClose.state.mode, 'TERMINAL');
  assert.equal(kbAfterClose.inputFocused, true, 'Closing via Space on CLOSE · ESC must restore focus to #terminal-input');

  // 5c. Clicking a `.md` file inside `~/projects/` on the 3D CRT screen (`cd projects` + `ls` -> click `.md`)
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('cd projects');
    window.__ONESHOT__.runCommand('ls');
    window.__ONESHOT__.setDeterministic(false);
  });
  let crtMdPt = null;
  for (let y = 295; y <= 385; y += 5) {
    for (let x = 430; x <= 620; x += 10) {
      await browser.mouseMove(x, y);
      const isPtr = await browser.evaluate(() => {
        const canvas = document.querySelector('#app canvas');
        return canvas ? getComputedStyle(canvas).cursor === 'pointer' : false;
      });
      if (isPtr) {
        crtMdPt = { x, y };
        break;
      }
    }
    if (crtMdPt) break;
  }
  assert.ok(crtMdPt, 'Listed .md file inside ~/projects/ should be clickable on the 3D CRT screen');
  await browser.click(crtMdPt.x, crtMdPt.y);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
  });
  const afterCrtMdClick = await browser.evaluate(() => {
    const state = window.__ONESHOT__.getState();
    const focused = [...document.querySelectorAll('.project-card.is-focused-project')].map((el) =>
      el.getAttribute('data-project-card')
    );
    const visibleCards = [...document.querySelectorAll('.project-card')].filter(
      (el) => getComputedStyle(el).visibility === 'visible'
    ).length;
    window.__ONESHOT__.step(1.25);
    const focusedAfter = document.querySelectorAll('.project-card.is-focused-project').length;
    return { state, focused, visibleCards, focusedAfter };
  });
  assert.equal(afterCrtMdClick.state.mode, 'PROJECTS_VIEW');
  assert.equal(afterCrtMdClick.state.projectsVisible, true);
  assert.ok(afterCrtMdClick.state.lastCommand.startsWith('cat ') && afterCrtMdClick.state.lastCommand.endsWith('.md'));
  assert.equal(afterCrtMdClick.focused.length, 1, 'Clicking a .md file on CRT should apply .is-focused-project');
  assert.equal(afterCrtMdClick.visibleCards, 4, 'All 4 cards must remain visible when one card is focused');
  assert.equal(afterCrtMdClick.focusedAfter, 0, '.is-focused-project pulse must clear after 1.2s');

  // 6. Dismissal & Mode Transitions
  // 6a. Escape dismisses PROJECTS_VIEW and restores focus to #terminal-input
  await browser.evaluate(() => window.__ONESHOT__.setDeterministic(false));
  await browser.pressKey('Escape');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
  });
  const afterEsc = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    inputFocused: document.activeElement === document.getElementById('terminal-input'),
    layerPE: getComputedStyle(document.getElementById('projects-css3d-layer')).pointerEvents,
    cardTabIndex: document.querySelector('[data-project-card="jsbarcode"]')?.getAttribute('tabindex'),
  }));
  assert.equal(afterEsc.state.mode, 'TERMINAL');
  assert.equal(afterEsc.state.projectsVisible, false);
  assert.equal(afterEsc.inputFocused, true);
  assert.equal(afterEsc.layerPE, 'none');
  assert.equal(afterEsc.cardTabIndex, '-1');

  // 6b. CLOSE · ESC pill click dismisses PROJECTS_VIEW
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('projects_view');
    window.__ONESHOT__.setDeterministic(false);
  });
  await browser.clickSelector('[data-action="close-projects"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'TERMINAL');

  // 6c. Backdrop click outside cards dismisses PROJECTS_VIEW
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('projects_view');
    window.__ONESHOT__.setDeterministic(false);
  });
  await browser.click(70, 360);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'TERMINAL');

  // 6d. `projects` command opens PROJECTS_VIEW from TERMINAL, ORBIT, and CV_VIEW
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('projects');
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'PROJECTS_VIEW');

  // `look` exits PROJECTS_VIEW cleanly into ORBIT
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('look');
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  const orbitFromProjects = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(orbitFromProjects.mode, 'ORBIT');
  assert.equal(orbitFromProjects.projectsVisible, false);

  // `projects` command from ORBIT
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('projects');
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'PROJECTS_VIEW');

  // `projects` command from CV_VIEW
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('cv_view');
    window.__ONESHOT__.runCommand('projects');
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
  });
  const fromCv = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(fromCv.mode, 'PROJECTS_VIEW');
  assert.equal(fromCv.projectsVisible, true);
  assert.equal(fromCv.cvVisible, false);

  // `cat /tmp/secrets.txt` from PROJECTS_VIEW hides PROJECTS_VIEW immediately
  const trapFromProjects = await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    return {
      state: window.__ONESHOT__.getState(),
      desktopPE: getComputedStyle(document.getElementById('projects-css3d-layer')).pointerEvents,
      desktopAria: document.getElementById('projects-css3d-layer')?.getAttribute('aria-hidden'),
    };
  });
  assert.equal(trapFromProjects.state.mode, 'SECRETS_TRAP');
  assert.equal(trapFromProjects.state.projectsVisible, false);
  assert.equal(trapFromProjects.desktopPE, 'none');
  assert.equal(trapFromProjects.desktopAria, 'true');

  // Rapid mode transitions + live palette/CRT changes while PROJECTS_VIEW is open
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('projects');
    window.__ONESHOT__.step(0.2);
    window.__ONESHOT__.runCommand('cat cv.html');
    window.__ONESHOT__.step(0.15);
    window.__ONESHOT__.runCommand('projects');
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.runCommand('palette midnight');
    window.__ONESHOT__.step(0.4);
    window.__ONESHOT__.runCommand('palette sunset');
    window.__ONESHOT__.step(0.4);
    window.__ONESHOT__.runCommand('crt low');
  });
  const liveThemeInProjects = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(liveThemeInProjects.state.mode, 'PROJECTS_VIEW');
  assert.equal(liveThemeInProjects.state.projectsVisible, true);
  assert.equal(liveThemeInProjects.state.cvVisible, false);
  assert.equal(liveThemeInProjects.state.palette, 'sunset');
  assert.equal(liveThemeInProjects.state.crtPreset, 'low');
  assert.equal(liveThemeInProjects.metrics.renderWidth, 320);

  // prefers-reduced-motion: reduce reveals/dismisses instantaneously and disables bob/sway
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  const reducedCheck = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.setDeterministic(true);
    b.reset();
    b.runCommand('projects');
    const stateOpen = b.getState();
    const card = document.querySelector('[data-project-card="jsbarcode"]');
    const slot = card?.parentElement;
    const opacityImmediate = slot ? getComputedStyle(slot).opacity : null;
    const rectT0 = card?.getBoundingClientRect();
    b.step(0.75);
    const rectT1 = card?.getBoundingClientRect();
    b.step(0.25);
    const clockAfter1s = b.getState().barcodeClockText;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const stateClosed = b.getState();
    const opacityClosedImmediate = slot ? getComputedStyle(slot).opacity : null;
    return {
      stateOpen,
      opacityImmediate,
      rectT0: rectT0 ? { left: rectT0.left, top: rectT0.top } : null,
      rectT1: rectT1 ? { left: rectT1.left, top: rectT1.top } : null,
      clockAfter1s,
      stateClosed,
      opacityClosedImmediate,
    };
  });
  assert.equal(reducedCheck.stateOpen.mode, 'PROJECTS_VIEW');
  assert.equal(reducedCheck.stateOpen.projectsVisible, true);
  assert.equal(reducedCheck.opacityImmediate, '1', 'Reduced motion must reveal cards instantaneously');
  assert.deepEqual(reducedCheck.rectT1, reducedCheck.rectT0, 'Reduced motion must disable bob/sway');
  assert.equal(reducedCheck.clockAfter1s, '16:29:13', 'Barcode clock must still tick under reduced motion');
  assert.equal(reducedCheck.stateClosed.mode, 'TERMINAL');
  assert.equal(reducedCheck.stateClosed.projectsVisible, false);
  assert.equal(reducedCheck.opacityClosedImmediate, '0', 'Reduced motion must dismiss cards instantaneously');
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
  });

  // 7. Resize Desktop <-> Mobile while PROJECTS_VIEW is open & closed + Mobile Layout
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setView('projects_view');
  });
  // Resize Desktop -> Mobile WHILE OPEN
  await browser.setViewport(390, 844, 2, true);
  const resizedOpenMobile = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
    mobileHidden: document.getElementById('projects-mobile-layer')?.hidden,
    css3dDisplay: getComputedStyle(document.getElementById('projects-css3d-layer')).display,
    mobileInCss3d: Boolean(
      document.getElementById('projects-css3d-layer')?.contains(
        document.getElementById('projects-mobile-layer')
      )
    ),
    desktopSlotDisplays: [...document.querySelectorAll('.projects-css3d-slot')].map(
      (el) => getComputedStyle(el).display
    ),
    cardCount: document.querySelectorAll('[data-project-card]').length,
  }));
  assert.equal(resizedOpenMobile.state.mode, 'PROJECTS_VIEW');
  assert.equal(resizedOpenMobile.overflowX, false);
  assert.equal(resizedOpenMobile.mobileHidden, false);
  assert.notEqual(resizedOpenMobile.css3dDisplay, 'none');
  assert.equal(resizedOpenMobile.mobileInCss3d, true);
  assert.ok(resizedOpenMobile.desktopSlotDisplays.every((d) => d === 'none'));
  assert.equal(resizedOpenMobile.cardCount, 4, 'Must not duplicate card DOM nodes across resize');

  // Resize Mobile -> Desktop WHILE OPEN
  await browser.setViewport(1280, 720, 1, false);
  const resizedOpenDesktop = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
    mobileHidden: document.getElementById('projects-mobile-layer')?.hidden,
    desktopPE: getComputedStyle(document.getElementById('projects-css3d-layer')).pointerEvents,
    cardCount: document.querySelectorAll('[data-project-card]').length,
  }));
  assert.equal(resizedOpenDesktop.state.mode, 'PROJECTS_VIEW');
  assert.equal(resizedOpenDesktop.overflowX, false);
  assert.equal(resizedOpenDesktop.mobileHidden, true);
  assert.equal(resizedOpenDesktop.desktopPE, 'auto');
  assert.equal(resizedOpenDesktop.cardCount, 4);

  // Resize Desktop -> Mobile -> Desktop WHILE CLOSED
  await browser.evaluate(() => window.__ONESHOT__.setView('terminal'));
  await browser.setViewport(390, 844, 2, true);
  await browser.setViewport(1280, 720, 1, false);
  const resizedClosedCheck = await browser.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
    desktopPE: getComputedStyle(document.getElementById('projects-css3d-layer')).pointerEvents,
    mobileHidden: document.getElementById('projects-mobile-layer')?.hidden,
    cardTabIndex: document.querySelector('[data-project-card="jsbarcode"]')?.getAttribute('tabindex'),
  }));
  assert.equal(resizedClosedCheck.overflowX, false);
  assert.equal(resizedClosedCheck.desktopPE, 'none');
  assert.equal(resizedClosedCheck.mobileHidden, true);
  assert.equal(resizedClosedCheck.cardTabIndex, '-1');

  // 7b. Mobile Portrait (390x844) Layout & Zero Horizontal Overflow
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setView('projects_view');
  });

  const mobileState = await browser.evaluate(() => {
    const layer = document.getElementById('projects-mobile-layer');
    const css3dLayer = document.getElementById('projects-css3d-layer');
    const cards = [...document.querySelectorAll('#projects-mobile-layer [data-project-card]')];
    const closePill = document.querySelector('#projects-mobile-layer [data-action="close-projects"]');
    const svg = document.querySelector('#projects-mobile-layer .barcode-clock-svg');
    return {
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      layerHidden: layer?.hidden,
      css3dDisplay: css3dLayer ? getComputedStyle(css3dLayer).display : null,
      mobileInCss3d: Boolean(css3dLayer && layer && css3dLayer.contains(layer)),
      cardRects: cards.map((c) => {
        const r = c.getBoundingClientRect();
        return {
          id: c.getAttribute('data-project-card'),
          left: r.left,
          right: r.right,
          width: r.width,
          top: r.top,
          bottom: r.bottom,
        };
      }),
      closeRect: closePill
        ? (() => {
            const r = closePill.getBoundingClientRect();
            return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
          })()
        : null,
      svgWidth: svg ? svg.getBoundingClientRect().width : 0,
      scrollHeight: layer ? layer.scrollHeight : 0,
    };
  });

  assert.equal(mobileState.overflowX, false, 'Mobile PROJECTS_VIEW must have zero horizontal overflow');
  assert.equal(mobileState.layerHidden, false);
  assert.notEqual(mobileState.css3dDisplay, 'none');
  assert.equal(mobileState.mobileInCss3d, true, 'Mobile projects stack must render inside CSS3D space');
  assert.equal(mobileState.cardRects.length, 4);
  assert.ok(mobileState.svgWidth > 180 && mobileState.svgWidth < 340);
  for (const r of mobileState.cardRects) {
    assert.ok(r.left >= 0 && r.right <= 390 && r.width > 260, `Mobile card bounds invalid: ${JSON.stringify(r)}`);
  }
  assert.ok(mobileState.closeRect && mobileState.closeRect.left >= 0 && mobileState.closeRect.right <= 390);

  // Verify mobile projects physically pan in from the right in 3D space (not fading over center)
  const mobileSpatialPan = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const layer = document.getElementById('projects-mobile-layer');
    const card = document.querySelector('#projects-mobile-layer [data-project-card="jsbarcode"]');
    b.reset();
    b.runCommand('projects');
    b.step(0.2);
    const earlyOpen = {
      cardLeft: card.getBoundingClientRect().left,
      opacity: Number(getComputedStyle(layer).opacity),
    };
    b.step(0.32); // t = 0.52s
    const midOpen = {
      cardLeft: card.getBoundingClientRect().left,
      opacity: Number(getComputedStyle(layer).opacity),
    };
    b.step(0.38); // t = 0.90s
    const settled = {
      cardLeft: card.getBoundingClientRect().left,
      opacity: Number(getComputedStyle(layer).opacity),
    };
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    b.step(0.3);
    const midClose = {
      cardLeft: card.getBoundingClientRect().left,
      opacity: Number(getComputedStyle(layer).opacity),
    };
    b.step(0.6); // t = 0.90s after close
    const closed = {
      hidden: layer.hidden,
      opacity: Number(getComputedStyle(layer).opacity),
    };
    b.setView('projects_view');
    return { earlyOpen, midOpen, settled, midClose, closed };
  });
  assert.ok(
    mobileSpatialPan.earlyOpen.cardLeft > 390 && mobileSpatialPan.earlyOpen.opacity > 0.95,
    `Mobile projects should be off-screen to the right and already opaque at t=0.20s: ${JSON.stringify(mobileSpatialPan.earlyOpen)}`
  );
  assert.ok(
    mobileSpatialPan.midOpen.cardLeft > mobileSpatialPan.settled.cardLeft + 80 &&
      mobileSpatialPan.midOpen.cardLeft < 390,
    `Mobile projects should glide in from the right mid-pan: ${JSON.stringify(mobileSpatialPan)}`
  );
  assert.ok(
    mobileSpatialPan.midClose.cardLeft > mobileSpatialPan.settled.cardLeft + 80 &&
      mobileSpatialPan.midClose.opacity > 0.95,
    `Mobile projects should stay solid while sweeping off to the right on close: ${JSON.stringify(mobileSpatialPan.midClose)}`
  );
  assert.equal(mobileSpatialPan.closed.hidden, true);
  assert.equal(mobileSpatialPan.closed.opacity, 0);

  // Scroll to bottom on mobile and tap CLOSE · ESC
  await browser.evaluate(() => {
    const layer = document.getElementById('projects-mobile-layer');
    if (layer) layer.scrollTop = layer.scrollHeight;
  });
  await browser.clickSelector('[data-action="close-projects"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.step(0.9);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'TERMINAL');

  // 7b. Subtle vertical bob & mouse-movement parallax on PROJECTS_VIEW and CV_VIEW
  await browser.setViewport(1280, 720, 1, false);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setView('projects_view');
  });

  // Measure vertical bob amplitude over a full 3.0s harmonic cycle (should stay subtle <= 6px peak-to-peak)
  const bobRange = await browser.evaluate(() => {
    const card = document.querySelector('[data-project-card="jsbarcode"]');
    const ys = [];
    for (let i = 0; i <= 12; i++) {
      if (i > 0) window.__ONESHOT__.step(0.25);
      ys.push(card.getBoundingClientRect().top);
    }
    return { min: Math.min(...ys), max: Math.max(...ys), span: Math.max(...ys) - Math.min(...ys) };
  });
  assert.ok(
    bobRange.span > 0.5 && bobRange.span <= 6.5,
    `Project card vertical bob should be subtle (>0.5px and <=6.5px), got ${JSON.stringify(bobRange)}`
  );

  // Mouse-movement parallax shift in PROJECTS_VIEW
  await browser.mouseMove(120, 100);
  await browser.evaluate(() => {
    for (let i = 0; i < 6; i++) window.__ONESHOT__.step(0.1);
  });
  const projLeftTop = await browser.evaluate(() => {
    const r = document.querySelector('[data-project-card="jsbarcode"]').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });

  await browser.mouseMove(1160, 620);
  await browser.evaluate(() => {
    for (let i = 0; i < 6; i++) window.__ONESHOT__.step(0.1);
  });
  const projRightBottom = await browser.evaluate(() => {
    const r = document.querySelector('[data-project-card="jsbarcode"]').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  const projDeltaX = Math.abs(projRightBottom.x - projLeftTop.x);
  const projDeltaY = Math.abs(projRightBottom.y - projLeftTop.y);
  assert.ok(
    projDeltaX > 4 && projDeltaX < 45 && projDeltaY > 2 && projDeltaY < 40,
    `PROJECTS_VIEW should shift subtly with mouse movement (dx=${projDeltaX.toFixed(2)}, dy=${projDeltaY.toFixed(2)})`
  );

  // Mouse-movement parallax shift in CV_VIEW
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.setView('cv_view');
  });
  await browser.mouseMove(120, 100);
  await browser.evaluate(() => {
    for (let i = 0; i < 6; i++) window.__ONESHOT__.step(0.1);
  });
  const cvLeftTop = await browser.evaluate(() => {
    const r = document.getElementById('cv-floating-frame').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });

  await browser.mouseMove(1160, 620);
  await browser.evaluate(() => {
    for (let i = 0; i < 6; i++) window.__ONESHOT__.step(0.1);
  });
  const cvRightBottom = await browser.evaluate(() => {
    const r = document.getElementById('cv-floating-frame').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  const cvDeltaX = Math.abs(cvRightBottom.x - cvLeftTop.x);
  const cvDeltaY = Math.abs(cvRightBottom.y - cvLeftTop.y);
  assert.ok(
    cvDeltaX > 4 && cvDeltaX < 45 && cvDeltaY > 2 && cvDeltaY < 45,
    `CV_VIEW should shift subtly with mouse movement (dx=${cvDeltaX.toFixed(2)}, dy=${cvDeltaY.toFixed(2)})`
  );

  // 8. GPU Memory Leak Check across repeated PROJECTS_VIEW open/close/reset cycles
  const leakCheck = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.setDeterministic(true);
    b.reset();
    const base = b.getMetrics();
    for (let i = 0; i < 4; i++) {
      b.runCommand('projects');
      b.step(0.9);
      b.step(1.1);
      b.setView('terminal');
      b.setView('projects_view');
      b.step(0.5);
      b.reset();
    }
    const final = b.getMetrics();
    return { base, final };
  });
  assert.equal(leakCheck.final.geometries, leakCheck.base.geometries, 'No geometry leaks across PROJECTS_VIEW cycles');
  assert.equal(leakCheck.final.textures, leakCheck.base.textures, 'No texture leaks across PROJECTS_VIEW cycles');
  assert.equal(leakCheck.final.programs, leakCheck.base.programs, 'No program leaks across PROJECTS_VIEW cycles');

  const diag = await browser.getDiagnostics();
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log('TEST_FEAT_002_PROJECTS_SHOWCASE_OK');
} finally {
  await browser.close();
  await server.close();
}
