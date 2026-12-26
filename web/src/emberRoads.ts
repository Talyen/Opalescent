// Ember Roads: a place to go for each thing a hero needs, and one for a little of both. Each is a single battle with a party the player chooses and
// everything they have bought. A win spends Embers and pays at once. A loss changes nothing.
import { type HeroId, ROSTER, STACKS } from './content';
import type { CombatEngine } from './engine';
import { embersAt, spendEmbers } from './embers';
import type { EnemyKey } from './enemies';
import { recordRun } from './goals';
import type { SaveState } from './progression';

export type RoadId = 'stacks' | 'crucible' | 'houses';
export type RoadItem = 'tomes' | 'ingots';

/** What the player chose before setting out. */
export interface RoadPlan {
  id: RoadId;
  /** 1 to 3. Each opens with the act of the same number. */
  tier: number;
  /** Rewards taken from one win, each at the full price. */
  times: number;
  party: HeroId[];
}

type Pack = readonly [EnemyKey, EnemyKey, EnemyKey];
interface EmberRoad {
  name: string;
  items: readonly RoadItem[];
  /** The place, and the ground the battle is fought on. */
  art: string;
  /** The packs each tier can bring. */
  packs: readonly [readonly Pack[], readonly Pack[], readonly Pack[]];
  /** Extra Health on every enemy at each tier. */
  health: readonly [number, number, number];
}

export const EMBER_ROADS: Record<RoadId, EmberRoad> = {
  // What reads in the dark: moths, a witch and the mourners.
  stacks: {
    name: 'The Whispering Stacks', items: ['tomes'], art: STACKS, health: [7, 11, 13],
    packs: [
      [['palace_moth', 'witch', 'palace_moth'], ['veil_moth', 'weaver', 'veil_moth']],
      [['shade', 'hollow_moon', 'shade'], ['veil_moth', 'revenant', 'veil_moth']],
      [['shade', 'witch', 'palace_moth'], ['veil_moth', 'hollow_moon', 'veil_moth']]
    ]
  },
  // What lives in the fire.
  crucible: {
    name: 'The Undying Crucible', items: ['ingots'], art: 'assets/bg/bg_glass_kilns.webp', health: [8, 12, 17],
    packs: [
      [['coalhorn', 'boar', 'coalhorn'], ['scarab', 'boar', 'scarab']],
      [['coalhorn', 'aurochs', 'scarab'], ['scarab', 'bearer', 'coalhorn']],
      [['coalhorn', 'aurochs', 'coalhorn'], ['scarab', 'fallen', 'scarab']]
    ]
  },
  // The guards of a silent court, and its dead.
  houses: {
    name: 'The Hall of Fallen Houses', items: ['tomes', 'ingots'], art: 'assets/bg/bg_ash_toll.webp', health: [6, 8, 8],
    packs: [
      [['bowman', 'hart', 'duelist'], ['wolf', 'hart', 'wolf']],
      [['bowman', 'revenant', 'duelist'], ['shade', 'revenant', 'shade']],
      [['duelist', 'revenant', 'duelist'], ['shade', 'fallen', 'shade']]
    ]
  }
};
export const ROAD_IDS = Object.keys(EMBER_ROADS) as RoadId[];
export const roadFor = (item: RoadItem) => ROAD_IDS.find((id) => EMBER_ROADS[id].items.includes(item))!;

/** What a win pays at each tier, shared out where a place gives both. */
export const TIER_PAY = [10, 15, 20] as const;
export const ROAD_EMBERS = 40;
/** One win can be spent on this many rewards. */
export const MAX_TIMES = 5;

export const tierOpen = (save: SaveState, tier: number) => save.clearedActs.includes(tier);
export const roadPay = ({ id, tier, times }: Pick<RoadPlan, 'id' | 'tier' | 'times'>): [RoadItem, number][] =>
  EMBER_ROADS[id].items.map((item, _, { length }) => [item, Math.ceil(TIER_PAY[tier - 1] / length) * times]);
export const roadCost = ({ times }: Pick<RoadPlan, 'times'>) => ROAD_EMBERS * times;
export const roadAfforded = (save: SaveState, plan: Pick<RoadPlan, 'times'>, now = Date.now()) => embersAt(save.embers, now).held >= roadCost(plan);

/** Three different heroes the player has: those asked for, then the last party led out, then the roster. */
export function roadParty(save: SaveState, asked: readonly HeroId[] = []): HeroId[] {
  const led = save.runs.find((r) => !r.daily)?.party ?? [];
  return [...new Set([...asked, ...led, ...save.ownedHeroes])].filter((id) => save.ownedHeroes.includes(id)).slice(0, 3);
}

/** Where the player left off, on the highest tier open the first time. */
export function roadPlan(save: SaveState, id: RoadId = save.road?.id ?? 'stacks'): RoadPlan {
  const last = save.road;
  const tier = last && tierOpen(save, last.tier) ? last.tier : [3, 2, 1].find((t) => tierOpen(save, t)) ?? 1;
  return { id, tier, times: last?.times ?? 1, party: roadParty(save, last?.party) };
}

export function readRoad(raw: unknown): RoadPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const { id, tier, times, party } = raw as Record<string, unknown>;
  const within = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= max;
  if (!ROAD_IDS.includes(id as RoadId) || !within(tier, TIER_PAY.length) || !within(times, MAX_TIMES) || !Array.isArray(party)) return null;
  return { id: id as RoadId, tier: tier as number, times: times as number, party: ROSTER.filter((h) => party.includes(h)).sort((a, b) => party.indexOf(a) - party.indexOf(b)).slice(0, 3) };
}

/** Pays for a win and takes its Embers. The win counts toward the day's battles. Null for a loss. */
export function bankRoad(save: SaveState, engine: CombatEngine, now = new Date()): { paid: [RoadItem, number][]; embers: number } | null {
  const { road } = engine;
  if (!road || engine.screen !== 'victory') return null;
  const [paid, embers] = [roadPay(road), roadCost(road)];
  save.embers = spendEmbers(save.embers, embers, now.getTime());
  for (const [item, amount] of paid) save[item] += amount;
  const { record, completed } = recordRun(save.goals, { battlesWon: 1, bossesDefeated: [], leader: null }, now);
  save.goals = record;
  for (const { id, period, opals } of completed) save.claims.ready.push({ id: `goal:${id}`, pay: { opals }, on: period === 'daily' ? record.day : record.week });
  return { paid, embers };
}
