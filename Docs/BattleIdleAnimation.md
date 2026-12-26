# Battle animation in Opalescent

**Heroes fight from a guard and relax in the menus.** Oriel is the first with a [combat guard](#4-oriels-guard-lunge-and-riposte). The others still wait in their relaxed idle. **Idles need visible, character-specific action.** A breath and a blink alone are too quiet. Give each character one readable moment, then let them settle back into their guard. For Oriel, a small shoulder roll that lifts the hilt, a glance toward her opponent and the delayed settling of the coat could work. Keep the boots planted. Check the gesture at rear-rank scale. It should read as waiting for a turn and leave actual attacks easy to recognize.

## Try it

From `web/` run `npm run dev`. Animations play by default in every battle. Open [the orchard](http://127.0.0.1:5173/?qa&stop=battle&act=2&seed=2) or [the pale salt flat](http://127.0.0.1:5173/?qa&stop=battle&act=2&seed=1). Press Enter for Lunge. On a fresh battle, press 2 then Enter for Riposte and play the next hero’s turn to see the automatic response. All nine heroes and all 22 enemies have idles. All nine heroes have a basic attack. Oriel also has Riposte. A load or decode failure leaves the affected actor on static art.

## 1. Make a key frame

Start with the **shipped cutout** so pose, margins and boot positions agree with the game. The static Oriel is 406 × 774. This command from the repository root places a 1.5× copy at (55, 59) on a 720 × 1280 portrait canvas. Reuse the archived PNG for this take.

```sh
ffmpeg -f lavfi -i 'color=c=0x15df54:s=720x1280,format=rgb24' \
  -i web/public/assets/sprites/hero_duelist.webp \
  -filter_complex '[1:v]scale=609:1161:flags=lanczos[hero];[0:v][hero]overlay=55:59:format=rgb' \
  -frames:v 1 RawAssets/animations/duelist_key.png
```

The green is temporary. This Flow download is H.264 with YUV 4:2:0 color and no alpha channel. Solid green gives us a surface we can remove cleanly from this costume. For a green character choose another key color and adapt the extraction. Keep a margin around hair, feet and equipment. Never bake game lighting or floor shadows into the plate.

## 2. Generate in Google Flow

[Opalescent project](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1) / [Oriel standing idle](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/7872b9fa-2664-4006-918e-94dff64d1dd3) / [Google's guide to start and end frames](https://support.google.com/flow/answer/16353334)

1. Add media → Upload. Right-click the tile and choose **Animate**. This uses the approved drawing directly. Concept exploration remains text-only.
2. Select Video → Frames → 9:16 → ×1. Set **End** to the same image as the first frame. Matching endpoints help preserve the pose. The editor's loop button repeats playback and does not repair mismatched frames.
3. **Default video model: Omni 1.2 Flash** (`720p`, eight seconds, `Frames` mode with matching Start and End frames, `×1`, 24 credits as of December 2026). Earlier December takes used **Veo 3.1 Lite** (720p, eight seconds, 10 credits); use **Omni 1.2 Flash** as the default for all new takes whenever `Frames` mode is available. Recheck the settings and price on future runs.
4. Use the prompt below to reproduce the experiment. For production, replace its restrained motion brief with a specific gesture from the opening guidance. Preserve the camera, silhouette and keying constraints.
5. Watch repeated playback. Inspect the face, fingers, blade, hair ends and both feet. Download **720p Original size**. Archive the take as `RawAssets/animations/duelist_idle.mp4`. Keep audio out of the runtime assets.

### Exact prompt for this test

> Seamless looping 2D hand-drawn RPG battle idle of this one adult duelist. Preserve the exact drawing, face, ink lines, flat cel colors, outfit and proportions throughout. Full body stays in exactly the same place and size. Locked camera. Both boots fixed to their original pixels, legs and hips still. She watches an unseen opponent to screen right. Two gentle breathing cycles with a small natural rise and fall in the chest and shoulders, one quick blink mid-clip, a loose strand of hair and the coat tails stir softly in a faint breeze. Keep her hands in position and her sword rigid, resting on her shoulder the entire time. No steps, gestures, talking or action. Smooth restrained motion, already breathing at the start, returning seamlessly to the exact starting pose and velocity. Keep the original uniform solid green chroma key background edge to edge, no floor, shadows, lighting changes, zooms, cuts, effects or text. Silent.

## 3. Rebuild the transparent frames

Use Python 3 in a virtual environment from the repository root. The animation build is separate from the static artwork rebuild so normal sprite work needs only Pillow.

```sh
python3 -m pip install -r Scripts/requirements-idle.txt
python3 Scripts/stage_duelist_motion.py
```

[The processing script](../Scripts/stage_duelist_motion.py) is calibrated to the archived takes. For new artwork review the crop, contact windows, key thresholds, timing and seam by hand. Never trim frames independently.

- Check for 192 frames at 24 fps. Read green dominance, remove spill around the outlines and resize with premultiplied alpha to avoid colored edges.
- Track each sole in a separate search window. Remove common translation from the crop. Smooth residual motion over five samples across the loop boundary. Suppress subpixel noise. These boots stayed fixed, so this take uses the authored contacts with no overrides.
- Shorten the slow blink and lip movement, then blend the quiet ends over twelve samples. This leaves a slight mouth movement. Reject clips with changes to anatomy, moving ground, or large endpoint discrepancies. A dissolve over a big movement produces double edges.
- Export 144 transparent 456 × 870 idle frames at 24 fps. Pack consecutive pairs vertically with four pixels of padding per side. Save at WebP quality 80 and alpha quality 90. The runtime reads the paths, timing, bounds and contacts in `web/src/duelistMotion.json`. Commit source PNGs, MP4s and runtime WebPs via LFS.

### Matching-frame hero idles

Run `python3 Scripts/stage_starter_idles.py` to rebuild Vespera, Rook, Flora, Melanthe, Ysabel, Sevra, Ondine and both looks of Morrow from `RawAssets/animations/<hero>_idle.mp4` and the matching archived key PNG. Use the same key at both ends in **Omni 1.2 Flash** (earlier December takes used Veo 3.1 Lite). Check the actual first and last frames against the PNG before baking. Vespera keeps her arms folded, Rook squares her shoulders, Flora lifts the candles and Melanthe's hair fans out above her flowers.

Use `--hero ysabel --hero sevra --hero ondine` to rebuild only the three banner heroes. Ysabel lifts her bouquet, Sevra squares her shoulders over the planted blade and Ondine looks up beneath the scythe. Their centered key sizes are 614 × 774, 552 × 1136 and 614 × 826 respectively. Ysabel uses blue (`#1839fa`) to preserve the green dress. The other two use green (`#15df54`). The bake softens four pixels at the left edge where the outer leaves brush the frame and eases all three clips back to frame zero over the final five frames.

Morrow’s keys place the sprite 600 pixels wide on green. She watches screen right with her mouth closed, breathing steadily with a mid-clip blink and gentle breeze across a full 192-frame **Omni 1.2 Flash** loop ([Flow take](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/5853caed-4f93-4913-8cb7-9d3b1ce99cf9)). He turns his palm up and glances down at the blade. Ask for the free hand to stay below the belt: in his first take the sword vanished as he raised it.

Keep the whole 720 × 1280 plate for moving fabric and hair. The script derives scale and vertical offset from the centered key's footline, then bakes 192 frames at 24 fps into 96 paired WebPs per hero. Rook needs a higher green threshold to protect the teal cape. Each runtime frame is 540 × 960 with four pixels of padding per edge, because the hero whose turn it is stands about 870 real pixels tall on a Retina screen. Two strips cost 8.09 MiB per copy. Inspect light and dark backgrounds before accepting a new take.

### Close-ups for Heroes and Collections

One hero fills most of the screen there, about 1200 pixels tall on a Retina display, so the battle strips look soft and grainy. Run `python3 Scripts/stage_hero_closeups.py` after changing a hero's take. It needs ffmpeg and the battle bake's `<hero>Motion.json`, and writes `<hero>_closeup.mp4` and `web/src/closeupMotion.json`. [closeup.ts](../web/src/ui/closeup.ts) plays them and falls back to the strips.

- **One video per loop.** Drawings compressed separately, at any WebP or AVIF quality worth shipping, each carry different errors and shimmer at this size. A video carries still areas over from frame to frame. The premultiplied drawing sits above its mask because H.264 has no transparency.
- **Decode with smooth color.** OpenCV repeats the half-size color of the takes, which leaves a dotted green fringe along outlines. The scripts read every take through ffmpeg in [takes.py](../Scripts/takes.py), which also averages out the video grain where neighboring frames match.
- The bake strips the key color from outlines and bends the last 16 frames toward the first.

### Act boss idles

Run `python3 Scripts/stage_boss_idles.py` to rebuild the Last Champion, Hollow Witness and Weeping Seraph. Use the archived `champion`, `witness` and `seraph` PNGs as both endpoints in **Omni 1.2 Flash** (earlier December takes used Veo 3.1 Lite), with a fixed camera and green background. Center the Champion at 872 pixels wide on a 1280 × 720 landscape plate to fit the extended blade. The Witness and Seraph use 720 × 1280 portrait plates at widths of 640 and 594 pixels. The Champion nods as his cape stirs. Both hands keep the sword in a low guard above the ground. The Witness opens his raised hand as the scales sway. The Seraph flexes both pairs of wings. Keep these gestures independent of combat decisions.

Use frames 2–185 for the Champion and 1–184 for the Witness and Seraph, inclusive and zero-based. Play the 184 frames at 24 fps. Keep a fixed crop for each take. The first two match the still frame. The Seraph needs extra space on every side for the wing stroke, with centered bounds in original sprite coordinates. Reserve that space when switching between still and animation in Collections. The two-strip budgets are 6.78, 6.12 and 7.56 MiB respectively.

### Regular enemies and boss attendants

Run `python3 Scripts/stage_enemy_idles.py` to rebuild the 19 non-boss clips and `web/src/enemyMotion.json`, or add `--enemy hart` to rebuild one. Each `RawAssets/animations/enemy_<key>_idle.mp4` uses the matching `enemy_<key>_key.png` at both ends (default to **Omni 1.2 Flash** for new takes; earlier takes used Veo 3.1 Lite). Center the shipped sprite on a green (`#15df54`) 1280 × 720 or 720 × 1280 plate at the width in the script. Leave room around the whole gesture, especially the wingtips and antennae on both moths.

Breath, veils, threads and pale flames show the green plate through them. List such art in `MIST` so the script subtracts the plate with `lift()` from [takes.py](../Scripts/takes.py), which keeps mist pale and ink dark. It removes all green, so leave out art with green of its own. Compare each clip with its still.

The archived Witch and Adder keys include the original illustrated shadows. For these two takes the width in the script describes the cleaned figure. Rebuild the stills first. Apply the same masks to the video and recenter the crop on the cleaned figure. The Adder’s tail sweeps over the painted shadow, so isolate its moving outline by scale color along the underside of the coil. Check the entire sweep on a light background. For new takes use clean keys and remove the old plate adjustments.

The Fallen Seraph uses a 456 px wide key figure. Keep the split gold crest and blank visor fixed while the black feathers ripple. Check the entire wing sweep and reject any take that replaces the crest with a floating ring or invents a second halo.

The Ember Bearer bows and lifts the brazier above his head. Keep the entire flame inside the plate at the peak. Center his sprite at 474 pixels wide and extend the crop with green on both sides to preserve his original proportions and contact points.

The bake takes 184 frames at 24 fps from each eight-second source. It uses one fixed crop per take, with extra room distributed evenly around the still so the feet and shadows stay aligned. Keep the Aurochs’s green rune when removing spill. Check the return to the opening frame and toggle Still in Collections. Two decoded strips cost 1.05–2.89 MiB per actor. Matching flanks share the compressed strips and play independently, with the right flank starting 2.75 seconds into the loop.

## 4. Oriel's guard, Lunge and Riposte

In battle Oriel waits in a high guard: feet wide, hilt by her shoulder, point toward the enemy. `battleArt` in [heroScale.ts](../web/src/heroScale.ts) swaps in the guard still and its clips. Heroes, Summon and Collections keep the relaxed painting and idle. Every action starts and ends on the guard, so nothing jumps between poses. Give a hero a guard this way:

1. **Take the guard from her own art.** Pick a clean frame of an accepted attack take, key it and place it on two plates: 720 × 1280 for the idle (`duelist_guard_key.png`) and 1280 × 720 for the actions (`duelist_guard_actions.png`). Use one plate per aspect ratio. Flow crops a plate that does not match, and the take is lost.
2. **Animate each clip** with the same plate as start and end frame, **Omni 1.2 Flash** (default for new takes; earlier takes used Veo 3.1 Lite), 720p, eight seconds, one output. Check both thumbnails before submitting. Download 720p Original size. The upscaled download redraws lines that the bake shrinks again.
3. **Bake** with `python3 Scripts/stage_duelist_motion.py`. It writes the guard still, the strips and `web/src/duelistMotion.json`. Each clip runs in its own process.
4. **Measure the still's boots** for its entry in `grounding.ts`.

| Take | Archived as |
| --- | --- |
| [Guard idle](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/8d8636e9-c02f-4f8b-9267-4ae9a03ba6a1) | `duelist_guard_idle.mp4` |
| [Lunge](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/62cb642f-87b6-4b0c-8ad6-43e9c012858a) | `duelist_guard_lunge.mp4` |
| [Riposte](https://flow.google.com/project/d18b5593-d822-4efb-a1b0-0e38d4b8d6c1/edit/078f665b-4e68-4e76-9ce5-f6542969c8d9) | `duelist_guard_riposte.mp4` |

All three prompts ask for the exact drawing, face, ink lines, flat colors and proportions, a locked camera and an even green background with no floor, shadow or effects. The motion briefs were:

- **Idle:** "Two slow breathing cycles: her body sinks slightly into her bent knees as she breathes out and rises slightly as she breathes in. One quick blink mid-clip. Loose strands of hair and the long coat tails stir in a light breeze. Both hands stay closed on the hilt. The sword is rigid and motionless in her grip." Asking for the sword point to circle or the hands to re-grip made her drop the guard.
- **Lunge:** "She waits in this exact high guard, both feet planted. She coils back a little, then drives one fast, long rapier lunge to screen right: front foot steps forward, right arm fully extended, blade straight and level. She holds the extension for a moment, then recovers smoothly into exactly the same high guard, feet returning to their original places. One strike only."
- **Riposte:** "Starting in this high guard, she quickly sweeps the rapier down and across in front of her body and settles into a low, crouched parry: both hands at the hilt at chest height, blade raised diagonally toward the upper right. She holds that parry completely still for four seconds, then smoothly raises the sword back into exactly the original high guard."

The cuts are specific to these takes. Review them drawing by drawing on a dark and a light background:

- **Guard** plays all 192 frames at 24 fps and eases into frame zero over the last five.
- **Lunge** plays 68 drawings at 60 fps with impact on drawing 34. Skip the frames where the blade leaves the plate, turns into a white streak or vanishes from her hand. Sparks that touch neither her nor the blade are removed.
- **Riposte** plays 48 drawings at 60 fps, then holds the last until the stance ends. A counter opens Lunge at `counterFrom`, on the drawn-back blade. The strips it needs stay decoded while she holds the parry. An unspent parry returns to the guard through its own drawings in reverse. The engine owns the reaction and its timing even when static art is in use.
- During Lunge she draws in front of her row, so the blade never seems to enter a companion's back.
- Clip bounds are in the coordinates of the trimmed guard still, which keeps the scale of the relaxed one. Lift during steps is authored by hand, since screen height alone cannot distinguish perspective from a raised limb.

The source videos run at 24 fps. The actions play faster using the original drawings, and slower devices can skip frames. Lock the foreground for the clip duration plus 80 ms of recovery. Check actual presentation intervals during a cold first attack and a later counter.

### Nine short basic attacks

Rook throws a cross, Vespera claws and pulls back, Flora strikes with an open palm, Ysabel flicks her wrist, Melanthe points with flowers trailing, Sevra drives the pommel forward, Ondine cuts down with both hands and Morrow swings the mended sword across. Use one readable gesture per take. Watch the hands and weapon through the whole arc. Reject changes of grip, prop or silhouette that break the action.

The matching start and end plates are `RawAssets/animations/<hero>_basic_key.png`. Center the standing cutout at x=510 with the sole line at y=652 on a 1280 × 720 plate. Use green (#15df54) or blue (#1839fa) for Ysabel’s green dress. The first value of each entry in `CUTS` is the placed height. The matching eight-second Veo 3.1 Lite originals are `<hero>_basic.mp4`.

Run `python3 Scripts/stage_basic_attacks.py` from the repository root to rebuild the WebP strips and `web/src/basicMotion.json`. Select individual source drawings for anticipation, a rapid extension, a brief hold at contact and a controlled recovery. Keep the crop fixed. Check both boot contacts and any trailing cloth. Set `RELEASE` on the contact drawing at the attacking hand or weapon in source pixels. The stage connects that point to the target with a short streak in the ability color.

These one-shot clips play at 32 fps for 20 frames (625 ms) or 22 for Ondine (688 ms), then resume idle. Frame 8 or 9 drives sound, hit effects and shake. Keep the ordinary 740 ms action window even when a basic shares Oriel’s effect. Check that the two decoded strips together stay under 11 MiB per attacker.

## 5. Ground contacts and lighting

[Grounding](../web/src/grounding.ts) supports any number of named contacts, including paws and cloth. For example, `{"contacts":{"leftBoot":{"x":160,"rise":46,"lift":18}}}` places a sole 46 pixels above the bottom, 18 above its floor point. The floor stays at 28. Lift spreads and fades the local shadow. Use an empty contacts list and a positive `hoverHeight` for a floating enemy. Use per-frame `elevation` for a jump relative to the anchored root, avoiding double motion if the height is already baked into the frame. Greater elevation shifts the projected silhouette along the landscape light direction and makes it softer and fainter.

[CombatantActor](../web/src/CombatantActor.ts) uses the same frame for the body, silhouette and hit mask. Lighting grades the body without tracing the alpha edge. Check the pale salt flat and dark orchard, especially the feet, coat, face and blade during steps, transitions and the enemy counter sequence.

## 6. Six simultaneous animations

[Playback](../web/src/motion.ts) fetches compressed strips when an animated combatant first enters battle and decodes a moving window per actor: two strips while idle, and up to four ahead during an attack. The acting hero's attack opens already decoded, so it starts on the press. Each strip reaches the GPU as soon as it decodes. An actor runs at most three decodes at once. Eviction destroys Pixi textures and their source, then closes the bitmap. A late frame holds the previous drawing. Keep the requested frame until it decodes, then catch up to the playback clock. Starting another motion cancels the wait so an old frame cannot replace a new pose. A failed load or decode falls back to the static sprite.

| Scenario | Decoded RGBA per copy of the texture data |
| --- | ---: |
| Original 72-frame idle atlas, one actor | 55.7 MiB |
| New idle, one actor | 6.22 MiB |
| Oriel's guard, one actor | 7.54 MiB |
| Lunge, one actor | 9.91 MiB |
| Riposte entrance, one actor | 7.34 MiB |
| Six relaxed Oriel idles | 37.32 MiB |

Count strip width × height × 4 bytes. A desktop Chrome stress run at 844 × 390 used six independently timed instances of the same Oriel clips and reached 25,969,120 bytes across live strips. These counts exclude compressed storage, decoder scratch space, masks, renderer buffers, device pixel ratio, and any additional GPU copies. Larger monsters need their own budgets. Repeated decoding trades memory for processor time.

For a full roster, preload only participants, prioritize the next action and stagger background idle decoding. Profile frame drops, warm-device performance, GPU allocation and sustained memory on physical phones and tablets. If needed, export smaller rear-row strips and reduce rear-row frame rate first. For full-screen Ultimates, use one reusable opaque video overlay, pause the covered battlefield, then release the video and resume on completion, skip or error. Keep the existing static cut-in as fallback. This overlay is planned work.

Run targeted local checks (`npm run lint`, type checks and relevant unit tests) and follow the [browser checks](Development.md#browser-checks); CI runs the full suite. Verify a loop, target changes, a stance held through another hero's turn, automatic response, return to control and restart.

## Smooth motion

- **Between drawings.** Basic attacks are drawn at 32 fps. The stage fades each drawing into the next inside the character filter, so faster displays show in-between frames. Clips drawn at 60 fps and idles play as drawn.
- **Combatants without an attack clip** draw back, strike, hold and return along one eased curve in `strikeReach`. Lean and a slight push toward the target carry the blow when the centre gap leaves no room to slide.
- **Never stall the stage outside hit-stop.** Brief impact hit-stop (`hitStop.ts`, 55–100 ms) holds figures and effects on contact and repays the time smoothly so the engine never waits; outside that beat, never pause idles or freeze the stage, which reads as dropped frames.
- **Refresh rate.** Nothing caps the frame rate. Drive movement by elapsed time with `approach`, never by a fixed share per frame, and never pick random offsets each frame.
- **Fixed HUD.** Health bars, status icons and tap areas follow the still artwork in its resting slot. They never follow a drawing, a strike or the camera.
- **Check it** with `npm run perf -- --only battle-1`, which names every late frame. See [Performance](Development.md#performance).
