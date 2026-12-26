import { describe, expect, it } from 'vitest';
import { makeHero, ROSTER } from './content';
import { synergyWith } from './synergies';

describe('synergy lines', () => {
  const line = (id: Parameters<typeof makeHero>[0], ...party: Parameters<typeof makeHero>[0][]) => {
    const found = synergyWith(makeHero(id, 0), party.map((p, i) => makeHero(p, i + 1)));
    return found && `${found.acting.name} ${found.when}: ${found.answering.name} ${found.gain}`;
  };

  it('names both heroes, whichever of them answers the other', () => {
    expect(line('hero_crimson', 'hero_duelist')).toBe('Oriel Detonate: Vespera Restore 1 Health');
    expect(line('hero_duelist', 'hero_bodyguard')).toBe('Oriel Parry: Rook Gain 1 Forge');
  });

  it('prefers a particular pairing to one that fits any party', () => {
    expect(line('hero_duelist', 'hero_sevra', 'hero_crimson')).toContain('Vespera');
    expect(line('hero_ondine', 'hero_sevra')).toBe('Ondine Ultimate: Sevra Call a 2 Physical follow-up');
  });

  it('says nothing for a pair with no synergy or a fallen hero', () => {
    expect(line('hero_ondine', 'hero_duelist')).toBeNull();
    const fallen = makeHero('hero_duelist', 0);
    fallen.currentHP = 0;
    expect(synergyWith(makeHero('hero_crimson', 1), [fallen])).toBeNull();
    for (const id of ROSTER) expect(line(id, id)).toBeNull();
  });
});
