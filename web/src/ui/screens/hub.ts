// Hub: between-run roster, flat upgrades, kit milestones, shared charms and banners.
import { heroFigure } from '../heroFigure';
import { sound } from '../../audio';
import { type HeroId, makeHero, ROSTER } from '../../content';
import type { CombatEngine } from '../../engine';
import { CHEST_OPALS, currentGoals, goalProgress } from '../../goals';
import { iconSvg } from '../../icons';
import {
  applyHeroProgression,
  CHARMS,
  type CharmId,
  equipCharm,
  HERO_MILESTONES,
  heroBonuses,
  heroLevel,
  heroRank,
  LEVEL_COSTS,
  LIMITED_FEATURED_HERO,
  levelUpHero,
  MAX_HERO_LEVEL,
  MAX_WEAPON_TIER,
  milestoneUnlocked,
  PITY_LIMIT,
  PULL_COST,
  type PullResult,
  pullChance,
  pullLimitedBanner,
  pullStandardBanner,
  type SaveState,
  SIGNATURE_WEAPONS,
  upgradeWeapon,
  WEAPON_COSTS,
  weaponTier
} from '../../progression';
import { formatLines } from '../dom';

const DONE = `<span role="img" aria-label="Done">${iconSvg('check')}</span>`;

type HubTab = 'roster' | 'banner';
type BannerKind = 'limited' | 'standard';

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

  function bonusSummary(id: HeroId): string {
    const b = heroBonuses(save, id);
    const parts: string[] = [];
    if (b.maxHP) parts.push(`Health +${b.maxHP}`);
    if (b.block) parts.push(`Battle Start: ${b.block} Block`);
    if (b.armor) parts.push(`Battle Start: ${b.armor} Armor`);
    if (b.forge) parts.push(`Battle Start: ${b.forge} Forge`);
    if (b.thorns) parts.push(`Battle Start: ${b.thorns} Thorns`);
    return parts.length ? parts.join('\n') : 'No permanent bonuses yet';
  }

  function renderRoster(): string {
    const cards = ROSTER.map((id) => {
      const hero = makeHero(id, 0);
      const owned = save.ownedHeroes.includes(id);
      const lv = heroLevel(save, id);
      const sel = id === selectedHero;
      return `<button type="button" class="hub-hero${sel ? ' sel' : ''}${owned ? '' : ' locked'}" data-hero="${id}" aria-pressed="${sel}">
        <img src="${hero.portraitPath}" alt="${hero.name}"/>
        <span class="hub-hero-meta">
          <strong>${hero.name}</strong>
          <span>${owned ? `Lv ${lv}` : 'Locked'}</span>
        </span>
      </button>`;
    }).join('');

    const hero = makeHero(selectedHero, 0);
    const owned = save.ownedHeroes.includes(selectedHero);
    if (owned) applyHeroProgression(save, hero);
    const lv = heroLevel(save, selectedHero);
    const wTier = weaponTier(save, selectedHero);
    const rank = heroRank(save, selectedHero);
    const lvCost = lv < MAX_HERO_LEVEL ? LEVEL_COSTS[lv] : 0;
    const wCost = wTier < MAX_WEAPON_TIER ? WEAPON_COSTS[wTier] : 0;
    const equipped = save.equippedCharms[selectedHero] ?? '';

    const charmButtons = [
      `<button type="button" class="hub-chip${equipped === '' ? ' sel' : ''}" data-charm="">None</button>`,
      ...save.ownedCharms.map((cid) => {
        const c = CHARMS.find((x) => x.id === cid)!;
        return `<button type="button" class="hub-chip${equipped === cid ? ' sel' : ''}" data-charm="${cid}" title="${c.detail}">${c.name}</button>`;
      })
    ].join('');

    const milestones = (HERO_MILESTONES[selectedHero] ?? [])
      .map((m) => {
        const unlocked = milestoneUnlocked(save, selectedHero, m.gate);
        return `<div class="hub-milestone${unlocked ? ' on' : ''}">
          <span class="hub-ms-gate">${m.gate}</span>
          <strong>${m.name}</strong>
          <span>${m.detail}</span>
        </div>`;
      })
      .join('');

    const kits = hero.abilities
      .map((a) => `<div class="hub-kit"><strong>${a.name}</strong><div class="hub-kit-desc">${formatLines(a.description)}</div></div>`)
      .join('');

    const upgradeControls = owned
      ? `<div class="hub-actions-grid">
          <div class="hub-upgrade">
            <div>
              <strong>Level ${lv} / ${MAX_HERO_LEVEL}</strong>
              <span class="hub-sub">Rank ${rank}</span>
            </div>
            <button type="button" class="btn hub-btn" id="h-level" ${lv >= MAX_HERO_LEVEL || save.xp < lvCost ? 'disabled' : ''}>
              ${lv >= MAX_HERO_LEVEL ? 'Max Level' : `Level Up (${lvCost} XP)`}
            </button>
          </div>
          <div class="hub-upgrade">
            <div>
              <strong>${SIGNATURE_WEAPONS[selectedHero]}</strong>
              <span class="hub-sub">Tier ${wTier} / ${MAX_WEAPON_TIER}</span>
            </div>
            <button type="button" class="btn hub-btn" id="h-weapon" ${wTier >= MAX_WEAPON_TIER || save.materials < wCost ? 'disabled' : ''}>
              ${wTier >= MAX_WEAPON_TIER ? 'Max Tier' : `Upgrade (${wCost} Mat)`}
            </button>
          </div>
        </div>
        <div class="hub-block">
          <span class="hub-label">Shared Charm</span>
          <div class="hub-chips">${charmButtons}</div>
        </div>
        <div class="hub-block">
          <span class="hub-label">Kit Milestones</span>
          <div class="hub-milestones">${milestones}</div>
        </div>
        <div class="hub-block">
          <span class="hub-label">Permanent Bonuses</span>
          <div class="hub-bonus">${formatLines(bonusSummary(selectedHero))}</div>
        </div>`
      : `<div class="hub-locked-note">Recruit ${hero.name} from the Banner using Opals earned from goals and act boss chests</div>
        <div class="hub-block">
          <span class="hub-label">Kit Milestones</span>
          <div class="hub-milestones">${milestones}</div>
        </div>`;

    return `<div class="hub-roster">
      <div class="hub-grid">${cards}</div>
      <div class="hub-detail">
        <div class="hub-detail-head">
          <div class="hub-figure">${heroFigure(hero.spritePath, hero.name)}</div>
          <div class="hub-detail-title">
            <h3>${hero.name}</h3>
            <p class="hub-sub">${hero.title}</p>
            ${hero.leaderTrait ? `<div class="hub-trait"><strong>${hero.leaderTrait.name}</strong><span>${hero.leaderTrait.description}</span></div>` : ''}
          </div>
        </div>
        ${upgradeControls}
        <div class="hub-kits">${kits}</div>
      </div>
    </div>`;
  }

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
      ? `<div class="hub-banner-hero featured">${heroFigure(featured.spritePath, featured.name)}<span>${featured.name} — ${featured.title}</span></div>`
      : (unowned.length ? unowned : ROSTER.slice(0, 3))
          .slice(0, 3)
          .map((id) => {
            const h = makeHero(id, 0);
            return `<div class="hub-banner-hero">${heroFigure(h.spritePath, h.name)}<span>${h.name}</span></div>`;
          })
          .join('');
    const activePity = isLimited ? save.limitedPity : save.pity;
    const rate = Math.round(pullChance(activePity) * 100);
    let outcomeHtml = '';
    if (lastPull && lastPull.banner === bannerKind) {
      if (lastPull.heroId) {
        const h = makeHero(lastPull.heroId, 0);
        outcomeHtml = `<div class="hub-pull-result hit">
          <img src="${h.portraitPath}" alt="${h.name}"/>
          <div>
            <strong>${h.name} ${lastPull.duplicate ? `Rank ${heroRank(save, lastPull.heroId)}` : 'Recruited'}</strong>
            <span>${lastPull.duplicate ? `Duplicate bonus: +${lastPull.materials} Materials` : `${h.title} joined your roster`}</span>
          </div>
        </div>`;
      } else {
        outcomeHtml = `<div class="hub-pull-result">
          <div>
            <strong>Upgrade Materials</strong>
            <span>+${lastPull.materials} Materials</span>
          </div>
        </div>`;
      }
    }
    return `<div class="hub-banner">
      <div class="hub-banner-art">${showcase}</div>
      <div class="hub-banner-info">
        <div class="hub-banner-switch">
          <button type="button" class="hub-chip${isLimited ? ' sel' : ''}" data-banner="limited">Limited — ${featured.name}</button>
          <button type="button" class="hub-chip${!isLimited ? ' sel' : ''}" data-banner="standard">Standard</button>
        </div>
        <h3>${isLimited ? `Limited Banner: ${featured.name}` : 'Standard Banner'}</h3>
        <p class="hub-sub">${
          isLimited
            ? `50/50 for ${featured.name}, guaranteed within 100 pulls — misses grant 3 Materials`
            : 'Every hero shares one rarity — misses grant 3 Upgrade Materials'
        }</p>
        <div class="hub-rates">
          <span>Hero Rate: <strong>${rate}%</strong></span>
          <span>Limited Pity: <strong>${save.limitedPity} / ${PITY_LIMIT}</strong></span>
          <span>Standard Pity: <strong>${save.pity} / ${PITY_LIMIT}</strong></span>
          ${isLimited ? `<span>Next Hero: <strong>${save.limitedGuaranteed ? `${featured.name} Guaranteed` : '50/50 Featured'}</strong></span>` : ''}
        </div>
        <div class="hub-banner-actions">
          <button type="button" class="btn" id="h-pull" ${save.opals < PULL_COST ? 'disabled' : ''}>Pull (${PULL_COST} Opals)</button>
        </div>
        ${outcomeHtml}
        ${renderGoals()}
      </div>
    </div>`;
  }

  function render() {
    host.innerHTML = `<div class="screen hub">
      <div class="key" style="background-image:url(assets/bg/bg_shrine.webp)"></div>
      <div class="dark"></div>
      <div class="hub-shell z">
        <header class="hub-top">
          <div class="hub-nav">
            <button type="button" class="hub-tab${tab === 'roster' ? ' on' : ''}" data-tab="roster">Roster (${save.ownedHeroes.length}/${ROSTER.length})</button>
            <button type="button" class="hub-tab${tab === 'banner' ? ' on' : ''}" data-tab="banner">Banner</button>
          </div>
          <div class="hub-resources">
            <span><strong>${save.xp}</strong> XP</span>
            <span><strong>${save.materials}</strong> Mat</span>
            <span><strong>${save.opals}</strong> Opals</span>
          </div>
          <div class="hub-top-cta">
            <button type="button" class="btn hub-btn" id="h-title">Title</button>
            <button type="button" class="btn" id="h-descend">${save.run ? 'Continue' : 'Descend'}</button>
          </div>
        </header>
        <div class="hub-body">
          ${tab === 'roster' ? renderRoster() : renderBanner()}
        </div>
      </div>
    </div>`;

    host.querySelectorAll<HTMLButtonElement>('.hub-tab').forEach((btn) => {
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
    host.querySelector('#h-descend')?.addEventListener('click', () => {
      sound.playConfirm();
      if (save.run) engine.resumeRun(save.run);
      else engine.startNewRun();
    });
    host.querySelectorAll<HTMLButtonElement>('.hub-hero').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTargetTick();
        selectedHero = btn.dataset.hero as HeroId;
        render();
      });
    });
    host.querySelector('#h-level')?.addEventListener('click', () => {
      if (levelUpHero(save, selectedHero)) {
        sound.playConfirm();
        onSaveChanged();
        render();
      }
    });
    host.querySelector('#h-weapon')?.addEventListener('click', () => {
      if (upgradeWeapon(save, selectedHero)) {
        sound.playConfirm();
        onSaveChanged();
        render();
      }
    });
    host.querySelectorAll<HTMLButtonElement>('.hub-chip[data-charm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = (btn.dataset.charm || null) as CharmId | null;
        if (equipCharm(save, selectedHero, cid)) {
          sound.playTargetTick();
          onSaveChanged();
          render();
        }
      });
    });
    host.querySelector('#h-pull')?.addEventListener('click', () => {
      const res = bannerKind === 'limited' ? pullLimitedBanner(save) : pullStandardBanner(save);
      if (res) {
        sound.playConfirm();
        lastPull = res;
        onSaveChanged();
        render();
      }
    });
  }

  function showHero(id: HeroId) {
    selectedHero = id;
    tab = 'roster';
    engine.openHub();
  }

  return { render, showHero };
}
