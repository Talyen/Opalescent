// Hero Chronicles: short personal letters and memories unlocked at Levels 3, 5 and 7.
// Give players a warm character reward for raising a hero, including the Level 7 honor step.
import type { HeroId } from './content';

export interface Chronicle {
  at: 3 | 5 | 7;
  title: string;
  text: string;
}

export const CHRONICLES: Record<HeroId, readonly [Chronicle, Chronicle, Chronicle]> = {
  hero_morrow: [
    { at: 3, title: 'The First Seam', text: 'The opal in the blade is warm when the road turns cold. Whoever mended it left no mark of their own.' },
    { at: 5, title: 'A Borrowed Name', text: 'You tried three names before settling on Morrow. The others belonged to people who still had somewhere to return.' },
    { at: 7, title: 'What Remains Whole', text: 'You trace the seam in your blade. The cut on your palm follows it exactly, even the little hook at the end.' }
  ],
  hero_duelist: [
    { at: 3, title: 'The Second Salute', text: 'Oriel kept the ribbon from her first lost bout. She says a clean defeat teaches twice what a duel won does.' },
    { at: 5, title: 'An Unsent Letter', text: 'To the master of the high hall: the footwork still holds, even in the mud. Do not tell the juniors.' },
    { at: 7, title: 'After the Curtain', text: 'She fences loudest when the road is quietest, as if the dark might applaud if she finishes on the right beat.' }
  ],
  hero_crimson: [
    { at: 3, title: 'Two Ledgers', text: 'One book held what the county owed her house. The other held what her house could never repay.' },
    { at: 5, title: 'The Last Vintage', text: 'Vespera pours for empty chairs before she eats. Etiquette, she insists, is the last wall before ruin.' },
    { at: 7, title: 'Paid in Full', text: 'When she finally closed the estate gates, she took only the chalice and the key. Neither has ever grown light.' }
  ],
  hero_bodyguard: [
    { at: 3, title: 'The Dent in the Rim', text: 'Rook knows every mark on his blade by the road where he earned it. None of them came from stepping back.' },
    { at: 5, title: 'Night Watch', text: 'Rook sleeps with one boot laced. The last time he took both off, he had to cross a field of broken glass.' },
    { at: 7, title: 'A Road Home', text: 'He has never asked where the company is going, only whether everyone still has strength for the next mile.' }
  ],
  hero_flora: [
    { at: 3, title: 'Tallow and Beeswax', text: 'Rich houses burned beeswax for their dead; hers burned tallow. Flora carries both, so no one leaves unlit.' },
    { at: 5, title: 'The Missing Verse', text: 'She learned the third verse of the wake hymn from a stranger on the ash road and has sung it softly ever since.' },
    { at: 7, title: 'Morning Bread', text: 'When the road ends, she plans to keep a small kitchen with a loud kettle and no candles lit before dusk.' }
  ],
  hero_melanthe: [
    { at: 3, title: 'Three Knots', text: 'Melanthe ties her pack with winter knots that open at a single pull, even with fingers too numb to feel.' },
    { at: 5, title: 'White Country', text: 'She says snow never hides a track for long. It only waits for someone patient enough to read the drift.' },
    { at: 7, title: 'The First Thaw', text: 'She carries a pressed pine needle inside her glove, kept since the last spring she saw from the pass.' }
  ],
  hero_ysabel: [
    { at: 3, title: 'Bitter Root', text: 'Ysabel’s orchard bore nothing sweet after the frost, so she learned which roots healed and which merely ended the argument.' },
    { at: 5, title: 'Widow’s Pruning', text: 'Cut back what is dead before winter, she says, or the whole hedge rots by April. She is not always speaking of trees.' },
    { at: 7, title: 'One Seed Saved', text: 'In her coat pocket sits a single peach stone wrapped in linen, waiting for soil that has never seen ash.' }
  ],
  hero_sevra: [
    { at: 3, title: 'The Muster Roll', text: 'Sevra still writes down the names of every soldier who marched under her, even the ones who never answered a second call.' },
    { at: 5, title: 'Iron Orders', text: 'She never asks a companion to hold a line she has not stood herself. Her voice drops an octave when she means it.' },
    { at: 7, title: 'Last Company', text: 'She calls this small party a company because three people who keep their word are already an army.' }
  ],
  hero_ondine: [
    { at: 3, title: 'Low Tide', text: 'Ondine learned to read the sky from a harbour wall, watching ships return with fewer lanterns than they sailed with.' },
    { at: 5, title: 'The Ferryman’s Coin', text: 'She keeps a silver piece under her tongue on bad nights so she remembers the taste of salt over ash.' },
    { at: 7, title: 'New Moon', text: 'Even the darkest water still answers the moon, she says. You only have to wait for the turn.' }
  ]
};

/** A chapter is earned only by raising a companion who has joined. */
export function earnedChapters(id: HeroId, save?: Pick<import('./progression').SaveState, 'ownedHeroes' | 'heroLevels'>) {
  if (!save?.ownedHeroes.includes(id)) return [];
  return CHRONICLES[id].filter(c => c.at <= (save.heroLevels[id] ?? 1));
}
