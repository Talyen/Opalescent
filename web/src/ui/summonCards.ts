// The other way to show a summon: every result is a card dealt face down, and the player turns them.
// A hero's card leaks opal light from its edges before it is touched.
import { sound } from '../audio';
import { reducedMotion } from '../settings';
import type { Told } from './summonSheets';

const DEAL_MS = 90;
const TURN_MS = 620;

export function dealCards(host: HTMLElement, order: readonly Told[], meet: (hero: Told, then: () => void) => void, turned: (left: number) => void) {
  const still = reducedMotion();
  host.className = `reveal of-cards${order.length === 1 ? ' one' : ''}`;
  host.innerHTML = `<ul class="deal" style="--n:${order.length}">${order.map(({ hero, name, image, outcome, materials, result }, i) => {
    const across = order.length === 1 ? 0 : (i % 5) - 2;
    const down = order.length === 1 ? 0 : Math.floor(i / 5) - 0.5;
    return `<li style="--i:${i};--col:${across};--row:${down}"><button type="button" class="deal-card${hero ? ' hero' : ''}" data-i="${i}" aria-label="Card ${i + 1}">
      <span class="deal-back"><i></i></span>
      <span class="deal-face"><img src="${image}" alt="" draggable="false"/><b>${name}</b><small>${materials && !result.heroId ? `+${materials} Materials` : outcome}</small></span>
    </button></li>`;
  }).join('')}</ul>`;
  const cards = [...host.querySelectorAll<HTMLButtonElement>('.deal-card')];
  const timers: number[] = [];
  const later = (ms: number, run: () => void) => { timers.push(window.setTimeout(run, still ? 0 : ms)); };
  const left = () => cards.filter((card) => !card.classList.contains('up')).length;
  let busy = false;

  if (!still) order.forEach((result, i) => {
    later(260 + i * DEAL_MS, () => sound.playSummon('land', 0.86 + i * 0.02));
    if (result.hero) later(260 + order.length * DEAL_MS + 420, () => sound.playSummon('herald'));
  });

  function turn(i: number, then?: () => void) {
    const card = cards[i];
    if (busy || card.classList.contains('up')) { then?.(); return; }
    const told = order[i];
    card.classList.add('up');
    card.setAttribute('aria-label', `${told.name}, ${told.outcome}`);
    if (!told.hero) {
      sound.playSummon('weapon');
      turned(left());
      then?.();
      return;
    }
    // A hero steps out of the card and fills the screen before the rest go on.
    busy = true;
    sound.playSummon('burst');
    card.classList.add('steps');
    later(TURN_MS, () => meet(told, () => { busy = false; card.classList.remove('steps'); turned(left()); then?.(); }));
  }

  /** Turns the rest one after another, heroes last. */
  function turnAll() {
    const rest = cards.map((_, i) => i).filter((i) => !cards[i].classList.contains('up')).sort((a, b) => Number(!!order[a].hero) - Number(!!order[b].hero));
    const next = () => {
      const i = rest.shift();
      if (i === undefined) return;
      turn(i, () => later(order[i].hero ? 200 : 130, next));
    };
    next();
  }

  return { turn, turnAll, left, stop() { for (const t of timers) window.clearTimeout(t); } };
}
