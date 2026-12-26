import { expect, open, test, waitForPlayerTurn } from './fixtures';

const learned = () => JSON.parse(localStorage.getItem('opalescent_save_v1') ?? '{}').lessons;

test('a new player gets one short lesson at a time, and each only once', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 2; i++) await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_morrow');
  const lesson = page.locator('.lesson');
  await expect(lesson).toHaveClass(/\bon\b/);
  await expect(lesson).toHaveText('Choose an ability, then press it again to use it');
  await expect(page.getByRole('button', { name: 'Auto Battle' })).toBeHidden();

  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_morrow');
  await expect(lesson).toHaveText('Right-click an enemy to learn what it can do');
  expect(await page.evaluate(learned)).toEqual(['cast']);
  await expect(page.getByRole('button', { name: 'Auto Battle' })).toBeVisible();

  await page.evaluate(() => window.__OPALESCENT_STAGE__.onRightClickUnit!(window.__OPALESCENT_ENGINE__.enemies[0].id));
  await expect(page.locator('.profile')).toBeVisible();
  expect(await page.evaluate(learned)).toEqual(['cast', 'inspect']);
  await page.keyboard.press('Escape');
  await expect(lesson).not.toHaveClass(/\bon\b/);
});
