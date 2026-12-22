import type { BattleStage } from '../BattleStage';
import { settings } from '../settings';
import { isPaused, onPause, setPaused } from './pause';

const touch = '(pointer: coarse) and (hover: none)';
const portrait = matchMedia(`${touch} and (orientation: portrait)`);

// Keep the remaining time on each engine beat, including when a turn is
// interrupted more than once. The engine still owns restart cancellation.
export function battleDelay(ms: number) {
  return new Promise<void>((resolve) => {
    let timer: number | undefined;
    let started = 0;
    let left = ms / settings.speed;
    const sync = () => {
      if (isPaused()) {
        if (timer !== undefined) {
          clearTimeout(timer);
          timer = undefined;
          left -= performance.now() - started;
        }
        return;
      }
      started = performance.now();
      timer = window.setTimeout(() => {
        stop();
        resolve();
      }, left);
    };
    const stop = onPause(sync);
    sync();
  });
}

export function bindOrientation(stage: BattleStage) {
  const app = document.getElementById('app')!;
  const sync = () => {
    app.inert = portrait.matches;
    setPaused('portrait', portrait.matches);
    stage.setPaused(portrait.matches);
  };
  portrait.addEventListener('change', sync);
  sync();
  // A battle never plays on behind another tab.
  document.addEventListener('visibilitychange', () => setPaused('away', document.hidden));

  // Inert blocks taps and focus, but shortcuts listen on window itself.
  window.addEventListener('keydown', (event) => {
    if (portrait.matches) event.stopImmediatePropagation();
  }, { capture: true });

  document.addEventListener('fullscreenchange', async () => {
    if (!document.fullscreenElement || !matchMedia(touch).matches) return;
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (mode: 'landscape') => Promise<void>;
    };
    try {
      await orientation?.lock?.('landscape');
    } catch {
      // The rotation prompt works without permission to lock the screen.
    }
  });
}

export function enterLandscape() {
  if (matchMedia(touch).matches && document.fullscreenEnabled && !document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  }
}
