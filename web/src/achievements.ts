// Achievements mark what a player has done. Those that come from simply playing open a curio or an event for every
// later run. The rest ask for a particular way to play. Each pays a few Opals once (`featPay` in claims.ts).
import { makeEnemy, ROSTER } from './content';
import type { CombatEngine } from './engine';
import { type EnemyKey, ENEMIES } from './enemies';
import { PROVEN_LEVEL, MAX_WEAPON_TIER } from './limits';
import type { Leaders, RunRecord, SaveState } from './progression';
import { BURDENS, DEEPS } from './deeps';
import type { DeepId, EventId, RewardId } from './types';
import { EVENT_CURIOS, REWARDS } from './rewards';

/** The run being banked, when there is one. */
interface Finish { engine: CombatEngine; record: RunRecord }

interface Achievement {
  id: string;
  name: string;
  how: string;
  /** A painting already in the game, revealed in color once earned. */
  art: string;
  /** Earned by finishing a run, so the result can announce it. The rest are earned in the menus or along the way. */
  run?: boolean;
  met: (save: SaveState, finish?: Finish) => boolean;
  /** How far along the player is, when it takes several steps. */
  steps?: (save: SaveState) => readonly [done: number, of: number];
  /** What it adds to every later run. */
  opens?: { curio: RewardId } | { event: EventId } | { deep: DeepId };
}

const counted = (of: number, done: (save: SaveState) => number) => ({
  met: (save: SaveState) => done(save) >= of,
  steps: (save: SaveState) => [Math.min(of, done(save)), of] as const
});
/** Runs that got as far as a won battle. Setting out and turning back opens nothing. */
const played = (save: SaveState) => save.runs.filter((r) => r.battles > 0).length;
/** Adds whoever led these runs past an act boss or to a win. Kept apart from the history, which forgets older runs. */
export function creditLeaders({ proven, won }: Leaders, runs: readonly RunRecord[]): Leaders {
  const led = (test: (r: RunRecord) => boolean) => runs.filter((r) => !r.daily && test(r)).map((r) => r.party[0]);
  return {
    proven: [...new Set([...proven, ...led((r) => r.act > 1 || r.outcome === 'victory' || (r.bosses ?? 0) > 0)])],
    won: [...new Set([...won, ...led((r) => r.outcome === 'victory')])]
  };
}
const provenLeaders = (save: SaveState) => save.leaders.proven.length;

const won = (finish?: Finish) => finish?.record.outcome === 'victory' && !finish.record.daily;
const curios = [...new Set([...REWARDS.flatMap((r) => (r.curio ? [r.curio.id] : [])), ...Object.values(EVENT_CURIOS).map((c) => c.id)])];
const card = (name: string) => `assets/cards/${name}.webp`;
export const QUICK_MINUTES = 30;

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'first_run', name: 'Set Out', how: 'Finish a run', art: 'assets/bg/road_battle.webp', run: true, ...counted(1, played), opens: { curio: 'iron_rose' } },
  { id: 'act_1', name: 'First Light', how: 'Clear Act I', art: card('offer_brazier'), run: true, met: (s) => s.clearedActs.includes(1), opens: { event: 'altar' } },
  { id: 'act_2', name: 'Deeper Still', how: 'Clear Act II', art: card('event_gate'), run: true, met: (s) => s.clearedActs.includes(2), opens: { event: 'reliquary' } },
  { id: 'act_3', name: 'The Descent', how: 'Clear Act III', art: 'assets/bg/road_elite.webp', run: true, met: (s) => s.clearedActs.includes(3), opens: { curio: 'hourglass' } },
  { id: 'leaders_2', name: 'Second Opinion', how: 'Defeat an act boss with 2 different leaders', art: card('offer_vigil_bell'), run: true,
    ...counted(2, provenLeaders), opens: { curio: 'vigil_bell' } },
  { id: 'runs_5', name: 'Known on the Road', how: 'Finish 5 runs', art: 'assets/bg/road_event.webp', run: true, ...counted(5, played), opens: { event: 'font' } },
  { id: 'leaders_4', name: 'Trusted by Many', how: 'Defeat an act boss with 4 different leaders', art: card('offer_warden_seal'), run: true,
    ...counted(4, provenLeaders), opens: { curio: 'warden_seal' } },
  { id: 'sword', name: 'Laid to Rest', how: `Carry ${BURDENS.sword.name} past the second act boss`, art: card('event_cairn'), run: true,
    met: (s) => s.deepsOpen.includes('drowned_kings'), opens: { deep: 'drowned_kings' } },
  { id: 'drowned_kings', name: 'Below the Salt', how: `Clear ${DEEPS.drowned_kings.name}`, art: DEEPS.drowned_kings.art, run: true,
    met: (s) => s.deepsCleared.includes('drowned_kings') },
  { id: 'lantern', name: 'Lights Out', how: `Win a run carrying ${BURDENS.lantern.name}`, art: BURDENS.lantern.art, run: true,
    met: (s) => s.deepsOpen.includes('hollow_choir'), opens: { deep: 'hollow_choir' } },
  { id: 'hollow_choir', name: 'The Last Note', how: `Win a run through ${DEEPS.hollow_choir.name}`, art: DEEPS.hollow_choir.art, run: true,
    met: (s) => s.deepsCleared.includes('hollow_choir') },
  { id: 'leaders', name: 'Three Banners', how: 'Win a run with 3 different leaders', art: card('event_roll'), run: true,
    met: (s) => s.leaders.won.length >= 3 },
  { id: 'standing', name: 'None Left Behind', how: 'Win a run with every hero standing', art: card('resolve_stalwart'), run: true,
    met: (_, finish) => won(finish) && finish!.engine.heroes.every((h) => h.currentHP > 0) },
  { id: 'calm', name: 'Steady Hands', how: 'Win a run without an Affliction', art: card('resolve_focused'), run: true,
    met: (_, finish) => won(finish) && finish!.engine.stats.afflictions === 0 },
  { id: 'quick', name: 'Borrowed Time', how: `Win a run within ${QUICK_MINUTES} minutes`, art: card('offer_hourglass'), run: true,
    // Runs saved before play was timed do not count.
    met: (_, finish) => won(finish) && !!finish!.engine.stats.playedMs && finish!.record.minutes <= QUICK_MINUTES },
  { id: 'roster', name: 'Full Company', how: 'Recruit every hero', art: 'assets/bg/road_camp.webp', met: (s) => ROSTER.every((id) => s.ownedHeroes.includes(id)) },
  { id: 'level', name: 'Proven', how: `Raise a hero to Level ${PROVEN_LEVEL}`, art: card('offer_medal'),
    met: (s) => Object.values(s.heroLevels).some((level) => level >= PROVEN_LEVEL), opens: { curio: 'mirror_shard' } },
  { id: 'weapon', name: 'Masterwork', how: 'Fully upgrade a weapon', art: card('offer_whetstone'),
    met: (s) => Object.values(s.weaponTiers).some((tier) => tier >= MAX_WEAPON_TIER) },
  { id: 'enemies', name: 'Known Faces', how: 'Defeat every enemy', art: card('event_vigil'),
    met: (s) => (Object.keys(ENEMIES) as EnemyKey[]).every((key) => s.journal.defeats[makeEnemy(key, 0).id] > 0) },
  { id: 'curios', name: 'Reliquary', how: 'Claim every curio', art: card('event_reliquary'), met: (s) => curios.every((id) => s.journal.found.includes(id)) }
];

/** Records everything newly earned. Returns only what the finished run itself earned, in order. */
export function earnAchievements(save: SaveState, finish?: Finish): string[] {
  const earned = ACHIEVEMENTS.filter((a) => !save.achievements.includes(a.id) && a.met(save, finish));
  save.achievements.push(...earned.map((a) => a.id));
  return finish ? earned.filter((a) => a.run).map((a) => a.id) : [];
}

type Offer = RewardId | EventId | DeepId;
type Opening = Achievement & { opens: NonNullable<Achievement['opens']> };
export const OPENINGS = ACHIEVEMENTS.filter((a): a is Opening => !!a.opens);

const openingId = (opens: Opening['opens']) => ('curio' in opens ? opens.curio : 'event' in opens ? opens.event : opens.deep);
const journalId = (opens: Opening['opens']) => ('curio' in opens ? REWARDS.find((r) => r.id === opens.curio)!.curio!.id : openingId(opens));

/** What runs cannot offer yet, deeper roads included. Anything the player has already met stays open, so an older save loses nothing. */
export const closedOffers = (save: SaveState): Offer[] =>
  OPENINGS.filter((a) => !save.achievements.includes(a.id) && !save.journal.found.includes(journalId(a.opens))).map((a) => openingId(a.opens));

/** What has opened since `before` was taken. */
export function openedSince(save: SaveState, before: readonly Offer[]): Opening[] {
  const now = closedOffers(save);
  return OPENINGS.filter(({ opens }) => before.includes(openingId(opens)) && !now.includes(openingId(opens)));
}

/** The nearest thing left to open: the most complete, then the earliest. */
export function nextOpening(save: SaveState): Opening | undefined {
  const share = (a: Opening) => { const [done, of] = a.steps?.(save) ?? [0, 1]; return done / of; };
  const closed = closedOffers(save);
  return OPENINGS.filter((a) => !save.achievements.includes(a.id) && closed.includes(openingId(a.opens))).sort((a, b) => share(b) - share(a))[0];
}

export const readAchievements = (raw: unknown): string[] =>
  Array.isArray(raw) ? ACHIEVEMENTS.map((a) => a.id).filter((id) => raw.includes(id)) : [];
