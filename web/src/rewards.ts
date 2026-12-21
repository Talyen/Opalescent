// Spoils after a won battle and curios after an elite or act boss (the Wish keyword: choose one of three).
// The engine applies them; the event screen shows them with icons of its own.
import type { Curio, EventId, RewardId } from './types';

export interface RewardDef {
  id: RewardId;
  title: string;
  /** What the offer does, in keyword wording. */
  detail: string;
  /** Kept for the rest of the run and listed in the Battle Menu. */
  curio?: Curio;
}

/** A spoil that is kept as a curio, worded the same on the card and in the Battle Menu. */
const curioReward = (id: RewardId, title: string, curioId: string, detail: string): RewardDef => ({
  id,
  title,
  detail,
  curio: { id: curioId, name: title, description: detail }
});

export const CROWN_DESCRIPTION = 'Battle Start: Every hero gains 1 Forge\nUltimates start 1 turn closer to ready';
export const SALT_WARD_DESCRIPTION = 'Battle Start: Every hero gains 2 Block';
export const CINDER_LENS_DESCRIPTION = 'Hero Burn, Poison and Bleed hits add 1 more stack';

// Keep the order stable for seeded replays.
export const REWARDS: readonly RewardDef[] = [
  curioReward('whetstone', 'Whetstone', 'whetstone', 'Basics deal 1 more damage'),
  curioReward('bulwark', 'Bulwark Charm', 'bulwark_charm', 'Hero Block no longer halves'),
  curioReward('medal', 'Medal of Valor', 'valor_medal', 'Resolve succeeds half the time instead of 3 in 10'),
  curioReward('veil', 'Mourning Veil', 'mourning_veil', 'On Kill: Every hero restores 1 Sanity'),
  curioReward('thornwreath', 'Thornwreath', 'thornwreath', 'Thorns strike in full but lose only 1 stack'),
  curioReward('hook', 'Bloodletter’s Hook', 'bloodletters_hook', 'Physical damage can cause Bleed (20%)'),
  curioReward('knucklebone', 'Saint’s Knucklebone', 'saints_knucklebone', 'Each battle, revive the first fallen hero at 1 Health'),
  curioReward('hourglass', 'Still Hourglass', 'still_hourglass', 'Sanity loss from long battles starts in round 7 instead of 5'),
  curioReward('cinder_lens', 'Cinder Lens', 'cinder_lens', CINDER_LENS_DESCRIPTION),
  curioReward('mirror_shard', 'Mirror Shard', 'mirror_shard', 'Battle Start: Every hero restores 1 Sanity'),
  curioReward('warden_seal', 'Warden’s Seal', 'warden_seal', 'Battle Start: Every hero gains 1 Armor'),
  curioReward('iron_rose', 'Iron Rose', 'iron_rose', 'Battle Start: Frayed heroes gain 1 Forge'),
  curioReward('vigil_bell', 'Vigil Bell', 'vigil_bell', 'When a hero becomes Afflicted, other heroes gain 3 Block'),
  { id: 'salts', title: 'Smelling Salts', detail: 'Every hero restores 4 Sanity\nAfflicted heroes recover' },
  { id: 'dressing', title: 'Field Dressing', detail: 'Living heroes restore up to 3 Health\nRevive fallen heroes at 5 Health' },
  { id: 'tonic', title: 'Restorative Tonic', detail: 'Living heroes restore up to 2 Health and 2 Sanity' }
];

export const rewardById = (id: RewardId) => REWARDS.find((r) => r.id === id)!;


// Event grants also appear in Collections. Cinder Lens has two acquisition routes.
export const EVENT_CURIOS = {
  reliquary: { id: 'crown_gilded_thorns', name: 'Crown of Gilded Thorns', description: CROWN_DESCRIPTION },
  bell: { id: 'salt_ward', name: 'Salt Ward', description: SALT_WARD_DESCRIPTION },
  cairn: rewardById('cinder_lens').curio!
} satisfies Partial<Record<EventId, Curio>>;
