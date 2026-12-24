// Whose banner is featured. A placeholder schedule until launch: every hero a player does not start with, a week each,
// in an order shuffled again once all have had theirs. It comes from the local date alone, so it needs no server.
import { type HeroId, STARTER_ROSTER, SUMMONABLE } from './content';
import { weekKey } from './goals';
import { seededRng } from './rng';

const WEEK_MS = 7 * 86_400_000;
/** Who can lead a banner. One headed by a hero everybody already has would offer nobody new. */
export const FEATURABLE: readonly HeroId[] = SUMMONABLE.filter((id) => !STARTER_ROSTER.includes(id));
/** A Monday to count weeks from. */
const FIRST_WEEK = Date.UTC(2026, 0, 5);

function shuffled(round: number): HeroId[] {
  const rng = seededRng(0x4f50414c + round);
  const order: HeroId[] = [...FEATURABLE];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** The hero featured this week. */
export function featuredHero(now = new Date()): HeroId {
  const [year, month, day] = weekKey(now).split('-').map(Number);
  const week = Math.round((Date.UTC(year, month - 1, day) - FIRST_WEEK) / WEEK_MS);
  const round = Math.floor(week / FEATURABLE.length);
  const order = shuffled(round);
  // Nobody is featured twice running where one round meets the next.
  if (order[0] === shuffled(round - 1).at(-1)) [order[0], order[1]] = [order[1], order[0]];
  return order[week - round * FEATURABLE.length];
}
