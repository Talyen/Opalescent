// What stands behind a summon: its exact odds, the last summons made, the reveal and the results of ten at once.
import { heroFigure } from './heroFigure';
import { PLACES } from '../discoveries';
import { sound } from '../audio';
import { featuredHero } from '../banners';
import { heroArt, type HeroId, makeHero, paintingFace, painting, small, SUMMONABLE, weaponArt } from '../content';
import {
  averageHeroRate, type BannerKind, COPY_TOMES, heroWaits, PITY_LIMIT, PULL_COST, pullChance, type PullResult,
  type SaveState, SIGNATURE_WEAPONS, SOFT_PITY_START, SPARE_WEAPON_TOMES, SUMMON_HISTORY, weaponGrowth
} from '../progression';
import { reducedMotion } from '../settings';
import type { Combatant } from '../types';
import { CLOSE, openDialog } from './dialogs';
import { preparePainting } from './painting';
import { amount, resourceIcon } from './resources';
import { effectLine } from './effects';
import { openRift, type Rift } from './summonRift';

const percent = (chance: number) => `${(chance * 100).toFixed(chance < 1 && chance * 100 % 1 ? 1 : 0)}%`;
const NAMES: Record<BannerKind, string> = { limited: 'Featured', standard: 'Standard' };
const heroName = (id: Parameters<typeof makeHero>[0]) => makeHero(id, 0).name;

/** Each hero's share when a hero answers. Mirrors pullStandardBanner and pullLimitedBanner. */
function shares(save: SaveState, banner: BannerKind) {
  if (banner === 'limited') {
    const featured = featuredHero();
    const others = SUMMONABLE.filter((id) => id !== featured);
    return SUMMONABLE.map((id) => {
      if (save.limitedGuaranteed) return { id, share: id === featured ? 1 : 0 };
      return { id, share: id === featured ? 0.5 : 0.5 / others.length };
    });
  }
  const missing = SUMMONABLE.filter((id) => !save.ownedHeroes.includes(id));
  const pool = missing.length ? missing : [...SUMMONABLE];
  return SUMMONABLE.map((id) => ({ id, share: pool.includes(id) ? 1 / pool.length : 0 }));
}

export function openOdds(save: SaveState, banner: BannerKind) {
  const featured = heroName(featuredHero());
  const rise = pullChance(SOFT_PITY_START) - pullChance(SOFT_PITY_START - 1);
  // Every number a player might look for has its own row. Only what a number cannot say is a sentence.
  const table = (rows: readonly (readonly [string, string])[]) => `<dl class="odds-table">${rows.map(([what, value]) => `<div><dt>${what}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
  const chances = [
    ['A hero', percent(pullChance(0))],
    [`Each summon from the ${SOFT_PITY_START}th without a hero`, `+${percent(rise)}`],
    [`The ${PITY_LIMIT}th summon without a hero`, 'Always a hero'],
    ['All of this together, on average', percent(averageHeroRate())],
    ['Otherwise, a signature weapon', 'Each equally likely']
  ] as const;
  const gains = [
    ['A new hero', 'Joins you'],
    ['A hero you have', `${COPY_TOMES} Tomes`],
    ['A weapon, even before its hero joins', '+1 Tier'],
    ['A finished weapon', `${SPARE_WEAPON_TOMES} Tomes`]
  ] as const;
  const rules = [
    banner === 'limited'
      ? save.limitedGuaranteed ? `Your next hero is guaranteed to be the hero featured when you summon. This week it is ${featured}.` : `If you miss ${featured}, your next hero is whoever is featured when you summon.`
      : 'Heroes you do not have come first. Once you have them all, each is equally likely.',
    `Summon ×10 appears at ${10 * PULL_COST} Opals. It has the same odds as ten single summons.`,
    'The featured hero changes every Monday. What you have built toward the next hero stays.',
    'Featured and Standard count toward their own guarantee. Neither count is ever lost.'
  ];
  const details = openDialog({
    label: `${NAMES[banner]} Details`,
    html: `<section class="sheet solo z">
      <div class="sheet-body" data-scroll tabindex="0" data-autofocus>
        <h2>${NAMES[banner]} Details</h2>
        <button type="button" class="hub-chip" id="h-history">Summon History</button>
        <h3 class="sheet-group">Chances</h3>
        ${table(chances)}
        <h3 class="sheet-group">What you receive</h3>
        ${table(gains)}
        <h3 class="sheet-group">Good to know</h3>
        <ul class="odds-rules">${rules.map((rule) => `<li>${rule}</li>`).join('')}</ul>
        <h3 class="sheet-group">Your next hero</h3>
        <ul class="odds-heroes">${shares(save, banner).filter(({ share }) => share > 0).sort((a, b) => b.share - a.share).map(({ id, share }) => {
          const hero = makeHero(id, 0);
          return `<li><img src="${hero.portraitPath}" alt=""/><span>${hero.name}</span><strong>${percent(share)}</strong></li>`;
        }).join('')}</ul>
      </div>${CLOSE}
    </section>`
  });
  details.wrap.querySelector('#h-history')!.addEventListener('click', () => { sound.playModal(); openHistory(save); });
}

export function openHistory(save: SaveState) {
  const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const waits = heroWaits(save.summons);
  // Where each count stands now, so nobody has to add it up from the list.
  const counts = ([['limited', save.limitedPity], ['standard', save.pity]] as const).map(([banner, since]) =>
    `<div><dt>${NAMES[banner]}</dt><dd>${PITY_LIMIT - since === 1 ? 'Next summon is a hero' : `Hero within ${PITY_LIMIT - since} summons`}</dd></div>`).join('');
  const rows = save.summons.map(({ at, banner, heroId, weapon, duplicate, tomes }, i) => `<li class="${heroId ? 'hero' : ''}">
    <span>${date.format(at)}</span><span>${NAMES[banner]}</span>
    <strong>${heroId || weapon ? `${heroId ? heroName(heroId) : SIGNATURE_WEAPONS[weapon!]}${(heroId ? duplicate : tomes) ? `, +${tomes} Tomes` : ''}` : `${tomes} Tomes`}${waits[i] ? `<small>${waits[i] === 1 ? 'First summon' : `After ${waits[i]} summons`}</small>` : ''}</strong></li>`);
  openDialog({
    label: 'Summon History',
    html: `<section class="sheet solo z">
      <div class="sheet-body" data-scroll tabindex="0" data-autofocus>
        <h2>Summon History</h2>
        <dl class="odds-table">${counts}</dl>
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
  tomes: number;
  result: PullResult;
}

export function tell(results: readonly PullResult[]): Told[] {
  return results.map((result) => {
    const { heroId, weapon, tier, duplicate, tomes } = result;
    if (heroId) {
      const hero = makeHero(heroId, 0);
      return { hero, name: hero.name, image: hero.portraitPath, outcome: duplicate ? 'Returns' : 'Joins You', tomes, result };
    }
    const id = weapon ?? SUMMONABLE[0];
    return { name: SIGNATURE_WEAPONS[id], image: weaponArt(id), outcome: tier ? `Tier ${tier}` : 'Finished', tomes, result };
  });
}
const gained = (tomes: number) => (tomes ? `<span>${resourceIcon('tomes')}+${tomes} Tomes</span>` : '');

/** The banner's own hero, then heroes met for the first time, then the rest, and weapons after them all. */
const place = ({ hero, result }: Told) =>
  (!hero ? 3 : result.featured ? 0 : result.duplicate ? 2 : 1);
const inOrder = (told: readonly Told[]) => [...told].sort((a, b) => place(a) - place(b));

/** How long a weapon among ten is shown before the next. A hero always waits for the player. */
const WEAPON_MS = 1500;
/** Presses this soon after something appears were meant for what came before. */
const SETTLE_MS = 350;

/** The player cuts a rift that opens onto the first result. Heroes come first, each cut out of the one before, then weapons. */
export function reveal(save: SaveState, results: readonly PullResult[], done: (inspect?: PullResult) => void) {
  const order = inOrder(tell(results));
  const many = order.length > 1;
  const paintings = new Map<string, HTMLImageElement>();
  const pathOf = ({ hero, image, result }: (typeof order)[number]) => (hero ? heroArt(result.heroId!) : image);
  /** Decodes what a result shows while the one before it stands, or its painting would drop frames as it appears. */
  const prepare = (i: number) => {
    if (!order[i]) return;
    void preparePainting(pathOf(order[i]));
    if (!order[i].hero) void preparePainting(small(order[i].image));
  };
  for (const told of order) {
    const path = pathOf(told);
    if (paintings.has(path)) continue;
    const painting = new Image();
    painting.src = path;
    paintings.set(path, painting);
  }
  prepare(0);
  let at = 0;
  let shown = performance.now();
  let timer = 0;
  let finished = false;
  /** The skin still covers the result at `at`. */
  let cutting = true;
  let rift: Rift | undefined;

  const finish = (inspect?: PullResult) => {
    if (finished) return;
    finished = true;
    if (!many) sound.playModalClose();
    dialog.close();
    done(inspect);
  };
  const dialog = openDialog({
    label: 'Summoning',
    back: () => { skip(); return true; },
    onClose: () => { window.clearTimeout(timer); rift?.stop(); sound.endSummon(); },
    html: `<section class="summoning gathering waiting">
      <div class="reveal" aria-live="polite"></div>
      <canvas aria-hidden="true"></canvas>
      <footer class="z"><button type="button" class="btn" id="summon-next">Continue</button><button type="button" class="btn btn-quiet" id="summon-weapon" hidden>View Weapon</button><button type="button" class="btn btn-quiet" id="summon-skip" data-autofocus>Skip</button></footer>
    </section>`
  });
  const { wrap } = dialog;
  const section = wrap.querySelector<HTMLElement>('.summoning')!;
  const stage = wrap.querySelector<HTMLElement>('.reveal')!;
  const nextKey = wrap.querySelector<HTMLButtonElement>('#summon-next')!;
  const skipKey = wrap.querySelector<HTMLButtonElement>('#summon-skip')!;

  /** Puts a result on the page, whether or not the skin still covers it. */
  function build(i: number) {
    window.clearTimeout(timer);
    at = i;
    prepare(i + 1);
    const now = order[i];
    if (now.hero) {
      stage.className = 'reveal of-hero';
      const returning = now.result.duplicate;
      const arrival = returning
        ? `${painting(PLACES.gate, 'reveal-art')}<div class="road-company">${heroFigure(now.hero.spritePath)}</div>`
        : painting(heroArt(now.result.heroId!), 'reveal-art');
      stage.innerHTML = `${arrival}
        <div class="reveal-words z"><h2>${now.name}</h2><p>${now.hero.title}</p>
          <p class="reveal-gain">${now.outcome}${gained(now.tomes)}</p></div>`;
      return;
    }
    const owner = now.result.weapon ?? SUMMONABLE[0];
    const step = weaponGrowth(owner).find((growth) => growth.at === now.result.tier);
    stage.className = 'reveal of-weapon';
    stage.innerHTML = `${painting(small(now.image), 'reveal-haze')}
      ${painting(now.image, 'reveal-weapon')}
      <div class="reveal-words z"><h2>${now.name}</h2><p>${save.ownedHeroes.includes(owner) ? `${heroName(owner)}’s weapon` : `Waits for ${heroName(owner)}`}</p>
        <p class="reveal-gain">${!save.ownedHeroes.includes(owner) ? `<img class="waiting-owner" src="${makeHero(owner, 0).portraitPath}" alt=""/>` : ''}${step ? `${now.outcome}<span>${effectLine(step.detail)}</span>` : gained(now.tomes)}</p></div>`;
  }

  /** The result stands clear and says who or what it is. One the rift opened onto has already made its entrance. */
  function land(torn = false) {
    const now = order[at];
    cutting = false;
    shown = performance.now();
    rift?.halt();
    section.classList.remove('gathering', 'waiting', 'opening');
    section.classList.toggle('torn', torn);
    wrap.setAttribute('aria-label', now.name);
    if (!now.hero) {
      sound.playSummon('weapon');
      if (many && !reducedMotion()) timer = window.setTimeout(() => show(at + 1), WEAPON_MS);
    }
    skipKey.hidden = at === order.length - 1;
    wrap.querySelector<HTMLButtonElement>('#summon-weapon')!.hidden = many || !now.result.weapon;
    nextKey.focus({ preventScroll: true });
  }

  /** Shows a result at once. */
  function show(i: number) {
    if (!order[i]) { finish(); return; }
    sound.endSummon();
    if (i !== at || !stage.firstChild) build(i);
    if (order[i].hero) sound.playSummon('reveal');
    land();
  }

  /** On to the next result. A hero's painting is cut open onto what follows it. */
  function next() {
    const last = order[at];
    const art = last.hero && !last.result.duplicate ? paintings.get(heroArt(last.result.heroId!)) : undefined;
    if (!order[at + 1] || !rift || !art?.naturalWidth || reducedMotion()) { show(at + 1); return; }
    cutting = true;
    shown = performance.now();
    sound.endSummon();
    rift.turn({ image: art, face: paintingFace(last.result.heroId!) }, !!order[at + 1].hero);
  }

  /** Straight to the next hero, or past everything when none is left. */
  function skip() {
    const hero = order.findIndex((r, i) => (cutting ? i >= at : i > at) && r.hero);
    if (hero >= 0) show(hero);
    else if (cutting && !many) show(0);
    else finish();
  }
  const settled = () => performance.now() - shown > SETTLE_MS;
  let from: [number, number] | undefined;
  section.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; });
  section.addEventListener('click', (e) => {
    const skips = (e.target as Element).closest('#summon-skip');
    // The keyboard rests on Skip, so its presses cut too. Escape still skips.
    const keyed = e.detail === 0;
    if (cutting && rift && (keyed || !skips)) {
      const middle: [number, number] = [innerWidth / 2, innerHeight / 2];
      const [x, y] = keyed ? middle : from ?? middle;
      const [x2, y2] = keyed ? middle : [e.clientX, e.clientY];
      if (rift.press(x, y, x2, y2)) { shown = performance.now(); return; }
    }
    // Aiming at Skip is always meant. A key held since Summon is not.
    if (skips ? !(e.detail || settled()) : !settled()) return;
    if ((e.target as Element).closest('#summon-weapon')) finish(order[at].result);
    else if (skips) skip();
    else if (cutting) show(at);
    else next();
  });

  if (reducedMotion()) { show(0); return; }
  let first = true;
  rift = openRift(wrap.querySelector('canvas')!, {
    hear: (cue, rate) => {
      // A weapon gets its own draw on landing. Reserve the glass bloom for a hero.
      if (cue !== 'reveal' || order[at].hero) sound.playSummon(cue, rate);
    },
    covered() {
      build(first ? 0 : at + 1);
      first = false;
      section.classList.remove('waiting');
      section.classList.add('gathering');
    },
    opening: () => section.classList.add('opening'),
    done: () => land(true)
  });
  if (!rift) { show(0); return; }
  // Heroes cut last, so the light turns opal as the skin gives way.
  rift.begin(order.map((r) => ({ hero: !!r.hero })).reverse());
}

/** Everything ten summons brought, heroes first. */
export function openResults(results: readonly PullResult[], then: { view: (id: HeroId) => void; /** Missing when it cannot be paid for. */ again?: () => void }) {
  sound.playModal();
  const tomes = results.reduce((sum, r) => sum + r.tomes, 0);
  const told = tell(results);
  const cards = inOrder(told).map(({ hero, name, image, outcome, result }, i) => {
    const face = `<img src="${small(image)}" alt=""/><span>${name}</span><small>${outcome}</small>`;
    return `<li class="${hero ? 'hero' : 'weapon'}" style="--i:${i}">${hero ? `<button type="button" data-view="${result.heroId}">${face}</button>` : face}</li>`;
  });
  const dialog = openDialog({
    label: 'Summoned',
    html: `<section class="sheet results z">
      <h2>Summoned</h2>
      <ul class="summoned">${cards.join('')}</ul>
      <footer>${tomes ? `<span class="hub-cost">${resourceIcon('tomes')}+${tomes} Tomes</span>` : ''}
        <div>${then.again ? `<span class="hub-cost">${resourceIcon('opals')}${amount(PULL_COST * results.length)}</span><button type="button" class="btn btn-quiet" id="summon-again">Summon ×${results.length} Again</button>` : ''}
        <button type="button" class="btn" data-close data-autofocus>Continue</button></div></footer>
    </section>`
  });
  dialog.wrap.querySelector('#summon-again')?.addEventListener('click', () => { dialog.close(); then.again!(); });
  for (const card of dialog.wrap.querySelectorAll<HTMLButtonElement>('[data-view]')) {
    card.addEventListener('click', () => { sound.playTab(); dialog.close(); then.view(card.dataset.view as HeroId); });
  }
}
