# Working on Opalescent

Opalescent is a turn-based dark-fantasy game. The playable project lives in `web/`. Use Node 24 and Git LFS. Run npm commands from `web/`.

## Non-negotiable rules

- **Never reveal enemy intent.** Do not show or hint at a chosen move, target or incoming damage before the enemy acts, including through curios, abilities, statuses, tooltips, QA tools or Profile. Keep enemy decisions private to the engine. See [combat design](Docs/CombatDesignPrinciples.md#1-never-reveal-enemy-intent).
- **Interface design.** Show what matters for the current decision. Prefer cues in the world, reveal precise details on demand and make consequences clear before commitment. Before adding a label, meter or panel, check whether an existing cue can answer the question better.
- **No em-dashes or middle dots.** Never use em-dashes (`U+2014`) anywhere in code, comments, UI copy or docs (`npm run lint` enforces this). Never use middle dots (`·`) in UI copy or docs.
- **Determinism and tokens.** Use injected `rng` streams instead of `Math.random()` in gameplay code. Read reduced motion through `reducedMotion()` in `settings.ts`, never `matchMedia`. Use palette tokens from `palette.ts` and `styles.css`, never raw CSS colors (`content.test.ts` checks this).

## Before editing

Check `git status` and the latest finished [CI](Docs/Development.md#continuous-integration) run on `main` (`gh run list --workflow ci.yml --branch main --limit 3`). If CI failed for a real reason, fix that first. If a test failed for no reason in the code, treat the flaky test as the bug.

Read the guides for the work you touch, and read the surrounding code and tests before changing them. Preserve existing design decisions unless the task changes them, and update the owning guide when a decision changes. If a doc disagrees with the code, check which is intentional before acting.

| Task | Read first |
| --- | --- |
| Code, tests or local setup | [Development](Docs/Development.md), including [balance checks](Docs/Development.md#balance-changes) before adjusting gameplay balance |
| Any screen, interaction or UI copy | [Interface design](Docs/InterfaceDesign.md), plus [palette](Docs/Palette.md) and [keywords](Docs/Keywords.md) for colors or keyword text |
| Run structure, progression, roster or gacha | [Core loop](Docs/CoreLoop.md) |
| Gameplay, staging or HUD | [Combat design](Docs/CombatDesignPrinciples.md), [keywords](Docs/Keywords.md) and [palette](Docs/Palette.md) as applicable |
| Any asset generation | [Art direction and model limits](Docs/ArtStylePromptGuide.md#generation-model-and-limits), then the relevant template |
| Enemy packs, landscapes or battle idles | [Enemy design](Docs/EnemyDesign.md), [backgrounds](Docs/BattleBackgrounds.md) or [animation](Docs/BattleIdleAnimation.md) |
| Importing or rebuilding artwork | [Asset pipeline](Docs/AssetPipeline.md) |

## Working style and communication

- **Fix root causes, keep scope tight.** Match nearby code and style. Do not refactor, reformat or clean up unrelated files. Do not paper over lint, type or test failures by weakening checks or adding unsafe casts.
- **Act when clear; ask when blocked or conflicted.** If requirements are clear, make sensible decisions and finish the work. If a request conflicts with a project rule (such as enemy intent secrecy or small-number balance), involves an open design trade-off or risks destructive changes, surface it concisely with a recommendation before proceeding.
- **Be concise and accurate.** Lead with the outcome, then summarize what changed, which checks ran and any verification gaps or follow-ups. Skip play-by-play narration. Never claim a check, build or browser pass succeeded unless you ran it after your final edit.

## Verify and deliver

- **Work directly on `main`** and stage only your task’s files, leaving unrelated work untouched.
- **If another agent is using the checkout** (dirty unrelated files or active work), use a worktree with a short-lived local branch instead. When done, rebase onto `main`, rerun local checks, run `git merge --ff-only <branch>` in the main checkout, push, then remove the worktree and branch.
- **Keep local checks light.** Before pushing, run `npm run lint`, `npx tsc --noEmit`, `npx tsc -p tsconfig.node.json --noEmit` and only the relevant unit test files (such as `npx vitest run src/goals.test.ts`, or `src/content.test.ts` after copy, palette or asset changes). Chain independent checks in one shell call, and fix all reported errors before re-running. GitHub CI runs the full suite; do not run all unit or browser tests locally unless CI is unavailable or the user asks.
- **Play visible changes in a browser.** [QA mode](Docs/Development.md#qa-mode) (`npm run qa`) opens any screen, battle or summon directly. Follow the [browser checks](Docs/Development.md#browser-checks) and report which checks ran and any gaps.
- **For visual follow-ups,** compare the same game state and viewport with the supplied reference. Preserve unmarked details unless the request changes them. Watch changed motion at play speed through the next input and check that no intermediate frame gives away enemy intent.
- **Commit and push to `main` without asking.** If the push is rejected, run `git pull --rebase` and push again. Never force-push `main`. Do not wait for CI after pushing.
- **Open a pull request** only when the user asks for one or wants to review a large or risky change before it lands.
- **Release only when the user asks.** Follow the [release steps](Docs/Development.md#releases), where every check must pass.
