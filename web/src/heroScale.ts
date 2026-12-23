// Resting crown to the grounded sole, in trimmed sprite pixels. Exclude
// weapons, hair ornaments and veils. Never remeasure a moving frame.
export const HERO_BODY_HEIGHT = 268;

function measure(width: number, height: number, crownY: number) {
  return { width, height, body: height - crownY };
}

export const heroMeasurements = new Map([
  ['assets/sprites/hero_duelist.webp', measure(406, 774, 18)],
  ['assets/sprites/hero_crimson.webp', measure(449, 775, 56)],
  ['assets/sprites/hero_bodyguard.webp', measure(462, 774, 19)],
  ['assets/sprites/hero_flora.webp', measure(477, 765, 41)],
  ['assets/sprites/hero_melanthe.webp', measure(423, 775, 19)],
  ['assets/sprites/hero_ysabel.webp', measure(614, 774, 35)],
  ['assets/sprites/hero_sevra.webp', measure(377, 775, 18)],
  ['assets/sprites/hero_ondine.webp', measure(574, 773, 122)],
  ['assets/sprites/hero_morrow.webp', measure(523, 774, 19)],
  ['assets/sprites/hero_morrow_man.webp', measure(520, 775, 20)]
]);

/** Heroes who fight from a guard. The menus keep the painting, and both share its scale and ground line. */
const guards = new Map([
  ['assets/sprites/hero_duelist.webp', 'assets/sprites/hero_duelist_guard.webp']
]);

/** The still a combatant rests on in battle. */
export const battleArt = (path: string) => guards.get(path) ?? path;
