import type { Page } from '@playwright/test';
import { expect, open, test } from './fixtures';

/** How much wider the line under a word is than the word itself, in screen pixels. */
const overhang = (page: Page, selector: string, kind: 'quiet' | 'border' | 'content') =>
  page.locator(selector).evaluateAll((all, kind) => all.map((el) => {
    const words = document.createRange();
    words.selectNodeContents(el.firstChild!);
    const word = words.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const zoom = box.width / (el as HTMLElement).offsetWidth;
    const inset = kind === 'border' ? 0 : parseFloat(kind === 'quiet' ? getComputedStyle(el, '::after').left : style.paddingLeft) * zoom;
    const outset = kind === 'border' ? 0 : parseFloat(kind === 'quiet' ? getComputedStyle(el, '::after').right : style.paddingRight) * zoom;
    return Math.round(Math.max(Math.abs(box.left + inset - word.left), Math.abs(box.right - outset - word.right)));
  }), kind);

for (const [width, height] of [[1280, 720], [500, 900]]) {
  test(`every line under a word is as wide as the word at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await expect(page.locator('.title-lockup .btn-quiet').first()).toBeVisible();
    for (const extra of await overhang(page, '.title-lockup .btn-quiet', 'quiet')) expect(extra).toBeLessThanOrEqual(2);
    await page.getByRole('button', { name: /^Collections/ }).click();
    await expect(page.locator('.collections nav button').first()).toBeVisible();
    for (const extra of await overhang(page, '.collections nav button', 'content')) expect(extra).toBeLessThanOrEqual(2);
    await open(page);
    await page.getByRole('button', { name: /^Heroes/ }).click();
    await expect(page.locator('.hub-sections button').first()).toBeVisible();
    for (const extra of await overhang(page, '.hub-sections button, .hub-tab', 'border')) expect(extra).toBeLessThanOrEqual(2);
  });
}

test('a plate catches the light before the pointer reaches it, and lets it go smoothly', async ({ page }) => {
  await open(page);
  const plate = page.locator('#t-go');
  await expect(plate).toBeVisible();
  const near = () => plate.evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--near')));
  const box = (await plate.boundingBox())!;
  const middle = box.x + box.width / 2;
  await page.mouse.move(middle, box.y - 400);
  await expect.poll(near).toBe(0);
  await page.mouse.move(middle, box.y - 50);
  await expect.poll(near).toBeGreaterThan(0.2);
  await page.mouse.move(middle, box.y + box.height / 2);
  await expect.poll(near).toBeGreaterThan(0.95);
  await page.mouse.move(middle, box.y - 400);
  await expect.poll(near).toBe(0);
});

test('a plate keeps its light to itself on a screen with nothing to describe', async ({ page }) => {
  await open(page);
  await page.locator('#t-go').click();
  await page.locator('#s-confirm').click();
  await expect(page.locator('#s-go')).toBeVisible();
  const [plate, sheen] = await page.locator('#s-go').evaluate((el) => [el.clientHeight, parseFloat(getComputedStyle(el, '::after').height)]);
  expect(sheen).toBeLessThanOrEqual(plate + 8);
});
