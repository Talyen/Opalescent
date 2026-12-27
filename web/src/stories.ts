// Personal encounters use a single plan for eligibility, the party preview and commitment.
import type { HeroId } from './content';
import type { Combatant } from './types';

interface Story {
  hero?: HeroId;
  heading: string;
  title: string;
  cta: string;
  result: string;
  rule: string;
  /** The same trouble answered at a different price. */
  other: { title: string; cta: string; result: string; rule: string };
  /** Optional Part II title and result when revisiting this hero's story in a later run. */
  sequel?: { heading: string; title: string; result: string };
}

export const STORIES = {
  challenge: {
    hero: 'hero_duelist', heading: 'The Apprentice’s Challenge', title: 'Let Her Apprentice Draw First Blood',
    cta: 'Yield', result: 'The Apprentice’s First Victory',
    rule: 'Oriel loses 2 Health and restores 4 Sanity\nOther heroes restore 1 Sanity',
    other: { title: 'Teach Until Nightfall', cta: 'Teach', result: 'A Lesson Worth the Night', rule: 'Oriel loses 2 Sanity\nOther heroes restore 3 Health' },
    sequel: { heading: 'The Apprentice’s Return', title: 'Test Her Guard Without Holding Back', result: 'A Blade Worthy of the Road' }
  },
  ledger: {
    hero: 'hero_crimson', heading: 'The Red Ledger', title: 'Buy Back the Debtors’ Names',
    cta: 'Pay', result: 'The Pages Burn',
    rule: 'Vespera loses 3 Health\nOther heroes restore 4 Health',
    other: { title: 'Read the Debts Aloud', cta: 'Read', result: 'The Names Are Heard', rule: 'Vespera loses 3 Sanity\nOther heroes restore 3 Health' },
    sequel: { heading: 'The Last Creditor', title: 'Close the Final Account in Ash', result: 'No Debt Remains' }
  },
  gate: {
    hero: 'hero_bodyguard', heading: 'The Barricaded Door', title: 'Hold the Door for the Children',
    cta: 'Hold', result: 'The Last Child Slips Through',
    rule: 'Rook loses 3 Health\nOther heroes restore 4 Sanity',
    other: { title: 'Share the Watch', cta: 'Share', result: 'The Door Holds Until Dawn', rule: 'Every hero loses 1 Health\nOther heroes restore 3 Sanity' },
    sequel: { heading: 'The Quiet Crossing', title: 'Stand Watch Until Dawn', result: 'The Road Holds' }
  },
  vigil: {
    hero: 'hero_flora', heading: 'The Unfinished Wake', title: 'Sing Until Her Voice Breaks',
    cta: 'Sing', result: 'The Last Voice Fades',
    rule: 'Flora loses 2 Health\nAn Afflicted hero is cured and restores 3 Sanity',
    other: { title: 'Pass the Song Around', cta: 'Join', result: 'Every Voice Carries It', rule: 'Steady heroes lose 1 Sanity\nAn Afflicted hero is cured and restores 1 Sanity' },
    sequel: { heading: 'The Second Candle', title: 'Keep the Flame Through the Mist', result: 'The Wake Is Answered' }
  },
  crossing: {
    hero: 'hero_melanthe', heading: 'The Rope Above the Ice', title: 'Carry the Wounded Across to Shelter',
    cta: 'Cross', result: 'The Rope Holds',
    rule: 'Every hero loses 1 Sanity\nThe most wounded hero restores 6 Health',
    other: { title: 'Go Around by the Ridge', cta: 'Climb', result: 'The Long Way Down', rule: 'Other heroes lose 1 Health\nThe most wounded hero restores 5 Health' },
    sequel: { heading: 'The Frozen Cairn', title: 'Cut a Shorter Path Through the Drift', result: 'Safe Beyond the Ridge' }
  },
  orchard: {
    hero: 'hero_ysabel', heading: 'The Wedding Orchard', title: 'Harvest the Last Bitter Fruit',
    cta: 'Harvest', result: 'One Seed Saved',
    rule: 'Ysabel loses 3 Sanity\nEvery hero restores 3 Health',
    other: { title: 'Share the Thorns', cta: 'Share', result: 'Every Hand Is Scratched', rule: 'Every hero loses 1 Sanity and restores 2 Health' },
    sequel: { heading: 'The Grafted Bough', title: 'Prune the Dead Wood Before Frost', result: 'New Shoots Hold' }
  },
  roll: {
    hero: 'hero_sevra', heading: 'The Missing Company', title: 'Read Every Name Aloud',
    cta: 'Muster', result: 'None Forgotten',
    rule: 'Sevra loses 2 Sanity\nOther heroes restore 3 Sanity',
    other: { title: 'Dig Their Graves', cta: 'Dig', result: 'The Company Rests', rule: 'Sevra loses 3 Health\nOther heroes restore 4 Sanity' },
    sequel: { heading: 'The Broken Standard', title: 'Raise the Banner Over the Ridge', result: 'The Line Stands' }
  },
  ferryman: {
    hero: 'hero_ondine', heading: 'The Ferryman’s Toll', title: 'Trade a Memory of Home',
    cta: 'Trade', result: 'A Seat in the Boat',
    rule: 'Ondine loses 3 Sanity\nA fallen hero revives at 5 Health\nIf none, the weakest restores 5 Health and 2 Sanity',
    other: { title: 'Take the Oars', cta: 'Row', result: 'The Far Bank', rule: 'Ondine loses 4 Health\nA fallen hero revives at 5 Health\nIf none, the weakest restores 5 Health and 2 Sanity' },
    sequel: { heading: 'The Return Oar', title: 'Chart the Current by Starlight', result: 'The Shore Draws Near' }
  },
  milestone: {
    hero: 'hero_morrow', heading: 'The Dark Milestone', title: 'Leave a Splinter to Light the Road',
    cta: 'Leave', result: 'The Road Is Lit',
    rule: 'Morrow loses 3 Health\nOther heroes restore 2 Health and 2 Sanity',
    other: { title: 'Lift the Stone Together', cta: 'Lift', result: 'The Way Is Marked', rule: 'Every hero loses 1 Sanity\nOther heroes restore 3 Health' },
    sequel: { heading: 'The Mended Stone', title: 'Set the Fallen Marker Upright', result: 'A Way Back Home' }
  },
  locket: {
    heading: 'The Last Keepsake', title: 'Give the Fallen a Name to Follow',
    cta: 'Call', result: 'A Heart Answers',
    rule: 'The healthiest hero loses 4 Health\nA fallen hero revives at 4 Health',
    other: { title: 'Call Together', cta: 'Call', result: 'Many Voices Answer', rule: 'Living heroes lose 2 Sanity\nA fallen hero revives at 4 Health' }
  },
  confession: {
    heading: 'The Whispering Glass', title: 'Share the Burden',
    cta: 'Confess', result: 'A Secret Shared',
    rule: 'The hero with the most Sanity loses 3\nAn Afflicted hero is cured and restores 2 Sanity',
    other: { title: 'Hold the Glass Until It Breaks', cta: 'Hold', result: 'The Glass Falls Silent', rule: 'Other heroes lose 2 Health\nAn Afflicted hero is cured and restores 2 Sanity' }
  }
} satisfies Record<string, Story>;

export type StoryId = keyof typeof STORIES;
export const storyIds = Object.keys(STORIES) as StoryId[];
export const isStory = (id: string): id is StoryId => Object.hasOwn(STORIES, id);
/** The second way through a story, as a choice of its own. */
export type StoryChoice = StoryId | `${StoryId}:other`;
export const otherWay = (id: StoryId) => `${id}:other` as const;
export type Lesson = 'yield' | 'teach' | 'pass' | 'unknown';
export function readLesson(value: unknown): Lesson {
  return value === 'yield' || value === 'teach' || value === 'pass' ? value : 'unknown';
}

export const storyFor = (id: StoryId, revisited = false, lesson: Lesson = 'unknown'): Story => {
  const s = STORIES[id];
  if (revisited && 'sequel' in s && s.sequel) {
    const next = { ...s, ...s.sequel };
    if (id !== 'challenge' || lesson === 'unknown') return next;
    if (lesson === 'pass') return { ...STORIES.challenge, heading: 'She Waited at the Gate' };
    const taught = lesson === 'teach';
    return {
      ...next, heading: taught ? 'She Catches the Feint' : 'She Returns Your Salute',
      title: taught ? 'Give Her Your Sword Arm to Test' : 'Let Her Take a Point in Earnest',
      cta: 'Duel', result: taught ? 'Her Point Finds the Gap' : 'A Clean Hit This Time',
      other: { ...s.other, title: taught ? 'Learn Her Counter' : 'Practice Her New Salute',
        cta: 'Practice', result: taught ? 'Oriel Learns a New Guard' : 'Two Blades Rise Together' }
    };
  }
  return s;
};

export interface Change {
  hero: Combatant;
  health: number;
  sanity: number;
  clear: boolean;
}

/** What a story would do to the party, by its first way or its other. Nothing when nobody can pay, or nobody would gain. */
export function planStory(id: StoryId, heroes: Combatant[], maxSanity: number, other = false): Change[] {
  const living = heroes.filter(h => h.currentHP > 0);
  const lead = storyFor(id).hero;
  const speaker = living.find(h => h.id === lead);
  if (lead && !speaker) return [];
  const fallen = heroes.find(h => h.currentHP <= 0);
  const troubled = living.filter(h => h.resolveState === 'afflicted').sort((a, b) => a.sanity - b.sanity)[0];
  const changes: Change[] = [];
  const change = (hero: Combatant, hp: number, sanity: number, clear = false) => {
    const health = Math.min(hero.maxHP, Math.max(0, hero.currentHP) + hp);
    const nerve = Math.min(maxSanity, hero.sanity + sanity);
    if (health !== hero.currentHP || nerve !== hero.sanity || clear) changes.push({ hero, health, sanity: nerve, clear });
  };
  const revive = (hero: Combatant, hp: number) => change(hero, hp, Math.max(0, 4 - hero.sanity), true);
  const cost = (hero: Combatant | undefined, hp: number, sanity: number) =>
    hero && hero.currentHP > hp && (!sanity || hero.sanity > sanity);
  const others = living.filter(h => h !== speaker);
  if (other) return planOther();
  switch (id) {
    case 'challenge':
      if (!speaker || !cost(speaker, 2, 0) || speaker.sanity > 7) return [];
      change(speaker, -2, 4);
      for (const h of others) change(h, 0, 1);
      break;
    case 'ledger':
      if (!speaker || !cost(speaker, 3, 0) || !others.some(h => h.maxHP - h.currentHP >= 4)) return [];
      change(speaker, -3, 0);
      for (const h of others) change(h, 4, 0);
      break;
    case 'gate':
      if (!speaker || !cost(speaker, 3, 0) || !others.some(h => h.sanity <= 6)) return [];
      change(speaker, -3, 0);
      for (const h of others) change(h, 0, 4);
      break;
    case 'vigil':
      if (!speaker || !cost(speaker, 2, 0) || !troubled) return [];
      if (troubled !== speaker) change(speaker, -2, 0);
      change(troubled, troubled === speaker ? -2 : 0, 3, true);
      break;
    case 'crossing': {
      const wounded = living.slice().sort((a, b) => (b.maxHP - b.currentHP) - (a.maxHP - a.currentHP))[0];
      if (!wounded || wounded.maxHP - wounded.currentHP < 4 || living.some(h => h.sanity <= 1)) return [];
      for (const h of living) change(h, h === wounded ? 6 : 0, -1);
      break;
    }
    case 'orchard':
      if (!speaker || !cost(speaker, 0, 3) || !living.some(h => h.maxHP - h.currentHP >= 3)) return [];
      for (const h of living) change(h, 3, h === speaker ? -3 : 0);
      break;
    case 'roll':
      if (!speaker || !cost(speaker, 0, 2) || !others.some(h => h.sanity <= 6)) return [];
      change(speaker, 0, -2);
      for (const h of others) change(h, 0, 3);
      break;
    case 'ferryman': {
      if (!speaker || !cost(speaker, 0, 3)) return [];
      const passenger = others.sort((a, b) => a.currentHP - b.currentHP)[0];
      if (!fallen && (!passenger || passenger.maxHP - passenger.currentHP < 4)) return [];
      change(speaker, 0, -3);
      if (fallen) revive(fallen, 5);
      else change(passenger, 5, 2);
      break;
    }
    case 'milestone':
      if (!speaker || !cost(speaker, 3, 0) || !others.some(h => h.maxHP - h.currentHP >= 2 || h.sanity <= 6)) return [];
      change(speaker, -3, 0);
      for (const h of others) change(h, 2, 2);
      break;
    case 'locket': {
      const bearer = living.sort((a, b) => b.currentHP - a.currentHP)[0];
      if (!bearer || !cost(bearer, 4, 0) || !fallen) return [];
      change(bearer, -4, 0);
      revive(fallen, 4);
      break;
    }
    case 'confession': {
      const friend = living.filter(h => h !== troubled).sort((a, b) => b.sanity - a.sanity)[0];
      if (!troubled || !friend || !cost(friend, 0, 3)) return [];
      change(friend, 0, -3);
      change(troubled, 0, 2, true);
      break;
    }
  }
  return changes;

  function planOther(): Change[] {
    const hurt = (h: Combatant, by: number) => h.maxHP - h.currentHP >= by;
    const all = (hp: number, sanity: number, of = living) => of.every((h) => cost(h, hp, sanity));
    switch (id) {
      case 'challenge':
        if (!speaker || !cost(speaker, 0, 2) || !others.some((h) => hurt(h, 2))) return [];
        change(speaker, 0, -2);
        for (const h of others) change(h, 3, 0);
        break;
      case 'ledger':
        if (!speaker || !cost(speaker, 0, 3) || !others.some((h) => hurt(h, 2))) return [];
        change(speaker, 0, -3);
        for (const h of others) change(h, 3, 0);
        break;
      case 'gate':
        if (!speaker || !all(1, 0) || !others.some((h) => h.sanity < maxSanity)) return [];
        for (const h of living) change(h, -1, h === speaker ? 0 : 3);
        break;
      case 'vigil':
        if (!troubled || !all(0, 1, living.filter((h) => h !== troubled))) return [];
        for (const h of living) change(h, 0, h === troubled ? 1 : -1, h === troubled);
        break;
      case 'crossing': {
        const wounded = living.slice().sort((a, b) => (b.maxHP - b.currentHP) - (a.maxHP - a.currentHP))[0];
        if (!wounded || !hurt(wounded, 4) || !all(1, 0, living.filter((h) => h !== wounded))) return [];
        for (const h of living) change(h, h === wounded ? 5 : -1, 0);
        break;
      }
      case 'orchard':
        if (!all(0, 1) || !living.some((h) => hurt(h, 2))) return [];
        for (const h of living) change(h, 2, -1);
        break;
      case 'roll':
        if (!speaker || !cost(speaker, 3, 0) || !others.some((h) => h.sanity < maxSanity)) return [];
        change(speaker, -3, 0);
        for (const h of others) change(h, 0, 4);
        break;
      case 'ferryman': {
        if (!speaker || !cost(speaker, 4, 0)) return [];
        const passenger = others.sort((a, b) => a.currentHP - b.currentHP)[0];
        if (!fallen && (!passenger || !hurt(passenger, 4))) return [];
        change(speaker, -4, 0);
        if (fallen) revive(fallen, 5);
        else change(passenger, 5, 2);
        break;
      }
      case 'milestone':
        if (!speaker || !all(0, 1) || !others.some((h) => hurt(h, 2))) return [];
        for (const h of living) change(h, h === speaker ? 0 : 3, -1);
        break;
      case 'locket':
        if (!fallen || !all(0, 2)) return [];
        for (const h of living) change(h, 0, -2);
        revive(fallen, 4);
        break;
      case 'confession':
        if (!troubled || !all(2, 0, living.filter((h) => h !== troubled))) return [];
        for (const h of living) change(h, h === troubled ? 0 : -2, h === troubled ? 2 : 0, h === troubled);
        break;
    }
    return changes;
  }
}
