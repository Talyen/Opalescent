// A plain-text account of a finished run for playtesters to copy. Nothing is sent anywhere.
import { afflictionById, virtueById } from './afflictions';
import { BURDENS } from './deeps';
import type { CombatEngine } from './engine';
import { actName } from './numerals';
import type { RunStats, RunStop, StopKind } from './types';

const OUTCOMES = { victory: 'Victory', defeat: 'Defeat', retreat: 'Retreat' } as const;
const STOPS: Record<StopKind, string> = {
  skirmish: 'Skirmish', battle: 'Battle', elite: 'Elite', event: 'Event', camp: 'Camp', boss: 'Boss'
};
/** A longer gap between updates is time away from the game. */
const IDLE_MS = 60_000;

/** Adds the time since the last update to the run, unless the player stepped away. */
export function addPlayTime(engine: CombatEngine, elapsedMs: number) {
  engine.stats.playedMs = (engine.stats.playedMs ?? 0) + Math.min(Math.max(0, elapsedMs), IDLE_MS);
}

/** What ended the run, once it has. Nothing for a party that walked away. */
export function defeatLine(engine: CombatEngine): string {
  const { lastFall } = engine.stats;
  if (engine.screen !== 'defeat' || !lastFall || engine.heroes.some((h) => h.currentHP > 0)) return '';
  const { name, round, cause } = lastFall;
  return `${name} fell${engine.heroes.length > 1 ? ' last' : ''} in round ${round} to ${cause}`;
}

/** Whole minutes played, at least one. */
export const playedMinutes = (stats: RunStats) => Math.max(1, Math.round((stats.playedMs ?? 0) / 60_000));

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function stopLine(stop: RunStop) {
  const fight = stop.foes?.length
    ? `: ${stop.foes.join(', ')}${stop.rounds ? ` (${plural(stop.rounds, 'round')})` : ''}`
    : '';
  const notes = [
    ...(stop.fallen?.length ? [`Fell: ${stop.fallen.join(', ')}`] : []),
    ...(stop.took ?? [])
  ];
  return `- ${STOPS[stop.kind]}${fight}${notes.length ? `. ${notes.join(', ')}` : ''}`;
}

/** Today's Road in a few lines to send to a friend: how it went, never what waits on it. */
export function dailyResult(engine: CombatEngine): string {
  const fights = engine.path.flatMap((stop) => stop.rounds ? [stop.rounds] : []);
  const rounds = plural(engine.stats.totalRounds, 'round');
  return [
    `Opalescent Daily Challenge, ${engine.daily}`,
    engine.screen === 'victory' ? `Won in ${rounds}` : `${OUTCOMES[engine.screen as keyof typeof OUTCOMES] ?? 'Unfinished'} after ${plural(engine.stats.battlesWon, 'battle')} won`,
    ...(fights.length ? [`Rounds per battle: ${fights.join(', ')}`] : []),
    `Standing: ${engine.heroes.filter((h) => h.currentHP > 0).length} of ${engine.heroes.length}`
  ].join('\n');
}

export function runReport(engine: CombatEngine, build: string): string {
  const { stats } = engine;
  const outcome = OUTCOMES[engine.screen as keyof typeof OUTCOMES] ?? 'Unfinished';
  const leader = engine.heroes.find((h) => h.id === engine.leaderId);
  const party = engine.heroes.map((h) => {
    const mind = h.virtue ? virtueById(h.virtue).name : h.affliction && afflictionById(h.affliction).name;
    return `${h.name} ${h.currentHP}/${h.maxHP} Health, ${h.sanity} Sanity${mind ? `, ${mind}` : ''}`;
  });
  const end = defeatLine(engine);
  const acts = [1, 2, 3].flatMap((act) => {
    const stops = engine.path.filter((stop) => stop.act === act);
    return stops.length ? ['', actName(act), ...stops.map(stopLine)] : [];
  });
  return [
    `Opalescent: ${outcome} ${engine.daily ? `on the Daily Challenge (${engine.daily})` : `in ${actName(engine.act)}`}`,
    `Time: ${stats.playedMs === undefined ? 'unknown' : plural(playedMinutes(stats), 'minute')}`,
    `Build: ${build}`,
    ...(end ? [end] : []),
    '',
    `Leader: ${leader?.name ?? 'none'}`,
    ...(engine.weights.length ? [`Carried from the gate: ${engine.weights.map((id) => BURDENS[id].short).join(' and ')}`] : []),
    ...party.map((line) => `- ${line}`),
    `Curios: ${engine.curios.map((c) => c.name).join(', ') || 'none'}`,
    `Battles won: ${stats.battlesWon} in ${plural(stats.totalRounds, 'round')}`,
    `Resolve checks: ${stats.resolveChecks} (${plural(stats.virtues, 'Virtue')}, ${plural(stats.afflictions, 'Affliction')})`,
    ...acts,
    '',
    'What was fun?',
    'What was confusing?'
  ].join('\n');
}
