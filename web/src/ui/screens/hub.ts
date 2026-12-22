// Heroes and Summon, two pages of the main menu: one hero beside what they can still gain, and the summons.
import { heroFigure } from '../heroFigure';
import { sound } from '../../audio';
import { HERO_ROLES, type HeroId, makeHero, ROSTER } from '../../content';
import type { CombatEngine } from '../../engine';
import { CHEST_OPALS, currentGoals, goalProgress } from '../../goals';
import { type IconName, iconSvg } from '../../icons';
import { highlightKeywords, KEYWORDS } from '../../keywords';
import {
  applyHeroProgression, canLevel, canUpgradeWeapon, CHARMS, type CharmId, equipCharm, type Growth, HERO_MILESTONES,
  heroLevel, heroRank, LEVEL_COSTS, levelGrowth, levelUpHero, LIMITED_FEATURED_HERO, MAX_HERO_LEVEL, MAX_HERO_RANK,
  MAX_WEAPON_TIER, milestoneUnlocked, PITY_LIMIT, PULL_COST, type PullResult, pullChance, pullLimitedBanner,
  pullStandardBanner, rankGrowth, type SaveState, SIGNATURE_WEAPONS, upgradeWeapon, WEAPON_COSTS, weaponGrowth, weaponTier
} from '../../progression';
import { playIdle } from '../artwork';
import { formatLines } from '../dom';
import { type Resource, RESOURCES, resourceIcon } from '../resources';

const DONE = `<span role="img" aria-label="Done">${iconSvg('check')}</span>`;

export type HubTab = 'roster' | 'banner';
type BannerKind = 'limited' | 'standard';
type Section = 'level' | 'weapon' | 'charm' | 'skills' | 'rank';
const SECTIONS: readonly { id: Section; name: string; icon: IconName; tone: string }[] = [
  { id: 'level', name: 'Level', icon: 'arrowUp', tone: 'var(--sapphire)' },
  { id: 'weapon', name: 'Weapon', icon: 'swords', tone: 'var(--copper)' },
  { id: 'charm', name: 'Charm', icon: 'medal', tone: 'var(--jade)' },
  { id: 'skills', name: 'Skills', icon: 'zap', tone: 'var(--ruby)' },
  { id: 'rank', name: 'Rank', icon: 'crown', tone: 'var(--gold-base)' }
];

export function createHubScreen(
  engine: CombatEngine,
  host: HTMLElement,
  save: SaveState,
  onSaveChanged: () => void
) {
  let tab: HubTab = 'roster';
  let bannerKind: BannerKind = 'limited';
  let selectedHero: HeroId = save.ownedHeroes[0] ?? 'hero_duelist';
  let lastPull: PullResult | null = null;
  let section: Section = 'level';
  let stopIdle: (() => void) | undefined;

  const owns = (id: HeroId) => save.ownedHeroes.includes(id);
  const canGrow = (id: HeroId) => canLevel(save, id) || canUpgradeWeapon(save, id);

  /** The hero as they would enter a run now, or after the shown upgrade. */
  function preview(id: HeroId, change?: Partial<Pick<SaveState, 'heroLevels' | 'weaponTiers'>>) {
    const hero = makeHero(id, 0);
    applyHeroProgression({ ...save, ...change }, hero);
    return hero;
  }

  function renderRail(): string {
    return ROSTER.map((id) => {
      const { name, portraitPath } = makeHero(id, 0);
      const owned = owns(id);
      const sel = id === selectedHero;
      return `<button type="button" class="hub-hero${sel ? ' sel' : ''}${owned ? '' : ' locked'}" data-hero="${id}" aria-pressed="${sel}" aria-label="${name}${owned ? '' : ', not yet summoned'}">
        <img src="${portraitPath}" alt="" draggable="false"/>
        <span class="hub-badge">${owned ? `Lv ${heroLevel(save, id)}` : iconSvg('lock', { size: 18 })}</span>
        ${canGrow(id) ? '<i class="hub-dot" role="img" aria-label="Upgrade ready"></i>' : ''}
      </button>`;
    }).join('');
  }

  /** Every step a hero can still climb, with those already taken lit. */
  function track(steps: readonly Growth[], reached: number, label: string): string {
    return `<ol class="hub-track">${steps.map(({ at, name, detail }) => `<li class="${at <= reached ? 'on' : at === reached + 1 ? 'next' : ''}">
      <b aria-label="${label} ${at}${at <= reached ? ', reached' : ''}">${at}</b>
      <div>${name ? `<strong>${name}</strong>` : ''}${formatLines(detail)}</div>
    </li>`).join('')}</ol>`;
  }

  function pips(reached: number, total: number) {
    return `<span class="hub-pips" role="img" aria-label="${reached} of ${total}">${Array.from({ length: total }, (_, i) => `<i class="${i < reached ? 'on' : ''}"></i>`).join('')}</span>`;
  }

  /** The tab already names the panel, so only a signature weapon adds a name of its own. */
  function heading(reached: number, total: number, name = '') {
    return `<header class="hub-panel-hd">${name ? `<h4>${name}</h4>` : ''}${pips(reached, total)}</header>`;
  }

  /** What the player holds against what this costs, shown only where it can be spent. */
  const costLine = (resource: Resource, cost: number) =>
    `${resourceIcon(resource)}${save[resource]} / ${cost} ${RESOURCES[resource].name}`;

  /** The panel's one action. A hero not yet recruited points to Summon instead. */
  function action(id: string, label: string, cost: number, resource: Resource, maxed: boolean): string {
    if (!owns(selectedHero)) return `<footer><button type="button" class="btn" id="h-recruit">Summon</button></footer>`;
    if (maxed) return '<footer><span class="hub-max">Complete</span></footer>';
    const short = save[resource] < cost;
    return `<footer>
      <span class="hub-cost${short ? ' short' : ''}">${costLine(resource, cost)}</span>
      <button type="button" class="btn" id="${id}" ${short ? 'disabled' : ''}>${label}</button>
    </footer>`;
  }

  function levelPanel(): string {
    const lv = heroLevel(save, selectedHero);
    const maxed = lv >= MAX_HERO_LEVEL;
    const now = preview(selectedHero);
    const next = preview(selectedHero, { heroLevels: { ...save.heroLevels, [selectedHero]: Math.min(MAX_HERO_LEVEL, lv + 1) } });
    const grows = owns(selectedHero) && next.maxHP > now.maxHP;
    const start = now.battleStartBonus;
    const gains = start ? (['block', 'armor', 'forge', 'thorns', 'sanity'] as const).filter((k) => start[k]).map((k) => `${start[k]} ${KEYWORDS[k].label}`) : [];
    if (start?.othersSanity) gains.push(`${start.othersSanity} Sanity to other heroes`);
    if (start?.heal) gains.push(`Restore ${start.heal} Health`);
    return `${heading(lv, MAX_HERO_LEVEL)}
      <dl class="hub-stats">
        <div><dt>${highlightKeywords('Health')}</dt><dd>${now.maxHP}${grows ? `<em>${next.maxHP}</em>` : ''}</dd></div>
        <div><dt>Speed</dt><dd>${now.speed}</dd></div>
        ${gains.length ? `<div><dt>Battle Start</dt><dd>${highlightKeywords(gains.join(', '))}</dd></div>` : ''}
      </dl>
      ${track(levelGrowth(selectedHero), lv, 'Level')}
      ${action('h-level', 'Level Up', LEVEL_COSTS[lv] ?? 0, 'xp', maxed)}`;
  }

  function weaponPanel(): string {
    const tier = weaponTier(save, selectedHero);
    return `${heading(tier, MAX_WEAPON_TIER, SIGNATURE_WEAPONS[selectedHero])}
      <div class="hub-weapon"><img src="assets/cards/weapon_${selectedHero}.webp" alt="" draggable="false"/></div>
      ${track(weaponGrowth(selectedHero), tier, 'Tier')}
      ${action('h-weapon', 'Upgrade', WEAPON_COSTS[tier] ?? 0, 'materials', tier >= MAX_WEAPON_TIER)}`;
  }

  function charmPanel(): string {
    const worn = save.equippedCharms[selectedHero];
    const rows = CHARMS.map(({ id, name, detail }) => {
      const owned = save.ownedCharms.includes(id);
      const holder = ROSTER.find((h) => h !== selectedHero && save.equippedCharms[h] === id);
      const wearer = holder && makeHero(holder, 0);
      return `<button type="button" class="hub-charm${worn === id ? ' sel' : ''}" data-charm="${id}" aria-pressed="${worn === id}" ${owned && owns(selectedHero) ? '' : 'disabled'}>
        <img class="${owned ? '' : 'grayscale'}" src="assets/cards/${id}.webp" alt="" draggable="false"/>
        <span><strong>${name}</strong>${owned ? formatLines(detail) : ''}</span>
        ${wearer ? `<img class="hub-wearer" src="${wearer.portraitPath}" alt="Worn by ${wearer.name}"/>` : ''}
      </button>`;
    }).join('');
    return `<div class="hub-charms">${rows}</div>
      ${!owns(selectedHero) || CHARMS.every(({ id }) => save.ownedCharms.includes(id)) ? '' : '<p class="hub-note">More are found on runs</p>'}
      ${owns(selectedHero) ? '' : action('', '', 0, 'xp', false)}`;
  }

  function skillsPanel(): string {
    const hero = preview(selectedHero);
    const gates = { basic: 'Lv 3', skill: 'Lv 5', ultimate: 'Rank 2' } as const;
    return `<div class="hub-skills">${hero.abilities.map((a) => {
        const upgrade = HERO_MILESTONES[selectedHero].find((m) => m.gate === gates[a.kind])!;
        const locked = !milestoneUnlocked(save, selectedHero, upgrade.gate);
        return `<article>
          <img src="${a.cardArt}" alt="" draggable="false"/>
          <div><strong>${a.name}</strong>${formatLines(a.description)}
            ${locked ? `<div class="hub-later"><b>${upgrade.gate}</b><span>${highlightKeywords(upgrade.detail)}</span></div>` : ''}</div>
        </article>`;
      }).join('')}</div>
      ${hero.leaderTrait ? `<div class="hub-trait"><strong>Leader: ${hero.leaderTrait.name}</strong>${formatLines(hero.leaderTrait.description)}</div>` : ''}`;
  }

  function rankPanel(): string {
    const rank = owns(selectedHero) ? heroRank(save, selectedHero) : 0;
    return `${heading(rank, MAX_HERO_RANK)}
      ${track(rankGrowth(selectedHero), rank, 'Rank')}
      <p class="hub-note">Summoning ${makeHero(selectedHero, 0).name} again raises Rank by 1</p>
      ${owns(selectedHero) ? '' : action('', '', 0, 'xp', false)}`;
  }

  const PANELS: Record<Section, () => string> = {
    level: levelPanel, weapon: weaponPanel, charm: charmPanel, skills: skillsPanel, rank: rankPanel
  };

  function renderSections(): string {
    const ready: Partial<Record<Section, boolean>> = {
      level: canLevel(save, selectedHero), weapon: canUpgradeWeapon(save, selectedHero)
    };
    return SECTIONS.map(({ id, icon, name, tone }) => `<button type="button" data-section="${id}" aria-pressed="${id === section}" class="${id === section ? 'on' : ''}">
      ${iconSvg(icon, { size: 22, color: tone })}${name}${ready[id] ? '<i class="hub-dot" role="img" aria-label="Upgrade ready"></i>' : ''}</button>`).join('');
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
    host.querySelector('.hub-rail')!.innerHTML = renderRail();
    host.querySelector('.hub-sections')!.innerHTML = renderSections();
    host.querySelector('.hub-panel')!.innerHTML = PANELS[section]();
    bindRoster();
  }

  function grow(upgraded: boolean) {
    if (!upgraded) return;
    sound.playConfirm();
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
    sound.playTargetTick();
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
    host.querySelector('#h-level')?.addEventListener('click', () => grow(levelUpHero(save, selectedHero)));
    host.querySelector('#h-weapon')?.addEventListener('click', () => grow(upgradeWeapon(save, selectedHero)));
    host.querySelector('#h-recruit')?.addEventListener('click', () => {
      sound.playConfirm();
      tab = 'banner';
      bannerKind = selectedHero === LIMITED_FEATURED_HERO ? 'limited' : 'standard';
      render();
    });
    host.querySelectorAll<HTMLButtonElement>('[data-charm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.charm as CharmId;
        // Pressing the worn charm takes it off.
        grow(equipCharm(save, selectedHero, save.equippedCharms[selectedHero] === id ? null : id));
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

  /** How Opals are earned: goals with what is left to do, and the chests still holding Opals this week. */
  function renderGoals(): string {
    const now = new Date();
    const rows = goalProgress(save.goals, now).map((g) => {
      const done = g.progress >= g.target;
      return `<li${done ? ' class="on"' : ''}>
        <span>${g.title}</span>
        <span class="hub-goal-count">${done ? DONE : `${g.progress} / ${g.target}`}</span>
        <strong>+${g.opals}</strong>
      </li>`;
    });
    const chests = currentGoals(save.goals, now).chests;
    const full = chests.length >= CHEST_OPALS.length;
    const left = CHEST_OPALS.reduce<number>((sum, opals, i) => sum + (chests.includes(i + 1) ? 0 : opals), 0);
    const [battles, boss, leaders] = rows;
    return `<div class="hub-goals">
      <span class="hub-label">Opals Today</span>
      <ul>${battles}${boss}</ul>
      <span class="hub-label">This Week</span>
      <ul>${leaders}
        <li${full ? ' class="on"' : ''}>
          <span>Open the act boss chests</span>
          <span class="hub-goal-count">${full ? DONE : `${chests.length} / ${CHEST_OPALS.length}`}</span>
          <strong>+${full ? CHEST_OPALS.reduce<number>((a, b) => a + b, 0) : left}</strong>
        </li>
      </ul>
    </div>`;
  }

  function renderBanner(): string {
    const isLimited = bannerKind === 'limited';
    const featured = makeHero(LIMITED_FEATURED_HERO, 0);
    const unowned = ROSTER.filter((id) => !save.ownedHeroes.includes(id));
    const showcase = isLimited
      ? `<div class="hub-banner-hero featured">${heroFigure(featured.spritePath, featured.name)}</div>`
      : (unowned.length ? unowned : ROSTER.slice(0, 3))
          .slice(0, 3)
          .map((id) => {
            const h = makeHero(id, 0);
            return `<div class="hub-banner-hero">${heroFigure(h.spritePath, h.name)}<span>${h.name}</span></div>`;
          })
          .join('');
    const activePity = isLimited ? save.limitedPity : save.pity;
    const rate = Math.round(pullChance(activePity) * 100);
    const within = PITY_LIMIT - activePity;
    let outcomeHtml = '';
    if (lastPull && lastPull.banner === bannerKind) {
      if (lastPull.heroId) {
        const h = makeHero(lastPull.heroId, 0);
        outcomeHtml = `<div class="hub-pull-result" role="status">
          <img src="${h.portraitPath}" alt="${h.name}"/>
          <div>
            <strong>${h.name} ${lastPull.duplicate ? `Rank ${heroRank(save, lastPull.heroId)}` : 'Joins You'}</strong>
            <span>${lastPull.duplicate ? `+${lastPull.materials} Materials` : `${h.title}`}</span>
          </div>
        </div>`;
      } else {
        outcomeHtml = `<div class="hub-pull-result" role="status"><strong>+${lastPull.materials} Materials</strong></div>`;
      }
    }
    return `<div class="hub-banner">
      <div class="hub-banner-art">${showcase}</div>
      <div class="hub-banner-info">
        <div class="hub-banner-switch">
          <button type="button" class="hub-chip${isLimited ? ' sel' : ''}" data-banner="limited">Featured</button>
          <button type="button" class="hub-chip${!isLimited ? ' sel' : ''}" data-banner="standard">Standard</button>
        </div>
        <h3>${isLimited ? featured.name : 'Every Hero'}</h3>
        <p class="hub-sub">${
          isLimited
            ? save.limitedGuaranteed ? `The next hero is ${featured.name}` : `Each hero has a 50% chance to be ${featured.name}. If not, the next one will be`
            : 'Heroes you do not have come first'
        }</p>
        <div class="hub-rates">
          <span>Chance of a hero <strong>${rate}%</strong></span>
          <span>${within === 1 ? 'Guaranteed <strong>next summon</strong>' : `Guaranteed within <strong>${within} summons</strong>`}</span>
        </div>
        <div class="hub-banner-actions">
          <button type="button" class="btn" id="h-pull" ${save.opals < PULL_COST ? 'disabled' : ''}>Summon</button>
          <span class="hub-cost${save.opals < PULL_COST ? ' short' : ''}">${costLine('opals', PULL_COST)}</span>
          ${outcomeHtml}
        </div>
        ${renderGoals()}
      </div>
    </div>`;
  }

  function render() {
    stopIdle?.();
    stopIdle = undefined;
    host.innerHTML = `<div class="screen hub">
      <div class="key" style="background-image:url(assets/bg/bg_shrine.webp)"></div>
      <div class="dark"></div>
      <div class="hub-shell z" data-tab="${tab}">
        <header class="hub-top">
          <button type="button" class="hub-tab hub-back" id="h-title">‹ Menu</button>
          <div class="hub-nav">
            <button type="button" class="hub-tab${tab === 'roster' ? ' on' : ''}" data-tab="roster">Heroes</button>
            <button type="button" class="hub-tab${tab === 'banner' ? ' on' : ''}" data-tab="banner">Summon</button>
          </div>
          <button type="button" class="btn" id="h-play">${save.run ? 'Continue' : 'Play'}</button>
        </header>
        <div class="hub-body">
          ${tab === 'roster' ? renderRoster() : renderBanner()}
        </div>
      </div>
    </div>`;

    host.querySelectorAll<HTMLButtonElement>('[data-tab]:is(button)').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTargetTick();
        tab = btn.dataset.tab as HubTab;
        render();
      });
    });
    host.querySelectorAll<HTMLButtonElement>('[data-banner]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTargetTick();
        bannerKind = btn.dataset.banner as BannerKind;
        render();
      });
    });
    host.querySelector('#h-title')?.addEventListener('click', () => {
      sound.playConfirm();
      engine.returnToTitle();
    });
    host.querySelector('#h-play')?.addEventListener('click', () => {
      sound.playConfirm();
      if (save.run) engine.resumeRun(save.run);
      else engine.startNewRun();
    });
    bindRoster();
    const figure = host.querySelector<HTMLImageElement>('.hub-stage .hero-frame img');
    if (figure && owns(selectedHero) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      stopIdle = playIdle(figure, makeHero(selectedHero, 0).spritePath);
    }
    host.querySelector('#h-pull')?.addEventListener('click', () => {
      const res = bannerKind === 'limited' ? pullLimitedBanner(save) : pullStandardBanner(save);
      if (res) {
        sound.playConfirm();
        lastPull = res;
        onSaveChanged();
        render();
        host.querySelector<HTMLButtonElement>('#h-pull:not(:disabled)')?.focus({ preventScroll: true });
      }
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

  return { render, showHero, open, ready: () => ({ heroes: save.ownedHeroes.some(canGrow), summon: save.opals >= PULL_COST }) };
}
