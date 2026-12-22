/**
 * Opalescent's interface palette. styles.css mirrors every entry as a `--kebab-case`
 * custom property in :root, and content.test.ts checks that they match.
 *
 * Rules (Docs/Palette.md):
 * - The page and letterbox are cool near-black; panels, wells and tooltips are
 *   warm charcoal without a frame.
 * - Opal marks only what is chosen or the one thing to press.
 * - Interface gold is Alchemy's four-step family. It shows what the run has earned
 *   or costs, such as passed stops, resources and cooldowns. It never frames a surface.
 * - Keyword colors (keywords.ts) and character, VFX and lighting colors
 *   (content.ts, BattleStage.ts, CombatantActor.ts) are content-owned and are
 *   never reused as decoration.
 * - Translucent variants are derived with color-mix() from these tokens.
 */
export const PALETTE = {
  // Ink ramp, darkest to lightest: cool page and letterbox black, warm charcoal panels
  inkDeep: '#050407',
  inkPage: '#07060b',
  inkWell: '#0c0a07',
  ink: '#110f0e',
  ink2: '#161413',
  ink3: '#1c1a17',

  // Warm ground behind Collections
  bronze: '#1e1814',
  bronzeHover: '#2a2119',

  // Interface gold (Alchemy UI_GOLD)
  goldBase: '#cd9b51',
  goldLight: '#e6c58e',
  goldDeep: '#986b32',
  goldPale: '#f3e4ca',

  // Opal, cut from the painted blade (assets/opal.webp): its flat stand-in and its glow
  opal: '#ece8f0',
  opalGlow: '#b9a8e6',

  // Flame light for charge and Ultimate glows
  flame: '#f0b858',
  flamePale: '#ffe8b0',

  // Jewels: icon colors, kept deep so they never pass for opal
  sapphire: '#5b9cf2',
  copper: '#dd8440',
  jade: '#43b98f',
  ruby: '#e2565f',
  amethyst: '#a97bf0',

  // Text
  text: '#f0e7d6',
  textBright: '#fff5dc',
  textMuted: '#b8ab96',
  textDim: '#8f8270',

  // Heroes
  allyHi: '#98d88a',
  ally: '#6cae62',
  allyMid: '#569648',
  allyLo: '#2f5c25',
  allySoft: '#b6e6a8',

  // Enemies and harm
  foeHi: '#e0535d',
  foe: '#c63844',
  foeMid: '#a8202c',
  foeLo: '#6e1019',
  foeSoft: '#f0a49e',
  foeBright: '#e46c72',

  // Block chunk on health bars (follows the Block keyword's sky blue)
  blockHi: '#bae6fd',
  block: '#7dd3fc',
  blockLo: '#0369a1',


  // Boss
  boss: '#d082d8',
  bossPale: '#d7a7b8',

  // Floating combat text
  floatDamage: '#ffffff',
  floatHeal: '#8fd6b4',
  floatHurt: '#ff5a67'
} as const;

export type PaletteToken = keyof typeof PALETTE;

/** CSS custom property name for a token, e.g. goldBase → --gold-base. */
export const cssVar = (token: PaletteToken) => `--${token.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase()}`;

/** Pixi color number for a token. */
export const pixi = (token: PaletteToken) => Number.parseInt(PALETTE[token].slice(1), 16);
