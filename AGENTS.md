# Working on Opalescent

Opalescent is a turn-based dark-fantasy game. The playable project lives in `web/`. Use Node 24 and Git LFS. Run npm commands from `web/`.

## Interface design

Show what matters for the current decision. Prefer cues in the world, reveal precise details on demand and make consequences clear before commitment. Before adding a label, meter or panel, check whether the existing cue can answer the question better.

## Combat rule

Never reveal enemy intent. Do not show or hint at a chosen move, target or incoming damage before the enemy acts, including through curios, abilities, statuses, tooltips or Profile. Keep enemy decisions private to the engine. See [combat design](Docs/CombatDesignPrinciples.md#1-never-reveal-enemy-intent).

## Before editing

Read the guides for the work you touch. Preserve existing design decisions unless the task changes them. Update the owning guide when a decision changes.

| Task | Read first |
| --- | --- |
| Code, tests or local setup | [Development](Docs/Development.md), including [balance checks](Docs/Development.md#balance-changes) before adjusting gameplay balance |
| Any screen, interaction or UI copy | [Interface design](Docs/InterfaceDesign.md), plus [palette](Docs/Palette.md) and [keywords](Docs/Keywords.md) for colors or keyword text |
| Run structure, progression, roster or gacha | [Core loop](Docs/CoreLoop.md) |
| Gameplay, staging or HUD | [Combat design](Docs/CombatDesignPrinciples.md), [keywords](Docs/Keywords.md) and [palette](Docs/Palette.md) as applicable |
| Any asset generation | [Art direction and model limits](Docs/ArtStylePromptGuide.md#generation-model-and-limits), then the relevant template |
| Enemy packs, landscapes or battle idles | [Enemy design](Docs/EnemyDesign.md), [backgrounds](Docs/BattleBackgrounds.md) or [animation](Docs/BattleIdleAnimation.md) |
| Importing or rebuilding artwork | [Asset pipeline](Docs/AssetPipeline.md) |

## Verify and deliver

- Work on a short-lived branch. Match the surrounding style and stage only your task’s files. Leave unrelated work untouched.
- Keep local checks light. While working, run `npm run lint`, `npx tsc --noEmit` and only the test files you touched, such as `npx vitest run src/goals.test.ts`. GitHub CI runs the full suite. Do not run all unit or browser tests locally unless CI is unavailable or the user asks.
- Play visible changes in a browser. Follow the [browser checks](Docs/Development.md#browser-checks) and report which checks ran and any gaps.
- Commit on the branch, push it and open a pull request. Task branches and pull requests need no confirmation. [CI](Docs/Development.md#continuous-integration) checks lint, unit tests, the build and every browser test.
- Merge only when every CI check has passed on the branch’s latest commit. Fast-forward with `git switch main && git merge --ff-only <branch> && git push origin main`, which also closes the pull request as merged. Then delete the branch locally and on `origin`. No confirmation is needed.
- If CI fails, fix it on the branch and push again. If `main` has moved, rebase the branch, push with `--force-with-lease` and wait for CI again. From a worktree, run the merge in the main checkout and remove the worktree afterwards.
- Never push commits straight to `main` that CI has not passed.
