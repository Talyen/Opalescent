// Battle HUD: turn ribbon, Auto Battle and the pause menu button at the top right,
// the action bar, on-stage bars, and the stage's tap / hold / right-click hooks.
import { cycleSpeed, onSettings, reducedMotion, settings } from '../settings';
import { sound } from '../audio';
import { chooseReadyUltimate, chooseTactically } from '../autoplay';
import type { AbilityKind } from '../types';
import { battleDelay } from './orientation';
import { iconSvg } from '../icons';
import { createActionBar } from './actionBar';
import type { UiContext } from './context';
import { el, holdable, ICON_MD } from './dom';
import type { Modals } from './modals';
import { packMark } from './combatantInfo';
import { createWorldBars } from './worldBars';

export type BattleHud = ReturnType<typeof createBattleHud>;

export function createBattleHud(ctx: UiContext, layers: { hud: HTMLElement; world: HTMLElement }, getModals: () => Modals, firstCast: () => boolean = () => false, autoReady: () => boolean = () => true) {
  const { engine, stage, gate } = ctx;
  const modals = () => getModals();

  // ---------- Top-center: turn ribbon ----------
  const rail = el('div', 'rail obj z');
  rail.setAttribute('aria-label', 'Turn Order');
  const fatigue = el('span', 'fatigue-note');
  const cue = el('span', 'cast-invite');
  cue.setAttribute('role', 'status');

  // ---------- Top-right: pause menu (56x56px, 28px icon). Sound lives in the menu and on M. ----------
  const util = el('div', 'util obj z');
  const menuBtn = el('button', 'ubtn', iconSvg('pause', { size: ICON_MD }));
  menuBtn.setAttribute('aria-label', 'Pause');
  // Auto Battle plays each hero's turn until the player presses it again or chooses for themself.
  const autoBtn = el('button', 'auto-btn', 'Auto');
  autoBtn.type = 'button';
  autoBtn.setAttribute('aria-label', 'Auto Battle');
  // Battle speed follows the same setting as the Game page.
  const speedBtn = el('button', 'auto-btn speed');
  speedBtn.type = 'button';
  const syncSpeed = () => {
    speedBtn.textContent = `${settings.speed}×`;
    speedBtn.classList.toggle('on', settings.speed > 1);
    speedBtn.setAttribute('aria-label', `Battle Speed ${settings.speed}×`);
  };
  syncSpeed();
  onSettings(syncSpeed);
  // Held, it shows every Health bar, weakness and count at once. Let go, the battle is quiet again.
  const surveyBtn = el('button', 'ubtn survey-btn', iconSvg('eye', { size: ICON_MD }));
  surveyBtn.type = 'button';
  surveyBtn.setAttribute('aria-label', 'Survey Battle');
  surveyBtn.setAttribute('aria-pressed', 'false');
  util.append(surveyBtn, speedBtn, autoBtn, menuBtn);
  // A click leaves the keys to the battle: a button that kept focus would take the next Space for itself.
  util.addEventListener('mousedown', (e) => e.preventDefault());

  const actionBar = createActionBar(ctx);
  const worldBars = createWorldBars(ctx, layers.world, () => modals().anyOpen);
  layers.hud.append(rail, util, actionBar.el);

  const survey = (on: boolean) => {
    if (!worldBars.survey(on)) return;
    if (on) sound.playTargetTick();
    surveyBtn.classList.toggle('on', on);
    surveyBtn.setAttribute('aria-pressed', String(on));
  };
  surveyBtn.addEventListener('pointerdown', (e) => {
    sound.unlock();
    surveyBtn.setPointerCapture(e.pointerId);
    survey(true);
  });
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) surveyBtn.addEventListener(end, () => survey(false));
  surveyBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  // A keyboard or screen reader presses once to show and once to hide.
  surveyBtn.addEventListener('click', (e) => { if (e.detail === 0) survey(surveyBtn.getAttribute('aria-pressed') !== 'true'); });

  menuBtn.addEventListener('click', () => {
    sound.unlock();
    sound.playModal();
    modals().openMenu();
  });

  let auto = false;
  let autoTurn = '';
  let autoStep = 0;
  const setAuto = (on: boolean) => {
    auto = on && autoReady();
    autoTurn = '';
    autoStep += 1;
    autoBtn.classList.toggle('on', auto);
    autoBtn.setAttribute('aria-pressed', String(auto));
  };
  setAuto(false);
  const toggleAuto = () => {
    if (!autoReady() || engine.firstRun) return;
    sound.unlock();
    sound.playToggle();
    actionBar.hideTip();
    setAuto(!auto);
    playAuto();
  };
  autoBtn.addEventListener('click', toggleAuto);
  const changeSpeed = () => {
    if (!autoReady()) return;
    sound.unlock();
    cycleSpeed();
    sound.playToggle();
  };
  speedBtn.addEventListener('click', changeSpeed);
  /** Choosing an ability or a target takes the turn back. */
  const takeOver = () => { if (auto) setAuto(false); };
  actionBar.el.addEventListener('pointerdown', takeOver, { capture: true });

  /** One hero turn: choose, leave the choice on screen long enough to read, then cast. Runs once per action. */
  function playAuto() {
    const turn = `${engine.roundNumber}:${engine.activeUnitId}`;
    if (!auto || !engine.isPlayerTurn || modals().anyOpen || turn === autoTurn) return;
    autoTurn = turn;
    const step = ++autoStep;
    const mine = () => {
      if (step !== autoStep || !engine.isPlayerTurn || turn !== `${engine.roundNumber}:${engine.activeUnitId}`) return false;
      // Closing a Profile renders again, which starts this turn over.
      if (modals().anyOpen) { autoTurn = ''; return false; }
      return true;
    };
    void (async () => {
      await battleDelay(220);
      if (!mine()) return;
      // An Ultimate used on another hero's turn leaves this turn to be played, so it starts over.
      const free = chooseReadyUltimate(engine);
      if (!free) chooseTactically(engine);
      await battleDelay(520);
      if (!mine()) return;
      if (free) autoTurn = '';
      actionBar.pulseSelected();
      void engine.confirmSelectedAbility();
    })();
  }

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
    if (!u.isHero) takeOver();
    const scope = a.targetScope;
    const enemyScope = scope === 'singleEnemy' || scope === 'allEnemies';
    // Tapping a hero when not targeting allies immediately opens their Profile modal.
    if (u.isHero && (enemyScope || (scope === 'self' && id !== engine.caster?.id))) {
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
    engine.tapUnit(id);
  };

  // ---------- Turn ribbon (no labels underneath) ----------
  function renderRail() {
    if (engine.screen !== 'battle') return;
    const order = engine.turnOrderPreview;
    const alive = (id: string) => (engine.unitById(id)?.currentHP ?? 0) > 0;
    const thisRound = (engine.activeUnitId && alive(engine.activeUnitId) ? 1 : 0) + engine.turnQueue.filter(alive).length;
    const key = `${order.join()}|${thisRound}|${engine.roundNumber}|${engine.fatigueRound}`;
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
        const mark = packMark(engine.enemies, u);
        return `${tick}<button type="button" class="coin ${u.isHero ? (u.gilded ? 'gilded' : '') : 'foe'} ${i === 0 ? 'now' : ''}" data-id="${id}" data-pack="${mark}" aria-label="${u.name}${mark ? `, ${mark}` : ''}"><img class="p" src="${u.portraitPath}" alt=""/></button>`;
      })
      .join('');

    const until = engine.fatigueRound - engine.roundNumber;
    if (until <= 1) {
      fatigue.textContent = until === 1 ? 'Next round: −1 Sanity' : '−1 Sanity each round';
      rail.append(fatigue);
    }
    const animateRail = prevLefts.size > 0 && !reducedMotion();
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
    rail.classList.toggle('elite-pack', engine.path.at(-1)?.kind === 'elite');
    layers.hud.inert = modals().anyOpen;
    layers.hud.classList.toggle('hud-behind', modals().anyOpen);
    renderRail();
    actionBar.render(engine.activeHero, player, !player || modals().anyOpen);
    actionBar.el.classList.toggle('first-cast', player && !modals().anyOpen && firstCast());
    const choosing = player && !modals().anyOpen;
    const targets = choosing ? engine.highlightedTargetIds : new Set<string>();
    for (const coin of rail.querySelectorAll<HTMLElement>('.coin')) {
      coin.classList.toggle('linked', targets.has(coin.dataset.id!));
    }
    const intro = choosing && firstCast();
    const hold = choosing && engine.armedHero;
    const duo = choosing && engine.act === 1 && engine.heroes.length === 2 && !engine.daily && engine.leaderId === 'hero_morrow'
      && engine.heroes.some(h => h.id === 'hero_crimson' && h.currentHP > 0);
    const primed = duo && engine.enemies.some(e => e.currentHP > 0 && e.status.bleed > 0)
      && engine.heroes.some(h => h.id === 'hero_morrow' && h.currentHP > 0 && !h.ultimateCooldown
        && h.abilities.some(a => a.kind === 'ultimate' && a.name === 'Prism'));
    const actor = engine.activeHero;
    const skill = actor?.abilities.find(a => a.kind === 'skill');
    const setup = choosing && duo && actor?.id === 'hero_crimson' && skill?.name === 'Tithe' && !actor.skillCooldown
      && actor.currentHP > 2 && engine.roundNumber === 1 && engine.heroes.some(h => h.id === 'hero_morrow'
        && h.currentHP > 0 && h.abilities.some(a => a.name === 'Prism'));
    const mend = choosing && engine.firstRun && actor?.id === 'hero_morrow' && actor.currentHP < actor.maxHP
      && skill?.name === 'Mend' && !actor.skillCooldown && engine.roundNumber === 2;
    const text = intro ? `Use ${engine.selectedAbility?.name ?? 'ability'}`
      : hold ? `${engine.activeHero?.name} keeps this turn`
      : primed && actor?.id === 'hero_morrow' ? 'Prism can detonate Bleed'
      : setup ? 'Tithe costs 2 Health and sets up Prism'
      : mend ? 'Mend restores Health and grants Forge' : '';
    if (text && cue.textContent !== text) cue.textContent = text;
    if (text && !cue.isConnected) actionBar.el.append(cue);
    cue.classList.toggle('combo', !intro);
    if (!text) cue.remove();
    actionBar.arm(armed());
    speedBtn.hidden = !autoReady();
    autoBtn.hidden = !autoReady() || engine.firstRun;
    playAuto();
    worldBars.trackAnimationEvent();
    worldBars.render();
  }

  return {
    render,
    pressKey: (kind: AbilityKind) => { takeOver(); actionBar.pressKey(kind); },
    pressReady: (heroId?: string) => { takeOver(); actionBar.pressReady(heroId); },
    toggleAuto,
    survey,
    changeSpeed,
    takeOver,
    pulseSelected: actionBar.pulseSelected,
    hideTip: actionBar.hideTip,
    /** Called when the battle screen is entered again. */
    reset: () => { actionBar.reset(); delete rail.dataset.key; autoTurn = ''; autoStep += 1; },
    /** Called when leaving battle. */
    clear: () => {
      survey(false);
      worldBars.clearFlash();
      // Auto lasts for the run it was started in.
      if (['title', 'hub', 'leader', 'victory', 'defeat', 'retreat'].includes(engine.screen)) setAuto(false);
    }
  };
}
