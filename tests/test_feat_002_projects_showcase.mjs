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

  // 1. Guardrails: getViews(), HelpDrawer 12 chips + 4th chip = 'projects', setView('projects_view')
  const guardrails = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const chips = [...document.querySelectorAll('#help-drawer .help-chip')].map((el) => ({
      cmd: el.getAttribute('data-cmd'),
      label: el.querySelector('.help-chip-cmd')?.textContent?.trim(),
      hint: el.querySelector('.help-chip-hint')?.textContent?.trim(),
    }));
    return {
      views: b.getViews(),
      chips,
    };
  });
  assert.deepEqual(guardrails.views, ['intro_start', 'terminal', 'cv_view', 'orbit']);
  assert.equal(guardrails.chips.length, 12);
  assert.deepEqual(guardrails.chips[3], {
    cmd: 'projects',
    label: 'projects',
    hint: 'float projects',
  });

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
  assert.ok(desktopBounds.metrics.cameraPosition[0] > 1.3, 'Camera should pan 90 deg right (+X)');
  assert.ok(desktopBounds.metrics.cameraTarget[0] > 1.5, 'Camera target should aim right (+X)');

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

  // 6d. [HELP] chip `projects` opens PROJECTS_VIEW from TERMINAL, ORBIT, and CV_VIEW
  await browser.evaluate(() => window.__ONESHOT__.setDeterministic(false));
  await browser.clickSelector('[data-action="help"]');
  await browser.clickSelector('#help-drawer [data-cmd="projects"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'PROJECTS_VIEW');

  // [LOOK AROUND] exits PROJECTS_VIEW cleanly into ORBIT
  await browser.clickSelector('[data-action="orbit"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  const orbitFromProjects = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(orbitFromProjects.mode, 'ORBIT');
  assert.equal(orbitFromProjects.projectsVisible, false);

  // [HELP] chip `projects` from ORBIT
  await browser.clickSelector('[data-action="help"]');
  await browser.clickSelector('#help-drawer [data-cmd="projects"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'PROJECTS_VIEW');

  // [HELP] chip `projects` from CV_VIEW
  await browser.evaluate(() => window.__ONESHOT__.setView('cv_view'));
  await browser.clickSelector('[data-action="help"]');
  await browser.clickSelector('#help-drawer [data-cmd="projects"]');
  await browser.evaluate(() => {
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
    return window.__ONESHOT__.getState();
  });
  assert.equal(trapFromProjects.mode, 'SECRETS_TRAP');
  assert.equal(trapFromProjects.projectsVisible, false);

  // prefers-reduced-motion: reduce snaps cleanly
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  const reducedCheck = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.reset();
    b.runCommand('projects');
    return b.getState();
  });
  assert.equal(reducedCheck.mode, 'PROJECTS_VIEW');
  assert.equal(reducedCheck.projectsVisible, true);
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
  });

  // 7. Mobile Portrait (390x844) Layout & Zero Horizontal Overflow
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setView('projects_view');
  });

  const mobileState = await browser.evaluate(() => {
    const layer = document.getElementById('projects-mobile-layer');
    const desktopLayer = document.getElementById('projects-css3d-layer');
    const cards = [...document.querySelectorAll('#projects-mobile-layer [data-project-card]')];
    const closePill = document.querySelector('#projects-mobile-layer [data-action="close-projects"]');
    const svg = document.querySelector('#projects-mobile-layer .barcode-clock-svg');
    return {
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      layerHidden: layer?.hidden,
      desktopDisplay: desktopLayer ? getComputedStyle(desktopLayer).display : null,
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
  assert.equal(mobileState.desktopDisplay, 'none');
  assert.equal(mobileState.cardRects.length, 4);
  assert.ok(mobileState.svgWidth > 180 && mobileState.svgWidth < 340);
  for (const r of mobileState.cardRects) {
    assert.ok(r.left >= 0 && r.right <= 390 && r.width > 260, `Mobile card bounds invalid: ${JSON.stringify(r)}`);
  }
  assert.ok(mobileState.closeRect && mobileState.closeRect.left >= 0 && mobileState.closeRect.right <= 390);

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

  // 8. GPU Memory Leak Check across repeated PROJECTS_VIEW open/close/reset cycles
  await browser.setViewport(1280, 720, 1, false);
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
