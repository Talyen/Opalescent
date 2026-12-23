// The story opening: a few paintings with a line each, ending on the player's first cut. It plays once, before the
// first run, and can be watched again from Settings.
import { sound } from '../audio';
import { heroArt, type HeroId, makeHero, paintingStyle } from '../content';
import { PLACES } from '../discoveries';
import { reducedMotion } from '../settings';
import { openDialog } from './dialogs';
import { openRift, type Rift } from './summonRift';

/** The first hero cut free, who also opens the title. */
const FIRST: HeroId = 'hero_crimson';
const WELCOME = 'You cut very neatly. Come, the others are waiting.';

/** The last scene before the cut is the player's own. Give it their painting once the main character is chosen. */
const SCENES: readonly { art: string; words: string }[] = [
  { art: 'assets/bg/bg_widows_haven.webp', words: 'One opal lit the whole world.' },
  { art: 'assets/bg/bg_ash_toll.webp', words: 'Then it broke, and the dark took everyone who had lived by its light.' },
  { art: 'assets/bg/bg_moonwake_pass.webp', words: 'Its keepers still walk the road. They have forgotten what they were keeping.' },
  { art: PLACES.camp, words: 'You woke on that road with no name and a splinter of opal in your hand.' }
];
const CUT = 'The splinter cuts the dark.';
/** Longer than a summon waits, because this is the first cut anyone makes. */
const PATIENCE = 8;
/** Presses this soon after something appears were meant for what came before. */
const SETTLE_MS = 350;

export function playOpening(done: () => void) {
  const hero = makeHero(FIRST, 0);
  for (const path of [...SCENES.map((s) => s.art), heroArt(FIRST)]) new Image().src = path;
  let at = -1;
  let shown = 0;
  let rift: Rift | undefined;
  let cutting = false;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    dialog.close();
    done();
  };
  const dialog = openDialog({
    label: 'Opening',
    back: () => { finish(); return true; },
    onClose: () => rift?.stop(),
    html: `<section class="summoning opening-story">
      <div class="story-scenes" aria-hidden="true"></div>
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
    if (performance.now() - shown > SETTLE_MS) next();
  });
  next();
}
