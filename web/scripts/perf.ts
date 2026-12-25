// Usage: npm run perf -- [--only battle-1,road] [--plays 3] [--uncapped] [--size 1470x920] [--show] [--trace] [--first-run] [--no-build]
// Plays the common ways through the game in the desktop window, out of sight, and reports frame rate, 1% lows and
// late frames. A path with late frames is played again: the game's own stutters come back in the same place, and
// those caused by another program do not. --first-run forgets compiled shaders, as on a new computer.
// The paths live in desktop/perfPaths.mjs.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import electron from 'electron';
import { createServer } from 'vite';
import type { presetSave } from '../src/qa/saves';

const { values } = parseArgs({
  options: {
    only: { type: 'string', default: '' }, plays: { type: 'string', default: '3' }, size: { type: 'string', default: '1470x920' },
    uncapped: { type: 'boolean', default: false }, show: { type: 'boolean', default: false }, trace: { type: 'boolean', default: false },
    'first-run': { type: 'boolean', default: false }, 'no-build': { type: 'boolean', default: false }
  }
});
/** The slowest hundredth of frames must still average this share of the display's rate: 59 of 60. */
const TARGET = 59 / 60;
/** Two late frames this close after the same press are the same stutter. */
const SAME = 180;

interface Long { start: number; ms: number; style: number; scripts: { ms: number; what: string }[] }
interface Play {
  play: number; name: string; failed: string | null; problems: string[]; gaps: number[]; at: number[]; steps: [number, string][];
  long: Long[]; frames: Record<string, number>; others: { from: number; to: number; cores: number; gpu: number; top: string; busy: boolean }[]; memory: number;
}
interface Late { gap: number; step: string; after: number; why: string; disturbed: boolean }

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'test-results/perf');
mkdirSync(out, { recursive: true });
if (!values['no-build']) execFileSync('npx', ['vite', 'build', '--logLevel', 'error'], { cwd: root, stdio: 'inherit' });
// The game's own ready-made save, read through Vite because its modules import icons.
const vite = await createServer({ root, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, ws: false } });
const saves = await vite.ssrLoadModule('/src/qa/saves.ts') as { presetSave: typeof presetSave };
const save = saves.presetSave('all', []);
await vite.close();
const [width, height] = values.size.split('x').map(Number);
const jobFile = path.join(out, 'job.json');
writeFileSync(jobFile, JSON.stringify({
  save, only: values.only.split(',').filter(Boolean), plays: values.uncapped || values.trace ? 1 : Number(values.plays), width, height,
  uncapped: values.uncapped, show: values.show, trace: values.trace, firstRun: values['first-run'], out
}));
const played = spawnSync(electron as unknown as string, [path.join(root, 'desktop/perf.mjs')], {
  stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8', env: { ...process.env, OPALESCENT_PERF: jobFile }
});
if (played.status !== 0) { console.error(played.stderr); process.exit(1); }

const { hz, density, results } = JSON.parse(readFileSync(path.join(out, 'raw.json'), 'utf8')) as { hz: number; density: number; results: Play[] };
const beat = 1000 / (hz || 60);
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

function lateFrames(r: Play): Late[] {
  return r.gaps.flatMap((gap, i) => {
    if (gap <= beat * 1.5) return [];
    const from = r.at[i] - gap;
    const [at, step] = [...r.steps].reverse().find(([t]) => t <= r.at[i]) ?? [r.at[0], 'the start'];
    const cause = r.long.filter((l) => l.start < r.at[i] && l.start + l.ms > from).sort((a, b) => b.ms - a.ms)[0];
    const script = cause?.scripts.sort((a, b) => b.ms - a.ms)[0];
    const noise = r.others.find((o) => o.busy && o.from < r.at[i] + 400 && o.to > from - 400);
    const why = [cause && `page busy ${cause.ms.toFixed(0)} ms`, cause && cause.style > 8 && `layout ${cause.style.toFixed(0)}`, script && `${script.what} ${script.ms.toFixed(0)}`,
      noise && `${noise.top} and others on ${noise.cores.toFixed(1)} cores and ${(100 * noise.gpu).toFixed(0)}% of the graphics chip`].filter(Boolean).join(', ');
    return [{ gap, step, after: Math.round(from - at), why, disturbed: !!noise }];
  });
}

console.log(`\n${width}×${height} at ${density}x, ${Math.round(hz)} Hz display${values.uncapped ? ', unlimited' : ''}\n`);
const cell = (text: string | number, size = 9) => String(text).padStart(size);
console.log(`${'path'.padEnd(12)}${['fps', '1% low', 'median', '99%', 'worst', 'late', 'dropped', 'jitter', 'cores', 'gpu %', 'MB'].map((h) => cell(h)).join('')}`);
const notes: string[] = [];
let failed = false;
let unsettled = false;
for (const name of new Set(results.map((r) => r.name))) {
  const plays = results.filter((r) => r.name === name);
  for (const r of plays) {
    if (r.failed) { notes.push(`${name}: stopped early. ${r.failed}`); failed = true; }
    for (const p of new Set(r.problems)) { notes.push(`${name}: ${p}`); failed = true; }
    if (!r.gaps.length) continue;
    const raw = [...r.gaps].sort((a, b) => b - a);
    // A screen changes only when it refreshes, so a frame counts for the refreshes it stayed up. Without vsync, its time is its own.
    const shown = values.uncapped ? raw : raw.map((gap) => Math.max(1, Math.round(gap / beat)) * beat);
    const low = 1000 / mean(shown.slice(0, Math.max(1, Math.ceil(shown.length / 100))));
    const at = (q: number) => raw[Math.floor((raw.length - 1) * (1 - q))].toFixed(1);
    const middle = mean(raw);
    const jitter = Math.sqrt(mean(raw.map((g) => (g - middle) ** 2)));
    const others = (what: 'cores' | 'gpu') => r.others.length ? mean(r.others.map((o) => o[what])) : 0;
    console.log(`${(r.play ? '  again' : name).padEnd(12)}${[(1000 / mean(shown)).toFixed(1), low.toFixed(1), at(0.5), at(0.99), at(1), lateFrames(r).length, r.frames.STATE_DROPPED ?? 0, jitter.toFixed(2), others('cores').toFixed(1), (100 * others('gpu')).toFixed(0), r.memory].map((v) => cell(v)).join('')}`);
  }
  if (values.uncapped) continue;
  const all = plays.map(lateFrames);
  if (!all.length || !all.at(-1)!.length) continue;
  // The last play still had late frames. Those seen at the same moment in every play belong to the game, unless
  // another program was busy each time.
  const alike = (l: Late, m: Late) => m.step === l.step && Math.abs(m.after - l.after) < SAME;
  const again = (l: Late, i: number) => !l.disturbed && all.every((list, j) => j === i || list.some((m) => alike(l, m)));
  const repeated = all.flatMap((list, i) => list.filter((l) => again(l, i)));
  const seen: Late[] = [];
  for (const l of plays.length > 1 && repeated.length ? repeated.sort((a, b) => b.gap - a.gap) : all[0]) {
    if (seen.some((s) => s.step === l.step && Math.abs(s.after - l.after) < SAME)) continue;
    seen.push(l);
    notes.push(`${name}: ${l.gap.toFixed(0)} ms, ${l.after} ms after ${l.step}${l.why ? ` (${l.why})` : ''}`);
  }
  if (repeated.length) failed = true;
  else unsettled = true;
}
console.log(`\nLate: frames longer than ${(beat * 1.5).toFixed(0)} ms. Dropped: frames Chromium counts as visibly missed. Cores and gpu: what other programs used.`);
if (notes.length) console.log(`\n${notes.join('\n')}`);
const low = `1% lows at ${Math.ceil(hz * TARGET)} fps or better`;
if (!values.uncapped) console.log(failed ? '\nTarget missed: these late frames came back on every play.' : unsettled ? '\nNot settled: late frames, but none that came back every time. Try again on a quieter computer.' : `\nTarget met: every path played without a late frame, ${low}.`);
process.exit(failed ? 1 : unsettled ? 2 : 0);
