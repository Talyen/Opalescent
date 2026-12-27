// Controller support for standard gamepads. It presses the same keys a keyboard would, so both follow the same rules.
import { sound } from '../audio';
import type { CombatEngine } from '../engine';
import { settings } from '../settings';
import type { BattleHud } from './battleHud';
import { dialogOpen, topDialog } from './dialogs';
import { type Direction, focusOn, moveFocus } from './focusNav';
import type { Modals } from './modals';
import { isPickScreen } from './screens/event';

const BUTTONS = { confirm: 0, back: 1, inspect: 2, auto: 3, left: 4, right: 5, survey: 6, speed: 7, pause: 9 } as const;
const STICK = 0.55;
/** Holding a direction repeats it, slowly at first. */
const REPEAT_AFTER = 380;
const REPEAT_EVERY = 130;
const ORDER = ['basic', 'skill', 'ultimate'] as const;

export function bindGamepad(engine: CombatEngine, hud: BattleHud, modals: Modals, screens: HTMLElement, root: HTMLElement) {
  let running = false;
  let held = new Set<number>();
  let direction: Direction | null = null;
  let repeatAt = 0;

  const key = (name: string) => {
    const target = document.activeElement ?? document.body;
    target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
  };
  const arrow = (to: Direction) => key(`Arrow${to.charAt(0).toUpperCase()}${to.slice(1)}`);
  const scope = () => topDialog() ?? screens;

  function move(to: Direction) {
    const at = document.activeElement;
    const sideways = to === 'left' || to === 'right';
    const { screen } = engine;
    if (at instanceof HTMLInputElement && at.type === 'range' && sideways) {
      if (to === 'right') at.stepUp();
      else at.stepDown();
      at.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (!dialogOpen() && (screen === 'battle' || isPickScreen(screen))) {
      if (sideways || modals.profileOpen) arrow(to);
      return;
    }
    moveFocus(scope(), to);
  }

  function confirm() {
    const { screen } = engine;
    if (!dialogOpen() && (screen === 'battle' || isPickScreen(screen))) {
      if (!modals.profileOpen) key('Enter');
      return;
    }
    const at = document.activeElement;
    if (at instanceof HTMLSelectElement) {
      at.selectedIndex = (at.selectedIndex + 1) % at.options.length;
      at.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (at instanceof HTMLElement && scope().contains(at) && at.matches('button, a, input, summary')) at.click();
    else {
      const first = scope().querySelector<HTMLElement>('.btn:not(.btn-quiet, :disabled)');
      if (first && !dialogOpen()) first.click();
      else if (first) focusOn(first);
    }
  }

  function shoulder(step: number) {
    if (dialogOpen()) return;
    if (engine.screen === 'hub') { arrow(step > 0 ? 'down' : 'up'); return; }
    if (engine.screen === 'collections') { arrow(step > 0 ? 'right' : 'left'); return; }
    if (engine.screen !== 'battle') return;
    if (modals.profileOpen) { arrow(step > 0 ? 'right' : 'left'); return; }
    if (!engine.isPlayerTurn) return;
    // Other heroes' ready Ultimates follow the active hero's own three.
    const ready = engine.interruptReadyHeroes.map((h) => h.id);
    const all = [...ORDER, ...ready];
    const chosen = () => engine.armedHero?.id ?? engine.selectedAbilityKind;
    const before = chosen();
    const at = Math.max(0, all.indexOf(before));
    // A cooling ability answers with its own tooltip and is passed over on the next press.
    for (let i = 1; i < all.length; i++) {
      const next = (at + step * i + all.length * all.length) % all.length;
      if (next < ORDER.length) hud.pressKey(ORDER[next]);
      else hud.pressReady(all[next]);
      if (chosen() !== before) return;
    }
  }

  const press: Record<number, () => void> = {
    [BUTTONS.confirm]: confirm,
    [BUTTONS.back]: () => {
      // Going back never pauses by accident. The menu button does that.
      const inRun = engine.screen === 'battle' || (isPickScreen(engine.screen) && engine.screen !== 'leader' && engine.screen !== 'modes');
      if (!inRun || dialogOpen() || modals.profileOpen) key('Escape');
    },
    [BUTTONS.inspect]: () => { if (!modals.anyOpen) key(settings.keys.profile); },
    [BUTTONS.auto]: () => { if (!modals.anyOpen && engine.screen === 'battle') key(settings.keys.auto); },
    [BUTTONS.speed]: () => { if (!modals.anyOpen && engine.screen === 'battle') key(settings.keys.speed); },
    [BUTTONS.left]: () => shoulder(-1),
    [BUTTONS.right]: () => shoulder(1),
    [BUTTONS.pause]: () => {
      if (!modals.profileOpen && engine.screen !== 'title') key('Escape');
      else if (modals.profileOpen) { key('Escape'); key('Escape'); }
      else screens.querySelector<HTMLElement>('#t-settings')?.click();
    }
  };

  function read(now: number) {
    const pad = navigator.getGamepads().find((p) => p?.connected && p.mapping === 'standard');
    if (!pad) {
      running = navigator.getGamepads().some(Boolean);
      if (running) requestAnimationFrame(read);
      return;
    }
    requestAnimationFrame(read);
    const down = new Set(pad.buttons.flatMap((b, i) => (b.pressed ? [i] : [])));
    const [x, y] = pad.axes;
    const next: Direction | null = down.has(12) || y < -STICK ? 'up' : down.has(13) || y > STICK ? 'down'
      : down.has(14) || x < -STICK ? 'left' : down.has(15) || x > STICK ? 'right' : null;
    const fresh = [...down].filter((b) => !held.has(b));
    const released = held.has(BUTTONS.survey) && !down.has(BUTTONS.survey);
    held = down;
    // An upright phone or a page in the background takes no input.
    if (!document.hasFocus() || document.getElementById('app')?.inert) return;
    if (next || fresh.length) root.classList.add('pad');
    if (next !== direction) {
      direction = next;
      repeatAt = now + REPEAT_AFTER;
      if (next) move(next);
    } else if (next && now >= repeatAt) {
      repeatAt = now + REPEAT_EVERY;
      move(next);
    }
    if (fresh.includes(BUTTONS.survey) && !modals.anyOpen && engine.screen === 'battle') hud.survey(true);
    if (released) hud.survey(false);
    if (fresh.length) sound.unlock();
    for (const button of fresh) press[button]?.();
  }

  const start = () => {
    if (running) return;
    running = true;
    requestAnimationFrame(read);
  };
  window.addEventListener('gamepadconnected', start);
  // A controller that runs flat or drops out stops the battle instead of leaving it unattended.
  window.addEventListener('gamepaddisconnected', () => {
    if (!root.classList.contains('pad')) return;
    root.classList.remove('pad');
    held = new Set();
    direction = null;
    if (engine.screen === 'battle' && !dialogOpen()) {
      if (modals.profileOpen) modals.closeProfile();
      modals.openMenu();
    }
  });
  if (navigator.getGamepads?.().some(Boolean)) start();
  // The mouse takes over again as soon as it moves.
  window.addEventListener('pointermove', () => root.classList.remove('pad'), { passive: true });
}
