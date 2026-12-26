// The Sanctum: fixed-party weekly endgame gauntlet. Reuses the clean Ember Roads layout.
import { sound } from '../../audio';
import { type HeroId, makeEnemy, makeHero, painting } from '../../content';
import type { CombatEngine } from '../../engine';
import { heroLevel, type SaveState } from '../../progression';
import { FRESH_CRESTS, GOLD_ROUNDS, MEDAL_CRESTS, medalLabel, repeatedHeroes, SANCTUM_NAME, sanctumProgress, sanctumStages, SILVER_ROUNDS, type SanctumPlan } from '../../sanctum';
import { highlightKeywords } from '../../keywords';
import { heroFigure } from '../heroFigure';
import { crowded, inOrder, openRoster, teamChips } from '../heroPicker';
import { roadParty } from '../../emberRoads';
import { keepTeam, teamFor } from '../../teams';
import { resourceIcon } from '../resources';
import { formatLines } from '../dom';

export function createSanctumScreen(engine: CombatEngine, host: HTMLElement, save: SaveState, persist: () => void) {
  let stage: 1 | 2 | 3 = 1;
  let party: HeroId[] = [];

  function keep() {
    const p = sanctumProgress(save);
    p.party = [...party];
    save.sanctum = p;
    keepTeam(save, 'sanctum', party);
    persist();
  }

  function render() {
    const progress = sanctumProgress(save);
    if (party.length < 3) party = [...progress.party];
    const stages = sanctumStages();
    const current = stages[stage - 1];
    const cleared = progress.cleared.includes(stage);
    const best = progress.best[stage];
    const repeats = repeatedHeroes(progress, stage, party).map((id) => makeHero(id, 0).name);
    const names = repeats.length > 1 ? `${repeats.slice(0, -1).join(', ')} and ${repeats.at(-1)}` : repeats[0];
    // Who waits is part of a handcrafted stage. What they do on their turns stays unsaid.
    const foes = current.foes.map((key) => makeEnemy(key, 0));

    host.innerHTML = `<div class="screen roads">
      ${painting(current.art, 'key')}
      <div class="dark"></div>
      <button type="button" class="hub-tab screen-back" id="s-menu">‹ Modes</button>
      <h1 class="roads-title z">${SANCTUM_NAME}</h1>
      <div class="roads-page z">
        <nav class="roads-places" aria-label="${SANCTUM_NAME}">${stages.map((s) => {
          const done = progress.cleared.includes(s.stage);
          const b = progress.best[s.stage];
          const m = progress.medals[s.stage];
          const label = s.name;
          return `<button type="button" class="${s.stage === stage ? 'on' : ''}" data-stage="${s.stage}" aria-pressed="${s.stage === stage}">
            ${resourceIcon('opals', 30)}<span>${label}<small>${done ? `${m ? `${medalLabel(m)}, ` : 'Cleared, '}best ${b ?? 1} ${b === 1 ? 'round' : 'rounds'}` : `${s.opals} Opals, ${s.crests} Crests`}</small></span></button>`;
        }).join('')}</nav>
        <div class="roads-squad"><div class="roads-teams" role="group" aria-label="Teams">${teamChips(save, 'sanctum')}</div><div class="roads-party" role="group" aria-label="Party">${party.map((id, i) => {
          const hero = makeHero(id, 0);
          return `<button type="button" data-seat="${i}" aria-label="Change ${hero.name}, Level ${heroLevel(save, id)}">
            <span class="roads-figure">${heroFigure(hero.spritePath)}</span><b>${hero.name}</b><small>Lv ${heroLevel(save, id)}</small><span class="roads-swap">Swap</span></button>`;
        }).join('')}</div></div>
        <section class="roads-plan">
          <ul class="roads-foes" aria-label="Enemies">${foes.map((foe) =>
            `<li><img src="${foe.portraitPath}" alt="${foe.name}" draggable="false"/><small>${highlightKeywords(foe.familyTrait!.name)}</small></li>`).join('')}</ul>
          <div class="roads-rule">${formatLines(current.rule)}</div>
          <p class="roads-pay" aria-live="polite">${
            cleared
              ? `${progress.medals[stage] ? `${medalLabel(progress.medals[stage]!)} medal, ` : ''}fastest ${best ?? 1} ${best === 1 ? 'round' : 'rounds'}`
              : `<span>${resourceIcon('opals', 30)}<strong>+${current.opals}</strong> Opals</span><span>${resourceIcon('crests', 30)}<strong>+${current.crests}</strong> Crests</span>`
          }</p>
          ${progress.medals[stage] === 'gold' ? '' : `<p class="roads-medals">${progress.medals[stage] === 'silver' ? '' : `<span><b>Silver</b> ${SILVER_ROUNDS} rounds ${resourceIcon('crests')}+${MEDAL_CRESTS.silver}</span>`}<span><b>Gold</b> ${GOLD_ROUNDS} rounds ${resourceIcon('crests')}+${MEDAL_CRESTS.gold}</span></p>`}
          ${progress.fresh.includes(stage) ? '' : `<p class="roads-fresh">${repeats.length
            ? `${names} won another stage this week<br>Swap for +${FRESH_CRESTS} Crests`
            : `No repeated heroes ${resourceIcon('crests')}+${FRESH_CRESTS}`}</p>`}
          <footer>
            <span class="hub-cost"><span>Free<small>Full upgrades</small></span></span>
            <button type="button" class="btn" id="r-out">Start Battle</button>
          </footer>
        </section>
      </div>
    </div>`;

    const press = (selector: string, act: (button: HTMLButtonElement) => void) => {
      for (const button of host.querySelectorAll<HTMLButtonElement>(selector)) button.addEventListener('click', () => act(button));
    };
    press('#s-menu', () => { sound.playTab(); engine.openModes(); });
    press('[data-stage]', ({ dataset }) => {
      sound.playTab();
      stage = Number(dataset.stage) as 1 | 2 | 3;
      render();
      host.querySelector<HTMLButtonElement>(`[data-stage="${stage}"]`)?.focus({ preventScroll: true });
    });
    press('[data-team]', ({ dataset }) => {
      sound.playTab();
      save.teams.sanctum = Number(dataset.team);
      party = roadParty(save, teamFor(save, 'sanctum', []));
      keep();
      render();
      host.querySelector<HTMLButtonElement>(`[data-team="${dataset.team}"]`)?.focus({ preventScroll: true });
    });
    press('[data-seat]', ({ dataset }) => {
      const seat = Number(dataset.seat);
      sound.playModal();
      openRoster(save, crowded(inOrder(save, save.ownedHeroes, true)), party[seat], () => sound.playTab(), (id) => {
        if (!id) return;
        sound.playCardSelect();
        const at = party.indexOf(id);
        if (at >= 0) party[at] = party[seat];
        party[seat] = id;
        keep();
        render();
        host.querySelector<HTMLButtonElement>(`[data-seat="${seat}"]`)?.focus({ preventScroll: true });
      }, { title: 'Swap Hero' });
    });
    press('#r-out', () => {
      sound.playDepart();
      const plan: SanctumPlan = { week: progress.week, stage, party: [...party] };
      keep();
      engine.startSanctum(plan);
    });
  }

  return {
    enter() {
      const p = sanctumProgress(save);
      party = teamFor(save, 'sanctum', p.party);
      stage = ([1, 2, 3] as const).find((s) => !p.cleared.includes(s)) ?? 3;
      render();
    },
    back: () => { sound.playTab(); engine.openModes(); },
    open() { save.lastMode = 'sanctum'; engine.openSanctum(); }
  };
}
