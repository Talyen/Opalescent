// The featured hero's trial: one battle with them, whether or not they have joined. It uses nothing bought between runs
// and counts as no run. The first win on each banner leaves Opals to claim.
import { featuredHero } from './banners';
import { type HeroId, makeHero, ROSTER } from './content';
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

/** Curated synergy companions that showcase each featured hero's archetype. */
const SYNERGY_COMPANY: Partial<Record<HeroId, readonly [HeroId, HeroId]>> = {
  hero_melanthe: ['hero_sevra', 'hero_ondine'],
  hero_ysabel: ['hero_bodyguard', 'hero_morrow'],
  hero_sevra: ['hero_duelist', 'hero_bodyguard'],
  hero_ondine: ['hero_crimson', 'hero_morrow']
};

/** Steady fallback company that suits anyone. */
const DEFAULT_COMPANY: readonly [HeroId, HeroId] = ['hero_bodyguard', 'hero_flora'];

/** Short opening line spoken as the curated trial begins. */
export const TRIAL_LINES: Partial<Record<HeroId, string>> = {
  hero_melanthe: 'Keep your footing. I will hold the line still.',
  hero_ysabel: 'Let them reach for us. The briars are already set.',
  hero_sevra: 'Hold formation. When one breaks, we press together.',
  hero_ondine: 'Pay what you must. The tide will bring it back.'
};

export function trialPlan(now = new Date()): Trial {
  const hero = featuredHero(now);
  const company = SYNERGY_COMPANY[hero] ?? DEFAULT_COMPANY;
  return { hero, week: weekKey(now), party: [hero, ...company] };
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

/** Optional trial recruitment study. A gift never consumes a draw or resets either guarantee. */
export function recruitTrialHero(save: SaveState, engine: CombatEngine): boolean {
  const id = engine.trial?.hero;
  if (!id || engine.screen !== 'victory' || save.trialRecruit || save.ownedHeroes.includes(id)) return false;
  save.trialRecruit = id;
  save.ownedHeroes = ROSTER.filter(hero => hero === id || save.ownedHeroes.includes(hero));
  return true;
}
