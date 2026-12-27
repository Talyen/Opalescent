import { describe, expect, it } from 'vitest';
import { heroDot, lookAtHero, lookAtSummon, menuDots } from './attention';
import { claimed, featPay, readClaims, syncClaims, takeClaims } from './claims';
import { featuredHero } from './banners';
import { makeHero, ROSTER } from './content';
import { defaultSave, type SaveState } from './progression';
import { COMPANY, filterChips, inOrder } from './ui/heroPicker';
import { renderGoals } from './ui/screens/goals';

const battled = (save: SaveState) => {
  save.runs = [{ party: [...save.ownedHeroes], battles: 1, daily: false }] as unknown as SaveState['runs'];
  syncClaims(save);
  return save;
};

describe('Claims', () => {
  it('pays every claim once, and everything waiting at once', () => {
    const save = battled(defaultSave());
    const { opals } = save;
    save.achievements = ['first_run'];
    syncClaims(save);
    expect(save.claims.ready.map((c) => c.id)).toContain('feat:first_run');
    save.claims.ready.push({ id: 'goal:battles', on: '2020-01-01', pay: { opals: 40 } });
    const waiting = [...save.claims.ready];
    const sum = takeClaims(save);
    expect(save.opals).toBe(opals + sum.opals);
    expect(sum.opals).toBeGreaterThanOrEqual(60);
    // Neither pressing again nor another sync pays twice.
    takeClaims(save, waiting);
    syncClaims(save);
    expect(save.claims.ready).toEqual([]);
    expect(save.opals).toBe(opals + sum.opals);
    expect(claimed(save, 'feat:first_run')).toBe(true);
  });

  it('keeps a reward from an earlier day through a reload', () => {
    const old = { ready: [{ id: 'goal:boss', on: '2020-01-01', pay: { opals: 40 } }, { id: 'nonsense', pay: { opals: 9999 } }], taken: ['feat:first_run', 7] };
    const read = readClaims(old, []);
    expect(read.ready.map((c) => [c.id, c.on, c.pay.opals])).toEqual([['goal:boss', '2020-01-01', 40]]);
    expect(read.taken).toEqual(['feat:first_run']);
  });

  it('still offers a Monday’s daily reward on Tuesday, though the week began that day too', () => {
    const save = defaultSave();
    save.claims.ready = [{ id: 'goal:battles', on: '2026-12-21', pay: { opals: 40 } }, { id: 'chest:1', on: '2026-12-21', pay: { opals: 80 } }];
    const tuesday = new Date(2026, 11, 22, 12);
    expect(renderGoals(save, 'daily', tuesday).match(/data-claim/g)).toHaveLength(1);
    expect(renderGoals(save, 'weekly', tuesday).match(/data-claim/g)).toHaveLength(1);
    expect(renderGoals(save, 'weekly', tuesday)).not.toContain('From before');
  });

  it('shows last week’s trial with the hero it was won with', () => {
    const save = defaultSave();
    save.claims.ready = [{ id: 'trial', on: '2026-12-14', pay: { opals: 40 } }];
    const earlier = renderGoals(save, 'weekly', new Date(2026, 11, 22, 12)).split('</li>').find((row) => row.includes('From before'));
    expect(earlier).toContain(makeHero(featuredHero(new Date(2026, 11, 14, 12)), 0).portraitPath);
  });

  it('does not pay an older save again for the deeper roads it was already paid for', () => {
    const save = { ...defaultSave(), claims: readClaims(undefined, ['drowned_kings']) };
    save.achievements = ['drowned_kings'];
    syncClaims(save);
    expect(save.claims.ready.some((c) => c.id === 'feat:drowned_kings')).toBe(false);
    expect(featPay('drowned_kings').opals).toBe(40);
  });
});

describe('Dots', () => {
  it('points at nothing before the first battle', () => {
    expect(menuDots(defaultSave())).toEqual({ roster: false, banner: false, goals: false });
  });

  it('goes out once looked at, and comes back when there is something new', () => {
    const save = battled(defaultSave());
    save.tomes = 9999;
    save.opals = 160;
    const leader = save.ownedHeroes[0];
    expect(heroDot(save, leader)).toBe(true);
    lookAtHero(save, leader, 'level');
    expect(heroDot(save, leader)).toBe(false);
    save.heroLevels[leader] = 2;
    expect(heroDot(save, leader)).toBe(true);
    expect(menuDots(save).banner).toBe(true);
    lookAtSummon(save);
    expect(menuDots(save).banner).toBe(false);
    takeClaims(save, [{ id: 'none', pay: {} }]);
    expect(menuDots(save).banner).toBe(false);
    save.claims.ready.push({ id: 'goal:battles', on: '2020-01-01', pay: { opals: 40 } });
    takeClaims(save);
    expect(menuDots(save).banner).toBe(true);
  });

  it('follows only the last party, however large the roster', () => {
    const save = defaultSave();
    save.ownedHeroes = [...ROSTER];
    save.seen = ROSTER.map((id) => `hero:${id}`);
    save.tomes = 99999;
    save.ingots = 9999;
    save.ingots = 9999;
    battled(save);
    save.runs[0].party = ROSTER.slice(2, 5);
    expect(ROSTER.filter((id) => heroDot(save, id))).toEqual(ROSTER.slice(2, 5));
  });
});

describe('A roster of any size', () => {
  it('lists recent leaders, then the highest levels, then heroes not yet met', () => {
    const save = defaultSave();
    save.heroLevels[save.ownedHeroes[2]] = 4;
    save.runs = [{ party: [save.ownedHeroes[3]], battles: 1, daily: false }] as unknown as SaveState['runs'];
    expect(inOrder(save, ROSTER, true).slice(0, 2)).toEqual([save.ownedHeroes[3], save.ownedHeroes[2]]);
    expect(inOrder(save, ROSTER).slice(0, save.ownedHeroes.length).every((id) => save.ownedHeroes.includes(id))).toBe(true);
  });

  it('offers words to narrow by only once the list is long', () => {
    const save = defaultSave();
    expect(COMPANY).toBe(5);
    expect(filterChips(save, ROSTER)).toBe('');
    expect(filterChips(save, Array.from({ length: 50 }, (_, i) => ROSTER[i % ROSTER.length]))).toContain('data-filter="bleed"');
  });
});

it('keeps the three-boss claim in Weekly after a reset', () => {
  const save = defaultSave();
  save.claims.ready = [{ id: 'goal:boss', on: '2026-12-14', pay: { opals: 280 } }];
  const now = new Date(2026, 11, 22, 12);
  expect(renderGoals(save, 'weekly', now)).toContain('From before');
  expect(renderGoals(save, 'daily', now)).not.toContain('From before');
});
