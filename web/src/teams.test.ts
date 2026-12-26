import { describe, expect, it } from 'vitest';
import { type HeroId, ROSTER } from './content';
import { defaultSave } from './progression';
import { emptyTeams, keepTeam, readTeams, teamFor } from './teams';

const owned = (id: unknown): id is HeroId => (ROSTER as readonly unknown[]).includes(id);
const first: HeroId[] = ['hero_duelist', 'hero_crimson', 'hero_bodyguard'];
const second: HeroId[] = ['hero_morrow', 'hero_flora', 'hero_ondine'];

describe('teams', () => {
  it('keeps each team apart and lets both modes share one', () => {
    const save = defaultSave();
    keepTeam(save, 'roads', first);
    save.teams.sanctum = 1;
    keepTeam(save, 'sanctum', second);
    expect(teamFor(save, 'roads', [])).toEqual(first);
    expect(teamFor(save, 'sanctum', [])).toEqual(second);
    save.teams.sanctum = 0;
    expect(teamFor(save, 'sanctum', second)).toEqual(first);
    save.teams.sanctum = 2;
    expect(teamFor(save, 'sanctum', second)).toEqual(second);
  });

  it('turns the parties of an older save into teams', () => {
    expect(readTeams(undefined, first, second, owned)).toEqual({ parties: [first, second, []], roads: 0, sanctum: 1 });
    expect(readTeams(undefined, first, first, owned)).toEqual({ parties: [first, [], []], roads: 0, sanctum: 0 });
    expect(readTeams(undefined, [], [], owned)).toEqual(emptyTeams());
  });

  it('drops what it does not know', () => {
    expect(readTeams({ parties: [['nobody', 'hero_flora', 'hero_flora']], roads: 9, sanctum: 'x' }, [], [], owned))
      .toEqual({ parties: [['hero_flora'], [], []], roads: 0, sanctum: 0 });
  });
});
