// Embers bring a run's Tomes, Ingots and Crests home. They return with time, never stop anyone from playing, and
// follow the scale players know from the genre: 1 every 6 minutes, 240 a day.

const EMBER_MS = 6 * 60_000;
/** Three days of rest, so a weekend away wastes nothing. */
export const EMBERS_CAP = 720;
/** Embers for each battle whose rewards come home. A full run is about 16. */
export const BATTLE_EMBERS = 6;

/** Held can fall below 0: any Embers at all cover a whole run, and the rest is paid back first. */
export interface Embers {
  held: number;
  /** When `held` was last right. */
  at: number;
}

export const fullEmbers = (): Embers => ({ held: EMBERS_CAP, at: 0 });

/** What has returned by now, keeping the time already spent on the next one. */
export function embersAt({ held, at }: Embers, now: number): Embers {
  // A clock set back starts the wait again and takes nothing away.
  if (held >= EMBERS_CAP || now < at) return { held: Math.min(EMBERS_CAP, held), at: now };
  const back = Math.floor((now - at) / EMBER_MS);
  return held + back >= EMBERS_CAP ? { held: EMBERS_CAP, at: now } : { held: held + back, at: at + back * EMBER_MS };
}

export const spendEmbers = (embers: Embers, cost: number, now: number): Embers => {
  const { held, at } = embersAt(embers, now);
  return { held: held - cost, at };
};

/** Milliseconds until the bank holds this many. */
export function embersIn(embers: Embers, target: number, now: number): number {
  const { held, at } = embersAt(embers, now);
  return held >= target ? 0 : (target - held) * EMBER_MS - (now - at);
}

/** Reads a stored bank. A save from before Embers starts with a full one. */
export function readEmbers(raw: unknown): Embers {
  const { held, at } = (raw && typeof raw === 'object' ? raw : {}) as Partial<Embers>;
  if (!Number.isInteger(held) || !Number.isFinite(at)) return fullEmbers();
  return { held: Math.max(-EMBERS_CAP, Math.min(EMBERS_CAP, held!)), at: at! };
}
