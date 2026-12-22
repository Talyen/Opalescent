// Victory / Defeat / Retreat screen: the word, the path and the rewards banked for later.
import { sound } from '../../audio';
import type { CombatEngine } from '../../engine';
import { GOALS } from '../../goals';
import { iconSvg } from '../../icons';
import { runReport } from '../../runReport';
import { copyText } from '../dom';
import { type Resource, RESOURCES, resourceIcon } from '../resources';
import { charmById, type RunSpoilsSummary } from '../../progression';
import { pathMarks } from './event';

const earned = (key: Resource, amount: number) => `<span>${resourceIcon(key)}<strong>+${amount}</strong> ${RESOURCES[key].name}</span>`;

const ROMAN = ['I', 'II', 'III'];

/** Defeat falls on the landscape of the battle that was lost; Victory has its own art. Retreat leaves from the Camp. */
export function renderResult(engine: CombatEngine, host: HTMLElement, battleBackdrop: string, spoils?: RunSpoilsSummary | null) {
  const win = engine.screen === 'victory';
  const left = engine.screen === 'retreat';
  const art = win ? 'assets/bg/ult_bodyguard.webp' : left ? 'assets/bg/bg_shrine.webp' : battleBackdrop;
  const parts: string[] = [];
  if (spoils) {
    if (spoils.xp > 0) parts.push(earned('xp', spoils.xp));
    if (spoils.materials > 0) parts.push(earned('materials', spoils.materials));
    if (spoils.opals > 0) parts.push(earned('opals', spoils.opals));
    if (spoils.chests.length > 0) {
      parts.push(`<span>Chest ${spoils.chests.map((a) => ROMAN[a - 1]).join(', ')}</span>`);
    }
    for (const goal of GOALS) {
      if (spoils.goals.includes(goal.id)) parts.push(`<span class="goal-done">${iconSvg('check')}${goal.title}</span>`);
    }
    if (spoils.charmFound) {
      const c = charmById(spoils.charmFound);
      if (c) parts.push(`<span>Charm: <strong>${c.name}</strong></span>`);
    }
  }
  const spoilsHtml = parts.length ? `<div class="result-spoils">${parts.join('')}</div>` : '';

  host.innerHTML = `<div class="screen result">
    <div class="key" style="background-image:url(${art})"></div>
    <div class="result-center z">
      <b>${win ? 'Victory' : left ? 'Retreat' : 'Defeat'}</b>
      <div class="result-path">${pathMarks(engine, win ? 'won' : left ? 'left' : 'fell')}</div>
      ${win && engine.speech ? `<div class="party-quote"><strong>${engine.speech.name}</strong> “${engine.speech.text}”</div>` : ''}
      ${spoilsHtml}
      <div class="actions">
        <button type="button" class="btn" id="r-go">Play Again</button>
        <button type="button" class="btn btn-quiet" id="r-heroes">Heroes</button>
        <button type="button" class="btn btn-quiet" id="r-report" aria-live="polite">Copy Report</button>
      </div>
    </div>
  </div>`;
  host.querySelector('#r-go')!.addEventListener('click', () => {
    sound.playConfirm();
    engine.startNewRun();
  });
  host.querySelector('#r-heroes')?.addEventListener('click', () => {
    sound.playConfirm();
    engine.openHub();
  });
  // Taken now, since the engine moves on to the next run.
  const report = runReport(engine, __BUILD__);
  const copy = host.querySelector<HTMLButtonElement>('#r-report')!;
  copy.addEventListener('click', async () => {
    sound.playTargetTick();
    copy.textContent = (await copyText(report)) ? 'Copied' : 'Copy Failed';
  });
}
