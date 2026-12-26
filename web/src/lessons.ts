// First-run lessons: one short line, once, when the question it answers first comes up in battle.
// Pure rules live here; ui/lessonLine.ts shows them.
import { isFrayed } from './engine';
import type { Combatant } from './types';

/** In priority order: the first that applies and has not been learned is shown. */
export const LESSONS = ['cast', 'frayed', 'ready', 'fatigue', 'inspect'] as const;
export type LessonId = (typeof LESSONS)[number];

/** Saves from before lessons existed belong to players who have already fought, so they skip them. */
export function readLessons(raw: unknown, veteran: boolean): LessonId[] {
  if (!Array.isArray(raw)) return veteran ? [...LESSONS] : [];
  return LESSONS.filter((id) => raw.includes(id));
}

interface Moment {
  heroes: Combatant[];
  roundNumber: number;
  fatigueRound: number;
  /** Heroes who could use an Ultimate on this hero's turn. */
  interruptReadyHeroes?: Combatant[];
}

const shakenHero = (heroes: Combatant[]) => heroes.find((h) => h.currentHP > 0 && h.sanity > 0 && isFrayed(h));

/** The lesson for the current hero turn, or null. */
export function lessonFor(at: Moment, learned: readonly LessonId[]): LessonId | null {
  const applies: Record<LessonId, boolean> = {
    cast: true,
    frayed: !!shakenHero(at.heroes),
    ready: !!at.interruptReadyHeroes?.length,
    // The round before the first loss, while there is still a turn to act on it.
    fatigue: at.roundNumber === at.fatigueRound - 1,
    inspect: true
  };
  return LESSONS.find((id) => !learned.includes(id) && applies[id]) ?? null;
}

export function lessonText(id: LessonId, at: Moment, touch: boolean): string {
  switch (id) {
    case 'cast': return 'Choose an ability, then press it again to use it';
    case 'inspect': return `${touch ? 'Hold' : 'Right-click'} an enemy to learn what it can do`;
    case 'ready': return `${at.interruptReadyHeroes?.[0]?.name ?? 'Another hero'}’s Ultimate is ready and won’t use up this turn`;
    case 'fatigue': return `Every hero loses 1 Sanity each round from round ${at.fatigueRound}`;
    case 'frayed': return `At 0 Sanity, ${shakenHero(at.heroes)?.name ?? 'a hero'} gains a Virtue or an Affliction`;
  }
}
