import { describe, expect, it } from 'vitest';
import { KEYWORDS, extractKeywordIds, highlightKeywords } from './keywords';
import {
  addCrowdControl, dodgeChance, emptyStacks, forgeBonus, halve, leechHeal,
  remainingDotDamage, resolveHit, skipMeter, tickDot, triggerThorns, wishOffer
} from './keywordRules';

describe('keyword registry', () => {
  it('has Alchemy’s keywords except Mana, plus Sanity and the rules words', () => {
    expect(Object.keys(KEYWORDS)).toHaveLength(26);
    expect(extractKeywordIds('Mana')).toEqual([]);
    expect(KEYWORDS.sanity.label).toBe('Sanity');
  });

  it('recognizes every label and inflections, in first-occurrence order, without fragments', () => {
    for (const def of Object.values(KEYWORDS)) expect(extractKeywordIds(def.label)).toEqual([def.id]);
    expect(extractKeywordIds('Frozen, Burning; Leeching. Block')).toEqual(['freeze', 'burn', 'leech', 'block']);
    expect(extractKeywordIds('dodgeball blocker unconsumed')).toEqual([]);
  });

  it('no longer treats removed Opalescent words as keywords', () => {
    expect(extractKeywordIds('Strike a Foe. Guard an Ally. Marked. Crit. Execute. Ward. Lifesteal. Composure.')).toEqual([]);
  });

  it('highlights keywords with their color and keeps the original word', () => {
    const html = highlightKeywords('Gain 12 Block.');
    expect(html).toContain('class="kw kw-block"');
    expect(html).toContain(`--kw:${KEYWORDS.block.color}`);
    expect(html).toContain('>Block</strong>');
    expect(highlightKeywords('Gold')).toContain('kw-pill');
  });
});

describe('keyword rules', () => {
  it('ticks damage over time, then halves it', () => {
    expect(tickDot(9)).toEqual({ damage: 9, remaining: 4 });
    expect(tickDot(1)).toEqual({ damage: 1, remaining: 0 });
    expect(tickDot(0)).toEqual({ damage: 0, remaining: 0 });
  });

  it('detonates every remaining tick at once', () => {
    expect(remainingDotDamage(4)).toBe(7);
    expect(remainingDotDamage(0)).toBe(0);
  });

  it('halves Block and caps hero Dodge', () => {
    expect(halve(9)).toBe(4);
    expect(dodgeChance(0, false, false)).toBeCloseTo(0.05);
    expect(dodgeChance(2, true, false)).toBe(0.75);
    expect(dodgeChance(0.2, true, true)).toBe(0);
  });

  it('applies Block, then Armor only to Physical and Stun, and decays Armor on Health damage', () => {
    expect(resolveHit(10, 'physical', 4, 3)).toEqual({ healthDamage: 3, blockLeft: 0, armorLeft: 2 });
    expect(resolveHit(10, 'holy', 4, 3)).toEqual({ healthDamage: 6, blockLeft: 0, armorLeft: 2 });
    expect(resolveHit(5, 'stun', 10, 3)).toEqual({ healthDamage: 0, blockLeft: 5, armorLeft: 3 });
    expect(forgeBonus('physical', 2)).toBe(2);
    expect(forgeBonus('burn', 2)).toBe(0);
  });

  it('spends all Thorns and Leeches half', () => {
    expect(triggerThorns(4)).toEqual({ natureDamage: 4, remaining: 0 });
    expect(leechHeal(7)).toBe(4);
    expect(leechHeal(3)).toBe(2);
    expect(leechHeal(2)).toBe(1);
  });

  it('fills one meter with Freeze and Stun to a skipped turn, then grants immunity', () => {
    const meter = skipMeter(false, 40);
    expect(meter).toBeLessThan(skipMeter(true, 40));
    const first = addCrowdControl(emptyStacks(), meter - 1, meter);
    expect(first).toMatchObject({ triggered: false, stacks: { skipBuildup: meter - 1 } });
    const second = addCrowdControl(first.stacks, 1, meter);
    expect(second).toMatchObject({ triggered: true, stacks: { skipBuildup: 0, skipTurns: 1, ccImmunityTurns: 3 } });
    expect(addCrowdControl({ ...second.stacks, skipTurns: 0 }, 99, meter).triggered).toBe(false);
  });

  it('offers distinct Wish choices', () => {
    let i = 0;
    const rng = () => [0, 0.99, 0][i++]!;
    expect(wishOffer(['a', 'b', 'c', 'd'], rng)).toEqual(['a', 'd', 'b']);
  });
});
