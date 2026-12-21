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
  it('plays out identically when reloaded at every checkpoint', async () => {
    for (let seed = 1; seed <= 12; seed++) {
      const options = { campChoice: 'brazier', leader: ROSTER[seed % ROSTER.length] } as const;
      const straight = await simulateRun(seed, options);
      const reloaded = await simulateRun(seed, { ...options, reload: true });
      // Reloading skips outcome screens and replays battle openings, so only the clock differs.
      const run = ({ minutes: _, firstBattleRounds: __, bossRounds: ___, ...rest }: typeof straight) => rest;
      expect(run(reloaded), `seed ${seed}`).toEqual(run(straight));
    }
  });

  it('restarts a battle as it began', () => {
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
    expect(bankRunRewards(save, later).xp).toBe(30);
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
