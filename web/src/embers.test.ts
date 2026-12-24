import { describe, expect, it } from 'vitest';
import { BATTLE_EMBERS, EMBERS_CAP, embersAt, embersIn, fullEmbers, readEmbers, spendEmbers } from './embers';
import { CombatEngine } from './engine';
import { bankRunRewards, defaultSave, encodeSave, readSave } from './progression';
import type { StopKind } from './types';

const MINUTE = 60_000;
const NOW = new Date(2026, 11, 24, 12);

/** A run that ended after these stops, act by act. */
function ended(screen: 'victory' | 'defeat' | 'retreat', ...acts: StopKind[][]) {
  const engine = new CombatEngine();
  engine.startWithParty('battle');
  engine.path = acts.flatMap((kinds, i) => kinds.map((kind) => ({ kind, act: i + 1 })));
  engine.act = acts.length;
  const fights = engine.path.filter(({ kind }) => kind !== 'event' && kind !== 'camp').length;
  engine.stats.battlesWon = fights - (screen === 'defeat' ? 1 : 0);
  engine.stats.bossesDefeated = acts.flatMap((kinds, i) => (kinds.includes('boss') && !(screen === 'defeat' && i === acts.length - 1) ? [i + 1] : []));
  engine.screen = screen;
  return engine;
}
const ACT_1: StopKind[] = ['skirmish', 'battle', 'event', 'elite', 'boss', 'camp'];

describe('Embers', () => {
  it('returns 240 a day up to three days, and keeps the minutes already waited', () => {
    const spent = { held: 0, at: 0 };
    expect(embersAt(spent, 24 * 60 * MINUTE).held).toBe(240);
    expect(embersAt(spent, 10 * 24 * 60 * MINUTE).held).toBe(EMBERS_CAP);
    const later = spendEmbers(spent, 1, 11 * MINUTE);
    expect(embersAt(later, 12 * MINUTE).held).toBe(1);
    expect(embersIn({ held: -4, at: 0 }, 1, 6 * MINUTE)).toBe(4 * 6 * MINUTE);
    // A clock set back gives nothing and takes nothing.
    expect(embersAt({ held: 30, at: 100 * MINUTE }, 0)).toEqual({ held: 30, at: 0 });
  });

  it('starts full for new and older saves, and mends damaged ones', () => {
    expect(defaultSave().embers).toEqual(fullEmbers());
    for (const raw of [undefined, null, 'x', {}, { held: 1.5, at: 0 }]) expect(readEmbers(raw)).toEqual(fullEmbers());
    const save = { ...defaultSave(), embers: { held: -30, at: 5 } };
    expect(readSave(encodeSave(save))!.embers).toEqual({ held: -30, at: 5 });
  });

  it('charges for the battles that pay, and nothing for the act the party falls in', () => {
    const bank = (engine: CombatEngine) => {
      const save = defaultSave();
      const spoils = bankRunRewards(save, engine, () => 0, NOW);
      expect(save.embers.held).toBe(EMBERS_CAP - spoils.embers!);
      return spoils;
    };
    expect(bank(ended('retreat', ACT_1, ['battle', 'camp']))).toMatchObject({ ingots: 5, crests: 2, embers: 5 * BATTLE_EMBERS });
    // Act I comes home in full. The two battles won in Act II pay Tomes alone.
    const fell = bank(ended('defeat', ACT_1, ['battle', 'elite', 'battle']));
    expect(fell).toMatchObject({ xp: 6 * 15 + 20, ingots: 4, crests: 2, embers: 4 * BATTLE_EMBERS });
    expect(bank(ended('defeat', ['skirmish', 'battle', 'boss']))).toMatchObject({ xp: 30, ingots: 0, crests: 0, embers: 0 });
    expect(bank(ended('defeat', ['skirmish']))).toMatchObject({ xp: 0, embers: 0 });
  });

  it('covers a whole run with any Embers at all, then pays Tomes until they return', () => {
    const save = { ...defaultSave(), embers: { held: 1, at: NOW.getTime() } };
    const run = () => bankRunRewards(save, ended('retreat', ACT_1), () => 0, NOW);
    expect(run()).toMatchObject({ ingots: 4, crests: 2, embers: 24 });
    expect(save.embers.held).toBe(-23);
    const held = { ingots: save.ingots, crests: save.crests };
    expect(run()).toMatchObject({ xp: 80, ingots: 0, crests: 0, embers: null });
    expect(save).toMatchObject({ ...held, embers: { held: -23 } });
  });
});
