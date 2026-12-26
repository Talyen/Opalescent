# Keywords

Opalescent uses Alchemy’s keyword set except Mana and adds **Sanity**. The shared keywords keep their ids, labels and effects. Leech uses a lighter rose in Opalescent. All other shared colors match Alchemy. Mana is left out because Opalescent has no ability costs: abilities use cooldowns only. Opalescent's older keywords are gone. Composure is now Sanity, Ward is now Block and Lifesteal is now Leech. Strike, Foe, Ally, Marked, Guard, Crit and Execute were removed, along with the Marked, Guard, critical-hit and Execute mechanics.

- **Registry:** `web/src/keywords.ts` holds every definition (label, description, text color, shine pair, optional pill background), the recognized words and inflections, `extractKeywordIds` and `highlightKeywords`. Tooltips, the Profile modal and the Battle Menu all highlight through `formatLines` in `web/src/ui/dom.ts`, so a keyword's color is defined in one place. Highlighted keywords inside a tooltip carry no hover definition, because tooltips are never nested. Everywhere else a keyword or its mark can be [looked up where it stands](InterfaceDesign.md#menus-and-settings) (`web/src/ui/lookup.ts`). In a Profile keywords can also take focus.
- **Rules:** `web/src/keywordRules.ts` holds pure, engine-independent functions for each effect, covered by `web/src/keywords.test.ts`. `engine.ts` calls them for every live keyword below. The rest stay stubs until an ability needs them.
- **Wording:** Alchemy's descriptions mention cards, hands and decks. Opalescent's wording replaces those with abilities and turns but keeps the effect. Damage over time ticks at the start of the afflicted combatant's turn, because Opalescent interleaves turns by speed rather than alternating sides.
- **Ability text:** Follow the [tooltip copy rules](InterfaceDesign.md#tooltip-copy). Name the damage type in each effect, as in `Deal 2 Physical damage` or `Deal 2 Bleed damage to all enemies`. A status damage type deals that damage and applies the matching status, so there is no separate "Apply N Bleed" line. Keep numbers small; see [Small numbers](CombatDesignPrinciples.md#small-numbers).

## Status in Opalescent

**Live** means the engine already has the mechanic. **Partly live** means it exists with different numbers. **Stub** means only the rule in `keywordRules.ts` exists. The [enemy roster](EnemyRoster.md) lists every enemy ability by damage type.

| Keyword | Color | Effect | Opalescent status |
| --- | --- | --- | --- |
| Physical | `#cbd5e1` | Physical damage type. | Live: Lunge, Siphon and most enemy attacks. |
| Holy | `#fde68a` | Holy damage type. | Live: Ondine's kit, Morrow's Ultimate, and enemy attacks such as Scourge and Moonfall. |
| Nature | `#059669` | Nature damage type. | Live: Thorns deal Nature damage, as do enemy attacks such as Hex and Flutter. |
| Health | `#f87171` | Health keeps you alive. | Live: `currentHP` and `maxHP`. Tithe pays Health. |
| Block | `#7dd3fc` | Absorbs damage before Health. Halves each turn. | Live: `shield`, halved at its owner's turn start. Riposte and Interpose grant it, as do several enemy abilities; the White Hart's Rime and the Veil Weaver's Cocoon shield every enemy. Heroes enter the boss with 2. With the Salt Ward, hero Block also absorbs Sanity drain. With the Bulwark Charm, hero Block no longer halves. |
| Leech | `#d1888e` | Restores half the damage dealt as Health. | Live: half the Health damage dealt, rounded. Siphon heals Vespera; Communion heals every living hero from all of its damage. |
| Dodge | `#bef264` | 5% base chance to avoid each attack damage packet before Block and Armor, preventing its damage and status effects. Hero Dodge is capped at 75%. Damage over time, status-only effects and triggered damage can't be Dodged. Stunned or Frozen targets can't Dodge. | Stub: `dodgeChance`. No base Dodge is rolled yet. |
| Armor | `#9ca3af` | Reduces incoming Physical and Stun damage by 1 per stack. Lose 1 Armor when damaged. | Live: `status.armor` through `resolveHit`. Rebuke and Aegis grant it, as do several enemy abilities; the Seraph gains 3 when unbound. |
| Forge | `#fdba74` | Adds 1 Physical and Stun damage per stack. | Live: `status.forge`. Pommel and Rally grant it. With the Iron Rose, a hero gains 1 when their Thorns strike. |
| Thorns | `#059669` | Consumed when hit, dealing Nature damage to the attacker. | Live: `status.thorns`. Interpose grants it, and the Crown of Gilded Thorns gives the leader 2 at the start of each battle. With the Thornwreath, Thorns strike in full but lose only 1 stack. |
| Burn | `#fb923c` | Deals damage, then halves. | Live: Flora's kit and enemy attacks such as the Ember Bearer's Scatter. |
| Poison | `#15803d` | Deals damage, then halves. | Live: Ysabel's kit and enemy attacks such as Pierce and Venom. |
| Bleed | `#dc2626` | Deals damage, then halves. | Live: Tithe, Communion, Sever and the Riposte counter apply it, and enemy attacks such as Snap Bleed heroes. Sever detonates it. The Bloodletter's Hook gives a hero's Physical hit a 20% chance to Bleed. |
| Freeze | `#67e8f9` | Fills a meter it shares with Stun. When full, the target skips a turn. | Live: Melanthe's kit and enemy attacks such as Frostbite and Rime. |
| Stun | `#fcd34d` | Fills a meter it shares with Freeze. When full, the target skips a turn. | Live: Rebuke and Sevra's kit deal Stun damage, as do enemy attacks such as Quake and Sentence. |
| Archery | `#4d7c0f` | Ranged attacks with varied damage types. | Stub: `archeryDamageType`. |
| Companion | `#78350f` | Summons an allied creature that acts alongside its summoner. | Stub: `CompanionStub` shape only. |
| Wish | `#f0abfc` | Choose one reward from an offer, normally three choices. | Live as spoils and curios: choose one from `rewards.ts`. Regular battles offer spoils. Elites and the second act boss offer curios. |
| Consume | `#a78bfa` | Consumed abilities can't be used again this battle. | Stub: `consumeAbility`. |
| Gold | `#fde047` on a 15% gold pill | Exchanged for goods and services. | Stub: `spendGold`. |
| Sanity | `#c8a2f7` | A hero's nerve. At zero, Resolve can grant a Virtue or Affliction. | Live: 0 to 10. Before Resolve, Lucid at 6 or more and Frayed below. A Virtue resets Sanity to 6 and is tested again at 0. An Affliction ends at 6 or more. Living heroes lose 1 Sanity at the start of each round from round 5, 2 rounds later with the Slow Hourglass and 2 sooner in the Hollow Choir. Each hero has one Virtue and one Affliction, named in `afflictions.ts`; see [Resolve and Afflictions](CombatDesignPrinciples.md#1b-resolve-and-afflictions). The Mourning Veil restores 3 to every survivor when a hero falls, and can lift a hero off 0 before their check. |

## Rules in detail

These follow Alchemy's `Docs/GAME_RULES.md`. Use them when wiring a stub into `engine.ts`.

- **Attack packet order.** Roll Dodge first. If the packet lands, Block absorbs, then Armor reduces Physical and Stun. Armor loses 1 if Health damage got through. Then apply status buildup from the packet, then Leech from the damage actually dealt. A Dodged packet deals nothing and carries no statuses or Leech.
- **Forge** adds its stacks before Block and Armor, only to Physical and Stun. Stacks persist through hits, Block and Dodge.
- **Block** halves at its owner's turn start. Ordinary halving rounds down.
- **Damage over time.** Bleed, Burn, Poison and Block share one rule: they halve at their owner’s turn start, rounded down (`halve`). Burn, Poison and Bleed tick at the afflicted combatant's turn start, in that order and after Block halves, before it acts, including on skipped turns. Ticks go straight to Health, ignoring Block and Armor, and can't be Dodged. A tick that kills ends the combatant's turn.
- **Status from damage.** A Bleed, Burn or Poison hit adds stacks equal to the Health damage it dealt after Block and Armor. A fully blocked hit adds none.
- **Detonate** consumes a status and deals every tick it had left at once, using their ordinary decay: 4 of Bleed, Burn or Poison deals 7. Like a tick, it ignores Block and Armor.
- **Freeze and Stun.** Both fill one meter by the Health damage they deal. It holds half a hero’s maximum Health or 35% of an enemy’s, and never changes size (`skipMeter`). When it is full the target skips its next turn and the meter empties. The target is then immune for 3 turns, though those hits still deal damage. The skipped turn is called Stunned or Frozen after the hit that filled it.
- **Thorns** fire once at the end of a damaging attack that landed at least one hit, even if Block or Armor absorbed it, spending every stack. Each struck hero's Thorns answer separately. A parried attack lands no hit, so Thorns don't fire.
- **Damage types.** Every damaging effect should eventually name a type. Burn, Poison, Bleed, Freeze and Stun are damage types that also apply their status. Archery rolls its type per attack.

## Rules words

Five words describe what an ability does to the turn order or to a status. They share one pale gold, are defined on Keywords and always use the same form.

| Word | Meaning |
| --- | --- |
| Detonate | Deals all the damage a status had left at once and clears it |
| Hasten | Moves someone up the turn order, one combatant for each step |
| Delay | Moves someone back in the turn order, one combatant for each step |
| Follow-up | An extra hit from an ally that spends no turn |
| Resonance | The effect two curios of one family awaken for the rest of the run |

## Adding or changing a keyword

1. Add or change the row in `keywords.ts`, and its words in `KEYWORD_WORDS`. Keep the Alchemy keywords in step with Alchemy's `src/lib/game-data/keywords.ts` and `src/lib/keyword-text.ts`.
2. Put the rule in `keywordRules.ts` as a pure function, with a test in `keywords.test.ts`.
3. When an ability uses it for real, add an `AbilityEffect` in `types.ts`, resolve it in `engine.ts` with `this.rng()` for any randomness, describe it in the ability text with the keyword's label, add it to `GLOSSARY` (and `GLYPHS` if it wears a status icon) in `web/src/ui/guide.ts`, and update this table.

## Enemy Profiles

Enemy Profiles list a Basic and a Skill with its cooldown duration. Hover, focus or tap a keyword in the description to read its effect. Never disclose the next action.
