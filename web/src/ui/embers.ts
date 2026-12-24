// The Embers held, beside the choice of a run, and what they are for on demand.
import { BATTLE_EMBERS, EMBERS_CAP, embersAt, embersIn } from '../embers';
import { iconSvg } from '../icons';
import type { SaveState } from '../progression';
import { CLOSE, openDialog } from './dialogs';
import { amount } from './resources';

export const embersIcon = (size = 22) => iconSvg('campfire', { size, color: 'var(--flame)' });

/** A wait in the largest unit that still says something. */
function wait(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const [n, unit] = minutes >= 48 * 60 ? [Math.ceil(minutes / 1440), 'day'] : minutes >= 60 ? [Math.ceil(minutes / 60), 'hour'] : [minutes, 'minute'];
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** An empty bank says when it is worth something again. Otherwise the number is enough. */
export function embersPurse(save: SaveState, now = Date.now()): string {
  const { held } = embersAt(save.embers, now);
  const back = held > 0 ? '' : `<small>Back in ${wait(embersIn(save.embers, 1, now))}</small>`;
  return `<button type="button" class="embers-purse" id="s-embers" aria-label="${amount(Math.max(0, held))} Embers">${embersIcon()}<b>${amount(Math.max(0, held))}</b>${back}</button>`;
}

export function openEmbers(save: SaveState, now = Date.now()) {
  const { held } = embersAt(save.embers, now);
  const rows = [
    ['Held', `${amount(Math.max(0, held))} of ${amount(EMBERS_CAP)}`],
    ...(held > 0 ? [] : [['Back in', wait(embersIn(save.embers, 1, now))]]),
    ...(held < EMBERS_CAP ? [['Full in', wait(embersIn(save.embers, EMBERS_CAP, now))]] : []),
    ['Returns', '240 a day'],
    ['Each battle won', `${BATTLE_EMBERS} Embers`]
  ];
  const rules = [
    'Embers bring a run’s Ingots and Crests home.',
    'Tomes, goals and unlocks never need them.',
    'An act you fall in uses none, and pays only Tomes.',
    'Any Embers at all cover a whole run.',
    'With none left you can still play as much as you like.'
  ];
  openDialog({
    label: 'Embers',
    html: `<section class="sheet solo z">
      <div class="sheet-body" data-scroll tabindex="0" data-autofocus>
        <h2>Embers</h2>
        <dl class="odds-table">${rows.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>
        <ul class="odds-rules">${rules.map((rule) => `<li>${rule}</li>`).join('')}</ul>
      </div>${CLOSE}
    </section>`
  });
}
