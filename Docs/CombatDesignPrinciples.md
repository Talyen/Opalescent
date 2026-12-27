# Opalescent Combat UX & Design Principles

This document records deliberate gameplay and UX design decisions for Opalescent's combat prototype so future iterations preserve them.

## 0. Core UX Philosophy: Show, Don't Tell

Follow Opalescent’s [interface design principles](InterfaceDesign.md) for every screen. In combat, give each player question one home. Show the state through the scene, preview the player’s action on the affected combatants and disclose precise rules on inspection. Keep text, badges, keybinds and dark scrims off character and ability artwork.

## 1. Never reveal enemy intent

Uncertainty is part of combat. Players can learn enemy habits, read ability descriptions and cooldowns, see active statuses and follow turn order. Never identify the selected ability, its targets or its damage before the enemy acts. No reveal exceptions exist for curios, spoils, abilities, statuses, difficulty settings or alternate interfaces. Keep the selection private to the engine and off shared combatants. Show the action as it resolves.

## 1a. Enemy habits

Each enemy has one targeting habit for its single-target abilities (`targeting` in `web/src/enemies.ts`) and one public **family weakness** (`ENEMY_FAMILIES` in `web/src/enemies.ts`), shown in Profile. The first ability hit of that type each round pushes the enemy back 1 step in the turn order. An enemy that has already acted, or has nobody left to fall behind, keeps its weakness for a later hit. A Basic that finds a weakness not yet spent also charges its hero’s Ultimate 1 turn, at most once a cast, so a turn with only a Basic ready still holds a choice. The charge it would add glows on the Ultimate’s medallion. The preview shows an arrow over an enemy only when the hit would really move it. It says when an enemy acts, which the ribbon already shows, and never what it will do. The targeted or hovered enemy shows its weakness beside its bar, and the icon fades once spent for the round. **Guarded** enemies strike Rook 55% of the time and otherwise a random hero. **Weakest** enemies hunt the hero with the least Health. **Frayed** enemies hunt the hero with the least Sanity who has positive Sanity and neither a Virtue nor an Affliction, or a random hero if none remain. Give each habit one home beneath the Health bar in Profile, such as `Hunts the hero with the least Health`. Guarded enemies say `Often strikes Rook` while Rook stands. A habit is a public trait of the kind of enemy, the same every turn, so it never says what this turn will bring. The [roster](EnemyRoster.md#abilities) lists each enemy's habit.

These enemies also ask for a specific answer:

| Enemy | Habit | Answer |
| --- | --- | --- |
| Rime Wolf | Hunts the hero with the least Health. Snap inflicts Bleed and Frostbite builds Freeze. | Keep Health even or kill it first. |
| White Hart | Hunts the hero with the least Sanity. Rime grants every enemy 2 Block and deals Freeze damage to every hero. | Focus it before Rime stacks Block. |
| Ember Bearer | Scatter deals Burn damage to every hero. | Defeat the attendants early to limit party damage. |
| Last Champion | The first act boss. At 52% Health it swears its Last Oath: it gains 2 Armor, readies Sentence and reduces its cooldown to 2 turns. | Break its Armor with Bleed and Burn, which ignore it. |
| Hollow Witness | The second act boss. At 52% Health All Eyes Open: it readies Inquest and reduces its cooldown to 2 turns. | Keep Sanity high before the second phase. |
| Weeping Seraph | The final boss. Its Holy blows ignore Armor. At 52% Health it gains 3 Armor, readies Judgment and reduces its cooldown to 2 turns. | Save Bleed and Stun for phase two. |

Each boss stands at the front, larger than an elite. The phase banner names it as its battle begins, before the first turn, and names its second phase when it comes. The second phase also shows in its statuses (`bossPhase` in `web/src/enemies.ts`).

## 1b. Resolve and Afflictions

Before Resolve, a hero is Lucid at 6–10 Sanity and Frayed below 6. Frayed heroes deal 1 more damage with Tithe and restore 1 Sanity on a successful Riposte. Interpose and Kindle restore 1 extra Sanity to Frayed recipients. Rally steadies Frayed heroes by 1, extending to everyone with Iron Banner. Hex, Inquest and Lull drain more from Frayed heroes.

When a hero falls, each survivor loses 1 Sanity, or restores 3 with the Mourning Veil. A prevented death costs nothing. When a boss falls, each living hero restores 2 Sanity, even if attendants remain. Finish the exchange including counters before checking anyone still at 0.

At 0 Sanity, roll Resolve once per living hero without an Affliction. Success (3 in 10, or 1 in 2 with Medal of Valor) restores 6 Sanity from zero and grants the hero’s Virtue. A Virtue lasts until another check replaces it. Failure leaves Sanity at 0 and grants the hero’s Affliction. **Every hero has one of each** (`NATURES` in `afflictions.ts`), shown in Profile from the start, so a player can weigh the risk of letting someone break before it happens. Either outcome replaces the Frayed or Lucid state. Spotlight the hero during the 1.95-second verdict. A gold sunburst opens around the animal painting for a Virtue. Red fractures close in for an Affliction. Reduced motion keeps the illustration and caption still. Profile pairs the same painting with the rule and remaining Sanity.

| Virtue | Effect |
| --- | --- |
| Valiant | Deals 1 more damage. |
| Vigilant | Gains 2 Block after Block decay at turn start. |
| Inspiring | Restores 1 Sanity to the eligible ally with the least at turn start. |
| Focused | Ultimate charges twice as fast. |
| Resilient | Restores 1 Health at turn start. |

| Affliction | Effect |
| --- | --- |
| Terrified | Cowers through 1 turn in 3. |
| Wrathful | Deals 1 more damage and drains every other hero 1 Sanity each turn. |
| Haunted | Loses 1 Health at turn start, down to 1. |
| Distracted | Skill cooldown only ticks on even rounds. |
| Despairing | Their Ultimate stops charging. |
| Paranoid | Refuses Health, Block, Armor, Thorns and Sanity from other heroes. |
| Reckless | Single-target attacks strike a random enemy; takes 1 more damage from enemy hits. |

**One line divides steady from shaken: 6 Sanity.** Below it a hero is Frayed. A hero who climbs back to it, by any means, leaves their Affliction behind. Reaching 0 again while Afflicted never rerolls the outcome. Smelling Salts, the Mirror Altar and revival cure at once. Add new Afflictions in `web/src/afflictions.ts` and enforce them in `engine.ts`.

### How often Resolve is tested

A break should be an event in a descent, not its weather. Aim for one or two checks in a run, with a careful player meeting an Affliction in about half to three quarters of runs. Keep the pressure in Skills, elites, falls and long battles, where the player can answer it, and out of minion Basics. Check these rates in the [simulator](Development.md#balance-changes) after changing any drain, and make up lost difficulty with enemy Health.

The final boss is the hardest fight of the run. Its whole side has more Health than any Act III Elite, and about half of the careful runs lost in Act III should end there. Attendants raise its difficulty far more than its own Health does, which mostly adds rounds.

### Hero reactions

A single line above a hero accompanies the first drop from Lucid to Frayed in battle. One living companion can speak on a fall, taking priority over incidental chatter. Each cue fires at most once per battle. Resolve has priority over both and uses its existing verdict subtitle for the hero’s response to that specific outcome. If their lines for that outcome are exhausted, use the original verdict description. Keep timing and controls unchanged.

A survivor speaks on the reward after a boss or at Victory. A cured hero can speak on the result of a recovery choice. Personal events give the hero a line before commitment. Dialogue is text only. It never describes an enemy’s plans. Draw each hero’s lines without replacement per cue, keep the rotation across descents in a session, and never repeat a spoken line within a descent.

Keep Oriel quick with a retort, Vespera formal and transactional, Rook practical and protective, and Flora tender and familiar with the rituals of death. Melanthe reads tracks and weather in few words. Ysabel brings a widow’s dry humour to gardening. Sevra speaks in orders and takes responsibility for losses. Ondine reads tides, stars and ships. Morrow remembers nothing, notices what is broken and is kind about it.

## 1c. The run

**The prototype plays the run from the [core loop](CoreLoop.md)** with the heroes the player owns: five starters and four more to recruit. Its rules live in `engine.ts`: `ACTS` sets each act's enemy pool and forks, and `startNewRun` begins at the choice of a leader.

1. **Leader.** Every owned hero is offered. The leader stands at the front of the formation and fights the opening skirmish alone.
2. **Recruits.** The skirmish and the first act boss each end with a recruit, offered from heroes not yet in the party. The first recruit takes the left flank and the second the right. A recruit arrives at full Health and its supplies restore 4 Health to every living hero already in the party. Each recruit card gives their Health and all three abilities, since a stranger cannot be judged by a role alone. When the hero answers something the party already does, or the party answers them, one line draws it with both faces, such as Morrow Detonate, Flora +1 Sanity (`synergies.ts`). A pairing that would fit any party is left out, since it would stand on every card and help nobody choose.
3. **Acts.** Act I draws from the vigil pool and offers four forks, Act II from the hunt pool with five and Act III from the procession pool with six. `ACTS` in `engine.ts` adds Health by the kind of fight: little or none to a Battle, more to an Elite and the most to the final boss. Battles wear a party down less, so the danger sits in the fights a player chooses and the ones that end an act. The amounts are set so that Acts II and III lose a similar share of the runs that reach them. An act draws every pack in its pool once before any returns and never the same one twice in a row. After its forks each act ends with its boss. A Camp follows the first two bosses before the next act begins. A [deeper road](CoreLoop.md#burdens-and-deeper-roads) replaces an act’s pack pool and landscape and adds one rule. Among the Drowned Kings the first enemy to fall rises after a beat with half its Health and no statuses, and has no turn that round. Attendants rise before a boss when both fall at once. In the Hollow Choir long battles drain Sanity from round 3, or round 5 with the Slow Hourglass.
4. **Forks.** The whole act's roads are laid out as it opens and never change, whatever the party takes, so an Elite can be planned against the Camp after it. Each fork sets a Battle against one rarer stop. `ACT_ROADS` in `engine.ts` holds how many of each: one Event an act, one Camp in Acts I and II and two in Act III, and Elites at the other forks. Camps never stand at two forks running, nor Events, and an act that opens after a Camp never begins with another. A leader's trait trades one road for the kind they favor, or sets an Elite against a quiet stop, and never takes an act's only Event away. An Event that would help nobody on arrival gives way to a fight, which is the only thing that can change a fork. No kind of road should be the answer to every fork: check it with `--lean` in the [simulator](Development.md#balance-changes). The heading's map shows both roads of every fork ahead, never which enemies wait. Only Elite roads cost Sanity, shown before commitment: each living hero loses 1, down to 1, and a hero already at 0 stays there.
5. **Enemies.** The party is never outnumbered: a battle fields at most one enemy per living hero and never more than three, keeping a boss first, then the middle of the line. A pack fields one enemy per hero: one minion, with 3 less Health, for the leader alone, two minions for two heroes, and the elite flanked by two minions for three. An Elite road brings the pack's elite even before the party is complete, and adds 3 Health to every enemy. The Last Champion ends Act I with Red Duelists or Veiled Bowmen, the Hollow Witness ends Act II with Long Reaches and the Weeping Seraph ends the run with Ember Bearers. Act bosses bring one attendant for two heroes and two for three. Pack and road draws share their own seeded stream.
6. **After a battle.** The first recruit is followed by a choice of three curios, so a build starts before the first road. A regular battle offers one recovery, one ability form and one **join**. A form gives a Basic, Skill or Ultimate its [second form](CoreLoop.md#levels) for the rest of the run. A join adds one line to a hero’s ability that builds on what a companion or curio already does, such as Siphon also dealing Stun beside Rook (`JOINS` in `techniques.ts`). Its card names what it builds on. Joins let a run grow toward a plan, where a form only trades. They go to a different hero from the form when they can, one to an ability. With no join open, a second form takes its place. The recovery is the one the party needs most (`suitedRecovery`), so a healthy party builds and a hurt one recovers. Forms are drawn from those the party does not already use. When fewer are left, more recoveries fill the row. Claim a Curio shows the curios already held at the top right, with the families they belong to, so a set can be planned. An Elite and the second act boss offer three curios the party does not hold, and an Elite gives its last place to a join when one is open. A curio is twice as likely to be offered once the party holds one of its family, so an early choice shapes the later ones (with Oriel able to reroll curio offers once per act), and holding two curios from the same family activates a **Curio Resonance**. Deeper Roads transform their act bosses (`The Drowned Sovereign` and `The Unbound Choir`). The final boss ends the run in Victory.

Health and Sanity carry from stop to stop. At the start of round 5 and each later round, every living hero loses 1 Sanity. Show the loss over each affected hero and resolve any checks before the first turn. The Slow Hourglass delays the first loss by 2 rounds, and the [Hollow Choir](CoreLoop.md#burdens-and-deeper-roads) brings it 2 rounds sooner.

An effect should make sense from its name and artwork: a player who sees the picture should be able to guess the kind of thing it does. Keep to one vocabulary. Fire comforts or burns. Salt protects the mind. Mirrors turn things back. Moonlight calms. Thorns answer pain. Physical strain costs Health, while grief, fear and sacrilege cost Sanity. If an effect needs explaining, change the effect or the name.

Field Dressing heals living heroes by 3 and revives fallen heroes at 5 Health. Smelling Salts restore 4 Sanity and clear Afflictions. Restorative Tonic restores 2 Health and 2 Sanity to living heroes. The following curios last the run.

| Curio | Effect | What it asks of the party |
| --- | --- | --- |
| Whetstone | Basics ignore Block and Armor | Send Basics at guarded enemies and save Skills for the rest. |
| Bulwark Charm | Hero Block no longer halves | Stack Block from Riposte and Interpose across rounds. |
| Iron Rose | When a hero’s Thorns strike, they gain 1 Forge | Let a Physical or Stun attacker take the hits. |
| Vigil Bell | When a hero becomes Afflicted, each other living hero gains 3 Block | Shield the party during a crisis. |
| Medal of Valor | Resolve succeeds half the time instead of 3 in 10 | Risk a Resolve check to save a recovery choice. |
| Mourning Veil | When a hero falls, others restore 3 Sanity instead of losing 1 | Press on after a loss instead of unraveling. |
| Thornwreath | Thorns strike in full but lose only 1 stack | Build Thorns with Interpose, then let them answer hit after hit. |
| Bloodletter's Hook | Physical damage can cause Bleed (20%) | A hero's Physical hit that reaches Health may add Bleed equal to that damage, feeding Sever. The hit itself is unchanged, so the preview stays exact. |
| Saint's Knucklebone | Each battle, revive the first fallen hero at 1 Health | One risky turn per battle is covered. "Revived" rises over the hero. |
| Slow Hourglass | Sanity loss from long battles starts 2 rounds later | Take more time to defend in longer battles. |
| Cinder Lens | Hitting the same enemy twice in a row adds 2 Burn | Focus the whole party on one enemy. Hitting several at once breaks the focus. |
| Mirror Shard | When an enemy drains Sanity, it takes that much Holy damage | Let a steady hero face the enemies that drain. |
| Warden’s Seal | Enemies can be Stunned or Frozen again after 1 turn, not 3 | Keep building Stun on the same enemy. |

Curio text is short. A trigger opens the line, followed by a colon: `On Kill:` or `Battle Start:`. `formatLines` sets the trigger in pale gold. Effects that always apply need no trigger. Every living hero is implied, so write "Every hero", not "Every living hero".

A kill curio also answers in the preview: a lethal blow shows the Sanity it restores on the heroes' bars before the cast.

A Camp offers three choices, defined in `chooseCamp` in `engine.ts` and worded in `ui/screens/event.ts`:

| Offering | Effect | Action |
| --- | --- | --- |
| Sit by the Fire (`brazier`) | Living heroes restore 3 Sanity and 3 Health. The Witness’s Lantern keeps its bearer from the Sanity. Afflicted heroes who reach 6 Sanity recover. | Rest |
| Share Rations | Every hero restores 40% Health. Fallen heroes revive at 45% Health with at least 4 Sanity and no Affliction. | Share, or Revive when a hero has fallen |
| Take the Road Home (`retreat`) | End the run and return to the main menu with everything earned so far. | Retreat |

A party with nothing to restore can still Press On from the fire. Retreat is never selected first.

An event offers two ways to pay beside **Leave It Be**, which changes nothing. They reach a similar good at a different cost: everyone pays a little, or one hero pays a lot. Which is right depends on who is hurt, so neither may be better for every party. A way that nobody could pay and survive, or that would help nobody, is left out. A road keeps its Event only when one would be worth it on arrival. `chooseEvent` resolves every event:

| Event | Choice | Effect | Action |
| --- | --- | --- | --- |
| The Reliquary | Shatter the Reliquary | Take the Crown of Gilded Thorns: the leader gains 2 Thorns at each battle start, and when a hero’s Thorns strike, their Ultimate charges 1 turn. Living heroes lose 3 Sanity, down to 1. | Shatter |
| The Still Font | Give Blood to the Font | Living heroes restore 4 Sanity, or 5 if Frayed. Each living hero loses 2 Health, down to 1. Drawn only when a living hero would restore at least 3. | Offer |
| The Ash Hearth | Burn a Keepsake for Warmth | Living heroes restore 4 Health and lose 2 Sanity, down to 1. | Burn |
| The Cracked Bell | Ring the Bell | Take the Salt Ward: every hero gains 2 Block at each battle start, and Block also absorbs Sanity drain, including the strain of long battles. Living heroes lose 3 Health, down to 1. | Ring |
| The Mirror Altar | Trade a Reflection | Living heroes restore 3 Sanity and recover from Afflictions. The healthiest hero loses 2 Health, down to 1. | Trade |
| The Iron Cairn | Rob the Cairn | Take the Cinder Lens. Living heroes lose 3 Sanity, down to 1. | Rob |

A run meets one of the three events that give a curio, so the rest are fought for. The second way asks one hero for 4, or 6 for a curio: the healthiest gives Health at the Reliquary, Font and Cairn, and the steadiest gives Sanity at the Hearth and Bell. At the Mirror Altar it is the shared price instead, 1 Health from every hero. `EVENT_WAYS` and `LONE_PRICE` in `engine.ts` hold them.

### Personal encounters and party crises

Visit each event at most once per descent, including events declined. A personal encounter requires its hero to be alive. Until the first personal encounter, give each eligible personal event triple the weight of a common event. Keep the road itself unnamed. The two crises can appear with any party. Only offer a choice that can help and whose full cost leaves the payer alive and above zero in the resource spent. Break ties in party order. Show exact changes by name on the selected card and its result. The table gives each first way. The second ways live in `stories.ts` as `other`.

| Event | Choice |
| --- | --- |
| The Apprentice’s Challenge | Oriel lets her apprentice draw first blood for 2 Health. She restores 4 Sanity and each living ally restores 1. |
| The Red Ledger | Vespera pays 3 Health to restore 4 Health to each living ally. |
| The Barricaded Door | Rook loses 3 Health to restore 4 Sanity to each living ally. |
| The Unfinished Wake | Flora pays 2 Health to cure the least steady living Afflicted hero and restore 3 Sanity to them. |
| The Rope Above the Ice | Each survivor loses 1 Sanity. Melanthe guides the hero missing the most Health across to restore 6 Health. |
| The Wedding Orchard | Ysabel loses 3 Sanity to restore 3 Health to each survivor. |
| The Missing Company | Sevra loses 2 Sanity to restore 3 Sanity to each other living hero. |
| The Ferryman’s Toll | Ondine loses 3 Sanity to revive a fallen ally at 5 Health. With no fallen ally she can restore 5 Health and 2 Sanity to the ally with the least Health. |
| The Dark Milestone | Morrow loses 3 Health to restore 2 Health and 2 Sanity to each other living hero. |
| The Last Keepsake | The healthiest survivor pays 4 Health to revive a fallen hero at 4 Health. Both kinds of revival clear the previous Resolve outcome and give at least 4 Sanity. |
| The Whispering Glass | The steadiest other survivor loses 3 Sanity to cure the least steady living Afflicted hero and restore 2 Sanity to them. |

### Pick 3

Use the same interaction for the leader, recruits, forks, spoils, curios, events and Camps. One layout serves them all, so the eye learns it once: where you are at top left, the choices in the middle, the party at bottom left and the action at bottom right. `choices.css` owns it. Each hero previews in the party row what the shown choice changes: gains in green, losses in red. The act's road appears only at a fork, beside its heading, because that is the one choice it informs. Pressing it there or in Pause opens the whole act as paintings. Recruits, spoils and curios keep the battlefield just won.

**Every choice shows what it does before it is chosen.** Its name and effect stand on it or under it, as marks and amounts, so all of them can be compared at once. Selecting one lights it, names its keywords and previews the party. It never uncovers an effect that was missing before, except the full ability list available in Skills.

- **Each stop is a place, and the choices are things in it.** `event.ts` names the scene, `scenes.css` dresses it and `choices.css` places it.
  - **Leader:** faces to choose from stand at the left, the chosen hero fills the gate, and beside them is their Health, Speed, role and crowned leader trait. Skills opens all three abilities without starting the run. First Recruit is a seat beside Start Run.
  - **Recruits:** heroes stand as one company, each with their Health, with upgrades applied, and the marks of the keywords they are known for. Skills opens all three abilities for the selected recruit and returns to that choice. A line beneath says who in the party they work well with, and how on a closer look. On a phone the figure stands on behind its marks. The one you name steps forward into the light.
  - **Roads:** each road is a painting that fills its share of the screen, divided by one slanted cut. The chosen road brightens and widens. Each carries its stop's mark, name and stakes.
  - **Spoils and curios:** objects lie on the battlefield just won in a uniform optical box so tall and wide items stay balanced, with subtle grounded dark contact shadows (never colored puddles) and clean directional lift on selection. A second form shows whose it is, the one line it gives up and the one it brings. Selecting it names the bearer and the duration in place of the portrait and explains any synergy. Keep family marks on all curios. Expand pairing instructions on selection and show live matches immediately.
  - **Events:** one painting fills the right side and stays through the outcome. The choices are plates beside it, each with its effect inside. When two answers give the same reward, show it once above them and spell out each price with its payer. A burden's four share one effect below them. At the gate, four short answers each keep their own, under a line that says what carrying anything is for. A boss’s burden shows the place it opens beside its cost. A burden is drawn as what it takes: a turn more on the hourglass, or Sanity struck out at the campfire.
  - **Camp:** the fire, the food and the road home are parts of one painting, and the light travels to the one you name. Each choice's words stand on the part of the painting they mean. Show only recovery the party can use, keeping revivals and any limits on healing explicit. The party stands by the fire with whoever is speaking above them, and their Health stays in the party row. Hotspots are set in percent of the painting, so a new Camp painting needs new ones.
- **Every screen states its context** with a clear heading (e.g., `Claim a Curio`, `Battle Spoils`, `Recruit`, `Make Camp`, `Choose a Leader`), with no extra instructional subtitle beneath it.
- **Contextual party vitals:** a hero who is hurt or strained shows exact numbers, and a change reads `6/11 → 9` (or `7 → 5` in the Sanity or Health color beneath the portrait, or beside it on a phone so no face is covered, and nothing for heroes left untouched). Pale bar segments preview recovery from the displayed offer, including the 45% revival from Rations. A healthy hero is only a portrait. Room for numbers is kept whenever any choice on the screen would change them, so nothing moves as choices change.
- **Act path marks:** the path shows the current act numeral, then a sword for a battle, a banner for an elite, an eye for an event, a fire for a Camp and a skull for the boss. Roads not yet chosen are quiet dots. The boss and the Camp after it are always shown. Passed stops are gold; a diamond marks the current stop and turns red on defeat. Hovering a path mark names its stop (`Skirmish`, `Battle`, `Elite`, `Event`, `Camp`, `Boss` or `Unknown`) in the game's own tooltip. The opened road shows each stop's painting and both roads of a fork still to come. It names kinds of stop, never who waits there.
- **Heroes add their level** to their name.
- **A tall window keeps the same page and stacks its choices.** Each is as wide as the page, with its picture at the left and its words beside it. Roads are paintings one above another, and an event's painting stands above its answers. Camp's three pictures are details of its one painting. The party keeps its row and the action takes one of its own below it.
- Gray out choices with no benefit and say why in place of their effect. Disable the action for those choices. If every choice is ineffective, allow the party to press on without taking one.
- Start with the first effective choice, or the last run’s leader. Hover, focus, tap, left/right arrows or A/D select and update the party preview. Up and down also move where choices stand one above another. Keep the selection when the pointer leaves. Tapping a choice always inspects it, including a second tap. Commit only with the named action button, Enter or Space.
- On confirmation keep the place and clear away what was not chosen. **A choice that joins the party needs no second press.** A recruit, form, spoil or curio flies to whoever it is for and the run moves on as it lands (`joins` in `event.ts`). Reduced motion moves on at once. A leader sets out at once, and a fork walks straight into its stop. Events and Camp keep an outcome, because something new is said there, and a fresh press continues.

### Run results

The Victory and Defeat screens tell the run with the same marks instead of totals: every stop passed is gold, and the stop where the party fell is marked in red. Defeat shows the darkened landscape of the battle that was lost, shaded most strongly behind the words. Victory and Defeat sit bottom left, where the title does, clear of the art. When the whole party has fallen, Defeat says who fell last, in which round and to what, and shows the curios they carried. It speaks only of blows that have landed. A battle walked out of says nothing. What it opened stands there as pictures. When it opened nothing, the next thing to open appears dimmed with how to earn it. What it finished waits on Missions, and a dot there and on each of those rewards says so. Enter or Space presses Play on the title and Play Again on a result. Copy Report puts a plain-text account of the last run on the clipboard for playtesters. It stands alone in the top corner of a run's result until version 1.0, apart from the ways on, and under Runs in Collections. It holds the party, curios, every stop with its enemies and rounds, Resolve checks, play time, build and two questions to answer. Nothing is sent anywhere.

## 2. HUD Information Architecture

- Repeated enemy portraits share a stable ordinal with their Health bars. Keep the numbering for fallen members of the pack so survivors keep their identities.
- Show an opening skill cue only on the acting hero's turn. Check the actual form, cooldown and party before suggesting Tithe or Prism. Let the player ignore the cue.
- For the player's selected Detonate, sum the damage attributed to its bursts by the preview resolution. It is already included in the Health preview. Never add it again or estimate it from stack counts.
Give each player question one home on screen. Limit persistent controls to the turn ribbon, the player-turn action bar, and survey, the battle speed and Auto beside the pause glyph at the top right. Sound lives in Settings and on `M`, never as its own button.

| Question | Home | Shown |
| --- | --- | --- |
| Whose turn is it, and who is next? | **Floating turn ribbon**, top centre: the acting unit's larger portrait, then the next five portraits (no text labels underneath); a thin gold hairline marks the next round. Hovering a portrait spotlights that unit on stage. | Always in battle |
| What can I do, and what does it cost? | The **action bar** centres the Skill on the screen midpoint and gives equal space to three circular medallions (Basic, Skill, Ultimate: zero SP resource, zero overlays on artwork, no title or `Cast` text). | On the player's turn |
| What will it do, and to whom? | **The world**: pulsing bar chunks directly on target health bars show predicted damage, healing and self-cost after Block (with a skull icon only on lethal). Lighting highlights targets in place. | On the player's turn |
| Commit | Click/tap the selected (raised, opal-rimmed) medallion again, click the highlighted target again, or press Enter/Space (or `1`–`3` again). | On the player's turn |
| What state is everyone in? | **Health bars** (wider, never enlarged on hover). An enemy's never leaves, since every plan starts from what it has left. A hero's shows only when an effect would change or mark them, while damage, healing or Block lands on them, while they or their turn portrait are hovered, and for as long as they are wounded, so a whole party stays clean. Bars are notched, a heavy notch for every 5 Health and a fine one for every point up to 24, so small amounts can be counted without a number on the battlefield. **Always Show Hero Health** in Settings keeps every hero's bar up too. **Survey** shows the rest for as long as it is held: every hero's bar, each enemy's weakness and targeting habit, and the count on every status. Hold `F`, the left trigger or the eye beside the gear. It gathers what Profile already says about each fighter, so it never shows or hints at what an enemy will do this turn. Bars at the frame's edge stay fully on screen. Active status icons sit **above** the health bar. | Contextually in battle |
| Combatant details & pause menu | Hovering an ability medallion, or selecting it with keys `1`–`3`, reveals its instant multi-line tooltip; **tapping a hero** (when not targeting allies), **clicking any turn portrait**, or **holding/right-clicking an enemy** opens the **Profile** directly (no intermediate hold tooltip); the top-right gear opens the **pause menu** (`Esc`), set in [interface design](InterfaceDesign.md#menus-and-settings). Tapping outside, `Esc` or the gear closes it. Abandon Run asks once in place ("Abandon this run?"); the second tap ends the run and keeps its rewards. Main Menu leaves at once because the run is saved. The Profile lists abilities and active statuses. An enemy’s also recalls its last three turns, latest first, as `Round 2: Snap on Oriel`. A move joins the list only as it resolves. Speed is left to the turn ribbon, Health is said once (the count beside the bar), and Sanity is said once, as a Frayed, Virtue or Affliction status (steady nerves show nothing). Statuses sit two to a row. Keep Profile within the window. In narrow desktop windows stack the figure above the abilities and keep the browse arrows reachable if a long status list needs to scroll. Like the Menu it has no close button: tapping outside or `Esc` closes it. `P` inspects the acting hero. `M` toggles **Sound**. | On demand |

- **Space is earned:** The battle owns the full screen. No boxes-in-boxes, no SaaS headers/footers, no redundant text labels or keycap pills on persistent controls.
- **Artwork keeps its native aspect ratio everywhere.** Ability cards are framed cleanly at 3:4 with nothing overlaid on the art; sprites, portraits, backdrops, and cut-ins are never stretched.
- **Environmental & diegetic cues over meters:** Low Sanity is communicated via character tinting, aura/wisps, and active status icons rather than a Sanity bar.
- **Reasons to wait:** a ready ability should not always be used at once. Attacks on every enemy hit harder against one already set up: Vespera's against Bleed, Ysabel's Bramble against Poison and the Ultimates of Melanthe, Sevra and Ondine against an enemy Delayed this round, by its weakness or an ability. A gold arrow stays above a Delayed enemy until the next round. Detonations already ask for stacks and support Skills for a Frayed or wounded hero. Second forms give up the bonus for a steadier effect. This replaces any shared pool of Skill points, which would add a meter without a decision the board does not already hold. The `hasty` policy in the [simulator](Development.md#balance-changes) measures what waiting is worth.
- **Interrupt Ultimates, Earned Charge & Cross-Hero Synergies:** Each hero has a kit-specific trigger that shaves 1 turn off their Ultimate cooldown and a cross-hero synergy hook that responds to allies' actions (both shown in Profile). During the player's turn, any non-active living hero whose Ultimate is ready appears as a glowing flame medallion beside the action bar and can cast without spending the active hero's turn. Choosing it readies that hero and previews the cast like any ability. Confirming casts it and hands the turn back. Choosing another ability puts it down. The `4` key and the controller's shoulders reach it, and Auto Battle uses it.
- **Timeline, Follow-Ups & Reactive Resonances:** Second-form abilities, charms, weapon passives, and curios can shift combatants 1 step forward (`haste`) or backward (`delay`) in the current round's turn queue, or trigger an ally follow-up strike (`assist`). Holding two curios from the same family awakens a reactive mid-combat **Curio Resonance**. Every curio carries its family's mark, and the mark lights when the party holds a match.
- **Enemy Skill Readiness Cue:** When an enemy's Skill is off cooldown (public information also shown in Profile) and its bar is visible, a quiet gold spark indicates the Skill is available without ever revealing whether the enemy will use its Basic or Skill or who it will target.
- **Unified Cooldown System (Heroes & Enemies, Zero SP):**
  - **Basic abilities** have no cooldown and are always usable.
  - **Skill abilities** have a short turn cooldown (typically 2 turns, starting ready on Turn 1). While cooling down, colour rises up the circular artwork from the bottom; the tooltip's hourglass counts what is left.
  - **Ultimate abilities** have a longer turn cooldown (typically 3–4 turns, never usable on Turn 1). While charging, colour rises up the circular artwork; the tooltip's hourglass counts what is left. When ready, the medallion softly breathes golden light.
  - **Enemy abilities** include one Basic without a cooldown and one Skill with a two- or three-turn cooldown. Only heroes have Ultimates. An enemy may start with zero to two turns on its Skill timer. After cooldowns tick, it uses a ready Skill with 70% probability and otherwise uses its Basic. Keep the decision private.
  - **Single-target or area only:** Every ability targets either a single combatant or all combatants on a side (no "adjacent" / cleave-splash targeting, which becomes ambiguous when foreground staging shifts positions).
  - **Concise sentence lines & one-word names:** Ability names are kept to a single evocative word wherever possible (`Lunge`, `Riposte`, `Sever`, `Siphon`, `Tithe`, `Communion`, `Rebuke`, `Interpose`, `Aegis`). Follow the [tooltip copy rules](InterfaceDesign.md#tooltip-copy). Write each effect on a separate line without periods (e.g. `Deal 2 Physical damage` / `Gain 2 Block`) with color-coded bold keywords from the [keyword set](Keywords.md). Say "enemy", "hero" and "every hero" in plain words; Strike, Foe and Ally are not keywords.
  - **No middle dots (`U+00B7`) anywhere:** Never use middle-dot separators (`U+00B7`) anywhere in UI copy, tooltips, modals, or docs; use separate lines, clean spacing, or natural punctuation instead.
  - **Generous, flicker-free character hover & targeting feedback:** Hit-testing fills interior transparent gaps and pads outward around each combatant's silhouette; character hover highlights hold for a minimum of `240 ms` with smooth lighting interpolation so sweeping the pointer never flickers. Hovering another valid target previews the selected single-target ability on its bar without retargeting; hovering a combatant that a tap would cast on lifts and brightens the selected medallion. Cycling targets with the arrows, Tab, A or D hides the ability tooltip, and pressing the ability key brings it back. Pressing a cooling ability key shows its tooltip and leaves the selected action intact. Ignore held confirmation keys across screen and turn changes.
- **Profile & action bar parity:** Show the same ability painting in the action bar and Profile, retaining the rising charge mask. Browse living combatants with the arrows beside the Profile figure or the left and right keys (up and down scroll a long Profile) while keeping the battle target unchanged. Hide the HUD behind Profile or Pause, omit redundant section headings when only abilities are shown, and always use an hourglass for turns remaining.
  - **HP costs** (such as Tithe) never drop the caster below 1 HP, so a skill cannot kill its own caster.
- **Predicted outcomes are visual bar chunks, not numbers or prose:** Targets show expected damage, healing and self-cost directly as pulsing segments on their health bars (plus a skull icon *only* when an attack is lethal). Avoid floating HP numbers or damage preview numbers on the battlefield.
- **Keywords:** Opalescent uses Alchemy's keywords except Mana, plus Sanity, with Alchemy's colors and effects. See [Keywords](Keywords.md) for each effect and which are live. Marked, Guard, Crit and Execute were removed as mechanics; there are no critical hits. Show each active status as a single icon with its amount above the Health bar, since how much Bleed or Block there is decides what to do next. Hover, focus or tap to reveal its name and the same effect description used in Profile. An enemy’s weakness is not a status: it stands as a seal at the end of the Health bar. **Freeze and Stun fill one meter** under that bar, notched by the point, so how close a skipped turn is can be seen and counted.
- **No glowing outlines around combatants:** Selection, hover, and foreground prominence are communicated through **directional lighting and spotlight lift**, never cartoon/neon rim borders.
- **No incoming status effect previews on combatants:** Status lists reflect *active* effects only; do not preview incoming statuses (such as debuffs on enemies or buff indicators on foreground heroes) before an ability is cast. The one exception is the Freeze and Stun meter, which shows how far the player’s own hit would fill it, with the mark of a skipped turn when it would be full.
- **Turn focus** comes from the active portrait, warm light on the acting combatant and a soft pool of light beneath their feet. Keep everyone else in the light of the landscape. Never dim a combatant for waiting.
- **Materials:** Matte obsidian/charcoal ink surfaces with a near-black contour, subtle top-edge specular rim (`--gem-rim`), and one serif typeface. [Opal](Palette.md#opal) marks only what is chosen or the one thing to press. Quiet secondary pills may carry a hairline gold rim, and modal sheets use a grounded blurred backdrop; see [Interface design](InterfaceDesign.md#ink-and-opal) for shared surface rules.

Display the hero’s current damage before defenses in Profile and ability tooltips, including Forge and Resolve bonuses. Quote the actual Health cost after the 1 Health floor. Keep the target’s precise loss on its bar. Show a plain blue shield above the bar only while Block is active. Hover, focus or tap it to read the current amount. Never preview Block gains or spending on the shield. Only damage left after Block reaches the Health preview or counts toward a lethal hit.

### Curios in battle

Nothing on screen lists the curios in battle. When one acts, its picture flashes under the turn order for about a second. The engine tells which have acted only with the result they were part of (`latestCurios`), and never from a preview, so a flash cannot run ahead of an enemy's turn. Pause lists all of them.

### Small numbers

Every number starts low so a player can do the arithmetic at a glance. Ability amounts stay between 1 and 4. Normal combatants have about 10 to 16 Health, act bosses 22 and 30, and the final boss 40. Sanity runs from 0 to 10. Hero damage is flat, with no variance and no Attack stat: an ability deals its number, plus Forge for Physical and Stun, plus 1 while Valiant or Wrathful. Express new bonuses as flat additions or keyword stacks rather than percentages, which round away at this scale. A curio may roll a stated chance, such as 20%, only for something the preview does not promise, like an added status. The damage the preview shows never depends on a roll. Rations Health restoration and the boss's phase threshold remain ratios because they apply to whole Health pools.

## 3. Style System & Readability Standards
Follow the existing Reliquary interface design. All HUD elements share tokens (colors in `web/src/palette.ts`, mirrored as CSS variables in `web/src/styles.css`; see [Palette](Palette.md); icon sizes in `web/src/ui/dom.ts`) to keep legibility and craft consistent:
- **Minimum font size:** `18px` (`--fs-xs`) is the strict floor across the entire app (at `1280×720` design scale, scaling cleanly with `--ui`) so players never squint at fine print.
- **Minimum button & icon sizes (resolution-scaled with `--ui`):** `24px` (`ICON_SM` in `web/src/ui/dom.ts`) is the strict minimum icon size across the entire UI (cooldown hourglass, lethal markers); `28px` (`ICON_MD`) for status icons in battle and the top-right pause menu glyph (a bare engraved icon on a `56×56px` target, no plate); `54px` height for text buttons.
- **Cabochon radii:** Surfaces and buttons use the soft gemstone radius scale (`--cut-sm`, `--cut-md`, `--cut-lg`, `--cut-gem`, `--cut-bar`) with subtle top-edge specular rims (`--gem-rim`), as defined in [Interface design](InterfaceDesign.md#ink-and-opal). Ability medallions stay circular, and the selected one gains an opal rim, like an eclipse, with a soft glow and no second border.
- **Minimum artwork & thumbnail sizes:** Portrait thumbnails must be large enough to read faces at a glance: `58×72px` upcoming / `74×92px` active on the turn ribbon (`48×60px` / `64×80px` in windows under 660px wide), `74×94px` on the Pick 3 party strip, `72×90px`+ in modals/drawers, and `96px` / `108px` for circular ability medallions.
- **Instant, anchored tooltips:** Ability tooltips respond immediately on hover (zero hover delay) with a brief, quiet ink-settle and fade-out, above the medallions and leaning away from the side the ability is aimed at, so no target is ever covered: toward the heroes for an attack, toward the enemies for help. Abilities a hero casts on themself keep a caret over their medallion. Use short, left-aligned lines without periods, `25px` titles, `20px` body copy, and keyword colors defined once in `web/src/keywords.ts` (Alchemy's palette, plus Sanity violet).

## 4. Staging & Cinematography
- **Battle landscapes:** Each encounter independently draws one of the eight [approved landscapes](BattleBackgrounds.md#in-game-landscapes). Keep the scene fixed through selection, turns and resizing. A replay seed reproduces the scenery without consuming combat rolls.
- **Fixed formation.** Slot 1 stays in front on each side. Slots 0 and 2 stay behind, including when the centre falls. A boss always takes the centre, even with one attendant. Mirror positions across the screen midpoint, including after a combatant falls. Center each side at 1/4 of the screen width and spread flanks ±23/160 of the screen width from that center (`136, 320, 504` for heroes and `776, 960, 1144` for enemies at 1280 px), including on ultrawide screens. Use lighting to show focus and hold the camera still during selection.
- **Scale.** On the 1280 × 720 stage the front row stands at y = 664 (hero scale 1.38) and the back row at y = 560 (hero scale 1.00) before floor clearance, matching the painted horizon around y = 300. Regular enemies clamp to a median band (304–415 px tall and ≤ 384 px wide in front; 180–276 px tall and ≤ 246 px wide behind) so elites clearly outsize minions while tall or wide silhouettes stay cohesive without outliers. Very long bodies such as wolves use a 140 px floor and lift both rear rows to y = 524. The boss caps at 450 px tall and wide. Set the Last Champion’s front slot at y = 612 to clear the Ultimate medallion with his low two-handed guard. Only his boots touch the ground. Place the Aurochs and Veil Weaver at y = 600 so their extended forelegs clear the same control.
- **Hero height.** Use 268 stage pixels from the grounded sole to the resting crown before row scaling. Measure once on the trimmed sprite in [heroScale.ts](../web/src/heroScale.ts), excluding weapons, veils and hair accessories. Keep that scale for every frame, including actions. Map the animation bounds back to the sprite so the feet, shadows and hit areas stay together.
- **Grounded combatants.** Preserve proportions and planted feet. Allow attack animations, recoil and authored hovering. Keep the same formation throughout targeting, turns and area actions.

Allow teammates to overlap. Prioritize mirrored positions, keep each combatant selectable and keep foreground actors clear of the action bar. Verify the formation with the [browser checks](Development.md#browser-checks).

### Enemy exchanges and Riposte

Cinematic bars enter when an enemy begins acting, and the pause menu steps out of the frame until the exchange ends, leaving only the turn ribbon. Keep the bars through immediate counters and consecutive enemy actions. Clear them as soon as the exchange ends. A normal hero cast hides the action bar briefly and keeps the framing open, including between friendly turns.

Damage numbers rise from just over the struck unit's head, clear of the hit effect on its body, hold for a beat and stack when several land at once. An ability tooltip shows a bare hourglass and count, as the Profile does: quiet with the full cooldown while the ability is ready, so its price is known before it is used, and gold with the turns left while it recharges.

The boss banner, at a boss's arrival and its second phase, darkens the scene around its words for as long as it shows, so it reads on any part of the landscape.

Riposte targets Oriel. It grants 2 Block and arms a parry until her next turn. The next enemy attack on any hero is drawn to her and deals no damage and no Sanity drain; an area attack is parried whole. She answers with a Lunge carrying the damage one hero would have taken from that attack, dealt as Bleed, so it applies Bleed stacks. The answer spends no turn and uses no Forge or Resolve bonus. Thorns don't fire on a parried attack. The three-turn cooldown applies to the stance. Describe the Block gain in the ability tooltip. Show the sword status while armed.

Damage over time, Thorns and skipped turns play as reactions: numbers and a flinch, with no actor performing.

### Footing and landscape light

Use a small feathered contact for each planted boot or paw. Cloth can have weaker contact where the hem grazes the floor. The Funeral Shade leaves a diffuse shadow beneath its trailing robe. The Seraph's pointed greaves cast narrow contacts under a softer wing silhouette. Keep empty space between feet free of a central oval.

When adding or retrimming art, update `FOOTING` in `web/src/grounding.ts` against the shipped sprite. Measure each contact in texture pixels from the left and up from the bottom, then give it a horizontal radius. List contacts from left to right with room between them. The projected silhouette starts along this edge and follows the same actor transform as the art. Only the shadow mesh changes shape.

Use broad lighting across the body. Keep painted ink edges free of shader highlights, including during hover and targeting. Each `LANDSCAPE_LIGHTS` entry pairs a background with its light and shadow colors, cast direction, length, softness and opacity. The far side of a figure takes the air's color, the near side the sun's, and the light falls away toward the ground, so white cloth is never the white of the page. The rear row stands behind a little more air. Landscape lighting stays consistent throughout a fight. Check a wide stance on pale salt and jointed brick at both depths, then inspect all paws and the boss as targets change.

### Animated battle idles

Heroes wait for their turn in a fighting guard and keep their relaxed pose for the menus. Oriel has hers. The others follow. Give each character a readable signature gesture during the loop, with a quiet return to the starting pose. Keep the floor fixed and the character attentive to their opponent. Stagger matching enemies by slot, independently of combat decisions and the simulation’s random stream. See the [Flow workflow and animation trial](BattleIdleAnimation.md) for the complete process.

Solid characters use 25% stronger cast shadows, 10% stronger contact shadows and 17% less cast blur than the initial per-foot pass. Preserve the Funeral Shade's softer spectral settings.

### Auto Battle

Auto plays each hero's turn as a careful player would. It is one word beside the gear, underlined in opal while on.

- Auto waits through the guided skirmish. Speed becomes available after the first manual turn. Returning players keep both controls.
- It weighs only what the player can see: ready abilities and their previews. It never reads an enemy's plan, so watching it reveals nothing.
- It shows each choice before casting. Choosing an ability or an enemy takes the turn back and switches it off. Opening the pause menu or a Profile only holds it.
- It plays battles, never roads, spoils, events or Camps. It switches off when the run ends or the player leaves for the title.

### Battle speed

The speed sits beside Auto when both are available. Each press moves on through 1×, 1.5× and 2×, underlined in opal above 1×. It is the same setting as Battle Speed on the Game page.

### Impacts and falls

A hit has to be felt in one glance, and nothing about it may show before it lands.

- On the blow the struck figure turns pale and every figure and effect holds still, 55 ms for a hit and 100 ms for an Ultimate, a kill or a boss changing phase. The figures then run slightly fast until that time is repaid, so the engine never waits (`hitStop.ts`). The camera and numbers keep moving.
- The engine settles a death as the attack begins. The figure stays whole until the blow that killed it lands, then flakes away from the head down with opal light on the torn edge.
- At the phase impact the boss changes the light on the ground for the rest of the fight. Carry the light into a resumed phase and clear it with the departing party of enemies. Reduced motion keeps the changed light without the full-screen flash or camera punch.
- A controller shakes on the same beat. Reduced motion softens the flash and drops the loose flakes. It keeps the hold.

### First-run lessons

The selected medallion names the first action until a manual cast. The ribbon separates rounds, links portraits to the player’s selected targets and warns one round before the party starts losing Sanity, including changes from roads and curios. Current statuses precede possible Resolve outcomes in Profile.

The opening pair gets a specific cue when Bleed is present and Prism is ready. Off-turn selection names the hero who keeps the turn. Only the player’s own previews and effects that have already happened may supply cues. Keep inspection safe across pointer, touch, keyboard and controller.

### Music

Music sets the place, not the odds. Each act has a theme that carries through its battles and choices. Only a boss interrupts it, and the Weeping Seraph has its own. The title, Heroes, Summon, leader choice and results share the title theme. All six carry one motif: a fifth rising from D that leans on the flat sixth and falls. Never change music to signal an enemy’s move, a low roll or a coming check. Keep it beneath the effects. Mute silences both. Lower the music beneath Resolve and defeat, and leave space at Camp and on retreat. Restore the player’s chosen level afterward.

### Small screens and mixed input

- Mobile play is landscape only. On touch devices with a coarse primary pointer and no hover, Play requests fullscreen and the game tries to lock landscape in fullscreen. The game remains playable in landscape if either request fails. Portrait shows “Rotate to play” on existing art. Pause the battle clock and stage, block input and retain selections and dialogs until the player turns back. Leave mouse and trackpad windows unrestricted.
- On short landscape touch screens give the ribbon, gear and dialogs their own scale. Keep the action bar centered, clear of the gesture area and the front line. Fit Profile and the pause menu to the available height and let long lists scroll inside.
- Keep the route, party and offers together. Use the heading space for party inspection. Keep the action still as choices change.
- Hovering a new offer clears the previous card’s keyboard focus. Muting with `M` cancels an armed Abandon Run.
