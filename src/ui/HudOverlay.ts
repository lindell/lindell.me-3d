import { SceneMode, VaporwaveScene } from '../scene/VaporwaveScene';
import { TerminalA11yLinks } from './TerminalA11yLinks';

export interface HudOverlayController {
  syncFromScene(): void;
  dispose(): void;
}

const MAX_A11Y_OUTPUT_ENTRIES = 10;

function describeModeAnnouncement(mode: SceneMode): string | null {
  switch (mode) {
    case 'CV_VIEW':
      return 'Opened live CV dialog. Press Tab to navigate controls or Escape to return to terminal.';
    case 'PROJECTS_VIEW':
      return 'Opened projects showcase dialog. Press Tab to browse projects or Escape to return to terminal.';
    case 'ORBIT':
      return 'Entered 3D orbit view. Press Tab for controls or Escape to return to terminal.';
    case 'TERMINAL':
      return 'Returned to terminal.';
    default:
      return null;
  }
}

/**
 * Coordinates DOM accessibility overlays (`#terminal-a11y-links`, `#speaker-a11y-toggle`,
 * `#orbit-a11y-return`, `#terminal-a11y-output`, and `#scene-a11y-status`),
 * palette dataset syncing, and `body.is-secrets-trap` pointer-events gating with
 * `#ui-overlay` (`pointer-events: none` so canvas interactions pass straight through).
 */
export function createHudOverlay(scene: VaporwaveScene): HudOverlayController {
  const uiOverlay = document.getElementById('ui-overlay');
  const speakerA11yBtn = document.getElementById('speaker-a11y-toggle') as HTMLButtonElement | null;
  const orbitReturnBtn = document.getElementById('orbit-a11y-return') as HTMLButtonElement | null;
  const terminalOutputLog = document.getElementById('terminal-a11y-output');
  const sceneStatusEl = document.getElementById('scene-a11y-status');

  const terminalA11yLinks = uiOverlay
    ? new TerminalA11yLinks({
        container: uiOverlay,
        onFocusItem: (itemId) => {
          scene.setFocusedTerminalItem(itemId);
        },
        onActivateItem: (itemId) => {
          scene.activateTerminalItem(itemId, false);
        },
      })
    : null;

  let lastMode: SceneMode | null = null;
  let lastAudioEnabled: boolean | null = null;
  let hasInitializedStatus = false;

  const announceStatus = (message: string): void => {
    if (!sceneStatusEl) return;
    // Clear then set so repeated announcements still trigger assistive technology
    if (sceneStatusEl.textContent === message) {
      sceneStatusEl.textContent = '';
    }
    sceneStatusEl.textContent = message;
  };

  const appendTerminalOutputLog = (text: string): void => {
    if (!terminalOutputLog) return;
    const cleaned = text.trim();
    if (!cleaned) return;
    const entry = document.createElement('p');
    entry.textContent = cleaned.replace(/\s*\n\s*/g, ' · ');
    terminalOutputLog.appendChild(entry);
    while (terminalOutputLog.childElementCount > MAX_A11Y_OUTPUT_ENTRIES) {
      terminalOutputLog.removeChild(terminalOutputLog.firstElementChild!);
    }
  };

  const syncTerminalLinks = (): void => {
    const state = scene.getState();
    const enabled = state.mode === 'TERMINAL';
    terminalA11yLinks?.sync(scene.getVisibleTerminalItems(), enabled);
  };

  scene.setOnVisibleTerminalItemsChange(syncTerminalLinks);
  scene.setOnTerminalOutput(appendTerminalOutputLog);
  scene.setEmptyTabHandler(
    (reverse) =>
      terminalA11yLinks?.focusFromCommand(
        reverse,
        scene.getTerminalTabAnchorLineId(),
        scene.isTerminalScrolledBack()
      ) ?? false
  );

  const syncFromScene = (): void => {
    const state = scene.getState();
    document.documentElement.dataset.palette = state.palette;
    const isTrap = state.mode === 'SECRETS_TRAP';
    const isModalOverlay = state.mode === 'CV_VIEW' || state.mode === 'PROJECTS_VIEW';
    const isOrbit = state.mode === 'ORBIT';
    document.body.classList.toggle('is-secrets-trap', isTrap);

    if (speakerA11yBtn) {
      const label = state.audioEnabled ? 'Mute speaker audio' : 'Enable speaker audio';
      const hideSpeaker = isTrap || isModalOverlay;
      speakerA11yBtn.disabled = isTrap;
      speakerA11yBtn.tabIndex = hideSpeaker ? -1 : 0;
      speakerA11yBtn.setAttribute('aria-hidden', String(hideSpeaker));
      speakerA11yBtn.setAttribute('aria-pressed', String(state.audioEnabled));
      speakerA11yBtn.setAttribute('aria-label', label);
      speakerA11yBtn.textContent = label;
      if (hideSpeaker && document.activeElement === speakerA11yBtn) {
        speakerA11yBtn.blur();
      }
    }

    if (orbitReturnBtn) {
      orbitReturnBtn.hidden = !isOrbit;
      orbitReturnBtn.disabled = !isOrbit;
      orbitReturnBtn.tabIndex = isOrbit ? 0 : -1;
      orbitReturnBtn.setAttribute('aria-hidden', String(!isOrbit));
      if (!isOrbit && document.activeElement === orbitReturnBtn) {
        orbitReturnBtn.blur();
      }
    }

    terminalA11yLinks?.sync(
      scene.getVisibleTerminalItems(),
      state.mode === 'TERMINAL'
    );

    if (hasInitializedStatus) {
      if (lastMode !== state.mode) {
        const announcement = describeModeAnnouncement(state.mode);
        if (announcement && !(lastMode === 'INTRO' && state.mode === 'TERMINAL')) {
          announceStatus(announcement);
        }
      } else if (lastAudioEnabled !== state.audioEnabled) {
        announceStatus(state.audioEnabled ? 'Speaker audio enabled.' : 'Speaker audio muted.');
      }
    }
    lastMode = state.mode;
    lastAudioEnabled = state.audioEnabled;
    hasInitializedStatus = true;
  };

  const onSpeakerA11yClick = (): void => {
    if (scene.getState().mode === 'SECRETS_TRAP') return;
    scene.toggleAudio();
    syncFromScene();
  };

  const onSpeakerA11yFocus = (): void => {
    scene.setSpeakerFocused(true);
  };

  const onSpeakerA11yBlur = (): void => {
    scene.setSpeakerFocused(false);
  };

  const onOrbitReturnClick = (): void => {
    if (scene.getState().mode !== 'ORBIT') return;
    scene.returnToTerminal();
  };

  speakerA11yBtn?.addEventListener('click', onSpeakerA11yClick);
  speakerA11yBtn?.addEventListener('focus', onSpeakerA11yFocus);
  speakerA11yBtn?.addEventListener('blur', onSpeakerA11yBlur);
  orbitReturnBtn?.addEventListener('click', onOrbitReturnClick);

  syncFromScene();

  return {
    syncFromScene,
    dispose() {
      speakerA11yBtn?.removeEventListener('click', onSpeakerA11yClick);
      speakerA11yBtn?.removeEventListener('focus', onSpeakerA11yFocus);
      speakerA11yBtn?.removeEventListener('blur', onSpeakerA11yBlur);
      orbitReturnBtn?.removeEventListener('click', onOrbitReturnClick);
      scene.setOnVisibleTerminalItemsChange(null);
      scene.setOnTerminalOutput(null);
      scene.setEmptyTabHandler(null);
      terminalA11yLinks?.dispose();
    },
  };
}
