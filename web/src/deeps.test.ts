import { describe, expect, it } from 'vitest';
import { closedOffers } from './achievements';
import { makeHero } from './content';
import { SWORD_TURNS } from './deeps';
import { CombatEngine, sanityAfterOffer, type TestSetup } from './engine';
import { bankRunRewards, defaultSave, openWays } from './progression';
import { REWARDS } from './rewards';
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
  it('waits until Act II has been cleared, before a first full win', () => {
    const save = defaultSave();
    expect(openWays(save)).toEqual({ burden: false, deeps: [] });
    save.clearedActs = [1];
    expect(openWays(save).burden).toBe(false);
    save.clearedActs = [1, 2];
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
    expect(ultimate(engine).cooldownTurns).toBe(before + SWORD_TURNS);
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

describe('the lantern', () => {
  const found = { burden: true, deeps: ['drowned_kings'] } as const;

  it('is left only to a party that came by the Drowned Kings, until its road is open', async () => {
    for (const [deep, ways, left] of [
      [undefined, found, null], ['drowned_kings', found, 'lantern'], ['drowned_kings', { burden: true, deeps: ['drowned_kings', 'hollow_choir'] }, null]
    ] as const) {
      const engine = at({ stop: 'boss', act: 2, deep }, ways, instant);
      expect(engine.burdenLeft).toBe(left);
    }
    const engine = at({ stop: 'burden', act: 2, deep: 'drowned_kings' }, found);
    engine.chooseBurden(`carry:${party[1]}`);
    expect(engine.bearer?.burden).toBe('lantern');
    expect(engine.screen).toBe('camp');
  });

  it('keeps its bearer from restoring Sanity at Camp and nowhere else, and is lost with them', async () => {
    const engine = at({ stop: 'burden', act: 2, deep: 'drowned_kings', sanity: 4, health: 50 }, found, instant);
    const cooldown = ultimate(engine).cooldownTurns;
    engine.chooseBurden(`carry:${engine.heroes[0].id as typeof party[number]}`);
    const later = new CombatEngine({ ...runRng(9), delay: instant });
    later.resumeRun(reload(engine));
    const [bearer, other] = later.heroes;
    expect(bearer.burden).toBe('lantern');
    expect(ultimate(later).cooldownTurns).toBe(cooldown);
    const health = bearer.currentHP;
    later.chooseCamp('brazier');
    expect([bearer.sanity, other.sanity]).toEqual([4, 7]);
    expect(bearer.currentHP).toBeGreaterThan(health);
    expect(sanityAfterOffer(bearer, 'salts')).toBe(8);

    later.jumpTo('battle');
    await settle();
    bearer.currentHP = 0;
    later.endBattle(true);
    await settle();
    expect(later.bearer).toBeUndefined();
  });

  it('opens the Hollow Choir when the run is won', async () => {
    const save = { ...defaultSave(), clearedActs: [1, 2, 3], deepsOpen: ['drowned_kings' as const] };
    const engine = at({ stop: 'burden', act: 2, deep: 'drowned_kings' }, openWays(save), instant);
    engine.chooseBurden(`carry:${engine.heroes[0].id as typeof party[number]}`);
    Object.assign(engine, { act: 3, deep: null });
    engine.jumpTo('boss');
    await settle();
    engine.endBattle(true);
    await settle();
    expect(engine.screen).toBe('victory');
    expect(bankRunRewards(save, engine, () => 0).opened).toContain('lantern');
    expect(save.deepsOpen).toEqual(['drowned_kings', 'hollow_choir']);
  });

  it('reads a run saved when only the sword existed', () => {
    const engine = at({ stop: 'burden' }, { burden: true, deeps: [] });
    engine.chooseBurden(`carry:${engine.heroes[0].id as typeof party[number]}`);
    const old = JSON.parse(JSON.stringify(engine.checkpoint));
    delete old.heroes[0].burden;
    old.heroes[0].burdened = true;
    expect(readRun(old)!.heroes[0].burden).toBe('sword');
    expect(readRun(old)!.heroes[1].burden).toBeUndefined();
  });
});

describe('the Hollow Choir', () => {
  it('stands beside the known road into Act III and strains the party two rounds sooner', () => {
    const engine = at({ stop: 'descent', act: 3 }, { burden: false, deeps: ['drowned_kings', 'hollow_choir'] });
    expect([engine.screen, engine.act, engine.deepRoads]).toEqual(['descent', 3, ['hollow_choir']]);
    expect(engine.fatigueRound).toBe(5);
    engine.chooseDescent('hollow_choir');
    expect([engine.screen, engine.deep, engine.fatigueRound]).toEqual(['route', 'hollow_choir', 3]);
    const { curio } = REWARDS.find((r) => r.id === 'hourglass')!;
    engine.curios = [curio!];
    expect(engine.fatigueRound).toBe(5);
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

  it('guards a chest of its own once a week, and pays its first clear once', () => {
    const save = { ...defaultSave(), clearedActs: [1, 2, 3] };
    const engine = new CombatEngine({ ...runRng(3), delay: never });
    engine.heroes = [makeHero('hero_duelist', 1)];
    engine.leaderId = 'hero_duelist';
    Object.assign(engine.stats, { battlesWon: 10, bossesDefeated: [1, 2], deepsCleared: ['drowned_kings'] });
    engine.screen = 'retreat';
    const bank = (day: number) => bankRunRewards(save, engine, () => 0, new Date(2026, 11, day)).claims;
    const chest = { id: 'deep:drowned_kings', pay: { tomes: 20, ingots: 20, crests: 20 } };
    const first = bank(22);
    expect(first).toContainEqual({ id: 'feat:drowned_kings', pay: { opals: 40 } });
    expect(first).toContainEqual(expect.objectContaining(chest));
    // The next day has only its own daily goals to add.
    expect(bank(23).filter((c) => !c.id.startsWith('goal:'))).toEqual([]);
    const later = bank(29);
    expect(later).toContainEqual(expect.objectContaining(chest));
    expect(later.map((c) => c.id)).not.toContain('feat:drowned_kings');
  });
});

describe('burdens from the gate', () => {
  const open: Ways = { burden: true, deeps: ['drowned_kings', 'hollow_choir'] };
  const setOut = (ways: Ways) => {
    const engine = new CombatEngine({ ...runRng(3), delay: never });
    engine.openWays = () => ways;
    engine.startNewRun();
    engine.chooseHero('hero_duelist');
    engine.continueFromHero();
    return engine;
  };

  it('are offered only once both deeper roads are open', () => {
    expect(setOut({ burden: true, deeps: ['drowned_kings'] }).screen).toBe('battle');
    const engine = setOut(open);
    expect(engine.atGate).toBe(true);
    engine.chooseBurden('refuse');
    expect(engine.screen).toBe('battle');
    expect(engine.weights).toEqual([]);
  });

  it('weigh on the whole party, survive a reload and end with the run', () => {
    const plain = ultimate(setOut({ burden: true, deeps: [] })).cooldownTurns!;
    const engine = setOut(open);
    engine.chooseBurden('both');
    expect(engine.weights).toEqual(['sword', 'lantern']);
    expect(ultimate(engine).cooldownTurns).toBe(plain + SWORD_TURNS);
    expect(sanityAfterOffer({ ...engine.heroes[0], sanity: 2 }, 'brazier')).toBe(2);
    const later = new CombatEngine({ ...runRng(9), delay: never });
    later.resumeRun(reload(engine));
    expect(later.weights).toEqual(['sword', 'lantern']);
    expect(ultimate(later).cooldownTurns).toBe(plain + SWORD_TURNS);
    engine.startNewRun();
    expect(engine.weights).toEqual([]);
  });

  it('keeps each leader’s hardest win', () => {
    const save = defaultSave();
    const win = (weights: CombatEngine['weights']) => {
      const engine = at({ stop: 'victory', act: 3 }, open);
      engine.weights = weights;
      bankRunRewards(save, engine, () => 0);
    };
    win(['sword']);
    expect(save.best.hero_duelist?.weights).toEqual(['sword']);
    win([]);
    expect(save.best.hero_duelist?.weights).toEqual(['sword']);
    win(['sword', 'lantern']);
    expect(save.best.hero_duelist?.weights).toEqual(['sword', 'lantern']);
  });
});
