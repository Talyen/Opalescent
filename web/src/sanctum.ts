// The Sanctum: a weekly rotating fixed-party endgame gauntlet that opens after Act III.
// Players hand-pick their 3-hero squad at full strength to clear 3 handcrafted stages for weekly Opals and Crests.
import { type HeroId, ROSTER } from './content';
import type { CombatEngine } from './engine';
import type { EnemyKey } from './enemies';
import { weekKey } from './goals';
import type { SaveState } from './progression';

export type SanctumRuleId =
  | 'detonate_haste'
  | 'block_counter'
  | 'frayed_surge'
  | 'cc_assist'
  | 'thorns_mend'
  | 'holy_steady';

export type SanctumMedal = 'bronze' | 'silver' | 'gold';

export const SILVER_ROUNDS = 8;
export const GOLD_ROUNDS = 5;
export const MEDAL_CRESTS: Record<SanctumMedal, number> = { bronze: 0, silver: 10, gold: 15 };

export function sanctumMedal(rounds: number): SanctumMedal {
  if (rounds <= GOLD_ROUNDS) return 'gold';
  if (rounds <= SILVER_ROUNDS) return 'silver';
  return 'bronze';
}

export function medalLabel(medal: SanctumMedal): string {
  return medal === 'gold' ? 'Gold' : medal === 'silver' ? 'Silver' : 'Bronze';
}

export interface SanctumStage {
  stage: 1 | 2 | 3;
  name: string;
  ruleId: SanctumRuleId;
  rule: string;
  art: string;
  foes: readonly [EnemyKey, EnemyKey, EnemyKey];
  /** Extra Health added to each enemy. */
  health: number;
  /** First weekly clear reward. */
  opals: number;
  crests: number;
}

export interface SanctumPlan {
  week: string;
  stage: 1 | 2 | 3;
  party: HeroId[];
}

export interface SanctumProgress {
  week: string;
  cleared: number[];
  best: Partial<Record<number, number>>;
  /** Highest round-count medal already paid out this week per stage. */
  medals: Partial<Record<number, SanctumMedal>>;
  party: HeroId[];
  /** Who last won each stage this week. */
  winners: Partial<Record<number, HeroId[]>>;
  /** Stages that have paid for a party new to the week. */
  fresh: number[];
}

export const SANCTUM_ROTATIONS: readonly (readonly [SanctumStage, SanctumStage, SanctumStage])[] = [
  [
    {
      stage: 1, name: 'I: The Ashen Threshold', ruleId: 'detonate_haste',
      rule: 'Detonating a status hastens the caster 1 step',
      art: 'assets/bg/bg_ash_toll.webp', foes: ['coalhorn', 'boar', 'aurochs'], health: 8, opals: 40, crests: 10
    },
    {
      stage: 2, name: 'II: The Silent Vigil', ruleId: 'block_counter',
      rule: 'Absorbing a full hit with Block deals 2 Holy damage back',
      art: 'assets/bg/bg_moonwake_pass.webp', foes: ['duelist', 'champion', 'bowman'], health: 10, opals: 40, crests: 15
    },
    {
      stage: 3, name: 'III: Throne of the Choir', ruleId: 'frayed_surge',
      rule: 'Frayed heroes gain 1 Forge at turn start and charge Ultimates 1 turn faster',
      art: 'assets/bg/bg_hollow_choir.webp', foes: ['bearer', 'seraph', 'fallen'], health: 6, opals: 40, crests: 20
    }
  ],
  [
    {
      stage: 1, name: 'I: The Frozen Hunt', ruleId: 'cc_assist',
      rule: 'Freezing or Stunning an enemy calls a 2 Physical follow-up',
      art: 'assets/bg/bg_drowned_kings.webp', foes: ['wolf', 'hart', 'wolf'], health: 10, opals: 40, crests: 10
    },
    {
      stage: 2, name: 'II: The Watching Wood', ruleId: 'thorns_mend',
      rule: 'When Thorns strike, their bearer restores 1 Health',
      art: 'assets/bg/bg_last_orchard.webp', foes: ['reach', 'witness', 'witch'], health: 8, opals: 40, crests: 15
    },
    {
      stage: 3, name: 'III: Eclipse of the Sun', ruleId: 'holy_steady',
      rule: 'Holy hits restore 1 Sanity to the least steady hero',
      art: 'assets/bg/bg_saffron_downs.webp', foes: ['fallen', 'seraph', 'shade'], health: 6, opals: 40, crests: 20
    }
  ],
  [
    {
      stage: 1, name: 'I: The Briar Court', ruleId: 'thorns_mend',
      rule: 'When Thorns strike, their bearer restores 1 Health',
      art: 'assets/bg/bg_widows_haven.webp', foes: ['adder', 'weaver', 'palace_moth'], health: 9, opals: 40, crests: 10
    },
    {
      stage: 2, name: 'II: The Moonless Gate', ruleId: 'detonate_haste',
      rule: 'Detonating a status hastens the caster 1 step',
      art: 'assets/bg/bg_glass_kilns.webp', foes: ['veil_moth', 'revenant', 'hollow_moon'], health: 9, opals: 40, crests: 15
    },
    {
      stage: 3, name: 'III: The Last Reckoning', ruleId: 'block_counter',
      rule: 'Absorbing a full hit with Block deals 2 Holy damage back',
      art: 'assets/bg/bg_hollow_choir.webp', foes: ['duelist', 'seraph', 'bearer'], health: 6, opals: 40, crests: 20
    }
  ]
];

export const SANCTUM_NAME = 'Weekly Trials';

export const sanctumOpen = (save: SaveState) => save.clearedActs.includes(3);

export function sanctumStages(now = new Date()): readonly [SanctumStage, SanctumStage, SanctumStage] {
  const wk = weekKey(now);
  let hash = 0;
  for (let i = 0; i < wk.length; i++) hash = (hash * 31 + wk.charCodeAt(i)) | 0;
  return SANCTUM_ROTATIONS[Math.abs(hash) % SANCTUM_ROTATIONS.length];
}

export function sanctumProgress(save: SaveState, now = new Date()): SanctumProgress {
  const week = weekKey(now);
  const prev = save.sanctum;
  const party = prev?.party?.length === 3
    ? prev.party.filter((id) => save.ownedHeroes.includes(id))
    : save.ownedHeroes.slice(0, 3);
  const fullParty = [...new Set([...party, ...save.ownedHeroes])].slice(0, 3);
  if (prev && prev.week === week) return { ...prev, medals: { ...(prev.medals ?? {}) }, party: fullParty, winners: { ...(prev.winners ?? {}) }, fresh: [...(prev.fresh ?? [])] };
  return { week, cleared: [], best: {}, medals: {}, party: fullParty, winners: {}, fresh: [] };
}

/** Crests a stage pays once a week when none of the three has won another stage. */
export const FRESH_CRESTS = 10;

/** Heroes in this party who have already won another stage this week. */
export const repeatedHeroes = ({ winners }: SanctumProgress, stage: number, party: readonly HeroId[]): HeroId[] =>
  party.filter((id) => Object.entries(winners).some(([won, heroes]) => Number(won) !== stage && heroes?.includes(id)));

export function readSanctum(raw: unknown): SanctumProgress | null {
  if (!raw || typeof raw !== 'object') return null;
  const { week, cleared, best, medals, party, winners, fresh } = raw as Record<string, unknown>;
  if (typeof week !== 'string' || !Array.isArray(cleared) || !Array.isArray(party)) return null;
  const validParty = ROSTER.filter((h) => party.includes(h)).sort((a, b) => party.indexOf(a) - party.indexOf(b)).slice(0, 3);
  const cleanBest: Partial<Record<number, number>> = {};
  if (best && typeof best === 'object') {
    for (const [k, v] of Object.entries(best as Record<string, unknown>)) {
      if ([1, 2, 3].includes(Number(k)) && typeof v === 'number' && v > 0) cleanBest[Number(k)] = v;
    }
  }
  const cleanMedals: Partial<Record<number, SanctumMedal>> = {};
  if (medals && typeof medals === 'object') {
    for (const [k, v] of Object.entries(medals as Record<string, unknown>)) {
      if ([1, 2, 3].includes(Number(k)) && (v === 'bronze' || v === 'silver' || v === 'gold')) cleanMedals[Number(k)] = v;
    }
  }
  const stages = (list: unknown[]) => list.filter((n): n is number => typeof n === 'number' && [1, 2, 3].includes(n));
  const cleanWinners: Partial<Record<number, HeroId[]>> = {};
  if (winners && typeof winners === 'object') {
    for (const [k, v] of Object.entries(winners as Record<string, unknown>)) {
      if ([1, 2, 3].includes(Number(k)) && Array.isArray(v)) cleanWinners[Number(k)] = ROSTER.filter((h) => v.includes(h));
    }
  }
  return {
    week,
    cleared: stages(cleared),
    best: cleanBest,
    medals: cleanMedals,
    party: validParty,
    winners: cleanWinners,
    fresh: Array.isArray(fresh) ? stages(fresh) : []
  };
}

const MEDAL_RANK: Record<SanctumMedal, number> = { bronze: 1, silver: 2, gold: 3 };

/** Records a Sanctum victory, banking weekly Opals, Crests and any newly earned round-count medal bonus. */
export function bankSanctum(
  save: SaveState,
  engine: CombatEngine,
  now = new Date()
): { stage: SanctumStage; rounds: number; best: number; first: boolean; medal: SanctumMedal; bonusCrests: number; freshCrests: number } | null {
  const plan = engine.sanctum;
  if (!plan || engine.screen !== 'victory') return null;
  const progress = sanctumProgress(save, now);
  const stageDef = sanctumStages(now)[plan.stage - 1];
  const rounds = Math.max(1, engine.roundNumber);
  const first = !progress.cleared.includes(plan.stage);
  const medal = sanctumMedal(rounds);
  const prevMedal = progress.medals[plan.stage];
  let bonusCrests = 0;
  if (!prevMedal || MEDAL_RANK[medal] > MEDAL_RANK[prevMedal]) {
    if (medal === 'gold') {
      bonusCrests = (prevMedal === 'silver' ? MEDAL_CRESTS.gold : MEDAL_CRESTS.silver + MEDAL_CRESTS.gold);
    } else if (medal === 'silver') {
      bonusCrests = MEDAL_CRESTS.silver;
    }
    progress.medals[plan.stage] = medal;
    save.crests += bonusCrests;
  }
  if (first) {
    progress.cleared = [...progress.cleared, plan.stage].sort((a, b) => a - b);
    save.opals += stageDef.opals;
    save.crests += stageDef.crests;
  }
  let freshCrests = 0;
  if (!progress.fresh.includes(plan.stage) && !repeatedHeroes(progress, plan.stage, plan.party).length) {
    freshCrests = FRESH_CRESTS;
    progress.fresh.push(plan.stage);
    save.crests += freshCrests;
  }
  progress.winners[plan.stage] = [...plan.party];
  const prevBest = progress.best[plan.stage];
  const best = prevBest ? Math.min(prevBest, rounds) : rounds;
  progress.best[plan.stage] = best;
  progress.party = [...plan.party];
  save.sanctum = progress;
  return { stage: stageDef, rounds, best, first, medal, bonusCrests, freshCrests };
}
