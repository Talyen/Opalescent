import closeups from '../closeupMotion.json';
import type { FrameBounds } from '../grounding';

interface Closeup {
  path: string;
  width: number;
  height: number;
  gap: number;
  bounds: FrameBounds;
}

const BY_SPRITE = new Map(Object.entries(closeups as Record<string, Closeup>)
  .map(([hero, clip]) => [`assets/sprites/hero_${hero}.webp`, clip]));

/** A hero's idle at the full size of its source, for screens where one figure stands alone. */
export const closeupOf = (sprite: string) => BY_SPRITE.get(sprite);

// The video holds the premultiplied drawing above its mask, since H.264 has no transparency.
const VERTEX = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x+1.,1.-p.y)*.5;gl_Position=vec4(p,0.,1.);}';
const FRAGMENT = `precision highp float;varying vec2 v;uniform sampler2D film;uniform vec2 rows;
void main(){float a=clamp((texture2D(film,vec2(v.x,v.y*rows.x+rows.y)).g-.02)/.96,0.,1.);
gl_FragColor=vec4(min(texture2D(film,vec2(v.x,v.y*rows.x)).rgb,vec3(a)),a);}`;

type Painter = NonNullable<ReturnType<typeof makePainter>>;
/** Opening a graphics context stops the page for as long as the graphics chip is busy, so one is made ahead and kept. */
let spare: Painter | null = null;

function makePainter() {
  const canvas = document.createElement('canvas');
  // Kept after each frame, so a screen being left is copied with its hero in it.
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const rows = gl.getUniformLocation(program, 'rows');
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
  return {
    canvas,
    lost: () => gl.isContextLost(),
    warm: () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4),
    fit(clip: Closeup) {
      canvas.width = clip.width;
      canvas.height = clip.height;
      gl.viewport(0, 0, clip.width, clip.height);
      const total = clip.height * 2 + clip.gap;
      gl.uniform2f(rows, clip.height / total, (clip.height + clip.gap) / total);
    },
    draw(video: HTMLVideoElement) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  };
}

/** Gets the graphics context ready, so opening a hero never waits for one. */
export function prepareCloseups() {
  spare ??= makePainter();
  // The last of the work is done at the first use.
  spare?.warm();
}

function takePainter() {
  const painter = spare && !spare.lost() ? spare : makePainter();
  spare = null;
  return painter;
}

/** Plays a close-up. Calls `shown` with the canvas once the first drawing is up, or `failed` once if it cannot play. */
export function playCloseup(clip: Closeup, shown: (canvas: HTMLCanvasElement) => void, failed: () => void) {
  const paint = takePainter();
  paint?.fit(clip);
  const video = document.createElement('video');
  let stopped = false;
  let request = 0;
  function stop() {
    if (stopped) return;
    stopped = true;
    video.cancelVideoFrameCallback?.(request);
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (!paint) return;
    paint.canvas.remove();
    paint.canvas.removeAttribute('style');
    spare = paint;
  }
  function fail() {
    if (stopped) return;
    stop();
    failed();
  }
  if (!paint || !video.requestVideoFrameCallback) {
    queueMicrotask(fail);
    return stop;
  }
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.onerror = fail;
  let first = true;
  function draw() {
    if (stopped) return;
    paint!.draw(video);
    if (first) shown(paint!.canvas);
    first = false;
    request = video.requestVideoFrameCallback(draw);
  }
  request = video.requestVideoFrameCallback(draw);
  video.src = clip.path;
  // A browser that holds back autoplay leaves the painting standing.
  void video.play().catch(() => undefined);
  return stop;
}
