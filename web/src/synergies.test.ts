import { describe, expect, it } from 'vitest';
import { makeHero, ROSTER } from './content';
import { synergyWith } from './synergies';

describe('synergy lines', () => {
  const line = (id: Parameters<typeof makeHero>[0], ...party: Parameters<typeof makeHero>[0][]) => synergyWith(makeHero(id, 0), party.map((p, i) => makeHero(p, i + 1)));

  it('names both heroes, whichever of them answers the other', () => {
    expect(line('hero_crimson', 'hero_duelist')).toBe('Vespera restores 1 Health when Oriel detonates Bleed');
    expect(line('hero_duelist', 'hero_bodyguard')).toBe('Rook gains 1 Forge when Oriel parries');
  });

  it('prefers a particular pairing to one that fits any party', () => {
    expect(line('hero_duelist', 'hero_sevra', 'hero_crimson')).toContain('Vespera');
    expect(line('hero_ondine', 'hero_sevra')).toBe('Sevra calls a follow-up when Ondine uses an Ultimate');
  });

  it('says nothing for a pair with no synergy or a fallen hero', () => {
    expect(line('hero_ondine', 'hero_duelist')).toBeNull();
    const fallen = makeHero('hero_duelist', 0);
    fallen.currentHP = 0;
    expect(synergyWith(makeHero('hero_crimson', 1), [fallen])).toBeNull();
    for (const id of ROSTER) expect(line(id, id)).toBeNull();
  });
});
