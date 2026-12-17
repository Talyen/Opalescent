// Victory / Defeat screen: the word, and the path showing how far the party came.
import { sound } from '../../audio';
import type { CombatEngine } from '../../engine';
import { pathMarks } from './event';

/** Defeat falls on the landscape of the battle that was lost; Victory has its own art. Retreat leaves from the Camp. */
export function renderResult(engine: CombatEngine, host: HTMLElement, battleBackdrop: string) {
  const win = engine.screen === 'victory';
  const left = engine.screen === 'retreat';
  const art = win ? 'assets/bg/ult_bodyguard.webp' : left ? 'assets/bg/bg_shrine.webp' : battleBackdrop;
  host.innerHTML = `<div class="screen result">
    <div class="key" style="background-image:url(${art})"></div>
    <div class="result-center z">
      <b>${win ? 'Victory' : left ? 'Retreat' : 'Defeat'}</b>
      <div class="result-path">${pathMarks(engine, win ? 'won' : left ? 'left' : 'fell')}</div>
      <button type="button" class="btn" id="r-go">Descend Again</button>
    </div>
  </div>`;
  host.querySelector('#r-go')!.addEventListener('click', () => {
    sound.playConfirm();
    engine.startNewRun();
  });
}
