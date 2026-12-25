// <full-painting src="…">: a painting that fills its box. A picture put straight on the page holds up every frame until
// it is decoded, about 60 ms at full size, so this one joins the page once it is ready. `painting` in content.ts writes it.

/** The last few shown, held so the browser keeps them decoded and a page drawn again never blinks. */
const recent = new Map<string, HTMLImageElement>();
const KEEP = 6;

function remember(path: string, image: HTMLImageElement) {
  recent.delete(path);
  recent.set(path, image);
  if (recent.size > KEEP) recent.delete(recent.keys().next().value!);
}

/** Decodes a painting that is likely to be shown next. */
export async function preparePainting(path: string) {
  if (typeof Image === 'undefined' || recent.has(path)) return;
  const image = new Image();
  image.src = path;
  await image.decode().then(() => remember(path, image), () => undefined);
}

interface FullPaintingElement extends HTMLElement {
  /** Resolves once the picture is on the page. */
  shown: Promise<void>;
}

if (typeof HTMLElement !== 'undefined' && typeof customElements !== 'undefined' && !customElements.get('full-painting')) {
  class FullPainting extends HTMLElement {
    /** Resolves once the picture is on the page. */
    shown = Promise.resolve();

    connectedCallback() {
      // A copy made for a transition already holds its picture.
      if (this.firstElementChild) return;
      const path = this.getAttribute('src')!;
      const image = new Image();
      image.alt = '';
      image.draggable = false;
      image.src = path;
      const show = () => { if (!this.firstElementChild) this.append(image); };
      if (recent.has(path)) { show(); remember(path, image); return; }
      this.shown = image.decode().then(() => remember(path, image), () => undefined).then(show);
    }
  }

  customElements.define('full-painting', FullPainting);
}

declare global {
  interface HTMLElementTagNameMap { 'full-painting': FullPaintingElement }
}
