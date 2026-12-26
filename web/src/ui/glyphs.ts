// The mark each keyword wears, over a combatant and inside every effect, so it is known wherever it appears.
import type { IconName } from '../icons';
import type { KeywordId } from '../keywords';

export const GLYPHS: Partial<Record<KeywordId, IconName>> = {
  health: 'heart', block: 'shield', armor: 'shieldChevron', sanity: 'brain', forge: 'hammer', thorns: 'cactus',
  physical: 'swords', bleed: 'drop', burn: 'flame', poison: 'flask', freeze: 'snowflake', stun: 'spiral', holy: 'sunHorizon', nature: 'leaf',
  leech: 'heartHalf', detonate: 'burst', delay: 'delay', hasten: 'hasten', 'follow-up': 'fist'
};
