// The rift a summon comes through. A dark skin covers the first result until the player cuts it open, and the
// tears themselves show what is behind. The canvas is drawn over the page, clear wherever the skin is gone.
// Each shader is a pure function of a few numbers, so any moment can be drawn on its own.
import { RIFT_IDS, type RiftId, type SummonCue } from '../audio';

/** One result: whether a hero answers. Weapons cut silver and a hero turns the light to opal. */
export type Lot = { hero: boolean };
/** A painting to cut through instead of the dark, and where a narrow window stands across it, from 0 to 1. */
export interface Skin { image: HTMLImageElement; face: number }

const COMMON = `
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
/** Distance to a lens-shaped cut, how far along it, and how far it gapes there. */
vec3 gape(vec2 p, vec2 at, float ang, float len, float wide, float seed, float rough) {
  vec2 q = (p - at) * rot(ang); float s = q.x / len;
  float torn = ((noise(vec2(q.x * 7. + seed, 1.)) - .5) * .35 + (noise(vec2(q.x * 26. + seed, 5.)) - .5) * .14) * rough;
  float lens = wide * pow(max(0., 1. - s * s), .85) * (1. + torn * 1.3);
  return vec3(abs(q.y + torn * wide * .35) - lens + max(0., abs(s) - 1.) * len, s, lens);
}
/** Motes thrown from the first cut. */
vec3 motes(vec2 p, vec2 drift, float size) {
  vec3 c = vec3(0); vec2 dir = vec2(cos(Q[0].z), -sin(Q[0].z));
  for (int i = 0; i < 26; i++) {
    float f = float(i), born = hash(f + .5) * .9; if (S < born * .4) continue;
    float life = fract(S * (.5 + .4 * hash(f + 2.)) + born), s = hash(f + 11.) * 2. - 1.;
    vec2 up = vec2(-dir.y, dir.x) * (hash(f + 6.) > .5 ? 1. : -1.);
    vec2 at = Q[0].xy + dir * s * 1.5 + up * life * (.25 + .7 * hash(f + 8.)) + drift * life;
    float w = length(p - at); c += lightOf(hash(f)) * (size / (w * w + size * .24)) * (1. - life) * (.25 + C);
  }
  return c * (1. - O);
}
/** Each version says where the skin is gone (below zero), which part of it lies here, and the light on it. */
void rift(vec2 p, out float inside, out vec2 from, out float shade, out vec3 glow);
void main() {
  vec2 uv = (gl_FragCoord.xy * 2. - R) / min(R.x, R.y);
  uv += vec2(sin(T * 99.), cos(T * 87.)) * .013 * K * K * (1. - W);
  vec2 p = uv * (1. - .08 * C * (1. - W));
  if (S < 0.) {
    // A glint runs where a blade would.
    vec2 q = p * rot(Q[0].z); float run = fract(T * .55) * 5. - 2.5;
    vec3 c = SILVER * exp(-abs(q.y) * 240.) * (.10 + .9 * exp(-pow((q.x - run) * 2.2, 2.))) * smoothstep(1.6, .4, abs(q.x));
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

const FLURRY = `
void rift(vec2 p, out float inside, out vec2 from, out float shade, out vec3 glow) {
  inside = 1e9; from = p; shade = 1.; glow = vec3(0);
  for (int i = 0; i < N; i++) {
    float since = Q[i].w; if (since < 0.) continue;
    float on = clamp(since / .09, 0., 1.), hero = F[i], first = i == 0 ? 1. : 0.;
    float wide = mix(.026, .075, max(hero, first)) * (1. - exp(-since * 8.)) + C * C * (.02 + .08 * max(first, hero)) + O * O * (.5 + 2.2 * first);
    vec3 s = gape(p, Q[i].xy, Q[i].z, mix(.1, mix(1.5, 2.6, max(hero, first)), on) + O * 3., wide, float(i) * 9., .6);
    inside = min(inside, s.x);
    glow += lit(i, s.y * .5 + T * .4) * exp(-max(0., s.x) * mix(24., 9., max(hero, C * first))) * (.22 + .5 * hero) * smoothstep(1.15, .3, abs(s.y)) * (1. - O);
    glow += (lit(i, s.y) + .4) * exp(-abs(s.x) * 70.) * exp(-since * 8.) * smoothstep(1.3, .9, abs(s.y)) * (2.6 + 2.6 * hero);
  }
  glow += (lightOf(p.x + T * .2) + .4) * exp(-abs(inside) * 130.) * (.7 + C) * (1. - O * .6) + motes(p, vec2(0), .0005);
}`;

const SLICE = `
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
}`;

const TEAR = `
void rift(vec2 p, out float inside, out vec2 from, out float shade, out vec3 glow) {
  vec2 dir = vec2(cos(Q[0].z), -sin(Q[0].z)), n = vec2(sin(Q[0].z), cos(Q[0].z)); glow = vec3(0);
  float grow = 1. - exp(-S * 5.), wide = .03 * grow + .15 * C * C + O * O * 2.7;
  vec3 g = gape(p, Q[0].xy, Q[0].z, mix(.15, 2.3, clamp(S / .28, 0., 1.)) + O * 3.5, wide, 0., 1.5);
  inside = g.x; float s0 = g.y, mouth = g.z;
  glow += lightOf(s0 + T * .1) * exp(-max(0., inside) * mix(13., 5., C)) * (.18 + C * .5) * (1. - O);
  for (int i = 1; i < N; i++) {
    float since = Q[i].w; if (since < 0.) continue; float hero = F[i], pull = 1. - exp(-since * 5.);
    // Small rips run out from the mouth of the great one.
    vec2 at = Q[0].xy + dir * dot(Q[i].xy - Q[0].xy, dir);
    float lean = Q[0].z + 1.57 + (hash(float(i)) - .5) * 1.1;
    vec3 s = gape(p, at, lean, (mix(.30, .85, hero) + .25 * C) * pull + .02 + O * 2.5, (mix(.022, .075, hero) + .02 * C) * pull + O * O * .8, float(i) * 9., 1.7);
    if (s.x < inside) { inside = s.x; mouth = s.z; }
    glow += lit(i, s.y * .5 + T * .3) * exp(-max(0., s.x) * mix(22., 8., hero)) * (.2 + .5 * hero) * smoothstep(1.3, .4, abs(s.y)) * (1. - O);
    glow += (lit(i, s.y) + .3) * exp(-abs(s.x) * 60.) * exp(-since * 6.) * smoothstep(1.4, .8, abs(s.y)) * 2.6;
  }
  // The cloth is drawn back from the tear and creases toward it.
  float side = dot(p - Q[0].xy, n) < 0. ? -1. : 1., off = max(inside, 0.);
  from = p - side * n * wide * pow(max(0., 1. - s0 * s0), .85) * .7 * exp(-off * 1.2);
  float along = dot(p - Q[0].xy, dir);
  float crease = pow(abs(sin(along * 9. / (1. + off * 1.6) + noise(vec2(along * 3., 2.)) * 5.)), 6.) * exp(-off * 3.2) * (.25 + C);
  shade = 1. + crease * .9;
  glow += SILVER * crease * .05;
  // Its lip curls over, pale underneath, and throws a shadow behind itself.
  float lip = (.016 + .05 * C + .07 * O) * (.6 + .8 * noise(vec2(along * 5., side * 3.))) * smoothstep(-.004, .05, mouth);
  float k = off / lip;
  if (inside > 0. && k < 1.) {
    float grain = .75 + .5 * noise(vec2(along * 60., k * 5.));
    glow += (lightOf(along * .4 + T * .05) * .5 + .12) * sqrt(1. - k * k * .9) * grain * .8 * (1. - .4 * O); shade *= .2;
  } else shade *= mix(.25, 1., smoothstep(1., 2.4, k));
  // The last threads hold across the gap, then snap.
  float cell = floor(along * 26.), hold = hash(cell + 4.);
  if (inside < 0. && hold > .62) {
    float slack = (hash(cell) - .5) * .02 * sin(dot(p, n) * 60.);
    float snap = smoothstep(hold * .9, hold * .9 - .12, C + O * 3.);
    glow += (lightOf(hold) + .3) * smoothstep(.09, .02, abs(fract(along * 26.) - .5 + slack * 26.)) * snap * .7;
  }
  glow += motes(p, vec2(0, -.25), .0004);
}`;

const SHATTER = `
const float CELL = 3.9;
vec2 seedOf(vec2 g) { return g + .06 + .88 * hash2(g); }
/** How far a shard has fallen: those by a hero's blow go first, the rest from the first blow outward. */
float fell(vec2 seed) {
  vec2 at = seed / CELL; float f = 0.;
  for (int i = 1; i < N; i++) if (F[i] > .5 && Q[i].w > .12) f = max(f, clamp((Q[i].w - .12) * 2.2 - length(at - Q[i].xy) * 3., 0., 1.));
  f = max(f, clamp((S - .1) * 2. - length(at - Q[0].xy) * 6. - .2, 0., 1.) * step(.12, C));
  return max(f, clamp((O * 2.1 - length(at - Q[0].xy) * .42 - hash(seed) * .35) / .75, 0., 1.));
}
void rift(vec2 p, out float inside, out vec2 from, out float shade, out vec3 glow) {
  vec2 x = p * CELL + 40., g = floor(x); glow = vec3(0); inside = -.05; from = p; shade = 1.;
  vec2 mine = vec2(0), home = x; bool hit = false; float fall = 0.;
  for (int j = 0; j < 9; j++) {
    vec2 c = seedOf(g + vec2(j % 3, j / 3) - 1.); float f = fell(c - 40.); if (f > .985) continue;
    // Each shard turns and drops away from the eye.
    float turn = (hash(c) - .5) * 3. * f * f; vec2 sway = vec2(hash(c + 1.) - .5, -.8) * f * f * .5;
    vec2 q = x - c - sway; float flat_ = 1. - .75 * f * abs(sin(f * 3. + hash(c) * 6.));
    q = q * rot(turn); q.x /= max(.12, flat_); q = c + q / (1. - f * .92);
    float own = dot(q - c, q - c); vec2 h = floor(q); bool in_ = true;
    for (int k = 0; k < 9 && in_; k++) { vec2 o = seedOf(h + vec2(k % 3, k / 3) - 1.); vec2 e = q - o; if (dot(e, e) < own - 1e-5) in_ = false; }
    if (in_ && (!hit || f < fall)) { hit = true; mine = c; home = q; fall = f; }
  }
  // Cracks spread from every blow.
  float near = 0., burst = 0.; vec3 tone = vec3(0);
  for (int i = 0; i < N; i++) {
    float since = Q[i].w; if (since < 0.) continue; float far = length(p - Q[i].xy), wide = i == 0 ? .95 : mix(.55, 1.5, F[i]);
    float reach = wide * (1. - exp(-since * 9.)) * (.75 + .5 * noise(p * 6. + float(i)));
    float w = smoothstep(reach, reach * .55, far); near = max(near, w); tone += lit(i, far + T * .1) * w;
    burst += exp(-far * 9.) * exp(-since * 7.);
    float a = atan(p.y - Q[i].y, p.x - Q[i].x), ray = abs(sin(a * (3. + floor(hash(float(i)) * 3.)) + hash(float(i)) * 6. + (noise(vec2(far * 9., float(i))) - .5) * .7));
    glow += (lit(i, far) + .3) * smoothstep(.035 / (far * 3. + .15), 0., ray) * w * (.35 + 1.6 * exp(-since * 5.)) * smoothstep(reach, .0, far) * float(hit);
    glow += lit(i, far) * exp(-pow((far - since * 2.6) * 14., 2.)) * exp(-since * 5.) * .8;
  }
  glow += burst * 2.2;
  if (hit) {
    float rim = 1e9; vec2 h = floor(home);
    for (int k = 0; k < 25; k++) { vec2 o = seedOf(h + vec2(k % 5, k / 5) - 2.); vec2 e = o - mine; if (dot(e, e) > 1e-4) rim = min(rim, dot(.5 * (mine + o) - home, normalize(e))); }
    vec2 tilt = hash2(mine) - .5;
    from = (home - 40.) / CELL + tilt * .05 * near;
    shade = 1. + near * (tilt.x + tilt.y) * .7;
    inside = .05 + rim;
    vec3 t = tone / max(1., near * 2.);
    glow += (t + .25) * exp(-rim * 46.) * near * (.55 + .7 * C) + t * exp(-rim * 9.) * near * .16;
    // A pane flashes as it swings through the light.
    glow += lightOf(hash(mine) + home.x * .1) * (pow(max(0., sin(fall * 5. + hash(mine) * 3.)), 6.) * .8 * step(.01, fall) + near * .05 * hash(mine + 9.));
    shade *= 1. - fall * .4;
  } else glow += lightOf(p.x) * .05;
  glow += motes(p, vec2(0, -.5), .0003);
}`;

const BURN = `
void rift(vec2 p, out float inside, out vec2 from, out float shade, out vec3 glow) {
  float f = 1e9; glow = vec3(0); from = p; vec3 tone = SILVER * .3;
  for (int i = 0; i < N; i++) {
    float since = Q[i].w; if (since < 0.) continue; float hero = F[i], grow = 1. - exp(-since * 2.4);
    vec2 q = (p - Q[i].xy) * rot(Q[i].z);
    float len = i == 0 ? 1.7 * clamp(since / .22, 0., 1.) : .02;
    float d = length(vec2(max(0., abs(q.x) - len), q.y)) - (i == 0 ? .02 + .05 * grow + .10 * C : mix(.10, .36, hero) * grow + .05 * C);
    f = min(f, d);
    tone += lit(i, q.x * .3 + T * .1) * exp(-max(0., d) * 5.);
    glow += (lit(i, q.x) + .5) * exp(-length(vec2(max(0., abs(q.x) - len), q.y)) * 16.) * exp(-since * 6.) * 2.4;
  }
  float ragged = (fbm(p * 3.6 + fbm(p * 7.) * .7 + 3.) - .47) * .5;
  f += ragged * smoothstep(0., .5, S) - pow(O, 1.6) * 3.4;
  inside = f;
  float breath = .75 + .25 * sin(T * 7. + noise(p * 5. + T) * 9.), char_ = smoothstep(.20, .0, f);
  // Char, with sparks still crawling in it, then the bright edge that eats it.
  shade = 1. - char_ * .96;
  float crawl = smoothstep(.52, .72, fbm(p * 13. + vec2(fbm(p * 9.) * 2., T * 1.5)));
  tone = mix(tone, lightOf(p.x * .5 + p.y * .3 + T * .1) * 1.2, .5);
  glow += tone * crawl * smoothstep(.20, .02, f) * step(0., f) * 1.7;
  glow += (tone * 1.5 + .5) * exp(-abs(f) * 75.) * breath * 1.6 + tone * exp(-max(0., f) * 9.) * .20 * (.4 + C);
  // Ash lifts off it.
  for (int i = 0; i < 30; i++) {
    float n = float(i), life = fract(S * (.35 + .3 * hash(n + 2.)) + hash(n)); if (S < hash(n) * .8) continue;
    vec2 at = Q[0].xy + vec2(cos(Q[0].z), -sin(Q[0].z)) * (hash(n + 11.) * 2. - 1.) * 1.6 + vec2(sin(life * 6. + n) * .09, life * (.7 + .8 * hash(n + 8.)));
    float w = length(p - at); glow += lightOf(hash(n)) * (.0002 / (w * w + .00004)) * (1. - life) * (.3 + C) * (1. - O * .7);
  }
}`;

const SHADERS: Record<RiftId, string> = { flurry: FLURRY, slice: SLICE, tear: TEAR, shatter: SHATTER, burn: BURN };

/** Seconds from a version's swell beginning to its height, which falls as the way opens. */
const SWELL: Record<RiftId, number> = { flurry: 1.5, slice: 0.8, tear: 1.8, shatter: 1, burn: 1.8 };
/** The rift cuts itself if nobody does. */
const UNCUT = 3.2;
const OPENING = 1.05;
const TURNING = 0.85;
/** The angle the glint shows. */
const SLANT = -0.42;

const smooth = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
const scatter = (seed: number) => { const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

function program(gl: WebGL2RenderingContext, id: RiftId) {
  const made = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, 'in vec2 p; void main() { gl_Position = vec4(p, 0, 1); }'], [gl.FRAGMENT_SHADER, COMMON + SHADERS[id]]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, `#version 300 es\n${source}`);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.bindAttribLocation(made, 0, 'p');
  gl.linkProgram(made);
  if (gl.getProgramParameter(made, gl.LINK_STATUS)) return made;
  console.warn('The rift could not be drawn', id, gl.getAttachedShaders(made)?.map((s) => gl.getShaderInfoLog(s)).join('\n'));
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
  /** Waits for the player's cut, then makes one more for each result. */
  begin: (lots: readonly Lot[]) => void;
  /** Cuts through a painting at once, onto what follows it. */
  turn: (skin: Skin, hero: boolean) => void;
  /** A press or swipe. Says whether the rift used it. */
  press: (x: number, y: number, x2: number, y2: number) => boolean;
  /** Draws one moment, for looking at stills. */
  draw: (s: number) => void;
  halt: () => void;
  stop: () => void;
}

/** Nothing when this device cannot draw it. */
export function openRift(canvas: HTMLCanvasElement, id: RiftId, on: Hearing): Rift | undefined {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
  const made = gl && program(gl, id);
  if (!gl || !made) return undefined;
  gl.useProgram(made);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
  const at = Object.fromEntries(['R', 'T', 'S', 'C', 'O', 'E', 'H', 'K', 'Q', 'F', 'N', 'B', 'W'].map((name) => [name, gl.getUniformLocation(made, name)]));

  let lots: readonly Lot[] = [];
  /** When each result's cut is made, in seconds from the first. In a flurry the player can bring the next forward. */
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
    const spots = id === 'shatter' || id === 'burn';
    cuts = [[x, y, angle], ...lots.map((lot, i): [number, number, number] => {
      // Neighbours in time land apart, and a hero lands near the middle, where it is seen.
      const place = lots.length === 1 ? 0 : ((((i * 7 + 3) % lots.length) + 0.5) / lots.length - 0.5) * 2 * reach * (lot.hero ? 0.45 : 1);
      const off = (scatter(i + 4) - 0.5) * (spots ? (lot.hero ? 0.7 : 1.5) : 0.35);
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
      if (lot.hero) { light = Math.max(light, smooth(since / 0.5)); seen = Math.max(seen, 0.8 * smooth((since - 0.2) / 0.6)); }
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
      if (!Number.isFinite(from) && clock > UNCUT) from = clock;
      const s = clock - from;
      paint(clock, s);
      if (s >= 0) {
        if (!said.cut) { said.cut = true; on.hear('cut', 1); }
        while (made_ < lots.length && due[made_] <= s) {
          on.hear(lots[made_].hero ? 'hero' : 'land', lots[made_].hero ? 1 : 0.92 + 0.28 * (made_ / Math.max(1, lots.length - 1)));
          made_++;
        }
        if (!turning && !said.swell && opens() - s <= SWELL[id]) { said.swell = true; on.hear('swell', 1); }
        if (!said.open && s >= opens()) { said.open = true; if (!turning) on.hear('open', 1); on.hear('reveal', 1); on.opening(); }
      }
      if (s < opens() + lasts) frame = requestAnimationFrame(step);
      else on.done();
    };
    frame = requestAnimationFrame(step);
  }

  return {
    begin(next) {
      lots = next;
      turning = false;
      skin = undefined;
      const n = lots.length;
      due = lots.map((_, i) => (n === 1 ? 0.6 : id === 'flurry' ? 0.5 + i * 0.3 : 0.5 + 1.95 * (i / (n - 1)) ** 0.85));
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
      if (turning) return false;
      const box = canvas.getBoundingClientRect();
      const half = Math.min(box.width, box.height) / 2;
      // A swipe sets the line. A tap cuts through that point.
      const swiped = Math.hypot(x2 - x, y2 - y) > 24;
      const place: [number, number] = [((x + x2) / 2 - box.left - box.width / 2) / half, (box.top + box.height / 2 - (y + y2) / 2) / half];
      if (!Number.isFinite(from)) {
        lay([...place, swiped ? Math.atan2(y2 - y, x2 - x) : SLANT]);
        from = clock;
        return true;
      }
      const s = clock - from;
      if (id !== 'flurry' || made_ >= lots.length || s < 0.12) return false;
      // The next result comes on this stroke, and the rest follow from it.
      const early = due[made_] - s;
      due = due.map((d, i) => (i < made_ ? d : d - early));
      cuts[made_ + 1] = [...place, swiped ? Math.atan2(y2 - y, x2 - x) : cuts[made_ + 1][2]];
      return true;
    },
    draw: (s) => paint(Math.max(0, s), s < 0 ? Number.NEGATIVE_INFINITY : s),
    halt() { cancelAnimationFrame(frame); },
    stop() { cancelAnimationFrame(frame); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  };
}

let chosen: RiftId = RIFT_IDS[0];
/** Which version every summon plays, until one is settled on. */
export const riftId = () => chosen;
export function chooseRift(id: RiftId) { chosen = id; }
