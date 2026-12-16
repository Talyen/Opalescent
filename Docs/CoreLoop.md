# Opalescent core loop

**Opalescent is a free-to-play hero collector built around roguelite runs. Between runs the player collects, levels and equips heroes. Each run is a 30 to 45 minute descent in three acts, with a party assembled along the way and curios that last until the run ends.**

This guide owns the shape of the game outside a single battle. The playable prototype still uses a placeholder path of seven stops, described in [the run](CombatDesignPrinciples.md#1c-the-run). Treat that path, its Shrine and its balance targets as scaffolding until the prototype follows this guide. Every number here is a starting target for playtests.

## Two loops

| | Between runs (permanent) | During a run (temporary) |
| --- | --- | --- |
| **Numbers** | Hero level and equipment | None |
| **Rules** | Kit unlocks at level milestones | Curios that change how the run plays |
| **Resources** | XP, equipment, upgrade materials, Opals | Torch, Health, Sanity |

Permanent progression makes a hero stronger. Curios make a run different. Keep that split. A curio that only adds a number belongs on equipment instead, and equipment should not rewrite the rules of a run. Curios follow the existing [relic rules](CombatDesignPrinciples.md#1c-the-run): short text, an opening trigger and an effect that changes a decision.

## The run

### Before the descent

Choose one **leader** from the roster. This is the main decision before a run. The leader fights alone at first and stays for the whole run. A leader may carry a small trait that shapes the run, such as tilting recruit offers toward a damage type.

### Three acts

| Act | Party | Length | Ends with |
| --- | --- | --- | --- |
| 1 | The leader, then two heroes | About 12 minutes | The first act boss, whose reward includes the second recruit |
| 2 | Three heroes | About 12 to 15 minutes | The second act boss |
| 3 | Three heroes | About 12 to 15 minutes | The final boss |

- **Act 1 opens with a short fight for the leader alone.** Field a smaller pack, such as one elite or two minions.
- **Recruit twice.** The first recruit follows the opening fight. The second comes with the first act boss's reward. Each offers three random heroes from the player's roster, excluding the party. Acts 2 and 3 always field the full party of three that combat is built for.
- **Each act is a short branching map** of about four to six stops before its boss. The player sees stop types ahead but not the enemies inside them.

### Stops

| Stop | Purpose |
| --- | --- |
| Battle | XP and a chance at equipment |
| Elite | A harder fight with a guaranteed curio |
| Event | A short choice with risk, in the [Pick 3](CombatDesignPrinciples.md#pick-3) format |
| Camp | Recover and decide whether to press on or retreat |
| Merchant | Optional. Trade gold found during the run for curios or recovery |

Camp replaces the prototype's Shrine. A Camp sits between acts and occasionally on a route. Rest, prayer and other recovery are ways to spend or regain light along the route rather than a separate feature.

### Torch

**Torch is each act's clock.** Every stop costs light, and battles in failing light are harder. The act boss and Camps rekindle it. Route choices weigh the curio behind an elite against the light a safer road preserves.

### Sanity and Afflictions

Sanity and Afflictions carry from stop to stop within a run and **reset when it ends**. Heroes are never lost for good, and stress that followed them between runs would only keep them on the bench.

### Retreat, defeat and victory

- **Retreat** from any Camp. Keep all XP, equipment and materials earned so far.
- **Defeat** keeps the same rewards.
- **Boss rewards are only for winning.** Each act boss opens a chest that grows by act. The final boss gives the largest reward, including Opals and rare equipment.

A player should weigh entering Act 3 with two injured heroes against the chest they could miss. They should never lose progress they have earned.

## The roster

### Heroes

No hero is ever lost permanently. A new account starts with about five heroes, enough for a leader and two full recruit offers. Aim for 12 to 15 heroes at launch so the collection feels like one. The [hero studies](Studies/HeroShortlist-2026-12-13-D.md) are the first source.

### Levels

**Progression stays flat.** Combat uses [small numbers](CombatDesignPrinciples.md#small-numbers): ability amounts from 1 to 4 and about 10 to 16 Health. Levels must respect that scale.

- Level milestones unlock kit changes, such as a second effect on a Skill or a new passive.
- Stat growth comes in rare, single-point steps, such as 1 more Health.
- A fully leveled hero should feel more capable and more flexible, not several times stronger.

### Equipment

- **Each hero's signature weapon** is their own slot and grows through upgrades. Its story comes from the hero's design.
- **Shared slots**, such as a charm, drop from runs.
- Equipment adds flat amounts or keyword stacks, such as Battle Start: Gain 1 Block. It never adds percentages.

Duplicate heroes raise a hero's rank, which unlocks small kit variations rather than large stat gains.

## Gacha

Opalescent is free to play with optional purchases. The system follows mainstream gacha conventions, tilted toward the player.

### Banners

| Banner | Pool | Pity |
| --- | --- | --- |
| Standard | Every standard hero at random | Its own counter |
| Limited | The newest limited hero, 50/50 | Its own counter, carried to the next limited banner |

There are no weapon banners or other banner types.

- **A hero is guaranteed within 50 pulls.**
- **The limited banner is a 50/50.** The guaranteed hero is either the featured limited hero or a random standard hero. After a loss, the next guaranteed hero is the featured one. A limited hero therefore costs at most 100 pulls.
- Pity and the guarantee carry between limited banners.
- Show rates and both pity counters on the banner screen at all times.

Pulls that do not give a hero give upgrade materials. Whether heroes have rarity tiers, and whether past limited heroes later join the standard pool, remain open.

### Opals and earning

Opals, the premium currency, can be earned by playing. Earning is limited by time, such as daily and weekly goals, first clears and act boss chests, and cannot be farmed indefinitely. **Runs are never locked behind stamina.** A player can always start a run for XP and equipment.

A free player should be able to recruit most new heroes but not every one. A starting target is about 75 pulls of earned currency for each six-week limited banner. The expected cost of a limited hero is below that, and the worst case is 100.

### Purchases

| Offer | Price | Contents |
| --- | --- | --- |
| Monthly pass | $4.99 | Opals each day for 30 days |
| Battle pass | $9.99 | A reward track for that season, alongside a free track |
| Top-up packs | Various | Opals |

Every hero can be earned without paying.

## Hub

The hub combines menus with illustrated scenes and backgrounds. It is not a world to walk around. It holds the roster, equipment, banners and a descent screen where the player chooses a leader. Keep the [interface principles](InterfaceDesign.md) here too. The roster and gear screens answer the questions behind choosing a leader and preparing for a descent.

## Open questions

- Hero rarity tiers, and the rates and soft pity behind the 50-pull guarantee
- Whether past limited heroes join the standard banner, and when
- The leader trait, and whether every hero has one
- How many curios a run offers, and whether some are tied to a hero
- The Merchant, and gold found during a run
- Retreat between acts only, or also from a Camp along a route
- Battle pass seasons, rewards and whether they include heroes
