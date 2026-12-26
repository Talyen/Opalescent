import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, open, state, test, waitForPlayerTurn } from './fixtures';

const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.opalescent_settings_v1));
const tab = (page: Page, id: string) => page.locator(`.sheet-nav [data-tab="${id}"]`).click();

test('Settings opens from the menu, keeps every choice and applies it at once', async ({ page }) => {
  await open(page);
  await page.locator('#t-settings').click();
  await page.locator('[data-choice="speed"][data-value="2"]').click();
  await page.locator('[data-choice="textSize"][data-value="large"]').click();
  await page.getByRole('switch', { name: 'Reduce Motion' }).click();
  await expect(page.locator('.title-lockup h1')).toHaveCSS('animation-name', 'none');
  // Shaking is motion, so the question no longer applies.
  await expect(page.getByRole('switch', { name: 'Screen Shake' })).toHaveCount(0);
  await tab(page, 'sound');
  await page.getByRole('slider', { name: 'Music' }).focus();
  await page.keyboard.press('ArrowLeft');
  expect(await stored(page)).toMatchObject({ speed: 2, textSize: 'large', reduceMotion: true, music: 0.95 });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#t-settings')).toBeFocused();
  await page.reload();
  await expect(page.locator('.title-lockup h1')).toHaveCSS('animation-name', 'none');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--text-scale'))).toBe('1.15');
});

test('a key can be changed, swaps with its holder and works in battle', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  await page.keyboard.press('Escape');
  await page.locator('#m-settings').click();
  await tab(page, 'controls');
  await page.locator('[data-key="skill"]').click();
  await expect(page.locator('[data-key="skill"]')).toHaveText('Press a key');
  await page.keyboard.press('1');
  await expect(page.locator('[data-key="skill"]')).toHaveText('1');
  await expect(page.locator('[data-key="basic"]')).toHaveText('2');
  // Esc stops listening without closing Settings.
  await page.locator('[data-key="mute"]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-key="mute"]')).toHaveText('M');
  await page.keyboard.press('Escape');
  await expect(page.locator('#m-resume')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('1');
  expect((await state(page)).kind).toBe('skill');
});

test('pausing holds an enemy turn where it stands', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  for (const hero of ['hero_crimson', 'hero_bodyguard']) {
    await page.keyboard.press('Enter');
    await waitForPlayerTurn(page, hero);
  }
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.inEnemySequence);
  await page.keyboard.press('Escape');
  await expect(page.locator('#m-resume')).toBeVisible();
  const held = await state(page);
  await page.waitForTimeout(2500);
  expect(await state(page)).toEqual(held);
  await page.locator('#m-resume').click();
  await waitForPlayerTurn(page);
});

test('every stop of a run can be paused, and Esc steps back everywhere else', async ({ page }) => {
  await open(page, '?camp=1');
  await page.locator('#s-menu').click();
  await expect(page.locator('#m-resume')).toBeFocused();
  // Enter answers the menu, not the Camp behind it.
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.shrine-cap h2')).toHaveText('Make Camp');
  await page.keyboard.press('Escape');
  await page.locator('#m-words').click();
  await expect(page.getByRole('dialog', { name: 'Keywords' })).toContainText('Halves each turn');
  await page.keyboard.press('Escape');
  await page.locator('#m-title').click();
  for (const id of ['heroes', 'summon', 'goals', 'collections', 'go']) {
    await page.locator(`#t-${id}`).click();
    await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.screen !== 'title');
    await page.keyboard.press('Escape');
    await expect(page.locator('#t-go')).toBeVisible();
  }
});

test('progress can be exported, erased and brought back', async ({ page }) => {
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
  await reset.click();
  await expect(reset).toHaveText('Erase everything?');
  await Promise.all([page.waitForEvent('load'), reset.click()]);
  await expect.poll(tomes).toBe(5);

  await progress();
  await page.locator('input[type=file]').setInputFiles({ ...file, buffer: Buffer.from('{"xp":1}') });
  await expect(page.locator('.sheet-status')).toHaveText('That file is not an Opalescent save');
  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.locator('[data-do="import"]')).toHaveText('Replace Progress');
  await expect(page.locator('.sheet-body')).toContainText('4 finished runs');
  await Promise.all([page.waitForEvent('load'), page.locator('[data-do="import"]').click()]);
  await expect.poll(tomes).toBe(39);
});

test('a controller plays from the menu into battle, pauses and returns', async ({ page }) => {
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
  const [A, B, X, RB, START, DOWN, RIGHT] = [0, 1, 2, 5, 9, 13, 15];
  // The first press lands on Play, the next moves along the row.
  await press(RIGHT);
  await expect(page.locator('#t-go')).toBeFocused();
  await press(RIGHT);
  await press(A);
  await expect(page.locator('.hub-detail-title h3')).toHaveText('Morrow');
  await press(RB);
  await expect(page.locator('.hub-detail-title h3')).toHaveText('Oriel');
  await press(B);
  await expect(page.locator('#t-go')).toBeVisible();
  await press(A);
  await press(RIGHT);
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'hero_duelist');
  await press(A);
  await expect(page.locator('.shrine-cap h2')).toHaveText('Oriel Leads');
  await press(A);
  await waitForPlayerTurn(page, 'hero_duelist');
  await press(B);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await press(X);
  await expect(page.getByRole('dialog', { name: 'Oriel' })).toBeVisible();
  await press(B);
  await press(RB);
  expect((await state(page)).kind).toBe('skill');
  await press(START);
  await expect(page.locator('#m-resume')).toBeFocused();
  await press(DOWN);
  await expect(page.locator('#m-settings')).toBeFocused();
  await press(B);
  await expect(page.locator('#m-resume')).toHaveCount(0);
  await press(A);
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.isBusy);
});

test.describe('touch', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

  test('Settings and the pause menu fit a phone', async ({ page }) => {
    await open(page, '?battle=1');
    await page.getByRole('button', { name: 'Pause' }).tap();
    for (const id of ['resume', 'settings', 'words', 'title', 'abandon']) {
      await expect(page.locator(`#m-${id}`)).toBeInViewport({ ratio: 0.999 });
    }
    await page.locator('#m-settings').tap();
    await expect(page.locator('.sheet')).toBeInViewport({ ratio: 0.999 });
    await expect(page.locator('.sheet-nav button').last()).toBeInViewport({ ratio: 0.999 });
  });
});

test('battle speed cycles beside Auto and shares its setting with the Game page', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  const speed = page.locator('.auto-btn.speed');
  await expect(speed).toHaveText('1×');
  await speed.click();
  await expect(speed).toHaveText('1.5×');
  await page.keyboard.press('e');
  await expect(speed).toHaveText('2×');
  expect(await stored(page)).toMatchObject({ speed: 2 });
  await page.keyboard.press('Escape');
  await page.locator('#m-settings').click();
  await page.locator('[data-choice="speed"][data-value="1"]').click();
  await expect(speed).toHaveText('1×');
});

test('losing the controller in battle pauses, but only for someone playing with it', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  const drop = () => page.evaluate(() => { window.dispatchEvent(new Event('gamepaddisconnected')); });
  await drop();
  await expect(page.locator('#m-resume')).toHaveCount(0);
  await page.evaluate(() => document.documentElement.classList.add('pad'));
  await drop();
  await expect(page.locator('#m-resume')).toBeVisible();
});

test('a new screen can be used at once, and nothing of the last one stays over it', async ({ page }) => {
  await open(page);
  await page.locator('#t-heroes').click();
  await page.locator('.hub-back').click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#t-heroes').click();
  await expect(page.locator('.hub-back')).toBeVisible();
  await expect(page.locator('.passage')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('.hub-back').click();
  await expect(page.locator('#t-go')).toBeVisible();
  await expect(page.locator('.passage')).toHaveCount(0);
  // Nothing keeps a style from the journey.
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition)).length)).toBe(0);
});

test('health bars can stay up for everyone, and the choice is kept', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  const shown = page.locator('.wbar:not(.leaving) .track:not(.track-hidden)');
  const everyone = await page.evaluate(() => window.__OPALESCENT_ENGINE__.allUnits.length);
  expect(await shown.count()).toBeLessThan(everyone);
  await page.keyboard.press('Escape');
  await page.locator('#m-settings').click();
  await page.locator('[data-toggle="healthBars"]').click();
  await page.keyboard.press('Escape');
  await page.locator('#m-resume').click();
  await expect(shown).toHaveCount(everyone);
  await open(page, '?battle=1&seed=42');
  await expect(shown).toHaveCount(everyone);
});
