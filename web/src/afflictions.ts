// What a hero becomes when Resolve is tested at 0 Sanity.
// Each outcome is a single readable strength or flaw whose rule matches its name.
import type { HeroId } from './content';
import type { AfflictionId, VirtueId } from './types';

interface Outcome<Id> {
  id: Id;
  /** One word, shown on the Resolve banner and the status icon. */
  name: string;
  /** Banner line: how the break looks. */
  subtitle: string;
  /** Status description: what it does, in keyword wording. */
  desc: string;
}

export const VIRTUES: readonly Outcome<VirtueId>[] = [
  {
    id: 'stalwart', name: 'Valiant',
    subtitle: 'A steady hand finds the killing stroke.',
    desc: 'Deal 1 more damage'
  },
  {
    id: 'vigilant', name: 'Vigilant',
    subtitle: 'Every opening closes.',
    desc: 'Gain 2 Block at turn start'
  },
  {
    id: 'inspiring', name: 'Inspiring',
    subtitle: 'One voice steadies the others.',
    desc: 'Each turn, the hero with the least Sanity restores 1'
  },
  {
    id: 'focused', name: 'Focused',
    subtitle: 'The din of battle falls away.',
    desc: 'Ultimate charges twice as fast'
  },
  {
    id: 'resilient', name: 'Resilient',
    subtitle: 'Each breath brings fresh strength.',
    desc: 'Restore 1 Health at turn start'
  }
];

export const virtueById = (id: VirtueId) => VIRTUES.find((v) => v.id === id)!;

export const AFFLICTIONS: readonly Outcome<AfflictionId>[] = [
  {
    id: 'terrified',
    name: 'Terrified',
    subtitle: 'Nerve gone, they shrink from every shadow.',
    desc: '1 in 3 chance to skip a turn'
  },
  {
    id: 'wrathful',
    name: 'Wrathful',
    subtitle: 'Rage spills out at friend and foe alike.',
    desc: 'Deal 1 more damage\nOther heroes lose 1 Sanity each turn'
  },
  {
    id: 'haunted',
    name: 'Haunted',
    subtitle: 'The dead keep taking their due.',
    desc: 'Lose 1 Health at turn start, but never fall'
  },
  {
    id: 'despairing',
    name: 'Despairing',
    subtitle: 'Why fight? The dark has already won.',
    desc: 'Ultimate stops charging'
  },
  {
    id: 'paranoid',
    name: 'Paranoid',
    subtitle: 'Every hand reaching out hides a knife.',
    desc: 'Refuses help from other heroes'
  },
  {
    id: 'distracted',
    name: 'Distracted',
    subtitle: 'The simplest drill slips from memory.',
    desc: 'Skill recharges half as fast'
  },
  {
    id: 'reckless',
    name: 'Reckless',
    subtitle: 'Guard dropped, blade swinging wild.',
    desc: 'Single attacks hit a random enemy\nTake 1 more damage from hits'
  }
];

/** Every hero breaks and rallies in one known way, so a player can plan for whose Sanity runs low. */
export const NATURES: Readonly<Record<HeroId, { virtue: VirtueId; affliction: AfflictionId }>> = {
  hero_duelist: { virtue: 'focused', affliction: 'reckless' },
  hero_crimson: { virtue: 'stalwart', affliction: 'wrathful' },
  hero_bodyguard: { virtue: 'vigilant', affliction: 'haunted' },
  hero_flora: { virtue: 'inspiring', affliction: 'despairing' },
  hero_melanthe: { virtue: 'focused', affliction: 'paranoid' },
  hero_ysabel: { virtue: 'resilient', affliction: 'haunted' },
  hero_sevra: { virtue: 'stalwart', affliction: 'paranoid' },
  hero_ondine: { virtue: 'inspiring', affliction: 'terrified' },
  hero_morrow: { virtue: 'vigilant', affliction: 'distracted' }
};
export type Verdict = 'virtue' | 'affliction';

export const afflictionById = (id: AfflictionId) => AFFLICTIONS.find((a) => a.id === id)!;

export const RESOLVE_MS = 1950;
export const resolveArt = (id: VirtueId | AfflictionId) => `assets/cards/resolve_${id}.webp`;
export const outcomes = [
  ...VIRTUES.map(v => ({ ...v, kind: 'Virtue' as const })),
  ...AFFLICTIONS.map(a => ({ ...a, kind: 'Affliction' as const }))
];
export type ResolveOutcome = (typeof outcomes)[number];

/** Chance a Terrified hero cowers instead of acting. */
export const COWER_CHANCE = 1 / 3;
