import { settings } from '../settings';

/** Shakes the controller, but only while it is the thing being played with. */
export function rumble(strength: number, ms: number) {
  if (!settings.vibration || !document.documentElement.classList.contains('pad')) return;
  const pad = navigator.getGamepads().find((p) => p?.connected && p.mapping === 'standard');
  void pad?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 })
    .catch(() => undefined);
}
