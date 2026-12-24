import { figureStyle } from './heroFigure';
import { closeupOf, playCloseup } from './closeup';
import { loadMotion, motionClips, MotionWindow } from '../motion';

/** Sets one idle moving in place of its still: the full-size loop where there is one, else the stage's strips. */
export function playIdle(image: HTMLImageElement, path: string) {
  const closeup = closeupOf(path);
  if (!closeup) return playStrips(image, path);
  const canvas = document.createElement('canvas');
  canvas.style.cssText = figureStyle(path, closeup.bounds);
  let stop: (() => void) | undefined = playCloseup(closeup, canvas, () => {
    image.hidden = true;
    image.after(canvas);
  }, () => {
    canvas.remove();
    image.hidden = false;
    stop = playStrips(image, path);
  });
  return () => stop?.();
}

// Uses the same bounded decoder as the stage.
function playStrips(image: HTMLImageElement, path: string) {
  const idle = motionClips.get(path)?.idle;
  if (!idle) return;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return;
  canvas.style.cssText = figureStyle(path, idle.bounds);
  canvas.width = idle.width;
  canvas.height = idle.height;
  let frame = 0;
  let stopped = false;
  let motion: MotionWindow | undefined;
  void loadMotion({ idle }).then(set => {
    motion = new MotionWindow(set);
    motion.uploads = false;
    if (stopped) return motion.clear();
    // A frame's timestamp can precede this moment, so the clock starts with the first frame.
    let start: number | undefined;
    function draw(now: number) {
      if (!motion || !idle || !context || stopped) return;
      start ??= now;
      const index = Math.floor((now - start) * idle.fps / 1000) % (idle.cells * idle.paths.length);
      const texture = motion.frame('idle', index);
      if (motion.failed) {
        motion.clear();
        canvas.remove();
        image.hidden = false;
        return;
      }
      if (texture) {
        const { x, y, width, height } = texture.frame;
        context.clearRect(0, 0, width, height);
        context.drawImage(texture.source.resource as ImageBitmap, x, y, width, height, 0, 0, width, height);
        if (!image.hidden) {
          image.hidden = true;
          image.after(canvas);
        }
      }
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
  }).catch(() => motion?.clear());
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    motion?.clear();
  };
}

export function bindViewer(surface: HTMLElement, step: (offset: number) => void) {
  const art = surface.querySelector<HTMLElement>('.art-plane')!;
  let zoom = 1;
  let x = 0;
  let y = 0;
  const clamp = (value: number, size: number) => {
    const limit = size * (zoom - 1) / 2;
    return Math.max(-limit, Math.min(limit, value));
  };
  function scale(delta: number) {
    zoom = Math.max(1, Math.min(5, zoom + delta));
    x = clamp(x, surface.clientWidth);
    y = clamp(y, surface.clientHeight);
    art.style.transform = `translate(${x}px,${y}px) scale(${zoom})`;
    surface.style.cursor = zoom > 1 ? 'grab' : 'pointer';
  }
  let press: { x: number; y: number; left: number; top: number } | undefined;
  surface.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    surface.setPointerCapture(e.pointerId);
    press = { x: e.clientX, y: e.clientY, left: x, top: y };
  };
  // Pointers are measured on the screen, the art in its own scaled page.
  const page = () => surface.currentCSSZoom || 1;
  surface.onpointermove = e => {
    if (!press || !e.isPrimary || zoom === 1) return;
    x = press.left + (e.clientX - press.x) / page();
    y = press.top + (e.clientY - press.y) / page();
    scale(0);
  };
  surface.onpointercancel = () => { press = undefined; };
  surface.onpointerup = e => {
    if (!e.isPrimary || !press) return;
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    press = undefined;
    if (Math.hypot(dx, dy) < 9) surface.parentElement!.classList.toggle('bare');
    else if (zoom === 1 && Math.abs(dx) > Math.max(42, Math.abs(dy))) step(dx < 0 ? 1 : -1);
  };
  surface.onwheel = e => {
    e.preventDefault();
    scale(-Math.sign(e.deltaY) * 0.25);
  };
  return scale;
}
