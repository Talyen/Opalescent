import { describe, expect, it } from 'vitest';
import { HitStop } from './hitStop';

const run = (stop: HitStop, seconds: number, fps: number) => {
  let moved = 0;
  for (let i = 0; i < Math.round(seconds * fps); i++) moved += stop.advance(1 / fps);
  return moved;
};

describe('hit-stop', () => {
  it('leaves time alone between blows', () => {
    expect(run(new HitStop(), 1, 60)).toBeCloseTo(1);
  });

  it.each([30, 60, 240])('holds on the blow and has caught up well before the next action at %i fps', (fps) => {
    const stop = new HitStop();
    stop.hit(0.1);
    expect(run(stop, 0.1, fps)).toBeCloseTo(0);
    expect(run(stop, 0.5, fps)).toBeCloseTo(0.6);
  });

  it('shares one hold between blows that land together', () => {
    const stop = new HitStop();
    stop.hit(0.1);
    stop.hit(0.05);
    expect(run(stop, 0.2, 100)).toBeGreaterThan(0.1);
  });
});
