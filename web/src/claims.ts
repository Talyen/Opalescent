// Rewards wait on the Goals page until the player takes them, and nothing earned is ever lost: a daily goal finished
// yesterday can still be claimed today. First Steps leads a new player through each part of the game, and every step
// pays for the next, so the reward itself shows where to go.
import { ACHIEVEMENTS, earnAchievements } from './achievements';
import { DEEPS } from './deeps';
import type { SaveState } from './progression';
import { XP_PER_TOME } from './limits';

export interface Pay { tomes?: number; ingots?: number; crests?: number; opals?: number }

export interface Claim {
  /** What earned it: goal, chest, deep, road, trial, step or feat, then which one. */
  id: string;
  /** The day or week it belongs to, for a reward that comes round again. */
  on?: string;
  pay: Pay;
}

export interface Claims {
  ready: Claim[];
  /** Rewards given only once that have already been claimed. */
  taken: string[];
}

export type StepId = 'battle' | 'level' | 'weapon' | 'summon' | 'charm' | 'form' | 'boss' | 'road';

export const STEPS: readonly { id: StepId; title: string; pay: Pay; met: (save: SaveState) => boolean }[] = [
  { id: 'battle', title: 'Win a battle', pay: { tomes: 5 }, met: (s) => s.runs.some((r) => r.battles > 0) || s.clearedActs.length > 0 },
  { id: 'level', title: 'Raise a hero to Level 2', pay: { ingots: 10 }, met: (s) => Object.values(s.heroLevels).some((level) => level >= 2) },
  { id: 'weapon', title: 'Upgrade a weapon', pay: { opals: 80 }, met: (s) => Object.values(s.weaponTiers).some((tier) => tier >= 1) },
  { id: 'summon', title: 'Summon once', pay: { tomes: 10 }, met: (s) => s.summons.length > 0 },
  { id: 'charm', title: 'Give a hero a charm', pay: { opals: 80 }, met: (s) => Object.keys(s.equippedCharms).length > 0 },
  { id: 'form', title: 'Choose a second form of an ability', pay: { crests: 10 }, met: (s) => Object.values(s.techniques).some((kinds) => kinds.length > 0) },
  { id: 'boss', title: 'Defeat an act boss', pay: { opals: 160 }, met: (s) => s.clearedActs.length > 0 },
  { id: 'road', title: 'Win a Daily Challenge', pay: { opals: 160 }, met: (s) => s.daily.rounds !== null }
];

const FEAT_OPALS = 20;
/** A deeper road is the hardest thing to finish, and pays like any act cleared for the first time. */
const DEEP_OPALS = 40;
const DEEP_FEATS: readonly string[] = ['drowned_kings', 'hollow_choir'];
export const featPay = (id: string): Pay => ({ opals: DEEP_FEATS.includes(id) ? DEEP_OPALS : FEAT_OPALS });

export const emptyClaims = (): Claims => ({ ready: [], taken: [] });

/** Whether a reward given only once has been earned, claimed or not. */
export const reached = (save: SaveState, id: string) => save.claims.taken.includes(id) || save.claims.ready.some((c) => c.id === id);
export const claimed = (save: SaveState, id: string) => save.claims.taken.includes(id);

/** Sets out the reward for every step and achievement newly reached. A step stays reached if it is undone. */
export function syncClaims(save: SaveState) {
  earnAchievements(save);
  const add = (id: string, pay: Pay) => { if (!reached(save, id)) save.claims.ready.push({ id, pay: { ...pay } }); };
  for (const { id, pay, met } of STEPS) if (met(save)) add(`step:${id}`, pay);
  for (const id of save.achievements) add(`feat:${id}`, featPay(id));
}

const ONCE = /^(step|feat):/;

/** Takes the rewards given, or everything waiting. Returns what they came to. */
export function takeClaims(save: SaveState, which: readonly Claim[] = save.claims.ready): Required<Pay> {
  const taking = save.claims.ready.filter((c) => which.includes(c));
  const sum = { tomes: 0, ingots: 0, crests: 0, opals: 0 };
  for (const { id, pay } of taking) {
    sum.tomes += pay.tomes ?? 0;
    sum.ingots += pay.ingots ?? 0;
    sum.crests += pay.crests ?? 0;
    sum.opals += pay.opals ?? 0;
    if (ONCE.test(id)) save.claims.taken.push(id);
  }
  save.claims.ready = save.claims.ready.filter((c) => !taking.includes(c));
  save.tomes += sum.tomes;
  save.ingots += sum.ingots;
  save.crests += sum.crests;
  save.opals += sum.opals;
  // Opals in hand are news again.
  if (sum.opals) save.seen = save.seen.filter((key) => key !== 'summon');
  return sum;
}

const KNOWN = new Set([
  ...['battles', 'boss', 'leaders'].map((id) => `goal:${id}`), ...[1, 2, 3].map((act) => `chest:${act}`), 'road', 'trial',
  ...Object.keys(DEEPS).map((id) => `deep:${id}`),
  ...STEPS.map(({ id }) => `step:${id}`), ...ACHIEVEMENTS.map(({ id }) => `feat:${id}`)
]);

/** Reads stored rewards. A save from before they were claimed was paid for its deeper roads when it cleared them. */
export function readClaims(raw: unknown, deepsCleared: readonly string[]): Claims {
  if (!raw || typeof raw !== 'object') return { ready: [], taken: deepsCleared.map((id) => `feat:${id}`) };
  const { ready, taken } = raw as Record<string, unknown>;
  const whole = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0);
  return {
    ready: (Array.isArray(ready) ? ready : []).filter((c) => c && typeof c === 'object' && KNOWN.has(c.id)).map(({ id, on, pay }): Claim => ({
      id, ...(typeof on === 'string' && { on }), pay: { tomes: whole(pay?.tomes ?? Math.ceil(whole(pay?.xp) / XP_PER_TOME)), ingots: whole(pay?.ingots ?? pay?.materials), crests: whole(pay?.crests ?? pay?.materials), opals: whole(pay?.opals) }
    })),
    taken: (Array.isArray(taken) ? [...new Set(taken)] : []).filter((id): id is string => typeof id === 'string' && KNOWN.has(id))
  };
}
