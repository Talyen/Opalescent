/**
 * Combat keywords. The first 20 match Alchemy's keyword set (all but Mana,
 * which conflicts with Opalescent's cooldown-only design): same ids, labels,
 * colors (except Leech) and effects with shorter descriptions for combat. Sanity and the rules words
 * after it (Detonate, Hasten, Delay, Follow-up, Resonance) are Opalescent's own.
 *
 * Effects are documented in Docs/Keywords.md. Pure rule stubs live in
 * keywordRules.ts; most are not wired into the engine yet.
 */
export type KeywordId =
  | 'physical'
  | 'health'
  | 'block'
  | 'dodge'
  | 'armor'
  | 'forge'
  | 'burn'
  | 'freeze'
  | 'holy'
  | 'poison'
  | 'bleed'
  | 'stun'
  | 'nature'
  | 'archery'
  | 'companion'
  | 'leech'
  | 'wish'
  | 'consume'
  | 'gold'
  | 'thorns'
  | 'sanity'
  | 'detonate'
  | 'hasten'
  | 'delay'
  | 'follow-up'
  | 'resonance';

export interface KeywordDefinition {
  id: KeywordId;
  label: string;
  description: string;
  /** Text color for highlighted keywords. */
  color: string;
  /** Light/dark pair for shine or glow treatments. */
  shine: readonly [light: string, dark: string];
  /** Optional pill background behind the highlighted word. */
  pillBg?: string;
}

type Row = Omit<KeywordDefinition, 'id' | 'label'>;
const row = (description: string, color: string, shine: [string, string], pillBg?: string): Row => ({
  description,
  color,
  shine,
  ...(pillBg && { pillBg })
});

const rule = (description: string) => row(description, '#f3e4ca', ['#f3e4ca', '#cd9b51']);

const ROWS: Record<KeywordId, Row> = {
  physical: row('Reduced by Armor', '#cbd5e1', ['#cbd5e1', '#64748b']),
  health: row('At 0, the combatant falls', '#f87171', ['#f87171', '#b91c1c']),
  block: row('Absorbs damage\nHalves each turn', '#7dd3fc', ['#7dd3fc', '#0ea5e9']),
  dodge: row(
    '5% chance to avoid a hit and its effects\nCaps at 75% for heroes',
    '#bef264',
    ['#bef264', '#65a30d']
  ),
  armor: row(
    'Each stack reduces Physical and Stun damage by 1\nLose 1 when damaged',
    '#9ca3af',
    ['#9ca3af', '#4b5563']
  ),
  forge: row('Each stack adds 1 Physical and Stun damage', '#fdba74', ['#fdba74', '#ea580c']),
  burn: row(
    'Deals damage at turn start, then halves',
    '#fb923c',
    ['#fb923c', '#ea580c']
  ),
  freeze: row(
    'Fills a meter it shares with Stun\nWhen full: Skip a turn',
    '#67e8f9',
    ['#67e8f9', '#06b6d4']
  ),
  holy: row('Ignores Armor', '#fde68a', ['#fde68a', '#d97706']),
  poison: row(
    'Deals damage at turn start, then halves',
    '#15803d',
    ['#15803d', '#14532d']
  ),
  bleed: row(
    'Deals damage at turn start, then halves',
    '#dc2626',
    ['#dc2626', '#7f1d1d']
  ),
  stun: row(
    'Fills a meter it shares with Freeze\nWhen full: Skip a turn',
    '#fcd34d',
    ['#fcd34d', '#d97706']
  ),
  nature: row('Ignores Armor', '#059669', ['#059669', '#064e3b']),
  archery: row('Ranged attacks with varied damage types', '#4d7c0f', ['#4d7c0f', '#1a2e05']),
  companion: row('Summon a creature that acts alongside you', '#78350f', ['#78350f', '#451a03']),
  leech: row('Restore half the damage dealt as Health', '#d1888e', ['#d1888e', '#4c0519']),
  wish: row('Choose a reward', '#f0abfc', ['#f0abfc', '#c026d3']),
  consume: row('Cannot be used again this battle', '#a78bfa', ['#a78bfa', '#6d28d9']),
  gold: row('Spend on goods and services', '#fde047', ['#fde047', '#ca8a04'], 'rgba(253, 224, 71, 0.15)'),
  thorns: row('When hit, spend all Thorns to deal that much Nature damage', '#059669', ['#059669', '#064e3b']),
  sanity: row(
    'At 5 or less, a hero is Frayed\nAt 0, Resolve brings their Virtue or their Affliction',
    '#c8a2f7',
    ['#c8a2f7', '#7c3aed']
  ),
  // Rules words. They share one color, since they name what happens rather than what is held.
  detonate: rule('A status deals all the damage it had left at once'),
  hasten: rule('Move up the turn order\nEach step passes one combatant'),
  delay: rule('Move back in the turn order\nEach step lets one combatant pass'),
  'follow-up': rule('Another hero strikes at once, without using their turn'),
  resonance: rule('Two curios of one family awaken it for the rest of the run')
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const KEYWORDS: Readonly<Record<KeywordId, KeywordDefinition>> = Object.fromEntries(
  (Object.entries(ROWS) as Array<[KeywordId, Row]>).map(([id, r]) => [id, { id, label: capitalize(id), ...r }])
) as Record<KeywordId, KeywordDefinition>;

/** Words recognized in text for each keyword, including inflections. */
const KEYWORD_WORDS: Record<KeywordId, readonly string[]> = {
  dodge: ['Dodge', 'Dodges', 'Dodged', 'Dodging'],
  physical: ['Physical'],
  stun: ['Stun', 'Stunned'],
  block: ['Block'],
  forge: ['Forge'],
  armor: ['Armor'],
  health: ['Health'],
  gold: ['Gold'],
  holy: ['Holy'],
  wish: ['Wish'],
  consume: ['Consume', 'Consumed'],
  poison: ['Poison', 'Poisoned'],
  bleed: ['Bleed', 'Bleeds', 'Bleeding'],
  leech: ['Leech', 'Leeches', 'Leeching'],
  freeze: ['Freeze', 'Freezes', 'Frozen'],
  burn: ['Burn', 'Burns', 'Burning'],
  companion: ['Companion', 'Companions'],
  nature: ['Nature'],
  archery: ['Archery'],
  thorns: ['Thorns', 'Thorn'],
  // States and outcomes of losing Sanity share its color.
  sanity: ['Sanity', 'Frayed', 'Resolve', 'Virtue', 'Virtues', 'Affliction', 'Afflictions', 'Afflicted'],
  detonate: ['Detonate', 'Detonates', 'Detonated', 'Detonating'],
  hasten: ['Hasten', 'Hastens', 'Hastened', 'Hastening'],
  delay: ['Delay', 'Delays', 'Delayed', 'Delaying'],
  'follow-up': ['Follow-up', 'Follow-ups', 'Follows up'],
  resonance: ['Resonance', 'Resonances']
};

const aliasToId = new Map<string, KeywordId>(
  (Object.entries(KEYWORD_WORDS) as Array<[KeywordId, readonly string[]]>).flatMap(([id, words]) =>
    words.map((w) => [w.toLowerCase(), id] as const)
  )
);

export const keywordPattern = new RegExp(
  `\\b(${[...aliasToId.keys()].sort((a, b) => b.length - a.length).join('|')})\\b`,
  'gi'
);

/** Keyword ids in first-occurrence order. Never matches word fragments. */
export function extractKeywordIds(text: string): KeywordId[] {
  const ids = new Set<KeywordId>();
  for (const m of text.matchAll(keywordPattern)) ids.add(aliasToId.get(m[0].toLowerCase())!);
  return [...ids];
}

/** Wraps each keyword in a colored <strong>. Input must already be HTML-safe. */
export function highlightKeywords(text: string): string {
  return text.replace(keywordPattern, (word) => {
    const def = KEYWORDS[aliasToId.get(word.toLowerCase())!];
    const pill = def.pillBg ? ` kw-pill" style="--kw:${def.color};--kw-bg:${def.pillBg}` : `" style="--kw:${def.color}`;
    return `<strong class="kw kw-${def.id}${pill}">${word}</strong>`;
  });
}
