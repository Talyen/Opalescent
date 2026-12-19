import { type IconName, iconSvg } from '../icons';
import { PALETTE } from '../palette';
import type { Ability } from '../types';

// Remove a mapping when its solid placeholder is replaced by illustrated art.
export const placeholders: Record<string, IconName> = {
  ysabel_basic: 'flask', ysabel_skill: 'cactus', ysabel_ult: 'leaf',
  sevra_basic: 'swords', sevra_skill: 'flagBanner', sevra_ult: 'hammer',
  ondine_basic: 'moon', ondine_skill: 'firstAid', ondine_ult: 'sunHorizon'
};

export function abilityFace(a: Ability) {
  const icon = placeholders[a.id];
  if (!icon) return a.cardArt;
  const svg = iconSvg(icon, { size: 96, color: PALETTE.goldPale });
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
