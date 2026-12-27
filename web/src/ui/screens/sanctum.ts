// The Sanctum: fixed-party weekly endgame gauntlet. Reuses the clean Ember Roads layout.
import { sound } from '../../audio';
import { type HeroId, makeEnemy, makeHero, painting } from '../../content';
import type { CombatEngine } from '../../engine';
import { applyHeroProgression, heroLevel, type SaveState } from '../../progression';
import { FRESH_TOMES, GOLD_ROUNDS, MEDAL_TOMES, medalLabel, repeatedHeroes, SANCTUM_NAME, sanctumProgress, sanctumStages, SILVER_ROUNDS, type SanctumPlan, type SanctumMedal } from '../../sanctum';
import { highlightKeywords, KEYWORDS, type KeywordId } from '../../keywords';
import { iconSvg } from '../../icons';
import { GLYPHS } from '../glyphs';
import { heroFigure } from '../heroFigure';
import { crowded, inOrder, openRoster, teamPicker } from '../heroPicker';
import { roadParty } from '../../emberRoads';
import { keepTeam, teamFor } from '../../teams';
import { resourceIcon } from '../resources';

const medalIcon = (medal: SanctumMedal, size = 30) => iconSvg('medal', { size, color: medal === 'gold' ? 'var(--gold-light)' : medal === 'silver' ? 'var(--text-bright)' : 'var(--copper)' });
/** The medal a stage has given, or a check for one cleared without. */
const won = (medal?: SanctumMedal, size = 30) => medal ? `${medalIcon(medal, size)}<span class="spoken">${medalLabel(medal)}, best </span>` : `${iconSvg('check', { size, color: 'var(--ally-hi)' })}<span class="spoken">Cleared, best </span>`;
/** A medal still to win: the rounds it allows and what it pays. */
const medal = (kind: 'silver' | 'gold', rounds: number) =>
  `<span><span class="spoken">${medalLabel(kind)} </span>${medalIcon(kind)}<b>${rounds} rounds</b>${resourceIcon('tomes')}+${MEDAL_TOMES[kind]}</span>`;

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
            <span>${label}${done ? `<small>${won(m, 22)}${b ?? 1} ${b === 1 ? 'round' : 'rounds'}</small>` : ''}</span></button>`;
        }).join('')}</nav>
        <div class="roads-squad"><div class="roads-party" role="group" aria-label="Party">${party.map((id, i) => {
          const hero = makeHero(id, 0);
          applyHeroProgression(save, hero);
          const strengths = new Set(hero.abilities.flatMap(a => a.effects.flatMap(e => e.type === 'damage' ? [e.damageType] : [])));
          const matches = [...new Set(foes.map(foe => foe.familyTrait!.weakness))].filter(type => strengths.has(type));
          const advantage = matches.map(type => KEYWORDS[type].label).join(', ');
          return `<button type="button" data-seat="${i}" aria-label="Change ${hero.name}, Level ${heroLevel(save, id)}${advantage ? `, hits weakness with ${advantage}` : ''}" >
            <span class="roads-figure">${heroFigure(hero.spritePath)}</span><b>${hero.name}</b><small>Lv ${heroLevel(save, id)}${advantage ? `, ${advantage}` : ''}</small></button>`;
        }).join('')}</div><div class="roads-teams" role="group" aria-label="Teams">${teamPicker(save, 'sanctum')}</div></div>
        <section class="roads-plan">
          <div class="roads-rule">${current.rule.split('\n').map((line) => `<div class="tip-line">${highlightKeywords(line)}</div>`).join('')}</div>
          <ul class="roads-foes" aria-label="Enemies">${foes.map((foe) => {
            const weak = foe.familyTrait!.weakness as KeywordId;
            return `<li><img src="${foe.portraitPath}" alt="${foe.name}" draggable="false"/><i class="fx" data-kw="${weak}" role="img" aria-label="Weak to ${KEYWORDS[weak].label}">${iconSvg(GLYPHS[weak] ?? 'crosshair', { size: 26, color: KEYWORDS[weak].color })}</i></li>`;
          }).join('')}</ul>
          <p class="roads-pay" aria-live="polite">${
            cleared
              ? `${won(progress.medals[stage])}${best ?? 1} ${best === 1 ? 'round' : 'rounds'}`
              : `<span>${resourceIcon('opals', 30)}<strong>+${current.opals}</strong> Opals</span><span>${resourceIcon('tomes', 30)}<strong>+${current.tomes}</strong> Tomes</span>`
          }</p>
          ${progress.medals[stage] === 'gold' ? '' : `<details><summary>Medals (${progress.medals[stage] === 'silver' ? GOLD_ROUNDS : SILVER_ROUNDS} rounds)</summary><p class="roads-medals">${progress.medals[stage] === 'silver' ? '' : medal('silver', SILVER_ROUNDS)}${medal('gold', GOLD_ROUNDS)}</p></details>`}
          ${progress.fresh.includes(stage) ? '' : `<p class="roads-fresh">${repeats.length
            ? `${names} won another stage this week<br>Swap for +${FRESH_TOMES} Tomes`
            : `No repeated heroes ${resourceIcon('tomes')}+${FRESH_TOMES}`}</p>`}
          <footer>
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
    const team = host.querySelector<HTMLSelectElement>('.roads-teams select')!;
    team.addEventListener('change', () => {
      sound.playTab();
      save.teams.sanctum = Number(team.value);
      party = roadParty(save, teamFor(save, 'sanctum', []));
      keep();
      render();
      host.querySelector<HTMLSelectElement>('.roads-teams select')?.focus({ preventScroll: true });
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
      }, { title: 'Swap Hero', subtitle: 'This team changes in both Resource Stages and Weekly Trials' });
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
