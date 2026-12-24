import { describe, expect, it } from 'vitest';
import { EMBERS_CAP, embersAt, embersIn, fullEmbers, readEmbers, spendEmbers } from './embers';
import { CombatEngine } from './engine';
import { bankRunRewards, defaultSave, encodeSave, readSave } from './progression';

const MINUTE = 60_000;

describe('Embers', () => {
  it('returns 240 a day up to three days, and keeps the minutes already waited', () => {
    const spent = { held: 0, at: 0 };
    expect(embersAt(spent, 24 * 60 * MINUTE).held).toBe(240);
    expect(embersAt(spent, 10 * 24 * 60 * MINUTE).held).toBe(EMBERS_CAP);
    const later = spendEmbers(spent, 1, 11 * MINUTE);
    expect(embersAt(later, 12 * MINUTE).held).toBe(1);
    expect(embersIn({ held: 36, at: 0 }, 40, 6 * MINUTE)).toBe(3 * 6 * MINUTE);
    // A clock set back gives nothing and takes nothing.
    expect(embersAt({ held: 30, at: 100 * MINUTE }, 0)).toEqual({ held: 30, at: 0 });
  });

  it('starts full for new and older saves, mends damaged ones and forgives old debts', () => {
    expect(defaultSave().embers).toEqual(fullEmbers());
    for (const raw of [undefined, null, 'x', {}, { held: 1.5, at: 0 }]) expect(readEmbers(raw)).toEqual(fullEmbers());
    expect(readSave(encodeSave({ ...defaultSave(), embers: { held: -30, at: 5 } }))!.embers).toEqual({ held: 0, at: 5 });
  });

  it('are never spent by a run, and a defeat finds no charm but keeps the acts it cleared', () => {
    const run = (screen: 'retreat' | 'defeat') => {
      const save = defaultSave();
      const engine = new CombatEngine();
      engine.startWithParty('battle');
      engine.stats.battlesWon = 4;
      engine.stats.bossesDefeated = [1];
      engine.screen = screen;
      const spoils = bankRunRewards(save, engine, () => 0);
      expect([save.embers.held, save.clearedActs]).toEqual([EMBERS_CAP, [1]]);
      return spoils;
    };
    expect(run('retreat').charmFound).toBeTruthy();
    expect(run('defeat').charmFound).toBeUndefined();
  });

  it('counts walking out of a battle as a defeat, and leaving from anywhere else as a retreat', () => {
    const engine = new CombatEngine();
    engine.startWithParty('battle');
    engine.abandonRun();
    expect(engine.screen).toBe('defeat');
    engine.startWithParty('camp');
    engine.abandonRun();
    expect(engine.screen).toBe('retreat');
  });
});
