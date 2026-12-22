import { describe, expect, it } from 'vitest';
import { bindKey, canBind, defaultKeys, defaultSettings, KEY_ACTIONS, readSettings } from './settings';

describe('settings', () => {
  it('keeps good values and replaces unusable ones', () => {
    expect(readSettings({ music: 0.3, master: 9, effects: 'loud', speed: 3, textSize: 'huge', reduceMotion: 'no', shake: false }))
      .toEqual({ ...defaultSettings(), music: 0.3, master: 1, shake: false });
    expect(readSettings(null)).toEqual(defaultSettings());
  });

  it('swaps keys, so every action always has its own', () => {
    const keys = bindKey(defaultKeys(), 'skill', 'P');
    expect(keys).toMatchObject({ skill: 'p', profile: '2' });
    expect(new Set(Object.values(keys)).size).toBe(KEY_ACTIONS.length);
    expect(readSettings({ keys: { basic: 'q', skill: 'q' } }).keys).toEqual(defaultKeys());
  });

  it('moves an action added later off a key the player already gave away', () => {
    const before: Partial<ReturnType<typeof defaultKeys>> = defaultKeys();
    delete before.auto;
    const keys = readSettings({ keys: { ...before, basic: 'q' } }).keys;
    expect(keys.basic).toBe('q');
    expect(keys.auto).not.toBe('q');
    expect(new Set(Object.values(keys)).size).toBe(KEY_ACTIONS.length);
  });

  it('never gives away the keys that leave a menu', () => {
    for (const key of ['Escape', 'Enter', ' ', 'Tab', 'ArrowLeft', 'F5', 'Dead']) expect(canBind(key), key).toBe(false);
    expect(canBind('q')).toBe(true);
  });
});
