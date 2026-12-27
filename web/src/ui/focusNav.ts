// Moves focus toward the nearest control in a direction, for arrow keys and controllers.
export type Direction = 'left' | 'right' | 'up' | 'down';
export const ARROWS: Record<string, Direction> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

const CONTROLS = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), summary, a[href], [tabindex="0"]';

const visible = (el: HTMLElement) => {
  if (el.closest('[inert]')) return false;
  const box = el.getBoundingClientRect();
  return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};

export function focusOn(el: HTMLElement) {
  // Typed by hand: focusVisible is newer than the DOM library.
  el.focus({ focusVisible: true, preventScroll: true } as FocusOptions);
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

export function moveFocus(scope: ParentNode, direction: Direction): boolean {
  const controls = [...scope.querySelectorAll<HTMLElement>(CONTROLS)].filter(visible);
  const from = document.activeElement;
  if (!(from instanceof HTMLElement) || !controls.includes(from)) {
    const first = controls.find((el) => el.matches('[data-autofocus], .btn:not(.btn-quiet)')) ?? controls[0];
    if (first) focusOn(first);
    return !!first;
  }
  // A page of text takes up and down while it has more to show.
  if (from.matches('[data-scroll]') && (direction === 'up' || direction === 'down')) {
    const before = from.scrollTop;
    from.scrollTop += direction === 'down' ? 90 : -90;
    if (from.scrollTop !== before) return true;
  }
  const start = from.getBoundingClientRect();
  const across = direction === 'left' || direction === 'right';
  const sign = direction === 'right' || direction === 'down' ? 1 : -1;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of controls) {
    if (el === from) continue;
    const box = el.getBoundingClientRect();
    const dx = (box.left + box.right - start.left - start.right) / 2;
    const dy = (box.top + box.bottom - start.top - start.bottom) / 2;
    const ahead = (across ? dx : dy) * sign;
    if (ahead <= 2) continue;
    // Controls in the same row or column win over nearer ones off to the side.
    const gap = across
      ? Math.max(0, Math.max(box.top, start.top) - Math.min(box.bottom, start.bottom))
      : Math.max(0, Math.max(box.left, start.left) - Math.min(box.right, start.right));
    const score = ahead + gap * 4 + Math.abs(across ? dy : dx) * 0.2;
    if (score < bestScore) { best = el; bestScore = score; }
  }
  if (best) focusOn(best);
  return !!best;
}
