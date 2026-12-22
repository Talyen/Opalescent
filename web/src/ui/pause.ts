// Everything that can hold the battle still: a phone turned upright, the pause menu and another tab in front.
const reasons = new Set<string>();
const listeners = new Set<() => void>();

export const isPaused = () => reasons.size > 0;

export function setPaused(reason: string, on: boolean) {
  const before = isPaused();
  if (on) reasons.add(reason);
  else reasons.delete(reason);
  if (before !== isPaused()) for (const listener of [...listeners]) listener();
}

export function onPause(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
