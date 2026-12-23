// Heroes, Summon and Goals, three pages of the main menu: one hero beside what they can still gain, the summons,
// and how Opals are earned.
import { closedOffers, openedSince } from '../../achievements';
import { reducedMotion } from '../../settings';
import { heroFigure } from '../heroFigure';
import { sound } from '../../audio';
import { heroArt, HERO_ROLES, type HeroId, makeEnemy, makeHero, paintingStyle, ROSTER } from '../../content';
import { ACT_BOSSES } from '../../enemies';
import { PLACES } from '../../discoveries';
import { DAILY_NAME, today } from '../../daily';
import type { CombatEngine } from '../../engine';
import { CHEST_OPALS, currentGoals, FIRST_CLEAR_OPALS, type GoalProgress, goalProgress, resetsIn } from '../../goals';
import { iconSvg } from '../../icons';
import { highlightKeywords, KEYWORDS } from '../../keywords';
import {
  applyHeroProgression, type BannerKind, DAILY_PRIZE, dailyOpen, canGrow, canHoldTitle, canLevel, canRank, canUpgradeWeapon, CHARM_LEVEL, CHARMS, type CharmId, equipCharm, type Growth,
  heroLevel, heroRank, isGilded, LEVEL_COSTS, levelGrowth, levelUpHero, LIMITED_FEATURED_HERO, MAX_HERO_LEVEL, MAX_HERO_RANK,
  MAX_WEAPON_TIER, PITY_LIMIT, PROVEN_LEVEL, PULL_COST, type PullResult, pullChance, raiseRank, RANK_COSTS, rankGrowth, type SaveState, setTechnique, SIGNATURE_WEAPONS, summon, techniqueOpen, upgradeWeapon, usesTechnique, WEAPON_COSTS, weaponGrowth, weaponTier
} from '../../progression';
import { TECHNIQUES } from '../../techniques';
import { playIdle } from '../artwork';
import { play } from '../modes';
import { openingFace } from '../openings';
import { formatLines } from '../dom';
import { amount, type Resource, RESOURCES, resourceIcon } from '../resources';
import { openHistory, openOdds, openResults, reveal, tell } from '../summonSheets';

const DONE = `<span class="goal-check" role="img" aria-label="Done">${iconSvg('check', { size: 20 })}</span>`;
const ACTS = ['I', 'II', 'III'];

export type HubTab = 'roster' | 'banner' | 'goals';
type Section = 'level' | 'weapon' | 'charm' | 'skills' | 'rank';
const SECTIONS: readonly { id: Section; name: string }[] = [
  { id: 'level', name: 'Level' },
  { id: 'weapon', name: 'Weapon' },
  { id: 'charm', name: 'Charm' },
  { id: 'skills', name: 'Skills' },
  { id: 'rank', name: 'Rank' }
];

export function createHubScreen(
  engine: CombatEngine,
  host: HTMLElement,
  save: SaveState,
  onSaveChanged: () => void,
  /** Moves from one page to another in place. */
  turn: (draw: () => void) => void
) {
  let tab: HubTab = 'roster';
  let bannerKind: BannerKind = 'limited';
  let selectedHero: HeroId = save.ownedHeroes[0] ?? 'hero_duelist';
  /** The last summons, while their outcome still stands on the page. */
  let landed: readonly PullResult[] = [];
  let section: Section = 'level';
  let stopIdle: (() => void) | undefined;

  const owns = (id: HeroId) => save.ownedHeroes.includes(id);

  /** The hero as they would enter a run now. */
  function preview(id: HeroId) {
    const hero = makeHero(id, 0);
    applyHeroProgression(save, hero);
    return hero;
  }

  function renderRail(): string {
    return ROSTER.map((id) => {
      const { name, portraitPath } = makeHero(id, 0);
      const owned = owns(id);
      const sel = id === selectedHero;
      const ready = canGrow(save, id);
      return `<button type="button" class="hub-hero${ready ? ' ready' : ''}${sel ? ' sel' : ''}${owned ? '' : ' locked'}${isGilded(save, id) ? ' gilded' : ''}" data-hero="${id}" aria-pressed="${sel}" aria-label="${name}${owned ? '' : ', not yet summoned'}${ready ? ', upgrade ready' : ''}">
        <img src="${portraitPath}" alt="" draggable="false"/>
        <span class="hub-badge">${owned ? `Lv ${heroLevel(save, id)}` : iconSvg('lock', { size: 18 })}</span>
        ${ready ? '<i class="hub-dot"></i>' : ''}
      </button>`;
    }).join('');
  }

  /** Every step a hero can still climb, with those already taken lit. */
  function track(steps: readonly Growth[], reached: number, label: string): string {
    return `<ol class="hub-track">${steps.map(({ at, name, detail }) => `<li class="${at <= reached ? 'on' : at === reached + 1 ? 'next' : ''}${name ? '' : ' minor'}">
      <b aria-label="${label} ${at}${at <= reached ? ', reached' : ''}">${at}</b>
      <div>${name ? `<strong>${name}</strong>` : ''}${formatLines(detail)}</div>
    </li>`).join('')}</ol>`;
  }

  /** What each page can spend, held once in the corner where players of the genre look for it. */
  const WALLETS: Record<HubTab, readonly Resource[]> = { roster: ['xp', 'materials'], banner: ['opals'], goals: ['opals'] };
  const wallet = () => WALLETS[tab].map((key) => `<span role="img" aria-label="${amount(save[key])} ${RESOURCES[key].name}">${resourceIcon(key)}${amount(save[key])}</span>`).join('');

  /** A price, and how far off it is when the player cannot pay it yet. */
  const costLine = (resource: Resource, cost: number) => {
    const missing = cost - save[resource];
    return `<span class="hub-cost${missing > 0 ? ' short' : ''}">${resourceIcon(resource)}<span>${amount(cost)} ${RESOURCES[resource].name}${missing > 0 ? `<small>${amount(missing)} more needed</small>` : ''}</span></span>`;
  };

  /** The panel's one action. A hero not yet recruited points to Summon instead. */
  function action(id: string, label: string, cost: number, resource: Resource, maxed: boolean): string {
    if (!owns(selectedHero)) return `<footer><button type="button" class="btn" id="h-recruit">Summon</button></footer>`;
    if (maxed) return '<footer><span class="hub-max">Complete</span></footer>';
    const short = save[resource] < cost;
    return `<footer>
      ${costLine(resource, cost)}
      <button type="button" class="btn" id="${id}" ${short ? 'disabled' : ''}>${label}</button>
    </footer>`;
  }

  function levelPanel(): string {
    const lv = heroLevel(save, selectedHero);
    const maxed = lv >= MAX_HERO_LEVEL;
    const now = preview(selectedHero);
    const start = now.battleStartBonus;
    const gains = start ? (['block', 'armor', 'forge', 'thorns', 'sanity'] as const).filter((k) => start[k]).map((k) => `${start[k]} ${KEYWORDS[k].label}`) : [];
    if (start?.othersSanity) gains.push(`${start.othersSanity} Sanity to other heroes`);
    if (start?.heal) gains.push(`Restore ${start.heal} Health`);
    // The honors appear once the choices are complete, in place of the first small step.
    return `<dl class="hub-stats">
        <div><dt>${highlightKeywords('Health')}</dt><dd>${now.maxHP}</dd></div>
        <div><dt>Speed</dt><dd>${now.speed}</dd></div>
        ${gains.length ? `<div><dt>Battle Start</dt><dd>${highlightKeywords(gains.join(', '))}</dd></div>` : ''}
      </dl>
      ${track(levelGrowth(selectedHero).filter(({ at }) => lv < PROVEN_LEVEL ? at <= PROVEN_LEVEL : at > CHARM_LEVEL), lv, 'Level')}
      ${canHoldTitle(save, selectedHero)
        ? `<footer><button type="button" class="btn btn-quiet" id="h-show" aria-pressed="${save.titleHero === selectedHero}">${save.titleHero === selectedHero ? 'Leave Title Screen' : 'Show on Title Screen'}</button></footer>`
        : action('h-level', 'Level Up', LEVEL_COSTS[lv] ?? 0, 'xp', maxed)}`;
  }

  function weaponPanel(): string {
    const tier = weaponTier(save, selectedHero);
    return `<div class="hub-weapon"><img src="assets/cards/weapon_${selectedHero}.webp" alt="" draggable="false"/><h4>${SIGNATURE_WEAPONS[selectedHero]}</h4></div>
      ${track(weaponGrowth(selectedHero), tier, 'Tier')}
      ${action('h-weapon', 'Upgrade', WEAPON_COSTS[tier] ?? 0, 'materials', tier >= MAX_WEAPON_TIER)}`;
  }

  function charmPanel(): string {
    const ready = owns(selectedHero) && heroLevel(save, selectedHero) >= CHARM_LEVEL;
    const worn = ready ? save.equippedCharms[selectedHero] : undefined;
    const rows = CHARMS.map(({ id, name, detail }) => {
      const owned = save.ownedCharms.includes(id);
      const holder = ROSTER.find((h) => h !== selectedHero && save.equippedCharms[h] === id);
      const wearer = holder && makeHero(holder, 0);
      return `<button type="button" class="hub-charm${worn === id ? ' sel' : ''}" data-charm="${id}" aria-pressed="${worn === id}" ${owned && ready ? '' : 'disabled'}>
        <img class="${owned ? '' : 'grayscale'}" src="assets/cards/${id}.webp" alt="" draggable="false"/>
        <span><strong>${name}</strong>${owned ? formatLines(detail) : ''}</span>
        ${wearer ? `<img class="hub-wearer" src="${wearer.portraitPath}" alt="Worn by ${wearer.name}"/>` : ''}
      </button>`;
    }).join('');
    return `<div class="hub-charms">${rows}</div>
      ${!owns(selectedHero) ? '' : !ready ? `<p class="hub-note">A hero can wear a charm from Level ${CHARM_LEVEL}</p>`
        : CHARMS.every(({ id }) => save.ownedCharms.includes(id)) ? '' : '<p class="hub-note">More are found on runs</p>'}
      ${owns(selectedHero) ? '' : action('', '', 0, 'xp', false)}`;
  }

  function skillsPanel(): string {
    const hero = preview(selectedHero);
    return `<div class="hub-skills">${hero.abilities.map((a) => {
        const form = TECHNIQUES[selectedHero].find((t) => t.kind === a.kind)!;
        const open = techniqueOpen(save, selectedHero, form);
        const second = usesTechnique(save, selectedHero, form);
        const choice = (use: boolean, label: string) =>
          `<button type="button" class="hub-chip${use === second ? ' sel' : ''}" data-form="${a.kind}" data-second="${use}" aria-pressed="${use === second}">${label}</button>`;
        return `<article>
          <img src="${a.cardArt}" alt="" draggable="false"/>
          <div><header><strong>${a.name}</strong>${open ? `<span class="hub-forms" role="group" aria-label="${a.name}">${choice(false, 'Original')}${choice(true, form.name)}</span>` : ''}</header>
            ${formatLines(a.description)}
            ${open ? '' : `<div class="hub-later"><b>${form.gate}</b><span>${highlightKeywords(form.detail)}</span></div>`}</div>
        </article>`;
      }).join('')}</div>
      ${hero.leaderTrait ? `<div class="hub-trait"><strong>Leader: ${hero.leaderTrait.name}</strong>${formatLines(hero.leaderTrait.description)}</div>` : ''}`;
  }

  function rankPanel(): string {
    const rank = owns(selectedHero) ? heroRank(save, selectedHero) : 0;
    return `${track(rankGrowth(selectedHero), rank, 'Rank')}
      <p class="hub-note">Summoning ${makeHero(selectedHero, 0).name} again also raises Rank by 1</p>
      ${action('h-rank', 'Raise Rank', RANK_COSTS[rank] ?? 0, 'materials', rank >= MAX_HERO_RANK)}`;
  }

  const PANELS: Record<Section, () => string> = {
    level: levelPanel, weapon: weaponPanel, charm: charmPanel, skills: skillsPanel, rank: rankPanel
  };

  function renderSections(): string {
    const ready: Partial<Record<Section, boolean>> = {
      level: canLevel(save, selectedHero), weapon: canUpgradeWeapon(save, selectedHero), rank: canRank(save, selectedHero)
    };
    return SECTIONS.map(({ id, name }) => `<button type="button" data-section="${id}" aria-pressed="${id === section}"
      ${ready[id] ? `aria-label="${name}, upgrade ready"` : ''} class="${id === section ? 'on' : ''}${ready[id] ? ' ready' : ''}">${name}</button>`).join('');
  }

  function renderRoster(): string {
    const hero = makeHero(selectedHero, 0);
    const accent = `#${hero.abilities[0].accentHex.toString(16).padStart(6, '0')}`;
    return `<div class="hub-roster" style="--accent:${accent}">
      <nav class="hub-rail" aria-label="Heroes">${renderRail()}</nav>
      <div class="hub-stage${owns(selectedHero) ? '' : ' locked'}">
        <div class="hub-detail-title">
          <h3>${hero.name}</h3>
          <p>${hero.title}</p>
          <p class="hub-role">${highlightKeywords(HERO_ROLES[selectedHero])}</p>
        </div>
        <div class="hub-figure">${heroFigure(hero.spritePath, hero.name)}</div>
      </div>
      <div class="hub-side">
        <nav class="hub-sections" aria-label="${hero.name}">${renderSections()}</nav>
        <section class="hub-panel" aria-live="polite">${PANELS[section]()}</section>
      </div>
    </div>`;
  }

  /** Redraws everything around the figure, so the hero keeps moving through tabs and upgrades. */
  function refresh() {
    host.querySelector('.hub-wallet')!.innerHTML = wallet();
    host.querySelector('.hub-rail')!.innerHTML = renderRail();
    host.querySelector('.hub-sections')!.innerHTML = renderSections();
    host.querySelector('.hub-panel')!.innerHTML = PANELS[section]();
    bindRoster();
  }

  /** An upgrade is met on the hero, in the middle of the stage: what was reached, then what it gave. */
  function celebrate(title: string, growth: Growth | undefined, closed: ReturnType<typeof closedOffers>) {
    const stage = host.querySelector<HTMLElement>('.hub-stage')!;
    stage.querySelector('.hub-gain')?.remove();
    const gain = document.createElement('div');
    gain.className = 'hub-gain';
    gain.setAttribute('role', 'status');
    gain.innerHTML = `<strong>${title}</strong>${growth?.name ? `<b>${growth.name}</b>` : ''}${growth ? formatLines(growth.detail) : ''}${openedSince(save, closed).map((a) => {
      const { name, kind } = openingFace(a);
      return `<b>New ${kind}: ${name}</b>`;
    }).join('')}`;
    stage.append(gain);
    window.setTimeout(() => gain.remove(), 2600);
  }

  function grow(upgraded: boolean, worn = false) {
    if (!upgraded) return;
    if (worn) sound.playToggle();
    else sound.playGrow();
    onSaveChanged();
    refresh();
    const stage = host.querySelector<HTMLElement>('.hub-stage')!;
    stage.classList.remove('grew');
    void stage.offsetWidth;
    stage.classList.add('grew');
    host.querySelector<HTMLButtonElement>('.hub-panel footer .btn:not(:disabled)')?.focus({ preventScroll: true });
  }

  function chooseHero(id: HeroId) {
    if (id === selectedHero) return;
    sound.playTargetTick();
    selectedHero = id;
    render();
    host.querySelector<HTMLButtonElement>('.hub-hero.sel')?.focus({ preventScroll: true });
  }

  function chooseSection(id: Section) {
    sound.playTab();
    section = id;
    refresh();
    host.querySelector<HTMLButtonElement>('.hub-sections .on')?.focus({ preventScroll: true });
  }

  function bindRoster() {
    host.querySelectorAll<HTMLButtonElement>('.hub-hero').forEach((btn) => {
      btn.addEventListener('click', () => chooseHero(btn.dataset.hero as HeroId));
    });
    host.querySelectorAll<HTMLButtonElement>('[data-section]').forEach((btn) => {
      btn.addEventListener('click', () => chooseSection(btn.dataset.section as Section));
    });
    host.querySelector('#h-level')?.addEventListener('click', () => {
      if (!canLevel(save, selectedHero)) return;
      const closed = closedOffers(save);
      grow(levelUpHero(save, selectedHero));
      const lv = heroLevel(save, selectedHero);
      celebrate(`Level ${lv}`, levelGrowth(selectedHero).find((step) => step.at === lv), closed);
    });
    host.querySelector('#h-weapon')?.addEventListener('click', () => {
      if (!canUpgradeWeapon(save, selectedHero)) return;
      const closed = closedOffers(save);
      grow(upgradeWeapon(save, selectedHero));
      const tier = weaponTier(save, selectedHero);
      celebrate(`Tier ${tier}`, weaponGrowth(selectedHero).find((step) => step.at === tier), closed);
    });
    host.querySelector('#h-rank')?.addEventListener('click', () => {
      if (!canRank(save, selectedHero)) return;
      grow(raiseRank(save, selectedHero));
      const rank = heroRank(save, selectedHero);
      celebrate(`Rank ${rank}`, rankGrowth(selectedHero).find((step) => step.at === rank), closedOffers(save));
    });
    host.querySelector('#h-show')?.addEventListener('click', () => {
      save.titleHero = save.titleHero === selectedHero ? null : selectedHero;
      sound.playToggle();
      onSaveChanged();
      refresh();
      host.querySelector<HTMLButtonElement>('#h-show')?.focus({ preventScroll: true });
    });
    host.querySelector('#h-recruit')?.addEventListener('click', () => {
      sound.playTab();
      tab = 'banner';
      bannerKind = selectedHero === LIMITED_FEATURED_HERO ? 'limited' : 'standard';
      render();
    });
    host.querySelectorAll<HTMLButtonElement>('[data-form]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const { form: kind, second } = btn.dataset;
        const technique = TECHNIQUES[selectedHero].find((t) => t.kind === kind)!;
        if (!setTechnique(save, selectedHero, technique, second === 'true')) return;
        sound.playToggle();
        onSaveChanged();
        refresh();
        host.querySelector<HTMLButtonElement>(`[data-form="${kind}"][data-second="${second}"]`)?.focus({ preventScroll: true });
      });
    });
    host.querySelectorAll<HTMLButtonElement>('[data-charm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.charm as CharmId;
        // Pressing the worn charm takes it off.
        grow(equipCharm(save, selectedHero, save.equippedCharms[selectedHero] === id ? null : id), true);
        host.querySelector<HTMLButtonElement>(`[data-charm="${id}"]`)?.focus({ preventScroll: true });
      });
    });
  }

  // Up and down change hero; left and right change what is shown about them.
  window.addEventListener('keydown', (e) => {
    if (engine.screen !== 'hub' || tab !== 'roster' || e.ctrlKey || e.metaKey || e.altKey) return;
    const turn = <T,>(list: readonly T[], at: T, by: number) => list[(list.indexOf(at) + by + list.length) % list.length];
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') chooseHero(turn(ROSTER, selectedHero, e.key === 'ArrowUp' ? -1 : 1));
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') chooseSection(turn(SECTIONS.map((s) => s.id), section, e.key === 'ArrowLeft' ? -1 : 1));
    else return;
    e.preventDefault();
  });
  engine.subscribe(() => {
    if (engine.screen === 'hub') return;
    stopIdle?.();
    // Heroes is the page to come back to. Summon is opened by name.
    tab = 'roster';
  });

  /** How Opals are earned: goals that start over, and act bosses whose chests refill each week. */
  function renderGoals(): string {
    const now = new Date();
    const goals = goalProgress(save.goals, now);
    const { chests, leaders } = currentGoals(save.goals, now);
    const opals = (amount: number) => `<strong>${resourceIcon('opals', 20)}${amount}</strong>`;
    const goal = ({ id, title, opals: pays, progress, target }: GoalProgress) => {
      const done = progress >= target;
      // The leader goal shows who has already won. A single step needs no count.
      const steps = id === 'leaders'
        ? `<span class="goal-leaders" role="img" aria-label="${progress} of ${target}">${Array.from({ length: target }, (_, i) =>
            leaders[i] ? `<img src="${makeHero(leaders[i], 0).portraitPath}" alt=""/>` : '<i></i>').join('')}</span>`
        : target > 1 && !done ? `<span class="goal-count">${progress} of ${target}</span>` : '';
      return `<li${done ? ' class="on"' : ''}><span>${title}</span>${steps}${done ? DONE : opals(pays)}</li>`;
    };
    // Everything that starts over each day is listed in one place, whatever it pays.
    const wonToday = save.daily.day === today() && save.daily.rounds !== null;
    const road = dailyOpen(save) ? `<li${wonToday ? ' class="on"' : ''}><span>Win ${DAILY_NAME}</span>${wonToday ? DONE
      : `<strong>${resourceIcon('xp', 20)}${DAILY_PRIZE.xp}</strong><strong>${resourceIcon('materials', 20)}${DAILY_PRIZE.materials}</strong>`}</li>` : '';
    const group = (title: string, period: 'daily' | 'weekly') => `<section>
      <header><h3>${title}</h3><span>Starts over in ${resetsIn(period, now)}</span></header>
      <ul>${goals.filter((g) => g.period === period).map(goal).join('')}${period === 'daily' ? road : ''}</ul></section>`;
    const bosses = ACT_BOSSES.map(({ boss }, i) => {
      const act = i + 1;
      const { id, name, portraitPath } = makeEnemy(boss, 0);
      const taken = chests.includes(act);
      const first = save.clearedActs.includes(act) ? 0 : FIRST_CLEAR_OPALS;
      const met = save.journal.found.includes(id);
      return `<li class="goal-boss${taken ? ' on' : ''}${met ? '' : ' unmet'}">
        <img src="${portraitPath}" alt="${name}" draggable="false"/>
        <b>Act ${ACTS[i]}</b>
        ${taken ? DONE : opals(CHEST_OPALS[i] + first)}
      </li>`;
    }).join('');
    return `<div class="hub-goals">
      <div class="goal-lists">${group('Today', 'daily')}${group('This Week', 'weekly')}
        <p class="hub-note">Opals arrive when a run ends</p></div>
      <section class="goal-bosses"><header><h3>Act Bosses</h3><span>Each pays once a week${save.clearedActs.length < ACT_BOSSES.length ? ', more the first time' : ''}</span></header><ul>${bosses}</ul></section>
    </div>`;
  }

  const missing = () => ROSTER.filter((id) => !save.ownedHeroes.includes(id));
  /** The hero whose painting fills Summon: the featured one, or the first the player still lacks. */
  const bannerHero = () => (bannerKind === 'limited' ? LIMITED_FEATURED_HERO : missing()[0] ?? ROSTER[0]);

  function renderBanner(): string {
    const isLimited = bannerKind === 'limited';
    const featured = makeHero(LIMITED_FEATURED_HERO, 0);
    const activePity = isLimited ? save.limitedPity : save.pity;
    const rate = Math.round(pullChance(activePity) * 100);
    const within = PITY_LIMIT - activePity;
    let outcomeHtml = '';
    if (landed[0]?.banner === bannerKind) {
      const [{ hero, name, image, outcome, materials }] = tell(save, landed);
      outcomeHtml = `<div class="hub-pull-result" role="status"><img src="${image}" alt=""/>
        <div><strong>${name}${hero ? ` ${outcome}` : ''}</strong><span>${materials ? `${resourceIcon('materials')}+${materials} Materials` : hero ? hero.title : outcome}</span></div></div>`;
    }
    return `<div class="hub-banner">
      <div class="hub-banner-info">
        <div class="hub-banner-switch">
          <button type="button" class="hub-chip${isLimited ? ' sel' : ''}" data-banner="limited">Featured</button>
          <button type="button" class="hub-chip${!isLimited ? ' sel' : ''}" data-banner="standard">Standard</button>
        </div>
        <h3>${isLimited ? featured.name : 'Every Hero'}</h3>
        <p class="hub-sub">${
          isLimited
            ? save.limitedGuaranteed ? `The next hero is always ${featured.name}` : `The next hero has a 50% chance to be ${featured.name}. If not, the one after always is`
            : missing().length ? 'Heroes you do not have come first' : 'Every hero is equally likely'
        }</p>
        ${isLimited ? '' : `<div class="hub-missing">${missing().map((id) => {
          const { name, portraitPath } = makeHero(id, 0);
          return `<button type="button" data-view="${id}" aria-label="View ${name}"><img src="${portraitPath}" alt="" draggable="false"/></button>`;
        }).join('')}</div>`}
        <div class="hub-rates">
          <span>Chance of a hero <strong>${rate}%</strong></span>
          <span>${within === 1 ? 'Guaranteed <strong>next summon</strong>' : `Guaranteed within <strong>${within} summons</strong>`}</span>
        </div>
        <div class="hub-banner-actions">
          ${[1, 10].map((count) => {
            const short = save.opals < PULL_COST * count;
            return `<div><button type="button" class="btn" id="h-pull${count === 1 ? '' : count}" ${short ? 'disabled' : ''}>Summon${count === 1 ? '' : ` ×${count}`}</button>
              ${costLine('opals', PULL_COST * count)}</div>`;
          }).join('')}
        </div>
        <nav class="hub-links" aria-label="About summoning">
          ${isLimited ? `<button type="button" class="hub-chip" data-view="${LIMITED_FEATURED_HERO}">View ${featured.name}</button>` : ''}
          <button type="button" class="hub-chip" id="h-odds">Details</button>
          <button type="button" class="hub-chip" id="h-history">History</button>
          <button type="button" class="hub-chip" id="h-earn">Earn Opals</button>
        </nav>
        <div class="hub-outcome">${outcomeHtml}</div>
      </div>
    </div>`;
  }

  function render() {
    const shown = host.querySelector<HTMLElement>('.screen.hub')?.dataset.page;
    if (shown && shown !== tab) turn(draw);
    else draw();
  }

  function draw() {
    if (tab === 'goals' && !save.journal.found.includes(PLACES.hall)) {
      save.journal.found.push(PLACES.hall);
      save.journal.fresh.push(PLACES.hall);
      onSaveChanged();
    }
    stopIdle?.();
    stopIdle = undefined;
    host.innerHTML = `<div class="screen hub" data-page="${tab}">
      <div class="key" style="${paintingStyle(tab === 'banner' ? heroArt(bannerHero()) : tab === 'goals' ? PLACES.hall : PLACES.loft)}"></div>
      <div class="dark"></div>
      <div class="hub-shell z" data-tab="${tab}">
        <header class="hub-top">
          <button type="button" class="hub-tab hub-back" id="h-title">‹ Menu</button>
          <div class="hub-nav">
            <button type="button" class="hub-tab${tab === 'roster' ? ' on' : ''}" data-tab="roster">Heroes</button>
            <button type="button" class="hub-tab${tab === 'banner' ? ' on' : ''}" data-tab="banner">Summon</button>
            <button type="button" class="hub-tab${tab === 'goals' ? ' on' : ''}" data-tab="goals">Goals</button>
          </div>
          <div class="hub-wallet">${wallet()}</div>
          <button type="button" class="btn" id="h-play">${save.run ? 'Continue' : 'Play'}</button>
        </header>
        <div class="hub-body">
          ${{ roster: renderRoster, banner: renderBanner, goals: renderGoals }[tab]()}
        </div>
      </div>
    </div>`;

    host.querySelectorAll<HTMLButtonElement>('[data-tab]:is(button)').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTab();
        openTab(btn.dataset.tab as HubTab);
      });
    });
    host.querySelectorAll<HTMLButtonElement>('[data-banner]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTab();
        bannerKind = btn.dataset.banner as BannerKind;
        render();
      });
    });
    host.querySelector('#h-title')?.addEventListener('click', () => {
      sound.playTab();
      engine.returnToTitle();
    });
    host.querySelector('#h-play')?.addEventListener('click', () => {
      sound.playDepart();
      play(engine, save);
    });
    bindRoster();
    const figure = host.querySelector<HTMLImageElement>('.hub-stage .hero-frame img');
    if (figure && owns(selectedHero) && !reducedMotion()) {
      stopIdle = playIdle(figure, makeHero(selectedHero, 0).spritePath);
    }
    for (const [id, count] of [['#h-pull', 1], ['#h-pull10', 10]] as const) {
      host.querySelector(id)?.addEventListener('click', () => pull(count));
    }
    host.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => { sound.playTab(); viewHero(btn.dataset.view as HeroId); });
    });
    const link = (id: string, act: () => void) => host.querySelector(id)?.addEventListener('click', act);
    link('#h-odds', () => { sound.playModal(); openOdds(save, bannerKind); });
    link('#h-history', () => { sound.playModal(); openHistory(save); });
    link('#h-earn', () => { sound.playTab(); openTab('goals'); });
  }

  function openTab(page: HubTab) {
    tab = page;
    render();
    host.querySelector<HTMLButtonElement>('.hub-tab.on')?.focus({ preventScroll: true });
  }

  function pull(count: number) {
    const results = summon(save, bannerKind, count);
    if (!results) return;
    sound.playConfirm();
    onSaveChanged();
    land(results);
  }

  /** From Summon to everything a hero can do, before or after they join. */
  function viewHero(id: HeroId) {
    selectedHero = id;
    section = owns(id) ? 'level' : 'skills';
    openTab('roster');
  }

  /** Shows summons already in the save. One leaves its outcome on the page. Ten are gathered on a sheet. */
  function land(results: readonly PullResult[]) {
    const several = results.length > 1;
    landed = several ? [] : results;
    bannerKind = results[0].banner;
    render();
    // Where the player returns to once the reveal closes: the same button, or whatever can still be pressed.
    const back = [several ? '#h-pull10' : '#h-pull', '#h-pull', '#h-earn'].map((id) => host.querySelector<HTMLButtonElement>(`${id}:not(:disabled)`));
    back.find(Boolean)?.focus({ preventScroll: true });
    reveal(save, results, () => {
      if (several) openResults(save, results, { view: viewHero, again: save.opals >= PULL_COST * results.length ? () => pull(results.length) : undefined });
    });
  }

  function showHero(id: HeroId) {
    selectedHero = id;
    tab = 'roster';
    engine.openHub();
  }

  function open(page: HubTab) {
    tab = page;
    engine.openHub();
  }

  return { render, showHero, open, land, ready: () => ({ heroes: save.ownedHeroes.some((id) => canGrow(save, id)), summon: save.opals >= PULL_COST }) };
}
