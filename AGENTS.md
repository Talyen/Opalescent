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

- Before starting, check the latest finished [CI](Docs/Development.md#continuous-integration) run on `main` with `gh run list --workflow ci.yml --branch main --limit 3`. If it failed for a real reason, fix that first. If a test failed for no reason in the code, treat the flaky test as the bug.
- Work directly on `main`. Match the surrounding style and stage only your task’s files. Leave unrelated work untouched.
- If another agent is already working in the checkout, use a worktree with a short-lived local branch instead. When done, rebase it onto `main`, rerun the local checks, then run `git merge --ff-only <branch>` in the main checkout. Push, then remove the worktree and branch.
- Keep local checks light. Before pushing, run `npm run lint`, `npx tsc --noEmit`, `npx tsc -p tsconfig.node.json --noEmit` and only the test files you touched, such as `npx vitest run src/goals.test.ts`. GitHub CI runs the full suite. Do not run all unit or browser tests locally unless CI is unavailable or the user asks.
- Play visible changes in a browser. [QA mode](Docs/Development.md#qa-mode) (`npm run qa`) opens any screen, battle or summon directly. Follow the [browser checks](Docs/Development.md#browser-checks) and report which checks ran and any gaps.
- For visual follow-ups, compare the same game state and viewport with the supplied reference. Preserve unmarked details unless the request changes them. Watch changed motion at play speed through the next input and check that no intermediate frame gives away enemy intent.
- Commit and push to `main` without asking. If the push is rejected, run `git pull --rebase` and push again. Never force-push `main`. Do not wait for CI after pushing.
- Open a pull request only when the user asks for one or wants to look at a large or risky change before it lands.
- Release only when the user asks. Follow the [release steps](Docs/Development.md#releases), where every check must pass.
