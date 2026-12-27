import type { CombatEngine } from './engine';
import type { SaveState } from './progression';
import type { AppScreen, Combatant } from './types';

import { type Lesson, readLesson } from './stories';

export interface Journal {
  apprentice?: Lesson;
  found: string[];
  fresh: string[];
  encounters: Record<string, number>;
  defeats: Record<string, number>;
  sightings: Record<string, string[]>;
}

/** The places between battles and behind the menus. Each is discovered by going there. */
export const PLACES = {
  gate: 'assets/bg/bg_dawn_gate.webp',
  camp: 'assets/bg/bg_camp.webp',
  loft: 'assets/bg/bg_armory_loft.webp',
  hall: 'assets/bg/bg_bounty_hall.webp',
  archive: 'assets/bg/bg_archive.webp'
} as const;
const PLACE_OF: Partial<Record<AppScreen, string>> = {
  leader: PLACES.gate, camp: PLACES.camp, hub: PLACES.loft, collections: PLACES.archive
};
export const emptyJournal = (): Journal => ({ found: [], fresh: [], encounters: {}, defeats: {}, sightings: {} });

export function readJournal(raw?: Partial<Journal>): Journal {
  const strings = (a: unknown): string[] => Array.isArray(a) ? a.filter(v => typeof v === 'string') : [];
  const counts = (map?: Record<string, number>) =>
    Object.fromEntries(Object.entries(map ?? {}).filter(([, n]) => Number.isSafeInteger(n) && n > 0));
  return {
    ...(raw?.apprentice && { apprentice: readLesson(raw.apprentice) }),
    found: strings(raw?.found), fresh: strings(raw?.fresh),
    encounters: counts(raw?.encounters), defeats: counts(raw?.defeats),
    sightings: Object.fromEntries(Object.entries(raw?.sightings ?? {}).map(([id, paths]) => [id, strings(paths)]))
  };
}

// Each copy in a pack has its own lifetime. Count it once regardless of render frequency.
export function trackDiscoveries(save: SaveState, persist: () => void) {
  const journal = save.journal;
  const met = new WeakSet<Combatant>();
  const fallen = new WeakSet<Combatant>();
  let dirty = false;
  function discover(id: string, highlight = true) {
    if (journal.found.includes(id)) return;
    journal.found.push(id);
    if (highlight) journal.fresh.push(id);
    dirty = true;
  }
  function ownership(highlight: boolean) {
    for (const id of [...save.ownedHeroes, ...save.ownedCharms]) discover(id, highlight);
  }
  ownership(false);
  return (engine: CombatEngine, backdrop: string | null, saveChanged = false) => {
    ownership(true);
    const place = PLACE_OF[engine.screen];
    if (place) discover(place);
    // Known only once answered, so a first meeting never tells its sequel.
    if (engine.screen === 'event' && engine.choiceResult) {
      if (engine.eventId === 'challenge' && !journal.apprentice) {
        journal.apprentice = engine.revisiting ? 'unknown' : engine.takenOffer === 'challenge' ? 'yield'
          : engine.takenOffer === 'challenge:other' ? 'teach' : 'pass';
        dirty = true;
      }
      discover(engine.eventId);
    }
    for (const item of engine.curios) discover(item.id);
    if (engine.screen === 'battle') {
      if (engine.activeResolveEvent) discover(`resolve_${engine.activeResolveEvent.outcomeId}`);
      if (backdrop) discover(backdrop);
      for (const enemy of engine.enemies) {
        const id = enemy.id.replace(/_[bc]$/, '');
        discover(id);
        journal.sightings[id] ??= [];
        const paths = journal.sightings[id];
        if (backdrop && !paths.includes(backdrop)) {
          paths.push(backdrop);
          dirty = true;
        }
        if (!met.has(enemy)) {
          met.add(enemy);
          journal.encounters[id] = (journal.encounters[id] ?? 0) + 1;
          dirty = true;
        }
        if (enemy.currentHP <= 0 && !fallen.has(enemy)) {
          fallen.add(enemy);
          journal.defeats[id] = (journal.defeats[id] ?? 0) + 1;
          dirty = true;
        }
      }
    }
    if (dirty || saveChanged) persist();
    dirty = false;
  };
}
