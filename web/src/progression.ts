// Persistent between-run progression: hero levels, signature weapons, shared charms,
// boss chests and the standard banner. Keeps combat numbers flat and small.
import { type HeroId, ROSTER, STARTER_ROSTER } from './content';
import type { CombatEngine } from './engine';
import type { Rng } from './rng';
import type { Combatant } from './types';

export const SAVE_KEY = 'opalescent_save_v1';
export const MAX_HERO_LEVEL = 5;
export const MAX_WEAPON_TIER = 3;
export const PULL_COST = 80;
export const PITY_LIMIT = 50;
export const SOFT_PITY_START = 35;

export type CharmId = 'iron_talisman' | 'glass_bead' | 'whet_pin' | 'briar_ring' | 'silver_locket';

export interface CharmDef {
  id: CharmId;
  name: string;
  detail: string;
  maxHP?: number;
  block?: number;
  armor?: number;
  forge?: number;
  thorns?: number;
}

export const CHARMS: readonly CharmDef[] = [
  { id: 'glass_bead', name: 'Glass Bead', detail: 'Battle Start: Gain 2 Block', block: 2 },
  { id: 'iron_talisman', name: 'Iron Talisman', detail: 'Battle Start: Gain 1 Armor', armor: 1 },
  { id: 'whet_pin', name: 'Whet Pin', detail: 'Battle Start: Gain 1 Forge', forge: 1 },
  { id: 'briar_ring', name: 'Briar Ring', detail: 'Battle Start: Gain 2 Thorns', thorns: 2 },
  { id: 'silver_locket', name: 'Silver Locket', detail: 'Max Health +1', maxHP: 1 }
];

export const charmById = (id: CharmId) => CHARMS.find((c) => c.id === id);

export const SIGNATURE_WEAPONS: Record<HeroId, string> = {
  hero_duelist: 'Gilded Estoc',
  hero_crimson: 'Sanguine Chalice',
  hero_bodyguard: 'Vigil Greatblade',
  hero_flora: 'The Wake Candelabrum',
  hero_melanthe: 'Winter Blossom',
  hero_ysabel: 'Widow’s Posy',
  hero_sevra: 'Iron Broadsword',
  hero_ondine: 'Low Moon Scythe'
};

export const LEVEL_COSTS = [0, 40, 80, 140, 220] as const; // index = current level (1..4)
export const WEAPON_COSTS = [2, 4, 6] as const; // index = current tier (0..2)

export interface SaveState {
  xp: number;
  materials: number;
  opals: number;
  ownedHeroes: HeroId[];
  heroLevels: Partial<Record<HeroId, number>>;
  weaponTiers: Partial<Record<HeroId, number>>;
  heroRanks: Partial<Record<HeroId, number>>;
  ownedCharms: CharmId[];
  equippedCharms: Partial<Record<HeroId, CharmId>>;
  pity: number;
  clearedActs: number[];
  runsCompleted: number;
}

export interface PullResult {
  heroId?: HeroId;
  duplicate: boolean;
  materials: number;
  pity: number;
}

export interface RunSpoilsSummary {
  outcome: 'victory' | 'defeat' | 'retreat';
  xp: number;
  materials: number;
  opals: number;
  chests: number[];
  charmFound?: CharmId;
}

export function defaultSave(): SaveState {
  return {
    xp: 40,
    materials: 2,
    opals: 160,
    ownedHeroes: [...STARTER_ROSTER],
    heroLevels: {},
    weaponTiers: {},
    heroRanks: {},
    ownedCharms: ['glass_bead'],
    equippedCharms: {},
    pity: 0,
    clearedActs: [],
    runsCompleted: 0
  };
}

export function loadSave(storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): SaveState {
  const base = defaultSave();
  if (!storage) return base;
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const owned = Array.isArray(parsed.ownedHeroes)
      ? parsed.ownedHeroes.filter((id): id is HeroId => (ROSTER as readonly string[]).includes(id))
      : base.ownedHeroes;
    return {
      ...base,
      ...parsed,
      ownedHeroes: owned.length >= 3 ? [...new Set(owned)] : base.ownedHeroes,
      ownedCharms: Array.isArray(parsed.ownedCharms) ? [...new Set(parsed.ownedCharms)] : base.ownedCharms,
      clearedActs: Array.isArray(parsed.clearedActs) ? [...new Set(parsed.clearedActs)] : []
    };
  } catch {
    return base;
  }
}

export function persistSave(save: SaveState, storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export const heroLevel = (save: SaveState, id: HeroId) => save.heroLevels[id] ?? 1;
export const weaponTier = (save: SaveState, id: HeroId) => save.weaponTiers[id] ?? 0;
export const heroRank = (save: SaveState, id: HeroId) => save.heroRanks[id] ?? 1;

export function levelUpHero(save: SaveState, id: HeroId): boolean {
  const lv = heroLevel(save, id);
  if (lv >= MAX_HERO_LEVEL || !save.ownedHeroes.includes(id)) return false;
  const cost = LEVEL_COSTS[lv];
  if (save.xp < cost) return false;
  save.xp -= cost;
  save.heroLevels[id] = lv + 1;
  return true;
}

export function upgradeWeapon(save: SaveState, id: HeroId): boolean {
  const tier = weaponTier(save, id);
  if (tier >= MAX_WEAPON_TIER || !save.ownedHeroes.includes(id)) return false;
  const cost = WEAPON_COSTS[tier];
  if (save.materials < cost) return false;
  save.materials -= cost;
  save.weaponTiers[id] = tier + 1;
  return true;
}

export function equipCharm(save: SaveState, id: HeroId, charm: CharmId | null): boolean {
  if (!save.ownedHeroes.includes(id)) return false;
  if (charm === null) {
    delete save.equippedCharms[id];
    return true;
  }
  if (!save.ownedCharms.includes(charm)) return false;
  // A charm sits on one hero at a time.
  for (const h of Object.keys(save.equippedCharms) as HeroId[]) {
    if (save.equippedCharms[h] === charm) delete save.equippedCharms[h];
  }
  save.equippedCharms[id] = charm;
  return true;
}

/** Flat permanent bonuses applied when a hero enters a run. */
export function heroBonuses(save: SaveState, id: HeroId) {
  const lv = heroLevel(save, id);
  const w = weaponTier(save, id);
  const rank = heroRank(save, id);
  const charmId = save.equippedCharms[id];
  const charm = charmId ? charmById(charmId) : undefined;
  return {
    maxHP: (lv >= 2 ? 1 : 0) + (lv >= 4 ? 1 : 0) + (w >= 1 ? 1 : 0) + (charm?.maxHP ?? 0),
    block: (lv >= 3 ? 1 : 0) + (w >= 2 ? 1 : 0) + (rank >= 2 ? 1 : 0) + (charm?.block ?? 0),
    armor: (w >= 3 ? 1 : 0) + (charm?.armor ?? 0),
    forge: (lv >= 5 ? 1 : 0) + (charm?.forge ?? 0),
    thorns: charm?.thorns ?? 0
  };
}

export function applyHeroProgression(save: SaveState, hero: Combatant) {
  const id = hero.id as HeroId;
  if (!save.ownedHeroes.includes(id)) return;
  const b = heroBonuses(save, id);
  if (b.maxHP > 0) {
    hero.maxHP += b.maxHP;
    hero.currentHP += b.maxHP;
  }
  hero.battleStartBonus = {
    block: b.block,
    armor: b.armor,
    forge: b.forge,
    thorns: b.thorns
  };
}

/** Pull chance on the Standard Banner: 2% base, rising sharply from pull 35, guaranteed at 50. */
export function pullChance(pity: number): number {
  const next = pity + 1;
  if (next >= PITY_LIMIT) return 1;
  if (next < SOFT_PITY_START) return 0.02;
  return Math.min(1, 0.02 + (next - SOFT_PITY_START + 1) * 0.065);
}

export function pullStandardBanner(save: SaveState, rng: Rng = Math.random): PullResult | null {
  if (save.opals < PULL_COST) return null;
  save.opals -= PULL_COST;
  const hit = rng() < pullChance(save.pity);
  if (!hit) {
    save.pity += 1;
    save.materials += 3;
    return { duplicate: false, materials: 3, pity: save.pity };
  }
  save.pity = 0;
  // Favor unowned heroes first so early pulls expand the roster cleanly.
  const unowned = ROSTER.filter((id) => !save.ownedHeroes.includes(id));
  const pool = unowned.length > 0 ? unowned : [...ROSTER];
  const heroId = pool[Math.floor(rng() * pool.length)];
  const duplicate = save.ownedHeroes.includes(heroId);
  if (duplicate) {
    save.heroRanks[heroId] = Math.min(5, heroRank(save, heroId) + 1);
    save.materials += 4;
    return { heroId, duplicate: true, materials: 4, pity: 0 };
  }
  save.ownedHeroes = ROSTER.filter((id) => save.ownedHeroes.includes(id) || id === heroId);
  save.heroRanks[heroId] = 1;
  return { heroId, duplicate: false, materials: 0, pity: 0 };
}

/** Banks XP, materials, Opals and boss chests at the end of a run (victory, defeat or retreat). */
export function bankRunRewards(save: SaveState, engine: CombatEngine, rng: Rng = Math.random): RunSpoilsSummary {
  const outcome: RunSpoilsSummary['outcome'] =
    engine.screen === 'victory' ? 'victory' : engine.screen === 'retreat' ? 'retreat' : 'defeat';
  const chests = [...engine.stats.bossesDefeated];
  let xp = engine.stats.battlesWon * 15;
  let materials = Math.floor(engine.stats.battlesWon / 2);
  let opals = 0;

  for (const act of chests) {
    xp += act * 20;
    materials += act * 2;
    opals += act === 1 ? 40 : act === 2 ? 80 : 160;
    if (!save.clearedActs.includes(act)) {
      save.clearedActs.push(act);
      opals += 40;
    }
  }

  // Boss chests or winning runs can drop an unowned charm.
  let charmFound: CharmId | undefined;
  const unownedCharms = CHARMS.map((c) => c.id).filter((id) => !save.ownedCharms.includes(id));
  if (unownedCharms.length > 0 && (chests.length > 0 || engine.stats.battlesWon >= 3)) {
    charmFound = unownedCharms[Math.floor(rng() * unownedCharms.length)];
    save.ownedCharms.push(charmFound);
  }

  save.xp += xp;
  save.materials += materials;
  save.opals += opals;
  save.runsCompleted += 1;
  return { outcome, xp, materials, opals, chests, charmFound };
}
