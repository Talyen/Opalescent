import { expect, open, state, test } from './fixtures';

const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };

test.use({ hasTouch: true, isMobile: true, viewport: landscape });

test('portrait blocks play and preserves battle state until landscape returns', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('p');
  const before = await state(page);
  await page.setViewportSize(portrait);
  await expect(page.locator('#rotate')).toBeVisible();
  await expect(page.locator('#app')).toHaveJSProperty('inert', true);
  await page.keyboard.press('Escape');
  await page.keyboard.press('1');
  await page.setViewportSize(landscape);
  await expect(page.locator('#rotate')).toBeHidden();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await state(page)).toEqual(before);
});
