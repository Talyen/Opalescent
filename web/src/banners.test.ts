import { describe, expect, it } from 'vitest';
import { FEATURABLE, featuredHero } from './banners';
import { STARTER_ROSTER } from './content';
import { CombatEngine, FIRST_GROUND, FIRST_PARTNER } from './engine';
import { bankRunRewards, defaultSave, loadSave } from './progression';
import { runRng } from './rng';
import { bankTrial, TRIAL_OPALS, trialPlan, trialWon } from './trial';

const monday = (week: number) => new Date(2026, 0, 5 + week * 7);
const weeks = (from: number, count: number) => Array.from({ length: count }, (_, i) => featuredHero(monday(from + i)));

describe('Featured banner', () => {
  it('holds one hero from Monday to Sunday night', () => {
    const hero = featuredHero(new Date(2026, 11, 21));
    expect(featuredHero(new Date(2026, 11, 27, 23, 59))).toBe(hero);
    expect(featuredHero(new Date(2026, 11, 28))).not.toBe(hero);
  });

  it('features every hero to be won once a round, in changing orders, and nobody twice running', () => {
    const n = FEATURABLE.length;
    const all = weeks(-n * 5, n * 40);
    const rounds = Array.from({ length: 40 }, (_, i) => all.slice(i * n, (i + 1) * n));
    for (const round of rounds) expect(new Set(round).size).toBe(n);
    expect(new Set(rounds.map(String)).size).toBeGreaterThan(10);
    // A banner led by someone every player has would be no banner at all.
    expect(all.some((hero) => STARTER_ROSTER.includes(hero))).toBe(false);
    expect(all.some((hero, i) => hero === all[i + 1])).toBe(false);
  });
});

describe('Trial', () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const fight = async (won: boolean, now: Date) => {
    const engine = new CombatEngine({ ...runRng(1), delay: () => Promise.resolve() });
    engine.startTrial(trialPlan(now));
    expect(engine.heroes).toHaveLength(3);
    expect(engine.enemies).toHaveLength(3);
    await tick();
    engine.endBattle(won);
    await tick();
    return engine;
  };

  it('is led by the featured hero, with three different heroes every week', () => {
    for (let i = 0; i < FEATURABLE.length; i++) {
      const { hero, party } = trialPlan(monday(i));
      expect(party[0]).toBe(hero);
      expect(hero).toBe(featuredHero(monday(i)));
      expect(new Set(party).size).toBe(3);
    }
  });

  it('pays for the first win on each banner, to be claimed, and ends after one battle', async () => {
    const save = defaultSave();
    const now = monday(3);
    const lost = await fight(false, now);
    expect([lost.screen, bankTrial(save, lost)]).toEqual(['defeat', false]);
    const won = await fight(true, now);
    expect([won.screen, won.checkpoint, bankTrial(save, won)]).toEqual(['victory', null, true]);
    expect(trialWon(save, now)).toBe(true);
    expect(bankTrial(save, await fight(true, now))).toBe(false);
    expect(trialWon(save, monday(4))).toBe(false);
    expect(bankTrial(save, await fight(true, monday(4)))).toBe(true);
    expect(save.claims.ready.map((c) => [c.id, c.pay.opals])).toEqual([['trial', TRIAL_OPALS], ['trial', TRIAL_OPALS]]);
    expect(loadSave({ getItem: () => JSON.stringify(save) }).claims.ready).toHaveLength(2);
    expect([save.runs, save.goals.battles, save.opals]).toEqual([[], 0, defaultSave().opals]);
  });

  it('is forgotten once a run begins', async () => {
    const engine = await fight(true, monday(0));
    engine.startNewRun();
    expect(engine.trial).toBeNull();
    expect(bankRunRewards(defaultSave(), engine).claims).toEqual([]);
  });
});

it('opens a new player directly with Morrow on the road and offers the curated partner after the first skirmish', async () => {
  expect(defaultSave().opening).toBe(false);
  expect(loadSave({ getItem: () => '{}' }).opening).toBe(true);
  expect(loadSave({ getItem: () => JSON.stringify(defaultSave()) }).opening).toBe(false);

  const engine = new CombatEngine({ delay: () => Promise.resolve() });
  engine.startFirstRun();
  expect(engine.firstRun).toBe(true);
  expect(engine.screen).toBe('battle');
  expect(engine.heroes.map((h) => h.id)).toEqual(['hero_morrow']);
  expect(engine.enemies.map((e) => e.name)).toEqual(['Coalhorn']);
  expect(engine.ground).toBe(FIRST_GROUND);

  for (let i = 0; i < 8 && !engine.isPlayerTurn; i++) await Promise.resolve();
  engine.tinker((e) => { for (const foe of e.enemies) foe.currentHP = 0; });
  for (let i = 0; i < 8 && engine.screen === 'battle'; i++) await Promise.resolve();
  expect(engine.screen).toBe('recruit');
  expect(engine.heroOffers).toEqual([FIRST_PARTNER]);
  engine.chooseHero(FIRST_PARTNER);
  engine.continueFromHero();
  expect(engine.firstRun).toBe(false);
  expect(engine.heroes.map((h) => h.id)).toContain(FIRST_PARTNER);
});
