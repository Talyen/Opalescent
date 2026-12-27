// What a keyword means, wherever it stands: rest a mouse on it, hold it, focus it, or press Inspect for every keyword in
// the choice in hand. Rules only, from the registry, so it can never hint at what an enemy will do.
import { iconSvg } from '../icons';
import { highlightKeywords, KEYWORDS, type KeywordId } from '../keywords';
import { el, HOLD_PEEK } from './dom';
import { examples } from './guide';
import { GLYPHS } from './glyphs';

/** A mouse passing over words on its way elsewhere asks nothing. */
const REST = 220;
const WORDS = '.fx[data-kw], .kw';
/** Tooltips that already say what they mean, and the list of every keyword. */
const TOLD = '.status-tip, .guide-words, .kw-tip';

const idOf = (word: HTMLElement) => (word.dataset.kw ?? word.className.match(/\bkw-(?!pill)([a-z-]+)/)?.[1]) as KeywordId | undefined;
const wordAt = (target: EventTarget | null) => {
  const word = target instanceof Element ? target.closest<HTMLElement>(WORDS) : null;
  return word && !word.closest(TOLD) ? word : null;
};

/** The keywords in part of a page, once each, in the order they are read. */
export const wordsIn = (part: ParentNode) =>
  [...new Set([...part.querySelectorAll<HTMLElement>(WORDS)].filter((word) => !word.closest(TOLD) && word.getClientRects().length).map(idOf))].filter((id) => id !== undefined);

export function createLookup(layer: HTMLElement, describe: (id: KeywordId) => string) {
  const tip = el('div', 'kw-tip z');
  tip.id = 'kw-tip';
  tip.setAttribute('role', 'tooltip');
  layer.append(tip);
  let timer = 0;
  let from: Element | null = null;
  /** A hold has shown a meaning, so letting go must not press what the word stands on. */
  let held = false;

  function hide() {
    clearTimeout(timer);
    tip.classList.remove('on');
    from = null;
  }

  function show(ids: readonly KeywordId[], at: Element) {
    clearTimeout(timer);
    if (!ids.length || !at.isConnected) return;
    from = at;
    tip.innerHTML = ids.map((id) => {
      const { label, color } = KEYWORDS[id];
      const glyph = GLYPHS[id];
      return `<div><strong class="kw-${id}" style="color:${color}">${glyph ? iconSvg(glyph, { size: 24, color }) : ''}${label}</strong><span>${highlightKeywords(describe(id))}${ids.length === 1 && examples[id] ? `<small class="rule-example">${examples[id]}</small>` : ''}</span></div>`;
    }).join('');
    tip.classList.toggle('many', ids.length > 1);
    const box = at.getBoundingClientRect();
    const { width, height } = tip.getBoundingClientRect();
    const scale = Number(getComputedStyle(tip).getPropertyValue('--ui')) || 1;
    const above = box.top - height - 8;
    const below = box.bottom + 8;
    const top = above >= 8 ? above : below + height <= innerHeight - 8 ? below : 8;
    tip.style.left = `${Math.min(innerWidth - width - 8, Math.max(8, box.left + (box.width - width) / 2)) / scale}px`;
    tip.style.top = `${top / scale}px`;
    tip.classList.add('on');
  }
  const showWord = (word: HTMLElement) => {
    const id = idOf(word);
    if (id) show([id], word);
  };

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const word = wordAt(e.target);
    if (!word || word === from) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => showWord(word), REST);
  });
  document.addEventListener('pointerout', (e) => { if (e.pointerType === 'mouse' && wordAt(e.target)) hide(); });
  document.addEventListener('pointerdown', (e) => {
    held = false;
    hide();
    const word = wordAt(e.target);
    if (word && e.pointerType !== 'mouse') timer = window.setTimeout(() => { held = true; showWord(word); }, HOLD_PEEK);
  }, { capture: true });
  for (const end of ['pointerup', 'pointercancel'] as const) document.addEventListener(end, (e) => { if (e.pointerType !== 'mouse') hide(); }, { capture: true });
  document.addEventListener('contextmenu', (e) => { if (held) e.preventDefault(); }, { capture: true });
  document.addEventListener('click', (e) => {
    if (!held) return;
    held = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, { capture: true });
  document.addEventListener('focusin', (e) => {
    if (e.target instanceof HTMLElement && e.target.matches('.kw[tabindex]')) showWord(e.target);
    else hide();
  });
  document.addEventListener('focusout', hide);
  // Any key moves on, and a page that scrolls carries the word away.
  window.addEventListener('keydown', hide, { capture: true });
  document.addEventListener('scroll', hide, { capture: true, passive: true });

  return {
    hide,
    /** Every keyword in one part of the page at once, for a keyboard or a controller. */
    showAll: (part: HTMLElement) => show(wordsIn(part), part)
  };
}
export type Lookup = ReturnType<typeof createLookup>;
