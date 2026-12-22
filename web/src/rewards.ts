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
}

/** A spoil that is kept as a curio, worded the same on the card and in the pause menu. */
const curioReward = (id: RewardId, title: string, curioId: string, detail: string): RewardDef => ({
  id,
  title,
  detail,
  curio: { id: curioId, name: title, description: detail }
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
  curioReward('hourglass', 'Slow Hourglass', 'still_hourglass', 'Long battles drain Sanity from round 7, not 5'),
  curioReward('cinder_lens', 'Cinder Lens', 'cinder_lens', CINDER_LENS_DESCRIPTION),
  curioReward('mirror_shard', 'Mirror Shard', 'mirror_shard', 'When an enemy drains Sanity, it takes that much Holy damage'),
  curioReward('warden_seal', 'Warden’s Seal', 'warden_seal', 'Enemies can be Stunned or Frozen again after 1 turn, not 3'),
  curioReward('iron_rose', 'Iron Rose', 'iron_rose', 'When a hero’s Thorns strike, they gain 1 Forge'),
  curioReward('vigil_bell', 'Vigil Bell', 'vigil_bell', 'When a hero becomes Afflicted, other heroes gain 3 Block'),
  { id: 'salts', title: 'Smelling Salts', detail: 'Heroes restore 4 Sanity\nCure Afflictions' },
  { id: 'dressing', title: 'Field Dressing', detail: 'Heroes restore 3 Health\nFallen heroes revive at 5' },
  { id: 'tonic', title: 'Restorative Tonic', detail: 'Heroes restore 2 Health and 2 Sanity' }
];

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
  return `assets/cards/${offer ? `offer_${offer.id}` : id}.webp`;
}

/** A saved curio with its present name and wording, so a run resumed after an update describes what the curio does now. */
export const currentCurio = (saved: Curio): Curio =>
  [...REWARDS.map((r) => r.curio), ...Object.values(EVENT_CURIOS)].find((c) => c?.id === saved.id) ?? saved;
