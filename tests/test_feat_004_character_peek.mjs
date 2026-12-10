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

async function waitForCondition(browser, predicateFn, timeoutMs = 10000, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await browser.evaluate(predicateFn);
    if (ok) return;
    await new Promise((r) => setTimeout(r, 30));
  }
  const debugState = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    text: window.__ONESHOT__.getTerminalText(),
  }));
  throw new Error(`Timed out waiting for ${label}: ${JSON.stringify(debugState)}`);
}

async function typeTerminalCommand(browser, command) {
  for (const ch of command) {
    if (ch === '.') {
      await browser.send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: '.',
        code: 'Period',
        windowsVirtualKeyCode: 190,
        nativeVirtualKeyCode: 190,
        text: '.',
      });
      await new Promise((r) => setTimeout(r, 10));
      await browser.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: '.',
        code: 'Period',
        windowsVirtualKeyCode: 190,
        nativeVirtualKeyCode: 190,
      });
      await browser.waitFrames(2);
    } else {
      await browser.pressKey(ch, { holdMs: 10 });
    }
  }
  await browser.pressKey('Enter', { holdMs: 15 });
}

async function findPointerPoint(browser, yValues, xStart, xEnd, stepX = 6) {
  for (const y of yValues) {
    for (let x = xStart; x <= xEnd; x += stepX) {
      await browser.mouseMove(x, y);
      const cursor = await browser.evaluate(() => {
        const canvas = document.querySelector('#app canvas');
        return canvas ? getComputedStyle(canvas).cursor : '';
      });
      if (cursor === 'pointer') {
        return { x, y };
      }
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

const johanAvatarRequests = [];
const offNetworkWatch = browser.on('Network.requestWillBeSent', (params) => {
  const url = params?.request?.url || '';
  if (url.includes('johan_avatar.glb')) {
    johanAvatarRequests.push(url);
  }
});

try {
  await browser.goto(server.baseUrl);
  await browser.waitForOneshotReady();

  // Settle initial intro swoop into TERMINAL
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(1.6);
  });

  // =========================================================================
  // Test 1 — Zero Initial Boot Load Invariant
  // =========================================================================
  const bootSnap = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
    perfAvatarEntries: performance
      .getEntriesByType('resource')
      .map((e) => e.name)
      .filter((name) => name.includes('johan_avatar.glb')),
  }));

  assert.equal(bootSnap.state.mode, 'TERMINAL', 'Initial swoop must land in TERMINAL mode');
  assert.equal(bootSnap.state.characterAvatarLoaded, false, 'characterAvatarLoaded must be false on initial boot');
  assert.equal(bootSnap.state.characterPeekPhase, 'IDLE', 'characterPeekPhase must be IDLE on initial boot');
  assert.equal(bootSnap.state.characterPeekVisible, false, 'characterPeekVisible must be false on initial boot');
  assert.equal(bootSnap.state.characterPeekProgress, 0);
  assert.equal(bootSnap.state.characterPeekScreenBounds, null);
  assert.equal(
    bootSnap.metrics.loadedAssets.includes('johan_avatar'),
    false,
    'johan_avatar must NOT be in loadedAssets on initial boot'
  );
  assert.equal(
    bootSnap.metrics.activeAnimations.includes('character_peek_wave'),
    false,
    'character_peek_wave must NOT be active on initial boot'
  );
  assert.equal(johanAvatarRequests.length, 0, 'Zero network requests for johan_avatar.glb allowed on initial boot');
  assert.equal(
    bootSnap.perfAvatarEntries.length,
    0,
    'Zero performance resource entries for johan_avatar.glb allowed on initial boot'
  );

  // =========================================================================
  // Test 2 — Raw & Piped Bypass Invariant
  // =========================================================================
  const bypassRes = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const rawOut = b.runCommand('cat --raw about.txt');
    const pipedAboutOut = b.runCommand('cat about.txt | grep Google');
    const pipedWhoamiOut = b.runCommand('whoami | grep johan');
    const pipedHiOut = b.runCommand('hi | grep Johan');
    const redirectOut = b.runCommand('cat about.txt > /tmp/bio.txt');
    const redirectedRead = b.runCommand('cat --raw /tmp/bio.txt');
    b.runCommand('rm /tmp/bio.txt');
    return {
      rawOut,
      pipedAboutOut,
      pipedWhoamiOut,
      pipedHiOut,
      redirectOut,
      redirectedRead,
      state: b.getState(),
      metrics: b.getMetrics(),
    };
  });

  assert.ok(bypassRes.rawOut.includes('JOHAN LINDELL'), 'cat --raw about.txt must print bio');
  assert.ok(bypassRes.pipedAboutOut.includes('Software Engineer @ Google'), 'cat about.txt | grep Google must match');
  assert.equal(bypassRes.pipedWhoamiOut.trim(), 'johan', 'whoami | grep johan must output johan');
  assert.ok(bypassRes.pipedHiOut.includes("Hi! I'm Johan."), 'hi | grep Johan must match');
  assert.ok(bypassRes.redirectedRead.includes('JOHAN LINDELL'), 'redirected about.txt must write file');
  assert.equal(bypassRes.state.characterAvatarLoaded, false, 'Bypass commands must NOT lazy-load johan_avatar');
  assert.equal(bypassRes.state.characterPeekPhase, 'IDLE');
  assert.equal(bypassRes.state.characterPeekVisible, false);
  assert.equal(bypassRes.metrics.loadedAssets.includes('johan_avatar'), false);
  assert.equal(johanAvatarRequests.length, 0, 'Bypass commands must trigger zero network fetches for johan_avatar.glb');

  // =========================================================================
  // Test 3 — Lazy-Load & Desktop Left-Side Peek (`cat about.txt`)
  // =========================================================================
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    document.getElementById('terminal-input')?.focus();
  });
  const focusedBeforeType = await browser.evaluate(() => document.activeElement?.id);
  assert.equal(focusedBeforeType, 'terminal-input', '#terminal-input must be focused before typing');

  await typeTerminalCommand(browser, 'cat about.txt');

  await waitForCondition(
    browser,
    () => {
      const s = window.__ONESHOT__.getState();
      return s.characterAvatarLoaded === true && s.characterPeekPhase === 'PEEK_IN';
    },
    10000,
    'johan_avatar lazy-load and PEEK_IN'
  );

  const afterAboutLoad = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
    text: window.__ONESHOT__.getTerminalText(),
    activeId: document.activeElement?.id ?? null,
    itemTexts: [...document.querySelectorAll('#terminal-a11y-links .terminal-a11y-item')].map(
      (b) => b.dataset.terminalItemText
    ),
    perfAvatarEntries: performance
      .getEntriesByType('resource')
      .map((e) => e.name)
      .filter((name) => name.includes('johan_avatar.glb')),
  }));

  assert.equal(afterAboutLoad.state.characterAvatarLoaded, true);
  assert.ok(afterAboutLoad.metrics.loadedAssets.includes('johan_avatar'));
  assert.equal(afterAboutLoad.state.characterPeekVisible, true);
  assert.ok(afterAboutLoad.metrics.activeAnimations.includes('character_peek_wave'));
  assert.equal(johanAvatarRequests.length, 1, 'Exactly 1 network request for johan_avatar.glb expected');
  assert.equal(afterAboutLoad.perfAvatarEntries.length, 1);
  assert.ok(afterAboutLoad.text.includes('JOHAN LINDELL'), 'Terminal stdout must include JOHAN LINDELL');
  assert.ok(
    afterAboutLoad.itemTexts.includes('https://lindell.me'),
    'Terminal must preserve clickable https://lindell.me'
  );
  assert.equal(
    afterAboutLoad.activeId,
    'terminal-input',
    'cat about.txt must preserve #terminal-input focus'
  );

  // Step t = 0.20s -> PEEK_IN
  await browser.evaluate(() => window.__ONESHOT__.step(0.20));
  const peekInSnap = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(peekInSnap.state.characterPeekPhase, 'PEEK_IN');
  assert.equal(peekInSnap.state.characterPeekVisible, true);
  assert.ok(
    peekInSnap.state.characterPeekProgress > 0.4 && peekInSnap.state.characterPeekProgress < 0.55,
    `Expected PEEK_IN progress ~0.48 at t=0.20s, got ${peekInSnap.state.characterPeekProgress}`
  );
  assert.ok(peekInSnap.metrics.activeAnimations.includes('character_peek_wave'));

  // Step to t = 0.50s (+0.30s) -> WAVING
  await browser.evaluate(() => window.__ONESHOT__.step(0.30));
  const waveStartSnap = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(waveStartSnap.characterPeekPhase, 'WAVING');
  assert.equal(waveStartSnap.characterPeekVisible, true);
  assert.ok(waveStartSnap.characterPeekScreenBounds, 'characterPeekScreenBounds must be non-null while WAVING');
  assert.ok(
    waveStartSnap.characterPeekScreenBounds.minX >= 0 &&
      waveStartSnap.characterPeekScreenBounds.maxX < 640 &&
      waveStartSnap.characterPeekScreenBounds.minY >= 0 &&
      waveStartSnap.characterPeekScreenBounds.minY < 150 &&
      waveStartSnap.characterPeekScreenBounds.maxY <= 760,
    `Desktop WAVING bounds must sit cleanly inside left half of 1280x720 viewport: ${JSON.stringify(
      waveStartSnap.characterPeekScreenBounds
    )}`
  );

  // Step to t = 2.60s (+2.10s) -> still WAVING
  await browser.evaluate(() => window.__ONESHOT__.step(2.10));
  const waveLateSnap = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(waveLateSnap.characterPeekPhase, 'WAVING');
  assert.equal(waveLateSnap.characterPeekVisible, true);
  assert.ok(waveLateSnap.characterPeekScreenBounds && waveLateSnap.characterPeekScreenBounds.maxX < 640);

  // Step to t = 3.00s (+0.40s) -> PEEK_OUT
  await browser.evaluate(() => window.__ONESHOT__.step(0.40));
  const peekOutSnap = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(peekOutSnap.characterPeekPhase, 'PEEK_OUT');
  assert.equal(peekOutSnap.characterPeekVisible, true);
  assert.ok(peekOutSnap.characterPeekProgress > 0 && peekOutSnap.characterPeekProgress < 1);

  // Step to t = 3.30s (+0.30s) -> completed IDLE
  await browser.evaluate(() => window.__ONESHOT__.step(0.30));
  const finishedSnap = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(finishedSnap.state.characterPeekPhase, 'IDLE');
  assert.equal(finishedSnap.state.characterPeekVisible, false);
  assert.equal(finishedSnap.state.characterPeekProgress, 0);
  assert.equal(finishedSnap.state.characterPeekScreenBounds, null);
  assert.equal(finishedSnap.metrics.activeAnimations.includes('character_peek_wave'), false);

  // =========================================================================
  // Test 4 — Instant Cached Repeat Triggers (`whoami`, `hi`, `hello`, CRT click, `open`, `man`, `help`)
  // =========================================================================
  const whoamiSnap = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.runCommand('clear');
    const out = b.runCommand('whoami');
    const items = [...document.querySelectorAll('#terminal-a11y-links .terminal-a11y-item')];
    return {
      out,
      itemCount: items.length,
      state: b.getState(),
    };
  });
  assert.equal(whoamiSnap.out, 'johan', 'whoami stdout must remain literally "johan"');
  assert.equal(whoamiSnap.itemCount, 0, 'whoami must emit zero clickable items');
  assert.equal(whoamiSnap.state.characterPeekPhase, 'PEEK_IN', 'Cached whoami must enter PEEK_IN immediately');
  assert.equal(whoamiSnap.state.characterPeekVisible, true);
  assert.equal(johanAvatarRequests.length, 1, 'Cached trigger must NOT re-fetch johan_avatar.glb');

  // Step to WAVING (t = 1.00s), then re-trigger `hi` mid-wave
  await browser.evaluate(() => window.__ONESHOT__.step(1.0));
  const beforeHiMidWave = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(beforeHiMidWave.characterPeekPhase, 'WAVING');
  assert.ok(beforeHiMidWave.characterPeekProgress > 0.15);

  const hiMidWave = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const out = b.runCommand('hi');
    return { out, state: b.getState() };
  });
  assert.ok(hiMidWave.out.includes("Hi! I'm Johan."), `hi must print greeting, got: ${hiMidWave.out}`);
  assert.equal(hiMidWave.state.characterPeekPhase, 'WAVING', 'Mid-wave re-trigger must remain in WAVING');
  assert.equal(hiMidWave.state.characterPeekVisible, true);
  assert.equal(
    hiMidWave.state.characterPeekProgress,
    0,
    'Mid-wave re-trigger must reset WAVING progress to extend hold cleanly'
  );

  // Step into PEEK_OUT (t = 2.60s after extension), then trigger `hello` mid-PEEK_OUT
  await browser.evaluate(() => window.__ONESHOT__.step(2.60));
  const midPeekOut = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(midPeekOut.characterPeekPhase, 'PEEK_OUT', 'Expected PEEK_OUT at t = 2.60s after extension');
  assert.equal(midPeekOut.characterPeekVisible, true);

  const helloMidOut = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const out = b.runCommand('hello');
    return { out, state: b.getState() };
  });
  assert.ok(helloMidOut.out.includes("Hi! I'm Johan."), `hello must print greeting, got: ${helloMidOut.out}`);
  assert.equal(
    helloMidOut.state.characterPeekPhase,
    'PEEK_IN',
    'Triggering hello mid-PEEK_OUT must seamlessly reverse back into PEEK_IN'
  );
  assert.equal(helloMidOut.state.characterPeekVisible, true);

  await browser.evaluate(() => window.__ONESHOT__.step(0.35));
  const reversedToWaving = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(reversedToWaving.characterPeekPhase, 'WAVING');

  // Let finish to IDLE, then clear + ls and perform real browser pointer click on `about.txt` on 3D CRT
  await browser.evaluate(() => {
    window.__ONESHOT__.step(3.0);
    window.__ONESHOT__.runCommand('clear');
    window.__ONESHOT__.runCommand('ls');
  });
  const idleAfterLs = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(idleAfterLs.characterPeekPhase, 'IDLE');
  assert.equal(idleAfterLs.characterPeekVisible, false);

  const yScan = [];
  for (let y = 175; y <= 290; y += 5) yScan.push(y);
  const aboutCrtPt = await findPointerPoint(browser, yScan, 415, 510, 6);
  assert.ok(aboutCrtPt, 'about.txt on 3D CRT must be hoverable after clear && ls');

  await browser.click(aboutCrtPt.x, aboutCrtPt.y);
  const afterCrtClick = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    text: window.__ONESHOT__.getTerminalText(),
    activeId: document.activeElement?.id ?? null,
  }));
  assert.equal(afterCrtClick.state.lastCommand, 'cat about.txt');
  assert.ok(afterCrtClick.text.includes('JOHAN LINDELL'), 'Clicking about.txt on CRT must print bio');
  assert.equal(afterCrtClick.state.characterPeekPhase, 'PEEK_IN', 'Clicking about.txt on CRT must trigger peek');
  assert.equal(afterCrtClick.state.characterPeekVisible, true);
  assert.equal(afterCrtClick.activeId, 'terminal-input', 'Desktop CRT click must keep #terminal-input focused');

  // Finish peek, then test `open about.txt`, `man hi`, `man hello`, and `help`
  await browser.evaluate(() => window.__ONESHOT__.step(3.4));
  const openAboutSnap = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const out = b.runCommand('open about.txt');
    const state = b.getState();
    b.step(3.4);
    const afterDone = b.getState();
    const manHi = b.runCommand('man hi');
    const manHello = b.runCommand('man hello');
    const helpOut = b.runCommand('help');
    const afterHelp = b.getState();
    return { out, state, afterDone, manHi, manHello, helpOut, afterHelp };
  });
  assert.ok(openAboutSnap.out.includes('JOHAN LINDELL') && openAboutSnap.out.includes('https://lindell.me'));
  assert.equal(openAboutSnap.state.characterPeekPhase, 'PEEK_IN', 'open about.txt must trigger character peek');
  assert.equal(openAboutSnap.afterDone.characterPeekPhase, 'IDLE');
  assert.ok(openAboutSnap.manHi.includes('HI(1)') && openAboutSnap.manHi.includes('Usage: hi'));
  assert.ok(openAboutSnap.manHello.includes('HELLO(1)') && openAboutSnap.manHello.includes('Usage: hello'));
  assert.ok(openAboutSnap.helpOut.includes('hi'), 'help output must list hi');
  assert.equal(openAboutSnap.afterHelp.characterPeekPhase, 'IDLE');
  assert.equal(johanAvatarRequests.length, 1, 'johan_avatar.glb must only ever be fetched once');

  // =========================================================================
  // Test 5 — Mode Interruption & `ORBIT` Safety
  // =========================================================================
  // 5a. Interrupt by `cv`
  const cvInterrupt = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.runCommand('hi');
    b.step(0.6);
    const duringWave = b.getState();
    b.runCommand('cv');
    const rightAfterCv = b.getState();
    b.step(0.95);
    return { duringWave, rightAfterCv, settledCv: b.getState() };
  });
  assert.equal(cvInterrupt.duringWave.characterPeekPhase, 'WAVING');
  assert.equal(cvInterrupt.rightAfterCv.characterPeekPhase, 'IDLE', 'cv must immediately cancel character peek');
  assert.equal(cvInterrupt.rightAfterCv.characterPeekVisible, false);
  assert.equal(cvInterrupt.settledCv.mode, 'CV_VIEW');
  await browser.evaluate(() => window.__ONESHOT__.setDeterministic(false));
  await browser.pressKey('Escape', { holdMs: 15 });
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.95);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState())).mode, 'TERMINAL');

  // 5b. Interrupt by `projects`
  const projInterrupt = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.runCommand('hi');
    b.step(0.6);
    b.runCommand('projects');
    const rightAfterProj = b.getState();
    b.step(0.95);
    return { rightAfterProj, settledProj: b.getState() };
  });
  assert.equal(projInterrupt.rightAfterProj.characterPeekPhase, 'IDLE', 'projects must immediately cancel character peek');
  assert.equal(projInterrupt.rightAfterProj.characterPeekVisible, false);
  assert.equal(projInterrupt.settledProj.mode, 'PROJECTS_VIEW');
  await browser.evaluate(() => window.__ONESHOT__.setDeterministic(false));
  await browser.pressKey('Escape', { holdMs: 15 });
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.95);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState())).mode, 'TERMINAL');

  // 5c. Interrupt by `reboot`
  const rebootInterrupt = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.runCommand('hi');
    b.step(0.6);
    b.runCommand('reboot');
    const rightAfterReboot = b.getState();
    b.step(1.5);
    return { rightAfterReboot, afterSwoop: b.getState() };
  });
  assert.equal(rebootInterrupt.rightAfterReboot.characterPeekPhase, 'IDLE', 'reboot must immediately cancel peek');
  assert.equal(rebootInterrupt.rightAfterReboot.characterPeekVisible, false);
  assert.equal(rebootInterrupt.afterSwoop.mode, 'TERMINAL');

  // 5d. `SECRETS_TRAP` cancels and ignores peek
  const trapInterrupt = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.runCommand('hi');
    b.step(0.6);
    b.runCommand('cat /tmp/secrets.txt');
    b.step(0.2);
    const duringTrap = b.getState();
    b.runCommand('hi');
    const afterHiInTrap = b.getState();
    return { duringTrap, afterHiInTrap };
  });
  assert.equal(trapInterrupt.duringTrap.mode, 'SECRETS_TRAP');
  assert.equal(trapInterrupt.duringTrap.characterPeekPhase, 'IDLE');
  assert.equal(trapInterrupt.duringTrap.characterPeekVisible, false);
  assert.equal(trapInterrupt.afterHiInTrap.mode, 'SECRETS_TRAP');
  assert.equal(trapInterrupt.afterHiInTrap.characterPeekPhase, 'IDLE', 'hi during SECRETS_TRAP must be ignored');
  assert.equal(trapInterrupt.afterHiInTrap.characterPeekVisible, false);

  await browser.evaluate(() => window.__ONESHOT__.setDeterministic(false));
  await browser.pressKey('Escape', { holdMs: 15 });
  await browser.evaluate(() => window.__ONESHOT__.setDeterministic(true));
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState())).mode, 'TERMINAL');

  // 5e. `ORBIT` safety
  const orbitCheck = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.runCommand('look');
    b.step(0.95);
    const inOrbit = b.getState();
    b.runCommand('hi');
    const orbitStart = b.getState();
    b.step(0.6);
    const orbitWave = b.getState();
    b.step(2.8);
    const orbitEnd = b.getState();
    return { inOrbit, orbitStart, orbitWave, orbitEnd };
  });
  assert.equal(orbitCheck.inOrbit.mode, 'ORBIT');
  assert.equal(orbitCheck.orbitStart.characterPeekPhase, 'PEEK_IN');
  assert.equal(orbitCheck.orbitWave.characterPeekPhase, 'WAVING');
  assert.equal(orbitCheck.orbitWave.characterPeekVisible, true);
  assert.equal(orbitCheck.orbitEnd.characterPeekPhase, 'IDLE');
  assert.equal(orbitCheck.orbitEnd.characterPeekVisible, false);

  await browser.evaluate(() => window.__ONESHOT__.setDeterministic(false));
  await browser.pressKey('Escape', { holdMs: 15 });
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.95);
  });
  assert.equal((await browser.evaluate(() => window.__ONESHOT__.getState())).mode, 'TERMINAL');

  // =========================================================================
  // Test 6 — Mobile Portrait `390x844` Top-of-CRT Peek
  // =========================================================================
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('hi');
    window.__ONESHOT__.step(1.0);
  });

  const mobileWave = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(mobileWave.characterPeekPhase, 'WAVING');
  assert.equal(mobileWave.characterPeekVisible, true);
  assert.ok(mobileWave.characterPeekScreenBounds, 'Mobile characterPeekScreenBounds must be non-null');
  const mb = mobileWave.characterPeekScreenBounds;
  assert.ok(
    mb.minX >= 0 && mb.maxX <= 390 && mb.minY > 0 && mb.maxY <= 844,
    `Mobile peek bounds must stay strictly inside [0..390]x[0..844]: ${JSON.stringify(mb)}`
  );
  assert.ok(
    mb.minY < 320,
    `Mobile top-of-CRT peek must rise cleanly above CRT bezel (minY < 320), got minY=${mb.minY}`
  );
  const mobileCenterX = (mb.minX + mb.maxX) * 0.5;
  assert.ok(
    mobileCenterX >= 100 && mobileCenterX <= 290,
    `Mobile top-of-CRT peek should be horizontally centered without edge clipping (centerX=${mobileCenterX.toFixed(1)})`
  );

  // =========================================================================
  // Test 7 — Reduced Motion & GPU Reset Parity
  // =========================================================================
  await browser.setViewport(1280, 720, 1, false);
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('hi');
  });

  const rmT0 = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(rmT0.characterPeekPhase, 'WAVING', 'Reduced motion must snap immediately to static WAVING');
  assert.equal(rmT0.characterPeekVisible, true);
  assert.equal(rmT0.characterPeekProgress, 0);
  assert.ok(rmT0.characterPeekScreenBounds);

  await browser.evaluate(() => window.__ONESHOT__.step(1.0));
  const rmT1 = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(rmT1.characterPeekPhase, 'WAVING');
  assert.equal(rmT1.characterPeekVisible, true);
  assert.deepEqual(
    rmT1.characterPeekScreenBounds,
    rmT0.characterPeekScreenBounds,
    'Reduced motion peek pose must remain static (no wave oscillation)'
  );

  await browser.evaluate(() => window.__ONESHOT__.step(1.35));
  const rmT235 = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(rmT235.characterPeekPhase, 'WAVING', 'Reduced motion must hold cleanly through ~2.40s');
  assert.equal(rmT235.characterPeekVisible, true);

  await browser.evaluate(() => window.__ONESHOT__.step(0.10));
  const rmT245 = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(rmT245.characterPeekPhase, 'IDLE', 'Reduced motion must hide cleanly at t >= 2.45s');
  assert.equal(rmT245.characterPeekVisible, false);
  assert.equal(rmT245.characterPeekScreenBounds, null);

  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
  });

  const leakResult = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.setDeterministic(true);
    b.reset();
    const baseline = b.getMetrics();
    const snapshots = [];
    for (let i = 0; i < 3; i++) {
      b.runCommand(i === 0 ? 'hi' : i === 1 ? 'whoami' : 'cat about.txt');
      b.step(i === 1 ? 1.0 : 0.25); // i === 1 interrupts mid-WAVING
      b.reset();
      snapshots.push({
        state: b.getState(),
        metrics: b.getMetrics(),
      });
    }
    return { baseline, snapshots };
  });

  for (let i = 0; i < 3; i++) {
    const s = leakResult.snapshots[i];
    assert.equal(s.state.characterPeekPhase, 'IDLE', `Reset #${i + 1}: characterPeekPhase must be IDLE`);
    assert.equal(s.state.characterPeekVisible, false, `Reset #${i + 1}: characterPeekVisible must be false`);
    assert.equal(s.state.characterAvatarLoaded, true);
    assert.equal(
      s.metrics.geometries,
      leakResult.baseline.geometries,
      `Reset #${i + 1}: geometries count must remain stable`
    );
    assert.equal(
      s.metrics.textures,
      leakResult.baseline.textures,
      `Reset #${i + 1}: textures count must remain stable`
    );
    assert.equal(
      s.metrics.programs,
      leakResult.baseline.programs,
      `Reset #${i + 1}: programs count must remain stable`
    );
  }

  // Final diagnostics check
  const diag = await browser.getDiagnostics();
  assert.equal(johanAvatarRequests.length, 1, 'Total network fetches for johan_avatar.glb must remain 1');
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log(
    'TEST_FEAT_004_CHARACTER_PEEK_OK',
    JSON.stringify({
      johanAvatarFetches: johanAvatarRequests.length,
      desktopWaveBounds: waveStartSnap.characterPeekScreenBounds,
      mobileWaveBounds: mobileWave.characterPeekScreenBounds,
      geometries: leakResult.baseline.geometries,
      textures: leakResult.baseline.textures,
      programs: leakResult.baseline.programs,
    })
  );
} finally {
  offNetworkWatch();
  await browser.close();
  await server.close();
}
