// Spoils after a won battle and curios after an elite or act boss (the Wish keyword: choose one of three).
// The engine applies them; the event screen shows them with icons of its own.
import type { Curio, EventId, RewardId } from './types';

export interface RewardDef {
  id: RewardId;
  title: string;
  /** What the offer does, in keyword wording. */
  detail: string;
  /** Kept for the rest of the run and listed in the pause menu. */
  curio?: Curio;
  /** Alternate art key when sharing an existing painted object. */
  artId?: string;
}

/** A spoil that is kept as a curio, worded the same on the card and in the pause menu. */
const curioReward = (id: RewardId, title: string, curioId: string, detail: string, artId?: string): RewardDef => ({
  id,
  title,
  detail,
  curio: { id: curioId, name: title, description: detail },
  ...(artId ? { artId } : {})
});

export const CROWN_DESCRIPTION = 'Battle Start: Every hero gains 2 Thorns\nA hero’s Thorns also charge their Ultimate 1 turn';
export const SALT_WARD_DESCRIPTION = 'Battle Start: Every hero gains 2 Block\nBlock also absorbs Sanity drain';
export const CINDER_LENS_DESCRIPTION = 'Hitting the same enemy twice in a row adds 2 Burn';

// Keep the order stable for seeded replays.
export const REWARDS: readonly RewardDef[] = [
  curioReward('whetstone', 'Whetstone', 'whetstone', 'Basics ignore Block and Armor'),
  curioReward('bulwark', 'Bulwark Charm', 'bulwark_charm', 'Hero Block no longer halves'),
  curioReward('medal', 'Medal of Valor', 'valor_medal', 'Resolve succeeds 50% of the time, up from 30%'),
  curioReward('veil', 'Mourning Veil', 'mourning_veil', 'When a hero falls, others restore 3 Sanity instead of losing 1'),
  curioReward('thornwreath', 'Thornwreath', 'thornwreath', 'Thorns lose only 1 stack when they strike'),
  curioReward('hook', 'Bloodletter’s Hook', 'bloodletters_hook', 'Physical hits have a 20% chance to cause Bleed'),
  curioReward('knucklebone', 'Saint’s Knucklebone', 'saints_knucklebone', 'The first hero to fall each battle revives at 1 Health'),
  curioReward('hourglass', 'Slow Hourglass', 'still_hourglass', 'Long battles drain Sanity 2 rounds later'),
  curioReward('cinder_lens', 'Cinder Lens', 'cinder_lens', CINDER_LENS_DESCRIPTION),
  curioReward('mirror_shard', 'Mirror Shard', 'mirror_shard', 'When an enemy drains Sanity, it takes that much Holy damage'),
  curioReward('warden_seal', 'Warden’s Seal', 'warden_seal', 'Enemies can be Stunned or Frozen again after 1 turn, not 3'),
  curioReward('iron_rose', 'Iron Rose', 'iron_rose', 'When a hero’s Thorns strike, they gain 1 Forge'),
  curioReward('vigil_bell', 'Vigil Bell', 'vigil_bell', 'When a hero becomes Afflicted, other heroes gain 3 Block'),
  curioReward('echo_bell', 'Echo Bell', 'echo_bell', 'When a hero detonates a status, another hero deals 2 Physical damage', 'vigil_bell'),
  curioReward('quickstep', 'Quickstep Ribbon', 'quickstep', 'When a hero parries or stuns an enemy, they act 1 step sooner', 'whetstone'),
  curioReward('ashen_seal', 'Ashen Seal', 'ashen_seal', 'First Skill each battle also deals 1 Burn damage to all enemies', 'cinder_lens'),
  curioReward('thurible', 'Gilded Thurible', 'thurible', 'When a hero heals another hero, both gain 1 Block', 'bulwark'),
  { id: 'salts', title: 'Smelling Salts', detail: 'Heroes restore 4 Sanity\nCure Afflictions' },
  { id: 'dressing', title: 'Field Dressing', detail: 'Heroes restore 3 Health\nFallen heroes revive at 5' },
  { id: 'tonic', title: 'Restorative Tonic', detail: 'Heroes restore 2 Health and 2 Sanity' },
  { id: 'boon', title: 'Opal Draught', detail: 'Next battle: Leader gains 2 Block', artId: 'whetstone' }
];

export interface Resonance {
  id: 'briar_pact' | 'blood_ash' | 'unbroken_vigil' | 'lucid_edge' | 'swift_blade';
  name: string;
  description: string;
  curios: readonly string[];
}

/** Holding 2 or more curios from the same family awakens a Resonance for the rest of the run. */
export const RESONANCES: readonly Resonance[] = [
  {
    id: 'briar_pact',
    name: 'Briar Pact',
    description: 'Battle Start: Every hero gains 1 more Thorns',
    curios: ['thornwreath', 'iron_rose', 'crown_gilded_thorns']
  },
  {
    id: 'blood_ash',
    name: 'Blood and Ash',
    description: 'Detonating a status deals 2 more damage',
    curios: ['bloodletters_hook', 'cinder_lens', 'ashen_seal', 'echo_bell']
  },
  {
    id: 'unbroken_vigil',
    name: 'Unbroken Vigil',
    description: 'Battle Start: Every hero gains 1 Armor',
    curios: ['bulwark_charm', 'salt_ward', 'vigil_bell', 'thurible']
  },
  {
    id: 'lucid_edge',
    name: 'Lucid Edge',
    description: 'Battle Start: Every hero restores 1 Sanity',
    curios: ['valor_medal', 'mourning_veil', 'still_hourglass', 'mirror_shard', 'saints_knucklebone']
  },
  {
    id: 'swift_blade',
    name: 'Swift Blade',
    description: 'Battle Start: Leader gains 1 Forge and acts 1 step sooner',
    curios: ['whetstone', 'warden_seal', 'quickstep']
  }
];

export const activeResonances = (curios: readonly Curio[]): Resonance[] => {
  const held = new Set(curios.map((c) => c.id));
  return RESONANCES.filter((r) => r.curios.filter((id) => held.has(id)).length >= 2);
};

export const resonanceCompletedBy = (curios: readonly Curio[], candidateCurioId: string): Resonance | undefined => {
  const before = new Set(activeResonances(curios).map((r) => r.id));
  return activeResonances([...curios, { id: candidateCurioId, name: '', description: '' }]).find((r) => !before.has(r.id));
};

export const rewardById = (id: RewardId) => REWARDS.find((r) => r.id === id)!;


// Event grants also appear in Collections. Cinder Lens has two acquisition routes.
export const EVENT_CURIOS = {
  reliquary: { id: 'crown_gilded_thorns', name: 'Crown of Gilded Thorns', description: CROWN_DESCRIPTION },
  bell: { id: 'salt_ward', name: 'Salt Ward', description: SALT_WARD_DESCRIPTION },
  cairn: rewardById('cinder_lens').curio!
} satisfies Partial<Record<EventId, Curio>>;

export const isCurio = (id: string) => [...REWARDS.map((r) => r.curio), ...Object.values(EVENT_CURIOS)].some((c) => c?.id === id);

/** The painting a curio was offered with. Event grants have paintings of their own. */
export function curioArt(id: string): string {
  const offer = REWARDS.find((r) => r.curio?.id === id);
  return `assets/cards/${offer ? `offer_${offer.artId ?? offer.id}` : id}.webp`;
}

/** A saved curio with its present name and wording, so a run resumed after an update describes what the curio does now. */
export const currentCurio = (saved: Curio): Curio =>
  [...REWARDS.map((r) => r.curio), ...Object.values(EVENT_CURIOS)].find((c) => c?.id === saved.id) ?? saved;
