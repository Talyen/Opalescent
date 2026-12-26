import { afterEach, describe, expect, it, vi } from 'vitest';
import { NATURES } from '../afflictions';
import type { HeroId } from '../content';
import { CombatEngine, TEST_STOPS } from '../engine';
import { seededRng } from '../rng';
import { defaultSave, readSave, encodeSave } from '../progression';
import { tell } from '../ui/summonSheets';
import { forget, presetSave, pullSet } from './saves';
import { ALL_CURIOS, defaultSetup, readSetup, writeSetup } from './setup';

const engine = () => new CombatEngine({ rng: seededRng(7) });
afterEach(() => vi.useRealTimers());

describe('QA addresses', () => {
  it('reads back exactly what it writes', () => {
    const setup = {
      ...defaultSetup(), stop: 'battle' as const, act: 3, party: ['hero_ondine' as const, 'hero_flora' as const],
      foes: ['boar' as const, 'boar' as const], curios: ALL_CURIOS.slice(0, 2), health: 50, sanity: 4
    };
    expect(readSetup(new URLSearchParams(writeSetup(setup, '42')))).toEqual(setup);
  });

  it('leaves out names it does not know', () => {
    expect(readSetup(new URLSearchParams('stop=nowhere'))).toBeNull();
    expect(readSetup(new URLSearchParams('stop=battle&act=9&party=nobody&foes=nothing&health=900'))).toEqual({ ...defaultSetup(), health: 100 });
  });
});

describe('QA starts', () => {
  it.each(TEST_STOPS)('reaches %s', (stop) => {
    const game = engine();
    game.startTest({ ...defaultSetup(), stop, act: 2 });
    const screens: Record<string, string> = { skirmish: 'battle', elite: 'battle', boss: 'battle', spoils: 'reward', gate: 'burden' };
    expect(game.screen).toBe(screens[stop] ?? stop);
    expect(game.act).toBe(2);
    expect(game.leaderId).toBe('hero_duelist');
  });

  it('fields the named enemies, each with an id of its own, and draws freely afterwards', () => {
    const game = engine();
    game.startTest({ ...defaultSetup(), foes: ['boar', 'boar', 'boar'], health: 50, sanity: 4 });
    expect(game.enemies.map((e) => e.name)).toEqual(Array(3).fill(game.enemies[0].name));
    expect(new Set(game.enemies.map((e) => e.id)).size).toBe(3);
    expect(game.heroes.every((h) => h.sanity === 4 && h.currentHP < h.maxHP)).toBe(true);
    game.jumpTo('boss');
    expect(game.enemies.some((e) => e.isBoss)).toBe(true);
  });

  it('gives every verdict on demand', async () => {
    vi.useFakeTimers();
    for (const verdict of ['virtue', 'affliction'] as const) {
      const game = engine();
      game.startTest(defaultSetup());
      await vi.runAllTimersAsync();
      expect(game.isPlayerTurn).toBe(true);
      const hero = game.heroes[0];
      const given = game.testResolve(hero.id, verdict);
      await vi.runAllTimersAsync();
      await given;
      expect(hero.virtue ?? hero.affliction).toBe(NATURES[hero.id as HeroId][verdict]);
      expect(game.isPlayerTurn).toBe(true);
    }
  });

  it('ends a battle either way, whoever is acting', async () => {
    vi.useFakeTimers();
    for (const [won, screens] of [[true, ['reward', 'curio', 'route', 'recruit']], [false, ['defeat']]] as const) {
      const game = engine();
      game.startTest(defaultSetup());
      game.endBattle(won);
      await vi.advanceTimersByTimeAsync(3000);
      expect(screens).toContain(game.screen);
    }
  });
});

describe('QA progress', () => {
  it.each(['new', 'mid', 'all'] as const)('keeps the %s preset through saving and loading', (preset) => {
    const save = presetSave(preset, ['hero_duelist'], 1_700_000_000_000);
    expect(readSave(encodeSave(save))).toEqual(save);
  });

  it('summons exactly who was asked for, and the sheet counts each hero once', () => {
    const save = defaultSave();
    const results = pullSet(save, 'standard', ['hero_ondine', null, 'hero_ondine', 'hero_duelist'], 1);
    expect(results.map((r) => r.heroId)).toEqual(['hero_ondine', undefined, 'hero_ondine', 'hero_duelist']);
    expect(tell(results).map((r) => [r.name, r.outcome])).toEqual([['Ondine', 'Joins You'], [expect.any(String), 'Tier 1'], ['Ondine', 'Returns'], ['Oriel', 'Returns']]);
    expect(save.summons).toHaveLength(4);
    forget(save, 'hero_ondine');
    expect(pullSet(save, 'standard', ['hero_ondine'])[0].duplicate).toBe(false);
  });
});
