// The story opening: a few paintings with a line each, ending on the player's first cut. It plays once, before the
// first run, and can be watched again from Settings. The player chooses how Morrow, their own hero, looks on the way.
import { sound } from '../audio';
import { heroArt, type HeroId, makeHero, paintingStyle } from '../content';
import { type Look, LOOKS, morrowArt, setLook } from '../look';
import type { SaveState } from '../progression';
import { reducedMotion } from '../settings';
import { openDialog } from './dialogs';
import { heroFigure } from './heroFigure';
import { openRift, type Rift } from './summonRift';

/** The first hero cut free, who also opens the title. */
const FIRST: HeroId = 'hero_crimson';
const WELCOME = 'You cut very neatly. Come, the others are waiting.';

/** The last scene before the cut is the player's own, and waits for them to choose who woke. */
const SCENES: readonly { art: string; words: string }[] = [
  { art: 'assets/bg/bg_widows_haven.webp', words: 'One opal lit the whole world.' },
  { art: 'assets/bg/bg_ash_toll.webp', words: 'Then it broke, and the dark took everyone who had lived by its light.' },
  { art: 'assets/bg/bg_moonwake_pass.webp', words: 'Its keepers still walk the road. They have forgotten what they were keeping.' },
  { art: 'assets/bg/bg_saffron_downs.webp', words: 'You woke on that road with no name and a splinter of opal in your hand.' }
];
const CUT = 'The splinter cuts the dark.';
/** How long the one not chosen takes to fade. */
const CHOSEN_MS = 620;
/** Longer than a summon waits, because this is the first cut anyone makes. */
const PATIENCE = 8;
/** Presses this soon after something appears were meant for what came before. */
const SETTLE_MS = 350;

let playing = false;

export function playOpening(save: SaveState, done: () => void) {
  if (playing) return;
  playing = true;
  const hero = makeHero(FIRST, 0);
  for (const path of [...SCENES.map((s) => s.art), ...LOOKS.map((as) => morrowArt(as).spritePath), heroArt(FIRST)]) new Image().src = path;
  let at = -1;
  let shown = 0;
  let rift: Rift | undefined;
  let cutting = false;
  let choosing = false;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    playing = false;
    dialog.close();
    done();
  };
  const dialog = openDialog({
    label: 'Opening',
    back: () => { finish(); return true; },
    onClose: () => { playing = false; rift?.stop(); },
    html: `<section class="summoning opening-story">
      <div class="story-scenes" aria-hidden="true"></div>
      <div class="story-selves z" role="group" aria-label="Choose how you look" hidden>
        ${LOOKS.map((as) => `<button type="button" data-look="${as}" aria-label="${as === 'woman' ? 'A woman' : 'A man'} with a mended opal sword">${heroFigure(morrowArt(as).spritePath)}</button>`).join('')}
      </div>
      <div class="reveal of-hero" hidden></div>
      <canvas aria-hidden="true"></canvas>
      <p class="story-words z" aria-live="polite"></p>
      <footer class="z"><button type="button" class="btn" id="story-next" data-autofocus>Continue</button><button type="button" class="btn-quiet" id="story-skip">Skip</button></footer>
    </section>`
  });
  const { wrap } = dialog;
  const part = <T extends HTMLElement>(selector: string) => wrap.querySelector<T>(selector)!;
  const section = part('.opening-story');
  const scenes = part('.story-scenes');
  const reveal = part('.reveal');
  const words = part('.story-words');
  const selves = part('.story-selves');
  const nextKey = part<HTMLButtonElement>('#story-next');
  const skipKey = part<HTMLButtonElement>('#story-skip');

  function say(text: string) {
    words.innerHTML = `<span>${text}</span>`;
    shown = performance.now();
  }

  /** The first hero steps out of the dark. The next press goes to the others. */
  function meet() {
    cutting = false;
    rift?.halt();
    section.classList.remove('gathering', 'opening');
    section.classList.add('torn');
    words.textContent = '';
    reveal.hidden = false;
    skipKey.hidden = true;
    shown = performance.now();
    wrap.setAttribute('aria-label', hero.name);
    nextKey.focus({ preventScroll: true });
  }

  function cut() {
    reveal.innerHTML = `<div class="reveal-art" style="${paintingStyle(heroArt(FIRST))}"></div>
      <div class="reveal-words z"><h2>${hero.name}</h2><p>${hero.title}</p><p class="story-quote">“${WELCOME}”</p></div>`;
    if (!reducedMotion()) {
      rift = openRift(part<HTMLCanvasElement>('canvas'), {
        hear: (cue, rate) => sound.playSummon(cue, rate),
        covered: () => { reveal.hidden = false; scenes.replaceChildren(); section.classList.add('gathering'); },
        opening: () => { words.textContent = ''; section.classList.add('opening'); },
        done: meet
      });
    }
    if (!rift) { sound.playSummon('reveal'); scenes.replaceChildren(); meet(); return; }
    cutting = true;
    say(CUT);
    rift.begin([{ hero: true }], PATIENCE);
  }

  /** Both stand in the road until the player says which of them woke. */
  function choose() {
    choosing = true;
    selves.hidden = false;
    nextKey.hidden = true;
    selves.querySelector<HTMLElement>(`[data-look="${save.look}"]`)!.focus({ preventScroll: true });
  }

  function chose(as: Look) {
    if (selves.classList.contains('chosen')) return;
    save.look = as;
    setLook(as);
    sound.playConfirm();
    selves.classList.add('chosen');
    selves.querySelector(`[data-look="${as}"]`)!.classList.add('sel');
    window.setTimeout(() => {
      if (finished) return;
      choosing = false;
      selves.hidden = true;
      nextKey.hidden = false;
      nextKey.focus({ preventScroll: true });
      next();
    }, reducedMotion() ? 0 : CHOSEN_MS);
  }

  function next() {
    at += 1;
    if (at > SCENES.length) { finish(); return; }
    if (at) sound.playTab();
    if (at === SCENES.length) { cut(); return; }
    const scene = document.createElement('div');
    scene.style.cssText = paintingStyle(SCENES[at].art);
    scenes.append(scene);
    // The last painting stays beneath until the new one has covered it.
    while (scenes.children.length > 2) scenes.firstChild!.remove();
    say(SCENES[at].words);
    if (at === SCENES.length - 1) choose();
  }

  let from: [number, number] | undefined;
  section.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; });
  section.addEventListener('click', (e) => {
    if ((e.target as Element).closest('#story-skip')) { sound.playModalClose(); finish(); return; }
    if (cutting) {
      const keyed = e.detail === 0;
      const middle: [number, number] = [innerWidth / 2, innerHeight / 2];
      const [x, y] = keyed ? middle : from ?? middle;
      if (rift!.press(x, y, ...(keyed ? middle : [e.clientX, e.clientY] as [number, number]))) words.textContent = '';
      return;
    }
    const settled = performance.now() - shown > SETTLE_MS;
    if (choosing) {
      const self = (e.target as Element).closest<HTMLElement>('[data-look]');
      if (self && settled) chose(self.dataset.look as Look);
      return;
    }
    if (settled) next();
  });
  next();
}
