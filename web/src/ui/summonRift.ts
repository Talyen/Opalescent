// The rift a summon comes through. A dark skin covers the first result until the player cuts it open, and the
// tears themselves show what is behind. The canvas is drawn over the page, clear wherever the skin is gone.
// The shader is a pure function of a few numbers, so any moment can be drawn on its own.
import type { SummonCue } from '../audio';

/** One result: whether a hero answers. Weapons cut silver and a hero turns the light to opal. */
export type Lot = { hero: boolean };
/** A painting to cut through instead of the dark, and where a narrow window stands across it, from 0 to 1. */
export interface Skin { image: HTMLImageElement; face: number }

const SHADER = `#version 300 es
precision highp float;
uniform vec2 R;      // size in pixels
uniform float T;     // seconds
uniform float S;     // seconds since the first cut, negative before it
uniform float C;     // how much light has gathered, 0 to 1
uniform float O;     // the opening, 0 to 1
uniform float E;     // how clearly what is behind shows, 0 to 1
uniform float H;     // how far the light has turned to opal
uniform float K;     // the last cut, 1 fading to 0
uniform vec4 Q[11];  // each cut: a point on it, its angle and the seconds since it was made
uniform float F[11]; // whether a hero made it
uniform int N;
uniform sampler2D A; // the painting being cut
uniform vec4 B;      // how that painting fills the screen
uniform float W;     // whether there is one
out vec4 color;
const float TAU = 6.2831853;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p) { return vec2(hash(p + 3.7), hash(p + 41.3)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return v; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
/** Opal is milk with color in it: sea green, rose, gold, violet and sky, never a pure hue. */
vec3 opal(float x) {
  vec3 c[6] = vec3[6](vec3(.38, .93, .82), vec3(.50, .74, 1.), vec3(.70, .56, 1.), vec3(1., .56, .80), vec3(1., .80, .56), vec3(.38, .93, .82));
  x = fract(x) * 5.; int i = int(x); float f = x - float(i);
  return mix(c[i], c[i + 1], f * f * (3. - 2. * f));
}
const vec3 SILVER = vec3(.62, .76, 1.);
vec3 lightOf(float x) { return mix(SILVER * (.8 + .2 * sin(x * TAU)), opal(x) * 1.25, H); }
vec3 lit(int i, float x) { return F[i] > .5 ? opal(x) * 1.4 : SILVER; }
/** The skin at a place: dark folded cloth, or the painting before this one. */
vec3 skin(vec2 p) {
  if (W > .5) {
    vec2 s = clamp((p * min(R.x, R.y) + R) / 2. / R, 0., 1.);
    vec3 c = texture(A, s * B.xy + B.zw).rgb;
    c = mix(c, vec3(.03, .027, .045), .9 * smoothstep(.58, 0., s.y));
    return mix(c, vec3(.03, .027, .045), .62 * smoothstep(.52, 0., s.x));
  }
  float fold = fbm(p * 1.3 + vec2(T * .03, 0)), weave = fbm(vec2(p.x * 2. + p.y * 3., p.y * .8) * 1.6 + fold * 2.);
  vec3 c = vec3(.007, .007, .014) + SILVER * pow(weave, 4.) * .16;
  c += lightOf(weave) * pow(abs(sin(weave * 14. + fold * 6.)), 14.) * (.02 + .06 * C);
  vec2 edge = gl_FragCoord.xy / R - .5;
  return 1. - exp(-c * 1.25 * (1. - 1.1 * dot(edge, edge)));
}
/** What burns behind the skin before anything can be made out. */
vec3 beyond(vec2 p) {
  vec2 w = vec2(fbm(p * 1.5 + T * .12), fbm(p * 1.5 + 7. - T * .1)); float f = fbm(p * 2. + w * 2.4);
  return lightOf(f * 1.5 + w.x * .7) * (.5 + 2.6 * f * f);
}
/** Where the skin is gone (below zero), which part of it lies here, and the light on it. */
void rift(vec2 p, out float inside, out vec2 from, out float shade, out vec3 glow) {
  inside = 1e9; from = p; shade = 1.; glow = vec3(0); float plate = 0.;
  // The newest cut moved last, so it is undone first.
  for (int i = N - 1; i >= 0; i--) {
    float since = Q[i].w; if (since < 0.) continue;
    vec2 q = (from - Q[i].xy) * rot(Q[i].z), dir = vec2(cos(Q[i].z), -sin(Q[i].z)), n = vec2(sin(Q[i].z), cos(Q[i].z));
    float on = clamp(since / .1, 0., 1.), hero = F[i], side = q.y < 0. ? -1. : 1.;
    float part = clamp(O * 1.45 - .045 * float(i), 0., 1.); part = part * part * (1.6 - .6 * part);
    float gap = (mix(.005, .026, hero) + (i == 0 ? .012 + .03 * C : 0.)) * (1. - exp(-since * 5.)) + part * 1.5;
    float reach = smoothstep(mix(.05, 5., on), mix(.0, 4.4, on), abs(q.x));
    gap *= reach;
    float d = abs(q.y) - gap;
    inside = min(inside, d);
    glow += lit(i, q.x * .4 + T * .3) * exp(-max(0., d) * mix(38., 12., hero)) * (.18 + .5 * hero + .3 * C * float(i == 0)) * reach * (1. - .7 * O);
    glow += vec3(1.1) * exp(-abs(q.y) * 90.) * exp(-since * 9.) * reach * 3.;
    // A line of light runs the length of the blade.
    glow += (lit(i, .2) + .5) * exp(-abs(q.y) * 30.) * exp(-pow((q.x - (since * 14. - 2.5)) * 1.6, 2.)) * 2.;
    from -= side * (n * gap + dir * (gap * .45 + .012 * on * reach));
    plate += side * (hash(float(i) + 2.) - .4) * on;
  }
  shade = 1. + plate * .09;
  glow += (lightOf(p.x + p.y + T * .2) + .4) * exp(-abs(inside) * 190.) * (.55 + .6 * C);
  // Each piece is a cut plate, so its face catches the light as it goes.
  glow += lightOf(plate * .3 + from.x * .2) * .10 * abs(plate) * (C * .4 + O) * step(0., inside);
}
void main() {
  vec2 uv = (gl_FragCoord.xy * 2. - R) / min(R.x, R.y);
  uv += vec2(sin(T * 99.), cos(T * 87.)) * .013 * K * K * (1. - W);
  vec2 p = uv * (1. - .08 * C * (1. - W));
  if (S < 0.) {
    // A glint runs where a blade would.
    vec2 q = p * rot(Q[0].z); float run = (fract(T * .55) * 5. - 2.5) * (1. - W);
    vec3 c = SILVER * exp(-abs(q.y) * 165.) * (.38 + .9 * exp(-pow((q.x - run) * 2.2, 2.))) * smoothstep(1.6, .4, abs(q.x));
    c += SILVER * .0022 / (length(q - vec2(run, 0)) + .012) * smoothstep(1.6, .6, abs(run));
    color = vec4(skin(p) + 1. - exp(-c), 1); return;
  }
  float inside, shade; vec2 from; vec3 glow;
  rift(p, inside, from, shade, glow);
  float gone = smoothstep(.004, -.004, inside);
  vec3 c = clamp(skin(from) * shade, 0., 1.);
  // Behind the skin there is only light at first. It thins until what stands there can be seen.
  vec3 deep = 1. - exp(-beyond(p) * (.75 + C * .7 + K * .5));
  float veil = 1. - E;
  float cover = mix(1., veil, gone);
  vec3 light = 1. - exp(-glow * 1.2);
  light = light * mix(1., 1. - .82 * E, gone) + deep * E * (1. - E) * gone * .9;
  light *= 1. - smoothstep(.55, .95, O);
  c = mix(c, deep, gone) * cover;
  // Light is added over whatever shows, so the painting is lit rather than hidden.
  color = vec4(c + light * (1. - c), cover);
}
`;



/** Seconds from the swell beginning to its height, which falls as the way opens. */
const SWELL = 0.8;
/** The rift cuts itself if nobody does. */
const UNCUT = 3.2;
const OPENING = 1.05;
const TURNING = 0.85;
/** The angle the glint shows. */
const SLANT = -0.42;

/**
 * When each result's cut is made, in seconds from the player's. Weapons go by in a flurry. Then a breath, and each
 * hero is cut on a beat of its own, so the last strokes can be counted.
 */
export function cutTimes(lots: readonly Lot[]): number[] {
  const weapons = lots.filter((lot) => !lot.hero).length;
  const beat = Math.max(0.2, 0.38 - 0.03 * (lots.length - weapons));
  const last = weapons > 1 ? 0.5 + 0.2 * (weapons - 1) : 0.5;
  let hero = 0;
  return lots.map((lot, i) => (lot.hero ? (weapons ? last + 0.42 : 0.6) + beat * hero++ : weapons === 1 ? last : 0.5 + (last - 0.5) * (i / (weapons - 1)) ** 0.85));
}

const smooth = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
const scatter = (seed: number) => { const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

function program(gl: WebGL2RenderingContext) {
  const made = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0, 1); }'], [gl.FRAGMENT_SHADER, SHADER]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.bindAttribLocation(made, 0, 'p');
  gl.linkProgram(made);
  if (gl.getProgramParameter(made, gl.LINK_STATUS)) return made;
  console.warn('The rift could not be drawn', gl.getAttachedShaders(made)?.map((s) => gl.getShaderInfoLog(s)).join('\n'));
  return null;
}

/** What the rift tells the page as it plays. */
export interface Hearing {
  hear: (cue: SummonCue, rate: number) => void;
  /** The skin covers everything, so what lies behind may be put in place. */
  covered: () => void;
  /** The skin starts to go for good. */
  opening: () => void;
  done: () => void;
}

export interface Rift {
  /** Waits for the player's cut, for `patience` seconds at most, then makes one more for each result. Heroes come last. */
  begin: (lots: readonly Lot[], patience?: number) => void;
  /** Cuts through a painting at once, onto what follows it. */
  turn: (skin: Skin, hero: boolean) => void;
  /** A press or swipe. Says whether the rift used it. */
  press: (x: number, y: number, x2: number, y2: number) => boolean;
  /** Draws one moment, for looking at stills. */
  draw: (s: number) => void;
  halt: () => void;
  stop: () => void;
}

/** Kept between summons. Making it stops the page while the graphics chip compiles the skin. */
let kept: ReturnType<typeof makeSurface> = null;

function makeSurface() {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
  const made = gl && program(gl);
  if (!gl || !made) return null;
  gl.useProgram(made);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
  const at = Object.fromEntries(['R', 'T', 'S', 'C', 'O', 'E', 'H', 'K', 'Q', 'F', 'N', 'B', 'W'].map((name) => [name, gl.getUniformLocation(made, name)]));
  const surface = {
    canvas, gl, at,
    /** Lets go of the last painting and of the full-screen picture. */
    clear() {
      canvas.width = canvas.height = 1;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
  };
  surface.clear();
  return surface;
}

/** Gets the rift ready to draw, so the first summon does not wait for it. */
export function prepareRift() {
  if (kept?.gl.isContextLost()) kept = null;
  kept ??= makeSurface();
  if (!kept) return;
  // Drawn once, since the last of the work is done at the first use.
  kept.gl.drawArrays(kept.gl.TRIANGLES, 0, 3);
}

/** Draws in place of the canvas given. Nothing when this device cannot draw it. */
export function openRift(place: HTMLCanvasElement, on: Hearing): Rift | undefined {
  prepareRift();
  if (!kept) return undefined;
  const { canvas, gl, at, clear } = kept;
  clear();
  place.replaceWith(canvas);

  let lots: readonly Lot[] = [];
  /** When each result's cut is made, in seconds from the first. */
  let due: number[] = [];
  /** Each cut: a point on it and its angle. The first is the player's. */
  let cuts: [number, number, number][] = [];
  let tail = 0;
  let lasts = OPENING;
  let turning = false;
  let heroic = false;
  let skin: Skin | undefined;
  let from = Number.POSITIVE_INFINITY;
  let clock = 0;
  let wait = UNCUT;
  let frame = 0;
  let made_ = 0;
  let said = { swell: false, open: false, cut: false };
  // Every pixel is worked out in full, so big screens draw fewer of them. A slow machine draws fewer still.
  let sharp = 1;
  const flat = new Float32Array(44);
  const flags = new Float32Array(11);
  const opens = () => (due.at(-1) ?? 0) + tail;

  /** Spreads the results' cuts along the first one, whatever the shape of the screen. */
  function lay([x, y, angle]: [number, number, number]) {
    const box = canvas.getBoundingClientRect();
    const half = Math.min(box.width, box.height) || 1;
    const [c, s] = [Math.cos(angle), -Math.sin(angle)];
    const reach = 0.86 * Math.min(box.width / half / Math.max(0.01, Math.abs(c)), box.height / half / Math.max(0.01, Math.abs(s)));
    const weapons = lots.filter((lot) => !lot.hero).length;
    const heroes = lots.length - weapons;
    cuts = [[x, y, angle], ...lots.map((lot, i): [number, number, number] => {
      if (lot.hero) {
        // Heroes march along the first cut in order, evenly spaced and nearly side by side, so none hides another.
        const k = i - weapons;
        const along = ((k + 0.5) / heroes - 0.5) * 2 * reach * Math.min(0.9, 0.2 + 0.12 * heroes);
        return [x * 0.4 + c * along, y * 0.4 + s * along, angle - 1.25 + (scatter(k + 9) - 0.5) * 0.6 / (heroes + 1)];
      }
      // Weapons that follow one another land apart.
      const place = weapons === 1 ? 0 : ((((i * 7 + 3) % weapons) + 0.5) / weapons - 0.5) * 2 * reach;
      const off = (scatter(i + 4) - 0.5) * 0.35;
      const turn = angle + (scatter(i + 9) - 0.5) * 1.5 + (i % 2 ? 1 : -1);
      return [x * 0.4 + c * place - s * off, y * 0.4 + s * place + c * off, turn];
    })];
  }

  function paint(t: number, s: number) {
    const box = canvas.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio, 1400 / Math.max(1, box.width, box.height)) * sharp;
    const w = Math.max(1, Math.round(box.width * scale));
    const h = Math.max(1, Math.round(box.height * scale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    let light = turning && heroic ? smooth(s / 0.25) : 0;
    let gathered = 0;
    let kick = s >= 0 ? Math.exp(-s * 6) * 0.7 : 0;
    let seen = 0;
    flags.fill(0);
    cuts.forEach((cut, i) => {
      const lot = lots[i - 1];
      const since = i ? s - due[i - 1] : s;
      flat.set([...cut, Number.isFinite(since) ? since : -1], i * 4);
      flags[i] = (lot ? lot.hero : turning && heroic) ? 1 : 0;
      if (!lot) return;
      gathered += smooth(since / 0.35) / lots.length;
      if (since >= 0) kick = Math.max(kick, Math.exp(-since * 6) * (lot.hero ? 1 : 0.45));
      if (lot.hero) light = Math.max(light, smooth(since / 0.5));
      // Nothing can be made out until the last hero is cut.
      if (lot.hero && i === lots.length) seen = 0.8 * smooth((since - 0.2) / 0.6);
    });
    const way = opens();
    const open = Math.min(1, Math.max(0, (s - way) / lasts));
    if (turning) seen = smooth(s / 0.3);
    gl!.viewport(0, 0, w, h);
    gl!.uniform2f(at.R, w, h);
    gl!.uniform1f(at.T, t);
    gl!.uniform1f(at.S, Number.isFinite(s) ? s : -1);
    gl!.uniform1f(at.C, Number.isFinite(s) ? Math.max(0, turning ? smooth(s / 0.4) * 0.5 : 0.62 * gathered + 0.38 * smooth(s / way) * (lots.length === 1 ? 1 : 0.4 + 0.6 * gathered)) : 0);
    gl!.uniform1f(at.O, open);
    gl!.uniform1f(at.E, Math.max(seen, smooth(open / 0.45)));
    gl!.uniform1f(at.H, light);
    gl!.uniform1f(at.K, kick);
    gl!.uniform4fv(at.Q, flat);
    gl!.uniform1fv(at.F, flags);
    gl!.uniform1i(at.N, cuts.length);
    gl!.uniform1f(at.W, skin ? 1 : 0);
    if (skin) {
      const [wide, tall] = [skin.image.naturalWidth / skin.image.naturalHeight, w / h];
      const [x, y] = tall < wide ? [tall / wide, 1] : [1, wide / tall];
      gl!.uniform4f(at.B, x, y, (1 - x) * skin.face, (1 - y) / 2);
    }
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }

  function run() {
    cancelAnimationFrame(frame);
    clock = 0;
    made_ = 0;
    said = { swell: false, open: false, cut: false };
    let before = 0;
    let slow = 0;
    let started = false;
    const step = (now: number) => {
      // The first frame pays for compiling, so the clock starts after it.
      if (!started) { started = true; paint(0, turning ? 0 : Number.NEGATIVE_INFINITY); on.covered(); frame = requestAnimationFrame(step); return; }
      const gap = before ? Math.min(100, now - before) : 0;
      before = now;
      clock += gap / 1000;
      slow = gap > 24 ? slow + 1 : Math.max(0, slow - 0.25);
      if (slow > 6 && sharp > 0.45) { sharp *= 0.75; slow = 0; }
      if (!Number.isFinite(from) && clock > wait) from = clock;
      const s = clock - from;
      paint(clock, s);
      if (s >= 0) {
        if (!said.cut) { said.cut = true; on.hear('cut', 1); }
        while (made_ < lots.length && due[made_] <= s) {
          // Each hero's cut rings a little higher than the one before.
          const met = lots.slice(0, made_).filter((lot) => lot.hero).length;
          on.hear(lots[made_].hero ? 'hero' : 'land', lots[made_].hero ? 1 + 0.06 * met : 0.92 + 0.28 * (made_ / Math.max(1, lots.length - 1)));
          made_++;
        }
        if (!turning && !said.swell && opens() - s <= SWELL) { said.swell = true; on.hear('swell', 1); }
        if (!said.open && s >= opens()) { said.open = true; if (!turning) on.hear('open', 1); on.hear('reveal', 1); on.opening(); }
      }
      if (s < opens() + lasts) frame = requestAnimationFrame(step);
      else on.done();
    };
    frame = requestAnimationFrame(step);
  }

  return {
    begin(next, patience = UNCUT) {
      wait = patience;
      lots = next;
      turning = false;
      skin = undefined;
      due = cutTimes(lots);
      // A hero's cut is given long enough to be made out before everything goes.
      tail = lots.some((lot) => lot.hero) ? 0.95 : 0.65;
      lasts = OPENING;
      from = Number.POSITIVE_INFINITY;
      lay([0, 0, SLANT]);
      run();
    },
    turn(next, hero) {
      lots = [];
      due = [];
      tail = 0.22;
      lasts = TURNING;
      turning = true;
      heroic = hero;
      skin = next;
      from = 0;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, next.image);
      lay([0, 0, SLANT]);
      run();
    },
    press(x, y, x2, y2) {
      if (turning || Number.isFinite(from)) return false;
      const box = canvas.getBoundingClientRect();
      const half = Math.min(box.width, box.height) / 2;
      // A swipe sets the line. A tap cuts through that point.
      const swiped = Math.hypot(x2 - x, y2 - y) > 24;
      const place: [number, number] = [((x + x2) / 2 - box.left - box.width / 2) / half, (box.top + box.height / 2 - (y + y2) / 2) / half];
      lay([...place, swiped ? Math.atan2(y2 - y, x2 - x) : SLANT]);
      from = clock;
      return true;
    },
    draw: (s) => paint(Math.max(0, s), s < 0 ? Number.NEGATIVE_INFINITY : s),
    halt() { cancelAnimationFrame(frame); },
    stop() {
      cancelAnimationFrame(frame);
      // The page is still fading out around it. Another summon may have taken it by the time that ends.
      const home = canvas.parentElement;
      window.setTimeout(() => {
        if (canvas.parentElement !== home) return;
        canvas.remove();
        clear();
      }, 800);
    }
  };
}
