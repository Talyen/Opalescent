// Title screen: rotating illustrations and main menu.
import { enterLandscape } from '../orientation';
import { sound } from '../../audio';
import type { CombatEngine } from '../../engine';
import type { HubTab } from './hub';
import type { SaveState } from '../../progression';

const TITLE_KEYS = [
  'assets/bg/ult_crimson.webp',
  'assets/bg/ult_duelist.webp',
  'assets/bg/ult_bodyguard.webp',
  'assets/bg/ult_flora.webp',
  'assets/bg/ult_melanthe.webp'
];

export interface MenuPages {
  open: (page: HubTab) => void;
  /** Pages where the player can spend something now. */
  ready: () => { heroes: boolean; summon: boolean };
}

const READY = '<i class="hub-dot" role="img" aria-label="Ready"></i>';

export function createTitleScreen(engine: CombatEngine, host: HTMLElement, save: SaveState, pages: MenuPages) {
  let keyIdx = 0;
  let keyTimer = 0;

  function render() {
    const { run } = save;
    const ready = pages.ready();
    host.innerHTML = `<div class="screen title">
      <div class="key a on"></div>
      <div class="key b"></div>
      <div class="veil"></div>
      <div class="title-lockup z">
        <h1>Opalescent</h1>
        <div class="actions">
          <button type="button" class="btn" id="t-go">${run ? 'Continue' : 'Play'}</button>
          <button type="button" class="btn btn-quiet" id="t-heroes">Heroes${ready.heroes ? READY : ''}</button>
          <button type="button" class="btn btn-quiet" id="t-summon">Summon${ready.summon ? READY : ''}</button>
          <button type="button" class="btn btn-quiet" id="t-collections">Collections</button>
          ${run ? '<button type="button" class="btn btn-quiet" id="t-abandon">Abandon Run</button>' : ''}
        </div>
      </div>
    </div>`;
    const layers = [
      host.querySelector<HTMLElement>('.key.a')!,
      host.querySelector<HTMLElement>('.key.b')!
    ];
    let activeLayer = 0;
    layers[0].style.backgroundImage = `url(${TITLE_KEYS[keyIdx]})`;
    clearInterval(keyTimer);
    keyTimer = window.setInterval(() => {
      keyIdx = (keyIdx + 1) % TITLE_KEYS.length;
      const nextLayer = 1 - activeLayer;
      layers[nextLayer].style.backgroundImage = `url(${TITLE_KEYS[keyIdx]})`;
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
    // Asks once in place, like the Battle Menu.
    const abandon = host.querySelector<HTMLButtonElement>('#t-abandon');
    abandon?.addEventListener('click', () => {
      sound.unlock();
      if (!abandon.classList.contains('armed')) {
        sound.playDeny();
        abandon.classList.add('armed');
        abandon.textContent = 'Abandon this run?';
        return;
      }
      enterLandscape();
      sound.playConfirm();
      if (run) engine.abandonRun(run);
    });
    abandon?.addEventListener('blur', () => {
      abandon.classList.remove('armed');
      abandon.textContent = 'Abandon Run';
    });
    host.querySelector('#t-collections')!.addEventListener('click', () => {
      enterLandscape();
      sound.unlock();
      sound.playConfirm();
      engine.openCollections();
    });
    for (const [id, page] of [['#t-heroes', 'roster'], ['#t-summon', 'banner']] as const) {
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
