// Heroes, Summon and Goals, three pages of the main menu: one hero beside what they can still gain, the summons,
// and how Opals are earned.
import { closedOffers, openedSince } from '../../achievements';
import { reducedMotion } from '../../settings';
import { slideMark, stepAside } from '../choreography';
import { heroFigure } from '../heroFigure';
import { sound } from '../../audio';
import { featuredHero } from '../../banners';
import { heroArt, HERO_ROLES, type HeroId, MAIN_HERO, makeHero, painting, ROSTER, small, SUMMONABLE, weaponArt } from '../../content';
import { PLACES } from '../../discoveries';
import { heroDot, type HeroSection as Section, lookAtHero, lookAtSummon, menuDots, sectionDot } from '../../attention';
import { type Claim, takeClaims } from '../../claims';
import type { CombatEngine } from '../../engine';
import type { RoadItem } from '../../emberRoads';
import { iconSvg } from '../../icons';
import { BOND_STEPS, bondKey, bondLines, bondsOf } from '../../bonds';
import { QA } from '../../qa/mode';
import { earnedChapters } from '../../chronicles';
import { extractKeywordIds, highlightKeywords, KEYWORDS } from '../../keywords';
import {
  applyHeroProgression, type BannerKind, canHoldTitle, canLevel, canUpgradeWeapon, CHARM_LEVEL, charmArt, charmById, CHARMS, type CharmId, dailyOpen, equipCharm, type Growth,
  heroLevel, isGilded, LEVEL_COSTS, levelGrowth, levelUpHero, MAX_HERO_LEVEL,
  MAX_WEAPON_TIER, PITY_LIMIT, PULL_COST, type PullResult, pullChance, type SaveState, setTechnique, SIGNATURE_WEAPONS, summon, techniqueOpen, upgradeWeapon, usesTechnique, WEAPON_COSTS, weaponGrowth, weaponTier,
  setWeaponChoice, usesSecond, weaponChoiceOpen, weaponSlotAt, type WeaponSlot
} from '../../progression';
import { look, setLook } from '../../look';
import { resetsIn } from '../../goals';
import { type Technique, TECHNIQUES } from '../../techniques';
import { TRIAL_OPALS, trialPlan, trialWon } from '../../trial';
import { playIdle } from '../artwork';
import { begin, play, waitingRun } from '../modes';
import { CLOSE, dialogOpen, openDialog } from '../dialogs';
import { chooseMorrowLook } from '../opening';
import { land as landClaims, lift } from '../flight';
import { crowded, inOrder, openRoster } from '../heroPicker';
import { featTold, firstTab, type GoalTab, goalTabs, renderGoals, type Way } from './goals';
import { openingFace } from '../openings';
import { formatLines } from '../dom';
import { changeHtml, effectLine, roleMarks } from '../effects';
import { GLYPHS } from '../glyphs';
import { amount, type Resource, RESOURCES, resourceIcon } from '../resources';
import { openOdds, openResults, reveal, tell } from '../summonSheets';

export type HubTab = 'roster' | 'banner' | 'goals';
const SECTIONS: readonly { id: Section; name: string }[] = [
  { id: 'level', name: 'Level' },
  { id: 'weapon', name: 'Weapon' },
  { id: 'charm', name: 'Charm' },
  { id: 'skills', name: 'Skills' }
];

/** The last level of the first half of the path. */
const HALFWAY = 6;
/** Faces of missing heroes on Summon. Details lists the rest. */
const MISSING_SHOWN = 5;

export function createHubScreen(
  engine: CombatEngine,
  host: HTMLElement,
  save: SaveState,
  onSaveChanged: () => void,
  /** Moves from one page to another in place. */
  turn: (draw: () => void) => void,
  openRoad: (item: RoadItem) => void
) {
  let tab: HubTab = 'roster';
  let bannerKind: BannerKind = QA && new URLSearchParams(location.search).get('recruit') === 'standard' ? 'standard' : 'limited';
  /** Who Featured last showed. */
  let shownHero: HeroId | null = null;
  let selectedHero: HeroId = save.ownedHeroes[0] ?? 'hero_duelist';
  /** The last summons, while their outcome still stands on the page. */
  let landed: readonly PullResult[] = [];
  let section: Section = 'level';
  let inspectedCharm: CharmId | undefined;
  let inspectedSkill: Technique['kind'] = 'basic';
  /** The step of the path being read, when it is not the next one. */
  let stepShown: number | null = null;
  /** The achievement last pressed. */
  let featShown: string | undefined;
  let goalTab: GoalTab = 'daily';
  /** The order heroes stand in, kept while the page is open so a level gained never moves one. */
  let order: HeroId[] = [];
  let stopIdle: (() => void) | undefined;

  const owns = (id: HeroId) => save.ownedHeroes.includes(id);

  /** The hero as they would enter a run now. */
  function preview(id: HeroId) {
    const hero = makeHero(id, 0);
    applyHeroProgression(save, hero);
    return hero;
  }

  function renderRail(): string {
    return order.map((id) => {
      const { name, portraitPath } = makeHero(id, 0);
      const owned = owns(id);
      const sel = id === selectedHero;
      const dot = heroDot(save, id);
      return `<button type="button" class="hub-hero${sel ? ' sel' : ''}${owned ? '' : ' locked'}${isGilded(save, id) ? ' gilded' : ''}" data-hero="${id}" aria-pressed="${sel}" aria-label="${name}${owned ? '' : ', not yet summoned'}${dot ? ', something new' : ''}">
        <img src="${portraitPath}" alt="" draggable="false"/>
        <span class="hub-badge">${owned ? `Lv ${heroLevel(save, id)}` : iconSvg('lock', { size: 18 })}</span>
        ${dot ? '<i class="hub-dot"></i>' : ''}
      </button>`;
    }).join('');
  }

  /** What a step gives, as a picture: the ability it changes, the thing it opens or the mark of its keyword. */
  function stepFace({ at, name, detail, icon }: Growth): string {
    const picture = (src: string) => `<img src="${small(src)}" alt="" draggable="false"/>`;
    const form = TECHNIQUES[selectedHero].find((t) => t.name === name);
    if (form) return picture(makeHero(selectedHero, 0).abilities.find((a) => a.kind === form.kind)!.cardArt);
    if (icon) return iconSvg(icon, { size: 28, color: 'var(--gold-light)' });
    // The keyword it gives, rather than the one that sets it off.
    const id = extractKeywordIds(detail.split(': ').pop()!).find((word) => GLYPHS[word]);
    if (id) return iconSvg(GLYPHS[id]!, { size: 28, color: KEYWORDS[id].color });
    return picture(section === 'level' && at === CHARM_LEVEL ? charmArt(availableCharm() ?? CHARMS[0]) : weaponArt(selectedHero));
  }

  /** Plain prose lines with highlighted keywords, without micro-notation arrows. */
  const proseLines = (text: string) =>
    text.split('\n').filter(Boolean).map((line) => `<div class="tip-line">${highlightKeywords(line)}</div>`).join('');

  /** Every step a hero can climb, as a row of pictures with those already taken lit. Only the next one, or the one pressed, has words. */
  function track(steps: readonly Growth[], reached: number, label: string, pick?: (at: number) => string): string {
    const shown = steps.find(({ at }) => at === stepShown) ?? steps.find(({ at }) => at > reached) ?? steps[steps.length - 1];
    return `<ol class="hub-track">${steps.map((step) => {
      const { at, name, detail } = step;
      return `<li class="${at <= reached ? 'on' : at === reached + 1 ? 'next' : ''}"><button type="button" data-step="${at}" class="${step === shown ? 'sel' : ''}" aria-pressed="${step === shown}" aria-label="${label} ${at}${at <= reached ? ', reached' : ''}: ${name ? `${name}: ` : ''}${detail.replaceAll('\n', ', ')}">${stepFace(step)}<b>${at}</b></button></li>`;
    }).join('')}</ol>
    <div class="hub-step"><div><strong>${label} ${shown.at}${shown.name ? `: ${shown.name}` : ''}</strong>${shown.change ? changeHtml(shown.change.lost, shown.change.gained) : proseLines(shown.detail)}</div>${pick?.(shown.at) ?? ''}</div>`;
  }

  /** What each page can spend, held once in the corner where players of the genre look for it. */
  const WALLETS: Record<HubTab, readonly Resource[]> = { roster: ['tomes', 'ingots'], banner: ['opals'], goals: ['tomes', 'ingots', 'opals'] };
  const wallet = () => WALLETS[tab].map((key) => `<span role="img" aria-label="${amount(save[key])} ${RESOURCES[key].name}" data-held="${key}" data-amount="${save[key]}">${resourceIcon(key)}<b>${amount(save[key])}</b></span>`).join('');

  const PAGES: readonly (readonly [HubTab, string])[] = [['roster', 'Heroes'], ['banner', 'Summon'], ['goals', 'Missions']];
  function nav(): string {
    const dots = menuDots(save);
    return PAGES.map(([id, name]) => `<button type="button" class="hub-tab${tab === id ? ' on' : ''}" data-tab="${id}"${dots[id] ? ` aria-label="${name}, something new"` : ''}>${name}${dots[id] ? '<i class="hub-dot"></i>' : ''}</button>`).join('');
  }

  /** The dot goes out a moment after what it pointed at has been seen. */
  function dim(on: ParentNode | null) {
    for (const dot of on?.querySelectorAll('.hub-dot') ?? []) dot.classList.add('seen');
  }
  /** What the player is looking at stops asking for their attention. */
  function looked() {
    if (!(tab === 'roster' ? lookAtHero(save, selectedHero, section) : tab === 'banner' && lookAtSummon(save))) return;
    onSaveChanged();
    dim(host.querySelector('.hub-sections .on'));
    if (!heroDot(save, selectedHero)) for (const tile of host.querySelectorAll(`.hub-hero[data-hero="${selectedHero}"]`)) dim(tile);
    if (!menuDots(save)[tab]) dim(host.querySelector('.hub-nav .on'));
  }

  /** A price, and how far off it is when the player cannot pay it yet. */
  const costLine = (resource: Resource, cost: number) => {
    const missing = cost - save[resource];
    return `<span class="hub-cost${missing > 0 ? ' short' : ''}">${resourceIcon(resource)}<span>${amount(cost)} ${RESOURCES[resource].name}${missing > 0 ? `<small>${amount(missing)} more needed</small>` : ''}</span></span>`;
  };

  /** The panel's one action. A hero not yet recruited points to Summon instead. */
  function action(id: string, label: string, cost: number, resource: Resource, maxed: boolean): string {
    if (!owns(selectedHero)) return `<footer><button type="button" class="btn" id="h-recruit">Summon</button></footer>`;
    if (maxed) return '<footer><span class="hub-max">Complete</span></footer>';
    const level = id === 'h-level';
    const next = 1 + (level ? heroLevel(save, selectedHero) : weaponTier(save, selectedHero));
    // Looking ahead must never offer to buy a different step.
    if (stepShown !== null && stepShown !== next) {
      return `<footer><button type="button" class="hub-chip" id="h-next">View ${level ? 'Level' : 'Tier'} ${next}</button></footer>`;
    }
    const short = save[resource] < cost;
    // Short of the price, the button leads to where the rest is earned.
    return `<footer>
      ${costLine(resource, cost)}
      ${short && dailyOpen(save) ? `<button type="button" class="btn" data-get="${resource}">Get ${RESOURCES[resource].name}</button>`
        : `<button type="button" class="btn" id="${id}" ${short ? 'disabled' : ''}>${label}</button>`}
    </footer>`;
  }

  function availableCharm() {
    const owned = CHARMS.filter(c => save.ownedCharms.includes(c.id));
    return owned.find(c => !Object.values(save.equippedCharms).includes(c.id)) ?? owned[0];
  }

  function openHeroProfile() {
    const now = preview(selectedHero);
    const start = now.battleStartBonus;
    const gains = start ? (['block', 'armor', 'forge', 'thorns', 'sanity'] as const).filter((k) => start[k]).map((k) => `${start[k]} ${KEYWORDS[k].label}`) : [];
    if (start?.othersSanity) gains.push(`Other heroes restore ${start.othersSanity} Sanity`);
    if (start?.heal) gains.push(`Restore ${start.heal} Health`);
    const charm = CHARMS.find(c => c.id === now.charmId);
    sound.playModal();
    const { wrap, close } = openDialog({
      label: `${now.name} Profile`,
      html: `<section class="sheet solo z"><div class="sheet-body hero-profile" data-scroll tabindex="0" data-autofocus>
        <h2>${now.name}</h2>
        <dl class="hub-stats">
          <div><dt>${highlightKeywords('Health')}</dt><dd>${now.maxHP}</dd></div>
          <div><dt>Speed</dt><dd>${now.speed}</dd></div>
          ${gains.length ? `<div><dt>Battle Start</dt><dd>${gains.map(effectLine).join('')}</dd></div>` : ''}
        </dl>
        ${now.leaderTrait ? `<h3 class="sheet-group">Leader: ${now.leaderTrait.name}</h3>${proseLines(now.leaderTrait.description)}` : ''}
        ${charm ? `<details class="future-form"><summary>Charm: ${charm.name}</summary>${proseLines(charm.detail)}</details>` : ''}
        ${selectedHero === MAIN_HERO ? '<div class="sheet-actions"><button type="button" class="sheet-btn" id="h-look">Change Look</button></div>' : ''}
      </div>${CLOSE}</section>`
    });
    wrap.querySelector('#h-look')?.addEventListener('click', () => {
      close();
      sound.playToggle();
      save.look = look() === 'woman' ? 'man' : 'woman';
      setLook(save.look);
      onSaveChanged();
      render();
      host.querySelector<HTMLButtonElement>('#h-profile')?.focus({ preventScroll: true });
    });
  }

  function levelPanel(): string {
    const lv = heroLevel(save, selectedHero);
    const maxed = lv >= MAX_HERO_LEVEL;
    const charm = availableCharm();
    const growth = levelGrowth(selectedHero).map(step => step.at === CHARM_LEVEL && charm && lv < CHARM_LEVEL
      ? { ...step, name: charm.name, detail: charm.detail } : step);
    const now = preview(selectedHero);
    const chronicles = earnedChapters(selectedHero, save)
      .map((c) => `<li><strong>Lv ${c.at}: ${c.title}</strong><span>${c.text}</span></li>`)
      .join('');
    const bonds = !owns(selectedHero) ? '' : bondsOf(selectedHero).map((bond) => {
      const other = bond.pair.find((id) => id !== selectedHero)!;
      if (!owns(other)) return '';
      const { name, portraitPath } = makeHero(other, 0);
      const met = save.bonds[bondKey(...bond.pair)] ?? 0;
      const open = met ? bondLines(save.bonds, bond) : 0;
      const next = open < BOND_STEPS.length ? Math.max(1, BOND_STEPS[open]) - met : 0;
      return `<li><img src="${portraitPath}" alt="" draggable="false" loading="lazy"/><div><strong>${name}</strong>${bond.lines.slice(0, open).map(({ speaker, text }) =>
        `<span><b>${speaker === other ? name : now.name}</b> “${text}”</span>`).join('')}${next ? `<em>Beat ${next} ${open ? 'more ' : ''}act ${next === 1 ? 'boss' : 'bosses'} together</em>` : ''}</div></li>`;
    }).join('');
    // The path is read half at a time: every form an ability can take, then what a hero brings as leader.
    return `${lv >= 10 && !maxed ? '<p class="hub-note">Remaining levels are cosmetic</p>' : ''}
      ${track(growth.filter(({ at }) => (lv < HALFWAY ? at <= HALFWAY : at > HALFWAY)), lv, 'Level')}
      ${TECHNIQUES[selectedHero].filter(t => t.gate === `Lv ${lv}` && !usesTechnique(save, selectedHero, t)).map(t =>
        `<button type="button" class="hub-chip" id="h-new-form">Try ${t.name} in Skills</button>`).join('')}
      ${chronicles ? `<details class="hub-story"><summary>${iconSvg('book', { size: 24 })}Story</summary><ul class="hub-chronicles">${chronicles}</ul></details>` : ''}
      ${bonds ? `<details class="hub-story"><summary>${iconSvg('handHeart', { size: 24 })}Bonds</summary><ul class="hub-chronicles hub-bonds">${bonds}</ul></details>` : ''}
      ${canHoldTitle(save, selectedHero)
        ? `<footer><button type="button" class="btn btn-quiet" id="h-show" aria-pressed="${save.titleHero === selectedHero}">${save.titleHero === selectedHero ? 'Leave Title Screen' : 'Show on Title Screen'}</button></footer>`
        : action('h-level', 'Level Up', LEVEL_COSTS[lv] ?? 0, 'tomes', maxed)}`;
  }

  function weaponPanel(): string {
    const tier = weaponTier(save, selectedHero);
    // Once both of a pair are open, each says whether it is the one in use.
    const pick = (at: number) => {
      const step = weaponSlotAt(at);
      if (!step || !owns(selectedHero) || !weaponChoiceOpen(save, selectedHero, step.slot)) return '';
      const on = usesSecond(save, selectedHero, step.slot) === step.second;
      return `<button type="button" class="hub-chip${on ? ' sel' : ''}" data-slot="${step.slot}" data-second="${step.second}" aria-pressed="${on}">${on ? 'Equipped' : 'Equip'}</button>`;
    };
    return `<div class="hub-weapon"><img src="${small(weaponArt(selectedHero))}" alt="" draggable="false"/><h4>${SIGNATURE_WEAPONS[selectedHero]}</h4></div>
      ${track(weaponGrowth(selectedHero), tier, 'Tier', pick)}
      ${action('h-weapon', 'Upgrade', WEAPON_COSTS[tier] ?? 0, 'ingots', tier >= MAX_WEAPON_TIER)}`;
  }

  function charmPanel(): string {
    const ready = owns(selectedHero) && heroLevel(save, selectedHero) >= CHARM_LEVEL;
    const worn = ready ? save.equippedCharms[selectedHero] : undefined;
    const shown = inspectedCharm ?? worn ?? availableCharm()?.id;
    const current = shown && charmById(shown);
    const holder = shown && ROSTER.find(h => h !== selectedHero && save.equippedCharms[h] === shown);
    const missing = CHARMS.filter(c => !save.ownedCharms.includes(c.id));
    const charms = CHARMS.filter(c => save.ownedCharms.includes(c.id)).map(c => {
      const owner = ROSTER.find(h => save.equippedCharms[h] === c.id);
      const wearer = owner && makeHero(owner, 0);
      const label = wearer ? `${c.name}, worn by ${wearer.name}` : c.name;
      return `<button type="button" class="hub-charm${shown === c.id ? ' sel' : ''}" data-charm="${c.id}" aria-pressed="${shown === c.id}" title="${label}" aria-label="${label}">
        <img src="${small(charmArt(c))}" alt="" draggable="false"/>
        ${wearer ? `<img class="hub-wearer" src="${wearer.portraitPath}" alt=""/>` : ''}
      </button>`;
    }).join('');
    const replaces = worn && worn !== shown ? `Replaces ${charmById(worn)?.name}` : '';
    const who = holder ? `Worn by ${makeHero(holder, 0).name}` : worn && worn === shown ? 'Equipped' : '';
    const terms = [who, replaces].filter(Boolean).join(', ');
    const verb = worn === shown ? 'Remove' : holder ? 'Move' : 'Equip';
    return `${charms ? `<div class="hub-charms" role="group" aria-label="Owned charms" data-scroll>${charms}</div>` : ''}
      ${current ? `<div class="charm-effect"><strong>${current.name}</strong>${current.detail.split('\n').map(line => `<div>${highlightKeywords(line)}</div>`).join('')}</div>` : ''}
      ${missing.length ? `<details class="future-form"><summary>Still to find (${missing.length})</summary>
        <p class="hub-note">Found on runs</p><ul class="charm-catalog">${missing.map(c => `<li><img src="${small(charmArt(c))}" alt="" loading="lazy"/>${c.name}</li>`).join('')}</ul></details>` : ''}
      ${!owns(selectedHero) ? action('', '', 0, 'tomes', false) : !ready ? `<footer>Unlocks at Level ${CHARM_LEVEL}</footer>`
        : current ? `<footer><span id="charm-terms">${terms}${save.run ? '<small>Applies next run</small>' : ''}</span>
          <button type="button" class="btn btn-quiet" id="h-equip" data-item="${current.id}" aria-describedby="charm-terms">${verb}</button></footer>` : ''}`;
  }

  function skillsPanel(): string {
    const hero = preview(selectedHero);
    const a = hero.abilities.find(skill => skill.kind === inspectedSkill) ?? hero.abilities[0];
    const form = TECHNIQUES[selectedHero].find(t => t.kind === a.kind)!;
    const unlocked = techniqueOpen(save, selectedHero, form);
    const second = usesTechnique(save, selectedHero, form);
    const other = second ? a.name : form.name;
    const difference = changeHtml(second ? form.gained : form.lost, second ? form.lost : form.gained);
    const choices = hero.abilities.map(skill => {
      const variant = TECHNIQUES[selectedHero].find(t => t.kind === skill.kind)!;
      const name = usesTechnique(save, selectedHero, variant) ? variant.name : skill.name;
      return `<button type="button" data-skill="${skill.kind}" aria-pressed="${a === skill}"><img src="${small(skill.cardArt)}" alt=""/>${name}</button>`;
    }).join('');
    return `<div class="hub-skills">
        <div class="skill-picks" role="group" aria-label="Abilities">${choices}</div>
        <article><div>${formatLines(a.description)}</div></article>
        ${unlocked ? `<div class="hub-later">${difference}</div>`
          : `<details class="future-form"><summary>${form.gate}: ${form.name}</summary><div class="hub-later">${difference}</div></details>`}
      </div>
      ${unlocked ? `<footer>${save.run ? '<span class="hub-note">Applies next run</span>' : ''}
        <button type="button" class="hub-chip" data-form="${a.kind}" data-second="${!second}">Use ${other}</button></footer>` : ''}`;
  }

  const PANELS: Record<Section, () => string> = {
    level: levelPanel, weapon: weaponPanel, charm: charmPanel, skills: skillsPanel
  };

  /** What is said scrolls when it must. The action under it never leaves the screen. */
  function panel(): string {
    const html = PANELS[section]();
    const at = html.lastIndexOf('<footer>');
    return at < 0 ? `<div class="hub-scroll">${html}</div>` : `<div class="hub-scroll">${html.slice(0, at)}</div>${html.slice(at)}`;
  }

  function renderSections(): string {
    return SECTIONS.map(({ id, name }) => {
      const dot = sectionDot(save, selectedHero, id);
      return `<button type="button" data-section="${id}" aria-pressed="${id === section}"${dot ? ` aria-label="${name}, something new"` : ''} class="${id === section ? 'on' : ''}">${name}${dot ? '<i class="hub-dot"></i>' : ''}</button>`;
    }).join('');
  }

  function renderRoster(): string {
    const hero = makeHero(selectedHero, 0);
    const accent = `#${hero.abilities[0].accentHex.toString(16).padStart(6, '0')}`;
    return `<div class="hub-roster" style="--accent:${accent}">
      <div class="hub-side-rail">
        <button type="button" class="hub-chip hub-all" id="h-all" hidden>All ${order.length}</button>
        <nav class="hub-rail" aria-label="Heroes">${renderRail()}</nav>
      </div>
      <div class="hub-stage${owns(selectedHero) ? '' : ' locked'}">
        <div class="hub-detail-title">
          <h3>${hero.name}</h3>
          <p>${hero.title}</p>
          <p class="hub-role">${roleMarks(HERO_ROLES[selectedHero])}</p>
          <button type="button" class="hub-chip" id="h-profile" aria-haspopup="dialog">Profile</button>
        </div>
        <div class="hub-figure">${heroFigure(hero.spritePath, hero.name)}</div>
      </div>
      <div class="hub-side">
        <nav class="hub-sections" aria-label="${hero.name}">${renderSections()}</nav>
        <section class="hub-panel" aria-live="polite">${panel()}</section>
      </div>
    </div>`;
  }

  /** Redraws everything around the figure, so the hero keeps moving through tabs and upgrades. */
  function refresh() {
    host.querySelector('.hub-wallet')!.innerHTML = wallet();
    host.querySelector('.hub-rail')!.innerHTML = renderRail();
    host.querySelector('.hub-sections')!.innerHTML = renderSections();
    host.querySelector('.hub-panel')!.innerHTML = panel();
    host.querySelector('.hub-nav')!.innerHTML = nav();
    bindNav();
    bindRoster();
    looked();
  }

  /** An upgrade is met on the hero, in the middle of the stage: what was reached, then what it gave. */
  function celebrate(title: string, growth: Growth | undefined, closed: ReturnType<typeof closedOffers>) {
    const stage = host.querySelector<HTMLElement>('.hub-stage')!;
    stage.querySelector('.hub-gain')?.remove();
    const gain = document.createElement('div');
    gain.className = 'hub-gain';
    gain.setAttribute('role', 'status');
    gain.innerHTML = `<strong>${title}</strong>${growth?.name ? `<b>${growth.name}</b>` : ''}${growth?.change ? changeHtml(growth.change.lost, growth.change.gained) : growth ? formatLines(growth.detail) : ''}${openedSince(save, closed).map((a) => {
      const { name, kind } = openingFace(a);
      return `<b>New ${kind}: ${name}</b>`;
    }).join('')}`;
    stage.append(gain);
    window.setTimeout(() => gain.remove(), 2600);
  }

  function grow(upgraded: boolean, worn = false) {
    if (!upgraded) return;
    stepShown = null;
    sound.playChoice(worn ? 'equip' : 'grow');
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
    const rail = host.querySelector('.hub-rail')?.scrollTop ?? 0;
    const onward = order.indexOf(id) > order.indexOf(selectedHero);
    const follow = stepAside(host.querySelector<HTMLElement>('.hub-figure'));
    selectedHero = id;
    inspectedCharm = undefined;
    inspectedSkill = 'basic';
    stepShown = null;
    render();
    follow(host.querySelector<HTMLElement>('.hub-figure'), onward);
    const list = host.querySelector('.hub-rail');
    if (list) {
      list.scrollTop = rail;
      list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
    }
    host.querySelector<HTMLButtonElement>('.hub-hero.sel')?.focus({ preventScroll: true });
  }

  function chooseSection(id: Section) {
    sound.playTab();
    const from = host.querySelector('.hub-sections .on')?.getBoundingClientRect();
    section = id;
    inspectedCharm = undefined;
    stepShown = null;
    refresh();
    slideMark(from, host.querySelector('.hub-sections .on'));
    host.querySelector<HTMLButtonElement>('.hub-sections .on')?.focus({ preventScroll: true });
  }

  /** Keeps the chosen hero in sight, and offers the full roster once it runs past the edge. */
  function fitRail() {
    railSize.disconnect();
    const rail = host.querySelector<HTMLElement>('.hub-rail');
    if (!rail) return;
    measureRail();
    railSize.observe(rail.parentElement!);
    rail.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  }
  /** Measured against the whole side, so showing All never changes the answer. */
  function measureRail() {
    const rail = host.querySelector<HTMLElement>('.hub-rail');
    if (rail) host.querySelector<HTMLElement>('#h-all')!.hidden = rail.scrollHeight <= rail.parentElement!.clientHeight + 4;
  }
  const railSize = new ResizeObserver(measureRail);

  function bindRoster() {
    for (const story of host.querySelectorAll<HTMLDetailsElement>('.hub-story')) {
      story.addEventListener('toggle', () => sound.playToggle());
    }
    host.querySelectorAll<HTMLButtonElement>('.hub-hero').forEach((btn) => {
      btn.addEventListener('click', () => chooseHero(btn.dataset.hero as HeroId));
    });
    host.querySelectorAll<HTMLButtonElement>('[data-section]').forEach((btn) => {
      btn.addEventListener('click', () => chooseSection(btn.dataset.section as Section));
    });
    host.querySelector<HTMLButtonElement>('[data-get]')?.addEventListener('click', ({ currentTarget }) => {
      sound.playTab();
      openRoad((currentTarget as HTMLElement).dataset.get as RoadItem);
    });
    host.querySelector('#h-new-form')?.addEventListener('click', () => {
      const form = TECHNIQUES[selectedHero].find(t => t.gate === `Lv ${heroLevel(save, selectedHero)}`);
      if (!form) return;
      inspectedSkill = form.kind;
      chooseSection('skills');
      host.querySelector<HTMLButtonElement>(`[data-form="${form.kind}"][data-second="true"]`)?.focus();
    });
    host.querySelector('#h-level')?.addEventListener('click', () => {
      if (!canLevel(save, selectedHero)) return;
      const closed = closedOffers(save);
      grow(levelUpHero(save, selectedHero));
      const lv = heroLevel(save, selectedHero);
      if (lv === CHARM_LEVEL && save.ownedCharms.length) {
        chooseSection('charm');
        host.querySelector<HTMLButtonElement>('[data-charm].sel')?.focus({ preventScroll: true });
      }
      celebrate(`Level ${lv}`, levelGrowth(selectedHero).find((step) => step.at === lv), closed);
    });
    host.querySelector('#h-weapon')?.addEventListener('click', () => {
      if (!canUpgradeWeapon(save, selectedHero)) return;
      const closed = closedOffers(save);
      grow(upgradeWeapon(save, selectedHero));
      const tier = weaponTier(save, selectedHero);
      celebrate(`Tier ${tier}`, weaponGrowth(selectedHero).find((step) => step.at === tier), closed);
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
      bannerKind = selectedHero === featuredHero() ? 'limited' : 'standard';
      openTab('banner');
    });
    host.querySelector('#h-next')?.addEventListener('click', () => {
      stepShown = null;
      sound.playTargetTick();
      refresh();
      host.querySelector<HTMLButtonElement>('.hub-track .sel')?.focus({ preventScroll: true });
    });
    host.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stepShown = Number(btn.dataset.step);
        sound.playTargetTick();
        refresh();
        host.querySelector<HTMLButtonElement>('.hub-track .sel')?.focus({ preventScroll: true });
      });
    });
    host.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const { slot, second } = btn.dataset;
        if (!setWeaponChoice(save, selectedHero, slot as WeaponSlot, second === 'true')) return;
        sound.playToggle();
        onSaveChanged();
        refresh();
        host.querySelector<HTMLButtonElement>(`[data-slot="${slot}"][data-second="${second}"]`)?.focus({ preventScroll: true });
      });
    });
    host.querySelectorAll<HTMLButtonElement>('[data-skill]').forEach(btn => {
      btn.addEventListener('click', () => {
        const skill = TECHNIQUES[selectedHero].find(t => t.kind === btn.dataset.skill);
        if (!skill || inspectedSkill === skill.kind) return;
        inspectedSkill = skill.kind;
        sound.playTab();
        refresh();
        host.querySelector<HTMLButtonElement>(`[data-skill="${inspectedSkill}"]`)?.focus({ preventScroll: true });
      });
    });
    host.querySelectorAll<HTMLButtonElement>('[data-form]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const { form: kind, second } = btn.dataset;
        const technique = TECHNIQUES[selectedHero].find((t) => t.kind === kind)!;
        if (!setTechnique(save, selectedHero, technique, second === 'true')) return;
        sound.playToggle();
        onSaveChanged();
        refresh();
        host.querySelector<HTMLButtonElement>(`[data-skill="${kind}"]`)?.focus({ preventScroll: true });
      });
    });
    const tray = host.querySelector<HTMLElement>('.hub-charms');
    const selected = tray?.querySelector<HTMLElement>('.sel');
    if (tray && selected) {
      tray.scrollLeft = selected.offsetLeft - (tray.clientWidth - selected.offsetWidth) / 2;
    }
    const focusCharm = (id: CharmId) => {
      const target = host.querySelector<HTMLButtonElement>(`[data-charm="${id}"]`);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    host.querySelectorAll<HTMLButtonElement>('[data-charm]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.charm as CharmId;
        if (btn.ariaPressed === 'true') return;
        sound.playTargetTick();
        inspectedCharm = id;
        refresh();
        focusCharm(id);
      });
    });
    host.querySelector<HTMLButtonElement>('#h-equip')?.addEventListener('click', e => {
      const id = (e.currentTarget as HTMLButtonElement).dataset.item as CharmId;
      inspectedCharm = id;
      grow(equipCharm(save, selectedHero, save.equippedCharms[selectedHero] === id ? null : id), true);
      focusCharm(id);
    });
  }

  // Up and down change hero; left and right change what is shown about them.
  window.addEventListener('keydown', (e) => {
    if (dialogOpen() || engine.screen !== 'hub' || tab !== 'roster' || e.ctrlKey || e.metaKey || e.altKey) return;
    const turn = <T,>(list: readonly T[], at: T, by: number) => list[(list.indexOf(at) + by + list.length) % list.length];
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') chooseHero(turn([...new Set(order)], selectedHero, e.key === 'ArrowUp' ? -1 : 1));
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') chooseSection(turn(SECTIONS.map((s) => s.id), section, e.key === 'ArrowLeft' ? -1 : 1));
    else return;
    e.preventDefault();
  });
  engine.subscribe(() => {
    if (engine.screen === 'hub') return;
    // After the page has been copied with its hero still in it (transitions.ts).
    const stop = stopIdle;
    stopIdle = undefined;
    queueMicrotask(() => stop?.());
    // Heroes is the page to come back to. Summon is opened by name.
    tab = 'roster';
  });

  /** Play, wherever it is pressed. A new game opens on the road with Morrow. */
  function setOut() {
    sound.playDepart();
    if (waitingRun(save) || save.opening) { play(engine, save); return; }
    chooseMorrowLook(save, () => {
      save.opening = true;
      onSaveChanged();
      engine.startFirstRun();
    });
  }

  /** Where an unfinished goal leads: the page or mode where it can be done. */
  function follow(way: Way) {
    if (way === 'road' && dailyOpen(save)) { sound.playDepart(); begin(engine, save, 'daily'); return; }
    if (way === 'road' || way === 'play') { setOut(); return; }
    sound.playTab();
    if (way === 'trial') { bannerKind = 'limited'; openTab('banner'); return; }
  }

  function bindGoals() {
    const press = (selector: string, act: (btn: HTMLButtonElement) => void) => {
      for (const btn of host.querySelectorAll<HTMLButtonElement>(selector)) btn.addEventListener('click', () => act(btn));
    };
    press('[data-goals]', (btn) => {
      sound.playTab();
      goalTab = btn.dataset.goals as GoalTab;
      redrawGoals();
      host.querySelector<HTMLButtonElement>('.goal-tabs .on')?.focus({ preventScroll: true });
    });
    press('[data-way]', (btn) => follow(btn.dataset.way as Way));
    // An achievement is claimed beside its words, and its reward flies from its picture.
    const claimFrom = (btn: HTMLButtonElement) =>
      claim([save.claims.ready[Number(btn.dataset.claim)]], (btn.closest('li') ?? host.querySelector('.feats li:has(.sel)')!).querySelectorAll('[data-pays] svg'));
    press('[data-claim]', claimFrom);
    press('[data-feat]', (btn) => {
      featShown = btn.dataset.feat;
      sound.playTargetTick();
      for (const face of host.querySelectorAll<HTMLButtonElement>('[data-feat]')) {
        face.classList.toggle('sel', face === btn);
        face.setAttribute('aria-pressed', String(face === btn));
      }
      const told = host.querySelector<HTMLElement>('.feat-told')!;
      told.innerHTML = featTold(save, featShown);
      const pay = told.querySelector<HTMLButtonElement>('[data-claim]');
      pay?.addEventListener('click', () => claimFrom(pay));
    });
    press('#g-all', () => claim([...save.claims.ready], host.querySelectorAll('.ready [data-pays] svg')));
  }

  function redrawGoals() {
    host.querySelector('.hub-body')!.innerHTML = renderGoals(save, goalTab, undefined, featShown);
    bindGoals();
  }

  function claim(which: readonly Claim[], icons: NodeListOf<Element>) {
    const before = { tomes: save.tomes, ingots: save.ingots, opals: save.opals };
    const lifted = lift(icons);
    takeClaims(save, which);
    sound.playChoice('claim');
    onSaveChanged();
    // The list a player stands on stays, even once it is empty, unless every step has been claimed.
    if (!goalTabs(save).includes(goalTab)) goalTab = firstTab(save);
    redrawGoals();
    host.querySelector('.hub-wallet')!.innerHTML = wallet();
    host.querySelector('.hub-nav')!.innerHTML = nav();
    bindNav();
    landClaims(lifted, host.querySelector<HTMLElement>('.hub-wallet')!, before);
    host.querySelector<HTMLButtonElement>('.goal-claim, .goal-tabs button:has(.hub-dot), .goal-tabs .on')?.focus({ preventScroll: true });
  }

  const missing = () => SUMMONABLE.filter((id) => !save.ownedHeroes.includes(id));
  /** The hero whose painting fills Summon: the featured one, or the first the player still lacks. */
  const bannerHero = () => (bannerKind === 'limited' ? featuredHero() : missing()[0] ?? SUMMONABLE[0]);

  function renderBanner(): string {
    const isLimited = bannerKind === 'limited';
    const featured = makeHero(featuredHero(), 0);
    shownHero = featuredHero();
    const activePity = isLimited ? save.limitedPity : save.pity;
    const rate = Number((pullChance(activePity) * 100).toFixed(2));
    const featuredRate = save.limitedGuaranteed ? rate : rate / 2;
    const within = PITY_LIMIT - activePity;
    let outcomeHtml = '';
    if (landed[0]?.banner === bannerKind) {
      const [{ hero, name, image, outcome, tomes }] = tell(landed);
      outcomeHtml = `<div class="hub-pull-result" role="status"><img src="${small(image)}" alt=""/>
        <div><strong>${name}${hero ? ` ${outcome}` : ''}</strong><span>${tomes ? `${resourceIcon('tomes')}+${tomes} Tomes` : hero ? hero.title : outcome}</span></div></div>`;
    }
    return `<div class="hub-banner">
      <div class="hub-banner-info">
        <div class="hub-banner-switch">
          <button type="button" class="hub-tab${isLimited ? ' on' : ''}" data-banner="limited" aria-pressed="${isLimited}">Featured</button>
          <button type="button" class="hub-tab${!isLimited ? ' on' : ''}" data-banner="standard" aria-pressed="${!isLimited}">Standard</button>
        </div>
        <h3>${isLimited ? featured.name : missing().length ? 'New heroes first' : 'Every Hero'}</h3>
        ${isLimited ? `<p class="hub-leaves"><span class="hub-banner-role">${highlightKeywords(HERO_ROLES[featured.id as HeroId])}</span><span class="hub-banner-timing">Changes in ${resetsIn('weekly', new Date())}. Progress carries over.</span></p>` : ''}
        ${isLimited ? '' : `<div class="hub-missing">${missing().slice(0, MISSING_SHOWN).map((id) => {
          const { name, portraitPath } = makeHero(id, 0);
          return `<button type="button" data-view="${id}" aria-label="View ${name}"><img src="${portraitPath}" alt="" draggable="false"/></button>`;
        }).join('')}${missing().length > MISSING_SHOWN ? `<span>+${missing().length - MISSING_SHOWN}</span>` : ''}</div>`}
        <div class="hub-pity">
          <div><p title="${activePity} of ${PITY_LIMIT} toward a hero"><strong>${within === 1 ? 'A hero next summon' : `A hero within ${within} summons`}</strong><span>${rate}% hero</span></p>
            <i style="--done:${100 * activePity / PITY_LIMIT}%"></i>
            <p>${isLimited
              ? save.limitedGuaranteed ? 'Next hero is whoever is featured' : `Next pull: ${featuredRate}% ${featured.name}`
              : missing().length ? 'Next hero joins your roster' : 'Every hero is equally likely'}</p></div>
          ${isLimited ? `<button type="button" data-view="${featured.id}" aria-label="View ${featured.name}" title="View ${featured.name}">${save.limitedGuaranteed ? `<img src="${featured.portraitPath}" alt="" draggable="false"/>` : iconSvg('user', { size: 36 })}</button>` : ''}
        </div>
        <div class="hub-banner-actions">
          ${(save.opals >= PULL_COST * 10 ? [1, 10] : [1]).map((count, _, all) => {
            const short = save.opals < PULL_COST * count;
            const primary = count === all[all.length - 1];
            return `<div><button type="button" class="btn${primary ? '' : ' btn-quiet'}" id="h-pull${count === 1 ? '' : count}" ${short ? 'disabled' : ''}>Summon${count === 1 ? '' : ` ×${count}`}</button>
              ${costLine('opals', PULL_COST * count)}</div>`;
          }).join('')}
          ${isLimited ? `<div><button type="button" class="hub-chip" id="h-trial">Try ${featured.name}</button>
            ${trialWon(save) ? '' : `<span class="hub-cost">First win ${resourceIcon('opals')}${TRIAL_OPALS}</span>`}</div>` : ''}
        </div>
        <nav class="hub-links" aria-label="About summoning">
          <button type="button" class="hub-text-link" id="h-odds">Odds &amp; History</button>
          <button type="button" class="hub-text-link" id="h-earn">Earn Opals</button>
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
    if (tab === 'roster' && !order.length) order = crowded(inOrder(save, ROSTER));
    host.innerHTML = `<div class="screen hub" data-page="${tab}">
      ${painting(tab === 'banner' ? heroArt(bannerHero()) : tab === 'goals' ? PLACES.hall : PLACES.loft, 'key')}
      <div class="dark"></div>
      <div class="hub-shell z" data-tab="${tab}">
        <header class="hub-top">
          <button type="button" class="hub-tab hub-back" id="h-title">‹ Menu</button>
          <div class="hub-nav">${nav()}</div>
          <div class="hub-wallet">${wallet()}</div>
          <button type="button" class="btn btn-quiet" id="h-play">${waitingRun(save) ? 'Continue' : 'Play'}</button>
        </header>
        <div class="hub-body">
          ${tab === 'roster' ? renderRoster() : tab === 'banner' ? renderBanner() : renderGoals(save, goalTab)}
        </div>
      </div>
    </div>`;

    bindNav();
    host.querySelectorAll<HTMLButtonElement>('[data-banner]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTab();
        bannerKind = btn.dataset.banner as BannerKind;
        render();
        host.querySelector<HTMLButtonElement>('[data-banner].sel')?.focus({ preventScroll: true });
      });
    });
    host.querySelector('#h-title')?.addEventListener('click', () => {
      sound.playTab();
      engine.returnToTitle();
    });
    host.querySelector('#h-play')?.addEventListener('click', setOut);
    bindRoster();
    if (tab === 'goals') bindGoals();
    host.querySelector('#h-all')?.addEventListener('click', () => { sound.playModal(); openRoster(save, order, selectedHero, () => sound.playTab(), (id) => { if (id) chooseHero(id); }); });
    host.querySelector('#h-profile')?.addEventListener('click', openHeroProfile);
    fitRail();
    looked();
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
    link('#h-trial', () => { sound.playDepart(); engine.startTrial(trialPlan()); });
    link('#h-odds', () => { sound.playModal(); openOdds(save, bannerKind); });
    link('#h-earn', () => { sound.playTab(); arrive('goals'); openTab('goals'); });
  }

  function bindNav() {
    host.querySelectorAll<HTMLButtonElement>('.hub-nav [data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTab();
        const page = btn.dataset.tab as HubTab;
        if (page !== tab) arrive(page);
        openTab(page);
      });
    });
  }

  /** Coming to a page from elsewhere lands on what its dot was for. */
  function arrive(page: HubTab) {
    if (page === 'goals') goalTab = firstTab(save);
    if (page !== 'roster') return;
    order = [];
    inspectedCharm = undefined;
    inspectedSkill = 'basic';
    stepShown = null;
    if (!heroDot(save, selectedHero)) selectedHero = save.ownedHeroes.find((id) => heroDot(save, id)) ?? selectedHero;
  }

  function openTab(page: HubTab) {
    tab = page;
    render();
    host.querySelector<HTMLButtonElement>('.hub-tab.on')?.focus({ preventScroll: true });
  }

  function pull(count: number) {
    // The week turned over with the page open, so show who is featured now before anything is spent.
    if (bannerKind === 'limited' && shownHero !== featuredHero()) { render(); return; }
    const results = summon(save, bannerKind, count);
    if (!results) return;
    sound.playConfirm();
    onSaveChanged();
    land(results);
  }

  /** From Summon to everything a hero can do, before or after they join. */
  function viewHero(id: HeroId) {
    selectedHero = id;
    inspectedCharm = undefined;
    inspectedSkill = 'basic';
    order = [];
    stepShown = null;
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
    reveal(save, results, inspect => {
      if (inspect?.weapon) {
        selectedHero = inspect.weapon;
        inspectedCharm = undefined;
        inspectedSkill = 'basic';
        order = [];
        section = 'weapon';
        stepShown = inspect.tier ?? MAX_WEAPON_TIER;
        openTab('roster');
        return;
      }
      if (several) openResults(results, { view: viewHero, again: save.opals >= PULL_COST * results.length ? () => pull(results.length) : undefined });
    });
  }

  function showHero(id: HeroId) {
    stepShown = null;
    section = 'level';
    selectedHero = id;
    inspectedCharm = undefined;
    inspectedSkill = 'basic';
    order = [];
    tab = 'roster';
    engine.openHub();
  }

  /** Back to the featured hero, as their trial ends. */
  function openFeatured() {
    bannerKind = 'limited';
    open('banner');
  }

  function open(page: HubTab) {
    arrive(page);
    tab = page;
    engine.openHub();
  }

  return { render, showHero, open, openFeatured, land, dots: () => menuDots(save) };
}
