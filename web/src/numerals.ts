/** Acts and Ember Road tiers are counted in numerals wherever the player reads them. */
export const NUMERALS = ['I', 'II', 'III'] as const;

/** An act as the game writes it, such as Act II. */
export const actName = (act: number) => `Act ${NUMERALS[act - 1]}`;
