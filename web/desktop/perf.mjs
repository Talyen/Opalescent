// Plays the production build in the real desktop window and measures every frame. Started by scripts/perf.ts.
// The window is fully transparent, takes no clicks and never comes forward, so the Mac stays free to use. It is
// still a real window on a real display, with vsync and full pixel density, so the numbers are the player's.
import { app, BrowserWindow, powerSaveBlocker, screen } from 'electron';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { applyFrameRate } from './frameRate.mjs';
import { quiet, watchOthers } from './perfNoise.mjs';
import { paths } from './perfPaths.mjs';
import { registerOrigin, serveBuild } from './serve.mjs';

/** What scripts/perf.ts asked for: { save, only, plays, width, height, uncapped, show, trace, firstRun, out }. */
const job = JSON.parse(readFileSync(process.env.OPALESCENT_PERF, 'utf8'));
// Kept between runs, like a player's, so compiled shaders are remembered. --first-run starts without them.
const profile = path.join(job.out, 'profile');
if (job.firstRun) rmSync(profile, { recursive: true, force: true });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

app.setName('Opalescent Performance');
app.setPath('userData', profile);
// A window nobody can see would otherwise be told to stop drawing.
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-features', 'MacWebContentsOcclusion,CalculateNativeWinOcclusion');
applyFrameRate(app, job.uncapped);
if (process.platform === 'darwin') app.setActivationPolicy('accessory');
registerOrigin();

/** Runs in the page: keeps every frame's time and what the browser says about the long ones. */
function recorder() {
  const perf = { gaps: [], at: [], steps: [], long: [], on: false };
  let last = 0;
  const frame = (now) => {
    if (perf.on && last) { perf.gaps.push(now - last); perf.at.push(now); }
    last = now;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) perf.long.push({
      start: e.startTime, ms: e.duration, render: e.renderStart ? e.startTime + e.duration - e.renderStart : 0,
      style: e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0,
      scripts: e.scripts.map((s) => ({ ms: s.duration, what: `${s.invoker} ${s.sourceFunctionName}@${s.sourceCharPosition}`, layout: s.forcedStyleAndLayoutDuration }))
    });
  }).observe({ type: 'long-animation-frame' });
  window.__PERF__ = perf;
}

/** Records Chromium's own account of the page. Returns a function that stops and hands over the events. */
async function traceOf(page) {
  const tools = page.debugger;
  tools.attach('1.3');
  const events = [];
  const ended = new Promise((done) => {
    tools.on('message', (_, method, params) => {
      // Pushed one by one, since a batch can hold more than a call takes.
      if (method === 'Tracing.dataCollected') for (const e of params.value) events.push(e);
      else if (method === 'Tracing.tracingComplete') done();
    });
  });
  const includedCategories = ['disabled-by-default-devtools.timeline.frame',
    ...(job.trace ? ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8', 'disabled-by-default-v8.cpu_profiler', 'gpu', 'viz', 'cc', 'blink', 'toplevel', 'media'] : [])];
  await tools.sendCommand('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories, excludedCategories: ['*'] } });
  return async () => {
    await tools.sendCommand('Tracing.end');
    await ended;
    return events;
  };
}

/** What the compositor did with each frame it was given. */
function presented(events) {
  const states = {};
  for (const e of events) {
    const report = e.name === 'PipelineReporter' && e.ph === 'b' && (e.args?.frame_reporter ?? e.args?.chrome_frame_reporter);
    if (!report || (report.state === 'STATE_DROPPED' && !report.affects_smoothness)) continue;
    states[report.state] = (states[report.state] ?? 0) + 1;
  }
  return states;
}

async function measure(url, entry) {
  const [width, height] = [job.width, job.height];
  const win = new BrowserWindow({
    show: false, frame: false, width, height, useContentSize: true, enableLargerThanScreen: true, hasShadow: false, focusable: job.show, skipTaskbar: true,
    backgroundColor: '#050407', webPreferences: { backgroundThrottling: false }
  });
  if (!job.show) {
    win.setOpacity(0);
    win.setIgnoreMouseEvents(true);
  }
  const page = win.webContents;
  page.setAudioMuted(true);
  const problems = [];
  page.on('console-message', (e) => { if (e.level === 'error') problems.push(e.message); });
  page.on('render-process-gone', (_, why) => problems.push(`Page stopped: ${why.reason}`));
  win.showInactive();

  const run = (code) => page.executeJavaScript(code, true);
  const until = async (code, ms = 20_000) => {
    const end = Date.now() + ms;
    while (!await run(`!!(${code})`)) {
      if (Date.now() > end) throw new Error(`Waited too long for ${code}`);
      await wait(16);
    }
  };
  const step = (name) => run(`__PERF__.steps.push([performance.now(), ${JSON.stringify(name)}]), 0`);
  /** A real press at the middle of a control, the way a player's mouse does it. */
  const click = async (target, name = target) => {
    await until(`(() => { const e = document.querySelector(${JSON.stringify(target)}); return e && !e.disabled && e.getClientRects().length; })()`);
    const at = await run(`(() => { const e = document.querySelector(${JSON.stringify(target)}); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const b = e.getBoundingClientRect(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }; })()`);
    await step(name);
    page.sendInputEvent({ type: 'mouseMove', ...at });
    await wait(40);
    page.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...at });
    await wait(50);
    page.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...at });
  };
  const key = async (keyCode) => {
    page.sendInputEvent({ type: 'keyDown', keyCode });
    await wait(40);
    page.sendInputEvent({ type: 'keyUp', keyCode });
  };
  const hover = (at) => page.sendInputEvent({ type: 'mouseMove', ...at });
  const wheel = async (at, by, times) => {
    for (let i = 0; i < times; i++) {
      page.sendInputEvent({ type: 'mouseWheel', ...at, deltaX: 0, deltaY: -by, canScroll: true });
      await wait(16);
    }
  };

  // The save has to be there before the game first reads it.
  await win.loadURL(`${url}favicon-none`).catch(() => {});
  await run(`localStorage.setItem('opalescent_save_v1', ${JSON.stringify(JSON.stringify(entry.save === 'new' ? {} : job.save))}), 0`).catch((e) => problems.push(String(e)));

  let stopTrace = async () => [];
  const others = watchOthers();
  const began = Date.now();
  let failed = null;
  const opening = Date.now();
  let ready = 0;
  try {
    if (entry.cold) stopTrace = await traceOf(page);
    page.once('dom-ready', () => { void run(`(${recorder})()`); });
    await win.loadURL(url);
    await until('window.__PERF__ && window.__OPALESCENT_ENGINE__');
    ready = Date.now() - opening;
    if (entry.setUp) await run(entry.setUp);
    if (!entry.cold) {
      await wait(1200);
      stopTrace = await traceOf(page);
      await wait(200);
    }
    await run('__PERF__.on = true');
    let limit;
    await Promise.race([
      entry.play({ run, until, step, click, key, hover, wheel, wait, width, height }),
      new Promise((_, reject) => { limit = setTimeout(() => reject(new Error('Took longer than a minute')), 60_000); })
    ]).finally(() => clearTimeout(limit));
  } catch (error) {
    failed = String(error.message ?? error);
  }
  const perf = await run('__PERF__.on = false, __PERF__').catch(() => ({ gaps: [], at: [], steps: [], long: [] }));
  const samples = await others.stop();
  const origin = await run('performance.timeOrigin').catch(() => began);
  const events = await stopTrace();
  if (job.trace) writeFileSync(path.join(job.out, `${entry.name}.trace.json`), JSON.stringify({ traceEvents: events }));
  if (failed && job.out) writeFileSync(path.join(job.out, `${entry.name}-failed.png`), (await page.capturePage()).toPNG());
  const gpu = app.getAppMetrics().find((p) => p.type === 'GPU');
  const result = {
    name: entry.name, failed, problems, ready, seconds: (Date.now() - began) / 1000, ...perf, frames: presented(events),
    // Page times count from this moment, so samples can be laid beside frames.
    others: samples.map((o) => ({ ...o, from: o.from - origin, to: o.to - origin })),
    memory: Math.round(app.getAppMetrics().reduce((sum, p) => sum + p.memory.workingSetSize, 0) / 1024), gpuMemory: Math.round((gpu?.memory.workingSetSize ?? 0) / 1024)
  };
  win.destroy();
  return result;
}

async function main() {
  await app.whenReady();
  // A sleeping display draws nothing.
  powerSaveBlocker.start('prevent-display-sleep');
  app.on('window-all-closed', () => {});
  const url = serveBuild();
  const display = screen.getPrimaryDisplay();
  const results = [];
  for (const entry of paths) {
    if (job.only.length && !job.only.includes(entry.name)) continue;
    // A stutter of the game's own comes back in the same place. One from another program does not, so play again.
    for (let play = 0; play < job.plays; play++) {
      await quiet();
      const result = await measure(url, entry);
      results.push({ play, ...result });
      const late = result.gaps.filter((gap) => gap > 1500 / (display.displayFrequency || 60)).length;
      console.log(`  ${entry.name}, ${Math.round(result.seconds)} s${late ? `, ${late} late` : ''}`);
      if (!late && !result.failed) break;
    }
  }
  writeFileSync(path.join(job.out, 'raw.json'), JSON.stringify({ hz: display.displayFrequency, density: display.scaleFactor, results }));
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => app.exit(process.exitCode ?? 0));
