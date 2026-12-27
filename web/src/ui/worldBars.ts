// On-stage health bars and status icons, pinned over each combatant's art.
// Statuses sit ABOVE bars with their amounts, icons >= 24px. Below is the meter Stun and Freeze fill.
// Whatever is always true of an enemy, its weakness and habit, sits beside the bar, apart from what is on it. An enemy's bar always shows. A hero's shows
// when previewed, just struck or hurt, or always if the player asks.
import { iconSvg } from '../icons';
import type { Combatant } from '../types';
import { highlightKeywords, KEYWORDS, type KeywordId } from '../keywords';
import { GLYPHS } from './glyphs';
import { habitOf, packMark, statuses, statusLabel } from './combatantInfo';
import { skipMeter } from '../keywordRules';
import type { UiContext } from './context';
import { el, ICON_MD, ICON_SM, pct } from './dom';
import { PALETTE } from '../palette';
import { onSettings, settings } from '../settings';

/** The most Health whose every point still has room for its own notch. Longer bars keep only the fives. */
const FINE_NOTCHES = 24;

export type WorldBars = ReturnType<typeof createWorldBars>;

function statusIcons(u: Combatant, prevKeys?: Set<string>) {
  return statuses(u).filter((st) => !st.of).map((st) => {
    const label = statusLabel(st);
    const fresh = prevKeys && !prevKeys.has(st.name) ? ' status-in' : '';
    return `<button type="button" class="status-icon${fresh}" data-status="${st.name}" aria-label="${label}" aria-description="${st.desc}" style="color:${st.color}">
      ${iconSvg(st.icon, { size: ICON_MD, color: 'currentColor' })}${st.count ? `<b class="count">${st.count}</b>` : ''}
      <span class="status-tip" role="tooltip"><strong>${label}</strong><span>${highlightKeywords(st.desc)}</span></span>
    </button>`;
  }).join('');
}

interface BarRef {
  anchor: HTMLElement;
  bar: HTMLElement;
  top: HTMLElement;
  sides: HTMLElement;
  meter: HTMLElement;
  track: HTMLElement;
  trail: HTMLElement;
  fill: HTMLElement;
  prev: HTMLElement | null;
  lastTopHtml: string;
  lastSides: string;
  lastMeter: string;
  lastHp: number;
  lastStatusNames: Set<string>;
  leaveTimer: number;
}

export function createWorldBars({ engine, stage, root }: UiContext, layer: HTMLElement, modalOpen: () => boolean) {
  layer.addEventListener('click', (e) => {
    if (e.target instanceof Element) e.target.closest<HTMLButtonElement>('.status-icon')?.focus({ preventScroll: true });
  });

  const bars = new Map<string, BarRef>();
  const flash = new Map<string, number>();
  let lastEventId = -1;
  /** A hovered combatant (on stage or on the turn ribbon) shows its bar while hovered. */
  let peeked: string | null = null;
  /** While the player surveys, everyone shows everything that is already public. */
  let surveying = false;
  let scale = 0;
  const uiScale = () => {
    scale ||= parseFloat(getComputedStyle(root).getPropertyValue('--ui')) || 1;
    return scale;
  };
  window.addEventListener('resize', () => { scale = 0; });

  function render() {
    const player = engine.screen === 'battle' && engine.isPlayerTurn && !modalOpen();
    const now = performance.now();
    const previews = player ? engine.targetPreviews : new Map();
    const targets = player ? engine.highlightedTargetIds : new Set<string>();
    for (const [id, until] of flash) if (until <= now) flash.delete(id);

    const keep = new Set<string>();
    const living = engine.screen === 'battle' && !modalOpen()
      ? engine.allUnits.filter((u) => u.currentHP > 0)
      : [];

    for (const u of living) {
      const id = u.id;
      // Hovering another valid target previews the selected ability on it, so targets can be
      // compared without stepping a new one forward.
      const p = previews.get(id) ?? (player && peeked === id ? engine.previewAgainst(id) ?? undefined : undefined);
      // A preview earns a bar only when it changes something or marks a target:
      // the caster's own untouched bar stays hidden.
      const isPreviewed = Boolean(
        p && (p.predictedDamage || p.predictedHeal || p.selfCost || targets.has(id))
      );
      const isAnimated = flash.has(id);
      // Every plan starts from what an enemy has left, so its bar never leaves. A whole hero needs none, and any wound shows.
      const showBar = (player && engine.firstRun) || !u.isHero || u.currentHP < u.maxHP || isPreviewed || isAnimated || peeked === id || surveying || settings.healthBars;
      const unitStatuses = statuses(u);
      const statusNames = new Set(unitStatuses.map((st) => st.name));
      const existingRef = bars.get(id);
      const stHtml = statusIcons(u, existingRef?.lastStatusNames);
      if (!showBar && !stHtml && !unitStatuses.length) continue;

      keep.add(id);
      const w = pct(u);
      let fill = w;
      let prevLeft = 0;
      let prevWidth = 0;
      let prevHeal = false;
      const chips: string[] = [];
      const target = targets.has(id);

      if (p?.predictedDamage) {
        const after = Math.max(0, u.currentHP - (p.predictedDamage - p.blockSpent));
        fill = (after / u.maxHP) * 100;
        if (fill < w) { prevLeft = fill; prevWidth = w - fill; }
        if (after === 0) chips.push(`<span class="dmg">${iconSvg('skull', { size: ICON_SM, color: PALETTE.foeSoft })}</span>`);
      }
      // Show public traits on inspection. Keep the weakness beside each target of the selected ability.
      const sides: string[] = [];
      const weakness = u.familyTrait;
      const inspecting = surveying || (player && peeked === id);
      if (weakness && (target || inspecting)) {
        const { label, color } = KEYWORDS[weakness.weakness as KeywordId];
        sides.push(`<button type="button" class="status-icon weak${engine.weaknessSpent(id) ? ' spent' : ''}" aria-label="Weak to ${label}" style="color:${color}">${iconSvg(GLYPHS[weakness.weakness as KeywordId] ?? 'crosshair', { size: ICON_SM, color: 'currentColor' })}<span class="status-tip" role="tooltip"><strong>${weakness.name}</strong><span>${highlightKeywords(weakness.description)}</span></span></button>`);
      }
      // Who it goes for is a public habit, never this turn's target. It shows only when asked for.
      const habit = inspecting ? habitOf(engine.heroes, u) : null;
      if (habit) sides.push(`<button type="button" class="status-icon habit-mark" aria-label="${habit.text}" style="color:${habit.color}">${iconSvg('crosshair', { size: ICON_SM, color: PALETTE.foeSoft })}${iconSvg(habit.icon, { size: ICON_SM, color: 'currentColor' })}<span class="status-tip" role="tooltip"><span>${highlightKeywords(habit.text)}</span></span></button>`);
      // An enemy pushed back this round is open to whatever looks for it.
      if (!u.isHero && !p?.delays && engine.wasDelayed(id)) chips.push(`<button type="button" class="status-icon delayed" aria-label="Delayed" style="color:${PALETTE.goldLight}">${iconSvg('delay', { size: ICON_SM, color: 'currentColor' })}<span class="status-tip" role="tooltip"><strong>${highlightKeywords('Delayed')}</strong><span>Until next round</span></span></button>`);
      if (p?.delays) chips.push(`<span class="delay" role="img" aria-label="Weakness: Delays 1 step">${iconSvg('delay', { size: ICON_SM, color: PALETTE.goldLight })}</span>`);
      if (p?.skips) chips.push(`<span class="skips" role="img" aria-label="Skips a turn" style="color:${KEYWORDS[p.skips as KeywordId].color}">${iconSvg(p.skips === 'freeze' ? 'snowflake' : 'spiral', { size: ICON_MD, color: 'currentColor' })}</span>`);
      // Stun and Freeze fill one meter, notched by the point, so how close a lost turn is can be counted.
      const meterSize = skipMeter(u.isHero, u.maxHP);
      const held = unitStatuses.find((st) => st.of);
      const filled = held?.count ?? 0;
      const gain = p?.skips ? meterSize - filled : Math.min(p?.fills ?? 0, meterSize - filled);
      const meter = held || gain ? `<button type="button" class="status-icon meter${u.status.ccImmunityTurns ? ' immune' : ''}" style="--max:${meterSize}" aria-label="Stun and Freeze ${filled}/${meterSize}">
        <span class="meter-track"><i style="width:${(100 * filled) / meterSize}%"></i>${gain ? `<i class="gain" style="left:${(100 * filled) / meterSize}%;width:${(100 * gain) / meterSize}%"></i>` : ''}<i class="meter-notches"></i></span>
        <span class="status-tip" role="tooltip"><strong>Stun and Freeze ${filled}/${meterSize}</strong><span>${highlightKeywords(held?.desc ?? 'When full: Skip a turn')}</span></span></button>` : '';
      if (p?.selfCost) {
        const after = Math.max(1, u.currentHP - p.selfCost);
        fill = (after / u.maxHP) * 100;
        if (fill < w) { prevLeft = fill; prevWidth = w - fill; }
      }
      if (p?.predictedHeal) {
        const aw = Math.min(100, ((u.currentHP + p.predictedHeal) / u.maxHP) * 100);
        if (aw > w) { prevLeft = w; prevWidth = aw - w; prevHeal = true; }
      }

      const skillReady = !u.isHero && u.skillCooldown === 0 && showBar;
      const skillName = u.abilities[1]?.name ?? 'Skill';
      const readyPip = skillReady
        ? `<button type="button" class="status-icon skill-pip" aria-label="${skillName} off cooldown" style="color:${PALETTE.goldLight}">${iconSvg('zap', { size: ICON_SM, color: 'currentColor' })}<span class="status-tip" role="tooltip"><strong>${skillName}</strong><span>Off cooldown</span></span></button>`
        : '';
      const topRow = `${stHtml}${readyPip}${chips.join('')}`;

      let ref = bars.get(id);
      if (!ref) {
        const anchor = el('div', 'anchor');
        anchor.dataset.tube = id;
        const bar = el('div', `wbar ${u.isHero ? 'ally' : ''} ${target ? 'tgt' : ''}`);
        const top = el('div', 'wbar-top');
        const track = el('div', 'track');
        const sidesEl = el('div', 'wbar-sides');
        const meterEl = el('div', 'wbar-meter');
        const trail = el('i', 'trail');
        const fillEl = el('i', 'f');
        trail.style.width = `${w}%`;
        fillEl.style.width = `${fill}%`;
        const notches = el('i', 'notches');
        notches.style.setProperty('--max', String(u.maxHP));
        notches.classList.toggle('fine', u.maxHP <= FINE_NOTCHES);
        track.append(trail, fillEl, notches);
        bar.append(top, track, sidesEl, meterEl);
        anchor.append(bar);
        layer.prepend(anchor);
        ref = { anchor, bar, top, sides: sidesEl, meter: meterEl, lastSides: '', lastMeter: '', track, trail, fill: fillEl, prev: null, lastTopHtml: '', lastHp: u.currentHP, lastStatusNames: statusNames, leaveTimer: 0 };
        bars.set(id, ref);
      } else if (ref.leaveTimer) {
        clearTimeout(ref.leaveTimer);
        ref.leaveTimer = 0;
        ref.bar.classList.remove('leaving');
      }

      ref.bar.classList.toggle('ally', u.isHero);
      ref.bar.classList.toggle('tgt', target);
      const mark = packMark(engine.enemies, u);
      if (ref.bar.dataset.pack !== mark) ref.bar.dataset.pack = mark;
      ref.bar.classList.toggle('casting-now', player && id === engine.caster?.id);

      // Update status/chip row only when its markup changes so hover/focus stays intact.
      const topSig = `${unitStatuses.map((s) => `${s.name}:${s.count ?? ''}:${s.desc}`).join('|')}|${skillReady ? '1' : '0'}|${chips.join('')}`;
      if (ref.lastTopHtml !== topSig) {
        ref.lastTopHtml = topSig;
        ref.top.innerHTML = topRow;
        ref.lastStatusNames = statusNames;
      }
      const sidesHtml = showBar ? sides.join('') : '';
      if (ref.lastSides !== sidesHtml) { ref.lastSides = sidesHtml; ref.sides.innerHTML = sidesHtml; }
      if (ref.lastMeter !== meter) { ref.lastMeter = meter; ref.meter.innerHTML = meter; }
      ref.top.hidden = !topRow;
      ref.track.classList.toggle('track-hidden', !showBar);

      if (u.currentHP > ref.lastHp) {
        ref.fill.classList.remove('healed');
        void ref.fill.offsetWidth;
        ref.fill.classList.add('healed');
      }
      ref.lastHp = u.currentHP;

      // Keep the fill and delayed damage-trail nodes persistent so HP drains animate smoothly.
      ref.trail.style.width = `${w}%`;
      ref.fill.style.width = `${fill}%`;

      if (showBar && prevWidth > 0) {
        if (!ref.prev) {
          ref.prev = el('i', 'p');
          ref.fill.after(ref.prev);
        }
        ref.prev.classList.toggle('heal-p', prevHeal);
        ref.prev.style.left = `${prevLeft}%`;
        ref.prev.style.width = `${prevWidth}%`;
      } else if (ref.prev) {
        ref.prev.remove();
        ref.prev = null;
      }
    }

    for (const [id, ref] of bars) {
      if (keep.has(id) || ref.leaveTimer) continue;
      if (engine.screen !== 'battle' || modalOpen()) {
        ref.anchor.remove();
        bars.delete(id);
        continue;
      }
      ref.bar.classList.remove('tgt');
      if (ref.prev) {
        ref.prev.remove();
        ref.prev = null;
      }
      ref.bar.classList.add('leaving');
      ref.leaveTimer = window.setTimeout(() => {
        ref.anchor.remove();
        bars.delete(id);
      }, 150);
    }
    place();
  }

  function place() {
    const s = uiScale();
    for (const a of layer.querySelectorAll<HTMLElement>('.anchor[data-tube]')) {
      const p = stage.unitAnchor(a.dataset.tube!, 118 * s);
      if (!p) continue;
      // Keep a bar for a combatant at the frame's edge fully on screen.
      const half = 76 * s;
      const x = Math.min(window.innerWidth - half, Math.max(half, p.x));
      const y = Math.max(62 * s, p.artTop - 20 * s);
      // Combatants rest in place, so most frames have nothing to move.
      const at = `${x},${y},${s},${window.innerWidth}`;
      if (a.dataset.at === at) continue;
      a.dataset.at = at;
      a.style.left = `${x}px`;
      // Center the tooltip on the row, leaving space for its full width at either edge.
      const inset = 168 * s;
      const center = Math.min(window.innerWidth - inset, Math.max(inset, x));
      a.style.setProperty('--tip-offset', `${(center - x) / s}px`);
      a.style.top = `${y}px`;
      a.classList.toggle('tip-below', y < 218 * s);
    }
  }

  // Actors and the layout can settle after a bar is drawn.
  const loop = () => {
    if (engine.screen === 'battle' && layer.childElementCount) place();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  onSettings(render);

  const flashTimers = new Set<number>();
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => { flashTimers.delete(id); fn(); }, ms);
    flashTimers.add(id);
  };

  /** Briefly show bars on everyone involved in the latest animation event. */
  function trackAnimationEvent() {
    const ev = engine.latestAnimationEvent;
    if (!ev || ev.id === lastEventId) return;
    lastEventId = ev.id;
    // Only those the action touches: an attacker's untouched bar stays hidden.
    const struck = [...new Set([...ev.targetIds, ...ev.floatingTexts.filter((f) => !f.sanity).map((f) => f.targetId)])];
    if (!struck.length) return;
    later(() => {
      if (engine.screen !== 'battle') return;
      const until = performance.now() + 1300;
      for (const id of struck) flash.set(id, until);
      render();
      later(() => { if (engine.screen === 'battle') render(); }, 1350);
    }, 235);
  }

  /** Shows or hides the survey. Says whether anything changed. */
  function survey(on: boolean) {
    if (surveying === on) return false;
    surveying = on;
    render();
    return true;
  }

  function peek(id: string | null) {
    if (peeked === id) return;
    peeked = id;
    render();
  }

  return {
    render,
    trackAnimationEvent,
    peek,
    survey,
    clearFlash: () => {
      for (const id of flashTimers) clearTimeout(id);
      flashTimers.clear();
      flash.clear();
      peeked = null;
      for (const ref of bars.values()) {
        if (ref.leaveTimer) clearTimeout(ref.leaveTimer);
        ref.anchor.remove();
      }
      bars.clear();
    }
  };
}
