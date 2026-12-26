// What a hero would bring to the party already gathered, drawn between two faces on a recruit's card.
// Each answer restates a synergy hook from content.ts.
import type { HeroId } from './content';
import type { AbilityEffect, Combatant } from './types';

const does = (hero: Combatant, match: (effect: AbilityEffect) => boolean) => hero.abilities.some((a) => a.effects.some(match));
const deals = (hero: Combatant, ...types: string[]) => does(hero, (e) => e.type === 'damage' && types.includes(e.damageType));

/** What the one sets off, and what the other does about it. */
type Answer = readonly [when: string, gain: string];
export interface Synergy { acting: Combatant; answering: Combatant; when: string; gain: string }

/** How each hero answers what another does, or null when that hero never sets it off. */
const ANSWERS: Record<HeroId, (other: Combatant) => Answer | null> = {
  hero_duelist: (o) => deals(o, 'bleed') ? ['Bleed', 'Gain 1 Block'] : null,
  hero_crimson: (o) => does(o, (e) => e.type === 'detonate' && e.status === 'bleed') ? ['Detonate', 'Restore 1 Health'] : null,
  hero_bodyguard: (o) => does(o, (e) => e.type === 'riposte') ? ['Parry', 'Gain 1 Forge'] : null,
  hero_flora: (o) => does(o, (e) => e.type === 'detonate') ? ['Detonate', 'Restore 1 Sanity']
    : deals(o, 'burn') ? ['Burn', 'Restore 1 Sanity'] : null,
  hero_melanthe: (o) => deals(o, 'freeze') ? ['Freeze', 'Delay 1 step']
    : deals(o, 'stun') ? ['Stun', 'Delay 1 step'] : null,
  hero_ysabel: (o) => does(o, (e) => e.type === 'thorns') ? ['Thorns', 'Gain 1 Thorns'] : null,
  hero_ondine: (o) => does(o, (e) => e.type === 'heal' && e.target !== 'self') ? ['Heal', 'Gain 1 Block'] : null,
  // Every hero has an Ultimate, so these two fit any party and are named last.
  hero_sevra: () => ['Ultimate', 'Call a 2 Physical follow-up'],
  hero_morrow: () => ['Ultimate', 'Hasten 1 step']
};
const ANY_PARTY: readonly string[] = ['hero_sevra', 'hero_morrow'];

/** The best single reason to bring `hero` along, whichever of the two answers the other. */
export function synergyWith(hero: Combatant, party: readonly Combatant[]): Synergy | null {
  const others = party.filter((h) => h.currentHP > 0 && h.id !== hero.id);
  const pairs = others.flatMap((other) => [[hero, other], [other, hero]] as const)
    .sort(([a], [b]) => Number(ANY_PARTY.includes(a.id)) - Number(ANY_PARTY.includes(b.id)));
  for (const [answering, acting] of pairs) {
    const answer = ANSWERS[answering.id as HeroId](acting);
    if (answer) return { acting, answering, when: answer[0], gain: answer[1] };
  }
  return null;
}
