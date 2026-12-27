# Working on Opalescent

Opalescent is a turn-based dark-fantasy game. The playable project lives in `web/`. Use Node 24 and Git LFS. Run npm commands from `web/`.

## Non-negotiable rules

- **Never reveal enemy intent.** Do not show or hint at a chosen move, target or incoming damage before the enemy acts, including through curios, abilities, statuses, tooltips, QA tools or Profile. Keep enemy decisions private to the engine. See [combat design](Docs/CombatDesignPrinciples.md#1-never-reveal-enemy-intent).
- **Interface design.** Before changing or reviewing anything visible, use the `design-judgment` skill. This project's guides win where they differ. Show what matters for the current decision. Prefer cues in the world, reveal precise details on demand and make consequences clear before commitment. Before adding a label, meter or panel, check whether an existing cue can answer the question better.
- **No em-dashes or middle dots.** Never use em-dashes (`U+2014`) or middle dots (`U+00B7`) anywhere in code, comments, UI copy or docs (`npm run lint` checks both repo-wide).
- **Determinism and tokens.** Use injected `rng` streams instead of `Math.random()` in gameplay code. Read reduced motion through `reducedMotion()` in `settings.ts`, never `matchMedia`. Use palette tokens from `palette.ts` and `styles.css`, never raw CSS colors (`content.test.ts` checks all three).

## Before editing

Check `git status` and the latest completed [CI](Docs/Development.md#continuous-integration) run on `main` (`gh run list --workflow ci.yml --branch main --limit 10 --json status,conclusion,displayTitle`). Ignore runs still in progress or cancelled by a newer push. If the latest finished run failed for a real reason, fix that first. If a test failed for no reason in the code, treat the flaky test as the bug.

Read the guides for the work you touch, then inspect the surrounding code, callers and tests before editing. Preserve existing design decisions unless the task changes them, and update the owning guide when a decision changes. If a doc disagrees with the code, verify which is intentional before acting.

| Task | Read first |
| --- | --- |
| Code, tests or local setup | [Development](Docs/Development.md), including [balance checks](Docs/Development.md#balance-changes) before adjusting gameplay balance |
| Any screen, interaction or UI copy | [Interface design](Docs/InterfaceDesign.md), plus [palette](Docs/Palette.md) and [keywords](Docs/Keywords.md) for colors or keyword text |
| Run structure, progression, roster or gacha | [Core loop](Docs/CoreLoop.md) |
| Gameplay, staging or HUD | [Combat design](Docs/CombatDesignPrinciples.md), [keywords](Docs/Keywords.md) and [palette](Docs/Palette.md) as applicable |
| Any asset generation | [Art direction and model limits](Docs/ArtStylePromptGuide.md#generation-model-and-limits), then the relevant template |
| Enemy roster, packs, landscapes or battle idles | [Enemy roster](Docs/EnemyRoster.md), [enemy design](Docs/EnemyDesign.md), [backgrounds](Docs/BattleBackgrounds.md) or [animation](Docs/BattleIdleAnimation.md) |
| Importing or rebuilding artwork | [Asset pipeline](Docs/AssetPipeline.md) |

## Working style and communication

- **Investigate before guessing.** Reproduce bugs or inspect the exact code, logs, DOM or rendered frames before making edits. Separate what you verified from what you inferred.
- **Fix root causes, keep scope tight.** Match nearby code and style. Do not refactor, reformat or clean up unrelated files. Do not paper over lint, type or test failures by weakening checks or adding unsafe casts. When changing rules or run state, wire all downstream surfaces and update tests in the same commit: `runSave.ts` checkpoints (raising `RUN_VERSION` if incompatible), `autoplay.ts` and `sim.ts` for combat or balance changes, `ui/guide.ts` (`GLOSSARY`) for newly live keywords, and `content.test.ts` for copy, palette or asset changes.
- **Keep one owner per rule in docs.** Link to the owning guide rather than repeating UI locations, lists or balance numbers in multiple docs; when a design decision changes, update its owning guide and fix any stale references.
- **Batch work and clean up.** Batch independent reads, searches, edits and shell checks. When a check fails, fix all reported errors before re-running. Do not leave stray untracked files, temp screenshots or background dev servers behind, and never kill a server the user already had running.
- **Act when clear; ask when blocked or conflicted.** If requirements are clear, make sensible decisions and finish every part of the request rather than silently dropping items. If a request conflicts with a project rule (such as enemy intent secrecy or small-number balance), involves an open design trade-off or risks destructive changes, surface it concisely with a recommendation before proceeding.
- **Be concise, grounded and accurate.** Lead with the outcome, then summarize what changed, the exact checks and browser states verified (never say "all tests pass" after running a subset) and any gaps or follow-ups. Skip play-by-play narration and filler. Never claim a check, build or browser pass succeeded unless you ran it after your final edit.

## Verify and deliver

- **Work directly on `main`** and check `git status` and `git diff --cached` before committing so only your task’s files are staged, leaving unrelated work untouched.
- **If another agent is using the checkout** (dirty unrelated files or active work), use a worktree with a short-lived local branch instead. When done, rebase onto `main`, rerun local checks, confirm the main checkout is clean, run `git merge --ff-only <branch>` there, push, then remove the worktree and branch.
- **Keep local checks light.** Before pushing, run `npm run lint`, `npx tsc --noEmit`, `npx tsc -p tsconfig.node.json --noEmit` and only the relevant unit test files (such as `npx vitest run src/goals.test.ts`, or `src/content.test.ts` after copy, palette or asset changes). For docs-only changes, `npm run lint` is enough. Chain independent checks in one shell call. GitHub CI runs the full suite; do not run all unit or browser tests locally unless CI is unavailable or the user asks.
- **Play visible changes in a browser.** [QA mode](Docs/Development.md#qa-mode) (`npm run qa`, or `npx vite --port 5174 --bypass-lock --host 127.0.0.1` to avoid opening a desktop tab) opens any screen, battle or summon directly. Follow the [browser checks](Docs/Development.md#browser-checks), stop any temporary server you started and report which checks ran and any gaps.
- **For visual follow-ups,** compare the same game state and viewport with the supplied reference. Preserve unmarked details unless the request changes them. Watch changed motion at play speed through the next input and check that no intermediate frame gives away enemy intent.
- **Commit and push to `main` without asking** when delivering changes. If the push is rejected, run `git pull --rebase` (re-running local checks if incoming commits touched the same area) and push again. Never force-push `main`. Do not wait for CI after pushing.
- **Open a pull request** only when the user asks for one or wants to review a large or risky change before it lands.
- **Release only when the user asks.** Follow the [release steps](Docs/Development.md#releases), where every check must pass.
