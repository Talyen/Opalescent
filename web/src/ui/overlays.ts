// Cinematic overlays: Ultimate cut-in, the Resolve verdict over its hero and the boss phase banner.
import type { BattleStage } from '../BattleStage';
import type { CombatEngine } from '../engine';
import { cap, el } from './dom';

const MINOR_WORDS = new Set(['of', 'the', 'a', 'an', 'and', 'in']);
/** Banner titles are names, such as The Last Champion or Choir Unbound: capitalize each word but the minor ones. */
const titleCase = (text: string) =>
  text.toLowerCase().split(' ').map((w, i) => (i > 0 && MINOR_WORDS.has(w) ? w : cap(w))).join(' ');

export function createOverlays(engine: CombatEngine, stage: BattleStage, layer: HTMLElement) {
  let ultShown = false;
  let slipFor: unknown = null;
  let spoken: unknown = null;
  let phaseFor: unknown = null;

  const dismissOverlay = (selector: string) => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
    if (res !== slipFor) {
      slipFor = res;
      for (const n of layer.querySelectorAll<HTMLElement>('.resolve-at')) {
        const box = n.querySelector('.resolve');
        if (!res && box && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          box.classList.add('leaving');
          window.setTimeout(() => n.remove(), 240);
        } else {
          n.remove();
        }
      }
      // The verdict rises over the hero it struck, following them as the stage re-stages:
      // the hero on stage is the portrait.
      const hero = res && engine.heroes.find((h) => h.name === res.heroName);
      if (res && hero) {
        const a = el(
          'div',
          'anchor resolve-at',
          `<div class="resolve z ${res.isVirtuous ? '' : 'is-bad'}"><h3>${cap(res.title.toLowerCase())}</h3><p>${res.subtitle}</p></div>`
        );
        layer.appendChild(a);
        const follow = () => {
          if (!a.isConnected) return;
          const at = stage.unitAnchor(hero.id, 120);
          if (at) {
            const ui = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
            const margin = 180 * ui;
            a.style.left = `${Math.min(window.innerWidth - margin, Math.max(margin, at.x))}px`;
            a.style.top = `${Math.max(150 * ui, at.artTop - 16 * ui)}px`;
          }
          requestAnimationFrame(follow);
        };
        follow();
      }
    }
    const ph = engine.activePhaseBanner;
    if (ph !== phaseFor) {
      phaseFor = ph;
      if (!ph) {
        dismissOverlay('.phase-veil');
      } else {
        for (const n of layer.querySelectorAll('.phase-veil')) n.remove();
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
    `<div class="art" style="background-image:url(${path})"></div><div class="bt"></div><div class="bb"></div><div class="nm">${name}</div>`);
}
