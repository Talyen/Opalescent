// Deeper roads: harder places that stand in for an act once a run has opened them, and the burden that opens each one.
import type { BurdenId, DeepId, EncounterId, Ways } from './types';

export interface Deep {
  /** The act it can replace. */
  act: number;
  name: string;
  /** The one rule that changes there, told before the party enters. */
  rule: string;
  pool: EncounterId;
  art: string;
  /** The road every run knows, which stays as it was. */
  known: { name: string; art: string };
}

export const DEEPS: Record<DeepId, Deep> = {
  drowned_kings: {
    act: 2, name: 'The Drowned Kings', pool: 'drowned', art: 'assets/bg/bg_drowned_kings.webp',
    rule: 'The first enemy to fall each battle rises again at half Health',
    known: { name: 'Gallows Wood', art: 'assets/bg/bg_last_orchard.webp' }
  },
  hollow_choir: {
    act: 3, name: 'The Hollow Choir', pool: 'choir', art: 'assets/bg/bg_hollow_choir.webp',
    rule: 'Long battles drain Sanity from round 3, not 5',
    known: { name: 'The Procession', art: 'assets/bg/bg_moonwake_pass.webp' }
  }
};
export const DEEP_REWARD = 'Its boss guards a second weekly chest';
/** The Hollow Choir: the round its battles start to drain Sanity. */
export const CHOIR_FATIGUE_ROUND = 3;

export interface Burden {
  name: string;
  /** What it is called once the player knows it. */
  short: string;
  art: string;
  /** The act whose boss leaves it, and the deeper road the party must have taken there. */
  act: number;
  from?: DeepId;
  /** The road it opens once carried past the next act boss. */
  opens: DeepId;
  /** What it costs the whole party when it is taken up at the gate. */
  shared: string;
  /** What it costs its bearer, alone and with their name. */
  weight: string;
  carry: (hero: string) => string;
}

/** Turns the Champion's Sword adds to its bearer's Ultimate. */
export const SWORD_TURNS = 1;

/** What act bosses leave behind. One hero bears it to the next act boss. */
export const BURDENS: Record<BurdenId, Burden> = {
  sword: {
    name: 'The Champion’s Sword', short: 'Sword', art: 'assets/sprites/portrait_enemy_champion.webp',
    act: 1, opens: 'drowned_kings',
    shared: `Every Ultimate charges ${SWORD_TURNS} turn slower`,
    weight: `Ultimate charges ${SWORD_TURNS} turn slower`,
    carry: (hero) => `${hero}’s Ultimate charges ${SWORD_TURNS} turn slower`
  },
  lantern: {
    name: 'The Witness’s Lantern', short: 'Lantern', art: 'assets/sprites/portrait_enemy_witness.webp',
    act: 2, from: 'drowned_kings', opens: 'hollow_choir',
    shared: 'Nobody restores Sanity at Camp',
    weight: 'Restores no Sanity at Camp',
    carry: (hero) => `${hero} restores no Sanity at Camp`
  }
};

/** What the boss of this act leaves for a party on this road, if its own road is still closed. */
export const burdenLeft = (act: number, deep: DeepId | null, ways: Ways): BurdenId | null =>
  (Object.keys(BURDENS) as BurdenId[]).find((id) => {
    const { act: from, from: road, opens } = BURDENS[id];
    return from === act && !ways.deeps.includes(opens) && (road ? deep === road : ways.burden);
  }) ?? null;

export const NO_WAYS: Ways = { burden: false, deeps: [] };

export const readDeeps = (raw: unknown): DeepId[] =>
  Array.isArray(raw) ? (Object.keys(DEEPS) as DeepId[]).filter((id) => raw.includes(id)) : [];

/** What a saved hero carries. Runs saved before the lantern only marked that they bore the sword. */
export const readBurden = (raw: unknown): BurdenId | undefined =>
  raw === true ? 'sword' : (Object.keys(BURDENS) as BurdenId[]).find((id) => id === raw);

/** Burdens taken up at the gate, in a fixed order. */
export const readWeights = (raw: unknown): BurdenId[] =>
  Array.isArray(raw) ? (Object.keys(BURDENS) as BurdenId[]).filter((id) => raw.includes(id)) : [];
