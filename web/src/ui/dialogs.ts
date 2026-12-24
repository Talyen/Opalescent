// A stack of dialogs above every screen: the pause menu, Settings, summon details and results.
// Esc or a tap outside closes the top one and returns to what was open before it.
import { sound } from '../audio';
import { reducedMotion } from '../settings';
import { el } from './dom';
import { ARROWS, moveFocus } from './focusNav';

export interface Dialog {
  wrap: HTMLElement;
  close: () => void;
}

interface Open extends Dialog {
  opener: Element | null;
  onClose?: () => void;
  /** Takes Esc first. True keeps the dialog open. */
  back?: () => boolean;
}

let layer: HTMLElement;
let behind: HTMLElement[] = [];
let changed: () => void = () => {};
const stack: Open[] = [];

/** Takes the next key press, such as a new shortcut, before any other handler. */
let grabKey: ((event: KeyboardEvent) => void) | null = null;
export const captureKey = (take: typeof grabKey) => { grabKey = take; };

export const dialogOpen = () => stack.length > 0;
export const topDialog = () => stack.at(-1)?.wrap ?? null;

function sync() {
  stack.forEach(({ wrap }, i) => {
    const top = i === stack.length - 1;
    wrap.inert = !top;
    wrap.classList.toggle('covered', !top);
  });
  for (const el of behind) el.inert = stack.length > 0;
  changed();
}

export function fadeOut(node: HTMLElement) {
  if (reducedMotion()) { node.remove(); return; }
  node.classList.add('closing');
  node.addEventListener('animationend', (e) => { if (e.target === node) node.remove(); });
  window.setTimeout(() => node.remove(), 180);
}

export const CLOSE = `<button type="button" class="sheet-close" data-close aria-label="Close">×</button>`;

export function openDialog(options: { label: string; html: string; onClose?: () => void; back?: () => boolean }): Dialog {
  const wrap = el('div', 'backdrop', options.html);
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.setAttribute('aria-label', options.label);
  const entry: Open = {
    wrap,
    opener: document.activeElement,
    onClose: options.onClose,
    back: options.back,
    close() {
      const at = stack.indexOf(entry);
      if (at < 0) return;
      stack.splice(at, 1);
      captureKey(null);
      wrap.inert = true;
      fadeOut(wrap);
      entry.onClose?.();
      sync();
      if (entry.opener instanceof HTMLElement && entry.opener.isConnected) entry.opener.focus({ preventScroll: true });
    }
  };
  wrap.addEventListener('pointerdown', (e) => {
    if (e.target !== wrap) return;
    sound.playModalClose();
    entry.close();
  });
  for (const button of wrap.querySelectorAll('[data-close]')) {
    button.addEventListener('click', () => { sound.playModalClose(); entry.close(); });
  }
  stack.push(entry);
  layer.append(wrap);
  sync();
  (wrap.querySelector<HTMLElement>('[data-autofocus]') ?? wrap.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  return entry;
}

export function closeDialogs() {
  while (stack.length) stack.at(-1)!.close();
}

export function bindDialogs(host: HTMLElement, screens: HTMLElement[], onChange: () => void) {
  layer = host;
  behind = screens;
  changed = onChange;
  // Captured first, so no screen behind a dialog reads its keys.
  window.addEventListener('keydown', (e) => {
    if (!stack.length) return;
    if (grabKey) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) grabKey(e);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat || stack.at(-1)!.back?.()) return;
      sound.playModalClose();
      stack.at(-1)!.close();
      return;
    }
    const direction = ARROWS[e.key];
    if (!direction) return;
    e.stopImmediatePropagation();
    // A slider keeps left and right for its own value.
    if (e.target instanceof HTMLInputElement && e.target.type === 'range' && (direction === 'left' || direction === 'right')) return;
    e.preventDefault();
    moveFocus(stack.at(-1)!.wrap, direction);
  }, { capture: true });
}
