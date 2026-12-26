import { bondLines, type BondRecord, BONDS } from './bonds';
import type { HeroId } from './content';
import type { Rng } from './rng';
import type { AfflictionId, Combatant, VirtueId } from './types';

type Moment = 'frayed' | 'fallen' | 'cured' | 'boss' | 'story';
type Cue = AfflictionId | VirtueId | Moment;
type Lines = readonly [string, string, ...string[]];
/** What a hero says at each moment, and as they rally or break in the way that is theirs. */
type Voice = Record<Moment, Lines> & Partial<Record<AfflictionId | VirtueId, Lines>>;

export const VOICES: Record<HeroId, Voice> = {
  // Oriel treats danger as an audience. Her jokes desert her first.
  hero_duelist: {
    frayed: ['Which of you is laughing?', 'My point keeps wandering.', 'I had a retort for that.', 'Steady, you wretched hand.'],
    fallen: ['Get up. You owe me a bout.', 'I was meant to go first.', 'Oh, damn my slow feet.', 'Keep breathing. I’ll finish this.'],
    cured: ['There’s my good hand.', 'I owe you an apology. Possibly two.', 'I could dance again.', 'Well. That was undignified.'],
    boss: ['I hope someone saw that.', 'I’ll need a taller tale.', 'My compliments to the loser.', 'A bow would hurt just now.'],
    story: ['I taught my apprentice that salute.', 'I remember my first challenge.'],
    focused: ['One perfect thrust.', 'I see the seam.'],
    reckless: ['To hell with form!', 'Any challenger will do!']
  },
  // Vespera hears debts and etiquette even in a slaughter.
  hero_crimson: {
    frayed: ['My glass is rattling.', 'Such a dreadful thirst.', 'I can hear every pulse.', 'Who let the servants stare?'],
    fallen: ['I never gave you leave.', 'That heart was dear to me.', 'Such a waste of good blood.', 'I shall collect what you were owed.'],
    cured: ['My manners return at last.', 'You have the gratitude of my house.', 'The thirst has gone quiet.', 'How very kind. I mean it.'],
    boss: ['Send the bill to the estate.', 'I shall wear red in its memory.', 'A most exhausting guest.', 'Another title lies vacant.'],
    story: ['The seal is mine. So is the debt.', 'My father kept two ledgers.'],
    stalwart: ['I collect in full.', 'Interest accrues in blood.'],
    wrathful: ['Kneel when I speak!', 'I could drain this whole court.']
  },
  // Rook measures the world in reach, weight and promises.
  hero_bodyguard: {
    frayed: ['Can’t feel the straps.', 'Shield’s getting heavy.', 'Was that behind us?', 'I keep counting heads.'],
    fallen: ['I was right here.', 'Should’ve been my ribs.', 'Keep a place behind me.', 'I promised you a road home.'],
    cured: ['I know where I stand again.', 'Thanks for taking my watch.', 'Feels lighter on my arm.', 'I can carry my share now.'],
    boss: ['Anyone need an arm?', 'Let me sit a minute.', 'That dent’s staying.', 'Still got both knees. Good.'],
    story: ['I know that little knock.', 'Small hands on the other side.'],
    vigilant: ['Nothing gets past this rim.', 'Brace. Dig in.'],
    haunted: ['That knock inside the shield…', 'I hear the ones I lost.']
  },
  // Flora tends the dying. Ordinary domestic details matter to her.
  hero_flora: {
    frayed: ['The wick keeps splitting.', 'I smell the sickroom again.', 'Someone’s saying my prayers.', 'My hands leave wax on everything.'],
    fallen: ['Stay warm. Please stay warm.', 'I’ll sit with you after.', 'I haven’t learned your hymn.', 'Oh, love. Already?'],
    cured: ['I can smell bread again.', 'You kept a light for me.', 'I’d forgotten how quiet feels.', 'Thank you for sitting with me.'],
    boss: ['Even that deserved a hymn.', 'I’ll wash my hands twice.', 'Let the poor thing sleep.', 'There’s wax enough to spare.'],
    story: ['I know the verse they left out.', 'We sang this one at home.'],
    inspiring: ['Hum the low part with me.', 'Borrow a little of my light.'],
    despairing: ['All candles end in smoke.', 'No one hears the last verse.']
  },
  // Melanthe speaks sparingly, like a tracker conserving heat.
  hero_melanthe: {
    frayed: ['Tracks in my own prints.', 'I’ve lost north.', 'Wind’s wrong.', 'Cold under the tongue.'],
    fallen: ['One trail ends.', 'I’ll mark this place.', 'Keep the frost off them.', 'Too far to reach.'],
    cured: ['North. There.', 'The ice lets go.', 'I can feel my toes.', 'Clear tracks again.'],
    boss: ['Quiet country now.', 'A long thaw ahead.', 'Big tracks. Short end.', 'The pass is clear.'],
    story: ['Old rope. Fresh knots.', 'I crossed here as a child.'],
    focused: ['One track left.', 'The wind drops.'],
    paranoid: ['I count extra tracks.', 'Keep your distance.']
  },
  // Ysabel is a practical gardener with a widow’s dry wit.
  hero_ysabel: {
    frayed: ['Something’s rooting in my gums.', 'I taste bitter almonds.', 'Did the hedge just sigh?', 'Even the weeds look hungry.'],
    fallen: ['I’ll plant rosemary for you.', 'One grave was quite enough.', 'The earth can wait its turn.', 'Oh, petal. Too soon.'],
    cured: ['Back in season, apparently.', 'The bitterness has passed.', 'Good soil under my nails again.', 'I might see another harvest.'],
    boss: ['That’ll feed a fine orchard.', 'Best burn those clippings.', 'A stubborn root, that one.', 'I do enjoy a good pruning.'],
    story: ['My husband planted our wedding trees.', 'My husband loved the bitter ones.'],
    resilient: ['Perennials come back.', 'New shoots already.'],
    haunted: ['His ring’s in every furrow.', 'The roses smell of him.']
  },
  // Sevra speaks in drill orders, even when addressing herself.
  hero_sevra: {
    frayed: ['Cadence is slipping.', 'Report. Who called my name?', 'Get a grip, Commander.', 'I hear a second drum.'],
    fallen: ['Strike one from the roll.', 'My order. My loss.', 'I’ll write the letter myself.', 'Permission to rest. Granted.'],
    cured: ['I relieve you of command.', 'Orders are clear again.', 'Thank you. Off the record.', 'I’ll take the next watch.'],
    boss: ['Stand down for one minute.', 'Record the cost of this victory.', 'I want a full muster.', 'That earns a stripe.'],
    story: ['I signed those marching orders.', 'I know this company’s colours.'],
    stalwart: ['Put steel behind it!', 'Strike to finish.'],
    paranoid: ['Show me your papers again.', 'I smell mutiny.']
  },
  // Ondine reads the world as a sailor reads water.
  hero_ondine: {
    frayed: ['The tide’s inside my ears.', 'Why are there two moons?', 'I feel the deck tilt.', 'My shadow swims ahead.'],
    fallen: ['Take the rope. Take it!', 'I’ll keep your name afloat.', 'One less star to steer by.', 'I lost you in the swell.'],
    cured: ['Land underfoot at last.', 'I can hear gulls again.', 'The water leaves my lungs.', 'You pulled me clear.'],
    boss: ['A good wind at our backs.', 'The waves will tell that tale.', 'I’ll drink to dry boots.', 'Even leviathans sink.'],
    story: ['That’s my mother’s boat song.', 'The ferryman asks for a memory.'],
    inspiring: ['Sing the rowing song with me.', 'I’ll steer us home.'],
    terrified: ['I can’t see the bottom.', 'Don’t make me dive.']
  },
  // Morrow remembers nothing before the road, so every hurt and kindness is the first of its kind.
  hero_morrow: {
    frayed: ['The seams are pulling.', 'Something in me is ringing.', 'Was I always this cold?', 'Hold together. Just hold.'],
    fallen: ['No. I only just learned your name.', 'I can mend this. Let me mend this.', 'Stay. You know the way back.', 'I will remember this one.'],
    cured: ['There. All my pieces.', 'You found the edges of me.', 'It’s quiet between the cracks.', 'I know my own hands again.'],
    boss: ['It was somebody, once.', 'The road goes on past it.', 'I thought I would feel lighter.', 'One less shadow behind us.'],
    story: ['I think I passed here before.', 'It’s dark. I have light to spare.'],
    vigilant: ['Nothing gets past the light.', 'I’m awake now.'],
    distracted: ['What was I called, before?', 'The colours keep moving.']
  }
};

export interface Speech {
  hero: string;
  name: string;
  cue: Cue | 'camp';
  text: string;
}

/** Rotate through shuffled lines across descents. Never repeat a line within one run. */
export class Voices {
  private bags = new Map<string, string[]>();
  private heard = new Set<string>();
  private last = new Map<string, string>();
  constructor(private rng: Rng) {}

  reset() {
    this.heard.clear();
  }

  speak(hero: Combatant, cue: Cue): Speech | null {
    const lines = VOICES[hero.id as HeroId]?.[cue];
    if (!lines) return null;
    const key = hero.id + cue;
    let bag = this.bags.get(key);
    if (!bag?.length) {
      bag = [...lines];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      if (bag.at(-1) === this.last.get(key)) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
      this.bags.set(key, bag);
    }
    let index = bag.length - 1;
    while (index >= 0 && this.heard.has(bag[index])) index--;
    if (index < 0) return null;
    const [text] = bag.splice(index, 1);
    this.heard.add(text);
    this.last.set(key, text);
    return { hero: hero.id, name: hero.name, cue, text };
  }

  /** At Camp, one of the bonded pairs resting together speaks the furthest line they have reached. */
  speakPair(heroes: readonly Combatant[], record: BondRecord = {}): Speech | null {
    const living = new Map(heroes.filter((h) => h.currentHP > 0).map((h) => [h.id as HeroId, h]));
    const matching = BONDS.filter(({ pair }) => pair.every((id) => living.has(id)))
      .map((bond) => bond.lines[bondLines(record, bond) - 1])
      .filter(({ text }) => !this.heard.has(text));
    if (!matching.length) return null;
    const { speaker: id, text } = matching[Math.floor(this.rng() * matching.length)];
    const speaker = living.get(id)!;
    this.heard.add(text);
    return { hero: speaker.id, name: speaker.name, cue: 'camp', text };
  }
}
