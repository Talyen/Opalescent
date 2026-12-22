import { Filter, GlProgram } from 'pixi.js';
import type { LandscapeLight } from './grounding';

const sharedVertex = `#version 300 es
in vec2 aPosition;
out vec2 vTextureCoord;
out vec2 vLocalUv;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;

vec4 filterVertexPosition(void) {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  return vec4(position, 0.0, 1.0);
}

vec2 filterTextureCoord(void) {
  return aPosition * (uOutputFrame.zw * uInputSize.zw);
}

void main(void) {
  gl_Position = filterVertexPosition();
  vTextureCoord = filterTextureCoord();
  vLocalUv = aPosition;
}
`;

// Grade the painted colors without tracing bright lines around the cutout.
const characterGIFragment = `#version 300 es
precision highp float;

in vec2 vTextureCoord;
in vec2 vLocalUv;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec3 uKeyColor;
uniform vec3 uAmbientColor;
uniform vec3 uFocusTint;
uniform float uLightDir;      // +1.0 = light from right, -1.0 = light from left
uniform float uSpotlight;     // 0.0 = neutral, 0.2..0.55 = targeted / hovered warm lighting lift
uniform vec3 uFlashColor;
uniform float uFlash;         // 1.0 = the figure is one flat color for the frame a blow lands
uniform float uBurn;          // 0.0 = whole, 1.0 = gone
uniform float uHaze;          // 0.0 = nearest the player

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float grain(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
             mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x), f.y);
}

void main(void) {
  vec4 own = texture(uTexture, vTextureCoord);
  if (own.a <= 0.004) {
    finalColor = vec4(0.0);
    return;
  }

  vec3 col = own.rgb / own.a;

  // Broad directional wrap across body
  float bodyFacing = uLightDir < 0.0 ? (1.0 - vLocalUv.x) : vLocalUv.x;
  float wrapLight = smoothstep(0.05, 0.95, bodyFacing);

  // The far side takes the air's color and the near side the sun's, so white cloth is never the white of the page.
  vec3 shadowFill = mix(vec3(0.62, 0.67, 0.80), uAmbientColor * 0.98, 0.7);
  vec3 lit = mix(vec3(1.05), uKeyColor * 1.14, 0.42);
  col *= mix(shadowFill, lit, wrapLight * 0.8 + 0.2);

  // Light falls away toward the ground the figure stands on.
  col *= mix(vec3(1.0), uAmbientColor * 0.86, smoothstep(0.42, 1.0, vLocalUv.y) * 0.5);

  // Air gathers in front of whoever stands farther back.
  col = mix(col, uAmbientColor * 0.72, uHaze);

  // 2. Reflected landscape light on boots and hems
  float floorProximity = smoothstep(0.68, 1.0, vLocalUv.y);
  col += mix(uAmbientColor, uKeyColor, 0.45) * floorProximity * 0.08;

  // 3. Interaction spotlight
  if (uSpotlight > 0.001) {
    // Soft radial key-light lift centered on upper torso/face
    float spotFalloff = 1.0 - smoothstep(0.15, 0.95, distance(vLocalUv, vec2(0.5, 0.42)));
    // Roll the lift off near white so faces and pale fur keep their painted detail.
    vec3 lift = col * (0.34 + spotFalloff * 0.32) + uFocusTint * 0.064;
    vec3 room = max(vec3(1.0) - col, vec3(0.0));
    col += lift * uSpotlight * smoothstep(vec3(0.0), vec3(0.44), room);
  }

  col = mix(col, uFlashColor, uFlash);

  // 4. A fallen figure flakes away from the head down, with opal light along the torn edge
  float a = own.a;
  if (uBurn > 0.001) {
    float torn = grain(vLocalUv * vec2(11.0, 17.0)) * 0.3 + grain(vLocalUv * vec2(31.0, 47.0)) * 0.14 + vLocalUv.y * 0.56;
    float left = torn - uBurn * 1.12;
    float edge = 1.0 - smoothstep(0.0, 0.085, left);
    vec3 opal = 0.72 + 0.28 * cos(6.2832 * (vLocalUv.y * 1.3 + vLocalUv.x * 0.8 + vec3(0.0, 0.33, 0.62)));
    col = mix(col * (1.0 - uBurn * 0.55), opal * 1.15, edge);
    a *= smoothstep(-0.012, 0.012, left);
  }

  finalColor = vec4(col * a, a);
}
`;

// Grounded 2.5D Cast Shadow Shader: sharp umbra near feet, soft penumbra fade with distance
const groundedShadowFragment = `#version 300 es
precision highp float;

in vec2 vTextureCoord;
in vec2 vLocalUv;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform float uShadowAlpha;
uniform float uSoftness;
uniform vec3 uShade;

void main(void) {
  float dist = clamp(vLocalUv.y, 0.0, 1.0);
  vec2 spread = uInputSize.zw * (dist * uSoftness);

  float a = texture(uTexture, vTextureCoord).a * 0.40;
  a += texture(uTexture, vTextureCoord + vec2( spread.x,  0.0)).a * 0.15;
  a += texture(uTexture, vTextureCoord + vec2(-spread.x,  0.0)).a * 0.15;
  a += texture(uTexture, vTextureCoord + vec2( 0.0,  spread.y)).a * 0.15;
  a += texture(uTexture, vTextureCoord + vec2( 0.0, -spread.y)).a * 0.15;

  float falloff = mix(1.0, 0.16, smoothstep(0.0, 0.95, dist));
  float outA = a * falloff * uShadowAlpha;
  finalColor = vec4(uShade * outA, outA);
}
`;

let sharedGIProgram: GlProgram | null = null;
let sharedShadowProgram: GlProgram | null = null;

function getGIProgram(): GlProgram {
  if (!sharedGIProgram) {
    sharedGIProgram = GlProgram.from({ vertex: sharedVertex, fragment: characterGIFragment });
  }
  return sharedGIProgram;
}

function getShadowProgram(): GlProgram {
  if (!sharedShadowProgram) {
    sharedShadowProgram = GlProgram.from({ vertex: sharedVertex, fragment: groundedShadowFragment });
  }
  return sharedShadowProgram;
}

export function createCharacterGIFilter(): Filter {
  return new Filter({
    glProgram: getGIProgram(),
    padding: 4,
    resolution: 'inherit',
    antialias: 'inherit',
    resources: {
      giUniforms: {
        uKeyColor: { value: new Float32Array([1.0, 0.78, 0.46]), type: 'vec3<f32>' },
        uAmbientColor: { value: new Float32Array([0.62, 0.68, 0.86]), type: 'vec3<f32>' },
        uFocusTint: { value: new Float32Array([0.96, 0.88, 0.72]), type: 'vec3<f32>' },
        uLightDir: { value: 1, type: 'f32' },
        uSpotlight: { value: 0.0, type: 'f32' },
        uFlashColor: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' },
        uFlash: { value: 0, type: 'f32' },
        uBurn: { value: 0, type: 'f32' },
        uHaze: { value: 0, type: 'f32' }
      }
    }
  });
}

export function updateCharacterGIFilter(
  filter: Filter,
  opts: {
    spotlight: number;
    focusTintHex: number;
    flash: number;
    flashHex: number;
    burn: number;
  }
) {
  const u = filter.resources.giUniforms.uniforms;
  u.uSpotlight = opts.spotlight;
  setColor(u.uFocusTint, opts.focusTintHex);
  u.uFlash = opts.flash;
  setColor(u.uFlashColor, opts.flashHex);
  u.uBurn = opts.burn;
}

export function createGroundedShadowFilter(): Filter {
  return new Filter({
    glProgram: getShadowProgram(),
    padding: 4,
    resolution: 'inherit',
    antialias: 'inherit',
    resources: {
      shadowUniforms: {
        uShadowAlpha: { value: 0.5, type: 'f32' },
        uSoftness: { value: 3, type: 'f32' },
        uShade: { value: new Float32Array(3), type: 'vec3<f32>' }
      }
    }
  });
}

function setColor(rgb: Float32Array, hex: number) {
  rgb[0] = (hex >> 16) / 255;
  rgb[1] = ((hex >> 8) & 0xff) / 255;
  rgb[2] = (hex & 0xff) / 255;
}

/** The share of a figure's color lost to the air in front of it, from 0 to 1. */
export function setHaze(filter: Filter, haze: number) {
  filter.resources.giUniforms.uniforms.uHaze = haze;
}

export function applyLandscapeLight(gi: Filter, cast: Filter, light: LandscapeLight, softness: number) {
  const body = gi.resources.giUniforms.uniforms;
  const shadow = cast.resources.shadowUniforms.uniforms;
  body.uLightDir = light.dx > 0 ? -1 : 1;
  setColor(body.uKeyColor, light.key);
  setColor(body.uAmbientColor, light.ambient);
  setColor(shadow.uShade, light.shade);
  shadow.uSoftness = light.softness * softness;
  cast.padding = Math.ceil(shadow.uSoftness) + 1;
}

export function setGroundedShadowAlpha(filter: Filter, alpha: number) {
  filter.resources.shadowUniforms.uniforms.uShadowAlpha = alpha;
}
