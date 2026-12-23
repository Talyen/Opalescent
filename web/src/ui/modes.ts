// The ways to play, once there is more than one. Play goes straight to a run until then.
import { makeHero } from '../content';
import { DAILY_NAME, dailyPlan, today } from '../daily';
import type { CombatEngine } from '../engine';
import { dailyOpen, DAILY_PRIZE, type SaveState } from '../progression';
import type { RunSnapshot } from '../runSave';

export type Mode = 'descent' | 'daily';

const ROMAN = ['I', 'II', 'III'];
/** Where a saved run stands, such as Act II with Oriel. */
export const runLine = ({ act, leaderId }: RunSnapshot) =>
  `Act ${ROMAN[act - 1]}${leaderId ? ` with ${makeHero(leaderId, 0).name}` : ''}`;

/** A daily run left on an earlier day is over. */
export const savedDaily = (save: SaveState) => (save.dailyRun?.daily === today() ? save.dailyRun : null);

export function begin(engine: CombatEngine, save: SaveState, mode: Mode) {
  save.lastMode = mode;
  const run = mode === 'daily' ? savedDaily(save) : save.run;
  if (run) engine.resumeRun(run);
  else if (mode === 'daily') engine.startDaily(dailyPlan(today()));
  else engine.startNewRun();
}

/** What Play does: the choice of a way to play, or the only one there is. */
export function play(engine: CombatEngine, save: SaveState) {
  if (dailyOpen(save)) engine.openModes();
  else begin(engine, save, 'descent');
}

/** One card for each way to play, the last one played first. */
export function modeOffers(save: SaveState) {
  const plan = dailyPlan(today());
  const names = plan.party.map((id) => makeHero(id, 0).name);
  const best = save.daily.day === plan.day ? save.daily.rounds : null;
  const cards = [
    {
      id: 'descent' as const, title: 'The Descent', art: 'assets/bg/bg_dawn_gate.webp', cta: save.run ? 'Continue' : 'Set Out',
      detail: save.run ? runLine(save.run) : 'Three acts with a party you gather\nOpens curios, events and roads'
    },
    {
      id: 'daily' as const, title: DAILY_NAME, art: plan.art, cta: savedDaily(save) ? 'Continue' : 'Set Out',
      detail: `One act with ${names[0]}, ${names[1]} and ${names[2]}, the same for everyone\n${best
        ? `Won in ${best} ${best === 1 ? 'round' : 'rounds'} today` : `First win today: ${DAILY_PRIZE.xp} XP and ${DAILY_PRIZE.materials} Materials`}`
    }
  ];
  return save.lastMode === 'daily' ? cards.reverse() : cards;
}
