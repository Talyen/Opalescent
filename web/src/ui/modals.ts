// Centered Combatant Profile modal and the pause menu. One open at a time.
import { DAILY_NAME } from '../daily';
import { BURDENS, DEEP_REWARD, DEEPS } from '../deeps';
import { pathMarks } from './screens/event';
import { KEYWORDS, extractKeywordIds, highlightKeywords } from '../keywords';
import { HABIT, small } from '../content';
import { heroMeasurements } from '../heroScale';
import { sound } from '../audio';
import { iconSvg } from '../icons';
import { curioArt, familyOf, type Resonance } from '../rewards';
import { enemySkillCooldown, FINAL_ACT, SANITY_MAX } from '../engine';
import { abilityText, cooldownOf, statuses } from './combatantInfo';
import type { UiContext } from './context';
import { el, formatLines, ICON_SM, pct } from './dom';
import { actName } from '../numerals';
import { PALETTE } from '../palette';
import type { SaveState } from '../progression';
import { trialName } from '../trial';
import { EMBER_ROADS } from '../emberRoads';
import { SANCTUM_NAME, sanctumStages } from '../sanctum';
import { closeDialogs, type Dialog, dialogOpen, fadeOut, openDialog } from './dialogs';
import { setPaused } from './pause';
import { openKeywords } from './guide';
import { openSettings } from './settingsSheet';

/** How many of an enemy's last turns Profile recalls. */
const PAST_TURNS = 3;

export interface ModalHooks {
  /** A modal opened or closed: the battle HUD hides or restores itself. */
  onLayoutChange: () => void;
  /** Leaves a trial for its banner, or an Ember Road for the choice of one. */
  leaveOuting: () => void;
}

export type Modals = ReturnType<typeof createModals>;

export function createModals({ engine }: UiContext, layer: HTMLElement, save: SaveState, hooks: ModalHooks) {
  let profileWrap: HTMLElement | null = null;
  let menu: Dialog | null = null;

  let profileId = '';
  function cycleProfile(step: number) {
    const living = engine.allUnits.filter((u) => u.currentHP > 0);
    if (!living.length) return;
    const index = living.findIndex((u) => u.id === profileId);
    openProfile(living[(index + step + living.length) % living.length].id, step);
  }

  function openProfile(id: string, step = 0) {
    if (menu) return;
    const u = engine.unitById(id);
    if (!u) return;
    profileId = id;
    const st = statuses(u);
    // Guarded enemies strike anyone when Rook is not there to draw them.
    const drawn = u.targeting !== 'guarded' || engine.heroes.some((h) => h.id === 'hero_bodyguard' && h.currentHP > 0);
    const habit = u.targeting && drawn && HABIT[u.targeting];
    // Only turns already taken, latest first. What comes next is never here.
    const past = u.isHero ? [] : engine.pastMoves.filter((move) => move.foe === id).slice(-PAST_TURNS).reverse();

    const abilitiesHtml = u.abilities.length
      ? `${st.length || past.length ? '<div class="sec-title">Abilities</div>' : ''}${u.abilities
          .map((a) => {
            const cd = cooldownOf(u, a.kind);
            const role = u.isHero ? '' : a.kind === 'basic' ? 'Basic' :
              `Skill, ${enemySkillCooldown(u)}-turn cooldown`;
            const cdTag =
              cd > 0
                ? `<span class="cd-tag">${iconSvg('hourglass', { size: ICON_SM, color: PALETTE.goldLight })}${cd}</span>`
                : '';
            const orb = a.cardArt ? `<img class="ab-orb" src="${small(a.cardArt)}" alt=""/>` : '';
            const trigger = a.kind === 'ultimate' && u.ultTrigger ? `<div class="ult-trigger">${highlightKeywords(u.ultTrigger)}</div>` : '';
            return `<div class="profile-ab ${a.cardArt ? '' : 'no-art'}">
              ${orb}
              <div>
                <div class="ab-head"><b>${a.name}</b>${role ? `<span class="cd-tag">${role}</span>` : ''}${cdTag}</div>
                <div class="ab-lines">${formatLines(abilityText(u, a))}</div>
                ${trigger}
              </div>
            </div>`;
          })
          .join('')}`
      : '';

    const measured = u.isHero ? heroMeasurements.get(u.spritePath) : undefined;
    const figureBoost = measured ? Math.min(1.12, (measured.height / measured.body) * measured.optical) : 1;
    const figureStyleAttr = figureBoost !== 1 ? ` style="transform:scale(${figureBoost.toFixed(3)});transform-origin:50% 90%"` : '';
    const innerHtml = `<div class="profile-left">
        <div class="profile-browse">
          <button type="button" aria-label="Previous combatant">‹</button>
          <img class="profile-figure" src="${u.spritePath}"${figureStyleAttr} alt="" draggable="false"/>
          <button type="button" aria-label="Next combatant">›</button>
        </div>
      </div>
      <div class="profile-right">
        <header>
          <h3>${u.name}</h3>
          <div class="sub">${u.title}</div>
          <div class="profile-health">
            <div class="profile-hp ${u.isHero ? '' : 'foe'}"><i style="width:${pct(u)}%"></i></div>
            <div class="profile-hp-n" aria-label="Health">${u.currentHP} / ${u.maxHP}</div>
            ${u.isHero ? `<div class="profile-sanity" aria-label="Sanity">${iconSvg('brain', { size: ICON_SM, color: 'var(--kw-sanity)' })}<span>${u.sanity} / ${SANITY_MAX}</span></div>` : ''}
          </div>
          ${habit ? `<div class="habit">${highlightKeywords(habit)}</div>` : ''}
          ${u.familyTrait ? `<div class="habit">${highlightKeywords(`${u.familyTrait.name}: ${u.familyTrait.description}`)}</div>` : ''}
          ${u.synergyHook ? `<div class="habit">${highlightKeywords(u.synergyHook)}</div>` : ''}
        </header>
        ${
          st.length
            ? `<div class="sec-title">Statuses</div><div class="st-grid">${st
                .map(
                  (s) =>
                    `<div class="st-row">${s.art ? `<img src="${small(s.art)}" alt=""/>` : iconSvg(s.icon, { size: ICON_SM, color: s.color })}<div><b>${s.name}${s.count ? ` ${s.count}` : ''}</b><br/><em>${highlightKeywords(s.desc)}</em></div></div>`
                )
                .join('')}</div>`
            : ''
        }
        ${past.length ? `<div class="sec-title">Past Turns</div><ul class="past-turns">${past.map(({ round, name, on }) =>
          `<li><small>Round ${round}</small>${name}${on.length ? ` on ${on.length > 2 ? 'every hero' : on.join(' and ')}` : ''}</li>`).join('')}</ul>` : ''}
        ${abilitiesHtml}
      </div>
      <button type="button" class="sheet-close profile-close" aria-label="Close">×</button>`;

    const reused = profileWrap !== null;
    // Preserve keyboard focus on the browse arrows when cycling combatants.
    const focusedBrowseIdx = reused && document.activeElement instanceof HTMLButtonElement
      ? [...profileWrap!.querySelectorAll<HTMLButtonElement>('.profile-browse button')].indexOf(document.activeElement)
      : -1;
    if (!profileWrap) {
      // It closes by tapping outside or Esc, so it carries no close button.
      profileWrap = el('div', 'backdrop profiling');
      profileWrap.setAttribute('role', 'dialog');
      profileWrap.setAttribute('aria-modal', 'true');
      profileWrap.addEventListener('pointerdown', (ev) => {
        if (ev.target === profileWrap) {
          sound.playModalClose();
          closeProfile();
        }
      });
      profileWrap.appendChild(el('section', 'profile z'));
      layer.appendChild(profileWrap);
    }
    profileWrap.setAttribute('aria-label', u.name);
    profileWrap.querySelector('#enemy-keyword-tip')?.remove();
    const section = profileWrap.querySelector<HTMLElement>('.profile')!;
    section.classList.remove('step-next', 'step-prev');
    section.innerHTML = innerHtml;
    if (step !== 0) {
      void section.offsetWidth;
      section.classList.add(step > 0 ? 'step-next' : 'step-prev');
    }

    if (!u.isHero) bindEnemyKeywords(profileWrap, engine.fatigueRound);
    profileWrap.querySelector('.profile-close')?.addEventListener('click', () => {
      sound.playModalClose();
      closeProfile();
    });
    const browseButtons = profileWrap.querySelectorAll<HTMLButtonElement>('.profile-browse button');
    browseButtons.forEach((button, i) => {
      button.addEventListener('click', () => {
        sound.playTargetTick();
        cycleProfile(i ? 1 : -1);
      });
    });
    if (focusedBrowseIdx >= 0) browseButtons[focusedBrowseIdx]?.focus({ preventScroll: true });
    if (!reused) hooks.onLayoutChange();
  }

  function closeProfile() {
    if (!profileWrap) return;
    const closing = profileWrap;
    profileWrap = null;
    fadeOut(closing);
    hooks.onLayoutChange();
  }

  const vital = (now: number, most: number, name: 'Health' | 'Sanity') =>
    `<i class="pause-bar" style="--now:${100 * now / most}%;--tone:var(--${name === 'Health' ? 'ally-mid' : 'kw-sanity'})"></i>${formatLines(`${now}/${most} ${name}`)}`;

  /** The pause menu, the same from every stop of a run. Opening it holds the battle still. */
  function openMenu() {
    if (menu) {
      menu.close();
      return;
    }
    closeProfile();
    const { trial, road } = engine;
    const started = engine.checkpoint !== null && !engine.outing;
    setPaused('menu', true);
    const { bearer, deep } = engine;
    const sanctumStage = engine.sanctum ? sanctumStages()[engine.sanctum.stage - 1] : null;
    // The rule of the place and the burden come first: they change how the curios below are used.
    const carried: { name: string; description: string; art: string; family?: Resonance }[] = [
      ...(sanctumStage ? [{ name: sanctumStage.name, description: sanctumStage.rule, art: sanctumStage.art }] : []),
      ...(deep ? [{ ...DEEPS[deep], description: `${DEEPS[deep].rule}\n${DEEP_REWARD}` }] : []),
      ...engine.weights.map((id) => ({ ...BURDENS[id], description: BURDENS[id].shared })),
      ...(bearer?.burden ? [{ ...BURDENS[bearer.burden], description: `${bearer.name} carries it\n${BURDENS[bearer.burden].weight}` }] : []),
      ...engine.activeResonances.map((r) => ({ name: `Resonance: ${r.name}`, description: r.description, art: curioArt(r.curios.find((id) => engine.hasCurio(id)) ?? r.curios[0]) })),
      ...engine.curios.map((c) => ({ name: c.name, description: c.description, art: curioArt(c.id), family: familyOf(c.id) }))
    ];
    menu = openDialog({
      label: 'Paused',
      onClose: () => {
        menu = null;
        setPaused('menu', false);
      },
      html: `<section class="pause z">
        <div class="pause-menu">
          <h2>${trial ? trialName(trial) : road ? EMBER_ROADS[road.id].name : engine.sanctum ? SANCTUM_NAME : engine.daily ? DAILY_NAME : actName(Math.min(engine.act, FINAL_ACT))}</h2>
          ${engine.outing ? '' : pathMarks(engine)}
          <div class="menu-actions">
            <button type="button" id="m-resume" data-close data-autofocus>Resume</button>
            <button type="button" id="m-settings">Settings</button>
            <button type="button" id="m-words">Keywords</button>
            ${engine.outing ? `<button type="button" id="m-leave">Leave ${trial ? 'Trial' : 'Battle'}</button>` : '<button type="button" id="m-title">Main Menu</button>'}
            ${started ? '<button type="button" class="danger" id="m-abandon">Abandon Run</button>' : ''}
          </div>
        </div>
        <div class="pause-side">
          <ul class="pause-party" aria-label="Party">${engine.heroes.map((h) =>
            `<li${h.currentHP <= 0 ? ' class="fallen"' : ''}><img src="${h.portraitPath}" alt="" draggable="false"/><b>${h.name}</b><span>${h.currentHP <= 0 ? 'Fallen' : `${vital(h.currentHP, h.maxHP, 'Health')}${vital(h.sanity, SANITY_MAX, 'Sanity')}`}</span></li>`).join('')}</ul>
          ${carried.length ? `<ul class="pause-curios" aria-label="${engine.curios.length ? 'Curios' : 'This run'}" data-scroll tabindex="0">${carried.map((c) =>
          `<li><img src="${small(c.art)}" alt="" draggable="false"/><div><b>${c.name}${c.family ? `<i class="family${engine.hasResonance(c.family.id) ? ' lit' : ''}" role="img" aria-label="${c.family.name}">${iconSvg(c.family.icon, { size: ICON_SM })}</i>` : ''}</b>${formatLines(c.description)}</div></li>`).join('')}</ul>` : ''}
        </div>
      </section>`
    });
    const { wrap } = menu;
    wrap.classList.add('pausing');
    const press = (id: string, act: (button: HTMLButtonElement) => void) => {
      const button = wrap.querySelector<HTMLButtonElement>(id);
      button?.addEventListener('click', () => act(button));
    };
    press('#m-settings', () => { sound.playModal(); openSettings(save); });
    press('#m-words', () => { sound.playModal(); openKeywords(); });
    // The run is saved, so leaving for the menu needs no question.
    press('#m-title', () => {
      sound.playTab();
      closeDialogs();
      engine.returnToTitle();
    });
    press('#m-leave', () => {
      sound.playTab();
      closeDialogs();
      hooks.leaveOuting();
    });
    // Ending the run asks once, in place: the first press turns the row into the question.
    press('#m-abandon', (button) => {
      if (!button.classList.contains('armed')) {
        sound.playDeny();
        button.classList.add('armed');
        button.textContent = engine.screen === 'battle' ? 'Abandon as a defeat?' : 'Abandon this run?';
        return;
      }
      sound.playConfirm();
      closeDialogs();
      engine.abandonRun();
    });
    wrap.querySelector('#m-abandon')?.addEventListener('blur', disarm);
  }

  function disarm() {
    const button = menu?.wrap.querySelector<HTMLButtonElement>('#m-abandon.armed');
    if (!button) return;
    button.classList.remove('armed');
    button.textContent = 'Abandon Run';
  }

  function toggleSound() {
    disarm();
    sound.unlock();
    if (!sound.toggleMute()) sound.playToggle();
  }

  /** Reads on through a Profile longer than the screen. */
  function scrollProfile(step: 1 | -1) {
    profileWrap?.querySelector('.profile-right')?.scrollBy(0, step * 90);
  }

  return {
    openProfile,
    cycleProfile,
    scrollProfile,
    toggleSound,
    closeProfile,
    openMenu,
    /** The combatant whose Profile is open. */
    get profiled() { return profileWrap ? engine.unitById(profileId) ?? null : null; },
    get profileOpen() { return profileWrap !== null; },
    get anyOpen() { return profileWrap !== null || dialogOpen(); },
    closeAll() {
      closeProfile();
      closeDialogs();
    }
  };
}

// Anchor outside the scrolling ability column so even the last line has room.
function bindEnemyKeywords(dialog: HTMLElement, fatigueRound: number) {
  const tip = el('div', 'status-tip enemy-keyword-tip z');
  tip.id = 'enemy-keyword-tip';
  tip.setAttribute('role', 'tooltip');
  dialog.appendChild(tip);
  const hide = () => { tip.classList.remove('on'); };
  dialog.querySelector('.profile-right')?.addEventListener('scroll', hide);
  for (const word of dialog.querySelectorAll<HTMLElement>('.profile-ab .kw')) {
    const [id] = extractKeywordIds(word.textContent ?? '');
    if (!id) continue;
    word.tabIndex = 0;
    word.setAttribute('aria-describedby', tip.id);
    const show = () => {
      tip.innerHTML = highlightKeywords(id === 'sanity'
        ? `${KEYWORDS.sanity.description}\nLose 1 each round from round ${fatigueRound}`
        : KEYWORDS[id].description);
      const box = word.getBoundingClientRect();
      const { width, height } = tip.getBoundingClientRect();
      const scale = Number(getComputedStyle(dialog).getPropertyValue('--ui')) || 1;
      const x = Math.min(innerWidth - width - 8, Math.max(8, box.left + (box.width - width) / 2));
      const below = box.top <= height + 12;
      tip.classList.toggle('below', below);
      tip.style.left = `${x / scale}px`;
      tip.style.top = `${(below ? box.bottom + 8 : box.top - height - 8) / scale}px`;
      tip.classList.add('on');
    };
    word.addEventListener('pointerenter', show);
    word.addEventListener('pointerleave', hide);
    word.addEventListener('focus', show);
    word.addEventListener('blur', hide);
    word.addEventListener('click', show);
  }
}
