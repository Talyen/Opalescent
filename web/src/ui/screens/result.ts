// Victory / Defeat / Retreat screen: the word, the path and the rewards banked for later.
import { sound } from '../../audio';
import { PLACES } from '../../discoveries';
import type { CombatEngine } from '../../engine';
import { ACHIEVEMENTS, nextOpening, OPENINGS } from '../../achievements';
import { GOALS } from '../../goals';
import { iconSvg } from '../../icons';
import { reducedMotion } from '../../settings';
import { heroArt, type HeroId, paintingStyle } from '../../content';
import { playedMinutes } from '../../runReport';
import { type Resource, RESOURCES, resourceIcon } from '../resources';
import {
  canGrow, charmById, heroLevel, LEVEL_COSTS, MAX_HERO_LEVEL, type RunSpoilsSummary, type SaveState
} from '../../progression';
import { begin } from '../modes';
import { DAILY_NAME, dailyPlan, today } from '../../daily';
import { openingFace } from '../openings';
import { pathMarks } from './event';

const earned = (key: Resource, amount: number) => `<span>${resourceIcon(key)}<strong>+${amount}</strong> ${RESOURCES[key].name}</span>`;

/** Defeat falls on the landscape of the battle that was lost; Victory belongs to its leader. Retreat leaves from the Camp. */
export function renderResult(engine: CombatEngine, host: HTMLElement, battleBackdrop: string, save: SaveState,
  spoils: RunSpoilsSummary | null, showHero: (id: HeroId) => void) {
  const win = engine.screen === 'victory';
  const left = engine.screen === 'retreat';
  const leader = engine.leaderId ?? (engine.heroes[0]?.id as HeroId | undefined);
  const art = win && leader ? heroArt(leader) : left ? PLACES.camp : battleBackdrop;
  const parts: string[] = [];
  /** What was accomplished, apart from what it paid. */
  const deeds: string[] = [];
  if (spoils) {
    if (spoils.xp > 0) parts.push(earned('xp', spoils.xp));
    if (spoils.materials > 0) parts.push(earned('materials', spoils.materials));
    if (spoils.opals > 0) parts.push(earned('opals', spoils.opals));
    for (const goal of GOALS) {
      if (spoils.goals.includes(goal.id)) deeds.push(`<span class="goal-done">${iconSvg('check')}${goal.title}</span>`);
    }
    for (const { id, name } of ACHIEVEMENTS) {
      // One that opened something is told by what it opened.
      if (spoils.achievements.includes(id) && !spoils.opened.includes(id)) deeds.push(`<span class="feat-done">${iconSvg('crown')}${name}</span>`);
    }
  }
  // What this run opened for the ones after it, or the nearest thing still to open.
  const found = (kind: string, name: string, picture: string) =>
    `<li><img src="${picture}" alt="" draggable="false"/><div><small>New ${kind}</small><strong>${name}</strong></div></li>`;
  const charm = spoils?.charmFound && charmById(spoils.charmFound);
  const opened = OPENINGS.filter((a) => spoils?.opened.includes(a.id)).map((a) => {
    const { name, art: picture, kind } = openingFace(a);
    return found(kind, name, picture);
  });
  if (charm) opened.unshift(found('Charm', charm.name, `assets/cards/${charm.id}.webp`));
  if (spoils?.dailyOpened) opened.unshift(found('Way to Play', DAILY_NAME, dailyPlan(today()).art));
  // Today's Road opens nothing, so it points nowhere.
  const next = engine.daily ? undefined : nextOpening(save);
  const [done, of] = next?.steps?.(save) ?? [0, 1];
  const nextHtml = next ? `<p class="result-next">${next.how} to open ${openingFace(next).name}${of > 1 ? `, ${done} of ${of}` : ''}</p>` : '';
  // The road ahead shows only when this run opened nothing itself.
  const openedHtml = !spoils ? '' : (opened.length ? `<ul class="result-opened">${opened.join('')}</ul>` : '') + (spoils.opened.length ? '' : nextHtml);
  const spoilsHtml = parts.length ? `<div class="result-spoils">${parts.join('')}</div>` : '';
  const deedsHtml = deeds.length ? `<div class="result-deeds">${deeds.join('')}</div>` : '';

  // Who fought, and how far the run's XP carries each toward the next level. A diamond marks an upgrade ready now.
  const partyHtml = `<div class="result-party">${engine.heroes.map((h) => {
    const id = h.id as HeroId;
    const level = heroLevel(save, id);
    const cost = level < MAX_HERO_LEVEL ? LEVEL_COSTS[level] : 0;
    const at = (xp: number) => (cost ? Math.min(100, (100 * xp) / cost) : 100);
    const ready = canGrow(save, id);
    return `<button type="button" class="result-hero${h.currentHP <= 0 ? ' fallen' : ''}${h.gilded ? ' gilded' : ''}" data-hero="${id}" aria-label="${h.name}, Level ${level}${ready ? ', upgrade ready' : ''}">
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

  host.innerHTML = `<div class="screen result${win ? ' win' : ''}">
    <div class="key" style="${paintingStyle(art)}"></div>
    <div class="result-center z">
      <b>${win ? 'Victory' : left ? 'Retreat' : 'Defeat'}</b>
      <div class="result-path">${pathMarks(engine, win ? 'won' : left ? 'left' : 'fell')}<span>${summary}</span></div>
      ${win && engine.speech ? `<div class="party-quote"><strong>${engine.speech.name}</strong> “${engine.speech.text}”</div>` : ''}
      ${partyHtml}
      ${spoilsHtml}
      ${deedsHtml}
      ${openedHtml}
      <div class="actions">
        <button type="button" class="btn" id="r-go">Play Again</button>
        <button type="button" class="btn btn-quiet" id="r-heroes">Heroes</button>
        <button type="button" class="btn btn-quiet" id="r-title">Main Menu</button>
      </div>
    </div>
  </div>`;
  host.querySelector('#r-go')!.addEventListener('click', () => {
    sound.playDepart();
    begin(engine, save, engine.daily ? 'daily' : 'descent');
  });
  host.querySelector('#r-heroes')?.addEventListener('click', () => {
    sound.playTab();
    engine.openHub();
  });
  host.querySelector('#r-title')!.addEventListener('click', () => {
    sound.playTab();
    engine.returnToTitle();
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
