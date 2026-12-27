import { expect, open, test, waitForPlayerTurn } from './fixtures';

test('a fresh road keeps the chosen appearance and hands the first victory to Vespera', async ({ page }) => {
  await open(page, '', { opening: true, defaultSettings: true });
  await expect(page.locator('#t-heroes')).toHaveCount(0);
  await page.locator('#t-go').click();
  await expect(page.locator('.wake-road')).toBeVisible();
  await page.waitForTimeout(400);
  await page.locator('[data-look="man"]').click();
  await waitForPlayerTurn(page, 'hero_morrow');
  expect(await page.evaluate(() => JSON.parse(localStorage.opalescent_save_v1).look)).toBe('man');
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.endBattle(true));
  await expect(page.locator('.partner-rift')).toBeVisible();
  await page.mouse.move(400, 450);
  await page.mouse.down();
  await page.mouse.move(850, 250, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#story-next')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.partner-rift h2')).toHaveText('Vespera');
  await page.waitForTimeout(400);
  await page.locator('#story-next').click();
  await expect(page.locator('.partner-rift')).toHaveCount(0);
  await expect(page.locator('.shrine-cap h2')).toHaveText('Claim a Curio');
  await expect(page.locator('.offer')).toHaveCount(3);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes.map(h => h.name))).toEqual(['Vespera', 'Morrow']);
});

test('leaving appearance choice preserves the first Play', async ({ page }) => {
  await open(page, '', { opening: true });
  await page.locator('#t-go').click();
  await expect(page.locator('.wake-road')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#t-go').click();
  await expect(page.locator('.wake-road')).toBeVisible();
});

test('a damaged save is protected from automatic writes', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('opalescent_save_v1', '{'));
  await open(page, '', { opening: true });
  await expect(page.getByRole('alert')).toContainText('Unreadable save protected');
  await page.locator('#t-go').click();
  await page.waitForTimeout(450);
  await page.locator('[data-look="woman"]').click();
  await waitForPlayerTurn(page, 'hero_morrow');
  expect(await page.evaluate(() => localStorage.getItem('opalescent_save_v1'))).toBe('{');
});

test('a failed write can be retried without abandoning the run', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'opalescent_save_v1' && !sessionStorage.getItem('retry')) throw new Error('Quota');
      set.call(this, key, value);
    };
  });
  await open(page, '', { opening: true });
  await page.locator('#t-go').click();
  await page.waitForTimeout(450);
  await page.locator('[data-look="woman"]').click();
  await waitForPlayerTurn(page, 'hero_morrow');
  await expect(page.getByRole('alert')).toContainText('only in memory');
  const retry = page.getByRole('button', { name: 'Retry' });
  await retry.click();
  await expect(retry).toBeFocused();
  await page.evaluate(() => sessionStorage.setItem('retry', 'now'));
  await retry.click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.opalescent_save_v1).run.leaderId)).toBe('hero_morrow');
});
