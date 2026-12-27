import { describe, expect, it } from 'vitest';
import { BURDENS } from '../deeps';
import { makeHero, ROSTER } from '../content';
import { TECHNIQUES } from '../techniques';
import { changedLines, changeHtml, effectLine } from './effects';

describe('Effects as marks', () => {
  it('shows only the one line a second form swaps for another', () => {
    expect(changedLines('Gain 2 Block\nDeal 2 Bleed', 'Gain 1 Block\nDeal 2 Bleed')).toEqual({ lost: ['Gain 2 Block'], gained: ['Gain 1 Block'] });
    for (const id of ROSTER) for (const form of TECHNIQUES[id]) {
      const before = makeHero(id, 0).abilities.find((a) => a.kind === form.kind)!.description;
      expect(changedLines(before, form.description), form.name).toEqual({ lost: [form.lost], gained: [form.gained] });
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

it('spells out the direction of Ultimate timing', () => {
  expect(effectLine(BURDENS.sword.weight)).toContain('Ultimate takes 1 extra turn');
  expect(effectLine('Charge 1 turn')).toContain('Ultimate ready 1 turn sooner');
});
