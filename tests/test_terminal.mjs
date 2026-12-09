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
    await browser.pressKey(ch, { holdMs: 12 });
  }
}

async function dispatchComboKey(browser, { key, code, keyCode, modifiers = 0 }) {
  await browser.send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key,
    code,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode,
    modifiers,
  });
  await browser.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key,
    code,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode,
    modifiers,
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
    window.__ONESHOT__.step(1.4);
    window.__ONESHOT__.setDeterministic(false);
  });

  // 1. Verify initial state, boot text, and #terminal-input accessibility
  const bootInfo = await browser.evaluate(() => {
    const input = document.getElementById('terminal-input');
    return {
      state: window.__ONESHOT__.getState(),
      text: window.__ONESHOT__.getTerminalText(),
      hasInput: Boolean(input),
      isFocused: document.activeElement === input,
    };
  });

  assert.equal(bootInfo.state.mode, 'TERMINAL');
  assert.equal(bootInfo.state.cwd, '/home/johan');
  assert.equal(bootInfo.state.lastCommand, 'ls');
  assert.equal(bootInfo.hasInput, true, '#terminal-input must exist');
  assert.ok(bootInfo.text.includes("LINDELL.ME OS v1.0 // TYPE 'help'"));
  assert.ok(bootInfo.text.includes('about.txt  cv.html  projects/  links/'));

  // 2. Test VirtualFS mutations, pipes, quotes, escapes, find, grep, tree, cd, rm safety
  const fsChecks = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const events = [];
    const onEv = (e) => events.push(e.detail);
    window.addEventListener('lindell:shell-event', onEv);

    const out = {};
    out.whoami = b.runCommand('whoami');
    out.uname = b.runCommand('uname -a');
    out.pwd0 = b.runCommand('pwd');
    out.mkdir = b.runCommand('mkdir -p notes/sub');
    out.touch = b.runCommand('touch notes/.hidden');
    out.lsHidden = b.runCommand('ls -la notes');
    out.echoWrite = b.runCommand('echo "hello | world" > notes/msg.txt');
    out.echoAppend = b.runCommand("echo 'line\\ two' >> notes/msg.txt");
    out.catMsg = b.runCommand('cat notes/msg.txt');
    out.failedRedirect = b.runCommand('cat missing.txt > notes/msg.txt');
    out.catMsgAfterFail = b.runCommand('cat notes/msg.txt');
    out.cdSub = b.runCommand('cd notes/sub');
    out.cwdInSub = b.getState().cwd;
    out.cdBack = b.runCommand('cd -');
    out.cwdAfterDash = b.getState().cwd;
    out.cdUp = b.runCommand('cd ..');
    out.cwdInHome = b.getState().cwd;
    out.cdTilde = b.runCommand('cd ~');
    out.tree = b.runCommand('tree');
    out.findMd = b.runCommand('find -name "*.md"');
    out.grepPipe = b.runCommand('cat cv.html | grep -i google');
    out.catRawCv = b.runCommand('cat --raw cv.html');
    out.eventsAfterRaw = [...events];

    // Action-on-view triggers
    out.catCv = b.runCommand('cat cv.html');
    out.cvCmd = b.runCommand('cv');
    out.openCv = b.runCommand('open cv.html');
    out.catRawMultiGitter = b.runCommand('cat --raw projects/multi-gitter.md');
    out.eventsBeforeOpenProjects = [...events];
    out.catMultiGitter = b.runCommand('cat projects/multi-gitter.md');
    out.openMultiGitter = b.runCommand('open projects/multi-gitter.md');
    out.catProjectsDir = b.runCommand('cat projects');
    out.openProjectsDir = b.runCommand('open projects');
    out.projectsCmd = b.runCommand('projects');
    out.catGithubUrl = b.runCommand('cat links/github.url');
    b.setView('terminal');
    out.catAbout = b.runCommand('cat about.txt');
    out.manLs = b.runCommand('man ls');
    out.neofetch = b.runCommand('neofetch');
    out.syntaxErr = b.runCommand('echo "unterminated');
    out.pipeErr = b.runCommand('ls |');

    // rm & rm -rf / protection
    out.rmRoot = b.runCommand('rm -rf /');
    out.rmDirNoFlag = b.runCommand('rm notes');
    out.rmDirRf = b.runCommand('rm -rf notes');
    out.lsAfterRm = b.runCommand('ls');

    // World command stubs
    out.palette = b.runCommand('palette midnight');
    out.crt = b.runCommand('crt low');
    out.reboot = b.runCommand('reboot');
    out.history = b.runCommand('history');
    out.lastCommand = b.getState().lastCommand;

    window.removeEventListener('lindell:shell-event', onEv);
    return { out, events };
  });

  assert.equal(fsChecks.out.whoami, 'johan');
  assert.ok(fsChecks.out.uname.includes('LindellOS'));
  assert.equal(fsChecks.out.pwd0, '/home/johan');
  assert.ok(fsChecks.out.lsHidden.includes('.hidden'), 'ls -la must show hidden files');
  assert.ok(fsChecks.out.lsHidden.includes('./') && fsChecks.out.lsHidden.includes('../'));
  assert.equal(fsChecks.out.catMsg, 'hello | world\nline\\ two');
  assert.ok(fsChecks.out.failedRedirect.includes('No such file or directory'));
  assert.equal(
    fsChecks.out.catMsgAfterFail,
    'hello | world\nline\\ two',
    'Failed command before > redirect must not overwrite target file'
  );
  assert.equal(fsChecks.out.cwdInSub, '/home/johan/notes/sub');
  assert.equal(fsChecks.out.cwdAfterDash, '/home/johan');
  assert.equal(fsChecks.out.cwdInHome, '/home');
  assert.ok(fsChecks.out.tree.includes('projects/'));
  assert.ok(fsChecks.out.findMd.includes('multi-gitter.md'));
  assert.ok(fsChecks.out.findMd.includes('jsbarcode.md'));

  // Action-on-view assertions
  assert.ok(fsChecks.out.grepPipe.includes('Google'), 'Piped cat cv.html | grep should output matching text');
  assert.ok(fsChecks.out.catRawCv.includes('Linkoping University'), 'cat --raw cv.html should print raw text');
  assert.equal(
    fsChecks.out.eventsAfterRaw.length,
    0,
    'Piped cat and cat --raw must NOT emit open_cv event'
  );
  const openCvEvents = fsChecks.events.filter((e) => e.type === 'open_cv');
  assert.equal(openCvEvents.length, 3, 'cat cv.html, cv, and open cv.html must each emit open_cv');

  assert.ok(fsChecks.out.catRawMultiGitter.includes('https://github.com/lindell/multi-gitter'));
  assert.equal(
    fsChecks.out.eventsBeforeOpenProjects.some((e) => e.type === 'open_projects'),
    false,
    'cat --raw projects/multi-gitter.md must NOT emit open_projects'
  );
  const openProjectsEvents = fsChecks.events.filter((e) => e.type === 'open_projects');
  assert.equal(
    openProjectsEvents.length,
    5,
    'cat/open projects/multi-gitter.md, cat/open projects, and projects must each emit open_projects'
  );
  const openUrlEvents = fsChecks.events.filter((e) => e.type === 'open_url');
  assert.deepEqual(
    openUrlEvents.map((e) => e.url),
    ['https://github.com/lindell'],
    'cat links/github.url must emit exact URL'
  );

  assert.ok(fsChecks.out.catAbout.includes('Google') && fsChecks.out.catAbout.includes('Stockholm'));
  assert.ok(fsChecks.out.manLs.includes('Usage: ls'));
  assert.ok(fsChecks.out.neofetch.includes('RetroCRT-88'));
  assert.ok(fsChecks.out.neofetch.includes('/________\\'));
  assert.ok(fsChecks.out.neofetch.includes('     JsBarcode'));
  assert.ok(fsChecks.out.syntaxErr.includes('Syntax error'));
  assert.ok(fsChecks.out.pipeErr.includes('Syntax error'));
  assert.ok(fsChecks.out.rmRoot.includes('refusing to remove'), 'rm -rf / must be safely refused');
  assert.ok(fsChecks.out.rmDirNoFlag.includes('Is a directory'));
  assert.equal(fsChecks.out.lsAfterRm.includes('notes/'), false, 'rm -rf notes should remove directory');
  assert.ok(fsChecks.events.some((e) => e.type === 'palette' && e.palette === 'midnight'));
  assert.ok(fsChecks.events.some((e) => e.type === 'crt' && e.preset === 'low'));
  assert.ok(fsChecks.events.some((e) => e.type === 'reboot'));
  assert.ok(fsChecks.out.history.includes('whoami'));
  assert.equal(fsChecks.out.lastCommand, 'history');

  // 3. Reset before real browser keyboard & interaction tests
  await browser.evaluate(() => window.__ONESHOT__.reset());
  await browser.click(640, 360);

  // Real keystroke line editing: type "exho", move Left x2, Backspace, type "c", End, " edited", Enter
  await typeText(browser, 'exho');
  await browser.pressKey('ArrowLeft');
  await browser.pressKey('ArrowLeft');
  await browser.pressKey('Backspace');
  await typeText(browser, 'c');
  await dispatchComboKey(browser, { key: 'End', code: 'End', keyCode: 35 });
  await typeText(browser, ' edited');
  await browser.pressKey('Enter');

  const afterEdit = await browser.evaluate(() => ({
    lastCommand: window.__ONESHOT__.getState().lastCommand,
    text: window.__ONESHOT__.getTerminalText(),
  }));
  assert.equal(afterEdit.lastCommand, 'echo edited', 'ArrowLeft/Backspace/End editing should produce "echo edited"');
  assert.ok(afterEdit.text.includes('\nedited'), 'Terminal output should include "edited"');

  // Real Tab autocomplete: "neo" + Tab -> "neofetch " + Enter
  await typeText(browser, 'neo');
  await browser.pressKey('Tab');
  await browser.pressKey('Enter');
  const afterTabCmd = await browser.evaluate(() => ({
    lastCommand: window.__ONESHOT__.getState().lastCommand,
    text: window.__ONESHOT__.getTerminalText(),
  }));
  assert.equal(afterTabCmd.lastCommand, 'neofetch');
  assert.ok(afterTabCmd.text.includes('johan@lindell.me'));

  // Real Tab path autocomplete: "cat --raw pro" + Tab + "jsb" + Tab + Enter
  await typeText(browser, 'cat --raw pro');
  await browser.pressKey('Tab');
  await typeText(browser, 'jsb');
  await browser.pressKey('Tab');
  await browser.pressKey('Enter');
  const afterTabPath = await browser.evaluate(() => ({
    lastCommand: window.__ONESHOT__.getState().lastCommand,
    text: window.__ONESHOT__.getTerminalText(),
  }));
  assert.equal(afterTabPath.lastCommand, 'cat --raw projects/jsbarcode.md');
  assert.ok(afterTabPath.text.includes('JsBarcode'));

  // Real Tab command completion after a pipe: "cat cv" + Tab + "| gr" + Tab + "-i google" + Enter
  await typeText(browser, 'cat cv');
  await browser.pressKey('Tab');
  await typeText(browser, '| gr');
  await browser.pressKey('Tab');
  await typeText(browser, '-i google');
  await browser.pressKey('Enter');
  const afterTabPipe = await browser.evaluate(() => ({
    lastCommand: window.__ONESHOT__.getState().lastCommand,
    text: window.__ONESHOT__.getTerminalText(),
  }));
  assert.equal(afterTabPipe.lastCommand, 'cat cv.html | grep -i google');
  assert.ok(afterTabPipe.text.includes('Role: Software Engineer @ Google'));

  // Real Up/Down history recall
  await browser.pressKey('ArrowUp');
  await browser.pressKey('ArrowUp');
  await browser.pressKey('ArrowUp');
  await browser.pressKey('Enter');
  const afterHistoryUp = await browser.evaluate(() => window.__ONESHOT__.getState().lastCommand);
  assert.equal(afterHistoryUp, 'neofetch', 'Three ArrowUp presses should recall neofetch');

  // Real Ctrl+C cancels current input without submitting
  await typeText(browser, 'rm -rf /tmp');
  await dispatchComboKey(browser, { key: 'c', code: 'KeyC', keyCode: 67, modifiers: 2 });
  const afterCtrlC = await browser.evaluate(() => ({
    lastCommand: window.__ONESHOT__.getState().lastCommand,
    text: window.__ONESHOT__.getTerminalText(),
  }));
  assert.equal(afterCtrlC.lastCommand, 'neofetch', 'Ctrl+C must not execute typed command');
  assert.ok(afterCtrlC.text.includes('rm -rf /tmp^C'), 'Ctrl+C should echo ^C');

  // Real wheel scrollback & Shift+PageUp/PageDown
  await browser.wheel(640, 360, -240, { steps: 3 });
  await dispatchComboKey(browser, { key: 'PageUp', code: 'PageUp', keyCode: 33, modifiers: 8 });
  await dispatchComboKey(browser, { key: 'PageDown', code: 'PageDown', keyCode: 34, modifiers: 8 });

  // Real Ctrl+L clears screen
  await dispatchComboKey(browser, { key: 'l', code: 'KeyL', keyCode: 76, modifiers: 2 });
  const afterCtrlL = await browser.evaluate(() => window.__ONESHOT__.getTerminalText());
  assert.equal(afterCtrlL.includes('JsBarcode'), false, 'Ctrl+L should clear scrollback screen');

  // Real "look" command transitions to ORBIT mode & updates HUD pill
  await typeText(browser, 'look');
  await browser.pressKey('Enter');
  const afterLook = await browser.evaluate(() => ({
    mode: window.__ONESHOT__.getState().mode,
    pillLabel: document.querySelector('[data-action="orbit"]')?.textContent?.trim(),
  }));
  assert.equal(afterLook.mode, 'ORBIT');
  assert.equal(afterLook.pillLabel, 'TERMINAL');

  // 4. Verify reset() restores clean initial FS, cwd, boot output, and zero GPU leaks
  const leak = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.setDeterministic(true);
    b.reset();
    const baseMetrics = b.getMetrics();
    for (let i = 0; i < 4; i++) {
      b.runCommand('mkdir temp_dir');
      b.runCommand('echo test > temp_dir/a.txt');
      b.runCommand('neofetch');
      b.runCommand('tree');
      b.reset();
    }
    const finalMetrics = b.getMetrics();
    const state = b.getState();
    const text = b.getTerminalText();
    return { baseMetrics, finalMetrics, state, text };
  });

  assert.equal(leak.state.mode, 'TERMINAL');
  assert.equal(leak.state.cwd, '/home/johan');
  assert.equal(leak.state.lastCommand, 'ls');
  assert.ok(leak.text.includes("LINDELL.ME OS v1.0 // TYPE 'help'"));
  assert.equal(leak.text.includes('temp_dir'), false, 'reset() must restore initial FS');
  assert.equal(leak.finalMetrics.geometries, leak.baseMetrics.geometries, 'No geometry leaks across reset()');
  assert.equal(leak.finalMetrics.textures, leak.baseMetrics.textures, 'No texture leaks across reset()');

  const diag = await browser.getDiagnostics();
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log('TEST_TERMINAL_OK');
} finally {
  await browser.close();
  await server.close();
}
