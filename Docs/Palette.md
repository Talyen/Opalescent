# Palette

`web/src/palette.ts` is the single source for Opalescent's interface colors. `web/src/styles.css` mirrors every entry in `:root` as a kebab-case custom property (`goldBase` → `--gold-base`), and `content.test.ts` fails if the two drift or if any stylesheet rule (`styles.css`, `scenes.css`, `choices.css`, `collections.css`) or UI TypeScript module (outside `summonRift.ts`) uses a raw color. TypeScript uses `PALETTE.goldLight` for DOM strings and `pixi('floatHeal')` for Pixi color numbers.

The structure follows Alchemy's: one named gold family with fixed jobs, and content-owned colors that stay out of the interface palette. Panels, wells and tooltips use warm charcoal, so the HUD holds up on both warm and cool battle backgrounds. The page and letterbox stay a cool near-black so the edges of the screen still sit in the night.

## Families

| Family | Tokens | Use |
| --- | --- | --- |
| Ink | `inkDeep`, `inkPage`, `inkWell`, `ink`, `ink2`, `ink3` | Surfaces, darkest to lightest. `inkDeep` and `inkPage` are cool near-black; `inkWell` through `ink3` are warm charcoal (switched from violet on 2026-12-13 after a side-by-side comparison). Letterbox and cut-in bars use `inkDeep`, the page uses `inkPage`, and recessed wells (bar tracks, medallions, portrait boxes) use `inkWell`. Panels run `ink2` → `ink`, and tooltips `ink3` → `ink`. |
| Opal | `opal`, `opalGlow` | What is chosen, or the one thing to press. See [Opal](#opal). |
| Bronze | `bronze`, `bronzeHover` | The warm ground behind Collections. |
| Gold | `goldBase`, `goldLight`, `goldDeep`, `goldPale` | Alchemy's `UI_GOLD` values. Gold shows what the run has earned or costs: passed stops, Rank, cooldowns and curio triggers. It never frames a surface or marks a selection. Hairline dividers use a faint base. Translucent golds (`--gold-dim`, `--gold-mid`, `--hairline`) are `color-mix()` of base. |
| Flame | `flame`, `flamePale` | Ultimate charge and readiness, and the current stop on the path. |
| Jewels | `sapphire`, `copper`, `jade`, `ruby`, `amethyst` | Icons for resources and the Heroes tabs, the boss and Camp still ahead on the path. Keep them deep so they never pass for opal. |
| Text | `text`, `textBright`, `textMuted`, `textDim` | Body, hover, secondary and disabled text. |
| Ally / Foe | `allyHi` … `allyLo`, `allySoft`; `foeHi` … `foeLo`, `foeSoft`, `foeBright` | Health bars and side markers. Ramps run hi → mid → lo for bar gradients. |
| Block | `blockHi`, `block`, `blockLo` | The shield above the Health bar uses the Block keyword’s sky blue. |
| Boss | `boss`, `bossPale` | Each boss's second-phase status and the boss banner. |
| Floating text | `floatDamage`, `floatHeal`, `floatHurt` | Pixi damage and healing numbers. |

Translucent variants are written as `color-mix(in srgb, var(--token) N%, transparent)`. Black drop shadows (`rgba(0, 0, 0, …)`) aren't palette colors and stay inline.

## Opal

[opal_texture.py](../Scripts/opal_texture.py) samples the blade of Ondine's scythe and cuts it into flat, hard-edged shards that tile. Run it again after changing the painting. It writes three files to `web/public/assets/`:

- `opal.webp` (`--opal-cut`) fills the plated button and the wordmark. Text on it is `inkDeep`.
- `opal_rim.webp` (`--opal-rim`) has deeper color, because a thin rim shows so little of it. It edges the selected card, medallion, acting portrait and tab.
- `opal_fire.webp` has the same shards as `opal.webp` in the colors they turn when light crosses them. `--glance` in `styles.css` says where the light stands and `ui/light.ts` moves it with the pointer.

`opal` is the flat stand-in where a texture cannot go, such as an underline or a focus ring. `opalGlow` is the light around a selection. Never replace either with a rainbow gradient. The light in a summon's rift (`ui/summonRift.ts`) is the one place opal is made of separate colored lights, because there it shines instead of filling a surface.

## Content-owned colors

These colors are not part of the interface palette. Don't reuse them as decoration, and don't replace them with interface gold:

- **Keywords:** `web/src/keywords.ts` (Alchemy's keyword colors, plus Sanity). They're exposed to CSS at startup as `--kw-<id>`, so a status tied to a keyword can use its color, such as the Frayed portrait frame using `--kw-sanity`.
- **Characters, abilities and VFX:** `accentHex` in `content.ts`, plus lighting and effect colors in `BattleStage.ts`, `CombatantActor.ts`, `shaders.ts` and `vfxTextures.ts`.

## Known follow-ups

- Leech uses `#d1888e` throughout Opalescent, set in the keyword registry. Bleed and Poison text mix in 32% bright text for contrast on ink, retaining the original colors for glyphs. Archery and Companion are dim on Opalescent's ink. If they prove hard to read, give keywords a separate lighter text shade rather than changing their identity color.
