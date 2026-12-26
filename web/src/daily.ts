// Today's Road: one act with a set party and set curios, the same for everyone that day. Nothing bought or opened
// between runs applies, so only the way it is played differs.
import { closedOffers } from './achievements';
import { ACT_LANDSCAPES, type HeroId, ROSTER } from './content';
import { dateKey } from './goals';
import { defaultSave } from './progression';
import { REWARDS } from './rewards';
import { type Rng, seededRng } from './rng';
import type { Curio, DeepId, EventId, RewardId } from './types';

export const DAILY_NAME = 'Daily Challenge';

export interface DailyPlan {
  day: string;
  seed: number;
  act: number;
  party: HeroId[];
  curios: Curio[];
  /** Every battle of the day is fought here. */
  art: string;
  closed: readonly (RewardId | EventId | DeepId)[];
}

export const today = (now = new Date()) => dateKey(now);

function draw<T>(from: readonly T[], count: number, rng: Rng): T[] {
  const pool = [...from];
  return Array.from({ length: count }, () => pool.splice(Math.floor(rng() * pool.length), 1)[0]);
}

export function dailyPlan(day: string): DailyPlan {
  const seed = Number(day.replaceAll('-', ''));
  const rng = seededRng(seed);
  // What a new player has not opened stays closed for everyone. Meeting it here would open it early.
  const closed = closedOffers(defaultSave());
  const curios = REWARDS.flatMap((r) => (r.curio && !closed.includes(r.id) ? [r.curio] : []));
  const act = rng() < 0.5 ? 2 : 3;
  return {
    day, seed, closed, act,
    party: draw(ROSTER, 3, rng),
    curios: draw(curios, 2, rng),
    art: draw(ACT_LANDSCAPES[act - 1], 1, rng)[0]
  };
}
