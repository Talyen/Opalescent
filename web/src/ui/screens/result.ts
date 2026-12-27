// Victory / Defeat / Retreat screen: the word, the path and the rewards banked for later.
import { heroFigure } from '../heroFigure';
import { sound } from '../../audio';
import { embersIcon } from '../embers';
import { PLACES } from '../../discoveries';
import type { CombatEngine } from '../../engine';
import { nextOpening, OPENINGS } from '../../achievements';
import { heroDot, menuDots } from '../../attention';
import { reducedMotion } from '../../settings';
import { heroArt, type HeroId, painting, small } from '../../content';
import { highlightKeywords, KEYWORDS } from '../../keywords';
import { type IconName, iconSvg } from '../../icons';
import { copyText } from '../dom';
import { dailyResult, defeatLine, playedMinutes } from '../../runReport';
import { NUMERALS } from '../../numerals';
import { type Resource, RESOURCES, resourceIcon } from '../resources';
import {
  charmArt, charmById, heroLevel, LEVEL_COSTS, MAX_HERO_LEVEL, type RunSpoilsSummary, type SaveState
} from '../../progression';
import { begin } from '../modes';
import { DAILY_NAME, dailyPlan, today } from '../../daily';
import { type bankRoad, EMBER_ROADS, ROAD_EMBERS } from '../../emberRoads';
import { type bankSanctum, medalLabel, SANCTUM_NAME, sanctumStages } from '../../sanctum';
import { embersAt } from '../../embers';
import { TRIAL_OPALS, trialName } from '../../trial';
import { openingFace } from '../openings';
import { curioArt } from '../../rewards';
import { pathMarks } from './event';
import type { HubTab } from './hub';
import { shardsHtml } from './title';

/** Until 1.0 every player is a playtester, so each run offers its account to send. */
const PLAYTEST = __VERSION__.startsWith('0.');
const DOT = '<i class="hub-dot" role="img" aria-label="Something new"></i>';
const KEYS = ['tomes', 'ingots', 'opals'] as const;
/** An amount beside its mark. The wallet has already taught which mark is which, so the name is only for a screen reader. */
const earned = (key: Resource, amount: number) => `<span>${resourceIcon(key, 26)}<strong>+${amount}</strong><span class="spoken"> ${RESOURCES[key].name}</span></span>`;
/** What waits on Missions wears the same dot as the way there. */
const waiting = (key: Resource, amount: number) => `<span class="waits">${resourceIcon(key, 26)}<strong>+${amount}</strong><i class="hub-dot" aria-hidden="true"></i><span class="spoken"> ${RESOURCES[key].name} to claim on Missions</span></span>`;
/** A few words cut down to a mark, with the whole of them for a screen reader. */
const sign = (icon: string, words: string, note = '') => `<span class="spent">${icon}${note ? `<span aria-hidden="true">${note}</span>` : ''}<span class="spoken">${words}</span></span>`;

/** What a hero did, in the numbers that show how a party worked. A run saved before they were counted shows none. */
function deedsHtml(engine: CombatEngine, id: string) {
  const { deeds } = engine.stats;
  if (!deeds) return '';
  const { damage = 0, healing = 0, block = 0 } = deeds[id] ?? {};
  const deed = (icon: IconName, amount: number, name: string, color: string) =>
    amount || name === 'Damage' ? `<span role="img" aria-label="${amount} ${name}">${iconSvg(icon, { size: 24, color })}<b>${amount}</b></span>` : '';
  return `<em class="deeds">${deed('swords', damage, 'Damage', KEYWORDS.physical.color)}${deed('heart', healing, 'Healing', KEYWORDS.health.color)}${deed('shield', block, 'Block', KEYWORDS.block.color)}</em>`;
}

/** Who fought, and how far the Tomes held carry each toward the next level. A diamond marks an upgrade ready now. */
function partyHtml(engine: CombatEngine, save: SaveState, gained = 0) {
  return `<div class="result-party">${engine.heroes.map((h) => {
    const id = h.id as HeroId;
    const level = heroLevel(save, id);
    const cost = level < MAX_HERO_LEVEL ? LEVEL_COSTS[level] : 0;
    const at = (tomes: number) => (cost ? Math.min(100, (100 * tomes) / cost) : 100);
    const ready = heroDot(save, id);
    return `<button type="button" class="result-hero${h.currentHP <= 0 ? ' fallen' : ''}${h.gilded ? ' gilded' : ''}" data-hero="${id}" aria-label="${h.name}, Level ${level}${ready ? ', something new' : ''}">
      <img src="${h.portraitPath}" alt="" draggable="false"/>
      <span>Lv ${level}</span>
      <i class="xp" data-to="${at(save.tomes)}" style="--done:${at(save.tomes - gained)}%"></i>
      ${ready ? '<i class="hub-dot"></i>' : ''}
      ${deedsHtml(engine, h.id)}
    </button>`;
  }).join('')}</div>`;
}

function bindParty(host: HTMLElement, showHero: (id: HeroId) => void) {
  host.querySelectorAll<HTMLButtonElement>('.result-hero').forEach((button) => {
    button.addEventListener('click', () => {
      sound.playTab();
      showHero(button.dataset.hero as HeroId);
    });
  });
  // The bars fill from where the battle began, once the word above has settled.
  const fill = () => {
    for (const bar of host.querySelectorAll<HTMLElement>('.xp')) bar.style.setProperty('--done', `${bar.dataset.to}%`);
  };
  if (reducedMotion()) fill();
  else window.setTimeout(fill, 500);
}

/** Defeat falls on the landscape of the battle that was lost; Victory belongs to its survivors. Retreat leaves from the Camp. */
export function renderResult(engine: CombatEngine, host: HTMLElement, battleBackdrop: string, save: SaveState,
  spoils: RunSpoilsSummary | null, showHero: (id: HeroId) => void, open: (page: HubTab) => void) {
  const win = engine.screen === 'victory';
  const left = engine.screen === 'retreat';
  const art = left ? PLACES.camp : battleBackdrop;
  // Everything a run pays waits on Goals, so it shows what there is to claim.
  const pay = { tomes: 0, ingots: 0, opals: 0 };
  for (const claim of spoils?.claims ?? []) for (const key of KEYS) pay[key] += claim.pay[key] ?? 0;
  const parts = KEYS.filter((key) => pay[key]).map((key) => waiting(key, pay[key]));
  // What this run opened for the ones after it, or the nearest thing still to open.
  const found = (note: string, name: string, picture: string, ahead = false) =>
    `<li${ahead ? ' class="ahead"' : ''}><img src="${small(picture)}" alt="" draggable="false"/><div><small>${note}</small><strong>${name}</strong></div></li>`;
  const charm = spoils?.charmFound && charmById(spoils.charmFound);
  const opened = OPENINGS.filter((a) => spoils?.opened.includes(a.id)).map((a) => {
    const { name, art: picture, kind } = openingFace(a);
    return found(`New ${kind}`, name, picture);
  });
  if (charm) opened.unshift(found('New Charm', charm.name, charmArt(charm)));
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
  // What the bosses left came home with the party, or half of it did.
  const kept = spoils?.spoils;
  const home = kept?.tomes ? (['tomes', 'ingots'] as const).map((key) => earned(key, kept[key])) : [];
  // One row: what is already held, what a defeat broke in half, then what waits on Missions.
  if (home.length && !win && !left) home.push(sign(iconSvg('cracked', { size: 26, color: 'var(--foe-bright)' }), 'Half was lost in defeat', 'Lost ½'));
  const spoilsHtml = home.length || parts.length ? `<div class="result-spoils">${home.length ? '<b>Kept</b>' : ''}${home.join('')}${home.length && parts.length ? '<i class="result-rule" aria-hidden="true"></i>' : ''}${parts.length ? '<b>Claim in Missions</b>' : ''}${parts.join('')}</div>` : '';

  const { battlesWon } = engine.stats;
  const minutes = playedMinutes(engine.stats);
  const { daily } = spoils ?? {};
  const summary = daily ? `Won in ${daily.rounds} ${daily.rounds === 1 ? 'round' : 'rounds'}${daily.best < daily.rounds ? `, best today ${daily.best}` : ''}` : `${battlesWon} ${battlesWon === 1 ? 'battle' : 'battles'} won in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;

  // A loss says what ended it and what the party was carrying, so the next run can start from that.
  const fell = defeatLine(engine);
  const carried = win || left || !engine.curios.length ? '' : `<ul class="result-curios" aria-label="Curios">${engine.curios.map((c) =>
    `<li><img src="${small(curioArt(c.id))}" alt="${c.name}" draggable="false"/><b class="mark-tip" aria-hidden="true">${c.name}</b></li>`).join('')}</ul>`;

  // What the run finished waits on Goals, and its dot is the way there.
  const dots = menuDots(save);
  host.innerHTML = `<div class="screen result${win ? ' win' : ''}">
    ${painting(art, 'key')}
    ${win || left ? `<div class="road-company" aria-hidden="true">${engine.heroes.filter(h => h.currentHP > 0).map(h => heroFigure(h.spritePath)).join('')}</div>` : ''}
    <div class="result-center z">
      <b>${win ? 'Victory' : left ? 'Retreat' : 'Defeat'}</b>
      ${!engine.daily && (spoils?.newActs.length || win) ? shardsHtml(save.clearedActs, spoils?.newActs) : ''}
      <div class="result-path">${pathMarks(engine, win ? 'won' : left ? 'left' : 'fell')}${fell ? `<span class="result-fell">${highlightKeywords(fell)}</span>` : ''}<span>${summary}</span></div>
      ${win && engine.speech ? `<div class="party-quote"><strong>${engine.speech.name}</strong> “${engine.speech.text}”</div>` : ''}
      <div class="result-held">${partyHtml(engine, save, kept?.tomes)}${carried}</div>
      ${spoilsHtml}
      ${openedHtml}
      <div class="actions">
        <button type="button" class="btn" id="r-go">Play Again</button>
        ${engine.daily ? '<button type="button" class="btn btn-quiet" id="r-share">Copy Result</button>' : ''}
        <button type="button" class="btn btn-quiet" id="r-goals">Missions${dots.goals ? DOT : ''}</button>
        <button type="button" class="btn btn-quiet" id="r-heroes">Heroes${dots.roster ? DOT : ''}</button>
        <button type="button" class="btn btn-quiet" id="r-title">Main Menu</button>
      </div>
    </div>
    ${PLAYTEST ? '<button type="button" class="hub-chip" id="r-report">Copy Report</button>' : ''}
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
  const share = engine.daily ? dailyResult(engine) : '';
  host.querySelector<HTMLButtonElement>('#r-share')?.addEventListener('click', async ({ currentTarget }) => {
    sound.playToggle();
    (currentTarget as HTMLElement).textContent = (await copyText(share)) ? 'Copied' : 'Copy Failed';
  });
  host.querySelector<HTMLButtonElement>('#r-report')?.addEventListener('click', async ({ currentTarget }) => {
    sound.playToggle();
    (currentTarget as HTMLElement).textContent = (await copyText(save.lastReport)) ? 'Copied' : 'Copy Failed';
  });
  bindParty(host, showHero);
}

/** How an Ember Road ended: what it paid, or that a loss cost nothing, and the way straight back in. */
export function renderRoad(engine: CombatEngine, host: HTMLElement, battleBackdrop: string, save: SaveState, paid: ReturnType<typeof bankRoad>,
  go: { open: (page: HubTab) => void; showHero: (id: HeroId) => void }) {
  const road = engine.road!;
  const { name, art } = EMBER_ROADS[road.id];
  // With too few Embers for the same again, take as many rewards as they still cover.
  const held = Math.floor(embersAt(save.embers, Date.now()).held / ROAD_EMBERS);
  const next = { ...road, times: Math.min(road.times, held) };
  const dots = menuDots(save);
  const again = next.times ? `<button type="button" class="btn" id="r-go" data-go="again">${paid ? 'Fight Again' : 'Try Again'}${next.times > 1 ? ` ×${next.times}` : ''}</button>` : '';
  host.innerHTML = `<div class="screen result${paid ? ' win' : ''}">
    ${painting(paid ? art : battleBackdrop, 'key')}
    <div class="result-center z">
      <b>${paid ? 'Victory' : 'Defeat'}</b>
      <div class="result-path"><span>${name}, Tier ${NUMERALS[road.tier - 1]}${paid ? `, won in ${engine.roundNumber} ${engine.roundNumber === 1 ? 'round' : 'rounds'}` : ''}</span></div>
      ${paid && engine.speech ? `<div class="party-quote"><strong>${engine.speech.name}</strong> “${engine.speech.text}”</div>` : ''}
      ${partyHtml(engine, save, paid?.paid.find(([item]) => item === 'tomes')?.[1] ?? 0)}
      <div class="result-spoils">${paid ? paid.paid.map(([item, amount]) => earned(item, amount)).join('') : ''}${paid ? `<span class="spent">${embersIcon(26)}−${paid.embers}<span class="spoken"> Embers</span></span>` : sign(embersIcon(26), 'No Embers used', '0')}</div>
      <div class="actions">
        ${again}
        <button type="button" class="btn${again ? ' btn-quiet' : ''}" id="${again ? 'r-roads' : 'r-go'}" data-go="roads">Resource Stages</button>
        <button type="button" class="btn btn-quiet" id="r-heroes" data-go="heroes">Heroes${dots.roster ? DOT : ''}</button>
        <button type="button" class="btn btn-quiet" id="r-title" data-go="title">Main Menu</button>
      </div>
    </div>
  </div>`;
  const ways: Record<string, () => void> = {
    again: () => { sound.playDepart(); engine.startRoad(next); },
    roads: () => { sound.playTab(); engine.openRoads(); },
    heroes: () => { sound.playTab(); go.open('roster'); },
    title: () => { sound.playTab(); engine.returnToTitle(); }
  };
  for (const button of host.querySelectorAll<HTMLButtonElement>('[data-go]')) button.addEventListener('click', () => ways[button.dataset.go!]());
  bindParty(host, go.showHero);
}

/** How a Sanctum stage ended: first-clear weekly Opals and Tomes, or fastest round count. */
export function renderSanctum(engine: CombatEngine, host: HTMLElement, battleBackdrop: string, save: SaveState, paid: ReturnType<typeof bankSanctum>,
  go: { open: (page: HubTab) => void; showHero: (id: HeroId) => void }) {
  const plan = engine.sanctum!;
  const stageDef = sanctumStages()[plan.stage - 1];
  const win = paid !== null;
  const dots = menuDots(save);
  host.innerHTML = `<div class="screen result${win ? ' win' : ''}">
    ${painting(win ? stageDef.art : battleBackdrop, 'key')}
    <div class="result-center z">
      <b>${win ? 'Victory' : 'Defeat'}</b>
      <div class="result-path"><span>${SANCTUM_NAME}, ${stageDef.name}${win ? `, ${medalLabel(paid.medal)} in ${paid.rounds} ${paid.rounds === 1 ? 'round' : 'rounds'}` : ''}</span></div>
      ${win && engine.speech ? `<div class="party-quote"><strong>${engine.speech.name}</strong> “${engine.speech.text}”</div>` : ''}
      ${partyHtml(engine, save, 0)}
      <div class="result-spoils">${
        paid?.first || (paid?.bonusTomes ?? 0) + (paid?.freshTomes ?? 0) > 0
          ? `${paid?.first ? earned('opals', stageDef.opals) : ''}${earned('tomes', (paid?.first ? stageDef.tomes : 0) + (paid?.bonusTomes ?? 0) + (paid?.freshTomes ?? 0))}`
          : win ? `<span class="spent">Fastest this week: ${paid.best} ${paid.best === 1 ? 'round' : 'rounds'}</span>` : ''
      }</div>
      <div class="actions">
        <button type="button" class="btn" id="r-go" data-go="again">${win ? 'Fight Again' : 'Try Again'}</button>
        <button type="button" class="btn btn-quiet" id="r-sanctum" data-go="sanctum">${SANCTUM_NAME}</button>
        <button type="button" class="btn btn-quiet" id="r-heroes" data-go="heroes">Heroes${dots.roster ? DOT : ''}</button>
        <button type="button" class="btn btn-quiet" id="r-title" data-go="title">Main Menu</button>
      </div>
    </div>
  </div>`;
  const ways: Record<string, () => void> = {
    again: () => { sound.playDepart(); engine.startSanctum(plan); },
    sanctum: () => { sound.playTab(); engine.openSanctum(); },
    heroes: () => { sound.playTab(); go.open('roster'); },
    title: () => { sound.playTab(); engine.returnToTitle(); }
  };
  for (const button of host.querySelectorAll<HTMLButtonElement>('[data-go]')) button.addEventListener('click', () => ways[button.dataset.go!]());
  bindParty(host, go.showHero);
}

/** How a trial ended. It was no run, so it shows only the hero, how long it took and the way back to their banner. */
export function renderTrial(engine: CombatEngine, host: HTMLElement, battleBackdrop: string, paid: boolean, go: { open: (page: HubTab) => void; openFeatured: () => void }) {
  const trial = engine.trial!;
  const win = engine.screen === 'victory';
  const rounds = engine.stats.totalRounds;
  const again = (id: string, cls: string) => `<button type="button" class="${cls}" id="${id}" data-go="again">Try Again</button>`;
  const summon = (id: string, cls: string) => `<button type="button" class="${cls}" id="${id}" data-go="summon">Summon</button>`;
  host.innerHTML = `<div class="screen result${win ? ' win' : ''}">
    ${painting(win ? heroArt(trial.hero) : battleBackdrop, 'key')}
    <div class="result-center z">
      <b>${win ? 'Victory' : 'Defeat'}</b>
      <div class="result-path"><span>${win ? `${trialName(trial)} won in ${rounds} ${rounds === 1 ? 'round' : 'rounds'}` : trialName(trial)}</span></div>
      ${win && engine.speech ? `<div class="party-quote"><strong>${engine.speech.name}</strong> “${engine.speech.text}”</div>` : ''}
      ${paid ? `<div class="result-spoils">${waiting('opals', TRIAL_OPALS)}</div>` : ''}
      <div class="actions">
        ${win ? summon('r-go', 'btn') + again('r-again', 'btn btn-quiet') : again('r-go', 'btn') + summon('r-summon', 'btn btn-quiet')}
        <button type="button" class="btn btn-quiet" id="r-goals" data-go="goals">Missions${paid ? DOT : ''}</button>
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
