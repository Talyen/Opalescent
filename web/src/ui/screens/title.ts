// Title screen: rotating illustrations and main menu.
import { enterLandscape } from '../orientation';
import { sound } from '../../audio';
import type { CombatEngine } from '../../engine';
import type { HubTab } from './hub';
import { dailyOpen, type SaveState } from '../../progression';
import { heroArt, type HeroId, painting } from '../../content';
import { iconSvg } from '../../icons';
import { ICON_MD } from '../dom';
import { play, runLine } from '../modes';
import { playOpening } from '../opening';
import { openSettings } from '../settingsSheet';

/** Vespera opens a new game. Every other hero follows once they belong to the player. */
const FIRST: HeroId = 'hero_crimson';

export interface MenuPages {
  open: (page: HubTab) => void;
  /** Pages with something there for the player now. */
  dots: () => Record<HubTab, boolean>;
}

const READY = '<i class="hub-dot" role="img" aria-label="Something new"></i>';

export function createTitleScreen(engine: CombatEngine, host: HTMLElement, save: SaveState, pages: MenuPages, persist: () => void) {
  let keyIdx = 0;
  let keyTimer = 0;

  function render() {
    const { run } = save;
    // A saved run is shown by the hero who leads it.
    const keys = (run?.leaderId ? [run.leaderId] : save.titleHero ? [save.titleHero] : [FIRST, ...save.ownedHeroes.filter((id) => id !== FIRST)]).map(heroArt);
    keyIdx %= keys.length;
    const dots = pages.dots();
    host.innerHTML = `<div class="screen title">
      ${painting(keys[keyIdx], 'key on')}
      <div class="veil"></div>
      <div class="title-lockup z">
        <h1>Opalescent</h1>
        <div class="actions">
          <button type="button" class="btn" id="t-go"${run ? ' aria-describedby="t-run"' : ''}>${run ? 'Continue' : 'Play'}</button>
          ${run && dailyOpen(save) ? '<button type="button" class="btn btn-quiet" id="t-modes">Modes</button>' : ''}
          <button type="button" class="btn btn-quiet" id="t-heroes">Heroes${dots.roster ? READY : ''}</button>
          <button type="button" class="btn btn-quiet" id="t-summon">Summon${dots.banner ? READY : ''}</button>
          <button type="button" class="btn btn-quiet" id="t-goals">Missions${dots.goals ? READY : ''}</button>
          <button type="button" class="btn btn-quiet" id="t-collections">Collections</button>
        </div>
        ${run ? `<p class="title-run" id="t-run">${runLine(run)}</p>` : ''}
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
      if (save.opening) { play(engine, save); return; }
      playOpening(save, () => {
        save.opening = true;
        persist();
        play(engine, save);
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
    host.querySelector('#t-collections')!.addEventListener('click', () => {
      enterLandscape();
      sound.unlock();
      sound.playTab();
      engine.openCollections();
    });
    for (const [id, page] of [['#t-heroes', 'roster'], ['#t-summon', 'banner'], ['#t-goals', 'goals']] as const) {
      host.querySelector(id)!.addEventListener('click', () => {
        enterLandscape();
        sound.unlock();
        sound.playTab();
        pages.open(page);
      });
    }
  }

  return { render, stop: () => clearInterval(keyTimer) };
}
