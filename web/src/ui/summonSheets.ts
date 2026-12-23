// What stands behind a summon: its exact odds, the last summons made, the reveal and the results of ten at once.
import { sound } from '../audio';
import { heroArt, makeHero, paintingStyle, ROSTER, weaponArt } from '../content';
import {
  averageHeroRate, type BannerKind, heroRank, LIMITED_FEATURED_HERO, MAX_HERO_RANK, PITY_LIMIT, PULL_COST, SPARE_COPY_MATERIALS, pullChance, type PullResult,
  type SaveState, SIGNATURE_WEAPONS, SOFT_PITY_START, SPARE_WEAPON_MATERIALS, SUMMON_HISTORY, weaponGrowth
} from '../progression';
import { reducedMotion } from '../settings';
import type { Combatant } from '../types';
import { openDialog } from './dialogs';
import { resourceIcon } from './resources';
import { dealCards } from './summonCards';
import { nextScene, playScene, type SceneId } from './summonScenes';

const CLOSE = `<button type="button" class="sheet-close" data-close aria-label="Close">×</button>`;
const percent = (chance: number) => `${(chance * 100).toFixed(chance < 1 && chance * 100 % 1 ? 1 : 0)}%`;
const NAMES: Record<BannerKind, string> = { limited: 'Featured', standard: 'Standard' };
const heroName = (id: Parameters<typeof makeHero>[0]) => makeHero(id, 0).name;

/** Each hero's share when a hero answers. Mirrors pullStandardBanner and pullLimitedBanner. */
function shares(save: SaveState, banner: BannerKind) {
  if (banner === 'limited') {
    const others = ROSTER.filter((id) => id !== LIMITED_FEATURED_HERO);
    return ROSTER.map((id) => {
      if (save.limitedGuaranteed) return { id, share: id === LIMITED_FEATURED_HERO ? 1 : 0 };
      return { id, share: id === LIMITED_FEATURED_HERO ? 0.5 : 0.5 / others.length };
    });
  }
  const missing = ROSTER.filter((id) => !save.ownedHeroes.includes(id));
  const pool = missing.length ? missing : [...ROSTER];
  return ROSTER.map((id) => ({ id, share: pool.includes(id) ? 1 / pool.length : 0 }));
}

export function openOdds(save: SaveState, banner: BannerKind) {
  const featured = heroName(LIMITED_FEATURED_HERO);
  const rise = pullChance(SOFT_PITY_START) - pullChance(SOFT_PITY_START - 1);
  const rules = [
    `Each summon costs ${PULL_COST} Opals. Ten cost ${PULL_COST * 10}, with the same odds as ten single summons.`,
    `The chance of a hero is ${percent(pullChance(0))}. From the ${SOFT_PITY_START}th summon without one it rises by ${percent(rise).replace('%', '')} percentage points each time, and the ${PITY_LIMIT}th is always a hero.`,
    `Counting the rising chance and the guarantee, ${percent(averageHeroRate())} of summons bring a hero.`,
    ...(banner === 'limited'
      ? [`A hero has a 50% chance to be ${featured}. If it is someone else, the next hero from Featured is always ${featured}.`]
      : ['While heroes are missing from your collection, only they can answer. After that, every hero is equally likely.']),
    'Featured and Standard count separately, and neither count is lost.',
    `Every other summon brings a signature weapon, each hero’s equally likely. It rises 1 Tier, even before its hero joins. A finished weapon gives ${SPARE_WEAPON_MATERIALS} Materials instead.`,
    `A hero you already have gains 1 Rank, up to ${MAX_HERO_RANK}, and gives 4 Materials. Past Rank ${MAX_HERO_RANK} it gives ${SPARE_COPY_MATERIALS}.`
  ];
  openDialog({
    label: `${NAMES[banner]} Details`,
    html: `<section class="sheet solo z">
      <div class="sheet-body" data-scroll tabindex="0" data-autofocus>
        <h2>${NAMES[banner]} Details</h2>
        <ul class="odds-rules">${rules.map((rule) => `<li>${rule}</li>`).join('')}</ul>
        <h3 class="sheet-group">Your next hero</h3>
        <ul class="odds-heroes">${shares(save, banner).map(({ id, share }) => {
          const hero = makeHero(id, 0);
          return `<li class="${share ? '' : 'none'}"><img src="${hero.portraitPath}" alt=""/><span>${hero.name}</span><strong>${percent(share)}</strong></li>`;
        }).join('')}</ul>
      </div>${CLOSE}
    </section>`
  });
}

export function openHistory(save: SaveState) {
  const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const rows = save.summons.map(({ at, banner, heroId, weapon, duplicate, materials }) => `<li class="${heroId ? 'hero' : ''}">
    <span>${date.format(at)}</span><span>${NAMES[banner]}</span>
    <strong>${heroId || weapon ? `${heroId ? heroName(heroId) : SIGNATURE_WEAPONS[weapon!]}${(heroId ? duplicate : materials) ? `, +${materials} Materials` : ''}` : `${materials} Materials`}</strong></li>`);
  openDialog({
    label: 'Summon History',
    html: `<section class="sheet solo z">
      <div class="sheet-body" data-scroll tabindex="0" data-autofocus>
        <h2>Summon History</h2>
        ${rows.length ? `<ul class="history">${rows.join('')}</ul>${rows.length === SUMMON_HISTORY ? `<p class="sheet-note">Only the last ${SUMMON_HISTORY} are kept.</p>` : ''}` : '<p class="sheet-note">Nothing summoned yet</p>'}
      </div>${CLOSE}
    </section>`
  });
}

/** One result in words and pictures, as the reveal, the results and the Summon page all tell it. */
export interface Told {
  hero?: Combatant;
  name: string;
  /** A small picture of it: a face or the weapon. */
  image: string;
  outcome: string;
  materials: number;
  result: PullResult;
}

export function tell(save: SaveState, results: readonly PullResult[]): Told[] {
  return results.map((result, i) => {
    const { heroId, weapon, tier, duplicate, materials } = result;
    if (heroId) {
      const hero = makeHero(heroId, 0);
      // The save already holds every result, so later copies of the same hero are counted back.
      const later = results.slice(i + 1).filter((r) => r.heroId === heroId).length;
      const outcome = duplicate ? `Rank ${Math.max(1, heroRank(save, heroId) - later)}` : 'Joins You';
      return { hero, name: hero.name, image: hero.portraitPath, outcome, materials, result };
    }
    const id = weapon ?? ROSTER[0];
    return { name: SIGNATURE_WEAPONS[id], image: weaponArt(id), outcome: tier ? `Tier ${tier}` : 'Finished', materials, result };
  });
}
const gained = (materials: number) => (materials ? `<span>${resourceIcon('materials')}+${materials} Materials</span>` : '');

const heroHtml = ({ hero, name, outcome, materials, result }: Told) => `<i class="reveal-stone"></i>
  <div class="reveal-art" style="${paintingStyle(heroArt(result.heroId!))}"></div>
  <div class="reveal-words z"><h2>${name}</h2><p>${hero!.title}</p>
    <p class="reveal-gain">${outcome}${gained(materials)}</p></div>`;

/** How long a weapon among ten is shown before the next. A hero always waits for the player. */
const WEAPON_MS = 1500;
/** Presses this soon after something appears were meant for what came before. */
const SETTLE_MS = 350;

/** Lights gather, the way opens, and each result is shown in turn: weapons first, heroes last. */
export function reveal(save: SaveState, results: readonly PullResult[], done: (seen: boolean) => void, scene?: SceneId) {
  const id = scene ?? nextScene();
  const told = tell(save, results);
  const order = [...told.filter((r) => !r.hero), ...told.filter((r) => r.hero)];
  const many = order.length > 1;
  let at = -1;
  let shown = performance.now();
  let timer = 0;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    if (!many) sound.playModalClose();
    dialog.close();
    // Cards leave every result face up on the table, so no sheet repeats them.
    done(!!table);
  };
  const dialog = openDialog({
    label: 'Summoning',
    back: () => { skip(); return true; },
    onClose: () => { window.clearTimeout(timer); play?.stop(); table?.stop(); },
    html: `<section class="summoning gathering">
      <canvas aria-hidden="true"></canvas>
      <div class="reveal" aria-live="polite"></div>
      <footer class="z"><button type="button" class="btn" id="summon-next">Continue</button><button type="button" class="btn-quiet" id="summon-skip" data-autofocus>Skip</button></footer>
    </section>`
  });
  const { wrap } = dialog;
  const section = wrap.querySelector<HTMLElement>('.summoning')!;
  const stage = wrap.querySelector<HTMLElement>('.reveal')!;
  const nextKey = wrap.querySelector<HTMLButtonElement>('#summon-next')!;
  const skipKey = wrap.querySelector<HTMLButtonElement>('#summon-skip')!;

  function show(i: number) {
    window.clearTimeout(timer);
    play?.stop();
    const now = order[i];
    if (!now) { finish(); return; }
    // Light still fills the screen as the first result appears.
    const first = at < 0 && section.classList.contains('gathering');
    at = i;
    shown = performance.now();
    section.classList.remove('gathering');
    wrap.setAttribute('aria-label', now.name);
    if (now.hero) {
      const alone = first ? ' alone' : '';
      stage.className = `reveal of-hero${alone}`;
      stage.innerHTML = heroHtml(now);
      sound.playResolveBell(true);
    } else {
      const id = now.result.weapon ?? ROSTER[0];
      const owner = heroName(id);
      const step = weaponGrowth(id).find((growth) => growth.at === now.result.tier);
      stage.className = 'reveal of-weapon';
      stage.innerHTML = `<div class="reveal-haze" style="background-image:url(${now.image})"></div>
        <img class="reveal-weapon" src="${now.image}" alt="" draggable="false"/>
        <div class="reveal-words z"><h2>${now.name}</h2><p>${save.ownedHeroes.includes(id) ? `${owner}’s weapon` : `Waits for ${owner}`}</p>
          <p class="reveal-gain">${step ? `${now.outcome}<span>${step.detail}</span>` : gained(now.materials)}</p></div>`;
      sound.playSummon('weapon');
      if (many && !reducedMotion()) timer = window.setTimeout(() => show(i + 1), WEAPON_MS);
    }
    if (first) stage.insertAdjacentHTML('beforeend', '<i class="reveal-flash"></i>');
    skipKey.hidden = i === order.length - 1;
    nextKey.focus({ preventScroll: true });
  }

  /** Straight to the next hero, or past everything when none is left. */
  function skip() {
    if (table) { if (meeting) meeting(); else if (table.left()) table.turnAll(); else finish(); return; }
    const hero = order.findIndex((r, i) => i > at && r.hero);
    if (hero >= 0) show(hero);
    else if (at < 0 && !many) show(0);
    else finish();
  }
  const settled = () => performance.now() - shown > SETTLE_MS;
  let from: [number, number] | undefined;
  section.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; });
  section.addEventListener('click', (e) => {
    if (table) {
      const card = (e.target as Element).closest<HTMLElement>('.deal-card');
      if (meeting) { if (settled()) meeting(); }
      else if (card) table.turn(Number(card.dataset.i));
      else if ((e.target as Element).closest('button')) skip();
      return;
    }
    const skips = (e.target as Element).closest('#summon-skip');
    // The keyboard rests on Skip, so its first press makes the cut too. Escape still skips.
    const keyed = e.detail === 0;
    if (at < 0 && play?.press && (keyed || !skips)) {
      const middle: [number, number] = [innerWidth / 2, innerHeight / 2];
      const [x, y] = keyed ? middle : from ?? middle;
      const [x2, y2] = keyed ? middle : [e.clientX, e.clientY];
      if (play.press(x, y, x2, y2)) { shown = performance.now(); return; }
    }
    // Aiming at Skip is always meant. A key held since Summon is not.
    if (skips ? e.detail || settled() : settled()) {
      if (skips) skip();
      else show(at + 1);
    }
  });

  // Every painting is fetched while the lights gather.
  for (const { hero, image, result } of order) new Image().src = hero ? heroArt(result.heroId!) : image;
  let play: ReturnType<typeof playScene> | undefined;
  /** Set while a hero turned from a card fills the screen: puts the cards back. */
  let meeting: (() => void) | undefined;
  let table: ReturnType<typeof dealCards> | undefined;
  if (id === 'cards') {
    section.classList.replace('gathering', 'dealing');
    const label = (left: number) => {
      nextKey.textContent = left ? (many ? 'Turn All' : 'Turn') : 'Continue';
      if (!left) nextKey.focus({ preventScroll: true });
    };
    skipKey.hidden = true;
    label(order.length);
    table = dealCards(stage, told, (told, then) => {
      const over = document.createElement('div');
      over.innerHTML = heroHtml(told);
      over.className = 'reveal of-hero alone';
      over.insertAdjacentHTML('beforeend', '<i class="reveal-flash"></i>');
      section.insertBefore(over, section.querySelector('footer'));
      shown = performance.now();
      sound.playResolveBell(true);
      nextKey.textContent = 'Continue';
      nextKey.focus({ preventScroll: true });
      meeting = () => { if (!many) { finish(); return; } meeting = undefined; over.remove(); shown = performance.now(); then(); };
    }, label);
    nextKey.focus({ preventScroll: true });
  } else if (reducedMotion()) show(0);
  else play = playScene(wrap.querySelector('canvas')!, id, order.map((r) => ({ hero: !!r.hero })), (cue, rate) => sound.playSummon(cue, rate), () => show(0));
}

/** Everything ten summons brought, heroes first. */
export function openResults(save: SaveState, results: readonly PullResult[]) {
  sound.playModal();
  const materials = results.reduce((sum, r) => sum + r.materials, 0);
  const told = tell(save, results);
  const cards = [...told.filter((r) => r.hero), ...told.filter((r) => !r.hero)].map(({ hero, name, image, outcome }, i) =>
    `<li class="${hero ? 'hero' : 'weapon'}" style="--i:${i}"><img src="${image}" alt=""/><span>${name}</span><small>${outcome}</small></li>`);
  openDialog({
    label: 'Summoned',
    html: `<section class="sheet results z">
      <h2>Summoned</h2>
      <ul class="summoned">${cards.join('')}</ul>
      <footer>${materials ? `<span class="hub-cost">${resourceIcon('materials')}+${materials} Materials</span>` : ''}<button type="button" class="btn" data-close data-autofocus>Continue</button></footer>
    </section>`
  });
}
