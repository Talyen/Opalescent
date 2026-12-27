// Persistent between-run progression: hero levels, signature weapons, shared charms,
// boss chests and the standard banner. Keeps combat numbers flat and small.
import { MAX_HERO_LEVEL, MAX_WEAPON_TIER, PROVEN_LEVEL, XP_PER_TOME } from './limits';
import { type Claim, type Claims, emptyClaims, readClaims, syncClaims } from './claims';
import { readSeen } from './attention';
import { type BondRecord, readBonds } from './bonds';
import { closedOffers, earnAchievements, openedSince, readAchievements } from './achievements';
import { emptyJournal, type Journal, readJournal } from './discoveries';
import { featuredHero } from './banners';
import { type HeroId, MAIN_HERO, ROSTER, STARTER_ROSTER, SUMMONABLE } from './content';
import { type Look, readLook } from './look';
import { BURDENS, DEEPS, readDeeps, readWeights } from './deeps';
import { CHEST_ITEMS, CHEST_OPALS, SPOIL_ITEMS, emptyGoals, FIRST_CLEAR_OPALS, type GoalRecord, readGoals, recordRun } from './goals';
import type { CombatEngine } from './engine';
import { type RunSnapshot, readRun } from './runSave';
import { playedMinutes } from './runReport';
import { isCurio } from './rewards';
import type { IconName } from './icons';
import { QA } from './qa/mode';
import type { Rng } from './rng';
import { applyTechnique, type Technique, TECHNIQUES } from './techniques';
import { type Embers, fullEmbers, readEmbers } from './embers';
import { type RoadPlan, readRoad } from './emberRoads';
import { emptyTeams, readTeams, type Teams } from './teams';
import { readSanctum, type SanctumProgress } from './sanctum';
import type { AbilityKind, BattleStartBonus, BurdenId, Combatant, DeepId, Reach, StartKey, StopKind, Ways } from './types';

export const SAVE_KEY = QA ? 'opalescent_qa_save_v1' : 'opalescent_save_v1';
export { MAX_HERO_LEVEL, MAX_WEAPON_TIER, PROVEN_LEVEL };
/** The level that lets a hero wear a charm. */
export const CHARM_LEVEL = 2;
/** The levels that widen a leader's offers. */
const SCOUT_LEVEL = 4;
const SEEKER_LEVEL = 7;
const SCHOLAR_LEVEL = 8;
const CHOOSER_LEVEL = 9;
/** The level that steadies a hero before a boss. */
const STEADY_LEVEL = 10;
/** Past the last choice, levels are honors: a gilded portrait, then the title screen. */
const GILDED_LEVEL = 11;
const TITLE_LEVEL = 12;
export const PULL_COST = 80;
export const PITY_LIMIT = 50;
export const SOFT_PITY_START = 35;
/** Summons kept in the history. */
export const SUMMON_HISTORY = 200;

/** What each level or tier gives, in order. Every step gives something, so none is wasted. */
export interface Growth {
  at: number;
  name?: string;
  detail: string;
  /** For a second form, the line that goes and the one that takes its place. */
  change?: { lost: string; gained: string };
  /** Its mark on the path, for a step whose words name no keyword to take one from. */
  icon?: IconName;
}

export function levelGrowth(id: HeroId): Growth[] {
  const [basic, skill, ultimate] = TECHNIQUES[id];
  const form = ({ name, lost, gained }: Technique) => ({ name, detail: `${lost} becomes ${gained}`, change: { lost, gained } });
  return [
    { at: CHARM_LEVEL, detail: 'Wear a charm' },
    { at: 3, ...form(basic) },
    { at: SCOUT_LEVEL, detail: 'As leader: 1 more recruit to choose from', icon: 'users' },
    { at: PROVEN_LEVEL, ...form(skill) },
    { at: 6, ...form(ultimate) },
    { at: SEEKER_LEVEL, detail: 'As leader: 1 more curio to choose from', icon: 'cards' },
    { at: SCHOLAR_LEVEL, detail: 'As leader: 1 more form in spoils', icon: 'sparkles' },
    { at: CHOOSER_LEVEL, detail: 'As leader, each act: 1 more curio Reroll', icon: 'reroll' },
    { at: STEADY_LEVEL, detail: 'Boss Battle Start: Restore 1 Sanity' },
    { at: GILDED_LEVEL, detail: 'Gilded portrait', icon: 'crown' },
    { at: TITLE_LEVEL, detail: 'Title screen', icon: 'flagBanner' }
  ];
}

const START_TEXT: Record<StartKey, string> = {
  block: 'Gain 1 Block',
  armor: 'Gain 1 Armor',
  forge: 'Gain 1 Forge',
  thorns: 'Gain 1 Thorns',
  heal: 'Restore 1 Health',
  sanity: 'Restore 1 Sanity',
  othersSanity: 'Other heroes restore 1 Sanity'
};

/** The two Battle Starts of each signature weapon. A hero brings one, and both against a boss once the weapon is finished. */
const WEAPON_STARTS: Record<HeroId, readonly [StartKey, StartKey]> = {
  hero_duelist: ['block', 'forge'],
  hero_crimson: ['heal', 'sanity'],
  hero_bodyguard: ['block', 'armor'],
  hero_flora: ['othersSanity', 'sanity'],
  hero_melanthe: ['armor', 'sanity'],
  hero_ysabel: ['thorns', 'sanity'],
  hero_sevra: ['forge', 'armor'],
  hero_ondine: ['heal', 'sanity'],
  hero_morrow: ['forge', 'sanity']
};

/** The two passives of each signature weapon. A hero brings one, so a finished weapon is a choice and not a pile of bonuses. */
export const WEAPON_PASSIVES: Record<HeroId, readonly [WeaponPassive, WeaponPassive]> = {
  hero_duelist: [{ name: 'Fencer’s Edge', detail: 'On Parry: Gain 1 Forge' }, { name: 'Covering Guard', detail: 'On Parry: Every hero gains 1 Block' }],
  hero_crimson: [{ name: 'Blood Ward', detail: 'First Health cost each battle: Gain 2 Block' }, { name: 'Red Whetting', detail: 'First Health cost each battle: Gain 2 Forge' }],
  hero_bodyguard: [{ name: 'Vigil Plate', detail: 'First hit absorbed by Block each battle: Gain 1 Armor' }, { name: 'Answering Plate', detail: 'First hit absorbed by Block each battle: Deal 2 Holy damage' }],
  hero_flora: [{ name: 'Tallow Grace', detail: 'Burn ticks, once a round: Restore 1 Sanity' }, { name: 'Warding Flame', detail: 'Burn ticks, once a round: Gain 1 Block' }],
  hero_melanthe: [{ name: 'Quiet Thaw', detail: 'On Freeze: Least steady hero restores 1 Sanity' }, { name: 'Rime Shelter', detail: 'On Freeze: Every hero gains 1 Block' }],
  hero_ysabel: [{ name: 'Nightshade Briar', detail: 'Thorns strike: Deal 1 Poison' }, { name: 'Hushed Briar', detail: 'Thorns strike: Restore 1 Sanity' }],
  hero_sevra: [{ name: 'Vanguard Call', detail: 'On Stun: Call a 2 Physical follow-up' }, { name: 'Tempered Blow', detail: 'On Stun: Gain 1 Forge' }],
  hero_ondine: [{ name: 'Tide’s Pull', detail: 'First Heal each battle: Hasten the target 1 step' }, { name: 'Tide’s Shelter', detail: 'First Heal each battle: Target gains 2 Block' }],
  hero_morrow: [{ name: 'Opal Prism', detail: 'On Detonate: Every hero gains 1 Block' }, { name: 'Clear Facet', detail: 'On Detonate: Least steady hero restores 1 Sanity' }]
};
export interface WeaponPassive { name: string; detail: string }

/** What a weapon lets its hero choose: a passive from Tier 3 and a Battle Start from Tier 4. */
export type WeaponSlot = 'passive' | 'start';
const WEAPON_SLOTS: Record<WeaponSlot, { first: number; second: number }> = { passive: { first: 1, second: 3 }, start: { first: 2, second: 4 } };

/** The slot a tier belongs to, and whether it is the second of the pair. */
export function weaponSlotAt(tier: number): { slot: WeaponSlot; second: boolean } | null {
  for (const slot of Object.keys(WEAPON_SLOTS) as WeaponSlot[]) {
    if (WEAPON_SLOTS[slot].first === tier) return { slot, second: false };
    if (WEAPON_SLOTS[slot].second === tier) return { slot, second: true };
  }
  return null;
}

export const weaponChoiceOpen = (save: SaveState, id: HeroId, slot: WeaponSlot) => weaponTier(save, id) >= WEAPON_SLOTS[slot].second;
export const usesSecond = (save: SaveState, id: HeroId, slot: WeaponSlot) => weaponChoiceOpen(save, id, slot) && !!save.weaponSeconds[id]?.includes(slot);

/** Chooses which of a pair the hero brings to their next run. */
export function setWeaponChoice(save: SaveState, id: HeroId, slot: WeaponSlot, second: boolean): boolean {
  if (!save.ownedHeroes.includes(id) || !weaponChoiceOpen(save, id, slot) || usesSecond(save, id, slot) === second) return false;
  const others = (save.weaponSeconds[id] ?? []).filter((kept) => kept !== slot);
  save.weaponSeconds[id] = second ? [...others, slot] : others;
  return true;
}

export function weaponGrowth(id: HeroId): Growth[] {
  const [passive, otherPassive] = WEAPON_PASSIVES[id];
  const [start, otherStart] = WEAPON_STARTS[id].map((key) => `Battle Start: ${START_TEXT[key]}`);
  return [
    { at: 1, ...passive },
    { at: 2, detail: start },
    { at: 3, ...otherPassive },
    { at: 4, detail: otherStart },
    { at: 5, detail: 'Boss Battle Start: Both' }
  ];
}

export type CharmId =
  | 'iron_talisman'
  | 'glass_bead'
  | 'whet_pin'
  | 'briar_ring'
  | 'silver_locket'
  | 'spur_clasp'
  | 'ember_brooch'
  | 'frost_signet'
  | 'blood_cameo'
  | 'bell_pendant'
  | 'salt_charm'
  | 'thorn_brooch'
  | 'cinder_bead'
  | 'vesper_seal'
  | 'mirror_pin';

export interface CharmDef {
  id: CharmId;
  name: string;
  detail: string;
  /** Optional alternate painted card filename (without extension). */
  artId?: string;
  block?: number;
  armor?: number;
  forge?: number;
  thorns?: number;
  heal?: number;
  sanity?: number;
}

export const CHARMS: readonly CharmDef[] = [
  { id: 'glass_bead', name: 'Warding Bead', detail: 'Battle Start: Gain 2 Block\nOn Skill: Gain 1 Block', block: 2 },
  { id: 'iron_talisman', name: 'Iron Talisman', detail: 'Battle Start: Gain 1 Armor\nFrayed: Basics grant 1 Block', armor: 1 },
  { id: 'whet_pin', name: 'Whet Pin', detail: 'Battle Start: Gain 1 Forge\nOn Kill: Gain 1 Forge', forge: 1 },
  { id: 'briar_ring', name: 'Briar Ring', detail: 'Battle Start: Gain 2 Thorns\nThorns strike: Restore 1 Health', thorns: 2 },
  { id: 'silver_locket', name: 'Silver Locket', detail: 'Battle Start: Restore 1 Sanity\nFirst Heal each battle: Restore 1 Sanity', sanity: 1 },
  { id: 'spur_clasp', name: 'Spur Clasp', artId: 'offer_quickstep', detail: 'Battle Start: Hasten 1 step\nOn Kill: Hasten 1 step' },
  { id: 'ember_brooch', name: 'Ember Brooch', artId: 'offer_ashen_seal', detail: 'Battle Start: Gain 1 Forge\nFirst Basic each battle: Deal 1 Burn', forge: 1 },
  { id: 'frost_signet', name: 'Frost Signet', artId: 'offer_hourglass', detail: 'Battle Start: Gain 1 Block\nOn Skill: Delay the target 1 step', block: 1 },
  { id: 'blood_cameo', name: 'Blood Cameo', artId: 'offer_hook', detail: 'Battle Start: Restore 1 Health\nFrayed: Deal 1 more damage', heal: 1 },
  { id: 'bell_pendant', name: 'Bell Pendant', artId: 'offer_echo_bell', detail: 'Battle Start: Gain 1 Block\nOn Ultimate: Call a 2 Physical follow-up', block: 1 },
  { id: 'salt_charm', name: 'Salt Charm', artId: 'salt_ward', detail: 'Battle Start: Restore 1 Sanity\nBlock also absorbs Sanity drain', sanity: 1 },
  { id: 'thorn_brooch', name: 'Thorn Brooch', artId: 'offer_thornwreath', detail: 'Battle Start: Gain 1 Thorns\nThorns strike: Gain 1 Block', thorns: 1 },
  { id: 'cinder_bead', name: 'Cinder Bead', artId: 'offer_cinder_lens', detail: 'Battle Start: Gain 1 Forge\nOn Detonate: Restore 1 Sanity', forge: 1 },
  { id: 'vesper_seal', name: 'Vesper Seal', artId: 'offer_thurible', detail: 'Battle Start: Restore 1 Sanity\nOn Heal: Hasten the target 1 step', sanity: 1 },
  { id: 'mirror_pin', name: 'Mirror Pin', artId: 'offer_mirror_shard', detail: 'Battle Start: Gain 1 Armor\nFirst hit taken each battle: Deal 2 Holy', armor: 1 }
];

export const charmById = (id: CharmId) => CHARMS.find((c) => c.id === id);
export const charmArt = (charm: CharmDef) => `assets/cards/${charm.artId ?? charm.id}.webp`;

export const SIGNATURE_WEAPONS: Record<HeroId, string> = {
  hero_duelist: 'Gilded Estoc',
  hero_crimson: 'Sanguine Chalice',
  hero_bodyguard: 'Vigil Greatblade',
  hero_flora: 'The Wake Candelabrum',
  hero_melanthe: 'Winter Blossom',
  hero_ysabel: 'Widow’s Posy',
  hero_sevra: 'Iron Broadsword',
  hero_ondine: 'Low Moon Scythe',
  hero_morrow: 'The Mended Sword'
};

// Every price is on one scale: a clear of an Ember Road pays 10, 15 or 20 of its item.
/** Tomes. The last two levels are honors. */
export const LEVEL_COSTS = [0, 5, 10, 15, 20, 40, 40, 60, 80, 80, 100, 120] as const; // index = current level (1..11)
/** Tomes from a hero already here, to spend on whoever the player likes. */
export const COPY_TOMES = 80;
/** Tomes from a weapon that is already finished. */
export const SPARE_WEAPON_TOMES = 10;
/** Ingots. */
export const WEAPON_COSTS = [10, 15, 20, 25, 30] as const; // index = current tier (0..4)

export interface SaveState {
  tomes: number;
  ingots: number;
  opals: number;
  /** What Ember Roads cost. See `embers.ts`. */
  embers: Embers;
  /** The Ember Road last set out on, to begin from next time. */
  road: RoadPlan | null;
  /** Three parties kept for Resource Stages and Weekly Trials. */
  teams: Teams;
  /** The Sanctum weekly gauntlet progress. */
  sanctum: SanctumProgress | null;
  ownedHeroes: HeroId[];
  heroLevels: Partial<Record<HeroId, number>>;
  weaponTiers: Partial<Record<HeroId, number>>;
  /** Where each hero brings the second of a weapon's pair instead of the first. */
  weaponSeconds: Partial<Record<HeroId, WeaponSlot[]>>;
  /** Abilities each hero brings in their second form. */
  techniques: Partial<Record<HeroId, AbilityKind[]>>;
  ownedCharms: CharmId[];
  equippedCharms: Partial<Record<HeroId, CharmId>>;
  pity: number;
  limitedPity: number;
  limitedGuaranteed: boolean;
  /** The hero chosen to hold the title screen, if any. */
  titleHero: HeroId | null;
  /** How the player's own hero looks. */
  look: Look;
  clearedActs: number[];
  /** The player has chosen how Morrow looks and set out on the first descent. */
  opening: boolean;
  /** The week whose featured hero's trial has been won. */
  trialWeek: string;
  trialRecruit?: HeroId;
  /** Deeper roads open to every later run, and those cleared at least once. */
  deepsOpen: DeepId[];
  deepsCleared: DeepId[];
  /** Each leader's hardest win: the burdens they carried from the gate and the deeper roads they took. */
  best: Partial<Record<HeroId, BestWin>>;
  runsCompleted: number;
  goals: GoalRecord;
  /** Rewards waiting to be claimed. */
  claims: Claims;
  /** What the small dots have already shown the player. */
  seen: string[];
  /** The run in progress, if any. */
  run: RunSnapshot | null;
  /** The daily run in progress, kept apart, and the day's best win in rounds. */
  dailyRun: RunSnapshot | null;
  daily: { day: string; rounds: number | null };
  lastMode: 'descent' | 'daily' | 'roads' | 'sanctum';
  journal: Journal;
  /** The latest summons, newest first. */
  summons: SummonRecord[];
  /** A written account of the last finished run. */
  lastReport: string;
  /** Finished runs, newest first. */
  runs: RunRecord[];
  /** Act bosses each bonded pair has beaten together. */
  bonds: BondRecord;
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
  route?: { kind: StopKind; rounds?: number }[];
  /** Act bosses defeated during this run, so a Camp retreat still counts a proven leader. */
  bosses?: number;
  /** Burdens carried from the gate, and deeper roads cleared. */
  weights?: BurdenId[];
  deeps?: DeepId[];
  /** Today's Road, which counts toward no feat of a full run. */
  daily?: true;
}

/** How many finished runs the history keeps. */
export const RUN_HISTORY = 50;

export type BannerKind = 'standard' | 'limited';

export interface SummonRecord {
  at: number;
  banner: BannerKind;
  heroId?: HeroId;
  /** Whose signature weapon came. Older summons gave plain Tomes and have neither. */
  weapon?: HeroId;
  duplicate?: boolean;
  tomes: number;
}

export interface PullResult {
  banner: 'standard' | 'limited';
  heroId?: HeroId;
  featured?: boolean;
  /** Whose signature weapon came, and the tier it reached. A finished weapon pays Tomes instead. */
  weapon?: HeroId;
  tier?: number;
  duplicate: boolean;
  tomes: number;
  pity: number;
}

export interface RunSpoilsSummary {
  outcome: 'victory' | 'defeat' | 'retreat';
  /** What its act bosses left, already paid. */
  spoils: Items;
  /** Rewards this run left to claim on Goals. */
  claims: Claim[];
  chests: number[];
  /** Acts cleared for the first time on this run, lighting their Opal Shards. */
  newActs: number[];
  /** A won daily run: its rounds, the day's best, and whether it was the first win today. */
  daily?: { rounds: number; best: number; first: boolean };
  /** Whether this run opened Today's Road. */
  dailyOpened: boolean;
  charmFound?: CharmId;
  achievements: string[];
  /** Achievements that opened a curio or event with this run. */
  opened: string[];
}

export function defaultSave(): SaveState {
  return {
    tomes: 5,
    ingots: 0,
    opals: 160,
    embers: fullEmbers(),
    road: null,
    sanctum: null,
    teams: emptyTeams(),
    ownedHeroes: [...STARTER_ROSTER],
    heroLevels: {},
    weaponTiers: {},
    weaponSeconds: {},
    techniques: {},
    ownedCharms: ['glass_bead'],
    equippedCharms: {},
    pity: 0,
    limitedPity: 0,
    limitedGuaranteed: false,
    titleHero: null,
    look: 'woman',
    clearedActs: [],
    opening: false,
    trialWeek: '',
    deepsOpen: [],
    deepsCleared: [],
    best: {},
    journal: emptyJournal(),
    summons: [],
    lastReport: '',
    runs: [],
    bonds: {},
    achievements: [],
    run: null,
    dailyRun: null,
    daily: { day: '', rounds: null },
    lastMode: 'descent',
    goals: emptyGoals(),
    claims: emptyClaims(),
    seen: STARTER_ROSTER.map((id) => `hero:${id}`),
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

function readWeaponSeconds(raw: unknown): SaveState['weaponSeconds'] {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw).filter(([id, slots]) => isHero(id) && Array.isArray(slots))
    .map(([id, slots]) => [id, (Object.keys(WEAPON_SLOTS) as WeaponSlot[]).filter((slot) => (slots as unknown[]).includes(slot))]));
}

/** Second forms a hero has opened, whatever the file claims. */
function readTechniques(raw: unknown): SaveState['techniques'] {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw).filter(([id, kinds]) => isHero(id) && Array.isArray(kinds))
    .map(([id, kinds]) => [id, TECHNIQUES[id as HeroId].map((t) => t.kind).filter((kind) => (kinds as unknown[]).includes(kind))]));
}

function readSummons(raw: unknown): SummonRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((r) => r && typeof r === 'object' && Number.isFinite(r.at) && (r.banner === 'standard' || r.banner === 'limited') &&
    (r.heroId === undefined || isHero(r.heroId)) && (r.weapon === undefined || isHero(r.weapon)))
    .map((r) => ({ at: r.at, banner: r.banner, heroId: r.heroId, weapon: r.weapon, duplicate: r.duplicate === true, tomes: amount(r.tomes ?? r.crests ?? r.materials, 0) }))
    .slice(0, SUMMON_HISTORY);
}

/** What made a run harder. Nothing for a run that took none of it. */
function hardships({ weights, deeps }: { weights?: unknown; deeps?: unknown }) {
  const [carried, taken] = [readWeights(weights), readDeeps(deeps)];
  return { ...(carried.length && { weights: carried }), ...(taken.length && { deeps: taken }) };
}

/** The hardest win of one leader. */
export interface BestWin { weights: BurdenId[]; deeps: DeepId[] }

function readBest(raw: unknown): SaveState['best'] {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw as Record<string, Partial<BestWin> | null>).filter(([id, win]) => isHero(id) && win && typeof win === 'object')
    .map(([id, win]) => [id, { weights: readWeights(win?.weights), deeps: readDeeps(win?.deeps) }]));
}

/** Keeps a leader's hardest win. Each burden and each deeper road counts the same. */
function recordBest(save: SaveState, leader: HeroId, win: BestWin) {
  const hard = (w: BestWin) => w.weights.length + w.deeps.length;
  const best = save.best[leader];
  if (!best || hard(win) > hard(best)) save.best[leader] = { weights: [...win.weights], deeps: [...win.deeps] };
}

/** A leader's hardest win in words, once there are burdens to carry from the gate. */
export function bestWin(save: SaveState, id: HeroId): string {
  if (save.deepsOpen.length < Object.keys(DEEPS).length) return '';
  const best = save.best[id];
  const borne = best && [...best.weights.map((w) => BURDENS[w].short), ...best.deeps.map((d) => DEEPS[d].name)];
  return `<p class="leader-best">${!best ? 'No win yet' : `Best win: ${borne?.length ? borne.join(', ') : 'Traveling light'}`}</p>`;
}

const stopKinds: StopKind[] = ['skirmish', 'battle', 'elite', 'event', 'camp', 'boss'];
function readRoute(raw: unknown): RunRecord['route'] {
  if (!Array.isArray(raw)) return undefined;
  return raw.slice(0, 32).flatMap(stop => {
    const kind = stopKinds.find(k => k === stop?.kind);
    return kind ? [{ kind, rounds: Number.isFinite(stop.rounds) ? amount(stop.rounds, 0) : undefined }] : [];
  });
}

function readRuns(raw: unknown): RunRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((r) => r && typeof r === 'object' && Number.isFinite(r.at) && ['victory', 'defeat', 'retreat'].includes(r.outcome) &&
    [1, 2, 3].includes(r.act) && Array.isArray(r.party) && r.party.length > 0 && r.party.every(isHero))
    .map((r) => ({
      at: r.at, outcome: r.outcome, act: r.act, party: r.party, battles: amount(r.battles, 0), minutes: amount(r.minutes, 0),
      curios: Array.isArray(r.curios) ? r.curios.filter((id: unknown) => typeof id === 'string' && isCurio(id)) : [],
      ...(amount(r.bosses, 0) > 0 && { bosses: amount(r.bosses, 0) }),
      ...(r.route && { route: readRoute(r.route) }),
      ...hardships(r),
      ...(r.daily === true && { daily: true as const })
    }))
    .slice(0, RUN_HISTORY);
}

/** What a save from before levels and Ranks became one path holds. */
interface RankedSave { crests?: number; heroRanks?: Partial<Record<HeroId, number>> }
const OLD_LEVEL_COSTS = [5, 10, 15, 20, 40, 80];
const OLD_RANK_COSTS = [40, 60, 80, 100, 120];
/** Where each old level and Rank stands on the one path. */
const OLD_LEVELS_AT = [1, 1, 2, 3, 4, 5, GILDED_LEVEL, TITLE_LEVEL];
const OLD_RANKS_AT = [1, 1, 6, SEEKER_LEVEL, SCHOLAR_LEVEL, CHOOSER_LEVEL, STEADY_LEVEL];

/**
 * Levels once ended at 7, with six Ranks bought by Crests beside them. Both cost what their steps cost now, so a hero keeps
 * everything they had reached, rises as far as what was spent on them would pay for, and the rest comes back as Tomes.
 */
function foldRanks(parsed: RankedSave & { heroLevels?: unknown; materials?: number }): { levels: SaveState['heroLevels']; tomes: number } {
  const levels = readSteps(parsed.heroLevels, 1, MAX_HERO_LEVEL);
  let tomes = amount(parsed.crests ?? parsed.materials, 0);
  if ([parsed.heroRanks, parsed.crests, parsed.materials].every((held) => held === undefined)) return { levels, tomes };
  const ranks = readSteps(parsed.heroRanks, 1, OLD_RANKS_AT.length - 1);
  const sum = (costs: readonly number[]) => costs.reduce((all, cost) => all + cost, 0);
  for (const id of ROSTER) {
    const [level, rank] = [Math.min(levels[id] ?? 1, OLD_LEVELS_AT.length - 1), ranks[id] ?? 1];
    if (level === 1 && rank === 1) continue;
    const spent = sum(OLD_LEVEL_COSTS.slice(0, level - 1)) + sum(OLD_RANK_COSTS.slice(0, rank - 1));
    let to = Math.max(OLD_LEVELS_AT[level], OLD_RANKS_AT[rank]);
    while (to < MAX_HERO_LEVEL && sum(LEVEL_COSTS.slice(0, to + 1)) <= spent) to++;
    levels[id] = to;
    tomes += Math.max(0, spent - sum(LEVEL_COSTS.slice(0, to)));
  }
  return { levels, tomes };
}

/** Fills in and checks stored progress, whatever version or file it came from. */
function restoreSave(parsed: Partial<SaveState> & RankedSave & { materials?: number; xp?: number }): SaveState {
  const base = defaultSave();
  const grown = foldRanks(parsed);
  const owned = Array.isArray(parsed.ownedHeroes) ? parsed.ownedHeroes.filter(isHero) : base.ownedHeroes;
  const isCharm = (id: unknown): id is CharmId => CHARMS.some((c) => c.id === id);
  // Morrow belongs to everyone, so a save from before joins them to whoever was there.
  const ownedHeroes = owned.length >= 3 ? [...new Set<HeroId>([MAIN_HERO, ...owned])] : base.ownedHeroes;
  const ownedCharms = Array.isArray(parsed.ownedCharms) ? [...new Set(parsed.ownedCharms.filter(isCharm))] : base.ownedCharms;
  return {
    // Tomes were once experience, counted in twenties.
    tomes: amount(parsed.tomes ?? (parsed.xp === undefined ? undefined : Math.ceil(parsed.xp / XP_PER_TOME)), base.tomes) + grown.tomes,
    // Saves from before Ingots held one Material that bought weapons and Ranks alike, so they keep the full amount of both.
    ingots: amount(parsed.ingots ?? parsed.materials, base.ingots),
    opals: amount(parsed.opals, base.opals),
    embers: readEmbers(parsed.embers),
    road: readRoad(parsed.road),
    sanctum: readSanctum(parsed.sanctum),
    teams: readTeams(parsed.teams, readRoad(parsed.road)?.party, readSanctum(parsed.sanctum)?.party, (id): id is HeroId => isHero(id) && ownedHeroes.includes(id)),
    heroLevels: grown.levels,
    weaponTiers: readSteps(parsed.weaponTiers, 0, MAX_WEAPON_TIER),
    weaponSeconds: readWeaponSeconds(parsed.weaponSeconds),
    techniques: readTechniques(parsed.techniques),
    equippedCharms: Object.fromEntries(Object.entries(parsed.equippedCharms ?? {}).filter(([id, charm]) => isHero(id) && ownedCharms.includes(charm))),
    pity: Math.min(PITY_LIMIT - 1, amount(parsed.pity, 0)),
    limitedPity: Math.min(PITY_LIMIT - 1, amount(parsed.limitedPity, 0)),
    limitedGuaranteed: parsed.limitedGuaranteed === true,
    runsCompleted: amount(parsed.runsCompleted, 0),
    summons: readSummons(parsed.summons),
    lastReport: typeof parsed.lastReport === 'string' ? parsed.lastReport : '',
    runs: readRuns(parsed.runs),
    bonds: readBonds(parsed.bonds),
    achievements: readAchievements(parsed.achievements),
    journal: readJournal(parsed.journal),
    run: readRun(parsed.run),
    dailyRun: readRun(parsed.dailyRun),
    daily: { day: typeof parsed.daily?.day === 'string' ? parsed.daily.day : '', rounds: amount(parsed.daily?.rounds, 0) || null },
    lastMode: parsed.lastMode === 'daily' || parsed.lastMode === 'roads' || parsed.lastMode === 'sanctum' ? parsed.lastMode : 'descent',
    goals: readGoals(parsed.goals),
    claims: readClaims(parsed.claims, readDeeps(parsed.deepsCleared)),
    seen: readSeen(parsed.seen, { ownedHeroes, ownedCharms }),
    ownedHeroes,
    ownedCharms,
    titleHero: isHero(parsed.titleHero) && ownedHeroes.includes(parsed.titleHero) ? parsed.titleHero : null,
    look: readLook(parsed.look),
    // A save from before the opening belongs to someone who has already set out.
    opening: parsed.opening !== false,
    trialRecruit: SUMMONABLE.find(id => id === parsed.trialRecruit && ownedHeroes.includes(id)),
    trialWeek: typeof parsed.trialWeek === 'string' ? parsed.trialWeek : '',
    deepsOpen: readDeeps(parsed.deepsOpen),
    deepsCleared: readDeeps(parsed.deepsCleared),
    best: readBest(parsed.best),
    clearedActs: Array.isArray(parsed.clearedActs) ? [...new Set(parsed.clearedActs)].filter((act) => [1, 2, 3].includes(act)) : []
  };
}

type SaveIssue = 'unavailable' | 'unreadable' | 'incompatible' | 'unsaved';
const protectedSaves = new WeakMap<SaveState, SaveIssue>();
const listeners = new WeakMap<SaveState, (issue?: SaveIssue) => void>();
export function watchStorage(save: SaveState, listener: (issue?: SaveIssue) => void) {
  listeners.set(save, listener);
  listener(protectedSaves.get(save));
}

export function loadSave(storage?: Pick<Storage, 'getItem'> | null): SaveState {
  const protect = (issue: SaveIssue, save = defaultSave()) => {
    protectedSaves.set(save, issue);
    return save;
  };
  let raw: string | null;
  try {
    raw = (storage === undefined ? localStorage : storage)?.getItem(SAVE_KEY) ?? null;
  } catch {
    return protect('unavailable');
  }
  if (raw === null) return defaultSave();
  try {
    const parsed: Partial<SaveState> = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return protect('unreadable');
    const save = restoreSave(parsed);
    if ((parsed.run && !save.run) || (parsed.dailyRun && !save.dailyRun)) return protect('incompatible', save);
    return save;
  } catch {
    return protect('unreadable');
  }
}

/** Once progress has been replaced, the page is about to reload. Nothing old may be written over it. */
let replaced = false;

export function persistSave(save: SaveState, storage?: Pick<Storage, 'setItem'> | null) {
  if (replaced || protectedSaves.has(save)) return;
  try {
    const target = storage === undefined ? localStorage : storage;
    if (!target) throw new Error('Storage unavailable');
    target.setItem(SAVE_KEY, JSON.stringify(save));
    listeners.get(save)?.();
  } catch {
    listeners.get(save)?.('unsaved');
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

export function levelUpHero(save: SaveState, id: HeroId): boolean {
  const lv = heroLevel(save, id);
  if (lv >= MAX_HERO_LEVEL || !save.ownedHeroes.includes(id)) return false;
  const cost = LEVEL_COSTS[lv];
  if (save.tomes < cost) return false;
  save.tomes -= cost;
  save.heroLevels[id] = lv + 1;
  return true;
}

export const canLevel = (save: SaveState, id: HeroId) =>
  save.ownedHeroes.includes(id) && heroLevel(save, id) < MAX_HERO_LEVEL && save.tomes >= LEVEL_COSTS[heroLevel(save, id)];
export const canUpgradeWeapon = (save: SaveState, id: HeroId) =>
  save.ownedHeroes.includes(id) && weaponTier(save, id) < MAX_WEAPON_TIER && save.ingots >= WEAPON_COSTS[weaponTier(save, id)];

/** Whether anything can be bought for this hero now. */
export const canGrow = (save: SaveState, id: HeroId) => canLevel(save, id) || canUpgradeWeapon(save, id);

export const isGilded = (save: SaveState, id: HeroId) => save.ownedHeroes.includes(id) && heroLevel(save, id) >= GILDED_LEVEL;
export const canHoldTitle = (save: SaveState, id: HeroId) => save.ownedHeroes.includes(id) && heroLevel(save, id) >= TITLE_LEVEL;

export function upgradeWeapon(save: SaveState, id: HeroId): boolean {
  const tier = weaponTier(save, id);
  if (tier >= MAX_WEAPON_TIER || !save.ownedHeroes.includes(id)) return false;
  const cost = WEAPON_COSTS[tier];
  if (save.ingots < cost) return false;
  save.ingots -= cost;
  save.weaponTiers[id] = tier + 1;
  return true;
}

export function equipCharm(save: SaveState, id: HeroId, charm: CharmId | null): boolean {
  if (!save.ownedHeroes.includes(id)) return false;
  if (charm === null) {
    delete save.equippedCharms[id];
    return true;
  }
  if (!save.ownedCharms.includes(charm) || heroLevel(save, id) < CHARM_LEVEL) return false;
  // A charm sits on one hero at a time.
  for (const h of Object.keys(save.equippedCharms) as HeroId[]) {
    if (save.equippedCharms[h] === charm) delete save.equippedCharms[h];
  }
  save.equippedCharms[id] = charm;
  return true;
}

/** Flat permanent bonuses applied when a hero enters a run. */
export function heroBonuses(save: SaveState, id: HeroId) {
  const charmId = heroLevel(save, id) >= CHARM_LEVEL ? save.equippedCharms[id] : undefined;
  const charm = charmId ? charmById(charmId) : undefined;
  const tier = weaponTier(save, id);
  const pair = WEAPON_STARTS[id];
  const second = usesSecond(save, id, 'start');
  const brought = tier >= WEAPON_SLOTS.start.first ? pair[second ? 1 : 0] : null;
  const boss: StartKey[] = [...(tier >= MAX_WEAPON_TIER ? [pair[second ? 0 : 1]] : []), ...(heroLevel(save, id) >= STEADY_LEVEL ? ['sanity' as const] : [])];
  const weapon = (key: StartKey) => (brought === key ? 1 : 0);
  return {
    block: weapon('block') + (charm?.block ?? 0),
    armor: weapon('armor') + (charm?.armor ?? 0),
    forge: weapon('forge') + (charm?.forge ?? 0),
    thorns: weapon('thorns') + (charm?.thorns ?? 0),
    heal: weapon('heal') + (charm?.heal ?? 0),
    sanity: weapon('sanity') + (charm?.sanity ?? 0),
    othersSanity: weapon('othersSanity'),
    boss: Object.fromEntries([...new Set(boss)].map((key) => [key, boss.filter((step) => step === key).length])) as BattleStartBonus['boss']
  };
}

export function techniqueOpen(save: SaveState, id: HeroId, { gate }: Technique): boolean {
  return save.ownedHeroes.includes(id) && heroLevel(save, id) >= Number(gate.slice(3));
}

/** Whether a hero brings an ability in its second form. */
export const usesTechnique = (save: SaveState, id: HeroId, technique: Technique) =>
  techniqueOpen(save, id, technique) && !!save.techniques[id]?.includes(technique.kind);

/** Chooses an ability's first or second form for the hero's next run. */
export function setTechnique(save: SaveState, id: HeroId, technique: Technique, second: boolean): boolean {
  if (!techniqueOpen(save, id, technique) || usesTechnique(save, id, technique) === second) return false;
  const others = (save.techniques[id] ?? []).filter((kind) => kind !== technique.kind);
  save.techniques[id] = second ? [...others, technique.kind] : others;
  return true;
}

/** How much wider a hero makes the offers of a run they lead. */
export const leaderReach = (save: SaveState, id: HeroId): Reach => ({
  recruits: heroLevel(save, id) >= SCOUT_LEVEL ? 1 : 0,
  curios: heroLevel(save, id) >= SEEKER_LEVEL ? 1 : 0,
  forms: heroLevel(save, id) >= SCHOLAR_LEVEL ? 1 : 0,
  rerolls: heroLevel(save, id) >= CHOOSER_LEVEL ? 1 : 0
});

export function applyHeroProgression(save: SaveState, hero: Combatant) {
  const id = hero.id as HeroId;
  if (!save.ownedHeroes.includes(id)) return;
  hero.battleStartBonus = heroBonuses(save, id);
  hero.weaponTier = weaponTier(save, id);
  hero.weaponSecond = usesSecond(save, id, 'passive') || undefined;
  hero.charmId = heroLevel(save, id) >= CHARM_LEVEL ? save.equippedCharms[id] : undefined;
  hero.gilded = isGilded(save, id) || undefined;
  for (const technique of TECHNIQUES[id]) {
    if (usesTechnique(save, id, technique)) applyTechnique(hero, technique);
  }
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
    save.tomes += COPY_TOMES;
    return { banner, heroId, featured, duplicate: true, tomes: COPY_TOMES, pity: 0 };
  }
  save.ownedHeroes = ROSTER.filter((id) => save.ownedHeroes.includes(id) || id === heroId);
  return { banner, heroId, featured, duplicate: false, tomes: 0, pity: 0 };
}

/** A signature weapon rises a tier, whether or not its hero has joined. Once finished, another pays Tomes. */
export function grantPulledWeapon(save: SaveState, banner: BannerKind, weapon: HeroId, pity = 0): PullResult {
  const tier = weaponTier(save, weapon) + 1;
  if (tier > MAX_WEAPON_TIER) {
    save.tomes += SPARE_WEAPON_TOMES;
    return { banner, weapon, duplicate: false, tomes: SPARE_WEAPON_TOMES, pity };
  }
  save.weaponTiers[weapon] = tier;
  return { banner, weapon, tier, duplicate: false, tomes: 0, pity };
}
const anyWeapon = (rng: Rng) => SUMMONABLE[Math.floor(rng() * SUMMONABLE.length)];

export function pullStandardBanner(save: SaveState, rng: Rng = Math.random): PullResult | null {
  if (save.opals < PULL_COST) return null;
  save.opals -= PULL_COST;
  const hit = rng() < pullChance(save.pity);
  if (!hit) {
    save.pity += 1;
    return grantPulledWeapon(save, 'standard', anyWeapon(rng), save.pity);
  }
  save.pity = 0;
  // Favor unowned heroes first so early pulls expand the roster cleanly.
  const unowned = SUMMONABLE.filter((id) => !save.ownedHeroes.includes(id));
  const pool = unowned.length > 0 ? unowned : SUMMONABLE;
  const heroId = pool[Math.floor(rng() * pool.length)];
  return grantPulledHero(save, 'standard', heroId);
}

/** Limited Banner: 50/50 for the featured hero, guaranteed on the next hero after a loss. */
export function pullLimitedBanner(
  save: SaveState,
  rng: Rng = Math.random,
  featured: HeroId = featuredHero()
): PullResult | null {
  if (save.opals < PULL_COST) return null;
  save.opals -= PULL_COST;
  const hit = rng() < pullChance(save.limitedPity);
  if (!hit) {
    save.limitedPity += 1;
    return grantPulledWeapon(save, 'limited', anyWeapon(rng), save.limitedPity);
  }
  save.limitedPity = 0;
  const wonFeatured = save.limitedGuaranteed || rng() < 0.5;
  if (wonFeatured) {
    save.limitedGuaranteed = false;
    return grantPulledHero(save, 'limited', featured, true);
  }
  save.limitedGuaranteed = true;
  const standardPool = SUMMONABLE.filter((id) => id !== featured);
  const heroId = standardPool[Math.floor(rng() * standardPool.length)];
  return grantPulledHero(save, 'limited', heroId, false);
}

/** Summons several times for the full price, or not at all, and writes each one into the history. */
export function summon(save: SaveState, banner: BannerKind, count: number, rng: Rng = Math.random, at = Date.now()): PullResult[] | null {
  if (save.opals < PULL_COST * count) return null;
  const results = Array.from({ length: count }, () => (banner === 'limited' ? pullLimitedBanner(save, rng, featuredHero(new Date(at))) : pullStandardBanner(save, rng))!);
  const records = results.map(({ heroId, weapon, duplicate, tomes }) => ({ at, banner, heroId, weapon, duplicate, tomes }));
  save.summons = [...records.reverse(), ...save.summons].slice(0, SUMMON_HISTORY);
  return results;
}

/** How many summons each hero in the history took, by its place in the list. 0 for a weapon, or where the count began before the list does. */
export function heroWaits(summons: readonly SummonRecord[]): number[] {
  const waits = summons.map(() => 0);
  // A full list has dropped its oldest summons, so the first hero of each banner has no known start.
  const whole = summons.length < SUMMON_HISTORY;
  const since: Record<BannerKind, number | null> = { standard: whole ? 0 : null, limited: whole ? 0 : null };
  for (let i = summons.length - 1; i >= 0; i--) {
    const { banner, heroId } = summons[i];
    const count = since[banner];
    if (count !== null) since[banner] = count + 1;
    if (!heroId) continue;
    waits[i] = count === null ? 0 : count + 1;
    since[banner] = 0;
  }
  return waits;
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

export interface Items { tomes: number; ingots: number }
/** Levels cost far more than weapons, so a boss leaves two Tomes for every Ingot. */
const bossItems = (ingots: number): Items => ({ tomes: 2 * ingots, ingots });
/** Tomes and Ingots in an act boss's weekly chest. */
export const chestItems = (act: number) => bossItems(CHEST_ITEMS[act - 1]);

/** What the act bosses beaten so far have left, and what a defeat would leave of it. */
export function bossSpoils({ daily, stats }: Pick<CombatEngine, 'daily' | 'stats'>) {
  const ingots = daily ? 0 : stats.bossesDefeated.reduce((sum, act) => sum + SPOIL_ITEMS[act - 1], 0);
  return { held: bossItems(ingots), ifLost: bossItems(ingots / 2) };
}

/** Whether the player has won a battle or finished a run, revealing the menu beyond Play. */
export const hasBattled = (save: SaveState) =>
  save.runs.some((r) => r.battles > 0) || save.clearedActs.length > 0 || save.runsCompleted > 0;

/** Today's Road and the Ember Roads open with the first act boss, when a player knows how an act goes. */
export const dailyOpen = (save: SaveState) => save.clearedActs.length > 0;
/** Paid once a day, for the first win. */
export const DAILY_PRIZE = { tomes: 15 };

/** The act whose first clear leaves the Last Champion's sword on later runs, so a strong roster finds a harder road before it has outgrown the known one. */
const BURDEN_AFTER = 2;
/** It stops once its road is open. */
export const openWays = (save: SaveState): Ways => ({ burden: save.clearedActs.includes(BURDEN_AFTER), deeps: [...save.deepsOpen] });

/** Banks a finished run. What act bosses left is paid at once, and half as much after a defeat. Goals, weekly chests and achievements wait to be claimed and never shrink. */
export function bankRunRewards(save: SaveState, engine: CombatEngine, rng: Rng = Math.random, now = new Date()): RunSpoilsSummary {
  const outcome: RunSpoilsSummary['outcome'] =
    engine.screen === 'victory' ? 'victory' : engine.screen === 'retreat' ? 'retreat' : 'defeat';
  const { daily: day } = engine;
  const wasOpen = dailyOpen(save);
  // A set party on a set road opens no act chest, clears no act and proves no leader.
  const chests = day ? [] : [...engine.stats.bossesDefeated];
  const closed = closedOffers(save);
  const waiting = [...save.claims.ready];
  const { deepsOpened = [], deepsCleared = [] } = engine.stats;
  const earned = recordRun(save.goals, {
    battlesWon: engine.stats.battlesWon, bossesDefeated: engine.stats.bossesDefeated, leader: day ? null : engine.leaderId, chests, deeps: day ? [] : deepsCleared
  }, now);
  save.goals = earned.record;
  const claim = (id: string, pay: Claim['pay'], on?: string) => save.claims.ready.push({ id, pay, ...(on && { on }) });
  for (const { id, period, opals } of earned.completed) claim(`goal:${id}`, { opals }, period === 'daily' ? earned.record.day : earned.record.week);

  const newActs: number[] = [];
  for (const act of chests) {
    const first = !save.clearedActs.includes(act);
    if (first) {
      save.clearedActs.push(act);
      newActs.push(act);
    }
    const pays = earned.chests.includes(act);
    const opals = (pays ? CHEST_OPALS[act - 1] : 0) + (first ? FIRST_CLEAR_OPALS : 0);
    if (opals) claim(`chest:${act}`, { opals, ...(pays && chestItems(act)) }, earned.record.week);
  }

  // A deeper road's boss has a chest of its own beside the act's.
  for (const id of earned.deeps) claim(`deep:${id}`, chestItems(DEEPS[id].act), earned.record.week);

  let daily: RunSpoilsSummary['daily'];
  if (day && outcome === 'victory') {
    const rounds = engine.stats.totalRounds;
    const before = save.daily.day === day ? save.daily.rounds : null;
    const best = Math.min(rounds, before ?? rounds);
    daily = { rounds, best, first: before === null };
    save.daily = { day, rounds: best };
    if (daily.first) claim('road', { ...DAILY_PRIZE }, day);
  }

  save.deepsOpen = [...new Set([...save.deepsOpen, ...deepsOpened])];
  for (const id of deepsCleared) {
    if (save.deepsCleared.includes(id)) continue;
    save.deepsCleared.push(id);
  }

  // Boss chests or winning runs can drop an unowned charm.
  let charmFound: CharmId | undefined;
  const unownedCharms = CHARMS.map((c) => c.id).filter((id) => !save.ownedCharms.includes(id));
  if (outcome !== 'defeat' && unownedCharms.length > 0 && (chests.length > 0 || engine.stats.battlesWon >= 3)) {
    charmFound = unownedCharms[Math.floor(rng() * unownedCharms.length)];
    save.ownedCharms.push(charmFound);
  }

  const { held, ifLost } = bossSpoils(engine);
  const spoils = outcome === 'defeat' ? ifLost : held;
  save.tomes += spoils.tomes;
  save.ingots += spoils.ingots;

  save.runsCompleted += 1;
  for (const [pair, bosses] of Object.entries(engine.stats.bonds ?? {})) save.bonds[pair] = (save.bonds[pair] ?? 0) + bosses;
  const party = engine.heroes.map((h) => h.id as HeroId);
  let achievements: string[] = [];
  if (party.length) {
    const leader = engine.leaderId ?? party[0];
    save.runs = [{
      at: now.getTime(), outcome, act: Math.min(3, engine.act), party: [leader, ...party.filter((id) => id !== leader)],
      route: engine.path.map(({ kind, rounds }) => ({ kind, rounds })),
      curios: engine.curios.map((c) => c.id), battles: engine.stats.battlesWon, minutes: playedMinutes(engine.stats),
      ...(engine.stats.bossesDefeated.length && { bosses: engine.stats.bossesDefeated.length }),
      ...hardships({ weights: engine.weights, deeps: deepsCleared }),
      ...(day && { daily: true as const })
    }, ...save.runs].slice(0, RUN_HISTORY);
    if (outcome === 'victory' && !day) recordBest(save, leader, { weights: engine.weights, deeps: deepsCleared });
    achievements = earnAchievements(save, { engine, record: save.runs[0] });
  }
  syncClaims(save);
  const claims = save.claims.ready.filter((c) => !waiting.includes(c));
  return { outcome, spoils, claims, chests, newActs, daily, dailyOpened: !wasOpen && dailyOpen(save), charmFound, achievements, opened: openedSince(save, closed).map((a) => a.id) };
}
