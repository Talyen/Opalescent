// The build-up before a summon is shown: a few staged scenes shared by every banner and every result.
// Each is drawn as a pure function of time. One light stands for each result. Weapons burn silver, and
// a light that turns opal says a hero is coming before anyone is named.
import type { SummonCue } from '../audio';
import { LIGHT_IDS, type LightId, type Playing, playLight } from './summonLight';

export const SCENE_IDS = ['stars', 'gate', 'stone'] as const;
type StagedId = (typeof SCENE_IDS)[number];
/** Every way to build up to a summon. Only `SCENE_IDS` play in the game. The rest are candidates, chosen in the QA menu. */
export const TRIAL_IDS = [...LIGHT_IDS, 'cards', ...SCENE_IDS] as const;
export type SceneId = (typeof TRIAL_IDS)[number];

/** One result: whether a hero answers. Its order is the order the lights come in. */
export type Lot = { hero: boolean };

interface Frame {
  g: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** Seconds since the scene began. */
  t: number;
  lots: readonly Lot[];
  art: Art;
}

interface Art { ground?: HTMLImageElement; opal: CanvasPattern | null }

interface Scene {
  ground?: string;
  /** When the last light has been given and the way opens, in seconds. */
  opens: (count: number) => number;
  /** When light number `i` lands. */
  lands: (i: number, count: number) => number;
  draw: (frame: Frame) => void;
}

/** From the way opening to the screen filled with light. */
const OPENING = 0.85;

// Light belongs to the scene, not to the interface palette.
const SILVER = '#c9d8f2';
// These add together, so each is deeper than the opal it makes.
const OPALS = ['#2fd9b4', '#f0519f', '#f0a733', '#8455f5', '#2f9cf0'] as const;
const NIGHT = '#050409';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** How far `t` is from `a` to `b`, from 0 to 1. */
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const easeIn = (k: number) => k * k * k;
const easeOut = (k: number) => 1 - (1 - k) ** 3;
const easeInOut = (k: number) => k * k * (3 - 2 * k);
/** The same scattered number every time for the same seed. */
const scatter = (seed: number) => { const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

const glows = new Map<string, HTMLCanvasElement>();
/** A soft round light, painted once for each color. A halo has no white heart, so several can overlap and keep their color. */
function glowOf(color: string, heart = 'white') {
  const key = color + heart;
  let sprite = glows.get(key);
  if (!sprite) {
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = 128;
    const g = sprite.getContext('2d')!;
    const soft = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    soft.addColorStop(0, heart);
    soft.addColorStop(0.16, heart === color ? `${color}aa` : color);
    soft.addColorStop(0.45, `${color}44`);
    soft.addColorStop(1, `${color}00`);
    g.fillStyle = soft;
    g.fillRect(0, 0, 128, 128);
    glows.set(key, sprite);
  }
  return sprite;
}

function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number, squash = 1) {
  if (alpha <= 0.004 || r <= 0) return;
  g.globalAlpha = Math.min(1, alpha);
  g.drawImage(glowOf(color), x - r, y - r * squash, r * 2, r * 2 * squash);
  g.globalAlpha = 1;
}

function halo(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number, squash = 1) {
  g.globalAlpha = clamp(alpha);
  g.drawImage(glowOf(color, color), x - r, y - r * squash, r * 2, r * 2 * squash);
  g.globalAlpha = 1;
}

const opalAt = (i: number, t: number) => OPALS[Math.floor(i + t * 5) % OPALS.length];
/** Opal is several colors at once, each a little off the others. */
function opalGlow(g: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number, t: number, squash = 1) {
  for (let i = 0; i < OPALS.length; i++) {
    const turn = t * 1.7 + (i / OPALS.length) * Math.PI * 2;
    halo(g, x + Math.cos(turn) * r * 0.36, y + Math.sin(turn) * r * 0.36 * squash, r * 0.85, OPALS[i], alpha * 0.8, squash);
  }
  glow(g, x, y, r * 0.3, OPALS[4], alpha * 0.8, squash);
}

/** The tapering tail behind something that flies. */
function tail(g: CanvasRenderingContext2D, x: number, y: number, fromX: number, fromY: number, wide: number, color: string, alpha: number) {
  const long = Math.hypot(fromX - x, fromY - y);
  if (long < 1 || alpha <= 0) return;
  const nx = ((fromY - y) / long) * wide;
  const ny = (-(fromX - x) / long) * wide;
  const fade = g.createLinearGradient(x, y, fromX, fromY);
  fade.addColorStop(0, color);
  fade.addColorStop(0.25, `${color}99`);
  fade.addColorStop(1, `${color}00`);
  g.globalAlpha = Math.min(1, alpha);
  g.fillStyle = fade;
  g.beginPath();
  g.moveTo(x + nx, y + ny);
  g.lineTo(fromX, fromY);
  g.lineTo(x - nx, y - ny);
  g.arc(x, y, wide, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
  g.fill();
  g.globalAlpha = 1;
}

/** Draws a painting so it covers the screen, zoomed about one point of it. Returns where a point of it lands. */
function ground({ g, w, h, art }: Frame, zoom: number, fx: number, fy: number) {
  const image = art.ground;
  const iw = image?.naturalWidth || 16;
  const ih = image?.naturalHeight || 9;
  const scale = Math.max(w / iw, h / ih);
  const left = clamp((iw * scale * fx - w / 2) / Math.max(1, iw * scale - w)) * (w - iw * scale);
  const top = clamp((ih * scale * fy - h * fy) / Math.max(1, ih * scale - h)) * (h - ih * scale);
  const cx = left + iw * scale * fx;
  const cy = top + ih * scale * fy;
  const at = (x: number, y: number) => ({ x: cx + (left + iw * scale * x - cx) * zoom, y: cy + (top + ih * scale * y - cy) * zoom });
  const from = at(0, 0);
  if (image?.naturalWidth) g.drawImage(image, from.x, from.y, iw * scale * zoom, ih * scale * zoom);
  return { at, size: iw * scale * zoom };
}

function shade({ g, w, h }: Frame, alpha: number, color = NIGHT) {
  if (alpha <= 0) return;
  g.globalAlpha = Math.min(1, alpha);
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 1;
}

/** The edges fall away, so the eye rests on the light. */
function vignette({ g, w, h }: Frame, x: number, y: number, inner: number, strength: number) {
  const dark = g.createRadialGradient(x, y, inner, x, y, Math.hypot(w, h) * 0.62);
  dark.addColorStop(0, `${NIGHT}00`);
  dark.addColorStop(1, NIGHT);
  g.globalAlpha = strength;
  g.fillStyle = dark;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 1;
}

/** Long thin rays from a point, slowly turning. */
function rays({ g, w, h, t }: Frame, x: number, y: number, strength: number, hero: boolean, count = 22) {
  if (strength <= 0) return;
  const reach = Math.hypot(w, h);
  for (let i = 0; i < count; i++) {
    const turn = (i / count) * Math.PI * 2 + t * (i % 2 ? 0.12 : -0.08) + scatter(i) * 0.4;
    const wide = 0.012 + scatter(i + 50) * 0.045;
    const long = reach * (0.35 + scatter(i + 90) * 0.65) * (0.35 + 0.65 * strength);
    const beam = g.createRadialGradient(x, y, 0, x, y, long);
    const color = hero ? OPALS[i % OPALS.length] : SILVER;
    beam.addColorStop(0, `${color}cc`);
    beam.addColorStop(1, `${color}00`);
    g.globalAlpha = strength * (0.3 + 0.4 * scatter(i + 7));
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(turn - wide) * long, y + Math.sin(turn - wide) * long);
    g.lineTo(x + Math.cos(turn + wide) * long, y + Math.sin(turn + wide) * long);
    g.fill();
  }
  g.globalAlpha = 1;
}

const anyHero = (lots: readonly Lot[]) => lots.some((lot) => lot.hero);
/** Lights arrive ever faster, with a held breath before the last. */
function pace(i: number, count: number, first: number, last: number) {
  if (count === 1) return last;
  if (i === count - 1) return last;
  return mix(first, last - 0.5, easeOut(i / (count - 2)) * 0.45 + (i / (count - 2)) * 0.55);
}

// ---------- Stars fall on Moonwake Pass, and the ring in the sky opens ----------

const stars: Scene = {
  ground: 'assets/bg/bg_moonwake_pass.webp',
  opens: (count) => (count === 1 ? 1.5 : 3.3),
  lands: (i, count) => pace(i, count, 1.1, count === 1 ? 1.5 : 3.3),
  draw(frame) {
    const { g, t, lots } = frame;
    const opens = this.opens(lots.length);
    const rush = easeIn(span(t, opens + 0.1, opens + OPENING));
    const { at, size } = ground(frame, 1 + 0.1 * easeInOut(span(t, 0, opens)) + rush * 3.2, 0.5, 0.14);
    const ring = at(0.5, 0.14);
    const hero = anyHero(lots);
    const lit = lots.reduce((sum, _, i) => sum + span(t, this.lands(i, lots.length), this.lands(i, lots.length) + 0.25), 0) / lots.length;
    shade(frame, mix(1, 0.6 - 0.3 * lit, span(t, 0, 0.7)));
    g.globalCompositeOperation = 'lighter';

    // The sky turns about the ring and is drawn in.
    const drawn = span(t, 0.2, opens);
    for (let i = 0; i < 90; i++) {
      const far = (0.1 + scatter(i) * 0.75) * size * (1 - 0.4 * easeIn(drawn));
      const turn = scatter(i + 300) * Math.PI * 2 + t * (0.12 + 0.5 * easeIn(drawn)) * (1.3 - far / size);
      const x = ring.x + Math.cos(turn) * far;
      const y = ring.y + Math.sin(turn) * far * 0.62;
      if (y > ring.y + size * 0.13) continue;
      glow(g, x, y, size * (0.0025 + scatter(i + 600) * 0.004), SILVER, (0.35 + 0.65 * scatter(i + 40)) * span(t, 0.2, 0.9) * (1 - rush));
    }

    lots.forEach((lot, i) => {
      const land = this.lands(i, lots.length);
      const fall = lot.hero ? 0.95 : 0.6;
      const k = span(t, land - fall, land);
      const spread = lots.length === 1 ? 0 : ((i * 7) % lots.length) / (lots.length - 1) - 0.5;
      const depth = lots.length === 1 || i === lots.length - 1 ? 0.62 : 0.64 + scatter(i + 11) * 0.22;
      const end = at(0.5 + (i === lots.length - 1 && lots.length > 1 ? 0 : spread * 0.56), depth);
      const side = spread === 0 ? 1 : Math.sign(spread);
      const start = { x: end.x + side * size * (0.2 + scatter(i) * 0.14), y: ring.y - size * 0.3 };
      if (k > 0 && k < 1) {
        // Every star looks alike until a hero's catches fire partway down.
        const fire = lot.hero ? span(k, 0.35, 0.6) : 0;
        const go = k * k * 0.55 + k * 0.45;
        const x = mix(start.x, end.x, go);
        const y = mix(start.y, end.y, go);
        const back = Math.max(0, go - (0.3 + 0.35 * fire) * (0.4 + go));
        const fromX = mix(start.x, end.x, back);
        const fromY = mix(start.y, end.y, back);
        tail(g, x, y, fromX, fromY, size * 0.0022, SILVER, 1 - fire * 0.4);
        glow(g, x, y, size * (0.016 + 0.012 * fire), SILVER, 1);
        if (fire) {
          OPALS.forEach((color, n) => {
            const fan = (n - 2) * size * 0.012 * fire;
            tail(g, x, y, fromX + fan, fromY + Math.abs(fan) * 0.8, size * 0.0055, color, fire * 0.75);
          });
          opalGlow(g, x, y, size * 0.05 * fire, 0.9, t);
          for (let s = 0; s < 16; s++) {
            const slip = scatter(s + i * 5);
            const along = Math.max(0, go - slip * 0.4);
            glow(g, mix(start.x, end.x, along) + (scatter(s + 70) - 0.5) * size * 0.05 * slip, mix(start.y, end.y, along) + slip * size * 0.02, size * 0.004, OPALS[s % OPALS.length], fire * (1 - slip));
          }
        }
      }
      const since = t - land;
      if (since < 0) return;
      const calm = 1 - rush;
      const strike = Math.exp(-since * 5);
      const color = lot.hero ? opalAt(i, 0) : SILVER;
      // The strike, its ripple over the ice and the shaft that stays.
      glow(g, end.x, end.y, size * (0.05 + 0.13 * strike) * (lot.hero ? 1.7 : 1), color, strike * calm, 0.6);
      if (since < 0.7) {
        g.strokeStyle = color;
        g.globalAlpha = (1 - since / 0.7) ** 2 * calm;
        g.lineWidth = size * 0.0022;
        g.beginPath();
        g.ellipse(end.x, end.y, size * 0.13 * easeOut(since / 0.7), size * 0.032 * easeOut(since / 0.7), 0, 0, Math.PI * 2);
        g.stroke();
      }
      const shaft = easeOut(clamp(since / 0.35)) * calm * (0.75 + 0.15 * Math.sin(t * 5 + i));
      const tall = (end.y - ring.y) * (lot.hero ? 1.15 : 0.55);
      const wide = size * (lot.hero ? 0.03 : 0.011);
      const beam = g.createLinearGradient(0, end.y, 0, end.y - tall);
      beam.addColorStop(0, `${color}dd`);
      beam.addColorStop(1, `${color}00`);
      g.globalAlpha = shaft * 0.7;
      g.fillStyle = beam;
      g.fillRect(end.x - wide / 6, end.y - tall, wide / 3, tall);
      g.globalAlpha = shaft * 0.32;
      if (!lot.hero) g.fillRect(end.x - wide / 2, end.y - tall, wide, tall);
      else OPALS.forEach((hue, n) => {
        const band = g.createLinearGradient(0, end.y, 0, end.y - tall);
        band.addColorStop(0, hue);
        band.addColorStop(1, `${hue}00`);
        g.globalAlpha = shaft * 0.55;
        g.fillStyle = band;
        g.fillRect(end.x + ((n - 2.5) / 5) * wide * 1.6 + Math.sin(t * 2.4 + n) * wide * 0.18, end.y - tall, wide * 0.34, tall);
      });
      g.globalAlpha = 1;
      if (lot.hero) opalGlow(g, end.x, end.y, size * 0.1, shaft * 0.8, t, 0.4);
      else glow(g, end.x, end.y, size * 0.035, color, shaft * 0.8, 0.4);
    });

    // The ring gathers it all, then opens.
    const around = size * 0.107;
    const bright = lit * 0.55 + span(t, opens, opens + 0.3) * 0.45;
    for (let i = 0; i < 40; i++) {
      const turn = (i / 40) * Math.PI * 2 + t * 0.6;
      glow(g, ring.x + Math.cos(turn) * around, ring.y + Math.sin(turn) * around, size * (0.018 + 0.018 * bright), hero && t > opens - 0.1 ? opalAt(i * 0.4, t * 0.4) : SILVER, bright * 0.5);
    }
    const open = span(t, opens, opens + OPENING);
    rays(frame, ring.x, ring.y, easeOut(open), hero);
    if (hero) opalGlow(g, ring.x, ring.y, around * (0.4 + 2.4 * easeIn(open)), easeOut(open), t);
    else glow(g, ring.x, ring.y, around * (0.4 + 2.4 * easeIn(open)), SILVER, easeOut(open));
    g.globalCompositeOperation = 'source-over';
  }
};

// ---------- Lanterns climb the road to a shut gate, and it opens on the dawn ----------

/** The arch in the painting, in shares of its width and height. */
const ARCH = { left: 0.432, right: 0.568, top: 0.075, spring: 0.24, floor: 0.605 };

function arch(g: CanvasRenderingContext2D, at: (x: number, y: number) => { x: number; y: number }) {
  const a = at(ARCH.left, ARCH.floor);
  const b = at(ARCH.left, ARCH.spring);
  const top = at(0.5, ARCH.top);
  const c = at(ARCH.right, ARCH.spring);
  const d = at(ARCH.right, ARCH.floor);
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(b.x, b.y);
  g.quadraticCurveTo(b.x, mix(b.y, top.y, 0.75), top.x, top.y);
  g.quadraticCurveTo(c.x, mix(c.y, top.y, 0.75), c.x, c.y);
  g.lineTo(d.x, d.y);
  g.closePath();
}

const gate: Scene = {
  ground: 'assets/bg/bg_dawn_gate.webp',
  opens: (count) => (count === 1 ? 1.75 : 3.4),
  lands: (i, count) => pace(i, count, 1.3, count === 1 ? 1.4 : 3),
  draw(frame) {
    const { g, w, h, t, lots } = frame;
    const opens = this.opens(lots.length);
    const swing = easeInOut(span(t, opens - 0.15, opens + 0.7));
    const rush = easeIn(span(t, opens + 0.15, opens + OPENING));
    const hero = anyHero(lots);
    const { at, size } = ground(frame, 1 + 0.09 * easeInOut(span(t, 0, opens)) + rush * 2.6, 0.5, 0.36);
    const door = at(0.5, 0.36);
    const foot = at(0.5, ARCH.floor);
    // Night lies on everything but what stands beyond the gate.
    shade(frame, mix(1, 0.68 - 0.36 * swing, span(t, 0, 0.7)));

    // Two leaves of dark timber, hung on either side.
    g.save();
    arch(g, at);
    g.clip();
    if (swing > 0) { g.globalAlpha = swing; g.fillStyle = hero ? '#fff1fb' : '#eef4ff'; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
    const l = at(ARCH.left, ARCH.top);
    const r = at(ARCH.right, ARCH.floor);
    const leaf = ((r.x - l.x) / 2) * (1 - swing);
    for (const side of [-1, 1]) {
      const hinge = side < 0 ? l.x : r.x;
      const timber = g.createLinearGradient(hinge, 0, hinge - side * leaf, 0);
      timber.addColorStop(0, '#0b0809');
      timber.addColorStop(1, '#1f1717');
      g.fillStyle = timber;
      g.fillRect(side < 0 ? l.x : r.x - leaf, l.y, leaf, r.y - l.y);
      g.strokeStyle = '#050304';
      g.lineWidth = size * 0.0016;
      for (let plank = 1; plank < 5; plank++) {
        const x = hinge - side * leaf * (plank / 5);
        g.beginPath(); g.moveTo(x, l.y); g.lineTo(x, r.y); g.stroke();
      }
      g.fillStyle = '#060405';
      for (const y of [0.24, 0.42]) { const band = at(0, y).y; g.fillRect(side < 0 ? l.x : r.x - leaf, band, leaf, size * 0.009); }
    }
    g.restore();

    g.globalCompositeOperation = 'lighter';
    // Dawn presses at the seam, more with every lantern that arrives.
    const arrived = lots.reduce((sum, _, i) => sum + span(t, this.lands(i, lots.length), this.lands(i, lots.length) + 0.3), 0) / lots.length;
    const seam = (0.12 + 0.88 * arrived) * span(t, 0.5, 1.2) * (1 - swing);
    const light = g.createLinearGradient(0, at(0, ARCH.top).y, 0, foot.y);
    const dawn = hero && arrived > 0.95 ? OPALS[1] : '#ffd9a8';
    light.addColorStop(0, `${dawn}00`);
    light.addColorStop(0.5, dawn);
    light.addColorStop(1, `${dawn}aa`);
    g.fillStyle = light;
    g.globalAlpha = seam * 0.95;
    g.fillRect(door.x - size * 0.0011, at(0, ARCH.top).y, size * 0.0022, foot.y - at(0, ARCH.top).y);
    g.globalAlpha = 1;
    glow(g, foot.x, foot.y, size * 0.14 * seam, dawn, seam * 0.55, 0.22);

    lots.forEach((lot, i) => {
      const land = this.lands(i, lots.length);
      const walk = 1.25;
      const k = span(t, land - walk, land);
      if (k <= 0) return;
      // From beside the viewer up the road, then to a place on the arch.
      const go = easeInOut(k);
      const lane = lots.length === 1 ? 0.3 : (i % 2 ? 1 : -1) * (0.25 + 0.75 * scatter(i + 3));
      const near = { x: w / 2 + lane * w * 0.46, y: h * 1.08 };
      // They fill the arch from both feet, and the last one takes its crown.
      const step = Math.floor(i / 2) / lots.length;
      const last = i === lots.length - 1;
      const turn = last ? Math.PI / 2 : i % 2 ? step * Math.PI : Math.PI * (1 - step);
      const rest = last ? at(0.5, 0.04) : at(0.5 + Math.cos(turn) * 0.088, 0.27 - Math.sin(turn) * 0.225);
      const road = { x: mix(near.x, foot.x, 0.72), y: mix(near.y, foot.y, 0.8) };
      const x = (1 - go) ** 2 * near.x + 2 * (1 - go) * go * road.x + go * go * rest.x;
      const y = (1 - go) ** 2 * near.y + 2 * (1 - go) * go * road.y + go * go * rest.y + Math.sin(t * 5 + i) * h * 0.006 * (1 - go);
      const big = size * mix(0.075, 0.021, go);
      const fire = lot.hero ? span(k, 0.55, 0.85) : 0;
      const alight = clamp(k * 5) * (1 - rush);
      const since = t - land;
      const flare = since >= 0 ? Math.exp(-since * 4.5) : 0;
      glow(g, x, y, big * (1 + 1.6 * flare), SILVER, alight * (1 - fire) * 0.95);
      if (fire) opalGlow(g, x, y, big * (2.4 + 2.4 * flare), alight * fire, t + i);
      // Its light passes over the stones.
      const under = mix(h * 1.06, foot.y + size * 0.01, go);
      glow(g, x, Math.max(y, under), big * 2.6, lot.hero && fire > 0.5 ? opalAt(i, t * 0.6) : SILVER, alight * 0.26 * (1 - go * 0.6), 0.25);
      for (let s = 1; s < 7; s++) glow(g, x + (scatter(s + i * 9) - 0.5) * big, y + s * big * 0.32 * (1 - go), big * 0.14, SILVER, alight * (1 - go) * 0.5);
    });

    const open = span(t, opens - 0.1, opens + OPENING);
    rays(frame, door.x, door.y, easeOut(open) * 0.9, hero, 26);
    if (hero) opalGlow(g, door.x, door.y, size * (0.08 + 0.34 * easeIn(open)), easeOut(open) * 0.9, t);
    else glow(g, door.x, door.y, size * (0.08 + 0.34 * easeIn(open)), '#ffe9cb', easeOut(open) * 0.9);
    glow(g, foot.x, foot.y + size * 0.03, size * 0.3 * easeOut(open), hero ? OPALS[2] : '#ffe2b8', open * 0.7, 0.3);
    g.globalCompositeOperation = 'source-over';
    vignette(frame, door.x, door.y, Math.min(w, h) * 0.3, 0.75 * (1 - rush));
  }
};

// ---------- A rough stone hangs in the dark, and breaks open on opal ----------

type Point = readonly [number, number];
/** The rim and the inner ridge of the stone, on a circle of radius 1, with the shards between them. */
/** Traces a shard about a middle point, at a size. */
function trace(g: CanvasRenderingContext2D, shard: readonly Point[], size: number, mx = 0, my = 0) {
  for (const [i, [x, y]] of shard.entries()) {
    if (i) g.lineTo((x - mx) * size, (y - my) * size);
    else g.moveTo((x - mx) * size, (y - my) * size);
  }
  g.closePath();
}
const SHARDS: readonly (readonly Point[])[] = (() => {
  const rim = Array.from({ length: 11 }, (_, i): Point => {
    const turn = (i / 11) * Math.PI * 2 - Math.PI / 2 + (scatter(i + 4) - 0.5) * 0.28;
    const far = 0.86 + scatter(i + 20) * 0.26;
    return [Math.cos(turn) * far * 0.82, Math.sin(turn) * far * 1.12];
  });
  const ridge = Array.from({ length: 6 }, (_, i): Point => {
    const turn = (i / 6) * Math.PI * 2 - Math.PI / 2 + (scatter(i + 60) - 0.5) * 0.5;
    const far = 0.42 + scatter(i + 70) * 0.16;
    return [Math.cos(turn) * far * 0.8, Math.sin(turn) * far * 1.1];
  });
  const outer = rim.flatMap((point, i) => {
    const next = rim[(i + 1) % 11];
    const a = ridge[Math.floor((i * 6) / 11)];
    const b = ridge[Math.floor((((i + 1) % 11) * 6) / 11)];
    return a === b ? [[point, next, a]] : [[point, next, b], [point, b, a]];
  });
  return [...outer, ...ridge.map((point, i) => [point, ridge[(i + 1) % 6], [0.04, -0.06] as Point])];
})();

const stone: Scene = {
  opens: (count) => (count === 1 ? 1.6 : 3.4),
  lands: (i, count) => pace(i, count, 1, count === 1 ? 1.05 : 2.95),
  draw(frame) {
    const { g, w, h, t, lots, art } = frame;
    const opens = this.opens(lots.length);
    const hero = anyHero(lots);
    const count = lots.length;
    const r = Math.min(w * 0.3, h * 0.27);
    const struck = lots.map((_, i) => t - this.lands(i, count));
    const shake = struck.reduce((sum, since) => sum + (since >= 0 ? Math.exp(-since * 9) : 0), 0) * r * 0.02 + easeIn(span(t, opens - 0.5, opens)) * r * 0.02;
    const cx = w / 2 + Math.sin(t * 71) * shake;
    const cy = h * 0.5 + Math.cos(t * 83) * shake + Math.sin(t * 1.3) * r * 0.02;
    const broken = struck.filter((since) => since >= 0).length / count;
    const burst = span(t, opens, opens + OPENING);
    const color = hero && broken === 1 ? OPALS[3] : SILVER;
    shade(frame, 1);

    // Dust hangs in the dark and is drawn toward the stone.
    g.globalCompositeOperation = 'lighter';
    glow(g, cx, cy, r * (2.3 + broken), hero && broken === 1 ? '#4a3a78' : '#26304a', span(t, 0, 0.8) * (0.5 + 0.5 * broken));
    for (let i = 0; i < 70; i++) {
      const life = (scatter(i) + t * (0.16 + 0.25 * broken)) % 1;
      const turn = scatter(i + 200) * Math.PI * 2 + life * 0.9;
      const far = r * mix(3.6, 0.9, life);
      glow(g, cx + Math.cos(turn) * far, cy + Math.sin(turn) * far * 0.8, r * 0.02 * (0.5 + scatter(i + 9)), hero && broken === 1 ? opalAt(i, 0) : SILVER, Math.sin(life * Math.PI) * 0.6 * span(t, 0.2, 1) * (1 - burst));
    }
    rays(frame, cx, cy, broken ** 2 * 0.35 * (1 - burst) + easeOut(burst), hero && broken === 1);

    // Light inside, seen wherever the shards have parted.
    const rise = easeOut(span(t, 0.1, 1));
    const size = r * (0.86 + 0.14 * rise);
    const core = size * (0.9 + 0.1 * broken) * (1 + easeIn(burst) * 6);
    if (hero && broken === 1) opalGlow(g, cx, cy, core * 1.5, 0.85, t);
    else glow(g, cx, cy, core * 1.35, color, 0.95 * broken);
    g.globalCompositeOperation = 'source-over';
    if (broken > 0) {
      g.save();
      g.translate(cx, cy);
      g.beginPath();
      for (const shard of SHARDS) trace(g, shard, core * 0.97);
      g.globalAlpha = clamp(broken * 1.4);
      g.fillStyle = hero && broken === 1 && art.opal ? art.opal : '#dfe8fa';
      g.fill();
      g.restore();
    }

    // The dark shell. Each result knocks a share of its shards loose.
    SHARDS.forEach((shard, i) => {
      const order = (i * 11) % SHARDS.length;
      const when = this.lands(Math.min(count - 1, Math.floor((order / SHARDS.length) * count)), count);
      const since = t - when;
      const mx = shard.reduce((sum, [x]) => sum + x, 0) / shard.length;
      const my = shard.reduce((sum, [, y]) => sum + y, 0) / shard.length;
      // Loose shards hang close by until the stone gives way.
      const loose = since > 0 ? 0.07 + 0.3 * easeOut(clamp(since / 0.5)) * (0.4 + scatter(i) * 0.9) : 0;
      const out = loose + easeOut(burst) * (3.5 + scatter(i + 5) * 3);
      const spin = since > 0 ? (scatter(i + 31) - 0.5) * (Math.min(since, 1) * 0.5 + burst * 5) : 0;
      const away = Math.hypot(mx, my) || 1;
      g.save();
      g.translate(cx + (mx + (mx / away) * out) * size, cy + (my + (my / away) * out) * size);
      g.rotate(spin);
      g.beginPath();
      trace(g, shard, size * 1.004, mx, my);
      // Flat cel-shaded faces, lit from the upper left, with a wet edge.
      const facing = clamp(0.5 - mx * 0.45 - my * 0.5 + (scatter(i + 77) - 0.5) * 0.45);
      const tone = (dark: number, bright: number) => Math.round(mix(dark, bright, facing));
      g.globalAlpha = rise * (1 - easeIn(burst));
      g.fillStyle = `rgb(${tone(24, 84)} ${tone(22, 79)} ${tone(36, 110)})`;
      g.fill();
      g.strokeStyle = '#07060c';
      g.lineWidth = Math.max(1, r * 0.008);
      g.stroke();
      // A loose shard is lit on the side that faces the light within.
      if (since > 0) {
        const edge = g.createLinearGradient(-(mx / away) * size * 0.2, -(my / away) * size * 0.2, (mx / away) * size * 0.22, (my / away) * size * 0.22);
        edge.addColorStop(0, `${color}cc`);
        edge.addColorStop(0.55, `${color}22`);
        edge.addColorStop(1, `${color}00`);
        g.fillStyle = edge;
        g.fill();
      }
      g.restore();
    });
    // A glint crosses the whole stone before the first blow.
    const glint = span(t, 0.35, 0.95);
    if (glint > 0 && glint < 1) {
      g.globalCompositeOperation = 'lighter';
      glow(g, cx + mix(-1, 1, glint) * r, cy - r * 0.5 + glint * r * 0.6, r * 0.32, SILVER, Math.sin(glint * Math.PI) * 0.5);
    }

    // Each blow throws sparks: opal ones for a hero.
    g.globalCompositeOperation = 'lighter';
    struck.forEach((since, i) => {
      if (since < 0 || since > 0.8) return;
      const k = since / 0.8;
      const turn = scatter(i + 400) * Math.PI * 2;
      const hot = lots[i].hero;
      glow(g, cx + Math.cos(turn) * r * 0.6, cy + Math.sin(turn) * r * 0.7, r * (hot ? 1.5 : 0.7) * (1 - k * 0.5), hot ? OPALS[1] : SILVER, (1 - k) ** 3);
      for (let s = 0; s < (hot ? 34 : 14); s++) {
        const go = turn + (scatter(s + i * 40) - 0.5) * (hot ? 6 : 2.2);
        const far = r * (0.7 + easeOut(k) * (0.5 + scatter(s + 80) * 1.6));
        glow(g, cx + Math.cos(go) * far, cy + Math.sin(go) * far + k * k * r * 0.35, r * 0.032 * (1 - k), hot ? OPALS[s % OPALS.length] : SILVER, 1 - k);
      }
    });
    g.globalCompositeOperation = 'source-over';
  }
};

const SCENES: Record<StagedId, Scene> = { stars, gate, stone };

const images = new Map<string, Promise<HTMLImageElement | undefined>>();
function load(path: string) {
  let ready = images.get(path);
  if (!ready) {
    const image = new Image();
    image.src = path;
    ready = image.decode().then(() => image, () => { images.delete(path); return undefined; });
    images.set(path, ready);
  }
  return ready;
}

/** Fetches what every scene needs, so the first summon starts at once. */
export function prepareScenes() {
  for (const { ground: path } of Object.values(SCENES)) if (path) void load(path);
  void load('assets/opal_fire.webp');
}

let last: SceneId | undefined;
let trial: SceneId | undefined;
/** Plays one candidate for every summon until it is set to nothing. */
export function tryScene(id: SceneId | undefined) { trial = id; }
/** Any scene but the one just seen. Which one comes says nothing about the results. */
export function nextScene(): SceneId {
  if (trial) return trial;
  const others = SCENE_IDS.filter((id) => id !== last);
  last = others[Math.floor(Math.random() * others.length) % others.length];
  return last;
}

/** Plays a scene to its end on a canvas. Stops early and says nothing once `stop` is called. */
export function playScene(canvas: HTMLCanvasElement, id: SceneId, lots: readonly Lot[], hear: (cue: SummonCue, rate: number) => void, done: () => void): Playing {
  if ((LIGHT_IDS as readonly string[]).includes(id)) return playLight(canvas, id as LightId, lots, hear, done);
  const scene = SCENES[id as StagedId];
  const g = canvas.getContext('2d')!;
  const opens = scene.opens(lots.length);
  const cues: [number, SummonCue, number][] = [
    // Its swell takes this long to reach its height, which falls as the way opens.
    [Math.max(0, opens - 1.8), 'gather', Math.max(1, 1.8 / opens)],
    ...lots.map((lot, i): [number, SummonCue, number] => [scene.lands(i, lots.length), lot.hero ? 'herald' : 'land', lot.hero ? 1 : 0.94 + (i / Math.max(1, lots.length - 1)) * 0.3]),
    [opens, 'burst', 1]
  ];
  cues.sort((a, b) => a[0] - b[0]);
  let frame = 0;
  let stopped = false;
  let played = 0;
  const art: Art = { opal: null };

  function draw(t: number) {
    const box = canvas.getBoundingClientRect();
    // Soft light needs no more than this, and phones keep their frame rate.
    const sharp = Math.min(devicePixelRatio, 1.5, 1920 / Math.max(1, box.width));
    const w = Math.max(1, Math.round(box.width * sharp));
    const h = Math.max(1, Math.round(box.height * sharp));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = NIGHT;
    g.fillRect(0, 0, w, h);
    scene.draw({ g, w, h, t, lots, art });
    shade({ g, w, h, t, lots, art }, easeIn(span(t, opens + OPENING * 0.55, opens + OPENING)), anyHero(lots) ? '#fbf3ff' : '#eef2fb');
  }

  void Promise.all([scene.ground ? load(scene.ground) : undefined, load('assets/opal_fire.webp')]).then(([painting, opal]) => {
    if (stopped) return;
    art.ground = painting;
    art.opal = opal ? g.createPattern(opal, 'repeat') : null;
    let start = 0;
    const step = (now: number) => {
      start ||= now;
      const t = (now - start) / 1000;
      draw(t);
      while (played < cues.length && cues[played][0] <= t) { hear(cues[played][1], cues[played][2]); played++; }
      if (t < opens + OPENING) frame = requestAnimationFrame(step);
      else done();
    };
    frame = requestAnimationFrame(step);
  });
  return { stop() { stopped = true; cancelAnimationFrame(frame); }, draw, ends: opens + OPENING };
}
