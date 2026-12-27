import { describe, expect, it, vi } from 'vitest';
import { outcomes, resolveArt } from './afflictions';
import { BATTLE_BACKGROUNDS, makeEnemy, ROSTER } from './content';
import { PLACES, trackDiscoveries } from './discoveries';
import { CombatEngine } from './engine';
import { defaultSave, loadSave, persistSave } from './progression';
import { catalog } from './ui/catalog';

describe('Collections', () => {
  it('migrates ownership quietly and preserves later discoveries across saves', () => {
    const legacy = { ownedHeroes: ROSTER.slice(1, 7), ownedCharms: ['silver_locket'] };
    const save = loadSave({ getItem: () => JSON.stringify(legacy) });
    const engine = new CombatEngine();
    let raw = '';
    const track = trackDiscoveries(save, () => persistSave(save, { setItem: (_, data) => { raw = data; } }));
    track(engine, '');
    expect(save.journal.found).toContain('hero_ysabel');
    expect(save.journal.found).toContain('silver_locket');
    expect(save.journal.fresh).toEqual([]);
    save.ownedHeroes.push('hero_ondine');
    engine.screen = 'event';
    engine.eventId = 'bell';
    track(engine, '');
    expect(save.journal.found).not.toContain('salt_ward');
    engine.chooseEvent('ring');
    track(engine, '');
    engine.startNewRun();
    track(engine, '');
    const journal = loadSave({ getItem: () => raw }).journal;
    expect(journal.fresh).toEqual(expect.arrayContaining([PLACES.gate, 'bell', 'salt_ward', 'hero_ondine']));
    expect(engine.curios).toHaveLength(0);
    const entries = catalog(journal);
    expect(entries.get('weapon_hero_ondine')?.unlock).toBe('hero_ondine');
    expect(entries.get('ondine_ult')?.unlock).toBe('hero_ondine');
    expect(entries.get('salt_ward')?.links).toEqual(['bell']);
  });

  it('counts copies and kills only once and links real sightings in both directions', () => {
    const save = defaultSave();
    const engine = new CombatEngine();
    const persist = vi.fn();
    const track = trackDiscoveries(save, persist);
    const path = BATTLE_BACKGROUNDS[0];
    engine.screen = 'battle';
    engine.enemies = [makeEnemy('wolf', 0), makeEnemy('wolf', 2)];
    track(engine, null);
    expect(save.journal.sightings.enemy_wolf).toEqual([]);
    track(engine, path);
    track(engine, path);
    expect(persist).toHaveBeenCalledTimes(2);
    engine.enemies[1].currentHP = 0;
    track(engine, path);
    track(engine, path);
    expect(save.journal.encounters).toEqual({ enemy_wolf: 2 });
    expect(save.journal.defeats).toEqual({ enemy_wolf: 1 });
    expect(save.journal.sightings.enemy_wolf).toEqual([path]);
    const entries = catalog(save.journal);
    expect(entries.get('enemy_wolf')?.links).toContain(path);
    expect(entries.get(path)?.links).toEqual(['enemy_wolf']);
    expect(entries.get('enemy_wolf_skill')?.unlock).toBe('enemy_wolf');
  });

  it('discovers each Resolve painting once when its verdict appears', () => {
    const save = defaultSave();
    const engine = new CombatEngine();
    const track = trackDiscoveries(save, vi.fn());
    engine.screen = 'battle';
    const entries = catalog(save.journal);
    expect(outcomes).toHaveLength(12);
    for (const outcome of outcomes) {
      const id = `resolve_${outcome.id}`;
      expect(save.journal.found).not.toContain(id);
      engine.activeResolveEvent = { heroId: ROSTER[0], outcomeId: outcome.id, subtitle: outcome.subtitle };
      track(engine, null);
      track(engine, null);
      expect(save.journal.fresh.filter(key => key === id)).toEqual([id]);
      expect(entries.get(id)?.art[0].path).toBe(resolveArt(outcome.id));
    }
  });

  it('keeps the gallery free of duplicate plates, solid placeholders and orphan links', () => {
    const entries = catalog(defaultSave().journal);
    const cards = new Set(Object.keys(import.meta.glob('../public/assets/cards/*.webp')));
    const paths = [...entries.values()].flatMap(entry => entry.art.map(a => a.path));
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toContain('assets/cards/card_duelist_basic.webp');
    expect(paths).toContain('assets/bg/ult_ysabel.webp');
    expect(paths).toContain('assets/cards/card_ysabel_ult.webp');
    expect(entries.get('bulwark_charm')?.art[0].path).toBe('assets/cards/offer_bulwark.webp');
    for (const entry of entries.values()) {
      if (entry.category === 'Events') {
        expect(entry.art.map(a => a.path)).toEqual([`assets/cards/event_${entry.id}.webp`]);
        expect(cards).toContain(`../public/${entry.art[0].path}`);
      }
      if (entry.category === 'Equipment' || entry.category === 'Curios' || entry.category === 'Resolve') {
        expect(entry.art, entry.id).toHaveLength(1);
        expect(cards).toContain(`../public/${entry.art[0].path}`);
      }
      expect(entry.subtitle).not.toContain('Act 0');
      for (const id of entry.links) expect(entries.has(id)).toBe(true);
      for (const art of entry.art) expect(art.owner).toBe(entry.id);
    }
  });
});

it('only archives chapters the player has earned', () => {
  const save = defaultSave();
  const chapters = () => catalog(save.journal, save).get('hero_flora')!.details
    .filter(([, text]) => /beeswax|wake hymn|kettle/.test(text));
  for (const [level, count] of [[1, 0], [3, 1], [5, 2], [7, 3]]) {
    save.heroLevels.hero_flora = level;
    expect(chapters()).toHaveLength(count);
  }
  save.ownedHeroes = save.ownedHeroes.filter(id => id !== 'hero_flora');
  expect(chapters()).toHaveLength(0);
});
