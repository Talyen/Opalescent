// Settings: game, sound, controls, How to Play, saved progress and credits, over any screen.
import { sound } from '../audio';
import { dateKey } from '../goals';
import { QA } from '../qa/mode';
import { encodeSave, type SaveState, defaultSave, persistSave, readSave, replaceSave } from '../progression';
import {
  actionFor, bindKey, canBind, changeSettings, defaultKeys, KEY_ACTIONS, type KeyAction, reducedMotion, settings, type Settings, SPEEDS
} from '../settings';
import { captureKey, openDialog } from './dialogs';
import { copyText } from './dom';
import { guideHtml } from './guide';
import { playEnding, playOpening } from './opening';

const TABS = [
  { id: 'game', name: 'Game' },
  { id: 'sound', name: 'Sound' },
  { id: 'controls', name: 'Controls' },
  { id: 'guide', name: 'How to Play' },
  { id: 'progress', name: 'Progress' },
  { id: 'credits', name: 'Credits' }
] as const;
export type SettingsTab = (typeof TABS)[number]['id'];

const KEY_NAMES: Record<string, string> = { ',': 'Comma', '.': 'Period', ';': 'Semicolon', "'": 'Quote', '`': 'Backtick' };
const keyName = (key: string) => KEY_NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key.charAt(0).toUpperCase() + key.slice(1));

const row = (label: string, control: string, note = '') =>
  `<div class="set-row"><span>${label}${note ? `<small>${note}</small>` : ''}</span>${control}</div>`;
const toggle = (id: string, label: string, on: boolean, note = '') =>
  row(label, `<button type="button" class="set-switch" role="switch" aria-checked="${on}" aria-label="${label}" data-toggle="${id}"><i></i></button>`, note);
const choice = (id: string, label: string, options: readonly { value: string; name: string }[], now: string) =>
  row(label, `<div class="set-choice" role="group" aria-label="${label}">${options.map(({ value, name }) =>
    `<button type="button" class="hub-chip${value === now ? ' sel' : ''}" aria-pressed="${value === now}" data-choice="${id}" data-value="${value}">${name}</button>`).join('')}</div>`);
const slider = (id: 'master' | 'music' | 'effects', label: string) => {
  const value = Math.round(settings[id] * 100);
  return row(label, `<div class="set-slider"><input type="range" min="0" max="100" step="5" value="${value}" style="--at:${value}%" aria-label="${label}" data-level="${id}"/><output>${value}</output></div>`);
};

const FIXED_KEYS = [
  ['Move', 'Arrow Keys'], ['Confirm', 'Enter or Space'], ['Pause or Go Back', 'Esc']
] as const;
const PAD = [
  ['Move or Change Target', 'D-Pad or Left Stick'], ['Confirm', 'A or Cross'], ['Go Back', 'B or Circle'],
  ['Inspect Hero', 'X or Square'], ['Auto Battle', 'Y or Triangle'], ['Battle Speed', 'R2'], ['Change Ability or Hero', 'L1 and R1'], ['Pause', 'Menu or Options']
] as const;
const pairs = (list: readonly (readonly [string, string])[]) => list.map(([name, key]) => row(name, `<kbd>${key}</kbd>`)).join('');

export function openSettings(save: SaveState, first: SettingsTab = 'game') {
  let tab: SettingsTab = first;
  /** An import waiting for the player to confirm it. */
  let incoming: SaveState | null = null;
  let listening: KeyAction | null = null;
  let message = '';

  const dialog = openDialog({
    label: 'Settings',
    onClose: () => document.removeEventListener('fullscreenchange', renderBody),
    html: `<section class="sheet z">
      <nav class="sheet-nav" aria-label="Settings">
        <h2>Settings</h2>
        ${TABS.map(({ id, name }) => `<button type="button" data-tab="${id}">${name}</button>`).join('')}
      </nav>
      <div class="sheet-body" data-scroll tabindex="0"></div>
      <button type="button" class="sheet-close" data-close aria-label="Close">×</button>
    </section>`
  });
  const body = dialog.wrap.querySelector<HTMLElement>('.sheet-body')!;

  const PAGES: Record<SettingsTab, () => string> = {
    game: () => `
      ${choice('speed', 'Battle Speed', SPEEDS.map((s) => ({ value: String(s), name: `${s}×` })), String(settings.speed))}
      ${choice('textSize', 'Text Size', [{ value: 'standard', name: 'Standard' }, { value: 'large', name: 'Large' }], settings.textSize)}
      ${toggle('healthBars', 'Always Show Health Bars', settings.healthBars, 'Otherwise they appear when aimed at, struck or badly hurt')}
      ${toggle('reduceMotion', 'Reduce Motion', reducedMotion(), 'Stills the light, camera and screen changes')}
      ${reducedMotion() ? '' : toggle('shake', 'Screen Shake', settings.shake)}
      ${document.fullscreenEnabled ? toggle('fullscreen', 'Fullscreen', !!document.fullscreenElement) : ''}`,
    sound: () => `
      ${toggle('sound', 'Sound', !settings.muted)}
      ${slider('master', 'Master Volume')}${slider('music', 'Music')}${slider('effects', 'Effects')}`,
    controls: () => `
      <h3 class="sheet-group">Keyboard</h3>
      ${KEY_ACTIONS.map(({ id, name }) => row(name,
        `<button type="button" class="set-key${listening === id ? ' on' : ''}" data-key="${id}" aria-label="${name}, ${keyName(settings.keys[id])}">${listening === id ? 'Press a key' : keyName(settings.keys[id])}</button>`)).join('')}
      ${pairs(FIXED_KEYS)}
      <div class="sheet-actions"><button type="button" class="sheet-btn" data-do="keys">Restore Defaults</button></div>
      <h3 class="sheet-group">Controller</h3>
      ${pairs(PAD)}
      ${toggle('vibration', 'Vibration', settings.vibration)}`,
    guide: guideHtml,
    progress: () => `
      <p class="sheet-note">Progress is stored only on this device. Clearing the game’s data erases it, so keep an exported copy somewhere safe.</p>
      ${row('Back Up', '<button type="button" class="sheet-btn" data-do="export">Export</button>', 'Saves a file with everything you have earned')}
      ${row('Restore', `<button type="button" class="sheet-btn${incoming ? ' danger' : ''}" data-do="import">${incoming ? 'Replace Progress' : 'Import'}</button>`,
        incoming ? `This file has ${incoming.ownedHeroes.length} heroes and ${incoming.runsCompleted} finished ${incoming.runsCompleted === 1 ? 'run' : 'runs'}` : 'Replaces what is here with an exported file')}
      ${row('Last Run', `<button type="button" class="sheet-btn" data-do="report" ${save.lastReport ? '' : 'disabled'}>Copy Report</button>`, save.lastReport ? 'A written account to share' : 'Finish a run to have one')}
      ${row('Opening', '<button type="button" class="sheet-btn" data-do="opening">Watch</button>', 'How the story begins')}
      ${save.ending ? row('Ending', '<button type="button" class="sheet-btn" data-do="ending">Watch</button>', 'What the first full win brought') : ''}
      ${row('Start Over', '<button type="button" class="sheet-btn" data-do="reset">Reset Progress</button>', 'Erases every hero, upgrade and discovery')}
      <p class="sheet-status" role="status">${message}</p>
      <input type="file" accept=".json,application/json" hidden/>`,
    credits: () => `
      <div class="credits">
        <h3>Opalescent</h3>
        <p>Version ${__VERSION__}, build ${__BUILD__}</p>
        <h4>Typeface</h4><p>EB Garamond by Georg Duffner and Octavio Pardo<br/>SIL Open Font License</p>
        <h4>Icons</h4><p>Phosphor Icons<br/>MIT License</p>
        <h4>Rendering</h4><p>PixiJS<br/>MIT License</p>
      </div>`
  };

  function renderBody() {
    const kept = document.activeElement instanceof HTMLElement && body.contains(document.activeElement)
      ? (['toggle', 'choice', 'key', 'do'] as const).flatMap((name) => {
          const value = (document.activeElement as HTMLElement).dataset[name];
          const extra = (document.activeElement as HTMLElement).dataset.value;
          return value ? [`[data-${name}="${value}"]${extra ? `[data-value="${extra}"]` : ''}`] : [];
        })[0]
      : undefined;
    for (const button of dialog.wrap.querySelectorAll<HTMLElement>('.sheet-nav [data-tab]')) {
      const on = button.dataset.tab === tab;
      button.classList.toggle('on', on);
      if (on) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    body.innerHTML = PAGES[tab]();
    if (kept) body.querySelector<HTMLElement>(kept)?.focus({ preventScroll: true });
  }

  function show(next: SettingsTab) {
    tab = next;
    message = '';
    incoming = null;
    stopListening();
    renderBody();
    body.scrollTop = 0;
  }

  function stopListening() {
    listening = null;
    captureKey(null);
  }

  function listen(action: KeyAction) {
    listening = action;
    renderBody();
    captureKey((e) => {
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      if (canBind(e.key)) {
        changeSettings({ keys: bindKey(settings.keys, action, e.key) });
        sound.playConfirm();
      } else if (e.key !== 'Escape') {
        sound.playDeny();
        return;
      }
      stopListening();
      renderBody();
    });
  }

  const flip: Record<string, () => void> = {
    reduceMotion: () => changeSettings({ reduceMotion: !reducedMotion() }),
    healthBars: () => changeSettings({ healthBars: !settings.healthBars }),
    shake: () => changeSettings({ shake: !settings.shake }),
    vibration: () => changeSettings({ vibration: !settings.vibration }),
    sound: () => { sound.toggleMute(); },
    fullscreen: () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  /** Ends with a reload, so nothing on screen still belongs to the old progress. */
  function replace(next: SaveState) {
    if (replaceSave(next)) window.location.assign(`${window.location.pathname}${QA ? '?qa' : ''}`);
    else {
      message = 'This browser refused to store it';
      renderBody();
    }
  }

  const act: Record<string, (button: HTMLButtonElement) => void> = {
    keys: () => { changeSettings({ keys: defaultKeys() }); renderBody(); },
    export: () => {
      const link = document.createElement('a');
      const url = URL.createObjectURL(new Blob([encodeSave(save)], { type: 'application/json' }));
      link.href = url;
      link.download = `opalescent-${dateKey(new Date())}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      message = 'Exported';
      renderBody();
    },
    import: () => {
      if (incoming) { replace(incoming); return; }
      body.querySelector<HTMLInputElement>('input[type=file]')!.click();
    },
    report: async (button) => {
      button.textContent = (await copyText(save.lastReport)) ? 'Copied' : 'Copy Failed';
    },
    opening: () => playOpening(save, () => {
      persistSave(save);
      body.querySelector<HTMLElement>('[data-do="opening"]')?.focus({ preventScroll: true });
    }),
    ending: () => playEnding(save, () => body.querySelector<HTMLElement>('[data-do="ending"]')?.focus({ preventScroll: true })),
    reset: (button) => {
      if (button.classList.contains('danger')) { replace(defaultSave()); return; }
      sound.playDeny();
      button.classList.add('danger');
      button.textContent = 'Erase everything?';
      button.addEventListener('blur', () => {
        button.classList.remove('danger');
        button.textContent = 'Reset Progress';
      }, { once: true });
    }
  };

  dialog.wrap.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!button) return;
    sound.unlock();
    const { tab: page, toggle: name, choice: group, value, key, do: action } = button.dataset;
    if (key) {
      sound.playTargetTick();
      listen(key as KeyAction);
      return;
    }
    if (listening) { stopListening(); renderBody(); }
    if (page) { sound.playTab(); show(page as SettingsTab); }
    else if (name) { flip[name]!(); sound.playToggle(); renderBody(); }
    else if (group === 'speed') { changeSettings({ speed: SPEEDS.find((s) => String(s) === value)! }); sound.playToggle(); renderBody(); }
    else if (group === 'textSize') { changeSettings({ textSize: value as Settings['textSize'] }); sound.playToggle(); renderBody(); }
    else if (action) { if (action !== 'reset') sound.playToggle(); act[action]!(button); }
  });
  body.addEventListener('input', (e) => {
    const input = e.target as HTMLInputElement;
    const id = input.dataset.level as 'master' | 'music' | 'effects' | undefined;
    if (!id) return;
    sound.unlock();
    changeSettings({ [id]: Number(input.value) / 100 });
    input.style.setProperty('--at', `${input.value}%`);
    input.nextElementSibling!.textContent = input.value;
  });
  body.addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement;
    if (input.dataset.level) { sound.playTargetTick(); return; }
    if (input.type !== 'file' || !input.files?.length) return;
    incoming = readSave(await input.files[0].text().catch(() => ''));
    message = incoming ? '' : 'That file is not an Opalescent save';
    if (!incoming) sound.playDeny();
    renderBody();
    body.querySelector<HTMLElement>('[data-do="import"]')?.focus({ preventScroll: true });
  });
  // M still mutes here, and the switch follows.
  dialog.wrap.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || listening || actionFor(e.key) !== 'mute') return;
    e.stopPropagation();
    sound.toggleMute();
    if (tab === 'sound') renderBody();
  });
  document.addEventListener('fullscreenchange', renderBody);
  renderBody();
  dialog.wrap.querySelector<HTMLElement>('.sheet-nav .on')?.focus({ preventScroll: true });
}
