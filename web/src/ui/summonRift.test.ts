import { describe, expect, it } from 'vitest';
import { cutTimes } from './summonRift';

describe('the rift', () => {
  it.each(Array.from({ length: 11 }, (_, heroes) => heroes))('makes one cut for each of ten results and lets %i heroes be counted', (heroes) => {
    const times = cutTimes(Array.from({ length: 10 }, (_, i) => ({ hero: i >= 10 - heroes })));
    expect(times).toHaveLength(10);
    const gaps = times.slice(1).map((time, i) => time - times[i]);
    expect(Math.min(...gaps)).toBeGreaterThan(0.1);
    // The heroes' beats never outpace the eye, and a breath sets the first apart from the weapons.
    if (heroes > 1) expect(Math.min(...gaps.slice(10 - heroes))).toBeGreaterThanOrEqual(0.2 - 1e-9);
    if (heroes && heroes < 10) expect(gaps[9 - heroes]).toBeGreaterThan(0.4);
    expect(times[9]).toBeLessThan(3.2);
  });

  it('cuts a lone result soon after the player', () => {
    expect(cutTimes([{ hero: true }])).toEqual([0.6]);
    expect(cutTimes([{ hero: false }])).toEqual([0.5]);
  });
});
