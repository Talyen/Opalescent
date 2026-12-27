// Title screen: rotating illustrations, Opal Shard vessel, and progressive main menu.
import { PLACES } from '../../discoveries';
import { enterLandscape } from '../orientation';
import { sound } from '../../audio';
import { heroFigure } from '../heroFigure';
import { FIRST_GROUND, type CombatEngine } from '../../engine';
import type { HubTab } from './hub';
import { dailyOpen, hasBattled, type SaveState } from '../../progression';
import { heroArt, type HeroId, makeHero, painting } from '../../content';
import { iconSvg } from '../../icons';
import { ICON_MD } from '../dom';
import { play, runLine, waitingRun } from '../modes';
import { chooseMorrowLook } from '../opening';
import { openSettings } from '../settingsSheet';

/** Vespera opens the rotating gallery after the first fight. */
const FIRST: HeroId = 'hero_crimson';

export interface MenuPages {
  open: (page: HubTab) => void;
  /** Pages with something there for the player now. */
  dots: () => Record<HubTab, boolean>;
}

const READY = '<i class="hub-dot" role="img" aria-label="Something new"></i>';

/** Three fractured opal shards corresponding to the three act bosses. Lights as each act falls. */
export function shardsHtml(clearedActs: readonly number[], fresh: readonly number[] = []) {
  const lit = [1, 2, 3].filter((act) => clearedActs.includes(act)).length;
  return `<div class="opal-vessel${lit === 3 ? ' whole' : ''}" role="img" aria-label="${lit} of 3 Opal Shards mended">
    ${[1, 2, 3].map((act) => {
      const on = clearedActs.includes(act);
      const just = fresh.includes(act);
      return `<i class="opal-shard${on ? ' lit' : ''}${just ? ' fresh' : ''}" aria-hidden="true"></i>`;
    }).join('')}
  </div>`;
}

export function createTitleScreen(engine: CombatEngine, host: HTMLElement, save: SaveState, pages: MenuPages, persist: () => void) {
  let keyIdx = 0;
  let keyTimer = 0;

  function render() {
    const run = waitingRun(save);
    const settled = hasBattled(save);
    // A waiting party stands where the run left off when the ground is known.
    const waitingPlace = typeof run?.resume === 'object' && run.resume.stop === 'camp'
      ? PLACES.camp : run?.battle?.ground ?? run?.lastGround ?? FIRST_GROUND;
    const keys = run || !settled ? [waitingPlace]
      : (save.titleHero ? [save.titleHero] : [FIRST, ...save.ownedHeroes.filter((id) => id !== FIRST)]).map(heroArt);
    const party = run ? run.heroes.filter(h => h.currentHP > 0) : !settled ? [makeHero('hero_morrow', 0)] : [];
    keyIdx %= keys.length;
    const dots = pages.dots();
    host.innerHTML = `<div class="screen title${save.clearedActs.length === 3 ? ' mended' : ''}">
      ${painting(keys[keyIdx], 'key on')}
      ${party.length ? `<div class="road-company" aria-hidden="true">${party.map(h => heroFigure(h.spritePath)).join('')}</div>` : ''}
      <div class="veil"></div>
      <div class="title-lockup z">
        <h1>Opalescent<i class="seam" aria-hidden="true"></i></h1>
        ${shardsHtml(save.clearedActs)}
        <div class="actions">
          <button type="button" class="btn" id="t-go"${run ? ' aria-describedby="t-run"' : ''}>${run ? 'Continue' : 'Play'}</button>
          ${settled ? `
            ${run && dailyOpen(save) ? '<button type="button" class="btn btn-quiet" id="t-modes">Modes</button>' : ''}
            <button type="button" class="btn btn-quiet" id="t-heroes">Heroes${dots.roster ? READY : ''}</button>
            <button type="button" class="btn btn-quiet" id="t-summon">Summon${dots.banner ? READY : ''}</button>
            <button type="button" class="btn btn-quiet" id="t-goals">Missions${dots.goals ? READY : ''}</button>
            <button type="button" class="btn btn-quiet" id="t-collections">Collections</button>
          ` : ''}
        </div>
        ${run ? `<p class="title-run" id="t-run">${run.daily ? 'Daily Challenge until midnight / ' : ''}${runLine(run)}</p>` : ''}
      </div>
      <button type="button" class="ubtn screen-menu" id="t-settings" aria-label="Settings">${iconSvg('gear', { size: ICON_MD })}</button>
    </div>`;
    clearInterval(keyTimer);
    if (keys.length > 1) keyTimer = window.setInterval(async () => {
      keyIdx = (keyIdx + 1) % keys.length;
      const before = host.querySelector('.title .key.on');
      if (!before) return;
      before.insertAdjacentHTML('afterend', painting(keys[keyIdx], 'key'));
      const next = before.nextElementSibling as HTMLElementTagNameMap['full-painting'];
      await next.shown;
      next.classList.add('on');
      before.classList.remove('on');
      window.setTimeout(() => before.remove(), 1200);
    }, 5200);
    host.querySelector('#t-go')!.addEventListener('click', () => {
      enterLandscape();
      sound.unlock();
      sound.playDepart();
      if (run || save.opening) { play(engine, save); return; }
      chooseMorrowLook(save, () => {
        save.opening = true;
        persist();
        engine.startFirstRun();
      });
    });
    host.querySelector('#t-modes')?.addEventListener('click', () => {
      enterLandscape();
      sound.unlock();
      sound.playTab();
      engine.openModes();
    });
    host.querySelector('#t-settings')!.addEventListener('click', () => {
      sound.unlock();
      sound.playModal();
      openSettings(save);
    });
    host.querySelector('#t-collections')?.addEventListener('click', () => {
      enterLandscape();
      sound.unlock();
      sound.playTab();
      engine.openCollections();
    });
    for (const [id, page] of [['#t-heroes', 'roster'], ['#t-summon', 'banner'], ['#t-goals', 'goals']] as const) {
      host.querySelector(id)?.addEventListener('click', () => {
        enterLandscape();
        sound.unlock();
        sound.playTab();
        pages.open(page);
      });
    }
  }

  return { render, stop: () => clearInterval(keyTimer) };
}
