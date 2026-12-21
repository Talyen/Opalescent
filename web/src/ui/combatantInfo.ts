// What the HUD says about a combatant: active statuses and cooldowns.
import { afflictionById, resolveArt, virtueById } from '../afflictions';
import { AFFLICTION_RELIEF, getEffectiveSanityTier, hpCostOf, isFrayed, outgoingDamage } from '../engine';
import type { IconName } from '../icons';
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

/** Active statuses only. */
export function statuses(u: Combatant): Status[] {
  const out: Status[] = [];
  if (u.riposte) out.push({ icon: 'swords', color: PALETTE.goldLight, name: 'Riposte', desc: 'Negates the next enemy attack\nCounters with Bleed' });
  if (u.shield > 0) out.push({ icon: 'shield', color: KEYWORDS.block.color, name: 'Block', desc: KEYWORDS.block.description, count: u.shield });
  for (const { key, icon } of STACKS) {
    const n = u.status[key];
    if (n > 0) out.push({ icon, color: KEYWORDS[key].color, name: KEYWORDS[key].label, desc: key === 'bleed' ? `Lose ${n} Health next turn, then clear Bleed` : KEYWORDS[key].description, count: n });
  }
  if (u.status.skipTurns > 0) {
    out.push(u.skipCause === 'freeze'
      ? { icon: 'snowflake', color: KEYWORDS.freeze.color, name: 'Frozen', desc: 'Skips next turn' }
      : { icon: 'spiral', color: KEYWORDS.stun.color, name: 'Stunned', desc: 'Skips next turn' });
  } else {
    if (u.status.stunBuildup > 0) out.push({ icon: 'spiral', color: KEYWORDS.stun.color, name: 'Stun', desc: KEYWORDS.stun.description, count: u.status.stunBuildup });
    if (u.status.freezeBuildup > 0) out.push({ icon: 'snowflake', color: KEYWORDS.freeze.color, name: 'Freeze', desc: KEYWORDS.freeze.description, count: u.status.freezeBuildup });
  }
  if (u.isHero) {
    const tier = getEffectiveSanityTier(u);
    if (tier === 'afflicted' && u.affliction) {
      const a = afflictionById(u.affliction);
      const quiet = u.sanity >= AFFLICTION_RELIEF;
      const state = quiet ? `Dormant until below ${AFFLICTION_RELIEF} Sanity` : `Dormant at ${AFFLICTION_RELIEF} Sanity or more`;
      out.push({
        icon: 'skull', art: resolveArt(a.id), color: quiet ? PALETTE.textMuted : PALETTE.foeBright,
        name: a.name, desc: `${u.sanity} Sanity\n${state}\n${a.desc}`
      });
    } else if (tier === 'virtuous' && u.virtue) {
      const v = virtueById(u.virtue);
      out.push({ icon: 'crown', art: resolveArt(v.id), color: PALETTE.goldLight, name: v.name, desc: `${v.desc}\n${u.sanity} Sanity left\nTest Resolve again at 0` });
    } else if (tier === 'frayed') out.push({ icon: 'brain', color: KEYWORDS.sanity.color, name: 'Frayed', desc: `${u.sanity} Sanity left\nTest Resolve at 0` });
  }
  if (u.isBoss && u.bossPhaseTwo && u.bossPhase) {
    out.push({ icon: 'zap', color: PALETTE.boss, name: u.bossPhase.status, desc: `${u.abilities[1].name} recharges 1 turn sooner` });
  }
  return out;
}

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
        text = text.replace(`Deal ${effect.frayedDamage} more damage while Frayed`, `Includes ${effect.frayedDamage} extra damage from Frayed`);
      }
      text = text.replace(`Deal ${effect.amount} `, `Deal ${damage} `);
    } else if (effect.type === 'hpCost') {
      const cost = hpCostOf(unit, effect.amount);
      text = text.replace(`Pay ${effect.amount} Health`, cost ? `Pay ${cost} Health` : 'No cost at 1 Health');
    }
  }
  return text;
}
