// What a player earns between runs. Each shows its own icon and color beside the choice it pays for.
import { type IconName, iconSvg } from '../icons';

export type Resource = 'xp' | 'materials' | 'opals';

export const RESOURCES: Record<Resource, { name: string; icon: IconName; tone: string }> = {
  xp: { name: 'XP', icon: 'book', tone: 'var(--sapphire)' },
  materials: { name: 'Materials', icon: 'hammer', tone: 'var(--copper)' },
  opals: { name: 'Opals', icon: 'gem', tone: 'var(--amethyst)' }
};

export const resourceIcon = (key: Resource, size = 22) => iconSvg(RESOURCES[key].icon, { size, color: RESOURCES[key].tone });
