# Staging Opalescent artwork

For new illustrations, start with the [art guide and generation limits](ArtStylePromptGuide.md#generation-model-and-limits). For animated sprites, follow the [battle idle workflow](BattleIdleAnimation.md).

## Source and runtime files

Keep source art in `RawAssets/` and matching runtime WebP images in `web/public/assets/`. [Git LFS rules](../.gitattributes) cover both trees. Preserve filename case and relative `assets/…` paths for Vite’s relative base.

For heroes awaiting illustrations, [make_placeholder_art.py](../Scripts/make_placeholder_art.py) writes each missing card as a flat solid colour in the hero's accent, darkest for the Basic and brightest for the Ultimate, with no text. Avoid force mode on illustrated cards and cut-ins.

[stage_web_assets.py](../Scripts/stage_web_assets.py) maps ability cards and builds cards, sprites, portraits, backgrounds and Ultimate artwork. [process_assets.py](../Scripts/process_assets.py) holds the other import mappings and shared processing helpers.

For sprites, `find_raw` prefers a PNG over a same-key JPEG. `make_cutout` preserves native transparency and keys out a light background for opaque inputs. Keep WebP alpha lossless so hit testing follows the artwork. The sprite trim leaves 18 px at the top and sides and no padding below the feet.

The 21 [enemy favorites](EnemyRoster.md) use original 2304 × 1728 PNGs from Flow’s upscaled 2K download. Each has a trimmed WebP sprite and a 256 × 256 portrait. Apply its focal crop to the trimmed sprite.

The Blackthorn Witch and Forked Adder have painted shadows in the archived illustrations. Keep their portrait crops in the original coordinates. For battle and Collections, `battle_figure` applies the [Blackthorn masks](../Scripts/blackthorn.py) before the final trim. Pin contact shadows to the boots and coils. If the source changes, review the masks, [footing](../web/src/grounding.ts) and [idle crops](BattleIdleAnimation.md#regular-enemies-and-boss-attendants) together.

## Preview without changing tracked art

Run from the repository root with Python 3 and Pillow. The staging script rewrites `cards_sheet.jpg` in the raw directory even when you override the output directory. Preview with a copy of the sources and a separate output directory.

```sh
python3 -m pip install -r Scripts/requirements.txt
preview_dir="$(mktemp -d)" &&
  cp -R RawAssets "$preview_dir/raw" &&
  python3 Scripts/stage_web_assets.py --raw-dir "$preview_dir/raw" --output-dir "$preview_dir/assets"
```

## Rebuild and inspect

1. Run `python3 Scripts/stage_web_assets.py` from the root to rebuild the tracked assets. Check the output for skipped inputs and inspect the changed files, including the card sheet.
2. When adding or retrimming sprites, update [foot contacts](CombatDesignPrinciples.md#footing-and-landscape-light) in `web/src/grounding.ts`. Check portraits, halos, clipping, hit areas and ground contact at gameplay scale. Portraits crop the top centre of the sprite. When the face sits elsewhere, as on the Rime Wolf, or is too small to read at 46px, as on the heroes, add a focal crop to `PORTRAIT_FOCUS` in `process_assets.py`.
3. When changing a hero cutout, record the trimmed width, height and crown Y in [heroScale.ts](../web/src/heroScale.ts). Check the still and idle together in Collections and in both battle rows. Heroes, hero choices and Collections use the same body measurements.
4. Follow the [browser checks](Development.md#browser-checks) for visible changes. Commit only the intended sources and corresponding outputs.

All nine heroes have three illustrated ability cards and a 16:9 Ultimate cut-in each. The action bar, Profile and Collections read the same card WebP. Collections also exposes the cut-in for replay.

Morrow has a sprite, portrait, cut-in and clips for each look. The second look adds `_man` to the name: `hero_morrow_man`, `ult_morrow_man`, `morrow_man_idle.mp4`. Their cards, weapon and event are shared, so paint those without showing the face. Until their own paintings are made, the three cards are cropped from the sprite and cut-ins, the weapon from his cut-in and the event from Moonwake Pass. The [batch log](Studies/MainCharacterArt-2026-12-23.md) has the briefs.

The five Virtues and seven Afflictions use 3:4 animal allegories. Map the original Flow downloads in `PORTRAITS` to `RawAssets/resolve_<id>.jpg` using the IDs in `afflictions.ts`. Battle verdicts, Profile and Collections share `assets/cards/resolve_<id>.webp`. Keep the animal near the center so the soft mask leaves it readable.

The reward paintings use `RawAssets/offer_<id>.jpg` and stage to `assets/cards/offer_<id>.webp`. Use the offer ID, which can differ from the permanent curio ID. Keep the original Flow filenames in `PORTRAITS` for reimport. Curios in Collections share the paintings used for their offers.

Each reward also needs an object to lie on the battlefield. `python3 Scripts/cut_items.py <id>` cuts it from the painting to `RawAssets/item_<id>.png`, which stages to `assets/items/<id>.webp` at up to 640 px. Judge it at 200 px. When the painting's haze or a stray strap comes along, paint the object alone with the [objects template](ArtStylePromptGuide.md#objects-and-props) on a flat ground, as for the medal, whetstone and salts. Those three were captured from the screen at about 500 px, so repaint them if objects ever ship larger.

Full-screen art ships at the full size of its source: 2720 px backgrounds, 2048 px roads and 864 × 1152 paintings. On a 13-inch MacBook Air a full-screen picture covers 2560 real pixels, so anything smaller looks soft. The Ultimate paintings are Flow's 2K downloads: Morrow's two were made at 2K, and the other eight are upscales that keep the drawing.

Roads use square `RawAssets/road_<kind>.jpg` and stage to `assets/bg/road_<kind>.webp`. Places between battles and behind menus are 16:9, listed under `PLACES` in `process_assets.py` and in `discoveries.ts`, and appear in Collections once visited.

Signature weapons, shared charms and the two event-only curios use their Collections entry IDs for the filename, e.g. `RawAssets/weapon_hero_ondine.jpg` stages to `assets/cards/weapon_hero_ondine.webp`. Keep the event scene separate from the curio painting.

All 17 dedicated 3:4 event paintings use `RawAssets/event_<eventId>.jpg` and stage to `assets/cards/event_<eventId>.webp`. The nine personal encounters and two party crises in `stories.ts` have their Flow filenames in `PORTRAITS`. Event cards and Collections share the same file, with a separate gallery entry for each scene. The event action uses the full painting and Leave It Be keeps the footprints seal. The Last Champion and Hollow Witness use dedicated 2K PNGs under their sprite keys. The download names in `SOURCE_MAP` are for imports.
