// Ready-made progress and summon results for QA mode.
import { BONDS, bondKey } from '../bonds';
import { ACHIEVEMENTS } from '../achievements';
import { featuredHero } from '../banners';
import { type HeroId, ROSTER, SUMMONABLE } from '../content';
import { FINAL_ACT } from '../engine';
import { LESSONS } from '../lessons';
import {
  type BannerKind, CHARMS, defaultSave, grantPulledHero, grantPulledWeapon, MAX_HERO_LEVEL, MAX_HERO_RANK, MAX_WEAPON_TIER, type PullResult, type RunRecord,
  type SaveState, SUMMON_HISTORY
} from '../progression';
import { ALL_CURIOS } from './setup';

export const PRESETS = { new: 'New Player', mid: 'Midway', all: 'Everything' } as const;
export type Preset = keyof typeof PRESETS;

const every = <T>(value: T) => Object.fromEntries(ROSTER.map((id) => [id, value])) as Record<HeroId, T>;

const run = (days: number, outcome: RunRecord['outcome'], act: number, party: HeroId[], curios: number, at: number): RunRecord => ({
  at: at - days * 86_400_000, outcome, act, party, curios: ALL_CURIOS.slice(days, days + curios).map((c) => c.id), battles: act * 5, minutes: act * 12
});

export function presetSave(preset: Preset, unlocks: readonly string[], at = Date.now()): SaveState {
  const save = defaultSave();
  if (preset === 'new') return save;
  save.opening = true;
  const runs = [
    run(1, 'victory', FINAL_ACT, ['hero_crimson', 'hero_duelist', 'hero_bodyguard'], 5, at),
    run(2, 'defeat', 2, ['hero_flora', 'hero_melanthe', 'hero_duelist'], 3, at),
    run(4, 'retreat', 1, ['hero_duelist', 'hero_crimson', 'hero_flora'], 0, at)
  ];
  // Someone who has played has met the lessons already.
  save.lessons = [...LESSONS];
  save.seen = ROSTER.map((id) => `hero:${id}`);
  if (preset === 'mid') {
    return {
      ...save, tomes: 16, ingots: 18, crests: 18, opals: 1200, runs: runs.slice(1), runsCompleted: 2, clearedActs: [1], bonds: { [bondKey('hero_duelist', 'hero_bodyguard')]: 1 },
      heroLevels: { hero_duelist: 3, hero_crimson: 2 }, weaponTiers: { hero_duelist: 1 }, heroRanks: { hero_duelist: 2 },
      ownedCharms: CHARMS.slice(0, 3).map((c) => c.id), achievements: ['act_1'],
      journal: { ...save.journal, found: unlocks.filter((_, i) => i % 2 === 0) }
    };
  }
  return {
    ...save, ending: true, tomes: 999, ingots: 999, crests: 999, opals: 99_999, ownedHeroes: [...ROSTER], heroLevels: every(MAX_HERO_LEVEL),
    weaponTiers: every(MAX_WEAPON_TIER), heroRanks: every(MAX_HERO_RANK), ownedCharms: CHARMS.map((c) => c.id), clearedActs: [1, 2, 3],
    bonds: Object.fromEntries(BONDS.map(({ pair }, i) => [bondKey(...pair), 1 + i % 6])),
    runs, runsCompleted: runs.length, achievements: ACHIEVEMENTS.map((a) => a.id), journal: { ...save.journal, found: [...unlocks] }
  };
}

/** Summons that land exactly as asked: a hero, or null for a weapon. Ranks, Crests and history follow the real rules. */
export function pullSet(save: SaveState, banner: BannerKind, wanted: readonly (HeroId | null)[], at = Date.now()): PullResult[] {
  const results = wanted.map((id, i): PullResult => (id ? grantPulledHero(save, banner, id, banner === 'limited' && id === featuredHero()) : grantPulledWeapon(save, banner, SUMMONABLE[(i * 3) % SUMMONABLE.length])));
  const records = results.map(({ heroId, weapon, duplicate, crests }) => ({ at, banner, heroId, weapon, duplicate, crests }));
  save.summons = [...records.reverse(), ...save.summons].slice(0, SUMMON_HISTORY);
  return results;
}

/** Forgets a hero, so their next summon is a first meeting. */
export function forget(save: SaveState, id: HeroId) {
  save.ownedHeroes = save.ownedHeroes.filter((owned) => owned !== id);
  delete save.heroRanks[id];
}
