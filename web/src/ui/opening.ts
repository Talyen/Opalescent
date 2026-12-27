// Visual opening beats: zero prose slideshows, zero cutscenes.
// 1. chooseMorrowLook: on a new player's first Play, both looks of Morrow stand on the road. Picking one walks straight into battle.
// 2. playPartnerRift: after the first skirmish, the opal rift tears open on the battlefield to reveal the first companion.
import { sound } from '../audio';
import { heroArt, type HeroId, makeHero, painting } from '../content';
import { FIRST_GROUND } from '../engine';
import { type Look, LOOKS, morrowArt, setLook } from '../look';
import type { SaveState } from '../progression';
import { reducedMotion } from '../settings';
import { openDialog } from './dialogs';
import { heroFigure } from './heroFigure';
import { openRift, type Rift } from './summonRift';

/** How long the one not chosen takes to fade before the battle begins. */
const CHOSEN_MS = 520;
/** Longer than a summon waits, because this is the first cut anyone makes. */
const PATIENCE = 7;
/** Presses this soon after something appears were meant for what came before. */
const SETTLE_MS = 280;

let playing = false;

/** Both looks of Morrow stand silently on the road. Choosing one begins the first descent at once. */
export function chooseMorrowLook(save: SaveState, done: () => void, cancel?: () => void) {
  if (playing) return;
  playing = true;
  for (const path of [FIRST_GROUND, ...LOOKS.map((as) => morrowArt(as).spritePath)]) new Image().src = path;
  const shown = performance.now();
  let finished = false;

  const close = (picked: boolean) => {
    if (finished) return;
    finished = true;
    playing = false;
    dialog.close();
    if (picked) done();
    else cancel?.();
  };

  const dialog = openDialog({
    label: 'Choose how you look',
    back: () => { sound.playModalClose(); close(false); return true; },
    onClose: () => { playing = false; },
    html: `<section class="summoning opening-story wake-road">
      <div class="story-scenes" aria-hidden="true">${painting(FIRST_GROUND, 'story-scene')}</div>
      <div class="wake-name z"><h2>Morrow</h2><span>Choose your appearance. You can change it later.</span></div>
      <div class="story-selves wake-selves z" role="group" aria-label="Choose how you look">
        ${LOOKS.map((as) => `<button type="button" data-look="${as}" aria-label="${as === 'woman' ? 'A woman' : 'A man'} with a mended opal sword">${heroFigure(morrowArt(as).spritePath)}</button>`).join('')}
      </div>
    </section>`
  });

  const selves = dialog.wrap.querySelector<HTMLElement>('.story-selves')!;
  selves.querySelector<HTMLElement>(`[data-look="${save.look}"]`)?.focus({ preventScroll: true });

  const pick = (as: Look) => {
    if (selves.classList.contains('chosen')) return;
    save.look = as;
    setLook(as);
    sound.playDepart();
    selves.classList.add('chosen');
    selves.querySelector(`[data-look="${as}"]`)!.classList.add('sel');
    window.setTimeout(() => close(true), reducedMotion() ? 0 : CHOSEN_MS);
  };

  dialog.wrap.addEventListener('click', (e) => {
    if (performance.now() - shown <= SETTLE_MS) return;
    const self = (e.target as Element).closest<HTMLElement>('[data-look]');
    if (self) pick(self.dataset.look as Look);
  });
}

/** Cuts the dark open after the first skirmish so a companion steps out onto the road. */
export function playPartnerRift(heroId: HeroId, done: () => void) {
  if (playing) return;
  playing = true;
  const hero = makeHero(heroId, 0);
  new Image().src = heroArt(heroId);
  let rift: Rift | undefined;
  let cutting = false;
  let revealed = false;
  let shown = performance.now();
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    playing = false;
    sound.playModalClose();
    dialog.close();
    done();
  };

  const dialog = openDialog({
    label: hero.name,
    back: () => { finish(); return true; },
    onClose: () => { playing = false; rift?.stop(); sound.endSummon(); },
    html: `<section class="summoning opening-story partner-rift">
      <div class="reveal of-hero" hidden>
        ${painting(heroArt(heroId), 'reveal-art')}
        <div class="reveal-words z"><h2>${hero.name}</h2><p>${hero.title}</p><small>Joins You</small>
          <div class="partner-words">“Three shards, Morrow. Let’s get the first one back.”</div>
          <div class="partner-link">Vespera inflicts Bleed. Morrow’s Prism detonates it.</div></div>
      </div>
      <canvas aria-hidden="true"></canvas>
      <div class="rift-invite z">Cut the seam</div>
      <footer class="z"><button type="button" class="btn" id="story-next" hidden>Continue</button></footer>
    </section>`
  });

  const { wrap } = dialog;
  const section = wrap.querySelector<HTMLElement>('.opening-story')!;
  const reveal = wrap.querySelector<HTMLElement>('.reveal')!;
  const nextKey = wrap.querySelector<HTMLButtonElement>('#story-next')!;

  const invite = section.querySelector<HTMLElement>('.rift-invite')!;
  section.addEventListener('pointermove', e => {
    if (!cutting || reducedMotion()) return;
    invite.style.translate = `${(e.clientX / innerWidth - .5) * 40}px 0`;
  });
  function meet() {
    invite.remove();
    cutting = false;
    revealed = true;
    rift?.halt();
    section.classList.remove('gathering', 'opening');
    section.classList.add('torn');
    reveal.hidden = false;
    shown = performance.now();
    window.setTimeout(() => {
      if (!finished) {
        nextKey.hidden = false;
        nextKey.focus({ preventScroll: true });
      }
    }, SETTLE_MS + 1);
  }

  if (!reducedMotion()) {
    rift = openRift(wrap.querySelector<HTMLCanvasElement>('canvas')!, {
      hear: (cue, rate) => sound.playSummon(cue, rate),
      covered: () => { reveal.hidden = false; section.classList.add('gathering'); },
      opening: () => { invite.remove(); section.classList.add('opening'); },
      done: meet
    });
  }
  if (!rift) {
    sound.playSummon('reveal');
    meet();
  } else {
    cutting = true;
    rift.begin([{ hero: true }], PATIENCE);
  }

  section.tabIndex = -1;
  if (cutting) section.focus({ preventScroll: true });
  section.addEventListener('keydown', e => {
    if (!cutting || e.repeat || !['Enter', ' '].includes(e.key)) return;
    e.preventDefault();
    section.click();
  });
  let from: [number, number] | undefined;
  section.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; });
  section.addEventListener('click', (e) => {
    if (cutting) {
      const keyed = e.detail === 0;
      const middle: [number, number] = [innerWidth / 2, innerHeight / 2];
      const [x, y] = keyed ? middle : from ?? middle;
      rift!.press(x, y, ...(keyed ? middle : [e.clientX, e.clientY] as [number, number]));
      return;
    }
    if (revealed && performance.now() - shown > SETTLE_MS) finish();
  });
}
