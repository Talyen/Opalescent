# Opalescent

A turn-based dark-fantasy game. Lead a hero through three acts, recruit two more on the road and keep their nerve as well as their Health.

## Play it locally

Install [Git LFS](https://git-lfs.com) before cloning, and use Node 24.

```sh
cd web
npm ci
npm run dev
```

Then open <http://127.0.0.1:5173>. `npm run qa` opens [QA mode](Docs/Development.md#qa-mode), which reaches any screen or battle directly and keeps its own save.

## Where things are

| Folder | Holds |
| --- | --- |
| `web/` | The game, its tests and the desktop window |
| `Docs/` | Design and development guides |
| `Docs/Studies/` | Dated concept work, kept as a record |
| `RawAssets/` | Source art |
| `Scripts/` | Python tools that build art, music and sound |

## Guides

- [Development](Docs/Development.md): setup, checks, QA mode and releases
- [Core loop](Docs/CoreLoop.md): runs, progression, roster and summoning
- [Combat design](Docs/CombatDesignPrinciples.md), [keywords](Docs/Keywords.md) and [enemy roster](Docs/EnemyRoster.md)
- [Interface design](Docs/InterfaceDesign.md) and [palette](Docs/Palette.md)
- [Art direction](Docs/ArtStylePromptGuide.md), [enemy design](Docs/EnemyDesign.md), [backgrounds](Docs/BattleBackgrounds.md) and [battle idles](Docs/BattleIdleAnimation.md)
- [Asset pipeline](Docs/AssetPipeline.md)

[AGENTS.md](AGENTS.md) has the working rules for anyone changing the project.
