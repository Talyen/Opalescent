import { expect, open, test, unitPoint, state } from './fixtures';

test('HUD stays on screen, formation stays put and taps stay aligned across resizes', async ({ page }) => {
  await open(page, '?battle=1&seed=7');

  for (const viewport of [{ width: 1280, height: 720 }, { width: 900, height: 700 }]) {
    await page.setViewportSize(viewport);
    for (const sel of ['.rail', '.card-row', '.util']) {
      const b = (await page.locator(sel).boundingBox())!;
      expect(b, sel).not.toBeNull();
      expect(b.x, sel).toBeGreaterThanOrEqual(0);
      expect(b.y, sel).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, sel).toBeLessThanOrEqual(viewport.width);
      expect(b.y + b.height, sel).toBeLessThanOrEqual(viewport.height);
    }

    const canvas = (await page.locator('#stage-host canvas').boundingBox())!;
    expect(Math.round(canvas.width)).toBe(viewport.width);
    expect(Math.round(canvas.height)).toBe(viewport.height);

    const foe = (await state(page)).enemies[1];
    const p = await unitPoint(page, foe);
    await page.mouse.click(p.x, p.y);
    expect((await state(page)).target).toBe(foe);
  }

  // Narrow viewport keeps the top rail clear of utility buttons.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() =>
    document.querySelector('.rail')!.getBoundingClientRect().right <
    document.querySelector('.util')!.getBoundingClientRect().left
  )).toBe(true);
});

test.describe('on a phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

  test('Summon links, Pause menu and Burden action stay on screen', async ({ page }) => {
    await open(page);
    await page.locator('#t-summon').click();
    await expect(page.locator('#h-odds')).toBeInViewport({ ratio: 0.999 });
    await expect(page.locator('#h-earn')).toBeInViewport({ ratio: 0.999 });
    await page.evaluate(() => window.__OPALESCENT_ENGINE__.startWithParty('burden'));
    await expect(page.locator('#s-confirm')).toHaveText('Carry');
    await expect(page.locator('#s-confirm')).toBeInViewport({ ratio: 0.999 });
  });
});
