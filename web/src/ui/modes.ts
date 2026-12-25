// The ways to play, once there is more than one. Play goes straight to a run until then.
import { makeHero } from '../content';
import { DAILY_NAME, dailyPlan, today } from '../daily';
import { EMBER_ROADS } from '../emberRoads';
import type { CombatEngine } from '../engine';
import { actName } from '../numerals';
import { dailyOpen, DAILY_PRIZE, type SaveState } from '../progression';
import type { RunSnapshot } from '../runSave';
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
  const cards: { id: Mode; title: string; art: string; cta: string; detail: string }[] = [
    {
      id: 'descent', title: 'Descent', art: 'assets/bg/bg_dawn_gate.webp', cta: save.run ? 'Continue' : 'Start Run',
      detail: save.run ? runLine(save.run) : 'Three-act roguelike run with a recruited party\nEach boss guards a weekly chest'
    },
    {
      id: 'daily', title: DAILY_NAME, art: plan.art, cta: savedDaily(save) ? 'Continue' : 'Set Out',
      detail: `One act with ${names[0]}, ${names[1]} and ${names[2]}, the same for everyone\n${best
        ? `Won in ${best} ${best === 1 ? 'round' : 'rounds'} today` : `First win today: ${DAILY_PRIZE.tomes} Tomes and ${DAILY_PRIZE.crests} Crests`}`
    },
    {
      id: 'roads', title: 'Resource Stages', art: EMBER_ROADS.stacks.art, cta: 'Choose',
      detail: 'One battle with your chosen squad\nSpend Embers for Tomes, Ingots or Crests'
    }
  ];
  if (sanctumOpen(save)) {
    const progress = sanctumProgress(save);
    const stages = sanctumStages();
    cards.push({
      id: 'sanctum', title: SANCTUM_NAME, art: stages[0].art, cta: 'Challenge',
      detail: `Hand-pick three heroes at full strength\n${progress.cleared.length} of 3 stages cleared this week`
    });
  }
  return cards.sort((a, b) => Number(b.id === save.lastMode) - Number(a.id === save.lastMode));
}
