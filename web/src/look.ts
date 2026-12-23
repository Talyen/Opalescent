// The player's own look for Morrow, the main character. It changes the art and nothing else, so everything Morrow has
// earned stands whichever is shown.
export const LOOKS = ['woman', 'man'] as const;
export type Look = (typeof LOOKS)[number];

let current: Look = 'woman';

export const look = () => current;
export const setLook = (next: Look) => { current = next; };
export const readLook = (raw: unknown): Look => (raw === 'man' ? 'man' : 'woman');

const suffix = (as: Look) => (as === 'man' ? '_man' : '');

/** Morrow's figure, face and cut-in in one look. */
export const morrowArt = (as: Look = current) => ({
  spritePath: `assets/sprites/hero_morrow${suffix(as)}.webp`,
  portraitPath: `assets/sprites/portrait_hero_morrow${suffix(as)}.webp`,
  ultimateArtPath: `assets/bg/ult_morrow${suffix(as)}.webp`
});

/** Puts whoever is Morrow into the look chosen now. A run saved in the other look follows the player's choice. */
export function dress<T extends { id: string }>(hero: T): T {
  return hero.id === 'hero_morrow' ? Object.assign(hero, morrowArt()) : hero;
}
