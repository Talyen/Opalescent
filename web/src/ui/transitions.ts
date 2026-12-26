// How one place gives way to the next. The paintings do the work: the player walks into the road they chose, steps
// back out of a menu, or stays where they are while only the people and words change. The new screen is live from
// its first frame. What moves over it is a copy of the old one, which nothing can press or find.
import { reducedMotion } from '../settings';

/** Deeper, back out, on the same ground, or the end of a run. */
export type Passage = 'forward' | 'back' | 'same' | 'end';

const LENGTH: Record<Passage, number> = { forward: 720, back: 480, same: 380, end: 1000 };
/** The most a leaving screen waits for the next painting. */
const PATIENCE = 500;
/** How everything comes to rest: quick to answer, long to settle. */
export const REST = 'cubic-bezier(.16, .84, .3, 1)';
const DEPART = 'cubic-bezier(.4, .05, .7, .6)';
/** What stands in a scene as part of the picture. Everything else is words and controls. */
const PICTURE = '.key, .dark, .veil, .event-art';
/** What arrives one after another within a screen, in reading order. Choices, results and dialogs bring their own entrance. */
const CAST = '.title-lockup h1, .title-lockup .actions > *, .title-run, .hub-top, .hub-side-rail, .hub-stage, .hub-side, .hub-banner-info > *, .goal-tabs, .goal-page > *, .goal-all, .roads-places, .roads-squad, .roads-plan, .collections .tile, .rail .coin, .card-slot';
/** Past this many the rest come together, so a long list is never waited for. */
const QUEUE = 12;
const BEAT = 34;

/** Fine, soft noise that repeats at the seam of a circle, for the torn edge of a spreading stain. */
let stained = '';
export function stain(): string {
  if (stained) return stained;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(size, size);
  const lattice = Float32Array.from({ length: 64 * 64 }, (_, i) => {
    const n = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return n - Math.floor(n);
  });
  const noise = (x: number, y: number) => {
    const [xi, yi] = [Math.floor(x), Math.floor(y)];
    const ease = (t: number) => t * t * (3 - 2 * t);
    const [u, v] = [ease(x - xi), ease(y - yi)];
    const at = (a: number, b: number) => lattice[(b & 63) * 64 + (a & 63)];
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [dx, dy] = [x / size - 0.5, y / size - 0.5];
      const ragged = noise(x / 74, y / 74) * 0.5 + noise(x / 31 + 9, y / 31 + 5) * 0.3 + noise(x / 12 + 3, y / 12 + 17) * 0.2;
      const depth = Math.max(0, Math.min(1, ((0.5 - Math.hypot(dx, dy)) - ragged * 0.24) / 0.23));
      image.data[(y * size + x) * 4 + 3] = 255 * depth * depth * (3 - 2 * depth);
    }
  }
  context.putImageData(image, 0, 0);
  stained = `url(${canvas.toDataURL()})`;
  return stained;
}

/** Opens a hole in a sheet from one point, in percent of the window. Everything outside the stain is still the sheet. */
export function spread(sheet: HTMLElement, at: { x: number; y: number }, mask: string, move: (frames: Keyframe[], options: KeyframeAnimationOptions) => Animation, options: KeyframeAnimationOptions) {
  const reach = Math.max(innerWidth, innerHeight) * 4.9;
  const spot = (size: number) => `calc(${at.x}% - ${((0.5 - at.x / 100) * size).toFixed(1)}px) calc(${at.y}% - ${((0.5 - at.y / 100) * size).toFixed(1)}px), 0 0`;
  sheet.style.maskImage = `${mask}, linear-gradient(#000, #000)`;
  sheet.style.maskRepeat = 'no-repeat';
  sheet.style.maskComposite = 'exclude';
  const frame = (size: number) => ({ maskSize: `${size}px ${size}px, 100% 100%`, maskPosition: spot(size) });
  // Under way from the start, so it never sits as a small hole in the picture.
  return move([frame(0), frame(reach)], { easing: 'cubic-bezier(.3, .16, .72, .74)', ...options });
}

/** The page's styles for a copy kept apart from it, with motion stopped: the copy holds the moment it was made. */
function stillStyles(): CSSStyleSheet {
  const rules = [...document.styleSheets].flatMap((sheet) => {
    const base = sheet.href ?? document.baseURI;
    try {
      return [...sheet.cssRules].map((rule) => rule.cssText.replace(/url\("(?!data:|#)([^"]+)"\)/g, (_, path) => `url("${new URL(path, base).href}")`));
    } catch {
      return [];
    }
  });
  const styles = new CSSStyleSheet();
  styles.replaceSync(`${rules.join('\n')}\n*, *::before, *::after { animation: none !important; transition: none !important; }`);
  return styles;
}

/** A fork and the ways to play are pictures side by side, with nothing behind them. */
const madeOfRoads = (screen: Element) => ['road', 'modes'].includes(screen.getAttribute('data-scene') ?? '');

const pictures = (screen: Element) => [...screen.querySelectorAll<HTMLElement>('.key, .event-art, .shrine:is([data-scene="road"], [data-scene="modes"]) .offer full-painting')];
const words = (screen: Element) => madeOfRoads(screen)
  ? [...screen.querySelectorAll<HTMLElement>('.road-head, .shrine-cap > h2, .detail, .offer-text, .mode-pays, .mode .btn, .embers-purse, .run-actions, .shrine-party, .screen-menu, .screen-back')]
  : [...screen.children].filter((part): part is HTMLElement => part instanceof HTMLElement && !part.matches(PICTURE));

/** Where a screen's painting comes from. A title keeps several and shows one. */
const painting = (screen: Element | null) => {
  const key = screen?.querySelector<HTMLElement>('.key.on, .key');
  // A fork is made of its roads, not of what lies behind them.
  if (screen && madeOfRoads(screen)) return null;
  const path = key?.getAttribute('src');
  return path ? new URL(path, document.baseURI).href : null;
};

/** A picture of something on the page, down to the frame its canvases show. */
export function copyOf(live: HTMLElement): HTMLElement {
  const copy = live.cloneNode(true) as HTMLElement;
  const [from, to] = [live, copy].map((root) => [root, ...root.querySelectorAll<HTMLElement>('*')]);
  from.forEach((node, i) => {
    const twin = to[i];
    if (node instanceof HTMLCanvasElement && node.width && node.height) (twin as HTMLCanvasElement).getContext('2d')?.drawImage(node, 0, 0);
    if (twin instanceof HTMLImageElement) twin.decoding = 'sync';
    // A painting drifts slowly, and must leave from wherever it had drifted to.
    if (node.matches('.key')) {
      const { transform, opacity } = getComputedStyle(node);
      Object.assign(twin.style, { transform, opacity });
    }
  });
  return copy;
}

export function createTransitions(screens: HTMLElement, stageHost: HTMLElement, battleLayers: HTMLElement[]) {
  const holder = document.createElement('div');
  holder.className = 'passage';
  holder.setAttribute('aria-hidden', 'true');
  const shadow = holder.attachShadow({ mode: 'closed' });
  let ready = false;
  let origin = { x: 50, y: 50 };
  /** The control last pressed, by any means. */
  let pressed = { x: 50, y: 46, at: -Infinity };
  window.addEventListener('click', (e) => {
    const control = e.target instanceof Element ? e.target.closest('button') : null;
    if (!control) return;
    const box = control.getBoundingClientRect();
    pressed = { x: (100 * (box.left + box.width / 2)) / innerWidth, y: (100 * (box.top + box.height / 2)) / innerHeight, at: performance.now() };
  }, { capture: true });
  let running: Animation[] = [];
  let run = 0;

  function prepare() {
    if (ready) return;
    ready = true;
    stain();
    shadow.adoptedStyleSheets = [stillStyles()];
  }
  // Out of the way of the first paint, and before anyone can press anything.
  window.setTimeout(prepare, 200);

  // The road, card or word pressed is where the way opens.
  const aim = (x: number, y: number) => { origin = { x: (100 * x) / innerWidth, y: (100 * y) / innerHeight }; };

  function clear() {
    run += 1;
    for (const animation of running) animation.cancel();
    running = [];
    holder.remove();
    shadow.replaceChildren();
  }

  /** Copies what is on screen now. Call before the next screen is drawn, then `pass` once it is. */
  function hold(battlefield?: HTMLCanvasElement) {
    clear();
    prepare();
    const live = screens.querySelector<HTMLElement>(':scope > .screen');
    if (!live && !battlefield) return null;
    const chosen = live?.querySelector('.offer.sel, .offer-result');
    if (chosen) {
      const box = chosen.getBoundingClientRect();
      // Roads are entered at the vanishing point, a little above their middle.
      aim(box.left + box.width / 2, madeOfRoads(live!) ? innerHeight * 0.42 : box.top + box.height / 2);
    } else origin = performance.now() - pressed.at < 400 ? pressed : { x: 50, y: 46 };
    const sheet = document.createElement('div');
    sheet.id = 'ui-layer';
    sheet.className = 'passing';
    const from = live ? painting(live) : null;
    if (battlefield) {
      battlefield.className = 'passing-field';
      sheet.append(battlefield, ...battleLayers.map(copyOf));
    } else {
      const layer = document.createElement('div');
      layer.className = 'layer';
      layer.append(copyOf(live!));
      sheet.append(layer);
    }
    const scrolled = live ? [...live.querySelectorAll<HTMLElement>('*')].map((node) => node.scrollTop) : [];
    shadow.replaceChildren(sheet);
    // Over the screens, and under dialogs and the names of acts and bosses.
    screens.after(holder);
    if (scrolled.some(Boolean)) [...sheet.querySelectorAll<HTMLElement>('.layer > .screen *')].forEach((node, i) => { if (scrolled[i]) node.scrollTop = scrolled[i]; });
    return { sheet, from };
  }

  /** Moves from the copy to the screen now drawn. Resolves once nothing covers it. */
  async function pass(held: ReturnType<typeof hold>, kind: Passage, ready: Promise<unknown> = Promise.resolve()) {
    if (!held) return;
    const mine = run;
    const { sheet } = held;
    const next = screens.querySelector<HTMLElement>(':scope > .screen');
    const move = (node: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
      const animation = node.animate(frames, { fill: 'both', ...options });
      running.push(animation);
      return animation;
    };
    const old = sheet.querySelector<HTMLElement>('.layer > .screen');
    const oldWords = old ? words(old) : [...sheet.children].slice(1);

    if (reducedMotion()) {
      const fade = move(sheet, [{ opacity: 1 }, { opacity: 0 }], { duration: 180 });
      await fade.finished.catch(() => undefined);
      if (mine === run) clear();
      return;
    }

    // The words go first, so the picture is alone by the time it moves.
    for (const part of oldWords) move(part, [{ opacity: getComputedStyle(part).opacity }, { opacity: 0 }], { duration: kind === 'end' ? 320 : 150, easing: 'ease-out' });
    const place = next ? painting(next) : null;
    const arrival: Promise<unknown>[] = [ready];
    if (place) {
      const image = new Image();
      image.src = place;
      arrival.push(image.decode().catch(() => undefined));
    }
    if (next) {
      for (const fp of next.querySelectorAll<HTMLElementTagNameMap['full-painting']>('full-painting')) {
        if (fp.shown) arrival.push(fp.shown);
      }
    }
    const nextWords = next ? words(next) : battleLayers;
    const hush = nextWords.map((part) => move(part, [{ opacity: 0 }, { opacity: 0 }], { duration: 10_000 }));
    await Promise.race([Promise.all(arrival), new Promise((done) => window.setTimeout(done, PATIENCE))]);
    if (mine !== run) return;

    const duration = LENGTH[kind];
    // A road is entered where it leads. From a button the picture is still entered near its middle.
    const lean = old && madeOfRoads(old) ? 1 : 0.35;
    sheet.style.transformOrigin = `${50 + (origin.x - 50) * lean}% ${46 + (origin.y - 46) * lean}%`;
    const leaving = kind === 'same'
      ? move(sheet, [{ opacity: 1 }, { opacity: 0 }], { duration, easing: 'ease-in-out' })
      : kind === 'back'
        ? move(sheet, [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 1.05 }], { duration: duration * 0.7, easing: 'ease-in-out' })
        : kind === 'end'
          ? move(sheet, [{ opacity: 1, filter: 'saturate(1) brightness(1)' }, { opacity: 1, filter: 'saturate(.25) brightness(.4)', offset: 0.45 }, { opacity: 0, filter: 'saturate(0) brightness(.12)' }], { duration, easing: 'ease-in-out' })
          : move(sheet, [{ scale: 1, opacity: 1 }, { opacity: 1, offset: 0.8 }, { scale: 1.42, opacity: 0 }], { duration, easing: DEPART });
    if (kind === 'forward') {
      // The way opens from the point walked toward: everything outside the stain is still the old place.
      spread(sheet, origin, stain(), (frames, options) => move(sheet, frames, options), { duration: duration * 0.95 });
    }

    // The place ahead is already moving as it appears, and comes to rest.
    const scale = { forward: 1.14, back: 1.07, same: 1, end: 1.05 }[kind];
    const settle = { duration: duration * (kind === 'end' ? 1.3 : 1.25), delay: kind === 'end' ? duration * 0.4 : 0, easing: REST };
    if (scale !== 1) {
      for (const picture of next ? pictures(next) : [stageHost, battleLayers[1]]) move(picture, [{ scale }, { scale: 1 }], settle);
    }
    // A cancelled animation never finishes, so the clean-up below must not wait for one.
    for (const still of hush) still.cancel();
    running = running.filter((animation) => !hush.includes(animation));
    const pause = { forward: 0.46, back: 0.28, same: 0.3, end: 0.68 }[kind] * duration;
    for (const part of nextWords) {
      const cast = [...part.querySelectorAll(CAST)];
      if (cast.length) move(part, [{ opacity: 0 }, {}], { duration: 200, delay: pause, easing: 'ease-out', fill: 'backwards' });
      // Each group starts together: the ribbon does not keep the medallions waiting.
      const queues = new Map<Element | null, number>();
      for (const one of cast.length ? cast : [part]) {
        const i = queues.get(one.parentElement) ?? 0;
        queues.set(one.parentElement, i + 1);
        const turn = { delay: pause + Math.min(i, QUEUE) * BEAT, fill: 'backwards' } as const;
        move(one, [{ opacity: 0 }, {}], { duration: 340, easing: 'ease-out', ...turn });
        // Added to wherever a part already stands, so nothing placed by its own translate jumps.
        move(one, [{ translate: '0 14px' }, { translate: '0 0' }], { duration: 560, easing: REST, composite: 'add', ...turn });
      }
      // Its own entrance waits until it can be seen.
      for (const entrance of part.getAnimations({ subtree: true })) {
        if (entrance instanceof CSSAnimation && entrance.timeline instanceof DocumentTimeline && entrance.effect?.getComputedTiming().iterations !== Infinity) entrance.currentTime = -pause;
      }
    }
    await leaving.finished.catch(() => undefined);
    if (mine !== run) return;
    holder.remove();
    shadow.replaceChildren();
    // Nothing is left holding a style once everything is at rest.
    void Promise.all(running.map((animation) => animation.finished)).then(() => { if (mine === run) clear(); }, () => undefined);
  }

  /** Changes page in place. */
  function turn(draw: () => void) {
    const held = hold();
    draw();
    void pass(held, 'back');
  }

  return { hold, pass, turn, painting: () => painting(screens.querySelector(':scope > .screen')) };
}
