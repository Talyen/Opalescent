# Enemy roster

Each regular encounter draws one row from its pool. The elite holds the middle and two copies of the same minion flank it. The pairings below are working choices for the 21 Flow favorites. Before the party is complete, regular battles field only the minions, so each Act I pack has its own. An act meets every pack in its pool once before any returns, and never the same one twice running.

| Battle | Elite | Minion × 2 |
| --- | --- | --- |
| vigil | Cinder Boar | Coalhorn |
| vigil | Rune Aurochs | Forked Adder |
| vigil | White Hart | Rime Wolf |
| hunt | Blackthorn Witch | Forked Adder |
| hunt | Veil Weaver | Palace Moth |
| hunt | Blackthorn Witch | Long Reach |
| hunt | Veil Weaver | Eclipse Scarab |
| procession | Moon Revenant | Veil Moth |
| procession | Hollow Moon | Veil Moth |
| procession | Fallen Seraph | Funeral Shade |
| procession | Fallen Seraph | Eclipse Scarab |
| drowned | White Hart | Veil Moth |
| drowned | Moon Revenant | Rime Wolf |
| drowned | Hollow Moon | Long Reach |
| choir | Fallen Seraph | Palace Moth |
| choir | Blackthorn Witch | Veil Moth |
| choir | Moon Revenant | Funeral Shade |

The drowned and choir pools belong to the [deeper roads](CoreLoop.md#burdens-and-deeper-roads).

Each act ends with its own boss, at the front between its attendants:

| Act | Boss | Attendants |
| --- | --- | --- |
| I | The Last Champion | Red Duelist or Veiled Bowman |
| II | The Hollow Witness (or **The Drowned Sovereign** on the Drowned Kings) | Long Reach |
| III | The Weeping Seraph (or **The Unbound Choir** on the Hollow Choir) | Ember Bearer |

The Fallen Seraph is a separate elite. Deeper road bosses keep their act boss’s sprite, Health and targeting habit while gaining a transformed kit and second phase (`makeActBoss` in `web/src/content.ts`).

## Abilities

Sanity loss belongs mostly to Skills and elites. A pack minion’s Basic drains nothing, except the Funeral Shade’s Mourn, and no Basic drains more than 1 except the Red Duelist’s Feint and Hex against a Frayed hero.

Basics have no cooldown. The table shows the normal Skill cooldown in turns and each enemy's [targeting habit](CombatDesignPrinciples.md#1a-enemy-habits): **Guarded** favors Rook, **Weakest** hunts the least Health and **Frayed** the least Sanity. Judgment drops to two turns when the boss becomes Gilded. See [combat rules](CombatDesignPrinciples.md) for timing and [enemy data](../web/src/enemies.ts) for stats.

| Enemy | Basic | Skill | Turns | Habit |
| --- | --- | --- | --- | --- |
| White Hart | **Gore**<br>Deal 2 Freeze damage. Drain 1 Sanity. | **Rime**<br>Deal 1 Freeze damage to every hero. Every enemy gains 2 Block. | 3 | Frayed |
| Rime Wolf | **Snap**<br>Deal 1 Bleed damage. | **Frostbite**<br>Deal 2 Freeze damage. Drain 1 Sanity. | 2 | Weakest |
| Cinder Boar | **Tusk**<br>Deal 2 Physical damage. Gain 1 Block. | **Stampede**<br>Deal 1 Burn damage to every hero. Gain 1 Armor. | 3 | Guarded |
| Coalhorn | **Headbutt**<br>Deal 2 Stun damage. | **Brand**<br>Deal 2 Burn damage. | 3 | Guarded |
| Rune Aurochs | **Trample**<br>Deal 3 Physical damage. | **Quake**<br>Deal 2 Stun damage to every hero. Gain 1 Armor. | 3 | Guarded |
| The Last Champion | **Hew**<br>Deal 3 Physical damage. Gain 1 Armor. | **Sentence**<br>Deal 4 Stun damage. Drain 1 Sanity. | 3 | Guarded |
| Veiled Bowman | **Loose**<br>Deal 3 Physical damage. | **Volley**<br>Deal 2 Physical damage to every hero. Drain 1 Sanity from every hero. | 3 | Weakest |
| Red Duelist | **Feint**<br>Deal 2 Physical damage. Drain 2 Sanity. Gain 1 Block. | **Flèche**<br>Deal 3 Bleed damage. | 3 | Frayed |
| Blackthorn Witch | **Hex**<br>Deal 3 Nature damage. Drain 1 Sanity. Drain 1 more Sanity from Frayed heroes. | **Briars**<br>Deal 2 Bleed damage to every hero. | 3 | Frayed |
| Forked Adder | **Fang**<br>Deal 1 Nature damage. | **Venom**<br>Deal 2 Poison damage. Gain 2 Block. | 2 | Weakest |
| The Hollow Witness | **Stare**<br>Deal 3 Holy damage. Drain 1 Sanity. | **Inquest**<br>Deal 2 Stun damage to every hero. Drain 1 Sanity from every hero. Drain 1 more Sanity from Frayed heroes. | 3 | Frayed |
| Long Reach | **Rake**<br>Deal 3 Bleed damage. | **Drag**<br>Deal 3 Physical damage. Drain 2 Sanity. | 3 | Weakest |
| Veil Weaver | **Pierce**<br>Deal 2 Poison damage. | **Cocoon**<br>Deal 3 Stun damage. Every enemy gains 1 Block. | 3 | Weakest |
| Palace Moth | **Flutter**<br>Deal 2 Nature damage. | **Eyespot**<br>Deal 2 Nature damage to every hero. Drain 1 Sanity from every hero. | 3 | Frayed |
| Moon Revenant | **Chill**<br>Deal 3 Freeze damage. Drain 1 Sanity. | **Moonfall**<br>Deal 2 Holy damage to every hero. Drain 1 Sanity from every hero. | 3 | Frayed |
| Hollow Moon | **Reap**<br>Deal 2 Bleed damage. | **Wane**<br>Deal 2 Freeze damage to every hero. Drain 1 Sanity from every hero. | 3 | Weakest |
| Veil Moth | **Hush**<br>Deal 2 Freeze damage. | **Lull**<br>Deal 3 Freeze damage. Drain 1 Sanity. Drain 1 more Sanity from Frayed heroes. | 3 | Frayed |
| Fallen Seraph | **Scourge**<br>Deal 4 Holy damage. | **Corona**<br>Deal 2 Burn damage to every hero. Gain 2 Block. | 3 | Guarded |
| Funeral Shade | **Mourn**<br>Deal 2 Holy damage. Drain 1 Sanity. | **Shroud**<br>Deal 2 Holy damage. Drain 1 Sanity. Gain 2 Block. | 3 | Frayed |
| Eclipse Scarab | **Pinch**<br>Deal 2 Nature damage. Gain 1 Armor. | **Entomb**<br>Deal 2 Stun damage. Drain 1 Sanity. Gain 2 Armor. | 3 | Guarded |
| Ember Bearer | **Scald**<br>Deal 2 Burn damage. Drain 1 Sanity. | **Scatter**<br>Deal 2 Burn damage to every hero. | 3 | Guarded |
| The Weeping Seraph | **Smite**<br>Deal 4 Holy damage. Drain 1 Sanity. | **Judgment**<br>Deal 2 Holy damage to every hero. Drain 2 Sanity from every hero. | 3 | Guarded |
| The Drowned Sovereign | **Undertow**<br>Deal 3 Freeze damage. Drain 1 Sanity. | **Deluge**<br>Deal 2 Freeze damage to every hero. Drain 2 Sanity from every hero. Every enemy gains 2 Block. | 3 | Frayed |
| The Unbound Choir | **Chime**<br>Deal 4 Holy damage. Drain 2 Sanity. | **Requiem**<br>Deal 3 Holy damage to every hero. Drain 2 Sanity from every hero. | 3 | Guarded |
