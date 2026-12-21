# Battle animation in Opalescent

**The Duelist is a technical test. Future idles need more visible, character-specific action.** A breath and a blink alone are too quiet. Give each character one readable moment, then let them settle back into their guard. For the Duelist, a small shoulder roll that lifts the hilt, a glance toward her opponent and the delayed settling of the coat could work. Keep the boots planted. Check the gesture at rear-rank scale. It should read as waiting for a turn and leave actual attacks easy to recognize.

## Try it

From `web/` run `npm run dev`. Animations play by default in every battle. Open [the orchard](http://127.0.0.1:5173/?battle=1&seed=8) or [the pale salt flat](http://127.0.0.1:5173/?battle=1&seed=2). Press Enter for Lunge. On a fresh battle, press 2 then Enter for Riposte and play the next hero’s turn to see the automatic response. All eight heroes and all 22 enemies have idles. All eight heroes have a basic attack. The Duelist also has Riposte. A load or decode failure leaves the affected actor on static art.

## 1. Make a key frame

Start with the **shipped cutout** so pose, margins and boot positions agree with the game. The static Duelist is 406 × 774. This command from the repository root places a 1.5× copy at (55, 59) on a 720 × 1280 portrait canvas. Reuse the archived PNG for this take.

```sh
ffmpeg -f lavfi -i 'color=c=0x15df54:s=720x1280,format=rgb24' \
  -i web/public/assets/sprites/hero_duelist.webp \
  -filter_complex '[1:v]scale=609:1161:flags=lanczos[hero];[0:v][hero]overlay=55:59:format=rgb' \
  -frames:v 1 RawAssets/animations/duelist_key.png
```

The green is temporary. This Flow download is H.264 with YUV 4:2:0 color and no alpha channel. Solid green gives us a surface we can remove cleanly from this costume. For a green character choose another key color and adapt the extraction. Keep a margin around hair, feet and equipment. Never bake game lighting or floor shadows into the plate.

## 2. Generate in Google Flow

[Opalescent project](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1) / [Duelist standing idle](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/7872b9fa-2664-4006-918e-94dff64d1dd3) / [Google's guide to start and end frames](https://support.google.com/flow/answer/16353334)

1. Add media → Upload. Right-click the tile and choose **Animate**. This uses the approved drawing directly. Concept exploration remains text-only.
2. Select Video → Frames → 9:16 → ×1. Set **End** to the same image as the first frame. Matching endpoints help preserve the pose. The editor's loop button repeats playback and does not repair mismatched frames.
3. In this project on 13 December 2026, **Veo 3.1 Lite** offered 720p, eight seconds, 10 credits. Omni 1.2 Flash offered a length slider and 360p or 720p, with 24 credits shown at eight seconds and 720p. We tried only Veo Lite. Recheck the settings and price on future runs.
4. Use the prompt below to reproduce the experiment. For production, replace its restrained motion brief with a specific gesture from the opening guidance. Preserve the camera, silhouette and keying constraints.
5. Watch repeated playback. Inspect the face, fingers, blade, hair ends and both feet. Download **720p Original size**. Archive the take as `RawAssets/animations/duelist_idle.mp4`. Keep audio out of the runtime assets.

### Exact prompt for this test

> Seamless looping 2D hand-drawn RPG battle idle of this one adult Duelist. Preserve the exact drawing, face, ink lines, flat cel colors, outfit and proportions throughout. Full body stays in exactly the same place and size. Locked camera. Both boots fixed to their original pixels, legs and hips still. She watches an unseen opponent to screen right. Two gentle breathing cycles with a small natural rise and fall in the chest and shoulders, one quick blink mid-clip, a loose strand of hair and the coat tails stir softly in a faint breeze. Keep her hands in position and her sword rigid, resting on her shoulder the entire time. No steps, gestures, talking or action. Smooth restrained motion, already breathing at the start, returning seamlessly to the exact starting pose and velocity. Keep the original uniform solid green chroma key background edge to edge, no floor, shadows, lighting changes, zooms, cuts, effects or text. Silent.

## 3. Rebuild the transparent frames

Use Python 3 in a virtual environment from the repository root. The animation build is separate from the static artwork rebuild so normal sprite work needs only Pillow.

```sh
python3 -m pip install -r Scripts/requirements-idle.txt
python3 Scripts/stage_duelist_motion.py
```

[The processing script](../Scripts/stage_duelist_motion.py) is calibrated to the three archived takes. For new artwork review the crop, contact windows, key thresholds, timing and seam by hand. Never trim frames independently.

- Check for 192 frames at 24 fps. Read green dominance, remove spill around the outlines and resize with premultiplied alpha to avoid colored edges.
- Track each sole in a separate search window. Remove common translation from the crop. Smooth residual motion over five samples across the loop boundary. Suppress subpixel noise. These boots stayed fixed, so this take uses the authored contacts with no overrides.
- Shorten the slow blink and lip movement, then blend the quiet ends over twelve samples. This leaves a slight mouth movement. Reject clips with changes to anatomy, moving ground, or large endpoint discrepancies. A dissolve over a big movement produces double edges.
- Export 144 transparent 320 × 610 idle frames at 24 fps. Pack consecutive pairs vertically with four pixels of padding per side. Keep lossless alpha. The runtime reads the paths, timing, bounds and contacts in `web/src/duelistMotion.json`. Commit source PNGs, MP4s and runtime WebPs via LFS.

### Matching-frame hero idles

Run `python3 Scripts/stage_starter_idles.py` to rebuild Crimson, Bodyguard, Flora, Melanthe, Ysabel, Sevra and Ondine from `RawAssets/animations/<hero>_idle.mp4` and the matching archived key PNG. Use the same key at both ends in Veo 3.1 Lite. Check the actual first and last frames against the PNG before baking. Crimson keeps her arms folded, Bodyguard squares her shoulders, Flora lifts the candles and Melanthe's hair fans out above her flowers.

Use `--hero ysabel --hero sevra --hero ondine` to rebuild only the three banner heroes. Ysabel lifts her bouquet, Sevra squares her shoulders over the planted blade and Ondine looks up beneath the scythe. Their centered key sizes are 614 × 774, 552 × 1136 and 614 × 826 respectively. Ysabel uses blue (`#1839fa`) to preserve the green dress. The other two use green (`#15df54`). The bake softens four pixels at the left edge where the outer leaves brush the frame and eases all three clips back to frame zero over the final five frames.

Keep the whole 720 × 1280 plate for moving fabric and hair. The script derives scale and vertical offset from the centered key's footline, then bakes 192 frames at 24 fps into 96 paired WebPs per hero. Bodyguard needs a higher green threshold to protect the teal cape. Each runtime frame is 324 × 576 with four pixels of padding per edge. Two strips cost 2.96 MiB per copy. Inspect light and dark backgrounds before accepting a new take.

### Act boss idles

Run `python3 Scripts/stage_boss_idles.py` to rebuild the Last Champion, Hollow Witness and Weeping Seraph. Use the archived `champion`, `witness` and `seraph` PNGs as both endpoints in Veo 3.1 Lite, with a fixed camera and green background. Center the Champion at 872 pixels wide on a 1280 × 720 landscape plate to fit the extended blade. The Witness and Seraph use 720 × 1280 portrait plates at widths of 640 and 594 pixels. The Champion nods as his cape stirs. Both hands keep the sword in a low guard above the ground. The Witness opens his raised hand as the scales sway. The Seraph flexes both pairs of wings. Keep these gestures independent of combat decisions.

Use frames 2–185 for the Champion and 1–184 for the Witness and Seraph, inclusive and zero-based. Play the 184 frames at 24 fps. Keep a fixed crop for each take. The first two match the still frame. The Seraph needs extra space on every side for the wing stroke, with centered bounds in original sprite coordinates. Reserve that space when switching between still and animation in Collections. The two-strip budgets are 2.69, 2.42 and 3.03 MiB respectively.

### Regular enemies and boss attendants

Run `python3 Scripts/stage_enemy_idles.py` to rebuild the 19 non-boss clips and `web/src/enemyMotion.json`. Each `RawAssets/animations/enemy_<key>_idle.mp4` uses the matching `enemy_<key>_key.png` at both ends in Veo 3.1 Lite. Center the shipped sprite on a green (`#15df54`) 1280 × 720 or 720 × 1280 plate at the width in the script. Leave room around the whole gesture, especially the wingtips and antennae on both moths.

The archived Witch and Adder keys include the original illustrated shadows. For these two takes the width in the script describes the cleaned figure. Rebuild the stills first. Apply the same masks to the video and recenter the crop on the cleaned figure. The Adder’s tail sweeps over the painted shadow, so isolate its moving outline by scale color along the underside of the coil. Check the entire sweep on a light background. For new takes use clean keys and remove the old plate adjustments.

The Fallen Seraph uses a 456 px wide key figure. Keep the split gold crest and blank visor fixed while the black feathers ripple. Check the entire wing sweep and reject any take that replaces the crest with a floating ring or invents a second halo.

The Ember Bearer bows and lifts the brazier above his head. Keep the entire flame inside the plate at the peak. Center his sprite at 474 pixels wide and extend the crop with green on both sides to preserve his original proportions and contact points.

The bake takes 184 frames at 24 fps from each eight-second source. It uses one fixed crop per take, with extra room distributed evenly around the still so the feet and shadows stay aligned. Keep the Aurochs’s green rune when removing spill. Check the return to the opening frame and toggle Still in Collections. Two decoded strips cost 1.05–2.89 MiB per actor. Matching flanks share the compressed strips and play independently, with the right flank starting 2.75 seconds into the loop.

## 4. Lunge and Riposte

For these Flow tests the same sprite was placed at (279, 34), size 342 × 652 on a 1280 × 720 green plate. See `RawAssets/animations/duelist_actions.png`. The added space on the right accommodates the extended pose. Both takes used Animate, identical start and end frames, 16:9, Veo 3.1 Lite, 720p, eight seconds, one output. Flow displayed 10 credits per take. The archived originals are `duelist_lunge.mp4` and `duelist_riposte.mp4`. Check the current [art guide](ArtStylePromptGuide.md#generation-model-and-limits) before any new generation.

Both briefs kept the same character, linework, scale, fixed camera and uniform background, with no floor or baked shadow. Lunge called for a short forward step, a single decisive action to the right, a clear extended silhouette and recovery. Riposte called for a widening step, a distinct defensive pose and a three-second hold. For future clips leave more space overhead. The action bake extends the cropped ink line into 72 pixels of transparent space above the original frame during the two overhead movements. Those corrections are specific to these takes.

- **Lunge** plays 80 frames at 60 fps. Preserve consecutive source frames through the extension and recovery. Compress the anticipation and quiet hold. Impact follows frame 42 (zero-based). Avoid adding the old procedural slide to a clip that already moves.
- **Riposte** plays 48 frames at 60 fps, then holds the last one until the stance ends. The counter unwinds the last 18 guard frames in reverse, then joins Lunge at the wide windup. The engine owns the reaction and its timing even when static art is in use.
- Preserve a stable origin for the entire take. The larger crop uses bounds relative to the original trimmed art. The script measures both soles per sample and adds hand-authored lift during steps. Inspect the actual contact windows for each new take. Screen height alone cannot distinguish perspective from a raised limb.

The source videos run at 24 fps. The actions play faster using the original drawings. The frame rate specifies the target cadence, and slower devices can skip frames. The animated actions bypass the old impact freeze. Lock the foreground for the clip duration plus 80 ms of recovery. If a future clip needs a different impact beat, set the marker during the bake. Check actual presentation intervals during a cold first attack and a later counter.

### Seven short basic attacks

Bodyguard throws a cross, Crimson claws and pulls back, Flora strikes with an open palm, Ysabel flicks her wrist, Melanthe points with flowers trailing, Sevra drives the pommel forward and Ondine cuts down with both hands. Use one readable gesture per take. Watch the hands and weapon through the whole arc. Reject changes of grip, prop or silhouette that break the action.

The matching start and end plates are `RawAssets/animations/<hero>_basic_key.png`. Center the standing cutout at x=510 with the sole line at y=652 on a 1280 × 720 plate. Use green (#15df54) or blue (#1839fa) for Ysabel’s green dress. The first value of each entry in `CUTS` is the placed height. The matching eight-second Veo 3.1 Lite originals are `<hero>_basic.mp4`.

Run `python3 Scripts/stage_basic_attacks.py` from the repository root to rebuild the WebP strips and `web/src/basicMotion.json`. Select individual source drawings for anticipation, a rapid extension, a brief hold at contact and a controlled recovery. Keep the crop fixed. Check both boot contacts and any trailing cloth. Set `RELEASE` on the contact drawing at the attacking hand or weapon in source pixels. The stage connects that point to the target with a short streak in the ability color.

These one-shot clips play at 32 fps for 20 frames (625 ms) or 22 for Ondine (688 ms), then resume idle. Frame 8 or 9 drives sound, hit effects and shake. Keep the ordinary 740 ms action window even when a basic shares the Duelist’s effect. Check that the two decoded strips together stay under 6 MiB per attacker.

## 5. Ground contacts and lighting

[Grounding](../web/src/grounding.ts) supports any number of named contacts, including paws and cloth. For example, `{"contacts":{"leftBoot":{"x":160,"rise":46,"lift":18}}}` places a sole 46 pixels above the bottom, 18 above its floor point. The floor stays at 28. Lift spreads and fades the local shadow. Use an empty contacts list and a positive `hoverHeight` for a floating enemy. Use per-frame `elevation` for a jump relative to the anchored root, avoiding double motion if the height is already baked into the frame. Greater elevation shifts the projected silhouette along the landscape light direction and makes it softer and fainter.

[CombatantActor](../web/src/CombatantActor.ts) uses the same frame for the body, silhouette and hit mask. Lighting grades the body without tracing the alpha edge. Check the pale salt flat and dark orchard, especially the feet, coat, face and blade during steps, transitions and the enemy counter sequence.

## 6. Six simultaneous animations

[Playback](../web/src/motion.ts) fetches compressed strips when an animated combatant first enters battle and decodes a moving window per actor: two strips while idle, and up to four ahead during an attack. The acting hero's attack opens already decoded, so it starts on the press. Each strip reaches the GPU as soon as it decodes. An actor runs at most three decodes at once. Eviction destroys Pixi textures and their source, then closes the bitmap. A late frame holds the previous drawing. Keep the requested frame until it decodes, then catch up to the playback clock. Starting another motion cancels the wait so an old frame cannot replace a new pose. A failed load or decode falls back to the static sprite.

| Scenario | Decoded RGBA per copy of the texture data |
| --- | ---: |
| Original 72-frame idle atlas, one actor | 55.7 MiB |
| New idle, one actor | 3.09 MiB |
| Lunge, one actor | 9.30 MiB |
| Riposte entrance, one actor | 7.80 MiB |
| Six Duelist idles | 18.56 MiB |
| Five idles and one Lunge | 24.77 MiB |

Count strip width × height × 4 bytes. A desktop Chrome stress run at 844 × 390 used six independently timed instances of the same Duelist clips and reached 25,969,120 bytes across live strips. These counts exclude compressed storage, decoder scratch space, masks, renderer buffers, device pixel ratio, and any additional GPU copies. Larger monsters need their own budgets. Repeated decoding trades memory for processor time.

For a full roster, preload only participants, prioritize the next action and stagger background idle decoding. Profile frame drops, warm-device performance, GPU allocation and sustained memory on physical phones and tablets. If needed, export smaller rear-row strips and reduce rear-row frame rate first. For full-screen Ultimates, use one reusable opaque video overlay, pause the covered battlefield, then release the video and resume on completion, skip or error. Keep the existing static cut-in as fallback. This overlay is planned work.

Run `npm run check` and `npm run e2e` in `web/`. Verify a loop, target changes, a stance held through another hero's turn, automatic response, return to control and restart.

## Smooth motion

- **Between drawings.** Basic attacks are drawn at 32 fps. The stage fades each drawing into the next inside the character filter, so faster displays show in-between frames. Clips drawn at 60 fps and idles play as drawn.
- **Combatants without an attack clip** draw back, strike, hold and return along one eased curve in `strikeReach`. Lean and a slight push toward the target carry the blow when the centre gap leaves no room to slide.
- **Never freeze the stage.** A pause that stops every idle reads as dropped frames. Hold only the attacker at contact.
- **Refresh rate.** Nothing caps the frame rate. Drive movement by elapsed time with `approach`, never by a fixed share per frame, and never pick random offsets each frame.
- **Fixed HUD.** Health bars, status icons and tap areas follow the still artwork in its resting slot. They never follow a drawing, a strike or the camera.
- **Check it** with `npm run build`, then `npm run frames`. It plays a scripted battle and names every late frame. `--uncapped` turns off vsync. Expect no gap above 25 ms while fighting or idling at 60 Hz.
