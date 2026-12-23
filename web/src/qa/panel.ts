// The QA menu: reach any screen, fight anyone, change anyone and see any summon. Development only.
import './qa.css';
import { AFFLICTIONS, VIRTUES } from '../afflictions';
import type { BattleStage } from '../BattleStage';
import { BATTLE_BACKGROUNDS, type HeroId, ROSTER } from '../content';
import { DEEPS } from '../deeps';
import { type EnemyKey, ENEMIES } from '../enemies';
import { ACTS, type CombatEngine, type RouteKind, TEST_STOPS, type TestSetup, type TestStop } from '../engine';
import { emptyGoals, recordRun } from '../goals';
import { addCrowdControl, ccThreshold } from '../keywordRules';
import { LIMITED_FEATURED_HERO, persistSave, PITY_LIMIT, type PullResult, replaceSave, type SaveState } from '../progression';
import { REWARDS } from '../rewards';
import { settings, tryPace } from '../settings';
import type { AfflictionId, Combatant, DeepId, EventId, RewardId, VirtueId } from '../types';
import { catalog } from '../ui/catalog';
import { cap, copyText, el } from '../ui/dom';
import { EVENTS } from '../ui/screens/event';
import { QA } from './mode';
import { RIFT_IDS, type RiftId } from '../audio';
import { chooseRift } from '../ui/summonRift';
import { forget, PRESETS, type Preset, presetSave, pullSet } from './saves';
import { ALL_CURIOS, defaultSetup, HERO_KEYS, heroName, readSetup, writeSetup } from './setup';

interface Game {
  engine: CombatEngine;
  stage: BattleStage;
  save: SaveState;
  hub: { open: (page: 'roster' | 'banner' | 'goals') => void; land: (results: readonly PullResult[], rift?: RiftId) => void };
  sync: () => void;
  clear: () => void;
  draw: () => void;
}

type Option = readonly [value: string, name: string];
const SCREENS = ['title', 'heroes', 'summon', 'goals', 'collections', 'modes', 'leader'] as const;
type Screen = (typeof SCREENS)[number];
const FIGHTS: readonly TestStop[] = ['skirmish', 'battle', 'elite', 'boss'];
const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;
/** Stacks a combatant can be given, with the amount one press adds. */
const STACKS = { block: 3, armor: 2, forge: 2, thorns: 2, bleed: 3, burn: 3, poison: 3, freeze: 2, stun: 2 } as const;

const options = (list: readonly Option[], value: string) =>
  list.map(([id, name]) => `<option value="${id}"${id === value ? ' selected' : ''}>${name}</option>`).join('');
const pick = (name: string, label: string, list: readonly Option[], value = '') =>
  `<label><span>${label}</span><select name="${name}">${options(list, value)}</select></label>`;
const press = (act: string, label: string, value = '') =>
  `<button type="button" data-act="${act}" data-value="${value}">${label}</button>`;
const heroes: readonly Option[] = ROSTER.map((id) => [id, heroName(id)]);
const foes: readonly Option[] = (Object.keys(ENEMIES) as EnemyKey[]).map((key) => [key, ENEMIES[key].name]);
const place = (path: string) => path.split('bg_')[1].split('.')[0].split('_').map(cap).join(' ');

/** These put something new on screen, so the menu steps aside. The rest leave it open for the next change. */
const SHOWS = ['screen', 'start', 'resolve', 'win', 'lose', 'pull', 'ten'];

let game: Game;
let setup: TestSetup = defaultSetup();
let panel: HTMLElement | null = null;
let note = '';
let scrolled = 0;

const seed = () => new URLSearchParams(window.location.search).get('seed');

function start(next: TestSetup) {
  setup = next;
  game.clear();
  game.engine.startTest(next);
}

function go(screen: Screen) {
  const { engine, hub } = game;
  game.clear();
  if (screen === 'title') engine.returnToTitle();
  else if (screen === 'collections') engine.openCollections();
  else if (screen === 'modes') engine.openModes();
  else if (screen === 'leader') engine.startNewRun();
  else hub.open(({ heroes: 'roster', summon: 'banner', goals: 'goals' } as const)[screen]);
}

/** Shows summons that land as asked. One result is shown alone; more end on the sheet of results. */
function summoned(wanted: readonly (HeroId | null)[], rift?: RiftId) {
  const { save } = game;
  const results = pullSet(save, wanted.includes(LIMITED_FEATURED_HERO) ? 'limited' : 'standard', wanted);
  persistSave(save);
  game.sync();
  go('summon');
  game.hub.land(results, rift);
}

const RIFT_NAMES: Record<RiftId, string> = { flurry: 'Flurry', slice: 'Slice', tear: 'Tear', shatter: 'Shatter', burn: 'Burn' };
const TRIAL_HEROES = ['No Hero', 'One Hero', 'Three Heroes'];

/** A strip for judging the rifts: press a name to play it, for one summon or ten, with as many heroes as asked. */
function trialStrip() {
  let ten = true;
  let heroes = 1;
  const strip = el('nav', 'qa-trial');
  strip.setAttribute('aria-label', 'Rifts');
  const render = (now?: string) => {
    strip.innerHTML = `${RIFT_IDS.map((id) => `<button type="button" data-rift="${id}" aria-pressed="${id === now}">${RIFT_NAMES[id]}</button>`).join('')}
      <i></i><button type="button" data-flip="ten">${ten ? 'Ten' : 'One'}</button><button type="button" data-flip="heroes">${TRIAL_HEROES[heroes]}</button>`;
  };
  let now: RiftId | undefined;
  strip.addEventListener('click', (e) => {
    const { rift, flip } = (e.target as Element).closest<HTMLElement>('button')?.dataset ?? {};
    if (flip === 'ten') ten = !ten;
    if (flip === 'heroes') heroes = (heroes + 1) % TRIAL_HEROES.length;
    if (rift) now = rift as RiftId;
    render(now);
    if (!now) return;
    // Real summons made between trials use the same one.
    chooseRift(now);
    const others = ROSTER.filter((id) => id !== LIMITED_FEATURED_HERO).sort(() => Math.random() - 0.5);
    const who = [[], [ROSTER[Math.floor(Math.random() * ROSTER.length)]], [others[0], LIMITED_FEATURED_HERO, others[1]]][heroes];
    summoned(ten ? Array.from({ length: 10 }, (_, i) => who[i - 4] ?? null) : [who.at(-1) ?? null], now);
  });
  strip.addEventListener('keydown', (e) => e.stopPropagation());
  render();
  document.body.append(strip);
}

/** Opens what the address asks for. False when it asks for nothing. */
export function openAddress(): boolean {
  if (!QA) return false;
  const params = new URLSearchParams(window.location.search);
  const asked = readSetup(params);
  if (asked) { start(asked); return true; }
  if (params.has('trial')) { go('summon'); trialStrip(); return true; }
  const names = params.get('reveal')?.split(',');
  if (names) {
    summoned(names.slice(0, 10).map((name) => HERO_KEYS[name.toLowerCase()] ?? null), RIFT_IDS.find((id) => id === params.get('rift')));
    return true;
  }
  const screen = SCREENS.find((s) => s === params.get('screen'));
  if (screen) go(screen);
  return !!screen;
}

// ---------- The menu ----------

function runForm(): string {
  const { stop, act, party } = setup;
  const none: Option = ['', 'None'];
  const drawn: Option = ['', 'Drawn'];
  const row = (html: string) => `<div class="qa-row">${html}</div>`;
  return [
    row(pick('stop', 'Start At', TEST_STOPS.map((s) => [s, cap(s)]), stop) + pick('act', 'Act', ACTS.map((_, i) => [String(i + 1), String(i + 1)]), String(act))),
    row([0, 1, 2].map((i) => pick(`party${i}`, i ? `Hero ${i + 1}` : 'Leader', i ? [none, ...heroes] : heroes, party[i])).join('')),
    FIGHTS.includes(stop) ? row([0, 1, 2].map((i) => pick(`foe${i}`, `Enemy ${i + 1}`, [i ? none : drawn, ...foes], setup.foes?.[i])).join('')) : '',
    FIGHTS.includes(stop) ? row(pick('place', 'Place', [drawn, ...BATTLE_BACKGROUNDS.map((p): Option => [p, place(p)])], game.stage.fixedBackdrop ?? '') + pick('deep', 'Road', [['', 'Known'], ...(Object.keys(DEEPS) as DeepId[]).map((id): Option => [id, DEEPS[id].name])], setup.deep)) : '',
    stop === 'event' ? row(pick('event', 'Event', [drawn, ...(Object.keys(EVENTS) as EventId[]).map((id): Option => [id, EVENTS[id].heading])], setup.event)) : '',
    stop === 'curio' ? row([0, 1, 2].map((i) => pick(`offer${i}`, `Curio ${i + 1}`, [i ? none : drawn, ...REWARDS.filter((r) => r.curio).map((r): Option => [r.id, r.title])], setup.offers?.[i])).join('')) : '',
    stop === 'route' ? row([0, 1].map((i) => pick(`road${i}`, `Road ${i + 1}`, [drawn, ...(['battle', 'elite', 'event', 'camp'] as const).map((r): Option => [r, cap(r)])], setup.roads?.[i])).join('')) : '',
    row(pick('health', 'Health', [['', 'Full'], ['50', 'Half'], ['20', 'Low'], ['1', '1']], setup.health?.toString()) +
      pick('sanity', 'Sanity', [['', 'Calm'], ['4', 'Frayed'], ['1', '1']], setup.sanity?.toString()) +
      `<label><span>Seed</span><input name="seed" inputmode="numeric" placeholder="Random" value="${seed()?.replace(/\D/g, '') ?? ''}"/></label>`),
    `<details><summary>Curios Held (<b>${setup.curios?.length ?? 0}</b>)</summary><div class="qa-checks">${ALL_CURIOS.map((c) =>
      `<label><input type="checkbox" name="curio" value="${c.id}"${setup.curios?.some((held) => held.id === c.id) ? ' checked' : ''}/>${c.name}</label>`).join('')}</div></details>`,
    `<div class="qa-row">${press('start', 'Start')}${press('link', 'Copy Link')}</div>`
  ].join('');
}

function readForm(form: HTMLElement): TestSetup {
  const value = (name: string) => form.querySelector<HTMLSelectElement | HTMLInputElement>(`[name="${name}"]`)?.value ?? '';
  const values = <T extends string>(name: string, count: number) => Array.from({ length: count }, (_, i) => value(`${name}${i}`)).filter(Boolean) as T[];
  const chosenFoes = values<EnemyKey>('foe', 3);
  const offers = [...new Set(values<RewardId>('offer', 3))];
  const roads = [...new Set(values<RouteKind>('road', 2))];
  const curios = [...form.querySelectorAll<HTMLInputElement>('[name="curio"]:checked')].map((box) => box.value);
  const number = (name: string) => (value(name) ? Number(value(name)) : undefined);
  return {
    stop: value('stop') as TestStop,
    act: Number(value('act')),
    party: [...new Set(values<HeroId>('party', 3))],
    ...(chosenFoes.length && { foes: chosenFoes }),
    ...(value('deep') && { deep: value('deep') as DeepId }),
    ...(value('event') && { event: value('event') as EventId }),
    ...(offers.length && { offers }),
    ...(roads.length === 2 && { roads }),
    ...(curios.length && { curios: ALL_CURIOS.filter((c) => curios.includes(c.id)) }),
    health: number('health'),
    sanity: number('sanity')
  };
}

function unitOptions(): Option[] {
  const { heroes: party, enemies, screen } = game.engine;
  return [['heroes', 'All Heroes'], ...(screen === 'battle' ? [['enemies', 'All Enemies'] as Option] : []),
    ...[...party, ...(screen === 'battle' ? enemies : [])].map((u): Option => [u.id, `${u.name}${u.id.endsWith('_b') ? ' 2' : u.id.endsWith('_c') ? ' 3' : ''}`])];
}

const html = () => `
  <header><h2>QA</h2><output class="qa-fps"></output>${press('close', 'Close')}</header>
  <p class="qa-note" role="status">${note}</p>
  <section><h3>Screens</h3><div class="qa-buttons">${SCREENS.map((s) => press('screen', cap(s), s)).join('')}</div></section>
  <section class="qa-run"><h3>Run</h3>${runForm()}</section>
  <section class="qa-live"><h3>Party and Enemies</h3>
    <div class="qa-row">${pick('unit', 'Who', unitOptions(), 'heroes')}</div>
    <div class="qa-buttons">${press('health', 'Full Health', '100')}${press('health', 'Half', '50')}${press('health', '1 Health', '0')}${press('fall', 'Fall')}
      ${press('sanity', 'Full Sanity', '10')}${press('sanity', 'Frayed', '4')}${press('ready', 'Abilities Ready')}${press('cleanse', 'Clear Statuses')}</div>
    <div class="qa-buttons">${Object.entries(STACKS).map(([id, n]) => press('stack', `+${n} ${cap(id)}`, id)).join('')}</div>
    <div class="qa-row">${pick('verdict', 'Resolve', [...VIRTUES, ...AFFLICTIONS].map((o): Option => [o.id, o.name]))}${press('resolve', 'Test')}</div>
    <div class="qa-buttons">${press('win', 'Win Battle')}${press('lose', 'Lose Battle')}</div></section>
  <section><h3>Summon Results</h3>
    <div class="qa-row">${pick('pulled', 'Hero', heroes, LIMITED_FEATURED_HERO)}${press('pull', 'New', 'new')}${press('pull', 'Again', 'again')}</div>
    <div class="qa-buttons">${press('ten', '×10, No Hero', '0')}${press('ten', '×10, One Hero', '1')}${press('ten', '×10, Three', '3')}${press('ten', '×10, All Heroes', '10')}</div></section>
  <section><h3>Progress</h3>
    <div class="qa-buttons">${Object.entries(PRESETS).map(([id, name]) => press('preset', name, id)).join('')}</div>
    <div class="qa-buttons">${press('grant', '+8,000 Opals', 'opals')}${press('grant', '+500 XP', 'xp')}${press('grant', '+50 Materials', 'materials')}
      ${press('pity', 'Next Summon Is a Hero')}${press('goals', 'Finish Goals', 'done')}${press('goals', 'Clear Goals')}</div></section>
  <section><h3>Speed</h3><div class="qa-buttons">${SPEEDS.map((s) => `<button type="button" data-act="speed" data-value="${s}" aria-pressed="${settings.speed === s}">${s}×</button>`).join('')}</div></section>`;

/** Redraws the menu in place, keeping where it was scrolled and who was chosen. */
function draw() {
  if (!panel) return;
  const scroll = panel.scrollTop;
  const chosen = ['unit', 'verdict', 'pulled'].map((name) => [name, panel!.querySelector<HTMLSelectElement>(`[name="${name}"]`)?.value] as const);
  panel.innerHTML = html();
  for (const [name, value] of chosen) {
    const select = panel.querySelector<HTMLSelectElement>(`[name="${name}"]`);
    if (select && value && [...select.options].some((o) => o.value === value)) select.value = value;
  }
  panel.scrollTop = scroll;
}

function say(text: string) {
  note = text;
  const line = panel?.querySelector('.qa-note');
  if (line) line.textContent = text;
}

/** Changes whoever is chosen, then shows it. In battle this waits for a hero's turn, so no action is cut in half. */
function change(edit: (unit: Combatant) => void) {
  const { engine } = game;
  const who = panel?.querySelector<HTMLSelectElement>('[name="unit"]')?.value ?? 'heroes';
  const done = engine.tinker(({ heroes: party, enemies }) => {
    const units = who === 'heroes' ? party : who === 'enemies' ? enemies : [...party, ...enemies].filter((u) => u.id === who);
    for (const unit of units) edit(unit);
  });
  if (!done) { say('Wait for a hero’s turn'); return; }
  if (engine.screen !== 'battle') game.draw();
}

const living = (edit: (unit: Combatant) => void) => (unit: Combatant) => { if (unit.currentHP > 0) edit(unit); };

function act(name: string, value: string) {
  const { engine, save, stage } = game;
  const field = (id: string) => panel!.querySelector<HTMLSelectElement | HTMLInputElement>(`[name="${id}"]`)!.value;
  const stored = () => { persistSave(save); game.sync(); if (engine.screen !== 'battle') game.draw(); };
  say('');
  const actions: Record<string, () => void> = {
    close: () => toggle(false),
    screen: () => go(value as Screen),
    start: () => {
      const next = readForm(panel!);
      const wanted = field('seed').replace(/\D/g, '') || null;
      const address = `${window.location.pathname}?${writeSetup(next, wanted)}`;
      // Only a fresh page can take a new seed.
      if (wanted !== seed()) { window.location.assign(address); return; }
      window.history.replaceState(null, '', address);
      stage.fixedBackdrop = panel!.querySelector<HTMLSelectElement>('[name="place"]')?.value || null;
      start(next);
    },
    link: () => {
      const address = `${window.location.origin}${window.location.pathname}?${writeSetup(readForm(panel!), field('seed').replace(/\D/g, '') || null)}`;
      void copyText(address).then((copied) => say(copied ? 'Link copied' : address));
    },
    health: () => change((u) => { u.currentHP = Math.max(1, Math.round(u.maxHP * Number(value) / 100)); }),
    fall: () => change((u) => { u.currentHP = 0; }),
    sanity: () => change(living((u) => { if (u.isHero) u.sanity = Number(value); })),
    ready: () => change(living((u) => { u.skillCooldown = 0; u.ultimateCooldown = 0; })),
    cleanse: () => change((u) => {
      for (const key of Object.keys(u.status) as (keyof Combatant['status'])[]) u.status[key] = 0;
      u.shield = 0;
      u.resolveState = 'none';
      u.affliction = undefined;
      u.virtue = undefined;
    }),
    stack: () => change(living((u) => {
      const id = value as keyof typeof STACKS;
      if (id === 'block') u.shield += STACKS.block;
      else if (id === 'freeze' || id === 'stun') u.status = addCrowdControl(u.status, id, STACKS[id], ccThreshold(u.isHero, u.maxHP, u.currentHP)).stacks;
      else u.status[id] += STACKS[id];
    })),
    resolve: () => {
      const who = field('unit');
      const hero = engine.heroes.find((h) => h.id === who) ?? engine.activeHero;
      if (!hero || !engine.isPlayerTurn) { say('Wait for a hero’s turn'); return; }
      void engine.testResolve(hero.id, field('verdict') as VirtueId | AfflictionId);
    },
    win: () => engine.endBattle(true),
    lose: () => engine.endBattle(false),
    pull: () => {
      const id = field('pulled') as HeroId;
      if (value === 'new') forget(save, id);
      else if (!save.ownedHeroes.includes(id)) save.ownedHeroes = ROSTER.filter((h) => h === id || save.ownedHeroes.includes(h));
      summoned([id]);
    },
    ten: () => {
      const count = Number(value);
      const first = ROSTER.indexOf(field('pulled') as HeroId);
      summoned(Array.from({ length: 10 }, (_, i) => (i < count ? ROSTER[(first + i) % ROSTER.length] : null)));
    },
    preset: () => {
      const unlocks = [...new Set([...catalog(save.journal).values()].map((entry) => entry.unlock))];
      if (replaceSave(presetSave(value as Preset, unlocks))) window.location.assign(`${window.location.pathname}?qa`);
    },
    grant: () => { save[value as 'opals' | 'xp' | 'materials'] += { opals: 8000, xp: 500, materials: 50 }[value as 'opals']; stored(); },
    pity: () => { save.pity = PITY_LIMIT - 1; save.limitedPity = PITY_LIMIT - 1; stored(); },
    goals: () => {
      save.goals = emptyGoals();
      if (value === 'done') for (const leader of ROSTER.slice(0, 3)) save.goals = recordRun(save.goals, { battlesWon: 3, bossesDefeated: [1, 2, 3], leader }, new Date()).record;
      stored();
    },
    speed: () => { tryPace(Number(value)); draw(); }
  };
  actions[name]?.();
  if (SHOWS.includes(name) && !note) toggle(false);
}

function toggle(open = panel?.hidden !== false) {
  if (!panel) return;
  if (!open) scrolled = panel.scrollTop;
  panel.hidden = !open;
  if (!open) return;
  draw();
  panel.scrollTop = scrolled;
  watchFrames();
}

/** Frames a second and the longest gap, while the menu is open. */
function watchFrames() {
  const times: number[] = [];
  const step = (now: number) => {
    if (!panel || panel.hidden) return;
    times.push(now);
    while (now - times[0] > 1000) times.shift();
    const worst = Math.max(...times.slice(1).map((t, i) => t - times[i]));
    const out = panel.querySelector('.qa-fps');
    if (out && times.length > 1 && Math.floor(now / 250) !== Math.floor(times[times.length - 2] / 250)) {
      out.textContent = `${times.length - 1} fps, longest ${Math.round(worst)} ms`;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function bindQa(running: Game) {
  game = running;
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Backquote' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (QA) toggle();
    else window.location.assign(`${window.location.pathname}?qa`);
  });
  if (!QA) return;

  const params = new URLSearchParams(window.location.search);
  setup = readSetup(params) ?? defaultSetup();
  const open = el('button', 'qa-open', 'QA');
  open.type = 'button';
  open.addEventListener('click', () => toggle());
  panel = el('aside', 'qa-panel');
  panel.setAttribute('aria-label', 'QA');
  panel.hidden = true;
  panel.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>('[data-act]');
    if (button) act(button.dataset.act!, button.dataset.value!);
  });
  panel.addEventListener('change', (e) => {
    if (!(e.target as Element).closest('.qa-run')) return;
    setup = readForm(panel!);
    // The rows on offer follow where the run starts.
    if ((e.target as HTMLSelectElement).name === 'stop') panel!.querySelector('.qa-run')!.innerHTML = `<h3>Run</h3>${runForm()}`;
    else panel!.querySelector('summary b')!.textContent = String(setup.curios?.length ?? 0);
  });
  // Keys pressed in the menu are not meant for the game.
  panel.addEventListener('keydown', (e) => { if (e.code !== 'Backquote') e.stopPropagation(); });
  document.body.append(open, panel);
  // `clean` leaves nothing of the menu on screen, for pictures. The ` key still opens it.
  open.hidden = params.has('clean');
  let party = '';
  game.engine.subscribe(() => {
    const now = [game.engine.screen, ...game.engine.allUnits.map((u) => u.id)].join();
    if (now === party || !panel || panel.hidden) return;
    party = now;
    const who = panel.querySelector<HTMLSelectElement>('[name="unit"]')!;
    const kept = who.value;
    who.innerHTML = options(unitOptions(), kept);
  });
  if (!['stop', 'reveal', 'screen', 'clean', 'trial'].some((key) => params.has(key))) toggle(true);
}
