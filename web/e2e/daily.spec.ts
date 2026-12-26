import { expect, open, test } from './fixtures';

test('Today’s Road waits beside the Descent, keeps its own run and pays its first win', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('opalescent_save_v1')) localStorage.setItem('opalescent_save_v1', JSON.stringify({ clearedActs: [1], achievements: ['first_run', 'act_1'] }));
  });
  await open(page);
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Game Modes');
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'descent');
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Morrow Leads');
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.returnToTitle());

  await page.locator('#t-go').click();
  await expect(page.locator('#s-confirm')).toHaveText('Continue');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#offer-detail')).toContainText('First win today: 5 Tomes and 10 Crests');
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Daily Challenge');
  await page.locator('.offer').first().click();
  await page.locator('#s-confirm').click();
  const party = await page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes.map((h) => h.id));
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.returnToTitle());

  // Both runs wait, and the one played last comes first.
  await page.reload();
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__?.screen === 'title');
  await page.locator('#t-go').click();
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'daily');
  await expect(page.locator('#s-confirm')).toHaveText('Continue');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.daily !== null);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes.map((h) => h.id))).toEqual(party);

  await page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    e.stats.totalRounds = 20;
    e.jumpTo('boss');
    e.endBattle(true);
  });
  await expect(page.locator('.result-path')).toContainText('Won in 21 rounds');
  // Its prize waits on Goals.
  await page.locator('#r-goals').click();
  await page.locator('[data-goals="daily"]').click();
  const prize = page.locator('.goal-rows li', { hasText: 'Win Daily Challenge' });
  await expect(prize).toContainText('10');
  await prize.locator('.goal-claim').click();
  await expect(prize.locator('.goal-check')).toBeVisible();
  await page.locator('#h-title').click();
  await page.locator('#t-go').click();
  await expect(page.locator('#offer-detail')).toContainText('Won in 21 rounds today');
  // The Descent keeps its own action, whichever was played last.
  await expect(page.locator('#s-confirm')).toHaveText('Continue');
});
