import { expect, it, vi } from 'vitest';
import { defaultSave, loadSave, persistSave, watchStorage } from './progression';
import { CombatEngine } from './engine';
import { seededRng } from './rng';

it('protects unreadable and incompatible progress from ordinary writes', () => {
  for (const raw of ['{', 'null', '{"run":{"version":99}}']) {
    const save = loadSave({ getItem: () => raw });
    const setItem = vi.fn();
    persistSave(save, { setItem });
    expect(setItem).not.toHaveBeenCalled();
  }
});

it('keeps the current save available after a failed write and clears the warning on retry', () => {
  const save = defaultSave();
  const observe = vi.fn();
  watchStorage(save, observe);
  persistSave(save, { setItem() { throw new Error('quota'); } });
  expect(observe).toHaveBeenLastCalledWith('unsaved');
  const setItem = vi.fn();
  persistSave(save, { setItem });
  expect(setItem).toHaveBeenCalledWith(expect.any(String), JSON.stringify(save));
  expect(observe).toHaveBeenLastCalledWith();
});

it('commits the returning apprentice ending', () => {
  const engine = new CombatEngine({ rng: seededRng(42) });
  engine.hasSeenStory = () => true;
  engine.startTest({ stop: 'event', act: 1, event: 'challenge', party: ['hero_duelist'], sanity: 5 });
  expect(engine.checkpoint?.revisiting).toBe(true);
  engine.chooseEvent('challenge');
  expect(engine.choiceResult).toBe('A Blade Worthy of the Road');
});

it('keeps the stops and rounds of a finished journey through reload', () => {
  const save = defaultSave();
  save.runs = [{ party: ['hero_morrow'], act: 1, outcome: 'retreat', at: 1, curios: [], minutes: 2, battles: 1,
    route: [{ kind: 'skirmish', rounds: 3 }, { kind: 'camp', rounds: 0 }] }];
  expect(loadSave({ getItem: () => JSON.stringify(save) }).runs[0].route).toEqual(save.runs[0].route);
});

it('does not change a first visit into a sequel after reload', () => {
  const engine = new CombatEngine({ rng: seededRng(3), packRng: seededRng(3) });
  engine.startWithParty('event', 1, heroes => { for (const hero of heroes) hero.sanity = 4; });
  expect(engine.eventId).toBe('challenge');
  const resumed = new CombatEngine({ rng: seededRng(7), packRng: seededRng(9) });
  resumed.hasSeenStory = () => true;
  resumed.resumeRun(engine.checkpoint!);
  expect(resumed.eventId).toBe('challenge');
  expect(resumed.revisiting).toBe(false);
  resumed.chooseEvent('leave');
  expect(resumed.choiceResult).toBe('Passed By');
});
