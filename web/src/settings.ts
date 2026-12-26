// Player preferences: sound, display, pace and controls. Stored apart from progress, so a reset or an import keeps them.
import { QA } from './qa/mode';

const KEY = QA ? 'opalescent_qa_settings_v1' : 'opalescent_settings_v1';

export const KEY_ACTIONS = [
  { id: 'basic', name: 'Basic Ability', key: '1' },
  { id: 'skill', name: 'Skill', key: '2' },
  { id: 'ultimate', name: 'Ultimate', key: '3' },
  { id: 'ready', name: 'Another Hero’s Ultimate', key: '4' },
  { id: 'previous', name: 'Previous Target', key: 'a' },
  { id: 'next', name: 'Next Target', key: 'd' },
  { id: 'profile', name: 'Inspect Hero', key: 'p' },
  { id: 'survey', name: 'Survey Battle (Hold)', key: 'f' },
  { id: 'auto', name: 'Auto Battle', key: 'q' },
  { id: 'speed', name: 'Battle Speed', key: 'e' },
  { id: 'mute', name: 'Mute', key: 'm' }
] as const;
export type KeyAction = (typeof KEY_ACTIONS)[number]['id'];
export type KeyBindings = Record<KeyAction, string>;

export const SPEEDS = [1, 1.5, 2] as const;
export const TEXT_SIZES = { standard: 1, large: 1.15 } as const;

export interface Settings {
  /** Volumes run from 0 to 1. */
  master: number;
  music: number;
  effects: number;
  muted: boolean;
  speed: (typeof SPEEDS)[number];
  textSize: keyof typeof TEXT_SIZES;
  /** Health bars stay up through a battle, rather than only where they answer something. */
  healthBars: boolean;
  /** Null follows the device. */
  reduceMotion: boolean | null;
  shake: boolean;
  /** Controller rumble. */
  vibration: boolean;
  keys: KeyBindings;
}

export const defaultKeys = () => Object.fromEntries(KEY_ACTIONS.map(({ id, key }) => [id, key])) as KeyBindings;

export const defaultSettings = (): Settings => ({
  master: 1, music: 1, effects: 1, muted: false, speed: 1, textSize: 'standard', healthBars: false, reduceMotion: null, shake: true, vibration: true, keys: defaultKeys()
});

/** Keys that always do the same thing, so a player can never lock themselves out of a menu. */
const FIXED = ['escape', 'enter', ' ', 'tab', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'shift', 'control', 'alt', 'meta', 'capslock'];
export const canBind = (key: string) => key !== '' && !FIXED.includes(key.toLowerCase()) && !/^f\d+$/i.test(key) && !['Dead', 'Unidentified', 'Process'].includes(key);

/** Gives an action a key. Whatever held that key takes the old one, so no action is left without. */
export function bindKey(keys: KeyBindings, action: KeyAction, key: string): KeyBindings {
  const next = key.toLowerCase();
  const holder = KEY_ACTIONS.find(({ id }) => keys[id] === next)?.id;
  return { ...keys, ...(holder && { [holder]: keys[action] }), [action]: next };
}

/** Reads stored settings, keeping the default for anything unusable. */
export function readSettings(raw: unknown): Settings {
  const base = defaultSettings();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const level = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
  const stored = (r.keys && typeof r.keys === 'object' ? r.keys : {}) as Record<string, unknown>;
  const keys = { ...base.keys };
  for (const { id } of KEY_ACTIONS) {
    const key = stored[id];
    if (typeof key === 'string' && canBind(key)) keys[id] = key.toLowerCase();
  }
  // An action added since these keys were stored may find its key already taken. It moves, and the player's choice stays.
  for (const { id } of KEY_ACTIONS) {
    const taken = () => KEY_ACTIONS.some((other) => other.id !== id && keys[other.id] === keys[id]);
    if (stored[id] === undefined && taken()) keys[id] = [...'qertyfghzxcvb'].find((k) => !Object.values(keys).includes(k)) ?? keys[id];
  }
  return {
    master: level(r.master, base.master),
    music: level(r.music, base.music),
    effects: level(r.effects, base.effects),
    muted: r.muted === true,
    speed: SPEEDS.find((s) => s === r.speed) ?? base.speed,
    textSize: r.textSize === 'large' ? 'large' : 'standard',
    healthBars: r.healthBars === true,
    reduceMotion: typeof r.reduceMotion === 'boolean' ? r.reduceMotion : null,
    shake: r.shake !== false,
    vibration: r.vibration !== false,
    // Two actions on one key would leave one of them unreachable.
    keys: new Set(Object.values(keys)).size === KEY_ACTIONS.length ? keys : base.keys
  };
}

function load(): Settings {
  try {
    return readSettings(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return defaultSettings();
  }
}

export const settings: Settings = load();

const listeners = new Set<() => void>();
export const onSettings = (listener: () => void) => { listeners.add(listener); };

export function changeSettings(change: Partial<Settings>) {
  Object.assign(settings, change);
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private windows may refuse storage. The change still holds until the page closes.
  }
  for (const listener of listeners) listener();
}

/** QA only: any speed, such as a quarter for studying motion. Never stored. */
export function tryPace(speed: number) {
  settings.speed = speed as Settings['speed'];
  for (const listener of listeners) listener();
}

/** The next battle speed up, and back to the slowest after the fastest. */
export function cycleSpeed() {
  changeSettings({ speed: SPEEDS[(SPEEDS.indexOf(settings.speed) + 1) % SPEEDS.length] });
}

export function reducedMotion(): boolean {
  return settings.reduceMotion ?? (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
}

export function actionFor(key: string): KeyAction | undefined {
  const pressed = key.toLowerCase();
  return KEY_ACTIONS.find(({ id }) => settings.keys[id] === pressed)?.id;
}
