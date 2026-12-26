// Opals are limited by time, not by runs: act boss chests pay them once a week, and daily and weekly
// goals pay once each. A free player who meets every goal earns about 1,000 a week, 75 pulls in six weeks.
import { type HeroId, ROSTER } from './content';
import { readDeeps } from './deeps';
import type { DeepId } from './types';

/** Opals in each act boss's chest, paid once a week. */
export const CHEST_OPALS = [40, 80, 160] as const;
/** Tomes, Ingots and Crests in the same chest, the same of each. A deeper road's boss has a second one. */
export const CHEST_ITEMS = [10, 20, 30] as const;
/** Tomes, Ingots and Crests every beaten act boss leaves, however often it falls. They are carried until the run ends, and a defeat drops half. */
export const SPOIL_ITEMS = [4, 8, 12] as const;
/** Opals for an act's first clear ever. */
export const FIRST_CLEAR_OPALS = 40;

export type GoalId = 'battles' | 'boss' | 'leaders';

interface GoalDef {
  id: GoalId;
  title: string;
  period: 'daily' | 'weekly';
  opals: number;
  target: number;
  progress: (record: GoalRecord) => number;
}

/** What the player has done today and this week. Counts restart when the local date or its week changes. */
export interface GoalRecord {
  day: string;
  /** The Monday that began the week. */
  week: string;
  battles: number;
  bosses: number;
  /** Leaders who have defeated an act boss this week. */
  leaders: HeroId[];
  /** Acts whose chest has been opened this week. */
  chests: number[];
  /** Deeper roads whose chest has been opened this week. */
  deeps: DeepId[];
}

export const GOALS: readonly GoalDef[] = [
  { id: 'battles', title: 'Win 1 battle', period: 'daily', opals: 40, target: 1, progress: (r) => r.battles },
  { id: 'boss', title: 'Defeat 3 act bosses', period: 'weekly', opals: 280, target: 3, progress: (r) => r.bosses },
  { id: 'leaders', title: 'Defeat an act boss with 3 different leaders', period: 'weekly', opals: 160, target: 3, progress: (r) => r.leaders.length }
];

export const dateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The Monday that began a date's week. */
export function weekKey(d: Date) {
  // Calendar arithmetic, so a clock change never moves the week.
  return dateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));
}

export const emptyGoals = (): GoalRecord => ({ day: '', week: '', battles: 0, bosses: 0, leaders: [], chests: [], deeps: [] });

/** The record as it stands now, with a finished day or week cleared. */
export function currentGoals(record: GoalRecord, now: Date): GoalRecord {
  const day = dateKey(now);
  const week = weekKey(now);
  return {
    day, week,
    battles: record.day === day ? record.battles : 0,
    bosses: record.week === week ? record.bosses : 0,
    leaders: record.week === week ? [...record.leaders] : [],
    chests: record.week === week ? [...record.chests] : [],
    deeps: record.week === week ? [...record.deeps] : []
  };
}

/** Time until the daily or weekly goals start over, in the largest unit that still says something. */
export function resetsIn(period: 'daily' | 'weekly', now: Date): string {
  const days = period === 'daily' ? 1 : 7 - ((now.getDay() + 6) % 7);
  const minutes = Math.max(1, Math.ceil((new Date(now.getFullYear(), now.getMonth(), now.getDate() + days).getTime() - now.getTime()) / 60_000));
  const [n, unit] = minutes >= 48 * 60 ? [Math.floor(minutes / 1440), 'day'] : minutes >= 60 ? [Math.floor(minutes / 60), 'hour'] : [minutes, 'minute'];
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

export interface GoalProgress {
  id: GoalId;
  title: string;
  period: 'daily' | 'weekly';
  opals: number;
  progress: number;
  target: number;
}

export function goalProgress(record: GoalRecord, now: Date): GoalProgress[] {
  const current = currentGoals(record, now);
  return GOALS.map(({ id, title, period, opals, target, progress }) => (
    { id, title, period, opals, target, progress: Math.min(target, progress(current)) }
  ));
}

/** Adds a finished run. Returns the new record, the Opals it earned, the goals it completed and the chests it opened. */
export function recordRun(
  record: GoalRecord,
  run: { battlesWon: number; bossesDefeated: readonly number[]; leader: HeroId | null; /** Acts whose weekly chest it can open. */ chests?: readonly number[]; deeps?: readonly DeepId[] },
  now: Date
): { record: GoalRecord; opals: number; completed: { id: GoalId; period: 'daily' | 'weekly'; opals: number }[]; chests: number[]; deeps: DeepId[] } {
  const next = currentGoals(record, now);
  const before = GOALS.map((g) => g.progress(next) >= g.target);
  let opals = 0;
  const chests: number[] = [];
  next.battles += run.battlesWon;
  next.bosses += run.bossesDefeated.length;
  if (run.leader && run.bossesDefeated.length && !next.leaders.includes(run.leader)) next.leaders.push(run.leader);
  for (const act of run.chests ?? run.bossesDefeated) {
    if (next.chests.includes(act)) continue;
    next.chests.push(act);
    chests.push(act);
    opals += CHEST_OPALS[act - 1] ?? 0;
  }
  const deeps = (run.deeps ?? []).filter((id) => !next.deeps.includes(id));
  next.deeps.push(...deeps);
  const completed = GOALS.filter((g, i) => !before[i] && g.progress(next) >= g.target);
  for (const g of completed) opals += g.opals;
  return { record: next, opals, completed: completed.map(({ id, period, opals: pays }) => ({ id, period, opals: pays })), chests, deeps };
}

const count = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? [...new Set(value)] : []);

/** Reads a stored record, dropping anything unusable. */
export function readGoals(raw: unknown): GoalRecord {
  if (!raw || typeof raw !== 'object') return emptyGoals();
  const r = raw as Record<string, unknown>;
  return {
    day: typeof r.day === 'string' ? r.day : '',
    week: typeof r.week === 'string' ? r.week : '',
    battles: count(r.battles),
    bosses: count(r.bosses),
    leaders: list(r.leaders).filter((id): id is HeroId => (ROSTER as readonly unknown[]).includes(id)),
    chests: list(r.chests).filter((act): act is number => act === 1 || act === 2 || act === 3),
    deeps: readDeeps(r.deeps)
  };
}
