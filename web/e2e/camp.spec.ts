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
  await expect(page.locator('.offer.sel .offer-effect')).not.toContainText('40%');
  await expect(page.locator('.offer.sel .offer-effect')).toContainText('45%');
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
  await expect(page.locator('.shrine-cap h2')).toHaveText('Act I');
});

test('spoils hover selects without committing and looting updates party state', async ({ page }) => {
  await open(page, '?spoils=1');
  const salts = page.locator('.offer[data-id="salts"]');
  const owner = page.locator('.offer[data-id="form"] .form-owner');
  await page.locator('.offer[data-id="form"]').hover();
  await expect(owner).toBeVisible();
  await expect(owner).toContainText('for this run');
  await expect(salts).toHaveAttribute('aria-pressed', 'false');
  await salts.hover();
  await expect(owner).toBeHidden();
  await expect(salts).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('tooltip')).toContainText('4 Sanity');
  await page.keyboard.press('Enter');
  expect((await state(page)).sanity).toEqual([10, 10, 10]);
  // The choice joins the party and the run moves on by itself.
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.screen !== 'reward');
});

test('shared event rewards keep both prices readable and curio pairing follows selection', async ({ page }) => {
  await open(page, '?battle=1');
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.startTest({
    stop: 'event', event: 'bell', act: 1, party: ['hero_crimson', 'hero_morrow']
  }));
  await expect(page.locator('.event-shared')).toContainText('Block');
  await expect(page.locator('[data-id="ring"] .offer-effect')).toHaveText('Heroes lose 3 Health');
  await expect(page.locator('[data-id="toll"] .offer-effect')).toHaveText(/loses 6 Sanity/);
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.startTest({
    stop: 'curio', act: 1, party: ['hero_crimson', 'hero_morrow'], offers: ['cinder_lens', 'hook', 'quickstep']
  }));
  const rule = page.locator('.offer .family-rule:visible');
  await expect(rule).toHaveText(/Blood and Ash/);
  await page.locator('[data-id="quickstep"]').click();
  await expect(rule).toHaveText(/Swift Blade/);
  await expect(page.locator('.offer .family svg')).toHaveCount(3);
});
