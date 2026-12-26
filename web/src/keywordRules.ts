/**
 * Pure rules for each keyword's effect, following Alchemy's rules and
 * Docs/Keywords.md. Nothing here touches the engine, Pixi or the DOM. The
 * engine calls these for Block, Armor, Forge, Thorns, Bleed, Burn, Poison,
 * Stun, Freeze and Leech; the rest are stubs until an ability needs them.
 */
import type { KeywordId } from './keywords';

/** Damage types an attack packet can carry. */
export type DamageType = Extract<KeywordId, 'physical' | 'holy' | 'nature' | 'burn' | 'poison' | 'bleed' | 'freeze' | 'stun'>;
export const DAMAGE_TYPES: readonly DamageType[] = ['physical', 'holy', 'nature', 'burn', 'poison', 'bleed', 'freeze', 'stun'];

/** Stackable keyword state. Combatants carry all of it except Block, which lives on `shield`. */
export interface KeywordStacks {
  block: number;
  armor: number;
  forge: number;
  thorns: number;
  burn: number;
  poison: number;
  bleed: number;
  /** How full the one meter Freeze and Stun share is. */
  skipBuildup: number;
  /** Turns left in which this combatant skips its action (Frozen or Stunned). */
  skipTurns: number;
  /** Turns left in which Freeze and Stun add no buildup. */
  ccImmunityTurns: number;
}

export const emptyStacks = (): KeywordStacks => ({
  block: 0, armor: 0, forge: 0, thorns: 0, burn: 0, poison: 0, bleed: 0,
  skipBuildup: 0, skipTurns: 0, ccImmunityTurns: 0
});

// ---------- Damage over time (ticks at the afflicted combatant's turn start) ----------

export interface Tick { damage: number; remaining: number }

/** What fades on the board fades alike: Block and damage over time halve at their owner's turn start. */
export const halve = (stacks: number): number => Math.floor(stacks / 2);

/** Bleed, Burn and Poison: deal the stacks, then halve. */
export const tickDot = (stacks: number): Tick => ({ damage: stacks, remaining: halve(stacks) });

/** Detonate: every tick the stacks have left, dealt at once with ordinary decay. */
export function remainingDotDamage(stacks: number): number {
  let total = 0;
  let left = stacks;
  while (left > 0) {
    const t = tickDot(left);
    total += t.damage;
    left = t.remaining;
  }
  return total;
}

// ---------- Defense ----------

export const BASE_DODGE_CHANCE = 0.05;
export const HERO_DODGE_CAP = 0.75;

/** Dodge chance for one attack damage packet. Stunned or Frozen targets cannot Dodge. */
export function dodgeChance(bonus: number, isHero: boolean, incapacitated: boolean): number {
  if (incapacitated) return 0;
  const chance = BASE_DODGE_CHANCE + bonus;
  return isHero ? Math.min(HERO_DODGE_CAP, chance) : chance;
}

/** Forge adds 1 damage per stack to Physical and Stun attacks. */
export const forgeBonus = (type: DamageType, forge: number): number =>
  type === 'physical' || type === 'stun' ? forge : 0;

export interface HitResult {
  /** Damage that reached Health. */
  healthDamage: number;
  blockLeft: number;
  armorLeft: number;
}

/**
 * Resolves one landed (not Dodged) attack packet against Block, then Armor.
 * Armor reduces Physical and Stun damage by 1 per stack and loses 1 when the
 * target takes Health damage. A piercing packet passes both and spends no Block.
 */
export function resolveHit(raw: number, type: DamageType, block: number, armor: number, pierce = false): HitResult {
  const absorbed = pierce ? 0 : Math.min(block, raw);
  let rest = raw - absorbed;
  if (!pierce && (type === 'physical' || type === 'stun')) rest = Math.max(0, rest - armor);
  return {
    healthDamage: rest,
    blockLeft: block - absorbed,
    armorLeft: rest > 0 ? Math.max(0, armor - 1) : armor
  };
}

/** Thorns: spend every stack on being hit, dealing that much Nature damage back. */
export const triggerThorns = (thorns: number): { natureDamage: number; remaining: number } => ({
  natureDamage: thorns,
  remaining: 0
});

// ---------- Crowd control (Freeze → Frozen, Stun → Stunned) ----------

export const CC_IMMUNITY_TURNS = 3;
/** What the Warden's Seal cuts an enemy's immunity to. */
export const SEALED_IMMUNITY_TURNS = 1;

/** The size of the meter Freeze and Stun share. It never moves, so it can be drawn and counted. */
export const skipMeter = (isHero: boolean, maxHP: number): number => Math.max(1, Math.round(maxHP * (isHero ? 0.5 : 0.35)));

/**
 * Fills the meter with Freeze or Stun damage. Once it is full the target skips one
 * turn, the meter empties and an immunity starts. Immune targets gain nothing.
 */
export type CrowdControlState = Pick<KeywordStacks, 'skipBuildup' | 'skipTurns' | 'ccImmunityTurns'>;

export function addCrowdControl<S extends CrowdControlState>(
  stacks: S,
  amount: number,
  threshold: number,
  immunity = CC_IMMUNITY_TURNS
): { stacks: S; triggered: boolean } {
  if (stacks.ccImmunityTurns > 0 || stacks.skipTurns > 0) return { stacks, triggered: false };
  const skipBuildup = stacks.skipBuildup + amount;
  if (skipBuildup < threshold) return { stacks: { ...stacks, skipBuildup }, triggered: false };
  return { stacks: { ...stacks, skipBuildup: 0, skipTurns: 1, ccImmunityTurns: immunity }, triggered: true };
}

// ---------- Healing ----------

/** Leech restores half the Health damage dealt, rounded to the nearest Health. */
export const leechHeal = (damageDealt: number): number => Math.round(damageDealt / 2);

// ---------- Not yet designed for Opalescent ----------

/** Gold: spend if affordable, otherwise null. */
export const spendGold = (gold: number, price: number): number | null => (gold >= price ? gold - price : null);

/** Wish: pick up to `count` distinct offers from a pool using the given RNG. */
export function wishOffer<T>(pool: readonly T[], rng: () => number, count = 3): T[] {
  const left = [...pool];
  const out: T[] = [];
  while (out.length < count && left.length) out.push(left.splice(Math.floor(rng() * left.length), 1)[0]!);
  return out;
}

/** Consume: abilities spent for the rest of the battle. */
export const consumeAbility = (consumed: ReadonlySet<string>, abilityId: string): Set<string> =>
  new Set(consumed).add(abilityId);

/** Archery: each ranged attack rolls its damage type. */
export const archeryDamageType = (rng: () => number, types: readonly DamageType[] = ['physical', 'nature', 'burn', 'poison', 'bleed']): DamageType =>
  types[Math.floor(rng() * types.length)]!;

/** Companion: an allied creature summoned beside its owner. Shape only. */
export interface CompanionStub {
  id: string;
  ownerId: string;
  name: string;
  maxHP: number;
}
