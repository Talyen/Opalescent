import { describe, expect, it } from 'vitest';
import { makeHero, ROSTER } from './content';
import { CombatEngine, SANITY_MAX } from './engine';
import { seededRng } from './rng';
import { planStory, storyFor, storyIds } from './stories';
import { EVENTS } from './ui/screens/event';
import { VOICES, Voices } from './voices';

describe('hero voices', () => {
  it('gives every cue distinct, short lines and falls silent before repeating', () => {
    const voices = new Voices(seededRng(42));
    const unique = new Set<string>();
    for (const id of ROSTER) {
      const hero = makeHero(id, 0);
      const voice = VOICES[id];
      for (const cue of Object.keys(voice) as (keyof typeof voice)[]) {
        for (const _line of voice[cue]!) {
          const line = voices.speak(hero, cue)!;
          expect(line.hero).toBe(id);
          expect(voice[cue]).toContain(line.text);
          expect(line.text.length).toBeLessThanOrEqual(42);
          expect(unique.has(line.text), line.text).toBe(false);
          unique.add(line.text);
        }
        expect(voices.speak(hero, cue)).toBeNull();
      }
    }
  });

  it('rotates across runs without repeating at a shuffle boundary', () => {
    const voices = new Voices(seededRng(99));
    const hero = makeHero('hero_flora', 0);
    const lines = Array.from({ length: 12 }, () => {
      voices.reset();
      return voices.speak(hero, 'fallen')!.text;
    });
    expect(new Set(lines.slice(0, 4)).size).toBe(4);
    for (let i = 1; i < lines.length; i++) expect(lines[i]).not.toBe(lines[i - 1]);
  });
});

describe('personal encounters and crises', () => {
  it.each(storyIds)('previews and commits %s exactly once with an eligible party', id => {
    const engine = new CombatEngine({ packRng: () => 0 });
    const lead = storyFor(id).hero ?? 'hero_flora';
    engine.startWithParty('battle', 1, heroes => {
      heroes[0] = makeHero(lead, 0);
      heroes[1] = makeHero('hero_melanthe' === lead ? 'hero_ondine' : 'hero_melanthe', 1);
      heroes[2] = makeHero(lead === 'hero_sevra' ? 'hero_flora' : 'hero_sevra', 2);
      for (const h of heroes) h.sanity = 6;
      Object.assign(heroes[1], { currentHP: 3, sanity: 2, resolveState: 'afflicted', affliction: 'haunted' });
      if (id === 'locket' || id === 'ferryman') heroes[1].currentHP = 0;
    });
    engine.jumpTo('event');
    engine.eventId = id;
    const before = JSON.stringify(engine.heroes);
    const offer = EVENTS[id].offer(engine);
    expect(offer.changes?.length).toBeGreaterThan(0);
    expect(JSON.stringify(engine.heroes)).toBe(before);
    engine.chooseEvent(id === 'challenge' ? 'gate' : 'challenge');
    expect(engine.choiceResult).toBeNull();
    engine.chooseEvent(id);
    expect(engine.choiceResult).toBe(storyFor(id).result);
    for (const { hero, health, sanity, clear } of offer.changes!) {
      expect(offer.detail).toContain(hero.name);
      expect(hero).toMatchObject({ currentHP: health, sanity });
      if (clear) expect(hero.resolveState).toBe('none');
    }
    const after = JSON.stringify(engine.heroes);
    expect(after).not.toBe(before);
    engine.chooseEvent(id);
    expect(JSON.stringify(engine.heroes)).toBe(after);
  });

  it('requires a living speaker who can pay, and lets Ondine help a wounded passenger', () => {
    const hero = makeHero('hero_ondine', 0);
    const ally = makeHero('hero_flora', 1);
    ally.currentHP = 1;
    ally.sanity = 3;
    const plan = () => planStory('ferryman', [hero, ally], SANITY_MAX);
    expect(plan()[1]).toMatchObject({ health: 6, sanity: 5 });
    hero.sanity = 3;
    expect(plan()).toEqual([]);
    hero.sanity = 8;
    hero.currentHP = 0;
    expect(plan()).toEqual([]);
  });

  it('remembers a declined stop through an act transition and resets on a new descent', () => {
    const engine = new CombatEngine({ packRng: () => 0 });
    engine.startWithParty('event');
    const declined = engine.eventId;
    const before = JSON.stringify(engine.heroes);
    engine.chooseEvent('leave');
    expect(JSON.stringify(engine.heroes)).toBe(before);
    engine.path.push({ kind: 'boss', act: 1 });
    engine.jumpTo('camp');
    engine.chooseCamp('brazier');
    engine.continueFromCamp();
    expect(engine.act).toBe(2);
    engine.jumpTo('event');
    expect(engine.eventId).not.toBe(declined);
    engine.startWithParty('event');
    expect(engine.eventId).toBe(declined);
  });
});
