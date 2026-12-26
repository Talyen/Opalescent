import { expect, open, test } from './fixtures';

test('a personal encounter names its speaker, previews exact costs and keeps the choice voluntary', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.heroes[0].sanity = 6;
    // Draw events until the apprentice's own comes up, whatever order the seed gives them.
    for (let i = 0; i < 16 && engine.eventId !== 'challenge'; i++) engine.jumpTo('event');
  });
  await expect(page.locator('.party-quote')).toContainText('Oriel');
  await expect(page.locator('#offer-detail .offer-name')).toHaveText('Let Her Apprentice Draw First Blood');
  await expect(page.locator('#offer-detail')).toContainText('Oriel −2 Health, +4 Sanity');
  const snapshot = () => page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes.map(h => [h.currentHP, h.sanity]));
  const before = await snapshot();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#offer-detail')).toContainText('Nothing changes');
  expect(await snapshot()).toEqual(before);
  await page.locator('[data-id="challenge"]').click();
  await page.locator('#s-confirm').click();
  await expect(page.locator('#s-go')).toBeVisible();
  await expect(page.locator('.shrine-cap h2')).toHaveText('The Apprentice’s First Victory');
  expect((await snapshot())[0]).toEqual([before[0][0] - 2, 10]);
  await expect(page.locator('.party-quote')).toHaveCount(0);
});

test('Resolve speaks in the hero’s own words in the verdict', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.heroes[0].sanity = 1;
    engine.roundNumber = 4; // The next round is the first to cost Sanity.
    engine.turnQueue = [];
  });
  await page.keyboard.press('Enter');
  await expect(page.locator('.resolve p')).toHaveText(/^“.+”$/);
  await expect(page.locator('.speech-at')).toHaveCount(0);
  const title = await page.locator('.resolve h3').innerText();
  const painting = await page.locator('.resolve img').getAttribute('src');
  expect(painting).toMatch(/cards\/resolve_\w+\.webp$/);
  await expect(page.locator('.resolve')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.click('#t-collections');
  await page.click('[data-action="tab:Resolve"]');
  await page.locator('.tile').filter({ hasText: title }).click();
  await page.click('[data-action=resolve]');
  const replay = page.locator('.resolve.replay');
  await expect(replay.locator('img')).toHaveAttribute('src', painting!);
  await expect(replay.locator('img')).toHaveJSProperty('complete', true);
  expect(await replay.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(replay).toHaveCount(0);
});
