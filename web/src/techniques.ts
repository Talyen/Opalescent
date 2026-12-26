// Each ability has a second form, opened by a level. A form swaps one line of the ability for another and leaves
// the rest alone, so what it costs and what it brings can be read in one glance. Heroes picks which form a hero brings on their next run.
import { type HeroId, makeHero, ROSTER } from './content';
import type { DamageType } from './keywordRules';
import { KEYWORDS } from './keywords';
import type { AbilityEffect, AbilityKind, Combatant, Curio } from './types';

export interface Technique {
  gate: 'Lv 3' | 'Lv 5' | 'Lv 6';
  kind: AbilityKind;
  name: string;
  /** The one line of the ability that goes, and what stands in its place. */
  lost: string;
  gained: string;
  /** The whole ability in its second form. */
  description: string;
  effects: readonly AbilityEffect[];
}

type Form = readonly [name: string, lost: string, gained: string, effects: readonly AbilityEffect[]];
const FORMS: Record<HeroId, readonly [basic: Form, skill: Form, ultimate: Form]> = {
  hero_duelist: [
    ['Barbed Lunge', 'Deal 2 Physical damage', 'Deal 1 Bleed damage', [
      { type: 'damage', amount: 1, damageType: 'bleed' }
    ]],
    ['Keen Riposte', 'Gain 2 Block', 'Gain 1 Forge', [
      { type: 'forge', amount: 1, target: 'self' },
      { type: 'riposte' }
    ]],
    ['Crippling Cut', 'Detonate all enemy Bleed', 'Delay enemies 1 step', [
      { type: 'damage', amount: 2, damageType: 'bleed' },
      { type: 'delay', steps: 1 }
    ]]
  ],
  hero_crimson: [
    ['Crimson Draught', 'Deal 3 Physical damage', 'Deal 2 Bleed damage', [
      { type: 'damage', amount: 2, damageType: 'bleed', leech: true }
    ]],
    ['Quiet Tithe', 'Frayed: Deal 1 more damage', 'Restore 1 Sanity', [
      { type: 'hpCost', amount: 2 },
      { type: 'damage', amount: 2, damageType: 'bleed', against: { state: 'bleed', amount: 1 } },
      { type: 'sanity', amount: 1, target: 'self' }
    ]],
    ['Red Chalice', 'Every hero Leeches', 'Every hero restores 2 Sanity', [
      { type: 'damage', amount: 2, damageType: 'bleed', against: { state: 'bleed', amount: 2 } },
      { type: 'sanity', amount: 2, target: 'side' }
    ]]
  ],
  hero_bodyguard: [
    ['Iron Stance', 'Gain 1 Armor', 'Gain 2 Block', [
      { type: 'damage', amount: 3, damageType: 'stun' },
      { type: 'shield', amount: 2, target: 'self' }
    ]],
    ['Unbroken Ward', 'Gain 2 Thorns', 'They gain 1 Armor', [
      { type: 'shield', amount: 3, target: 'targets' },
      { type: 'sanity', amount: 1, target: 'targets', frayedBonus: 1 },
      { type: 'armor', amount: 1, target: 'targets' }
    ]],
    ['Wall of Blades', 'Every hero gains 2 Armor', 'Every hero gains 2 Forge', [
      { type: 'forge', amount: 2, target: 'targets' },
      { type: 'sanity', amount: 1, target: 'targets' }
    ]]
  ],
  hero_flora: [
    ['Warm Tallow', 'Deal 2 Burn damage', 'Deal 3 Holy damage', [
      { type: 'damage', amount: 3, damageType: 'holy' }
    ]],
    ['Bright Vigil', 'Restore 2 Health', 'Every hero restores 1 Health', [
      { type: 'heal', amount: 1, target: 'targets' },
      { type: 'sanity', amount: 1, target: 'targets', frayedBonus: 1 }
    ]],
    ['Last Ember', 'Detonate all enemy Burn', 'Every hero restores 2 Sanity', [
      { type: 'damage', amount: 2, damageType: 'burn' },
      { type: 'sanity', amount: 2, target: 'side' }
    ]]
  ],
  hero_melanthe: [
    ['Ice Pick', 'Deal 2 Freeze damage', 'Deal 3 Physical damage', [
      { type: 'damage', amount: 3, damageType: 'physical' }
    ]],
    ['Deep Frost', 'Gain 2 Block', 'Delay enemies 1 step', [
      { type: 'damage', amount: 2, damageType: 'freeze' },
      { type: 'delay', steps: 1 }
    ]],
    ['Quiet Snowfall', 'Every hero gains 2 Block', 'Every hero restores 1 Sanity', [
      { type: 'damage', amount: 2, damageType: 'freeze', against: { state: 'delayed', amount: 2 } },
      { type: 'sanity', amount: 1, target: 'side' }
    ]]
  ],
  hero_ysabel: [
    ['Thorn Prick', 'Deal 2 Poison damage', 'Deal 3 Nature damage', [
      { type: 'damage', amount: 3, damageType: 'nature' }
    ]],
    ['Briar Mantle', 'Every hero gains 1 Thorns', 'Every hero gains 2 Block', [
      { type: 'damage', amount: 1, damageType: 'poison', against: { state: 'poison', amount: 1 } },
      { type: 'shield', amount: 2, target: 'side' }
    ]],
    ['Bitter Bloom', 'Detonate all enemy Poison', 'Every hero gains 2 Thorns', [
      { type: 'damage', amount: 2, damageType: 'poison' },
      { type: 'thorns', amount: 2, target: 'side' }
    ]]
  ],
  hero_sevra: [
    ['Braced Stance', 'Gain 1 Forge', 'Gain 2 Block', [
      { type: 'damage', amount: 2, damageType: 'stun' },
      { type: 'shield', amount: 2, target: 'self' }
    ]],
    ['Iron Banner', 'Every hero gains 1 Forge', 'Every hero gains 1 Armor', [
      { type: 'armor', amount: 1, target: 'targets' },
      { type: 'shield', amount: 2, target: 'targets' },
      { type: 'sanity', amount: 1, target: 'targets', frayedOnly: true }
    ]],
    ['Commander’s Seal', 'Gain 2 Armor', 'Every hero gains 1 Forge', [
      { type: 'damage', amount: 2, damageType: 'stun', against: { state: 'delayed', amount: 2 } },
      { type: 'forge', amount: 1, target: 'side' }
    ]]
  ],
  hero_ondine: [
    ['Moonlit Guard', 'Restore 1 Sanity', 'Gain 2 Block', [
      { type: 'damage', amount: 3, damageType: 'holy' },
      { type: 'shield', amount: 2, target: 'self' }
    ]],
    ['Full Tide', 'They gain 2 Block', 'They restore 2 Sanity', [
      { type: 'heal', amount: 3, target: 'targets' },
      { type: 'sanity', amount: 2, target: 'targets' }
    ]],
    ['New Moon', 'Every hero restores 2 Health', 'Every hero restores 2 Sanity', [
      { type: 'damage', amount: 3, damageType: 'holy', against: { state: 'delayed', amount: 1 } },
      { type: 'sanity', amount: 2, target: 'side' }
    ]]
  ],
  hero_morrow: [
    ['Bright Splinter', 'Deal 3 Physical damage', 'Deal 3 Holy damage', [
      { type: 'damage', amount: 3, damageType: 'holy', frayedDamage: 1 }
    ]],
    ['Gilded Seam', 'They gain 1 Forge', 'Hasten them 1 step', [
      { type: 'heal', amount: 3, target: 'targets' },
      { type: 'sanity', amount: 1, target: 'targets' },
      { type: 'haste', steps: 1, target: 'targets' }
    ]],
    ['White Light', 'Detonate all enemy Bleed, Burn and Poison', 'Every hero gains 1 Forge', [
      { type: 'damage', amount: 3, damageType: 'holy' },
      { type: 'forge', amount: 1, target: 'side' }
    ]]
  ]
};

const GATES = ['Lv 3', 'Lv 5', 'Lv 6'] as const;
const KINDS = ['basic', 'skill', 'ultimate'] as const;
/** Each form in full. Its words come from the ability itself, so the two can never differ by more than that line. */
export const TECHNIQUES = Object.fromEntries(ROSTER.map((id): [HeroId, readonly Technique[]] => [id, FORMS[id].map(([name, lost, gained, effects], i) => {
  const kind = KINDS[i];
  const { description } = makeHero(id, 0).abilities.find((a) => a.kind === kind)!;
  return { kind, gate: GATES[i], name, lost, gained, effects, description: description.split('\n').map((line) => (line === lost ? gained : line)).join('\n') };
})])) as Record<HeroId, readonly Technique[]>;

/** An ability as it reads with whatever this run has joined to it. */
const withJoined = (description: string, joined?: { line: string }) => joined ? `${description}\n${joined.line}` : description;

/** Whether a hero already brings this ability in its second form. */
export const inSecondForm = (hero: Combatant, { kind, description }: Technique) =>
  hero.abilities.some((a) => a.kind === kind && a.description === withJoined(description, a.joined));

/** Puts one ability into its second form. */
export function applyTechnique(hero: Combatant, { kind, description, effects }: Technique) {
  const ability = hero.abilities.find((a) => a.kind === kind);
  if (!ability) return;
  ability.description = withJoined(description, ability.joined);
  ability.effects = [...effects, ...(ability.joined ? [ability.joined.effect] : [])].map((e) => ({ ...e }));
}

/** What a companion or a curio brings that another hero's ability can join. */
type Source = Extract<DamageType, 'burn' | 'bleed' | 'poison' | 'stun' | 'freeze'> | 'thorns';

interface Join {
  kind: AbilityKind;
  name: string;
  needs: Source;
  /** What it adds, for its card. */
  detail: string;
  /** The line it adds to the ability. */
  line: string;
  effect: AbilityEffect;
}
/** A join on offer, with who would learn it and whose work it builds on. */
export interface Joined extends Join { hero: HeroId; builds: string; /** The portrait or the curio's id it builds on. */ from: string }

const detonates = (kind: AbilityKind, ability: string, name: string, needs: 'burn' | 'bleed' | 'poison'): Join => ({
  kind, name, needs, detail: `${ability} also detonates ${KEYWORDS[needs].label}`, line: `Detonate all enemy ${KEYWORDS[needs].label}`,
  effect: { type: 'detonate', status: needs }
});
const deals = (kind: AbilityKind, ability: string, name: string, needs: Exclude<Source, 'thorns'>, all = false): Join => ({
  kind, name, needs, detail: `${ability} also deals 1 ${KEYWORDS[needs].label} damage`, line: `Deal 1 ${KEYWORDS[needs].label} damage${all ? ' to all enemies' : ''}`,
  effect: { type: 'damage', amount: 1, damageType: needs }
});

/**
 * What spoils can join to a hero's ability, offered only while someone or something else in the party already does it. A form
 * trades one strength for another. A join adds to a plan the party has begun, so each leads to another.
 */
export const JOINS: Record<HeroId, readonly Join[]> = {
  hero_duelist: [detonates('ultimate', 'Sever', 'Cinder Cut', 'burn'), detonates('ultimate', 'Sever', 'Lanced Wound', 'poison'), deals('basic', 'Lunge', 'Rimed Edge', 'freeze')],
  hero_crimson: [deals('ultimate', 'Communion', 'Tainted Cup', 'poison', true), deals('basic', 'Siphon', 'Heavy Draught', 'stun'), deals('basic', 'Siphon', 'Mulled Blood', 'burn')],
  hero_bodyguard: [
    { kind: 'ultimate', name: 'Briar Wall', needs: 'thorns', detail: 'Aegis also grants every hero 1 Thorns', line: 'Every hero gains 1 Thorns', effect: { type: 'thorns', amount: 1, target: 'side' } },
    deals('basic', 'Rebuke', 'Cold Iron', 'freeze'),
    deals('basic', 'Rebuke', 'Branding Iron', 'burn')
  ],
  hero_flora: [detonates('ultimate', 'Pyre', 'Blood Candle', 'bleed'), detonates('ultimate', 'Pyre', 'Bitter Smoke', 'poison'), deals('basic', 'Tallow', 'Snuffed Wick', 'stun')],
  hero_melanthe: [deals('ultimate', 'Winterfall', 'Black Ice', 'stun', true), deals('basic', 'Hoarfrost', 'Frosted Nettle', 'poison'), deals('basic', 'Hoarfrost', 'Ice Splinters', 'bleed')],
  hero_ysabel: [detonates('ultimate', 'Blight', 'Red Harvest', 'bleed'), detonates('ultimate', 'Blight', 'Stubble Fire', 'burn'), deals('basic', 'Nightshade', 'Frostbitten Root', 'freeze')],
  hero_sevra: [deals('basic', 'Pommel', 'Winter Drill', 'freeze'), deals('basic', 'Pommel', 'Open Guard', 'bleed'), deals('basic', 'Pommel', 'Banked Coals', 'burn')],
  hero_ondine: [
    { kind: 'skill', name: 'Barbed Tide', needs: 'thorns', detail: 'Waxing also grants 1 Thorns', line: 'They gain 1 Thorns', effect: { type: 'thorns', amount: 1, target: 'targets' } },
    deals('basic', 'Crescent', 'Lantern Moon', 'burn'),
    deals('basic', 'Crescent', 'Spring Tide', 'stun')
  ],
  hero_morrow: [deals('basic', 'Splinter', 'Smoked Glass', 'burn'), deals('basic', 'Splinter', 'Red Glass', 'bleed'), deals('ultimate', 'Prism', 'Black Prism', 'freeze', true)]
};

/** Curios that bring a status without a hero to cause it. */
const CURIO_SOURCES: Partial<Record<Source, readonly string[]>> = {
  burn: ['cinder_lens', 'ashen_seal'], bleed: ['bloodletters_hook'], thorns: ['crown_gilded_thorns']
};

const brings = (hero: Combatant, needs: Source) =>
  hero.abilities.some((a) => a.effects.some((e) => (e.type === 'damage' ? e.damageType === needs : e.type === 'thorns' && needs === 'thorns')));

/** Joins the party could take up now. An ability holds one, so its words stay short. */
export function openJoins(heroes: readonly Combatant[], curios: readonly Curio[]): Joined[] {
  const living = heroes.filter((h) => h.currentHP > 0);
  return living.flatMap((hero) => JOINS[hero.id as HeroId].flatMap((join): Joined[] => {
    if (hero.abilities.find((a) => a.kind === join.kind)?.joined) return [];
    const ally = living.find((h) => h !== hero && brings(h, join.needs));
    const curio = curios.find((c) => CURIO_SOURCES[join.needs]?.includes(c.id));
    if (!ally && !curio) return [];
    return [{ ...join, hero: hero.id as HeroId, builds: ally ? `${ally.name}’s ${KEYWORDS[join.needs].label}` : curio!.name, from: ally ? ally.portraitPath : curio!.id }];
  }));
}

/** Adds what a join brings to its ability, for the rest of the run. */
export function joinAbility(hero: Combatant, { kind, line, effect }: Join) {
  const ability = hero.abilities.find((a) => a.kind === kind);
  if (!ability || ability.joined) return;
  ability.joined = { line, effect: { ...effect } };
  ability.description = withJoined(ability.description, ability.joined);
  ability.effects = [...ability.effects, { ...effect }];
}
