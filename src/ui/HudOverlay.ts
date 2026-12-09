import { VaporwaveScene } from '../scene/VaporwaveScene';
import { HelpDrawer } from './HelpDrawer';

export interface HudOverlayController {
  syncFromScene(): void;
  dispose(): void;
}

/**
 * Binds the top-right pixel-pill HUD (`LOOK AROUND`, `HELP`, `AUDIO`) and the
 * `[HELP]` quick-command drawer with pointer-events hygiene (`#ui-overlay` has
 * pointer-events: none; interactive controls have pointer-events: auto).
 */
export function createHudOverlay(scene: VaporwaveScene): HudOverlayController {
  const uiOverlay = document.getElementById('ui-overlay');
  const orbitBtn = document.querySelector<HTMLButtonElement>('[data-action="orbit"]');
  const helpBtn = document.querySelector<HTMLButtonElement>('[data-action="help"]');
  const audioBtn = document.querySelector<HTMLButtonElement>('[data-action="audio"]');

  const helpDrawer = uiOverlay
    ? new HelpDrawer({
        container: uiOverlay,
        onSelectCommand: (cmd) => {
          scene.playUiTick();
          scene.executeHelpChipCommand(cmd);
        },
        onChipHover: () => {
          scene.playUiTick();
        },
      })
    : null;

  const syncFromScene = (): void => {
    const state = scene.getState();
    document.documentElement.dataset.palette = state.palette;
    const isTrap = state.mode === 'SECRETS_TRAP';
    document.body.classList.toggle('is-secrets-trap', isTrap);
    const isOrbit = state.mode === 'ORBIT';
    if (orbitBtn) {
      orbitBtn.textContent = isOrbit ? 'TERMINAL' : 'LOOK AROUND';
      orbitBtn.setAttribute('aria-pressed', String(isOrbit));
      orbitBtn.setAttribute('aria-label', isOrbit ? 'Return to terminal view' : 'Look around 3D scene');
    }
    if (helpBtn) {
      helpBtn.setAttribute('aria-pressed', String(state.helpOpen));
      helpBtn.setAttribute('aria-expanded', String(state.helpOpen));
    }
    if (audioBtn) {
      audioBtn.setAttribute('aria-pressed', String(state.audioEnabled));
      audioBtn.setAttribute('aria-label', state.audioEnabled ? 'Mute audio' : 'Enable audio');
    }
    helpDrawer?.setOpen(state.helpOpen && !isTrap);
  };

  const onOrbitClick = (): void => {
    if (scene.getState().mode === 'SECRETS_TRAP') return;
    scene.playUiTick();
    scene.toggleOrbitMode();
    orbitBtn?.blur();
    syncFromScene();
  };

  const onHelpClick = (): void => {
    if (scene.getState().mode === 'SECRETS_TRAP') return;
    scene.playUiTick();
    const next = !scene.getState().helpOpen;
    scene.setHelpOpen(next);
    syncFromScene();
    if (!next && scene.getState().mode === 'TERMINAL') {
      helpBtn?.blur();
      scene.focusTerminal();
    }
  };

  const onAudioClick = (): void => {
    if (scene.getState().mode === 'SECRETS_TRAP') return;
    const next = !scene.getState().audioEnabled;
    scene.setAudioEnabled(next);
    syncFromScene();
    if (scene.getState().mode === 'TERMINAL' && !scene.getState().helpOpen) {
      audioBtn?.blur();
      scene.focusTerminal();
    }
  };

  const onPillHover = (): void => {
    scene.playUiTick();
  };

  orbitBtn?.addEventListener('click', onOrbitClick);
  helpBtn?.addEventListener('click', onHelpClick);
  audioBtn?.addEventListener('click', onAudioClick);

  orbitBtn?.addEventListener('pointerenter', onPillHover);
  helpBtn?.addEventListener('pointerenter', onPillHover);
  audioBtn?.addEventListener('pointerenter', onPillHover);

  syncFromScene();

  return {
    syncFromScene,
    dispose() {
      orbitBtn?.removeEventListener('click', onOrbitClick);
      helpBtn?.removeEventListener('click', onHelpClick);
      audioBtn?.removeEventListener('click', onAudioClick);
      orbitBtn?.removeEventListener('pointerenter', onPillHover);
      helpBtn?.removeEventListener('pointerenter', onPillHover);
      audioBtn?.removeEventListener('pointerenter', onPillHover);
      helpDrawer?.dispose();
    },
  };
}
