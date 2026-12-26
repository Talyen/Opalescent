import { HERO_BODY_HEIGHT } from './heroScale';
import type { LandscapeLight } from './grounding';
import { ACT_BOSSES, ENEMIES, ENEMY_FAMILIES, ENEMY_FAMILY_MAP, PACKS, type EnemyKey } from './enemies';
import { KEYWORDS } from './keywords';
import { look, morrowArt } from './look';
import type { Ability, AbilityEffect, Combatant, CombatantStatus, EncounterId, EnemyTargeting } from './types';

/** The battlefield of one Ember Road, which no other battle uses. */
export const STACKS = 'assets/bg/bg_whispering_stacks.webp';
// Keep the pool order stable for seeded replays.
export const LANDSCAPE_LIGHTS: Record<string, LandscapeLight> = {
  'assets/bg/bg_ash_toll.webp':      { key: 0xffae78, ambient: 0xae98aa, shade: 0x201325, dx:  0.035, depth: 0.24, softness: 2.6, opacity: 0.56 },
  'assets/bg/bg_last_orchard.webp':  { key: 0xffdfab, ambient: 0x90b5ac, shade: 0x151922, dx:  0.105, depth: 0.18, softness: 3.6, opacity: 0.49 },
  'assets/bg/bg_moonwake_pass.webp': { key: 0xbad9ff, ambient: 0x899bcf, shade: 0x0d1830, dx: -0.035, depth: 0.23, softness: 2.4, opacity: 0.55 },
  'assets/bg/bg_hollow_choir.webp':  { key: 0xffd9ab, ambient: 0xb7a4af, shade: 0x261728, dx:  0.085, depth: 0.21, softness: 3.1, opacity: 0.51 },
  'assets/bg/bg_widows_haven.webp':  { key: 0xc2e6df, ambient: 0x90abae, shade: 0x101d21, dx: -0.055, depth: 0.15, softness: 4.5, opacity: 0.42 },
  'assets/bg/bg_saffron_downs.webp': { key: 0xffca78, ambient: 0xb39aaa, shade: 0x291423, dx:  0.145, depth: 0.23, softness: 2.5, opacity: 0.54 },
  'assets/bg/bg_glass_kilns.webp':   { key: 0xffbb97, ambient: 0x879bca, shade: 0x11152a, dx: -0.105, depth: 0.19, softness: 3.2, opacity: 0.50 },
  'assets/bg/bg_drowned_kings.webp': { key: 0xc3f2e1, ambient: 0x98b9bd, shade: 0x203037, dx: -0.075, depth: 0.17, softness: 4.0, opacity: 0.41 },
  [STACKS]:                          { key: 0xcfe6da, ambient: 0x9a9cc0, shade: 0x0d0e1c, dx:  0.020, depth: 0.16, softness: 3.4, opacity: 0.52 }
};
export const LANDSCAPES = Object.keys(LANDSCAPE_LIGHTS);
/** Where the battles of a run can fall. */
export const BATTLE_BACKGROUNDS = LANDSCAPES.filter((path) => path !== STACKS);
const bg = (name: string) => `assets/bg/bg_${name}.webp`;
/** Each act has its own country: the lived-in lowlands, Gallows Wood and its grave-salt, then the high road of the Procession. */
export const ACT_LANDSCAPES: readonly (readonly string[])[] = [
  [bg('saffron_downs'), bg('widows_haven'), bg('glass_kilns')],
  [bg('last_orchard'), bg('drowned_kings')],
  [bg('moonwake_pass'), bg('hollow_choir')]
];
/** The burning gate where every known road ends. No other battle of a run is fought here. */
export const FINAL_LANDSCAPE = bg('ash_toll');

export const emptyStatus = (): CombatantStatus => ({
  armor: 0, forge: 0, thorns: 0, burn: 0, poison: 0, bleed: 0,
  freezeBuildup: 0, stunBuildup: 0, skipTurns: 0, ccImmunityTurns: 0
});

export function makeAllHeroes(): Combatant[] {
  const duelist: Combatant = {
    id: 'hero_duelist',
    name: 'Oriel',
    title: 'Errant Blade',
    isHero: true,
    spritePath: 'assets/sprites/hero_duelist.webp',
    portraitPath: 'assets/sprites/portrait_hero_duelist.webp',
    ultimateArtPath: 'assets/bg/ult_duelist.webp',
    leaderTrait: {
      id: 'sharp_eye',
      name: 'Sharp Eye',
      description: 'Elites offer offensive curios more often\nReroll a curio offer once per act'
    },
    ultTrigger: 'Parrying with Riposte charges Sever 1 turn faster',
    synergyHook: 'When an ally applies Bleed, Oriel gains 1 Block once per round',
    slotIndex: 0,
    baseHeight: HERO_BODY_HEIGHT,
    maxHP: 13,
    currentHP: 13,
    shield: 0,
    speed: 126,
    status: emptyStatus(),
    sanity: 10,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 2,
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'duelist_basic',
        name: 'Lunge',
        kind: 'basic',
        description: 'Deal 2 Physical damage',
        cardArt: 'assets/cards/card_duelist_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'rapierLunge',
        accentHex: 0xe2d6be,
        effects: [{ type: 'damage', amount: 2, damageType: 'physical' }]
      },
      {
        id: 'duelist_skill',
        name: 'Riposte',
        kind: 'skill',
        description: 'Gain 2 Block\nParry the next attack and counter with Bleed\nFrayed: Restore 1 Sanity on parry',
        cardArt: 'assets/cards/card_duelist_skill.webp',
        targetScope: 'self',
        cooldownTurns: 3,
        initialCooldown: 0,
        vfx: 'riposte',
        accentHex: 0xd9c7a3,
        effects: [
          { type: 'shield', amount: 2, target: 'self' },
          { type: 'riposte' }
        ]
      },
      {
        id: 'duelist_ult',
        name: 'Sever',
        kind: 'ultimate',
        description: 'Deal 2 Bleed damage to all enemies\nDetonate all enemy Bleed',
        cardArt: 'assets/cards/card_duelist_ult.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 3,
        initialCooldown: 2,
        vfx: 'coupDeGrace',
        accentHex: 0xfff1d6,
        effects: [
          { type: 'damage', amount: 2, damageType: 'bleed' },
          { type: 'detonate', status: 'bleed' }
        ]
      }
    ]
  };

  const crimson: Combatant = {
    id: 'hero_crimson',
    name: 'Vespera',
    title: 'Sanguine Countess',
    isHero: true,
    spritePath: 'assets/sprites/hero_crimson.webp',
    portraitPath: 'assets/sprites/portrait_hero_crimson.webp',
    ultimateArtPath: 'assets/bg/ult_crimson.webp',
    leaderTrait: {
      id: 'blood_price',
      name: 'Blood Price',
      description: 'Events appear more often on forks\nOn Kill: Leader restores 1 Health'
    },
    ultTrigger: 'Paying Health charges Communion 1 turn faster',
    synergyHook: 'When an ally detonates Bleed, Vespera restores 1 Health',
    slotIndex: 1,
    baseHeight: HERO_BODY_HEIGHT,
    maxHP: 11,
    currentHP: 11,
    shield: 0,
    speed: 118,
    status: emptyStatus(),
    sanity: 9,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 3,
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'crimson_basic',
        name: 'Siphon',
        kind: 'basic',
        description: 'Deal 3 Physical damage\nLeech',
        cardArt: 'assets/cards/card_crimson_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'bloodLance',
        accentHex: 0xff3b5c,
        effects: [{ type: 'damage', amount: 3, damageType: 'physical', leech: true }]
      },
      {
        id: 'crimson_skill',
        name: 'Tithe',
        kind: 'skill',
        description: 'Pay 2 Health\nDeal 2 Bleed damage to all enemies\nFrayed: Deal 1 more damage',
        cardArt: 'assets/cards/card_crimson_skill.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'sanguineTithe',
        accentHex: 0xe0213f,
        effects: [
          { type: 'hpCost', amount: 2 },
          { type: 'damage', amount: 2, damageType: 'bleed', frayedDamage: 1 }
        ]
      },
      {
        id: 'crimson_ult',
        name: 'Communion',
        kind: 'ultimate',
        description: 'Deal 3 Bleed damage to all enemies\nEvery hero Leeches',
        cardArt: 'assets/cards/card_crimson_ult.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'crimsonCommunion',
        accentHex: 0xff1e45,
        effects: [{ type: 'damage', amount: 3, damageType: 'bleed', partyLeech: true }]
      }
    ]
  };

  const bodyguard: Combatant = {
    id: 'hero_bodyguard',
    name: 'Rook',
    title: 'Sworn Protector',
    isHero: true,
    spritePath: 'assets/sprites/hero_bodyguard.webp',
    portraitPath: 'assets/sprites/portrait_hero_bodyguard.webp',
    ultimateArtPath: 'assets/bg/ult_bodyguard.webp',
    leaderTrait: {
      id: 'watchmans_pace',
      name: 'Night Watch',
      description: 'Camps appear more often on forks\nBattle Start: Leader gains 2 Block, other heroes 1'
    },
    ultTrigger: 'Absorbing a blow with Block or Armor charges Aegis 1 turn faster',
    synergyHook: 'When an ally parries or absorbs a full hit with Block, Rook gains 1 Forge once per round',
    slotIndex: 2,
    baseHeight: HERO_BODY_HEIGHT,
    maxHP: 16,
    currentHP: 16,
    shield: 0,
    speed: 104,
    status: emptyStatus(),
    sanity: 10,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 3,
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'bodyguard_basic',
        name: 'Rebuke',
        kind: 'basic',
        description: 'Deal 3 Stun damage\nGain 1 Armor',
        cardArt: 'assets/cards/card_bodyguard_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'pommelRebuke',
        accentHex: 0xf2e6c8,
        effects: [
          { type: 'damage', amount: 3, damageType: 'stun' },
          { type: 'armor', amount: 1, target: 'self' }
        ]
      },
      {
        id: 'bodyguard_skill',
        name: 'Interpose',
        kind: 'skill',
        description: 'A hero gains 3 Block and restores 1 Sanity, or 2 if Frayed\nGain 2 Thorns',
        cardArt: 'assets/cards/card_bodyguard_skill.webp',
        targetScope: 'singleAlly',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'swornWard',
        accentHex: 0x6ed6d0,
        effects: [
          { type: 'shield', amount: 3, target: 'targets' },
          { type: 'sanity', amount: 1, target: 'targets', frayedBonus: 1 },
          { type: 'thorns', amount: 2, target: 'self' }
        ]
      },
      {
        id: 'bodyguard_ult',
        name: 'Aegis',
        kind: 'ultimate',
        description: 'Every hero gains 2 Armor and 1 Sanity',
        cardArt: 'assets/cards/card_bodyguard_ult.webp',
        targetScope: 'allAllies',
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'prismaticMantle',
        accentHex: 0xa7e8ff,
        effects: [
          { type: 'armor', amount: 2, target: 'targets' },
          { type: 'sanity', amount: 1, target: 'targets' }
        ]
      }
    ]
  };

  const flora: Combatant = {
    id: 'hero_flora',
    name: 'Flora',
    title: 'The Wake',
    isHero: true,
    spritePath: 'assets/sprites/hero_flora.webp',
    portraitPath: 'assets/sprites/portrait_hero_flora.webp',
    ultimateArtPath: 'assets/bg/ult_flora.webp',
    leaderTrait: {
      id: 'last_vigil',
      name: 'Guiding Flame',
      description: 'Events and Camps appear more often on forks\nBattle Start: All enemies take 2 Burn'
    },
    ultTrigger: 'Enemy Burn ticks charge Pyre 1 turn faster once per round',
    synergyHook: 'When an ally deals Burn or detonates a status, restore 1 Sanity to the least steady hero once per round',
    slotIndex: 0,
    baseHeight: HERO_BODY_HEIGHT,
    maxHP: 15,
    currentHP: 15,
    shield: 0,
    speed: 112,
    status: emptyStatus(),
    sanity: 10,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 3,
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'flora_basic',
        name: 'Tallow',
        kind: 'basic',
        description: 'Deal 2 Burn damage',
        cardArt: 'assets/cards/card_flora_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'bloodLance',
        accentHex: 0xf4b968,
        effects: [{ type: 'damage', amount: 2, damageType: 'burn' }]
      },
      {
        id: 'flora_skill',
        name: 'Kindle',
        kind: 'skill',
        description: 'Restore 2 Health\nEvery hero restores 1 Sanity, or 2 if Frayed',
        cardArt: 'assets/cards/card_flora_skill.webp',
        targetScope: 'allAllies',
        cooldownTurns: 3,
        initialCooldown: 0,
        vfx: 'prismaticMantle',
        accentHex: 0xffc872,
        effects: [
          { type: 'heal', amount: 2, target: 'self' },
          { type: 'sanity', amount: 1, target: 'targets', frayedBonus: 1 }
        ]
      },
      {
        id: 'flora_ult',
        name: 'Pyre',
        kind: 'ultimate',
        description: 'Deal 2 Burn damage to all enemies\nDetonate all enemy Burn',
        cardArt: 'assets/cards/card_flora_ult.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'crimsonCommunion',
        accentHex: 0xff9f45,
        effects: [
          { type: 'damage', amount: 2, damageType: 'burn' },
          { type: 'detonate', status: 'burn' }
        ]
      }
    ]
  };

  const melanthe: Combatant = {
    id: 'hero_melanthe',
    name: 'Melanthe',
    title: 'Winter Guest',
    isHero: true,
    spritePath: 'assets/sprites/hero_melanthe.webp',
    portraitPath: 'assets/sprites/portrait_hero_melanthe.webp',
    ultimateArtPath: 'assets/bg/ult_melanthe.webp',
    leaderTrait: {
      id: 'cold_trail',
      name: 'Winter Stores',
      description: 'Elites offer defensive curios more often\nBattle Start: Front enemy takes 1 Freeze'
    },
    ultTrigger: 'Freezing an enemy charges Winterfall 1 turn faster',
    synergyHook: 'When an ally Freezes or Stuns an enemy, Melanthe gains 1 Block and delays that enemy 1 step',
    slotIndex: 0,
    baseHeight: HERO_BODY_HEIGHT,
    maxHP: 13,
    currentHP: 13,
    shield: 0,
    speed: 120,
    status: emptyStatus(),
    sanity: 10,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 3,
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'melanthe_basic',
        name: 'Hoarfrost',
        kind: 'basic',
        description: 'Deal 2 Freeze damage',
        cardArt: 'assets/cards/card_melanthe_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'rapierLunge',
        accentHex: 0x7cc4f0,
        effects: [{ type: 'damage', amount: 2, damageType: 'freeze' }]
      },
      {
        id: 'melanthe_skill',
        name: 'Stillness',
        kind: 'skill',
        description: 'Deal 2 Freeze damage to all enemies\nGain 2 Block',
        cardArt: 'assets/cards/card_melanthe_skill.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'swornWard',
        accentHex: 0x99d6ff,
        effects: [
          { type: 'damage', amount: 2, damageType: 'freeze' },
          { type: 'shield', amount: 2, target: 'self' }
        ]
      },
      {
        id: 'melanthe_ult',
        name: 'Winterfall',
        kind: 'ultimate',
        description: 'Deal 3 Freeze damage to all enemies\nEvery hero gains 2 Block',
        cardArt: 'assets/cards/card_melanthe_ult.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'prismaticMantle',
        accentHex: 0xbde6ff,
        effects: [
          { type: 'damage', amount: 3, damageType: 'freeze' },
          { type: 'shield', amount: 2, target: 'side' }
        ]
      }
    ]
  };

  const ysabel: Combatant = {
    id: 'hero_ysabel',
    name: 'Ysabel',
    title: 'Widow’s Garden',
    isHero: true,
    spritePath: 'assets/sprites/hero_ysabel.webp',
    portraitPath: 'assets/sprites/portrait_hero_ysabel.webp',
    ultimateArtPath: 'assets/bg/ult_ysabel.webp',
    leaderTrait: {
      id: 'bitter_harvest',
      name: 'Bitter Harvest',
      description: 'Elites offer Thorns curios more often\nBattle Start: Every hero gains 1 Thorns'
    },
    ultTrigger: 'Thorns striking an enemy charges Blight 1 turn faster',
    synergyHook: 'When an ally gains Thorns, Ysabel also gains 1 Thorns',
    slotIndex: 0,
    baseHeight: HERO_BODY_HEIGHT,
    maxHP: 13,
    currentHP: 13,
    shield: 0,
    speed: 114,
    status: emptyStatus(),
    sanity: 10,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 3,
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'ysabel_basic',
        name: 'Nightshade',
        kind: 'basic',
        description: 'Deal 2 Poison damage',
        cardArt: 'assets/cards/card_ysabel_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'bloodLance',
        accentHex: 0x3da872,
        effects: [{ type: 'damage', amount: 2, damageType: 'poison' }]
      },
      {
        id: 'ysabel_skill',
        name: 'Bramble',
        kind: 'skill',
        description: 'Deal 1 Poison damage to all enemies\nEvery hero gains 1 Thorns',
        cardArt: 'assets/cards/card_ysabel_skill.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'sanguineTithe',
        accentHex: 0x52c488,
        effects: [
          { type: 'damage', amount: 1, damageType: 'poison' },
          { type: 'thorns', amount: 1, target: 'side' }
        ]
      },
      {
        id: 'ysabel_ult',
        name: 'Blight',
        kind: 'ultimate',
        description: 'Deal 2 Poison damage to all enemies\nDetonate all enemy Poison',
        cardArt: 'assets/cards/card_ysabel_ult.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'coupDeGrace',
        accentHex: 0x74e0a4,
        effects: [
          { type: 'damage', amount: 2, damageType: 'poison' },
          { type: 'detonate', status: 'poison' }
        ]
      }
    ]
  };

  const sevra: Combatant = {
    id: 'hero_sevra',
    name: 'Sevra',
    title: 'Iron Commander',
    isHero: true,
    spritePath: 'assets/sprites/hero_sevra.webp',
    portraitPath: 'assets/sprites/portrait_hero_sevra.webp',
    ultimateArtPath: 'assets/bg/ult_sevra.webp',
    leaderTrait: {
      id: 'marching_orders',
      name: 'Marching Orders',
      description: 'Elite roads appear more often on forks\nBattle Start: Leader acts first'
    },
    ultTrigger: 'Stunning an enemy charges Verdict 1 turn faster',
    synergyHook: 'When an ally casts an Ultimate, Sevra calls a 2 Physical follow-up once per round',
    slotIndex: 0,
    baseHeight: HERO_BODY_HEIGHT,
    maxHP: 15,
    currentHP: 15,
    shield: 0,
    speed: 108,
    status: emptyStatus(),
    sanity: 10,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 3,
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'sevra_basic',
        name: 'Pommel',
        kind: 'basic',
        description: 'Deal 2 Stun damage\nGain 1 Forge',
        cardArt: 'assets/cards/card_sevra_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'pommelRebuke',
        accentHex: 0xd97c4a,
        effects: [
          { type: 'damage', amount: 2, damageType: 'stun' },
          { type: 'forge', amount: 1, target: 'self' }
        ]
      },
      {
        id: 'sevra_skill',
        name: 'Rally',
        kind: 'skill',
        description: 'Every hero gains 1 Forge and 2 Block\nFrayed heroes restore 1 Sanity',
        cardArt: 'assets/cards/card_sevra_skill.webp',
        targetScope: 'allAllies',
        cooldownTurns: 3,
        initialCooldown: 0,
        vfx: 'swornWard',
        accentHex: 0xf09b68,
        effects: [
          { type: 'forge', amount: 1, target: 'targets' },
          { type: 'shield', amount: 2, target: 'targets' },
          { type: 'sanity', amount: 1, target: 'targets', frayedOnly: true }
        ]
      },
      {
        id: 'sevra_ult',
        name: 'Verdict',
        kind: 'ultimate',
        description: 'Deal 3 Stun damage to all enemies\nGain 2 Armor',
        cardArt: 'assets/cards/card_sevra_ult.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'coupDeGrace',
        accentHex: 0xffb885,
        effects: [
          { type: 'damage', amount: 3, damageType: 'stun' },
          { type: 'armor', amount: 2, target: 'self' }
        ]
      }
    ]
  };

  const ondine: Combatant = {
    id: 'hero_ondine',
    name: 'Ondine',
    title: 'Low Moon',
    isHero: true,
    spritePath: 'assets/sprites/hero_ondine.webp',
    portraitPath: 'assets/sprites/portrait_hero_ondine.webp',
    ultimateArtPath: 'assets/bg/ult_ondine.webp',
    leaderTrait: {
      id: 'moonlit_road',
      name: 'Moonlit Mind',
      description: 'Elites offer Sanity and Resolve curios more often\nBattle Start: Least steady hero restores 1 Sanity'
    },
    ultTrigger: 'Healing a wounded or Frayed hero charges Eclipse 1 turn faster',
    synergyHook: 'When an ally heals another hero, Ondine grants that target 1 Block',
    slotIndex: 0,
    baseHeight: HERO_BODY_HEIGHT,
    maxHP: 12,
    currentHP: 12,
    shield: 0,
    speed: 122,
    status: emptyStatus(),
    sanity: 10,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 3,
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'ondine_basic',
        name: 'Crescent',
        kind: 'basic',
        description: 'Deal 3 Holy damage\nRestore 1 Sanity',
        cardArt: 'assets/cards/card_ondine_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'rapierLunge',
        accentHex: 0xe8c97a,
        effects: [
          { type: 'damage', amount: 3, damageType: 'holy' },
          { type: 'sanity', amount: 1, target: 'self' }
        ]
      },
      {
        id: 'ondine_skill',
        name: 'Waxing',
        kind: 'skill',
        description: 'A hero restores 3 Health and gains 2 Block',
        cardArt: 'assets/cards/card_ondine_skill.webp',
        targetScope: 'singleAlly',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'swornWard',
        accentHex: 0xf5dfa2,
        effects: [
          { type: 'heal', amount: 3, target: 'targets' },
          { type: 'shield', amount: 2, target: 'targets' }
        ]
      },
      {
        id: 'ondine_ult',
        name: 'Eclipse',
        kind: 'ultimate',
        description: 'Deal 3 Holy damage to all enemies\nEvery hero restores 2 Health',
        cardArt: 'assets/cards/card_ondine_ult.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'crimsonCommunion',
        accentHex: 0xfff0c2,
        effects: [
          { type: 'damage', amount: 3, damageType: 'holy' },
          { type: 'heal', amount: 2, target: 'side' }
        ]
      }
    ]
  };

  const morrow: Combatant = {
    id: 'hero_morrow',
    name: 'Morrow',
    title: 'The Mended',
    isHero: true,
    ...morrowArt(),
    leaderTrait: {
      id: 'open_road',
      name: 'Open Road',
      description: 'Battles appear less often on forks\nRecruits restore 1 more Health'
    },
    ultTrigger: 'Another hero detonating a status or casting an Ultimate charges Prism 1 turn faster',
    synergyHook: 'When an ally casts an Ultimate, Morrow hastens them 1 step',
    slotIndex: 1,
    baseHeight: HERO_BODY_HEIGHT,
    maxHP: 14,
    currentHP: 14,
    shield: 0,
    speed: 114,
    status: emptyStatus(),
    sanity: 10,
    resolveState: 'none',
    skillCooldown: 0,
    ultimateCooldown: 3,
    isBoss: false,
    bossPhaseTwo: false,
    abilities: [
      {
        id: 'morrow_basic',
        name: 'Splinter',
        kind: 'basic',
        description: 'Deal 3 Physical damage\nFrayed: Deal 1 more damage',
        cardArt: 'assets/cards/card_morrow_basic.webp',
        targetScope: 'singleEnemy',
        vfx: 'rapierLunge',
        accentHex: 0xd9e4ff,
        effects: [{ type: 'damage', amount: 3, damageType: 'physical', frayedDamage: 1 }]
      },
      {
        id: 'morrow_skill',
        name: 'Mend',
        kind: 'skill',
        description: 'A hero restores 3 Health and 1 Sanity, and gains 1 Forge',
        cardArt: 'assets/cards/card_morrow_skill.webp',
        targetScope: 'singleAlly',
        cooldownTurns: 2,
        initialCooldown: 0,
        vfx: 'swornWard',
        accentHex: 0xe6d8ff,
        effects: [
          { type: 'heal', amount: 3, target: 'targets' },
          { type: 'sanity', amount: 1, target: 'targets' },
          { type: 'forge', amount: 1, target: 'targets' }
        ]
      },
      {
        id: 'morrow_ult',
        name: 'Prism',
        kind: 'ultimate',
        description: 'Deal 3 Holy damage to all enemies\nDetonate all enemy Bleed, Burn and Poison',
        cardArt: 'assets/cards/card_morrow_ult.webp',
        targetScope: 'allEnemies',
        cooldownTurns: 4,
        initialCooldown: 3,
        vfx: 'crimsonCommunion',
        accentHex: 0xf4f0ff,
        effects: [
          { type: 'damage', amount: 3, damageType: 'holy' },
          { type: 'detonate', status: 'bleed' },
          { type: 'detonate', status: 'burn' },
          { type: 'detonate', status: 'poison' }
        ]
      }
    ]
  };

  return [morrow, duelist, crimson, bodyguard, flora, melanthe, ysabel, sevra, ondine];
}

/** Classic three-hero party used by quick-start battle URLs and tests. */
export const PROTOTYPE_PARTY = ['hero_duelist', 'hero_crimson', 'hero_bodyguard'] as const;

export function makeStartingParty(): Combatant[] {
  return PROTOTYPE_PARTY.map((id, i) => makeHero(id, i));
}

/** Every hero in the game. Keep the order stable for seeded replays. */
export const ROSTER = [
  'hero_morrow',
  'hero_duelist',
  'hero_crimson',
  'hero_bodyguard',
  'hero_flora',
  'hero_melanthe',
  'hero_ysabel',
  'hero_sevra',
  'hero_ondine'
] as const;
export type HeroId = (typeof ROSTER)[number];

/** The player's own hero, who is theirs from the start. */
export const MAIN_HERO: HeroId = 'hero_morrow';

/** Everyone a summon can bring. Nobody summons themselves. */
export const SUMMONABLE: readonly HeroId[] = ROSTER.filter((id) => id !== MAIN_HERO);

/** What each hero does for a party, for choosing between them before reading a kit. */
export const HERO_ROLES: Record<HeroId, string> = {
  hero_duelist: 'Counters attacks and spreads Bleed',
  hero_crimson: 'Pays Health to spread Bleed, then Leeches',
  hero_bodyguard: 'Stuns enemies and shields other heroes',
  hero_flora: 'Spreads Burn and restores Sanity',
  hero_melanthe: 'Freezes all enemies and grants Block',
  hero_ysabel: 'Spreads Poison and grants Thorns',
  hero_sevra: 'Stuns enemies and grants Forge and Block',
  hero_ondine: 'Restores Health and Sanity',
  hero_morrow: 'Mends a hero and detonates Bleed, Burn and Poison'
};

/** Five heroes unlocked on a new account, enough for a leader and two full recruit offers. */
export const STARTER_ROSTER: readonly HeroId[] = [
  'hero_morrow',
  'hero_duelist',
  'hero_crimson',
  'hero_bodyguard',
  'hero_flora'
];

/** Party places: the leader takes the front, the first recruit the left flank and the second the right. */
export const PARTY_SLOTS = [1, 0, 2] as const;

/** A fresh copy of one hero, standing in the given formation slot. */
export function makeHero(id: HeroId, slotIndex: number): Combatant {
  const hero = makeAllHeroes().find((h) => h.id === id)!;
  hero.slotIndex = slotIndex;
  return hero;
}

export const HABIT: Record<EnemyTargeting, string> = {
  guarded: 'Often strikes Rook',
  weakest: 'Hunts the hero with the least Health',
  frayed: 'Hunts the hero with the least Sanity'
};

// Build independent effect arrays for both copies. The tooltip and resolution
// share the same values, including the side receiving defensive effects.
function enemyAbility(key: EnemyKey, kind: 'basic' | 'skill'): Ability {
  const enemy = ENEMIES[key];
  const move = enemy[kind];
  const lines = [`Deal ${move.damage} ${KEYWORDS[move.type].label} damage${move.area ? ' to every hero' : ''}`];
  const effects: AbilityEffect[] = [
    { type: 'damage', amount: move.damage, damageType: move.type, sanityDrain: move.drain, frayedDrain: move.frayedDrain }
  ];
  if (move.drain) {
    const frayed = move.frayedDrain ? `, or ${move.drain + move.frayedDrain} if Frayed` : '';
    lines.push(`Drain ${move.drain} Sanity${move.area ? ' from every hero' : ''}${frayed}`);
  }
  for (const stat of ['block', 'armor'] as const) {
    const amount = move[stat];
    if (!amount) continue;
    effects.push({ type: stat === 'block' ? 'shield' : 'armor', amount, target: move.side ? 'side' : 'self' });
    lines.push(`${move.side ? 'Every enemy gains' : 'Gain'} ${amount} ${KEYWORDS[stat].label}`);
  }
  return {
    id: `enemy_${key}_${kind}`, kind, name: move.name, description: lines.join('\n'), effects,
    cardArt: '', accentHex: enemy.accent,
    targetScope: move.area ? 'allEnemies' : 'singleEnemy',
    vfx: move.vfx ?? (move.area || move.drain ? 'dreadMist' : 'shadowClaw'),
    ...(kind === 'skill' ? { cooldownTurns: enemy.skill.cooldown, initialCooldown: enemy.skill.opening ?? 0 } : {})
  };
}

/** A hero's full-screen painting, used wherever the interface is about one hero. */
/** Every painting in `cards` has a small copy. Use it wherever one shows under 250 px wide, because decoding the big one there drops frames. */
export const small = (path: string) => path.replace('assets/cards/', 'assets/cards/small/');
export const weaponArt = (id: HeroId) => `assets/cards/weapon_${id}.webp`;
export const heroArt = (id: HeroId): string => makeHero(id, 0).ultimateArtPath!;

/** Where a narrow window has to stand across each painting to keep the hero's face, in percent. */
const FACES: Readonly<Record<HeroId, number>> = {
  hero_duelist: 44, hero_crimson: 21, hero_bodyguard: 18, hero_flora: 37, hero_melanthe: 30, hero_ysabel: 78, hero_sevra: 67, hero_ondine: 62, hero_morrow: 45
};
/** Morrow stands further right in his cut-in than she does in hers. */
const faceOf = (id: HeroId) => (id === MAIN_HERO && look() === 'man' ? 52 : FACES[id]);

/** The same place as a part of the painting's width, from 0 to 1. */
export const paintingFace = (id: HeroId) => faceOf(id) / 100;

/** A painting that fills its box, keeping a hero's face in view. Any other scenery stays centered. */
export function painting(path: string, cls: string): string {
  const hero = ROSTER.find((id) => heroArt(id) === path);
  return `<full-painting class="${cls}" src="${path}"${hero ? ` style="--face:${faceOf(hero)}%"` : ''}></full-painting>`;
}

export function makeEnemy(key: EnemyKey, slotIndex: number): Combatant {
  const def = ENEMIES[key];
  return {
    id: `enemy_${key}${slotIndex === 2 ? '_b' : ''}`,
    name: def.name, title: def.title, slotIndex, baseHeight: def.height,
    spritePath: `assets/sprites/enemy_${key}.webp`,
    portraitPath: `assets/sprites/portrait_enemy_${key}.webp`,
    isHero: false, isBoss: !!def.phase, bossPhaseTwo: false, ...(def.phase ? { bossPhase: { ...def.phase } } : {}),
    familyTrait: ENEMY_FAMILIES[ENEMY_FAMILY_MAP[key]],
    maxHP: def.hp, currentHP: def.hp, speed: def.speed, targeting: def.targeting,
    status: emptyStatus(), shield: 0, sanity: 10, resolveState: 'none',
    skillCooldown: def.skill.opening ?? 0, ultimateCooldown: 0,
    abilities: [enemyAbility(key, 'basic'), enemyAbility(key, 'skill')]
  };
}

export const strengthen = (enemies: Combatant[], bonus: number) => {
  for (const e of enemies) {
    e.maxHP += bonus;
    e.currentHP = e.maxHP;
  }
  return enemies;
};

/**
 * Never outnumber the party: keep at most one enemy per living hero, and never more than `max`.
 * A boss stays first, then the middle of the line, then the flanks. A lone enemy holds the middle.
 */
export function fieldEnemies(enemies: Combatant[], heroes: number, max = 3): Combatant[] {
  const rank = (e: Combatant) => (e.isBoss ? 0 : e.slotIndex === 1 ? 1 : 2 + e.slotIndex);
  const kept = [...enemies].sort((a, b) => rank(a) - rank(b)).slice(0, Math.max(1, Math.min(heroes, max)));
  if (kept.length === 1) kept[0].slotIndex = 1;
  return enemies.filter((e) => kept.includes(e));
}

/** Any enemies side by side, for tests. Three of a kind still need three names. */
export function makeFoes(keys: readonly EnemyKey[], health = 0): Combatant[] {
  const slots = keys.length === 1 ? [1] : keys.length === 2 ? [0, 2] : [0, 1, 2];
  const foes = keys.map((key, i) => makeEnemy(key, slots[i]));
  for (const [i, foe] of foes.entries()) if (foes.some((other, at) => at < i && other.id === foe.id)) foe.id += '_c';
  return strengthen(foes, health);
}

/** Extra Health on every enemy in an elite fight. */
export const ELITE_HEALTH = 3;

/**
 * One elite flanked by two copies of its minion. A smaller party meets a smaller pack: two heroes
 * meet two minions, or a minion and the elite on an Elite road, and a leader alone meets a single minion.
 * `health` is the act's extra Health on every enemy; elite fights add more.
 */
export function makeEncounter(id: EncounterId, roll: number, elite = false, partySize = 3, health = 0): Combatant[] {
  const pool = PACKS[id];
  const [lead, minion] = pool[Math.floor(roll * pool.length)];
  // Until the party is whole, only an elite fight brings the pack's elite.
  const pack =
    partySize <= 1 ? [makeEnemy(minion, 1)]
    : partySize === 2 ? [makeEnemy(minion, 0), elite ? makeEnemy(lead, 1) : makeEnemy(minion, 2)]
    : [makeEnemy(minion, 0), makeEnemy(lead, 1), makeEnemy(minion, 2)];
  return strengthen(pack, health + (elite ? ELITE_HEALTH : 0));
}

/**
 * An act boss at the front with its attendants. Two heroes meet one attendant and a full party two.
 * Deeper roads transform their boss with a distinct kit and second phase.
 */
export function makeActBoss(act: number, partySize = 3, roll = 0, deep: import('./types').DeepId | null = null): Combatant[] {
  const { boss, attendants } = ACT_BOSSES[Math.min(act, ACT_BOSSES.length) - 1];
  const attendant = attendants[Math.floor(roll * attendants.length)];
  const bossUnit = makeEnemy(boss, 1);
  if (deep === 'drowned_kings' && act === 2) {
    bossUnit.name = 'The Drowned Sovereign';
    bossUnit.title = 'Sunken Road';
    bossUnit.bossPhase = {
      arrival: 'The tide closes behind you.',
      title: 'Tide Rises',
      subtitle: 'Salt and frost seal the sunken throne.',
      status: 'Submerged',
      armor: 2,
      shield: 3
    };
    bossUnit.abilities = [
      {
        id: 'enemy_drowned_basic', kind: 'basic', name: 'Undertow',
        description: 'Deal 3 Freeze damage\nDrain 1 Sanity',
        cardArt: '', accentHex: 0x7dd3fc, targetScope: 'singleEnemy', vfx: 'dreadMist',
        effects: [{ type: 'damage', amount: 3, damageType: 'freeze', sanityDrain: 1 }]
      },
      {
        id: 'enemy_drowned_skill', kind: 'skill', name: 'Deluge',
        description: 'Deal 2 Freeze damage to every hero\nDrain 2 Sanity from every hero\nEvery enemy gains 2 Block',
        cardArt: '', accentHex: 0x67e8f9, targetScope: 'allEnemies', vfx: 'dreadMist',
        cooldownTurns: 3, initialCooldown: 1,
        effects: [
          { type: 'damage', amount: 2, damageType: 'freeze', sanityDrain: 2 },
          { type: 'shield', amount: 2, target: 'side' }
        ]
      }
    ];
  } else if (deep === 'hollow_choir' && act === 3) {
    bossUnit.name = 'The Unbound Choir';
    bossUnit.title = 'The Last Verse';
    bossUnit.bossPhase = {
      arrival: 'Every voice in the choir turns to one chord.',
      title: 'Final Chorus',
      subtitle: 'Gold cracks and the hymn burns brighter.',
      status: 'Resonant',
      armor: 3,
      drain: 1
    };
    bossUnit.abilities = [
      {
        id: 'enemy_choir_basic', kind: 'basic', name: 'Chime',
        description: 'Deal 4 Holy damage\nDrain 2 Sanity',
        cardArt: '', accentHex: 0xfde68a, targetScope: 'singleEnemy', vfx: 'dreadMist',
        effects: [{ type: 'damage', amount: 4, damageType: 'holy', sanityDrain: 2 }]
      },
      {
        id: 'enemy_choir_skill', kind: 'skill', name: 'Requiem',
        description: 'Deal 3 Holy damage to every hero\nDrain 2 Sanity from every hero',
        cardArt: '', accentHex: 0xffd166, targetScope: 'allEnemies', vfx: 'seraphJudgement',
        cooldownTurns: 3, initialCooldown: 1,
        effects: [{ type: 'damage', amount: 3, damageType: 'holy', sanityDrain: 2 }]
      }
    ];
  }
  return partySize <= 2
    ? [makeEnemy(attendant, 0), bossUnit]
    : [makeEnemy(attendant, 0), bossUnit, makeEnemy(attendant, 2)];
}
