import { expect, open, state, test, waitForPlayerTurn } from './fixtures';

test('a run survives a reload, can be continued from the title and abandoned cleanly', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Enter');
    if (i < 2) await expect(page.locator('.shrine-cap h2')).toHaveText(i ? 'Morrow Leads' : 'Choose a Leader');
  }
  await waitForPlayerTurn(page, 'hero_morrow');
  const opening = await state(page);
  await page.waitForLoadState('networkidle');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.isBusy);

  // Reloading restores the interrupted battle at its checkpoint.
  await page.reload();
  await expect(page.locator('#t-go')).toHaveText('Continue');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_morrow');
  expect((await state(page)).hp).toEqual(opening.hp);

  // Returning to title keeps the run; abandoning clears it.
  await page.keyboard.press('Escape');
  await page.locator('#m-title').click();
  await expect(page.locator('.title-run')).toHaveText('Act I with Morrow');
  await page.locator('#t-go').click();
  await waitForPlayerTurn(page, 'hero_morrow');
  await page.keyboard.press('Escape');
  await page.locator('#m-abandon').click();
  await page.locator('#m-abandon').click();
  await expect(page.locator('.result-center > b')).toHaveText('Defeat');
  await page.evaluate(async () => {
    const art = new Image();
    art.src = 'assets/bg/bg_camp.webp';
    await art.decode();
  });
  await page.reload();
  await expect(page.locator('#t-go')).toHaveText('Play');
});
