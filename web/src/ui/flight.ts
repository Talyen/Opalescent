// A claimed reward flies from where it was won to where it is kept, and the amount there counts up as it lands.
import { reducedMotion } from '../settings';
import { amount } from './resources';

const FLIGHT_MS = 620;
/** More than this at once reads as a blur. */
const MOST = 9;

/** How long a choice takes to join the party, before the run moves on. */
export const JOIN_MS = 640;

/** What was chosen shrinks into the hero or the shelf it belongs to. */
export function flyInto(card: HTMLElement, to: Element) {
  const [from, end] = [card.getBoundingClientRect(), to.getBoundingClientRect()];
  // The page is drawn zoomed, and a move is measured before that.
  const zoom = from.width / card.offsetWidth || 1;
  const [dx, dy] = [(end.left + end.width / 2 - from.left - from.width / 2) / zoom, (end.top + end.height / 2 - from.top - from.height / 2) / zoom];
  card.animate([
    { transform: 'none', opacity: 1 },
    { transform: 'translateY(-14px) scale(1.04)', opacity: 1, offset: .28 },
    { transform: `translate(${dx}px, ${dy}px) scale(${Math.min(1, end.height / from.height)})`, opacity: .9, offset: .85 },
    { transform: `translate(${dx}px, ${dy}px) scale(${Math.min(1, end.height / from.height)})`, opacity: 0 }
  ], { duration: JOIN_MS, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'forwards' });
}

/** Pictures of the rewards, taken before the page they stand on is drawn again. */
export function lift(icons: Iterable<Element>) {
  return [...icons].slice(0, MOST).map((icon) => {
    const box = icon.getBoundingClientRect();
    const copy = icon.cloneNode(true) as SVGElement;
    copy.setAttribute('class', 'flight');
    copy.style.cssText += `;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
    return { copy, box, to: icon.closest<HTMLElement>('[data-pays]')!.dataset.pays! };
  });
}

/** Sends them to the wallet drawn since, whose amounts begin from what was held before. */
export function land(lifted: ReturnType<typeof lift>, wallet: HTMLElement, before: Record<string, number>) {
  if (reducedMotion()) return;
  for (const slot of wallet.querySelectorAll<HTMLElement>('[data-held]')) {
    const key = slot.dataset.held!;
    const count = slot.querySelector<HTMLElement>('b')!;
    const [from, to] = [before[key], Number(slot.dataset.amount)];
    if (from === to) continue;
    count.textContent = amount(from);
    let began = 0;
    const tick = (now: number) => {
      if (!count.isConnected) return;
      began ||= now;
      const at = Math.min(1, Math.max(0, (now - began - FLIGHT_MS * .7) / 500));
      count.textContent = amount(Math.round(from + (to - from) * at));
      if (at < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    slot.animate([{ scale: 1 }, { scale: 1.22 }, { scale: 1 }], { duration: 380, delay: FLIGHT_MS * .85, easing: 'ease-out' });
  }
  lifted.forEach(({ copy, box, to }, i) => {
    const end = wallet.querySelector(`[data-held="${to}"] svg`)?.getBoundingClientRect();
    if (!end) return;
    document.body.append(copy);
    const [dx, dy] = [end.left - box.left, end.top - box.top];
    const flight = copy.animate([
      { transform: 'none', opacity: 1 },
      { transform: `translate(${dx * .15}px, ${dy * .1 + 18}px) scale(1.5)`, opacity: 1, offset: .3 },
      { transform: `translate(${dx}px, ${dy}px) scale(${end.width / box.width})`, opacity: 1, offset: .95 },
      { transform: `translate(${dx}px, ${dy}px) scale(${end.width / box.width})`, opacity: 0 }
    ], { duration: FLIGHT_MS, delay: i * 45, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'both' });
    flight.finished.finally(() => copy.remove()).catch(() => undefined);
  });
}
