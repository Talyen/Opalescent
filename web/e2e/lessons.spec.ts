import { expect, open, test, waitForPlayerTurn } from './fixtures';

test('first cast cue retires after one turn and inspection is safe', async ({ page }) => {
  await open(page, '', { opening: true });
  await page.locator('#t-go').click();
  await expect(page.locator('.wake-road')).toBeVisible();
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_morrow');
  const cue = page.locator('.action-bar.first-cast');
  await expect(cue).toBeVisible();
  await expect(page.getByRole('button', { name: 'Auto Battle' })).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(cue).toHaveCount(0);
  await waitForPlayerTurn(page, 'hero_morrow');
  const round = await page.evaluate(() => window.__OPALESCENT_ENGINE__.roundNumber);
  await page.evaluate(() => window.__OPALESCENT_STAGE__.onRightClickUnit!(window.__OPALESCENT_ENGINE__.enemies[0].id));
  await expect(page.locator('.profile')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.roundNumber)).toBe(round);
  await expect(cue).toHaveCount(0);
});
