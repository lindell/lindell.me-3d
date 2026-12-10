import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function argVal(flag, fallback = '') {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const distDir = argVal('--dist-dir', path.resolve('dist'));
const browserPath = argVal('--browser', '');
const helperPath = argVal('--helper', '');
const outDir = argVal('--out-dir', '');

if (!helperPath) {
  throw new Error('Missing --helper path to cdp_browser.mjs');
}

const { startStaticServer, launchBrowser } = await import(pathToFileURL(helperPath).href);

async function typeText(browser, text) {
  for (const ch of text) {
    await browser.pressKey(ch, { holdMs: 10 });
  }
}

async function sampleSkyPixel(browser) {
  return browser.evaluate(() => {
    window.__ONESHOT__.step(0);
    const canvas = document.querySelector('canvas[data-engine="three-vaporwave"]');
    if (!(canvas instanceof HTMLCanvasElement)) return null;
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return null;
    const px = new Uint8Array(4);
    // Sample upper sky area (x = 20% width, y = 85% from bottom = 15% from top — clear of giant sun)
    const x = Math.floor(gl.drawingBufferWidth * 0.2);
    const y = Math.floor(gl.drawingBufferHeight * 0.85);
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return [px[0], px[1], px[2]];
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
  });

  // 1. Discovery checks: help, ls /, ls -la /dev, cat /dev/README, rm protection
  const discovery = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const helpOut = b.runCommand('help');
    const lsRoot = b.runCommand('ls /');
    const lsDevLong = b.runCommand('ls -la /dev');
    const readme = b.runCommand('cat /dev/README');
    const rmSun = b.runCommand('rm /dev/sun');
    const rmDev = b.runCommand('rm -rf /dev');
    return { helpOut, lsRoot, lsDevLong, readme, rmSun, rmDev };
  });

  assert.ok(discovery.helpOut.includes('ls /dev'), 'help should mention ls /dev');
  assert.ok(discovery.lsRoot.includes('dev/'), 'ls / should list dev/');
  assert.ok(discovery.lsDevLong.includes('crw-rw-rw-'), 'ls -la /dev should display char device mode');
  assert.ok(
    discovery.lsDevLong.includes('sun') &&
      discovery.lsDevLong.includes('waves') &&
      discovery.lsDevLong.includes('sky') &&
      discovery.lsDevLong.includes('README'),
    'ls -la /dev must include sun, waves, sky, README'
  );
  assert.ok(discovery.readme.includes('echo eclipse > /dev/sun'));
  assert.ok(discovery.rmSun.includes('Device or resource busy'), 'rm /dev/sun must be refused');
  assert.ok(discovery.rmDev.includes('Device or resource busy'), 'rm -rf /dev must be refused');

  // 2. Capture clickable /dev/sun card on terminal screen
  const sunCard = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const out = b.runCommand('cat /dev/sun');
    const rawOut = b.runCommand('cat --raw /dev/sun');
    const piped = b.runCommand('cat /dev/sun | grep size');
    b.runCommand('cat /dev/sun');
    return { out, rawOut, piped };
  });

  assert.ok(sunCard.out.includes('[DEV] /dev/sun') && sunCard.out.includes('echo eclipse > /dev/sun'));
  assert.ok(sunCard.rawOut.includes('mode=normal') && sunCard.rawOut.includes('size=1'));
  assert.equal(sunCard.piped.trim(), 'size=1');

  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    await browser.screenshot(path.join(outDir, 'dev_terminal_card.png'));
  }

  // 3. Test /dev/sun mutations + eclipse visual verification
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('orbit');
    window.__ONESHOT__.step(0.1);
  });
  const baseSkyOrbit = await sampleSkyPixel(browser);

  const sunResults = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const events = [];
    const onEv = (e) => events.push(e.detail);
    window.addEventListener('lindell:shell-event', onEv);

    const bad = b.runCommand('echo banana > /dev/sun');
    const eclipseOut = b.runCommand('echo eclipse > /dev/sun');
    b.step(2.5);
    const eclipseState = b.getState().dev.sun;

    window.removeEventListener('lindell:shell-event', onEv);
    return { bad, eclipseOut, eclipseState, events };
  });

  assert.ok(sunResults.bad.includes("unknown value 'banana'"));
  assert.ok(sunResults.eclipseOut.includes('[DEV/SUN] solar eclipse'));
  assert.equal(sunResults.eclipseState.mode, 'eclipse');
  assert.ok(sunResults.eclipseState.eclipse > 0.9, `Expected eclipse near 1, got ${sunResults.eclipseState.eclipse}`);
  assert.ok(
    sunResults.events.some((e) => e.type === 'dev_write' && e.device === '/dev/sun'),
    'dev_write event must be emitted'
  );

  const eclipseSkyOrbit = await sampleSkyPixel(browser);
  assert.ok(baseSkyOrbit && eclipseSkyOrbit, 'Must sample WebGL sky pixels');
  const baseLuma = baseSkyOrbit[0] + baseSkyOrbit[1] + baseSkyOrbit[2];
  const eclipseLuma = eclipseSkyOrbit[0] + eclipseSkyOrbit[1] + eclipseSkyOrbit[2];
  assert.ok(
    eclipseLuma < baseLuma - 30,
    `Eclipse must visibly dim sky (base=${baseSkyOrbit.join(',')} vs eclipse=${eclipseSkyOrbit.join(',')})`
  );

  if (outDir) {
    await browser.screenshot(path.join(outDir, 'dev_sun_eclipse.png'));
  }

  // Test sun size 2.5, set, high, reset
  const sunModes = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.runCommand('echo reset > /dev/sun');
    b.runCommand('echo 2.5 > /dev/sun');
    b.step(1.5);
    const big = b.getState().dev.sun;
    b.runCommand('echo set > /dev/sun');
    b.step(1.5);
    const sunk = b.getState().dev.sun;
    b.runCommand('echo high > /dev/sun');
    b.step(1.5);
    const high = b.getState().dev.sun;
    b.runCommand('echo reset > /dev/sun');
    b.step(1.5);
    const normal = b.getState().dev.sun;
    return { big, sunk, high, normal };
  });

  assert.equal(sunModes.big.size, 2.5);
  assert.equal(sunModes.sunk.mode, 'set');
  assert.ok(sunModes.sunk.elevation < 0);
  assert.equal(sunModes.high.mode, 'high');
  assert.ok(sunModes.high.elevation > 10);
  assert.equal(sunModes.normal.mode, 'normal');
  assert.equal(sunModes.normal.size, 1);

  // 4. Test /dev/waves mutations (including relative path in /dev)
  const waveResults = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const card = b.runCommand('cat /dev/waves');
    const bad = b.runCommand('echo nope > /dev/waves');
    const storm = b.runCommand('echo storm > /dev/waves');
    b.step(1.5);
    const stormState = b.getState().dev.waves;
    const flat = b.runCommand('echo 0 > /dev/waves');
    b.step(1.5);
    const flatState = b.getState().dev.waves;
    const rev = b.runCommand('echo -2 > /dev/waves');
    b.step(1.5);
    const revState = b.getState().dev.waves;
    b.runCommand('cd /dev');
    b.runCommand('echo 3.5 > waves');
    b.step(1.5);
    const relState = b.getState().dev.waves;
    b.runCommand('cd ~');
    return { card, bad, storm, stormState, flat, flatState, rev, revState, relState };
  });

  assert.ok(waveResults.card.includes('[DEV] /dev/waves'));
  assert.ok(waveResults.bad.includes("unknown value 'nope'"));
  assert.equal(waveResults.stormState.amplitude, 4);
  assert.equal(waveResults.stormState.direction, 'forward');
  assert.equal(waveResults.flatState.amplitude, 0);
  assert.equal(waveResults.flatState.direction, 'flat');
  assert.equal(waveResults.revState.amplitude, 2);
  assert.equal(waveResults.revState.direction, 'reverse');
  assert.equal(waveResults.relState.amplitude, 3.5);

  // 5. Test /dev/sky mutations + visual pixel check + palette clearing
  const skyResults = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const card = b.runCommand('cat /dev/sky');
    const bad = b.runCommand('echo notacolor > /dev/sky');
    const hexOut = b.runCommand('echo #00ffaa > /dev/sky');
    b.runCommand('echo 2.2 > /dev/sun');
    b.runCommand('echo storm > /dev/waves');
    b.step(2.0);
    const hexState = b.getState().dev.sky;
    return { card, bad, hexOut, hexState };
  });

  assert.ok(skyResults.card.includes('[DEV] /dev/sky'));
  assert.ok(skyResults.bad.includes('expected #RRGGBB'));
  assert.ok(skyResults.hexOut.includes('#00FFAA'));
  assert.equal(skyResults.hexState.mode, 'color');
  assert.ok(skyResults.hexState.blend > 0.9);

  const cyberSkyOrbit = await sampleSkyPixel(browser);
  assert.ok(cyberSkyOrbit, 'Must sample cyber sky pixel');
  assert.ok(
    cyberSkyOrbit[1] > cyberSkyOrbit[0] + 25,
    `Cyber #00ffaa sky should have green > red, got RGB(${cyberSkyOrbit.join(',')})`
  );

  if (outDir) {
    await browser.screenshot(path.join(outDir, 'dev_sky_waves_combo.png'));
  }

  // Test rainbow, palette override clearing, and reset()
  const skyCleanup = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.runCommand('echo rainbow > /dev/sky');
    b.step(1.0);
    const rainbowState = b.getState().dev.sky;
    b.runCommand('palette midnight');
    b.step(1.5);
    const afterPalette = b.getState().dev.sky;
    b.reset();
    const afterReset = b.getState().dev;
    return { rainbowState, afterPalette, afterReset };
  });

  assert.equal(skyCleanup.rainbowState.mode, 'rainbow');
  assert.equal(skyCleanup.afterPalette.mode, 'palette');
  assert.equal(skyCleanup.afterReset.sun.mode, 'normal');
  assert.equal(skyCleanup.afterReset.waves.amplitude, 1);
  assert.equal(skyCleanup.afterReset.sky.mode, 'palette');

  // 6. Test real keyboard typing + Tab completion after `>` without space
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(false);
    window.__ONESHOT__.reset();
  });
  await browser.click(640, 360);
  await typeText(browser, 'echo eclipse>/dev/su');
  await browser.pressKey('Tab', { holdMs: 20 });
  await browser.pressKey('Enter', { holdMs: 20 });
  await browser.waitFrames(4);
  const afterTab = await browser.evaluate(() => ({
    lastCommand: window.__ONESHOT__.getState().lastCommand,
    sunMode: window.__ONESHOT__.getState().dev.sun.mode,
    termText: window.__ONESHOT__.getTerminalText(),
  }));
  assert.equal(afterTab.lastCommand, 'echo eclipse>/dev/sun');
  assert.equal(afterTab.sunMode, 'eclipse');
  assert.ok(afterTab.termText.includes('[DEV/SUN] solar eclipse'));

  const diag = await browser.getDiagnostics();
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log('TEST_DEV_WORLD_DEVICES_OK');
} finally {
  await browser.close();
  await server.close();
}
