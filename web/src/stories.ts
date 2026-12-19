// Personal encounters use a single plan for eligibility, the party preview and commitment.
import type { HeroId } from './content';
import type { Combatant } from './types';

interface Story {
  hero?: HeroId;
  heading: string;
  title: string;
  cta: string;
  result: string;
  art: string;
  rule: string;
}

export const STORIES = {
  challenge: {
    hero: 'hero_duelist', heading: 'The Apprentice’s Challenge', title: 'Let Her Apprentice Draw First Blood',
    cta: 'Yield', result: 'The Apprentice’s First Victory', art: 'weapon_hero_duelist',
    rule: 'Duelist pays 2 Health to restore 4 Sanity to herself and 1 to each living ally'
  },
  ledger: {
    hero: 'hero_crimson', heading: 'The Red Ledger', title: 'Buy Back the Debtors’ Names',
    cta: 'Pay', result: 'The Pages Burn', art: 'card_crimson_skill',
    rule: 'Crimson pays 3 Health to heal each living ally by 4 Health'
  },
  gate: {
    hero: 'hero_bodyguard', heading: 'The Barricaded Door', title: 'Hold the Door for the Children',
    cta: 'Hold', result: 'The Last Child Slips Through', art: 'weapon_hero_bodyguard',
    rule: 'Bodyguard loses 3 Sanity to restore 4 Sanity to each living ally'
  },
  vigil: {
    hero: 'hero_flora', heading: 'The Unfinished Wake', title: 'Sing the Dead to Rest',
    cta: 'Sing', result: 'The Last Voice Fades', art: 'card_flora_skill',
    rule: 'Flora pays 2 Health to cure the living Afflicted hero with the least Sanity and restore 3 Sanity to them'
  },
  crossing: {
    hero: 'hero_melanthe', heading: 'The Rope Above the Ice', title: 'Take the Short Way Across',
    cta: 'Cross', result: 'The Rope Holds', art: 'card_melanthe_skill',
    rule: 'Living heroes lose 1 Sanity each to restore 6 Health to the survivor missing the most Health'
  },
  orchard: {
    hero: 'hero_ysabel', heading: 'The Wedding Orchard', title: 'Harvest the Last Bitter Fruit',
    cta: 'Harvest', result: 'One Seed Saved', art: 'card_ysabel_basic',
    rule: 'Ysabel loses 3 Sanity to restore 3 Health to each living hero'
  },
  roll: {
    hero: 'hero_sevra', heading: 'The Missing Company', title: 'Read Every Name Aloud',
    cta: 'Muster', result: 'None Forgotten', art: 'weapon_hero_sevra',
    rule: 'Sevra pays 2 Health to restore 3 Sanity to each living hero'
  },
  ferryman: {
    hero: 'hero_ondine', heading: 'The Ferryman’s Toll', title: 'Trade a Memory of Home',
    cta: 'Trade', result: 'A Seat in the Boat', art: 'card_ondine_skill',
    rule: 'Ondine pays 3 Sanity for passage\nA fallen ally revives with 5 Health, at least 4 Sanity and no Virtue or Affliction\nIf everyone is alive, the ally with the least Health regains 5 Health and 2 Sanity'
  },
  locket: {
    heading: 'The Last Keepsake', title: 'Give the Fallen a Name to Follow',
    cta: 'Call', result: 'A Heart Answers', art: 'silver_locket',
    rule: 'The survivor with the most Health pays 4 Health\nA fallen hero revives with 4 Health, at least 4 Sanity and no Virtue or Affliction'
  },
  confession: {
    heading: 'The Whispering Glass', title: 'Share the Burden',
    cta: 'Confess', result: 'A Secret Shared', art: 'glass_bead',
    rule: 'The living Afflicted hero with the least Sanity is cured and regains 2 Sanity\nThe living ally with the most Sanity pays 3 Sanity'
  }
} satisfies Record<string, Story>;

export type StoryId = keyof typeof STORIES;
export const storyIds = Object.keys(STORIES) as StoryId[];
export const isStory = (id: string): id is StoryId => Object.hasOwn(STORIES, id);
export const storyFor = (id: StoryId): Story => STORIES[id];

export interface Change {
  hero: Combatant;
  health: number;
  sanity: number;
  clear: boolean;
}

export function planStory(id: StoryId, heroes: Combatant[], maxSanity: number): Change[] {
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
      if (!speaker || !cost(speaker, 0, 3) || !others.some(h => h.sanity <= 6)) return [];
      change(speaker, 0, -3);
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
      if (!speaker || !cost(speaker, 2, 0) || !living.some(h => h.sanity <= 6)) return [];
      for (const h of living) change(h, h === speaker ? -2 : 0, 3);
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
}
