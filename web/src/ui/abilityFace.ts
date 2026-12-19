import { type IconName, iconSvg } from '../icons';
import { PALETTE } from '../palette';
import type { Ability } from '../types';

// Remove a mapping when its solid placeholder is replaced by illustrated art.
const placeholders: Record<string, IconName> = {
  duelist_basic: 'swords', duelist_skill: 'shieldChevron', duelist_ult: 'axe',
  crimson_basic: 'drop', crimson_skill: 'handHeart', crimson_ult: 'wine',
  bodyguard_basic: 'hammer', bodyguard_skill: 'shield', bodyguard_ult: 'crown',
  flora_basic: 'flame', flora_skill: 'campfire', flora_ult: 'fire',
  melanthe_basic: 'snowflake', melanthe_skill: 'shieldChevron', melanthe_ult: 'spiral',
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
