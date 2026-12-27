// Keyboard controls. The keys in KEY_ACTIONS (settings.ts) can be changed. Arrows, Tab, Enter, Space and Esc always
// do the same thing: move or change target, confirm, and go back or pause.
import { sound } from '../audio';
import type { CombatEngine } from '../engine';
import { actionFor } from '../settings';
import type { BattleHud } from './battleHud';
import { ARROWS, moveFocus } from './focusNav';
import type { Modals } from './modals';
import { isPickScreen } from './screens/event';

export function bindKeyboard(engine: CombatEngine, hud: BattleHud, modals: Modals, screens: HTMLElement) {
  /** One step back from wherever the player is. Collections steps through its own pages. */
  function back() {
    if (modals.profileOpen) { sound.playModalClose(); modals.closeProfile(); return; }
    const { screen } = engine;
    if (screen === 'battle' || (isPickScreen(screen) && screen !== 'leader' && screen !== 'modes')) {
      hud.hideTip();
      sound.playModal();
      modals.openMenu();
    } else if (screen !== 'title' && screen !== 'collections') {
      const up = screens.querySelector<HTMLButtonElement>('.roads #s-menu');
      if (up) { up.click(); return; }
      sound.playTab();
      engine.returnToTitle();
    }
  }

  function changeTarget(step: number) {
    // Choosing whom moves the eye to the stage: the ability's tooltip steps aside.
    hud.hideTip();
    hud.takeOver();
    engine.cycleTarget(step);
  }

  // The survey lasts as long as its key is held, and never outlives the window's focus.
  window.addEventListener('keyup', (e) => { if (actionFor(e.key) === 'survey') hud.survey(false); });
  window.addEventListener('blur', () => hud.survey(false));

  window.addEventListener('keydown', (e) => {
    // Leave browser and system shortcuts (Cmd+1, Ctrl+P, Alt+Tab…) alone.
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLSelectElement && !(e.key === 'Escape' && e.target.closest('.roads-teams'))) return;
    const action = actionFor(e.key);
    const ability = action === 'basic' || action === 'skill' || action === 'ultimate' ? action : null;
    if (e.repeat && (ability || ['Enter', ' ', 'Escape'].includes(e.key))) {
      e.preventDefault();
      return;
    }
    if (action === 'mute') {
      if (!e.repeat) modals.toggleSound();
      return;
    }
    const status = e.target instanceof HTMLElement && e.target.closest('.status-icon') ? e.target : null;
    if (e.key === 'Escape') {
      if (status) status.blur();
      else back();
      return;
    }
    if (engine.screen !== 'battle') {
      const direction = ARROWS[e.key];
      if (!direction || e.defaultPrevented || isPickScreen(engine.screen) || engine.screen === 'collections') return;
      e.preventDefault();
      moveFocus(screens, direction);
      return;
    }
    if (modals.profileOpen && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      sound.playTargetTick();
      modals.cycleProfile(e.key === 'ArrowRight' ? 1 : -1);
      return;
    }
    if (modals.profileOpen && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      modals.scrollProfile(e.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (modals.anyOpen) return;
    if (action === 'survey') {
      if (!e.repeat) hud.survey(true);
      return;
    }
    if (action === 'auto') {
      if (!e.repeat) hud.toggleAuto();
      return;
    }
    if (action === 'speed') {
      if (!e.repeat) hud.changeSpeed();
      return;
    }
    // An ability key takes the turn back even while Auto's own blow is landing.
    if ((ability || action === 'ready') && !e.repeat) hud.takeOver();
    if (!engine.isPlayerTurn) return;

    if (action === 'profile' && engine.activeHero) {
      if (!e.repeat) {
        hud.hideTip();
        sound.playModal();
        modals.openProfile(engine.activeHero.id);
      }
      return;
    }
    if (status) {
      status.blur();
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        return;
      }
    }
    if (ability) {
      hud.pressKey(ability);
    } else if (action === 'ready') {
      if (!e.repeat) hud.pressReady();
    } else if (action === 'next' || (e.key === 'Tab' && !e.shiftKey) || e.key === 'ArrowRight') {
      e.preventDefault();
      changeTarget(1);
    } else if (action === 'previous' || (e.key === 'Tab' && e.shiftKey) || e.key === 'ArrowLeft') {
      e.preventDefault();
      changeTarget(-1);
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      sound.unlock();
      if (engine.selectedAbility) {
        sound.playConfirm();
        hud.pulseSelected();
      }
      void engine.confirmSelectedAbility();
    }
  });
}
