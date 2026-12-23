// What a QA address asks for, such as ?qa&stop=elite&act=2&party=ondine,flora,rook. The menu writes the same
// addresses it reads, so any state it can reach can be reloaded, bookmarked or sent to someone.
import { type HeroId, makeHero, ROSTER } from '../content';
import { readDeeps } from '../deeps';
import { type EnemyKey, ENEMIES } from '../enemies';
import { ACTS, type RouteKind, TEST_STOPS, type TestSetup, type TestStop } from '../engine';
import { EVENT_CURIOS, REWARDS } from '../rewards';
import type { Curio, EventId, RewardId } from '../types';
import { EVENTS } from '../ui/screens/event';

export const heroName = (id: HeroId) => makeHero(id, 0).name;
export const HERO_KEYS = Object.fromEntries(ROSTER.map((id) => [heroName(id).toLowerCase(), id])) as Record<string, HeroId>;
export const ALL_CURIOS: readonly Curio[] = [...new Map([...REWARDS.flatMap((r) => (r.curio ? [r.curio] : [])), ...Object.values(EVENT_CURIOS)].map((c) => [c.id, c])).values()];
const ROADS: readonly RouteKind[] = ['battle', 'elite', 'event', 'camp'];

export const defaultSetup = (): TestSetup => ({ stop: 'battle', act: 1, party: ['hero_duelist', 'hero_crimson', 'hero_bodyguard'] });

const has = <T extends string>(options: readonly string[]) => (value: string): value is T => options.includes(value);

/** Reads a setup, or null when the address names no stop. Unknown names are left out rather than failing. */
export function readSetup(params: URLSearchParams): TestSetup | null {
  const list = (key: string) => (params.get(key) ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const stop = params.get('stop');
  if (!stop || !has<TestStop>(TEST_STOPS)(stop)) return null;
  const base = defaultSetup();
  const party = [...new Set(list('party').flatMap((name) => HERO_KEYS[name] ?? []))].slice(0, 3);
  const act = Number(params.get('act'));
  const foes = list('foes').filter(has<EnemyKey>(Object.keys(ENEMIES))).slice(0, 3);
  const offers = list('offers').filter(has<RewardId>(REWARDS.map((r) => r.id))).slice(0, 3);
  const roads = list('roads').filter(has<RouteKind>(ROADS)).slice(0, 2);
  const curios = ALL_CURIOS.filter((c) => list('curios').includes(c.id));
  const event = params.get('event') ?? '';
  const [deep] = readDeeps([params.get('deep')]);
  const level = (key: string, min: number, max: number) => {
    const value = params.get(key);
    return value && Number.isInteger(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : undefined;
  };
  const health = level('health', 1, 100);
  // A hero at 0 Sanity is tested as soon as the battle strains them, so the lowest calm start is 1.
  const sanity = level('sanity', 1, 10);
  return {
    stop,
    act: act >= 1 && act <= ACTS.length && Number.isInteger(act) ? act : base.act,
    party: party.length ? party : base.party,
    ...(foes.length && { foes }),
    ...(offers.length && { offers }),
    ...(roads.length === 2 && { roads }),
    ...(curios.length && { curios }),
    ...(deep && { deep }),
    ...(health !== undefined && { health }),
    ...(sanity !== undefined && { sanity }),
    ...(has<EventId>(Object.keys(EVENTS))(event) && { event })
  };
}

/** The address of a setup, without the leading question mark. */
export function writeSetup(setup: TestSetup, seed?: string | null): string {
  const parts: [string, string | undefined][] = [
    ['stop', setup.stop],
    ['act', String(setup.act)],
    ['party', setup.party.map((id) => heroName(id).toLowerCase()).join(',')],
    ['foes', setup.foes?.join(',')],
    ['event', setup.event],
    ['offers', setup.offers?.join(',')],
    ['roads', setup.roads?.join(',')],
    ['curios', setup.curios?.map((c) => c.id).join(',')],
    ['deep', setup.deep],
    ['health', setup.health?.toString()],
    ['sanity', setup.sanity?.toString()],
    ['seed', seed ?? undefined]
  ];
  return ['qa', ...parts.flatMap(([key, value]) => (value ? [`${key}=${encodeURIComponent(value).replaceAll('%2C', ',')}`] : []))].join('&');
}
