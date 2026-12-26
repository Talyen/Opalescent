// Each ability has a second form, opened by a level or a rank. A form trades one strength for another, so the
// player gains a choice rather than power. Heroes picks which form a hero brings on their next run.
import type { HeroId } from './content';
import type { AbilityEffect, AbilityKind, Combatant } from './types';

export interface Technique {
  gate: 'Lv 3' | 'Lv 5' | 'Rank 2';
  kind: AbilityKind;
  name: string;
  /** What changes, for the path of levels and ranks. */
  detail: string;
  /** The whole ability in its second form. */
  description: string;
  effects: readonly AbilityEffect[];
}

type Form = readonly [name: string, detail: string, description: string, effects: readonly AbilityEffect[]];
const forms = (basic: Form, skill: Form, ultimate: Form): readonly Technique[] => {
  const make = (kind: AbilityKind, gate: Technique['gate'], [name, detail, description, effects]: Form): Technique =>
    ({ kind, gate, name, detail, description, effects });
  return [make('basic', 'Lv 3', basic), make('skill', 'Lv 5', skill), make('ultimate', 'Rank 2', ultimate)];
};

export const TECHNIQUES: Record<HeroId, readonly Technique[]> = {
  hero_duelist: forms(
    ['Guarded Lunge', 'Lunge deals 1 less damage and grants 2 Block', 'Deal 1 Physical damage\nGain 2 Block', [
      { type: 'damage', amount: 1, damageType: 'physical' },
      { type: 'shield', amount: 2, target: 'self' }
    ]],
    ['Keen Riposte', 'Riposte grants 1 Forge in place of 1 Block', 'Gain 1 Block and 1 Forge\nParry the next attack and counter with Bleed\nFrayed: Restore 1 Sanity on parry', [
      { type: 'shield', amount: 1, target: 'self' },
      { type: 'forge', amount: 1, target: 'self' },
      { type: 'riposte' }
    ]],
    ['Open Vein', 'Sever deals 1 more damage but leaves Bleed to run', 'Deal 3 Bleed damage to all enemies', [
      { type: 'damage', amount: 3, damageType: 'bleed' }
    ]]
  ),
  hero_crimson: forms(
    ['Crimson Draught', 'Siphon deals 2 Bleed damage instead of 3 Physical', 'Deal 2 Bleed damage\nLeech', [
      { type: 'damage', amount: 2, damageType: 'bleed', leech: true }
    ]],
    ['Lesser Tithe', 'Tithe costs no Health and deals 1 less damage', 'Deal 1 Bleed damage to all enemies\nFrayed: Deal 1 more damage', [
      { type: 'damage', amount: 1, damageType: 'bleed', frayedDamage: 1 }
    ]],
    ['Red Chalice', 'Communion deals 1 less damage and restores 1 Sanity to every hero', 'Deal 2 Bleed damage to all enemies\nEvery hero Leeches and restores 1 Sanity', [
      { type: 'damage', amount: 2, damageType: 'bleed', partyLeech: true },
      { type: 'sanity', amount: 1, target: 'side' }
    ]]
  ),
  hero_bodyguard: forms(
    ['Iron Stance', 'Rebuke deals 1 less damage and grants 2 Block instead of Armor', 'Deal 2 Stun damage\nGain 2 Block', [
      { type: 'damage', amount: 2, damageType: 'stun' },
      { type: 'shield', amount: 2, target: 'self' }
    ]],
    ['Unbroken Ward', 'Interpose grants 1 Armor instead of Thorns', 'A hero gains 3 Block and 1 Armor\nThey restore 1 Sanity, or 2 if Frayed', [
      { type: 'shield', amount: 3, target: 'targets' },
      { type: 'armor', amount: 1, target: 'targets' },
      { type: 'sanity', amount: 1, target: 'targets', frayedBonus: 1 }
    ]],
    ['Wall of Blades', 'Aegis grants 1 Forge in place of 1 Armor', 'Every hero gains 1 Armor, 1 Forge and 1 Sanity', [
      { type: 'armor', amount: 1, target: 'targets' },
      { type: 'forge', amount: 1, target: 'targets' },
      { type: 'sanity', amount: 1, target: 'targets' }
    ]]
  ),
  hero_flora: forms(
    ['Warm Tallow', 'Tallow deals 3 Holy damage instead of Burn and restores 1 Sanity', 'Deal 3 Holy damage\nRestore 1 Sanity', [
      { type: 'damage', amount: 3, damageType: 'holy' },
      { type: 'sanity', amount: 1, target: 'self' }
    ]],
    ['Bright Vigil', 'Kindle restores 1 Health to every hero instead of 2 to Flora', 'Every hero restores 1 Health\nEvery hero restores 1 Sanity, or 2 if Frayed', [
      { type: 'heal', amount: 1, target: 'targets' },
      { type: 'sanity', amount: 1, target: 'targets', frayedBonus: 1 }
    ]],
    ['Last Ember', 'Pyre leaves Burn to run and restores 1 Sanity to every hero', 'Deal 2 Burn damage to all enemies\nEvery hero restores 1 Sanity', [
      { type: 'damage', amount: 2, damageType: 'burn' },
      { type: 'sanity', amount: 1, target: 'side' }
    ]]
  ),
  hero_melanthe: forms(
    ['Rime Shell', 'Hoarfrost deals 1 less damage and grants 2 Block', 'Deal 1 Freeze damage\nGain 2 Block', [
      { type: 'damage', amount: 1, damageType: 'freeze' },
      { type: 'shield', amount: 2, target: 'self' }
    ]],
    ['Deep Frost', 'Stillness grants 1 Armor in place of 1 Block and delays enemies 1 step', 'Deal 2 Freeze damage to all enemies\nGain 1 Block and 1 Armor\nDelay enemies 1 step', [
      { type: 'damage', amount: 2, damageType: 'freeze' },
      { type: 'shield', amount: 1, target: 'self' },
      { type: 'armor', amount: 1, target: 'self' },
      { type: 'delay', steps: 1 }
    ]],
    ['Quiet Snowfall', 'Winterfall restores 1 Sanity to every hero instead of Block', 'Deal 3 Freeze damage to all enemies\nEvery hero restores 1 Sanity', [
      { type: 'damage', amount: 3, damageType: 'freeze' },
      { type: 'sanity', amount: 1, target: 'side' }
    ]]
  ),
  hero_ysabel: forms(
    ['Thorn Prick', 'Nightshade deals 1 less damage and grants 2 Thorns', 'Deal 1 Poison damage\nGain 2 Thorns', [
      { type: 'damage', amount: 1, damageType: 'poison' },
      { type: 'thorns', amount: 2, target: 'self' }
    ]],
    ['Briar Mantle', 'Bramble grants Block to every hero instead of Thorns', 'Deal 1 Poison damage to all enemies\nEvery hero gains 1 Block', [
      { type: 'damage', amount: 1, damageType: 'poison' },
      { type: 'shield', amount: 1, target: 'side' }
    ]],
    ['Bitter Bloom', 'Blight leaves Poison to run and grants 1 Thorns to every hero', 'Deal 2 Poison damage to all enemies\nEvery hero gains 1 Thorns', [
      { type: 'damage', amount: 2, damageType: 'poison' },
      { type: 'thorns', amount: 1, target: 'side' }
    ]]
  ),
  hero_sevra: forms(
    ['Braced Stance', 'Pommel grants 1 Block instead of Forge', 'Deal 2 Stun damage\nGain 1 Block', [
      { type: 'damage', amount: 2, damageType: 'stun' },
      { type: 'shield', amount: 1, target: 'self' }
    ]],
    ['Iron Banner', 'Rally restores 1 Sanity to every hero instead of granting Forge', 'Every hero gains 2 Block and restores 1 Sanity', [
      { type: 'shield', amount: 2, target: 'targets' },
      { type: 'sanity', amount: 1, target: 'targets' }
    ]],
    ['Commander’s Seal', 'Verdict grants 1 Forge to every hero instead of Armor and calls a follow-up', 'Deal 3 Stun damage to all enemies\nEvery hero gains 1 Forge\nAnother hero deals 2 Physical damage', [
      { type: 'damage', amount: 3, damageType: 'stun' },
      { type: 'forge', amount: 1, target: 'side' },
      { type: 'assist', amount: 2, damageType: 'physical' }
    ]]
  ),
  hero_ondine: forms(
    ['Moonlit Guard', 'Crescent grants 1 Block instead of Sanity', 'Deal 3 Holy damage\nGain 1 Block', [
      { type: 'damage', amount: 3, damageType: 'holy' },
      { type: 'shield', amount: 1, target: 'self' }
    ]],
    ['Full Tide', 'Waxing grants 2 more Block and restores 1 less Health', 'A hero restores 2 Health and gains 4 Block', [
      { type: 'heal', amount: 2, target: 'targets' },
      { type: 'shield', amount: 4, target: 'targets' }
    ]],
    ['New Moon', 'Eclipse restores 1 Sanity to every hero in place of 1 Health', 'Deal 3 Holy damage to all enemies\nEvery hero restores 1 Health and 1 Sanity', [
      { type: 'damage', amount: 3, damageType: 'holy' },
      { type: 'heal', amount: 1, target: 'side' },
      { type: 'sanity', amount: 1, target: 'side' }
    ]]
  ),
  hero_morrow: forms(
    ['Bright Splinter', 'Splinter deals Holy damage and nothing more when Frayed', 'Deal 3 Holy damage', [
      { type: 'damage', amount: 3, damageType: 'holy' }
    ]],
    ['Gilded Seam', 'Mend grants 2 Block instead of Forge and hastens the hero 1 step', 'A hero restores 3 Health and 1 Sanity\nGain 2 Block and act 1 step sooner', [
      { type: 'heal', amount: 3, target: 'targets' },
      { type: 'sanity', amount: 1, target: 'targets' },
      { type: 'shield', amount: 2, target: 'targets' },
      { type: 'haste', steps: 1, target: 'targets' }
    ]],
    ['White Light', 'Prism leaves Bleed, Burn and Poison to run and grants 1 Forge to every hero', 'Deal 3 Holy damage to all enemies\nEvery hero gains 1 Forge', [
      { type: 'damage', amount: 3, damageType: 'holy' },
      { type: 'forge', amount: 1, target: 'side' }
    ]]
  )
};

/** Whether a hero already brings this ability in its second form. */
export const inSecondForm = (hero: Combatant, { kind, description }: Technique) =>
  hero.abilities.some((a) => a.kind === kind && a.description === description);

/** Puts one ability into its second form. */
export function applyTechnique(hero: Combatant, { kind, description, effects }: Technique) {
  const ability = hero.abilities.find((a) => a.kind === kind);
  if (!ability) return;
  ability.description = description;
  ability.effects = effects.map((e) => ({ ...e }));
}
