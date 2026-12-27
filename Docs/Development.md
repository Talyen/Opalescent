# Developing Opalescent

The game in `web/` uses strict TypeScript, PixiJS 8, DOM/CSS and Vite. Its npm package is `opalescent`. See [project instructions](../AGENTS.md) for verification and delivery rules.

## Local setup

Install Git LFS before cloning so artwork arrives as images. If a checkout contains LFS pointers, run `git lfs install` and `git lfs pull`. Use Node 24 from [the version file](../.nvmrc). Run npm commands from `web/`.

| Command | When to use it |
| --- | --- |
| `npm ci` | Fresh checkout or lockfile change |
| `npm run dev` | Local play at `127.0.0.1:5173` on a strict port |
| `npm run qa` | Opens [QA mode](#qa-mode) at `127.0.0.1:5174/?qa` with its own save |
| `npm run dev:lan` | Phone testing on the local network |
| `npm run dev:desktop` | Opens [QA mode](#qa-mode) in its own macOS or Windows window, with live reload |
| `npm run desktop` | Builds the game and plays that build in its own window |
| `npm run perf` | Measures frame rate and late frames in the desktop window, out of sight. See [Performance](#performance) |
| `npm run sim` | Runs the headless balance simulator (`scripts/balance-sim.ts`). See [Balance changes](#balance-changes) |
| `npm run lint` | Biome lint (warnings fail), the repo-wide banned-punctuation check (`scripts/check-no-emdash.mjs`), and relative doc-link validation (`scripts/check-doc-links.mjs`) |
| `npm run lint:fix` | Apply safe Biome fixes. Formatting is off, so match nearby code. |
| `npm run check` | Biome lint, Vitest, TypeScript checks for app, scripts and e2e, then the production bundle |
| `npm run e2e` | Builds the app, then runs Playwright tests in installed Google Chrome against that build on port 4317. Runs alongside `npm run dev`. |

[The desktop window](../web/desktop/main.mjs) is Electron, which downloads itself on first use. The browser and each desktop command keep separate progress.

Keep `web/node_modules/` and `web/dist/` out of Git.

## Continuous integration

The full suite runs on GitHub so it does not tie up a laptop. Locally, run lint, the type check and the tests you touched. `npm run check` and `npm run e2e` still work for reproducing a failure: add a file name or `--grep` to keep them short.

- [CI](../.github/workflows/ci.yml) runs on every push to `main` and on any pull request. Nobody waits for it: the next task starts by checking the result. A newer push cancels an unfinished run (`gh run list` shows `X` for both failed and cancelled runs, so check `--json status,conclusion,displayTitle` before treating one as a failure). One job runs lint (plus unit tests and the build when `web/` or `.github/` changed), skipping LFS assets. A second job runs the browser suite when `web/` or `.github/` changed, reusing preinstalled Google Chrome and uploading Playwright traces for failed attempts. A browser test that fails once and then passes is reported as flaky without failing the run. Fix flaky tests before a release, which allows no retries.
- [Balance](../.github/workflows/balance.yml) runs the simulator for every leader with both policies and puts the tables on the run’s summary page. Start it with `gh workflow run balance.yml --ref <branch> -f runs=500`.
- Git LFS downloads are metered even though runners are free. The [setup step](../.github/actions/setup/action.yml) fetches only `web/public/`, never `RawAssets/`, and caches it. Tests must not read `RawAssets/`.

## Releases

`main` may break briefly between releases. A release may not.

1. Set the new `version` with `npm version <x.y.z> --no-git-tag-version`, then commit and push it.
2. Run `gh workflow run release.yml --ref main`. [Release](../.github/workflows/release.yml) runs the full CI suite without retries and the balance simulation, then uploads the production build as `opalescent-<commit>`. If anything fails, fix it on `main` and start again. Compare the balance tables with the [working targets](#balance-changes), since the workflow does not judge them.
3. Download that build with `gh run download <run id>` and play it through, on every platform being shipped. Serve it from `web/` with `npx vite preview --outDir <folder>`.
4. Tag the commit in the build’s name with `git tag -a v<x.y.z> <commit> -m "v<x.y.z>"` and push the tag. Ship that build, not a new one.

To fix a shipped version while `main` holds unfinished work, branch from its tag, commit the fix there and run the workflow with `--ref <branch>`. Bring the fix back to `main` afterwards.

### Playtests

[Playtest](../.github/workflows/playtest.yml) puts the build from a finished Release run on GitHub Pages, at <https://talyen.github.io/Opalescent/>. Start it with `gh workflow run playtest.yml --ref main -f release=<run id>`. Each one replaces the last. Progress stays in the tester's browser and carries over to the next build. Testers send back the text from Copy Report, which names the build they played.

## Combat code

Paths below are relative to [web/src](../web/src/). Follow the [combat design principles](CombatDesignPrinciples.md).

- `types.ts` defines shared contracts. `content.ts` creates combatants and encounters and builds enemy effects and descriptions from the kits in `enemies.ts`. That file also defines the pack pools. `rewards.ts` and `afflictions.ts` hold the spoils and Afflictions. Trace changed ability IDs through `engine.ts` and match descriptions to targeting, costs, cooldowns and resolved effects.
- `engine.ts` owns rules, turns and run state. Keep it independent of Pixi and the DOM. Publish changes through subscriptions. For delayed actions, follow the generation-checked `wait` pattern and return on cancellation so an old turn cannot mutate a restarted run.
- `new CombatEngine({ rng, delay })` injects randomness and pacing. Use `this.rng()` for combat rolls, never `Math.random()`. The seeded generator lives in `rng.ts`. `runRng(seed)` gives the game and simulator independent combat, pack and dialogue streams. Keep all hero lines in `voices.ts`. Use `planStory` in `stories.ts` for personal event eligibility, preview and commitment. Scenery uses a separate stream in `main.ts`.
- `runSave.ts` defines the saved run. The engine publishes a `checkpoint` at each stop, after each choice and at the start of each hero’s turn in battle, and `resumeRun` restores it with its random streams at the same position. A battle resumes at the turn it was left with its dice in place, so leaving never shows what an enemy will do or buys another roll. New run or battle state must join the snapshot or a resumed run will differ, and nothing in it may name a move not yet made. Raise `RUN_VERSION` when an old snapshot can no longer be read. `runReport.ts` writes the text behind Copy Report from notes the engine keeps on each stop. `goals.ts` owns daily and weekly Opals. Pass `now` in tests instead of reading the clock.
- `autoplay.ts` chooses an ability and target from visible previews. [Auto Battle](CombatDesignPrinciples.md#auto-battle) and the simulator's `tactical` policy share it, so a change to it needs a [balance check](#balance-changes).
- [First-run cues](CombatDesignPrinciples.md#first-run-lessons) live in `ui/opening.ts` and `ui/battleHud.ts`. Test a fresh browser profile at `/` to see the whole sequence.
- Add rule regressions in `engine.test.ts` with fake timers and controlled randomness. Start an async cast, advance timers, then await completion. Assert intermediate states when timing matters. `content.test.ts` covers roster and enemy Sanity-drain rules, ability/curio/deep/burden/trial copy, `GLOSSARY` coverage (including omitting unshipped stubs), referenced art, card thumbnails, idle strips, music and sound paths, stylesheet and UI TypeScript palette tokens, and architecture invariants (headless engine, deterministic gameplay, enemy intent privacy, `reducedMotion()` usage and no `RawAssets` reads).

### Progression, modes and meta

| Area | Files in `web/src/` |
| --- | --- |
| Permanent save, hero levels, weapons, charms and summons | `progression.ts`, `techniques.ts`, `look.ts` |
| Keywords and pure mechanical rule functions | `keywords.ts`, `keywordRules.ts` |
| Deeper roads, burdens and gate weights | `deeps.ts` |
| Daily Challenge, Weekly Trials, Embers, Resource Stages and saved teams | `daily.ts`, `sanctum.ts`, `embers.ts`, `emberRoads.ts`, `teams.ts` |
| Missions, claims, achievements, discoveries and attention dots | `goals.ts`, `claims.ts`, `achievements.ts`, `discoveries.ts`, `attention.ts` |
| Hero bonds, chronicles and recruit synergy lines | `bonds.ts`, `chronicles.ts`, `synergies.ts` |

### Balance changes

Compare 500 runs per leader **before and after** changing balance, with the [Balance workflow](#continuous-integration) on `main` and on a temporary pushed branch that holds the change. Keep the seed, policy, leader and Camp choices identical. The simulator is headless and runs in one process at low priority. Run one at a time: starting a copy per leader saturates a laptop. Try ideas locally with `npm run sim -- --runs 100` and leave the final comparison to the workflow. Report the share of runs that clear each act, win rates, round counts for the skirmish and final boss, and the minutes a winning run takes. Resolve, Afflicted and Virtue percentages count runs with at least one such result. A run can include both outcomes. Checks per run includes repeats and runs with zero checks. The [CLI](../web/scripts/balance-sim.ts) runs whole games through `sim.ts`. It accepts `--seed <n>`, `--policy greedy|basic|hasty|tactical`, `--leader <hero_id>`, `--all`, `--upgrades none|full|forms`, `--deep all|drowned_kings|hollow_choir` for the deeper roads, `--roads` for the three [Resource Stages](CoreLoop.md#resource-stages) at every tier, `--burden` to carry what an act boss leaves, `--weights sword|lantern|both` with `--deep all` for burdens taken at the gate `--lean elite|event|battle` to favor one kind of road at every fork and `--choice brazier|rations` for Camps. `full` gives every hero every level, a finished weapon and the five charms, and `forms` also puts every Basic and Skill in its second form. The workflow runs `none` and `full`. Omit the choice to compare both. `greedy` uses the strongest ready ability and `tactical` weighs every ready ability and target by its preview, as a careful player would. Check both: a kit that only `greedy` plays badly is hard to use, not weak. `hasty` aims as well as `tactical` but uses whatever is ready, so the distance between those two is what timing is worth. `tactical` and `hasty` vary their recruits by seed. The others take the first offered. None of them retreats. It takes Elite roads only with a full party above 85% Health and looks for Camps, then events, below that. It drinks from the Still Font at 65% party Health or more and takes the Iron Cairn’s vow when offered. It takes personal encounters and party crises when no Health payment leaves its payer below 4 Health. It takes the spoil the party needs most and the first curio in `REWARD_PRIORITY`. Minutes add the animation the engine waits for to 8 seconds for each hero action and 15 for each screen between battles.

**Working targets for the scripted player:** about 97% clear Act I, 68% Act II and 46% win, with winning runs taking 30 to 40 minutes. Acts II and III should lose a similar share of the runs that reach them, about 30%. Act I stays gentle, since a new player meets it first. `greedy` wins about 37% to `tactical`’s 46%. **Timing should be worth at least 15 points, and is now worth about 15:** `hasty` wins about 30%. It was worth nothing to Melanthe and Sevra until their Ultimates did 1 damage alone and 4 against Delayed. Ysabel is the hardest to use, at about 27% `greedy` and 30% `tactical`. Oriel leads `tactical` at about 73%. **No road should answer every fork.** Compare `--lean elite`, `--lean event` and `--lean battle`: they win about 45%, 51% and 27%, against 49% for the default player over the same runs, and none should clearly beat the default player, who picks by the party’s Health. Before Events were capped and Battles eased, seeking Elites and Events won 85% where Battles won 44%, and nothing here showed it because the scripted player never tried. Aim for one or two Resolve checks in an average run, as [combat design](CombatDesignPrinciples.md#how-often-resolve-is-tested) asks. The scripted player meets about one in every two runs. With `--upgrades full`, which counts every level and weapon tier, `tactical` wins about 77%. Do not raise it above 80%. The win rates come from 200 runs per leader and the road comparison from 60 to 90, so expect a few points either way there. The final fight must stay the largest, which caps the Health of Act III’s Elites. A winning run takes about 35 minutes and holds about 5 curios and 3 joins. These are calibration points until people play the run, not balance goals.

## Screens and presentation

`main.ts` builds the layers and routes screens. Keep pointer, keyboard and controller actions consistent. Read reduced motion through `reducedMotion()` in `settings.ts`, never `matchMedia`, and scale cinematic CSS durations with `--pace`.

| Area | Files in `web/src/` |
| --- | --- |
| Ribbon, Auto Battle, the pause button and stage taps or holds | `ui/battleHud.ts` |
| Medallions and tooltip, ability artwork, health bars and statuses | `ui/actionBar.ts`, `ui/worldBars.ts` |
| Profile, pause menu and combatant details | `ui/modals.ts`, `ui/combatantInfo.ts` |
| Ultimate cut-in, the Resolve verdict and the phase banner | `ui/overlays.ts`, `ui/resolveReveal.ts` |
| Settings, their storage and what they change on the page | `settings.ts`, `ui/settingsSheet.ts`, `ui/display.ts` |
| Stacked dialogs, the pause clock and Keywords | `ui/dialogs.ts`, `ui/pause.ts`, `ui/guide.ts` |
| Summon details, history, the reveal and ten results | `ui/summonSheets.ts` |
| The rift a summon is cut out of | `ui/summonRift.ts` |
| Appearance and the first companion | `ui/opening.ts` |
| Who is featured this week, and their trial | `banners.ts`, `trial.ts` |
| Controller input and arrow-key focus | `ui/gamepad.ts`, `ui/focusNav.ts` |
| Keyboard shortcuts, `holdable` and the input gate that prevents casts on release | `ui/keyboard.ts`, `ui/dom.ts` |
| Landscape-only touch play: the rotate prompt, fullscreen and the pause while portrait | `ui/orientation.ts` |
| Shared UI context built once in `main.ts` | `ui/context.ts` |
| Title, modes, Resource Stages, Weekly Trials, between-battle offers and results | `ui/screens/title.ts`, `ui/modes.ts`, `ui/screens/roads.ts`, `ui/screens/sanctum.ts`, `ui/screens/event.ts`, `ui/screens/result.ts`. The leader, recruit, fork, spoils, curio, event and Camp screens (`leader`, `recruit`, `route`, `reward`, `curio`, `event` and `camp`) share the [Pick 3](CombatDesignPrinciples.md#pick-3) card row and outcome screen. `pathMarks` draws the act's path. Every `EventOffer` needs `art`. |
| Heroes, Summon, Missions and Collections screens | `ui/screens/hub.ts`, `ui/screens/goals.ts`, `ui/screens/collections.ts`, `ui/heroPicker.ts`, `ui/resources.ts`, `ui/closeup.ts`, `ui/painting.ts` |
| Loading screen, drawn by `index.html` before any stylesheet or script and lifted by `ui/curtain.ts`. The build moves the stylesheet below it (`vite.config.ts`) | `ui/curtain.ts` |
| Screen transitions, and changes within a page | `ui/transitions.ts`, `ui/choreography.ts` |
| Interface styling and icons | `styles.css`, `scenes.css` for places, `choices.css` for the layout of a run's choices, `collections.css` for Collections, `icons.ts`, [palette](Palette.md) and [keyword colors](Keywords.md) |
| Scene, actors, fixed formation, footing, idles and hit testing | `BattleStage.ts`, `CombatantActor.ts`, `staging.ts`, `grounding.ts`, `motion.ts`, `alphaMask.ts` |
| Rendering effects, impact timing and sound | `shaders.ts`, `vfxTextures.ts`, `hitStop.ts`, `audio.ts`, `ui/rumble.ts` |
| Install manifest and app icons, PNG because iOS needs it | `../public/manifest.webmanifest`, `../public/icons/` |

## QA mode

Run `npm run qa`. It opens `127.0.0.1:5174/?qa` with the QA menu. In `npm run dev`, press <kbd>`</kbd> to enter QA mode. There the same key, or the QA button at the bottom left, opens and closes the menu. For automated or headless browser checks without opening a desktop tab, run `npx vite --port 5174 --bypass-lock --host 127.0.0.1`, open `http://127.0.0.1:5174/?qa` directly, and stop the server when done.

QA mode has its own progress and settings, so nothing done there changes the real ones. Production builds leave it out.

For the [polish study](Studies/OpalescentPolishReview.md#delivery-plan), use a fresh browser context per variant. The clean flag resets QA progress. Remove it and the screen shortcut before testing a resume.

| Start at | Compare with the same URL without the last parameter |
| --- | --- |
| `/?qa&clean&seed=42&screen=opening&gift=paired` | The first curio follows the first paired battle and its ordinary loot. The pending gift travels with the saved run. |
| `/?qa&clean&seed=42&screen=summon&recruit=standard` | Start on Standard. Either tab remains available. |
| `/?qa&clean&seed=42&screen=trial&recruit=trial` | Win with an unowned featured hero to offer one optional free recruitment per QA save. Check the roster and both counters after reload. The normal weekly prize remains separate. |

- **Screens** opens any menu.
- **Run** starts at any stop in any act with a chosen party, enemies, place, event, curios, roads, Health and Sanity. **Drawn** keeps the game's own draw.
- **Party and Enemies** changes Health, Sanity, statuses and cooldowns, or tests a hero's Resolve for their Virtue or their Affliction. In battle it waits for a hero's turn. Win Battle and Lose Battle work at any time.
- **Summon Results** shows a new hero, a repeated hero or ten summons with none, one, three or all.
- **Progress** loads a New Player, Midway or Everything save, adds Opals, Tomes and Ingots, fills or empties the Embers, or finishes the goals.
- **Speed** runs battles from a quarter to four times the usual pace. The top line shows the frame rate and the longest gap in the last second.

**Copy Link** gives the address of the state set up under Run. Anyone running the game can open it:

| Address | Opens |
| --- | --- |
| `/?qa&stop=battle&act=3&party=ondine,rook&foes=boar,witch&sanity=4&seed=42` | A chosen battle |
| `/?qa&stop=event&event=ferryman&party=ondine,rook&health=20` | An event with an injured party |
| `/?qa&stop=curio&offers=veil,hook,medal` | Three chosen curios |
| `/?qa&stop=burden&act=1` | The burden an act boss leaves. Act 2 lays it down |
| `/?qa&stop=burden&act=2&deep=drowned_kings` | The burden left at the end of the Drowned Kings |
| `/?qa&stop=descent&act=3` | The choice of a deeper road, in Act 2 or 3 |
| `/?qa&stop=elite&act=2&deep=drowned_kings` | A fight on a deeper road |
| `/?qa&stop=gate&party=ondine` | The burdens offered before a run |
| `/?qa&reveal=ysabel` or `/?qa&reveal=ondine,x,oriel` | Summons, with `x` for a weapon. |
| `/?qa&screen=goals` or `roads` | A menu, including Resource Stages |
| `/?qa&screen=opening` or `partner` | Appearance choice or first companion reveal |
| `/?qa&look=man&screen=heroes` | Any of these with Morrow’s other look, `woman` or `man` |
| `/?qa&screen=trial` | This week's trial |
| `/?qa&screen=leader&heroes=50` | A menu as it stands with fifty heroes, repeating the roster. Also for `screen=heroes` |

Add `&clean` to hide the QA button for pictures. The first name in `party` leads. The chosen place is not part of the link. [setup.ts](../web/src/qa/setup.ts) reads the addresses. Add a stop to `TEST_STOPS` in the engine and the menu, links and tests pick it up. The menu must never show an enemy's chosen move or target.

## Collections QA

In `npm run dev`, open **Collections → QA**. Unlock All and Lock All override visibility until Use Actual Progress or leaving Collections. They never grant items or rewrite discoveries. Toggle animations, inspect asset IDs, paths and decoded dimensions, filter for missing illustrations, or replay unlocks. Production builds omit the QA menu.

The [catalog](../web/src/ui/catalog.ts) reads game definitions. Add illustrations there for new asset types. [Discovery tracking](../web/src/discoveries.ts) updates the journal in the existing save. Keep QA overrides out of that path.

Select an illustration to enlarge it. Use arrows or swipe to browse, zoom with the controls, wheel or +/- keys, and drag to pan when zoomed. Click the image or press Space to hide controls. Esc goes back one level. Check the gallery at short landscape heights and check that opening locked art never starts an idle or replay.

## Performance

`npm run perf` builds the game and plays the common ways through it in the real desktop window. The window is fully transparent, takes no clicks and never comes forward, so the Mac stays free to use. It still draws at full size and waits for the display, so the numbers are a player's. Add `-- --only heroes,battle-1` for some paths, `--trace` to save Chromium's own trace of each, or `--no-build` to reuse the last build. [The paths](../web/desktop/perfPaths.mjs) cover the title, menus, summons, a new run, three parties in battle, a boss, the HUD, the road and the results.

**The target is 59 fps or better in the slowest 1% of frames, with no late frame, on every path.** A frame is late when it stays up for more than one refresh.

Other programs cause late frames too, so the report shows the processor and graphics time they used. A path with late frames is played again, up to three times. One clean play shows the game can do it. A late frame counts against the game when it comes back at the same moment in every play. Run on a quiet computer to settle the rest.

What has caused stutters here:

- **A big picture put straight on the page.** The whole page waits until it is decoded, about 60 ms for a full-screen painting. Use `painting` or `<full-painting>` from [painting.ts](../web/src/ui/painting.ts), which adds it once it is ready. When you know what comes next, as in a summon, call `preparePainting` a beat early.
- **A new WebGL context or shader on a click.** Make it behind the opening screen and keep it, as `prepareCloseups` and `prepareRift` do.
- **Asking the graphics chip a question.** `getParameter`, `getImageData` and reading a picture back all wait for it to catch up. Do it once, or in a worker.
- **Everything at once.** Spread uploads over frames and limit decodes under way.
- **A character the font lacks.** The system looks one up at the first use of each weight, which takes two frames. `main.ts` does this early for the arrow and star.

The game draws once for each refresh of the display, at 60, 120, 144 or 240 Hz alike. **View › Unlimited Frame Rate** in the desktop window draws as fast as the computer can instead, and `npm run perf -- --uncapped` measures that. It has no smoothness target.

## Browser checks

Play the affected interaction and check the console and asset requests. Open `127.0.0.1`, since `localhost` can reach another project's server on the same port. [QA mode](#qa-mode) reaches any state. Use `/` for the title and the choice of a leader. The older debug addresses below never overwrite a saved run. With the full party, use `/?battle=1` for a first-act battle, `/?spoils=1` for spoils, `/?route=1` for a fork, `/?event=1` for an event, `/?camp=1` for a Camp with an injured party (`/?shrine=1` still works) or `/?boss=1` for the final boss. In the console, `__OPALESCENT_ENGINE__.jumpTo(kind)` moves the current party to any stop, spoils, curio or fork. Append `&seed=42` to a battle URL to replay damage variance and targeting. Keep the page visible while checking: a hidden page pauses animation and throttles timers, which looks like a stalled load or frozen damage numbers.

**A black screenshot means the game has not started yet.** Startup waits for `image.decode()`, which a hidden page can leave unfinished because it draws no frames. The Browser pane is hidden whenever its session is not open in a window, and waiting a few seconds there does not help. Running a script in the page wakes it, so after every navigation run this before the first screenshot:

```js
while (!window.__OPALESCENT_STAGE__) await new Promise((done) => setTimeout(done, 50));
await Promise.all([...document.querySelectorAll('full-painting')].map((painting) => painting.shown));
document.getElementById('preparing')?.remove(); // The opening may still be playing over the page.
```

For input or staging changes, repeat at 1280×720 and a resized viewport.

1. Tap to select and confirm via the raised medallion or current target.
2. Tap a hero outside ally targeting. Hold or right-click an enemy. Check that each opens Profile and that releasing a hold never casts.
3. Try keys 1–3, left and right arrows, Enter, Esc, M and P for Profile. Compare with pointer actions. Check battle speed, Large text and Reduce Motion from Settings when a change touches timing or layout.
4. Follow an enemy turn through completion. Check that targets, visible art and hit areas stay aligned and foreground actors clear the action bar.

The [Playwright suite](../web/e2e/) checks console errors, page errors and missing same-origin assets. Tests drive `window.__OPALESCENT_ENGINE__` and locate combatants through `window.__OPALESCENT_STAGE__.unitAnchor`. CI runs the suite. Play the change by hand as well.

Run `CI=1 npm run e2e` to reproduce the hosted Playwright settings. Each CI job runs one Chrome worker at half pixel density to reduce software rendering load. The CSS viewports and pointer coordinates stay the same. Local runs use full density. Everyday CI retries a failed test once. Local runs and releases never retry.

Check that turn and target changes leave every slot in place. Observe brief UI changes inside the page during the action. A browser round trip can outlast a turn, and the animation can keep playing after the engine returns control.

## Battle preparation

Startup prepares sound, fonts, the selected backdrop, and only the active battle participants (or starter heroes on the title and Heroes) instead of preloading all 22 enemies upfront. Additional enemy and recruited-hero sprites, HUD art, and motion strips load on demand when those units enter battle. Release enemy decoders and compressed strips when their pack leaves. Keep the two-strip limit in [battle animation](BattleIdleAnimation.md).

[Sound](../web/src/audio.ts) prepares the recorded effects under `web/public/audio/` once and shares each decoded buffer across plays, falling back to synthesis if any file fails to decode. One press makes one sound, so a second interface cue within 45 ms is dropped. The first player gesture unlocks playback and starts the score.

[sound_library.py](../Scripts/sound_library.py) rebuilds every effect from the [original Sound takes](../RawAssets/sound/) and the synced Google Drive source library. Run `python3 Scripts/sound_library.py` at the root with NumPy and ffmpeg installed. The recipe for each sound sets the loudest A-weighted 50 ms, the tail limit and the pitch, delay and relative level of each layer. Encode to a seekable MP3 so browsers can skip encoder padding. When adding a cue, give it a fallback in [audio.ts](../web/src/audio.ts) and check [the interaction rules](InterfaceDesign.md). Listen through the next action at normal and double speed.

[Music](../web/src/music.ts) picks a track for each screen and crossfades between them. It loads a track when first needed and holds one decoded track at a time. [compose_music.py](../Scripts/compose_music.py) writes and renders all six loops with NumPy and ffmpeg. To replace one with a recording, keep the file name, repeat the first half second after the loop point and set its length in `TRACKS`.

For a cold-start check, open the battle directly and press Enter without touching another control. Compare the first hit with a later hit and check mute, restart and the title path. Test a replacement recording on each target browser before retiring its fallback.
