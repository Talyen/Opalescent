// Deeper roads: harder places that stand in for an act once a run has opened them, and the burden that opens each one.
import type { DeepId, EncounterId, Ways } from './types';

export interface Deep {
  /** The act it can replace, and the act boss whose burden opens it an act later. */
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
    rule: 'The first enemy to fall each battle rises again',
    known: { name: 'Gallows Wood', art: 'assets/bg/bg_last_orchard.webp' }
  }
};
export const DEEP_REWARD = 'Double XP and Materials';

/** What the Last Champion leaves behind. One hero bears it to the next act boss. */
export const BURDEN = {
  name: 'The Champion’s Sword',
  art: 'assets/cards/offer_whetstone.webp',
  opens: 'drowned_kings' as DeepId,
  /** Turns it adds to its bearer's Ultimate. */
  turns: 1
};

export const NO_WAYS: Ways = { burden: false, deeps: [] };

export const readDeeps = (raw: unknown): DeepId[] =>
  Array.isArray(raw) ? (Object.keys(DEEPS) as DeepId[]).filter((id) => raw.includes(id)) : [];
