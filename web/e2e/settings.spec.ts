import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, open, state, test, waitForPlayerTurn } from './fixtures';

const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.opalescent_settings_v1));
const tab = (page: Page, id: string) => page.locator(`.sheet-nav [data-tab="${id}"]`).click();

test('Settings persists display, sound, battle speed, health bars and swapped keybinds', async ({ page }) => {
  await open(page, '', { defaultSettings: true });
  await page.locator('#t-settings').click();
  await page.locator('[data-choice="speed"][data-value="2"]').click();
  await page.locator('[data-choice="textSize"][data-value="large"]').click();
  await page.getByRole('switch', { name: 'Reduce Motion' }).click();
  await expect(page.locator('.title-lockup h1')).toHaveCSS('animation-name', 'none');
  await expect(page.getByRole('switch', { name: 'Screen Shake' })).toHaveCount(0);
  await page.locator('[data-toggle="healthBars"]').click();
  await tab(page, 'sound');
  await page.getByRole('slider', { name: 'Music' }).focus();
  await page.keyboard.press('ArrowLeft');
  await tab(page, 'controls');
  await page.locator('[data-choice="device"][data-value="controller"]').click();
  await expect(page.locator('[data-toggle="vibration"]')).toBeVisible();
  await expect(page.locator('[data-key]')).toHaveCount(0);
  await page.locator('[data-choice="device"][data-value="keyboard"]').click();
  await page.locator('[data-key="skill"]').click();
  await page.keyboard.press('1');
  await expect(page.locator('[data-key="skill"]')).toHaveText('1');
  await expect(page.locator('[data-key="basic"]')).toHaveText('2');
  expect(await stored(page)).toMatchObject({ speed: 2, textSize: 'large', reduceMotion: true, healthBars: true, music: 0.95 });

  await open(page, '?battle=1&seed=42', { defaultSettings: true });
  await expect(page.locator('.auto-btn.speed')).toHaveText('2×');
  const everyone = await page.evaluate(() => window.__OPALESCENT_ENGINE__.allUnits.length);
  await expect(page.locator('.wbar:not(.leaving) .track:not(.track-hidden)')).toHaveCount(everyone);
  await page.keyboard.press('1');
  expect((await state(page)).kind).toBe('skill');
});

test('progress can be exported, erased and imported back', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.opalescent_save_v1) localStorage.opalescent_save_v1 = JSON.stringify({ xp: 777, runsCompleted: 4 });
  });
  await open(page);
  const progress = async () => { await page.locator('#t-settings').click(); await tab(page, 'progress'); };
  const tomes = () => page.evaluate(() => JSON.parse(localStorage.opalescent_save_v1).tomes);
  await progress();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-do="export"]').click()]);
  const file = { name: 'save.json', mimeType: 'application/json', buffer: await readFile(await download.path()) };

  const reset = page.locator('[data-do="reset"]');
  await expect(reset).toBeHidden();
  await page.locator('.sheet summary').click();
  await reset.click();
  await expect(reset).toHaveText('Erase everything?');
  await Promise.all([page.waitForEvent('load'), reset.click()]);
  await expect.poll(tomes).toBe(5);

  await progress();
  await page.locator('input[type=file]').setInputFiles({ ...file, buffer: Buffer.from('{"xp":1}') });
  await expect(page.locator('.sheet-status')).toHaveText('That file is not an Opalescent save');
  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.locator('[data-do="import"]')).toHaveText('Replace Progress');
  await page.locator('[data-do="cancel"]').click();
  expect(await tomes()).toBe(5);
  await expect(page.locator('[data-do="import"]')).toBeFocused();
  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.locator('[data-do="import"]')).toHaveText('Replace Progress');
  await Promise.all([page.waitForEvent('load'), page.locator('[data-do="import"]').click()]);
  await expect.poll(tomes).toBe(39);
});

test('a controller navigates from the menu into battle, pauses and casts', async ({ page }) => {
  await page.addInitScript(() => {
    const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
    navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
    Object.assign(window, { pad });
  });
  await open(page);
  const press = async (button: number) => {
    const set = (on: boolean) => page.evaluate(([b, value]) => new Promise<void>((done) => {
      (window as unknown as { pad: { buttons: { pressed: boolean }[] } }).pad.buttons[b as number].pressed = value as boolean;
      requestAnimationFrame(() => requestAnimationFrame(() => done()));
    }), [button, on] as const);
    await set(true);
    await set(false);
  };
  const [A, B, X, RB, START, RIGHT] = [0, 1, 2, 5, 9, 15];
  await press(RIGHT);
  await expect(page.locator('#t-go')).toBeFocused();
  await press(A);
  await press(RIGHT);
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'hero_duelist');
  await press(A);
  await press(A);
  await waitForPlayerTurn(page, 'hero_duelist');
  await press(X);
  await expect(page.getByRole('dialog', { name: 'Oriel' })).toBeVisible();
  await press(B);
  await press(RB);
  expect((await state(page)).kind).toBe('skill');
  await press(START);
  await expect(page.locator('#m-resume')).toBeFocused();
  await press(B);
  await press(A);
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.isBusy);
});
