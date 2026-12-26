import type { DamageType } from './keywordRules';
import type { BossPhase, EncounterId, EnemyTargeting, VFXStyle } from './types';

interface Move {
  name: string;
  damage: number;
  type: DamageType;
  drain?: number;
  frayedDrain?: number;
  area?: boolean;
  block?: number;
  armor?: number;
  side?: boolean;
  vfx?: VFXStyle;
}

interface Enemy {
  name: string;
  title: string;
  height: number;
  hp: number;
  speed: number;
  targeting: EnemyTargeting;
  accent: number;
  basic: Move;
  skill: Move & { cooldown: number; opening?: number };
  /** Bosses only. A boss stands larger and changes at half Health. */
  phase?: BossPhase;
}

export const ENEMIES: Record<EnemyKey, Enemy> = {
  hart: {
    name: 'White Hart', title: 'King of the Winter Hunt', height: 269, hp: 16, speed: 98, targeting: 'frayed', accent: 0x9be9ff,
    basic: { name: 'Gore', damage: 2, type: 'freeze', drain: 1 },
    skill: { name: 'Rime', damage: 1, type: 'freeze', area: true, block: 2, side: true, cooldown: 3 }
  },
  wolf: {
    name: 'Rime Wolf', title: 'Winter Hunt', height: 155, hp: 12, speed: 112, targeting: 'weakest', accent: 0x94c8eb,
    basic: { name: 'Snap', damage: 1, type: 'bleed' },
    skill: { name: 'Frostbite', damage: 2, type: 'freeze', drain: 1, cooldown: 2, opening: 2 }
  },
  boar: {
    name: 'Cinder Boar', title: 'Ashwood', height: 260, hp: 16, speed: 96, targeting: 'guarded', accent: 0xff903a,
    basic: { name: 'Tusk', damage: 2, type: 'physical', block: 1 },
    skill: { name: 'Stampede', damage: 1, type: 'burn', area: true, armor: 1, cooldown: 3 }
  },
  coalhorn: {
    name: 'Coalhorn', title: 'Ashwood', height: 194, hp: 10, speed: 108, targeting: 'guarded', accent: 0xffb454,
    basic: { name: 'Headbutt', damage: 2, type: 'stun' },
    skill: { name: 'Brand', damage: 2, type: 'burn', cooldown: 3, opening: 1 }
  },
  aurochs: {
    name: 'Rune Aurochs', title: 'Standing Stones', height: 278, hp: 17, speed: 97, targeting: 'guarded', accent: 0x49ecac,
    basic: { name: 'Trample', damage: 3, type: 'physical' },
    skill: { name: 'Quake', damage: 2, type: 'stun', area: true, armor: 1, cooldown: 3 }
  },
  champion: {
    name: 'The Last Champion', title: 'Silent Court', height: 306, hp: 24, speed: 99, targeting: 'guarded', accent: 0xc04449,
    basic: { name: 'Hew', damage: 3, type: 'physical', armor: 1 },
    skill: { name: 'Sentence', damage: 4, type: 'stun', drain: 1, cooldown: 3, opening: 1 },
    phase: { arrival: 'The last knight of the Silent Court bars the road.', title: 'Last Oath', subtitle: 'He plants his blade and will not yield.', status: 'Oathbound', armor: 2 }
  },
  bowman: {
    name: 'Veiled Bowman', title: 'Silent Court', height: 264, hp: 10, speed: 110, targeting: 'weakest', accent: 0xdf8f74,
    basic: { name: 'Loose', damage: 3, type: 'physical' },
    skill: { name: 'Volley', damage: 2, type: 'physical', area: true, drain: 1, cooldown: 3, opening: 1 }
  },
  duelist: {
    name: 'Red Duelist', title: 'Silent Court', height: 258, hp: 10, speed: 114, targeting: 'frayed', accent: 0xe94f65,
    basic: { name: 'Feint', damage: 2, type: 'physical', drain: 2, block: 1 },
    skill: { name: 'Flèche', damage: 3, type: 'bleed', cooldown: 3, opening: 1 }
  },
  witch: {
    name: 'Blackthorn Witch', title: 'Mistress of Briars', height: 311, hp: 16, speed: 101, targeting: 'frayed', accent: 0xc9a4ff,
    basic: { name: 'Hex', damage: 3, type: 'nature', drain: 1, frayedDrain: 1 },
    skill: { name: 'Briars', damage: 2, type: 'bleed', area: true, cooldown: 3 }
  },
  adder: {
    name: 'Forked Adder', title: 'Blackthorn', height: 177, hp: 10, speed: 113, targeting: 'weakest', accent: 0xa3da67,
    basic: { name: 'Fang', damage: 1, type: 'nature' },
    skill: { name: 'Venom', damage: 2, type: 'poison', block: 2, cooldown: 2, opening: 1 }
  },
  witness: {
    name: 'The Hollow Witness', title: 'Gallows Wood', height: 264, hp: 34, speed: 96, targeting: 'frayed', accent: 0xffbd4d,
    basic: { name: 'Stare', damage: 3, type: 'holy', drain: 1 },
    skill: { name: 'Inquest', damage: 2, type: 'stun', area: true, drain: 1, frayedDrain: 1, cooldown: 3, opening: 1 },
    phase: { arrival: 'Something in the Gallows Wood has been watching.', title: 'All Eyes Open', subtitle: 'Every hero feels the weight of its stare.', status: 'Unblinking', armor: 0 }
  },
  reach: {
    name: 'Long Reach', title: 'Gallows Wood', height: 168, hp: 10, speed: 111, targeting: 'weakest', accent: 0xdc9247,
    basic: { name: 'Rake', damage: 3, type: 'bleed' },
    skill: { name: 'Drag', damage: 3, type: 'physical', drain: 2, cooldown: 3, opening: 1 }
  },
  weaver: {
    name: 'Veil Weaver', title: 'Bridal Court', height: 262, hp: 16, speed: 101, targeting: 'weakest', accent: 0xd275eb,
    basic: { name: 'Pierce', damage: 2, type: 'poison' },
    skill: { name: 'Cocoon', damage: 3, type: 'stun', block: 1, side: true, cooldown: 3 }
  },
  palace_moth: {
    name: 'Palace Moth', title: 'Bridal Court', height: 184, hp: 10, speed: 107, targeting: 'frayed', accent: 0xda77ae,
    basic: { name: 'Flutter', damage: 2, type: 'nature' },
    skill: { name: 'Eyespot', damage: 2, type: 'nature', area: true, drain: 1, cooldown: 3, opening: 1 }
  },
  revenant: {
    name: 'Moon Revenant', title: 'Moonless Court', height: 313, hp: 17, speed: 99, targeting: 'frayed', accent: 0xb9c6ff,
    basic: { name: 'Chill', damage: 3, type: 'freeze', drain: 1 },
    skill: { name: 'Moonfall', drain: 1, damage: 2, type: 'holy', area: true, cooldown: 3 }
  },
  hollow_moon: {
    name: 'Hollow Moon', title: 'Moonless Court', height: 298, hp: 16, speed: 109, targeting: 'weakest', accent: 0xa4c3eb,
    basic: { name: 'Reap', damage: 2, type: 'bleed' },
    skill: { name: 'Wane', damage: 2, type: 'freeze', area: true, drain: 1, cooldown: 3 }
  },
  veil_moth: {
    name: 'Veil Moth', title: 'Moonless Court', height: 193, hp: 10, speed: 108, targeting: 'frayed', accent: 0x9098db,
    basic: { name: 'Hush', damage: 2, type: 'freeze' },
    skill: { name: 'Lull', damage: 3, type: 'freeze', drain: 1, frayedDrain: 1, cooldown: 3, opening: 1 }
  },
  fallen: {
    name: 'Fallen Seraph', title: 'Dead Sun', height: 321, hp: 17, speed: 103, targeting: 'guarded', accent: 0xffdd88,
    basic: { name: 'Scourge', damage: 4, type: 'holy' },
    skill: { name: 'Corona', damage: 2, type: 'burn', area: true, block: 2, cooldown: 3 }
  },
  shade: {
    name: 'Funeral Shade', title: 'Dead Sun', height: 262, hp: 10, speed: 106, targeting: 'frayed', accent: 0xfad071,
    basic: { name: 'Mourn', damage: 2, type: 'holy', drain: 1 },
    skill: { name: 'Shroud', damage: 2, type: 'holy', drain: 1, block: 2, cooldown: 3 }
  },
  scarab: {
    name: 'Eclipse Scarab', title: 'Dead Sun', height: 179, hp: 10, speed: 109, targeting: 'guarded', accent: 0xeab352,
    basic: { name: 'Pinch', damage: 2, type: 'nature', armor: 1 },
    skill: { name: 'Entomb', drain: 1, damage: 2, type: 'stun', armor: 2, cooldown: 3 }
  },
  bearer: {
    name: 'Ember Bearer', title: 'Last Light of the Choir', height: 264, hp: 18, speed: 102, targeting: 'guarded', accent: 0xff9636,
    basic: { name: 'Scald', damage: 2, type: 'burn', drain: 1 },
    skill: { name: 'Scatter', damage: 2, type: 'burn', area: true, cooldown: 3 }
  },
  seraph: {
    name: 'The Weeping Seraph', title: 'Fallen Gilded Choir', height: 365, hp: 40, speed: 110, targeting: 'guarded', accent: 0xffd166,
    basic: { name: 'Smite', damage: 4, type: 'holy', drain: 1, vfx: 'dreadMist' },
    skill: { name: 'Judgment', damage: 2, type: 'holy', drain: 2, area: true, opening: 1, cooldown: 3, vfx: 'seraphJudgement' },
    phase: { arrival: 'The Gilded Choir weeps above the procession.', title: 'Choir Ascendant', subtitle: 'Gold closes over every crack.', status: 'Gilded', armor: 3 }
  }
};

// Ordered for seeded replays. Each pair is [elite, repeated minion].
export const PACKS = {
  vigil: [['boar', 'coalhorn'], ['hart', 'wolf'], ['aurochs', 'adder']],
  hunt: [['witch', 'adder'], ['weaver', 'palace_moth'], ['witch', 'reach'], ['weaver', 'scarab']],
  procession: [['revenant', 'veil_moth'], ['hollow_moon', 'veil_moth'], ['fallen', 'shade'], ['fallen', 'scarab']],
  drowned: [['hart', 'veil_moth'], ['revenant', 'wolf'], ['hollow_moon', 'reach']],
  choir: [['fallen', 'palace_moth'], ['witch', 'veil_moth'], ['revenant', 'shade']]
} as const satisfies Record<EncounterId, readonly (readonly [string, string])[]>;

/** Each act's boss and the attendants it may bring, ordered for seeded replays. */
export const ACT_BOSSES = [
  { boss: 'champion', attendants: ['duelist', 'bowman'] },
  { boss: 'witness', attendants: ['reach'] },
  { boss: 'seraph', attendants: ['bearer'] }
] as const;

export type EnemyFamilyId =
  | 'winter_hunt'
  | 'ashwood'
  | 'silent_court'
  | 'gallows'
  | 'moon_court'
  | 'dead_sun';

export interface EnemyFamilyTrait {
  id: EnemyFamilyId;
  name: string;
  description: string;
  /** The first ability hit of this type each round delays the enemy. */
  weakness: DamageType;
}

const weakTo = (id: EnemyFamilyId, weakness: DamageType, label: string): EnemyFamilyTrait =>
  ({ id, weakness, name: `Weak to ${label}`, description: 'The first hit each round delays it 1 step, and a Basic charges its hero’s Ultimate 1 turn' });

/** Public family weaknesses, shown in Profile and in the preview. A delay only moves the turn order, so it never reveals intent. */
export const ENEMY_FAMILIES: Record<EnemyFamilyId, EnemyFamilyTrait> = {
  winter_hunt: weakTo('winter_hunt', 'burn', 'Burn'),
  ashwood: weakTo('ashwood', 'freeze', 'Freeze'),
  silent_court: weakTo('silent_court', 'stun', 'Stun'),
  gallows: weakTo('gallows', 'bleed', 'Bleed'),
  moon_court: weakTo('moon_court', 'poison', 'Poison'),
  dead_sun: weakTo('dead_sun', 'holy', 'Holy')
};

export const ENEMY_FAMILY_MAP: Record<EnemyKey, EnemyFamilyId> = {
  hart: 'winter_hunt',
  wolf: 'winter_hunt',
  boar: 'ashwood',
  coalhorn: 'ashwood',
  bearer: 'ashwood',
  aurochs: 'silent_court',
  champion: 'silent_court',
  bowman: 'silent_court',
  duelist: 'silent_court',
  witch: 'gallows',
  adder: 'gallows',
  witness: 'gallows',
  reach: 'gallows',
  weaver: 'moon_court',
  palace_moth: 'moon_court',
  revenant: 'moon_court',
  hollow_moon: 'moon_court',
  veil_moth: 'moon_court',
  fallen: 'dead_sun',
  shade: 'dead_sun',
  scarab: 'dead_sun',
  seraph: 'dead_sun'
};

export type EnemyKey =
  | (typeof PACKS)[EncounterId][number][number]
  | (typeof ACT_BOSSES)[number]['boss']
  | (typeof ACT_BOSSES)[number]['attendants'][number];
