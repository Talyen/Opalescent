import { describe, expect, it } from 'vitest';
import { CombatEngine } from './engine';
import { runRng } from './rng';
import { addPlayTime, dailyResult, runReport } from './runReport';
import { readRun } from './runSave';

const start = () => {
  const engine = new CombatEngine({ ...runRng(5), delay: () => new Promise(() => {}) });
  engine.startNewRun();
  engine.chooseHero('hero_duelist');
  engine.continueFromHero();
  return engine;
};

describe('run report', () => {
  it('tells the run stop by stop and survives a reload', () => {
    const engine = start();
    engine.jumpTo('event');
    engine.chooseEvent('leave');
    addPlayTime(engine, 45_000);
    addPlayTime(engine, 45_000);
    engine.jumpTo('camp');
    const later = new CombatEngine();
    later.abandonRun(readRun(JSON.parse(JSON.stringify(engine.checkpoint)))!);
    const report = runReport(later, 'abc1234');
    expect(report).toContain('Retreat in Act I');
    expect(report).toContain('Build: abc1234');
    expect(report).toContain('Time: 2 minutes');
    expect(report).toContain('Leader: Oriel');
    expect(report).toMatch(/- Skirmish: \w+/);
    expect(report).toContain('- Event. Passed By');
  });

  it('shares a daily result without telling what the day holds', () => {
    const engine = start();
    engine.daily = '2026-01-02';
    engine.screen = 'victory';
    const text = dailyResult(engine);
    expect(text).toContain('Daily Challenge, 2026-01-02\nWon in');
    for (const u of [...engine.heroes, ...engine.enemies, ...engine.curios]) expect(text).not.toContain(u.name);
  });

  it('names a Virtue as the game does', () => {
    const engine = start();
    Object.assign(engine.heroes[0], { resolveState: 'virtuous', virtue: 'stalwart' });
    expect(runReport(engine, 'x')).toContain('Sanity, Valiant');
  });

  it('counts a long pause as a minute at most', () => {
    const engine = start();
    addPlayTime(engine, 3_600_000);
    expect(engine.stats.playedMs).toBe(60_000);
  });
});
