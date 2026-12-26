// What a hero would bring to the party already gathered, in one line for the choice of a recruit.
// Each line restates a synergy hook from content.ts with both heroes named.
import type { HeroId } from './content';
import type { AbilityEffect, Combatant } from './types';

const does = (hero: Combatant, match: (effect: AbilityEffect) => boolean) => hero.abilities.some((a) => a.effects.some(match));
const deals = (hero: Combatant, ...types: string[]) => does(hero, (e) => e.type === 'damage' && types.includes(e.damageType));

/** How each hero answers what another does, or null when that hero never sets it off. */
const ANSWERS: Record<HeroId, (other: Combatant) => string | null> = {
  hero_duelist: (o) => deals(o, 'bleed') ? `gains 1 Block when ${o.name} causes Bleed` : null,
  hero_crimson: (o) => does(o, (e) => e.type === 'detonate' && e.status === 'bleed') ? `restores 1 Health when ${o.name} detonates Bleed` : null,
  hero_bodyguard: (o) => does(o, (e) => e.type === 'riposte') ? `gains 1 Forge when ${o.name} parries` : null,
  hero_flora: (o) => does(o, (e) => e.type === 'detonate') ? `restores 1 Sanity when ${o.name} detonates a status`
    : deals(o, 'burn') ? `restores 1 Sanity when ${o.name} causes Burn` : null,
  hero_melanthe: (o) => deals(o, 'freeze') ? `delays an enemy when ${o.name} Freezes it`
    : deals(o, 'stun') ? `delays an enemy when ${o.name} Stuns it` : null,
  hero_ysabel: (o) => does(o, (e) => e.type === 'thorns') ? `gains 1 Thorns when ${o.name} grants or gains Thorns` : null,
  hero_ondine: (o) => does(o, (e) => e.type === 'heal' && e.target !== 'self') ? `adds 1 Block when ${o.name} heals another hero` : null,
  // Every hero has an Ultimate, so these two fit any party and are named last.
  hero_sevra: (o) => `calls a follow-up when ${o.name} uses an Ultimate`,
  hero_morrow: (o) => `hastens ${o.name} after ${o.name}’s Ultimate`
};
const ANY_PARTY: readonly string[] = ['hero_sevra', 'hero_morrow'];

/** The best single reason to bring `hero` along, whichever of the two answers the other. */
export function synergyWith(hero: Combatant, party: readonly Combatant[]): string | null {
  const others = party.filter((h) => h.currentHP > 0 && h.id !== hero.id);
  const pairs = others.flatMap((other) => [[hero, other], [other, hero]] as const)
    .sort(([a], [b]) => Number(ANY_PARTY.includes(a.id)) - Number(ANY_PARTY.includes(b.id)));
  for (const [answering, acting] of pairs) {
    const line = ANSWERS[answering.id as HeroId](acting);
    if (line) return `${answering.name} ${line}`;
  }
  return null;
}
