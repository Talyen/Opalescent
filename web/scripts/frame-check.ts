// Usage: npm run frames -- [--seconds 12] [--query "battle=1&seed=7"] [--uncapped]
// Plays a scripted battle in Chrome against the production build. Reports frame gaps, each hitch with what the
// game was doing, and main-thread time per frame, which limits high refresh rates. --uncapped turns off vsync to
// show how fast the game can run on a faster display. Build first: npm run build
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const { values } = parseArgs({
  options: { seconds: { type: 'string', default: '12' }, query: { type: 'string', default: 'battle=1&seed=7' }, uncapped: { type: 'boolean', default: false } }
});
const port = 4319;
await preview({ preview: { port, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch({
  channel: 'chrome',
  args: values.uncapped ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));

// tsx names inner functions with a helper the page does not have.
await page.addInitScript('globalThis.__name = (fn) => fn');
await page.goto(`http://127.0.0.1:${port}/?${values.query}`);
await page.waitForFunction(() => window.__OPALESCENT_ENGINE__?.isPlayerTurn);
console.log('GPU:', await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2')!;
  return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL) as string;
}));

type Phase = 'fighting' | 'idling' | 'travelling';

/** Watches frames while every hero uses their abilities in turn, starting from a cold first attack. */
const watch = (seconds: number, act: Phase) => page.evaluate(([seconds, act]) => new Promise<{ frames: number; gaps: number[]; hitches: string[] }>((done) => {
  const engine = window.__OPALESCENT_ENGINE__;
  const gaps: number[] = [];
  const hitches: string[] = [];
  let last = performance.now();
  const start = last;
  let turns = 0;
  const stops = ['spoils', 'route', 'battle', 'camp', 'elite', 'curio', 'event', 'battle', 'boss'] as const;
  let stop = -1;
  let doing = 'idle';
  const frame = (now: number) => {
    const gap = now - last;
    last = now;
    gaps.push(gap);
    if (gap > 25) hitches.push(`${gap.toFixed(0)} ms at ${((now - start) / 1000).toFixed(1)} s, ${doing}`);
    const event = engine.latestAnimationEvent;
    if (event && act === 'fighting') doing = `after ${event.actorId} ${event.vfx}`;
    if (act === 'travelling' && Math.floor((now - start) / 1500) > stop) {
      doing = `entering ${stops[++stop % stops.length]}`;
      engine.jumpTo(stops[stop % stops.length]);
    }
    if (act === 'fighting' && engine.isPlayerTurn && !engine.isBusy) {
      for (const hero of engine.heroes) Object.assign(hero, { currentHP: hero.maxHP, sanity: 10, skillCooldown: 0, ultimateCooldown: 0 });
      for (const enemy of engine.enemies) enemy.currentHP = enemy.maxHP;
      const kind = (['basic', 'skill', 'ultimate'] as const)[Math.floor(turns++ / engine.heroes.length) % 3];
      engine.selectAbility(kind);
      if (!engine.isBusy) engine.selectAbility(kind);
    }
    if (now - start < seconds * 1000) requestAnimationFrame(frame);
    else done({ frames: gaps.length, gaps: gaps.slice(1), hitches });
  };
  requestAnimationFrame(frame);
}), [seconds, act] as const);

for (const act of ['fighting', 'idling', 'travelling'] as const) {
  const before = await metrics();
  const { frames, gaps, hitches } = await watch(Number(values.seconds) * (act === 'fighting' ? 2 : 1), act);
  const after = await metrics();
  const sorted = [...gaps].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))].toFixed(1);
  const per = (name: string) => (1000 * (after[name] - before[name]) / frames).toFixed(2);
  console.log(`\n${act}: ${frames} frames, ${(1000 * gaps.length / gaps.reduce((a, b) => a + b, 0)).toFixed(1)} fps`);
  console.log(`  gap ms: median ${at(0.5)}, 99% ${at(0.99)}, worst ${at(1)}`);
  console.log(`  main thread ms per frame: ${per('TaskDuration')} (script ${per('ScriptDuration')}, layout ${per('LayoutDuration')}, style ${per('RecalcStyleDuration')})`);
  for (const hitch of hitches) console.log(`  hitch: ${hitch}`);
}
await browser.close();
process.exit(0);
