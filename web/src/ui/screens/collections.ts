import { slideMark, travel } from '../choreography';
import { reducedMotion } from '../../settings';
import { heroFigure } from '../heroFigure';
import { RESOLVE_MS } from '../../afflictions';
import { resolveReveal } from '../resolveReveal';
import { earnAchievements } from '../../achievements';
import { sound } from '../../audio';
import { type HeroId, makeHero, painting, small } from '../../content';
import { curioArt, currentCurio } from '../../rewards';
import type { CombatEngine } from '../../engine';
import { DAILY_NAME } from '../../daily';
import { BURDENS } from '../../deeps';
import { PLACES } from '../../discoveries';
import { iconSvg } from '../../icons';
import { heroMeasurements } from '../../heroScale';
import { motionClips } from '../../motion';
import { actName } from '../../numerals';
import { persistSave, type RunRecord, type SaveState } from '../../progression';
import { bindViewer, playIdle } from '../artwork';
import { type Art, catalog, type Category, type Entry } from '../catalog';
import { copyText, el, formatLines } from '../dom';
import { glossaryHtml } from '../guide';
import { STOP_MARKS } from '../roadMap';
import { ultimateBanner } from '../overlays';

const gallery = 'All Artwork';
const past = 'Runs';
const glossary = 'Keywords';
type Tab = Category | typeof gallery | typeof past | typeof glossary;
/** Five places to look, each holding the sections that belong together. */
const groups: Record<string, readonly Tab[]> = {
  Heroes: ['Heroes', 'Abilities', 'Equipment', 'Resolve'],
  World: ['Enemies', 'Events', 'Locations', glossary],
  Curios: ['Curios'],
  Artwork: [gallery],
  Runs: [past]
};
const button = (action: string, label: string, extra = '') =>
  `<button type="button" data-action="${action}" ${extra}>${label}</button>`;
const select = (label: string, value: string, choices: string[]) =>
  `<select aria-label="${label}">${choices.map(c => `<option ${c === value ? 'selected' : ''}>${c}</option>`).join('')}</select>`;
const arrows = (index: number, count: number) => count <= 1 ? '' :
  `${button('prev', '‹', 'aria-label="Previous"')}<span>${index + 1} / ${count}</span>${button('next', '›', 'aria-label="Next"')}`;

const OUTCOMES = { victory: 'Victory', defeat: 'Defeat', retreat: 'Retreat' } as const;
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Finished runs, newest first: how each ended, who went and what they carried. */
function runHistory(runs: readonly RunRecord[], sections: string, report: boolean) {
  if (!runs.length) return `<div class="filters">${sections}</div><div class="runs"><p>Finish a run to revisit your party, curios and time here.</p></div>`;
  const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
  const wins = runs.filter((r) => r.outcome === 'victory');
  // A daily run is one act, so it would always be the fastest.
  const full = wins.filter((r) => !r.daily);
  const best = full.length ? `, fastest in ${count(Math.min(...full.map((r) => r.minutes)), 'minute')}` : '';
  const rows = runs.map((r, index) => `<li class="${r.outcome}">
    <div><b>${OUTCOMES[r.outcome]}</b><small>${r.daily ? DAILY_NAME : actName(r.act)}${r.weights ? `, with ${r.weights.map((id) => BURDENS[id].short).join(' and ')}` : ''}</small></div>
    <div class="run-party">${r.party.map((id) => { const h = makeHero(id, 0); return button(`member:${id}:${index}`, `<img src="${h.portraitPath}" alt="${h.name}" loading="lazy">`); }).join('')}</div>
    <div class="run-curios">${r.curios.map((id) => `<img src="${small(curioArt(id))}" alt="${currentCurio({ id, name: '', description: '' }).name}" loading="lazy">`).join('')}</div>
    <div class="run-when"><span>${count(r.battles, 'battle')} won in ${count(r.minutes, 'minute')}</span><small>${date.format(r.at)}</small></div>
    ${r.route?.length ? `<div class="run-trail">${r.route.map(({ kind, rounds }) => {
      const { icon, name } = STOP_MARKS[kind];
      const label = rounds ? `${name}, ${count(rounds, 'round')}` : name;
      return `<span role="img" aria-label="${label}" title="${label}">${iconSvg(icon, { size: 20 })}${rounds || ''}</span>`;
    }).join('')}</div>` : ''}
  </li>`).join('');
  return `<div class="filters">${sections}<span>${count(wins.length, 'win')} in ${count(runs.length, 'run')}${best}</span>${report ? button('report', 'Copy Last Report', 'class="run-report"') : ''}</div>
    <ul class="runs" data-scroll tabindex="0">${rows}</ul>`;
}

export function createCollections(engine: CombatEngine, host: HTMLElement, save: SaveState, showHero: (id: HeroId) => void) {
  const root = el('section', 'screen collections');
  let entries: Map<string, Entry>;
  const { journal } = save;
  let tab: Tab = 'Heroes';
  let filtering = false;
  let filter = 'All';
  let sort = 'Recently discovered';
  let override = '';
  let dev = false;
  let metadata = false;
  let missing = false;
  let replay = false;
  let animate = !reducedMotion();
  let scroll = 0;
  let focus = '';
  let history: { entry: Entry; scroll: number }[] = [];
  let viewer: { list: Art[]; index: number } | undefined;
  let zoom: ReturnType<typeof bindViewer> | undefined;
  let stopMotion: (() => void) | undefined;
  const current = () => history.at(-1)?.entry;
  const unlocked = (entry: Entry) => override ? override === 'all' : journal.found.includes(entry.unlock);
  const owner = (art: Art) => entries.get(art.owner)!;
  const illustrated = (entry: Entry) => entry.art.find(a => !a.cutIn);
  const fresh = (entry: Entry) => unlocked(entry) && (replay || (!override && journal.fresh.includes(entry.unlock)));
  const seen = (entry: Entry) => {
    if (override || replay || !fresh(entry)) return;
    journal.fresh = journal.fresh.filter(id => id !== entry.unlock);
    persistSave(save);
  };
  function rows() {
    return [...entries.values()].flatMap(entry => {
      if (tab === gallery) return entry.art.map(art => ({ entry, art, name: art.name }));
      if (entry.category !== tab || (missing && illustrated(entry))) return [];
      return [{ entry, name: entry.name, art: illustrated(entry) }];
    });
  }
  function visible() {
    const list = rows().filter(({ entry }) => filter === 'All' || unlocked(entry) === (filter === 'Unlocked'));
    if (sort === 'Recently discovered') {
      const when = new Map(journal.found.map((id, i) => [id, i]));
      list.sort((a, b) => (when.get(b.entry.unlock) ?? -1) - (when.get(a.entry.unlock) ?? -1));
    }
    if (sort === 'Name') list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'Unlocked first') list.sort((a, b) => Number(unlocked(b.entry)) - Number(unlocked(a.entry)));
    return list;
  }
  function artwork(entry: Entry, art?: Art, lazy = false) {
    // A centered boss clip can extend beyond its resting wings. Reserve the
    // same space in the still so toggling animation preserves the body size.
    const bounds = art && entry.category === 'Enemies' && motionClips.get(art.path)?.idle.bounds;
    const scale = bounds ? ` style="--still-scale:${1 + 2 * bounds.left / bounds.width}"` : '';
    const picture = art && heroMeasurements.has(art.path) ? heroFigure(art.path, '', lazy)
      : art ? `<img${scale} ${lazy ? 'loading="lazy"' : ''} src="${lazy ? small(art.path) : art.path}" alt="" draggable="false">`
      : iconSvg(entry.icon ?? 'book', { size: 80 });
    return `<span class="piece${unlocked(entry) ? '' : ' grayscale'}">${picture}</span>`;
  }
  function label(entry: Entry, name: string) {
    const lock = unlocked(entry) ? '' : `<span aria-label="Locked">${iconSvg('lock', { size: 18 })}</span>`;
    return `<span class="piece-name">${name}${lock}${fresh(entry) ? '<i aria-label="New">✦</i>' : ''}</span>`;
  }
  function tools() {
    if (!import.meta.env.DEV || new URLSearchParams(location.search).has('clean')) return '';
    return `${button('dev', override ? `QA: ${override}` : 'QA', `aria-expanded="${dev}"`)}
      ${dev ? `<aside class="qa panel">
        ${button('all', 'Unlock All')}${button('none', 'Lock All')}${button('actual', 'Use Actual Progress')}
        ${button('motion', `Animations: ${animate ? 'On' : 'Off'}`)}
        ${button('metadata', `Asset Details: ${metadata ? 'On' : 'Off'}`)}
        ${button('missing', missing ? 'Show All Entries' : 'Missing Artwork')}
        ${button('replay', 'Replay Unlocks')}
      </aside>` : ''}`;
  }
  function grid() {
    const list = visible();
    const all = rows();
    const tabs = Object.entries(groups).map(([name, held]) => button(`group:${name}`, name === 'Heroes' ? 'Company' : name, `aria-pressed="${held.includes(tab)}"`)).join('');
    const held = Object.values(groups).find(g => g.includes(tab))!;
    const sections = held.length < 2 ? '' :
      `<div class="sections">${held.map(t => button(`tab:${t}`, t, `aria-pressed="${t === tab}"`)).join('')}</div>`;
    const cards = list.map(({ entry, name, art }, i) => {
      const portrait = tab === 'Heroes' || tab === 'Enemies';
      const kind = portrait ? 'figure' : tab === 'Locations' ? 'landscape' : tab === gallery ? 'print' : '';
      const info = tab === 'Abilities' ? `<small>${entry.subtitle}</small>` : '';
      return button(`tile:${i}`, artwork(entry, art, true) + label(entry, name) + info,
        `class="tile ${kind} ${fresh(entry) ? 'discovered' : ''}"`);
    }).join('');
    const top = `<header>${button('back', '‹ Menu')}<h1>Collections</h1><div>${tools()}</div></header><nav>${tabs}</nav>`;
    if (tab === past) return top + runHistory(save.runs, sections, !!save.lastReport);
    if (tab === glossary) return `${top}<div class="filters">${sections}</div><div class="glossary" data-scroll tabindex="0">${glossaryHtml()}</div>`;
    return `${top}
      <div class="filters">${filtering ? `
        ${select('Filter', filter, ['All', 'Unlocked', 'Locked'])}
        ${select('Sort', sort, ['Recently discovered', 'Default order', 'Name', 'Unlocked first'])}`
        : `${sections}${missing ? '<strong>Missing artwork</strong>' : ''}
          <span>${all.filter(row => unlocked(row.entry)).length} of ${all.length} unlocked</span>`}
        ${button('filters', filtering ? 'Done' : filter !== 'All' ? filter : sort === 'Recently discovered' ? 'Filter &amp; Sort' : 'Sorted', `aria-expanded="${filtering}"`)}</div>
      <div class="shelves" data-tab="${tab}">${cards || '<p>No matching entries</p>'}</div>`;
  }
  function related(entry: Entry) {
    return entry.links.map(id => {
      const link = entries.get(id)!;
      return button(`entry:${id}`, artwork(link, illustrated(link), true) + label(link, link.name), 'class="related"');
    }).join('');
  }
  function siblings(entry: Entry) {
    return history.length === 1 && tab === entry.category ? visible().map(row => row.entry)
      : [...entries.values()].filter(item => item.category === entry.category);
  }
  function motionControl(art: Art | undefined) {
    if (!art || !unlocked(owner(art))) return '';
    if (art.outcome) return button('resolve', 'Replay');
    if (art.cutIn) return button('ultimate', 'Replay');
    return motionClips.has(art.path) ? button('motion', animate ? 'Still' : 'Animate') : '';
  }
  function detail(entry: Entry) {
    const list = siblings(entry);
    const art = illustrated(entry);
    const cut = entry.art.find(a => a.cutIn);
    const facts = entry.details.map(([heading, text]) => `<h3>${heading}</h3>${formatLines(text)}`).join('');
    const picture = artwork(entry, art);
    const parent = history.at(-2)?.entry.name ?? tab;
    return `<header>${button('back', `‹ ${parent}`)}<div class="pager">${arrows(list.indexOf(entry), list.length)}</div></header>
      <div class="inspection">
        <div class="exhibit">${art ? button('view', picture, 'class="enlarge" aria-label="Open artwork"') : picture}
          <div>${art ? button('view', 'View Artwork') : ''}${motionControl(art)}</div>
        </div>
        <article><div class="subtitle">${entry.subtitle}</div><h2>${label(entry, entry.name)}</h2>
          ${unlocked(entry) ? '' : `<p>${entry.source}</p>`}
          ${cut ? button('cut', 'View Cut-in') + motionControl(cut) : ''}
          <div class="links">${related(entry)}</div>${facts}
          ${unlocked(entry) ? `<h3>Source</h3>${entry.source}` : ''}
          ${entry.category === 'Heroes' ? `<p>${button('hub', 'View in Heroes')}</p>` : ''}
        </article>
      </div>`;
  }
  function fullScreen(list: Art[], index: number) {
    const art = list[index];
    return `<div class="art-view"><div class="art-surface"><div class="art-plane">${artwork(owner(art), art)}</div></div>
      <header>${button('back', '‹ Back')}<strong>${art.name}</strong>${button(`entry:${art.owner}`, 'Details')}</header>
      <footer>${button('out', '−', 'aria-label="Zoom out"')}${button('in', '+', 'aria-label="Zoom in"')}
        ${motionControl(art)}${arrows(index, list.length)}${button('hide', 'Hide controls')}</footer></div>`;
  }
  /** What is being looked at. Its own redraws stand still, and anything new arrives. */
  let looking = '';
  function render(target = '') {
    const view = viewer ? 'art' : current() ? `entry:${current()!.id}` : `tab:${tab}:${filter}:${sort}`;
    const arrives = !!looking && looking !== view;
    // A piece opens out of its tile, and goes back into it.
    const opens = arrives && looking.split(':')[0] !== view.split(':')[0];
    const chosen = root.querySelector('.art-plane .piece, .exhibit .piece') ?? (focus ? root.querySelector(`${focus} .piece`) : null);
    const from = opens ? chosen?.getBoundingClientRect() : undefined;
    const line = root.querySelector('nav [aria-pressed=true]')?.getBoundingClientRect();
    looking = view;
    stopMotion?.();
    zoom = undefined;
    const entry = current();
    const art = viewer ? viewer.list[viewer.index] : entry && illustrated(entry);
    root.innerHTML = painting(PLACES.archive, 'key') + (viewer ? fullScreen(viewer.list, viewer.index) : entry ? detail(entry) : grid());
    const shelves = root.querySelector('.shelves, .runs');
    if (shelves) shelves.scrollTop = scroll;
    root.querySelector('nav [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const article = root.querySelector('article');
    if (article) article.scrollTop = history.at(-1)!.scroll;
    const surface = root.querySelector<HTMLElement>('.art-surface');
    if (surface) zoom = bindViewer(surface, step);
    const image = root.querySelector<HTMLImageElement>('.art-plane img, .exhibit img');
    if (art && image && animate && unlocked(owner(art))) stopMotion = playIdle(image, art.path);
    if (import.meta.env.DEV && metadata) {
      for (const img of root.querySelectorAll('img')) {
        const details = el('code', 'asset-info');
        img.after(details);
        const update = () => {
          details.textContent = `${img.getAttribute('src')} (${img.naturalWidth}×${img.naturalHeight})`;
        };
        img.onload = update;
        update();
      }
      const visibleRows = visible();
      for (const tile of root.querySelectorAll<HTMLElement>('.tile')) {
        const index = Number(tile.dataset.action!.split(':')[1]);
        tile.append(el('code', '', visibleRows[index].entry.id));
      }
      if (viewer || entry) root.append(el('code', 'entry-id', art?.owner ?? entry!.id));
    }
    const control = root.querySelector<HTMLElement>(target || '[data-action=back]');
    control?.focus({ preventScroll: true });
    if (control?.classList.contains('tile')) control.scrollIntoView({ block: 'nearest' });
    root.classList.toggle('arrives', arrives && !(opens && !viewer && !entry));
    slideMark(line, root.querySelector('nav [aria-pressed=true]'));
    travel(from, root.querySelector('.art-plane .piece, .exhibit .piece') ?? control?.querySelector('.piece') ?? null);
  }
  function step(delta: number) {
    const entry = current();
    const wrap = (index: number, length: number) => (index + delta + length) % length;
    if (viewer) {
      viewer.index = wrap(viewer.index, viewer.list.length);
      if (!entry) focus = `[data-action="tile:${viewer.index}"]`;
      seen(owner(viewer.list[viewer.index]));
    } else if (entry) {
      const list = siblings(entry);
      const next = list[wrap(list.indexOf(entry), list.length)];
      history[history.length - 1] = { entry: next, scroll: 0 };
      seen(next);
      if (history.length === 1 && tab !== past) focus = `[data-action="tile:${list.indexOf(next)}"]`;
    } else return;
    const bare = root.querySelector('.bare');
    render(delta > 0 ? '[data-action=next]' : '[data-action=prev]');
    if (bare) root.querySelector('.art-view')?.classList.add('bare');
  }
  function back() {
    if (dev) dev = false;
    else if (viewer) viewer = undefined;
    else if (history.length) history.pop();
    else if (filtering) {
      filtering = false;
      return render('[data-action=filters]');
    } else {
      engine.returnToTitle();
      host.querySelector<HTMLButtonElement>('#t-collections')?.focus();
      return;
    }
    render(current() || viewer ? '' : focus);
  }
  function inspect(entry: Entry) {
    viewer = undefined;
    if (entry !== current()) history.push({ entry, scroll: 0 });
    seen(entry);
    render();
  }
  function handle(action: string) {
    const [key, value] = action.split(':');
    const entry = current();
    const article = root.querySelector('article');
    if (article) history.at(-1)!.scroll = article.scrollTop;
    const shelves = root.querySelector('.shelves, .runs');
    if (shelves) scroll = shelves.scrollTop;
    if (key === 'filters') {
      filtering = !filtering;
      return render('[data-action=filters]');
    }
    if (key === 'back') return back();
    if (key === 'next' || key === 'prev') return step(key === 'next' ? 1 : -1);
    if (key === 'in' || key === 'out') return zoom?.(key === 'in' ? 0.5 : -0.5);
    if (key === 'hide') return root.querySelector('.art-view')!.classList.add('bare');
    if (key === 'member') {
      const member = entries.get(value);
      if (!member) return;
      focus = `[data-action="${action}"]`;
      return inspect(member);
    }
    if (key === 'entry') {
      const linked = entries.get(value)!;
      if (viewer && linked === current()) return back();
      return inspect(linked);
    }
    if (key === 'hub') return showHero(entry!.id as HeroId);
    if (key === 'report') {
      const copy = root.querySelector('.run-report')!;
      return void copyText(save.lastReport).then((ok) => { copy.textContent = ok ? 'Copied' : 'Copy Failed'; });
    }
    if (key === 'resolve') {
      const art = viewer ? viewer.list[viewer.index] : entry!.art[0];
      if (!art.outcome || !unlocked(owner(art))) return;
      root.querySelector('.resolve')?.remove();
      sound.playResolveBell(art.outcome.kind === 'Virtue');
      const reveal = resolveReveal(art.outcome);
      root.append(reveal);
      window.setTimeout(() => reveal.remove(), RESOLVE_MS);
      return;
    }
    if (key === 'ultimate') {
      const cut = viewer ? viewer.list[viewer.index] : entry!.art.find(a => a.cutIn)!;
      sound.playUltimateCutIn();
      root.querySelector('.ult')?.remove();
      const banner = ultimateBanner(cut.path, owner(cut).name);
      root.append(banner);
      window.setTimeout(() => banner.remove(), 1250);
      return;
    }
    if (key === 'tile') {
      focus = `[data-action="${action}"]`;
      const list = visible();
      if (tab !== gallery) return inspect(list[Number(value)].entry);
      viewer = { list: list.map(row => row.art!), index: Number(value) };
      seen(owner(viewer.list[viewer.index]));
    }
    if (key === 'view' || key === 'cut') {
      const list = [...entry!.art];
      for (const id of entry!.links) {
        const item = entries.get(id)!;
        if (item.category === 'Abilities') list.push(...item.art);
      }
      viewer = { list, index: key === 'cut' ? list.findIndex(a => a.cutIn) : 0 };
    }
    if (key === 'tab' || key === 'group') {
      filtering = false;
      tab = key === 'tab' ? value as Tab : groups[value][0];
      scroll = 0;
      focus = '';
      dev = replay = false;
      if (tab === gallery) missing = false;
    }
    if (key === 'motion') animate = !animate;
    if (import.meta.env.DEV) {
      dev = key === 'dev' && !dev;
      if (['all', 'none', 'actual'].includes(key)) {
        override = key === 'actual' ? '' : key;
        replay = false;
        filter = 'All';
      }
      if (key === 'metadata') metadata = !metadata;
      if (key === 'missing') {
        missing = !missing;
        if (tab === gallery) tab = 'Abilities';
      }
      if (key === 'replay') {
        replay = true;
        if (override === 'none') override = 'all';
        filter = 'All';
      }
    }
    render(key === 'tab' ? '.sections [aria-pressed=true]' : key === 'group' ? 'nav [aria-pressed=true]' : key === 'motion' ? '[data-action=motion]' : '');
  }
  root.onclick = event => {
    const action = (event.target as Element).closest<HTMLElement>('[data-action]')?.dataset.action;
    if (!action) return;
    // Paintings open and close like a sheet, stepping and zooming only move the eye, and the rest turns to another page.
    const [key] = action.split(':');
    const closing = viewer && (key === 'back' || key === 'entry');
    if (['view', 'cut'].includes(key) || (key === 'tile' && tab === gallery)) sound.playModal();
    else if (closing) sound.playModalClose();
    else if (['next', 'prev', 'in', 'out'].includes(key)) sound.playTargetTick();
    else if (['motion', 'hide', 'sheet'].includes(key)) sound.playToggle();
    else if (key !== 'resolve' && key !== 'ultimate') sound.playTab();
    handle(action);
  };
  root.onchange = event => {
    const field = event.target as HTMLSelectElement;
    sound.playToggle();
    if (field.ariaLabel === 'Filter') filter = field.value;
    else sort = field.value;
    scroll = 0;
    render(`select[aria-label="${field.ariaLabel}"]`);
  };
  function keys(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target instanceof HTMLSelectElement) return;
    if (event.key === 'Escape') { if (viewer) sound.playModalClose(); else sound.playTab(); back(); }
    else if ((viewer || current()) && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) { sound.playTargetTick(); step(event.key === 'ArrowLeft' ? -1 : 1); }
    else if (viewer && ['+', '=', '-'].includes(event.key)) zoom?.(event.key === '-' ? -0.5 : 0.5);
    else if (viewer && event.key === ' ') root.querySelector('.art-view')!.classList.toggle('bare');
    else return;
    event.preventDefault();
  }
  return {
    open() {
      earnAchievements(save);
      persistSave(save);
      entries = catalog(journal, save);
      history = [];
      viewer = undefined;
      tab = 'Heroes';
      filtering = false;
      filter = 'All';
      sort = 'Recently discovered';
      override = focus = '';
      dev = metadata = missing = replay = false;
      scroll = 0;
      host.replaceChildren(root);
      window.addEventListener('keydown', keys);
      render();
    },
    stop() {
      stopMotion?.();
      window.removeEventListener('keydown', keys);
      root.replaceChildren();
    }
  };
}
