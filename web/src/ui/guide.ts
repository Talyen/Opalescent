// Keywords: what each word in use means, from Pause and from Collections. The game teaches everything else as it comes up.
// Explains rules only. Never what an enemy is about to do.
import { iconSvg } from '../icons';
import { KEYWORDS, type KeywordId } from '../keywords';
import { CLOSE, openDialog } from './dialogs';
import { formatLines } from './dom';
import { GLYPHS } from './glyphs';

/** Keywords a player can meet today. The rest of the registry waits on mechanics that are not in the game. */
export const GLOSSARY: readonly KeywordId[] = [
  'health', 'block', 'armor', 'sanity', 'physical', 'holy', 'nature', 'forge', 'thorns', 'leech',
  'bleed', 'burn', 'poison', 'freeze', 'stun',
  'detonate', 'hasten', 'delay', 'follow-up', 'resonance'
];

export const examples: Partial<Record<KeywordId, string>> = {
  block: 'With 2 Block, a hit for 3 costs 1 Health.',
  detonate: '3 Bleed deals 3 now and 1 later. Detonate deals all 4 now.',
  sanity: 'A hero with 5 Sanity is Frayed. Restoring 1 steadies them.'
};

export const glossaryHtml = () => `<dl class="guide-words">${GLOSSARY.map((id) => {
  const { label, description, color } = KEYWORDS[id];
  const glyph = GLYPHS[id];
  return `<div><dt class="kw kw-${id}" style="--kw:${color}">${label}${glyph ? iconSvg(glyph, { size: 26, color }) : ''}</dt><dd>${formatLines(description)}${examples[id] ? `<small class="rule-example">${examples[id]}</small>` : ''}</dd></div>`;
}).join('')}</dl>`;

export function openKeywords() {
  openDialog({
    label: 'Keywords',
    html: `<section class="sheet solo keywords-sheet z"><header><h2>Keywords</h2></header>
      <div class="sheet-body" data-scroll tabindex="0" data-autofocus>${glossaryHtml()}</div>${CLOSE}</section>`
  });
}
