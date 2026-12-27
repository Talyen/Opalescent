// Ember Roads: where to go, how hard, with whom and for how many rewards, all on one page. What it pays and costs is
// always in sight of the button that sets out.
import { sound } from '../../audio';
import { type HeroId, makeHero, painting } from '../../content';
import type { CombatEngine } from '../../engine';
import { embersAt } from '../../embers';
import {
  EMBER_ROADS, MAX_TIMES, ROAD_IDS, roadAfforded, roadCost, roadFor, roadParty, type RoadId, type RoadItem, roadPay, type RoadPlan, roadPlan, tierOpen
} from '../../emberRoads';
import { iconSvg } from '../../icons';
import { NUMERALS } from '../../numerals';
import { heroLevel, type SaveState } from '../../progression';
import { embersIcon, embersPurse, openEmbers } from '../embers';
import { heroFigure } from '../heroFigure';
import { crowded, inOrder, openRoster, teamPicker } from '../heroPicker';
import { keepTeam, teamFor } from '../../teams';
import { amount, RESOURCES, resourceIcon } from '../resources';


/** What one win of a tier brings, as marks and amounts. */
const pays = (plan: RoadPlan, size: number) => roadPay(plan).map(([item, n]) => `${resourceIcon(item, size)}${n}<span class="spoken"> ${RESOURCES[item].name}</span>`).join(' ');

export function createRoadsScreen(engine: CombatEngine, host: HTMLElement, save: SaveState, persist: () => void) {
  let plan: RoadPlan = roadPlan(save);
  /** The page the player came from, and goes back to. */
  let from: 'modes' | 'hub' = 'modes';

  function render() {
    const road = EMBER_ROADS[plan.id];
    const short = roadCost(plan) - embersAt(save.embers, Date.now()).held;
    const ready = tierOpen(save, plan.tier) && short <= 0;
    host.innerHTML = `<div class="screen roads">
      ${painting(road.art, 'key')}
      <div class="dark"></div>
      <button type="button" class="hub-tab screen-back" id="s-menu">‹ ${from === 'hub' ? 'Heroes' : 'Modes'}</button>
      <h1 class="roads-title z">Resource Stages</h1>
      ${embersPurse(save)}
      <div class="roads-page z">
        <nav class="roads-places" aria-label="Resource Stages">${ROAD_IDS.map((id) => {
          const { name: place, items } = EMBER_ROADS[id];
          return `<button type="button" class="${id === plan.id ? 'on' : ''}" data-road="${id}" aria-pressed="${id === plan.id}">
            ${items.map((item) => resourceIcon(item, 30)).join('')}<span>${place}</span></button>`;
        }).join('')}</nav>
        <div class="roads-squad"><div class="roads-teams" role="group" aria-label="Teams">${teamPicker(save, 'roads')}</div><div class="roads-party" role="group" aria-label="Party">${plan.party.map((id, i) => {
          const hero = makeHero(id, 0);
          return `<button type="button" data-seat="${i}" aria-label="Change ${hero.name}, Level ${heroLevel(save, id)}">
            <span class="roads-figure">${heroFigure(hero.spritePath)}</span><b>${hero.name}</b><small>Lv ${heroLevel(save, id)}</small></button>`;
        }).join('')}</div></div>
        <section class="roads-plan">
          <details class="roads-group tier-options">
            <summary>Tier ${NUMERALS[plan.tier - 1]}</summary>
            <div class="roads-choice" role="group" aria-label="Tier">${NUMERALS.map((numeral, i) => {
              const open = tierOpen(save, i + 1);
              const active = open && plan.tier === i + 1;
              return `<button type="button" class="hub-chip${active ? ' sel' : ''}" data-tier="${i + 1}" aria-pressed="${active}"${open ? '' : ` disabled aria-label="Tier ${numeral}, opens after Act ${numeral}"`}>
                Tier ${numeral}<small>${open ? pays({ ...plan, tier: i + 1, times: 1 }, 20) : `${iconSvg('lock', { size: 14 })}Act ${numeral}`}</small></button>`;
            }).join('')}</div>
          </details>
          <div class="roads-group">
            <div class="one-win">One battle / Multiply loot</div>
            <div class="roads-choice times"  role="group" aria-label="Rewards from one win">${Array.from({ length: MAX_TIMES }, (_, i) =>
              `<button type="button" class="hub-chip${plan.times === i + 1 ? ' sel' : ''}" data-times="${i + 1}" aria-pressed="${plan.times === i + 1}">×${i + 1}</button>`).join('')}</div>
          </div>
          <p class="roads-pay" aria-live="polite">${roadPay(plan).map(([item, n]) => `<span>${resourceIcon(item, 34)}<strong>+${n}</strong> ${RESOURCES[item].name}</span>`).join('')}</p>
          ${tierOpen(save, plan.tier) ? '' : `<p class="roads-lock">${iconSvg('lock', { size: 16 })} Clear Act ${NUMERALS[plan.tier - 1]} in Descent to unlock Tier ${NUMERALS[plan.tier - 1]}</p>`}
          <footer>
            <span class="hub-cost${short > 0 ? ' short' : ''}">${embersIcon()}<span>${roadCost(plan)} Embers<small>${short > 0 ? `${amount(short)} more needed` : 'Only if you win'}</small></span></span>
            <button type="button" class="btn" id="r-out"${ready ? '' : ' disabled'}>Start Battle</button>
          </footer>
        </section>
      </div>
    </div>`;

    const press = (selector: string, act: (button: HTMLButtonElement) => void) => {
      for (const button of host.querySelectorAll<HTMLButtonElement>(selector)) button.addEventListener('click', () => act(button));
    };
    press('#s-menu', back);
    press('#s-embers', () => { sound.playModal(); openEmbers(save); });
    press('[data-road]', ({ dataset }) => { sound.playTab(); change({ id: dataset.road as RoadId }, `[data-road="${dataset.road}"]`); });
    press('[data-tier]', ({ dataset }) => { sound.playToggle(); change({ tier: Number(dataset.tier) }, '.tier-options summary'); });
    press('[data-times]', ({ dataset }) => { sound.playToggle(); change({ times: Number(dataset.times) }, `[data-times="${dataset.times}"]`); });
    const team = host.querySelector<HTMLSelectElement>('.roads-teams select')!;
    team.addEventListener('change', () => {
      sound.playTab();
      save.teams.roads = Number(team.value);
      change({ party: roadParty(save, teamFor(save, 'roads', [])) }, '.roads-teams select');
    });
    press('[data-seat]', ({ dataset }) => {
      const seat = Number(dataset.seat);
      sound.playModal();
      openRoster(save, crowded(inOrder(save, save.ownedHeroes, true)), plan.party[seat], () => sound.playTab(), (id) => {
        if (!id) return;
        sound.playCardSelect();
        seatHero(seat, id);
      }, { title: 'Swap Hero', subtitle: 'This team changes in both Resource Stages and Weekly Trials' });
    });
    press('#r-out', () => {
      if (!tierOpen(save, plan.tier) || !roadAfforded(save, plan)) return;
      sound.playDepart();
      keep();
      engine.startRoad(plan);
    });
  }

  const keep = () => { save.road = { ...plan, party: [...plan.party] }; keepTeam(save, 'roads', plan.party); persist(); };

  function change(next: Partial<RoadPlan>, focus: string) {
    plan = { ...plan, ...next };
    keep();
    render();
    host.querySelector<HTMLButtonElement>(focus)?.focus({ preventScroll: true });
  }

  /** Someone already in the party trades places. */
  function seatHero(seat: number, id: HeroId) {
    const party = [...plan.party];
    const at = party.indexOf(id);
    if (at >= 0) party[at] = party[seat];
    party[seat] = id;
    change({ party }, `[data-seat="${seat}"]`);
  }

  function back() {
    sound.playTab();
    if (from === 'hub') engine.openHub();
    else engine.openModes();
  }

  return {
    enter() {
      plan = roadPlan(save);
      plan.party = teamFor(save, 'roads', plan.party);
      // Opens on as many rewards as the Embers still cover.
      while (plan.times > 1 && !roadAfforded(save, plan)) plan.times--;
      render();
    },
    back,
    get fromHero() { return from === 'hub'; },
    /** Opens the way to one item, from the hero who needs it. */
    openFor(item: RoadItem) {
      save.road = roadPlan(save, roadFor(item));
      from = 'hub';
      engine.openRoads();
    },
    open() { from = 'modes'; save.lastMode = 'roads'; engine.openRoads(); }
  };
}
