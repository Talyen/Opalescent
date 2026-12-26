import { expect, open, state, test } from './fixtures';

test('Camp previews revival, applies the chosen offering and reaches the next fork', async ({ page }) => {
  await open(page, '?battle=1');
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.heroes[1].currentHP = 0;
    engine.jumpTo('camp');
  });
  await expect(page.locator('.shrine .offer')).toHaveCount(3);
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'rations');
  const fallen = page.locator('.shrine-hero').nth(1);
  const preview = await fallen.locator('.recovery').evaluate((bar: HTMLElement) => bar.style.width);
  await page.locator('#s-confirm').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Fallen Heroes Revived');
  expect(await fallen.locator('.bar i').first().evaluate((bar: HTMLElement) => bar.style.width)).toBe(preview);
  await page.locator('#s-go').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Act I');
  await expect(page.locator('.shrine .offer')).toHaveCount(2);
});

test('fork, event and curio advance the run cleanly', async ({ page }) => {
  await open(page, '?route=1');
  await expect(page.locator('.path-marks i')).toHaveCount(7);
  await page.locator('#s-road').click();
  const road = page.getByRole('dialog', { name: 'Act I Road' });
  await expect(road.locator('li')).toHaveCount(7);
  await page.keyboard.press('Escape');
  await expect(road).toHaveCount(0);
  const elite = await page.locator('.offer.sel').getAttribute('data-id') === 'elite';
  await page.locator('#s-confirm').click();
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.screen !== 'route');
  const s = await state(page);
  expect(s.sanity).toEqual(elite ? [9, 8, 9] : [10, 9, 10]);
  expect(s.stop).toBe(2);

  await page.evaluate(() => window.__OPALESCENT_ENGINE__.jumpTo('event'));
  await expect(page.locator('.shrine .offer')).toHaveCount(3);
  await page.locator('.offer[data-id="leave"]').click();
  await page.locator('#s-confirm').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Passed By');

  await page.evaluate(() => window.__OPALESCENT_ENGINE__.jumpTo('curio'));
  await expect(page.locator('.shrine-cap h2')).toHaveText('Claim a Curio');
  // Inspect says what every keyword in the choice in hand means.
  await page.keyboard.press('p');
  await expect(page.locator('#kw-tip')).toHaveClass(/\bon\b/);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#kw-tip')).not.toHaveClass(/\bon\b/);
  await page.locator('#s-confirm').click();
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.curios.length)).toBe(1);
  await page.locator('#s-go').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Act I');
});

test('spoils hover selects without committing and looting updates party state', async ({ page }) => {
  await open(page, '?spoils=1');
  const salts = page.locator('.offer[data-id="salts"]');
  await page.locator('.offer[data-id="form"]').hover();
  await expect(salts).toHaveAttribute('aria-pressed', 'false');
  await salts.hover();
  await expect(salts).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('tooltip')).toContainText('4 Sanity');
  await page.keyboard.press('Enter');
  expect((await state(page)).sanity).toEqual([10, 10, 10]);
  await expect(page.locator('.offer-result')).toHaveAttribute('data-id', 'salts');
  await expect(page.locator('.detail')).toContainText('regained 1 Sanity');
});
