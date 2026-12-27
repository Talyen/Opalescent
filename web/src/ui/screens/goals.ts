// Goals: everything that can be earned and claimed, one list at a time. A finished goal is a button, so the way to be
// paid is to press it. An unfinished one offers the way there.
import { ACHIEVEMENTS } from '../../achievements';
import { type Claim, claimed, featPay, type Pay } from '../../claims';
import { heroArt, type HeroId, makeEnemy, makeHero, small, weaponArt } from '../../content';
import { DEEPS } from '../../deeps';
import type { DeepId } from '../../types';
import { DAILY_NAME, dailyPlan, today } from '../../daily';
import { PLACES } from '../../discoveries';
import { ACT_BOSSES } from '../../enemies';
import { CHEST_OPALS, currentGoals, FIRST_CLEAR_OPALS, type GoalId, goalProgress, GOALS, resetsIn } from '../../goals';
import { iconSvg } from '../../icons';
import { actName } from '../../numerals';
import { CHARMS, chestItems, dailyOpen, DAILY_PRIZE, type SaveState } from '../../progression';
import { featuredHero } from '../../banners';
import { TRIAL_OPALS, trialName, trialPlan, trialWon } from '../../trial';
import { inOrder } from '../heroPicker';
import { openingFace } from '../openings';
import { amount, RESOURCES, type Resource, resourceIcon } from '../resources';

export type GoalTab = 'daily' | 'weekly' | 'feats';
/** Where an unfinished goal sends the player. */
export type Way = 'play' | 'road' | 'trial';

const TABS: Record<GoalTab, string> = { daily: 'Daily', weekly: 'Weekly', feats: 'Achievements' };

const tabOf = ({ id }: Claim): GoalTab =>
  id.startsWith('feat:') ? 'feats' : id.startsWith('chest:') || id.startsWith('deep:') || id === 'trial' ? 'weekly'
    : GOALS.find(goal => id === `goal:${goal.id}`)?.period ?? 'daily';

export const goalTabs = (_save?: SaveState): GoalTab[] => Object.keys(TABS) as GoalTab[];

/** Where Goals opens: on something to claim, or the first list there is. */
export function firstTab(save: SaveState): GoalTab {
  const tabs = goalTabs(save);
  return tabs.find((tab) => save.claims.ready.some((c) => tabOf(c) === tab)) ?? tabs[0];
}

const pays = (pay: Pay) => `<span class="goal-pay">${(['tomes', 'ingots', 'opals'] as Resource[]).filter((key) => pay[key]).map((key) =>
  `<strong data-pays="${key}" role="img" aria-label="${amount(pay[key]!)} ${RESOURCES[key].name}">${resourceIcon(key, 26)}${amount(pay[key]!)}</strong>`).join('')}</span>`;
const DONE = `<span class="goal-check" role="img" aria-label="Claimed">${iconSvg('check', { size: 26 })}</span>`;

/** Every achievement as it stands for this player, those to claim first. */
function featRows(save: SaveState) {
  return ACHIEVEMENTS.map((feat) => {
    const claim = save.claims.ready.find((c) => c.id === `feat:${feat.id}`);
    const done = claimed(save, `feat:${feat.id}`);
    const [progress, target] = feat.steps?.(save) ?? [0, 1];
    return { ...feat, claim, done, progress, target, rank: claim ? 0 : done ? 2 : 1 };
  }).sort((a, b) => a.rank - b.rank);
}

/** The name of the one pressed, how it is earned and what it opens. */
export function featTold(save: SaveState, id?: string): string {
  const rows = featRows(save);
  const { name, how, opens, claim, done } = rows.find((row) => row.id === id) ?? rows[0];
  const face = opens && openingFace({ opens });
  return `${face ? `<img src="${small(face.art)}" alt="" draggable="false"/>` : ''}<div><b>${name}</b><small>${how}${face ? `<em>${done || claim ? 'Opened' : 'Opens'} ${face.name}</em>` : ''}</small></div>${
    claim ? `<button type="button" class="btn goal-claim" data-claim="${save.claims.ready.indexOf(claim)}">Claim</button>` : done ? DONE : ''}`;
}

interface Row { boss?: boolean; unmet?: boolean; title: string; note?: string; art?: string; face?: string; pay: Pay; claim?: Claim; done?: boolean; progress?: number; target?: number; way?: Way }

/** Each goal shows the thing it is about, so the list reads before its words do. */
function goalArt(save: SaveState, id: string, now: Date): string {
  const lead = makeHero(inOrder(save, save.ownedHeroes, true)[0], 0);
  const foe = makeEnemy('wolf', 0).portraitPath;
  const art: Record<string, () => string> = {
    battle: () => foe, battles: () => foe, leaders: () => PLACES.gate,
    level: () => lead.portraitPath, weapon: () => weaponArt(lead.id as HeroId), form: () => lead.abilities[0].cardArt,
    summon: () => heroArt(featuredHero()), charm: () => `assets/cards/${CHARMS[0].id}.webp`,
    boss: () => makeEnemy(ACT_BOSSES[0].boss, 0).portraitPath, road: () => dailyPlan(today(now)).art,
    trial: () => makeHero(trialPlan(now).hero, 0).portraitPath
  };
  if (id.startsWith('deep:')) return DEEPS[id.slice(5) as DeepId].art;
  if (id.startsWith('chest:')) return makeEnemy(ACT_BOSSES[Number(id.slice(6)) - 1].boss, 0).portraitPath;
  return art[id.replace(/^(step|goal):/, '')]();
}

export function renderGoals(save: SaveState, tab: GoalTab, now = new Date(), feat?: string): string {
  const { ready } = save.claims;
  const act = (row: Pick<Row, 'claim' | 'done' | 'way'>) =>
    row.claim ? `<button type="button" class="btn goal-claim" data-claim="${ready.indexOf(row.claim)}">Claim</button>`
      : row.done ? DONE : row.way ? `<button type="button" class="hub-chip goal-go" data-way="${row.way}">Go ›</button>` : '';
  const line = (row: Row) => `<li class="${row.boss ? 'goal-boss ' : ''}${row.unmet ? 'unmet ' : ''}${row.claim ? 'ready' : row.done ? 'done' : ''}">
    ${row.art ? `<full-painting src="${small(row.art)}"></full-painting>` : ''}
    <div><b>${row.title}</b>${row.note ? `<small>${row.note}</small>` : ''}${row.face ?? ''}${
      !row.claim && !row.done && (row.target ?? 1) > 1 ? `<span class="goal-bar" style="--done:${100 * row.progress! / row.target!}%"><i></i>${row.progress} of ${row.target}</span>` : ''}</div>
    ${pays(row.pay)}${act(row)}</li>`;
  // Keep unclaimed rewards within reach even when the player has opened every deeper road.
  const rank = (row: Row) => row.claim ? 0 : row.done ? 2 : 1;
  const list = (rows: Row[]) => `<ul class="goal-rows">${rows.sort((a, b) => rank(a) - rank(b)).map(line).join('')}</ul>`;
  const head = (text: string) => `<p class="goal-head">${ready.length ? '<span>Earned rewards never expire</span>' : ''}${text}</p>`;

  const current = currentGoals(save.goals, now);
  const owed = (id: string, on: string) => ready.find((c) => c.id === id && c.on === on);
  const goal = (id: GoalId): Row => {
    const { title, period, opals, progress, target } = goalProgress(save.goals, now).find((g) => g.id === id)!;
    return { title, art: goalArt(save, id, now), pay: { opals }, claim: owed(`goal:${id}`, period === 'daily' ? current.day : current.week), done: progress >= target, progress, target, way: 'play' };
  };
  // What was finished before the list started over is still owed. A Monday shares its date with the week it opens, so
  // each list asks only about its own.
  const since = tab === 'daily' ? current.day : current.week;
  // Its picture is of its own day: another hero may be featured now, and today has a different road.
  const earlier = ready.filter((c) => c.on && c.on !== since && tabOf(c) === tab).map((claim): Row => ({
    title: claim.id === 'road' ? `Win ${DAILY_NAME}` : claim.id === 'trial' ? 'Win a hero’s trial' : claim.id.startsWith('deep:') ? DEEPS[claim.id.slice(5) as DeepId].name : claim.id.startsWith('chest:') ? `${actName(Number(claim.id.slice(6)))} Boss` : GOALS.find((g) => `goal:${g.id}` === claim.id)!.title,
    note: 'From before', art: goalArt(save, claim.id, new Date(`${claim.on}T12:00`)), pay: claim.pay, claim
  }));

  const pages: Record<GoalTab, () => string> = {
    daily: () => {
      const won = save.daily.day === today(now) && save.daily.rounds !== null;
      const road: Row[] = dailyOpen(save) ? [{ title: `Win ${DAILY_NAME}`, art: goalArt(save, 'road', now), pay: DAILY_PRIZE, claim: owed('road', current.day), done: won, way: 'road' }] : [];
      return head(`Starts over in ${resetsIn('daily', now)}`) + list([...earlier, goal('battles'), ...road]);
    },
    weekly: () => {
      const leaders = goal('leaders');
      // Who has already won is shown by face, which a count could not say.
      if (current.leaders.length) {
        const faces = current.leaders.slice(0, leaders.target).map(id => makeHero(id, 0));
        leaders.face = `<span class="goal-leaders">${faces.map(h => `<img src="${h.portraitPath}" alt="${h.name}"/>`).join('')}${faces.length} of ${leaders.target}</span>`;
        leaders.target = 1;
      }
      const trial: Row = {
        title: `Win ${trialName(trialPlan(now))}`, art: goalArt(save, 'trial', now), pay: { opals: TRIAL_OPALS }, claim: owed('trial', current.week), done: trialWon(save, now), way: 'trial'
      };
      // Each deeper road the player has opened has a chest of its own.
      const deeps = save.deepsOpen.map((id): Row => ({
        title: `Defeat the boss of ${DEEPS[id].name}`, art: DEEPS[id].art, pay: chestItems(DEEPS[id].act), claim: owed(`deep:${id}`, current.week), done: current.deeps.includes(id), way: 'play'
      }));
      const bosses = ACT_BOSSES.map(({ boss }, i) => {
        const { id, name, portraitPath } = makeEnemy(boss, 0);
        const claim = owed(`chest:${i + 1}`, current.week);
        const done = current.chests.includes(i + 1);
        const pay = claim?.pay ?? { ...chestItems(i + 1), opals: CHEST_OPALS[i] + (save.clearedActs.includes(i + 1) ? 0 : FIRST_CLEAR_OPALS) };
        const met = save.journal.found.includes(id);
        return { boss: true, unmet: !met, title: `${actName(i + 1)} Boss Chest`, note: met ? name : undefined, art: portraitPath, pay, claim, done };
      });
      return head(`Starts over in ${resetsIn('weekly', now)}`) + list([...earlier, goal('boss'), leaders, trial, ...bosses, ...deeps]);
    },
    feats: () => {
      const rows = featRows(save);
      const shown = rows.some(({ id }) => id === feat) ? feat : rows[0].id;
      return `${head(`${save.achievements.length} of ${ACHIEVEMENTS.length} earned`)}<ul class="feats">${rows.map(({ id, name, how, art, claim, done, progress, target }) =>
        `<li class="${claim ? 'ready' : done ? 'done' : ''}"><button type="button" class="${id === shown ? 'sel' : ''}" data-feat="${id}" aria-pressed="${id === shown}" aria-label="${name}: ${how}${claim ? ', to claim' : done ? ', claimed' : ''}">
          <full-painting src="${small(art)}"></full-painting>${pays(featPay(id))}${claim ? '<i class="hub-dot"></i>' : done ? DONE : ''}${
          !claim && !done && target > 1 ? `<span class="goal-bar" style="--done:${100 * progress / target}%"><i></i>${progress}/${target}</span>` : ''}</button></li>`).join('')}</ul>
        <div class="feat-told" aria-live="polite">${featTold(save, shown)}</div>`;
    }
  };

  return `<div class="hub-goals">
    <nav class="goal-tabs" aria-label="Missions">${goalTabs(save).map((id) => {
      const due = ready.some((c) => tabOf(c) === id);
      return `<button type="button" class="${id === tab ? 'on' : ''}" data-goals="${id}" aria-pressed="${id === tab}"${due ? ` aria-label="${TABS[id]}, something to claim"` : ''}>${TABS[id]}${due ? '<i class="hub-dot"></i>' : ''}</button>`;
    }).join('')}</nav>
    <section class="goal-page" data-page="${tab}">${pages[tab]()}</section>
    ${ready.length > 1 ? `<footer class="goal-all"><button type="button" class="btn" id="g-all">Claim All</button></footer>` : ''}
  </div>`;
}
