import { describe, expect, it } from 'vitest';
import { STRIKE_IMPACT, strikeReach } from './CombatantActor';
import { approach } from './easing';

describe('strike motion', () => {
  it('draws back, lands at the impact beat and returns without a jump', () => {
    expect(strikeReach(0)).toBe(0);
    expect(strikeReach(0.12)).toBeLessThan(-0.3);
    expect(strikeReach(STRIKE_IMPACT)).toBeCloseTo(1);
    expect(strikeReach(1)).toBe(0);
    for (let t = 0; t < 1; t += 1 / 240) expect(Math.abs(strikeReach(t + 1 / 240) - strikeReach(t))).toBeLessThan(0.17);
  });

  it('settles at the same speed at any refresh rate', () => {
    const settle = (fps: number) => {
      let left = 1;
      for (let i = 0; i < fps / 4; i++) left *= 1 - approach(8, 1 / fps);
      return left;
    };
    expect(settle(60)).toBeCloseTo(settle(240), 5);
  });
});
