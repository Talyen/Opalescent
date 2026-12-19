import { describe, expect, it } from 'vitest';
import { makeHero } from './content';
import { CombatEngine } from './engine';
import {
  applyHeroProgression,
  bankRunRewards,
  defaultSave,
  equipCharm,
  heroLevel,
  levelUpHero,
  PITY_LIMIT,
  PULL_COST,
  pullChance,
  pullStandardBanner,
  upgradeWeapon,
  weaponTier
} from './progression';

describe('progression', () => {
  it('levels heroes, upgrades signature weapons, and equips charms with flat bonuses', () => {
    const save = defaultSave();
    save.xp = 300;
    save.materials = 20;
    expect(levelUpHero(save, 'hero_duelist')).toBe(true);
    expect(heroLevel(save, 'hero_duelist')).toBe(2);
    expect(upgradeWeapon(save, 'hero_duelist')).toBe(true);
    expect(weaponTier(save, 'hero_duelist')).toBe(1);
    expect(equipCharm(save, 'hero_duelist', 'glass_bead')).toBe(true);

    const hero = makeHero('hero_duelist', 1);
    const baseHp = hero.maxHP;
    applyHeroProgression(save, hero);
    expect(hero.maxHP).toBe(baseHp + 2); // +1 from lv2, +1 from weapon tier 1
    expect(hero.battleStartBonus?.block).toBe(2); // Glass Bead
  });

  it('guarantees a hero on pull 50 and awards materials on misses', () => {
    const save = defaultSave();
    save.opals = PULL_COST * 2;
    expect(pullChance(0)).toBeCloseTo(0.02);
    expect(pullChance(PITY_LIMIT - 1)).toBe(1);

    const miss = pullStandardBanner(save, () => 0.99);
    expect(miss?.heroId).toBeUndefined();
    expect(miss?.materials).toBe(3);
    expect(save.pity).toBe(1);

    save.pity = PITY_LIMIT - 1;
    const hit = pullStandardBanner(save, () => 0.99);
    expect(hit?.heroId).toBeTruthy();
    expect(hit?.duplicate).toBe(false);
    expect(save.pity).toBe(0);
    expect(save.ownedHeroes).toContain(hit!.heroId);
  });

  it('banks battle XP, materials, boss chests and Opals on retreat or victory', () => {
    const save = defaultSave();
    const startXp = save.xp;
    const startOpals = save.opals;
    const engine = new CombatEngine();
    engine.startWithParty('battle');
    engine.stats.battlesWon = 4;
    engine.stats.bossesDefeated = [1];
    engine.screen = 'retreat';

    const summary = bankRunRewards(save, engine, () => 0);
    expect(summary.outcome).toBe('retreat');
    expect(summary.xp).toBeGreaterThan(0);
    expect(summary.opals).toBeGreaterThan(0);
    expect(summary.chests).toEqual([1]);
    expect(summary.charmFound).toBeTruthy();
    expect(save.xp).toBe(startXp + summary.xp);
    expect(save.opals).toBe(startOpals + summary.opals);
  });
});
