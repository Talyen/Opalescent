import { expect, open, test, waitForPlayerTurn } from './fixtures';

const learned = () => JSON.parse(localStorage.getItem('opalescent_save_v1') ?? '{}').lessons;

test('a new player gets one short lesson at a time, and each only once', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 3; i++) await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_duelist');
  const lesson = page.locator('.lesson');
  await expect(lesson).toHaveClass(/\bon\b/);
  // The first is shown by a dot on the ability, with words only for a screen reader.
  await expect(lesson).toHaveText('Choose an ability, then press it again to use it');
  await expect(lesson).toHaveCSS('opacity', '0');
  const dot = () => page.locator('.card-slot:has(.card.sel)').evaluate((el) => getComputedStyle(el, '::before').content);
  expect(await dot()).toBe('""');
  // Auto Battle waits until the player has taken a turn.
  await page.keyboard.press('q');
  await expect(page.getByRole('button', { name: 'Auto Battle' })).toBeHidden();

  // Clear of the ribbon above and the combatants' tooltip below.
  const [line, rail] = await Promise.all([lesson.boundingBox(), page.locator('.rail').boundingBox()]);
  expect(line!.y).toBeGreaterThanOrEqual(rail!.y + rail!.height);

  await page.keyboard.press('Enter');
  await expect(lesson).not.toHaveClass(/\bon\b/);
  await waitForPlayerTurn(page, 'hero_duelist');
  expect(await dot()).toBe('none');
  await expect(lesson).toHaveText('Right-click an enemy to learn what it can do');
  expect(await page.evaluate(learned)).toEqual(['cast']);
  await expect(page.getByRole('button', { name: 'Auto Battle' })).toBeVisible();

  await page.evaluate(() => window.__OPALESCENT_STAGE__.onRightClickUnit!(window.__OPALESCENT_ENGINE__.enemies[0].id));
  await expect(page.locator('.profile')).toBeVisible();
  expect(await page.evaluate(learned)).toEqual(['cast', 'inspect']);
  await page.keyboard.press('Escape');
  await expect(page.locator('.profile')).toHaveCount(0);
  await expect(lesson).not.toHaveClass(/\bon\b/);
});

test('players who fought before lessons existed are not taught again', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('opalescent_save_v1', JSON.stringify({ runsCompleted: 2 })));
  await open(page);
  for (let i = 0; i < 3; i++) await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_duelist');
  await expect(page.locator('.lesson')).not.toHaveClass(/\bon\b/);
});
