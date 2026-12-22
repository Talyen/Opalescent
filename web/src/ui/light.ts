// One light follows the mouse across a page. Every opal piece near it catches some, more as it comes closer,
// so approaching, crossing and leaving are a single movement. Touch keeps the slow pass in styles.css.
import { approach } from '../easing';
import { reducedMotion } from '../settings';

const PIECES = '.btn:not(:disabled), .title-lockup h1';
/** How far from a button's edge the light begins to show, in pixels at the 720p design size. */
const REACH = 150;
/** The direction the light's edge travels, matching the 112deg gradients in styles.css. */
const ALONG = { x: Math.sin(112 * Math.PI / 180), y: -Math.cos(112 * Math.PI / 180) };

/** How fast the light draws away outside a piece, as a share of the mouse's own speed. */
const LINGER = 0.35;

/** How strongly a piece catches a light this far from its edge, from 0 to 1. */
export function nearness(distance: number, reach: number) {
  const t = Math.max(0, 1 - distance / reach);
  return t * t * (3 - 2 * t);
}

/** Where a light at this point falls along a piece's gradient, in percent. Past its edges it leaves 0 to 100. */
export function crossing(x: number, y: number, box: { left: number; top: number; width: number; height: number }) {
  const length = box.width * ALONG.x + box.height * ALONG.y;
  const at = 50 + 100 * ((x - box.left - box.width / 2) * ALONG.x + (y - box.top - box.height / 2) * ALONG.y) / length;
  // Beyond an edge the light lingers close by, so the near side of a plate glints before the mouse is on it.
  return at < 0 ? at * LINGER : at > 100 ? 100 + (at - 100) * LINGER : at;
}

export function bindLight(root: HTMLElement) {
  const mouse = { x: 0, y: 0, here: false };
  const light = { x: 0, y: 0, strength: 0 };
  let lit = new Set<HTMLElement>();
  let frame = 0;
  let last = 0;
  let moved = 0;

  function draw(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const still = reducedMotion();
    const follow = still ? 1 : approach(26, dt);
    light.x += (mouse.x - light.x) * follow;
    light.y += (mouse.y - light.y) * follow;
    light.strength += ((mouse.here ? 1 : 0) - light.strength) * (still ? 1 : approach(9, dt));
    const resting = now - moved > 1600;
    const reach = REACH * (Number.parseFloat(getComputedStyle(root).getPropertyValue('--ui')) || 1);

    // Measure everything before writing anything, so the page lays out once.
    const pieces = [...root.querySelectorAll<HTMLElement>(PIECES)].map((el) => {
      const box = el.getBoundingClientRect();
      const dx = Math.max(box.left - light.x, 0, light.x - box.right);
      const dy = Math.max(box.top - light.y, 0, light.y - box.bottom);
      // The wordmark answers from anywhere on the title, until the mouse rests.
      const near = el.tagName === 'H1' ? (resting ? 0 : 1) : nearness(Math.hypot(dx, dy), reach);
      return { el, near: box.width ? near * light.strength : 0, at: crossing(light.x, light.y, box) };
    });
    const caught = new Set<HTMLElement>();
    let easing = false;
    for (const { el, near, at } of pieces) {
      const before = Number(el.style.getPropertyValue('--near')) || 0;
      const next = el.tagName === 'H1' && !still ? before + (near - before) * approach(6, dt) : near;
      if (Math.abs(next - near) > 0.004) easing = true;
      if (next < 0.004) continue;
      el.style.setProperty('--near', next.toFixed(3));
      el.style.setProperty('--light', `${at.toFixed(1)}%`);
      caught.add(el);
    }
    for (const el of lit) if (!caught.has(el)) el.style.removeProperty('--near');
    lit = caught;

    const settled = Math.hypot(mouse.x - light.x, mouse.y - light.y) < 0.3 && Math.abs((mouse.here ? 1 : 0) - light.strength) < 0.004;
    if (settled && !easing && (resting || !root.querySelector('.title-lockup h1'))) frame = 0;
    else frame = requestAnimationFrame(draw);
  }

  function wake() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  }

  // Opening a page under a still mouse sends pointerover, so its buttons are lit from the start.
  for (const type of ['pointermove', 'pointerover'] as const) {
    window.addEventListener(type, (e) => {
      if (e.pointerType !== 'mouse') return;
      if (!mouse.here && light.strength < 0.02) Object.assign(light, { x: e.clientX, y: e.clientY });
      if (type === 'pointermove') moved = performance.now();
      Object.assign(mouse, { x: e.clientX, y: e.clientY, here: true });
      wake();
    }, { passive: true });
  }
  document.documentElement.addEventListener('pointerleave', () => {
    mouse.here = false;
    wake();
  });
}
