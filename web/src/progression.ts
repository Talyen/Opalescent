// Persistent between-run progression: hero levels, signature weapons, shared charms,
// boss chests and the standard banner. Keeps combat numbers flat and small.
import { MAX_HERO_LEVEL, MAX_WEAPON_TIER } from './limits';
import { earnAchievements, readAchievements } from './achievements';
import { type LessonId, readLessons } from './lessons';
import { emptyJournal, type Journal, readJournal } from './discoveries';
import { type HeroId, ROSTER, STARTER_ROSTER } from './content';
import { emptyGoals, FIRST_CLEAR_OPALS, type GoalId, type GoalRecord, readGoals, recordRun } from './goals';
import type { CombatEngine } from './engine';
import { type RunSnapshot, readRun } from './runSave';
import { playedMinutes } from './runReport';
import { isCurio } from './rewards';
import { QA } from './qa/mode';
import type { Rng } from './rng';
import type { BattleStartBonus, Combatant } from './types';

export const SAVE_KEY = QA ? 'opalescent_qa_save_v1' : 'opalescent_save_v1';
export { MAX_HERO_LEVEL, MAX_WEAPON_TIER };
export const MAX_HERO_RANK = 5;
export const PULL_COST = 80;
export const PITY_LIMIT = 50;
export const SOFT_PITY_START = 35;
/** Summons kept in the history. */
export const SUMMON_HISTORY = 200;
export const LIMITED_FEATURED_HERO: HeroId = 'hero_ondine';

export interface HeroMilestone {
  gate: 'Lv 3' | 'Lv 5' | 'Rank 2';
  name: string;
  detail: string;
  apply: (hero: Combatant) => void;
}

export const HERO_MILESTONES: Record<HeroId, readonly HeroMilestone[]> = {
  hero_duelist: [
    {
      gate: 'Lv 3',
      name: 'Guarded Lunge',
      detail: 'Lunge also grants 1 Block',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'duelist_basic');
        if (!a) return;
        a.effects = [...a.effects, { type: 'shield', amount: 1, target: 'self' }];
        a.description = 'Deal 2 Physical damage\nGain 1 Block';
      }
    },
    {
      gate: 'Lv 5',
      name: 'Keen Riposte',
      detail: 'Riposte also grants 1 Forge',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'duelist_skill');
        if (!a) return;
        a.effects = [...a.effects, { type: 'forge', amount: 1, target: 'self' }];
        a.description = 'Gain 2 Block and 1 Forge\nParry the next attack and counter with Bleed\nFrayed: Restore 1 Sanity on parry';
      }
    },
    {
      gate: 'Rank 2',
      name: 'Executioner’s Edge',
      detail: 'Sever deals 3 Bleed damage',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'duelist_ult');
        if (!a) return;
        a.effects = a.effects.map((e) => (e.type === 'damage' ? { ...e, amount: e.amount + 1 } : e));
        a.description = 'Deal 3 Bleed damage to all enemies\nTrigger all enemy Bleed at once';
      }
    }
  ],
  hero_crimson: [
    {
      gate: 'Lv 3',
      name: 'Crimson Draught',
      detail: 'Siphon also restores 1 Sanity',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'crimson_basic');
        if (!a) return;
        a.effects = [...a.effects, { type: 'sanity', amount: 1, target: 'self' }];
        a.description = 'Deal 3 Physical damage\nLeech\nRestore 1 Sanity';
      }
    },
    {
      gate: 'Lv 5',
      name: 'Lesser Tithe',
      detail: 'Tithe costs 1 Health instead of 2',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'crimson_skill');
        if (!a) return;
        a.effects = a.effects.map((e) => (e.type === 'hpCost' ? { ...e, amount: 1 } : e));
        a.description = 'Pay 1 Health\nDeal 2 Bleed damage to all enemies\nFrayed: Deal 1 more damage';
      }
    },
    {
      gate: 'Rank 2',
      name: 'Red Chalice',
      detail: 'Communion restores 1 Sanity to every hero',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'crimson_ult');
        if (!a) return;
        a.effects = [...a.effects, { type: 'sanity', amount: 1, target: 'side' }];
        a.description = 'Deal 3 Bleed damage to all enemies\nEvery hero Leeches and restores 1 Sanity';
      }
    }
  ],
  hero_bodyguard: [
    {
      gate: 'Lv 3',
      name: 'Iron Stance',
      detail: 'Rebuke also grants 1 Block',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'bodyguard_basic');
        if (!a) return;
        a.effects = [...a.effects, { type: 'shield', amount: 1, target: 'self' }];
        a.description = 'Deal 3 Stun damage\nGain 1 Armor and 1 Block';
      }
    },
    {
      gate: 'Lv 5',
      name: 'Unbroken Ward',
      detail: 'Interpose grants 4 Block',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'bodyguard_skill');
        if (!a) return;
        a.effects = a.effects.map((e) => (e.type === 'shield' ? { ...e, amount: 4 } : e));
        a.description = 'A hero gains 4 Block and restores 1 Sanity, or 2 if Frayed\nGain 2 Thorns';
      }
    },
    {
      gate: 'Rank 2',
      name: 'Wall of Blades',
      detail: 'Aegis grants 1 Forge to every hero',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'bodyguard_ult');
        if (!a) return;
        a.effects = [...a.effects, { type: 'forge', amount: 1, target: 'targets' }];
        a.description = 'Every hero gains 2 Armor, 1 Forge and 1 Sanity';
      }
    }
  ],
  hero_flora: [
    {
      gate: 'Lv 3',
      name: 'Warm Tallow',
      detail: 'Tallow also restores 1 Sanity',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'flora_basic');
        if (!a) return;
        a.effects = [...a.effects, { type: 'sanity', amount: 1, target: 'self' }];
        a.description = 'Deal 2 Burn damage\nRestore 1 Sanity';
      }
    },
    {
      gate: 'Lv 5',
      name: 'Bright Vigil',
      detail: 'Kindle restores 2 Health to every hero',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'flora_skill');
        if (!a) return;
        a.effects = a.effects.map((e) => (e.type === 'heal' ? { ...e, target: 'targets' } : e));
        a.description = 'Every hero restores 2 Health\nEvery hero restores 1 Sanity, or 2 if Frayed';
      }
    },
    {
      gate: 'Rank 2',
      name: 'Last Ember',
      detail: 'Pyre also restores 1 Sanity to every hero',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'flora_ult');
        if (!a) return;
        a.effects = [...a.effects, { type: 'sanity', amount: 1, target: 'side' }];
        a.description = 'Deal 2 Burn damage to all enemies\nTrigger all enemy Burn at once\nEvery hero restores 1 Sanity';
      }
    }
  ],
  hero_melanthe: [
    {
      gate: 'Lv 3',
      name: 'Rime Shell',
      detail: 'Hoarfrost also grants 1 Block',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'melanthe_basic');
        if (!a) return;
        a.effects = [...a.effects, { type: 'shield', amount: 1, target: 'self' }];
        a.description = 'Deal 2 Freeze damage\nGain 1 Block';
      }
    },
    {
      gate: 'Lv 5',
      name: 'Deep Frost',
      detail: 'Stillness also grants 1 Armor',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'melanthe_skill');
        if (!a) return;
        a.effects = [...a.effects, { type: 'armor', amount: 1, target: 'self' }];
        a.description = 'Deal 2 Freeze damage to all enemies\nGain 2 Block and 1 Armor';
      }
    },
    {
      gate: 'Rank 2',
      name: 'Quiet Snowfall',
      detail: 'Winterfall restores 1 Sanity to every hero',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'melanthe_ult');
        if (!a) return;
        a.effects = [...a.effects, { type: 'sanity', amount: 1, target: 'side' }];
        a.description = 'Deal 3 Freeze damage to all enemies\nEvery hero gains 2 Block and 1 Sanity';
      }
    }
  ],
  hero_ysabel: [
    {
      gate: 'Lv 3',
      name: 'Thorn Prick',
      detail: 'Nightshade also grants 1 Thorns',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'ysabel_basic');
        if (!a) return;
        a.effects = [...a.effects, { type: 'thorns', amount: 1, target: 'self' }];
        a.description = 'Deal 2 Poison damage\nGain 1 Thorns';
      }
    },
    {
      gate: 'Lv 5',
      name: 'Briar Mantle',
      detail: 'Bramble also grants 1 Block to every hero',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'ysabel_skill');
        if (!a) return;
        a.effects = [...a.effects, { type: 'shield', amount: 1, target: 'side' }];
        a.description = 'Deal 1 Poison damage to all enemies\nEvery hero gains 1 Thorns and 1 Block';
      }
    },
    {
      gate: 'Rank 2',
      name: 'Bitter Bloom',
      detail: 'Blight also grants 1 Thorns to every hero',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'ysabel_ult');
        if (!a) return;
        a.effects = [...a.effects, { type: 'thorns', amount: 1, target: 'side' }];
        a.description = 'Deal 2 Poison damage to all enemies\nTrigger all enemy Poison at once\nEvery hero gains 1 Thorns';
      }
    }
  ],
  hero_sevra: [
    {
      gate: 'Lv 3',
      name: 'Braced Stance',
      detail: 'Pommel also grants 1 Block',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'sevra_basic');
        if (!a) return;
        a.effects = [...a.effects, { type: 'shield', amount: 1, target: 'self' }];
        a.description = 'Deal 2 Stun damage\nGain 1 Forge and 1 Block';
      }
    },
    {
      gate: 'Lv 5',
      name: 'Iron Banner',
      detail: 'Rally restores 1 Sanity to every hero',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'sevra_skill');
        if (!a) return;
        a.effects = a.effects.map((e) => e.type === 'sanity' ? { ...e, frayedOnly: false } : e);
        a.description = 'Every hero gains 1 Forge, 2 Block and 1 Sanity';
      }
    },
    {
      gate: 'Rank 2',
      name: 'Commander’s Seal',
      detail: 'Verdict grants 1 Forge to every hero',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'sevra_ult');
        if (!a) return;
        a.effects = [...a.effects, { type: 'forge', amount: 1, target: 'side' }];
        a.description = 'Deal 3 Stun damage to all enemies\nGain 2 Armor\nEvery hero gains 1 Forge';
      }
    }
  ],
  hero_ondine: [
    {
      gate: 'Lv 3',
      name: 'Moonlit Guard',
      detail: 'Crescent also grants 1 Block',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'ondine_basic');
        if (!a) return;
        a.effects = [...a.effects, { type: 'shield', amount: 1, target: 'self' }];
        a.description = 'Deal 3 Holy damage\nRestore 1 Sanity and gain 1 Block';
      }
    },
    {
      gate: 'Lv 5',
      name: 'Full Tide',
      detail: 'Waxing also restores 1 Sanity',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'ondine_skill');
        if (!a) return;
        a.effects = [...a.effects, { type: 'sanity', amount: 1, target: 'targets' }];
        a.description = 'A hero restores 3 Health and 1 Sanity\nThey also gain 2 Block';
      }
    },
    {
      gate: 'Rank 2',
      name: 'New Moon',
      detail: 'Eclipse also restores 1 Sanity to every hero',
      apply: (hero) => {
        const a = hero.abilities.find((x) => x.id === 'ondine_ult');
        if (!a) return;
        a.effects = [...a.effects, { type: 'sanity', amount: 1, target: 'side' }];
        a.description = 'Deal 3 Holy damage to all enemies\nEvery hero restores 2 Health and 1 Sanity';
      }
    }
  ]
};

/** What each level and rank gives, in order. Every step gives something, so no copy or level is wasted. */
export interface Growth {
  at: number;
  name?: string;
  detail: string;
}

export function levelGrowth(id: HeroId): Growth[] {
  const kit = (gate: HeroMilestone['gate']) => HERO_MILESTONES[id].find((m) => m.gate === gate)!;
  const [basic, skill] = [kit('Lv 3'), kit('Lv 5')];
  return [
    { at: 2, detail: 'Health +1' },
    { at: 3, name: basic.name, detail: basic.detail },
    { at: 4, detail: 'Health +1' },
    { at: 5, name: skill.name, detail: skill.detail }
  ];
}

export function rankGrowth(id: HeroId): Growth[] {
  const kit = HERO_MILESTONES[id].find((m) => m.gate === 'Rank 2')!;
  return [
    { at: 2, name: kit.name, detail: kit.detail },
    { at: 3, detail: 'Health +1' },
    { at: 4, detail: 'Battle Start: Gain 1 Block' },
    { at: 5, detail: 'Ultimate starts 1 turn closer to ready' }
  ];
}

type WeaponStep = readonly [detail: string, bonus: Partial<BattleStartBonus>];
const BLOCK: WeaponStep = ['Gain 1 Block', { block: 1 }];
const ARMOR: WeaponStep = ['Gain 1 Armor', { armor: 1 }];
const FORGE: WeaponStep = ['Gain 1 Forge', { forge: 1 }];

/** What each signature weapon adds at Battle Start on tiers 2 and 3. Each answers to what the weapon is. */
const WEAPON_STEPS: Record<HeroId, readonly [WeaponStep, WeaponStep]> = {
  hero_duelist: [BLOCK, FORGE],
  hero_crimson: [['Restore 1 Health', { heal: 1 }], ['Restore 1 more Health', { heal: 1 }]],
  hero_bodyguard: [BLOCK, ARMOR],
  hero_flora: [['Restore 1 Sanity', { sanity: 1 }], ['Other heroes restore 1 Sanity', { othersSanity: 1 }]],
  hero_melanthe: [BLOCK, ARMOR],
  hero_ysabel: [['Gain 1 Thorns', { thorns: 1 }], ['Gain 1 more Thorns', { thorns: 1 }]],
  hero_sevra: [ARMOR, FORGE],
  hero_ondine: [['Restore 1 Sanity', { sanity: 1 }], ['Restore 1 Health', { heal: 1 }]]
};

export const weaponGrowth = (id: HeroId): Growth[] => [
  { at: 1, detail: 'Health +1' },
  ...WEAPON_STEPS[id].map(([detail], i) => ({ at: i + 2, detail: `Battle Start: ${detail}` }))
];

export type CharmId = 'iron_talisman' | 'glass_bead' | 'whet_pin' | 'briar_ring' | 'silver_locket';

export interface CharmDef {
  id: CharmId;
  name: string;
  detail: string;
  block?: number;
  armor?: number;
  forge?: number;
  thorns?: number;
  sanity?: number;
}

export const CHARMS: readonly CharmDef[] = [
  { id: 'glass_bead', name: 'Warding Bead', detail: 'Battle Start: Gain 2 Block', block: 2 },
  { id: 'iron_talisman', name: 'Iron Talisman', detail: 'Battle Start: Gain 1 Armor', armor: 1 },
  { id: 'whet_pin', name: 'Whet Pin', detail: 'Battle Start: Gain 1 Forge', forge: 1 },
  { id: 'briar_ring', name: 'Briar Ring', detail: 'Battle Start: Gain 2 Thorns', thorns: 2 },
  { id: 'silver_locket', name: 'Silver Locket', detail: 'Battle Start: Restore 1 Sanity', sanity: 1 }
];

export const charmById = (id: CharmId) => CHARMS.find((c) => c.id === id);

export const SIGNATURE_WEAPONS: Record<HeroId, string> = {
  hero_duelist: 'Gilded Estoc',
  hero_crimson: 'Sanguine Chalice',
  hero_bodyguard: 'Vigil Greatblade',
  hero_flora: 'The Wake Candelabrum',
  hero_melanthe: 'Winter Blossom',
  hero_ysabel: 'Widow’s Posy',
  hero_sevra: 'Iron Broadsword',
  hero_ondine: 'Low Moon Scythe'
};

export const LEVEL_COSTS = [0, 40, 80, 140, 220] as const; // index = current level (1..4)
export const WEAPON_COSTS = [2, 4, 6] as const; // index = current tier (0..2)

export interface SaveState {
  xp: number;
  materials: number;
  opals: number;
  ownedHeroes: HeroId[];
  heroLevels: Partial<Record<HeroId, number>>;
  weaponTiers: Partial<Record<HeroId, number>>;
  heroRanks: Partial<Record<HeroId, number>>;
  ownedCharms: CharmId[];
  equippedCharms: Partial<Record<HeroId, CharmId>>;
  pity: number;
  limitedPity: number;
  limitedGuaranteed: boolean;
  clearedActs: number[];
  runsCompleted: number;
  goals: GoalRecord;
  /** The run in progress, if any. */
  run: RunSnapshot | null;
  journal: Journal;
  /** First-run lessons already shown. */
  lessons: LessonId[];
  /** The latest summons, newest first. */
  summons: SummonRecord[];
  /** A written account of the last finished run. */
  lastReport: string;
  /** Finished runs, newest first. */
  runs: RunRecord[];
  /** Ids of achievements earned. */
  achievements: string[];
}

export interface RunRecord {
  at: number;
  outcome: 'victory' | 'defeat' | 'retreat';
  act: number;
  /** The leader comes first. */
  party: HeroId[];
  curios: string[];
  battles: number;
  minutes: number;
}

/** How many finished runs the history keeps. */
export const RUN_HISTORY = 50;

export type BannerKind = 'standard' | 'limited';

export interface SummonRecord {
  at: number;
  banner: BannerKind;
  heroId?: HeroId;
  duplicate?: boolean;
  materials: number;
}

export interface PullResult {
  banner: 'standard' | 'limited';
  heroId?: HeroId;
  featured?: boolean;
  duplicate: boolean;
  materials: number;
  pity: number;
}

export interface RunSpoilsSummary {
  outcome: 'victory' | 'defeat' | 'retreat';
  xp: number;
  materials: number;
  opals: number;
  chests: number[];
  goals: GoalId[];
  charmFound?: CharmId;
  achievements: string[];
}

export function defaultSave(): SaveState {
  return {
    xp: 40,
    materials: 2,
    opals: 160,
    ownedHeroes: [...STARTER_ROSTER],
    heroLevels: {},
    weaponTiers: {},
    heroRanks: {},
    ownedCharms: ['glass_bead'],
    equippedCharms: {},
    pity: 0,
    limitedPity: 0,
    limitedGuaranteed: false,
    clearedActs: [],
    journal: emptyJournal(),
    lessons: [],
    summons: [],
    lastReport: '',
    runs: [],
    achievements: [],
    run: null,
    goals: emptyGoals(),
    runsCompleted: 0
  };
}

const isHero = (id: unknown): id is HeroId => (ROSTER as readonly unknown[]).includes(id);
const amount = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : fallback;

/** Whole numbers per hero, kept within the game's limits. */
function readSteps(raw: unknown, min: number, max: number): Partial<Record<HeroId, number>> {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw).filter(([id, step]) => isHero(id) && Number.isInteger(step))
    .map(([id, step]) => [id, Math.min(max, Math.max(min, step as number))]));
}

function readSummons(raw: unknown): SummonRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((r) => r && typeof r === 'object' && Number.isFinite(r.at) && (r.banner === 'standard' || r.banner === 'limited') &&
    (r.heroId === undefined || isHero(r.heroId)))
    .map((r) => ({ at: r.at, banner: r.banner, heroId: r.heroId, duplicate: r.duplicate === true, materials: amount(r.materials, 0) }))
    .slice(0, SUMMON_HISTORY);
}

function readRuns(raw: unknown): RunRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((r) => r && typeof r === 'object' && Number.isFinite(r.at) && ['victory', 'defeat', 'retreat'].includes(r.outcome) &&
    [1, 2, 3].includes(r.act) && Array.isArray(r.party) && r.party.length > 0 && r.party.every(isHero))
    .map((r) => ({
      at: r.at, outcome: r.outcome, act: r.act, party: r.party, battles: amount(r.battles, 0), minutes: amount(r.minutes, 0),
      curios: Array.isArray(r.curios) ? r.curios.filter((id: unknown) => typeof id === 'string' && isCurio(id)) : []
    }))
    .slice(0, RUN_HISTORY);
}

/** Fills in and checks stored progress, whatever version or file it came from. */
function restoreSave(parsed: Partial<SaveState>): SaveState {
  const base = defaultSave();
  const owned = Array.isArray(parsed.ownedHeroes) ? parsed.ownedHeroes.filter(isHero) : base.ownedHeroes;
  const isCharm = (id: unknown): id is CharmId => CHARMS.some((c) => c.id === id);
  const ownedCharms = Array.isArray(parsed.ownedCharms) ? [...new Set(parsed.ownedCharms.filter(isCharm))] : base.ownedCharms;
  return {
    xp: amount(parsed.xp, base.xp),
    materials: amount(parsed.materials, base.materials),
    opals: amount(parsed.opals, base.opals),
    heroLevels: readSteps(parsed.heroLevels, 1, MAX_HERO_LEVEL),
    weaponTiers: readSteps(parsed.weaponTiers, 0, MAX_WEAPON_TIER),
    heroRanks: readSteps(parsed.heroRanks, 1, MAX_HERO_RANK),
    equippedCharms: Object.fromEntries(Object.entries(parsed.equippedCharms ?? {}).filter(([id, charm]) => isHero(id) && ownedCharms.includes(charm))),
    pity: Math.min(PITY_LIMIT - 1, amount(parsed.pity, 0)),
    limitedPity: Math.min(PITY_LIMIT - 1, amount(parsed.limitedPity, 0)),
    limitedGuaranteed: parsed.limitedGuaranteed === true,
    runsCompleted: amount(parsed.runsCompleted, 0),
    summons: readSummons(parsed.summons),
    lastReport: typeof parsed.lastReport === 'string' ? parsed.lastReport : '',
    runs: readRuns(parsed.runs),
    achievements: readAchievements(parsed.achievements),
    journal: readJournal(parsed.journal),
    lessons: readLessons(parsed.lessons, Object.keys(parsed.journal?.encounters ?? {}).length > 0 || !!parsed.runsCompleted),
    run: readRun(parsed.run),
    goals: readGoals(parsed.goals),
    ownedHeroes: owned.length >= 3 ? [...new Set(owned)] : base.ownedHeroes,
    ownedCharms,
    clearedActs: Array.isArray(parsed.clearedActs) ? [...new Set(parsed.clearedActs)].filter((act) => [1, 2, 3].includes(act)) : []
  };
}

export function loadSave(storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): SaveState {
  try {
    const raw = storage?.getItem(SAVE_KEY);
    return raw ? restoreSave(JSON.parse(raw) as Partial<SaveState>) : defaultSave();
  } catch {
    return defaultSave();
  }
}

/** Once progress has been replaced, the page is about to reload. Nothing old may be written over it. */
let replaced = false;

export function persistSave(save: SaveState, storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage || replaced) return;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

/** Stores imported or fresh progress in place of the current one. False if the browser refuses. */
export function replaceSave(next: SaveState): boolean {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(next));
    replaced = true;
    return true;
  } catch {
    return false;
  }
}

/** The contents of an exported file. */
export const encodeSave = (save: SaveState) => JSON.stringify({ game: 'opalescent', save });

/** Reads an exported file, or null if it is not one. */
export function readSave(text: string): SaveState | null {
  try {
    const file = JSON.parse(text) as { game?: unknown; save?: Partial<SaveState> } | null;
    if (file?.game !== 'opalescent' || !file.save || typeof file.save !== 'object' || !Array.isArray(file.save.ownedHeroes)) return null;
    return restoreSave(file.save);
  } catch {
    return null;
  }
}

export const heroLevel = (save: SaveState, id: HeroId) => save.heroLevels[id] ?? 1;
export const weaponTier = (save: SaveState, id: HeroId) => save.weaponTiers[id] ?? 0;
export const heroRank = (save: SaveState, id: HeroId) => save.heroRanks[id] ?? 1;

export function levelUpHero(save: SaveState, id: HeroId): boolean {
  const lv = heroLevel(save, id);
  if (lv >= MAX_HERO_LEVEL || !save.ownedHeroes.includes(id)) return false;
  const cost = LEVEL_COSTS[lv];
  if (save.xp < cost) return false;
  save.xp -= cost;
  save.heroLevels[id] = lv + 1;
  return true;
}

export const canLevel = (save: SaveState, id: HeroId) =>
  save.ownedHeroes.includes(id) && heroLevel(save, id) < MAX_HERO_LEVEL && save.xp >= LEVEL_COSTS[heroLevel(save, id)];
export const canUpgradeWeapon = (save: SaveState, id: HeroId) =>
  save.ownedHeroes.includes(id) && weaponTier(save, id) < MAX_WEAPON_TIER && save.materials >= WEAPON_COSTS[weaponTier(save, id)];

export function upgradeWeapon(save: SaveState, id: HeroId): boolean {
  const tier = weaponTier(save, id);
  if (tier >= MAX_WEAPON_TIER || !save.ownedHeroes.includes(id)) return false;
  const cost = WEAPON_COSTS[tier];
  if (save.materials < cost) return false;
  save.materials -= cost;
  save.weaponTiers[id] = tier + 1;
  return true;
}

export function equipCharm(save: SaveState, id: HeroId, charm: CharmId | null): boolean {
  if (!save.ownedHeroes.includes(id)) return false;
  if (charm === null) {
    delete save.equippedCharms[id];
    return true;
  }
  if (!save.ownedCharms.includes(charm)) return false;
  // A charm sits on one hero at a time.
  for (const h of Object.keys(save.equippedCharms) as HeroId[]) {
    if (save.equippedCharms[h] === charm) delete save.equippedCharms[h];
  }
  save.equippedCharms[id] = charm;
  return true;
}

/** Flat permanent bonuses applied when a hero enters a run. */
export function heroBonuses(save: SaveState, id: HeroId) {
  const lv = heroLevel(save, id);
  const w = weaponTier(save, id);
  const rank = heroRank(save, id);
  const charmId = save.equippedCharms[id];
  const charm = charmId ? charmById(charmId) : undefined;
  const steps = WEAPON_STEPS[id].slice(0, Math.max(0, w - 1));
  const weapon = (key: keyof BattleStartBonus) => steps.reduce((sum, [, bonus]) => sum + (bonus[key] ?? 0), 0);
  return {
    maxHP: (lv >= 2 ? 1 : 0) + (lv >= 4 ? 1 : 0) + (w >= 1 ? 1 : 0) + (rank >= 3 ? 1 : 0),
    block: weapon('block') + (rank >= 4 ? 1 : 0) + (charm?.block ?? 0),
    armor: weapon('armor') + (charm?.armor ?? 0),
    forge: weapon('forge') + (charm?.forge ?? 0),
    thorns: weapon('thorns') + (charm?.thorns ?? 0),
    heal: weapon('heal'),
    sanity: weapon('sanity') + (charm?.sanity ?? 0),
    othersSanity: weapon('othersSanity')
  };
}

export function milestoneUnlocked(save: SaveState, id: HeroId, gate: HeroMilestone['gate']): boolean {
  if (!save.ownedHeroes.includes(id)) return false;
  if (gate === 'Lv 3') return heroLevel(save, id) >= 3;
  if (gate === 'Lv 5') return heroLevel(save, id) >= 5;
  return heroRank(save, id) >= 2;
}

export function applyHeroProgression(save: SaveState, hero: Combatant) {
  const id = hero.id as HeroId;
  if (!save.ownedHeroes.includes(id)) return;
  const { maxHP, ...battleStart } = heroBonuses(save, id);
  hero.maxHP += maxHP;
  hero.currentHP += maxHP;
  hero.battleStartBonus = battleStart;
  for (const m of HERO_MILESTONES[id] ?? []) {
    if (milestoneUnlocked(save, id, m.gate)) m.apply(hero);
  }
  const ult = hero.abilities.find((a) => a.kind === 'ultimate');
  if (ult && heroRank(save, id) >= 5) ult.initialCooldown = Math.max(1, (ult.initialCooldown ?? 2) - 1);
}

/** Pull chance on the Standard Banner: 2% base, rising sharply from pull 35, guaranteed at 50. */
export function pullChance(pity: number): number {
  const next = pity + 1;
  if (next >= PITY_LIMIT) return 1;
  if (next < SOFT_PITY_START) return 0.02;
  return Math.min(1, 0.02 + (next - SOFT_PITY_START + 1) * 0.065);
}

export function grantPulledHero(
  save: SaveState,
  banner: 'standard' | 'limited',
  heroId: HeroId,
  featured?: boolean
): PullResult {
  const duplicate = save.ownedHeroes.includes(heroId);
  if (duplicate) {
    save.heroRanks[heroId] = Math.min(MAX_HERO_RANK, heroRank(save, heroId) + 1);
    save.materials += 4;
    return { banner, heroId, featured, duplicate: true, materials: 4, pity: 0 };
  }
  save.ownedHeroes = ROSTER.filter((id) => save.ownedHeroes.includes(id) || id === heroId);
  save.heroRanks[heroId] = 1;
  return { banner, heroId, featured, duplicate: false, materials: 0, pity: 0 };
}

export function pullStandardBanner(save: SaveState, rng: Rng = Math.random): PullResult | null {
  if (save.opals < PULL_COST) return null;
  save.opals -= PULL_COST;
  const hit = rng() < pullChance(save.pity);
  if (!hit) {
    save.pity += 1;
    save.materials += 3;
    return { banner: 'standard', duplicate: false, materials: 3, pity: save.pity };
  }
  save.pity = 0;
  // Favor unowned heroes first so early pulls expand the roster cleanly.
  const unowned = ROSTER.filter((id) => !save.ownedHeroes.includes(id));
  const pool = unowned.length > 0 ? unowned : [...ROSTER];
  const heroId = pool[Math.floor(rng() * pool.length)];
  return grantPulledHero(save, 'standard', heroId);
}

/** Limited Banner: 50/50 for the featured hero, guaranteed on the next hero after a loss. */
export function pullLimitedBanner(
  save: SaveState,
  rng: Rng = Math.random,
  featuredHero: HeroId = LIMITED_FEATURED_HERO
): PullResult | null {
  if (save.opals < PULL_COST) return null;
  save.opals -= PULL_COST;
  const hit = rng() < pullChance(save.limitedPity);
  if (!hit) {
    save.limitedPity += 1;
    save.materials += 3;
    return { banner: 'limited', duplicate: false, materials: 3, pity: save.limitedPity };
  }
  save.limitedPity = 0;
  const wonFeatured = save.limitedGuaranteed || rng() < 0.5;
  if (wonFeatured) {
    save.limitedGuaranteed = false;
    return grantPulledHero(save, 'limited', featuredHero, true);
  }
  save.limitedGuaranteed = true;
  const standardPool = ROSTER.filter((id) => id !== featuredHero);
  const heroId = standardPool[Math.floor(rng() * standardPool.length)];
  return grantPulledHero(save, 'limited', heroId, false);
}

/** Summons several times for the full price, or not at all, and writes each one into the history. */
export function summon(save: SaveState, banner: BannerKind, count: number, rng: Rng = Math.random, at = Date.now()): PullResult[] | null {
  if (save.opals < PULL_COST * count) return null;
  const results = Array.from({ length: count }, () => (banner === 'limited' ? pullLimitedBanner(save, rng) : pullStandardBanner(save, rng))!);
  const records = results.map(({ heroId, duplicate, materials }) => ({ at, banner, heroId, duplicate, materials }));
  save.summons = [...records.reverse(), ...save.summons].slice(0, SUMMON_HISTORY);
  return results;
}

/** The share of summons that bring a hero in the long run, counting the rising chance and the guarantee. */
export function averageHeroRate(): number {
  let reached = 1;
  let expected = 0;
  for (let misses = 0; misses < PITY_LIMIT; misses++) {
    expected += reached;
    reached *= 1 - pullChance(misses);
  }
  return 1 / expected;
}

/** Banks XP, materials, Opals and boss chests at the end of a run (victory, defeat or retreat). */
export function bankRunRewards(save: SaveState, engine: CombatEngine, rng: Rng = Math.random, now = new Date()): RunSpoilsSummary {
  const outcome: RunSpoilsSummary['outcome'] =
    engine.screen === 'victory' ? 'victory' : engine.screen === 'retreat' ? 'retreat' : 'defeat';
  const chests = [...engine.stats.bossesDefeated];
  let xp = engine.stats.battlesWon * 15;
  let materials = Math.floor(engine.stats.battlesWon / 2);
  const earned = recordRun(save.goals, { battlesWon: engine.stats.battlesWon, bossesDefeated: chests, leader: engine.leaderId }, now);
  save.goals = earned.record;
  let opals = earned.opals;

  for (const act of chests) {
    xp += act * 20;
    materials += act * 2;
    if (!save.clearedActs.includes(act)) {
      save.clearedActs.push(act);
      opals += FIRST_CLEAR_OPALS;
    }
  }

  // Boss chests or winning runs can drop an unowned charm.
  let charmFound: CharmId | undefined;
  const unownedCharms = CHARMS.map((c) => c.id).filter((id) => !save.ownedCharms.includes(id));
  if (unownedCharms.length > 0 && (chests.length > 0 || engine.stats.battlesWon >= 3)) {
    charmFound = unownedCharms[Math.floor(rng() * unownedCharms.length)];
    save.ownedCharms.push(charmFound);
  }

  save.xp += xp;
  save.materials += materials;
  save.opals += opals;
  save.runsCompleted += 1;
  const party = engine.heroes.map((h) => h.id as HeroId);
  let achievements: string[] = [];
  if (party.length) {
    const leader = engine.leaderId ?? party[0];
    save.runs = [{
      at: now.getTime(), outcome, act: Math.min(3, engine.act), party: [leader, ...party.filter((id) => id !== leader)],
      curios: engine.curios.map((c) => c.id), battles: engine.stats.battlesWon, minutes: playedMinutes(engine.stats)
    }, ...save.runs].slice(0, RUN_HISTORY);
    achievements = earnAchievements(save, { engine, record: save.runs[0] });
  }
  return { outcome, xp, materials, opals, chests, goals: earned.completed, charmFound, achievements };
}
