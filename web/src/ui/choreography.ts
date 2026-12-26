// How a part of a page changes in place. Pages redraw by replacing their HTML, so these carry the eye from what stood
// there to what stands there now. Whole screens change through transitions.ts.
import { reducedMotion } from '../settings';
import { copyOf, REST } from './transitions';

const LEAVE = 'cubic-bezier(.4, 0, .9, .6)';

/** Slides the line under a chosen tab from the last one to this one. The line is each tab's `::after`. */
export function slideMark(from: DOMRect | undefined, to: Element | null) {
  if (!from || !to || reducedMotion()) return;
  const box = to.getBoundingClientRect();
  if (!box.width || Math.abs(box.top - from.top) > 2 || Math.abs(box.left - from.left) < 1) return;
  const zoom = to.currentCSSZoom || 1;
  to.animate([
    { transformOrigin: '0 50%', transform: `translateX(${(from.left - box.left) / zoom}px) scaleX(${from.width / box.width})` },
    { transformOrigin: '0 50%', transform: 'none' }
  ], { duration: 380, easing: REST, pseudoElement: '::after' });
}

/** Grows one picture out of where it stood before, such as a tile opening into its own page. */
export function travel(from: DOMRect | undefined, to: Element | null) {
  if (!from?.width || !to || reducedMotion()) return;
  const box = to.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const zoom = to.currentCSSZoom || 1;
  const x = (from.left + from.width / 2 - box.left - box.width / 2) / zoom;
  const y = (from.top + from.height / 2 - box.top - box.height / 2) / zoom;
  to.animate([{ translate: `${x}px ${y}px`, scale: Math.min(from.width / box.width, from.height / box.height) }, { translate: '0 0', scale: 1 }], { duration: 460, easing: REST });
  to.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
}

/**
 * One figure steps out as the next steps in, the way the list between them runs. Call it before the redraw, then call
 * what it returns with the new figure and its place.
 */
export function stepAside(old: HTMLElement | null) {
  if (!old || reducedMotion()) return () => {};
  const ghost = copyOf(old);
  return (next: HTMLElement | null, onward: boolean) => {
    if (!next?.parentElement) return;
    const way = onward ? 1 : -1;
    ghost.setAttribute('aria-hidden', 'true');
    // Its own entrance is long over.
    ghost.style.animation = 'none';
    next.style.animation = 'none';
    next.before(ghost);
    const gone = ghost.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: `${-34 * way}px 0` }], { duration: 190, easing: LEAVE, fill: 'forwards' });
    void gone.finished.finally(() => ghost.remove());
    next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 70, easing: 'ease-out', fill: 'backwards' });
    next.animate([{ translate: `${44 * way}px 0` }, { translate: '0 0' }], { duration: 560, delay: 70, easing: REST, fill: 'backwards' });
  };
}

/** Redraws in place, changing only what differs, so a switch slides and a choice lights instead of being replaced. */
export function redraw(host: Element, html: string) {
  const next = document.createElement(host.tagName);
  next.innerHTML = html;
  blend(host, next);
}

function blend(now: Element, next: Element) {
  const [had, has] = [[...now.childNodes], [...next.childNodes]];
  const alike = had.length === has.length && had.every((node, i) => node.nodeType === has[i].nodeType && node.nodeName === has[i].nodeName);
  if (!alike) { now.replaceChildren(...has); return; }
  had.forEach((node, i) => {
    const twin = has[i];
    if (!(node instanceof Element && twin instanceof Element)) {
      if (node.nodeValue !== twin.nodeValue) node.nodeValue = twin.nodeValue;
      return;
    }
    for (const { name } of [...node.attributes]) if (!twin.hasAttribute(name)) node.removeAttribute(name);
    for (const { name, value } of twin.attributes) if (node.getAttribute(name) !== value) node.setAttribute(name, value);
    if (node instanceof HTMLInputElement && twin instanceof HTMLInputElement && node.type !== 'file') node.value = twin.value;
    blend(node, twin);
  });
}
