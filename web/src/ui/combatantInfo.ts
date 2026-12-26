// What the HUD says about a combatant: active statuses and cooldowns.
import { afflictionById, resolveArt, virtueById } from '../afflictions';
import { HABIT } from '../content';
import { AFFLICTION_RELIEF, enemySkillCooldown, getEffectiveSanityTier, hpCostOf, isFrayed, outgoingDamage } from '../engine';
import { BURDENS } from '../deeps';
import type { IconName } from '../icons';
import { ccThreshold } from '../keywordRules';
import { KEYWORDS } from '../keywords';
import type { Ability, AbilityKind, Combatant } from '../types';
import { PALETTE } from '../palette';

/** `count` is a stack size or remaining turns, revealed on inspection. */
export type Status = { icon: IconName; color: string; name: string; desc: string; count?: number; art?: string };

const STACKS: Array<{ key: 'armor' | 'forge' | 'thorns' | 'bleed' | 'burn' | 'poison'; icon: IconName }> = [
  { key: 'armor', icon: 'shieldChevron' },
  { key: 'forge', icon: 'hammer' },
  { key: 'thorns', icon: 'cactus' },
  { key: 'bleed', icon: 'drop' },
  { key: 'burn', icon: 'flame' },
  { key: 'poison', icon: 'flask' }
];

/** A hero's threshold never moves, so it can be exact. An enemy's follows its Health. */
const buildupText = (u: Combatant, key: 'stun' | 'freeze') =>
  u.isHero ? `Skip a turn at ${ccThreshold(true, u.maxHP, 0)}` : `Skip a turn once ${KEYWORDS[key].label} reaches half Health`;

/** Active statuses only. */
export function statuses(u: Combatant): Status[] {
  const out: Status[] = [];
  if (u.riposte) out.push({ icon: 'swords', color: PALETTE.goldLight, name: 'Riposte', desc: 'Parries the next attack and counters with Bleed' });
  if (u.shield > 0) out.push({ icon: 'shield', color: KEYWORDS.block.color, name: 'Block', desc: KEYWORDS.block.description, count: u.shield });
  for (const { key, icon } of STACKS) {
    const n = u.status[key];
    if (n > 0) out.push({ icon, color: KEYWORDS[key].color, name: KEYWORDS[key].label, desc: key === 'bleed' ? `Lose ${n} Health next turn` : KEYWORDS[key].description, count: n });
  }
  if (u.status.skipTurns > 0) {
    out.push(u.skipCause === 'freeze'
      ? { icon: 'snowflake', color: KEYWORDS.freeze.color, name: 'Frozen', desc: 'Skips the next turn' }
      : { icon: 'spiral', color: KEYWORDS.stun.color, name: 'Stunned', desc: 'Skips the next turn' });
  } else {
    if (u.status.stunBuildup > 0) out.push({ icon: 'spiral', color: KEYWORDS.stun.color, name: 'Stun', desc: buildupText(u, 'stun'), count: u.status.stunBuildup });
    if (u.status.freezeBuildup > 0) out.push({ icon: 'snowflake', color: KEYWORDS.freeze.color, name: 'Freeze', desc: buildupText(u, 'freeze'), count: u.status.freezeBuildup });
  }
  if (u.burden) out.push({ icon: u.burden === 'sword' ? 'swords' : 'campfire', color: PALETTE.goldLight, name: BURDENS[u.burden].name, desc: `${BURDENS[u.burden].weight}\nLost if ${u.name} falls` });
  if (u.isHero) {
    const tier = getEffectiveSanityTier(u);
    if (tier === 'afflicted' && u.affliction) {
      const a = afflictionById(u.affliction);
      const quiet = u.sanity >= AFFLICTION_RELIEF;
      const state = quiet ? `dormant until below ${AFFLICTION_RELIEF}` : `dormant at ${AFFLICTION_RELIEF}`;
      out.push({
        icon: 'skull', art: resolveArt(a.id), color: quiet ? PALETTE.textMuted : PALETTE.foeBright,
        name: a.name, desc: `${a.desc}\n${u.sanity} Sanity, ${state}`
      });
    } else if (tier === 'virtuous' && u.virtue) {
      const v = virtueById(u.virtue);
      out.push({ icon: 'crown', art: resolveArt(v.id), color: PALETTE.goldLight, name: v.name, desc: `${v.desc}\n${u.sanity} Sanity left before Resolve` });
    } else if (tier === 'frayed') out.push({ icon: 'brain', color: KEYWORDS.sanity.color, name: 'Frayed', desc: `${u.sanity} Sanity left before Resolve` });
  }
  if (u.isBoss && u.bossPhaseTwo && u.bossPhase) {
    out.push({ icon: 'zap', color: PALETTE.boss, name: u.bossPhase.status, desc: `${u.abilities[1].name} recharges 1 turn sooner` });
  }
  return out;
}

/** Who an enemy tends to go for, as Profile and the survey say it. Guarded enemies strike anyone once Rook is not there to draw them. */
export function habitOf(heroes: readonly Combatant[], u: Combatant): { icon: IconName; color: string; text: string } | null {
  if (u.isHero || !u.targeting) return null;
  const text = HABIT[u.targeting];
  if (u.targeting === 'guarded') return heroes.some((h) => h.id === 'hero_bodyguard' && h.currentHP > 0) ? { icon: 'shield', color: KEYWORDS.block.color, text } : null;
  return u.targeting === 'weakest' ? { icon: 'heartHalf', color: KEYWORDS.health.color, text } : { icon: 'brain', color: KEYWORDS.sanity.color, text };
}

/** Turns an ability takes to come back once used. */
export const fullCooldown = (unit: Combatant, a: Ability) =>
  a.kind === 'basic' ? 0 : unit.isHero ? a.cooldownTurns ?? (a.kind === 'skill' ? 2 : 4) : enemySkillCooldown(unit);

/** Unified cooldowns (no SP): Basics are always ready. */
export const cooldownOf = (hero: Combatant, kind: AbilityKind) =>
  kind === 'skill' ? hero.skillCooldown : kind === 'ultimate' ? hero.ultimateCooldown : 0;
export const canUse = (hero: Combatant, a: Ability) => cooldownOf(hero, a.kind) === 0;

/** Print the hero's current amounts before target defenses, using the same rules as the cast. */
export function abilityText(unit: Combatant, ability: Ability): string {
  let text = ability.description;
  if (!unit.isHero) return text;
  for (const effect of ability.effects) {
    if (effect.type === 'damage') {
      const damage = outgoingDamage(unit, effect.amount, effect.damageType, effect.frayedDamage);
      if (effect.frayedDamage && isFrayed(unit)) {
        text = text.replace(`Frayed: Deal ${effect.frayedDamage} more damage`, `Includes ${effect.frayedDamage} more from Frayed`);
      }
      text = text.replace(`Deal ${effect.amount} `, `Deal ${damage} `);
      if (effect.against) text = text.replace(`or ${effect.amount + effect.against.amount} against`, `or ${damage + effect.against.amount} against`);
    } else if (effect.type === 'hpCost') {
      const cost = hpCostOf(unit, effect.amount);
      text = text.replace(`Pay ${effect.amount} Health`, cost ? `Pay ${cost} Health` : 'No cost at 1 Health');
    }
  }
  return text;
}
