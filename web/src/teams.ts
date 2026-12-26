// Three teams a player keeps for Resource Stages and Weekly Trials. Changing a hero changes the team they stand in.
import type { HeroId } from './content';
import type { SaveState } from './progression';

export const TEAMS = 3;
export type TeamMode = 'roads' | 'sanctum';

export interface Teams {
  parties: HeroId[][];
  /** The team each mode used last. */
  roads: number;
  sanctum: number;
}

export const emptyTeams = (): Teams => ({ parties: Array.from({ length: TEAMS }, () => []), roads: 0, sanctum: 0 });

/** Reads stored teams. A save from before them keeps the party each mode led last, as a team of its own. */
export function readTeams(raw: unknown, road: readonly HeroId[] = [], sanctum: readonly HeroId[] = [], isOwned: (id: unknown) => id is HeroId): Teams {
  const party = (list: unknown) => (Array.isArray(list) ? [...new Set(list.filter(isOwned))].slice(0, 3) : []);
  const base = emptyTeams();
  if (!raw || typeof raw !== 'object') {
    base.parties[0] = party(road);
    if (sanctum.length) {
      base.sanctum = road.length && road.join() !== sanctum.join() ? 1 : 0;
      base.parties[base.sanctum] = party(sanctum);
    }
    return base;
  }
  const stored = raw as Partial<Teams>;
  const at = (n: unknown) => (Number.isInteger(n) && (n as number) >= 0 && (n as number) < TEAMS ? (n as number) : 0);
  return { parties: base.parties.map((_, i) => party(stored.parties?.[i])), roads: at(stored.roads), sanctum: at(stored.sanctum) };
}

/** The team a mode uses, or the party given while that team is still empty. */
export function teamFor(save: SaveState, mode: TeamMode, fallback: readonly HeroId[]): HeroId[] {
  const party = save.teams.parties[save.teams[mode]];
  return party.length === 3 ? [...party] : [...fallback];
}

/** Keeps a changed party as the team its mode uses. */
export function keepTeam(save: SaveState, mode: TeamMode, party: readonly HeroId[]) {
  save.teams.parties[save.teams[mode]] = [...party];
}
