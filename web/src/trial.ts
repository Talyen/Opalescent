// The featured hero's trial: one battle with them, whether or not they have joined. It uses nothing bought between runs
// and counts as no run. The first win on each banner leaves Opals to claim.
import { featuredHero } from './banners';
import { type HeroId, makeHero } from './content';
import { weekKey } from './goals';
import type { CombatEngine } from './engine';
import type { SaveState } from './progression';

export const TRIAL_OPALS = 40;

export interface Trial {
  hero: HeroId;
  /** The week whose banner this is, so a win past midnight still counts for it. */
  week: string;
  /** The hero on trial leads. */
  party: HeroId[];
}

/** Steady company that suits anyone: a guard, a healer, and a blade when one of those is on trial. */
const COMPANY: readonly HeroId[] = ['hero_bodyguard', 'hero_flora', 'hero_duelist'];

export function trialPlan(now = new Date()): Trial {
  const hero = featuredHero(now);
  return { hero, week: weekKey(now), party: [hero, ...COMPANY.filter((id) => id !== hero)].slice(0, 3) };
}

export const trialName = ({ hero }: Trial) => `${makeHero(hero, 0).name}’s Trial`;
export const trialWon = (save: SaveState, now = new Date()) => save.trialWeek === weekKey(now);

/** Leaves the reward for a banner's first win. True when it did. */
export function bankTrial(save: SaveState, engine: CombatEngine): boolean {
  const { trial } = engine;
  if (!trial || engine.screen !== 'victory' || save.trialWeek === trial.week) return false;
  save.trialWeek = trial.week;
  save.claims.ready.push({ id: 'trial', on: trial.week, pay: { opals: TRIAL_OPALS } });
  return true;
}
