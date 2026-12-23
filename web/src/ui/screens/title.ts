// Title screen: rotating illustrations and main menu.
import { enterLandscape } from '../orientation';
import { sound } from '../../audio';
import type { CombatEngine } from '../../engine';
import type { HubTab } from './hub';
import type { SaveState } from '../../progression';
import type { RunSnapshot } from '../../runSave';
import { heroArt, type HeroId, makeHero, paintingStyle } from '../../content';
import { iconSvg } from '../../icons';
import { ICON_MD } from '../dom';
import { openSettings } from '../settingsSheet';

/** Vespera opens a new game. Every other hero follows once they belong to the player. */
const FIRST: HeroId = 'hero_crimson';

export interface MenuPages {
  open: (page: HubTab) => void;
  /** Pages where the player can spend something now. */
  ready: () => { heroes: boolean; summon: boolean };
}

/** Where a saved run stands, such as Act II with Oriel. */
const runLine = ({ act, leaderId }: RunSnapshot) =>
  `Act ${['I', 'II', 'III'][act - 1]}${leaderId ? ` with ${makeHero(leaderId, 0).name}` : ''}`;

const READY = '<i class="hub-dot" role="img" aria-label="Ready"></i>';

export function createTitleScreen(engine: CombatEngine, host: HTMLElement, save: SaveState, pages: MenuPages) {
  let keyIdx = 0;
  let keyTimer = 0;

  function render() {
    const { run } = save;
    // A saved run is shown by the hero who leads it.
    const keys = (run?.leaderId ? [run.leaderId] : save.titleHero ? [save.titleHero] : [FIRST, ...save.ownedHeroes.filter((id) => id !== FIRST)]).map(heroArt);
    keyIdx %= keys.length;
    const ready = pages.ready();
    host.innerHTML = `<div class="screen title">
      <div class="key a on"></div>
      <div class="key b"></div>
      <div class="veil"></div>
      <div class="title-lockup z">
        <h1>Opalescent</h1>
        <div class="actions">
          <button type="button" class="btn" id="t-go"${run ? ' aria-describedby="t-run"' : ''}>${run ? 'Continue' : 'Play'}</button>
          <button type="button" class="btn btn-quiet" id="t-heroes">Heroes${ready.heroes ? READY : ''}</button>
          <button type="button" class="btn btn-quiet" id="t-summon">Summon${ready.summon ? READY : ''}</button>
          <button type="button" class="btn btn-quiet" id="t-goals">Goals</button>
          <button type="button" class="btn btn-quiet" id="t-collections">Collections</button>
        </div>
        ${run ? `<p class="title-run" id="t-run">${runLine(run)}</p>` : ''}
      </div>
      <button type="button" class="ubtn screen-menu" id="t-settings" aria-label="Settings">${iconSvg('gear', { size: ICON_MD })}</button>
    </div>`;
    const layers = [
      host.querySelector<HTMLElement>('.key.a')!,
      host.querySelector<HTMLElement>('.key.b')!
    ];
    let activeLayer = 0;
    layers[0].style.cssText = paintingStyle(keys[keyIdx]);
    clearInterval(keyTimer);
    if (keys.length > 1) keyTimer = window.setInterval(() => {
      keyIdx = (keyIdx + 1) % keys.length;
      const nextLayer = 1 - activeLayer;
      layers[nextLayer].style.cssText = paintingStyle(keys[keyIdx]);
      layers[nextLayer].classList.add('on');
      layers[activeLayer].classList.remove('on');
      activeLayer = nextLayer;
    }, 5200);
    host.querySelector('#t-go')!.addEventListener('click', () => {
      enterLandscape();
      sound.unlock();
      sound.playConfirm();
      if (run) engine.resumeRun(run);
      else engine.startNewRun();
    });
    host.querySelector('#t-settings')!.addEventListener('click', () => {
      sound.unlock();
      sound.playModal();
      openSettings(save);
    });
    host.querySelector('#t-collections')!.addEventListener('click', () => {
      enterLandscape();
      sound.unlock();
      sound.playConfirm();
      engine.openCollections();
    });
    for (const [id, page] of [['#t-heroes', 'roster'], ['#t-summon', 'banner'], ['#t-goals', 'goals']] as const) {
      host.querySelector(id)!.addEventListener('click', () => {
        enterLandscape();
        sound.unlock();
        sound.playConfirm();
        pages.open(page);
      });
    }
  }

  return { render, stop: () => clearInterval(keyTimer) };
}
