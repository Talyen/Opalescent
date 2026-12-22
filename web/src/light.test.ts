import { describe, expect, it } from 'vitest';
import { crossing, nearness } from './ui/light';

const plate = { left: 100, top: 200, width: 200, height: 50 };

describe('the light on opal', () => {
  it('begins before the mouse arrives and grows all the way in', () => {
    expect(nearness(150, 150)).toBe(0);
    expect(nearness(400, 150)).toBe(0);
    expect(nearness(0, 150)).toBe(1);
    expect(nearness(40, 150)).toBeGreaterThan(nearness(90, 150));
  });

  it('enters from the side the mouse is on', () => {
    expect(crossing(200, 225, plate)).toBeCloseTo(50);
    expect(crossing(20, 225, plate)).toBeLessThan(0);
    expect(crossing(380, 225, plate)).toBeGreaterThan(100);
  });
});
