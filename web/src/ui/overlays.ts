// Cinematic overlays: Ultimate cut-in, the Resolve verdict over its hero and the boss phase banner.
import { sound } from '../audio';
import { reducedMotion } from '../settings';
import { NATURES, outcomes, resolveArt } from '../afflictions';
import type { HeroId } from '../content';
import { resolveReveal } from './resolveReveal';
import type { BattleStage } from '../BattleStage';
import { type CombatEngine, SANITY_LUCID } from '../engine';
import { painting, small } from '../content';
import { curioArt } from '../rewards';
import { cap, el } from './dom';

const MINOR_WORDS = new Set(['of', 'the', 'a', 'an', 'and', 'in']);
/** Banner titles are names, such as The Last Champion or Choir Ascendant: capitalize each word but the minor ones. */
const titleCase = (text: string) =>
  text.toLowerCase().split(' ').map((w, i) => (i > 0 && MINOR_WORDS.has(w) ? w : cap(w))).join(' ');

export function createOverlays(engine: CombatEngine, stage: BattleStage, layer: HTMLElement) {
  let ultShown = false;
  let spoken: unknown = null;
  let shownResolve: CombatEngine['activeResolveEvent'] = null;
  let warmed = false;
  let phaseFor: unknown = null;
  let curiosFor = engine.latestCurios;

  /** A curio that has just acted shows its picture for a moment. The rest of the time nothing says it is there. */
  function flashCurios() {
    const latest = engine.latestCurios;
    if (latest === curiosFor) return;
    curiosFor = latest;
    if (engine.screen !== 'battle' || !latest) return;
    layer.querySelector('.curio-flash')?.remove();
    const flash = el('div', 'curio-flash z', engine.curios.filter((c) => latest.ids.includes(c.id)).map((c) => `<img src="${small(curioArt(c.id))}" alt="${c.name}"/>`).join(''));
    layer.append(flash);
    window.setTimeout(() => flash.remove(), 1300);
  }

  const dismissOverlay = (selector: string) => {
    const reduced = reducedMotion();
    for (const n of layer.querySelectorAll<HTMLElement>(selector)) {
      if (reduced || n.classList.contains('leaving')) {
        n.remove();
      } else {
        n.classList.add('leaving');
        window.setTimeout(() => n.remove(), 190);
      }
    }
  };

  return function render() {
    flashCurios();
    const ult = engine.activeUltimateBanner;
    if (ult && !ultShown) {
      ultShown = true;
      for (const n of layer.querySelectorAll('.ult')) n.remove();
      layer.appendChild(ultimateBanner(ult.artPath, ult.abilityName));
    } else if (!ult && ultShown) {
      ultShown = false;
      dismissOverlay('.ult');
    }
    const res = engine.activeResolveEvent;
    const line = engine.screen === 'battle' ? engine.speech : null;
    if (line !== spoken || ult || res || engine.activePhaseBanner || engine.inspectedUnitId) {
      spoken = line;
      layer.querySelector('.speech-at')?.remove();
      if (line && !ult && !res && !engine.activePhaseBanner && !engine.inspectedUnitId) {
        const anchor = el('div', 'anchor speech-at');
        const quote = el('div', 'z utterance');
        quote.textContent = `“${line.text}”`;
        quote.setAttribute('role', 'status');
        quote.setAttribute('aria-label', line.name);
        anchor.append(quote);
        layer.append(anchor);
        window.setTimeout(() => anchor.remove(), 2650);
        const follow = () => {
          if (!anchor.isConnected) return;
          const at = stage.unitAnchor(line.hero, 120);
          if (at) {
            const box = quote.getBoundingClientRect();
            const margin = box.width / 2 + 8;
            anchor.style.left = `${Math.min(innerWidth - margin, Math.max(margin, at.x))}px`;
            anchor.style.top = `${Math.max(box.height + 8, at.artTop - 14)}px`;
          }
          requestAnimationFrame(follow);
        };
        follow();
      }
    }
    // Warm only once a check is plausible. Keep the opening battle load small.
    if (!warmed && engine.screen === 'battle' && engine.heroes.some(h => h.sanity < SANITY_LUCID)) {
      warmed = true;
      for (const id of new Set(engine.heroes.flatMap((h) => Object.values(NATURES[h.id as HeroId])))) {
        const image = new Image();
        image.fetchPriority = 'low';
        image.src = resolveArt(id);
      }
    }
    if (res !== shownResolve) {
      shownResolve = res;
      const previous = layer.querySelector('.resolve');
      if (res) {
        previous?.remove();
        const hero = engine.heroes.find(h => h.id === res.heroId);
        const outcome = outcomes.find(o => o.id === res.outcomeId)!;
        const reveal = resolveReveal(outcome, hero?.name, res.subtitle);
        layer.append(reveal);
        const follow = () => {
          if (!reveal.isConnected || engine.activeResolveEvent !== res) return;
          const at = stage.unitAnchor(res.heroId);
          if (at) {
            reveal.style.setProperty('--hero-x', `${at.x}px`);
            reveal.style.setProperty('--hero-y', `${(at.headY + at.y) / 2}px`);
            reveal.style.setProperty('--hero-size', `${Math.max(1, at.y - at.headY)}px`);
          }
          requestAnimationFrame(follow);
        };
        follow();
      } else if (engine.screen === 'battle') dismissOverlay('.resolve');
      else previous?.remove();
    }
    const ph = engine.activePhaseBanner;
    if (ph !== phaseFor) {
      phaseFor = ph;
      if (!ph) {
        dismissOverlay('.phase-veil');
      } else {
        for (const n of layer.querySelectorAll('.phase-veil')) n.remove();
        sound.playBoss();
        // The world darkens around the words, so they read on any part of the scene.
        layer.appendChild(
          el('div', 'phase-veil', `<div class="phase z"><div class="k">${ph.bossName}</div><h2>${titleCase(ph.title)}</h2><p>${ph.subtitle}</p></div>`)
        );
      }
    }
  };
}

export function ultimateBanner(path: string, name: string) {
  return el('div', 'ult',
    `${painting(path, 'art')}<div class="bt"></div><div class="bb"></div><div class="nm">${name}</div>`);
}
