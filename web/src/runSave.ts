// The saved form of a run in progress. `engine.ts` writes one before each stop and after each choice.
import { type HeroId, ROSTER } from './content';
import type { Combatant, Curio, EventId, RunStats, RunStop, StopKind } from './types';

/** Raise this when a change to the run's state would break older saves. They are then discarded. */
export const RUN_VERSION = 1;

/** The step a resumed run takes first: arrive at a stop, collect a won battle's rewards, or move on. */
export type Resume = 'proceed' | 'won' | { stop: StopKind };

export interface RunSnapshot {
  version: number;
  resume: Resume;
  act: number;
  leaderId: HeroId | null;
  path: RunStop[];
  forksTaken: number;
  visited: EventId[];
  packsMet: string[];
  curios: Curio[];
  heroes: Combatant[];
  stats: RunStats;
  /** Stream positions, so a resumed stop rolls exactly what it would have. */
  rng: number | null;
  packRng: number | null;
}

/** A stored run, or null when it is missing, damaged or from an incompatible version. */
export function readRun(raw: unknown): RunSnapshot | null {
  const run = raw as Partial<RunSnapshot> | null | undefined;
  if (!run || run.version !== RUN_VERSION || !run.resume || !run.stats) return null;
  const lists = [run.path, run.visited, run.curios, run.heroes];
  if (!lists.every(Array.isArray) || ![1, 2, 3].includes(run.act as number)) return null;
  const party = run.heroes as Combatant[];
  if (!party.length || !party.every((h) => (ROSTER as readonly string[]).includes(h?.id) && Array.isArray(h.abilities))) return null;
  // Saves from before the pool was drawn without repeats simply start it full.
  return { ...run, packsMet: Array.isArray(run.packsMet) ? run.packsMet : [] } as RunSnapshot;
}
