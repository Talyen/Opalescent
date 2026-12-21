// Battle HUD: turn ribbon, the top-right Battle Menu button,
// the action bar, on-stage bars, and the stage's tap / hold / right-click hooks.
import { sound } from '../audio';
import { iconSvg } from '../icons';
import { createActionBar } from './actionBar';
import type { UiContext } from './context';
import { el, holdable, ICON_MD } from './dom';
import type { Modals } from './modals';
import { createWorldBars } from './worldBars';

type Part = { el: HTMLElement; render: (blocked: boolean, enemyProfile: boolean) => void; reset: () => void };

export type BattleHud = ReturnType<typeof createBattleHud>;

export function createBattleHud(ctx: UiContext, layers: { hud: HTMLElement; world: HTMLElement }, getModals: () => Modals, lesson?: Part) {
  const { engine, stage, gate } = ctx;
  const modals = () => getModals();

  // ---------- Top-center: turn ribbon ----------
  const rail = el('div', 'rail obj z');
  rail.setAttribute('aria-label', 'Turn Order');

  // ---------- Top-right: Battle Menu (56x56px, 28px icon). Sound lives in the menu and on M. ----------
  const util = el('div', 'util obj z');
  const menuBtn = el('button', 'ubtn', iconSvg('gear', { size: ICON_MD }));
  menuBtn.setAttribute('aria-label', 'Battle Menu');
  util.append(menuBtn);

  const actionBar = createActionBar(ctx);
  const worldBars = createWorldBars(ctx, layers.world, () => modals().anyOpen);
  layers.hud.append(rail, util, actionBar.el);
  if (lesson) layers.hud.append(lesson.el);

  menuBtn.addEventListener('click', () => {
    sound.unlock();
    sound.playModal();
    modals().openMenu();
  });

  // ---------- Stage hooks: tap heroes to inspect; hold or right-click enemies to inspect ----------
  const inspect = (id: string) => {
    sound.unlock();
    sound.playModal();
    modals().openProfile(id);
  };
  stage.onRightClickUnit = inspect;
  // Hovering a combatant peeks at its health without opening the Profile. Over a current
  // target, the selected medallion rises further: a tap there will cast it.
  let hoveredUnit: string | null = null;
  const armed = () => {
    const a = engine.selectedAbility;
    if (!hoveredUnit || !a || !engine.isPlayerTurn || !engine.highlightedTargetIds.has(hoveredUnit)) return false;
    // Mirrors onTapUnit's confirm rule.
    return a.targetScope === 'allEnemies' || a.targetScope === 'allAllies' || engine.selectedTargetId === hoveredUnit;
  };
  const syncRailHover = () => {
    for (const c of rail.querySelectorAll<HTMLElement>('.coin')) {
      c.classList.toggle('peeking', hoveredUnit !== null && c.dataset.id === hoveredUnit);
    }
  };
  stage.onHoverUnit = (id, hovered) => {
    if (hovered) hoveredUnit = id;
    else if (hoveredUnit === id) hoveredUnit = null;
    worldBars.peek(hoveredUnit);
    actionBar.arm(armed());
    syncRailHover();
  };
  stage.onHoldUnit = inspect;
  stage.onHoldEndUnit = () => {
    gate.suppressUntil = performance.now() + 300;
  };
  stage.onTapUnit = (id) => {
    if (performance.now() < gate.suppressUntil) return;
    const u = engine.unitById(id);
    if (!u || u.currentHP <= 0) return;
    const a = engine.selectedAbility;
    if (!engine.isPlayerTurn || !a) {
      if (u.isHero) { sound.playModal(); modals().openProfile(id); }
      return;
    }
    const scope = a.targetScope;
    const enemyScope = scope === 'singleEnemy' || scope === 'allEnemies';
    // Tapping a hero when not targeting allies immediately opens their Profile modal.
    if (u.isHero && (enemyScope || (scope === 'self' && id !== engine.activeUnitId))) {
      sound.playModal();
      modals().openProfile(id);
      return;
    }
    const hl = engine.highlightedTargetIds;
    const all = scope === 'allEnemies' || scope === 'allAllies';
    if (hl.has(id) && (all || engine.selectedTargetId === id)) {
      sound.unlock();
      sound.playConfirm();
      actionBar.pulseSelected();
      void engine.confirmSelectedAbility();
      return;
    }
    if (!u.isHero && !enemyScope) {
      sound.playCardSelect();
      engine.selectAbility('basic', false);
      if (engine.selectedTargetId !== id && engine.selectedAbility?.targetScope !== 'allEnemies') engine.tapUnit(id);
      return;
    }
    if (u.isHero !== !enemyScope || all) return;
    if (engine.selectedTargetId !== id) sound.playTargetTick();
    engine.tapUnit(id);
  };

  // ---------- Turn ribbon (no labels underneath) ----------
  function renderRail() {
    if (engine.screen !== 'battle') return;
    const order = engine.turnOrderPreview;
    const alive = (id: string) => (engine.unitById(id)?.currentHP ?? 0) > 0;
    const thisRound = (engine.activeUnitId && alive(engine.activeUnitId) ? 1 : 0) + engine.turnQueue.filter(alive).length;
    const key = `${order.join()}|${thisRound}`;
    if (rail.dataset.key === key) return;
    rail.dataset.key = key;

    const prevLefts = new Map<string, { left: number; wasNow: boolean }>();
    const prevSeen = new Map<string, number>();
    for (const c of rail.querySelectorAll<HTMLElement>('.coin')) {
      const id = c.dataset.id!;
      const n = prevSeen.get(id) ?? 0;
      prevSeen.set(id, n + 1);
      prevLefts.set(`${id}#${n}`, { left: c.getBoundingClientRect().left, wasNow: c.classList.contains('now') });
    }

    rail.innerHTML = order
      .map((id, i) => {
        const u = engine.unitById(id)!;
        const tick = i === thisRound && i > 0 ? '<i class="rd" aria-hidden="true"></i>' : '';
        return `${tick}<button type="button" class="coin ${u.isHero ? '' : 'foe'} ${i === 0 ? 'now' : ''}" data-id="${id}" aria-label="${u.name}"><img class="p" src="${u.portraitPath}" alt=""/></button>`;
      })
      .join('');

    const animateRail = prevLefts.size > 0 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nextSeen = new Map<string, number>();
    for (const c of rail.querySelectorAll<HTMLElement>('.coin')) {
      const id = c.dataset.id!;
      const n = nextSeen.get(id) ?? 0;
      nextSeen.set(id, n + 1);
      if (animateRail) {
        const prev = prevLefts.get(`${id}#${n}`);
        const promoted = c.classList.contains('now') && prev && !prev.wasNow;
        if (prev !== undefined) {
          const dx = prev.left - c.getBoundingClientRect().left;
          if (Math.abs(dx) > 1 || promoted) {
            c.animate(
              [
                { transform: `translateX(${dx}px)${promoted ? ' scale(0.76)' : ''}` },
                { transform: 'none' }
              ],
              { duration: promoted ? 280 : 240, easing: promoted ? 'cubic-bezier(.34, 1.24, .52, 1)' : 'cubic-bezier(.2, .85, .25, 1)' }
            );
          }
        } else {
          c.animate(
            [{ opacity: 0, transform: 'translateX(14px) scale(0.92)' }, { opacity: 1, transform: 'none' }],
            { duration: 220, easing: 'cubic-bezier(.2, .85, .25, 1)' }
          );
        }
      }
      const peekOn = () => { stage.setHoveredUnit(id); worldBars.peek(id); };
      const peekOff = () => { stage.setHoveredUnit(null); worldBars.peek(null); };
      c.addEventListener('pointerenter', peekOn);
      c.addEventListener('pointerleave', peekOff);
      c.addEventListener('focus', peekOn);
      c.addEventListener('blur', peekOff);
      holdable(
        c,
        {
          tap: () => { sound.playModal(); modals().openProfile(id); },
          sheet: () => { sound.playModal(); modals().openProfile(id); }
        },
        gate
      );
    }
    syncRailHover();
  }

  function render() {
    const player = engine.isPlayerTurn;
    layers.hud.inert = modals().anyOpen;
    layers.hud.classList.toggle('hud-behind', modals().anyOpen);
    renderRail();
    actionBar.render(engine.activeHero, player, !player || modals().anyOpen);
    actionBar.arm(armed());
    lesson?.render(modals().anyOpen, modals().profiled?.isHero === false);
    worldBars.trackAnimationEvent();
    worldBars.render();
  }

  return {
    render,
    pressKey: actionBar.pressKey,
    pulseSelected: actionBar.pulseSelected,
    hideTip: actionBar.hideTip,
    /** Called when the battle screen is entered again. */
    reset: () => { actionBar.reset(); lesson?.reset(); },
    /** Called when leaving battle. */
    clear: worldBars.clearFlash
  };
}
