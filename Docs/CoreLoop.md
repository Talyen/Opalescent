# Opalescent core loop

**Opalescent is a free-to-play hero collector built around roguelite runs. Between runs the player collects, levels and equips heroes. Each run is a 30 to 45 minute descent in three acts, with a party assembled along the way and curios that last until the run ends.**

This guide owns the shape of the game outside a single battle. The playable prototype runs the three-act descent described here; see [Prototype](#prototype). Every number here is a starting target for playtests.

## Two loops

| | Between runs (permanent) | During a run (temporary) |
| --- | --- | --- |
| **Numbers** | Hero level and equipment | None |
| **Rules** | A second form for each ability, opened by levels | Curios that change how the run plays, and second forms borrowed from spoils |
| **Resources** | Tomes, Ingots, equipment, Opals | Health, Sanity |

Permanent progression makes a hero more flexible and a little stronger. Curios make a run different. Keep that split. A curio that only adds a number belongs on equipment instead, and equipment should not rewrite the rules of a run. Curios follow the [curio rules](CombatDesignPrinciples.md#1c-the-run): short text, an opening trigger and an effect that changes a decision.

## The run

### Before the descent

Choose one **leader** from the roster. This is the main decision before a run. The last run’s leader is already chosen. The leader fights alone at first and stays for the whole run. A leader may carry a small trait that shapes the run, such as tilting recruit offers toward a damage type. The player may also name an optional **First Recruit** before setting out, guaranteeing that owned hero appears in the first recruit offer after the opening skirmish.

### Three acts

| Act | Party | Length | Ends with |
| --- | --- | --- | --- |
| 1 | The leader, then two heroes | About 12 minutes | The first act boss, whose reward includes the second recruit |
| 2 | Three heroes | About 12 to 15 minutes | The second act boss |
| 3 | Three heroes | About 12 to 15 minutes | The final boss |

- **Act 1 opens with a short fight for the leader alone.** Packs match the party: one enemy per hero until the party is complete, and a battle never fields more enemies than living heroes.
- **Recruit twice.** The first recruit follows the opening fight. The second comes with the first act boss's reward. Each offers three random heroes from the player's roster, excluding the party. Acts 2 and 3 always field the full party of three that combat is built for.
- **The first curio comes after the first recruit,** before the first road, so a run's build starts in its first minutes. A Daily Challenge brings its own curios and skips it.
- **Each act is a short branching map** of about four to six stops before its boss. The player sees stop types ahead but not the enemies inside them.

### Stops

| Stop | Purpose |
| --- | --- |
| Battle | A fight, and a chance at equipment |
| Elite | A harder fight for a curio, or a join |
| Event | A short choice with risk, in the [Pick 3](CombatDesignPrinciples.md#pick-3) format |
| Camp | Recover and decide whether to press on or retreat |

The 17 events include nine [personal encounters](CombatDesignPrinciples.md#personal-encounters-and-party-crises), one per hero, and two crises involving fallen or Afflicted companions. Visited events leave the pool for the rest of the descent even if declined.

The Camp replaced the early prototype's Shrine. A Camp sits between acts and occasionally on a route.

### Health, Sanity and Afflictions

Health and Sanity carry between battles. Each living hero loses 1 Sanity at the start of round 5 and every round after that. An Elite road also costs each living hero 1 Sanity, down to 1. Ordinary travel is free. At Camp, choose the Brazier to steady nerves and heal small wounds or Rations to heal deeper wounds and revive fallen heroes.

A fallen companion costs each survivor 1 Sanity. Defeating a boss restores 2 to each survivor. At zero, [Resolve](CombatDesignPrinciples.md#1b-resolve-and-afflictions) grants a Virtue or Affliction. A Virtue faces another check at zero. Reaching 6 Sanity ends an Affliction.

Sanity, Virtues and Afflictions carry from stop to stop within a run and **reset when it ends**. Heroes are never lost for good, and stress that followed them between runs would only keep them on the bench.

### Retreat, defeat and victory

- **Every act boss leaves spoils, every run:** 4, 8 and 12 Ingots by act, with twice as many Tomes (`SPOIL_ITEMS` in `goals.ts`). The party carries them until the run ends, so a repeat Descent always pays something. The Daily Challenge leaves none.
- **Retreat** from any Camp and bring home everything found.
- **Defeat drops half of those spoils** and pays no charm. It never touches what a player already owned. Missions, weekly chests, act clears and unlocks already met still count, because the party did beat them.
- **Abandoning** between battles counts as a retreat. Walking out of a battle counts as a defeat, or nobody would ever lose, and the pause menu says so before it happens.
- **Weekly chests are only for winning.** Each act boss opens a chest that grows by act. The final boss gives the largest reward, including rare equipment. Each chest opens [once a week](#opals-and-earning).

A player should weigh entering Act 3 with two injured heroes against the chest they could miss. Pressing on past a Camp is the wager: the road home says what a retreat brings back and what a later defeat would keep. Weekly rewards are never at stake.

### Opening curios and events

A new player's runs draw from 8 curios and 13 events. Playing opens the rest for every later run, so a run that ends badly still leads somewhere.

| Do this | Opens |
| --- | --- |
| Finish a run | Iron Rose |
| Clear Act I, II, III | The Mirror Altar, The Reliquary, Slow Hourglass |
| Defeat an act boss with 2, then 4 different leaders | Vigil Bell, Warden’s Seal |
| Finish 5 runs | The Still Font |
| Raise a hero to Level 5 | Mirror Shard |
| Carry the Champion’s Sword past the second act boss | [The Drowned Kings](#burdens-and-deeper-roads) |
| Carry the Witness’s Lantern from the Drowned Kings past the final boss | [The Hollow Choir](#burdens-and-deeper-roads) |

- **The first finished run always opens something,** won or lost. A run counts once it has won a battle.
- Opened things widen what a run can offer. They never make it easier or harder: new and complete pools should win within 3 points of each other. They last measured 4 apart, 52% to 48%, so a new opening should not add power. When one drifts, measure each opening alone. The Reliquary once lifted wins from 47% to 64% by itself.
- Keep at least 8 curios open from the start, so a full party of curios still leaves three to choose from. Keep an event a healthy party can take.
- A result shows what the run opened with its painting. If it opened nothing, one line names the nearest thing left and how far along it is. Collections shows every one.
- What is closed is fixed as a run sets out, so a resumed run draws what it would have. Anything already met stays open.

### Burdens and deeper roads

Difficulty comes from where a run goes, never from a setting. A player who has cleared two acts starts to find harder roads, and each one pays more.

1. **An act boss leaves a burden.** The first comes to every run after a player has cleared Act II, before their first full win, so a growing roster finds a harder road before it outgrows the known one. One hero may carry it to the next act boss. It is lost if they fall. Leaving it costs nothing, and later runs offer it again.
2. **Carrying it past the next act boss opens a road for good.** The road opens as the boss falls, so a run that ends later still keeps it. The final boss ends the run, so a burden carried past it is never laid down on screen: the result shows what it opened.
3. **A deeper road stands in for an act the player knows.** The act opens on the choice between them, with the known road first and selected. A run stays three acts long.

| Burden | Left by | Weight | Opens |
| --- | --- | --- | --- |
| The Champion’s Sword | The Last Champion, once Act II has been cleared | Its bearer’s Ultimate charges 1 turn slower | The Drowned Kings |
| The Witness’s Lantern | The Hollow Witness, to a party that came by the Drowned Kings | Its bearer restores no Sanity at Camp | The Hollow Choir |

**Each deeper road leads to the next.** The lantern waits at the end of the Drowned Kings, so that road stays worth taking after its first clear.

| Road | Act | Rule | Pays |
| --- | --- | --- | --- |
| The Drowned Kings | II, instead of Gallows Wood | The first enemy to fall each battle rises again with half its Health | A second weekly chest of Tomes and Ingots, and 40 Opals once for the first clear |
| The Hollow Choir | III, instead of The Procession | Long battles drain Sanity from round 3, not 5 | The same |

- **The known road never gets harder because a player won.** Every deeper road and burden is a choice, shown in full before it is made.
- One rule for each road, stated in one line. Pause repeats it. A rule changes what happens in the open and never hints at what an enemy will do.
- A road reuses its act boss’s sprite and Health while transforming it into a road boss with its own kit and second phase (`The Drowned Sovereign` in Act II and `The Unbound Choir` in Act III, in `content.ts`), alongside its own packs and landscape. With careful play and a full roster, each road wins about 10 runs in 100 fewer than the one it replaces, and both together about 20. The Choir’s rule costs only about 4 of those. Its packs are the rest, so check the [simulator](Development.md#balance-changes) before swapping one.
- Weekly Opals stay the same on every road, so the harder one is never a chore.
- **Once both roads are open, a run may leave the gate already weighed down.** The player takes the sword, the lantern, both or neither. There the weight falls on every hero, not one bearer, and lasts the whole run. It stacks with the deeper roads. This is the answer to a finished roster, and it stays a thing picked up in the world, never a difficulty setting.
- **Each leader keeps their hardest win,** counted by burdens and deeper roads together, and Choose a Leader names it. It pays nothing beyond one achievement for carrying both to the end, so nobody has to do it. With everything bought, both deeper roads win about 70 runs in 100 and both burdens on top about 51.
- The next roads should follow the same shape: a burden from a boss, one rule, one landscape. Burdens and roads live in `deeps.ts`.

### Leaving and returning

A run lasts 30 to 45 minutes, so it has to survive a closed tab. The game saves at every stop, after every choice and as each hero’s turn in battle begins. The title and its pages offer **Continue** while a run is saved. Closing the game during a battle returns to the turn it was left on with the same rolls, so leaving never rerolls a hit or shows ahead of time what an enemy will do. Abandoning a run in the middle of a battle counts as a defeat there. Each [way to play](#main-menu-and-modes) saves one run at a time.

## The roster

### Heroes

No hero is ever lost permanently. A new account starts with five heroes, enough for a leader and two full recruit offers: Morrow, Oriel, Vespera, Rook and Flora. Aim for 12 to 15 heroes at launch so the collection feels like one. The [hero studies](Studies/HeroShortlist-2026-12-13-D.md) are the first source.

### The main character

**Morrow is the player's own hero.** They woke on the road with no name, broken and mended with opal like their sword. The player chooses which of two people Morrow is when [waking up on the road](#visual-story-and-first-descent), and can change it at any time with Change Look on their page in Heroes.

- **One hero, two looks.** Name, abilities, levels, weapon and lines are the same. Only the art differs. `look.ts` holds the choice, and the save keeps it. Write about Morrow by name or as "they".
- **Free, first and never summoned.** Every player has Morrow, including saves from before they existed. They are never featured and never a duplicate, and their sword never comes from a summon. Use `SUMMONABLE` for anything about banners and `ROSTER` for everything else.
- **They help the others.** Morrow opens no party by themselves but fits any of them: a steady attack, a small repair for one hero and an Ultimate that sets off whatever Bleed, Burn and Poison the others have left. They are chosen first for a new player and should stay a sound choice without becoming the best one. Mend’s 3 Health carries that: at 2 they led the scripted player to 22% wins, the fewest of anyone, and at 3 to 38%.

### Levels

**Progression stays flat.** Combat uses [small numbers](CombatDesignPrinciples.md#small-numbers): ability amounts from 1 to 4 and about 10 to 16 Health. Levels must respect that scale.

**Levels give choices, not power.** One point of Health is worth about 8 points of win rate and a free extra effect on a Skill about 30, so neither can be handed out by level.

| Level | Tomes | Gives |
| --- | --- | --- |
| 2 | 5 | Wear a charm |
| 3 | 10 | A second form of the Basic |
| 4 | 15 | As leader, choose from 1 more recruit |
| 5 | 20 | A second form of the Skill |
| 6 | 40 | A second form of the Ultimate |
| 7 | 40 | As leader, choose from 1 more curio |
| 8 | 60 | As leader, spoils offer 1 more form |
| 9 | 80 | As leader, reroll a curio offer once each act |
| 10 | 80 | Boss Battle Start: Restore 1 Sanity |
| 11 | 100 | A gilded portrait, in every place it appears |
| 12 | 120 | Can hold the title screen alone |

- **One path, not two.** Copies and Crests once raised six Ranks beside the levels, with the same kind of step and the same kind of price, and nobody could say which to raise first. A hero now has a level and a weapon. Saves from before keep every step they had reached, rise as far as what was spent on both would pay for, and get the rest back as Tomes (`foldRanks` in `progression.ts`).
- **A second form trades one line of an ability for another,** so the choice reads as "this becomes that". It never only adds, and `ui/effects.test.ts` checks that exactly one line changes. The player picks a form for each ability on the Skills tab, and both forms should be worth picking. They live in `techniques.ts`. An ordinary battle can also lend one for the rest of a run, opened or not, beside a [join](CombatDesignPrinciples.md#1c-the-run) for another hero. Levels make the choice permanent and let a run start with it.
- A new form opens but does not switch itself on. A run in progress keeps the forms it set out with.
- **Everything bought together moves the scripted player from about 47% wins to about 80% (see [balance checks](Development.md#balance-changes) for current calibration numbers).** The last three weapon tiers and Level 10 add only a little of it. Check it with `--upgrades full` before adding a step. Harder places, not weaker heroes, are the answer to a strong roster.
- **A level costs Tomes, with no XP number between.**
- **Levels 11 and 12 are honors, never power,** so Tomes stay useful long after a hero is complete. The Level tab shows the path half at a time, 2 to 6 and then 7 to 12. Opal edging already marks what is selected, so a gilded portrait uses gold.

### Equipment

- **Each hero's signature weapon** is their own slot and grows through upgrades. Its story comes from the hero's design. **Later tiers are choices, not more of the same.** Tier 1 gives a passive that suits the kit and Tier 2 a small Battle Start. Tiers 3 and 4 each open a second of its kind to bring instead, picked on the Weapon tab like a second form. Tier 5 brings both Battle Starts, but only against a boss. When every tier added a bonus, weapons alone moved the scripted player from 47% wins to about 80%. Now they reach about 70%. The two of a pair should win about equally. Edit them in `WEAPON_PASSIVES` and `WEAPON_STARTS` in `progression.ts`.
- **Shared slots**, such as a charm, drop from runs (15 handcrafted, non-RNG charms in `CHARMS`). A hero can wear one from Level 2.
- Equipment adds flat amounts or keyword stacks, such as Battle Start: Gain 1 Block. It never adds percentages.

**A copy of a hero pays 80 Tomes,** to spend on that hero or any other, so no duplicate is wasted and any hero can be finished by playing. Each weapon pull advances one tier, even before its owner joins. An owned hero can also buy the next tier directly for Ingots. Both paths advance the same weapon.

Upgrades widen choices and stay small. A Health step and a Block step were worth about 8 points of win rate to a finished roster and were replaced by options. An Ultimate that started 1 turn sooner was worth 14 points by itself and was removed.

### What each resource is for

| Resource | Raises | Comes from |
| --- | --- | --- |
| Tomes | Levels | [The Whispering Stacks and the Hall of Fallen Houses](#resource-stages), act boss spoils, weekly boss chests, the Daily Challenge, Weekly Trials and repeat summons |
| Ingots | Weapon tiers | [The Undying Crucible and the Hall of Fallen Houses](#resource-stages), act boss spoils and weekly boss chests |
| Opals | Nothing. They summon | [Missions and act bosses](#opals-and-earning) |

**One job each, and no more of them than there are jobs.** A new resource needs a purchase the others cannot make, and there is no gold because nothing would ask for it. Opals stay the only premium currency. If they are ever sold, keep paid and earned balances apart in the records, not on screen. Both share one scale: the same Embers buy the same number of each. Levels ask for far more than weapon tiers, so everything that pays both pays more Tomes, except the Hall. Saves from before Tomes counted 20 XP to each, rounded up.

### Embers

Embers are the game’s stamina. They keep Tomes and Ingots from being ground without end, and are built never to punish play. The rules live in `embers.ts`.

- **They return 1 every 6 minutes, 240 a day,** the scale used by Star Rail, Zenless Zone Zero and Wuthering Waves. The bank holds 720, so three days away waste nothing. New players start full.
- **Only Resource Stages use them,** 40 for each reward and only on a win. A day covers six. The Descent, the Daily Challenge and Weekly Trials are always free.
- **A loss uses none and pays none,** so trying a harder tier risks only the time.
- **Never sell refills** without deciding it here first. Until accounts live on a server, a changed device clock can refill them.

### Resource Stages

Two places to go for one resource at a time and one for half of each, every one a single battle of about 3 to 4 minutes. They live in `emberRoads.ts`.

| Stage | Pays | Who waits there |
| --- | --- | --- |
| The Whispering Stacks | Tomes | Moths, witches and shades |
| The Undying Crucible | Ingots | Coalhorns, scarabs and beasts of the fire |
| The Hall of Fallen Houses | Tomes and Ingots | The guards of a silent court, and its dead |

- **The player chooses all three heroes,** at full strength with everything bought for them. The page remembers the stage, tier, team and rewards last chosen.
- **Three teams are kept,** shared with [Weekly Trials](#weekly-trials). Swapping a hero changes the team in use, so there is nothing to save. Each page remembers the team it used last. They live in `teams.ts`.
- **Tiers I, II and III pay 10, 15 and 20** and open after Acts I, II and III. The price stays 40 Embers.
- **One win can be spent on up to 5 rewards,** so saved Embers never mean repeating the same fight. Auto Battle works.
- **They pay on the spot.** A win counts as one battle toward the daily goal.
- **A hero who is short of something leads straight there.** The button on their page names what is missing.
- With no upgrades the scripted players win about 98%, 96% and 86% by tier. Check with `npm run sim -- --roads` before changing a pack or its Health.
- A day’s Embers spent at Tier I finish all nine heroes, without Levels 6 and 7, in about 12 weeks, or 6 at Tier III.
- **They wait for the first act boss,** so the first descent carries a new player that far.

## Gacha

Opalescent is free to play with optional purchases. The system follows mainstream gacha conventions, tilted toward the player.

### Banners

| Banner | Pool | Pity |
| --- | --- | --- |
| Standard | Every standard hero at random | Its own counter |
| Limited | The newest limited hero, 50/50 | Its own counter, carried to the next limited banner |

There are no weapon banners or other banner types.

- **A hero is guaranteed within 50 pulls.**
- **The limited banner is a 50/50.** The guaranteed hero is either the featured limited hero or a random standard hero. After a loss, the next hero is whoever is featured at the time of that pull. The guarantee follows the banner across Mondays. Getting a particular hero within 100 pulls requires that they remain featured.
- Pity and the guarantee carry between limited banners.
- **The featured hero changes every Monday, for now.** Every hero a player does not start with has a week in a shuffled order, then the order is shuffled again, and nobody is featured twice running. It is worked out from the date in `banners.ts`. A starter never leads the banner, because everyone already has them. They can still be the hero a lost 50/50 brings. This stands in for a real schedule, which comes with launch.
- **The featured hero can be tried.** Try on Featured starts one battle with them leading two companions, at base strength, whether or not they have joined. A trial is not a run: it saves nothing, pays no Tomes and counts toward no goal or achievement. The first win each week leaves 40 Opals to claim on Missions. Only Featured has one.
- **Ten at once costs ten.** Summon ×10 appears when affordable, has no discount and the same odds as ten single summons. Details shows who the next hero can be and each one’s share, then the exact odds, the average rate, what a repeat gives and every rule. History keeps the last 200 summons, says how many remain until each banner’s guarantee and how many summons each hero took. Change Details with the odds.
- Show the rate and how many summons remain until a guaranteed hero on Summon at all times. Say it in those words, never as pity. The two banners appear as **Featured** and **Standard**. One sentence says who the next hero can be, and any hero shown can be viewed before summoning.
- **Every summon brings a hero or a weapon.** Without a hero it is one of the eight signature weapons that belong to summoned heroes, each equally likely. It rises a tier for nothing, even before its hero has joined, and waits for them. A weapon at its last tier gives 10 Tomes instead. All forty tiers together are worth 800 Ingots, once.
- **The player cuts the summon open.** A dark skin covers the first result. A swipe, tap or key makes the first cut, and it cuts itself after a few seconds. One more cut follows for each result, and the dark slides apart in clean pieces. **Weapons cut silver, in a flurry. Heroes cut last, in opal, one beat at a time, so the final strokes count the heroes.** This holds from one hero to ten. The rift never uses a hero's art or name on its skin.
- **The tears are the reveal.** They open straight onto the hero's own painting, or the weapon, with nothing in between. Their name and Joins You, or Returns, rise once the skin is gone.
- **Heroes come first and wait.** The banner's hero leads, then heroes met for the first time, then the rest. Each is cut out of the painting before. Weapons follow and pass by themselves. Skip and `Esc` stop at each hero, then pass the weapons.
- **Ten end on one sheet** with every result, heroes first with an opal rim, and the Tomes as one sum. A hero there opens their page. Summon ×10 Again shows its price, appears only when it can be paid for and never holds the first focus. One summon leaves its outcome under the Summon buttons.

- **One hero rarity.** Every hero is equally collectible, so no pull lands on a hero the player is meant to ignore. The base rate is about 2% per pull, rising sharply from pull 35 so most heroes arrive between pulls 35 and 50.
- **Past limited heroes join the standard banner** about six months after their own banner ends.

### Opals and earning

Opals, the premium currency, can be earned by playing. Earning is limited by time and cannot be farmed. **Runs are never locked.** Only [Resource Stages](#resource-stages) use Embers, so a player can always start a run.

| Source | Opals | How often |
| --- | --- | --- |
| Win 1 battle | 40 | Daily |
| Defeat 3 act bosses | 280 | Weekly |
| Defeat an act boss with 3 different leaders | 160 | Weekly |
| Act boss chests | 40, 80 and 160 by act | Once each per week |
| Featured hero's trial | 40 | First win per week |
| [Weekly Trials](#weekly-trials) (3 stages) | 40 each (120 total) | First clear per week |
| First clear of an act | 40 | Once |

Act boss chests also hold 10, 20 and 30 Ingots by act and twice as many Tomes, on top of the [spoils](#retreat-defeat-and-victory) a boss leaves every time. Spoils hold no Opals, so summons stay limited by time and not by runs. The boss of a deeper road guards a second chest with the same two, and no more Opals.

A full week is worth 1,160 Opals once Weekly Trials is open, or 1,040 before then. The six-week planning window would allow 87 or 78 pulls respectively. In the current prototype the featured hero rotates weekly, so that window spans six different offers. The next-pull percentage beside the featured hero includes both the current hero rate and the featured guarantee. The daily goals fit one act of play and the weekly leader goal asks for variety instead of more hours. Days turn over at local midnight and weeks on Monday. A run counts when it ends.

**Opals are claimed, not banked.** Equipment and act boss spoils arrive as a run ends, and a Resource Stage pays as it is won. Finished missions, act chests and the prize for the Daily Challenge wait on Missions until the player claims them, and never expire: yesterday’s finished mission can still be claimed today. The run result also offers one action to collect just the claims earned by that run. The rules live in `claims.ts`.

Missions holds three lists:

- **Daily** and **Weekly** say when they start over. Weekly has the three act bosses. Each shows what its next win pays, with the first-clear bonus already added.
- **Achievements** pay 20 Opals each, once. Finishing a deeper road pays 40.

Achievements come to 440 Opals over a player’s whole time with the game, beside the 1,160 a full week pays. A save from before them receives what it has already earned.

A free player should be able to recruit most new heroes but not every one. Hold to about 75 earned pulls for each six-week limited banner. The expected cost of a limited hero is below that, and the worst case is 100.

### Purchases

| Offer | Price | Contents |
| --- | --- | --- |
| Monthly pass | $4.99 | Opals each day for 30 days |
| Battle pass | $9.99 | A reward track for that season, alongside a free track |
| Top-up packs | Various | Opals |

Every hero can be earned without paying.

## Visual story and first descent

Opalescent tells its story visually and through play, with no text slideshows, cutscenes or tutorial banners.

- **Waking up on the road:** Morrow stands on the windmill road beside the wordmark and the three empty shard settings. The first choice is appearance only. Pressing **Play** opens straight onto the road where both looks of [Morrow](#the-main-character) stand silently holding the mended opal blade. Picking one walks straight into a 1v1 opening skirmish on the same road, skipping Choose a Leader for the first run.
- **The first companion via the Rift Cut:** Winning the opening skirmish closes the dark over the battlefield and opens the [same opal rift as a summon](#banners). Swiping through the dark reveals **Vespera** (`FIRST_PARTNER`), whose Bleed pairs directly with Morrow’s Detonate Ultimate, teaching both the rift gesture and party synergy by play before the first Curio and Fork.
- **Three Opal Shards:** The three act bosses hold the fractured shards of the Great Opal. Each act cleared for the first time permanently lights one of the three Opal Shards beneath the wordmark on the title screen and on the run’s result, warming the vessel until all three shards stand whole.
- **Progressive menu reveal:** After the player has won a battle and returned from their first run, **Heroes**, **Summon**, **Missions** and **Collections** appear on the title screen, with the quiet opal dot guiding them to their first Level Up and Summon using the Tomes and Opals already in hand. Choose a Leader opens from the second run on.

## Main menu and modes

The title is the home screen. On a fresh save it shows only **Play** and the Settings gear; once the player has fought a battle, **Heroes**, **Summon**, **Missions** and **Collections** stand beside **Play**, one step away, with nothing between them. While a run is saved, Play becomes Continue with a line saying where it stands, such as Act II with Oriel. Each page has `‹ Menu` at the top left. During a run, Main Menu and Abandon Run live in the [pause menu](InterfaceDesign.md#menus-and-settings).

With a saved Descent or a Daily Challenge still valid today, **Continue** resumes the waiting run directly from the title or hub. If both are waiting, prefer the Daily Challenge when it was the last mode, otherwise the Descent. The **Modes** button opens the other ways to play. A saved party replaces the rotating title illustration until the run ends.

- With no waiting run, Play opens leader selection after onboarding until the other modes unlock. Then it opens Game Modes with stable positions and the previous mode selected.
- Each mode keeps its own saved run. A card with one waiting says Continue.
- A mode that has not opened yet stays off the row. No locked or empty cards.
- Heroes, resources and goals are shared across every mode.

### Weekly Trials

A weekly endgame gauntlet that opens after clearing Act III (`sanctum.ts`). Each week rotates through three handcrafted stages (across three weekly rotations), each with its own mechanical stage rule enforced in combat. The player chooses all three heroes at full permanent strength, with no Ember cost. First clears each week pay 40 Opals and 10–20 Tomes per stage, and clearing within round thresholds awards weekly Silver (≤ 8 rounds, +10 Tomes) and Gold (≤ 5 rounds, +15 Tomes) medals.

- **A varied roster pays.** Each stage pays 10 more Tomes once a week when none of its three heroes has won another stage that week. Repeating a hero is never blocked. The page names who repeats.
- **The medals are named before the first try,** each with its rounds and pay, and leave once won. A target met by surprise is no target.
- **The enemies are shown before the party is chosen,** each with its weakness, so a loss teaches what to bring. Nothing says what they will do.

### The apprentice

Keep Oriel's first answer in the journal, including walking away. Freeze that memory on entering the returning encounter. Yielding and teaching produce different return dialogue and a response at the next Camp if Rook and Oriel are standing. Walking away leaves the original duel open. A legacy visit without a known answer keeps the neutral sequel. These variations leave the mechanical trade unchanged.

### Hero Chronicles

Each hero unlocks three short personal chronicles at Levels 3, 5 and 7 (`chronicles.ts`), readable on the Level tab in Heroes and in Collections, giving players a character reward alongside honor levels.

### Bonds

Ten pairs of heroes grow closer by beating act bosses together (`bonds.ts`). Each has three lines: one from the start, one after 2 bosses and one after 5. Camp speaks the furthest reached, once a run, and the Level tab in Heroes keeps every line the pair has earned beside what the next one asks. Bosses count however the run ends. A bond gives no power and no currency, so nobody has to field a pair they do not like.

### The Daily Challenge

A short run for a day without 40 minutes: one act of four forks and a boss, about 12 minutes. It opens after the first act boss falls.

- **The day decides everything, the same for everyone:** Act II or III, three heroes, two curios, one landscape and the dice. Levels, equipment, forms and wider offers do not apply, and a hero the player has yet to recruit can appear. The plan lives in `daily.ts` and comes from the local date, so it needs no server.
- **It can be tried any number of times.** The first win each day pays 15 Tomes. The day's best win is kept in rounds, which is what there is to beat or compare. **Copy Result** puts the day, the rounds of each battle and how many heroes were standing on the clipboard to send to a friend. It names no hero, curio or enemy, so it spoils nothing.
- It counts toward the daily goals. It opens no weekly act chest, clears no act, proves no leader and earns no feat for winning a run, so it never replaces the Descent.
- It offers only what every player has, so meeting something there never opens it early.
- A daily run left overnight is over, since its road has changed. The Descent waiting beside it is untouched.
- The scripted player wins nearly 90% of Act II days and about 60% of Act III days. Its packs have Health of their own by act (`DAILY_HEALTH`), a little under the Descent’s, since the party brings no upgrades.

Say **run** for one attempt. **Start Run** begins one, **Start Battle** begins a single fight and **Open** leads to a page. The game's words for buttons are plain verbs: Play, Summon, Level Up.

## Heroes

Heroes and Summon are menus set in illustrated scenes. They are not a world to walk around. Keep the [interface principles](InterfaceDesign.md) here too. Heroes answers the questions behind choosing a leader and preparing for a run.

### The Heroes screen

It follows the character screen players know from other hero collectors.

- **One hero fills the screen,** breathing, in light of their own color. The name, title and one line on what they do sit beside them. Portraits down the left edge switch hero.
- **Four tabs hold one question each:** Level, Weapon, Charm and Skills. A tab shows its whole path, with steps taken in opal and the next one outlined, so the player sees what an upgrade gives before paying. Only a step that changes how the hero fights has a ring; small steady gains are a line of text. Tabs are words without icons. Skills compares the selected ability with its other form. The [interface guide](InterfaceDesign.md#reveal-information-progressively) covers inspection and commitment.
- **An upgrade is an event.** The new level or tier lands large on the stage with what it gave, holds for two seconds and leaves. It never blocks the next press.
- **One action per tab,** beside what it costs. What the player has stands at the top of the page. A hero not yet recruited shows the same tabs, and the action leads to Summon.
- **A [dot](InterfaceDesign.md) marks what is new and can be done now,** on a portrait and on its tab, until the player has looked.
- Up and down change hero. Left and right change tab. Everything fits without scrolling at 1280×720.

## Collections

Open **Collections** from the title. It has five tabs, and Filter & Sort temporarily replaces the section list. Put a new kind of entry in one of these before adding a tab:

| Tab | Sections |
| --- | --- |
| Company | Heroes, Abilities, Equipment, Resolve |
| World | Enemies, Events, Locations, Keywords |
| Curios | |
| Artwork | |
| Runs | Runs |

Each Virtue or Affliction unlocks on its first verdict. Replay shows the original description so it works independently of the hero who discovered it. **Artwork** groups individual illustrations, including portraits and ultimate cut-ins. View in Heroes opens the selected hero for management.

**Achievements** lists 21 things to have done, each a painting that takes its color once earned, with its reward and progress on it. Pressing one says its name, how it is earned and what it opens. Those that come from simply playing [open something](#opening-curios-and-events). The rest ask for a particular way to play. Each pays a few Opals once, claimed on [Missions](#opals-and-earning), where the list stands. They live in `achievements.ts`.

**Runs** keeps the last 50 finished runs: how each ended, who went, the curios they held, battles won and time played. Copy Last Report puts a written account of the latest run on the clipboard. A daily run is marked Daily and never counts as the fastest win. Runs finished before this existed cannot be reconstructed.

- Ownership reveals a hero, their abilities and signature weapon together. Shared charms appear in color once owned. Older saves inherit these discoveries.
- Meeting an enemy reveals its abilities. Each individual counts once toward encounters and once if defeated. Enemy and location pages link actual sightings because an act’s battles share a few landscapes. Only static kits and general habits appear here.
- Visit an event or location to reveal it. Acquire a curio to reveal it, including event grants. A run ending or being abandoned never erases a discovery. Historical visits and kills before the journal existed cannot be reconstructed.
- Locked entries stay inspectable in grayscale with a lock beside the name and a source on the detail page. Opening a new discovery clears its glint across related artwork. Completion counts confer no rewards.

## Settled details

These answer cross-cutting design decisions. Revisit them in playtests.

- **Every hero has a leader trait,** shown when choosing a leader beside their Health and one line on what they do. It shapes the run more than it adds power, such as tilting forks or the curios on offer. Some add a small Battle Start effect. A trait works only for the leader, so it can lift a hero who struggles in front without making every party that recruits them stronger. Flora’s 2 Burn on all enemies does this: it takes her from the weakest leader to an average one. Rook’s 2 Block for himself and 1 for the others does the same.
- **A run offers three to eight curios,** by how many Elites it seeks. The first comes after the first recruit, each Elite offers one or a join, the second act boss offers one and one event a run may trade for one. Curios are not tied to heroes at first.
- **No Merchant and no gold during a run** at launch. Recovery comes from spoils and Camps.
- **Retreat from any Camp,** whether it falls between acts or along a route.
- **Battle pass seasons last six weeks** to match limited banners. They give Opals, materials and cosmetics, never a hero.

## Prototype

The playable build runs the full three-act descent and menus described above locally in the browser, with the current roster of five starters (`Morrow`, `Oriel`, `Vespera`, `Rook`, `Flora`) and four summonable heroes (`Melanthe`, `Ysabel`, `Sevra`, `Ondine`). The run in progress and permanent progress share one save in `localStorage`. Settings can export it to a file, import one or erase everything. Accounts and cloud saves need a server and wait for a release. Missions, Daily Challenge and Weekly Trials follow the device's clock, which a server would have to own in a release. See [the run](CombatDesignPrinciples.md#1c-the-run) for exact combat and stop rules.

### Recovery and history

Device storage is local. If the browser rejects a write, warn immediately and let the player retry the current state or export it. An unreadable file or incompatible checkpoint stays protected from automatic writes. Explicit replacement remains available through Settings. Runs records stops and battle lengths when available. Older histories remain readable.

A personal encounter remembers whether it was a repeat at arrival. Its heading, choice and outcome stay on that edition through a reload, even when the journal changes.
