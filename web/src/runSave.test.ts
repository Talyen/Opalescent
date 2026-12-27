import { describe, expect, it } from 'vitest';
import { ROSTER } from './content';
import { CombatEngine } from './engine';
import { bankRunRewards, defaultSave, loadSave, persistSave } from './progression';
import { runRng } from './rng';
import { readRun, RUN_VERSION } from './runSave';
import { simulateRun } from './sim';

const start = (seed = 5) => {
  const engine = new CombatEngine({ ...runRng(seed), delay: () => new Promise(() => {}) });
  engine.startNewRun();
  engine.chooseHero('hero_duelist');
  engine.continueFromHero();
  return engine;
};

describe('saved runs', () => {
  it.each(Array.from({ length: 12 }, (_, i) => i + 1))('plays out identically when reloaded at every checkpoint for seed %i', async (seed) => {
    const options = { campChoice: 'brazier', leader: ROSTER[seed % ROSTER.length] } as const;
    const straight = await simulateRun(seed, options);
    const reloaded = await simulateRun(seed, { ...options, reload: true });
    // Reloading skips outcome screens and replays battle openings, so only the clock differs.
    const run = ({ minutes: _, firstBattleRounds: __, bossRounds: ___, ...rest }: typeof straight) => rest;
    expect(run(reloaded), `seed ${seed}`).toEqual(run(straight));
  });

  it('resumes a battle at the turn it was left, with nothing about what an enemy will do', async () => {
    const engine = new CombatEngine({ ...runRng(8), delay: () => Promise.resolve() });
    engine.startWithParty('battle', 1);
    while (engine.roundNumber < 2 && engine.screen === 'battle') await engine.confirmSelectedAbility();
    const saved = structuredClone(engine.checkpoint!);
    expect(saved.resume).toBe('battle');
    expect(saved.battle!.pastMoves.length).toBeGreaterThan(0);
    expect(JSON.stringify(saved)).not.toMatch(/intent|nextAbility|chosenAbility|plannedAction|nextTarget/i);
    const later = new CombatEngine({ ...runRng(99), delay: () => Promise.resolve() });
    later.resumeRun(readRun(JSON.parse(JSON.stringify(saved)))!);
    const state = (e: CombatEngine) => [e.roundNumber, e.activeHero?.id, e.turnQueue, e.enemies.map((x) => x.currentHP), e.heroes.map((x) => x.currentHP), e.pastMoves];
    expect(state(later)).toEqual(state(engine));
    // Both go on alike, so leaving and returning never buys another roll.
    await Promise.all([engine.confirmSelectedAbility(), later.confirmSelectedAbility()]);
    expect(state(later)).toEqual(state(engine));
  });

  it('restarts an opening battle as it began', () => {
    const engine = start();
    const saved = structuredClone(engine.checkpoint!);
    const opening = structuredClone(engine.enemies);
    engine.heroes[0].currentHP = 1;
    engine.enemies[0].currentHP = 1;
    const later = new CombatEngine({ ...runRng(99), delay: () => new Promise(() => {}) });
    later.resumeRun(saved);
    expect(later.screen).toBe('battle');
    expect(later.enemies).toEqual(opening);
    expect(later.heroes[0].currentHP).toBe(later.heroes[0].maxHP);
    expect(later.path).toMatchObject([{ kind: 'skirmish', act: 1 }]);
  });

  it('keeps a choice once it is made', () => {
    const engine = start();
    engine.jumpTo('event');
    engine.chooseEvent('leave');
    expect(engine.checkpoint?.resume).toBe('proceed');
    const sanity = engine.heroes[0].sanity;
    engine.resumeRun(engine.checkpoint!);
    expect(engine.screen).not.toBe('event');
    expect(engine.heroes[0].sanity).toBe(sanity);
  });

  it('describes a saved curio by its present rule', () => {
    const engine = start();
    const run = structuredClone(engine.checkpoint!);
    run.curios = [{ id: 'still_hourglass', name: 'Still Hourglass', description: 'Old wording' }, { id: 'lost', name: 'Lost', description: '' }];
    engine.resumeRun(run);
    expect(engine.curios.map((c) => c.name)).toEqual(['Slow Hourglass', 'Lost']);
    expect(engine.curios[0].description).not.toBe('Old wording');
  });

  it('banks an abandoned run and forgets it', () => {
    const engine = start();
    engine.stats.battlesWon = 2;
    engine.jumpTo('camp');
    const save = defaultSave();
    save.run = engine.checkpoint;
    const later = new CombatEngine();
    later.abandonRun(save.run!);
    expect(later.screen).toBe('retreat');
    expect(later.checkpoint).toBeNull();
    expect(bankRunRewards(save, later).outcome).toBe('retreat');
  });

  it('preserves boss defeat in the post-boss checkpoint and saves descent choices', async () => {
    const engine = new CombatEngine({ ...runRng(5), delay: () => Promise.resolve() });
    engine.openWays = () => ({ burden: true, deeps: ['drowned_kings'] });
    engine.startTest({ stop: 'boss', act: 1, party: ['hero_duelist', 'hero_crimson'] });
    engine.endBattle(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(engine.checkpoint?.stats.bossesDefeated).toContain(1);

    const abandoned = new CombatEngine();
    abandoned.abandonRun(structuredClone(engine.checkpoint!));
    expect(abandoned.stats.bossesDefeated).toContain(1);

    engine.startTest({ stop: 'descent', act: 2, party: ['hero_duelist', 'hero_crimson', 'hero_bodyguard'] });
    engine.chooseDescent('drowned_kings');
    expect(engine.screen).toBe('route');
    expect(engine.checkpoint?.resume).toBe('route');
    expect(engine.checkpoint?.deep).toBe('drowned_kings');

    const resumed = new CombatEngine();
    resumed.resumeRun(structuredClone(engine.checkpoint!));
    expect(resumed.screen).toBe('route');
    expect(resumed.act).toBe(2);
    expect(resumed.deep).toBe('drowned_kings');
  });

  it('survives storage and discards damaged or outdated runs', () => {
    let stored = '';
    const save = defaultSave();
    save.run = structuredClone(start().checkpoint);
    persistSave(save, { setItem: (_, value) => { stored = value; } });
    expect(loadSave({ getItem: () => stored }).run).toEqual(save.run);
    expect(readRun({ ...save.run, version: RUN_VERSION + 1 })).toBeNull();
    expect(readRun({ ...save.run, heroes: [] })).toBeNull();
    expect(readRun({ ...save.run, heroes: [{ id: 'hero_nobody' }] })).toBeNull();
    expect(readRun('nonsense')).toBeNull();
    expect(readRun(undefined)).toBeNull();
  });
});
