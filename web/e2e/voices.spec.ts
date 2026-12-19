import { expect, open, test } from './fixtures';

test('a personal encounter names its speaker, previews exact costs and keeps the choice voluntary', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.heroes[0].sanity = 6;
    // Draw the first personal event from the eligible pool.
    for (let i = 0; i < 16 && engine.speech?.cue !== 'story'; i++) engine.jumpTo('event');
  });
  await expect(page.locator('.party-quote')).toContainText('Duelist');
  await expect(page.locator('#offer-detail')).toContainText('Duelist −2 Health, +4 Sanity');
  const snapshot = () => page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes.map(h => [h.currentHP, h.sanity]));
  const before = await snapshot();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#offer-detail')).toContainText('Nothing changes');
  expect(await snapshot()).toEqual(before);
  await page.locator('[data-id="challenge"]').click();
  await page.locator('#s-confirm').click();
  await expect(page.locator('.offer-result')).toBeVisible();
  expect((await snapshot())[0]).toEqual([before[0][0] - 2, 10]);
  await expect(page.locator('.party-quote')).toHaveCount(0);
});

test('Resolve speaks in the hero’s own words in the verdict', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.heroes[0].sanity = 1;
    engine.roundNumber = 3;
    engine.turnQueue = [];
  });
  await page.keyboard.press('Enter');
  await expect(page.locator('.resolve p')).toHaveText(/^“.+”$/);
  await expect(page.locator('.speech-at')).toHaveCount(0);
});
