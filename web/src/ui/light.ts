// The light on opal: it stands where the pointer is, so plates and the wordmark reflect as the player moves.
// Touch has no pointer to follow and keeps the slow pass in styles.css.
export function bindLight(root: HTMLElement) {
  let rest = 0;
  const across = (x: number, el: Element) => {
    const { left, width } = el.getBoundingClientRect();
    return `${(((x - left) / width) * 100).toFixed(1)}%`;
  };
  root.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !(e.target instanceof Element)) return;
    const plate = e.target.closest<HTMLElement>('.btn:not(.btn-quiet)');
    plate?.style.setProperty('--pointer', across(e.clientX, plate));
    const word = root.querySelector<HTMLElement>('.title-lockup h1');
    if (!word) return;
    word.style.setProperty('--pointer', across(e.clientX, word));
    word.classList.add('lit');
    // A still pointer gives the wordmark back to its own slow light.
    clearTimeout(rest);
    rest = window.setTimeout(() => word.classList.remove('lit'), 1600);
  }, { passive: true });
}
