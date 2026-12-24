// Victory / Defeat / Retreat screen: the word, the path and the rewards banked for later.
import { sound } from '../../audio';
import { embersIcon } from '../embers';
import { PLACES } from '../../discoveries';
import type { CombatEngine } from '../../engine';
import { nextOpening, OPENINGS } from '../../achievements';
import { heroDot, menuDots } from '../../attention';
import { reducedMotion } from '../../settings';
import { heroArt, type HeroId, paintingStyle } from '../../content';
import { copyText } from '../dom';
import { playedMinutes } from '../../runReport';
import { type Resource, RESOURCES, resourceIcon } from '../resources';
import {
  charmById, heroLevel, LEVEL_COSTS, MAX_HERO_LEVEL, type RunSpoilsSummary, type SaveState
} from '../../progression';
import { begin } from '../modes';
import { DAILY_NAME, dailyPlan, today } from '../../daily';
import { TRIAL_OPALS, trialName } from '../../trial';
import { openingFace } from '../openings';
import { pathMarks } from './event';
import type { HubTab } from './hub';

/** Until 1.0 every player is a playtester, so each run offers its account to send. */
const PLAYTEST = __VERSION__.startsWith('0.');
const DOT = '<i class="hub-dot" role="img" aria-label="Something new"></i>';
const earned = (key: Resource, amount: number) => `<span>${resourceIcon(key)}<strong>+${amount}</strong> ${RESOURCES[key].name}</span>`;

/** Defeat falls on the landscape of the battle that was lost; Victory belongs to its leader. Retreat leaves from the Camp. */
export function renderResult(engine: CombatEngine, host: HTMLElement, battleBackdrop: string, save: SaveState,
  spoils: RunSpoilsSummary | null, showHero: (id: HeroId) => void, open: (page: HubTab) => void) {
  const win = engine.screen === 'victory';
  const left = engine.screen === 'retreat';
  const leader = engine.leaderId ?? (engine.heroes[0]?.id as HeroId | undefined);
  const art = win && leader ? heroArt(leader) : left ? PLACES.camp : battleBackdrop;
  const parts: string[] = [];
  if (spoils) {
    if (spoils.xp > 0) parts.push(earned('xp', spoils.xp));
    if (spoils.ingots > 0) parts.push(earned('ingots', spoils.ingots));
    if (spoils.crests > 0) parts.push(earned('crests', spoils.crests));
    // What the run cost, or the good news that it cost nothing.
    parts.push(`<span class="spent">${embersIcon()}${spoils.embers === null ? 'Out of Embers, so only Tomes' : spoils.embers ? `−${spoils.embers} Embers` : 'No Embers used'}</span>`);
  }
  // What this run opened for the ones after it, or the nearest thing still to open.
  const found = (note: string, name: string, picture: string, ahead = false) =>
    `<li${ahead ? ' class="ahead"' : ''}><img src="${picture}" alt="" draggable="false"/><div><small>${note}</small><strong>${name}</strong></div></li>`;
  const charm = spoils?.charmFound && charmById(spoils.charmFound);
  const opened = OPENINGS.filter((a) => spoils?.opened.includes(a.id)).map((a) => {
    const { name, art: picture, kind } = openingFace(a);
    return found(`New ${kind}`, name, picture);
  });
  if (charm) opened.unshift(found('New Charm', charm.name, `assets/cards/${charm.id}.webp`));
  if (spoils?.dailyOpened) opened.unshift(found('New Way to Play', DAILY_NAME, dailyPlan(today()).art));
  // Today's Road opens nothing, so it points nowhere.
  const next = engine.daily ? undefined : nextOpening(save);
  const [done, of] = next?.steps?.(save) ?? [0, 1];
  // The road ahead shows only when this run opened nothing itself.
  if (next && !opened.length) {
    const { name, art: picture } = openingFace(next);
    opened.push(found(`${next.how}${of > 1 ? `, ${done} of ${of}` : ''}`, name, picture, true));
  }
  const openedHtml = spoils && opened.length ? `<ul class="result-opened">${opened.join('')}</ul>` : '';
  const spoilsHtml = parts.length ? `<div class="result-spoils">${parts.join('')}</div>` : '';

  // Who fought, and how far the run's Tomes carry each toward the next level. A diamond marks an upgrade ready now.
  const partyHtml = `<div class="result-party">${engine.heroes.map((h) => {
    const id = h.id as HeroId;
    const level = heroLevel(save, id);
    const cost = level < MAX_HERO_LEVEL ? LEVEL_COSTS[level] : 0;
    const at = (xp: number) => (cost ? Math.min(100, (100 * xp) / cost) : 100);
    const ready = heroDot(save, id);
    return `<button type="button" class="result-hero${h.currentHP <= 0 ? ' fallen' : ''}${h.gilded ? ' gilded' : ''}" data-hero="${id}" aria-label="${h.name}, Level ${level}${ready ? ', something new' : ''}">
      <img src="${h.portraitPath}" alt="" draggable="false"/>
      <span>Lv ${level}</span>
      <i class="xp" data-to="${at(save.xp)}" style="--done:${at(save.xp - (spoils?.xp ?? 0))}%"></i>
      ${ready ? '<i class="hub-dot"></i>' : ''}
    </button>`;
  }).join('')}</div>`;

  const { battlesWon } = engine.stats;
  const minutes = playedMinutes(engine.stats);
  const { daily } = spoils ?? {};
  const summary = daily ? `Won in ${daily.rounds} ${daily.rounds === 1 ? 'round' : 'rounds'}${daily.best < daily.rounds ? `, best today ${daily.best}` : ''}` : `${battlesWon} ${battlesWon === 1 ? 'battle' : 'battles'} won in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;

  // What the run finished waits on Goals, and its dot is the way there.
  const dots = menuDots(save);
  host.innerHTML = `<div class="screen result${win ? ' win' : ''}">
    <div class="key" style="${paintingStyle(art)}"></div>
    <div class="result-center z">
      <b>${win ? 'Victory' : left ? 'Retreat' : 'Defeat'}</b>
      <div class="result-path">${pathMarks(engine, win ? 'won' : left ? 'left' : 'fell')}<span>${summary}</span></div>
      ${win && engine.speech ? `<div class="party-quote"><strong>${engine.speech.name}</strong> “${engine.speech.text}”</div>` : ''}
      ${partyHtml}
      ${spoilsHtml}
      ${openedHtml}
      <div class="actions">
        <button type="button" class="btn" id="r-go">Play Again</button>
        <button type="button" class="btn btn-quiet" id="r-goals">Goals${dots.goals ? DOT : ''}</button>
        <button type="button" class="btn btn-quiet" id="r-heroes">Heroes${dots.roster ? DOT : ''}</button>
        <button type="button" class="btn btn-quiet" id="r-title">Main Menu</button>
        ${PLAYTEST ? '<button type="button" class="btn btn-quiet" id="r-report">Copy Report</button>' : ''}
      </div>
    </div>
  </div>`;
  host.querySelector('#r-go')!.addEventListener('click', () => {
    sound.playDepart();
    begin(engine, save, engine.daily ? 'daily' : 'descent');
  });
  host.querySelector('#r-heroes')?.addEventListener('click', () => {
    sound.playTab();
    open('roster');
  });
  host.querySelector('#r-goals')!.addEventListener('click', () => {
    sound.playTab();
    open('goals');
  });
  host.querySelector('#r-title')!.addEventListener('click', () => {
    sound.playTab();
    engine.returnToTitle();
  });
  host.querySelector<HTMLButtonElement>('#r-report')?.addEventListener('click', async ({ currentTarget }) => {
    sound.playToggle();
    (currentTarget as HTMLElement).textContent = (await copyText(save.lastReport)) ? 'Copied' : 'Copy Failed';
  });
  host.querySelectorAll<HTMLButtonElement>('.result-hero').forEach((button) => {
    button.addEventListener('click', () => {
      sound.playTab();
      showHero(button.dataset.hero as HeroId);
    });
  });
  // The bars fill from where the run began, once the word above has settled.
  const fill = () => {
    for (const bar of host.querySelectorAll<HTMLElement>('.xp')) bar.style.setProperty('--done', `${bar.dataset.to}%`);
  };
  if (reducedMotion()) fill();
  else window.setTimeout(fill, 500);
}

/** How a trial ended. It was no run, so it shows only the hero, how long it took and the way back to their banner. */
export function renderTrial(engine: CombatEngine, host: HTMLElement, battleBackdrop: string, paid: boolean, go: { open: (page: HubTab) => void; openFeatured: () => void }) {
  const trial = engine.trial!;
  const win = engine.screen === 'victory';
  const rounds = engine.stats.totalRounds;
  const again = (id: string, cls: string) => `<button type="button" class="${cls}" id="${id}" data-go="again">Try Again</button>`;
  const summon = (id: string, cls: string) => `<button type="button" class="${cls}" id="${id}" data-go="summon">Summon</button>`;
  host.innerHTML = `<div class="screen result${win ? ' win' : ''}">
    <div class="key" style="${paintingStyle(win ? heroArt(trial.hero) : battleBackdrop)}"></div>
    <div class="result-center z">
      <b>${win ? 'Victory' : 'Defeat'}</b>
      <div class="result-path"><span>${win ? `${trialName(trial)} won in ${rounds} ${rounds === 1 ? 'round' : 'rounds'}` : trialName(trial)}</span></div>
      ${win && engine.speech ? `<div class="party-quote"><strong>${engine.speech.name}</strong> “${engine.speech.text}”</div>` : ''}
      ${paid ? `<div class="result-spoils"><span>${resourceIcon('opals')}<strong>${TRIAL_OPALS}</strong> Opals to claim on Goals</span></div>` : ''}
      <div class="actions">
        ${win ? summon('r-go', 'btn') + again('r-again', 'btn btn-quiet') : again('r-go', 'btn') + summon('r-summon', 'btn btn-quiet')}
        <button type="button" class="btn btn-quiet" id="r-goals" data-go="goals">Goals${paid ? DOT : ''}</button>
        <button type="button" class="btn btn-quiet" id="r-title" data-go="title">Main Menu</button>
      </div>
    </div>
  </div>`;
  const ways: Record<string, () => void> = {
    again: () => { sound.playDepart(); engine.startTrial(trial); },
    summon: () => { sound.playTab(); go.openFeatured(); },
    goals: () => { sound.playTab(); go.open('goals'); },
    title: () => { sound.playTab(); engine.returnToTitle(); }
  };
  for (const button of host.querySelectorAll<HTMLButtonElement>('[data-go]')) button.addEventListener('click', () => ways[button.dataset.go!]());
}
