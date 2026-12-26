import { expect, open, test, waitForPlayerTurn } from './fixtures';

test('scenery stays fixed through a turn and resize, then changes for a new run, after a fork and with the act', async ({ page }) => {
  const backdrop = () => page.evaluate(() => window.__OPALESCENT_STAGE__.currentBackdrop);
  await open(page, '?battle=1&seed=4');
  expect(await backdrop()).toBe('assets/bg/bg_saffron_downs.webp');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  expect(await backdrop()).toBe('assets/bg/bg_saffron_downs.webp');

  await page.keyboard.press('Escape');
  await page.locator('#m-abandon').click();
  await page.locator('#m-abandon').click();
  await page.locator('#r-go').click();
  // A new run leads with Morrow into a fresh battlefield.
  await page.locator('#s-confirm').click();
  await page.locator('#s-go').click();
  await expect.poll(backdrop).toBe('assets/bg/bg_widows_haven.webp');
  const visited = await page.evaluate(() => JSON.parse(localStorage.opalescent_save_v1).journal.found);
  expect(visited).toContain('assets/bg/bg_widows_haven.webp');
  expect(visited).not.toContain('assets/bg/bg_ash_toll.webp');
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
  await expect(page.locator('.screen.shrine .key')).toHaveAttribute('src', /bg_widows_haven/);
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.jumpTo('battle'));
  await waitForPlayerTurn(page);
  await expect.poll(backdrop).toMatch(/saffron_downs|glass_kilns/);
  // Each act has landscapes of its own, and the final boss stands where no other battle does.
  for (const [act, stop, places] of [[2, 'battle', /last_orchard|drowned_kings/], [3, 'battle', /moonwake_pass|hollow_choir/], [3, 'boss', /ash_toll/]] as const) {
    await page.evaluate(([a, kind]) => { const e = window.__OPALESCENT_ENGINE__; e.act = a; e.jumpTo(kind); }, [act, stop] as const);
    await expect.poll(backdrop).toMatch(places);
  }
});
