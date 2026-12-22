// What stands behind a summon: its exact odds, the last summons made and the results of ten at once.
import { makeHero, ROSTER } from '../content';
import {
  averageHeroRate, type BannerKind, heroRank, LIMITED_FEATURED_HERO, MAX_HERO_RANK, PITY_LIMIT, PULL_COST, pullChance, type PullResult,
  type SaveState, SOFT_PITY_START, SUMMON_HISTORY
} from '../progression';
import { openDialog } from './dialogs';
import { resourceIcon } from './resources';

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
    'A summon without a hero gives 3 Materials.',
    `A hero you already have gains 1 Rank, up to ${MAX_HERO_RANK}, and gives 4 Materials.`
  ];
  openDialog({
    label: `${NAMES[banner]} Details`,
    html: `<section class="sheet solo panel z">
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
  const rows = save.summons.map(({ at, banner, heroId, duplicate, materials }) => `<li class="${heroId ? 'hero' : ''}">
    <span>${date.format(at)}</span><span>${NAMES[banner]}</span>
    <strong>${heroId ? `${heroName(heroId)}${duplicate ? `, +${materials} Materials` : ''}` : `${materials} Materials`}</strong></li>`);
  openDialog({
    label: 'Summon History',
    html: `<section class="sheet solo panel z">
      <div class="sheet-body" data-scroll tabindex="0" data-autofocus>
        <h2>Summon History</h2>
        ${rows.length ? `<ul class="history">${rows.join('')}</ul>${rows.length === SUMMON_HISTORY ? `<p class="sheet-note">Only the last ${SUMMON_HISTORY} are kept.</p>` : ''}` : '<p class="sheet-note">Nothing summoned yet.</p>'}
      </div>${CLOSE}
    </section>`
  });
}

/** Ten results at once. Heroes come first, so the good news is never buried. */
export function openResults(save: SaveState, results: readonly PullResult[]) {
  const materials = results.reduce((sum, r) => sum + r.materials, 0);
  const cells = [...results].sort((a, b) => Number(!!b.heroId) - Number(!!a.heroId)).map((r, i) => {
    if (!r.heroId) return `<li style="--i:${i}">${resourceIcon('materials', 34)}<span>+${r.materials}</span></li>`;
    const hero = makeHero(r.heroId, 0);
    return `<li class="hero" style="--i:${i}"><img src="${hero.portraitPath}" alt=""/><span>${hero.name}</span><small>${r.duplicate ? `Rank ${heroRank(save, r.heroId)}` : 'Joins You'}</small></li>`;
  });
  openDialog({
    label: 'Summoned',
    html: `<section class="sheet results panel z">
      <h2>Summoned</h2>
      <ul class="summoned">${cells.join('')}</ul>
      <footer><span class="hub-cost">${resourceIcon('materials')}+${materials} Materials</span><button type="button" class="btn" data-close data-autofocus>Continue</button></footer>
    </section>`
  });
}
