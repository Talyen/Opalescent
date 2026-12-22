import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, earnAchievements, readAchievements } from './achievements';
import { CombatEngine } from './engine';
import { bankRunRewards, defaultSave, encodeSave, readSave } from './progression';

const finished = (screen: 'victory' | 'defeat', afflictions = 0) => {
  const engine = new CombatEngine();
  engine.startWithParty('battle');
  engine.stats.battlesWon = 9;
  engine.stats.afflictions = afflictions;
  engine.stats.playedMs = 20 * 60_000;
  engine.screen = screen;
  return engine;
};

describe('achievements', () => {
  it('are named once and painted', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(new Set(ACHIEVEMENTS.map((a) => a.art)).size).toBe(ACHIEVEMENTS.length);
    for (const { art } of ACHIEVEMENTS) expect(existsSync(`public/${art}`), art).toBe(true);
  });

  it('announce a winning run once', () => {
    const save = defaultSave();
    const engine = finished('victory');
    engine.stats.bossesDefeated = [1, 2, 3];
    expect(bankRunRewards(save, engine, () => 0).achievements).toEqual(['act_1', 'act_2', 'act_3', 'standing', 'calm', 'quick']);
    expect(bankRunRewards(save, engine, () => 0).achievements).toEqual([]);
  });

  it('ask for a win, everyone standing and nobody Afflicted', () => {
    expect(bankRunRewards(defaultSave(), finished('defeat'), () => 0).achievements).toEqual([]);
    const engine = finished('victory', 1);
    engine.heroes[0].currentHP = 0;
    engine.stats.playedMs = 31 * 60_000;
    expect(bankRunRewards(defaultSave(), engine, () => 0).achievements).toEqual([]);
  });

  it('count progress made in the menus without announcing it on the next result', () => {
    const save = defaultSave();
    save.heroLevels = { hero_duelist: 5 };
    expect(bankRunRewards(save, finished('defeat'), () => 0).achievements).toEqual([]);
    expect(save.achievements).toEqual(['level']);
    expect(earnAchievements(save)).toEqual([]);
  });

  it('survive an export and drop unknown entries', () => {
    const save = { ...defaultSave(), achievements: ['quick'] };
    expect(readSave(encodeSave(save))!.achievements).toEqual(['quick']);
    expect(readAchievements(['nothing', 'act_1'])).toEqual(['act_1']);
    expect(readAchievements(undefined)).toEqual([]);
  });
});
