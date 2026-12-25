import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, closedOffers, earnAchievements, nextOpening, OPENINGS, readAchievements } from './achievements';
import type { HeroId } from './content';
import { CombatEngine } from './engine';
import { REWARDS } from './rewards';
import { runRng } from './rng';
import { readRun } from './runSave';
import { bankRunRewards, defaultSave, encodeSave, readSave, RUN_HISTORY } from './progression';

const finished = (screen: 'victory' | 'defeat' | 'retreat', afflictions = 0) => {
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
    expect(bankRunRewards(save, engine, () => 0).achievements).toEqual(['first_run', 'act_1', 'act_2', 'act_3', 'standing', 'calm', 'quick']);
    expect(bankRunRewards(save, engine, () => 0).achievements).toEqual([]);
  });

  it('ask for a win, everyone standing and nobody Afflicted', () => {
    expect(bankRunRewards(defaultSave(), finished('defeat'), () => 0).achievements).toEqual(['first_run']);
    const engine = finished('victory', 1);
    engine.heroes[0].currentHP = 0;
    engine.stats.playedMs = 31 * 60_000;
    expect(bankRunRewards(defaultSave(), engine, () => 0).achievements).toEqual(['first_run']);
  });

  it('count progress made in the menus without announcing it on the next result', () => {
    const save = defaultSave();
    save.heroLevels = { hero_duelist: 5 };
    expect(bankRunRewards(save, finished('defeat'), () => 0).achievements).toEqual(['first_run']);
    expect(save.achievements).toEqual(['first_run', 'level']);
    expect(earnAchievements(save)).toEqual([]);
  });

  it('open curios and events for later runs, and never close what an older save has met', async () => {
    const save = defaultSave();
    const closed = closedOffers(save);
    expect(closed).toHaveLength(OPENINGS.length);
    // Enough stays open for a full run: 3 curios offered to a party that already holds 5.
    expect(REWARDS.filter((r) => r.curio && !closed.includes(r.id)).length).toBeGreaterThanOrEqual(8);
    expect(nextOpening(save)!.id).toBe('first_run');

    const offered = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const engine = new CombatEngine(runRng(i));
      engine.closedOffers = () => closedOffers(save);
      engine.startNewRun();
      engine.chooseHero('hero_duelist');
      expect(readRun(JSON.parse(JSON.stringify(engine.checkpoint)))!.closed).toEqual(closed);
      engine.jumpTo('curio');
      for (const id of engine.rewardOffers) offered.add(id);
      engine.jumpTo('event');
      offered.add(engine.eventId);
    }
    for (const id of closed) expect([...offered]).not.toContain(id);
    expect(offered.size).toBeGreaterThanOrEqual(10);

    // Even a lost first run opens something.
    expect(bankRunRewards(save, finished('defeat'), () => 0).opened).toEqual(['first_run']);
    expect(closedOffers(save)).not.toContain('iron_rose');
    const older = defaultSave();
    older.journal.found = ['mirror_shard', 'reliquary'];
    expect(closedOffers(older)).toHaveLength(OPENINGS.length - 2);
  });

  it('counts an Act I boss kill toward proven leaders even when retreating at the Act I Camp', () => {
    const save = defaultSave();
    const first = finished('retreat', 1);
    first.leaderId = 'hero_duelist';
    first.stats.bossesDefeated = [1];
    bankRunRewards(save, first, () => 0);

    const second = finished('retreat', 1);
    second.leaderId = 'hero_crimson';
    second.stats.bossesDefeated = [1];
    const earned = bankRunRewards(save, second, () => 0).achievements;
    expect(earned).toContain('leaders_2');
  });

  it('remember every leader after their runs leave the history', () => {
    const save = defaultSave();
    const lead = (leader: HeroId, screen: 'victory' | 'defeat', daily: string | null = null) => {
      const engine = finished(screen, 1);
      Object.assign(engine, { leaderId: leader, daily });
      return bankRunRewards(save, engine, () => 0).achievements;
    };
    const bury = () => { for (let i = 0; i < RUN_HISTORY; i++) lead('hero_morrow', 'defeat'); };
    lead('hero_duelist', 'victory');
    // Today's Road proves nobody.
    lead('hero_flora', 'victory', '2026-12-25');
    bury();
    expect(save.runs.some((r) => r.outcome === 'victory')).toBe(false);
    expect(lead('hero_crimson', 'victory')).toContain('leaders_2');
    bury();
    expect(readSave(encodeSave(save))!.leaders).toEqual(save.leaders);
    expect(lead('hero_bodyguard', 'victory')).toContain('leaders');
    expect(save.achievements).not.toContain('leaders_4');
  });

  it('credit the leaders an older save still has in its history', () => {
    const save = defaultSave();
    const engine = finished('victory');
    engine.leaderId = 'hero_crimson';
    bankRunRewards(save, engine, () => 0);
    const { leaders: _, ...older } = save;
    expect(readSave(JSON.stringify({ game: 'opalescent', save: older }))!.leaders).toEqual({ proven: ['hero_crimson'], won: ['hero_crimson'] });
    const damaged = { ...defaultSave(), leaders: { proven: ['hero_nobody', 'hero_flora', 'hero_flora'], won: 4 } };
    expect(readSave(JSON.stringify({ game: 'opalescent', save: damaged }))!.leaders).toEqual({ proven: ['hero_flora'], won: [] });
  });

  it('survive an export and drop unknown entries', () => {
    const save = { ...defaultSave(), achievements: ['quick'] };
    expect(readSave(encodeSave(save))!.achievements).toEqual(['quick']);
    expect(readAchievements(['nothing', 'act_1'])).toEqual(['act_1']);
    expect(readAchievements(undefined)).toEqual([]);
  });
});
