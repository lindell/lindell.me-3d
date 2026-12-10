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
      await browser.waitFrames(1);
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
      await browser.waitFrames(1);
    } else if (ch === '-') {
      await browser.send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: '-',
        code: 'Minus',
        windowsVirtualKeyCode: 189,
        nativeVirtualKeyCode: 189,
        text: '-',
      });
      await browser.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: '-',
        code: 'Minus',
        windowsVirtualKeyCode: 189,
        nativeVirtualKeyCode: 189,
      });
      await browser.waitFrames(1);
    } else {
      await browser.pressKey(ch, { holdMs: 10 });
    }
  }
}

async function getActiveSummary(browser) {
  return browser.evaluate(() => {
    const el = document.activeElement;
    if (!el) return null;
    const cs = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return {
      tag: el.tagName,
      id: el.id || '',
      className: typeof el.className === 'string' ? el.className : '',
      action: el.getAttribute('data-action') || '',
      projectCard: el.getAttribute('data-project-card') || '',
      projectLink: el.getAttribute('data-project-link') || '',
      terminalText: el.getAttribute('data-terminal-item-text') || '',
      text: el.textContent?.trim() || '',
      ariaLabel: el.getAttribute('aria-label') || '',
      ariaDescribedBy: el.getAttribute('aria-describedby') || '',
      matchesFocusVisible: el.matches(':focus-visible'),
      outlineStyle: cs.outlineStyle,
      outlineColor: cs.outlineColor,
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  });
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
    window.__ONESHOT__.step(1.4);
    window.__ONESHOT__.setDeterministic(false);
  });

  // 1. Semantic landmarks, loading overlay ARIA, and DOM tab order
  const landmarks = await browser.evaluate(() => {
    const app = document.getElementById('app');
    const canvas = app?.querySelector('canvas');
    const h1 = document.querySelector('#ui-overlay h1');
    const loadingOverlay = document.getElementById('loading-overlay');
    const loadingProgress = document.getElementById('loading-progress');
    const input = document.getElementById('terminal-input');
    const hint = document.getElementById('terminal-a11y-hint');
    const links = document.getElementById('terminal-a11y-links');
    const speaker = document.getElementById('speaker-a11y-toggle');
    const orbitReturn = document.getElementById('orbit-a11y-return');
    const outputLog = document.getElementById('terminal-a11y-output');
    const statusEl = document.getElementById('scene-a11y-status');
    const warningLayer = document.getElementById('secrets-warning-layer');
    const warningCanvas = document.getElementById('secrets-warning-canvas');
    const uiChildren = [...(document.getElementById('ui-overlay')?.children ?? [])].map((c) => c.id || c.tagName);

    return {
      appTag: app?.tagName,
      appLabel: app?.getAttribute('aria-label'),
      canvasAriaHidden: canvas?.getAttribute('aria-hidden'),
      h1Text: h1?.textContent?.trim(),
      loadingAriaHidden: loadingOverlay?.getAttribute('aria-hidden'),
      progressRole: loadingProgress?.getAttribute('role'),
      progressNow: loadingProgress?.getAttribute('aria-valuenow'),
      inputDescribedBy: input?.getAttribute('aria-describedby'),
      hintText: hint?.textContent?.trim(),
      linksBeforeInput: links && input ? Boolean(links.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING) : false,
      inputBeforeSpeaker: input && speaker ? Boolean(input.compareDocumentPosition(speaker) & Node.DOCUMENT_POSITION_FOLLOWING) : false,
      speakerBeforeOrbitReturn: speaker && orbitReturn ? Boolean(speaker.compareDocumentPosition(orbitReturn) & Node.DOCUMENT_POSITION_FOLLOWING) : false,
      orbitReturnHidden: orbitReturn?.hidden,
      outputRole: outputLog?.getAttribute('role'),
      outputLive: outputLog?.getAttribute('aria-live'),
      statusRole: statusEl?.getAttribute('role'),
      statusLive: statusEl?.getAttribute('aria-live'),
      warningRole: warningLayer?.getAttribute('role'),
      warningCanvasAriaHidden: warningCanvas?.getAttribute('aria-hidden'),
      uiChildren,
    };
  });

  assert.equal(landmarks.appTag, 'MAIN', '#app should be a <main> landmark');
  assert.ok(landmarks.appLabel && landmarks.appLabel.length > 0);
  assert.equal(landmarks.canvasAriaHidden, 'true', 'Decorative WebGL canvas should be aria-hidden');
  assert.ok(landmarks.h1Text && landmarks.h1Text.includes('Johan Lindell'));
  assert.equal(landmarks.loadingAriaHidden, 'true', 'Hidden loading overlay must have aria-hidden="true"');
  assert.equal(landmarks.progressRole, 'progressbar');
  assert.equal(landmarks.progressNow, '100');
  assert.equal(landmarks.inputDescribedBy, 'terminal-a11y-hint');
  assert.ok(landmarks.hintText && landmarks.hintText.length > 10);
  assert.equal(landmarks.linksBeforeInput, true, '#terminal-a11y-links must precede #terminal-input');
  assert.equal(landmarks.inputBeforeSpeaker, true, '#terminal-input must precede #speaker-a11y-toggle');
  assert.equal(landmarks.speakerBeforeOrbitReturn, true, '#speaker-a11y-toggle must precede #orbit-a11y-return');
  assert.equal(landmarks.orbitReturnHidden, true, '#orbit-a11y-return must be hidden in TERMINAL mode');
  assert.equal(landmarks.outputRole, 'log');
  assert.equal(landmarks.outputLive, 'polite');
  assert.equal(landmarks.statusRole, 'status');
  assert.equal(landmarks.statusLive, 'polite');
  assert.equal(landmarks.warningRole, 'alert');
  assert.equal(landmarks.warningCanvasAriaHidden, 'true');

  // 2. Command-anchored terminal tabbing: `palette` -> Tab starts at `vaporwave` (not old `help`!)
  await browser.evaluate(() => window.__ONESHOT__.reset());
  await typeText(browser, 'palette');
  await browser.pressKey('Enter');

  const palTab1 = (await sendTab(browser, false), await getActiveSummary(browser));
  assert.equal(
    palTab1.terminalText,
    'vaporwave',
    `Tab right after running 'palette' must start at 'vaporwave' (got ${JSON.stringify(palTab1)})`
  );
  const palTab2 = (await sendTab(browser, false), await getActiveSummary(browser));
  assert.equal(palTab2.terminalText, 'midnight');
  const palTab3 = (await sendTab(browser, false), await getActiveSummary(browser));
  assert.equal(palTab3.terminalText, 'sunset');

  // Next Tab moves from last terminal item directly to #speaker-a11y-toggle with visible focus pill!
  const speakerFocus = (await sendTab(browser, false), await getActiveSummary(browser));
  assert.equal(speakerFocus.id, 'speaker-a11y-toggle');
  assert.equal(speakerFocus.matchesFocusVisible, true);
  assert.ok(
    speakerFocus.width > 80 && speakerFocus.height >= 24,
    `Focused #speaker-a11y-toggle must reveal visible focus pill (got ${speakerFocus.width}x${speakerFocus.height})`
  );
  assert.equal(speakerFocus.outlineStyle, 'solid');
  assert.equal(speakerFocus.outlineColor, 'rgb(108, 255, 204)');

  // Shift+Tab from #speaker-a11y-toggle returns to 'sunset', then back past 'vaporwave' into older scrollback ('links/')
  assert.equal(((await sendTab(browser, true)), (await getActiveSummary(browser)).terminalText), 'sunset');
  assert.equal(((await sendTab(browser, true)), (await getActiveSummary(browser)).terminalText), 'midnight');
  assert.equal(((await sendTab(browser, true)), (await getActiveSummary(browser)).terminalText), 'vaporwave');
  assert.equal(
    ((await sendTab(browser, true)), (await getActiveSummary(browser)).terminalText),
    'links/',
    'Shift+Tab before new command output should still reach earlier scrollback items'
  );

  // Escape returns to #terminal-input; running `cat about.txt` -> Tab jumps directly to `https://lindell.me`
  await browser.pressKey('Escape');
  await typeText(browser, 'cat about.txt');
  await browser.pressKey('Enter');
  const aboutTab = (await sendTab(browser, false), await getActiveSummary(browser));
  assert.equal(
    aboutTab.terminalText,
    'https://lindell.me',
    `Tab after 'cat about.txt' must jump directly to 'https://lindell.me' (got ${JSON.stringify(aboutTab)})`
  );
  assert.ok(
    aboutTab.text.includes('opens in new tab'),
    `External URL button label should mention opening in new tab (got '${aboutTab.text}')`
  );

  // Running `help` -> Tab starts at `ls`, then `cd`, then `pwd`
  await browser.pressKey('Escape');
  await typeText(browser, 'help');
  await browser.pressKey('Enter');
  const helpTab1 = (await sendTab(browser, false), await getActiveSummary(browser));
  const helpTab2 = (await sendTab(browser, false), await getActiveSummary(browser));
  const helpTab3 = (await sendTab(browser, false), await getActiveSummary(browser));
  assert.deepEqual(
    [helpTab1.terminalText, helpTab2.terminalText, helpTab3.terminalText],
    ['ls', 'cd', 'pwd'],
    'Tab after help must start at ls -> cd -> pwd'
  );

  // Running a command with NO clickable output (`whoami` while in `~`):
  // Forward Tab moves past terminal to #speaker-a11y-toggle; Shift+Tab from prompt reaches last output item above ('reboot')
  await browser.pressKey('Escape');
  await typeText(browser, 'whoami');
  await browser.pressKey('Enter');
  const afterWhoamiTab = (await sendTab(browser, false), await getActiveSummary(browser));
  assert.equal(
    afterWhoamiTab.id,
    'speaker-a11y-toggle',
    `Tab after command with no clickable output should advance to #speaker-a11y-toggle (got ${JSON.stringify(afterWhoamiTab)})`
  );
  await browser.pressKey('Escape');
  const afterWhoamiShiftTab = (await sendTab(browser, true), await getActiveSummary(browser));
  assert.equal(
    afterWhoamiShiftTab.terminalText,
    'reboot',
    `Shift+Tab from prompt after whoami should focus last visible terminal item above (got ${JSON.stringify(afterWhoamiShiftTab)})`
  );

  // Check #terminal-a11y-output live log recorded recent command output
  const outputLogText = await browser.evaluate(
    () => document.getElementById('terminal-a11y-output')?.textContent ?? ''
  );
  assert.ok(outputLogText.includes('johan'), 'Terminal a11y live log should record whoami output');
  assert.ok(outputLogText.includes('LINDELL.ME OS // COMMANDS'), 'Terminal a11y live log should record help output');

  // Activating `projects/` via Tab + Enter -> runs cd projects + ls -> Tab starts directly at `home-assistant.md`!
  await browser.evaluate(() => window.__ONESHOT__.reset());
  await sendTab(browser, false); // help
  await sendTab(browser, false); // about.txt
  await sendTab(browser, false); // cv.html
  await sendTab(browser, false); // projects/
  await browser.pressKey('Enter');
  const projDirTabs = [];
  for (let i = 0; i < 5; i++) {
    await sendTab(browser, false);
    projDirTabs.push((await getActiveSummary(browser)).terminalText);
  }
  assert.deepEqual(
    projDirTabs,
    ['home-assistant.md', 'jsbarcode.md', 'multi-gitter.md', 'sr-restored.md', '~'],
    `Tab after opening projects/ must start at new ls output, got ${JSON.stringify(projDirTabs)}`
  );

  // 3. In-env PROJECTS_VIEW: initial focus, aria-describedby, focus trapping, and specific-project Tab start
  await browser.evaluate(() => window.__ONESHOT__.reset());
  await typeText(browser, 'projects');
  await browser.pressKey('Enter');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });

  const projDialogState = await browser.evaluate(() => {
    const layer = document.getElementById('projects-css3d-layer');
    const speaker = document.getElementById('speaker-a11y-toggle');
    const status = document.getElementById('scene-a11y-status')?.textContent;
    const jsb = document.getElementById('project-card-jsbarcode');
    const descId = jsb?.getAttribute('aria-describedby');
    const descEl = descId ? document.getElementById(descId) : null;
    return {
      role: layer?.getAttribute('role'),
      ariaModal: layer?.getAttribute('aria-modal'),
      ariaLabel: layer?.getAttribute('aria-label'),
      activeId: document.activeElement?.id,
      speakerTabIndex: speaker?.getAttribute('tabindex'),
      speakerAriaHidden: speaker?.getAttribute('aria-hidden'),
      status,
      descText: descEl?.textContent?.trim(),
    };
  });
  assert.equal(projDialogState.role, 'dialog');
  assert.equal(projDialogState.ariaModal, 'true');
  assert.equal(projDialogState.ariaLabel, 'Projects showcase');
  assert.equal(projDialogState.activeId, 'projects-css3d-layer', 'Opening PROJECTS_VIEW must move focus into dialog');
  assert.equal(projDialogState.speakerTabIndex, '-1', 'Background speaker toggle must not be tabbable in modal PROJECTS_VIEW');
  assert.equal(projDialogState.speakerAriaHidden, 'true');
  assert.ok(projDialogState.status?.includes('projects showcase'));
  assert.ok(projDialogState.descText && projDialogState.descText.includes('Barcode'));

  // Tab through all 7 elements + verify wrap-around (8th Tab returns to jsbarcode; Shift+Tab wraps back to close pill)
  const projLoop = [];
  for (let i = 0; i < 8; i++) {
    await sendTab(browser, false);
    const s = await getActiveSummary(browser);
    projLoop.push(s.id || s.projectLink);
  }
  assert.deepEqual(
    projLoop,
    [
      'project-card-jsbarcode',
      'project-card-multi-gitter',
      'project-card-sr-restored',
      'project-card-home-assistant',
      'svt-play',
      'tv4-play',
      'projects-close-pill',
      'project-card-jsbarcode',
    ],
    `PROJECTS_VIEW must trap and wrap Tab focus cleanly (got ${JSON.stringify(projLoop)})`
  );
  await sendTab(browser, true);
  assert.equal((await getActiveSummary(browser)).id, 'projects-close-pill', 'Shift+Tab from first card must wrap to close pill');

  // Escape closes PROJECTS_VIEW and restores focus to #terminal-input
  await browser.pressKey('Escape');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await getActiveSummary(browser)).id, 'terminal-input');

  // Opening a specific project (`cat projects/sr-restored.md`) -> first Tab focuses `project-card-sr-restored`!
  await typeText(browser, 'cat projects/sr-restored.md');
  await browser.pressKey('Enter');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  const focusedProjectTab1 = (await sendTab(browser, false), await getActiveSummary(browser));
  assert.equal(
    focusedProjectTab1.id,
    'project-card-sr-restored',
    `First Tab after opening sr-restored.md should focus sr-restored card (got ${JSON.stringify(focusedProjectTab1)})`
  );
  await browser.pressKey('Escape');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });

  // 4. In-env CV_VIEW: initial focus, Tab order, focus trap, and hidden tabIndex hygiene
  await typeText(browser, 'cv');
  await browser.pressKey('Enter');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  const cvDialogState = await browser.evaluate(() => ({
    activeId: document.activeElement?.id,
    speakerTabIndex: document.getElementById('speaker-a11y-toggle')?.getAttribute('tabindex'),
    openTabIndex: document.querySelector('[data-action="open-cv"]')?.getAttribute('tabindex'),
    closeTabIndex: document.querySelector('[data-action="close-cv"]')?.getAttribute('tabindex'),
    status: document.getElementById('scene-a11y-status')?.textContent,
  }));
  assert.equal(cvDialogState.activeId, 'cv-floating-frame', 'Opening CV_VIEW must move focus into CV dialog');
  assert.equal(cvDialogState.speakerTabIndex, '-1', 'Background speaker toggle must not be tabbable in modal CV_VIEW');
  assert.equal(cvDialogState.openTabIndex, '0');
  assert.equal(cvDialogState.closeTabIndex, '0');
  assert.ok(cvDialogState.status?.includes('CV dialog'));

  const cvTab1 = (await sendTab(browser, false), await getActiveSummary(browser));
  assert.equal(cvTab1.action, 'open-cv');
  const cvTab2 = (await sendTab(browser, false), await getActiveSummary(browser));
  assert.equal(cvTab2.action, 'close-cv');
  const cvShiftBack = (await sendTab(browser, true), await getActiveSummary(browser));
  assert.equal(cvShiftBack.action, 'open-cv');
  const cvShiftWrap = (await sendTab(browser, true), await getActiveSummary(browser));
  assert.equal(cvShiftWrap.action, 'close-cv', 'Shift+Tab from OPEN FULL should wrap cleanly inside CV dialog');
  // Verify trailing focus sentinel wraps focus back to OPEN FULL when tabbing past iframe
  const sentinelWrappedAction = await browser.evaluate(() => {
    const sentinel = document.querySelector('#cv-floating-frame > span.sr-only');
    if (sentinel instanceof HTMLElement) sentinel.focus();
    return document.activeElement?.getAttribute('data-action') ?? '';
  });
  assert.equal(sentinelWrappedAction, 'open-cv', 'Exiting iframe via trailing focus sentinel must wrap to OPEN FULL');

  // Close CV via keyboard (Tab to CLOSE · ESC, press Enter)
  await sendTab(browser, false);
  await browser.pressKey('Enter');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  const afterCvClose = await browser.evaluate(() => ({
    mode: window.__ONESHOT__.getState().mode,
    activeId: document.activeElement?.id,
    openTabIndex: document.querySelector('[data-action="open-cv"]')?.getAttribute('tabindex'),
    closeTabIndex: document.querySelector('[data-action="close-cv"]')?.getAttribute('tabindex'),
    iframeTabIndex: document.getElementById('cv-iframe')?.getAttribute('tabindex'),
    frameAriaHidden: document.getElementById('cv-floating-frame')?.getAttribute('aria-hidden'),
  }));
  assert.equal(afterCvClose.mode, 'TERMINAL');
  assert.equal(afterCvClose.activeId, 'terminal-input');
  assert.equal(afterCvClose.openTabIndex, '-1');
  assert.equal(afterCvClose.closeTabIndex, '-1');
  assert.equal(afterCvClose.iframeTabIndex, '-1');
  assert.equal(afterCvClose.frameAriaHidden, 'true');

  // 5. ORBIT mode keyboard accessibility: speaker toggle -> return-to-terminal button -> Enter returns
  await typeText(browser, 'look');
  await browser.pressKey('Enter');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  const orbitTab1 = (await sendTab(browser, false), await getActiveSummary(browser));
  assert.equal(orbitTab1.id, 'speaker-a11y-toggle', 'First Tab in ORBIT mode should focus speaker toggle');
  const orbitTab2 = (await sendTab(browser, false), await getActiveSummary(browser));
  assert.equal(orbitTab2.id, 'orbit-a11y-return', 'Second Tab in ORBIT mode should focus return-to-terminal pill');
  assert.equal(orbitTab2.matchesFocusVisible, true);
  assert.ok(orbitTab2.width > 100 && orbitTab2.height >= 24, 'Focused orbit return button must show visible focus pill');

  await browser.pressKey('Enter');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.85);
    window.__ONESHOT__.setDeterministic(false);
  });
  const afterOrbitReturn = await browser.evaluate(() => ({
    mode: window.__ONESHOT__.getState().mode,
    activeId: document.activeElement?.id,
    orbitReturnHidden: document.getElementById('orbit-a11y-return')?.hidden,
  }));
  assert.equal(afterOrbitReturn.mode, 'TERMINAL');
  assert.equal(afterOrbitReturn.activeId, 'terminal-input');
  assert.equal(afterOrbitReturn.orbitReturnHidden, true);

  // 6. SECRETS_TRAP alert live region text updates dynamically
  const trapAlert = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.setDeterministic(true);
    b.reset();
    const before = document.querySelector('#secrets-warning-layer .sr-only')?.textContent ?? '';
    b.runCommand('cat /tmp/secrets.txt');
    b.step(4.0);
    const during = document.querySelector('#secrets-warning-layer .sr-only')?.textContent ?? '';
    const ariaHiddenDuring = document.getElementById('secrets-warning-layer')?.getAttribute('aria-hidden');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const after = document.querySelector('#secrets-warning-layer .sr-only')?.textContent ?? '';
    b.setDeterministic(false);
    return { before, during, ariaHiddenDuring, after };
  });
  assert.equal(trapAlert.before, '', 'Secrets warning live text should be empty before trigger');
  assert.equal(trapAlert.during, 'Are you trying to steal?!', 'Secrets warning live text must populate when warning shows');
  assert.equal(trapAlert.ariaHiddenDuring, 'false');
  assert.equal(trapAlert.after, '', 'Secrets warning live text should clear after abort');

  // 7. Mobile (390x844) PROJECTS_VIEW keyboard focus trap + wrap-around
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('projects');
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  const mobileProjLoop = [];
  for (let i = 0; i < 8; i++) {
    await sendTab(browser, false);
    const s = await getActiveSummary(browser);
    mobileProjLoop.push(s.id || s.projectLink);
  }
  assert.deepEqual(
    mobileProjLoop,
    [
      'project-card-jsbarcode',
      'project-card-multi-gitter',
      'project-card-sr-restored',
      'project-card-home-assistant',
      'svt-play',
      'tv4-play',
      'projects-close-pill',
      'project-card-jsbarcode',
    ],
    `Mobile PROJECTS_VIEW must trap and wrap Tab focus cleanly (got ${JSON.stringify(mobileProjLoop)})`
  );

  const diag = await browser.getDiagnostics();
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log('TEST_ACCESSIBILITY_OK');
} finally {
  await browser.close();
  await server.close();
}
