// A roster of any size: the order heroes are listed in, the words they can be narrowed by, and one tile for each.
import { heroDot } from '../attention';
import { roleMarks } from './effects';
import { HERO_ROLES, type HeroId, makeHero, ROSTER } from '../content';
import { iconSvg } from '../icons';
import { highlightKeywords, type KeywordId, KEYWORDS } from '../keywords';
import { canGrow, heroLevel, isGilded, type SaveState } from '../progression';
import { NUMERALS } from '../numerals';
import { QA } from '../qa/mode';
import type { TeamMode } from '../teams';
import { openDialog } from './dialogs';

/** Past this many a company no longer fits side by side, and leaders are chosen from a grid. */
export const COMPANY = 5;
/** Past this many the grid can be narrowed. */
const NARROWED = 12;

/** `?qa&heroes=50` repeats the roster, to see each screen as it will stand with that many. */
const crowd = QA ? Number(new URLSearchParams(location.search).get('heroes')) || 0 : 0;
export const crowded = (ids: readonly HeroId[]): HeroId[] =>
  ids.length && crowd > ids.length ? Array.from({ length: crowd }, (_, i) => ids[i % ids.length]) : [...ids];

/** Recent leaders first, then the highest levels, then the roster's own order. Those not yet met come last. */
export function inOrder(save: SaveState, ids: readonly HeroId[], recent = false): HeroId[] {
  const led = recent ? [...new Set(save.runs.filter((r) => !r.daily).map((r) => r.party[0]))].slice(0, 3) : [];
  const place = (id: HeroId) => (led.includes(id) ? led.indexOf(id) : led.length);
  const owned = (id: HeroId) => Number(save.ownedHeroes.includes(id));
  return [...ids].sort((a, b) => owned(b) - owned(a) || place(a) - place(b) || heroLevel(save, b) - heroLevel(save, a) || ROSTER.indexOf(a) - ROSTER.indexOf(b));
}

/** The keywords in what a hero does. */
const words = (id: HeroId) => [...new Set([...highlightKeywords(HERO_ROLES[id]).matchAll(/kw-([a-z]+)/g)].map((m) => m[1] as KeywordId))];

/** The three teams a mode can lead, with the one in use marked. */
export const teamChips = (save: SaveState, mode: TeamMode) => save.teams.parties.map((_, i) =>
  `<button type="button" class="hub-chip${save.teams[mode] === i ? ' sel' : ''}" data-team="${i}" aria-pressed="${save.teams[mode] === i}">Team ${NUMERALS[i]}</button>`).join('');

/** The face, name and level of a hero, for any grid of them. */
export function heroTile(save: SaveState, id: HeroId, dot = false) {
  const { name, portraitPath } = makeHero(id, 0);
  const owned = save.ownedHeroes.includes(id);
  return `<img src="${portraitPath}" alt="" draggable="false" loading="lazy"/><small>${owned ? `Lv ${heroLevel(save, id)}` : iconSvg('lock', { size: 18 })}</small><span>${name}</span>${dot ? '<i class="hub-dot"></i>' : ''}`;
}

/** A hero to be chosen by what they do. */
const heroCard = (save: SaveState, id: HeroId) => {
  const { name, portraitPath } = makeHero(id, 0);
  return `<img src="${portraitPath}" alt="" draggable="false" loading="lazy"/><div><b>${name}</b> <small>Lv ${heroLevel(save, id)}</small><p>${roleMarks(HERO_ROLES[id])}</p></div>`;
};

/** Words to narrow a long list by. Nothing while the list is short enough to read. */
export function filterChips(save: SaveState, ids: readonly HeroId[], ready = false) {
  if (ids.length <= NARROWED) return '';
  const count = new Map<KeywordId, number>();
  for (const word of ids.flatMap(words)) count.set(word, (count.get(word) ?? 0) + 1);
  const chips: [string, string][] = [['', 'All'], ...(ready && ids.some((id) => canGrow(save, id)) ? [['ready', 'Can Upgrade'] as [string, string]] : []),
    ...[...count].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([word]) => [word, KEYWORDS[word].label] as [string, string])];
  return `<nav class="pick-filter" aria-label="Show">${chips.map(([key, label], i) =>
    `<button type="button" class="hub-chip${i ? '' : ' sel'}" data-filter="${key}" aria-pressed="${!i}">${label}</button>`).join('')}</nav>`;
}

/** Hides every tile that does not answer to the chosen word. */
export function bindFilter(host: ParentNode, save: SaveState, tiles: () => Iterable<HTMLElement>, heroOf: (tile: HTMLElement) => HeroId, chose: () => void) {
  const chips = [...host.querySelectorAll<HTMLButtonElement>('[data-filter]')];
  for (const chip of chips) chip.addEventListener('click', () => {
    const key = chip.dataset.filter!;
    for (const other of chips) { other.classList.toggle('sel', other === chip); other.setAttribute('aria-pressed', String(other === chip)); }
    for (const tile of tiles()) {
      const id = heroOf(tile);
      tile.hidden = !!key && !(key === 'ready' ? canGrow(save, id) : words(id).includes(key as KeywordId));
    }
    chose();
  });
}

export interface RosterPickerOptions {
  title?: string;
  subtitle?: string;
  allowRandom?: boolean;
}

/** Every hero at once, for when they no longer fit down the side, or picking a First Recruit / party seat. */
export function openRoster(
  save: SaveState,
  ids: readonly HeroId[],
  selected: HeroId | null,
  chose: () => void,
  pick: (id: HeroId | null) => void,
  options: RosterPickerOptions = {}
) {
  const title = options.title ?? 'Heroes';
  // Heroes already tells of whoever is chosen. Anywhere else this is where the choice is made, so each says what they do.
  const told = !!options.title;
  const randomTile = options.allowRandom
    ? `<button type="button" class="pick pick-random${selected === null ? ' sel' : ''}" data-pick=""${selected === null ? ' data-autofocus' : ''}>
        <span class="pick-random-icon">${iconSvg('sparkles', { size: 36, color: 'var(--opal)' })}</span>
        <div><b>Random</b><p>Leave it to the road</p></div>
      </button>`
    : '';
  const dialog = openDialog({
    label: title,
    html: `<section class="sheet solo roster-sheet z">
      <header>
        <div><h2>${title}</h2>${options.subtitle ? `<p class="sheet-note">${options.subtitle}</p>` : ''}</div>
        ${filterChips(save, ids, !options.allowRandom)}
      </header>
      <div class="sheet-body"><div class="picks${told ? ' told' : ''}">${randomTile}${ids.map((id) => `<button type="button" class="pick${id === selected ? ' sel' : ''}${save.ownedHeroes.includes(id) ? '' : ' locked'}${isGilded(save, id) ? ' gilded' : ''}" data-pick="${id}"${id === selected ? ' data-autofocus' : ''}>${told ? heroCard(save, id) : heroTile(save, id, heroDot(save, id))}</button>`).join('')}</div></div>
      <button type="button" class="sheet-close" data-close aria-label="Close">×</button>
    </section>`
  });
  const heroTiles = () => dialog.wrap.querySelectorAll<HTMLElement>('.pick:not(.pick-random)');
  bindFilter(dialog.wrap, save, heroTiles, (tile) => tile.dataset.pick as HeroId, chose);
  for (const tile of dialog.wrap.querySelectorAll<HTMLElement>('.pick')) {
    tile.addEventListener('click', () => {
      dialog.close();
      pick((tile.dataset.pick || null) as HeroId | null);
    });
  }
  dialog.wrap.querySelector('.pick.sel')?.scrollIntoView({ block: 'center' });
}
