# Opalescent interface design

**Show the player what matters for the decision in front of them. Let the world carry as much of that information as it can. Make the rest easy to discover.**

Opalescent should feel quiet even when the decision is difficult. A player should be able to read a scene, explore a choice safely, understand its stakes and recognize the result. The pleasure of looking at the world is part of the experience.

## Identity

What makes a screen belong to Opalescent. Lines marked *(inferred)* come from the existing screens and guides, and wait for the owner to confirm or correct them.

- **In one sentence:** walking a dark road beside people worth knowing, with one bright, broken thing in hand. *(inferred)*
- **Made of:** painting, ink and opal. Paintings are the places and the people. [Ink](#ink-and-opal) holds the words. Opal marks the choice.
- **The signature:** Morrow’s mended blade. The opal in it fills the wordmark, the plate and the rim around whatever is chosen, so the interface looks cut from the same stone. Everything near it stays dark and quiet. *(inferred)*
- **Accent:** opal means chosen, or the one thing to press. It is never decoration. Gold means earned or spent, and never marks a selection. The [palette](Palette.md) gives every other color its job.
- **Type:** EB Garamond throughout. Large italics name a screen or a hero, like a title written on a painting. Roman in sentence case does the rest.
- **Motion and sound:** the paintings carry the player from place to place, and a page at rest is still. Blows sound like what they are made of. The longest sounds belong to a summon, a boss, Resolve and the end of a run.
- **Voice:** rules are terse and exact, such as `Battle Start: Gain 2 Block`. People are described by what they do: “He has never asked where the company is going, only whether everyone still has strength for the next mile.” Wrong here: “Unleash your destiny in an epic world of heroes!” *(wrong example inferred)*
- **Withheld:** [what an enemy is about to do](CombatDesignPrinciples.md#1-never-reveal-enemy-intent), always. Habits, weaknesses and turn order can be learned.
- **Never:** a panel over a face, a rainbow gradient standing in for opal, two plated actions on one screen, a tutorial banner, or comic-book panels and skewed boxes borrowed from the illustration style.
- **Best examples** *(chosen from the current build, inferred)*: the **title**, where the blade, the wordmark and Play are visibly one material. **Battle**, where three medallions and a row of faces leave the painting to do the rest. **Battle Spoils**, where the chosen offer is lit and spelled out while the others wait as marks.

## Start with the player’s question

Before adding anything to a screen, name the question it answers, when that question arises and what the player might do differently with the answer. Give each answer one natural home. If the player is already looking there, improve the cue they see there first.

Suppose players keep losing track of their target. Watch where they look as they change targets. Does the right character step forward? Does the light follow? Does the predicted loss appear on that character’s Health bar? Fix the broken connection before adding a target label, arrow or instruction.

## Show, don’t tell

Prefer **diegetic cues** when the world can speak clearly. Wisps gather around a hero as their nerve frays. Keep the landscape true to its setting so the player can see whose Sanity is slipping.

Let interface objects behave consistently too. A raised card invites attention. Color returning to a medallion shows it recharging. A reaction at the point of impact connects cause and effect. Apply light and motion to something meaningful in the scene. In a landscape with no loot to illuminate, light the offered object itself.

Leave room for the illustration. Keep names and effects outside the art. Use spacing, contrast and staging to establish priority before adding frames, badges, labels or another panel. Preserve readable type and generous targets as the screen gets smaller.

**One plated action per screen.** Give the pillowed cabochon opal plate to the primary action of the screen in view. Set secondary actions beside it as quiet inked controls (`btn-quiet`, `hub-chip`) with hairline gold borders so every clickable control reads clearly without competing with the opal plate. On Heroes, Summon and Missions, Level Up, Upgrade, Summon and Claim All hold the plate, while Play/Continue in the top bar stays quiet ink and individual row claims use an opal rim. Mark tabs with an underline as wide as the word. Where a list or a row of tabs runs past its edge, show a thin scrollbar or fade that edge. State a fact once.

## Ink and opal

The interface borrows two things from the paintings. **Ink** makes every surface: warm charcoal with soft cabochon gemstone radii (`--cut-*`) and subtle top-edge specular rim highlights (`--gem-rim`), replacing harsh beveled corners. **Opal** is the only ornament, and it always means something: this is chosen, or this is the one thing to press. If two unrelated things on a screen are opal, one of them is wrong.

**Opal answers light.** Each shard turns to a second color where the light crosses it. One light follows the pointer for every plate and the wordmark, easing after it rather than snapping. A plate starts to catch it about 150px away, so it brightens on approach and dims the same way on leaving. Away from the pointer a slow pass crosses each plate every seven seconds, and it gives way as the pointer nears. A rim glints once as its piece is chosen, then stays still. Nothing in battle glints on its own. Reduced motion keeps only the light under the pointer.

**Icons carry jewel colors,** so they never pass for opal. Each resource and Heroes tab owns one: sapphire for Tomes and Level, copper for Ingots and Weapon, jade for Charm, ruby for Skills, amethyst for Opals. Embers burn in flame.

**Show a resource where it is spent.** Embers stand on Resource Stages and on its panel in Game Modes, and say when they return only once they are gone. Pressing them explains the rest. Each page shows only what it spends, at the top beside Play: Tomes and Ingots on Heroes, Opals on Summon and all three on Missions, which pays them. The button carries the price alone, and when the player is short it says how many more they need.

**On a small screen say less, never smaller.** Battles scale with the window, but pages never draw below 80% (`--menu` in `main.ts`), so reading text stays near 16px and no word falls under about 13px. Everything a finger can press is at least 44px across. When a page no longer fits, drop what is already done, put numbers side by side and let the middle scroll under a fixed action. Do not shrink the type. On Choose a Leader the numbers move beside the name and effects run on side by side, so the leader trait is never below the fold. On the narrowest phones Heroes drops a hero’s one-line role, because words never cross a face.

**A dot leads, then leaves.** One small opal diamond means “there is something here for you now”. It leads from the main menu to the page, the hero and the tab, and fades once the player has looked. A dot over a reward stays until the reward is claimed. Dots follow only the last party led out and any hero who has just joined, so a roster of fifty never lights up at once, and nothing points anywhere until the first battle is won. The rules live in `attention.ts`. Never add a dot for something the player cannot act on.

**Rewards are taken, not announced.** The result can claim the rewards just earned. Unclaimed rewards wait on Missions. Pressing it sends the reward flying to the total at the top, which counts up. Nothing waiting ever expires, and Claim All appears once two or more wait. An unfinished goal offers Go, which opens the place where it is done. Each goal leads with a picture of what it asks for, such as the boss, the hero or the charm (`goalArt` in `goals.ts`).

**Teach by play, never by tutorials.** No screen is ever covered to explain another, and no tutorial text banner sits over battle. In the first battle a quiet opal diamond on the selected ability shows what to press until the first move is cast. After the first run, the opal dot guides the player naturally to Heroes and Summon.

**Design every list for fifty heroes.** Up to five leaders stand in a column of faces. Past that the faces fill a grid beside the one chosen. The Heroes rail scrolls and offers All once it overflows, and a grid of more than twelve can be narrowed by keyword. Lists run recent leaders first, then highest level. Use `heroPicker.ts` for any new list of heroes and try it with `/?qa&screen=leader&heroes=50`.

Set everything in EB Garamond. Screen titles, hero names on Heroes and the wordmark are large italics. Everything else is roman in sentence case, without tracked capitals or gradients.

**Let the paintings do the work.** The game's identity is in its art, so a hero's key painting fills the title, Summon, a summoned hero's reveal and Victory. Set words directly on its dark side, without a panel. Never cover a face, and never show a hero the player does not have on the title. In narrow windows the words move below the figure and the painting stands on the hero's face (`paintingStyle` in `content.ts`). On Summon a painting whose face sits under the words slides right until they clear it. Give every new painting its place there.

**Show odds as a track.** Use a silhouette until the next hero is guaranteed featured. Then show the current portrait. Both open the featured page. Keep the changeover and the promise beside the count. A single weapon reveal can open its saved tier even before the owner joins.

## Reveal information progressively

Give the player more precision as their interest becomes more specific. These are moments in an interaction. They can all happen on one screen.

| Moment | Player’s question | What Opalescent should show |
| --- | --- | --- |
| At a glance | Where am I and what can I do? | The scene, the acting character and available choices. Keep urgent conditions visible while they matter. |
| Exploring | What would this choice do? | Light the selected thing, reveal its effect nearby and preview changes where they would happen. Keep the choice visible while the player moves to confirm. |
| Inspecting | How much, and why? | A Frayed hero’s status shows remaining Sanity and explains when Resolve is tested. |
| Committing | What am I agreeing to? | A clear action and any material cost or consequence before commitment. Use a short verb such as **Shatter** or **Loot**. |
| Resolving | What changed? | Show the result on the affected character, object or resource. Let temporary feedback recede once the new state is clear. |

Before adding permanent content, finish the sentence “I need this now to decide whether to ...”. Put the answer at the point of choice. Keep comparable facts in the same position across alternatives. Put a rule that changes only the selected item next to it. Use a named control for a longer comparison or a record. Remove repeated information entirely.

- Open Skills for the selected leader or recruit. In Heroes, select one ability to read its current rules and compare the line an alternate form changes. Leave the other abilities in reach. Expand locked forms on demand.
- Separate looking from buying or equipping. Inspecting a future upgrade replaces the purchase action with a way back to the next step. A charm portrait shows who wears it. Selecting a charm reveals its effect. Name the wearer and displaced charm beside Move before changing either hero.
- Use Profile for attributes, battle-start bonuses, the leader trait, current charm and Morrow’s appearance. Level keeps the upgrade, earned stories and bonds together.
- In Controls, show Keyboard or Controller at a time. Keep export and restore visible on Progress. Expand Start Over before offering the two-step erase action, and allow cancellation of a pending import.
- Put History inside Odds & History. Offer ten at once when affordable. Explain its cost and availability in the odds sheet. Never hide the price of a live action.
- In Collections let Filter & Sort temporarily use the section row. Keep the active restriction discoverable when that row closes. Restore the originating portrait after inspecting a past party.
- In Pause keep active burdens and road rules expanded. Let the player open curio descriptions individually. In Profile put potential Resolve outcomes behind At zero Sanity and keep actual conditions visible.

**Minimalism must preserve informed choice.** Show the Sanity cost of the Reliquary alongside its benefits. Tell players what the Elite road costs before they take it.

Keep essential details reachable by touch and keyboard as well as pointer. Make inspection safe. Preserve the current selection when the player looks closer. Give important cues a second way to read when color, sound or a brief animation alone could be missed.

Some uncertainty belongs to the game. The player can inspect enemy abilities and learn habits. [Enemy intent stays private](CombatDesignPrinciples.md#1-never-reveal-enemy-intent) at every level of disclosure.

## Tooltip copy

**Use no periods in tooltip descriptions.** Give each sentence or separate effect its own line. Write the line breaks as `\n` in the source so they survive changes in screen width. Let long lines wrap naturally.

Lead with the action, cost or trigger. Keep amounts, targets, timing and exceptions that affect the decision. Omit words the heading already supplies.

Join short facts with a comma and set a name after its label with a colon, such as `Act II with Oriel` and `Weak to Burn: Delay 1 step`. Write acts in numerals, as in Act II.

Keep a tooltip to three lines or fewer at 1280×720, never with one word left alone on its last line. Say **heroes**, not “living heroes”: only a line about the fallen needs to tell them apart. Skip “up to” and “down to 1”, because the party strip shows the exact result on each hero. There, Health and Sanity share one line under each portrait, clear of the heading. Open a condition with its keyword, such as `Frayed: Deal 1 more damage`. Use the same copy in Profile, the Battle Menu and event outcomes.

For example, Block needs two lines.

> Absorbs damage<br>
> Halves each turn

## Reviewing a screen

- **Look at it at rest.** What draws the eye first? Which visible element could disappear without making the next decision harder?
- **Try two choices.** Can you tell what changed, who is affected and what each choice costs without reading unrelated information?
- **Inspect and return.** Can you get the precise answer where you expected it, without committing or losing your place?
- **Follow the result.** Does the response teach the rule? Once it settles, has the screen returned to a quiet state?

Apply these principles to every screen. The [combat and Pick 3 guide](CombatDesignPrinciples.md) records specific interactions, the [palette](Palette.md) defines visual roles, and the [keyword guide](Keywords.md) owns mechanical wording.

## Menus and settings

Menus follow what players know from other games. Save invention for the battle.

- **Every page is somewhere.** Heroes is an armory loft, Missions a bounty hall, Collections an archive, and a run is led out of the dawn gate. Give a new page its own painting (`PLACES` in `discoveries.ts`) and keep the middle of it quiet enough to read on. Never reuse one room for two purposes.
- **Profile has no box either.** The battle dims and the full figure steps forward with the words beside them.
- **The paintings carry the player between screens** (`transitions.ts`). Never cut to black or wipe. The words leave first, the picture moves, and the next words arrive once the place is in view:

  | Passage | When | What moves |
  | --- | --- | --- |
  | Forward | Into a page, a road, a battle or a fork | The old painting is walked into and opens like spreading ink from the road or card chosen |
  | Back | To the title, and between Heroes, Summon and Missions | The old page slips past and the view settles |
  | Same | The next screen stands on the ground already shown, as Spoils do after a battle | Only people and words change |
  | End | Victory, Defeat and Retreat | The color drains from the last scene before the painting comes |

  The way forward opens from the control that was pressed. The new screen takes input from its first frame, and what moves over it is a copy nothing can press. Nobody acts in a battle until it is uncovered. Reduced motion gets a short fade.
- **The game opens on its own name.** The wordmark stands alone in the dark and opal fills it from the left as the game loads. The dark then opens onto the title's painting and the same wordmark comes to rest where the title keeps it (`ui/curtain.ts`). Add no spinner, percentage or tip. It never holds the player up: any press shows the title at once.
- **Everything that moves was somewhere.** The line under a tab slides to the next tab, a tile in Collections grows into its page, a switch slides, and one hero steps out as the next steps in (`ui/choreography.ts`). Parts of a page arrive one after another in reading order, a few hundredths of a second apart, and a long list never keeps the player waiting. Motion starts fast and settles slowly, and leaving is quicker than arriving. Movement answers something the player did. At rest a page is still.
- **A sound matches the control, not the theme.** A tab clicks and a setting switches. Neither turns a page or draws a card. They are short, and the ones heard most are the quietest. Nothing that plays on every press may ring, beep or be louder than a blow in battle. Each kind of action has one sound, listed in `Scripts/sound_library.py`:

  | Sound | When |
  | --- | --- |
  | `tab` | Moving between menus, pages and tabs |
  | `tick` | Shifting focus or target without choosing |
  | `select`, then `confirm` | Picking a card or ability, then committing to it |
  | `toggle` | A setting flips where it stands |
  | `modal`, `modalClose` | A sheet opens or closes |
  | `deny` | It cannot be done |
  | `depart` | Play, a leader or a road |
  | `grow`, `equip` | Buy a level or tier, or fit a charm |
  | `claim`, `curio`, `reroll` | Take spoils or mission rewards, claim a curio or redraw the offer |
  | `camp`, `bell`, `mend`, `burden` | Kindle a fire, ring the bell, drink from the font or shoulder a burden |

- **A blow sounds like what it is made of.** The engine names each landing (`Impact` in `types.ts`): blades, claws, fire, frost, venom, light, a stunning punch, a guard or healing. An Ultimate adds its own weight underneath. Play the material and any secondary effect only on contact. A parry rings before the counter lands. Add at most one accent for the whole party, in order of priority. A detonation replaces the extra weight of an Ultimate, a fully absorbed hit clanks, a weakness, assist or curio scatters glass, and healing alongside a blow adds a drop of water. Everyone who falls together shares one fall.
- **Give quieter beats room.** Burn crackles, Poison bubbles and Bleed stings. If several tick together, play the first. A lost turn takes precedence while the unit lives. Sanity loss between turns has a low pulse. Survey ticks once on entry. Auto plays the action and leaves its internal comparisons and confirmations silent. Hover tooltips, idle motion, dialogue, decorative transitions and looping highlights stay silent.
- **Keep the long sounds for turning points.** A rift gathers wind into its opening. Only a hero gets the glass bloom, while a weapon draws as it lands. Skipping fades the previous reveal. A newly lit shard on the result adds one glass accent even when several light together. A boss enters and changes phase with a heavy gate. Resolve uses a clear or a sinking bell. Victory opens into air, defeat closes the gate and retreat stays quiet.
- **`Esc` goes back one step everywhere,** closing the top dialog first. In a run, with nothing open, it pauses. Collections steps back through its own pages.
- **One pause menu serves the whole run.** The gear opens it in battle, on roads, spoils, events and Camp. The scene darkens and the act, its path and the actions stand on it without a panel: Resume, Settings, Keywords, Main Menu, then Abandon Run apart in red. An opal diamond marks the action in hand. The party stands opposite, each hero with a bar and an exact count for Health and Sanity, and held curios wait below it with their paintings. Leaving for the menu keeps the run, so it asks nothing. Abandoning asks once, in place. Pausing holds the battle still, enemy turns included, and must never expose what an enemy is about to do. A battle also holds still while another tab is in front.
- **Sheets sit on a grounded ink surface.** Settings, Embers, summon details, history and results use a deep blurred backdrop and hide underlying screen headers so nothing bleeds through or collides. Pause uses a strong directional left scrim over the darkened scene.
- **Game Modes leads with the Descent.** It fills most of the page and carries the one plate. The other modes stand beside it with a line on where they stand and what they pay today, and each opens in one press. Weekly Trials appears once it is open. The mode played last is where Enter leads.
- **A page is named at top left, after the way back.** Game Modes, Choose a Leader, Resource Stages, Weekly Trials and Collections all share that place and size.
- **Use words where a symbol could mislead.** State timing costs in turns and distinguish a delay from an acceleration. Name the recipient and duration of a temporary form. Keep worked examples in keyword inspection. Every effect is drawn by `effectLine` in `ui/effects.ts` as a mark, an amount and a keyword, so new copy follows the wording it can draw: `When: Effect`, with one effect to a line. A sentence is the last resort, and a screen reader still gets the whole of it. Paintings and faces stand for names wherever both would fit, a price sits beside its icon, and anything longer waits behind a keyword, a hold or a fold such as Story in Heroes. No screen says what its picture already shows.
- **Marks first, the word on the one in hand.** Beside each other, choices show marks and amounts. Only the selected choice also names its keywords. A choice keeps the room its words will need, so nothing moves as the selection does. An ability that changes shows only the lines that change, old then new (`changeHtml` in `ui/effects.ts`).
- **Any keyword answers where it stands.** Resting a mouse on a keyword or its mark, or holding it on a touch screen, shows its rule beside it (`ui/lookup.ts`). Away from battle, Inspect (`P`, or X or Square on a controller) shows every keyword in the choice in hand. The rules come from the keyword registry, so they never speak of an enemy’s plans.
- **Keep terminology clear and familiar.** Prefer standard RPG/gacha labels (`Game Modes`, `Choose a Leader`, `First Recruit`, `Resource Stages`, `Weekly Trials`, `Daily Challenge`, `Missions`) over opaque poetic terms. The same action has the same words everywhere: `Start Run`, `Start Battle` for a single fight and `Open` for a mode with its own page. `Curio` is the one word for what elites and act bosses guard, never relic. Keep party vitals contextual so healthy heroes stay clean while injured or affected heroes reveal exact `current/max` deltas.
- **Settings is one sheet** with Game, Sound, Controls, Progress and Credits. Progress holds only what saves, replaces or erases it. The last run's report is copied from Runs in Collections. Every change applies and saves at once, with no Apply button. Settings belong to the device and stay out of the save file.
- **Replacing progress asks twice.** An import says what the file holds before it replaces anything, and a reset asks again in place.
- **A sheet is only as large as what it holds.** First Recruit fits its heroes. A list that can be filtered keeps one height, so it never jumps.
- **There is no manual.** A rule is taught through play, previews, tooltips, Profile or the sheet it belongs to. If one needs explaining, fix it there. A keyword is looked up in place, and **Keywords** holds the whole list. It opens from Pause and from World in Collections. List only keywords a player can meet today, and add a new one to `GLOSSARY` in `ui/guide.ts` when its mechanic ships. It explains rules, never what an enemy will do.
- **Say what choices share once.** When every way of answering an event brings the same thing, it stands above them and each choice shows only its price.
- **A hero is chosen by what they do.** First Recruit and Swap Hero give each face its level and one line on its kit. The full grid on Heroes needs only faces, since the page beside it tells the rest.
- **Claim All stands under the lists it takes from,** never inside one of them. A Missions list is only as tall as its rows, and each weekly chest shows the face of the boss who holds it. Sort Daily and Weekly rows with all claims first, including chests, then work in progress and finally claimed rewards. Show winning leaders once they have earned progress. In Achievements show the payout on the selected painting and on any ready to claim.
- **Every action works on a keyboard and a controller.** A controller presses the same keys, so new screens need focusable controls in a sensible order and nothing else. The one thing held rather than pressed is the battle survey. Whatever it holds is always outlined. When an update adds a key, it moves aside for any key the player has already chosen. Losing the controller in battle pauses it. Vibration can be turned off under Controls.
- **The game installs.** The web manifest opens it fullscreen in landscape with its own icon.
- **An upgrade path is one row of pictures.** Level and Weapon on Heroes show each step as the ability, item or mark it gives, lit once reached. Words stand under the row for the next step alone. Pressing another step reads that one instead, and a weapon’s Equip stands beside its words.
- **Achievements are a wall of pictures,** each with its reward and progress. The one pressed says its name, how it is earned and what it opens.
- **Resource Stages is one page:** where to go, the party, the tier and the number of rewards, with what it pays and costs beside Start Battle. Keep the multiplier under a reminder that it changes rewards from one battle. Explain shared teams when swapping. Pressing a hero changes them. One team selector shows the current team in either mode. Open the current tier to compare alternatives. Team changes save immediately.
- **Weekly Trials shows who waits:** each enemy’s face with its weakness as a mark on it, below the stage’s rule. Show the selected payout once and the next medal target. Expand the target to compare the remaining medals. The featured hero on Summon has one line on what they do.
- **A run ends with the outcome.** Show survivors, what the party kept or lost, rewards ready to take and one discovery. Run Details holds the route, all discoveries, party contributions, progress, sharing and the playtest report. Open a hero from their portrait. A claim takes the amounts beside it and updates progress. Older rewards stay on Missions.

- **At the Gate** keep the four choices still while the selected terms change in one reserved space. Name everyone affected, the duration and both costs before confirmation. Use the gate itself as the backdrop. Elsewhere the two bearers' relics use their respective bosses as temporary identifiers until individual prop paintings are ready.

Leave out a currency bar that lists everything on every page, red notification badges, login pop-ups and locked modes marked “coming soon”.
