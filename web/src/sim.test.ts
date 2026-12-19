import { describe, expect, it } from 'vitest';
import { ROSTER } from './content';
import { seededRng, seedFromQuery } from './rng';
import { simulateRun } from './sim';

describe('seeded RNG', () => {
  it('repeats the same sequence for the same seed and differs across seeds', () => {
    const a = seededRng(42);
    const b = seededRng(42);
    const c = seededRng(43);
    const seqA = Array.from({ length: 5 }, a);
    expect(Array.from({ length: 5 }, b)).toEqual(seqA);
    expect(Array.from({ length: 5 }, c)).not.toEqual(seqA);
    for (const v of seqA) expect(v >= 0 && v < 1).toBe(true);
  });

  it('reads ?seed= only when it is a whole number', () => {
    expect(seedFromQuery('?battle=1&seed=17')).toBe(17);
    expect(seedFromQuery('?seed=abc')).toBeNull();
    expect(seedFromQuery('')).toBeNull();
  });
});

describe('balance sim', () => {
  it('replays a run exactly from its seed', async () => {
    const first = await simulateRun(7, { campChoice: 'brazier' });
    const again = await simulateRun(7, { campChoice: 'brazier' });
    expect(again).toEqual(first);
  });

  it('reports the skirmish\'s rounds however far the run goes', async () => {
    // The first Camp comes after the skirmish, so every choice fights an identical opening.
    for (let seed = 1; seed <= 20; seed++) {
      const rounds = new Set<number>();
      for (const campChoice of ['brazier', 'rations'] as const) {
        rounds.add((await simulateRun(seed, { campChoice })).firstBattleRounds);
      }
      expect(rounds.size, `seed ${seed}`).toBe(1);
    }
  });

  it('finishes every seeded run for each camp choice and leader without stalling', async () => {
    for (const campChoice of ['brazier', 'rations'] as const) {
      for (const leader of ROSTER) {
        for (let seed = 1; seed <= 6; seed++) {
          const r = await simulateRun(seed, { campChoice, leader });
          expect(r.virtues + r.afflictions).toBe(r.resolveChecks);
          expect(r.outcome, `${campChoice} ${leader} seed ${seed}`).not.toBe('stalled');
        }
      }
    }
  });
});
