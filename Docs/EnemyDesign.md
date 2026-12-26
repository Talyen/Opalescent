# Designing Opalescent enemies in Google Flow

The [playable roster](EnemyRoster.md) includes all 21 favorites from the December 15 import. Roles and pairings are provisional.

## Enemy presence

An enemy should look dangerous before the player learns its name. Aim for eerie, striking designs that read as threats at battle size. Start with a striking silhouette, a tense stance and one uncanny detail. Favor restrained menace. A hand-shaped shadow or a mask with closed eyes can make a familiar figure unsettling. Avoid leaning on grotesque openings, body horror or alien biomechanical forms. Check the figure without its story. If it looks ready to offer a quest or deliver a joke, revisit the pose and silhouette. Avoid comic expressions, cute proportions and props that turn the encounter into a gag. Human enemies can meet the same test.

The [folklore studies](Studies/EnemyPacks-2026-12-15-D.md) explore this direction. The [predator studies](Studies/EnemyPacks-2026-12-15-C.md) pushed the anatomy too far toward alien horror.

## Default batch: three families of three candidates

Design **three distinct candidates per family**. The user picks one elite and one minion from each group. A typical encounter fields **one elite and two copies of that minion**. The third design remains available for later. Favorites guide taste and do not assign roles. See the [candidate sheet](Studies/EnemyPacks-2026-12-15-E.md).

1. Give each family a one-sentence premise and shared palette. Repeat a distinctive material, shape or custom in three different ways.
2. Vary the build, posture and outline. Include a strong focal silhouette and leaner options that stay clear when repeated at a smaller size. Keep space around limbs and consider how far gear extends into the next figure.
3. Generate each member separately in [Opalescent on Flow](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1). Use Image, 4:3 landscape, [the latest Nano Banana](ArtStylePromptGuide.md#generation-model-and-limits), 1k, Medium, x1. Leave attachments empty. Use the [pack prompt recipe](Studies/EnemyPacks-2026-12-13.md#prompt-recipe) with the full hero style paragraph. Carry family traits forward in prose. Keep individual corrections local.
4. Show the three candidates side by side on a common ground line with comparable space. Check them at thumbnail size. Preview potential pairings separately with a larger elite and the same smaller minion twice. Keep trial pairings distinct from the user's selections.
5. Record the briefs, links, exceptions and one review question per family. Keep group feedback separate from individual changes. Production scale, combat rules and roster selection remain open.

## Optional study: compare treatments of one encounter

1. Pick a small encounter. Read the ability names and effects in the [roster](EnemyRoster.md#abilities) or `web/src/enemies.ts`. Give each enemy a verb, a distinct outline and a place for the eye to land. Show what the creature is capable of while keeping its next action hidden.
2. Write three pitches per role. For **archetype**, name a familiar creature and give it one unsettling habit. For **anatomy**, ask which part of the body could make the sound or movement. For **place**, choose a local craft or custom and give the same material a different job on each body. Try a bowl as a jaw, a mask and a vessel.
3. Read each party across. Break up repeated hoods, hunched backs, faces at the same height and identical accents. Read each role down. Hold its focal hue and function steady while changing the idea. These are exploratory comparisons, with one draw per pitch.
4. In [Opalescent on Flow](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1), use Image, **4:3 landscape** like the hero studies, [the latest Nano Banana](ArtStylePromptGuide.md#generation-model-and-limits), 1k, Medium, x1. Check the crop each session because scenery uses widescreen. Leave ingredients empty even for variants. Submit one prompt per figure.

## Enemy prompt

Replace only the bracketed brief for the first pass. Keep the [hero style paragraph](ArtStylePromptGuide.md#character-prompt) verbatim. Carry the heroes’ material wear, angular tailoring and expressive posture into human foes. For creatures, let anatomy do the work of costume. Reverse the direction of attention.

```text
Original Opalescent dark-fantasy enemy concept. [Subject, defining shape, habitual gesture and focal material.]

STYLE FUSION: Studio Trigger × Hades. Build a sharply angular silhouette from broad, readable shapes while preserving the specified stance. Cut hard anime cel-shadow wedges into major folds and forms. Layer selected deep wedges with dense black comic ink. Concentrate a sweep of jewel-tone color on the specified focal material or light, within crisply bounded planes. Carry both visual languages through the face, clothing, equipment, and pose in one coherent drawing.

Draw one full-body enemy in a sustained battle idle, feet planted. Level three-quarter view facing screen left, attention fixed on an unseen opponent off-frame to the left. Center the complete figure and gear with room around the silhouette. Output a transparent RGBA cutout with clean edges and empty space around the figure. No backdrop, painted checkerboard, text, or UI.
```

## Review and iterate

- At gallery size, hide the names. Point out the hunter, singer and source of fumes. Compare with a hero for ink weight, color and light. Check whether the head still points toward the party when the pupils disappear.
- At full size, trace each limb to the ground and inspect gaps, edges and stray effects. Record the Flow link, the exact brief, what survived and one change to try. Ask for a favorite per role and the party that belongs together. Keep those answers separate.
- For a second pass, describe the winning traits again in text and change one relationship, such as the angle of the jaw against the chest. Compare alongside the original. Keep individual corrections in the study log.
- Before promotion, inspect the downloaded file for real alpha, preview it with heroes on a battle background at gameplay size and check spacing, foot contact and hit areas. A pale preview alone cannot establish transparency. Follow the repository asset workflow for approved sources.

### Creature design paragraph

For non-human creatures, insert this paragraph between the subject brief and `STYLE FUSION` (keeping the standard hero rendering paragraph without extra shading overrides):

```text
CHARACTER DESIGN: Give this creature the charisma and distinctive anatomy of a flagship anime fantasy RPG character. Design at three scales. Establish a bold silhouette and clear color blocks. Sculpt the layers between them with overlapping lengths, fitted and voluminous forms, and deliberate openings. Cluster exquisite small details where materials meet and leave quieter areas for contrast. Carry a related shape or secondary hue from the face through the body to the feet, varying its scale and purpose. Let posture and the fit of natural and crafted layers convey individual temperament. Invent the finishing touches freely. No bells.
```

Earlier cel-shading and creature-design comparison runs from 13 December 2026 are archived in [Enemy style comparisons](Studies/EnemyStyleComparisons-2026-12-13.md).
