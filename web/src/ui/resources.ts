// What a player earns between runs. Each shows its own icon and color beside the choice it pays for.
import { type IconName, iconSvg } from '../icons';

export type Resource = 'tomes' | 'ingots' | 'crests' | 'opals';

export const RESOURCES: Record<Resource, { name: string; icon: IconName; tone: string }> = {
  // Tomes raise levels, Ingots raise weapons and Crests raise Ranks. Each has the color of the Heroes tab it pays for.
  tomes: { name: 'Tomes', icon: 'book', tone: 'var(--sapphire)' },
  ingots: { name: 'Ingots', icon: 'ingot', tone: 'var(--copper)' },
  crests: { name: 'Crests', icon: 'crest', tone: 'var(--gold-light)' },
  opals: { name: 'Opals', icon: 'gem', tone: 'var(--amethyst)' }
};

/** Large amounts are grouped, as 1,200. */
export const amount = (n: number) => n.toLocaleString('en-US');

export const resourceIcon = (key: Resource, size = 22) => iconSvg(RESOURCES[key].icon, { size, color: RESOURCES[key].tone });
