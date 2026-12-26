// The loading screen, from its first light to the title. The wordmark in index.html fills with opal as the game gets
// ready. Then the dark around it opens onto the painting and the same wordmark comes to rest where the title keeps it.
// Nothing waits for this: the title takes input from the moment the game is ready.
import { reducedMotion } from '../settings';
import { REST, spread, stain } from './transitions';

/** How far the light has moved, as a share of its own width: hidden, then past the last letter (index.html). */
const HIDDEN = -0.625;
const FULL = 0.15;
/** The most the dark waits for the title's painting once everything else is ready. */
const PATIENCE = 4000;
const LANDING = 1150;
const GLIDE = 'cubic-bezier(.62, .02, .12, 1)';

export function createCurtain(curtain = document.getElementById('preparing')) {
  const lights = [...curtain?.querySelectorAll<HTMLElement>('.light') ?? []];
  let running: Animation[] = [];
  let over = !curtain;

  const play = (node: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
    const animation = node.animate(frames, { fill: 'both', ...options });
    running.push(animation);
    return animation;
  };

  /** Carries the light on from wherever it now stands. It never goes back. */
  function light(share: number, duration: number, easing = 'cubic-bezier(.3, .4, .3, 1)'): Promise<unknown> {
    if (over || reducedMotion() || !lights.length) return Promise.resolve();
    const now = new DOMMatrix(getComputedStyle(lights[0]).transform).m41 / lights[0].offsetWidth;
    const from = Number.isFinite(now) ? now : HIDDEN;
    const to = Math.max(from, HIDDEN + (FULL - HIDDEN) * share);
    const at = (x: number) => ({ transform: `translateX(${(100 * x).toFixed(3)}%)` });
    return Promise.all(lights.flatMap((window) => [
      play(window, [at(from), at(to)], { duration, easing }).finished,
      play(window.firstElementChild!, [at(-from), at(-to)], { duration, easing }).finished
    ])).catch(() => undefined);
  }

  /** Gone at once, leaving the title as it stands at rest. */
  function drop() {
    if (over) return;
    over = true;
    removeEventListener('pointerdown', skip, true);
    removeEventListener('keydown', skip, true);
    for (const animation of running) animation.cancel();
    running = [];
    curtain!.remove();
  }

  /** Whoever already knows what to press sees the title now. */
  function skip() {
    if (over) return;
    const veil = curtain!;
    const { opacity } = getComputedStyle(veil);
    // The veil outlives the rest by a moment, so skipping never blinks.
    over = true;
    removeEventListener('pointerdown', skip, true);
    removeEventListener('keydown', skip, true);
    for (const animation of running) if (!veil.contains((animation.effect as KeyframeEffect).target)) animation.cancel();
    running = [];
    veil.animate([{ opacity }, { opacity: 0 }], { duration: 160, fill: 'both' }).finished.finally(() => veil.remove());
  }

  /** Opens onto whatever is drawn behind. Only the title has a place for the wordmark. */
  async function lift(title: HTMLElement | null) {
    if (over || !curtain) return;
    addEventListener('pointerdown', skip, true);
    addEventListener('keydown', skip, true);
    const picture = title?.querySelector<HTMLElementTagNameMap['full-painting']>('full-painting.key');
    if (reducedMotion() || !title) {
      await Promise.race([picture?.shown, new Promise((done) => window.setTimeout(done, PATIENCE))]);
      if (over) return;
      await play(curtain, [{ opacity: 1 }, { opacity: 0 }], { duration: reducedMotion() ? 180 : 420, easing: 'ease-in-out' }).finished.catch(() => undefined);
      drop();
      return;
    }

    const h1 = title.querySelector<HTMLElement>('h1')!;
    const rest = [...title.querySelectorAll<HTMLElement>('.actions > *, .title-run, .screen-menu')];
    // Held out of sight until their turn. They can still be pressed.
    const held = [h1, ...rest].map((part) => play(part, [{ opacity: 0 }, { opacity: 0 }], { duration: 60_000 }));
    await Promise.all([
      light(1, 620),
      Promise.race([picture?.shown, new Promise((done) => window.setTimeout(done, PATIENCE))])
    ]);
    if (over) return;

    const mark = curtain.querySelector<HTMLElement>('.mark')!;
    const from = mark.getBoundingClientRect();
    const ink = curtain.querySelector<HTMLElement>('.ink')!;
    spread(ink, { x: (100 * (from.left + from.width / 2)) / innerWidth, y: (100 * (from.top + from.height * 0.6)) / innerHeight }, stain(),
      (frames, options) => play(ink, frames, options), { duration: 1250 });
    if (picture) play(picture, [{ scale: 1.16 }, { scale: 1 }], { duration: 1900, easing: REST });

    // Both are cut from one typeface, so the em boxes lie over each other once the first letters do.
    mark.classList.add('over');
    play(mark, [{}, { opacity: 0 }], { duration: 500, pseudoElement: '::before' });
    const words = document.createRange();
    words.selectNodeContents(h1);
    const to = words.getBoundingClientRect();
    const scale = to.height / from.height;
    const landed = play(mark, [{ transform: 'none' }, { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${scale})` }],
      { duration: LANDING, delay: 140, easing: GLIDE });
    rest.forEach((part, i) => {
      held[i + 1].cancel();
      play(part, [{ opacity: 0 }, { opacity: 1 }], { duration: 460, delay: 860 + i * 60, easing: 'ease-out' });
      play(part, [{ translate: '0 14px' }, { translate: '0 0' }], { duration: 640, delay: 860 + i * 60, easing: REST, composite: 'add' });
    });
    await landed.finished.catch(() => undefined);
    if (over) return;
    held[0].cancel();
    await play(h1, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'linear' }).finished.catch(() => undefined);
    if (over) return;
    await play(mark, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'linear' }).finished.catch(() => undefined);
    // A cancelled animation never finishes, so only those still playing are waited for.
    await Promise.all(running.filter(({ playState }) => playState !== 'idle').map((animation) => animation.finished)).catch(() => undefined);
    drop();
  }

  return {
    /** Moves the light on as each of these is done. */
    follow(work: readonly Promise<unknown>[]) {
      // The stylesheet's own slow climb gives way to what is really known.
      let done = 0;
      for (const part of work) void part.then(() => { done += 1; void light(0.3 + (0.6 * done) / work.length, 900); }, () => undefined);
    },
    lift,
    drop
  };
}
