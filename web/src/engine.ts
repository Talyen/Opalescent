import { type Lesson, isStory, otherWay, planStory, type StoryChoice, storyFor, type StoryId, storyIds } from './stories';
import { sound } from './audio';
import {
  emptyStatus, fieldEnemies, type HeroId, MAIN_HERO, makeActBoss, makeEncounter, makeFoes, makeHero, PARTY_SLOTS, PROTOTYPE_PARTY, ROSTER, STARTER_ROSTER, strengthen
} from './content';
import { type EnemyKey, PACKS } from './enemies';
import { activeResonances, currentCurio, EVENT_CURIOS, familyOf, REWARDS, rewardById, type Resonance } from './rewards';
import { afflictionById, COWER_CHANCE, NATURES, RESOLVE_MS, type Verdict, virtueById } from './afflictions';
import {
  addCrowdControl, CC_IMMUNITY_TURNS, type DamageType, forgeBonus, halve, leechHeal, remainingDotDamage, resolveHit,
  SEALED_IMMUNITY_TURNS, skipMeter, tickDot
} from './keywordRules';
import { drawWeighted, type Rng, runRng, type SeededRng, seededRng } from './rng';
import { BURDENS, burdenLeft, CHOIR_FATIGUE_ROUND, DEEPS, NO_WAYS, SWORD_TURNS } from './deeps';
import { DAILY_NAME, type DailyPlan } from './daily';
import { type Trial, TRIAL_LINES } from './trial';
import { EMBER_ROADS, type RoadPlan } from './emberRoads';
import { applyTechnique, inSecondForm, joinAbility, type Joined, openJoins, type Technique, TECHNIQUES } from './techniques';
import { sanctumStages, type SanctumPlan, type SanctumRuleId } from './sanctum';
import { type BattleSnapshot, NO_REACH, type PastMove, type Resume, RUN_VERSION, type RunSnapshot } from './runSave';
import { dress } from './look';
import { type Speech, Voices } from './voices';
import { type BondRecord, deepen } from './bonds';
import { KEYWORDS } from './keywords';
import { actName } from './numerals';
import { pixi } from './palette';

import type {
  Ability,
  AbilityKind,
  AppScreen,
  BattleAnimationEvent,
  Combatant,
  Curio,
  BurdenId,
  Deeds,
  DeepId,
  DotStatus,
  Impact,
  EffectTarget,
  EncounterId,
  EventId,
  FloatingTextSpec,
  PhaseBannerEvent,
  Reach,
  ResolveEvent,
  RewardId,
  RunStats,
  RunStop,
  SanityTier,
  StopKind,
  TargetPreview,
  UltimateBannerEvent,
  VFXStyle,
  Ways, StartKey
} from './types';

/** Encounters never field more than three enemies. */
export const MAX_ENEMIES = 3;
/** Index of the middle unit in a row (left-middle when even). */
const middleIndex = (n: number) => Math.floor((n - 1) / 2);

/** Sanity runs 0..SANITY_MAX; at SANITY_LUCID or above a hero is Lucid, below it Frayed, and 0 triggers Resolve. */
export const SANITY_MAX = 10;
export const SANITY_LUCID = 6;
/** At or below this a Frayed hero shows the stronger dread wisps. */
export const SANITY_DIRE = 3;
/** From this round on, every hero loses Sanity each round. */
export const FATIGUE_ROUND = 5;
/** Rounds the Slow Hourglass holds that loss off. */
const HOURGLASS_ROUNDS = 2;
export const VIRTUE_SANITY = 6;
const sanityColor = Number.parseInt(KEYWORDS.sanity.color.slice(1), 16);
/** Block each hero carries into the boss. */
const BOSS_OPENING_BLOCK = 2;
/** Health a Camp's brazier restores to every living hero, alongside Sanity. */
const BRAZIER_HEAL = 3;

/** The Still Font: Sanity each living hero restores, and the Health it costs. */
export const FONT_SANITY = 4;
export const FONT_COST = 2;
/** The Ash Hearth: Health restored, and Sanity lost. */
export const HEARTH_HEAL = 4;
/** An event that gives a curio: Health or Sanity each living hero pays, or one hero pays alone. */
export const CURIO_COST = 3;
export const CURIO_LONE = 6;
/** The Mirror Altar: Sanity restored (and Afflictions calmed), and Health the healthiest hero pays. */
export const ALTAR_SANITY = 3;
export const ALTAR_COST = 2;
/** What one hero pays alone when they spare the others the price. */
export const LONE_HEALTH = 4;
export const LONE_SANITY = 4;
/** The Mirror Altar: Health each hero pays when the whole party gives a reflection. */
export const ALTAR_SHARE = 1;

/** Each event drawn from the common pool asks its price in one of two ways: from the whole party, or from one hero. */
export const EVENT_WAYS = {
  reliquary: { ways: ['shatter', 'pry'], result: 'Crown of Gilded Thorns' },
  font: { ways: ['drink', 'bleed'], result: 'The Font Accepts' },
  hearth: { ways: ['warm', 'stoke'], result: 'The Keepsake Burns' },
  bell: { ways: ['ring', 'toll'], result: 'Salt Ward' },
  altar: { ways: ['gaze', 'share'], result: 'A Reflection Given' },
  cairn: { ways: ['vow', 'lift'], result: 'Cinder Lens' }
} as const satisfies Record<Exclude<EventId, StoryId>, { ways: readonly [string, string]; result: string }>;
type CommonChoice = (typeof EVENT_WAYS)[keyof typeof EVENT_WAYS]['ways'][number];
/** Offers one hero pays for: the healthiest gives Health, the steadiest gives Sanity. */
const LONE_PRICE: Partial<Record<Offering, { health: number } | { sanity: number }>> = {
  gaze: { health: ALTAR_COST }, pry: { health: CURIO_LONE }, bleed: { health: LONE_HEALTH }, lift: { health: CURIO_LONE },
  stoke: { sanity: LONE_SANITY }, toll: { sanity: CURIO_LONE }
};

/** Choices at a Camp. Retreat ends the run. */
export type CampChoice = 'brazier' | 'rations' | 'retreat';
/** Choices at an event. Every event can be left alone. */
export type EventChoice = StoryChoice | CommonChoice | 'leave';
/** Anything a Pick 3 screen can offer. */
export type Offering = RewardId | CampChoice | EventChoice | HeroId | StopKind | BurdenChoice | DescentChoice;
/** Who bears the act boss's burden, nobody, or its rest at the end of the road. */
export type BurdenChoice = `carry:${HeroId}` | 'refuse' | 'rest' | BurdenId | 'both';
/** The way into an act: the road every run knows, or a deeper one. */
export type DescentChoice = 'known' | DeepId;

export function sanityAfterOffer(h: Combatant, offer: Offering) {
  if (h.currentHP <= 0) {
    return offer === 'dressing' || offer === 'rations' ? Math.max(4, h.sanity) : h.sanity;
  }
  if (offer === 'salts') return Math.min(SANITY_MAX, h.sanity + 4);
  if (offer === 'brazier') return h.burden === 'lantern' || h.sleepless ? h.sanity : Math.min(SANITY_MAX, h.sanity + 3);
  if (offer === 'drink') return Math.min(SANITY_MAX, h.sanity + FONT_SANITY + (isFrayed(h) ? 1 : 0));
  if (offer === 'bleed') return Math.min(SANITY_MAX, h.sanity + FONT_SANITY);
  if (offer === 'gaze' || offer === 'share') return Math.min(SANITY_MAX, h.sanity + ALTAR_SANITY);
  if (offer === 'tonic') return Math.min(SANITY_MAX, h.sanity + 2);
  if (offer === 'elite') return Math.min(h.sanity, Math.max(1, h.sanity - 1));
  // Down to 1, but never up: an Afflicted hero already at 0 stays there.
  if (offer === 'shatter' || offer === 'vow') return Math.min(h.sanity, Math.max(1, h.sanity - CURIO_COST));
  if (offer === 'warm') return Math.min(h.sanity, Math.max(1, h.sanity - 2));
  return h.sanity;
}

/** The living hero with the most Health pays at the Mirror Altar. The first in the party wins a tie. */
export function healthiestHero(heroes: Combatant[]): Combatant | undefined {
  return heroes.filter((h) => h.currentHP > 0).reduce<Combatant | undefined>((a, b) => (!a || b.currentHP > a.currentHP ? b : a), undefined);
}

/** The living hero with the most Sanity. The first in the party wins a tie. */
const steadiestHero = (heroes: Combatant[]) =>
  heroes.filter((h) => h.currentHP > 0).reduce<Combatant | undefined>((a, b) => (!a || b.sanity > a.sanity ? b : a), undefined);

/** Who pays alone for an offer, or nobody when the party shares the price. */
export function payerOf(heroes: Combatant[], offer: Offering): Combatant | undefined {
  const price = LONE_PRICE[offer];
  return price && ('health' in price ? healthiestHero(heroes) : steadiestHero(heroes));
}

/** Whether that hero can pay the whole price and go on. An offer nobody pays alone is always open. */
export function canPay(heroes: Combatant[], offer: Offering): boolean {
  const price = LONE_PRICE[offer];
  const payer = payerOf(heroes, offer);
  return !price || (!!payer && ('health' in price ? payer.currentHP > price.health : payer.sanity > price.sanity));
}

/** Health a recruit's arrival restores to every living hero already in the party. */
export const RECRUIT_HEAL = 4;
const isHeroOffer = (offer: Offering) => (ROSTER as readonly string[]).includes(offer);

/** Health and Sanity for a hero once an offer resolves, including what one hero pays alone. */
export function conditionAfterOffer(heroes: Combatant[], h: Combatant, offer: Offering) {
  const price = payerOf(heroes, offer) === h ? LONE_PRICE[offer] : undefined;
  return {
    health: price && 'health' in price ? Math.max(1, h.currentHP - price.health) : healthAfterOffer(h, offer),
    sanity: price && 'sanity' in price ? Math.min(h.sanity, Math.max(1, h.sanity - price.sanity)) : sanityAfterOffer(h, offer)
  };
}

/** Shared by the party strip and the actual recovery, including revivals. */
export function healthAfterOffer(h: Combatant, offer: Offering) {
  if (isHeroOffer(offer)) return h.currentHP > 0 ? Math.min(h.maxHP, h.currentHP + RECRUIT_HEAL) : h.currentHP;
  if (offer === 'dressing') return Math.min(h.maxHP, h.currentHP <= 0 ? 5 : h.currentHP + 3);
  if (offer === 'rations') {
    if (h.currentHP <= 0) return Math.round(h.maxHP * 0.45);
    return Math.min(h.maxHP, h.currentHP + Math.round(h.maxHP * 0.4));
  }
  if (offer === 'brazier' && h.currentHP > 0) return Math.min(h.maxHP, h.currentHP + BRAZIER_HEAL);
  if ((offer === 'warm' || offer === 'stoke') && h.currentHP > 0) return Math.min(h.maxHP, h.currentHP + HEARTH_HEAL);
  if (offer === 'tonic' && h.currentHP > 0) return Math.min(h.maxHP, h.currentHP + 2);
  if (offer === 'drink' && h.currentHP > 0) return Math.max(1, h.currentHP - FONT_COST);
  if (offer === 'share' && h.currentHP > 0) return Math.max(1, h.currentHP - ALTAR_SHARE);
  if (offer === 'ring' && h.currentHP > 0) return Math.max(1, h.currentHP - CURIO_COST);
  return h.currentHP;
}

/** Which of a signature weapon's two passives a hero brings. See `WEAPON_PASSIVES`. */
const weaponPassive = (h: Combatant) => ((h.weaponTier ?? 0) < 1 ? null : h.weaponSecond ? 'second' : 'first');
/** Sanity each hero restores per fallen hero under the Mourning Veil. */
const VEIL_SANITY = 3;
/** Burn the Cinder Lens adds when a hero strikes the enemy struck last. */
const LENS_BURN = 2;
/** Chance the Bloodletter's Hook adds Bleed to a hero's Physical hit. */
const HOOK_BLEED_CHANCE = 0.2;
/** Chance an enemy uses a ready Skill instead of its Basic. */
const ENEMY_SKILL_CHANCE = 0.7;

/** Each act draws its packs from one pool and offers this many forks before its boss. Health is added to every enemy, by the kind of fight. */
export interface ActPlan {
  pool: EncounterId;
  forks: number;
  health: Record<'battle' | 'elite' | 'boss', number>;
}

export const ACTS: readonly ActPlan[] = [
  { pool: 'vigil', forks: 4, health: { battle: 0, elite: 3, boss: 1 } },
  { pool: 'hunt', forks: 5, health: { battle: 1, elite: 4, boss: 8 } },
  { pool: 'procession', forks: 6, health: { battle: 0, elite: 9, boss: 9 } }
];
export const FINAL_ACT = ACTS.length;
/** Forks before the boss of a daily run, which is a single act. */
const DAILY_FORKS = 4;
/** Health each enemy pack member gains by act in a daily run, whose party brings no upgrades and only two curios. */
const DAILY_HEALTH = [-4, -1, 2];

/** Stops in an act, in map order: the opening skirmish, its forks, the boss and the Camp that follows it. */
export function actStopCount(act: number): number {
  return (act === 1 ? 1 : 0) + ACTS[act - 1].forks + 1 + (act < FINAL_ACT ? 1 : 0);
}

/** Stop kinds a fork can offer. */
export type RouteKind = 'battle' | 'elite' | 'event' | 'camp';
const inRouteOrder = (kinds: readonly RouteKind[]) => (['battle', 'elite', 'event', 'camp'] as const).filter((k) => kinds.includes(k));
/** Forks offer this many roads. */
const ROUTE_CHOICES = 2;
/** Events in the order the stream draws them. */
const EVENTS: readonly EventId[] = ['reliquary', 'font', 'hearth', 'bell', 'altar', 'cairn'];
/** What each act's roads hold besides battles: one for each fork. */
export const ACT_ROADS: readonly Readonly<Record<'elite' | 'event' | 'camp', number>>[] = [
  { elite: 2, event: 1, camp: 1 },
  { elite: 3, event: 1, camp: 1 },
  { elite: 3, event: 1, camp: 2 }
];
/** The road a leader's trait adds to every act, and the one it takes the place of. */
const LEADER_ROADS: Partial<Record<HeroId, readonly [RouteKind, RouteKind]>> = {
  hero_flora: ['event', 'elite'],
  hero_bodyguard: ['camp', 'elite'],
  hero_crimson: ['event', 'elite']
};
/** How long an act boss's arrival banner holds before the first turn. */
export const BOSS_ARRIVAL_MS = 1550;
/** Health taken from the opening skirmish's lone minion, so the leader is not mauled before the first recruit. */
export const SKIRMISH_HEALTH = -3;
/** Curated partner pulled from the rift after a new player's first skirmish (Bleed feeds Morrow's Detonate). */
export const FIRST_PARTNER: HeroId = 'hero_crimson';
/** The road where Morrow wakes and fights the first skirmish, keeping one seamless landscape. */
export const FIRST_GROUND = 'assets/bg/bg_saffron_downs.webp';

/** Cards after a battle: one recovery, a form and a join, or more recovery when there is less left to learn. */
const SPOILS_OFFERS = 3;
const FORM_OFFERS: readonly FormOffer[] = ['form', 'form2', 'form3'];
/** How much likelier a curio is once the party holds one of its family. */
const FAMILY_LEAN = 2;
/** Forms offered beside a recovery, before a leader's level adds one. */
const FORMS_SHOWN = 2;
export type FormOffer = 'form' | 'form2' | 'form3' | 'joined';
export const isForm = (id: RewardId): id is FormOffer => id === 'joined' || (FORM_OFFERS as readonly RewardId[]).includes(id);
/** A form on offer: who would learn it, which ability it changes and how, in the words of its card. */
export interface FormOnOffer { hero: Combatant; kind: AbilityKind; name: string; detail: string; /** What the ability will read, or the line a join adds. */ line: string; builds?: string; from?: string }

/** What a battle remembers of what has already been spent, by who or what spent it. */
const SPENT = ['ultCharged', 'locketUsed', 'weaponUsed', 'emberBroochUsed', 'mirrorPinUsed', 'roundFlags', 'reacted'] as const;
/** How much more of one than the other a party must lack before spoils restore only that. */
const SUITED_LEAN = 1.5;

const DOT_ORDER: readonly DotStatus[] = ['burn', 'poison', 'bleed'];
const isDot = (t: DamageType): t is DotStatus => t === 'bleed' || t === 'burn' || t === 'poison';

export function enemySkillCooldown(enemy: Combatant): number {
  return enemy.abilities[1].cooldownTurns! - (enemy.bossPhaseTwo ? 1 : 0);
}

export function getEffectiveSanityTier(c: Combatant): SanityTier {
  if (c.resolveState === 'afflicted' || c.resolveState === 'virtuous') {
    return c.resolveState;
  }
  return c.sanity >= SANITY_LUCID ? 'lucid' : 'frayed';
}

export const isFrayed = (h: Combatant) => getEffectiveSanityTier(h) === 'frayed';
export const hasVirtue = (h: Combatant, id: NonNullable<Combatant['virtue']>) => h.resolveState === 'virtuous' && h.virtue === id;

export const hasAffliction = (c: Combatant, id: NonNullable<Combatant['affliction']>) => c.resolveState === 'afflicted' && c.affliction === id;

/** Flat damage a hero adds to every damaging effect: +1 while Valiant or Wrathful. */
export function resolveBonus(c: Combatant): number {
  return c.isHero && (hasVirtue(c, 'stalwart') || hasAffliction(c, 'wrathful')) ? 1 : 0;
}

/** Extra damage a hero takes from each enemy hit: +1 while Reckless. */
export function afflictionHitPenalty(c: Combatant): number {
  return c.isHero && hasAffliction(c, 'reckless') ? 1 : 0;
}

/** Clears a hero's Affliction (or Virtue) so they can be tested again. */
export function calm(c: Combatant) {
  c.resolveState = 'none';
  c.affliction = undefined;
  c.virtue = undefined;
}

/** Damage a combatant's effect deals before the target's Block and Armor. */
export function outgoingDamage(c: Combatant, amount: number, type: DamageType, frayedDamage = 0): number {
  const cameo = c.charmId === 'blood_cameo' && isFrayed(c) ? 1 : 0;
  return amount + (isFrayed(c) ? frayedDamage : 0) + cameo + resolveBonus(c) + forgeBonus(type, c.status.forge);
}


/** Mutable state an ability or reaction resolves against: the live battle, or a clone for previews. */
interface Resolution {
  heroes: Combatant[];
  enemies: Combatant[];
  floats: FloatingTextSpec[];
  damageDealt: number;
  bossPhaseShift: boolean;
  blocked?: boolean;
  detonated?: boolean;
  bursts?: Map<string, number>;
  assisted?: boolean;
  healed?: boolean;
  /** The hero whose doing this is, for the account at the end of a run. */
  by?: string;
  /** Enemies a weakness pushed back, or would in a preview. */
  delayed?: Set<string>;
  /** The caster's Basic found a weakness and charges their Ultimate, or would in a preview. */
  charges?: boolean;
}

/** Deep copy of plain run data. Far cheaper than `structuredClone`, which dominated long simulations. */
function copyPlain<T>(value: T): T {
  if (Array.isArray(value)) return value.map(copyPlain) as T;
  if (value === null || typeof value !== 'object') return value;
  const copy: Record<string, unknown> = {};
  for (const key in value) copy[key] = copyPlain(value[key]);
  return copy as T;
}

/** A combatant a preview may change. Resolving an ability never edits the abilities, so they are shared. */
const sandboxed = (c: Combatant): Combatant => ({ ...c, status: { ...c.status } });

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface EngineOptions {
  /** Random source for damage variance, resolve checks and enemy targeting. Defaults to Math.random. */
  rng?: Rng;
  /** Seeded pack draws must not shift rewards, targeting or Resolve rolls. */
  packRng?: Rng;
  voiceRng?: Rng;
  /** Pacing between staged steps. Defaults to real timers; the balance sim passes an instant one. */
  delay?: (ms: number) => Promise<void>;
  /** Optional presentation pacing. Static art and headless play keep the default timings. */
  actionMs?: Partial<Record<VFXStyle, number>>;
}

function emptyPreview(targetId: string): TargetPreview {
  return {
    targetId,
    predictedDamage: 0,
    blockSpent: 0,
    predictedHeal: 0,
    predictedShield: 0,
    restoresSanity: false,
    selfCost: 0,
    delays: false,
    charges: false,
    fills: 0,
    skips: null
  };
}

/**
 * The queue after pushing these units back one step together, and who moved. They keep their order among
 * themselves, so delaying two neighbors never swaps them back into place.
 */
export function delayedQueue(queue: readonly string[], ids: ReadonlySet<string>): { queue: string[]; moved: string[] } {
  const next = [...queue];
  const moved: string[] = [];
  for (let i = next.length - 2; i >= 0; i--) {
    if (!ids.has(next[i]) || ids.has(next[i + 1])) continue;
    moved.push(next[i]);
    [next[i], next[i + 1]] = [next[i + 1], next[i]];
  }
  return { queue: next, moved };
}

/** Health a caster pays for an hpCost effect; never drops them below 1 Health. */
export function hpCostOf(hero: Combatant, amount: number): number {
  return Math.min(Math.max(0, hero.currentHP - 1), amount);
}

/** Every place a test can start from. The leader, recruit and result screens need more than an arrival. */
export const TEST_STOPS = [
  'gate', 'skirmish', 'battle', 'elite', 'boss', 'recruit', 'spoils', 'curio', 'burden', 'descent', 'route', 'event', 'camp', 'victory', 'defeat', 'retreat'
] as const;
export type TestStop = (typeof TEST_STOPS)[number];
/** What a test may fix instead of drawing. The leader comes first in the party. */
export interface TestSetup {
  stop: TestStop;
  act: number;
  party: HeroId[];
  foes?: EnemyKey[];
  event?: EventId;
  offers?: RewardId[];
  roads?: RouteKind[];
  /** Fights this act on a deeper road. */
  deep?: DeepId;
  curios?: Curio[];
  /** Percent of each hero's Health, and Sanity from 0 to 10. */
  health?: number;
  sanity?: number;
}

type JumpStop = StopKind | 'spoils' | 'curio' | 'burden' | 'descent' | 'route';

/** Puts a burden on a hero or takes it off. The sword's weight is in their Ultimate, so every cooldown shown is the real one. */
function shoulder(hero: Combatant, burden: BurdenId | undefined) {
  if (hero.burden === burden) return;
  if (hero.burden === 'sword') slowUltimate(hero, -SWORD_TURNS);
  if (burden === 'sword') slowUltimate(hero, SWORD_TURNS);
  hero.burden = burden;
}

function slowUltimate(hero: Combatant, turns: number) {
  const ultimate = hero.abilities.find((a) => a.kind === 'ultimate');
  if (ultimate) {
    ultimate.initialCooldown = (ultimate.initialCooldown ?? 2) + turns;
    ultimate.cooldownTurns = (ultimate.cooldownTurns ?? 4) + turns;
  }
}

const STRUCK: Record<DamageType, Impact> = {
  physical: 'hit', bleed: 'hit', stun: 'blunt', burn: 'fire', freeze: 'frost', poison: 'venom', nature: 'venom', holy: 'light'
};
/** A blow sounds like what it is made of. Heroes carry blades, and most enemies have only claws. */
function impactOf(ability: Ability, hero: boolean): Impact {
  const blow = ability.effects.find((e) => e.type === 'damage');
  if (blow?.type === 'damage') {
    const impact = STRUCK[blow.damageType];
    if (hero && blow.damageType === 'bleed') return 'bleed';
    if (hero || impact !== 'hit') return impact;
    return ability.vfx === 'dreadMist' ? 'dread' : 'claw';
  }
  if (ability.effects.some((e) => e.type === 'heal')) return 'heal';
  if (ability.effects.some((e) => e.type === 'forge')) return 'forge';
  return ability.vfx === 'prismaticMantle' ? 'mantle' : 'support';
}

export class CombatEngine {
  screen: AppScreen = 'title';
  /** The act the party is in, from 1. */
  act = 1;
  /** Heroes available to lead or be recruited in this run. Defaults to the five starter heroes. */
  ownedRoster: HeroId[] = [...STARTER_ROSTER];
  /** The chosen leader for the current run, whose leader trait shapes forks, curios and spoils. */
  leaderId: HeroId | null = null;
  /** The latest point this run can resume from, or null outside a run. Saved by `main.ts`. */
  checkpoint: RunSnapshot | null = null;
  /** Optional hook applied to each hero entering the run (used by Hub permanent upgrades & gear). */
  heroModifier?: (hero: Combatant) => void;
  /** Extra choices the chosen leader brings, fixed for the whole run. */
  leaderReach?: (id: HeroId) => Reach;
  reach: Reach = NO_REACH;
  /** Curios and events not opened yet, asked as a run begins and fixed for the whole run. */
  /** Act bosses each bonded pair has beaten together, so Camp speaks the right line. */
  bonds?: () => BondRecord;
  closedOffers?: () => readonly (RewardId | EventId | DeepId)[];
  closed: readonly (RewardId | EventId | DeepId)[] = [];
  /** What past runs add to the road, asked as a run begins and fixed for the whole run. */
  openWays?: () => Ways;
  ways: Ways = NO_WAYS;
  /** Burdens taken up at the gate. The whole party bears them to the end of the run. */
  weights: BurdenId[] = [];
  /** The deeper road the party took into this act. */
  deep: DeepId | null = null;
  /** The day whose road this is, in a daily run. */
  daily: string | null = null;
  /** The featured hero's trial being fought. One battle, outside any run. */
  trial: Trial | null = null;
  /** The Ember Road being fought. One battle, outside any run. */
  road: RoadPlan | null = null;
  sanctum: SanctumPlan | null = null;
  /** True during a new player's first descent until their first partner joins through the rift. */
  firstRun = false;
  private pairedGift = false;
  lastGround?: string;
  priorLesson?: () => Lesson;
  lesson: Lesson = 'unknown';
  /** Where the dice stood before a daily run borrowed them. */
  private ownDice: [number, number] | null = null;
  /** The Drowned Kings: whether an enemy has risen this battle. */
  private risen = false;
  /** Stops reached this run, in order. The last is the current stop. */
  path: RunStop[] = [];
  /** Forks taken in the current act. */
  forksTaken = 0;
  private visited = new Set<EventId>();
  /** Packs met since the act's pool last refilled, oldest first, so a battle draws one not yet met. */
  private packsMet: string[] = [];
  /** The offer taken on the current Pick 3 screen, once the choice is made. */
  takenOffer: Offering | null = null;
  /** The heading that replaces a Pick 3 screen's title once its choice is made. */
  choiceResult: string | null = null;
  /** Curios held this run, in the order they were claimed. */
  curios: Curio[] = [];
  /** Spoils or curios on offer after a battle. */
  rewardOffers: RewardId[] = [];
  /** Heroes offered as leader or recruit. */
  heroOffers: HeroId[] = [];
  /** Roads offered at a fork. */
  routeOffers: RouteKind[] = [];
  /** The act's forks, laid out as it begins. No choice changes what lies further on, so a party can plan its whole road. */
  roads: RouteKind[][] = [];
  /** The event at the current event stop. */
  hasSeenStory?: (id: EventId) => boolean;
  revisiting = false;
  eventId: EventId = 'reliquary';
  /** Saint's Knucklebone: whether it has spared a hero this battle. */
  private knuckleboneSpent = false;
  /** The enemy the last hero attack struck alone, for the Cinder Lens. */
  private lensFocus: string | null = null;
  /** What enemies have already done this battle, oldest first. Only ever written once a move has landed. */
  pastMoves: PastMove[] = [];
  /** The painting this battle is fought in. The stage draws it, so a resumed battle stands on the same ground. */
  ground: string | null = null;
  /** What a test has fixed for the next arrival. Always empty in play. */
  private fixed: Partial<TestSetup> = {};
  private fixedResolve: Verdict | null = null;

  heroes: Combatant[] = [];
  enemies: Combatant[] = [];
  roundNumber = 1;

  turnQueue: string[] = [];
  activeUnitId: string | null = null;
  selectedAbilityKind: AbilityKind = 'basic';
  selectedTargetId: string | null = null;
  /** Another hero's ready Ultimate, chosen in place of the active hero's ability. Read `caster` instead. */
  private armedId: string | null = null;
  private targetBeforeArming: string | null = null;
  inspectedUnitId: string | null = null;
  activeActionActorId: string | null = null;
  activeActionTargetIds: string[] = [];
  isBusy = false;

  activeUltimateBanner: UltimateBannerEvent | null = null;
  activeResolveEvent: ResolveEvent | null = null;
  activePhaseBanner: PhaseBannerEvent | null = null;
  latestAnimationEvent: BattleAnimationEvent | null = null;
  stats: RunStats = {
    totalRounds: 1,
    battlesWon: 0,
    bossesDefeated: [],
    totalDamageDealt: 0,
    resolveChecks: 0,
    virtues: 0,
    afflictions: 0
  };

  private animCounter = 1;
  private runGeneration = 0;
  private listeners = new Set<() => void>();
  private readonly rng: Rng;
  private readonly packRng: Rng;
  private readonly actionMs: Partial<Record<VFXStyle, number>>;
  private readonly delay: (ms: number) => Promise<void>;

  private voices: Voices;
  speech: Speech | null = null;
  private lastSpeaker = '';
  private reacted = new Set<string>();
  private ultCharged = new Set<string>();
  private locketUsed = new Set<string>();
  /** The act a curio offer was last rerolled in, and how many times. */
  private rerolledAct = 0;
  private rerolls = 0;
  /** The second forms the last battle's spoils offer, for the rest of the run. Each belongs to a different hero when it can. */
  private formOffers: { hero: HeroId; kind: AbilityKind }[] = [];
  /** An ability the last battle's spoils offer to join to what the party already does. */
  private joinedOffer: Joined | null = null;
  /** Optional companion guaranteed in the first recruit offer. */
  swornCompanionId: HeroId | null = null;
  private ashenUsed = false;
  private weaponUsed = new Set<string>();
  private emberBroochUsed = new Set<string>();
  private mirrorPinUsed = new Set<string>();
  private roundFlags = new Set<string>();
  private swiftAttacks = 0;

  setSwornCompanion(id: HeroId | null) {
    this.swornCompanionId = id && this.ownedRoster.includes(id) ? id : null;
    this.emit();
  }

  get sanctumRule(): SanctumRuleId | null {
    return this.sanctum ? sanctumStages()[this.sanctum.stage - 1].ruleId : null;
  }

  private leastSteadyHero(heroes: Combatant[]): Combatant | undefined {
    return heroes
      .filter((h) => h.currentHP > 0 && h.sanity < SANITY_MAX && !hasAffliction(h, 'paranoid'))
      .sort((a, b) => a.sanity - b.sanity)[0];
  }

  private triggerAssist(ctx: Resolution, actor: Combatant, target: Combatant | undefined, amount = 2) {
    if (!target || target.currentHP <= 0) return;
    const helper = ctx.heroes
      .filter((h) => h.id !== actor.id && h.currentHP > 0)
      .sort((a, b) => b.speed - a.speed)[0];
    if (helper) {
      ctx.assisted = true;
      this.creditTo(ctx, helper, () => this.hit(ctx, target, outgoingDamage(helper, amount, 'physical'), 'physical'));
    }
  }

  /** Resolves something as another hero's doing. */
  private creditTo(ctx: Resolution, hero: Combatant, act: () => void) {
    const { by } = ctx;
    ctx.by = hero.id;
    act();
    ctx.by = by;
  }

  /** Adds to what a hero has done this run. Previews never count. */
  private credit(ctx: Resolution, kind: keyof Deeds, amount: number) {
    if (!ctx.by || amount <= 0 || ctx.heroes !== this.heroes) return;
    this.stats.deeds ??= {};
    this.stats.deeds[ctx.by] ??= { damage: 0, healing: 0, block: 0 };
    this.stats.deeds[ctx.by]![kind] += amount;
  }

  get activeResonances(): Resonance[] {
    return activeResonances(this.curios);
  }

  hasResonance(id: Resonance['id']): boolean {
    return this.activeResonances.some((r) => r.id === id);
  }

  get remainingRerolls(): number {
    const each = (this.leaderId === 'hero_duelist' ? 1 : 0) + this.reach.rerolls;
    return Math.max(0, each - (this.rerolledAct === this.act ? this.rerolls : 0));
  }

  get canRerollCurio(): boolean {
    return this.screen === 'curio' && this.choiceResult === null && this.remainingRerolls > 0;
  }

  rerollCurios() {
    if (!this.canRerollCurio) return;
    this.rerolls = this.rerolledAct === this.act ? this.rerolls + 1 : 1;
    this.rerolledAct = this.act;
    this.rewardOffers = this.drawRewardOffers(true);
    this.emit();
  }

  private chargeUltimate(hero: Combatant, turns = 1, oncePerBattle = true) {
    if (hero.currentHP <= 0 || hero.ultimateCooldown <= 0 || hasAffliction(hero, 'despairing')) return;
    if (oncePerBattle && this.ultCharged.has(hero.id)) return;
    if (oncePerBattle) this.ultCharged.add(hero.id);
    hero.ultimateCooldown = Math.max(0, hero.ultimateCooldown - turns);
  }

  /** Moves a combatant forward (negative delta) or backward (positive delta) in this round's queue. */
  private shiftTurn(unitId: string, delta: number) {
    const idx = this.turnQueue.indexOf(unitId);
    if (idx < 0 || delta === 0) return;
    const next = Math.max(0, Math.min(this.turnQueue.length - 1, idx + delta));
    if (next === idx) return;
    this.turnQueue.splice(idx, 1);
    this.turnQueue.splice(next, 0, unitId);
  }

  /** Whether a non-active hero can unleash their Ultimate right now without spending the active hero's turn. */
  canInterruptUltimate(heroId: string): boolean {
    if (this.screen !== 'battle' || !this.isPlayerTurn || this.isBusy || heroId === this.activeUnitId) return false;
    const hero = this.heroes.find((h) => h.id === heroId);
    if (!hero || hero.currentHP <= 0 || hero.ultimateCooldown > 0 || hero.status.skipTurns > 0) return false;
    return hero.abilities.some((a) => a.kind === 'ultimate');
  }

  get interruptReadyHeroes(): Combatant[] {
    return this.heroes.filter((h) => this.canInterruptUltimate(h.id));
  }

  private react(cue: 'fallen' | 'frayed' | 'boss' | 'cured' | 'story', candidates: Combatant[]) {
    if (this.reacted.has(cue)) return;
    const living = candidates.filter(h => h.currentHP > 0);
    const speaker = living.find(h => h.id !== this.lastSpeaker) ?? living[0];
    if (!speaker) return;
    const speech = this.voices.speak(speaker, cue);
    if (!speech) return;
    this.lastSpeaker = speaker.id;
    this.reacted.add(cue);
    this.speech = speech;
  }

  private recover(h: Combatant) {
    if (h.resolveState === 'afflicted') this.react('cured', [h]);
    calm(h);
  }

  /** A hero steady enough to be Lucid leaves their Affliction behind. */
  private settle(h: Combatant) {
    if (h.currentHP > 0 && h.resolveState === 'afflicted' && h.sanity >= SANITY_LUCID) this.recover(h);
  }

  constructor(options: EngineOptions = {}) {
    // Wrapped so tests that spy on Math.random after construction still take effect.
    this.rng = options.rng ?? (() => Math.random());
    this.voices = new Voices(options.voiceRng ?? seededRng(Date.now()));
    this.packRng = options.packRng ?? this.rng;
    this.delay = options.delay ?? sleep;
    this.actionMs = options.actionMs ?? {};
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  private async wait(ms: number, gen: number): Promise<boolean> {
    await this.delay(ms);
    return gen === this.runGeneration;
  }

  /** Curios that have acted since the last were shown. Told only with what they did, so they never run ahead of it. */
  private readonly sprung = new Set<string>();
  /** The curios that last acted, for the flash over the battle. A new object each time. */
  latestCurios: { readonly ids: readonly string[] } | null = null;
  private spring(id: string) { this.sprung.add(id); }
  private showCurios() {
    if (this.sprung.size) this.latestCurios = { ids: [...this.sprung] };
    this.sprung.clear();
  }

  hasCurio(id: string): boolean {
    return this.curios.some((r) => r.id === id);
  }

  /** Forks before the current act's boss. */
  get forks(): number {
    return this.daily ? DAILY_FORKS : ACTS[this.act - 1].forks;
  }

  /** Stops the current act holds, its boss and any Camp after it included. */
  get actStops(): number {
    return this.daily ? this.forks + 1 : actStopCount(this.act);
  }

  /** The stop the run is on. Before the leader's first fight, the skirmish ahead. */
  get currentStop(): RunStop {
    return this.path[this.path.length - 1] ?? { kind: 'skirmish', act: 1 };
  }

  /** Stops reached this run, counted from 1. */
  get stopNumber(): number {
    return this.path.length;
  }

  /** Stops passed in the current act, including the current one. */
  get actStopsReached(): number {
    return this.path.filter((stop) => stop.act === this.act).length;
  }

  get allUnits(): Combatant[] {
    return [...this.heroes, ...this.enemies];
  }

  unitById(id: string): Combatant | undefined {
    return this.heroes.find((h) => h.id === id) ?? this.enemies.find((e) => e.id === id);
  }

  get activeHero(): Combatant | null {
    if (!this.activeUnitId) return null;
    return this.heroes.find((h) => h.id === this.activeUnitId && h.currentHP > 0) ?? null;
  }

  /** The hero whose Ultimate is armed on another hero's turn. */
  get armedHero(): Combatant | null {
    return this.armedId && this.canInterruptUltimate(this.armedId) ? this.heroes.find((h) => h.id === this.armedId) ?? null : null;
  }

  /** Who will act when the player confirms: the active hero, or whoever has an Ultimate armed. */
  get caster(): Combatant | null {
    return this.armedHero ?? this.activeHero;
  }

  get selectedAbility(): Ability | null {
    const kind = this.armedHero ? 'ultimate' : this.selectedAbilityKind;
    return this.caster?.abilities.find((a) => a.kind === kind) ?? null;
  }

  // A reaction changes the performer, but the enemy still owns the turn.
  get inEnemySequence(): boolean {
    return this.screen === 'battle' && this.activeActionActorId !== null &&
      this.enemies.some(enemy => enemy.id === this.activeUnitId);
  }

  get isPlayerTurn(): boolean {
    return (
      this.screen === 'battle' &&
      this.activeHero !== null &&
      !this.isBusy &&
      this.activeResolveEvent === null &&
      this.activeUltimateBanner === null &&
      this.activePhaseBanner === null
    );
  }

  get turnOrderPreview(): string[] {
    const aliveIds = new Set(this.allUnits.filter((u) => u.currentHP > 0).map((u) => u.id));
    const list: string[] = [];
    if (this.activeUnitId && aliveIds.has(this.activeUnitId)) {
      list.push(this.activeUnitId);
    }
    for (const id of this.turnQueue) {
      if (aliveIds.has(id)) list.push(id);
    }
    const nextRound = this.allUnits
      .filter((u) => u.currentHP > 0)
      .sort((a, b) => b.speed - a.speed)
      .map((u) => u.id);
    for (const id of nextRound) {
      if (list.length >= 6) break;
      list.push(id);
    }
    return list.slice(0, 6);
  }

  get highlightedTargetIds(): Set<string> {
    const ability = this.selectedAbility;
    if (!ability) return new Set();
    switch (ability.targetScope) {
      case 'self': return new Set(this.caster ? [this.caster.id] : []);
      case 'singleEnemy': {
        const cur = this.enemies.find((e) => e.id === this.selectedTargetId && e.currentHP > 0);
        if (cur) return new Set([cur.id]);
        const first = this.enemies.find((e) => e.currentHP > 0);
        return first ? new Set([first.id]) : new Set();
      }
      case 'allEnemies':
        return new Set(this.enemies.filter((e) => e.currentHP > 0).map((e) => e.id));
      case 'singleAlly': {
        const cur = this.heroes.find((h) => h.id === this.selectedTargetId && h.currentHP > 0);
        if (cur) return new Set([cur.id]);
        const lowest = [...this.heroes]
          .filter((h) => h.currentHP > 0)
          .sort((a, b) => a.currentHP / a.maxHP - b.currentHP / b.maxHP)[0];
        return lowest ? new Set([lowest.id]) : new Set();
      }
      case 'allAllies':
        return new Set(this.heroes.filter((h) => h.currentHP > 0).map((h) => h.id));
    }
  }

  get primaryTargetEnemyId(): string | null {
    const ability = this.selectedAbility;
    if (!ability) return null;
    if (ability.targetScope === 'self' || ability.targetScope === 'singleAlly' || ability.targetScope === 'allAllies') return null;
    const cur = this.enemies.find((e) => e.id === this.selectedTargetId && e.currentHP > 0);
    if (cur) return cur.id;
    const alive = this.enemies.filter((e) => e.currentHP > 0);
    if (!alive.length) return null;
    const multi = ability.targetScope === 'allEnemies';
    return (multi ? alive[middleIndex(alive.length)] : alive[0]).id;
  }

  /** Predicted outcomes, found by resolving the selected ability against a copy of the battle. */
  get targetPreviews(): Map<string, TargetPreview> {
    return this.previewFor([...this.highlightedTargetIds], this.primaryTargetEnemyId);
  }

  /**
   * What the selected single-target ability would do to another valid target, without
   * retargeting: lets the player compare targets by hovering them. Null when `id` is
   * already the target or the ability cannot single it out.
   */
  previewAgainst(id: string): TargetPreview | null {
    const ability = this.selectedAbility;
    const u = this.unitById(id);
    if (!ability || !u || u.currentHP <= 0 || this.highlightedTargetIds.has(id)) return null;
    const fits = ability.targetScope === 'singleEnemy' ? !u.isHero : ability.targetScope === 'singleAlly' && u.isHero;
    if (!fits) return null;
    return this.previewFor([id], u.isHero ? null : id).get(id) ?? null;
  }

  private previewFor(targets: string[], primary: string | null): Map<string, TargetPreview> {
    const map = new Map<string, TargetPreview>();
    const { caster: acting, selectedAbility: ability } = this;
    if (!this.isPlayerTurn || !acting || !ability) return map;
    const sandbox: Resolution = {
      heroes: this.heroes.map(sandboxed),
      enemies: this.enemies.map(sandboxed),
      bursts: new Map(),
      floats: [],
      damageDealt: 0,
      bossPhaseShift: false
    };
    const caster = sandbox.heroes.find((h) => h.id === acting.id)!;
    this.applyAbility(sandbox, caster, ability, targets, primary);

    const before = new Map(this.allUnits.map((u) => [u.id, u]));
    for (const after of [...sandbox.heroes, ...sandbox.enemies]) {
      const u = before.get(after.id)!;
      if (u.currentHP <= 0) continue;
      const p = emptyPreview(u.id);
      const hpDelta = after.currentHP - u.currentHP;
      const blockDelta = after.shield - u.shield;
      if (!u.isHero) {
        p.blockSpent = Math.max(0, -blockDelta);
        p.predictedDamage = Math.max(0, -hpDelta) + p.blockSpent;
        const burst = sandbox.bursts?.get(u.id);
        if (burst) p.burstDamage = burst;
        p.delays = after.currentHP > 0 && !!sandbox.delayed?.has(u.id);
        if (after.currentHP > 0) {
          p.skips = after.status.skipTurns > u.status.skipTurns ? after.skipCause ?? null : null;
          p.fills = Math.max(0, after.status.skipBuildup - u.status.skipBuildup);
        }
      } else {
        if (hpDelta > 0) p.predictedHeal = hpDelta;
        else if (hpDelta < 0) p.selfCost = -hpDelta;
        if (blockDelta > 0) p.predictedShield = blockDelta;
        p.restoresSanity = after.sanity > u.sanity;
        p.charges = u.id === caster.id && !!sandbox.charges;
      }
      const touched =
        targets.includes(u.id) || u.id === caster.id || p.predictedDamage || p.predictedHeal || p.selfCost || p.predictedShield || p.restoresSanity;
      if (touched) map.set(u.id, p);
    }
    return map;
  }

  private resetBattleCooldowns(boss: boolean) {
    this.risen = false;
    this.ultCharged.clear();
    this.locketUsed.clear();
    this.weaponUsed.clear();
    this.emberBroochUsed.clear();
    this.mirrorPinUsed.clear();
    this.roundFlags.clear();
    this.swiftAttacks = 0;
    this.ashenUsed = false;
    const crown = this.hasCurio('crown_gilded_thorns');
    const saltWard = this.hasCurio('salt_ward');
    this.sprung.clear();
    if (crown) this.spring('crown_gilded_thorns');
    if (saltWard) this.spring('salt_ward');
    this.showCurios();
    this.knuckleboneSpent = false;
    this.lensFocus = null;
    this.pastMoves = [];
    for (const h of this.heroes) {
      const skill = h.abilities.find((a) => a.kind === 'skill');
      const ult = h.abilities.find((a) => a.kind === 'ultimate');
      const bonus = h.battleStartBonus;
      const start = (key: StartKey, unit = h) =>
        (unit.battleStartBonus?.[key] ?? 0) + (boss ? unit.battleStartBonus?.boss?.[key] ?? 0 : 0);
      h.riposte = false;
      // Statuses never carry between battles. Curios and permanent equipment apply Battle Start stacks here.
      h.status = {
        ...emptyStatus(),
        forge: start('forge'),
        armor: start('armor'),
        // The Crown sits on one head. On three it won more runs than every other curio together.
        thorns: (crown && h.id === (this.leaderId ?? this.heroes[0].id) ? 2 : 0) + start('thorns')
      };
      // A boss's opening Block is a floor for what a hero always brings. What they bring only for a boss goes on top.
      const block = (saltWard ? 2 : 0) + (bonus?.block ?? 0);
      h.shield = h.currentHP <= 0 ? 0 : boss ? Math.max(block, BOSS_OPENING_BLOCK) + (bonus?.boss?.block ?? 0) : block;
      if (h.currentHP > 0) {
        const given = hasAffliction(h, 'paranoid') ? 0 : this.heroes
          .filter((ally) => ally !== h && ally.currentHP > 0)
          .reduce((sum, ally) => sum + start('othersSanity', ally), 0);
        h.currentHP = Math.min(h.maxHP, h.currentHP + start('heal'));
        h.sanity = Math.min(SANITY_MAX, h.sanity + start('sanity') + given);
      }
      h.skillCooldown = skill?.initialCooldown ?? 0;
      // Never usable immediately on turn 1
      h.ultimateCooldown = Math.max(1, ult?.initialCooldown ?? 2);
    }
    // Felt leader signatures applied at Battle Start.
    const leader = this.heroes.find((h) => h.id === this.leaderId && h.currentHP > 0);
    if (leader) {
      if (this.leaderId === 'hero_bodyguard') {
        for (const h of this.heroes) if (h.currentHP > 0) h.shield += h === leader ? 2 : 1;
      } else if (this.leaderId === 'hero_ysabel') {
        for (const h of this.heroes) if (h.currentHP > 0) h.status.thorns += 1;
      } else if (this.leaderId === 'hero_flora') {
        for (const e of this.enemies) e.status.burn += 2;
      } else if (this.leaderId === 'hero_melanthe') {
        const front = this.enemies.find((e) => e.slotIndex === 1 && e.currentHP > 0) ?? this.enemies.find((e) => e.currentHP > 0);
        if (front) front.status.skipBuildup += 1;
      } else if (this.leaderId === 'hero_ondine') {
        const weary = this.heroes.filter((h) => h.currentHP > 0 && h.sanity < SANITY_MAX).sort((a, b) => a.sanity - b.sanity)[0];
        if (weary) weary.sanity = Math.min(SANITY_MAX, weary.sanity + 1);
      }
    }
  }

  openCollections() {
    this.clearScreen();
    this.screen = 'collections';
    this.emit();
  }

  /** Opens the Hub between runs for roster, equipment and banners. */
  openHub() {
    this.clearScreen();
    this.screen = 'hub';
    this.emit();
  }

  /** Opens the choice between ways to play. */
  openModes() {
    this.clearScreen();
    this.heroes = [];
    this.screen = 'modes';
    this.emit();
  }

  /** Begins the day's run at its first fork, with the party, curios and dice everyone gets. */
  startDaily(plan: DailyPlan) {
    this.resetRun();
    this.daily = plan.day;
    this.act = plan.act;
    this.heroes = plan.party.map((id, i) => makeHero(id, PARTY_SLOTS[i])).sort((a, b) => a.slotIndex - b.slotIndex);
    this.leaderId = plan.party[0];
    this.curios = [...plan.curios];
    this.closed = plan.closed;
    if ('position' in this.rng && 'position' in this.packRng) {
      const [rng, packRng] = [this.rng as SeededRng, this.packRng as SeededRng];
      this.ownDice ??= [rng.position, packRng.position];
      const dice = runRng(plan.seed);
      [rng.position, packRng.position] = [dice.rng.position, dice.packRng.position];
    }
    this.proceed();
  }

  /** Begins the featured hero's trial. Nothing it does is saved as a run. */
  startTrial(trial: Trial) {
    this.resetRun();
    this.trial = trial;
    this.heroes = trial.party.map((id, i) => makeHero(id, PARTY_SLOTS[i])).sort((a, b) => a.slotIndex - b.slotIndex);
    this.leaderId = trial.hero;
    this.enterStop('battle');
    const line = TRIAL_LINES[trial.hero];
    if (line) {
      this.speech = { hero: trial.hero, name: makeHero(trial.hero, 0).name, text: line, cue: 'story' };
      this.emit();
    }
  }

  /** Opens the choice of an Ember Road. */
  openRoads() {
    this.clearScreen();
    this.heroes = [];
    this.screen = 'roads';
    this.emit();
  }

  /** Begins an Ember Road with the chosen party and everything they have bought. Nothing it does is saved as a run. */
  startRoad(road: RoadPlan) {
    this.resetRun();
    this.road = { ...road, party: [...road.party] };
    this.act = road.tier;
    this.heroes = road.party.map((id, i) => {
      const hero = makeHero(id, PARTY_SLOTS[i]);
      this.heroModifier?.(hero);
      return hero;
    }).sort((a, b) => a.slotIndex - b.slotIndex);
    this.leaderId = road.party[0];
    this.enterStop('battle');
  }

  /** Opens The Sanctum fixed-party endgame gauntlet. */
  openSanctum() {
    this.clearScreen();
    this.heroes = [];
    this.screen = 'sanctum';
    this.emit();
  }

  /** Begins a Sanctum stage with the chosen 3-hero squad at full strength. */
  startSanctum(plan: SanctumPlan) {
    this.resetRun();
    this.sanctum = { ...plan, party: [...plan.party] };
    this.act = plan.stage;
    this.heroes = plan.party.map((id, i) => {
      const hero = makeHero(id, PARTY_SLOTS[i]);
      this.heroModifier?.(hero);
      return hero;
    }).sort((a, b) => a.slotIndex - b.slotIndex);
    this.leaderId = plan.party[0];
    this.enterStop('battle');
  }

  /** A single battle that belongs to no run. */
  get outing() { return this.trial !== null || this.road !== null || this.sanctum !== null; }

  /** Begins a run at the choice of a leader. */
  startNewRun() {
    this.resetRun();
    // Dice left over from a daily run would be everyone's.
    if (this.ownDice) [(this.rng as SeededRng).position, (this.packRng as SeededRng).position] = this.ownDice;
    this.ownDice = null;
    this.heroOffers = [...this.ownedRoster];
    this.screen = 'leader';
    this.emit();
  }

  /** Begins a new player's first descent directly with Morrow on the road, skipping Choose a Leader. */
  startFirstRun(pairedGift = false) {
    this.resetRun();
    if (this.ownDice) [(this.rng as SeededRng).position, (this.packRng as SeededRng).position] = this.ownDice;
    this.ownDice = null;
    this.firstRun = true;
    this.pairedGift = pairedGift;
    this.lastGround = FIRST_GROUND;
    this.leaderId = MAIN_HERO;
    this.reach = this.leaderReach?.(MAIN_HERO) ?? NO_REACH;
    this.closed = this.closedOffers?.() ?? [];
    this.ways = this.openWays?.() ?? NO_WAYS;
    const hero = makeHero(MAIN_HERO, PARTY_SLOTS[0]);
    this.heroModifier?.(hero);
    this.heroes = [hero];
    this.mark({ stop: 'skirmish' });
    this.enterStop('skirmish');
  }

  /**
   * Debug and test entry: the full prototype party at a stop of the given act, skipping the leader and recruits.
   * `spoils` and `route` open those screens as if the party had just won a battle.
   */
  startWithParty(kind: JumpStop = 'battle', act = 1, prepare?: (heroes: Combatant[]) => void) {
    this.resetRun();
    // The three heroes keep their prototype places: Oriel left, Vespera front, Rook right.
    this.heroes = PROTOTYPE_PARTY.map((id, i) => makeHero(id, i));
    this.leaderId = 'hero_duelist';
    prepare?.(this.heroes);
    this.act = act;
    this.jumpTo(kind);
  }

  /**
   * Debug and test entry: moves the current party and curios to a stop of the current act.
   * `spoils`, `curio` and `route` open those screens as if the party had just won a battle.
   */
  jumpTo(kind: JumpStop) {
    this.forksTaken = kind === 'boss' ? this.forks : Math.min(this.forksTaken, this.forks - 1);
    if (kind === 'spoils' || kind === 'curio') {
      this.path.push({ kind: 'battle', act: this.act });
      this.showReward(kind === 'curio' ? 'curio' : 'reward');
    } else if (kind === 'burden') {
      this.path.push({ kind: 'boss', act: this.act });
      this.ways = { burden: true, deeps: [] };
      // The Drowned Kings lead to the lantern. Any other road past Act I ends with the sword laid down.
      if (this.act > 1 && !this.bearer && !this.burdenLeft) shoulder(this.heroes[0], 'sword');
      this.showBurden();
    } else if (kind === 'descent') {
      const all = Object.keys(DEEPS) as DeepId[];
      this.ways = { ...this.ways, deeps: all };
      if (!this.deepRoads.length) this.act = DEEPS[all[0]].act;
      this.deep = null;
      this.path.push({ kind: 'camp', act: this.act - 1 });
      this.showDescent();
    } else if (kind === 'route') {
      this.path.push({ kind: 'battle', act: this.act });
      this.showRoute();
    } else {
      this.enterStop(kind);
    }
  }

  /** Debug entry: a chosen party, meeting exactly what the setup names. Permanent upgrades apply. */
  startTest(setup: TestSetup) {
    const { stop, act, party } = setup;
    this.resetRun();
    // A recruit needs an empty place to stand in.
    this.heroes = party.slice(0, stop === 'gate' ? 1 : stop === 'recruit' ? 2 : 3).map((id, i) => {
      const hero = makeHero(id, PARTY_SLOTS[i]);
      this.heroModifier?.(hero);
      if (setup.health !== undefined) hero.currentHP = Math.max(1, Math.round(hero.maxHP * setup.health / 100));
      if (setup.sanity !== undefined) hero.sanity = setup.sanity;
      return hero;
    }).sort((a, b) => a.slotIndex - b.slotIndex);
    this.leaderId = party[0];
    this.act = act;
    this.curios = [...(setup.curios ?? [])];
    this.deep = setup.deep ?? null;
    this.fixed = setup;
    if (stop === 'gate') {
      this.ways = { burden: true, deeps: Object.keys(DEEPS) as DeepId[] };
      this.showBurden();
    } else if (stop === 'recruit') {
      this.path.push({ kind: 'skirmish', act });
      this.showRecruit();
    } else if (stop === 'victory' || stop === 'defeat' || stop === 'retreat') {
      this.clearScreen();
      const cleared = stop === 'victory' ? act : act - 1;
      this.stats.bossesDefeated = Array.from({ length: cleared }, (_, i) => i + 1);
      this.stats.battlesWon = act * 4;
      this.stats.playedMs = act * 12 * 60_000;
      this.stats.deeds = Object.fromEntries(this.heroes.map((h, i) => [h.id, { damage: act * (118 - 31 * i), healing: act * 22 * i, block: act * (34 - 12 * i) }]));
      this.path.push({ kind: 'skirmish', act: 1 }, { kind: stop === 'victory' ? 'boss' : 'battle', act });
      if (stop === 'defeat') {
        for (const h of this.heroes) h.currentHP = 0;
        this.stats.lastFall = { name: this.heroes.at(-1)!.name, round: 6, cause: KEYWORDS.burn.label };
      }
      this.screen = stop;
      this.emit();
    } else this.jumpTo(stop);
    this.fixed = {};
  }

  /** Debug entry: changes the party or the enemies between actions, then carries on from what is left standing. */
  tinker(change: (engine: CombatEngine) => void): boolean {
    if (this.screen === 'battle' && !this.isPlayerTurn) return false;
    change(this);
    if (this.screen !== 'battle') {
      this.emit();
      return true;
    }
    const over = [this.heroes, this.enemies].some((side) => side.every((u) => u.currentHP <= 0));
    if (over || !this.activeHero) {
      void this.advanceToNextTurn(this.runGeneration);
      return true;
    }
    const target = this.selectedTargetId ? this.unitById(this.selectedTargetId) : undefined;
    if (!target || target.currentHP <= 0) this.autoSelectDefaultTarget(this.activeHero, this.selectedAbilityKind);
    this.emit();
    return true;
  }

  /** Debug entry: ends the battle now, whoever is acting. What follows is what a real ending brings. */
  endBattle(won: boolean) {
    if (this.screen !== 'battle') return;
    this.runGeneration += 1;
    this.activeUltimateBanner = null;
    this.activeResolveEvent = null;
    this.activePhaseBanner = null;
    this.activeActionActorId = null;
    this.activeActionTargetIds = [];
    this.isBusy = false;
    for (const u of won ? this.enemies : this.heroes) u.currentHP = 0;
    void this.advanceToNextTurn(this.runGeneration);
  }

  /** Debug entry: one hero's Resolve is tested now, with the verdict already known. */
  async testResolve(id: string, verdict: Verdict) {
    const hero = this.heroes.find((h) => h.id === id && h.currentHP > 0);
    if (!hero || !this.isPlayerTurn) return;
    calm(hero);
    hero.sanity = 0;
    this.fixedResolve = verdict;
    this.isBusy = true;
    const settled = await this.processResolveQueue([hero], this.runGeneration);
    this.fixedResolve = null;
    if (!settled) return;
    this.isBusy = false;
    this.emit();
  }

  // ---------- Saving and resuming ----------

  /**
   * Records a battle as it stands: between turns, or with `acting` waiting to act. Enemies choose only as they act, so
   * nothing here says what one will do, and leaving cannot undo a move already seen.
   */
  private markBattle(acting: string | null) {
    if (this.outing) return;
    this.mark('battle', {
      enemies: this.enemies,
      turnQueue: this.turnQueue,
      round: this.roundNumber,
      acting,
      spent: Object.fromEntries(SPENT.map((key) => [key, [...this[key]]])),
      knucklebone: this.knuckleboneSpent,
      ashen: this.ashenUsed,
      risen: this.risen,
      attacks: this.swiftAttacks,
      lens: this.lensFocus,
      pastMoves: this.pastMoves,
      ground: this.ground
    });
  }

  /** Takes a battle up where it was left. */
  private resumeBattle(battle: BattleSnapshot) {
    this.clearScreen();
    this.enemies = battle.enemies;
    this.turnQueue = battle.turnQueue;
    this.roundNumber = battle.round;
    for (const key of SPENT) this[key] = new Set(battle.spent[key] ?? []);
    this.knuckleboneSpent = battle.knucklebone;
    this.ashenUsed = battle.ashen;
    this.risen = battle.risen;
    this.swiftAttacks = battle.attacks;
    this.lensFocus = battle.lens;
    this.pastMoves = battle.pastMoves;
    this.ground = battle.ground;
    this.screen = 'battle';
    const hero = battle.acting ? this.heroes.find((h) => h.id === battle.acting && h.currentHP > 0) : undefined;
    if (!hero) {
      void this.advanceToNextTurn(this.runGeneration);
      return;
    }
    this.activeUnitId = hero.id;
    this.selectedAbilityKind = 'basic';
    this.autoSelectDefaultTarget(hero, 'basic');
    this.emit();
  }

  /** The stage has chosen where this battle is fought. */
  setGround(path: string) {
    this.lastGround = path;
    this.ground = path;
    if (this.checkpoint?.battle) this.checkpoint.battle.ground = path;
  }

  /** Records everything a run carries between stops, with the step that comes next. */
  private mark(resume: Resume, battle?: BattleSnapshot) {
    const position = (rng: Rng) => (rng as Partial<SeededRng>).position ?? null;
    this.checkpoint = copyPlain({
      version: RUN_VERSION,
      resume,
      act: this.act,
      leaderId: this.leaderId,
      path: this.path,
      forksTaken: this.forksTaken,
      visited: [...this.visited],
      roads: this.roads,
      packsMet: this.packsMet,
      curios: this.curios,
      reach: this.reach,
      closed: [...this.closed],
      ways: this.ways,
      weights: this.weights,
      deep: this.deep,
      daily: this.daily,
      rerolledAct: this.rerolledAct,
      rerolls: this.rerolls,
      swornCompanionId: this.swornCompanionId,
      ...(this.firstRun && { firstRun: true }),
      ...(this.pairedGift && { pairedGift: true }),
      ...(this.lastGround && { lastGround: this.lastGround }),
      lesson: this.lesson,
      heroes: this.heroes,
      stats: this.stats,
      rng: position(this.rng),
      packRng: position(this.packRng),
      ...(battle && { battle })
    });
  }

  /** Restores a saved run and replays the step it was saved before. The same dice fall the same way. */
  resumeRun(run: RunSnapshot) {
    const saved = this.restore(run);
    const { resume } = saved;
    if (resume === 'proceed') this.proceed();
    else if (resume === 'won') this.afterBattle();
    else if (resume === 'route') this.showRoute();
    else if (resume === 'gate') this.showBurden();
    else if (resume === 'battle') this.resumeBattle(saved.battle!);
    else this.enterStop(resume.stop, saved.revisiting, saved.lesson);
  }

  /** Ends the current run, or a saved one, where it stands. It keeps what it has earned, as a Retreat does, unless it walks out of a battle. */
  abandonRun(run?: RunSnapshot) {
    const fled = run ? !!run.battle : this.screen === 'battle';
    if (run) this.restore(run);
    this.clearScreen();
    this.checkpoint = null;
    this.screen = fled ? 'defeat' : 'retreat';
    this.emit();
  }

  private restore(run: RunSnapshot): RunSnapshot {
    const saved = structuredClone(run);
    this.resetRun();
    this.act = saved.act;
    this.lastGround = saved.battle?.ground ?? saved.lastGround;
    this.pairedGift = !!saved.pairedGift;
    this.lesson = saved.lesson ?? 'unknown';
    this.leaderId = saved.leaderId;
    this.path = saved.path;
    this.forksTaken = saved.forksTaken;
    this.visited = new Set(saved.visited);
    // A run saved before roads were fixed kept every kind of stop in order. The first two still make a fork.
    this.roads = (saved.roads ?? []).map((fork) => inRouteOrder(fork.slice(0, ROUTE_CHOICES)));
    this.packsMet = saved.packsMet;
    this.curios = saved.curios.map(currentCurio);
    this.reach = saved.reach;
    this.closed = saved.closed;
    this.ways = saved.ways;
    this.weights = saved.weights ?? [];
    this.deep = saved.deep;
    this.daily = saved.daily;
    this.rerolledAct = saved.rerolledAct ?? 0;
    this.rerolls = saved.rerolls ?? 0;
    this.swornCompanionId = saved.swornCompanionId ?? null;
    this.firstRun = !!saved.firstRun && saved.heroes.length === 1;
    this.heroes = saved.heroes.map(dress);
    this.stats = saved.stats;
    // A daily run resumed after a reload still borrows the dice, and a run of the player's own brings its own back.
    if (!saved.daily) this.ownDice = null;
    else if ('position' in this.rng && 'position' in this.packRng) this.ownDice ??= [(this.rng as SeededRng).position, (this.packRng as SeededRng).position];
    if (saved.rng !== null && 'position' in this.rng) (this.rng as SeededRng).position = saved.rng;
    if (saved.packRng !== null && 'position' in this.packRng) (this.packRng as SeededRng).position = saved.packRng;
    this.checkpoint = run;
    return saved;
  }

  private resetRun() {
    this.lastGround = undefined;
    this.pairedGift = false;
    this.lesson = 'unknown';
    this.checkpoint = null;
    this.voices.reset();
    this.lastSpeaker = '';
    this.speech = null;
    this.reacted.clear();
    this.runGeneration += 1;
    this.heroes = [];
    this.enemies = [];
    this.leaderId = null;
    this.reach = NO_REACH;
    this.closed = [];
    this.ways = NO_WAYS;
    this.deep = null;
    this.daily = null;
    this.formOffers = [];
    this.joinedOffer = null;
    this.weights = [];
    this.rerolledAct = 0;
    this.rerolls = 0;
    this.swornCompanionId = null;
    this.firstRun = false;
    this.trial = null;
    this.road = null;
    this.sanctum = null;
    this.act = 1;
    this.path = [];
    this.forksTaken = 0;
    this.visited.clear();
    this.packsMet = [];
    this.curios = [];
    this.takenOffer = null;
    this.choiceResult = null;
    this.rewardOffers = [];
    this.heroOffers = [];
    this.routeOffers = [];
    this.roads = [];
    this.pastMoves = [];
    this.ground = null;
    this.activeUnitId = null;
    this.armedId = null;
    this.latestAnimationEvent = null;
    this.stats = {
      // Each battle counts its first round.
      totalRounds: 0,
      battlesWon: 0,
      bossesDefeated: [],
      totalDamageDealt: 0,
      resolveChecks: 0,
      virtues: 0,
      afflictions: 0
    };
  }

  /** Leaves the run for the title. Cancels any turn still resolving, so it cannot move the run on. */
  returnToTitle() {
    this.runGeneration += 1;
    this.isBusy = false;
    this.activeUnitId = null;
    this.armedId = null;
    this.activeActionActorId = null;
    this.activeActionTargetIds = [];
    this.activeUltimateBanner = null;
    this.activeResolveEvent = null;
    this.activePhaseBanner = null;
    this.inspectedUnitId = null;
    this.screen = 'title';
    this.emit();
  }

  /** Clears the last screen's choice and any battle presentation before the next screen. */
  private clearScreen() {
    this.speech = null;
    this.ground = null;
    this.reacted.clear();
    this.runGeneration += 1;
    this.activeUltimateBanner = null;
    this.activeResolveEvent = null;
    this.activePhaseBanner = null;
    this.inspectedUnitId = null;
    this.activeActionActorId = null;
    this.activeActionTargetIds = [];
    this.isBusy = false;
    this.activeUnitId = null;
    this.armedId = null;
    this.takenOffer = null;
    this.choiceResult = null;
  }

  /** Arrives at a stop of the current act. */
  private enterStop(kind: StopKind, revisiting?: boolean, lesson?: Lesson) {
    this.clearScreen();
    this.mark({ stop: kind });
    this.path.push({ kind, act: this.act });
    if (kind === 'event') {
      this.eventId = this.fixed.event ?? this.drawEvent();
      this.revisiting = revisiting ?? this.hasSeenStory?.(this.eventId) ?? false;
      if (this.eventId === 'challenge') this.lesson = lesson ?? this.priorLesson?.() ?? 'unknown';
      if (this.checkpoint) {
        this.checkpoint.revisiting = this.revisiting;
        this.checkpoint.lesson = this.lesson;
      }
      this.visited.add(this.eventId);
      if (isStory(this.eventId)) {
        const lead = storyFor(this.eventId).hero;
        this.react('story', this.heroes.filter(h => h.id === lead));
      }
      this.screen = 'event';
      this.emit();
      return;
    }
    if (kind === 'camp') {
      this.speech = this.voices.speakPair(this.heroes, this.bonds?.());
      if (this.visited.has('challenge') && this.lesson !== 'unknown' && this.lesson !== 'pass'
          && ['hero_bodyguard', 'hero_duelist'].every(id => this.heroes.some(h => h.id === id && h.currentHP > 0))) {
        this.speech = { hero: 'hero_bodyguard', name: 'Rook', cue: 'camp', text: this.lesson === 'teach'
          ? 'You taught her where you drop your shoulder, Oriel. She remembered.'
          : 'She held that salute till you were out of sight.' };
      }
      this.screen = 'camp';
      this.emit();
      return;
    }
    const pool = this.deep ? DEEPS[this.deep].pool : ACTS[this.act - 1].pool;
    const health = kind === 'skirmish' ? SKIRMISH_HEALTH : this.daily ? (kind === 'boss' ? 0 : DAILY_HEALTH[this.act - 1]) : ACTS[this.act - 1].health[kind];
    const { foes } = this.fixed;
    if (this.firstRun && kind === 'skirmish') this.ground = FIRST_GROUND;
    const enemies =
      this.sanctum ? this.sanctumFoes(this.sanctum)
      : this.road ? this.roadFoes(this.road)
      : foes ? makeFoes(foes, health)
      : this.firstRun && kind === 'skirmish' ? makeFoes(['coalhorn'], health)
      : kind === 'boss' ? strengthen(makeActBoss(this.act, this.heroes.length, this.packRng(), this.deep), health)
      : makeEncounter(pool, this.nextPackRoll(pool), kind === 'elite', this.heroes.length, health);
    // Never outnumbered: no more enemies than living heroes, and never more than three.
    this.enemies = foes ? enemies : fieldEnemies(enemies, this.heroes.filter((h) => h.currentHP > 0).length, MAX_ENEMIES);
    this.currentStop.foes = this.enemies.map((e) => e.name);
    this.roundNumber = 1;
    this.stats.totalRounds += 1;
    this.resetBattleCooldowns(kind === 'boss');
    this.screen = 'battle';
    this.rebuildTurnQueue();
    if (kind === 'boss') void this.announceBoss(this.runGeneration);
    else void this.advanceToNextTurn(this.runGeneration);
  }

  private roadFoes({ id, tier }: RoadPlan) {
    const { packs, health } = EMBER_ROADS[id];
    const pool = packs[tier - 1];
    return makeFoes(pool[Math.floor(this.packRng() * pool.length)], health[tier - 1]);
  }

  private sanctumFoes({ stage }: SanctumPlan) {
    const def = sanctumStages()[stage - 1];
    return makeFoes(def.foes, def.health);
  }

  /** An act boss names itself before the first turn, on the same banner as its second phase. */
  private async announceBoss(gen: number) {
    const boss = this.enemies.find((e) => e.isBoss);
    if (boss?.bossPhase) {
      this.activePhaseBanner = { bossName: this.daily ? DAILY_NAME.toUpperCase() : actName(this.act).toUpperCase(), title: boss.name.toUpperCase(), subtitle: boss.bossPhase.arrival };
      this.emit();
      if (!(await this.wait(BOSS_ARRIVAL_MS, gen))) return;
      this.activePhaseBanner = null;
      this.emit();
    }
    await this.advanceToNextTurn(gen);
  }

  /** A pack roll that meets every pack in the act's pool before any returns, and never the same one twice running. */
  private nextPackRoll(pool: EncounterId): number {
    const packs = PACKS[pool].map((_, i) => `${pool}:${i}`);
    if (packs.every((p) => this.packsMet.includes(p))) this.packsMet = this.packsMet.slice(-1);
    const fresh = packs.filter((p) => !this.packsMet.includes(p));
    const pack = fresh[Math.floor(this.packRng() * fresh.length)];
    this.packsMet.push(pack);
    return (packs.indexOf(pack) + 0.5) / packs.length;
  }

  /** Remembers who fell last and to what, after the fact, so a defeat can say how it came. */
  private noteFall(unit: Combatant, cause: string) {
    if (unit.isHero && unit.currentHP <= 0) this.stats.lastFall = { name: unit.name, round: this.roundNumber, cause };
  }

  /** Notes how a battle went on its stop, for the run report. */
  private recordBattle() {
    const stop = this.currentStop;
    stop.rounds = this.roundNumber;
    stop.fallen = this.heroes.filter((h) => h.currentHP <= 0).map((h) => h.name);
  }

  private recordChoice(took: string) {
    const stop = this.currentStop;
    stop.took = [...(stop.took ?? []), took];
  }

  /** What follows a won battle: a recruit, spoils, a curio, or the end of the run. */
  private afterBattle() {
    if (this.outing) {
      this.checkpoint = null;
      this.screen = 'victory';
      this.react('boss', this.trial ? this.heroes.filter((h) => h.id === this.trial?.hero) : this.heroes);
      this.emit();
      return;
    }
    const kind = this.currentStop.kind;
    if (kind === 'boss') {
      if (!this.stats.bossesDefeated.includes(this.act)) {
        this.stats.bossesDefeated.push(this.act);
        this.stats.bonds = deepen(this.stats.bonds ?? {}, this.heroes.map((h) => h.id));
      }
      if (this.deep) this.stats.deepsCleared = [...new Set([...(this.stats.deepsCleared ?? []), this.deep])];
      // The road opens with the boss's fall, whatever happens before the burden is laid down.
      const carried = this.bearer?.burden;
      if (carried) this.stats.deepsOpened = [...new Set([...(this.stats.deepsOpened ?? []), BURDENS[carried].opens])];
      if (this.act === FINAL_ACT || this.daily) {
        this.checkpoint = null;
        this.screen = 'victory';
        this.react('boss', this.heroes);
        this.emit();
        return;
      }
    }
    this.mark('won');
    if (kind === 'skirmish' || (kind === 'boss' && this.act === 1)) {
      if (this.heroes.length < 3) this.showRecruit();
      else this.proceed();
    } else if (kind === 'elite' || kind === 'boss') this.showReward('curio');
    else this.showReward('reward');
  }

  /** Moves on from a resolved stop: to the Camp after an act boss, the next fork, or the act boss. */
  private proceed() {
    this.mark('proceed');
    const stop = this.currentStop;
    // In the paired opening study the gift follows the first fight together, after its normal loot.
    const giftDue = this.pairedGift ? ['battle', 'elite', 'boss'].includes(stop.kind) : stop.kind === 'skirmish';
    if (giftDue && !this.daily && !stop.gift) {
      this.pairedGift = false;
      stop.gift = true;
      this.showReward('curio');
      return;
    }
    if (stop.kind === 'boss') {
      if (this.bearer || this.burdenLeft) this.showBurden();
      else this.enterStop('camp');
      return;
    }
    if (stop.kind === 'camp' && this.path[this.path.length - 2]?.kind === 'boss') {
      this.act += 1;
      this.forksTaken = 0;
      this.roads = [];
      this.packsMet = [];
      this.deep = null;
      if (this.deepRoads.length) {
        this.showDescent();
        return;
      }
    }
    if (this.forksTaken < this.forks) {
      this.showRoute();
    } else {
      this.enterStop('boss');
    }
  }

  // ---------- Burdens and deeper roads ----------

  /** The hero carrying an act boss's burden. */
  get bearer(): Combatant | undefined {
    return this.heroes.find((h) => h.burden);
  }

  /** What this act's boss leaves for the party, before anyone takes it up. */
  get burdenLeft(): BurdenId | null {
    return burdenLeft(this.act, this.deep, this.ways);
  }

  /** Deeper roads that can stand in for the current act. */
  get deepRoads(): DeepId[] {
    return this.ways.deeps.filter((id) => DEEPS[id].act === this.act);
  }

  /** Once both deeper roads are open, a party may leave the gate already carrying what their bosses left. */
  get atGate(): boolean {
    return this.screen === 'burden' && this.path.length === 0;
  }

  private get gateOpen(): boolean {
    return !this.daily && (Object.keys(DEEPS) as DeepId[]).every((id) => this.ways.deeps.includes(id));
  }

  /** Lays the party's burdens on a hero as they join. */
  private weighDown(hero: Combatant) {
    if (this.weights.includes('sword')) slowUltimate(hero, SWORD_TURNS);
    if (this.weights.includes('lantern')) hero.sleepless = true;
  }

  private showBurden() {
    this.clearScreen();
    this.screen = 'burden';
    this.emit();
  }

  /** Takes up the burden, leaves it, or lays it down once its road is open. The Camp follows. */
  chooseBurden(choice: BurdenChoice) {
    if (this.screen !== 'burden') return;
    if (this.atGate) {
      this.weights = choice === 'both' ? ['sword', 'lantern'] : choice === 'sword' || choice === 'lantern' ? [choice] : [];
      for (const hero of this.heroes) this.weighDown(hero);
      this.enterStop('skirmish');
      return;
    }
    const { bearer, burdenLeft: left } = this;
    if (bearer?.burden) {
      if (choice !== 'rest') return;
      this.recordChoice(`${DEEPS[BURDENS[bearer.burden].opens].name} opened`);
      shoulder(bearer, undefined);
    } else if (choice !== 'refuse' && left) {
      const hero = this.heroes.find((h) => choice === `carry:${h.id}` && h.currentHP > 0);
      if (!hero) return;
      shoulder(hero, left);
      this.recordChoice(`${hero.name} carries ${BURDENS[left].name}`);
    }
    this.enterStop('camp');
  }

  private showDescent() {
    this.clearScreen();
    this.screen = 'descent';
    this.emit();
  }

  /** Chooses the way into this act. Its first fork follows. */
  chooseDescent(choice: DescentChoice) {
    if (this.screen !== 'descent') return;
    if (choice !== 'known') {
      if (!this.deepRoads.includes(choice)) return;
      this.deep = choice;
      this.recordChoice(DEEPS[choice].name);
    }
    this.mark('route');
    this.showRoute();
  }

  private get fallsUnanswered(): boolean {
    if (this.heroes.every((h) => h.currentHP <= 0)) return false;
    return !!this.bearer && this.bearer.currentHP <= 0
      || this.deep === 'drowned_kings' && !this.risen && this.enemies.some((e) => e.currentHP <= 0);
  }

  /** What a fall sets off before the battle goes on: a burden is lost, and the Drowned Kings give their first back. */
  private async answerFalls(gen: number): Promise<boolean> {
    const lost = this.bearer;
    if (lost?.burden && lost.currentHP <= 0) {
      const { short } = BURDENS[lost.burden];
      shoulder(lost, undefined);
      const ctx = this.liveResolution();
      ctx.floats.push({ targetId: lost.id, text: `${short} Lost`, colorHex: pixi('floatHurt'), isLarge: false });
      if (!(await this.playReaction(ctx, lost.id, [], 'dreadMist', gen, 'burden'))) return false;
    }
    if (this.deep !== 'drowned_kings' || this.risen) return true;
    const fallen = this.enemies.filter((e) => e.currentHP <= 0);
    const riser = fallen.find((e) => !e.isBoss) ?? fallen[0];
    if (!riser) return true;
    // Let the fall be seen before it is undone.
    this.isBusy = true;
    this.emit();
    if (!(await this.wait(700, gen))) return false;
    this.risen = true;
    riser.currentHP = Math.ceil(riser.maxHP / 2);
    riser.shield = 0;
    riser.status = emptyStatus();
    this.turnQueue = this.turnQueue.filter((id) => id !== riser.id);
    const ctx = this.liveResolution();
    ctx.floats.push({ targetId: riser.id, text: 'Rises', colorHex: pixi('floatHeal'), isLarge: false });
    return this.playReaction(ctx, riser.id, [], 'dreadMist', gen, 'dread');
  }

  // ---------- Leader and recruits ----------

  private showRecruit() {
    const pool = this.ownedRoster.filter((id) => !this.heroes.some((h) => h.id === id));
    if (this.firstRun && this.heroes.length === 1 && pool.includes(FIRST_PARTNER)) {
      this.clearScreen();
      this.heroOffers = [FIRST_PARTNER];
      this.screen = 'recruit';
      this.emit();
      return;
    }
    const offers: HeroId[] = [];
    // Guarantee the player's chosen Sworn Companion in the first recruit offer.
    if (this.swornCompanionId && pool.includes(this.swornCompanionId)) {
      offers.push(pool.splice(pool.indexOf(this.swornCompanionId), 1)[0]);
    }
    while (offers.length < 3 + this.reach.recruits && pool.length > 0) {
      offers.push(pool.splice(Math.floor(this.rng() * pool.length), 1)[0]);
    }
    if (offers.length === 0) {
      this.proceed();
      return;
    }
    this.clearScreen();
    // Keep the original order so the cards do not shuffle between visits.
    this.heroOffers = ROSTER.filter((id) => offers.includes(id));
    this.screen = 'recruit';
    if (this.currentStop.kind === 'boss') this.react('boss', this.heroes);
    this.emit();
  }

  /** The leader stands at the front, the first recruit on the left flank and the second on the right. */
  chooseHero(id: HeroId) {
    if ((this.screen !== 'leader' && this.screen !== 'recruit') || this.choiceResult !== null) return;
    if (!this.heroOffers.includes(id) || this.heroes.some((h) => h.id === id)) return;
    const slots = [1, 0, 2];
    if (this.screen === 'leader') {
      this.leaderId = id;
      this.reach = this.leaderReach?.(id) ?? NO_REACH;
      this.closed = this.closedOffers?.() ?? [];
      this.ways = this.openWays?.() ?? NO_WAYS;
    }
    // The recruit brings supplies: the party already here restores some Health.
    if (this.screen === 'recruit') {
      const bonus = this.leaderId === 'hero_morrow' ? 1 : 0;
      for (const h of this.heroes) {
        h.currentHP = healthAfterOffer(h, id);
        if (bonus && h.currentHP > 0) h.currentHP = Math.min(h.maxHP, h.currentHP + bonus);
      }
    }
    const hero = makeHero(id, slots[this.heroes.length]);
    this.heroModifier?.(hero);
    this.weighDown(hero);
    this.heroes = [...this.heroes, hero].sort((a, b) => a.slotIndex - b.slotIndex);
    this.speech = null;
    this.takenOffer = id;
    this.choiceResult = this.screen === 'leader' ? `${hero.name} Leads` : `${hero.name} Joins`;
    if (this.screen === 'recruit') this.recordChoice(this.choiceResult);
    if (this.screen === 'recruit') this.firstRun = false;
    // A choice made is kept: resuming moves on instead of offering it again.
    this.mark(this.screen === 'recruit' ? 'proceed' : this.gateOpen ? 'gate' : { stop: 'skirmish' });
    this.emit();
  }

  continueFromHero() {
    if ((this.screen !== 'leader' && this.screen !== 'recruit') || this.choiceResult === null) return;
    if (this.screen === 'leader') {
      if (this.gateOpen) this.showBurden();
      else this.enterStop('skirmish');
    } else {
      this.proceed();
    }
  }

  // ---------- Forks ----------

  private showRoute() {
    this.clearScreen();
    if (this.roads.length !== this.forks) this.roads = this.fixed.roads ? Array.from({ length: this.forks }, () => [...this.fixed.roads!]) : this.layRoads();
    const planned = this.roads[this.forksTaken];
    // Only an event nobody could gain from gives way, to whichever fight the fork does not already hold.
    const offers = planned.includes('event') && !this.fixed.roads && !this.eventsWorthTaking().length
      ? inRouteOrder([...planned.filter((kind) => kind !== 'event'), planned.includes('battle') ? 'elite' : 'battle'])
      : planned;
    this.roads[this.forksTaken] = offers;
    this.routeOffers = offers;
    this.screen = 'route';
    this.emit();
  }

  /**
   * Lays out every fork of the act as a pair of roads. Kinds only, never which enemies wait. Each sets a rarer
   * stop against a battle, and Camps and events never stand at two forks running.
   */
  private layRoads(): RouteKind[][] {
    const { forks } = this;
    const rare: RouteKind[] = (['elite', 'event', 'camp'] as const).flatMap((kind) => Array<RouteKind>(ACT_ROADS[this.act - 1][kind]).fill(kind));
    const [more, less] = LEADER_ROADS[this.leaderId as HeroId] ?? [];
    if (more && less) rare[rare.indexOf(less)] = more;
    // The Camp or event the act opens from counts as the stop before its first fork.
    const opening = this.currentStop.kind;
    const fits = (plan: RouteKind[][]) => plan.every((fork, i) => new Set(fork).size === fork.length && !(fork.includes('camp') && fork.includes('event')) &&
      (['camp', 'event'] as const).every((kind) => !fork.includes(kind) || !(i ? plan[i - 1].includes(kind) : opening === kind)));
    let plan: RouteKind[][] = [];
    for (let tries = 0; tries < 200; tries++) {
      const order = [...rare];
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(this.packRng() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      plan = Array.from({ length: forks }, (_, i) => [order[i], 'battle']);
      if (fits(plan)) break;
    }
    // Morrow meets one battle fewer and Sevra one Elite more: it takes a battle's place beside a quiet stop, so neither loses the rest.
    const quiet = this.leaderId === 'hero_morrow' ? plan.find((fork) => fork.includes('camp') || fork.includes('event'))
      : this.leaderId === 'hero_sevra' ? plan.find((fork) => fork.includes('event')) : undefined;
    if (quiet) quiet[1] = 'elite';
    // Fixed order keeps each road in the same place on every fork.
    return plan.map(inRouteOrder);
  }

  /** Only the Elite road strains the party before combat. */
  chooseRoute(kind: RouteKind) {
    if (this.screen !== 'route' || !this.routeOffers.includes(kind)) return;
    this.forksTaken += 1;
    if (kind === 'elite') for (const h of this.heroes) h.sanity = sanityAfterOffer(h, kind);
    this.enterStop(kind);
  }

  // ---------- Spoils and curios ----------

  private showReward(screen: 'reward' | 'curio') {
    const drawn = this.fixed.offers && screen === 'curio' ? [] : this.drawRewardOffers(screen === 'curio');
    const offers = this.fixed.offers ?? drawn;
    if (offers.length === 0) {
      this.proceed();
      return;
    }
    this.clearScreen();
    this.rewardOffers = offers;
    if (this.currentStop.kind === 'boss') this.react('boss', this.heroes);
    this.screen = screen;
    this.emit();
  }

  /** Curios favored by the current leader's trait, drawn with 2.5x weight when available. */
  private favoredCurios(): ReadonlySet<RewardId> {
    if (this.leaderId === 'hero_duelist') return new Set<RewardId>(['whetstone', 'hook', 'thornwreath', 'cinder_lens']);
    if (this.leaderId === 'hero_melanthe') return new Set<RewardId>(['bulwark', 'thornwreath', 'knucklebone', 'veil', 'warden_seal']);
    if (this.leaderId === 'hero_ysabel') return new Set<RewardId>(['thornwreath', 'iron_rose']);
    if (this.leaderId === 'hero_ondine') return new Set<RewardId>(['medal', 'hourglass', 'veil', 'mirror_shard', 'vigil_bell']);
    return new Set();
  }

  /** A form on offer, with the hero who would learn it. */
  offeredForm(id: RewardId): FormOnOffer | null {
    if (id === 'joined') {
      const joined = this.joinedOffer;
      const hero = joined && this.heroes.find((h) => h.id === joined.hero);
      return hero ? { ...joined, hero } : null;
    }
    const technique = this.offeredTechnique(id);
    const hero = technique && this.heroes.find((h) => h.id === technique.hero);
    return hero ? { hero, kind: technique.kind, name: technique.name, detail: `${technique.lost} becomes ${technique.gained}`, line: technique.description } : null;
  }

  private offeredTechnique(id: RewardId): (Technique & { hero: HeroId }) | null {
    const offer = isForm(id) ? this.formOffers[FORM_OFFERS.indexOf(id)] : undefined;
    const technique = offer && TECHNIQUES[offer.hero].find((t) => t.kind === offer.kind);
    return technique ? { ...technique, hero: offer.hero } : null;
  }

  /** Draws second forms that living heroes do not bring yet, each for a different hero. */
  private drawForms(count: number, joining?: HeroId): RewardId[] {
    let open = this.heroes.filter((h) => h.currentHP > 0).flatMap((h) =>
      TECHNIQUES[h.id as HeroId].filter((t) => !inSecondForm(h, t)).map(({ kind }) => ({ hero: h.id as HeroId, kind })));
    this.formOffers = [];
    // The hero with something to join leaves the form to another, unless nobody else has one left.
    if (open.some(({ hero }) => hero !== joining)) open = open.filter(({ hero }) => hero !== joining);
    while (open.length && this.formOffers.length < count) {
      const drawn = open[Math.floor(this.rng() * open.length)];
      this.formOffers.push(drawn);
      open = open.filter(({ hero }) => hero !== drawn.hero);
    }
    return FORM_OFFERS.slice(0, this.formOffers.length);
  }

  /** Draws a way to join one hero's ability to what a companion or a curio already does. */
  private drawJoined(): RewardId[] {
    const open = openJoins(this.heroes, this.curios);
    this.joinedOffer = open.length ? open[Math.floor(this.rng() * open.length)] : null;
    return this.joinedOffer ? ['joined'] : [];
  }

  /** Recovery that would do something, the kind the party needs most first. */
  private suitedRecovery(): RewardId[] {
    const living = this.heroes.filter((h) => h.currentHP > 0);
    const health = living.reduce((sum, h) => sum + 1 - h.currentHP / h.maxHP, 0);
    const sanity = living.reduce((sum, h) => sum + 1 - h.sanity / SANITY_MAX, 0);
    const order: RewardId[] =
      living.length < this.heroes.length ? ['dressing', 'tonic', 'salts']
      : living.some((h) => h.resolveState === 'afflicted') ? ['salts', 'tonic', 'dressing']
      : health > sanity * SUITED_LEAN ? ['dressing', 'tonic', 'salts']
      : sanity > health * SUITED_LEAN ? ['salts', 'tonic', 'dressing']
      : ['tonic', 'dressing', 'salts'];
    return order.filter((id) => this.heroes.some((h) =>
      healthAfterOffer(h, id) !== h.currentHP || sanityAfterOffer(h, id) !== h.sanity || (id === 'salts' && h.currentHP > 0 && h.resolveState === 'afflicted')));
  }

  /** Spoils offer the recovery that suits the party and second forms for two heroes. Curios offer three the party does not hold. Uses the combat stream so seeds replay. */
  private drawRewardOffers(curios: boolean): RewardId[] {
    if (!curios) {
      const joined = this.drawJoined();
      // What builds on the party takes the second form's place, so a run grows into something rather than sideways.
      const shown = FORMS_SHOWN + this.reach.forms;
      const forms = [...this.drawForms(shown - joined.length, this.joinedOffer?.hero), ...joined];
      const recovery = this.suitedRecovery();
      // A party that needs nothing and has nothing left to learn still finds something.
      return [...(recovery.length || forms.length ? recovery : ['tonic' as const]).slice(0, Math.max(1, SPOILS_OFFERS + this.reach.forms - forms.length)), ...forms];
    }
    const pool = REWARDS.filter((r) => !!r.curio && !this.hasCurio(r.curio.id) && !this.closed.includes(r.id)).map((r) => r.id);
    const favored = this.favoredCurios();
    // What the party holds draws its own family, so an early choice shapes the later ones.
    const families = new Set(this.curios.map((c) => familyOf(c.id)));
    const weight = (id: RewardId) => (favored.has(id) ? 2.5 : 1) * (families.has(familyOf(rewardById(id).curio!.id)) ? FAMILY_LEAN : 1);
    // An Elite's last place goes to a join when one is open: a new rule, or more of what the party already does.
    const joined = this.currentStop.kind === 'elite' ? this.drawJoined() : [];
    const picks: RewardId[] = [];
    while (picks.length < 3 + this.reach.curios - joined.length && pool.length > 0) picks.push(drawWeighted(pool, weight, this.rng));
    return [...picks, ...joined];
  }

  chooseReward(id: RewardId) {
    if ((this.screen !== 'reward' && this.screen !== 'curio') || this.choiceResult !== null || !this.rewardOffers.includes(id)) return;
    this.speech = null;
    this.takenOffer = id;
    const form = this.offeredForm(id);
    const def = isForm(id) ? null : rewardById(id);
    const title = def?.title ?? form?.name ?? '';
    const living = this.heroes.filter((h) => h.currentHP > 0);
    switch (id) {
      case 'salts':
        for (const h of living) {
          h.sanity = sanityAfterOffer(h, id);
          if (h.resolveState === 'afflicted') this.recover(h);
        }
        break;
      case 'dressing':
        for (const h of this.heroes) {
          const fallen = h.currentHP <= 0;
          if (fallen) h.sanity = sanityAfterOffer(h, id);
          h.currentHP = healthAfterOffer(h, id);
          if (fallen) this.recover(h);
        }
        break;
      case 'tonic':
        for (const h of living) {
          h.sanity = sanityAfterOffer(h, id);
          h.currentHP = healthAfterOffer(h, id);
          this.settle(h);
        }
        break;
      default:
        break;
    }
    if (form && id === 'joined') joinAbility(form.hero, this.joinedOffer!);
    else if (form) applyTechnique(form.hero, this.offeredTechnique(id)!);
    if (def?.curio) this.curios.push(def.curio);
    this.choiceResult = def?.curio ? 'Curio Claimed' : form ? 'Form Learned' : 'Spoils Taken';
    this.recordChoice(title);
    this.mark('proceed');
    this.emit();
  }

  /** Leaves spoils or curios behind, or moves on once one is taken. */
  continueFromReward() {
    if (this.screen !== 'reward' && this.screen !== 'curio') return;
    this.proceed();
  }

  // ---------- Events ----------

  /** Offer unique curios once and recovery when the party can benefit. A run meets one event that gives a curio, so the rest are fought for. */
  private eventsWorthTaking(): EventId[] {
    const claimed = [...this.visited].some((id) => id in EVENT_CURIOS);
    return [...EVENTS, ...storyIds].filter((id) => {
      if (this.visited.has(id) || this.closed.includes(id) || (claimed && id in EVENT_CURIOS)) return false;
      if (isStory(id)) return planStory(id, this.heroes, SANITY_MAX).length > 0;
      if (id === 'reliquary') return !this.hasCurio('crown_gilded_thorns');
      if (id === 'bell') return !this.hasCurio('salt_ward');
      if (id === 'cairn') return !this.hasCurio('cinder_lens');
      if (id === 'hearth') return this.heroes.some((h) => h.currentHP > 0 && h.maxHP - h.currentHP >= 3);
      if (id === 'altar') return this.heroes.some((h) => h.currentHP > 0 && (h.resolveState === 'afflicted' || h.sanity <= 6));
      return this.heroes.some((h) => h.currentHP > 0 && sanityAfterOffer(h, 'drink') - h.sanity >= 3);
    });
  }

  private drawEvent(): EventId {
    const pool = this.eventsWorthTaking();
    // Reached only by a jump: a road never leads here with nothing worth meeting.
    const offered = pool.length ? pool : EVENTS.filter((id) => !this.closed.includes(id) && !(id in EVENT_CURIOS));
    // Give the first personal encounter extra weight without changing the number of pack rolls.
    const personal = (id: EventId) => isStory(id) && !!storyFor(id).hero;
    const featured = [...this.visited].some(personal) ? [] : offered.filter(personal);
    const weighted = [...offered, ...featured, ...featured];
    return weighted[Math.floor(this.packRng() * weighted.length)];
  }

  chooseEvent(choice: EventChoice) {
    if (this.screen !== 'event' || this.choiceResult !== null) return;
    const { eventId } = this;
    if (choice === 'leave') this.choiceResult = 'Passed By';
    else if (isStory(eventId)) {
      const other = choice === otherWay(eventId);
      if (!other && choice !== eventId) return;
      const changes = planStory(eventId, this.heroes, SANITY_MAX, other);
      if (!changes.length) return;
      for (const { hero, health, sanity, clear } of changes) {
        hero.currentHP = health;
        hero.sanity = sanity;
        if (clear) this.recover(hero);
        this.settle(hero);
      }
      const story = storyFor(eventId, this.revisiting, this.lesson);
      this.choiceResult = other ? story.other.result : story.result;
    } else {
      const { ways, result } = EVENT_WAYS[eventId];
      if (!(ways as readonly EventChoice[]).includes(choice) || !canPay(this.heroes, choice)) return;
      // Everyone's price is read from how the party stood, before anyone pays.
      const after = this.heroes.map((h) => conditionAfterOffer(this.heroes, h, choice));
      for (const [i, h] of this.heroes.entries()) {
        if (h.currentHP <= 0) continue;
        h.currentHP = after[i].health;
        h.sanity = after[i].sanity;
        if (eventId === 'altar' && h.resolveState === 'afflicted') this.recover(h);
        this.settle(h);
      }
      const curio = EVENT_CURIOS[eventId as keyof typeof EVENT_CURIOS];
      if (curio) this.curios.push({ ...curio });
      this.choiceResult = result;
    }
    this.speech = null;
    this.takenOffer = choice;
    this.recordChoice(this.choiceResult);
    this.mark('proceed');
    this.emit();
  }

  continueFromEvent() {
    if (this.screen !== 'event' || this.choiceResult === null) return;
    this.proceed();
  }

  // ---------- Camp ----------

  chooseCamp(choice: CampChoice) {
    if (this.screen !== 'camp' || this.choiceResult !== null) return;
    this.speech = null;
    this.takenOffer = choice;
    if (choice === 'retreat') {
      this.abandonRun();
      return;
    }
    if (choice === 'brazier') {
      for (const h of this.heroes) {
        if (h.currentHP > 0) {
          h.currentHP = healthAfterOffer(h, choice);
          h.sanity = sanityAfterOffer(h, choice);
          this.settle(h);
        }
      }
      this.choiceResult = 'Brazier Kindled';
    } else {
      let revived = false;
      for (const h of this.heroes) {
        if (h.currentHP <= 0) {
          h.sanity = sanityAfterOffer(h, choice);
          h.currentHP = healthAfterOffer(h, choice);
          this.recover(h);
          revived = true;
          continue;
        }
        h.currentHP = healthAfterOffer(h, choice);
      }
      this.choiceResult = revived ? 'Fallen Heroes Revived' : 'Rations Shared';
    }
    this.lesson = 'unknown'; // The first camp after the duel has had its say.
    this.recordChoice(this.choiceResult);
    this.mark('proceed');
    this.emit();
  }

  continueFromCamp() {
    if (this.screen !== 'camp') return;
    this.proceed();
  }

  selectAbility(kind: AbilityKind, confirmIfAlreadySelected = true) {
    if (!this.isPlayerTurn || !this.activeHero) return;
    if (kind === 'skill' && this.activeHero.skillCooldown > 0) return;
    if (kind === 'ultimate' && this.activeHero.ultimateCooldown > 0) return;

    // Coming back from an armed Ultimate only puts it down. It never casts.
    const wasArmed = this.disarm();
    if (this.selectedAbilityKind === kind) {
      if (wasArmed) this.emit();
      else if (confirmIfAlreadySelected) {
        void this.confirmSelectedAbility();
      }
      return;
    }
    this.selectedAbilityKind = kind;
    this.inspectedUnitId = null;
    this.autoSelectDefaultTarget(this.activeHero, kind);
    this.emit();
  }

  /** Chooses another hero's ready Ultimate. It previews and confirms like any ability, and leaves the active hero's turn unspent. */
  armUltimate(heroId: string) {
    if (this.armedId === heroId || !this.canInterruptUltimate(heroId)) return;
    if (!this.armedId) this.targetBeforeArming = this.selectedTargetId;
    this.armedId = heroId;
    this.inspectedUnitId = null;
    this.autoSelectDefaultTarget(this.armedHero!, 'ultimate');
    this.emit();
  }

  /** Puts an armed Ultimate down and returns to the active hero's own choice. */
  private disarm(): boolean {
    if (!this.armedId) return false;
    this.armedId = null;
    this.selectedTargetId = this.targetBeforeArming;
    if (this.activeHero) this.autoSelectDefaultTarget(this.activeHero, this.selectedAbilityKind);
    return true;
  }

  inspectUnit(id: string | null) {
    if (this.inspectedUnitId === id) return;
    this.inspectedUnitId = id;
    this.emit();
  }

  cycleTarget(delta = 1) {
    if (!this.isPlayerTurn || !this.selectedAbility) return;
    const scope = this.selectedAbility.targetScope;
    const pool =
      scope === 'singleEnemy'
        ? this.enemies.filter((e) => e.currentHP > 0)
        : scope === 'singleAlly'
          ? this.heroes.filter((h) => h.currentHP > 0)
          : [];
    // An armed Ultimate has no single target, so the step goes to the next hero with one ready.
    if (this.armedId && !pool.length) {
      const ready = this.interruptReadyHeroes;
      const at = ready.findIndex((h) => h.id === this.armedId);
      const next = ready[(at + delta + ready.length) % ready.length];
      if (next && next.id !== this.armedId) {
        sound.playTargetTick();
        this.armUltimate(next.id);
      }
      return;
    }
    if (pool.length <= 1) return;
    // Step from the target on show, which can differ from a stale selection.
    const shown = [...this.highlightedTargetIds][0] ?? this.selectedTargetId;
    const idx = Math.max(0, pool.findIndex((u) => u.id === shown));
    const next = pool[(idx + delta + pool.length) % pool.length];
    this.selectedTargetId = next.id;
    this.inspectedUnitId = null;
    sound.playTargetTick();
    this.emit();
  }

  tapUnit(id: string, source: 'player' | 'auto' = 'player') {
    const unit = this.unitById(id);
    if (!unit || unit.currentHP <= 0) return;

    if (!this.isPlayerTurn || !this.selectedAbility) {
      this.inspectUnit(this.inspectedUnitId === id ? null : id);
      return;
    }

    const scope = this.selectedAbility.targetScope;
    const highlighted = this.highlightedTargetIds;

    // Tapping an already-selected/targeted combatant opens the inspection pane!
    if (highlighted.has(id) && (scope === 'allEnemies' || scope === 'allAllies' || this.selectedTargetId === id)) {
      sound.playModal();
      this.inspectUnit(this.inspectedUnitId === id ? null : id);
      return;
    }

    if (scope === 'singleEnemy' && !unit.isHero) {
      this.selectedTargetId = id;
      this.inspectedUnitId = null;
      if (source === 'player') sound.playTargetTick();
      this.emit();
      return;
    }

    if (scope === 'singleAlly' && unit.isHero) {
      this.selectedTargetId = id;
      this.inspectedUnitId = null;
      if (source === 'player') sound.playTargetTick();
      this.emit();
      return;
    }

    // Tapping any non-targetable combatant inspects them
    sound.playModal();
    this.inspectUnit(this.inspectedUnitId === id ? null : id);
  }

  private autoSelectDefaultTarget(hero: Combatant, kind: AbilityKind) {
    const ability = hero.abilities.find((a) => a.kind === kind);
    if (!ability) return;
    if (ability.targetScope === 'allEnemies') {
      // Multi-target abilities always centre on the middle enemy, so the spread lands on as many foes as possible.
      const alive = this.enemies.filter((e) => e.currentHP > 0);
      this.selectedTargetId = alive.length ? alive[middleIndex(alive.length)].id : null;
    } else if (ability.targetScope === 'singleEnemy') {
      if (this.selectedTargetId && this.enemies.some((e) => e.id === this.selectedTargetId && e.currentHP > 0)) {
        return;
      }
      this.selectedTargetId = this.enemies.find((e) => e.currentHP > 0)?.id ?? null;
    } else if (ability.targetScope === 'singleAlly') {
      // Offer whoever most needs what the ability restores.
      const heals = ability.effects.some((e) => e.type === 'heal');
      const steadies = !heals && ability.effects.some((e) => e.type === 'sanity');
      const health = (h: Combatant) => h.currentHP / h.maxHP;
      const lowest = [...this.heroes]
        .filter((h) => h.currentHP > 0)
        .sort((a, b) => (steadies ? a.sanity - b.sanity : 0) || health(a) - health(b))[0];
      this.selectedTargetId = lowest?.id ?? hero.id;
    } else {
      this.selectedTargetId = hero.id;
    }
  }

  private rebuildTurnQueue() {
    const alive = this.allUnits
      .filter((u) => u.currentHP > 0)
      .sort((a, b) => b.speed - a.speed);
    this.turnQueue = alive.map((u) => u.id);
    if (this.roundNumber === 1) {
      for (const h of this.heroes) {
        if (h.currentHP > 0 && h.charmId === 'spur_clasp') this.shiftTurn(h.id, -1);
      }
      if (this.leaderId === 'hero_sevra') this.shiftTurn('hero_sevra', -this.turnQueue.length);
    }
  }

  /** A fall can coincide with an enemy drain. Resolve once after the entire exchange. */
  private strain(ctx: Resolution, h: Combatant, amount: number) {
    if (h.currentHP <= 0 || amount <= 0 || !h.sanity) return;
    const loss = Math.min(h.sanity, amount);
    const lucid = h.sanity >= SANITY_LUCID;
    h.sanity -= loss;
    if (lucid && h.sanity > 0 && isFrayed(h) && !this.reacted.has('fallen')) this.react('frayed', [h]);
    ctx.floats.push({ targetId: h.id, text: `−${loss} Sanity`, sanity: true, colorHex: sanityColor, isLarge: false });
  }

  /** The Salt Ward / Salt Charm: Block absorbs Sanity drain. Returns what gets through. */
  private wardSanity(h: Combatant, drain: number, remaining = h.sanity): number {
    if (h.currentHP <= 0 || (!this.hasCurio('salt_ward') && h.charmId !== 'salt_charm') || drain <= 0 || remaining <= 0) return drain;
    const absorbed = Math.min(h.shield, drain, remaining);
    h.shield -= absorbed;
    if (absorbed && this.hasCurio('salt_ward')) this.spring('salt_ward');
    return drain - absorbed;
  }

  /** Each fall costs the others 1 Sanity, on top of any drain. The Mourning Veil turns that grief into 3 Sanity. */
  private grieve(ctx: Resolution, h: Combatant, fallen: number, drain = 0) {
    const veiled = this.hasCurio('mourning_veil');
    const grief = veiled ? 0 : this.wardSanity(h, fallen, Math.max(0, h.sanity - drain));
    this.strain(ctx, h, drain + grief);
    if (veiled && fallen) {
      if (h.currentHP > 0) this.spring('mourning_veil');
      this.restoreSanity(ctx, h, fallen * VEIL_SANITY);
    }
  }

  private restoreSanity(ctx: Resolution, h: Combatant, amount: number) {
    if (h.currentHP <= 0) return;
    const gain = Math.min(SANITY_MAX - h.sanity, amount);
    if (gain <= 0) return;
    h.sanity += gain;
    if (ctx.heroes === this.heroes && this.hasResonance('lucid_edge') && !this.roundFlags.has(`lucid_${h.id}`)) {
      this.roundFlags.add(`lucid_${h.id}`);
      h.shield += 1;
    }
    ctx.floats.push({ targetId: h.id, text: `+${gain} Sanity`, sanity: true, colorHex: sanityColor, isLarge: false });
    // A preview works on copies, and nobody speaks for those.
    if (ctx.heroes === this.heroes) this.settle(h);
  }

  private async processResolveQueue(heroesToCheck: Combatant[], gen: number): Promise<boolean> {
    for (const rh of heroesToCheck) {
      // A Mourning Veil can lift a hero off 0 Sanity before their check.
      if (rh.currentHP <= 0 || rh.resolveState === 'afflicted' || rh.sanity > 0) continue;
      calm(rh);
      this.stats.resolveChecks += 1;
      const fixed = this.fixedResolve;
      const isVirtuous = fixed ? fixed === 'virtue' : this.rng() < (this.hasCurio('valor_medal') ? 0.5 : 0.3);
      if (isVirtuous && !fixed && this.hasCurio('valor_medal')) this.spring('valor_medal');
      sound.playResolveBell(isVirtuous);
      const nature = NATURES[rh.id as HeroId];
      if (isVirtuous) {
        this.stats.virtues += 1;
        rh.resolveState = 'virtuous';
        rh.virtue = nature.virtue;
        rh.sanity = VIRTUE_SANITY;
      } else {
        this.stats.afflictions += 1;
        rh.resolveState = 'afflicted';
        rh.affliction = nature.affliction;
        if (this.hasCurio('vigil_bell')) {
          this.spring('vigil_bell');
          for (const ally of this.heroes) if (ally !== rh && ally.currentHP > 0) ally.shield += 3;
        }
      }
      const outcome = isVirtuous ? virtueById(nature.virtue) : afflictionById(nature.affliction);
      this.speech = this.voices.speak(rh, outcome.id);
      this.lastSpeaker = rh.id;
      this.activeResolveEvent = {
        heroId: rh.id,
        outcomeId: outcome.id,
        subtitle: this.speech ? `“${this.speech.text}”` : outcome.subtitle
      };
      this.showCurios();
      this.emit();
      if (!(await this.wait(RESOLVE_MS, gen))) return false;
      this.activeResolveEvent = null;
      this.speech = null;
      this.emit();
    }
    return true;
  }

  get fatigueRound() {
    return (this.deep === 'hollow_choir' ? CHOIR_FATIGUE_ROUND : FATIGUE_ROUND) + (this.hasCurio('still_hourglass') ? HOURGLASS_ROUNDS : 0);
  }

  private async advanceToNextTurn(gen: number) {
    if (gen !== this.runGeneration) return;
    this.markBattle(null);
    // Asked first, so a quiet turn starts at once.
    if (this.fallsUnanswered && !(await this.answerFalls(gen))) return;

    if (this.enemies.every((e) => e.currentHP <= 0)) {
      this.isBusy = true;
      this.emit();
      if (!(await this.wait(1000, gen))) return;
      this.isBusy = false;
      this.stats.battlesWon += 1;
      this.recordBattle();
      this.afterBattle();
      return;
    }

    if (this.heroes.every((h) => h.currentHP <= 0)) {
      this.isBusy = true;
      this.emit();
      if (!(await this.wait(900, gen))) return;
      this.isBusy = false;
      this.checkpoint = null;
      this.recordBattle();
      this.screen = 'defeat';
      this.emit();
      return;
    }

    const aliveIds = new Set(this.allUnits.filter((u) => u.currentHP > 0).map((u) => u.id));
    this.turnQueue = this.turnQueue.filter((id) => aliveIds.has(id));

    if (this.turnQueue.length === 0) {
      this.roundNumber += 1;
      this.roundFlags.clear();
      this.stats.totalRounds += 1;
      if (this.roundNumber >= this.fatigueRound) {
        const strained = this.heroes.filter((h) => h.currentHP > 0 && h.sanity > 0);
        if (strained.length) {
          const ctx = this.liveResolution();
          for (const h of strained) this.strain(ctx, h, this.wardSanity(h, 1));
          // No impact targets or camera shake for mental fatigue.
          if (!(await this.playReaction(ctx, strained[0].id, [], 'dreadMist', gen, 'strain'))) return;
          this.isBusy = true;
          if (!(await this.processResolveQueue(strained, gen))) return;
          this.isBusy = false;
        }
      }
      this.rebuildTurnQueue();
    }

    const nextId = this.turnQueue.shift() ?? null;
    this.activeUnitId = nextId;
    this.armedId = null;
    if (!nextId) return;

    const unit = this.unitById(nextId);
    if (!unit) return;
    if (unit.isHero) {
      // Riposte holds until her next turn begins.
      unit.riposte = false;
    }
    // Skill & Ultimate cooldowns tick on every turn after round 1, including skipped ones.
    if (this.roundNumber > 1) {
      if (unit.skillCooldown > 0 && (!hasAffliction(unit, 'distracted') || this.roundNumber % 2 === 0)) unit.skillCooldown -= 1;
      // A Despairing hero's Ultimate stops charging.
      if (unit.ultimateCooldown > 0 && !hasAffliction(unit, 'despairing')) {
        unit.ultimateCooldown = Math.max(0, unit.ultimateCooldown - (hasVirtue(unit, 'focused') ? 2 : 1));
      }
    }
    const upkeep = this.turnStartUpkeep(unit);
    // A Terrified hero cowers through some turns. Rolled only for a hero who could act.
    if (upkeep.acts && hasAffliction(unit, 'terrified') && this.rng() < COWER_CHANCE) {
      upkeep.acts = false;
      upkeep.ctx.floats.push({ targetId: unit.id, text: 'Cowers', colorHex: pixi('floatHurt'), isLarge: false });
    }
    if (upkeep.ctx.floats.length > 0) {
      const impact = !upkeep.acts && unit.currentHP > 0 ? 'skip' : upkeep.impact;
      const targets = upkeep.hurt || !upkeep.acts ? [unit.id] : [];
      if (!(await this.playReaction(upkeep.ctx, unit.id, targets, 'dreadMist', gen, impact))) return;
    }
    if (unit.isHero && unit.currentHP <= 0) {
      this.isBusy = true;
      if (!(await this.processResolveQueue(this.heroes, gen))) return;
      this.isBusy = false;
    }
    if (!upkeep.acts) {
      await this.advanceToNextTurn(gen);
      return;
    }

    if (unit.isHero) {
      const hero = unit;
      if (hasAffliction(hero, 'wrathful')) {
        const ctx = this.liveResolution();
        for (const ally of this.heroes) if (ally !== hero) this.strain(ctx, ally, this.wardSanity(ally, 1));
        if (ctx.floats.length) {
          if (!(await this.playReaction(ctx, hero.id, [], 'dreadMist', gen, 'strain'))) return;
          this.isBusy = true;
          if (!(await this.processResolveQueue(this.heroes, gen))) return;
          this.isBusy = false;
        }
      }
      this.selectedAbilityKind = 'basic';
      this.autoSelectDefaultTarget(hero, 'basic');
      this.markBattle(hero.id);
      this.emit();
    } else {
      // executeEnemyTurn publishes the actor and turn together.
      await this.executeEnemyTurn(unit, gen);
    }
  }

  /**
   * Turn-start upkeep: Block halves, then Burn, Poison and Bleed tick, then
   * Stun or Freeze may skip the turn. Synchronous so a quiet turn starts at once;
   * the caller shows any ticks before the unit acts.
   */
  private turnStartUpkeep(unit: Combatant): { ctx: Resolution; acts: boolean; hurt: boolean; impact: Impact } {
    // The Bulwark Charm: hero Block holds instead of halving.
    const held = unit.isHero && this.hasCurio('bulwark_charm');
    if (!held) unit.shield = halve(unit.shield);
    else if (halve(unit.shield) < unit.shield) this.spring('bulwark_charm');
    const ctx = this.liveResolution();
    let hurt = false;
    let impact: Impact = 'mend';
    for (const dot of DOT_ORDER) {
      const stacks = unit.status[dot];
      if (stacks <= 0 || unit.currentHP <= 0) continue;
      if (!hurt) impact = dot === 'burn' ? 'scorch' : dot === 'poison' ? 'bubble' : 'sting';
      const tick = tickDot(stacks);
      unit.status[dot] = tick.remaining;
      ctx.by = unit.dotBy?.[dot];
      this.dealDirect(ctx, unit, tick.damage);
      ctx.by = undefined;
      this.noteFall(unit, KEYWORDS[dot].label);
      hurt = true;
      // Flora's Pyre charges faster when enemy Burn ticks, and Tier 1 Candelabrum restores 1 Sanity once per round.
      if (!unit.isHero && dot === 'burn' && tick.damage > 0) {
        const flora = this.heroes.find((h) => h.id === 'hero_flora' && h.currentHP > 0);
        if (flora) {
          this.chargeUltimate(flora, 1);
          if (weaponPassive(flora) && !this.roundFlags.has('flora_wpn')) {
            this.roundFlags.add('flora_wpn');
            if (weaponPassive(flora) === 'second') flora.shield += 1;
            else this.restoreSanity(ctx, flora, 1);
          }
        }
      }
    }
    if (unit.isHero && unit.currentHP <= 0) {
      this.react('fallen', ctx.heroes);
      for (const ally of ctx.heroes) this.grieve(ctx, ally, 1);
    }
    if (unit.isHero && unit.currentHP > 0) {
      if (hasVirtue(unit, 'vigilant')) unit.shield += 2;
      if (hasVirtue(unit, 'resilient')) this.creditTo(ctx, unit, () => this.heal(ctx, unit, 1));
      if (hasVirtue(unit, 'inspiring')) {
        const ally = this.heroes.filter((h) => h !== unit && h.currentHP > 0 && h.sanity < SANITY_MAX && !hasAffliction(h, 'paranoid'))
          .sort((a, b) => a.sanity - b.sanity)[0];
        if (ally) this.restoreSanity(ctx, ally, 1);
      }
      if (hasAffliction(unit, 'haunted') && unit.currentHP > 1) {
        unit.currentHP -= 1;
        impact = 'strain';
        hurt = true;
        ctx.floats.push({ targetId: unit.id, text: '-1', colorHex: pixi('floatHurt'), isLarge: false });
      }
      if (this.sanctumRule === 'frayed_surge' && isFrayed(unit)) {
        unit.status.forge += 1;
        this.chargeUltimate(unit, 1, false);
      }
    }
    let skipped = false;
    if (unit.currentHP > 0 && unit.status.skipTurns > 0) {
      unit.status.skipTurns -= 1;
      skipped = true;
      ctx.floats.push({ targetId: unit.id, text: unit.skipCause === 'freeze' ? 'Frozen' : 'Stunned', colorHex: pixi('floatHurt'), isLarge: false });
    } else if (unit.status.ccImmunityTurns > 0) {
      unit.status.ccImmunityTurns -= 1;
    }
    return { ctx, hurt, impact, acts: unit.currentHP > 0 && !skipped };
  }

  private liveResolution(): Resolution {
    return { heroes: this.heroes, enemies: this.enemies, floats: [], damageDealt: 0, bossPhaseShift: false };
  }

  /** Commits a live resolution's shared results and shows it as a reaction nobody performs. */
  private async playReaction(ctx: Resolution, actorId: string, targetIds: string[], vfx: VFXStyle, gen: number, impact: Impact): Promise<boolean> {
    const event = this.commit(ctx, {
      actorId,
      targetIds,
      vfx,
      impact,
      isUltimate: false,
      screenShake: targetIds.length ? 3 : 0,
      tick: true
    });
    this.isBusy = true;
    this.latestAnimationEvent = event;
    this.emit();
    if (!(await this.wait(620, gen))) return false;
    if (!(await this.finishAction(event, gen)) || gen !== this.runGeneration) return false;
    this.isBusy = false;
    return true;
  }

  private commit(
    ctx: Resolution,
    ev: Omit<BattleAnimationEvent, 'id' | 'floatingTexts' | 'bossPhaseShift'>
  ): BattleAnimationEvent {
    this.stats.totalDamageDealt += ctx.damageDealt;
    // One secondary sound per landing, regardless of the number of targets or stacks.
    let accent: BattleAnimationEvent['accent'];
    if (ctx.detonated) accent = 'burst';
    else if (ctx.blocked) accent = 'block';
    else if (ctx.delayed?.size || ctx.charges || this.sprung.size || ctx.assisted) accent = 'spark';
    else if (ctx.healed && ev.impact !== 'heal' && ev.impact !== 'mend') accent = 'mend';
    this.showCurios();
    return { id: this.animCounter++, ...ev, accent, floatingTexts: ctx.floats, bossPhaseShift: ctx.bossPhaseShift };
  }

  /** Casts what is selected. An Ultimate armed on another hero's turn leaves that turn to be played. */
  async confirmSelectedAbility() {
    const { caster: hero, selectedAbility: ability } = this;
    if (!this.isPlayerTurn || !hero || !ability) return;
    const offTurn = hero.id !== this.activeUnitId;
    if (ability.kind === 'skill' && hero.skillCooldown > 0) return;
    if (ability.kind === 'ultimate' && hero.ultimateCooldown > 0) return;

    let targetIds = [...this.highlightedTargetIds];
    if (targetIds.length === 0) return;
    let primary = this.primaryTargetEnemyId;
    // A Reckless hero's single-target attack lands on a random enemy.
    if (ability.targetScope === 'singleEnemy' && hasAffliction(hero, 'reckless')) {
      const alive = this.enemies.filter((e) => e.currentHP > 0);
      primary = alive[Math.floor(this.rng() * alive.length)].id;
      targetIds = [primary];
    }

    const gen = this.runGeneration;
    this.isBusy = true;
    this.inspectedUnitId = null;
    // Lock acting hero + all targets in foreground until the ability animation completes!
    this.activeActionActorId = hero.id;
    this.activeActionTargetIds = [...targetIds];
    if (ability.kind === 'skill') {
      hero.skillCooldown = ability.cooldownTurns ?? 2;
    } else if (ability.kind === 'ultimate') {
      hero.ultimateCooldown = ability.cooldownTurns ?? 4;
      // Morrow's Prism charges faster when another hero unleashes an Ultimate.
      const morrow = this.heroes.find((h) => h.id === 'hero_morrow' && h.id !== hero.id && h.currentHP > 0);
      if (morrow) this.chargeUltimate(morrow, 1);
    }
    this.emit();

    if (ability.kind === 'ultimate' && hero.ultimateArtPath) {
      sound.playUltimateCutIn();
      this.activeUltimateBanner = {
        heroName: hero.name,
        abilityName: ability.name,
        artPath: hero.ultimateArtPath,
        accentHex: ability.accentHex
      };
      this.emit();
      if (!(await this.wait(1250, gen))) return;
      this.activeUltimateBanner = null;
      this.emit();
    }

    const ctx = this.liveResolution();
    const guard = () => this.heroes.reduce((sum, h) => sum + h.shield, 0);
    const before = guard();
    ctx.by = hero.id;
    this.applyAbility(ctx, hero, ability, targetIds, primary);
    this.credit(ctx, 'block', guard() - before);
    const event = this.commit(ctx, {
      actorId: hero.id,
      targetIds,
      vfx: ability.vfx,
      impact: impactOf(ability, true),
      basicAccent: ability.kind === 'basic' ? ability.accentHex : undefined,
      isUltimate: ability.kind === 'ultimate',
      screenShake: ability.kind === 'ultimate' ? 14 : ability.kind === 'skill' ? 7 : 4
    });
    this.latestAnimationEvent = event;
    this.emit();

    // Melanthe and Ondine share the rapier effect, not Oriel's choreography.
    const duration = hero.id === 'hero_duelist' ? this.actionMs[event.vfx] : undefined;
    if (!(await this.wait(duration ?? (ability.kind === 'ultimate' ? 980 : 740), gen))) return;

    if (!(await this.finishAction(event, gen)) || gen !== this.runGeneration) return;
    if (offTurn && this.enemies.some((e) => e.currentHP > 0)) {
      if (this.fallsUnanswered && !(await this.answerFalls(gen))) return;
      this.isBusy = false;
      this.disarm();
      this.markBattle(this.activeUnitId);
      this.emit();
      return;
    }
    this.isBusy = false;
    this.disarm();
    await this.advanceToNextTurn(gen);
  }

  private async finishAction(event: BattleAnimationEvent, gen: number) {
    this.activeActionActorId = null;
    this.activeActionTargetIds = [];

    const boss = event.bossPhaseShift ? this.enemies.find((e) => e.isBoss && e.bossPhaseTwo && e.bossPhase) : undefined;
    if (boss?.bossPhase) {
      this.activePhaseBanner = {
        bossName: boss.name.toUpperCase(),
        title: boss.bossPhase.title.toUpperCase(),
        subtitle: boss.bossPhase.subtitle
      };
      this.emit();
      if (!(await this.wait(1550, gen))) return false;
      this.activePhaseBanner = null;
      this.emit();
    }
    return true;
  }

  /**
   * One damage packet: Block, then Armor for Physical and Stun. Health damage adds
   * Bleed, Burn or Poison stacks of the same amount, or fills the meter Stun and Freeze share.
   * Returns the Health damage dealt.
   */
  private hit(ctx: Resolution, target: Combatant, raw: number, type: DamageType, pierce = false): number {
    if (target.currentHP <= 0 || raw <= 0) return 0;
    const res = resolveHit(raw, type, target.shield, target.status.armor, pierce);
    if (res.healthDamage === 0) ctx.blocked = true;
    target.shield = res.blockLeft;
    target.status.armor = res.armorLeft;
    const dealt = this.dealDirect(ctx, target, res.healthDamage);
    if (dealt > 0 && target.currentHP > 0) {
      if (isDot(type)) {
        target.status[type] += dealt;
        if (ctx.by) target.dotBy = { ...target.dotBy, [type]: ctx.by };
      }
      else if (type === 'stun' || type === 'freeze') {
        const immunity = !target.isHero && this.hasCurio('warden_seal') ? SEALED_IMMUNITY_TURNS : CC_IMMUNITY_TURNS;
        const cc = addCrowdControl(target.status, dealt, skipMeter(target.isHero, target.maxHP), immunity);
        target.status = cc.stacks;
        if (cc.triggered) {
          target.skipCause = type;
          ctx.floats.push({ targetId: target.id, text: type === 'stun' ? 'Stunned' : 'Frozen', colorHex: pixi('floatHurt'), isLarge: false });
          if (!target.isHero && ctx.heroes === this.heroes) {
            if (this.hasCurio('warden_seal')) this.spring('warden_seal');
            const chargerId = type === 'freeze' ? 'hero_melanthe' : 'hero_sevra';
            const charger = this.heroes.find((h) => h.id === chargerId && h.currentHP > 0);
            if (charger) this.chargeUltimate(charger, 1);
            if (type === 'freeze' && charger && weaponPassive(charger) === 'second') {
              for (const h of this.heroes) if (h.currentHP > 0) h.shield += 1;
            } else if (type === 'freeze' && charger && weaponPassive(charger)) {
              const weary = this.leastSteadyHero(ctx.heroes);
              if (weary) this.restoreSanity(ctx, weary, 1);
            }
            if (type === 'stun' && charger && weaponPassive(charger) === 'second') charger.status.forge += 1;
            else if (type === 'stun' && charger && weaponPassive(charger)) {
              this.triggerAssist(ctx, charger, target, 2);
            }
            if (type === 'stun' && this.hasCurio('quickstep') && this.activeHero) {
              this.spring('quickstep');
              this.shiftTurn(this.activeHero.id, -1);
            }
            if (this.sanctumRule === 'cc_assist' && this.activeHero) {
              this.triggerAssist(ctx, this.activeHero, target, 2);
            }
            // Melanthe's Winter Echo synergy: when an ally Freezes or Stuns, gain 1 Block and delay the enemy.
            const melanthe = this.heroes.find((h) => h.id === 'hero_melanthe' && h.id !== this.activeUnitId && h.currentHP > 0);
            if (melanthe) {
              melanthe.shield += 1;
              this.shiftTurn(target.id, 1);
              this.roundFlags.add(`delayed_${target.id}`);
            }
          }
        }
      }
    }
    return dealt;
  }

  /** Health damage that ignores Block and Armor: damage over time and detonations. */
  private dealDirect(ctx: Resolution, target: Combatant, amount: number): number {
    let dealt = Math.min(target.currentHP, Math.max(0, amount));
    if (dealt <= 0) return 0;
    // Saint's Knucklebone revives the first hero to fall each battle with 1 Health. Never in a preview.
    const spared = target.isHero && dealt === target.currentHP && ctx.heroes === this.heroes && this.hasCurio('saints_knucklebone') && !this.knuckleboneSpent;
    if (spared) {
      this.knuckleboneSpent = true;
      this.spring('saints_knucklebone');
      dealt -= 1;
    }
    target.currentHP -= dealt;
    if (target.currentHP <= 0) target.riposte = false;
    if (dealt > 0) {
      ctx.floats.push({
        targetId: target.id,
        text: target.isHero ? `-${dealt}` : `${dealt}`,
        colorHex: pixi(target.isHero ? 'floatHurt' : 'floatDamage'),
        isLarge: false
      });
    }
    if (spared) ctx.floats.push({ targetId: target.id, text: 'Revived', colorHex: pixi('floatHeal'), isLarge: false });
    // A boss's fall steadies everyone, in previews too, even while its attendants fight on.
    if (target.isBoss && target.currentHP <= 0) for (const h of ctx.heroes) this.restoreSanity(ctx, h, 2);
    if (!target.isHero) {
      ctx.damageDealt += dealt;
      this.credit(ctx, 'damage', dealt);
      if (target.isBoss && !target.bossPhaseTwo && target.currentHP > 0 && target.currentHP / target.maxHP <= 0.52) {
        target.bossPhaseTwo = true;
        target.skillCooldown = 0;
        // The boss hardens and uses its Skill more often (see executeEnemyTurn).
        target.status.armor += target.bossPhase?.armor ?? 0;
        if (target.bossPhase?.shield) target.shield += target.bossPhase.shield;
        if (target.bossPhase?.drain && ctx.heroes === this.heroes) {
          for (const h of ctx.heroes) this.strain(ctx, h, this.wardSanity(h, target.bossPhase.drain));
        }
        ctx.bossPhaseShift = true;
      }
    }
    return dealt;
  }

  /**
   * Bloodletter's Hook: Physical damage that reaches Health may also Bleed, adding stacks equal
   * to the damage dealt. The hit itself is unchanged, so the preview stays exact. Live casts only.
   */
  private rollHookBleed(ctx: Resolution, target: Combatant, dealt: number, type: DamageType) {
    if (type !== 'physical' || dealt <= 0 || target.currentHP <= 0 || ctx.enemies !== this.enemies) return;
    if (!this.hasCurio('bloodletters_hook') || this.rng() >= HOOK_BLEED_CHANCE) return;
    this.spring('bloodletters_hook');
    target.status.bleed += dealt;
  }

  /**
   * The Cinder Lens: striking one enemy twice in a row focuses the light on it. An attack that
   * strikes several enemies breaks the focus. Previews read the focus but never move it.
   */
  private focusLens(ctx: Resolution, struck: Combatant[]) {
    const only = struck.length === 1 ? struck[0] : null;
    if (only && only.currentHP > 0 && only.id === this.lensFocus && this.hasCurio('cinder_lens')) {
      only.status.burn += LENS_BURN;
      if (ctx.enemies === this.enemies) this.spring('cinder_lens');
    }
    if (ctx.enemies === this.enemies) this.lensFocus = only?.id ?? null;
  }

  private heal(ctx: Resolution, h: Combatant, amount: number) {
    const healed = Math.min(h.maxHP - h.currentHP, amount);
    if (healed <= 0) return;
    h.currentHP += healed;
    ctx.healed = true;
    this.credit(ctx, 'healing', healed);
    ctx.floats.push({ targetId: h.id, text: `+${healed}`, colorHex: pixi('floatHeal'), isLarge: false });
  }

  /** Whether this enemy's weakness has already delayed it this round. */
  weaknessSpent(id: string): boolean {
    return this.roundFlags.has(`weak_${id}`);
  }

  /** Whether a hero has pushed this enemy back this round, by its weakness or an ability. */
  wasDelayed(id: string): boolean {
    return this.weaknessSpent(id) || this.roundFlags.has(`delayed_${id}`);
  }

  /** Whether an enemy is in the state an ability looks for. */
  isIn(e: Combatant, state: DotStatus | 'delayed'): boolean {
    return state === 'delayed' ? this.wasDelayed(e.id) : e.status[state] > 0;
  }

  /** A Basic that finds a weakness not yet spent this round also charges its caster's Ultimate 1 turn. */
  private pressWeakness(ctx: Resolution, hero: Combatant, struck: Combatant[], type: DamageType) {
    if (ctx.charges || hero.ultimateCooldown <= 0 || hasAffliction(hero, 'despairing')) return;
    if (!struck.some((e) => e.familyTrait?.weakness === type && !this.weaknessSpent(e.id))) return;
    ctx.charges = true;
    this.chargeUltimate(hero, 1, false);
  }

  /**
   * The first ability hit of the type an enemy is weak to each round pushes it back 1 step. An enemy that has acted, or
   * has nobody left to fall behind, keeps its weakness for a later hit. A preview only notes who would move.
   */
  private strikeWeakness(ctx: Resolution, struck: Combatant[], type: DamageType) {
    const ids = new Set(struck
      .filter((e) => e.currentHP > 0 && e.familyTrait?.weakness === type && !this.roundFlags.has(`weak_${e.id}`))
      .map((e) => e.id));
    if (!ids.size) return;
    const { queue, moved } = delayedQueue(this.turnQueue, ids);
    ctx.delayed = new Set([...(ctx.delayed ?? []), ...moved]);
    if (ctx.enemies !== this.enemies) return;
    this.turnQueue = queue;
    for (const id of moved) {
      this.roundFlags.add(`weak_${id}`);
      ctx.floats.push({ targetId: id, text: 'Delayed', colorHex: pixi('floatHurt'), isLarge: false });
    }
  }

  /** Resolves a hero ability against `ctx`, the live battle or a preview copy. Rolls only on a live cast. */
  private applyAbility(ctx: Resolution, hero: Combatant, ability: Ability, targetIds: string[], primary: string | null) {
    const enemyTargets = () => targetIds.map((id) => ctx.enemies.find((e) => e.id === id && e.currentHP > 0)).filter((e) => e !== undefined);
    // A Paranoid hero accepts nothing from another hero.
    const accepts = (h: Combatant) => h.id === hero.id || !hasAffliction(h, 'paranoid');
    const allyTargets = () =>
      targetIds.map((id) => ctx.heroes.find((h) => h.id === id && h.currentHP > 0)).filter((h) => h !== undefined).filter(accepts);
    const living = () => ctx.heroes.filter((h) => h.currentHP > 0).filter(accepts);
    const recipients = (target: EffectTarget | undefined) =>
      target === 'self' ? [hero] : target === 'side' ? living() : allyTargets();

    for (const eff of ability.effects) {
      switch (eff.type) {
        case 'damage': {
          let primaryDealt = 0;
          let totalDealt = 0;
          const struck = enemyTargets();
          // The Whetstone: a Basic passes Block and Armor.
          const pierce = ability.kind === 'basic' && this.hasCurio('whetstone');
          if (pierce && ctx.heroes === this.heroes && struck.some((e) => e.shield > 0 || e.status.armor > 0)) this.spring('whetstone');
          for (const e of struck) {
            const wasAlive = e.currentHP > 0;
            const amount = eff.amount + (eff.against && this.isIn(e, eff.against.state) ? eff.against.amount : 0);
            const d = this.hit(ctx, e, outgoingDamage(hero, amount, eff.damageType, eff.frayedDamage), eff.damageType, pierce);
            this.rollHookBleed(ctx, e, d, eff.damageType);
            totalDealt += d;
            if (e.id === primary || targetIds.length === 1) primaryDealt += d;
            if (wasAlive && e.currentHP <= 0) {
              if (hero.charmId === 'whet_pin') hero.status.forge += 1;
              if (hero.charmId === 'spur_clasp' && ctx.heroes === this.heroes) this.shiftTurn(hero.id, -1);
              if (this.leaderId === 'hero_crimson') {
                const vesp = ctx.heroes.find((h) => h.id === 'hero_crimson' && h.currentHP > 0);
                if (vesp) this.heal(ctx, vesp, 1);
              }
            }
          }
          if (ability.kind === 'basic') this.pressWeakness(ctx, hero, struck, eff.damageType);
          this.strikeWeakness(ctx, struck, eff.damageType);
          if (ctx.heroes === this.heroes && totalDealt > 0) {
            if (eff.damageType === 'holy' && this.sanctumRule === 'holy_steady') {
              const weary = this.leastSteadyHero(ctx.heroes);
              if (weary) this.restoreSanity(ctx, weary, 1);
            }
            // Oriel's Crimson Tempo: when an ally applies Bleed, gain 1 Block once per round.
            if (eff.damageType === 'bleed' && !this.roundFlags.has('oriel_syn')) {
              const oriel = ctx.heroes.find((h) => h.id === 'hero_duelist' && h.id !== hero.id && h.currentHP > 0);
              if (oriel) {
                this.roundFlags.add('oriel_syn');
                oriel.shield += 1;
              }
            }
            // Flora's Kindled Pact: when an ally deals Burn, restore 1 Sanity to least steady once per round.
            if (eff.damageType === 'burn' && !this.roundFlags.has('flora_syn')) {
              const flora = ctx.heroes.find((h) => h.id === 'hero_flora' && h.id !== hero.id && h.currentHP > 0);
              const weary = flora ? this.leastSteadyHero(ctx.heroes) : undefined;
              if (weary) {
                this.roundFlags.add('flora_syn');
                this.restoreSanity(ctx, weary, 1);
              }
            }
            // Swift Blade resonance: every 3rd hero attack triggers an ally 2 Physical follow-up.
            if (this.hasResonance('swift_blade')) {
              this.swiftAttacks += 1;
              if (this.swiftAttacks % 3 === 0) {
                const target = struck.find((e) => e.currentHP > 0) ?? ctx.enemies.find((e) => e.currentHP > 0);
                this.triggerAssist(ctx, hero, target, 2);
              }
            }
          }
          this.focusLens(ctx, struck);
          if (eff.leech) this.heal(ctx, hero, leechHeal(primaryDealt));
          if (eff.partyLeech) for (const h of living()) this.heal(ctx, h, leechHeal(totalDealt));
          break;
        }
        case 'detonate': {
          let detonated = false;
          const bonus = this.hasResonance('blood_ash') ? 2 : 0;
          let firstStruck: Combatant | undefined;
          for (const e of enemyTargets()) {
            const stacks = e.status[eff.status];
            if (stacks <= 0) continue;
            detonated = true;
            ctx.detonated = true;
            firstStruck ??= e;
            e.status[eff.status] = 0;
            const dealt = this.dealDirect(ctx, e, remainingDotDamage(stacks) + bonus);
            ctx.bursts?.set(e.id, (ctx.bursts.get(e.id) ?? 0) + dealt);
          }
          if (detonated && this.hasCurio('echo_bell') && firstStruck && firstStruck.currentHP > 0) {
            if (ctx.heroes === this.heroes) this.spring('echo_bell');
            this.triggerAssist(ctx, hero, firstStruck, 2);
          }
          if (detonated && ctx.heroes === this.heroes) {
            if (this.hasResonance('blood_ash') || this.sanctumRule === 'detonate_haste') {
              this.shiftTurn(hero.id, -1);
            }
            if (hero.charmId === 'cinder_bead') this.restoreSanity(ctx, hero, 1);
            if (hero.id === 'hero_morrow' && weaponPassive(hero) === 'second') {
              const weary = this.leastSteadyHero(ctx.heroes);
              if (weary) this.restoreSanity(ctx, weary, 1);
            } else if (hero.id === 'hero_morrow' && weaponPassive(hero)) {
              for (const ally of living()) ally.shield += 1;
            }
            if (hero.id !== 'hero_morrow') {
              const morrow = this.heroes.find((h) => h.id === 'hero_morrow' && h.currentHP > 0);
              if (morrow) this.chargeUltimate(morrow, 1);
            }
            // Vespera's Shared Tithe: when an ally detonates Bleed, Vespera restores 1 Health.
            if (eff.status === 'bleed') {
              const vesp = ctx.heroes.find((h) => h.id === 'hero_crimson' && h.id !== hero.id && h.currentHP > 0);
              if (vesp) this.heal(ctx, vesp, 1);
            }
            // Flora's Kindled Pact: when an ally detonates a status, restore 1 Sanity once per round.
            if (!this.roundFlags.has('flora_syn')) {
              const flora = ctx.heroes.find((h) => h.id === 'hero_flora' && h.id !== hero.id && h.currentHP > 0);
              const weary = flora ? this.leastSteadyHero(ctx.heroes) : undefined;
              if (weary) {
                this.roundFlags.add('flora_syn');
                this.restoreSanity(ctx, weary, 1);
              }
            }
          }
          break;
        }
        case 'heal': {
          let triggeredOndine = false;
          let healedOther = false;
          for (const ally of recipients(eff.target)) {
            const urgent = ally.currentHP / Math.max(1, ally.maxHP) < 0.5 || isFrayed(ally);
            const before = ally.currentHP;
            this.heal(ctx, ally, eff.amount);
            if (ally.currentHP > before) {
              if (urgent) triggeredOndine = true;
              if (ctx.heroes === this.heroes) {
                if (hero.charmId === 'vesper_seal') this.shiftTurn(ally.id, -1);
                if (hero.id === 'hero_ondine' && weaponPassive(hero) && !this.weaponUsed.has('ondine_wpn')) {
                  this.weaponUsed.add('ondine_wpn');
                  if (weaponPassive(hero) === 'second') ally.shield += 2;
                  else this.shiftTurn(ally.id, -1);
                }
              }
              if (ally.id !== hero.id) {
                healedOther = true;
                if (this.hasCurio('thurible')) ally.shield += 1;
                // Ondine's Tidal Grace: when an ally heals another hero, Ondine grants that target 1 Block.
                if (ctx.heroes === this.heroes && hero.id !== 'hero_ondine') {
                  const ondine = ctx.heroes.find((h) => h.id === 'hero_ondine' && h.currentHP > 0);
                  if (ondine) ally.shield += 1;
                }
              }
            }
          }
          if (healedOther && this.hasCurio('thurible')) {
            hero.shield += 1;
            if (ctx.heroes === this.heroes) this.spring('thurible');
          }
          if (triggeredOndine && ctx.heroes === this.heroes && hero.id === 'hero_ondine') {
            this.chargeUltimate(hero, 1);
          }
          if (hero.charmId === 'silver_locket' && !this.locketUsed.has(hero.id)) {
            if (ctx.heroes === this.heroes) this.locketUsed.add(hero.id);
            this.restoreSanity(ctx, hero, 1);
          }
          break;
        }
        case 'riposte':
          hero.riposte = true;
          break;
        case 'shield':
          for (const ally of recipients(eff.target)) ally.shield += eff.amount;
          break;
        case 'armor':
          for (const ally of recipients(eff.target)) ally.status.armor += eff.amount;
          break;
        case 'forge':
          for (const ally of recipients(eff.target)) ally.status.forge += eff.amount;
          break;
        case 'thorns': {
          const gained = recipients(eff.target);
          for (const ally of gained) ally.status.thorns += eff.amount;
          // Ysabel's Briar Sympathy: when an ally gains Thorns, Ysabel also gains 1 Thorns.
          if (ctx.heroes === this.heroes && gained.some((a) => a.id !== 'hero_ysabel')) {
            const ysabel = ctx.heroes.find((h) => h.id === 'hero_ysabel' && h.id !== hero.id && h.currentHP > 0);
            if (ysabel) ysabel.status.thorns += 1;
          }
          break;
        }
        case 'haste':
          if (ctx.heroes === this.heroes) {
            for (const ally of recipients(eff.target)) {
              this.shiftTurn(ally.id, -eff.steps);
              ctx.floats.push({ targetId: ally.id, text: 'Hastened', colorHex: pixi('floatHeal'), isLarge: false });
            }
          }
          break;
        case 'delay':
          if (ctx.enemies === this.enemies) {
            const foes = enemyTargets();
            const ids = new Set(foes.map((e) => e.id));
            for (let step = 0; step < eff.steps; step++) this.turnQueue = delayedQueue(this.turnQueue, ids).queue;
            for (const e of foes) {
              this.roundFlags.add(`delayed_${e.id}`);
              ctx.floats.push({ targetId: e.id, text: 'Delayed', colorHex: pixi('floatHurt'), isLarge: false });
            }
          }
          break;
        case 'assist': {
          const helper = ctx.heroes
            .filter((h) => h.id !== hero.id && h.currentHP > 0)
            .sort((a, b) => b.speed - a.speed)[0];
          const foe = ctx.enemies.find((e) => e.id === primary && e.currentHP > 0) ?? enemyTargets()[0];
          if (helper && foe) {
            ctx.assisted = true;
            const dmg = outgoingDamage(helper, eff.amount, eff.damageType);
            this.creditTo(ctx, helper, () => this.hit(ctx, foe, dmg, eff.damageType));
          }
          break;
        }
        case 'hpCost': {
          const cost = hpCostOf(hero, eff.amount);
          if (cost > 0) {
            hero.currentHP -= cost;
            ctx.floats.push({ targetId: hero.id, text: `-${cost}`, colorHex: pixi('floatHurt'), isLarge: false });
            if (ctx.heroes === this.heroes && hero.id === 'hero_crimson') {
              this.chargeUltimate(hero, 1);
              if (weaponPassive(hero) && !this.weaponUsed.has('crimson_wpn')) {
                this.weaponUsed.add('crimson_wpn');
                if (weaponPassive(hero) === 'second') hero.status.forge += 2;
                else hero.shield += 2;
              }
            }
          }
          break;
        }
        case 'sanity':
          for (const ally of recipients(eff.target)) {
            if (eff.frayedOnly && !isFrayed(ally)) continue;
            this.restoreSanity(ctx, ally, eff.amount + (isFrayed(ally) ? eff.frayedBonus ?? 0 : 0));
          }
          break;
      }
    }
    // Conditional charm, curio & Ultimate synergy triggers on ability use.
    if (hero.charmId === 'glass_bead' && ability.kind === 'skill') hero.shield += 1;
    if (hero.charmId === 'iron_talisman' && ability.kind === 'basic' && isFrayed(hero)) hero.shield += 1;
    if (hero.charmId === 'ember_brooch' && ability.kind === 'basic' && !this.emberBroochUsed.has(hero.id)) {
      const target = enemyTargets()[0];
      if (target && target.currentHP > 0) {
        if (ctx.heroes === this.heroes) this.emberBroochUsed.add(hero.id);
        this.hit(ctx, target, 1, 'burn');
      }
    }
    if (hero.charmId === 'frost_signet' && ability.kind === 'skill' && ctx.enemies === this.enemies) {
      const target = enemyTargets()[0];
      if (target && target.currentHP > 0) this.shiftTurn(target.id, 1);
    }
    if (ability.kind === 'ultimate' && ctx.heroes === this.heroes) {
      const front = ctx.enemies.find((e) => e.slotIndex === 1 && e.currentHP > 0) ?? ctx.enemies.find((e) => e.currentHP > 0);
      if (hero.charmId === 'bell_pendant' && front) this.triggerAssist(ctx, hero, front, 2);
      // Sevra's Flanking Order: when an ally casts an Ultimate, Sevra calls a 2 Physical follow-up once per round.
      if (!this.roundFlags.has('sevra_syn') && front) {
        const sevra = ctx.heroes.find((h) => h.id === 'hero_sevra' && h.id !== hero.id && h.currentHP > 0);
        if (sevra) {
          this.roundFlags.add('sevra_syn');
          this.creditTo(ctx, sevra, () => this.hit(ctx, front, outgoingDamage(sevra, 2, 'physical'), 'physical'));
        }
      }
      // Morrow's Mended Thread: when an ally casts an Ultimate, Morrow hastens them 1 step.
      const morrow = ctx.heroes.find((h) => h.id === 'hero_morrow' && h.id !== hero.id && h.currentHP > 0);
      if (morrow) this.shiftTurn(hero.id, -1);
    }
    if (ability.kind === 'skill' && this.hasCurio('ashen_seal') && !this.ashenUsed) {
      if (ctx.heroes === this.heroes) {
        this.ashenUsed = true;
        this.spring('ashen_seal');
      }
      for (const e of ctx.enemies.filter((x) => x.currentHP > 0)) this.hit(ctx, e, 1, 'burn');
    }
  }

  private async executeEnemyTurn(enemy: Combatant, gen: number) {
    this.isBusy = true;
    const aliveHeroes = this.heroes.filter((h) => h.currentHP > 0);
    if (aliveHeroes.length === 0) {
      this.isBusy = false;
      await this.advanceToNextTurn(gen);
      return;
    }

    this.activeActionActorId = enemy.id;
    this.activeActionTargetIds = [];
    this.emit();

    if (!(await this.wait(320, gen))) return;

    // Chosen now, after this turn's cooldowns ticked, as a hero chooses. Never stored or published.
    const ability = this.chooseEnemyAbility(enemy);
    const chosenKind = ability.kind;
    const dmgEff = ability.effects.find((e) => e.type === 'damage');
    const area = ability.targetScope === 'allEnemies';
    const vfx: VFXStyle = ability.vfx;
    let targets: Combatant[] = area ? aliveHeroes : [this.pickEnemyTarget(enemy, aliveHeroes)];

    // Riposte intercepts the whole attack, whoever it was aimed at: no damage, no drain.
    const parry = dmgEff ? aliveHeroes.find((h) => h.riposte) : undefined;
    const ctx = this.liveResolution();
    const struck: Combatant[] = [];
    let counterDamage = 0;
    let drained = 0;
    let blockCounterDamage = 0;
    let mirrorPinDamage = 0;
    if (parry && dmgEff?.type === 'damage') {
      targets = [parry];
      counterDamage = dmgEff.amount;
      ctx.floats.push({ targetId: parry.id, text: 'Parry', colorHex: pixi('floatHeal'), isLarge: false });
      // Rook's Sworn Bastion: when an ally parries, Rook gains 1 Forge once per round.
      if (!this.roundFlags.has('rook_syn')) {
        const rook = ctx.heroes.find((h) => h.id === 'hero_bodyguard' && h.id !== parry.id && h.currentHP > 0);
        if (rook) {
          this.roundFlags.add('rook_syn');
          rook.status.forge += 1;
        }
      }
    } else if (dmgEff?.type === 'damage') {
      // Finish the whole attack before applying grief, so party order cannot change the hit.
      for (const h of targets) {
        const hadGuard = h.shield > 0 || h.status.armor > 0;
        const blockBefore = h.shield;
        const hpDealt = this.hit(ctx, h, dmgEff.amount + afflictionHitPenalty(h), dmgEff.damageType);
        if (h.id === 'hero_bodyguard' && hadGuard && h.currentHP > 0) this.chargeUltimate(h, 1);
        // Absorbed a full hit with Block.
        if (blockBefore > 0 && hpDealt === 0 && h.currentHP > 0) {
          if (this.hasResonance('unbroken_vigil')) this.restoreSanity(ctx, h, 1);
          if (this.sanctumRule === 'block_counter') blockCounterDamage += 2;
          if (h.id === 'hero_bodyguard' && weaponPassive(h) && !this.weaponUsed.has('rook_wpn')) {
            this.weaponUsed.add('rook_wpn');
            if (weaponPassive(h) === 'second') blockCounterDamage += 2;
            else h.status.armor += 1;
          }
          if (!this.roundFlags.has('rook_syn')) {
            const rook = ctx.heroes.find((ally) => ally.id === 'hero_bodyguard' && ally.id !== h.id && ally.currentHP > 0);
            if (rook) {
              this.roundFlags.add('rook_syn');
              rook.status.forge += 1;
            }
          }
        }
        if (h.charmId === 'mirror_pin' && !this.mirrorPinUsed.has(h.id) && h.currentHP > 0) {
          this.mirrorPinUsed.add(h.id);
          mirrorPinDamage += 2;
        }
        struck.push(h);
      }
      for (const h of struck) this.noteFall(h, `${ability.name} from ${enemy.name.replace(/^The /, 'the ')}`);
      const fallen = struck.filter((h) => h.currentHP <= 0).length;
      if (fallen) this.react('fallen', aliveHeroes);
      for (const h of aliveHeroes) {
        const drain = (dmgEff.sanityDrain ?? 0) + (isFrayed(h) ? dmgEff.frayedDrain ?? 0 : 0);
        const unwarded = struck.includes(h) ? this.wardSanity(h, drain) : 0;
        if (h.currentHP > 0) drained += Math.min(h.sanity, unwarded);
        this.grieve(ctx, h, fallen, unwarded);
      }
    }
    // Effects that land on the enemy's own side.
    const side = () => ctx.enemies.filter((e) => e.currentHP > 0);
    for (const eff of ability.effects) {
      const who = (t: EffectTarget | undefined) => (t === 'side' ? side() : [enemy]);
      if (eff.type === 'shield') for (const e of who(eff.target)) e.shield += eff.amount;
      else if (eff.type === 'armor') for (const e of who(eff.target)) e.status.armor += eff.amount;
      else if (eff.type === 'thorns') for (const e of who(eff.target)) e.status.thorns += eff.amount;
    }
    const targetIds = targets.map((h) => h.id);

    if (chosenKind === 'skill') {
      enemy.skillCooldown = enemySkillCooldown(enemy);
    }

    this.activeActionActorId = enemy.id;
    this.activeActionTargetIds = [...targetIds];
    this.pastMoves.push({ foe: enemy.id, round: this.roundNumber, name: ability.name, on: dmgEff ? targets.map((h) => h.name) : [] });
    this.latestAnimationEvent = this.commit(ctx, {
      actorId: enemy.id,
      targetIds,
      vfx,
      impact: parry ? 'parry' : impactOf(ability, false),
      isUltimate: false,
      screenShake: enemy.isBoss ? 12 : 6
    });
    this.emit();

    if (!(await this.wait(800, gen))) return;

    if (parry && enemy.currentHP > 0) {
      // The parried blow returns as Bleed damage of the same size.
      parry.riposte = false;
      this.chargeUltimate(parry, 1);
      if (parry.id === 'hero_duelist' && weaponPassive(parry) === 'second') {
        for (const h of this.heroes) if (h.currentHP > 0) h.shield += 1;
      } else if (parry.id === 'hero_duelist' && weaponPassive(parry)) parry.status.forge += 1;
      if (this.hasCurio('quickstep')) {
        this.spring('quickstep');
        this.shiftTurn(parry.id, -1);
      }
      const counter = this.liveResolution();
      counter.by = parry.id;
      if (isFrayed(parry)) this.restoreSanity(counter, parry, 1);
      this.hit(counter, enemy, counterDamage, 'bleed');
      const basic = parry.abilities.find((a) => a.kind === 'basic');
      this.activeActionActorId = parry.id;
      this.activeActionTargetIds = [enemy.id];
      const response = this.commit(counter, {
        actorId: parry.id,
        targetIds: [enemy.id],
        vfx: basic?.vfx ?? 'rapierLunge',
        impact: 'hit',
        isUltimate: false,
        screenShake: 5
      });
      this.latestAnimationEvent = response;
      this.emit();
      if (!(await this.wait(this.actionMs[response.vfx] ?? 740, gen))) return;
      if (!(await this.finishAction(response, gen)) || gen !== this.runGeneration) return;
    }

    // Thorns: each struck hero spends every stack on the attacker, even if Block absorbed the hit.
    const thorns = struck.filter((h) => h.status.thorns > 0);
    // The Mirror Shard, Mirror Pin, and Sanctum Block Counter reflect Holy damage back on the attacker.
    const reflected = (this.hasCurio('mirror_shard') ? drained : 0) + blockCounterDamage + mirrorPinDamage;
    if ((thorns.length > 0 || reflected > 0) && enemy.currentHP > 0) {
      const reaction = this.liveResolution();
      if (this.hasCurio('mirror_shard') && drained > 0) this.spring('mirror_shard');
      const briarPact = this.hasResonance('briar_pact');
      for (const h of thorns) {
        if (enemy.currentHP <= 0) break;
        const spent = h.status.thorns;
        reaction.by = h.id;
        // The Thornwreath: Thorns strike in full but lose only 1 stack.
        h.status.thorns = this.hasCurio('thornwreath') ? spent - 1 : 0;
        if (h.status.thorns) this.spring('thornwreath');
        this.hit(reaction, enemy, spent + (briarPact ? 1 : 0), 'nature');
        if (briarPact || h.charmId === 'thorn_brooch') h.shield += 1;
        if (this.hasCurio('iron_rose')) {
          this.spring('iron_rose');
          h.status.forge += 1;
        }
        if (h.charmId === 'briar_ring' || this.sanctumRule === 'thorns_mend') this.heal(reaction, h, 1);
        if (h.id === 'hero_ysabel' && weaponPassive(h) === 'second') this.restoreSanity(reaction, h, 1);
        else if (h.id === 'hero_ysabel' && weaponPassive(h) && enemy.currentHP > 0) {
          this.hit(reaction, enemy, 1, 'poison');
        }
        // The Crown hastens an Ultimate, but a Despairing hero's never charges.
        if (this.hasCurio('crown_gilded_thorns')) {
          this.spring('crown_gilded_thorns');
          this.chargeUltimate(h, 1, false);
        }
        if (h.id === 'hero_ysabel') this.chargeUltimate(h, 1);
      }
      reaction.by = struck[0]?.id;
      this.hit(reaction, enemy, reflected, 'holy');
      this.activeActionTargetIds = [enemy.id];
      if (!(await this.playReaction(reaction, enemy.id, [enemy.id], thorns.length ? 'swornWard' : 'seraphJudgement', gen, thorns.length ? 'thorns' : 'sting'))) return;
      this.isBusy = true;
    }

    this.activeActionActorId = null;
    this.activeActionTargetIds = [];

    if (this.heroes.some((h) => h.currentHP > 0 && h.sanity === 0 && h.resolveState !== 'afflicted')) {
      const ok = await this.processResolveQueue(this.heroes, gen);
      if (!ok) return;
    }

    this.isBusy = false;
    await this.advanceToNextTurn(gen);
  }

  /** One hero for a single-target enemy ability, by the enemy's targeting habit. */
  private pickEnemyTarget(enemy: Combatant, alive: Combatant[]): Combatant {
    const random = () => alive[Math.floor(this.rng() * alive.length)];
    switch (enemy.targeting ?? 'guarded') {
      case 'weakest':
        return alive.reduce((a, b) => (b.currentHP < a.currentHP ? b : a));
      case 'frayed': {
        const steady = alive.filter((h) => h.sanity > 0 && h.resolveState === 'none');
        return steady.length ? steady.reduce((a, b) => (b.sanity < a.sanity ? b : a)) : random();
      }
      default: {
        const bodyguard = alive.find((h) => h.id === 'hero_bodyguard');
        return bodyguard && this.rng() < 0.55 ? bodyguard : random();
      }
    }
  }

  private chooseEnemyAbility(enemy: Combatant): Ability {
    const [basic, skill] = enemy.abilities;
    return enemy.skillCooldown === 0 && this.rng() < ENEMY_SKILL_CHANCE ? skill : basic;
  }
}
