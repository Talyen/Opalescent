// A plain-text account of a finished run for playtesters to copy. Nothing is sent anywhere.
import { afflictionById, virtueById } from './afflictions';
import type { CombatEngine } from './engine';
import type { RunStats, RunStop, StopKind } from './types';

const ROMAN = ['I', 'II', 'III'];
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

export function runReport(engine: CombatEngine, build: string): string {
  const { stats } = engine;
  const outcome = OUTCOMES[engine.screen as keyof typeof OUTCOMES] ?? 'Unfinished';
  const leader = engine.heroes.find((h) => h.id === engine.leaderId);
  const party = engine.heroes.map((h) => {
    const mind = h.virtue ? virtueById(h.virtue).name : h.affliction && afflictionById(h.affliction).name;
    return `${h.name} ${h.currentHP}/${h.maxHP} Health, ${h.sanity} Sanity${mind ? `, ${mind}` : ''}`;
  });
  const acts = [1, 2, 3].flatMap((act) => {
    const stops = engine.path.filter((stop) => stop.act === act);
    return stops.length ? ['', `Act ${ROMAN[act - 1]}`, ...stops.map(stopLine)] : [];
  });
  return [
    `Opalescent: ${outcome} ${engine.daily ? `on Today’s Road (${engine.daily})` : `in Act ${ROMAN[engine.act - 1]}`}`,
    `Time: ${stats.playedMs === undefined ? 'unknown' : plural(playedMinutes(stats), 'minute')}`,
    `Build: ${build}`,
    '',
    `Leader: ${leader?.name ?? 'none'}`,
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
