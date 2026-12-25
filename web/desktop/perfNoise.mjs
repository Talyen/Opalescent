// Watches what else the computer is doing, so late frames caused by another program are not blamed on the game.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
/** Cores other programs may keep busy before a run is called disturbed. */
const CORES = 3;
/** Share of the graphics chip other programs may use before the same. It draws our frames too, one job at a time. */
const GRAPHICS = 0.2;
/** It draws every window, ours included. */
const SHARED = /WindowServer/;

const seconds = (text) => text.split(/[-:]/).reverse().reduce((sum, part, i) => sum + Number(part) * [1, 60, 3600, 86_400][i], 0);

/** Seconds of graphics work each program has asked for so far. Only a Mac says. */
async function graphics() {
  const used = new Map();
  if (process.platform !== 'darwin') return used;
  const { stdout } = await run('ioreg', ['-r', '-c', 'AGXDeviceUserClient', '-d', '1', '-w', '0'], { maxBuffer: 1 << 26 });
  for (const client of stdout.split('+-o ')) {
    const pid = Number(/"IOUserClientCreator" = "pid (\d+)/.exec(client)?.[1]);
    const time = [...client.matchAll(/"accumulatedGPUTime"=(\d+)/g)].reduce((sum, [, ns]) => sum + Number(ns) / 1e9, 0);
    if (pid && time) used.set(pid, (used.get(pid) ?? 0) + time);
  }
  return used;
}

/** Processor time each program has used so far. Our own processes are left out. */
async function programs() {
  const [{ stdout }, drawn] = await Promise.all([run('ps', ['-Ao', 'pid=,ppid=,time=,comm=']), graphics()]);
  const list = stdout.trim().split('\n').map((line) => {
    const [, pid, parent, time, name] = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(line);
    return { pid: Number(pid), parent: Number(parent), used: seconds(time), drawn: drawn.get(Number(pid)) ?? 0, name };
  });
  const own = new Set([process.pid]);
  for (const p of list) if (own.has(p.parent)) own.add(p.pid);
  return new Map(list.filter((p) => !own.has(p.pid) && !SHARED.test(p.name)).map((p) => [p.pid, p]));
}

/** Samples other programs until stopped. Each sample is when it was taken, cores and share of the graphics chip in use, and the busiest program. */
export function watchOthers(every = 700) {
  const samples = [];
  let going = true;
  const loop = (async () => {
    let before = await programs();
    let then = Date.now();
    while (going) {
      await wait(every);
      const now = await programs();
      const at = Date.now();
      const since = (p, what) => Math.max(0, p[what] - (before.get(p.pid)?.[what] ?? 0)) * 1000 / (at - then);
      const busy = [...now.values()].map((p) => ({ name: p.name.split('/').at(-1), cores: since(p, 'used'), gpu: since(p, 'drawn') }));
      const cores = busy.reduce((sum, p) => sum + p.cores, 0);
      const gpu = busy.reduce((sum, p) => sum + p.gpu, 0);
      const weight = (p) => p.cores / CORES + p.gpu / GRAPHICS;
      const top = busy.sort((a, b) => weight(b) - weight(a))[0];
      samples.push({ from: then, to: at, cores, gpu, top: top?.name ?? '', busy: cores > CORES || gpu > GRAPHICS });
      before = now;
      then = at;
    }
  })().catch(() => undefined);
  return { samples, async stop() { going = false; await loop; return samples; } };
}

/** Waits a little for other programs to stop working hard. */
export async function quiet(patience = 12_000) {
  if (process.platform === 'win32') return true;
  const end = Date.now() + patience;
  const others = watchOthers(500);
  let calm = 0;
  while (calm < 2 && Date.now() < end) {
    await wait(500);
    const last = others.samples.at(-1);
    calm = last && !last.busy ? calm + 1 : 0;
  }
  await others.stop();
  return calm >= 2;
}
