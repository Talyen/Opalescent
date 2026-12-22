// Achievements mark what a player has done. They pay nothing, so nobody has to play a way they dislike.
import { makeEnemy, ROSTER } from './content';
import type { CombatEngine } from './engine';
import { type EnemyKey, ENEMIES } from './enemies';
import { MAX_HERO_LEVEL, MAX_WEAPON_TIER } from './limits';
import type { RunRecord, SaveState } from './progression';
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
}

const won = (finish?: Finish) => finish?.record.outcome === 'victory';
const curios = [...new Set([...REWARDS.flatMap((r) => (r.curio ? [r.curio.id] : [])), ...Object.values(EVENT_CURIOS).map((c) => c.id)])];
const card = (name: string) => `assets/cards/${name}.webp`;
export const QUICK_MINUTES = 30;

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'act_1', name: 'First Light', how: 'Clear Act I', art: card('offer_brazier'), run: true, met: (s) => s.clearedActs.includes(1) },
  { id: 'act_2', name: 'Deeper Still', how: 'Clear Act II', art: card('event_gate'), run: true, met: (s) => s.clearedActs.includes(2) },
  { id: 'act_3', name: 'The Descent', how: 'Clear Act III', art: 'assets/bg/road_elite.webp', run: true, met: (s) => s.clearedActs.includes(3) },
  { id: 'leaders', name: 'Three Banners', how: 'Win a run with 3 different leaders', art: card('event_roll'), run: true,
    met: (s) => new Set(s.runs.filter((r) => r.outcome === 'victory').map((r) => r.party[0])).size >= 3 },
  { id: 'standing', name: 'None Left Behind', how: 'Win a run with every hero standing', art: card('resolve_stalwart'), run: true,
    met: (_, finish) => won(finish) && finish!.engine.heroes.every((h) => h.currentHP > 0) },
  { id: 'calm', name: 'Steady Hands', how: 'Win a run without an Affliction', art: card('resolve_focused'), run: true,
    met: (_, finish) => won(finish) && finish!.engine.stats.afflictions === 0 },
  { id: 'quick', name: 'Borrowed Time', how: `Win a run within ${QUICK_MINUTES} minutes`, art: card('offer_hourglass'), run: true,
    // Runs saved before play was timed do not count.
    met: (_, finish) => won(finish) && !!finish!.engine.stats.playedMs && finish!.record.minutes <= QUICK_MINUTES },
  { id: 'roster', name: 'Full Company', how: 'Recruit every hero', art: 'assets/bg/road_camp.webp', met: (s) => ROSTER.every((id) => s.ownedHeroes.includes(id)) },
  { id: 'level', name: 'Proven', how: `Raise a hero to Level ${MAX_HERO_LEVEL}`, art: card('offer_medal'),
    met: (s) => Object.values(s.heroLevels).some((level) => level >= MAX_HERO_LEVEL) },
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

export const readAchievements = (raw: unknown): string[] =>
  Array.isArray(raw) ? ACHIEVEMENTS.map((a) => a.id).filter((id) => raw.includes(id)) : [];
