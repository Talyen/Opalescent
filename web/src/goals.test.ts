import { describe, expect, it } from 'vitest';
import type { HeroId } from './content';
import { emptyGoals, goalProgress, readGoals, recordRun, resetsIn } from './goals';

// Wednesday 16 December 2026, and the Monday that starts the next week.
const WEDNESDAY = new Date(2026, 11, 16, 12);
const THURSDAY = new Date(2026, 11, 17, 0, 1);
const SUNDAY = new Date(2026, 11, 20, 23, 59);
const MONDAY = new Date(2026, 11, 21, 0, 1);

const names = (run: ReturnType<typeof recordRun>) => run.completed.map(({ id }) => id);
const clear = (leader: HeroId = 'hero_duelist') => ({ battlesWon: 12, bossesDefeated: [1, 2, 3], leader });

describe('Opal goals', () => {
  it('pays each chest and goal once, however many runs follow', () => {
    const first = recordRun(emptyGoals(), clear(), WEDNESDAY);
    expect(first.opals).toBe(280 + 80);
    expect(names(first)).toEqual(['battles', 'boss']);

    const second = recordRun(first.record, clear(), WEDNESDAY);
    expect(second.opals).toBe(0);
    expect(second.completed).toEqual([]);
  });

  it('restarts daily goals each day and chests each Monday', () => {
    const first = recordRun(emptyGoals(), clear(), WEDNESDAY);
    const nextDay = recordRun(first.record, clear(), THURSDAY);
    expect(nextDay.opals).toBe(80);
    expect(recordRun(nextDay.record, clear(), SUNDAY).opals).toBe(80);
    expect(recordRun(nextDay.record, clear(), MONDAY).opals).toBe(280 + 80);
  });

  it('adds battles across runs and counts a leader once a week', () => {
    let record = recordRun(emptyGoals(), { battlesWon: 2, bossesDefeated: [], leader: 'hero_flora' }, WEDNESDAY).record;
    const third = recordRun(record, { battlesWon: 1, bossesDefeated: [], leader: 'hero_flora' }, WEDNESDAY);
    expect(names(third)).toEqual(['battles']);

    record = third.record;
    for (const leader of ['hero_duelist', 'hero_duelist', 'hero_flora'] as const) record = recordRun(record, clear(leader), WEDNESDAY).record;
    expect(goalProgress(record, WEDNESDAY).find((g) => g.id === 'leaders')).toMatchObject({ progress: 2, target: 3 });
    expect(names(recordRun(record, clear('hero_crimson'), THURSDAY))).toContain('leaders');
  });

  it('earns 1,000 Opals in a full week, 75 pulls over a six-week banner', () => {
    const leaders: HeroId[] = ['hero_duelist', 'hero_crimson', 'hero_flora'];
    let record = emptyGoals();
    let opals = 0;
    for (let day = 0; day < 7; day++) {
      for (let run = 0; run < 3; run++) {
        const result = recordRun(record, clear(leaders[(day + run) % 3]), new Date(2026, 11, 21 + day, 12));
        record = result.record;
        opals += result.opals;
      }
    }
    expect(opals).toBe(1000);
  });

  it('shows a finished day as unstarted and drops damaged records', () => {
    const { record } = recordRun(emptyGoals(), clear(), WEDNESDAY);
    expect(goalProgress(record, THURSDAY).map((g) => g.progress)).toEqual([0, 0, 1]);
    expect(readGoals('nonsense')).toEqual(emptyGoals());
    expect(readGoals({ ...record, battles: -4, leaders: ['hero_nobody', 'hero_flora'], chests: [1, 1, 9] }))
      .toMatchObject({ battles: 0, leaders: ['hero_flora'], chests: [1] });
    expect(readGoals(JSON.parse(JSON.stringify(record)))).toEqual(record);
  });
});

describe('when goals start over', () => {
  it('counts down to midnight and to Monday', () => {
    // Monday 21 December 2026.
    expect(resetsIn('daily', new Date(2026, 11, 21, 22, 30))).toBe('1 hour');
    expect(resetsIn('daily', new Date(2026, 11, 21, 23, 59, 30))).toBe('1 minute');
    expect(resetsIn('weekly', new Date(2026, 11, 21, 0, 0))).toBe('7 days');
    expect(resetsIn('weekly', new Date(2026, 11, 27, 12, 0))).toBe('12 hours');
  });
});
