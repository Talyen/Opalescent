import { describe, expect, it } from 'vitest';
import { bondKey, bondLines, BONDS, deepen, readBonds } from './bonds';
import { makeHero, ROSTER } from './content';
import { seededRng } from './rng';
import { Voices } from './voices';

describe('bonds', () => {
  it('gives every hero a bond, and each pair three lines of its own', () => {
    for (const id of ROSTER) expect(BONDS.some(({ pair }) => pair.includes(id)), id).toBe(true);
    expect(new Set(BONDS.map(({ pair }) => bondKey(...pair))).size).toBe(BONDS.length);
    for (const { pair, lines } of BONDS) {
      expect(lines).toHaveLength(3);
      // Both of them have something to say.
      expect(new Set(lines.map((l) => l.speaker)), pair.join()).toEqual(new Set(pair));
    }
  });

  it('opens a line at 2 and 5 act bosses beaten together, for everyone in the party who shares one', () => {
    const party = ['hero_morrow', 'hero_duelist', 'hero_bodyguard'];
    let record = {};
    const open = () => BONDS.filter(({ pair }) => pair.every((id) => party.includes(id))).map((bond) => bondLines(record, bond));
    expect(open()).toEqual([1, 1, 1]);
    for (let i = 0; i < 2; i++) record = deepen(record, party);
    expect(open()).toEqual([2, 2, 2]);
    for (let i = 0; i < 3; i++) record = deepen(record, party);
    expect(open()).toEqual([3, 3, 3]);
    expect(Object.keys(record)).toHaveLength(3);
  });

  it('speaks the furthest line at Camp', () => {
    const heroes = [makeHero('hero_duelist', 0), makeHero('hero_bodyguard', 1)];
    const [bond] = BONDS;
    const said = (n: number) => new Voices(seededRng(1)).speakPair(heroes, { [bondKey(...bond.pair)]: n })?.text;
    expect([said(0), said(2), said(9)]).toEqual(bond.lines.map((l) => l.text));
  });

  it('ignores damaged records', () => {
    expect(readBonds({ [bondKey('hero_duelist', 'hero_bodyguard')]: 3, 'a+b': 4, [bondKey('hero_morrow', 'hero_flora')]: -1 }))
      .toEqual({ [bondKey('hero_duelist', 'hero_bodyguard')]: 3 });
    expect(readBonds(null)).toEqual({});
  });
});
