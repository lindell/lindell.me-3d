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

function projectWorldToViewport(camPos, camTarget, fovDeg, width, height, worldPt) {
  const fx = camTarget[0] - camPos[0];
  const fy = camTarget[1] - camPos[1];
  const fz = camTarget[2] - camPos[2];
  const fLen = Math.hypot(fx, fy, fz) || 1;
  const fwd = [fx / fLen, fy / fLen, fz / fLen];

  let rx = -fwd[2];
  let rz = fwd[0];
  const rLen = Math.hypot(rx, rz) || 1;
  rx /= rLen;
  rz /= rLen;
  const right = [rx, 0, rz];

  const camUp = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ];

  const dx = worldPt[0] - camPos[0];
  const dy = worldPt[1] - camPos[1];
  const dz = worldPt[2] - camPos[2];

  const zCam = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
  const xCam = dx * right[0] + dy * right[1] + dz * right[2];
  const yCam = dx * camUp[0] + dy * camUp[1] + dz * camUp[2];

  const tanHalfFov = Math.tan((fovDeg * Math.PI) / 360);
  const aspect = width / height;
  const ndcX = xCam / (zCam * tanHalfFov * aspect);
  const ndcY = yCam / (zCam * tanHalfFov);
  return {
    x: Math.round(((ndcX + 1) * 0.5) * width),
    y: Math.round(((1 - ndcY) * 0.5) * height),
    rawX: ((ndcX + 1) * 0.5) * width,
    rawY: ((1 - ndcY) * 0.5) * height,
  };
}

function speakerLocalToWorld(lx, ly, lz, mobile = false) {
  const scale = mobile ? 0.86 : 0.94;
  const yaw = mobile ? -0.08 : -0.14;
  const originX = mobile ? 0.245 : 0.540;
  const originY = mobile ? 1.180 : 0.420;
  const originZ = mobile ? 0.015 : 0.035;
  const sx = lx * scale;
  const sy = ly * scale;
  const sz = lz * scale;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  return [
    originX + sx * cosY + sz * sinY,
    originY + sy,
    originZ - sx * sinY + sz * cosY,
  ];
}

const SPEAKER_CENTER_WORLD = [0.540, 0.555, 0.090];
const MOBILE_SPEAKER_CENTER_WORLD = [0.245, 1.305, 0.075];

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

  // 1. Top-Bar Removal & Clean Sky
  const hudCheck = await browser.evaluate(() => ({
    hudBar: document.getElementById('hud-bar'),
    helpDrawer: document.getElementById('help-drawer'),
    orbitBtnCount: document.querySelectorAll('[data-action="orbit"]').length,
    helpBtnCount: document.querySelectorAll('[data-action="help"]').length,
    audioBtnCount: document.querySelectorAll('[data-action="audio"]').length,
  }));
  assert.equal(hudCheck.hudBar, null, '#hud-bar must be completely removed');
  assert.equal(hudCheck.helpDrawer, null, '#help-drawer must be completely removed');
  assert.equal(hudCheck.orbitBtnCount, 0, 'Zero [data-action="orbit"] buttons may exist');
  assert.equal(hudCheck.helpBtnCount, 0, 'Zero [data-action="help"] buttons may exist');
  assert.equal(hudCheck.audioBtnCount, 0, 'Zero [data-action="audio"] buttons may exist');

  // 2. Initial Speaker State & Loaded Asset
  const initSnap = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.ok(initSnap.metrics.loadedAssets.includes('retro_speaker'), 'retro_speaker must be in loadedAssets');
  assert.ok(
    initSnap.metrics.activeAnimations.includes('speaker_dial_turn'),
    'speaker_dial_turn must be in activeAnimations'
  );
  assert.equal(initSnap.state.audioEnabled, false);
  assert.equal(initSnap.state.speakerLedState, 'red');
  assert.ok(
    Math.abs(initSnap.state.speakerDialAngleDeg - 145) < 1,
    `Expected initial speakerDialAngleDeg ≈ 145, got ${initSnap.state.speakerDialAngleDeg}`
  );
  assert.equal(initSnap.state.speakerDialTransitioning, false);
  assert.equal(initSnap.state.helpOpen, false);

  // 3. 3D Speaker Hover & Click Toggle (Desktop TERMINAL)
  const desktopSpeakerPt = projectWorldToViewport(
    initSnap.metrics.cameraPosition,
    initSnap.metrics.cameraTarget,
    42,
    1280,
    720,
    SPEAKER_CENTER_WORLD
  );

  await browser.mouseMove(desktopSpeakerPt.x, desktopSpeakerPt.y);
  const hoverCursor = await browser.evaluate(() => {
    const canvas = document.querySelector('#app canvas');
    return canvas ? canvas.style.cursor : '';
  });
  assert.equal(hoverCursor, 'pointer', 'Hovering 3D speaker in TERMINAL must set canvas.style.cursor = pointer');

  await browser.mouseMove(180, 120);
  const skyCursor = await browser.evaluate(() => {
    const canvas = document.querySelector('#app canvas');
    return canvas ? canvas.style.cursor : '';
  });
  assert.notEqual(skyCursor, 'pointer', 'Moving off speaker onto sky must restore cursor');

  await browser.mouseMove(desktopSpeakerPt.x, desktopSpeakerPt.y);
  await browser.click(desktopSpeakerPt.x, desktopSpeakerPt.y);

  // t = 0.0s right after click ON
  const onT0 = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    inputFocused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(onT0.state.audioEnabled, true);
  assert.equal(onT0.state.speakerLedState, 'green');
  assert.equal(onT0.state.speakerDialTransitioning, true);
  assert.equal(onT0.inputFocused, true, 'Desktop 3D speaker click must keep #terminal-input focused');

  // t = 0.16s mid-turn: overshoot past -45 deg (angle < -50)
  await browser.evaluate(() => window.__ONESHOT__.step(0.16));
  const onT16 = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(onT16.speakerDialTransitioning, true);
  assert.ok(
    onT16.speakerDialAngleDeg < -50,
    `Expected ON overshoot < -50 deg at t=0.16s, got ${onT16.speakerDialAngleDeg}`
  );

  // t = 0.36s (+0.20s): settled at -45 deg +/- 0.5 deg
  await browser.evaluate(() => window.__ONESHOT__.step(0.20));
  const onT36 = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(onT36.speakerDialTransitioning, false);
  assert.ok(
    Math.abs(onT36.speakerDialAngleDeg - -45) <= 0.5,
    `Expected ON settled angle -45 +/- 0.5 deg, got ${onT36.speakerDialAngleDeg}`
  );

  // Click again to turn OFF
  await browser.click(desktopSpeakerPt.x, desktopSpeakerPt.y);
  const offT0 = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    inputFocused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(offT0.state.audioEnabled, false);
  assert.equal(offT0.state.speakerLedState, 'red');
  assert.equal(offT0.state.speakerDialTransitioning, true);
  assert.equal(offT0.inputFocused, true, 'Desktop 3D speaker OFF click must keep #terminal-input focused');

  // t = 0.16s mid-turn: overshoot past +145 deg (angle > 150)
  await browser.evaluate(() => window.__ONESHOT__.step(0.16));
  const offT16 = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(offT16.speakerDialTransitioning, true);
  assert.ok(
    offT16.speakerDialAngleDeg > 150,
    `Expected OFF overshoot > 150 deg at t=0.16s, got ${offT16.speakerDialAngleDeg}`
  );

  // t = 0.36s (+0.20s): settled at +145 deg +/- 0.5 deg
  await browser.evaluate(() => window.__ONESHOT__.step(0.20));
  const offT36 = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(offT36.speakerDialTransitioning, false);
  assert.ok(
    Math.abs(offT36.speakerDialAngleDeg - 145) <= 0.5,
    `Expected OFF settled angle +145 +/- 0.5 deg, got ${offT36.speakerDialAngleDeg}`
  );

  // Rapid mid-turn re-click: click ON, step 0.10s, click OFF immediately
  await browser.click(desktopSpeakerPt.x, desktopSpeakerPt.y);
  await browser.evaluate(() => window.__ONESHOT__.step(0.10));
  const midTurn = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(midTurn.audioEnabled, true);
  assert.equal(midTurn.speakerDialTransitioning, true);
  assert.ok(Number.isFinite(midTurn.speakerDialAngleDeg));

  await browser.click(desktopSpeakerPt.x, desktopSpeakerPt.y);
  const reverseT0 = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(reverseT0.audioEnabled, false);
  assert.equal(reverseT0.speakerLedState, 'red');
  assert.equal(reverseT0.speakerDialTransitioning, true);
  assert.ok(
    Number.isFinite(reverseT0.speakerDialAngleDeg) &&
      Math.abs(reverseT0.speakerDialAngleDeg - midTurn.speakerDialAngleDeg) < 2,
    `Rapid reverse must continue smoothly from live angle (${midTurn.speakerDialAngleDeg}), got ${reverseT0.speakerDialAngleDeg}`
  );

  await browser.evaluate(() => window.__ONESHOT__.step(0.36));
  const reverseSettled = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(reverseSettled.speakerDialTransitioning, false);
  assert.ok(
    Math.abs(reverseSettled.speakerDialAngleDeg - 145) <= 0.5,
    `Rapid reverse must settle cleanly at +145 +/- 0.5 deg, got ${reverseSettled.speakerDialAngleDeg}`
  );

  // 4. 3D Speaker Click in ORBIT Mode
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('look');
    window.__ONESHOT__.step(0.95);
  });
  const orbitSnap = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(orbitSnap.state.mode, 'ORBIT');

  const orbitSpeakerPt = projectWorldToViewport(
    orbitSnap.metrics.cameraPosition,
    orbitSnap.metrics.cameraTarget,
    54,
    1280,
    720,
    SPEAKER_CENTER_WORLD
  );

  await browser.mouseMove(orbitSpeakerPt.x, orbitSpeakerPt.y);
  const orbitHoverCursor = await browser.evaluate(() => document.querySelector('#app canvas')?.style.cursor);
  assert.equal(orbitHoverCursor, 'pointer', 'Hovering 3D speaker in ORBIT must show pointer cursor');

  await browser.mouseMove(180, 120);
  const orbitSkyCursor = await browser.evaluate(() => document.querySelector('#app canvas')?.style.cursor);
  assert.notEqual(orbitSkyCursor, 'pointer', 'Moving off speaker onto sky in ORBIT must restore cursor');

  await browser.mouseMove(orbitSpeakerPt.x, orbitSpeakerPt.y);
  await browser.click(orbitSpeakerPt.x, orbitSpeakerPt.y);
  await browser.evaluate(() => window.__ONESHOT__.step(0.36));

  const orbitAfterOn = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(orbitAfterOn.mode, 'ORBIT', 'Clicking 3D speaker in ORBIT must keep mode === ORBIT');
  assert.equal(orbitAfterOn.audioEnabled, true);
  assert.equal(orbitAfterOn.speakerLedState, 'green');
  assert.ok(Math.abs(orbitAfterOn.speakerDialAngleDeg - -45) <= 0.5);

  await browser.click(orbitSpeakerPt.x, orbitSpeakerPt.y);
  await browser.evaluate(() => window.__ONESHOT__.step(0.36));
  const orbitAfterOff = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(orbitAfterOff.mode, 'ORBIT');
  assert.equal(orbitAfterOff.audioEnabled, false);
  assert.equal(orbitAfterOff.speakerLedState, 'red');
  assert.ok(Math.abs(orbitAfterOff.speakerDialAngleDeg - 145) <= 0.5);

  // 5. Terminal `audio` / `music` Command Parity + `help` & `man`
  const cmdParity = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.reset();

    const statusOffOut = b.runCommand('audio');
    const onOut = b.runCommand('audio on');
    b.step(0.36);
    const afterOn = b.getState();

    const statusOnOut = b.runCommand('audio');
    const offOut = b.runCommand('audio off');
    b.step(0.36);
    const afterOff = b.getState();

    const toggleOut = b.runCommand('music toggle');
    b.step(0.36);
    const afterToggle = b.getState();

    const invalidOut = b.runCommand('audio invalid');
    const afterInvalid = b.getState();

    const helpOut = b.runCommand('help');
    const manAudioOut = b.runCommand('man audio');
    const manMusicOut = b.runCommand('man music');

    return {
      statusOffOut,
      onOut,
      afterOn,
      statusOnOut,
      offOut,
      afterOff,
      toggleOut,
      afterToggle,
      invalidOut,
      afterInvalid,
      helpOut,
      manAudioOut,
      manMusicOut,
    };
  });

  assert.ok(cmdParity.statusOffOut.includes('Audio: OFF'));
  assert.ok(cmdParity.statusOffOut.includes('Usage: audio'));
  assert.ok(cmdParity.onOut.includes('[AUDIO] Enabled'));
  assert.equal(cmdParity.afterOn.audioEnabled, true);
  assert.equal(cmdParity.afterOn.speakerLedState, 'green');
  assert.ok(Math.abs(cmdParity.afterOn.speakerDialAngleDeg - -45) <= 0.5);

  assert.ok(cmdParity.statusOnOut.includes('Audio: ON'));
  assert.ok(cmdParity.offOut.includes('[AUDIO] Muted'));
  assert.equal(cmdParity.afterOff.audioEnabled, false);
  assert.equal(cmdParity.afterOff.speakerLedState, 'red');
  assert.ok(Math.abs(cmdParity.afterOff.speakerDialAngleDeg - 145) <= 0.5);

  assert.ok(cmdParity.toggleOut.includes('[AUDIO] Toggled'));
  assert.equal(cmdParity.afterToggle.audioEnabled, true);
  assert.equal(cmdParity.afterToggle.speakerLedState, 'green');
  assert.ok(Math.abs(cmdParity.afterToggle.speakerDialAngleDeg - -45) <= 0.5);

  assert.ok(cmdParity.invalidOut.includes("audio: unknown option 'invalid'"));
  assert.equal(cmdParity.afterInvalid.audioEnabled, true);

  assert.ok(cmdParity.helpOut.includes('audio') && cmdParity.helpOut.includes('look'));
  assert.ok(cmdParity.manAudioOut.includes('AUDIO(1)') && cmdParity.manAudioOut.includes('speaker'));
  assert.ok(cmdParity.manMusicOut.includes('MUSIC(1)') && cmdParity.manMusicOut.includes('speaker'));

  // 6. Accessible Keyboard Toggle & SECRETS_TRAP Guard
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setDeterministic(false);
  });

  const a11yInit = await browser.evaluate(() => {
    const btn = document.getElementById('speaker-a11y-toggle');
    return {
      exists: btn !== null,
      hasSrOnly: btn?.classList.contains('sr-only') ?? false,
      ariaPressed: btn?.getAttribute('aria-pressed'),
      disabled: btn?.hasAttribute('disabled') ?? false,
    };
  });
  assert.equal(a11yInit.exists, true);
  assert.equal(a11yInit.hasSrOnly, true);
  assert.equal(a11yInit.ariaPressed, 'false');
  assert.equal(a11yInit.disabled, false);

  // Activate via Enter and Space
  await browser.evaluate(() => document.getElementById('speaker-a11y-toggle')?.focus());
  await browser.pressKey('Enter', { holdMs: 15 });
  const afterA11yEnter = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    ariaPressed: document.getElementById('speaker-a11y-toggle')?.getAttribute('aria-pressed'),
  }));
  assert.equal(afterA11yEnter.state.audioEnabled, true);
  assert.equal(afterA11yEnter.state.speakerLedState, 'green');
  assert.equal(afterA11yEnter.ariaPressed, 'true');

  await browser.pressKey('Space', { holdMs: 15 });
  const afterA11ySpace = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    ariaPressed: document.getElementById('speaker-a11y-toggle')?.getAttribute('aria-pressed'),
  }));
  assert.equal(afterA11ySpace.state.audioEnabled, false);
  assert.equal(afterA11ySpace.state.speakerLedState, 'red');
  assert.equal(afterA11ySpace.ariaPressed, 'false');

  // Activate via click on #speaker-a11y-toggle, settle at -45 deg, then trigger SECRETS_TRAP
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    document.getElementById('speaker-a11y-toggle')?.click();
    window.__ONESHOT__.step(0.36);
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    window.__ONESHOT__.step(0.5);
  });

  // Attempt 3D speaker click & #speaker-a11y-toggle click during SECRETS_TRAP
  await browser.click(desktopSpeakerPt.x, desktopSpeakerPt.y);
  const duringTrap = await browser.evaluate(() => {
    const btn = document.getElementById('speaker-a11y-toggle');
    btn?.click();
    return {
      state: window.__ONESHOT__.getState(),
      btnDisabled: btn?.disabled ?? false,
      ariaPressed: btn?.getAttribute('aria-pressed'),
      hasTrapClass: document.body.classList.contains('is-secrets-trap'),
    };
  });
  assert.equal(duringTrap.state.mode, 'SECRETS_TRAP');
  assert.equal(duringTrap.btnDisabled, true);
  assert.equal(duringTrap.hasTrapClass, true);
  assert.equal(duringTrap.state.audioEnabled, true, 'Speaker & a11y clicks must be ignored during SECRETS_TRAP');
  assert.equal(duringTrap.state.speakerLedState, 'green');
  assert.equal(duringTrap.ariaPressed, 'true');

  // Verify Escape abort preserves audioEnabled & speaker state
  await browser.evaluate(() => window.__ONESHOT__.setDeterministic(false));
  await browser.pressKey('Escape', { holdMs: 15 });
  const afterEscTrap = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(afterEscTrap.mode, 'TERMINAL');
  assert.equal(afterEscTrap.secretsTrapPhase, 'IDLE');
  assert.equal(afterEscTrap.audioEnabled, true);
  assert.equal(afterEscTrap.speakerLedState, 'green');
  assert.ok(Math.abs(afterEscTrap.speakerDialAngleDeg - -45) <= 0.5);

  // Trigger trap again while audioEnabled === true and step past 9.5s + 1.4s auto-reboot
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    window.__ONESHOT__.step(9.55);
    window.__ONESHOT__.step(1.45);
  });
  const afterTrapReboot = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    ariaPressed: document.getElementById('speaker-a11y-toggle')?.getAttribute('aria-pressed'),
    btnDisabled: document.getElementById('speaker-a11y-toggle')?.disabled ?? false,
  }));
  assert.equal(afterTrapReboot.state.mode, 'TERMINAL');
  assert.equal(afterTrapReboot.state.secretsTrapPhase, 'IDLE');
  assert.equal(afterTrapReboot.btnDisabled, false);
  assert.equal(afterTrapReboot.state.audioEnabled, true, 'audioEnabled: true must persist after trap auto-reboot');
  assert.equal(afterTrapReboot.state.speakerLedState, 'green');
  assert.equal(afterTrapReboot.ariaPressed, 'true');
  assert.ok(Math.abs(afterTrapReboot.state.speakerDialAngleDeg - -45) <= 0.5);

  // 7. Mobile 390x844 Visibility & Touch Tap
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
  });

  const mobileSnap = await browser.evaluate(() => window.__ONESHOT__.getMetrics());
  assert.ok(
    mobileSnap.cameraPosition[2] < 2.5,
    `Mobile terminal camera must stay zoomed in on CRT (z < 2.5), got z=${mobileSnap.cameraPosition[2]}`
  );
  const localCorners = [
    [-0.078, 0.0, -0.075],
    [0.078, 0.0, -0.075],
    [-0.078, 0.296, -0.075],
    [0.078, 0.296, -0.075],
    [-0.078, 0.0, 0.095],
    [0.078, 0.0, 0.095],
    [-0.078, 0.296, 0.095],
    [0.078, 0.296, 0.095],
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [lx, ly, lz] of localCorners) {
    const worldPt = speakerLocalToWorld(lx, ly, lz, true);
    const p = projectWorldToViewport(
      mobileSnap.cameraPosition,
      mobileSnap.cameraTarget,
      42,
      390,
      844,
      worldPt
    );
    assert.ok(
      p.rawX >= 0 && p.rawX <= 390 && p.rawY >= 0 && p.rawY <= 844,
      `Mobile speaker corner (${lx},${ly},${lz}) out of [0..390]x[0..844]: (${p.rawX.toFixed(1)}, ${p.rawY.toFixed(1)})`
    );
    if (p.rawX < minX) minX = p.rawX;
    if (p.rawX > maxX) maxX = p.rawX;
    if (p.rawY < minY) minY = p.rawY;
    if (p.rawY > maxY) maxY = p.rawY;
  }
  const mobileSpeakerW = maxX - minX;
  const mobileSpeakerH = maxY - minY;
  assert.ok(mobileSpeakerW >= 44, `Mobile speaker width must be >= 44px, got ${mobileSpeakerW.toFixed(1)}`);
  assert.ok(mobileSpeakerH >= 60, `Mobile speaker height must be >= 60px, got ${mobileSpeakerH.toFixed(1)}`);

  const mobileSpeakerPt = projectWorldToViewport(
    mobileSnap.cameraPosition,
    mobileSnap.cameraTarget,
    42,
    390,
    844,
    MOBILE_SPEAKER_CENTER_WORLD
  );

  // Blur #terminal-input and tap 3D speaker via real CDP touch event
  await browser.evaluate(() => {
    const inp = document.getElementById('terminal-input');
    if (inp instanceof HTMLElement) inp.blur();
  });
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: mobileSpeakerPt.x, y: mobileSpeakerPt.y, radiusX: 4, radiusY: 4, force: 1, id: 1 }],
  });
  await browser.waitFrames(1);
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await browser.waitFrames(2);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.36);
  });

  const afterMobileTap = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    inputFocused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(afterMobileTap.state.audioEnabled, true, 'Mobile touch tap on speaker must enable audio');
  assert.equal(afterMobileTap.state.speakerLedState, 'green');
  assert.ok(Math.abs(afterMobileTap.state.speakerDialAngleDeg - -45) <= 0.5);
  assert.equal(
    afterMobileTap.inputFocused,
    false,
    'Mobile touch tap on 3D speaker must NOT focus #terminal-input (no onscreen keyboard pop-up)'
  );

  // 8. Reduced Motion & 3x GPU Reset Parity
  await browser.setViewport(1280, 720, 1, false);
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
  });

  await browser.click(desktopSpeakerPt.x, desktopSpeakerPt.y);
  const reducedOn = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(reducedOn.audioEnabled, true);
  assert.equal(reducedOn.speakerLedState, 'green');
  assert.equal(reducedOn.speakerDialTransitioning, false, 'Reduced motion must snap without transitioning');
  assert.ok(
    Math.abs(reducedOn.speakerDialAngleDeg - -45) <= 0.5,
    `Reduced motion must snap immediately to -45 deg, got ${reducedOn.speakerDialAngleDeg}`
  );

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
      b.runCommand('audio on');
      b.step(0.2);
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
    assert.equal(s.state.audioEnabled, false, `Reset #${i + 1}: audioEnabled must be false`);
    assert.equal(s.state.speakerLedState, 'red', `Reset #${i + 1}: speakerLedState must be red`);
    assert.equal(s.state.speakerDialTransitioning, false);
    assert.ok(
      Math.abs(s.state.speakerDialAngleDeg - 145) < 1,
      `Reset #${i + 1}: speakerDialAngleDeg must be 145, got ${s.state.speakerDialAngleDeg}`
    );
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

  // 9. Zero consoleErrors, pageErrors, and networkFailures
  const diag = await browser.getDiagnostics();
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log(
    'TEST_FEAT_003_SPEAKER_DIAL_OK',
    JSON.stringify({
      desktopSpeakerPt,
      orbitSpeakerPt,
      mobileSpeakerPt,
      mobileSpeakerBox: {
        width: Number(mobileSpeakerW.toFixed(1)),
        height: Number(mobileSpeakerH.toFixed(1)),
      },
      geometries: leakResult.baseline.geometries,
      textures: leakResult.baseline.textures,
      programs: leakResult.baseline.programs,
    })
  );
} finally {
  await browser.close();
  await server.close();
}
