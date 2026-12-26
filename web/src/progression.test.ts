import { featuredHero } from './banners';
import { describe, expect, it } from 'vitest';
import { type HeroId, MAIN_HERO, makeHero, ROSTER, SUMMONABLE } from './content';
import { CombatEngine } from './engine';
import { readRun } from './runSave';
import { TECHNIQUES } from './techniques';
import type { Combatant } from './types';
import {
  COPY_TOMES,
  heroWaits,
  applyHeroProgression,
  averageHeroRate,
  bankRunRewards,
  defaultSave,
  encodeSave,
  equipCharm,
  canHoldTitle,
  grantPulledHero,
  heroLevel,
  leaderReach,
  LEVEL_COSTS,
  levelGrowth,
  levelUpHero,
  PITY_LIMIT,
  PULL_COST,
  pullChance,
  pullLimitedBanner,
  pullStandardBanner,
  readSave,
  RUN_HISTORY,
  setTechnique,
  SUMMON_HISTORY,
  summon,
  upgradeWeapon,
  setWeaponChoice,
  weaponGrowth,
  weaponTier,
  type SummonRecord
} from './progression';

describe('progression', () => {
  it('levels heroes, upgrades signature weapons, and equips charms with flat bonuses', () => {
    const save = defaultSave();
    expect(equipCharm(save, 'hero_duelist', 'glass_bead'), 'charms wait for Level 2').toBe(false);
    save.tomes = 300;
    save.ingots = 20;
    expect(levelUpHero(save, 'hero_duelist')).toBe(true);
    expect(heroLevel(save, 'hero_duelist')).toBe(2);
    expect(upgradeWeapon(save, 'hero_duelist')).toBe(true);
    expect(weaponTier(save, 'hero_duelist')).toBe(1);
    expect(equipCharm(save, 'hero_duelist', 'glass_bead')).toBe(true);

    const hero = makeHero('hero_duelist', 1);
    const baseHp = hero.maxHP;
    applyHeroProgression(save, hero);
    expect(hero.maxHP).toBe(baseHp);
    expect(hero.battleStartBonus?.block).toBe(2); // Warding Bead alone: the first weapon tier is a passive
  });

  it('gives each signature weapon its own Battle Starts, one at a time until a boss', () => {
    const at = (tier: number, stop: 'battle' | 'boss', second: boolean, ...ids: HeroId[]) => {
      const save = defaultSave();
      save.ownedHeroes = [...ROSTER];
      const engine = new CombatEngine();
      engine.startWithParty('camp', 1, (heroes) => {
        heroes.splice(0, 3, ...ids.map((id, i) => {
          save.weaponTiers[id] = tier;
          setWeaponChoice(save, id, 'start', second);
          const hero = makeHero(id, i);
          applyHeroProgression(save, hero);
          return Object.assign(hero, { sanity: 5, currentHP: 5 });
        }));
      });
      engine.jumpTo(stop);
      return engine.heroes;
    };
    const ids: HeroId[] = ['hero_duelist', 'hero_flora', 'hero_ysabel'];
    const start = (heroes: Combatant[]) => heroes.map((h) => [h.shield, h.status.forge, h.sanity, h.status.thorns]);
    // Flora's light reaches everyone but her. Oriel acts first, so her Block has already faded.
    expect(at(2, 'battle', false, ...ids)[0].battleStartBonus?.block).toBe(1);
    expect(start(at(2, 'battle', false, ...ids))).toEqual([[0, 0, 6, 0], [0, 0, 5, 0], [0, 0, 6, 1]]);
    // The second waits for its tier, then takes the first one's place.
    expect(start(at(3, 'battle', true, ...ids))).toEqual(start(at(2, 'battle', false, ...ids)));
    expect(start(at(4, 'battle', true, ...ids))).toEqual([[0, 1, 5, 0], [0, 0, 6, 0], [0, 0, 6, 0]]);
    expect(start(at(5, 'battle', true, ...ids))).toEqual(start(at(4, 'battle', true, ...ids)));
    // A finished weapon brings both against a boss, whichever is in use. Every hero opens a boss with at least 2 Block.
    expect(start(at(5, 'boss', false, ...ids))).toEqual([[2, 1, 6, 0], [2, 0, 6, 0], [2, 0, 7, 1]]);
    expect(at(5, 'boss', true, ...ids).map((h) => [h.status.forge, h.sanity, h.status.thorns])).toEqual([[1, 6, 0], [0, 6, 0], [0, 7, 1]]);
    for (const id of ROSTER) expect(weaponGrowth(id).map((g) => g.at)).toEqual([1, 2, 3, 4, 5]);
  });

  it('lets a weapon bring its second passive from Tier 3, and keeps the choice in the save', () => {
    const save = defaultSave();
    const passive = () => {
      const hero = makeHero('hero_duelist', 1);
      applyHeroProgression(save, hero);
      return hero.weaponSecond;
    };
    save.weaponTiers.hero_duelist = 2;
    expect(setWeaponChoice(save, 'hero_duelist', 'passive', true)).toBe(false);
    save.weaponTiers.hero_duelist = 3;
    expect(passive()).toBeUndefined();
    expect(setWeaponChoice(save, 'hero_duelist', 'passive', true)).toBe(true);
    expect(passive()).toBe(true);
    expect(readSave(encodeSave(save))!.weaponSeconds).toEqual({ hero_duelist: ['passive'] });
    expect(readSave(JSON.stringify({ game: 'opalescent', save: { ownedHeroes: [], weaponSeconds: { hero_flora: ['start', 'x'], nobody: ['start'] } } }))!.weaponSeconds)
      .toEqual({ hero_flora: ['start'] });
    expect(setWeaponChoice(save, 'hero_duelist', 'passive', false)).toBe(true);
    expect(passive()).toBeUndefined();
  });

  it('opens a second form for each ability and leaves the choice to the player', () => {
    const save = defaultSave();
    save.ownedHeroes = [...ROSTER];
    const kit = (id: HeroId) => {
      const hero = makeHero(id, 1);
      applyHeroProgression(save, hero);
      return hero.abilities;
    };
    for (const id of ROSTER) {
      const [basic, skill, ultimate] = TECHNIQUES[id];
      expect([basic.gate, skill.gate, ultimate.gate]).toEqual(['Lv 3', 'Lv 5', 'Lv 6']);
      expect(setTechnique(save, id, basic, true), 'closed until Level 3').toBe(false);
      save.heroLevels[id] = 6;
      expect(kit(id)).toEqual(makeHero(id, 1).abilities);
      for (const form of TECHNIQUES[id]) expect(setTechnique(save, id, form, true)).toBe(true);
      for (const [i, ability] of kit(id).entries()) {
        const original = makeHero(id, 1).abilities[i];
        expect(ability.description).toBe(TECHNIQUES[id][i].description);
        expect(ability.description).not.toBe(original.description);
        expect(ability.description).not.toContain('.');
        expect({ ...ability, description: '', effects: [] }).toEqual({ ...original, description: '', effects: [] });
      }
      expect(setTechnique(save, id, basic, false)).toBe(true);
      expect(kit(id)[0]).toEqual(makeHero(id, 1).abilities[0]);
    }
    expect(readSave(encodeSave(save))!.techniques).toEqual(save.techniques);
    expect(readSave(JSON.stringify({ game: 'opalescent', save: { ownedHeroes: [], techniques: { hero_flora: ['basic', 'x'], nobody: ['basic'] } } }))!.techniques)
      .toEqual({ hero_flora: ['basic'] });
  });

  it('ends the path with honors, and lets a spare copy raise whoever the player likes', () => {
    const save = defaultSave();
    save.heroLevels.hero_crimson = 10;
    const enter = () => {
      const hero = makeHero('hero_crimson', 1);
      applyHeroProgression(save, hero);
      const { gilded, ...rest } = hero;
      return { gilded, rest };
    };
    const proven = enter();
    save.tomes = LEVEL_COSTS[10] + LEVEL_COSTS[11];
    expect(levelUpHero(save, 'hero_crimson')).toBe(true);
    expect(enter()).toEqual({ gilded: true, rest: proven.rest });
    expect(canHoldTitle(save, 'hero_crimson')).toBe(false);
    expect(levelUpHero(save, 'hero_crimson')).toBe(true);
    expect(canHoldTitle(save, 'hero_crimson')).toBe(true);
    expect([levelUpHero(save, 'hero_crimson'), save.tomes]).toEqual([false, 0]);

    expect(grantPulledHero(save, 'standard', 'hero_crimson')).toMatchObject({ duplicate: true, tomes: COPY_TOMES });
    expect(levelUpHero(save, 'hero_duelist')).toBe(true);
    expect(levelUpHero(save, 'hero_ondine'), 'only heroes already recruited').toBe(false);
  });

  it('folds old Ranks and Crests into levels and Tomes without taking anything away', () => {
    const old = (heroLevels: object, heroRanks: object, crests = 0) =>
      readSave(JSON.stringify({ game: 'opalescent', save: { ownedHeroes: [...ROSTER], tomes: 3, crests, heroLevels, heroRanks } }))!;
    // What was held in Crests is Tomes now.
    expect(old({}, {}, 25)).toMatchObject({ tomes: 28, heroLevels: {} });
    // A Rank keeps what it gave, even where the levels under it were never bought.
    expect(old({}, { hero_flora: 4 }).heroLevels.hero_flora).toBe(8);
    // The honors stay with whoever earned them.
    expect(canHoldTitle(old({ hero_flora: 7 }, {}), 'hero_flora')).toBe(true);
    // What was spent on both paths buys as far as it reaches, and the rest comes back.
    const both = old({ hero_flora: 5 }, { hero_flora: 3 });
    expect([both.heroLevels.hero_flora, both.tomes]).toEqual([7, 3 + 150 - 130]);
    // Everything, on both paths, is more than the one path costs.
    expect(old({ hero_flora: 7 }, { hero_flora: 6 })).toMatchObject({ heroLevels: { hero_flora: 12 }, tomes: 3 });
    // Read again, it is already folded.
    expect(readSave(encodeSave(both))).toEqual(both);
  });

  it('widens a leader’s offers instead of adding power', () => {
    const save = defaultSave();
    const at = (level: number) => {
      save.heroLevels.hero_crimson = level;
      const hero = makeHero('hero_crimson', 1);
      applyHeroProgression(save, hero);
      return { health: hero.maxHP, block: hero.battleStartBonus?.block, boss: hero.battleStartBonus?.boss, charge: hero.abilities[2].initialCooldown };
    };
    const base = at(6);
    expect(at(8)).toEqual(base);
    expect(leaderReach(save, 'hero_crimson')).toMatchObject({ forms: 1, rerolls: 0 });
    expect(at(9)).toEqual(base);
    expect(leaderReach(save, 'hero_crimson')).toMatchObject({ forms: 1, rerolls: 1 });
    expect(at(10)).toEqual({ ...base, boss: { sanity: 1 } });
    expect(levelGrowth('hero_crimson').map((g) => g.at)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

    const engine = new CombatEngine();
    engine.leaderReach = (id) => leaderReach(save, id);
    engine.ownedRoster = [...ROSTER];
    engine.startNewRun();
    save.heroLevels.hero_crimson = 3;
    engine.chooseHero('hero_crimson');
    expect(engine.reach).toEqual({ recruits: 0, curios: 0, forms: 0, rerolls: 0 });
    save.heroLevels.hero_crimson = 9;
    engine.returnToTitle();
    engine.startNewRun();
    engine.chooseHero('hero_crimson');
    expect(engine.checkpoint!.reach).toEqual({ recruits: 1, curios: 1, forms: 1, rerolls: 1 });
    expect(readRun(JSON.parse(JSON.stringify(engine.checkpoint)))!.reach).toEqual({ recruits: 1, curios: 1, forms: 1, rerolls: 1 });
    expect(readRun({ ...JSON.parse(JSON.stringify(engine.checkpoint)), reach: undefined })!.reach).toEqual({ recruits: 0, curios: 0, forms: 0, rerolls: 0 });
  });

  it('guarantees a hero on pull 50 and gives a weapon otherwise', () => {
    const save = defaultSave();
    save.opals = PULL_COST * 2;
    expect(pullChance(0)).toBeCloseTo(0.02);
    expect(pullChance(PITY_LIMIT - 1)).toBe(1);

    const miss = pullStandardBanner(save, () => 0.99);
    expect(miss?.heroId).toBeUndefined();
    expect(miss).toMatchObject({ weapon: ROSTER.at(-1), tier: 1, tomes: 0 });
    expect(save.weaponTiers[ROSTER.at(-1)!]).toBe(1);
    expect(save.pity).toBe(1);

    save.pity = PITY_LIMIT - 1;
    const hit = pullStandardBanner(save, () => 0.99);
    expect(hit?.heroId).toBeTruthy();
    expect(hit?.duplicate).toBe(false);
    expect(save.pity).toBe(0);
    expect(save.ownedHeroes).toContain(hit!.heroId);
  });

  it('runs a separate Limited Banner pity counter with 50/50 and next-hero guarantee', () => {
    const save = defaultSave();
    save.opals = PULL_COST * 3;
    save.pity = 12;

    // Miss increments limitedPity without touching standard pity.
    const miss = pullLimitedBanner(save, () => 0.99);
    expect(miss?.heroId).toBeUndefined();
    expect(save.limitedPity).toBe(1);
    expect(save.pity).toBe(12);

    // Lose the 50/50 at pity -> sets limitedGuaranteed = true.
    save.limitedPity = PITY_LIMIT - 1;
    const lost5050 = pullLimitedBanner(save, () => 0.9);
    expect(lost5050?.heroId).toBeTruthy();
    expect(lost5050?.heroId).not.toBe(featuredHero());
    expect(lost5050?.featured).toBe(false);
    expect(save.limitedPity).toBe(0);
    expect(save.limitedGuaranteed).toBe(true);

    // Next hero on the Limited Banner is guaranteed to be the featured hero.
    save.limitedPity = PITY_LIMIT - 1;
    const guaranteed = pullLimitedBanner(save, () => 0.9);
    expect(guaranteed?.heroId).toBe(featuredHero());
    expect(guaranteed?.featured).toBe(true);
    expect(save.limitedGuaranteed).toBe(false);
  });

  it('leaves boss chests and goals to claim on retreat or victory, and pays only what the boss left', () => {
    const save = defaultSave();
    const held = { tomes: save.tomes, ingots: save.ingots, opals: save.opals };
    const engine = new CombatEngine();
    engine.startWithParty('battle');
    engine.stats.battlesWon = 4;
    engine.stats.bossesDefeated = [1];
    engine.screen = 'retreat';

    const summary = bankRunRewards(save, engine, () => 0);
    expect(summary.outcome).toBe('retreat');
    expect(summary.chests).toEqual([1]);
    // The daily battle goal, then the chest with its first clear. They wait to be claimed, and the same run again adds none.
    const opals = (id: string) => summary.claims.find((c) => c.id === id)?.pay.opals;
    expect(['goal:battles', 'chest:1'].map(opals)).toEqual([40, 80]);
    expect(summary.claims.find((c) => c.id === 'chest:1')?.pay).toMatchObject({ tomes: 20, ingots: 10 });
    expect(summary.charmFound).toBeTruthy();
    expect(summary.spoils).toEqual({ tomes: 8, ingots: 4 });
    expect(save).toMatchObject({ tomes: held.tomes + 8, ingots: 4, opals: held.opals });
    const again = bankRunRewards(save, engine, () => 0);
    expect(again.claims).toEqual([]);
  });

  it('pays for every act boss each run, and half after a defeat', () => {
    const engine = new CombatEngine();
    engine.startWithParty('battle');
    engine.stats.bossesDefeated = [1, 2];
    const paid = (screen: 'retreat' | 'defeat') => {
      engine.screen = screen;
      const save = defaultSave();
      bankRunRewards(save, engine, () => 0);
      const { ingots } = save;
      // The weekly chests are open now, so a second run brings home only what the bosses left.
      expect(bankRunRewards(save, engine, () => 0).claims.filter((c) => c.id.startsWith('chest:'))).toEqual([]);
      expect(save.ingots).toBe(ingots * 2);
      return ingots;
    };
    expect([paid('retreat'), paid('defeat')]).toEqual([12, 6]);
    engine.stats.bossesDefeated = [];
    expect(paid('retreat')).toBe(0);
  });

  it('keeps the latest finished runs, leader first, and drops damaged ones', () => {
    const save = defaultSave();
    const engine = new CombatEngine();
    engine.startWithParty('battle');
    engine.leaderId = engine.heroes[1].id as HeroId;
    engine.stats.battlesWon = 2;
    engine.stats.playedMs = 11 * 60_000;
    engine.screen = 'defeat';
    bankRunRewards(save, engine, () => 0, new Date(5));
    expect(save.runs[0]).toMatchObject({ at: 5, outcome: 'defeat', act: 1, battles: 2, minutes: 11 });
    expect(save.runs[0].party[0]).toBe(engine.heroes[1].id);
    expect(save.runs[0].party).toHaveLength(engine.heroes.length);
    for (let i = 0; i < RUN_HISTORY; i++) bankRunRewards(save, engine, () => 0, new Date(10 + i));
    expect(save.runs).toHaveLength(RUN_HISTORY);
    expect(save.runs[0].at).toBe(9 + RUN_HISTORY);

    const [good] = save.runs;
    const runs = [null, { ...good, outcome: 'won' }, { ...good, party: ['hero_nobody'] }, { ...good, act: 9 }, { ...good, curios: ['nothing'] }];
    expect(readSave(JSON.stringify({ game: 'opalescent', save: { ownedHeroes: [], runs } }))!.runs).toEqual([{ ...good, curios: [] }]);
  });
});

describe('summoning', () => {
  it('charges the full price or nothing, and records the newest first', () => {
    const save = { ...defaultSave(), opals: PULL_COST * 10 };
    expect(summon(save, 'standard', 11)).toBeNull();
    expect(save.opals).toBe(PULL_COST * 10);
    save.pity = PITY_LIMIT - 1;
    // Only the guaranteed first summon brings a hero.
    const results = summon(save, 'standard', 10, () => 0.99, 5)!;
    expect(results).toHaveLength(10);
    expect(save.opals).toBe(0);
    expect(save.summons).toHaveLength(10);
    expect(save.summons.at(-1)).toMatchObject({ at: 5, banner: 'standard', heroId: results[0].heroId });
    expect(save.summons[0].heroId).toBeUndefined();
  });

  it('raises a weapon to its last tier, then pays Tomes, and remembers which came', () => {
    const save = { ...defaultSave(), opals: PULL_COST * 6 };
    const last = ROSTER.at(-1)!;
    // Its hero has not joined, and the weapon waits for them.
    expect(save.ownedHeroes).not.toContain(last);
    const results = summon(save, 'standard', 6, () => 0.99, 5)!;
    expect(results.map((r) => [r.weapon, r.tier, r.tomes])).toEqual([1, 2, 3, 4, 5, undefined].map((tier) => [last, tier, tier ? 0 : 10]));
    expect(save.tomes).toBe(defaultSave().tomes + 10);
    const kept = readSave(JSON.stringify({ game: 'opalescent', save }))!.summons;
    expect(kept).toHaveLength(6);
    expect(kept.every((r) => r.weapon === last)).toBe(true);
    // Summons made before weapons could come gave plain Materials, now Tomes.
    const old = { at: 1, banner: 'standard', materials: 3 };
    expect(readSave(JSON.stringify({ game: 'opalescent', save: { ownedHeroes: [], summons: [old] } }))!.summons[0]).toMatchObject({ at: 1, tomes: 3 });
    // Tomes used to be counted as XP, 20 to each. The last one is never lost.
    expect(readSave(JSON.stringify({ game: 'opalescent', save: { ownedHeroes: [], xp: 777 } }))!.tomes).toBe(39);
    // Materials used to buy weapons and Ranks alike, so an older save keeps all of them for each.
    expect(readSave(JSON.stringify({ game: 'opalescent', save: { ownedHeroes: [], tomes: 5, materials: 30 } }))).toMatchObject({ ingots: 30, tomes: 35 });
  });

  it('brings a hero or a weapon every time, each weapon about as often', () => {
    let seed = 11;
    const rng = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    const save = { ...defaultSave(), opals: PULL_COST * 8000 };
    const results = summon(save, 'limited', 8000, rng)!;
    expect(results.every((r) => !r.heroId !== !r.weapon)).toBe(true);
    const weapons = results.filter((r) => r.weapon);
    expect(weapons.length).toBeGreaterThan(results.length * 0.9);
    for (const id of SUMMONABLE) expect(weapons.filter((r) => r.weapon === id).length / weapons.length).toBeCloseTo(1 / SUMMONABLE.length, 1);
    // Morrow is nobody's summon, and neither is their sword.
    expect(results.some((r) => r.weapon === MAIN_HERO || r.heroId === MAIN_HERO)).toBe(false);
  });

  it('keeps a limited history', () => {
    const save = { ...defaultSave(), opals: PULL_COST * 300 };
    summon(save, 'limited', 300, () => 0.99);
    expect(save.summons).toHaveLength(SUMMON_HISTORY);
  });

  it('states an average rate the odds really produce', () => {
    let seed = 7;
    const rng = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    const n = 60_000;
    const save = { ...defaultSave(), opals: PULL_COST * n };
    const heroes = summon(save, 'standard', n, rng)!.filter((r) => r.heroId).length;
    expect(heroes / n).toBeCloseTo(averageHeroRate(), 2);
  });
});

describe('exported progress', () => {
  it('comes back as it was', () => {
    const save = { ...defaultSave(), tomes: 7, opals: PULL_COST * 3 };
    summon(save, 'limited', 2, () => 0.99, 9);
    expect(readSave(encodeSave(save))).toEqual(JSON.parse(JSON.stringify(save)));
  });

  it('brings Morrow to a save from before them, and keeps the look the player chose', () => {
    // Too few heroes falls back to the starting roster, and the title hero follows it.
    expect(readSave(JSON.stringify({ game: 'opalescent', save: { ownedHeroes: ['hero_ondine'], titleHero: 'hero_ondine' } }))!.titleHero).toBeNull();
    const old = readSave(JSON.stringify({ game: 'opalescent', save: { ownedHeroes: ['hero_flora', 'hero_duelist', 'hero_melanthe'], look: 'neither' } }))!;
    expect(old.ownedHeroes).toEqual([MAIN_HERO, 'hero_flora', 'hero_duelist', 'hero_melanthe']);
    expect(old.look).toBe('woman');
    expect(readSave(encodeSave({ ...defaultSave(), look: 'man' }))!.look).toBe('man');
  });

  it('refuses other files and repairs impossible values', () => {
    for (const text of ['', 'null', '[]', '{"xp":1}', '{"game":"other","save":{"ownedHeroes":[]}}', '{"game":"opalescent","save":{}}']) {
      expect(readSave(text), text).toBeNull();
    }
    const save = readSave(JSON.stringify({ game: 'opalescent', save: {
      ownedHeroes: [...ROSTER, 'hero_nobody'], tomes: -4, heroLevels: { hero_duelist: 99, hero_nobody: 2 }, summons: [{ at: 'x' }, null]
    } }))!;
    expect(save.ownedHeroes).toEqual([...ROSTER]);
    expect(save.tomes).toBeGreaterThanOrEqual(0);
    expect(save.heroLevels).toEqual({ hero_duelist: 12 });
    expect(save.summons).toEqual([]);
  });
});

describe('summon history', () => {
  const list = (kinds: string): SummonRecord[] => [...kinds].map((kind, at) => ({
    at, banner: kind.toLowerCase() === 's' ? 'standard' : 'limited', tomes: 0, ...(kind === kind.toUpperCase() ? { heroId: 'hero_flora' } : { weapon: 'hero_flora' })
  }) as SummonRecord).reverse();

  it('counts each hero on its own banner, from the oldest summon', () => {
    expect(heroWaits(list('ssSlsLS')).reverse()).toEqual([0, 0, 3, 0, 0, 2, 2]);
  });

  it('leaves out a count that began before a full list does', () => {
    const waits = heroWaits(list(`${'s'.repeat(SUMMON_HISTORY - 3)}SsS`)).reverse();
    expect(waits.slice(-3)).toEqual([0, 0, 2]);
  });
});
