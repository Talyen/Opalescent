import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeActBoss, makeEncounter } from './content';
import { TRACKS, trackFor } from './music';

describe('score', () => {
  it('ships every track', () => {
    for (const track of Object.keys(TRACKS)) expect(existsSync(`public/audio/music/${track}.mp3`), track).toBe(true);
  });

  it('keeps an act theme through battles and choices, and changes it for bosses', () => {
    const pack = makeEncounter('hunt', 0.5);
    expect(trackFor({ screen: 'battle', act: 2, enemies: pack })).toBe('act2');
    expect(trackFor({ screen: 'route', act: 2, enemies: pack })).toBe('act2');
    expect(trackFor({ screen: 'battle', act: 2, enemies: makeActBoss(2) })).toBe('boss');
    expect(trackFor({ screen: 'battle', act: 3, enemies: makeActBoss(3) })).toBe('seraph');
    // The fallen boss stays on the engine after its battle. The choice that follows returns to the act.
    expect(trackFor({ screen: 'curio', act: 2, enemies: makeActBoss(2) })).toBe('act2');
    expect(trackFor({ screen: 'victory', act: 3, enemies: makeActBoss(3) })).toBe('title');
  });
});
