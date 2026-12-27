import { describe, expect, it } from 'vitest';
import { closedOffers } from './achievements';
import { dailyPlan, today } from './daily';
import { waitingRun } from './ui/modes';
import { CombatEngine } from './engine';
import { bankRunRewards, DAILY_PRIZE, dailyOpen, defaultSave, loadSave } from './progression';
import { runRng } from './rng';
import { readRun } from './runSave';

const never = () => new Promise<void>(() => {});
const day = '2026-12-22';
const begin = (seed: number, on = day) => {
  const engine = new CombatEngine({ ...runRng(seed), delay: never });
  engine.startDaily(dailyPlan(on));
  return engine;
};
const DAYS = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10));

describe('Today’s Road', () => {
  it('is the same for everyone on a day, and changes with it', () => {
    const [a, b] = [begin(1), begin(2)];
    expect(a.screen).toBe('route');
    for (const engine of [a, b]) engine.chooseRoute('battle');
    a.jumpTo('battle');
    b.jumpTo('battle');
    expect([a.heroes, a.curios, a.enemies, a.routeOffers]).toEqual([b.heroes, b.curios, b.enemies, b.routeOffers]);
    expect(new Set(DAYS.map((d) => dailyPlan(d).party.join())).size).toBeGreaterThan(50);
    for (const d of DAYS) {
      const { party, curios, act } = dailyPlan(d);
      expect([new Set(party).size, new Set(curios.map((c) => c.id)).size]).toEqual([3, 2]);
      expect([2, 3]).toContain(act);
    }
  });

  it('never offers what a new player has yet to open', () => {
    const closed = closedOffers(defaultSave());
    expect(begin(1).closed).toEqual(closed);
  });

  it('gives a full run its own dice back', () => {
    const engine = new CombatEngine({ ...runRng(77), delay: never });
    const fresh = new CombatEngine({ ...runRng(77), delay: never });
    engine.startDaily(dailyPlan(day));
    engine.jumpTo('battle');
    for (const e of [engine, fresh]) {
      e.startNewRun();
      e.chooseHero('hero_duelist');
      e.continueFromHero();
    }
    expect(engine.enemies).toEqual(fresh.enemies);
    expect(engine.checkpoint?.rng).toBe(fresh.checkpoint?.rng);
  });

  it('gives the dice back after a reload, and never rewinds a run of the player’s own', () => {
    const daily = begin(1);
    const resumed = new CombatEngine({ ...runRng(77), delay: never });
    resumed.resumeRun(readRun(JSON.parse(JSON.stringify(daily.checkpoint)))!);
    resumed.startNewRun();
    const dice = runRng(77);
    const fresh = new CombatEngine({ ...dice, delay: never });
    fresh.startNewRun();
    for (const e of [resumed, fresh]) { e.chooseHero('hero_duelist'); e.continueFromHero(); }
    expect(resumed.checkpoint?.rng).toBe(fresh.checkpoint?.rng);

    const own = readRun(JSON.parse(JSON.stringify(fresh.checkpoint)))!;
    fresh.startDaily(dailyPlan(day));
    fresh.resumeRun(own);
    dice.rng();
    const { position } = dice.rng;
    fresh.startNewRun();
    expect(dice.rng.position).toBe(position);
  });

  it('is a single act that ends with its boss, and resumes as a daily run', () => {
    const engine = begin(1);
    expect(engine.actStops).toBe(5);
    engine.jumpTo('camp');
    const run = readRun(JSON.parse(JSON.stringify(engine.checkpoint)))!;
    const later = new CombatEngine({ ...runRng(9), delay: never });
    later.resumeRun(run);
    expect([later.daily, later.screen]).toEqual([day, 'camp']);
  });

  it('ends in Victory at its boss, and pays its prize once a day without opening chests or acts', async () => {
    const save = defaultSave();
    const win = async (rounds: number, on = day) => {
      const engine = new CombatEngine({ ...runRng(1), delay: () => Promise.resolve() });
      engine.startDaily(dailyPlan(on));
      engine.jumpTo('boss');
      await new Promise((r) => setTimeout(r, 0));
      engine.endBattle(true);
      await new Promise((r) => setTimeout(r, 0));
      expect(engine.screen).toBe('victory');
      engine.stats.totalRounds = rounds;
      return bankRunRewards(save, engine, () => 0, new Date(2026, 11, 22));
    };
    const first = await win(30);
    expect(first.daily).toEqual({ rounds: 30, best: 30, first: true });
    expect(first).toMatchObject({ chests: [], dailyOpened: false });
    const second = await win(24);
    expect(second.daily).toEqual({ rounds: 24, best: 24, first: false });
    // The prize waits on Goals, so only the first win leaves one and neither banks it.
    const prizes = [first, second].map((r) => r.claims.filter((c) => c.id === 'road').map((c) => c.pay));
    expect(prizes).toEqual([[DAILY_PRIZE], []]);
    expect((await win(40)).daily).toMatchObject({ rounds: 40, best: 24 });
    expect((await win(40, '2026-12-23')).daily).toMatchObject({ best: 40, first: true });
    expect([save.clearedActs, save.goals.chests, save.goals.leaders]).toEqual([[], [], []]);
    expect(save.goals.bosses).toBe(4);
    expect(dailyOpen(save)).toBe(false);
    // Winning one says nothing about a full run.
    expect(save.achievements).toEqual(['first_run']);
    expect(loadSave({ getItem: () => JSON.stringify(save) })).toMatchObject({ daily: { day: '2026-12-23', rounds: 40 }, runs: [{ daily: true }, {}, {}, {}] });
  });
});

it('continues the last saved mode, falling back when the daily expires', () => {
  const save = defaultSave();
  const descent = new CombatEngine({ ...runRng(1), delay: never });
  descent.startWithParty('event');
  save.run = descent.checkpoint;
  save.dailyRun = begin(2, today()).checkpoint;
  expect(save.run).toBeTruthy();
  expect(save.dailyRun).toBeTruthy();
  save.lastMode = 'descent';
  expect(waitingRun(save)).toBe(save.run);
  save.lastMode = 'daily';
  expect(waitingRun(save)).toBe(save.dailyRun);
  save.dailyRun = begin(3, '2000-01-01').checkpoint;
  expect(waitingRun(save)).toBe(save.run);
  save.run = null;
  expect(waitingRun(save)).toBeNull();
});
