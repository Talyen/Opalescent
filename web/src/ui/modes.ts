// The ways to play, once there is more than one. Play goes straight to a run until then.
import { makeHero } from '../content';
import { DAILY_NAME, dailyPlan, today } from '../daily';
import { EMBER_ROADS } from '../emberRoads';
import type { CombatEngine } from '../engine';
import { actName } from '../numerals';
import { dailyOpen, DAILY_PRIZE, type SaveState } from '../progression';
import type { RunSnapshot } from '../runSave';
import { type Resource, resourceIcon } from './resources';
import { SANCTUM_NAME, sanctumOpen, sanctumProgress, sanctumStages } from '../sanctum';

export type Mode = 'descent' | 'daily' | 'roads' | 'sanctum';

/** Where a saved run stands, such as Act II with Oriel. */
export const runLine = ({ act, leaderId }: RunSnapshot) =>
  `${actName(act)}${leaderId ? ` with ${makeHero(leaderId, 0).name}` : ''}`;

/** A daily run left on an earlier day is over. */
export const savedDaily = (save: SaveState) => (save.dailyRun?.daily === today() ? save.dailyRun : null);

export function begin(engine: CombatEngine, save: SaveState, mode: 'descent' | 'daily') {
  save.lastMode = mode;
  const run = mode === 'daily' ? savedDaily(save) : save.run;
  if (run) engine.resumeRun(run);
  else if (mode === 'daily') engine.startDaily(dailyPlan(today()));
  else engine.startNewRun();
}

export const waitingRun = (save: SaveState) => {
  const daily = savedDaily(save);
  return daily && (save.lastMode === 'daily' || !save.run) ? daily : save.run;
};

/** What Play does: the choice of a way to play, or the only one there is. */
export function play(engine: CombatEngine, save: SaveState) {
  const run = waitingRun(save);
  if (run) begin(engine, save, run.daily ? 'daily' : 'descent');
  else if (dailyOpen(save)) engine.openModes();
  else begin(engine, save, 'descent');
}

export interface ModeOffer {
  id: Mode;
  title: string;
  art: string;
  cta: string;
  /** All of it, for the Descent's own words and for a screen reader. */
  detail: string;
  /** One line for the smaller panels. */
  line: string;
  /** What it pays now, as icons and amounts. */
  pays?: string;
}

const pay = (amounts: readonly (readonly [Resource, number])[]) => amounts.map(([key, n]) => `<span>${resourceIcon(key)}${n}</span>`).join('');

/** One card for each way to play. The Descent leads, and the rest keep their places. */
export function modeOffers(save: SaveState): ModeOffer[] {
  const plan = dailyPlan(today());
  const names = plan.party.map((id) => makeHero(id, 0).name);
  const best = save.daily.day === plan.day ? save.daily.rounds : null;
  const party = `${names[0]}, ${names[1]} and ${names[2]}`;
  const won = best ? `Won in ${best} ${best === 1 ? 'round' : 'rounds'} today` : '';
  const run = save.run ? runLine(save.run) : 'Three acts / 30 to 45 min';
  const cards: ModeOffer[] = [
    { id: 'descent', title: 'Descent', art: 'assets/bg/bg_dawn_gate.webp', cta: save.run ? 'Continue' : 'Start Run', detail: run, line: run },
    {
      id: 'daily', title: DAILY_NAME, art: plan.art, cta: savedDaily(save) ? 'Continue' : 'Start Run',
      detail: `${party}\n${won || `First win today: ${DAILY_PRIZE.tomes} Tomes`}`,
      line: savedDaily(save) ? 'Continue until midnight' : won || 'Loaned party / About 12 min',
      ...(!best && { pays: pay([['tomes', DAILY_PRIZE.tomes]]) })
    },
    {
      id: 'roads', title: 'Resource Stages', art: EMBER_ROADS.stacks.art, cta: 'Open',
      detail: 'One battle for Tomes or Ingots',
      line: 'One battle / Tomes or Ingots'
    }
  ];
  if (sanctumOpen(save)) {
    const { cleared } = sanctumProgress(save);
    const stages = sanctumStages();
    const left = stages.filter(({ stage }) => !cleared.includes(stage)).reduce((sum, { opals }) => sum + opals, 0);
    cards.push({
      id: 'sanctum', title: SANCTUM_NAME, art: stages[0].art, cta: 'Open',
      detail: `${cleared.length} of 3 cleared this week`,
      line: `One battle / ${cleared.length} of 3 cleared`,
      ...(left && { pays: pay([['opals', left]]) })
    });
  }
  return cards;
}
