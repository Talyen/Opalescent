import { ImageSource, Rectangle, Texture } from 'pixi.js';
import basics from './basicMotion.json';
import enemyIdles from './enemyMotion.json';
import champion from './championMotion.json';
import witness from './witnessMotion.json';
import seraph from './seraphMotion.json';
import crimson from './crimsonMotion.json';
import bodyguard from './bodyguardMotion.json';
import flora from './floraMotion.json';
import melanthe from './melantheMotion.json';
import ysabel from './ysabelMotion.json';
import sevra from './sevraMotion.json';
import ondine from './ondineMotion.json';
import morrow from './morrowMotion.json';
import morrowMan from './morrow_manMotion.json';
import metadata from './duelistMotion.json';
import type { FrameBounds, Pose } from './grounding';

export type Motion = 'basic' | 'idle' | 'lunge' | 'riposte';

interface Clip {
  impact?: number;
  /** Drawing a counter opens on, straight out of the parry. */
  counterFrom?: number;
  /** Hand or weapon tip at impact, measured relative to the standing root. */
  origin?: { x: number; y: number };
  fps: number;
  width: number;
  height: number;
  pad: number;
  cells: number;
  paths: string[];
  bounds: FrameBounds | null;
  poses: Pose[];
}

// Let the follow-through settle before releasing the foreground lock.
function actionMs(clip: Clip) {
  return Math.ceil(1000 * clip.cells * clip.paths.length / clip.fps) + 80;
}

export const duelistActionMs = {
  rapierLunge: actionMs(metadata.lunge),
  riposte: actionMs(metadata.riposte)
};

export interface MotionSet {
  clips: { idle: Clip; basic?: Clip; lunge?: Clip; riposte?: Clip };
  strips: Map<string, Blob>;
  opening?: ReturnType<typeof decodeStrip>;
}

export const motionClips = new Map<string, MotionSet['clips']>([
  ['assets/sprites/enemy_champion.webp', champion],
  ['assets/sprites/enemy_witness.webp', witness],
  ['assets/sprites/enemy_seraph.webp', seraph],
  ['assets/sprites/hero_duelist.webp', { idle: metadata.idle }],
  ['assets/sprites/hero_duelist_guard.webp', { idle: metadata.guard, lunge: metadata.lunge, riposte: metadata.riposte }],
  ['assets/sprites/hero_crimson.webp', { ...crimson, basic: basics.crimson }],
  ['assets/sprites/hero_bodyguard.webp', { ...bodyguard, basic: basics.bodyguard }],
  ['assets/sprites/hero_flora.webp', { ...flora, basic: basics.flora }],
  ['assets/sprites/hero_melanthe.webp', { ...melanthe, basic: basics.melanthe }],
  ['assets/sprites/hero_ysabel.webp', { ...ysabel, basic: basics.ysabel }],
  ['assets/sprites/hero_sevra.webp', { ...sevra, basic: basics.sevra }],
  ['assets/sprites/hero_ondine.webp', { ...ondine, basic: basics.ondine }],
  ['assets/sprites/hero_morrow.webp', { ...morrow, basic: basics.morrow }],
  ['assets/sprites/hero_morrow_man.webp', { ...morrowMan, basic: basics.morrow_man }]
]);

for (const [key, idle] of Object.entries(enemyIdles)) {
  motionClips.set(`assets/sprites/enemy_${key}.webp`, { idle });
}

/** Decodes under way at once, for everyone. More would leave the page no thread to draw itself with. */
const MOST_DECODES = 4;
let decoding = 0;
const waiting: (() => void)[] = [];

async function decode(strip: Blob) {
  if (decoding >= MOST_DECODES) await new Promise<void>((go) => waiting.push(go));
  else decoding++;
  try {
    return await createImageBitmap(strip);
  } finally {
    // Its place passes straight to the next in line.
    const next = waiting.shift();
    if (next) next();
    else decoding--;
  }
}

// Keep compressed WebPs shared across instances. Pixi Assets would retain
// every decoded image, even after the last frame left the stage.
export async function loadMotion(clips: MotionSet['clips']): Promise<MotionSet> {
  if (!window.createImageBitmap) throw new Error('Bitmap decoding unavailable');
  const strips = new Map<string, Blob>();
  const paths = Object.values(clips).flatMap(clip => clip.paths);
  const fetchNext = async () => {
    for (let path = paths.shift(); path; path = paths.shift()) {
      const response = await fetch(path);
      if (!response.ok) throw new Error(path);
      strips.set(path, await response.blob());
    }
  };
  // A battle asks for hundreds at once, and starting them all together takes a whole frame.
  await Promise.all(Array.from({ length: 4 }, fetchNext));
  // Transfer ownership to the first actor, so its normal eviction frees it.
  const opening = decodeStrip(await decode(strips.get(clips.idle.paths[0])!), clips.idle);
  return { clips, strips, opening };
}

function decodeStrip(bitmap: ImageBitmap, clip: Clip) {
  const { width, height, pad, cells } = clip;
  const stride = height + 2 * pad;
  if (bitmap.width !== width + 2 * pad || bitmap.height !== cells * stride) {
    bitmap.close();
    throw new Error('Unexpected strip dimensions');
  }
  const source = new ImageSource({ resource: bitmap });
  const frames = Array.from({ length: cells }, (_, i) =>
    new Texture({ source, frame: new Rectangle(pad, pad + i * stride, width, height) }));
  return {
    frames,
    destroy() {
      for (const frame of frames) frame.destroy();
      source.destroy();
      bitmap.close();
    }
  };
}

/** Strips decoded ahead of the drawing on show. An action moves too fast to wait for each in turn. */
const AHEAD = { idle: 1, action: 4 };
/** Decodes under way at once for one actor. */
const DECODES = 3;

/** The displayed strip, those just ahead and the opening of the next attack. Shared by body and shadow. */
export class MotionWindow {
  private pages = new Map<string, ReturnType<typeof decodeStrip>>();
  private current?: string;
  private readonly pending = new Set<string>();
  private ahead: string[] = [];
  private primed: string[] = [];
  failed = false;
  /** Off where a 2D canvas draws the strips instead of the stage. */
  uploads = true;
  /** Sends a decoded strip to the GPU before it is needed. Set by the stage. */
  static upload?: (source: ImageSource) => void;

  constructor(readonly set: MotionSet) {
    if (set.opening) {
      this.pages.set(set.clips.idle.paths[0], set.opening);
      delete set.opening;
    }
  }

  private wants(path: string) {
    return path === this.current || this.ahead.includes(path) || this.primed.includes(path);
  }

  private clipOf(path: string) {
    return Object.values(this.set.clips).find(clip => clip?.paths.includes(path));
  }

  /** Drops strips no longer needed, then decodes the nearest missing ones. */
  private fill() {
    for (const [path, page] of this.pages) {
      if (this.wants(path)) continue;
      this.pages.delete(path);
      page.destroy();
    }
    for (const path of [...this.ahead, ...this.primed]) {
      if (this.failed || this.pending.size >= DECODES) return;
      if (this.pages.has(path) || this.pending.has(path)) continue;
      const clip = this.clipOf(path)!;
      this.pending.add(path);
      void decode(this.set.strips.get(path)!).then(bitmap => {
        if (!this.wants(path)) {
          bitmap.close();
          return;
        }
        const page = decodeStrip(bitmap, clip);
        this.pages.set(path, page);
        if (this.uploads) MotionWindow.upload?.(page.frames[0].source as ImageSource);
      }).catch(error => {
        this.failed = true;
        console.warn('Using static character art', error);
      }).finally(() => {
        this.pending.delete(path);
        this.fill();
      });
    }
  }

  /** Keeps the strips from a drawing onward decoded, ready for an attack to begin there. */
  prime(name: Motion, from = 0) {
    const clip = this.set.clips[name];
    if (!clip) return;
    const first = Math.floor(from / clip.cells);
    this.primed = clip.paths.slice(first, first + AHEAD.action - 1);
    this.fill();
  }

  frame(name: Motion, index: number, reverse = false) {
    const clip = this.set.clips[name];
    if (!clip) return null;
    const strip = Math.floor(index / clip.cells);
    const path = clip.paths[strip];
    const ready = this.pages.has(path);
    // Hold the drawing on show until its replacement has decoded.
    if (ready) this.current = path;
    const count = name === 'idle' ? AHEAD.idle : AHEAD.action;
    const following = Array.from({ length: count }, (_, i) => strip + (reverse ? -1 - i : 1 + i))
      .map(i => clip.paths[name === 'idle' ? i % clip.paths.length : i])
      .filter(p => p !== undefined);
    this.ahead = ready ? following : [path, ...following.slice(0, -1)];
    // The attack is under way, so its opening no longer needs holding.
    if (name !== 'idle' && name !== 'riposte') this.primed = [];
    this.fill();
    return this.pages.get(path)?.frames[index % clip.cells] ?? null;
  }

  /** A decoded drawing, without moving the window. */
  peek(name: Motion, index: number) {
    const clip = this.set.clips[name];
    return clip ? this.pages.get(clip.paths[Math.floor(index / clip.cells)])?.frames[index % clip.cells] ?? null : null;
  }

  get decodedStripCount() {
    return this.pages.size;
  }

  clear() {
    this.current = undefined;
    this.ahead = [];
    this.primed = [];
    for (const page of this.pages.values()) page.destroy();
    this.pages.clear();
  }
}
