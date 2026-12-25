// The Sanctum: a weekly rotating fixed-party endgame gauntlet that opens after Act III.
// Players hand-pick their 3-hero squad at full strength to clear 3 handcrafted stages for weekly Opals and Crests.
import { type HeroId, ROSTER } from './content';
import type { CombatEngine } from './engine';
import type { EnemyKey } from './enemies';
import { weekKey } from './goals';
import type { SaveState } from './progression';

export interface SanctumStage {
  stage: 1 | 2 | 3;
  name: string;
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
  party: HeroId[];
}

const ROTATIONS: readonly (readonly [SanctumStage, SanctumStage, SanctumStage])[] = [
  [
    {
      stage: 1, name: 'I — The Ashen Threshold', rule: 'A test of steel against the Ashwood vanguard',
      art: 'assets/bg/bg_ash_toll.webp', foes: ['coalhorn', 'boar', 'aurochs'], health: 8, opals: 40, crests: 10
    },
    {
      stage: 2, name: 'II — The Silent Vigil', rule: 'The Silent Court’s champion returns with his finest guard',
      art: 'assets/bg/bg_moonwake_pass.webp', foes: ['duelist', 'champion', 'bowman'], health: 10, opals: 40, crests: 15
    },
    {
      stage: 3, name: 'III — Throne of the Choir', rule: 'Face the Weeping Seraph with your chosen company',
      art: 'assets/bg/bg_hollow_choir.webp', foes: ['bearer', 'seraph', 'fallen'], health: 6, opals: 40, crests: 20
    }
  ],
  [
    {
      stage: 1, name: 'I — The Frozen Hunt', rule: 'Winter predators that punish low Health and frayed nerve',
      art: 'assets/bg/bg_drowned_kings.webp', foes: ['wolf', 'hart', 'wolf'], health: 10, opals: 40, crests: 10
    },
    {
      stage: 2, name: 'II — The Watching Wood', rule: 'The Hollow Witness tests every hero’s resolve',
      art: 'assets/bg/bg_last_orchard.webp', foes: ['reach', 'witness', 'witch'], health: 8, opals: 40, crests: 15
    },
    {
      stage: 3, name: 'III — Eclipse of the Sun', rule: 'Two fallen seraphs guard the dead sun’s altar',
      art: 'assets/bg/bg_saffron_downs.webp', foes: ['fallen', 'seraph', 'shade'], health: 6, opals: 40, crests: 20
    }
  ]
];

export const SANCTUM_NAME = 'The Sanctum';

export const sanctumOpen = (save: SaveState) => save.clearedActs.includes(3);

export function sanctumStages(now = new Date()): readonly [SanctumStage, SanctumStage, SanctumStage] {
  const wk = weekKey(now);
  let hash = 0;
  for (let i = 0; i < wk.length; i++) hash = (hash * 31 + wk.charCodeAt(i)) | 0;
  return ROTATIONS[Math.abs(hash) % ROTATIONS.length];
}

export function sanctumProgress(save: SaveState, now = new Date()): SanctumProgress {
  const week = weekKey(now);
  const prev = save.sanctum;
  const party = prev?.party?.length === 3
    ? prev.party.filter((id) => save.ownedHeroes.includes(id))
    : save.ownedHeroes.slice(0, 3);
  const fullParty = [...new Set([...party, ...save.ownedHeroes])].slice(0, 3);
  if (prev && prev.week === week) return { ...prev, party: fullParty };
  return { week, cleared: [], best: {}, party: fullParty };
}

export function readSanctum(raw: unknown): SanctumProgress | null {
  if (!raw || typeof raw !== 'object') return null;
  const { week, cleared, best, party } = raw as Record<string, unknown>;
  if (typeof week !== 'string' || !Array.isArray(cleared) || !Array.isArray(party)) return null;
  const validParty = ROSTER.filter((h) => party.includes(h)).sort((a, b) => party.indexOf(a) - party.indexOf(b)).slice(0, 3);
  const cleanBest: Partial<Record<number, number>> = {};
  if (best && typeof best === 'object') {
    for (const [k, v] of Object.entries(best as Record<string, unknown>)) {
      if ([1, 2, 3].includes(Number(k)) && typeof v === 'number' && v > 0) cleanBest[Number(k)] = v;
    }
  }
  return {
    week,
    cleared: cleared.filter((n): n is number => typeof n === 'number' && [1, 2, 3].includes(n)),
    best: cleanBest,
    party: validParty
  };
}

/** Records a Sanctum victory, banking weekly Opals and Crests on the first clear of each stage. */
export function bankSanctum(
  save: SaveState,
  engine: CombatEngine,
  now = new Date()
): { stage: SanctumStage; rounds: number; best: number; first: boolean } | null {
  const plan = engine.sanctum;
  if (!plan || engine.screen !== 'victory') return null;
  const progress = sanctumProgress(save, now);
  const stageDef = sanctumStages(now)[plan.stage - 1];
  const rounds = Math.max(1, engine.roundNumber);
  const first = !progress.cleared.includes(plan.stage);
  if (first) {
    progress.cleared = [...progress.cleared, plan.stage].sort((a, b) => a - b);
    save.opals += stageDef.opals;
    save.crests += stageDef.crests;
  }
  const prevBest = progress.best[plan.stage];
  const best = prevBest ? Math.min(prevBest, rounds) : rounds;
  progress.best[plan.stage] = best;
  progress.party = [...plan.party];
  save.sanctum = progress;
  return { stage: stageDef, rounds, best, first };
}
