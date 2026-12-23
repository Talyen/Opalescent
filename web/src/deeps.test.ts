import { describe, expect, it } from 'vitest';
import { closedOffers } from './achievements';
import { makeHero } from './content';
import { BURDEN, DEEPS } from './deeps';
import { CombatEngine, type TestSetup } from './engine';
import { bankRunRewards, defaultSave, openWays } from './progression';
import { runRng } from './rng';
import { readRun } from './runSave';
import type { Ways } from './types';

const party: TestSetup['party'] = ['hero_duelist', 'hero_crimson', 'hero_bodyguard'];
const instant = () => Promise.resolve();
const never = () => new Promise<void>(() => {});
const settle = () => new Promise((r) => setTimeout(r, 0));
const reload = (engine: CombatEngine) => readRun(JSON.parse(JSON.stringify(engine.checkpoint)))!;

function at(setup: Partial<TestSetup>, ways: Ways, delay = never) {
  const engine = new CombatEngine({ ...runRng(3), delay });
  engine.startTest({ stop: 'battle', act: 1, party, ...setup });
  engine.ways = ways;
  return engine;
}
const ultimate = (engine: CombatEngine, i = 0) => engine.heroes[i].abilities.find((a) => a.kind === 'ultimate')!;

describe('the burden', () => {
  it('waits for a first full win, and stops once its road is open', () => {
    const save = defaultSave();
    expect(openWays(save)).toEqual({ burden: false, deeps: [] });
    save.clearedActs = [1, 2, 3];
    expect(openWays(save).burden).toBe(true);
  });

  it('follows the first act boss only when it can be offered', async () => {
    for (const [ways, screen] of [
      [{ burden: false, deeps: [] }, 'camp'], [{ burden: true, deeps: [] }, 'burden'], [{ burden: true, deeps: ['drowned_kings'] }, 'camp']
    ] as const) {
      const engine = at({ stop: 'boss' }, ways, instant);
      engine.endBattle(true);
      await settle();
      expect(engine.screen).toBe(screen);
    }
  });

  it('slows its bearer’s Ultimate until it is lost, and survives a reload', async () => {
    const engine = at({ stop: 'burden' }, { burden: true, deeps: [] }, instant);
    const before = ultimate(engine).cooldownTurns!;
    engine.chooseBurden(`carry:${engine.heroes[0].id as typeof party[number]}`);
    expect(engine.screen).toBe('camp');
    expect(ultimate(engine).cooldownTurns).toBe(before + BURDEN.turns);
    const later = new CombatEngine({ ...runRng(9), delay: instant });
    later.resumeRun(reload(engine));
    expect(later.bearer?.id).toBe(engine.heroes[0].id);

    engine.jumpTo('battle');
    await settle();
    engine.heroes[0].currentHP = 0;
    engine.endBattle(true);
    await settle();
    expect(engine.bearer).toBeUndefined();
    expect(ultimate(engine).cooldownTurns).toBe(before);
  });

  it('can be refused, and cannot be given to a fallen hero', () => {
    const engine = at({ stop: 'burden' }, { burden: true, deeps: [] });
    engine.heroes[0].currentHP = 0;
    engine.chooseBurden(`carry:${engine.heroes[0].id as typeof party[number]}`);
    expect(engine.screen).toBe('burden');
    engine.chooseBurden('refuse');
    expect(engine.screen).toBe('camp');
    expect(engine.bearer).toBeUndefined();
  });

  it('opens its road when the next act boss falls, even if the run ends there', async () => {
    const save = { ...defaultSave(), clearedActs: [1, 2, 3] };
    const engine = at({ stop: 'burden' }, openWays(save), instant);
    engine.chooseBurden(`carry:${engine.heroes[0].id as typeof party[number]}`);
    engine.act = 2;
    engine.jumpTo('boss');
    await settle();
    engine.endBattle(true);
    await settle();
    expect(engine.screen).toBe('curio');
    engine.abandonRun();
    const spoils = bankRunRewards(save, engine, () => 0);
    expect(save.deepsOpen).toEqual(['drowned_kings']);
    expect(spoils.opened).toContain('sword');
    expect(closedOffers(save)).not.toContain('drowned_kings');
  });
});

describe('the Drowned Kings', () => {
  it('stands beside the known road into its act, and a reload returns to the choice', () => {
    const engine = at({ stop: 'camp', act: 1 }, { burden: true, deeps: ['drowned_kings'] });
    engine.path = [{ kind: 'boss', act: 1 }, { kind: 'camp', act: 1 }];
    engine.heroes[0].currentHP = 5;
    engine.chooseCamp('brazier');
    engine.continueFromCamp();
    expect([engine.screen, engine.act]).toEqual(['descent', 2]);
    const later = new CombatEngine({ ...runRng(9), delay: never });
    later.resumeRun(reload(engine));
    expect([later.screen, later.act]).toEqual(['descent', 2]);
    later.chooseDescent('known');
    expect([later.screen, later.deep]).toEqual(['route', null]);
    engine.chooseDescent('drowned_kings');
    expect([engine.screen, engine.deep]).toEqual(['route', 'drowned_kings']);
  });

  it('raises only the first enemy to fall, once a battle', async () => {
    const engine = at({ act: 2, deep: 'drowned_kings' }, { burden: false, deeps: [] }, instant);
    await settle();
    const health = engine.enemies[0].maxHP;
    engine.endBattle(true);
    await settle();
    expect(engine.screen).toBe('battle');
    expect(engine.enemies.map((e) => e.currentHP > 0).filter(Boolean)).toHaveLength(1);
    expect(engine.enemies.find((e) => e.currentHP > 0)!.currentHP).toBeLessThanOrEqual(Math.ceil(health / 2) + 5);
    engine.endBattle(true);
    await settle();
    expect(engine.screen).toBe('reward');
  });

  it('pays twice for its battles and boss, and its first clear once', () => {
    const run = (deep: boolean) => {
      const save = { ...defaultSave(), clearedActs: [1, 2, 3] };
      const engine = new CombatEngine({ ...runRng(3), delay: never });
      engine.heroes = [makeHero('hero_duelist', 1)];
      engine.leaderId = 'hero_duelist';
      engine.stats.battlesWon = 10;
      engine.stats.bossesDefeated = [1, 2];
      if (deep) Object.assign(engine.stats, { deepWins: 5, deepsCleared: ['drowned_kings'] });
      engine.screen = 'defeat';
      const first = bankRunRewards(save, engine, () => 0);
      const second = bankRunRewards(save, engine, () => 0);
      return { first, second };
    };
    const known = run(false);
    const deep = run(true);
    expect(deep.first.xp - known.first.xp).toBe(5 * 15 + DEEPS.drowned_kings.act * 20);
    expect(deep.first.materials).toBeGreaterThan(known.first.materials);
    expect(deep.first.opals).toBeGreaterThan(known.first.opals);
    expect(deep.second.opals).toBe(known.second.opals);
  });
});
