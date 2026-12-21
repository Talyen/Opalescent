import { expect, open, test, waitForPlayerTurn } from './fixtures';

test('scenery stays fixed through a turn and resize, then rolls again on a new run and after a fork', async ({ page }) => {
  const backdrop = () => page.evaluate(() => window.__OPALESCENT_STAGE__.currentBackdrop);
  await open(page, '?battle=1&seed=4');
  expect(await backdrop()).toBe('assets/bg/bg_ash_toll.webp');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  expect(await backdrop()).toBe('assets/bg/bg_ash_toll.webp');

  await page.keyboard.press('Escape');
  await page.locator('#m-abandon').click();
  await page.locator('#m-abandon').click();
  await page.locator('#r-go').click();
  // A new run leads with the Duelist into a fresh battlefield.
  await page.locator('#s-confirm').click();
  await page.locator('#s-go').click();
  await expect.poll(backdrop).toBe('assets/bg/bg_last_orchard.webp');
  const visited = await page.evaluate(() => JSON.parse(localStorage.opalescent_save_v1).journal.found);
  expect(visited).toContain('assets/bg/bg_last_orchard.webp');
  expect(visited).not.toContain('assets/bg/bg_glass_kilns.webp');
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.heroes[0].sanity -= 2;
    engine.jumpTo('spoils');
  });
  await page.locator('.offer[data-unavailable="false"]').first().click();
  await page.locator('#s-confirm').click();
  await page.locator('#s-go').click();
  // The fork keeps the battlefield; the next battle rolls a new one.
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.screen === 'route');
  await expect(page.locator('.screen.shrine .key')).toHaveAttribute('style', /bg_last_orchard/);
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.jumpTo('battle'));
  await waitForPlayerTurn(page);
  await expect.poll(backdrop).toBe('assets/bg/bg_glass_kilns.webp');
});
