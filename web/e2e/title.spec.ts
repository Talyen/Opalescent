import { expect, open, state, test, waitForPlayerTurn } from './fixtures';

test('title screen starts a run into the opening battle with keyboard and HUD intact', async ({ page }) => {
  await open(page);
  expect((await state(page)).screen).toBe('title');
  await expect(page).toHaveTitle('Opalescent');
  await expect(page.locator('#t-go')).toBeVisible();

  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
  await expect(page.locator('.screen.shrine .offer')).toHaveCount(5);
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'hero_morrow');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_morrow');

  const s = await state(page);
  expect(s.round).toBe(1);
  expect(s.busy).toBe(false);
  expect(s.enemies).toHaveLength(1);
  await expect(page.locator('.rail .coin.now')).toHaveAttribute('aria-label', 'Morrow');
  await expect(page.locator('.card-row .card')).toHaveCount(3);
  await expect(page.locator('#stage-host canvas')).toBeVisible();
});

test('the loading wordmark comes to rest as the title, and never holds up a press', async ({ page }) => {
  await open(page);
  await expect(page.locator('#preparing')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator('.title-lockup h1')).toHaveCSS('opacity', '1');

  // Pressed the moment the game is ready, while the dark is still opening.
  await open(page);
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
  await expect(page.locator('#preparing')).toHaveCount(0);
});

test('the boss shortcut loads the Seraph and names itself before the first turn', async ({ page }) => {
  await page.goto('./?boss=1');
  await expect(page.locator('.phase-veil')).toContainText('The Weeping Seraph', { ignoreCase: true });
  await waitForPlayerTurn(page);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.enemies.some((e) => e.isBoss))).toBe(true);
  await expect(page.locator('#stage-host canvas')).toBeVisible();
});
