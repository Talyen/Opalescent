import type { FrameBounds } from '../grounding';
import { heroMeasurements } from '../heroScale';

// The idle plate can extend far outside the still. Position both around
// the same footline using bounds in the original sprite's coordinates.
export function figureStyle(path: string, bounds?: FrameBounds | null) {
  const size = heroMeasurements.get(path);
  if (!size) return '';
  const { width, height, left, bottom } = bounds ?? { ...size, left: 0, bottom: 0 };
  return `--height:${height / size.body};--dx:${(left + (width - size.width) / 2) / size.body};--dy:${bottom / size.body}`;
}

export function heroFigure(path: string, alt = '', lazy = false) {
  return `<span class="hero-frame"><img style="${figureStyle(path)}" ${lazy ? 'loading="lazy"' : ''} src="${path}" alt="${alt}" draggable="false"/></span>`;
}
