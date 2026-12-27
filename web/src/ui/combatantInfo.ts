// What the HUD says about a combatant: active statuses and cooldowns.
import { afflictionById, NATURES, resolveArt, virtueById } from '../afflictions';
import { HABIT, type HeroId } from '../content';
import { enemySkillCooldown, getEffectiveSanityTier, hpCostOf, isFrayed, outgoingDamage, SANITY_LUCID } from '../engine';
import { BURDENS } from '../deeps';
import { type IconName, iconSvg } from '../icons';
import { skipMeter } from '../keywordRules';
import { KEYWORDS } from '../keywords';
import type { Ability, AbilityKind, Combatant } from '../types';
import { PALETTE } from '../palette';
import { formatLines, ICON_SM } from './dom';

/** `count` is a stack size. With `of` it is how full a meter is, which is drawn under the health bar. */
export type Status = { icon: IconName; color: string; name: string; desc: string; count?: number; of?: number; art?: string };

/** A status and its amount, such as Bleed 3 or Stun and Freeze 2/6. */
export const statusLabel = ({ name, count, of }: Status) => of ? `${name} ${count}/${of}` : count ? `${name} ${count}` : name;

const STACKS: Array<{ key: 'armor' | 'forge' | 'thorns' | 'bleed' | 'burn' | 'poison'; icon: IconName }> = [
  { key: 'armor', icon: 'shieldChevron' },
  { key: 'forge', icon: 'hammer' },
  { key: 'thorns', icon: 'cactus' },
  { key: 'bleed', icon: 'drop' },
  { key: 'burn', icon: 'flame' },
  { key: 'poison', icon: 'flask' }
];

const DOTS: readonly string[] = ['bleed', 'burn', 'poison'];

/** The two ways Resolve can go for a hero, which never change. */
export const natureOf = (u: Combatant) => {
  const { virtue, affliction } = NATURES[u.id as HeroId];
  return { virtue: virtueById(virtue), affliction: afflictionById(affliction) };
};
/** The strength and the flaw a hero carries, wherever that hero is described. */
export const natureHtml = ({ virtue, affliction }: ReturnType<typeof natureOf>) => `<div class="natures">${([['crown', 'var(--gold-light)', virtue], ['skull', 'var(--foe-bright)', affliction]] as const).map(([icon, color, o]) =>
  `<div>${iconSvg(icon, { size: ICON_SM, color })}<b>${o.name}</b>${formatLines(o.desc)}</div>`).join('')}</div>`;
const natureNames = (u: Combatant) => { const { virtue, affliction } = natureOf(u); return `${virtue.name} or ${affliction.name}`; };

/** Active statuses only. */
export function statuses(u: Combatant): Status[] {
  const out: Status[] = [];
  if (u.riposte) out.push({ icon: 'swords', color: PALETTE.goldLight, name: 'Riposte', desc: 'Parries the next attack and counters with Bleed' });
  if (u.shield > 0) out.push({ icon: 'shield', color: KEYWORDS.block.color, name: 'Block', desc: KEYWORDS.block.description, count: u.shield });
  for (const { key, icon } of STACKS) {
    const n = u.status[key];
    if (n > 0) out.push({ icon, color: KEYWORDS[key].color, name: KEYWORDS[key].label, desc: DOTS.includes(key) ? `Lose ${n} Health next turn\nThen halves` : KEYWORDS[key].description, count: n });
  }
  if (u.status.skipTurns > 0) {
    out.push(u.skipCause === 'freeze'
      ? { icon: 'snowflake', color: KEYWORDS.freeze.color, name: 'Frozen', desc: 'Skips the next turn' }
      : { icon: 'spiral', color: KEYWORDS.stun.color, name: 'Stunned', desc: 'Skips the next turn' });
  } else if (u.status.skipBuildup > 0 || u.status.ccImmunityTurns > 0) {
    const immune = u.status.ccImmunityTurns;
    out.push({
      icon: 'spiral', color: immune ? PALETTE.textMuted : KEYWORDS.stun.color, name: 'Stun and Freeze',
      desc: immune ? `Immune for ${immune} more ${immune === 1 ? 'turn' : 'turns'}` : 'When full: Skip a turn',
      count: u.status.skipBuildup, of: skipMeter(u.isHero, u.maxHP)
    });
  }
  if (u.burden) out.push({ icon: u.burden === 'sword' ? 'swords' : 'campfire', color: PALETTE.goldLight, name: BURDENS[u.burden].name, desc: `${BURDENS[u.burden].weight}\nLost if ${u.name} falls` });
  if (u.isHero) {
    const tier = getEffectiveSanityTier(u);
    if (tier === 'afflicted' && u.affliction) {
      const a = afflictionById(u.affliction);
      out.push({
        icon: 'skull', art: resolveArt(a.id), color: PALETTE.foeBright,
        name: a.name, desc: `${a.desc}\nEnds at ${SANITY_LUCID} Sanity, now ${u.sanity}`
      });
    } else if (tier === 'virtuous' && u.virtue) {
      const v = virtueById(u.virtue);
      out.push({ icon: 'crown', art: resolveArt(v.id), color: PALETTE.goldLight, name: v.name, desc: `${v.desc}\n${u.sanity} Sanity left before Resolve` });
    } else if (tier === 'frayed') out.push({ icon: 'brain', color: KEYWORDS.sanity.color, name: 'Frayed', desc: `${u.sanity} Sanity left\nAt 0: ${natureNames(u)}` });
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

// Keep the marks of identical creatures stable even when one falls or rises.
export function packMark(enemies: readonly Combatant[], unit: Combatant) {
  if (unit.isHero) return '';
  const siblings = enemies.filter(e => e.portraitPath === unit.portraitPath);
  return siblings.length > 1 ? ['I', 'II', 'III'][siblings.indexOf(unit)] ?? '' : '';
}
