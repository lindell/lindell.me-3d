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

  // 1. Boot -> INTRO swoop-in (1.35s) -> TERMINAL
  const boot = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.setDeterministic(true);
    b.runCommand('reboot');
    const atStart = { state: b.getState(), metrics: b.getMetrics() };
    b.step(1.4);
    const atEnd = { state: b.getState(), metrics: b.getMetrics(), text: b.getTerminalText() };
    b.setDeterministic(false);
    return { atStart, atEnd };
  });

  assert.equal(boot.atStart.state.mode, 'INTRO');
  assert.ok(boot.atStart.metrics.cameraPosition[2] > 35);
  assert.equal(boot.atEnd.state.mode, 'TERMINAL');
  assert.ok(Math.abs(boot.atEnd.metrics.cameraPosition[2] - 1.52) < 0.02);
  assert.ok(boot.atEnd.text.includes("LINDELL.ME OS v1.0 // TYPE 'help'"));

  // 2. VirtualFs empty-path rejection in file commands vs `cd` home
  const emptyPathChecks = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.reset();
    const out = {};
    out.cdProjects = b.runCommand('cd projects');
    out.cwdProjects = b.getState().cwd;
    out.cdHome = b.runCommand('cd');
    out.cwdHome = b.getState().cwd;

    out.lsEmpty = b.runCommand('ls ""');
    out.catEmpty = b.runCommand('cat ""');
    out.touchEmpty = b.runCommand('touch ""');
    out.mkdirEmpty = b.runCommand('mkdir ""');
    out.rmEmpty = b.runCommand('rm ""');
    out.rmForceEmpty = b.runCommand('rm -rf ""');
    out.grepEmpty = b.runCommand('grep google ""');
    out.openEmpty = b.runCommand('open ""');
    out.lsAfter = b.runCommand('ls');
    return out;
  });

  assert.equal(emptyPathChecks.cwdProjects, '/home/johan/projects');
  assert.equal(emptyPathChecks.cwdHome, '/home/johan', 'cd with no args must still return to /home/johan');
  assert.ok(emptyPathChecks.lsEmpty.includes('No such file or directory'));
  assert.ok(emptyPathChecks.catEmpty.includes('No such file or directory'));
  assert.ok(emptyPathChecks.touchEmpty.includes('No such file or directory'));
  assert.ok(emptyPathChecks.mkdirEmpty.includes('No such file or directory'));
  assert.ok(emptyPathChecks.rmEmpty.includes('No such file or directory'));
  assert.ok(emptyPathChecks.rmForceEmpty.includes('No such file or directory'));
  assert.ok(emptyPathChecks.grepEmpty.includes('No such file or directory'));
  assert.ok(emptyPathChecks.openEmpty.includes('No such file or directory'));
  assert.ok(emptyPathChecks.lsAfter.includes('about.txt'));

  // 3. Real typing of terminal commands (`ls -la`, `cat about.txt`, `cd projects`, `ls`, `grep`, pipes, redirects, mkdir/touch/rm, neofetch, man, Tab, Up)
  await browser.evaluate(() => window.__ONESHOT__.reset());
  await browser.click(640, 360);

  await typeText(browser, 'ls -la');
  await browser.pressKey('Enter');
  await typeText(browser, 'cat about.txt');
  await browser.pressKey('Enter');
  await typeText(browser, 'cd projects');
  await browser.pressKey('Enter');
  await typeText(browser, 'ls');
  await browser.pressKey('Enter');
  await typeText(browser, 'cd ..');
  await browser.pressKey('Enter');
  await typeText(browser, 'cat cv.html | grep -i google');
  await browser.pressKey('Enter');
  await typeText(browser, 'mkdir scratch');
  await browser.pressKey('Enter');
  await typeText(browser, 'touch scratch/note.txt');
  await browser.pressKey('Enter');
  await typeText(browser, 'echo vapor > scratch/note.txt');
  await browser.pressKey('Enter');
  await typeText(browser, 'cat scratch/note.txt');
  await browser.pressKey('Enter');
  await typeText(browser, 'rm -rf scratch');
  await browser.pressKey('Enter');
  await typeText(browser, 'man grep');
  await browser.pressKey('Enter');
  await typeText(browser, 'neo');
  await browser.pressKey('Tab');
  await browser.pressKey('Enter');
  await browser.pressKey('ArrowUp');
  await browser.pressKey('Enter');

  const typedJourney = await browser.evaluate(() => ({
    text: window.__ONESHOT__.getTerminalText(),
    state: window.__ONESHOT__.getState(),
  }));
  assert.ok(typedJourney.text.includes('drwxr-xr-x'));
  assert.ok(typedJourney.text.includes('Software Engineer @ Google'));
  assert.ok(typedJourney.text.includes('multi-gitter.md'));
  assert.ok(typedJourney.text.includes('Role: Software Engineer @ Google'));
  assert.ok(typedJourney.text.includes('\nvapor\n'));
  assert.ok(typedJourney.text.includes('GREP(1)'));
  assert.ok(typedJourney.text.includes('RetroCRT-88'));
  assert.equal(typedJourney.state.lastCommand, 'neofetch');
  assert.equal(typedJourney.state.cwd, '/home/johan');

  // 4. Action-on-view `cat cv.html` -> 90-deg left pan -> live CV -> Esc / CLOSE · ESC / backdrop return
  await typeText(browser, 'cat cv.html');
  await browser.pressKey('Enter');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });

  const cvState = await browser.evaluate(() => {
    const frame = document.getElementById('cv-floating-frame');
    const iframe = document.getElementById('cv-iframe');
    return {
      state: window.__ONESHOT__.getState(),
      metrics: window.__ONESHOT__.getMetrics(),
      frameVisible: frame ? getComputedStyle(frame).visibility : null,
      iframeSrc: iframe?.getAttribute('src'),
      ariaModal: frame?.getAttribute('aria-modal'),
    };
  });
  assert.equal(cvState.state.mode, 'CV_VIEW');
  assert.equal(cvState.state.cvVisible, true);
  assert.equal(cvState.frameVisible, 'visible');
  assert.equal(cvState.iframeSrc, 'https://lindell.me');
  assert.equal(cvState.ariaModal, 'true');
  assert.ok(cvState.metrics.cameraTarget[0] < -2.0);

  // Close via Esc
  await browser.pressKey('Escape');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'TERMINAL');

  // Re-open and close via CLOSE · ESC button
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('cat cv.html');
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  await browser.clickSelector('[data-action="close-cv"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'TERMINAL');

  // Re-open and close via backdrop click
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('cat cv.html');
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  await browser.click(70, 360);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'TERMINAL');

  // 5. [LOOK AROUND] -> OrbitControls drag -> raycast click on CRT return
  await browser.clickSelector('[data-action="orbit"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  const orbitBeforeDrag = await browser.evaluate(() => window.__ONESHOT__.getMetrics().cameraPosition);
  await browser.drag(640, 360, 460, 310, { steps: 10 });
  const orbitAfterDrag = await browser.evaluate(() => window.__ONESHOT__.getMetrics().cameraPosition);
  assert.ok(
    Math.hypot(
      orbitAfterDrag[0] - orbitBeforeDrag[0],
      orbitAfterDrag[1] - orbitBeforeDrag[1],
      orbitAfterDrag[2] - orbitBeforeDrag[2]
    ) > 0.15,
    'Orbit drag must move camera'
  );

  await browser.evaluate(() => window.__ONESHOT__.setView('orbit'));
  await browser.click(821, 394);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.8);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'TERMINAL');

  // 6. [HELP] drawer, palette, crt, [AUDIO] toggle, reboot
  await browser.clickSelector('[data-action="help"]');
  await browser.clickSelector('#help-drawer [data-cmd="palette midnight"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.75);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().palette)), 'midnight');

  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('palette sunset');
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.75);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().palette)), 'sunset');

  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('palette vaporwave');
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.75);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().palette)), 'vaporwave');

  await browser.evaluate(() => window.__ONESHOT__.runCommand('crt low'));
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getMetrics().renderWidth)), 320);
  await browser.evaluate(() => window.__ONESHOT__.runCommand('crt high'));
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getMetrics().renderWidth)), 640);
  await browser.evaluate(() => window.__ONESHOT__.runCommand('crt mid'));
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getMetrics().renderWidth)), 480);

  await browser.clickSelector('[data-action="audio"]');
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().audioEnabled)), true);
  await browser.clickSelector('[data-action="audio"]');
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().audioEnabled)), false);

  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.runCommand('reboot');
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'INTRO');
  await browser.evaluate(() => {
    window.__ONESHOT__.step(1.4);
    window.__ONESHOT__.setDeterministic(false);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState().mode)), 'TERMINAL');

  // 7. Accessibility: ARIA attributes, keyboard focus rings, and prefers-reduced-motion: reduce
  const a11yInfo = await browser.evaluate(() => {
    const orbitBtn = document.querySelector('[data-action="orbit"]');
    const helpBtn = document.querySelector('[data-action="help"]');
    const audioBtn = document.querySelector('[data-action="audio"]');
    return {
      orbitAriaLabel: orbitBtn?.getAttribute('aria-label'),
      helpAriaControls: helpBtn?.getAttribute('aria-controls'),
      helpAriaExpanded: helpBtn?.getAttribute('aria-expanded'),
      audioAriaLabel: audioBtn?.getAttribute('aria-label'),
    };
  });
  assert.ok(a11yInfo.orbitAriaLabel && a11yInfo.orbitAriaLabel.length > 0);
  assert.equal(a11yInfo.helpAriaControls, 'help-drawer');
  assert.equal(a11yInfo.helpAriaExpanded, 'false');
  assert.ok(a11yInfo.audioAriaLabel && a11yInfo.audioAriaLabel.length > 0);

  // Verify keyboard Tab focus lands on HUD pill with visible :focus-visible outline
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('orbit');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  await browser.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Tab',
    code: 'Tab',
    windowsVirtualKeyCode: 9,
    nativeVirtualKeyCode: 9,
  });
  await browser.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Tab',
    code: 'Tab',
    windowsVirtualKeyCode: 9,
    nativeVirtualKeyCode: 9,
  });
  await browser.waitFrames(2);
  const focusRing = await browser.evaluate(() => {
    const active = document.activeElement;
    if (!active) return null;
    const cs = getComputedStyle(active);
    return {
      tag: active.tagName,
      action: active.getAttribute('data-action'),
      outlineStyle: cs.outlineStyle,
      outlineWidth: cs.outlineWidth,
    };
  });
  assert.ok(focusRing && focusRing.tag === 'BUTTON', `Expected button focus on Tab, got ${JSON.stringify(focusRing)}`);
  assert.notEqual(focusRing.outlineStyle, 'none', 'Focused HUD pill must display visible :focus-visible outline');
  assert.equal(focusRing.outlineWidth, '2px', 'Focused HUD pill must display 2px :focus-visible outline');
  await browser.evaluate(() => window.__ONESHOT__.setView('terminal'));

  // Emulate prefers-reduced-motion: reduce and verify instant camera transition & static ambient
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  const reducedMotionCheck = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.reset();
    b.runCommand('cat cv.html');
    const cvModeImmediate = b.getState().mode;
    b.runCommand('reboot');
    const rebootModeImmediate = b.getState().mode;
    return { cvModeImmediate, rebootModeImmediate };
  });
  assert.equal(reducedMotionCheck.cvModeImmediate, 'CV_VIEW', 'Reduced motion should snap camera immediately to CV_VIEW');
  assert.equal(reducedMotionCheck.rebootModeImmediate, 'TERMINAL', 'Reduced motion should skip swoop-in motion on reboot');
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
  });

  // 8. Mobile 390x844 layout + CV interaction
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => window.__ONESHOT__.reset());
  const mobileTerm = await browser.evaluate(() => {
    const hud = document.getElementById('hud-bar')?.getBoundingClientRect();
    return {
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      hudRight: hud ? hud.right : 0,
      camZ: window.__ONESHOT__.getMetrics().cameraPosition[2],
    };
  });
  assert.equal(mobileTerm.overflowX, false);
  assert.ok(mobileTerm.hudRight <= 390);
  assert.ok(mobileTerm.camZ > 2.2);

  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('cat cv.html');
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.95);
    window.__ONESHOT__.setDeterministic(false);
  });
  const mobileCvRect = await browser.evaluate(() => {
    const r = document.getElementById('cv-floating-frame')?.getBoundingClientRect();
    return r ? { left: r.left, right: r.right, width: r.width } : null;
  });
  assert.ok(mobileCvRect && mobileCvRect.left >= 0 && mobileCvRect.right <= 390 && mobileCvRect.width > 300);

  // 9. GPU memory leak check across resize + reset()
  await browser.setViewport(1280, 720, 1, false);
  const leak = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.setDeterministic(true);
    b.reset();
    const base = b.getMetrics();
    for (let i = 0; i < 4; i++) {
      b.runCommand('palette midnight');
      b.runCommand('crt low');
      b.setView('cv_view');
      b.step(0.2);
      b.setView('orbit');
      b.step(0.2);
      b.runCommand('crt high');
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

  console.log('TEST_E2E_SHOWCASE_OK');
} finally {
  await browser.close();
  await server.close();
}
