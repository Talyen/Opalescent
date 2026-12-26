// Bonds: ten pairs of heroes who grow closer as they beat act bosses together. Each has three lines. The furthest one
// reached is spoken at Camp, and Heroes keeps every line already reached. A bond tells a story and never adds power.
import type { HeroId } from './content';

export interface Bond {
  pair: readonly [HeroId, HeroId];
  lines: readonly { speaker: HeroId; text: string }[];
}

/** Act bosses a pair must have beaten together before each line. */
export const BOND_STEPS = [0, 2, 5] as const;

export const BONDS: readonly Bond[] = [
  {
    pair: ['hero_duelist', 'hero_bodyguard'],
    lines: [
      { speaker: 'hero_duelist', text: 'Rook, if you take one more blow meant for me, I’ll start charging you tuition.' },
      { speaker: 'hero_bodyguard', text: 'You drop your left shoulder when you’re tired, Oriel. I’ve been standing on that side.' },
      { speaker: 'hero_duelist', text: 'I’ve lost count of the blows you’ve taken for me, Rook. Let me teach you to dodge.' }
    ]
  },
  {
    pair: ['hero_crimson', 'hero_flora'],
    lines: [
      { speaker: 'hero_crimson', text: 'You keep lighting candles for the dead, Flora. Save one for the living tonight.' },
      { speaker: 'hero_flora', text: 'I lit one for your house tonight, Vespera. You needn’t say whose name it was for.' },
      { speaker: 'hero_crimson', text: 'Strike my debt from your candles, Flora. I find I should like to owe you something.' }
    ]
  },
  {
    pair: ['hero_melanthe', 'hero_ondine'],
    lines: [
      { speaker: 'hero_ondine', text: 'Ice and tide answer the same moon, Melanthe. You just refuse to look up.' },
      { speaker: 'hero_melanthe', text: 'I looked up. Clear sky, frost by morning. Your moon was there too.' },
      { speaker: 'hero_ondine', text: 'You left a gap in your tracks tonight, Melanthe, just wide enough for mine.' }
    ]
  },
  {
    pair: ['hero_ysabel', 'hero_sevra'],
    lines: [
      { speaker: 'hero_ysabel', text: 'You give orders like a frost, Sevra, sharp enough to keep the weeds down.' },
      { speaker: 'hero_sevra', text: 'I gave you an order today, Ysabel, and you laughed. I had missed that sound.' },
      { speaker: 'hero_ysabel', text: 'I buried a husband who listened less than you do, Sevra. Sit. The tea is only tea.' }
    ]
  },
  {
    pair: ['hero_morrow', 'hero_duelist'],
    lines: [
      { speaker: 'hero_duelist', text: 'Your blade’s mended crooked, Morrow, and somehow your parry is still cleaner than mine.' },
      { speaker: 'hero_morrow', text: 'My hands know a salute I can’t place, Oriel. Show me yours again?' },
      { speaker: 'hero_duelist', text: 'That salute of yours is mine now, Morrow. If you remember whose it was, tell them I improved it.' }
    ]
  },
  {
    pair: ['hero_morrow', 'hero_crimson'],
    lines: [
      { speaker: 'hero_crimson', text: 'A splinter of the opal in a borrowed hand. Do try not to break it twice, Morrow.' },
      { speaker: 'hero_morrow', text: 'You hold that chalice as if it might crack, Vespera. Cracked things still hold wine.' },
      { speaker: 'hero_crimson', text: 'I have entered you in my ledger, Morrow, under family. The column was otherwise empty.' }
    ]
  },
  {
    pair: ['hero_morrow', 'hero_bodyguard'],
    lines: [
      { speaker: 'hero_bodyguard', text: 'You don’t remember where you started, Morrow. Stay behind my shoulder until you do.' },
      { speaker: 'hero_morrow', text: 'I still don’t know where I started, Rook. I know where I was standing today.' },
      { speaker: 'hero_bodyguard', text: 'Found you a new strap for that sword, Morrow. Walk beside me tomorrow, not behind.' }
    ]
  },
  {
    pair: ['hero_morrow', 'hero_flora'],
    lines: [
      { speaker: 'hero_flora', text: 'Sit close to the brazier, Morrow. Even mended stone needs warmth.' },
      { speaker: 'hero_morrow', text: 'If you ever light a candle for me, Flora, light it for whoever mended me instead.' },
      { speaker: 'hero_flora', text: 'There’ll be a cup by my kettle for you, Morrow. A chipped one. You’d only fuss over a new one.' }
    ]
  },
  {
    pair: ['hero_bodyguard', 'hero_sevra'],
    lines: [
      { speaker: 'hero_sevra', text: 'Good shield work today, Rook. You’d have made sergeant in my old company.' },
      { speaker: 'hero_bodyguard', text: 'You count heads after every fight, Sevra. So do I. We could take turns.' },
      { speaker: 'hero_sevra', text: 'I wrote your name on my roll tonight, Rook. That is not an order. It is a thank you.' }
    ]
  },
  {
    pair: ['hero_flora', 'hero_ysabel'],
    lines: [
      { speaker: 'hero_flora', text: 'Rosemary for remembrance and bitter root for the road. We make an odd pair, Ysabel.' },
      { speaker: 'hero_ysabel', text: 'You weep at every grave, Flora, and I at none. Between us the dead get their due.' },
      { speaker: 'hero_flora', text: 'I planted your bitter root beside my rosemary, Ysabel. They’re holding each other up.' }
    ]
  }
];

/** Act bosses beaten together, by pair. */
export type BondRecord = Record<string, number>;

export const bondKey = (a: string, b: string) => [a, b].sort().join('+');
const KEYS = new Set(BONDS.map(({ pair }) => bondKey(...pair)));

export const readBonds = (raw: unknown): BondRecord => !raw || typeof raw !== 'object' ? {} :
  Object.fromEntries(Object.entries(raw).filter(([key, n]) => KEYS.has(key) && Number.isInteger(n) && n > 0));

/** How many of a bond's lines are open. */
export const bondLines = (record: BondRecord, { pair }: Bond) => BOND_STEPS.filter((at) => (record[bondKey(...pair)] ?? 0) >= at).length;

/** Counts one act boss for every pair in the party who share a bond. */
export function deepen(record: BondRecord, party: readonly string[]): BondRecord {
  const next = { ...record };
  for (const { pair } of BONDS) if (pair.every((id) => party.includes(id))) next[bondKey(...pair)] = (next[bondKey(...pair)] ?? 0) + 1;
  return next;
}

export const bondsOf = (id: HeroId) => BONDS.filter(({ pair }) => pair.includes(id));
