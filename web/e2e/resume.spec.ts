import { expect, open, state, test, waitForPlayerTurn } from './fixtures';

test('a run survives a reload, and can be continued from the title or abandoned from the pause menu', async ({ page }) => {
  await open(page);
  await expect(page.locator('.title-run')).toHaveCount(0);
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Enter');
    if (i < 2) await expect(page.locator('.shrine-cap h2')).toHaveText(i ? 'Morrow Leads' : 'Choose a Leader');
  }
  await waitForPlayerTurn(page, 'hero_morrow');
  const opening = await state(page);
  // A reload would cancel idle frames still arriving, which the fixture reports.
  await page.waitForLoadState('networkidle');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.isBusy);

  // The interrupted battle starts again against the same enemy.
  await page.reload();
  await expect(page.locator('#t-go')).toHaveText('Continue');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_morrow');
  expect((await state(page)).hp).toEqual(opening.hp);

  // Leaving for the title keeps the run without asking.
  await page.keyboard.press('Escape');
  await page.locator('#m-title').click();
  await expect(page.locator('#t-go')).toHaveText('Continue');
  await expect(page.locator('.title-run')).toHaveText('Act I with Morrow');
  await page.locator('#t-go').click();
  await waitForPlayerTurn(page, 'hero_morrow');
  // The menu left a moment ago is still fading.
  await expect(page.locator('.backdrop')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.locator('#m-abandon').click();
  await expect(page.locator('#m-abandon')).toHaveText('Abandon and earn nothing?');
  await page.locator('#m-abandon').click();
  await expect(page.locator('.result-center > b')).toHaveText('Defeat');
  // The page was idle before this screen, so wait for its artwork rather than the network.
  await page.evaluate(async () => {
    const art = new Image();
    art.src = 'assets/bg/bg_camp.webp';
    await art.decode();
  });
  await page.reload();
  await expect(page.locator('#t-go')).toHaveText('Play');
});

test('a debug battle leaves the saved run alone', async ({ page }) => {
  await open(page, '?battle=1');
  expect(await page.evaluate(() => JSON.parse(localStorage.opalescent_save_v1).run)).toBeNull();
});
