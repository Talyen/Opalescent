// Summon build-ups drawn by the graphics chip, each a single full-screen shader. Every one is a pure function
// of a few numbers, so any moment can be drawn on its own. Weapons burn silver and a hero turns the light to opal.
import type { SummonCue } from '../audio';
import type { Lot } from './summonScenes';

export const LIGHT_IDS = ['opal', 'eclipse', 'descent', 'rift'] as const;
export type LightId = (typeof LIGHT_IDS)[number];

const COMMON = `#version 300 es
precision highp float;
uniform vec2 R;      // size in pixels
uniform float T;     // seconds
uniform float C;     // how much light has gathered, 0 to 1
uniform float O;     // the opening, 0 to 1
uniform float H;     // how far the light has turned to opal
uniform float K;     // the last landing, 1 fading to 0
uniform vec3 L[10];  // each light: seconds since it landed (negative before), a hero or not, its place
uniform int N;
uniform vec4 P;      // the rift: where it starts and which way it runs
uniform vec4 G[26];  // the gem's faces
out vec4 color;
const float TAU = 6.2831853;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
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
/** The opening floods the screen, and light is kept from clipping harshly on the way. */
vec3 finish(vec3 c, vec2 uv) {
  vec2 edge = gl_FragCoord.xy / R - .5;
  c *= 1. - 1.1 * dot(edge, edge) * (1. - O);
  c = 1. - exp(-c * 1.25);
  c = mix(c, mix(vec3(.94, .96, 1.), vec3(.99, .955, 1.), H), smoothstep(.62, 1., O));
  return c + (hash(gl_FragCoord.xy + fract(T)) - .5) / 200.;
}
`;

/** Rays through a convex stone: enter, bend, bounce inside and leave, picking up fire on the way. */
const OPAL = `
float enter(vec3 o, vec3 d, out vec3 n, out float far) {
  float near = -1e9; far = 1e9; n = vec3(0);
  for (int i = 0; i < 26; i++) {
    float a = dot(G[i].xyz, d), b = G[i].w - dot(G[i].xyz, o);
    if (a < 0.) { if (b / a > near) { near = b / a; n = G[i].xyz; } }
    else if (b < 0.) return -1.;
    else far = min(far, b / a);
  }
  return near < far && near > 0. ? near : -1.;
}
float leave(vec3 o, vec3 d, out vec3 n) {
  float far = 1e9; n = vec3(0);
  for (int i = 0; i < 26; i++) { float a = dot(G[i].xyz, d); if (a > 1e-4) { float t = (G[i].w - dot(G[i].xyz, o)) / a; if (t < far) { far = t; n = G[i].xyz; } } }
  return far;
}
vec3 room(vec3 d) {
  float strip = smoothstep(.93, .99, dot(d, normalize(vec3(-.55, .75, .35)))) * 3.4 + smoothstep(.95, 1., dot(d, normalize(vec3(.9, .1, .35)))) * 2.2;
  float back = smoothstep(.55, 1., dot(d, normalize(vec3(.35, -.5, -.8)))) * .5;
  return lightOf(d.y * .4 + .55) * (strip + back + .035);
}
/** Play of color: small plates inside the stone, each lit from one angle only. */
vec3 fire(vec3 p, vec3 d) {
  vec3 sum = vec3(0);
  for (int k = 0; k < 2; k++) {
    vec3 q = p * (k == 0 ? 3.1 : 5.7); q.xy *= rot(.6); q.yz *= rot(.9 + float(k)); q.y *= .55;
    vec3 id = floor(q), f = fract(q) - .5;
    float h = hash(id + float(k) * 7.);
    vec3 axis = normalize(vec3(hash(id + 1.7), hash(id + 3.1), hash(id + 5.3)) - .5);
    float lit = pow(max(0., abs(dot(axis, d))), 5.);
    float plate = smoothstep(.62, .3, max(abs(f.x), max(abs(f.y), abs(f.z))) + .12 * h);
    sum += lightOf(h + dot(axis, d) * .35) * lit * plate;
  }
  return sum;
}
float cracks(vec3 p) {
  float a = abs(fbm(p.xy * 2.1 + p.z * 1.3) - .5), b = abs(fbm(p.zy * 2.7 - p.x + 9.) - .5);
  return min(a, b);
}
void main() {
  vec2 uv = (gl_FragCoord.xy * 2. - R) / min(R.x, R.y);
  float hit = K * K;
  uv += vec2(sin(T * 91.), cos(T * 77.)) * .012 * hit;
  float zoom = mix(5.3, 4.2, smoothstep(0., 1., C)) - O * O * 2.2;
  vec3 o = vec3(0, 0, zoom), d = normalize(vec3(uv, -2.7));
  float turn = T * .42 + C * C * 1.6 + O * 1.4;
  mat2 a = rot(turn), b = rot(.22 + .14 * sin(T * .6));
  o.yz *= b; d.yz *= b; o.xz *= a; d.xz *= a;
  float r = length(uv);
  // The dark behind it: slow smoke lit by the stone.
  vec2 s = uv * .9 + vec2(T * .03, 0);
  float smoke = fbm(s + fbm(s * 1.7 - T * .05));
  vec3 c = vec3(.006, .005, .012) + lightOf(smoke + uv.x * .15) * smoke * smoke * (.05 + .5 * C * C + hit * .2) * exp(-r * 1.1);
  // Rays that turn with it.
  float ang = atan(uv.y, uv.x);
  float ray = pow(noise(vec2(ang * 5. + turn * .5, T * .25)) * noise(vec2(ang * 11. - T * .2, 4.)), 1.6);
  c += lightOf(ang / TAU + T * .05) * ray * exp(-r * .75) * (C * C * 1.6 + O * 7.);
  vec3 n; float far;
  float t = enter(o, d, n, far);
  float core = C * C * (1. + .12 * sin(T * 17.)) + O * 5.;
  float burst = smoothstep(.0, .16, O);
  if (t > 0.) {
    vec3 p = o + d * t, stone = vec3(0);
    float fres = .05 + .95 * pow(1. - max(0., dot(-d, n)), 5.);
    stone += room(reflect(d, n)) * fres;
    vec3 q = p - n * .002, e = refract(d, n, 1. / 1.52), carry = vec3(1);
    for (int i = 0; i < 4; i++) {
      vec3 m; float w = leave(q, e, m);
      vec3 mid = q + e * w * .5;
      float near = length(q - e * dot(q, e));
      stone += carry * lightOf(near + T * .1) * core * exp(-near * 5.5) * 1.5;
      stone += carry * (fire(mid, e) * (.16 + C * 1.1 + hit * 1.4) + fire(q + e * w * .15, e) * (.1 + .3 * C)) * mix(.55, 1.15, H);
      q += e * w; carry *= exp(-w * vec3(.34, .3, .2));
      vec3 out_ = refract(e, -m, 1.52);
      if (dot(out_, out_) > 0.) { float f = .06 + .94 * pow(1. - max(0., dot(e, m)), 5.); stone += carry * room(out_) * (1. - f); carry *= max(f, .28); }
      e = reflect(e, -m); q -= m * .002;
    }
    // It splits along its own flaws as light goes in.
    float k = cracks(p), wide = .003 + .05 * C * C + O * .3;
    stone += lightOf(k * 3. + p.y) * smoothstep(wide, 0., k) * (C * 3.2 + hit * 2.) + vec3(1) * smoothstep(wide * .4, 0., k) * C * C * 2.;
    // Cut edges catch the light.
    float edge = 1e9; for (int i = 0; i < 26; i++) { float w = abs(dot(G[i].xyz, p) - G[i].w); if (w > 1e-3) edge = min(edge, w); }
    stone += lightOf(p.y) * smoothstep(.018, 0., edge) * .3;
    c = mix(stone, c, burst);
  }
  c += lightOf(ang / TAU) * exp(-r * 2.4) * 3.5 * burst;
  // It breaks, and its pieces go past.
  if (O > 0.) for (int i = 0; i < 26; i++) {
    float f = float(i), way = f * 2.39996, fast = .5 + 1.9 * hash(f + 2.), gone = 1. - pow(1. - O, 1.6);
    vec2 at = vec2(cos(way), sin(way)) * (.12 + .4 * hash(f + 5.) + gone * fast * 2.1);
    float size = (.07 + .11 * hash(f + 8.)) * (1. + gone * fast * 1.5);
    vec2 q = (uv - at) * rot(f + gone * 5. * (hash(f + 1.) - .5)); q.x /= .55 + .45 * abs(cos(gone * 7. * hash(f + 4.) + f));
    float w = max(q.y * .9 - .35 * size, max(-q.y * .5 + q.x * .86, -q.y * .45 - q.x * .9) - .42 * size);
    vec3 face = lightOf(hash(f) + q.y / size * .3) * (.35 + .9 * hash(f + 6.)) + smoothstep(.012, 0., abs(w)) * 1.4 + .3 * smoothstep(0., .3, sin(q.x * 30. + f));
    c = mix(c, face, smoothstep(.004, -.004, w) * smoothstep(0., .06, O) * .92);
  }
  c += lightOf(T * .1) * core * .22 * exp(-r * 2.2);
  // Each light flies in on its own curve and strikes the stone.
  for (int i = 0; i < N; i++) {
    float since = L[i].x, fly = clamp(1. + since / .8, 0., 1.);
    vec3 tone = L[i].y > .5 ? opal(T * .8 + L[i].z) * 1.4 : SILVER;
    float side = L[i].z * TAU * 1.618 + .6;
    if (since < 0. && fly > 0.) {
      for (int j = 0; j < 26; j++) {
        float g = fly - float(j) * .0085; if (g < 0.) break;
        g = g * g;
        vec2 at = vec2(cos(side + g * 2.6), sin(side + g * 2.6)) * mix(2.4, .42, g);
        float w = length(uv - at);
        c += tone * (.0009 / (w * w + .00022)) * exp(-float(j) * .15) * (L[i].y > .5 ? 1.8 : 1.);
      }
    } else if (since >= 0. && since < .7) {
      float w = since / .7, ring = abs(r - .35 - easeless(w) * 1.5);
      c += tone * exp(-ring * ring * 420.) * (1. - w) * (1. - w) * (L[i].y > .5 ? 1.6 : .55);
      vec2 at = vec2(cos(side + 2.6), sin(side + 2.6)) * .42;
      c += tone * .05 / (length(uv - at) + .03) * pow(1. - w, 4.);
    }
  }
  // Dust in front, near enough to blur.
  for (int i = 0; i < 14; i++) {
    float f = float(i); vec2 at = vec2(hash(f) * 4. - 2., mod(hash(f + 9.) * 2.6 + T * (.03 + .05 * hash(f + 3.)), 2.6) - 1.3);
    float w = length(uv - at), size = .006 + .03 * hash(f + 5.);
    c += lightOf(hash(f)) * smoothstep(size, size * .4, w) * .05 * (1. + C * 2.);
  }
  c += lightOf(ang / TAU) * O * O * 2.6 / (r + .22);
  color = vec4(finish(c, uv), 1);
}`.replace('easeless(w)', '(1. - (1. - w) * (1. - w))');

/** A black sun over still water. Beads of light break around its edge, one for each result. */
const ECLIPSE = `
const float RAD = .47;
vec3 heavens(vec2 p, float soft) {
  float r = length(p), a = atan(p.y, p.x), far = max(0., r - RAD);
  vec3 c = mix(vec3(.004, .006, .016), vec3(.018, .02, .05), smoothstep(1.4, -.4, p.y));
  // Stars go out as the crown brightens.
  vec2 g = p * 34.; vec2 id = floor(g); float h = hash(id);
  c += vec3(.8, .88, 1.) * step(.965, h) * smoothstep(.16, .0, length(fract(g) - .5)) * (.5 + .5 * sin(T * 2. + h * 60.)) * (1. - .7 * C) * soft;
  float cloud = fbm(p * vec2(1.1, 2.6) + vec2(T * .025, 3.));
  c += lightOf(cloud + .2) * smoothstep(.42, .9, cloud) * (.02 + .22 * C) * exp(-r * .9);
  // The crown: streamers drawn out along the radius.
  float str = 0., q = a * 3.;
  vec2 dir = vec2(cos(a), sin(a));
  str = fbm(dir * 3.2 + vec2(0, r * .7 - T * .11)) * .75 + fbm(dir * 9. + vec2(r * .9 - T * .2, 2.)) * .4;
  float reach = mix(9., 2.5, smoothstep(0., 1., C)) - O * 1.4;
  float crown = exp(-far * reach) * pow(str, 2.1) * 3.4 + exp(-far * 17.) * .95;
  vec3 tone = lightOf(str * .7 + a / TAU * 2. + r * .35 - T * .04);
  c += tone * crown * (.13 + C * 1.05 + K * .55 + O * 4.) * smoothstep(RAD - .006, RAD + .008, r);
  // Long petals of light, turning slowly.
  float petal = pow(abs(sin(a * 3. + .4 + .3 * sin(T * .2))), 14.) + .6 * pow(abs(sin(a * 2.5 - 1.1)), 22.);
  c += tone * petal * exp(-far * 2.1) * C * .5 * step(RAD, r);
  // The disc itself, black, with the faintest earthlight. As the way opens it slides off the sun behind it.
  vec2 slid = p - vec2(.72, -.69) * O * O * 2.4; float moon = smoothstep(RAD + .004, RAD - .004, length(slid)) * (1. - smoothstep(.55, .85, O));
  vec3 sun = (vec3(1.2) + tone) * 3.;
  c = mix(c, sun, smoothstep(RAD + .004, RAD - .004, r) * step(.0001, O));
  c = mix(c, vec3(.004, .004, .009) + lightOf(.6) * .012 * noise(p * 9.), moon);
  // Fire standing on the edge.
  float fl = fbm(vec2(a * 9., T * .35)); c += mix(vec3(1., .32, .3), tone, .35 + .4 * H) * smoothstep(.02 + .05 * fl * fl, 0., abs(far - .004)) * step(RAD - .004, r) * pow(fl, 3.) * 3.4 * C;
  for (int i = 0; i < N; i++) {
    float since = L[i].x; if (since < -.05) continue;
    bool hero = L[i].y > .5;
    float at = TAU * (.25 - (L[i].z + .5 / float(N))) + (N == 1 ? 3.75 : 0.);
    if (hero && (N == 1 || L[i].z > .85)) at = 2.37;
    vec2 b = vec2(cos(at), sin(at)) * RAD; float w = length(p - b);
    float on = smoothstep(-.05, .04, since), pop = exp(-max(0., since) * 3.4);
    vec3 t = hero ? opal(T * .3 + w * 2.2 + atan(p.y - b.y, p.x - b.x) / TAU) * 1.5 : SILVER * 1.1;
    float size = hero ? 2.6 : 1.;
    c += t * on * (.0011 / (w * w + .00035)) * size * (.5 + pop * 5.);
    vec2 e = (p - b) * rot(.18);
    c += t * on * exp(-abs(e.y) * 95.) * exp(-abs(e.x) * (hero ? 1.4 : 4.4)) * (hero ? 1.1 : .35) * (.4 + pop * 2.4) * (1. - smoothstep(0., .25, O)) * mix(.25, 1., smoothstep(RAD - .03, RAD, r));
    if (hero) { vec2 u = e * rot(1.05); c += t * on * exp(-abs(u.y) * 120.) * exp(-abs(u.x) * 2.6) * (.5 + pop * 2.); }
  }
  return c;
}
void main() {
  vec2 uv = (gl_FragCoord.xy * 2. - R) / min(R.x, R.y);
  uv += vec2(sin(T * 83.), cos(T * 71.)) * .007 * K * K;
  float push = 1. - .16 * smoothstep(0., 1., C) - .5 * O * O;
  vec2 p = uv * push; float line = -.60;
  vec2 sky = p - vec2(0, .22);
  vec3 c;
  if (p.y > line) {
    c = heavens(sky, 1.);
    // Broken peaks along the far shore, edged by the light behind them.
    float ridge = line + .03 + .20 * pow(fbm(vec2(p.x * 1.6 + 4., 1.)), 1.6) * (.35 + smoothstep(.1, 1.3, abs(p.x))) + .012 * noise(vec2(p.x * 26., 0));
    float under = smoothstep(.003, -.003, p.y - ridge);
    c = mix(c, vec3(.006, .007, .014), under);
    c += lightOf(p.x * .4 + .3) * under * smoothstep(-.02, 0., p.y - ridge) * exp(-abs(p.x) * 1.1) * (.06 + C * .55 + O);
    c += lightOf(.4) * exp(-abs(p.y - line) * 16.) * exp(-abs(p.x) * .9) * (.02 + .2 * C);
  } else {
    // Still water: the same sky, stretched and broken by slow ripples.
    float deep = line - p.y, z = .16 / (deep + .02);
    vec2 w = vec2(p.x * z * 5., z * 16. + T * .5);
    float ripple = (fbm(w) - .5) * (.05 + deep * .5) + K * .02 * sin(length(vec2(p.x, deep * 4.)) * 42. - T * 20.);
    vec2 m = vec2(p.x + ripple * .8, line + deep * 2.2 + abs(ripple) * 1.2);
    c = heavens(m - vec2(0, .22), 0.) * (.62 - deep * .28);
    c *= .7 + .6 * noise(w * vec2(.7, 2.2));
    c += lightOf(p.x + .5) * pow(noise(w * vec2(2., 5.)), 9.) * exp(-abs(p.x) * 2.2) * (.12 + C * 1.8 + O * 4.);
  }
  float r = length(sky);
  vec2 crescent = sky - vec2(-.72, .69) * RAD * .92;
  c += lightOf(atan(crescent.y, crescent.x) / TAU + .2) * O * .34 / (length(crescent) + .06);
  color = vec4(finish(c, uv), 1);
}`;

/** Falling through a shaft of dark glass toward the light. Every result is a ring passed on the way. */
const DESCENT = `
vec2 shards(vec2 p) {
  vec2 i = floor(p), f = fract(p); float a = 9., b = 9., id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), cell = i + g; cell.x = mod(cell.x, 14.);
    vec2 q = g + vec2(hash(cell), hash(cell + 31.)) * .86 - f; float w = dot(q, q);
    if (w < a) { b = a; a = w; id = hash(cell + 7.); } else b = min(b, w);
  }
  return vec2(sqrt(b) - sqrt(a), id);
}
void main() {
  vec2 uv = (gl_FragCoord.xy * 2. - R) / min(R.x, R.y);
  uv += vec2(sin(T * 97.), cos(T * 81.)) * .014 * K * K;
  // It pulls harder the more light there is.
  float depth = T * 1.5 + pow(C, 2.) * 7. + O * 9.;
  vec2 bend = vec2(sin(depth * .23), cos(depth * .19)) * .26 * (1. - O);
  vec2 p = uv - bend * .55; p *= rot(sin(depth * .11) * .7 + O * .8);
  float r = length(p) + 1e-4, a = atan(p.y, p.x);
  vec3 c = vec3(0);
  float fast = .4 + 2.6 * C * C + O * 4.;
  // Two walls, the nearer one torn open.
  for (int k = 0; k < 2; k++) {
    float w = k == 0 ? 1. : 1.9, z = w / r;
    if (z > 24.) continue;
    float tw = a / TAU * 14. + z * (k == 0 ? .22 : -.16) + float(k) * 3.;
    vec2 q = vec2(tw, z * .95 + depth * (k == 0 ? 1. : .8));
    vec2 s = shards(q);
    float fog = exp(-z * mix(.33, .16, C)), id = s.y;
    float glint = pow(.5 + .5 * sin(id * 40. + a * 2. + depth * 1.4), 10.);
    vec3 tone = lightOf(id + z * .05 + T * .04);
    vec3 wall = vec3(.012, .012, .024) + tone * (.03 + .13 * id + glint * (.55 + C * 1.1)) * (.35 + .65 * smoothstep(0., .25, s.x));
    wall += tone * smoothstep(.055, .0, s.x) * (.22 + C * 1.5 + K * .9);
    float hole = k == 0 ? step(.62, hash(id * 91.)) : 0.;
    float shut = k == 0 ? 1. - hole : 1.;
    c += wall * fog * shut * (k == 0 ? 1. : .7) * smoothstep(0., .25, r) * (k == 1 ? .8 : 1.);
  }
  // Speed: sparks drawn into lines.
  for (int k = 0; k < 3; k++) {
    float n = 46. + float(k) * 31., lane = floor((a / TAU + .5) * n), h = hash(lane + float(k) * 77.);
    float z = fract(h * 9. - depth * (.16 + .2 * h)), at = .06 + pow(1. - z, 3.) * 2.4;
    float across = abs(fract((a / TAU + .5) * n) - .5) * r * TAU / n, along = (r - at) / (.02 + at * .16 * fast);
    c += lightOf(h + .1) * step(.55, h) * smoothstep(.004 + .004 * at, 0., across) * smoothstep(1., 0., abs(along)) * at * (.5 + fast * .4);
  }
  // The light at the bottom.
  float core = .012 + .05 * C * C + O * O * .9;
  float ray = pow(noise(vec2(a * 6. + depth * .2, depth * .4)), 2.);
  c += lightOf(a / TAU + depth * .04) * core / (r * r + .012) * (.55 + ray * 1.2);
  c += lightOf(a / TAU) * ray * exp(-r * 1.6) * (C * C * .9 + O * 3.);
  // A ring for each result, rushing up and past.
  for (int i = 0; i < N; i++) {
    float since = L[i].x; if (since < -.95 || since > .3) continue;
    bool hero = L[i].y > .5;
    float z = 1. - (since + .95) / 1.25, at = .05 + pow(1. - z, 3.6) * 3.1;
    float wob = 1. + .015 * sin(a * 9. + T * 8.);
    float w = abs(r * wob - at), thick = .006 + at * (hero ? .05 : .022);
    vec3 t = hero ? opal(a / TAU * 2. + T * .7) * 1.6 : SILVER * 1.1;
    float teeth = .55 + .45 * smoothstep(.1, .3, abs(fract(a / TAU * 24. + L[i].z) - .5));
    c += t * (smoothstep(thick, 0., w) * teeth * 1.5 + thick * .35 / (w + thick)) * smoothstep(0., .25, since + .95) * (hero ? 1.7 : .8);
  }
  color = vec4(finish(c, uv), 1);
}`;

/** The dark is a skin. A cut runs across it, more cuts follow, and what is behind pours through. */
const RIFT = `
vec3 beyond(vec2 p) {
  vec2 q = p * 1.5 + vec2(T * .12, -T * .05);
  vec2 w = vec2(fbm(q + T * .08), fbm(q + 5.2 - T * .06));
  float f = fbm(q * 1.3 + w * 2.4);
  vec3 c = lightOf(f * 1.5 + w.x * .7) * (.55 + 3. * f * f);
  c += vec3(1) * pow(f, 5.) * 5.;
  vec2 g = p * 22.; float h = hash(floor(g)); c += step(.95, h) * smoothstep(.2, 0., length(fract(g) - .5)) * 1.4;
  return c;
}
/** Distance along and across a cut, and how far it gapes there. */
vec3 gape(vec2 p, vec2 at, float ang, float len, float wide, float seed) {
  vec2 q = (p - at) * rot(ang); float s = q.x / len;
  float torn = (noise(vec2(q.x * 7. + seed, 1.)) - .5) * .35 + (noise(vec2(q.x * 26. + seed, 5.)) - .5) * .14;
  float lens = wide * sqrt(max(0., 1. - s * s)) * (1. + torn * 1.3);
  return vec3(abs(q.y + torn * wide * .35) - lens, s, lens);
}
void main() {
  vec2 uv = (gl_FragCoord.xy * 2. - R) / min(R.x, R.y);
  float cut = P.w; // Seconds since the cut. Below zero nobody has cut yet.
  uv += vec2(sin(T * 99.), cos(T * 87.)) * .016 * K * K;
  vec2 p = uv * (1. - .1 * C - .35 * O * O);
  // The dark: cloth-like folds with the faintest sheen, straining toward the wound.
  float fold = fbm(p * 1.3 + vec2(T * .03, 0)) , weave = fbm(vec2(p.x * 2. + p.y * 3., p.y * .8) * 1.6 + fold * 2.);
  float strain = smoothstep(.0, 1., C);
  vec3 c = vec3(.007, .007, .014) + SILVER * pow(weave, 4.) * .10;
  c += lightOf(weave) * pow(abs(sin(weave * 14. + fold * 6.)), 14.) * (.016 + .05 * strain);
  if (cut < 0.) {
    // A glint runs where a blade would.
    vec2 q = p * rot(P.z); float run = fract(T * .55) * 5. - 2.5;
    c += SILVER * exp(-abs(q.y) * 240.) * (.10 + .9 * exp(-pow((q.x - run) * 2.2, 2.))) * smoothstep(1.6, .4, abs(q.x));
    c += SILVER * .0022 / (length(q - vec2(run, 0)) + .012) * smoothstep(1.6, .6, abs(run));
    color = vec4(finish(c, uv), 1); return;
  }
  float quick = clamp(cut / .16, 0., 1.), grow = 1. - exp(-cut * 5.);
  float inside = 1e9, rim = 0.; vec3 spill = vec3(0);
  float wide = .035 * grow + .15 * C * C + O * O * 2.6;
  vec3 g = gape(p, P.xy, P.z, mix(.15, 2.5, quick) + O * 3., wide, 0.);
  inside = g.x; spill += lightOf(g.y + T * .1) * exp(-max(0., g.x) * mix(13., 4., C)) * (.30 + C * .9) * smoothstep(1.1, .2, abs(g.y));
  c += vec3(1) * exp(-abs(g.x) * 60.) * exp(-cut * 7.) * 4.;
  for (int i = 0; i < N; i++) {
    float since = L[i].x; if (since < 0.) continue;
    bool hero = L[i].y > .5; float f = L[i].z * float(N) + 1.;
    float ang = P.z + (hash(f) - .5) * 1.5 + (mod(f, 2.) > .5 ? 1. : -1.);
    vec2 at = P.xy * .4 + vec2(cos(P.z), -sin(P.z)) * (L[i].z + .5 / float(N) - .5) * 1.9 * (N == 1 ? 0. : 1.) + vec2(0, hash(f + 4.) - .5) * .3;
    float on = clamp(since / .1, 0., 1.);
    vec3 s = gape(p, at, ang, mix(.05, hero ? 2.4 : .95, on) + O * 2., (hero ? .07 : .02) * (1. - exp(-since * 8.)) + O * O * .5 + (hero ? .06 * C : 0.), f * 9.);
    vec3 t = hero ? opal(s.y * .5 + T * .4) * 1.5 : SILVER;
    inside = min(inside, s.x);
    spill += t * exp(-max(0., s.x) * (hero ? 7. : 20.)) * (hero ? .75 : .35) * smoothstep(1.15, .3, abs(s.y));
    c += (t + .4) * exp(-abs(s.x) * 85.) * exp(-since * 8.) * smoothstep(1.3, .9, abs(s.y)) * (hero ? 5. : 2.4);
  }
  c += spill * (.6 + weave);
  // Behind the skin.
  float in_ = smoothstep(.004, -.004, inside);
  c = mix(c, beyond(p * (1. + O)) * (.75 + C * .9 + K * .5 + O * 2.5), in_);
  c += (lightOf(p.x + T * .2) + .5) * exp(-abs(inside) * 130.) * (.8 + C);
  // Threads of the dark drawn off into the light.
  for (int i = 0; i < 26; i++) {
    float f = float(i), born = hash(f + .5) * .9, life = fract(cut * (.5 + .4 * hash(f + 2.)) + born); if (cut < born * .4) continue;
    float s = hash(f + 11.) * 2. - 1.; vec2 dir = vec2(cos(P.z), -sin(P.z)), up = vec2(-dir.y, dir.x) * (hash(f + 6.) > .5 ? 1. : -1.);
    vec2 at = P.xy + dir * s * 1.5 + up * life * (.25 + .7 * hash(f + 8.)) + dir * life * (hash(f + 3.) - .5) * .5;
    float w = length(p - at); c += lightOf(hash(f)) * (.0005 / (w * w + .00012)) * (1. - life) * (.25 + C);
  }
  c += lightOf(uv.x * .3 + T * .1) * O * O * 1.6;
  color = vec4(finish(c, uv), 1);
}`;

const SHADERS: Record<LightId, string> = { opal: OPAL, eclipse: ECLIPSE, descent: DESCENT, rift: RIFT };

interface Timing {
  /** When light number `i` lands. */
  lands: (i: number, count: number) => number;
  opens: (count: number) => number;
  /** From the way opening to the screen filled with light. */
  opening: number;
}
const row = (first: number, last: number, quicken = 0.85) => (i: number, count: number) =>
  (count === 1 ? last : first + (last - first) * (i / (count - 1)) ** quicken);
const TIMING: Record<LightId, Timing> = {
  opal: { lands: (i, n) => (n === 1 ? 1.5 : row(1.1, 3.9)(i, n)), opens: (n) => (n === 1 ? 2.35 : 4.75), opening: 0.95 },
  eclipse: { lands: (i, n) => (n === 1 ? 1.7 : row(1.2, 3.9)(i, n)), opens: (n) => (n === 1 ? 2.6 : 4.9), opening: 1.05 },
  descent: { lands: (i, n) => (n === 1 ? 1.6 : row(1.2, 3.7)(i, n)), opens: (n) => (n === 1 ? 2.1 : 4.25), opening: 0.9 },
  // Counted from the cut, which is the player's.
  rift: { lands: (i, n) => (n === 1 ? 0.55 : row(0.45, 2.15)(i, n)), opens: (n) => (n === 1 ? 1.25 : 2.9), opening: 0.8 }
};
/** The rift cuts itself if nobody does. */
const UNCUT = 3.2;

/** Faces of a cut stone: directions spread evenly, each pushed out to an egg-shaped shell and a little uneven. */
const GEM = Float32Array.from(Array.from({ length: 26 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 26;
  const r = Math.sqrt(1 - y * y);
  const turn = i * 2.39996;
  const [nx, nz] = [Math.cos(turn) * r, Math.sin(turn) * r];
  return [nx, y, nz, Math.hypot(nx * 0.86, y * 1.18, nz * 0.8) * (0.93 + 0.1 * Math.abs(Math.sin(i * 12.9898)))];
}).flat());

const smooth = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };

function program(gl: WebGL2RenderingContext, id: LightId) {
  const made = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0, 1); }'], [gl.FRAGMENT_SHADER, COMMON + SHADERS[id]]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.bindAttribLocation(made, 0, 'p');
  gl.linkProgram(made);
  if (gl.getProgramParameter(made, gl.LINK_STATUS)) return made;
  console.warn('Summon scene could not be drawn', id, gl.getAttachedShaders(made)?.map((s) => gl.getShaderInfoLog(s)).join('\n'));
  return null;
}

export interface Playing {
  stop: () => void;
  /** Draws one moment, for looking at stills. */
  draw: (t: number) => void;
  ends: number;
  /** A press during the scene. Says whether the scene used it. */
  press?: (x: number, y: number, x2: number, y2: number) => boolean;
}

export function playLight(canvas: HTMLCanvasElement, id: LightId, lots: readonly Lot[], hear: (cue: SummonCue, rate: number) => void, done: () => void): Playing {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  const made = gl && program(gl, id);
  const n = lots.length;
  const { lands, opens: opening, opening: lasts } = TIMING[id];
  const opens = opening(n);
  const ends = opens + lasts;
  if (!gl || !made) {
    const soon = window.setTimeout(done, 0);
    return { stop: () => window.clearTimeout(soon), draw: () => {}, ends: 0 };
  }
  gl.useProgram(made);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(['R', 'T', 'C', 'O', 'H', 'K', 'L', 'N', 'P', 'G'].map((name) => [name, gl.getUniformLocation(made, name)]));
  gl.uniform4fv(at.G, GEM);
  gl.uniform1i(at.N, n);

  const cues: [number, SummonCue, number][] = [
    [Math.max(0, opens - 1.8), 'gather', Math.max(1, 1.8 / opens)],
    ...lots.map((lot, i): [number, SummonCue, number] => [lands(i, n), lot.hero ? 'herald' : 'land', lot.hero ? 1 : 0.94 + (i / Math.max(1, n - 1)) * 0.3]),
    [opens, 'burst', 1]
  ];
  cues.sort((a, b) => a[0] - b[0]);
  const waits = id === 'rift';
  /** Where the rift runs: a point on it and its angle. */
  let slash: [number, number, number] = [0, 0, -0.42];
  let from = waits ? Number.POSITIVE_INFINITY : 0;
  let frame = 0;
  let played = 0;
  let stopped = false;
  const flat = new Float32Array(30);
  // Every pixel is worked out in full, so big screens draw fewer of them. A slow machine draws fewer still.
  let sharp = 1;
  let slow = 0;

  /** `t` runs from the first frame, `s` from when the lights begin. */
  function paint(t: number, s: number) {
    const box = canvas.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio, 1400 / Math.max(1, Math.max(box.width, box.height))) * sharp;
    const w = Math.max(1, Math.round(box.width * scale));
    const h = Math.max(1, Math.round(box.height * scale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    let hero = 0;
    let gathered = 0;
    let kick = 0;
    lots.forEach((lot, i) => {
      const since = s - lands(i, n);
      flat.set([since, lot.hero ? 1 : 0, i / n], i * 3);
      gathered += smooth(since / 0.35) / n;
      if (lot.hero) hero = Math.max(hero, smooth(since / 0.5));
      if (since >= 0) kick = Math.max(kick, Math.exp(-since * 6) * (lot.hero ? 1 : 0.45));
    });
    const charge = 0.62 * gathered + 0.38 * smooth(s / opens) * (n === 1 ? 1 : 0.4 + 0.6 * gathered);
    gl!.viewport(0, 0, w, h);
    gl!.uniform2f(at.R, w, h);
    gl!.uniform1f(at.T, t);
    gl!.uniform1f(at.C, Number.isFinite(s) ? Math.max(0, charge) : 0);
    gl!.uniform1f(at.O, Math.min(1, Math.max(0, (s - opens) / lasts)));
    gl!.uniform1f(at.H, hero);
    gl!.uniform1f(at.K, kick);
    gl!.uniform3fv(at.L, flat);
    gl!.uniform4f(at.P, ...slash, Number.isFinite(s) ? s : -1);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }

  let start = 0;
  let before = 0;
  let clock = 0;
  const step = (now: number) => {
    if (stopped) return;
    // The first frame pays for compiling, so the clock starts after it.
    if (!start) { start = now; paint(0, waits ? Number.NEGATIVE_INFINITY : 0); before = 0; frame = requestAnimationFrame(step); return; }
    const gap = before ? Math.min(100, now - before) : 0;
    before = now;
    clock += gap / 1000;
    slow = gap > 24 ? slow + 1 : Math.max(0, slow - 0.25);
    if (slow > 6 && sharp > 0.45) { sharp *= 0.75; slow = 0; }
    if (waits && !Number.isFinite(from) && clock > UNCUT) from = clock;
    const s = clock - from;
    paint(clock, s);
    while (played < cues.length && cues[played][0] <= s) { hear(cues[played][1], cues[played][2]); played++; }
    if (s < ends) frame = requestAnimationFrame(step);
    else done();
  };
  frame = requestAnimationFrame(step);
  return {
    ends,
    // A still of the rift is counted from its cut.
    draw: (t) => paint(t, t < 0 ? Number.NEGATIVE_INFINITY : t),
    stop() { stopped = true; cancelAnimationFrame(frame); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
    press: waits ? (x, y, x2, y2) => {
      if (Number.isFinite(from)) return false;
      const box = canvas.getBoundingClientRect();
      const half = Math.min(box.width, box.height) / 2;
      const long = Math.hypot(x2 - x, y2 - y);
      // A swipe sets the line. A tap cuts through that point at the angle the glint shows.
      const turn = long > 24 ? Math.atan2(y2 - y, x2 - x) : -0.42;
      slash = [((x + x2) / 2 - box.left - box.width / 2) / half, (box.top + box.height / 2 - (y + y2) / 2) / half, turn];
      from = clock;
      hear('weapon', 1);
      return true;
    } : undefined
  };
}
