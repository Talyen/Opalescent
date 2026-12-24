// The story, told at both ends of the road: a few paintings with a line each, then a cut that shows a hero.
// The opening plays before the first run, where the player chooses how Morrow, their own hero, looks. The ending plays
// after the first full win and walks back through the same paintings to Morrow. Settings can play both again.
import { sound } from '../audio';
import { heroArt, type HeroId, MAIN_HERO, makeHero, paintingStyle } from '../content';
import { type Look, LOOKS, morrowArt, setLook } from '../look';
import type { SaveState } from '../progression';
import { reducedMotion } from '../settings';
import { openDialog } from './dialogs';
import { heroFigure } from './heroFigure';
import { openRift, type Rift } from './summonRift';

interface Tale {
  label: string;
  scenes: readonly { art: string; words: string }[];
  /** The last scene waits for the player to choose who woke. */
  choose?: boolean;
  /** Said over the dark, before the cut. */
  cut: string;
  /** Who the cut shows, and the words beside them. */
  hero: HeroId;
  last: string;
}

/** Vespera is the first hero cut free, and also opens the title. */
const OPENING: Tale = {
  label: 'Opening', choose: true, hero: 'hero_crimson', cut: 'The splinter cuts the dark.',
  last: '<p class="story-quote">“You cut very neatly. Come, the others are waiting.”</p>',
  scenes: [
    { art: 'assets/bg/bg_widows_haven.webp', words: 'One opal lit the whole world.' },
    { art: 'assets/bg/bg_ash_toll.webp', words: 'Then it broke, and the dark took everyone who had lived by its light.' },
    { art: 'assets/bg/bg_moonwake_pass.webp', words: 'Its keepers still walk the road. They have forgotten what they were keeping.' },
    { art: 'assets/bg/bg_saffron_downs.webp', words: 'You woke on that road with no name and a splinter of opal in your hand.' }
  ]
};

/** The opening's paintings in reverse, from the keepers back to the light. */
const ENDING: Tale = {
  label: 'Ending', hero: MAIN_HERO, cut: 'It cuts deeper now.',
  last: '<p class="story-quote">One shard is home. The others are still out on the road.</p>',
  scenes: [
    { art: 'assets/bg/bg_moonwake_pass.webp', words: 'The Seraph falls, and remembers what it was keeping.' },
    { art: 'assets/bg/bg_ash_toll.webp', words: 'Beneath the gold lies a shard of the opal, still warm.' },
    { art: 'assets/bg/bg_widows_haven.webp', words: 'You set your splinter against it. They fit, and for one night there is light.' }
  ]
};
/** How long the one not chosen takes to fade. */
const CHOSEN_MS = 620;
/** Longer than a summon waits, because this is the first cut anyone makes. */
const PATIENCE = 8;
/** Presses this soon after something appears were meant for what came before. */
const SETTLE_MS = 350;

let playing = false;

export const playOpening = (save: SaveState, done: () => void) => tell(OPENING, save, done);
/** Until the sword has opened its road, the ending points to it. */
const SWORD = '<p class="story-quote">One shard is home. The Champion’s sword still lies on the road, and points to the next.</p>';
export const playEnding = (save: SaveState, done: () => void) => tell(save.deepsOpen.length ? ENDING : { ...ENDING, last: SWORD }, save, done);

function tell({ label, scenes: paintings, choose: chooses, cut: cutWords, hero: shows, last }: Tale, save: SaveState, done: () => void) {
  if (playing) return;
  playing = true;
  const hero = makeHero(shows, 0);
  for (const path of [...paintings.map((s) => s.art), ...(chooses ? LOOKS.map((as) => morrowArt(as).spritePath) : []), heroArt(shows)]) new Image().src = path;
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
    label,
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
      <footer class="z"><button type="button" class="btn" id="story-next" data-autofocus>Continue</button><button type="button" class="btn btn-quiet" id="story-skip">Skip</button></footer>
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
    reveal.innerHTML = `<div class="reveal-art" style="${paintingStyle(heroArt(shows))}"></div>
      <div class="reveal-words z"><h2>${hero.name}</h2><p>${hero.title}</p>${last}</div>`;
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
    say(cutWords);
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
    if (at > paintings.length) { finish(); return; }
    if (at) sound.playTab();
    if (at === paintings.length) { cut(); return; }
    const scene = document.createElement('div');
    scene.style.cssText = paintingStyle(paintings[at].art);
    scenes.append(scene);
    // The last painting stays beneath until the new one has covered it.
    while (scenes.children.length > 2) scenes.firstChild!.remove();
    say(paintings[at].words);
    if (chooses && at === paintings.length - 1) choose();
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
