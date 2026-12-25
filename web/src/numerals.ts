/** Acts and tiers are numbered in Roman numerals, and there are three of each. */
export const NUMERALS = ['I', 'II', 'III'] as const;
export const actName = (act: number) => `Act ${NUMERALS[act - 1]}`;
