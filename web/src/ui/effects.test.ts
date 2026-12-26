import { describe, expect, it } from 'vitest';
import { BURDENS } from '../deeps';
import { makeHero, ROSTER } from '../content';
import { TECHNIQUES } from '../techniques';
import { changedLines, changeHtml, effectLine } from './effects';

describe('Effects as marks', () => {
  it('shows only the lines a second form changes, and always at least one', () => {
    expect(changedLines('Gain 2 Block\nDeal 2 Bleed', 'Gain 1 Block\nDeal 2 Bleed')).toEqual({ lost: ['Gain 2 Block'], gained: ['Gain 1 Block'] });
    for (const id of ROSTER) for (const form of TECHNIQUES[id]) {
      const before = makeHero(id, 0).abilities.find((a) => a.kind === form.kind)!.description;
      const { gained } = changedLines(before, form.description);
      expect(gained.length, form.name).toBeGreaterThan(0);
      expect(() => changeHtml(before, form.description)).not.toThrow();
    }
    // An ability that only gains something has nothing to cross out.
    expect(changeHtml('', 'Deal 1 Burn')).not.toContain('fx-to');
  });

  it('draws what each burden takes, with the whole sentence kept for a screen reader', () => {
    for (const { shared, weight } of Object.values(BURDENS)) for (const line of [shared, weight]) {
      const html = effectLine(line);
      expect(html, line).toContain('drawn');
      expect(html, line).toContain(`<span class="spoken">${line}</span>`);
    }
    expect(effectLine(BURDENS.lantern.shared)).toContain('fx-no');
  });
});
