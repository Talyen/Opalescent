import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeActBoss, makeEncounter } from './content';
import { MusicPlayer, TRACKS, trackFor } from './music';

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

describe('music player', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('plays on when the player returns before another track has loaded', async () => {
    const node = () => ({ gain: { setValueAtTime: vi.fn(), setTargetAtTime: vi.fn() }, connect: (to: unknown) => to, disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() });
    const sources: ReturnType<typeof node>[] = [];
    const ctx = {
      currentTime: 0,
      decodeAudioData: async () => ({}),
      createGain: node,
      createBufferSource: () => { const source = node(); sources.push(source); return source; }
    };
    vi.stubGlobal('fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }));
    const settle = () => new Promise((done) => setTimeout(done));
    const player = new MusicPlayer(ctx as unknown as AudioContext, node() as unknown as AudioNode);
    player.play('title');
    await settle();
    player.play('act1');
    player.play('title');
    await settle();
    expect(sources).toHaveLength(1);
    expect(sources[0].stop).not.toHaveBeenCalled();
    player.play('act1');
    await settle();
    expect(sources).toHaveLength(2);
    expect(sources[0].stop).toHaveBeenCalled();
  });
});
