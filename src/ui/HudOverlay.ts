import { VaporwaveScene } from '../scene/VaporwaveScene';
import { TerminalA11yLinks } from './TerminalA11yLinks';

export interface HudOverlayController {
  syncFromScene(): void;
  dispose(): void;
}

/**
 * Coordinates DOM accessibility overlays (`#terminal-a11y-links` and `#speaker-a11y-toggle`),
 * palette dataset syncing, and `body.is-secrets-trap` pointer-events gating with
 * `#ui-overlay` (`pointer-events: none` so canvas interactions pass straight through).
 */
export function createHudOverlay(scene: VaporwaveScene): HudOverlayController {
  const uiOverlay = document.getElementById('ui-overlay');
  const speakerA11yBtn = document.getElementById('speaker-a11y-toggle') as HTMLButtonElement | null;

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

  const syncTerminalLinks = (): void => {
    const state = scene.getState();
    const enabled = state.mode === 'TERMINAL';
    terminalA11yLinks?.sync(scene.getVisibleTerminalItems(), enabled);
  };

  scene.setOnVisibleTerminalItemsChange(syncTerminalLinks);
  scene.setEmptyTabHandler((reverse) => terminalA11yLinks?.focusEdge(reverse) ?? false);

  const syncFromScene = (): void => {
    const state = scene.getState();
    document.documentElement.dataset.palette = state.palette;
    const isTrap = state.mode === 'SECRETS_TRAP';
    document.body.classList.toggle('is-secrets-trap', isTrap);

    if (speakerA11yBtn) {
      const label = state.audioEnabled ? 'Mute speaker audio' : 'Enable speaker audio';
      speakerA11yBtn.disabled = isTrap;
      speakerA11yBtn.setAttribute('aria-pressed', String(state.audioEnabled));
      speakerA11yBtn.setAttribute('aria-label', label);
      speakerA11yBtn.textContent = label;
    }

    terminalA11yLinks?.sync(
      scene.getVisibleTerminalItems(),
      state.mode === 'TERMINAL'
    );
  };

  const onSpeakerA11yClick = (): void => {
    if (scene.getState().mode === 'SECRETS_TRAP') return;
    scene.toggleAudio();
    syncFromScene();
    speakerA11yBtn?.blur();
    if (scene.getState().mode === 'TERMINAL') {
      scene.focusTerminal();
    }
  };

  speakerA11yBtn?.addEventListener('click', onSpeakerA11yClick);

  syncFromScene();

  return {
    syncFromScene,
    dispose() {
      speakerA11yBtn?.removeEventListener('click', onSpeakerA11yClick);
      scene.setOnVisibleTerminalItemsChange(null);
      scene.setEmptyTabHandler(null);
      terminalA11yLinks?.dispose();
    },
  };
}
