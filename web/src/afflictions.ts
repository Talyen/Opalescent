// Afflictions: what a hero becomes when a Resolve check fails at 0 Sanity.
// Each one is a single readable flaw whose rule matches its name.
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
    id: 'stalwart', name: 'Stalwart',
    subtitle: 'A steady hand finds the killing stroke.',
    desc: 'Deals 1 more damage'
  },
  {
    id: 'vigilant', name: 'Vigilant',
    subtitle: 'Every opening closes.',
    desc: 'Gain 2 Block at turn start'
  },
  {
    id: 'inspiring', name: 'Inspiring',
    subtitle: 'One voice steadies the others.',
    desc: 'Each turn, restore 1 Sanity to the ally with the least'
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

// Keep the order stable for seeded replays.
export const AFFLICTIONS: readonly Outcome<AfflictionId>[] = [
  {
    id: 'terrified',
    name: 'Terrified',
    subtitle: 'Nerve gone, they shrink from every shadow.',
    desc: 'Cowers 1 turn in 3'
  },
  {
    id: 'wrathful',
    name: 'Wrathful',
    subtitle: 'Rage spills out at friend and foe alike.',
    desc: 'Deals 1 more damage\nOther heroes lose 1 Sanity each turn'
  },
  {
    id: 'haunted',
    name: 'Haunted',
    subtitle: 'Old wounds open anew.',
    desc: 'Lose 1 Health at turn start, down to 1'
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
    desc: 'Refuses Health, Block, Armor, Thorns and Sanity from other heroes'
  },
  {
    id: 'distracted',
    name: 'Distracted',
    subtitle: 'The simplest drill slips from memory.',
    desc: 'Skill cooldown only ticks on even rounds'
  },
  {
    id: 'reckless',
    name: 'Reckless',
    subtitle: 'Guard dropped, blade swinging wild.',
    desc: 'Single-target attacks hit a random enemy\nEnemy hits deal 1 more damage'
  }
];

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
