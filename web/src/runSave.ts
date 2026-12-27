// The saved form of a run in progress. `engine.ts` writes one before each stop and after each choice.
import { readLesson, type Lesson } from './stories';
import type { RouteKind } from './engine';
import { type HeroId, LANDSCAPES, ROSTER } from './content';
import { NO_WAYS, readBurden, readDeeps, readWeights } from './deeps';
import type { BurdenId, Combatant, Curio, DeepId, EventId, Reach, RewardId, RunStats, RunStop, StopKind, Ways } from './types';

export const NO_REACH: Reach = { recruits: 0, curios: 0, forms: 0, rerolls: 0 };

/** Raise this when a change to the run's state would break older saves. They are then discarded. */
export const RUN_VERSION = 1;

/** The step a resumed run takes first: arrive at a stop, collect a won battle's rewards, pick a road, or move on. */
export type Resume = 'proceed' | 'won' | 'route' | 'gate' | 'battle' | { stop: StopKind };

/** A move an enemy has already made: when, and on whom when it struck anyone. */
export interface PastMove { foe: string; round: number; name: string; on: string[] }

/** A battle in progress. Enemies choose only as they act, so it holds nothing of what one will do. */
export interface BattleSnapshot {
  enemies: Combatant[];
  turnQueue: string[];
  round: number;
  /** The hero whose turn waits, or null when the next turn has yet to begin. */
  acting: string | null;
  /** What has been used up this battle or round, by who used it. */
  spent: Record<string, string[]>;
  knucklebone: boolean;
  ashen: boolean;
  risen: boolean;
  attacks: number;
  lens: string | null;
  pastMoves: PastMove[];
  ground: string | null;
}

export interface RunSnapshot {
  lesson?: Lesson;
  pairedGift?: boolean;
  lastGround?: string;
  version: number;
  resume: Resume;
  act: number;
  leaderId: HeroId | null;
  path: RunStop[];
  forksTaken: number;
  visited: EventId[];
  revisiting?: boolean;
  /** The act's forks: what each one met has offered, and the order later ones draw from. */
  roads?: RouteKind[][];
  packsMet: string[];
  curios: Curio[];
  reach: Reach;
  /** Curios and events this run cannot offer. */
  closed: (RewardId | EventId | DeepId)[];
  ways: Ways;
  /** Burdens the whole party took up at the gate. */
  weights?: BurdenId[];
  /** The deeper road standing in for this act. */
  deep: DeepId | null;
  /** The day whose road this is, for a daily run. */
  daily: string | null;
  /** The act a curio offer was last rerolled in, and how many times. */
  rerolledAct?: number;
  rerolls?: number;
  /** Optional companion guaranteed in the first recruit offer. */
  swornCompanionId?: HeroId | null;
  /** True during a new player's guided first descent until the first partner joins. */
  firstRun?: boolean;
  heroes: Combatant[];
  stats: RunStats;
  /** Stream positions, so a resumed stop rolls exactly what it would have. */
  rng: number | null;
  packRng: number | null;
  /** Present only when the run was left in a battle. */
  battle?: BattleSnapshot;
}

const ROADS: readonly unknown[] = ['battle', 'elite', 'event', 'camp'];
const readRoads = (raw: unknown) => Array.isArray(raw) && raw.every((fork) => Array.isArray(fork) && fork.length > 0 && fork.every((kind) => ROADS.includes(kind))) ? raw as RouteKind[][] : [];
const readBattle = (raw: unknown): BattleSnapshot | null => {
  const battle = raw as Partial<BattleSnapshot> | null | undefined;
  return battle && Array.isArray(battle.enemies) && battle.enemies.length && battle.enemies.every((e) => Array.isArray(e?.abilities)) && Array.isArray(battle.turnQueue) &&
    typeof battle.round === 'number' && battle.spent && Array.isArray(battle.pastMoves) ? battle as BattleSnapshot : null;
};

/** Stun and Freeze once filled a meter each. A run saved then keeps the fuller one. */
const readStatus = (status: Combatant['status'] & { freezeBuildup?: number; stunBuildup?: number }): Combatant['status'] => {
  const { freezeBuildup = 0, stunBuildup = 0, ...rest } = status;
  return { ...rest, skipBuildup: rest.skipBuildup ?? Math.max(freezeBuildup, stunBuildup) };
};

/** A stored run, or null when it is missing, damaged or from an incompatible version. */
export function readRun(raw: unknown): RunSnapshot | null {
  const run = raw as Partial<RunSnapshot> | null | undefined;
  if (!run || run.version !== RUN_VERSION || !run.resume || !run.stats) return null;
  const lists = [run.path, run.visited, run.curios, run.heroes];
  if (!lists.every(Array.isArray) || ![1, 2, 3].includes(run.act as number)) return null;
  const party = run.heroes as Combatant[];
  if (!party.length || !party.every((h) => (ROSTER as readonly string[]).includes(h?.id) && Array.isArray(h.abilities))) return null;
  const battle = run.resume === 'battle' ? readBattle(run.battle) : undefined;
  if (battle === null) return null;
  const wider = (n: unknown) => (n === 1 ? 1 : 0);
  // Runs from before a field existed go on without it.
  return {
    ...run,
    lesson: readLesson(run.lesson),
    pairedGift: run.pairedGift === true || undefined,
    lastGround: typeof run.lastGround === 'string' && LANDSCAPES.includes(run.lastGround) ? run.lastGround : undefined,
    packsMet: Array.isArray(run.packsMet) ? run.packsMet : [],
    closed: Array.isArray(run.closed) ? run.closed.filter((id) => typeof id === 'string') : [],
    ways: { ...NO_WAYS, burden: run.ways?.burden === true, deeps: readDeeps(run.ways?.deeps) },
    weights: readWeights(run.weights),
    deep: readDeeps([run.deep])[0] ?? null,
    heroes: party.map((h) => ({ ...h, status: readStatus(h.status), burden: readBurden(h.burden ?? (h as { burdened?: unknown }).burdened) })),
    roads: readRoads(run.roads),
    ...(battle && { battle: { ...battle, enemies: battle.enemies.map((e) => ({ ...e, status: readStatus(e.status) })) } }),
    daily: typeof run.daily === 'string' ? run.daily : null,
    rerolledAct: typeof run.rerolledAct === 'number' ? run.rerolledAct : 0,
    // Runs from before the count was kept had one reroll an act.
    rerolls: typeof run.rerolls === 'number' ? run.rerolls : 1,
    swornCompanionId: (ROSTER as readonly string[]).includes(run.swornCompanionId as string) ? (run.swornCompanionId as HeroId) : null,
    reach: { recruits: wider(run.reach?.recruits), curios: wider(run.reach?.curios), forms: wider(run.reach?.forms), rerolls: wider(run.reach?.rerolls) }
  } as RunSnapshot;
}
