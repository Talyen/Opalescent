// How often the desktop window draws. The game has no cap of its own: it draws once for each refresh of the display
// it is on, whether that is 60, 120, 144 or 240 Hz. Unlimited draws as fast as the computer can instead.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const file = (app) => path.join(app.getPath('userData'), 'desktop.json');

export function wantsUnlimited(app) {
  try {
    return JSON.parse(readFileSync(file(app), 'utf8')).unlimited === true;
  } catch {
    return false;
  }
}

export function rememberUnlimited(app, unlimited) {
  writeFileSync(file(app), JSON.stringify({ unlimited }));
}

/** Chromium reads these once, before the app is ready. */
export function applyFrameRate(app, unlimited) {
  if (!unlimited) return;
  app.commandLine.appendSwitch('disable-frame-rate-limit');
  app.commandLine.appendSwitch('disable-gpu-vsync');
}
