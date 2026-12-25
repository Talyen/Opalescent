import type { HeroId } from './content';
import type { Rng } from './rng';
import type { AfflictionId, Combatant, VirtueId } from './types';

type Cue = AfflictionId | VirtueId | 'frayed' | 'fallen' | 'cured' | 'boss' | 'story';
type Voice = Record<Cue, readonly [string, string, ...string[]]>;

export const VOICES: Record<HeroId, Voice> = {
  // Oriel treats danger as an audience. Her jokes desert her first.
  hero_duelist: {
    frayed: ['Which of you is laughing?', 'My point keeps wandering.', 'I had a retort for that.', 'Steady, you wretched hand.'],
    fallen: ['Get up. You owe me a bout.', 'I was meant to go first.', 'Oh, damn my slow feet.', 'Keep breathing. I’ll finish this.'],
    cured: ['There’s my good hand.', 'I owe you an apology. Possibly two.', 'I could dance again.', 'Well. That was undignified.'],
    boss: ['I hope someone saw that.', 'I’ll need a taller tale.', 'My compliments to the loser.', 'A bow would hurt just now.'],
    story: ['I taught my apprentice that salute.', 'I remember my first challenge.'],
    stalwart: ['First blood was a courtesy.', 'Watch the point. Too late.'],
    vigilant: ['Try my guard again.', 'Buttoned up to the chin.'],
    inspiring: ['Chin up. Make it look easy.', 'Follow my feet, darling.'],
    focused: ['One perfect thrust.', 'I see the seam.'],
    resilient: ['I’ve fenced with worse.', 'My second wind has teeth.'],
    terrified: ['Call the bout. Please.', 'I can’t lift the blade.'],
    wrathful: ['Which of you wants a turn?', 'Laugh again. I dare you.'],
    haunted: ['I still feel that first cut.', 'He bows every time I blink.'],
    despairing: ['There’s no finish to this.', 'Why bother with a flourish?'],
    paranoid: ['Hands off my sword arm.', 'Who paid you to stand there?'],
    distracted: ['Was that the second pass?', 'I’ve forgotten the steps.'],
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
    vigilant: ['My gates remain barred.', 'You may approach no further.'],
    inspiring: ['Courage, my guests.', 'Take heart. I have several.'],
    focused: ['One exquisite drop.', 'I have chosen the vintage.'],
    resilient: ['Colour suits me.', 'My line endures.'],
    terrified: ['Draw the curtains. Quickly.', 'I beg to be excused.'],
    wrathful: ['Kneel when I speak!', 'I could drain this whole court.'],
    haunted: ['The family portraits weep.', 'Mother has come to dine.'],
    despairing: ['The house dies with me.', 'My coffers echo.'],
    paranoid: ['You tasted this first, I trust?', 'My own court conspires.'],
    distracted: ['Who was I entertaining?', 'Too many beating hearts.'],
    reckless: ['Let it stain the silk!', 'Bring me whichever is warm.']
  },
  // Rook measures the world in reach, weight and promises.
  hero_bodyguard: {
    frayed: ['Can’t feel the straps.', 'Shield’s getting heavy.', 'Was that behind us?', 'I keep counting heads.'],
    fallen: ['I was right here.', 'Should’ve been my ribs.', 'Keep a place behind me.', 'I promised you a road home.'],
    cured: ['I know where I stand again.', 'Thanks for taking my watch.', 'Feels lighter on my arm.', 'I can carry my share now.'],
    boss: ['Anyone need an arm?', 'Let me sit a minute.', 'That dent’s staying.', 'Still got both knees. Good.'],
    story: ['I know that little knock.', 'Small hands on the other side.'],
    stalwart: ['Put my weight through it.', 'I can hit back, too.'],
    vigilant: ['Nothing gets past this rim.', 'Brace. Dig in.'],
    inspiring: ['Lean on me a while.', 'I’ve got you. Breathe.'],
    focused: ['I know where to plant it.', 'Both hands on the grip.'],
    resilient: ['Ribs’ll mend.', 'I can stand another watch.'],
    terrified: ['I can’t step out.', 'Please take the front.'],
    wrathful: ['Carry your own damned shield!', 'I’m sick of bleeding for you.'],
    haunted: ['That knock inside the shield…', 'I hear the ones I lost.'],
    despairing: ['They always get through.', 'What good’s an oath here?'],
    paranoid: ['I want a wall at my back.', 'Leave the straps alone.'],
    distracted: ['Which side was I covering?', 'I lost the count.'],
    reckless: ['I’ll settle this up close.', 'Don’t wait for cover!']
  },
  // Flora tends the dying. Ordinary domestic details matter to her.
  hero_flora: {
    frayed: ['The wick keeps splitting.', 'I smell the sickroom again.', 'Someone’s saying my prayers.', 'My hands leave wax on everything.'],
    fallen: ['Stay warm. Please stay warm.', 'I’ll sit with you after.', 'I haven’t learned your hymn.', 'Oh, love. Already?'],
    cured: ['I can smell bread again.', 'You kept a light for me.', 'I’d forgotten how quiet feels.', 'Thank you for sitting with me.'],
    boss: ['Even that deserved a hymn.', 'I’ll wash my hands twice.', 'Let the poor thing sleep.', 'There’s wax enough to spare.'],
    story: ['I know the verse they left out.', 'We sang this one at home.'],
    stalwart: ['A clean end is a kindness.', 'Let the flame bite deep.'],
    vigilant: ['Cup your hands like this.', 'I’ll shelter the wick.'],
    inspiring: ['Hum the low part with me.', 'Borrow a little of my light.'],
    focused: ['There. A single flame.', 'I remember every word.'],
    resilient: ['A little warmth works wonders.', 'Still a little oil left.'],
    terrified: ['Please don’t let it go out.', 'I’m afraid to look up.'],
    wrathful: ['Light your own candles!', 'I’ve buried enough of you!'],
    haunted: ['The shroud is breathing.', 'They sing through my teeth.'],
    despairing: ['All candles end in smoke.', 'No one hears the last verse.'],
    paranoid: ['Don’t breathe near my flame.', 'Why are you measuring me?'],
    distracted: ['I’ve skipped a verse.', 'Was it three bells or four?'],
    reckless: ['Let the whole place burn!', 'Spill the oil everywhere!']
  },
  // Melanthe speaks sparingly, like a tracker conserving heat.
  hero_melanthe: {
    frayed: ['Tracks in my own prints.', 'I’ve lost north.', 'Wind’s wrong.', 'Cold under the tongue.'],
    fallen: ['One trail ends.', 'I’ll mark this place.', 'Keep the frost off them.', 'Too far to reach.'],
    cured: ['North. There.', 'The ice lets go.', 'I can feel my toes.', 'Clear tracks again.'],
    boss: ['Quiet country now.', 'A long thaw ahead.', 'Big tracks. Short end.', 'The pass is clear.'],
    story: ['Old rope. Fresh knots.', 'I crossed here as a child.'],
    stalwart: ['Ice cuts clean.', 'Straight to the bone.'],
    vigilant: ['Hard frost holds.', 'Shelter here.'],
    inspiring: ['Step in my prints.', 'Share my coat.'],
    focused: ['One track left.', 'The wind drops.'],
    resilient: ['Blood runs warm.', 'Spring under ice.'],
    terrified: ['Frozen through.', 'Feet won’t move.'],
    wrathful: ['All of you. Dead weight.', 'Quiet or I’ll make it so.'],
    haunted: ['Snow in my lungs again.', 'The buried walk.'],
    despairing: ['Winter wins.', 'No pass through.'],
    paranoid: ['I count extra tracks.', 'Keep your distance.'],
    distracted: ['Lost the spoor.', 'Which way was south?'],
    reckless: ['Straight across the ice!', 'Let it crack.']
  },
  // Ysabel is a practical gardener with a widow’s dry wit.
  hero_ysabel: {
    frayed: ['Something’s rooting in my gums.', 'I taste bitter almonds.', 'Did the hedge just sigh?', 'Even the weeds look hungry.'],
    fallen: ['I’ll plant rosemary for you.', 'One grave was quite enough.', 'The earth can wait its turn.', 'Oh, petal. Too soon.'],
    cured: ['Back in season, apparently.', 'The bitterness has passed.', 'Good soil under my nails again.', 'I might see another harvest.'],
    boss: ['That’ll feed a fine orchard.', 'Best burn those clippings.', 'A stubborn root, that one.', 'I do enjoy a good pruning.'],
    story: ['My husband planted our wedding trees.', 'My husband loved the bitter ones.'],
    stalwart: ['A sharper pair of shears.', 'Cut below the rot.'],
    vigilant: ['Mind the hedge.', 'Thick bark has its uses.'],
    inspiring: ['Up you come, little sprout.', 'A little sun for you.'],
    focused: ['Just the right dose.', 'There’s the taproot.'],
    resilient: ['Perennials come back.', 'New shoots already.'],
    terrified: ['Bury me somewhere soft.', 'I daren’t touch it.'],
    wrathful: ['You’re choking my garden!', 'I should weed you out.'],
    haunted: ['His ring’s in every furrow.', 'The roses smell of him.'],
    despairing: ['Nothing takes here.', 'A whole season wasted.'],
    paranoid: ['Who brewed this, exactly?', 'I know what’s in that cup.'],
    distracted: ['Was it leaf or stem?', 'I’ve mixed up the cuttings.'],
    reckless: ['Scatter the whole handful!', 'Poison the lot!']
  },
  // Sevra speaks in drill orders, even when addressing herself.
  hero_sevra: {
    frayed: ['Cadence is slipping.', 'Report. Who called my name?', 'Get a grip, Commander.', 'I hear a second drum.'],
    fallen: ['Strike one from the roll.', 'My order. My loss.', 'I’ll write the letter myself.', 'Permission to rest. Granted.'],
    cured: ['I relieve you of command.', 'Orders are clear again.', 'Thank you. Off the record.', 'I’ll take the next watch.'],
    boss: ['Stand down for one minute.', 'Record the cost of this victory.', 'I want a full muster.', 'That earns a stripe.'],
    story: ['I signed those marching orders.', 'I know this company’s colours.'],
    stalwart: ['Put steel behind it!', 'Strike to finish.'],
    vigilant: ['Close ranks!', 'Anchor the line.'],
    inspiring: ['On my count. Together.', 'You’ve earned that uniform.'],
    focused: ['Mark set. Execute.', 'All drills lead here.'],
    resilient: ['Fit for duty.', 'Return me to the roll.'],
    terrified: ['I rescind the order.', 'Sound the retreat. Please.'],
    wrathful: ['You call that discipline?', 'Cowards, every last one!'],
    haunted: ['The dead answer roll call.', 'Still marching in my skull.'],
    despairing: ['We’ve spent the reserves.', 'There’s no relief coming.'],
    paranoid: ['Show me your papers again.', 'I smell mutiny.'],
    distracted: ['Repeat the last order.', 'Where’s the blasted map?'],
    reckless: ['Break formation! Charge!', 'No quarter. No reserve.']
  },
  // Ondine reads the world as a sailor reads water.
  hero_ondine: {
    frayed: ['The tide’s inside my ears.', 'Why are there two moons?', 'I feel the deck tilt.', 'My shadow swims ahead.'],
    fallen: ['Take the rope. Take it!', 'I’ll keep your name afloat.', 'One less star to steer by.', 'I lost you in the swell.'],
    cured: ['Land underfoot at last.', 'I can hear gulls again.', 'The water leaves my lungs.', 'You pulled me clear.'],
    boss: ['A good wind at our backs.', 'The waves will tell that tale.', 'I’ll drink to dry boots.', 'Even leviathans sink.'],
    story: ['That’s my mother’s boat song.', 'The ferryman asks for a memory.'],
    stalwart: ['The tide can split a cliff.', 'Full sail into it.'],
    vigilant: ['Hold fast to the rail.', 'Set the anchor deep.'],
    inspiring: ['Sing the rowing song with me.', 'I’ll steer us home.'],
    focused: ['Moon and mast align.', 'A straight silver course.'],
    resilient: ['I rise with the tide.', 'Another breath of salt.'],
    terrified: ['I can’t see the bottom.', 'Don’t make me dive.'],
    wrathful: ['I’ll drag you all under!', 'You’ve run us aground!'],
    haunted: ['The drowned tug at my hem.', 'That bell beneath the waves…'],
    despairing: ['We’ve sailed off the chart.', 'No harbour will have us.'],
    paranoid: ['Who cut my mooring?', 'You’d sell me for passage.'],
    distracted: ['I lost the guiding star.', 'Which moon did I follow?'],
    reckless: ['Loose every line!', 'Let the current choose!']
  },
  // Morrow remembers nothing before the road, so every hurt and kindness is the first of its kind.
  hero_morrow: {
    frayed: ['The seams are pulling.', 'Something in me is ringing.', 'Was I always this cold?', 'Hold together. Just hold.'],
    fallen: ['No. I only just learned your name.', 'I can mend this. Let me mend this.', 'Stay. You know the way back.', 'I will remember this one.'],
    cured: ['There. All my pieces.', 'You found the edges of me.', 'It’s quiet between the cracks.', 'I know my own hands again.'],
    boss: ['It was somebody, once.', 'The road goes on past it.', 'I thought I would feel lighter.', 'One less shadow behind us.'],
    story: ['I think I passed here before.', 'It’s dark. I have light to spare.'],
    stalwart: ['Broken once. Not twice.', 'I set harder than I was.'],
    vigilant: ['Nothing gets past the light.', 'I’m awake now.'],
    inspiring: ['Walk where I’m shining.', 'We are all in pieces. Come on.'],
    focused: ['I see where it will split.', 'Every crack has a start.'],
    resilient: ['Pick up the pieces. Go again.', 'I’ve been worse. I think.'],
    terrified: ['I don’t want to wake there again.', 'Don’t let it go dark.'],
    wrathful: ['Give me back what I was!', 'You will break as I broke!'],
    haunted: ['Someone here has my face.', 'I hear it shatter, over and over.'],
    despairing: ['There was never a whole one.', 'The light only shows more road.'],
    paranoid: ['You knew me. You never said.', 'Which of you broke it?'],
    distracted: ['What was I called, before?', 'The colours keep moving.'],
    reckless: ['Let the splinters fly!', 'What’s one more crack?']
  }
};

export interface Speech {
  hero: string;
  name: string;
  cue: Cue | 'camp';
  text: string;
}

/** Pair-specific banter spoken around a Camp fire when two specific heroes travel together. */
export const PAIR_BANTER: readonly { pair: readonly [HeroId, HeroId]; speaker: HeroId; text: string }[] = [
  { pair: ['hero_duelist', 'hero_bodyguard'], speaker: 'hero_duelist', text: 'Rook, if you take one more blow meant for me, I’ll start charging you tuition.' },
  { pair: ['hero_crimson', 'hero_flora'], speaker: 'hero_crimson', text: 'You keep lighting candles for the dead, Flora. Save one for the living tonight.' },
  { pair: ['hero_melanthe', 'hero_ondine'], speaker: 'hero_ondine', text: 'Ice and tide answer the same moon, Melanthe. You just refuse to look up.' },
  { pair: ['hero_ysabel', 'hero_sevra'], speaker: 'hero_ysabel', text: 'You give orders like a frost, Sevra — sharp enough to keep the weeds down.' },
  { pair: ['hero_morrow', 'hero_duelist'], speaker: 'hero_duelist', text: 'Your blade’s mended crooked, Morrow, and somehow your parry is still cleaner than mine.' },
  { pair: ['hero_morrow', 'hero_crimson'], speaker: 'hero_crimson', text: 'A splinter of the opal in a borrowed hand. Do try not to break it twice, Morrow.' },
  { pair: ['hero_morrow', 'hero_bodyguard'], speaker: 'hero_bodyguard', text: 'You don’t remember where you started, Morrow. Stay behind my shoulder until you do.' },
  { pair: ['hero_morrow', 'hero_flora'], speaker: 'hero_flora', text: 'Sit close to the brazier, Morrow. Even mended stone needs warmth.' },
  { pair: ['hero_bodyguard', 'hero_sevra'], speaker: 'hero_sevra', text: 'Good shield work today, Rook. You’d have made sergeant in my old company.' },
  { pair: ['hero_flora', 'hero_ysabel'], speaker: 'hero_flora', text: 'Rosemary for remembrance and bitter root for the road. We make an odd pair, Ysabel.' }
];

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

  /** Speaks one unheard pair-specific line for two living heroes resting together at Camp. */
  speakPair(heroes: readonly Combatant[]): Speech | null {
    const living = new Map(heroes.filter((h) => h.currentHP > 0).map((h) => [h.id as HeroId, h]));
    const matching = PAIR_BANTER.filter(({ pair, text }) => !this.heard.has(text) && pair.every((id) => living.has(id)));
    if (!matching.length) return null;
    const chosen = matching[Math.floor(this.rng() * matching.length)];
    const speaker = living.get(chosen.speaker);
    if (!speaker) return null;
    this.heard.add(chosen.text);
    return { hero: speaker.id, name: speaker.name, cue: 'camp', text: chosen.text };
  }
}
