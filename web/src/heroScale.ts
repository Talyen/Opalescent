// Resting crown to the grounded sole, in trimmed sprite pixels. Exclude
// weapons, hair ornaments and veils. Never remeasure a moving frame.
// `optical` balances head-to-body proportion differences across the cast
// so every hero reads at a consistent human scale.
export const HERO_BODY_HEIGHT = 268;

function measure(width: number, height: number, crownY: number, optical = 1) {
  return { width, height, body: height - crownY, optical };
}

export const heroMeasurements = new Map([
  ['assets/sprites/hero_duelist.webp', measure(406, 774, 18, 1.0)],
  ['assets/sprites/hero_crimson.webp', measure(449, 775, 56, 1.04)],
  ['assets/sprites/hero_bodyguard.webp', measure(462, 774, 19, 1.03)],
  ['assets/sprites/hero_flora.webp', measure(477, 765, 41, 0.95)],
  ['assets/sprites/hero_melanthe.webp', measure(423, 775, 19, 1.01)],
  ['assets/sprites/hero_ysabel.webp', measure(614, 774, 35, 0.96)],
  ['assets/sprites/hero_sevra.webp', measure(377, 775, 18, 1.05)],
  ['assets/sprites/hero_ondine.webp', measure(574, 773, 122, 1.02)],
  ['assets/sprites/hero_morrow.webp', measure(523, 774, 19, 0.94)],
  ['assets/sprites/hero_morrow_man.webp', measure(520, 775, 20, 0.98)]
]);

/** Heroes who fight from a guard. The menus keep the painting, and both share its scale and ground line. */
const guards = new Map([
  ['assets/sprites/hero_duelist.webp', 'assets/sprites/hero_duelist_guard.webp']
]);

/** The still a combatant rests on in battle. */
export const battleArt = (path: string) => guards.get(path) ?? path;
