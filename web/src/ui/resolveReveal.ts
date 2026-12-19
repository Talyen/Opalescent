import { resolveArt, type ResolveOutcome } from '../afflictions';
import { el } from './dom';

// A sunburst opens outwards for a Virtue. Uneven splits close in for an Affliction.
function corona(virtue: boolean) {
  const rays = Array.from({ length: 32 }, (_, i) => {
    const offset = (i * 17) % 31;
    const path = virtue
      ? `M-1 71 L0 ${i % 4 === 0 ? 100 : i % 2 ? 78 : 86} L1 71Z`
      : `M-2 98 L${offset - 15} 73 L0 ${53 + offset} L${offset - 10} 72 Z`;
    return `<path transform="rotate(${i * 11.25})" d="${path}"/>`;
  }).join('');
  return `<svg aria-hidden="true" viewBox="-100 -100 200 200" fill="currentColor">
    ${virtue ? '<circle r="68" fill="none" stroke="currentColor" stroke-width=".35"/>' : ''}
    ${rays}</svg>`;
}

export function resolveReveal(outcome: ResolveOutcome, hero?: string, subtitle = outcome.subtitle) {
  const virtue = outcome.kind === 'Virtue';
  const label = hero ? `${hero} — ${outcome.kind}` : outcome.kind;
  const reveal = el('div', `resolve pass${virtue ? '' : ' is-bad'}${hero ? '' : ' replay'}`, `
    <div class="resolve-vision">
      ${corona(virtue)}
      <img src="${resolveArt(outcome.id)}" alt="" fetchpriority="high"/>
    </div>
    <div class="resolve-copy">
      <div>${label}</div>
      <h3>${outcome.name}</h3>
      <p></p>
    </div>`);
  reveal.querySelector('p')!.textContent = subtitle;
  reveal.setAttribute('role', 'status');
  const image = reveal.querySelector('img')!;
  image.onerror = () => image.remove();
  return reveal;
}
