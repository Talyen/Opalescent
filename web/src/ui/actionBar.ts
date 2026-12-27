// Bottom-center circular cooldown action bar (no SP): one medallion per ability kind.
import { small } from '../content';
import { sound } from '../audio';
import { iconSvg } from '../icons';
import type { AbilityKind, Combatant } from '../types';
import { abilityText, canUse, cooldownOf, fullCooldown } from './combatantInfo';
import type { UiContext } from './context';
import { el, formatLines, holdable, ICON_SM } from './dom';

const KINDS: AbilityKind[] = ['basic', 'skill', 'ultimate'];

interface CardRef {
  kind: AbilityKind;
  el: HTMLElement;
  img: HTMLImageElement;
  charge: HTMLElement | null;
  lastCd: number | null;
  heroId: string | null;
}

export type ActionBar = ReturnType<typeof createActionBar>;

export function createActionBar({ engine, gate }: UiContext) {
  const actionBar = el('div', 'action-bar obj z');
  const cardTip = el('div', 'card-tip panel');
  cardTip.setAttribute('role', 'tooltip');
  const cardRow = el('div', 'card-row');
  const interruptRow = el('div', 'interrupt-row');
  interruptRow.setAttribute('aria-label', 'Ready Ultimates');
  actionBar.append(cardTip, cardRow, interruptRow);

  /** What the tooltip is for: one of the active hero's medallions, or the id of a hero with an Ultimate ready. */
  let hoveredCardKind: string | null = null;
  let tipCloseTimer = 0;
  let lastActive: string | null = null;
  const cdMax = new Map<string, number>();

  const deny = (cardEl: HTMLElement) => {
    sound.playDeny();
    cardEl.classList.remove('deny');
    void cardEl.offsetWidth;
    cardEl.classList.add('deny');
  };

  const castPulse = (cardEl: HTMLElement) => {
    cardEl.classList.remove('casting');
    void cardEl.offsetWidth;
    cardEl.classList.add('casting');
  };

  const pulseSelected = () => {
    const chosen = engine.armedHero ? readyButton(engine.armedHero.id) : cards.find((x) => x.kind === engine.selectedAbilityKind)?.el;
    if (chosen) castPulse(chosen);
  };

  const readyButton = (heroId: string) => interruptRow.querySelector<HTMLElement>(`[data-hero="${heroId}"]`);

  function showCardTip(kind: string | null, immediate = false) {
    clearTimeout(tipCloseTimer);
    tipCloseTimer = 0;
    hoveredCardKind = kind;
    if (!kind || !engine.isPlayerTurn || !engine.activeHero) {
      if (immediate || !cardTip.classList.contains('on')) {
        cardTip.classList.remove('on');
      } else {
        // Brief bridge across the 12px gap between medallions so the tooltip glides instead of snapping.
        tipCloseTimer = window.setTimeout(() => {
          tipCloseTimer = 0;
          if (!hoveredCardKind) cardTip.classList.remove('on');
        }, 90);
      }
      return;
    }
    const button = readyButton(kind);
    const other = button ? engine.heroes.find((h) => h.id === kind) : undefined;
    const hero = other ?? engine.activeHero;
    const a = hero.abilities.find((x) => x.kind === (other ? 'ultimate' : kind));
    const slot = button ?? cards.find((x) => x.kind === kind)?.el.parentElement;
    if (!a || !slot) {
      cardTip.classList.remove('on');
      return;
    }
    const cd = cooldownOf(hero, a.kind);
    // How long it takes to come back is part of choosing it, so it shows before use too, quieter than a count under way.
    const full = fullCooldown(hero, a);
    const cdHtml = full
      ? `<span class="cd-pill${cd ? '' : ' ready'}" role="img" aria-label="${cd ? `Ready in ${cd}` : `Cooldown ${full}`}">${iconSvg('hourglass', { size: ICON_SM, color: 'currentColor' })}${cd || full}</span>`
      : '';
    // Snap horizontal placement when opening fresh; glide gently when scrubbing between medallions.
    const centerX = (button ? interruptRow.offsetLeft : 0) + slot.offsetLeft + slot.offsetWidth / 2;
    const wasOn = cardTip.classList.contains('on');
    if (!wasOn) cardTip.classList.add('snap');
    cardTip.style.setProperty('--anchor', `${centerX}px`);
    // The words lean away from the side this ability is aimed at, so every target stays in view.
    cardTip.dataset.lean = a.targetScope === 'self' ? 'right' : a.targetScope.includes('Enem') ? 'left' : 'right';
    const selected = a === engine.selectedAbility && hero === engine.caster && canUse(hero, a);
    const links: string[] = [];
    if (selected) {
      const targets = [...engine.highlightedTargetIds];
      const previews = engine.targetPreviews;
      const p = targets.length === 1 ? previews.get(targets[0]) : undefined;
      if (p?.blockSpent) links.push(`${p.blockSpent} Block absorbed`);
      if (p?.delays) links.push('Delay 1 step');
      if (previews.get(hero.id)?.charges) links.push('Ultimate ready 1 turn sooner');
      if (p?.skips) links.push('Skip 1 turn');
      const burst = targets.reduce((total, id) => total + (previews.get(id)?.burstDamage ?? 0), 0);
      if (burst) links.push(`Detonate deals ${burst} extra damage in total`);
    }
    cardTip.innerHTML = `<div class="tip-hd"><h4>${other ? `${other.name}: ` : ''}${a.name}</h4>${cdHtml}</div><div class="tip-body">${formatLines(abilityText(hero, a))}</div>${links.length ? `<div class="cue-links">${links.join(' / ')}</div>` : ''}`;
    if (!wasOn) {
      void cardTip.offsetWidth;
      cardTip.classList.remove('snap');
    }
    cardTip.classList.add('on');
  }

  const tapCard = (kind: AbilityKind, cardEl: HTMLElement) => {
    const hero = engine.activeHero;
    if (!engine.isPlayerTurn || !hero) return;
    const a = hero.abilities.find((x) => x.kind === kind);
    if (!a) return;
    if (!canUse(hero, a)) {
      deny(cardEl);
      return;
    }
    if (!engine.armedHero && engine.selectedAbilityKind === kind) {
      sound.playConfirm();
      castPulse(cardEl);
      void engine.confirmSelectedAbility();
    } else {
      sound.playCardSelect();
      engine.selectAbility(kind, false);
    }
  };

  const cards: CardRef[] = KINDS.map((kind) => {
    const slot = el('div', 'card-slot');
    // Circular medallion containing ONLY clean artwork (plus visual charge fill for skill & ultimate).
    const hasCharge = kind === 'skill' || kind === 'ultimate';
    const c = el(
      'button',
      `card ${kind}`,
      `<div class="clip"><img class="art" alt="" draggable="false"/>${hasCharge ? '<div class="charge"><img alt="" draggable="false"/></div>' : ''}</div>`
    );
    c.type = 'button';

    slot.append(c);
    cardRow.appendChild(slot);

    const ref: CardRef = {
      kind,
      el: c,
      img: c.querySelector('.art') as HTMLImageElement,
      charge: c.querySelector('.charge') as HTMLElement | null,
      lastCd: null,
      heroId: null
    };

    c.addEventListener('pointerenter', () => showCardTip(kind));
    c.addEventListener('pointerleave', () => { if (hoveredCardKind === kind) showCardTip(null); });
    c.addEventListener('focus', () => showCardTip(kind));
    c.addEventListener('blur', () => { if (hoveredCardKind === kind) showCardTip(null, true); });

    holdable(
      c,
      {
        tap: () => tapCard(kind, c),
        peek: () => showCardTip(kind),
        release: () => showCardTip(null, true)
      },
      gate
    );
    return ref;
  });

  /** Another hero's Ultimate works like any medallion: the first press chooses it and shows what it will do, the second uses it. */
  function chooseReady(heroId: string) {
    if (!engine.isPlayerTurn) return;
    sound.unlock();
    if (engine.armedHero?.id === heroId) {
      sound.playConfirm();
      pulseSelected();
      void engine.confirmSelectedAbility();
    } else {
      sound.playCardSelect();
      engine.armUltimate(heroId);
    }
  }

  function render(hero: Combatant | null, player: boolean, away: boolean) {
    actionBar.classList.toggle('away', away);
    if (!away && hoveredCardKind) showCardTip(hoveredCardKind);
    if (hero) {
      for (const c of cards) {
        const a = hero.abilities.find((x) => x.kind === c.kind);
        if (!a) continue;
        const swappedHero = c.heroId !== hero.id;
        if (swappedHero) {
          c.img.src = small(a.cardArt);
          if (c.charge) (c.charge.firstElementChild as HTMLImageElement).src = c.img.src;
          c.heroId = hero.id;
          c.lastCd = null;
        }
        const sel = player && !engine.armedHero && engine.selectedAbilityKind === c.kind;
        const usable = canUse(hero, a);
        c.el.classList.toggle('sel', sel);
        c.el.classList.toggle('dark', !usable);
        c.el.setAttribute('aria-label', a.name);
        c.el.setAttribute('aria-pressed', String(sel));
        c.el.setAttribute('aria-disabled', String(!usable));

        if ((c.kind === 'skill' || c.kind === 'ultimate') && c.charge) {
          const cd = cooldownOf(hero, c.kind);
          const cdKey = `${hero.id}:${c.kind}`;
          const max = Math.max(cdMax.get(cdKey) ?? 0, cd, fullCooldown(hero, a));
          cdMax.set(cdKey, max);
          const sameHero = c.lastCd !== null;
          if (swappedHero) c.charge.classList.add('snap');
          c.charge.style.height = `${cd > 0 ? (1 - cd / max) * 100 : 100}%`;
          c.el.classList.toggle('cooling', cd > 0);
          if (cd > 0) c.el.setAttribute('aria-description', `Ready in ${cd} ${cd === 1 ? 'turn' : 'turns'}`);
          else c.el.removeAttribute('aria-description');
          // The selected Basic would find a weakness, so the next turn of charge glows where it will land.
          const gains = c.kind === 'ultimate' && cd > 0 && player && !!engine.targetPreviews.get(hero.id)?.charges;
          c.el.classList.toggle('gaining', gains);
          if (gains) {
            c.charge.parentElement!.style.setProperty('--from', `${(1 - cd / max) * 100}%`);
            c.charge.parentElement!.style.setProperty('--gain', `${100 / max}%`);
          }
          if (swappedHero) {
            void c.charge.offsetWidth;
            c.charge.classList.remove('snap');
          }
          if (sameHero && c.lastCd! > 0 && cd === 0) {
            c.el.classList.remove('charged');
            void c.el.offsetWidth;
            c.el.classList.add('charged');
          }
          c.lastCd = cd;
        }
      }
    }

    if (engine.activeUnitId !== lastActive) {
      lastActive = engine.activeUnitId;
      showCardTip(null, true);
    }

    const ready = player && !away ? engine.interruptReadyHeroes : [];
    const sig = ready.map((h) => h.id).join(',');
    if (interruptRow.dataset.sig !== sig) {
      // A cast takes its medallion away, and the tooltip goes with it.
      if (hoveredCardKind && readyButton(hoveredCardKind) && !ready.some((h) => h.id === hoveredCardKind)) showCardTip(null, true);
      interruptRow.dataset.sig = sig;
      interruptRow.innerHTML = '';
      for (const h of ready) {
        const ult = h.abilities.find((a) => a.kind === 'ultimate');
        if (!ult) continue;
        const btn = el(
          'button',
          'interrupt-btn',
          `<div class="clip"><img class="art" src="${small(ult.cardArt)}" alt="" draggable="false"/></div>`
        );
        btn.type = 'button';
        btn.dataset.hero = h.id;
        btn.setAttribute('aria-label', `${h.name}: ${ult.name}`);
        btn.addEventListener('pointerenter', () => showCardTip(h.id));
        btn.addEventListener('pointerleave', () => { if (hoveredCardKind === h.id) showCardTip(null); });
        btn.addEventListener('focus', () => showCardTip(h.id));
        btn.addEventListener('blur', () => { if (hoveredCardKind === h.id) showCardTip(null, true); });
        holdable(
          btn,
          {
            tap: () => chooseReady(h.id),
            peek: () => showCardTip(h.id),
            release: () => showCardTip(null, true)
          },
          gate
        );
        interruptRow.append(btn);
      }
    }
    for (const btn of interruptRow.querySelectorAll<HTMLElement>('.interrupt-btn')) {
      const sel = btn.dataset.hero === engine.armedHero?.id;
      btn.classList.toggle('sel', sel);
      btn.setAttribute('aria-pressed', String(sel));
    }
    interruptRow.hidden = ready.length === 0;
  }

  /** Keys 1-3: deny a cooling ability, otherwise select it (pressing again confirms). */
  function pressKey(kind: AbilityKind) {
    const hero = engine.activeHero;
    const a = hero?.abilities.find((x) => x.kind === kind);
    const c = cards.find((x) => x.kind === kind)!;
    if (hero && a && !canUse(hero, a)) {
      deny(c.el);
      showCardTip(kind);
      return;
    }
    if (!engine.armedHero && engine.selectedAbilityKind === kind) {
      sound.playConfirm();
      castPulse(c.el);
    } else {
      sound.playCardSelect();
    }
    engine.selectAbility(kind, true);
    // Keyboard players have no hover, so the tooltip follows the key-selected medallion.
    // A confirming press ends the turn, which hides it again.
    showCardTip(kind);
  }

  /** The key for another hero's Ultimate: the one already chosen, or the first ready. */
  function pressReady(heroId = engine.armedHero?.id ?? engine.interruptReadyHeroes[0]?.id) {
    if (!heroId) return;
    chooseReady(heroId);
    showCardTip(heroId);
  }

  return {
    el: actionBar,
    /** The pointer rests on a current target, so tapping it would cast the selection. */
    arm: (on: boolean) => actionBar.classList.toggle('arming', on),
    pulseSelected,
    render,
    pressKey,
    pressReady,
    hideTip: () => showCardTip(null, true),
    /** Forget the last battle, so its cooldowns, art and tooltip never carry into this one. */
    reset: () => {
      lastActive = null;
      cdMax.clear();
      delete interruptRow.dataset.sig;
      interruptRow.innerHTML = '';
      interruptRow.hidden = true;
      for (const c of cards) c.heroId = null;
    }
  };
}
