// Keywords: what each word in use means, from Pause and from Collections. The game teaches everything else as it comes up.
// Explains rules only. Never what an enemy is about to do.
import { type IconName, iconSvg } from '../icons';
import { KEYWORDS, type KeywordId } from '../keywords';
import { CLOSE, openDialog } from './dialogs';
import { formatLines } from './dom';

/** The mark each keyword wears over a combatant, so it is known when it appears in battle. */
export const GLYPHS: Partial<Record<KeywordId, IconName>> = {
  block: 'shield', armor: 'shieldChevron', sanity: 'brain', forge: 'hammer', thorns: 'cactus', bleed: 'drop', burn: 'flame', poison: 'flask', freeze: 'snowflake', stun: 'spiral', holy: 'sunHorizon', delay: 'delay'
};

/** Keywords a player can meet today. The rest of the registry waits on mechanics that are not in the game. */
export const GLOSSARY: readonly KeywordId[] = [
  'health', 'block', 'armor', 'sanity', 'physical', 'holy', 'nature', 'forge', 'thorns', 'leech',
  'bleed', 'burn', 'poison', 'freeze', 'stun',
  'detonate', 'hasten', 'delay', 'follow-up', 'resonance'
];

export const glossaryHtml = () => `<dl class="guide-words">${GLOSSARY.map((id) => {
  const { label, description, color } = KEYWORDS[id];
  const glyph = GLYPHS[id];
  return `<div><dt class="kw kw-${id}" style="--kw:${color}">${label}${glyph ? iconSvg(glyph, { size: 26, color }) : ''}</dt><dd>${formatLines(description)}</dd></div>`;
}).join('')}</dl>`;

export function openKeywords() {
  openDialog({
    label: 'Keywords',
    html: `<section class="sheet solo keywords-sheet z"><header><h2>Keywords</h2></header>
      <div class="sheet-body" data-scroll tabindex="0" data-autofocus>${glossaryHtml()}</div>${CLOSE}</section>`
  });
}
