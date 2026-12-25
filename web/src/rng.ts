/** A source of uniform random numbers in [0, 1), like Math.random. */
export type Rng = () => number;

/** A seeded stream whose position can be saved and restored. */
export interface SeededRng extends Rng {
  position: number;
}

/** Small, fast, seedable PRNG (mulberry32). Same seed, same sequence. */
export function seededRng(seed: number): SeededRng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.defineProperty(next, 'position', { get: () => a, set: (at: number) => { a = at >>> 0; } }) as SeededRng;
}

/** Takes one entry out of the pool, by weight. Always one draw, so seeds replay. */
export function takeWeighted<T>(pool: T[], weight: (entry: T) => number, rng: Rng): T {
  const roll = rng() * pool.reduce((sum, entry) => sum + weight(entry), 0);
  let reach = 0;
  let at = 0;
  // Rounding can leave the roll past the end, which means the last one.
  for (; at < pool.length - 1; at++) {
    reach += weight(pool[at]);
    if (roll < reach) break;
  }
  return pool.splice(at, 1)[0];
}

/** Reads `?seed=<int>` so a run can be replayed. Returns null when absent or invalid. */
export function seedFromQuery(search: string): number | null {
  const raw = new URLSearchParams(search).get('seed');
  if (raw === null || !/^\d+$/.test(raw)) return null;
  return Number(raw);
}

/** Keep pack draws independent of combat and reward rolls, including in the simulator. */
export function runRng(seed: number) {
  return { rng: seededRng(seed), packRng: seededRng(seed ^ 0x5041434b), voiceRng: seededRng(seed ^ 0x54414c4b) };
}
