import type { Page } from '@playwright/test';
import { expect, open, test, waitForPlayerTurn } from './fixtures';

const ALL_SEEN = ['cast', 'frayed', 'fatigue', 'inspect'];
async function withSave(page: Page, save: object) {
  await page.addInitScript((s) => { if (!localStorage.opalescent_save_v1) localStorage.opalescent_save_v1 = JSON.stringify({ ...s, embers: { held: (s as { held: number }).held, at: Date.now() } }); },
    { ending: true, lessons: ALL_SEEN, runsCompleted: 2, tomes: 0, clearedActs: [1], held: 90, ...save });
  await open(page);
}
const kept = (page: Page) => page.evaluate(() => JSON.parse(localStorage.opalescent_save_v1));
const end = async (page: Page, win: boolean) => {
  await waitForPlayerTurn(page);
  await page.evaluate((w) => window.__OPALESCENT_ENGINE__.endBattle(w), win);
};

test('an Ember Road takes a chosen party, pays a win at once and charges nothing for a loss', async ({ page }) => {
  await withSave(page, { ownedHeroes: ['hero_duelist', 'hero_crimson', 'hero_bodyguard', 'hero_flora'] });
  await page.locator('#t-go').click();
  await page.locator('.offer[data-id="roads"]').click();
  await expect(page.locator('[data-tier="2"]')).toBeDisabled();
  await page.locator('[data-times="2"]').click();
  await expect(page.locator('.roads-pay')).toContainText('+20');

  // A hero from the bench takes the seat pressed.
  await page.locator('[data-seat="0"]').click();
  await page.getByRole('dialog').getByRole('button', { name: /Flora/ }).click();
  await expect(page.locator('[data-seat="0"]')).toContainText('Flora');

  await page.locator('#r-out').click();
  await end(page, false);
  await expect(page.locator('.result-spoils')).toContainText('No Embers used');
  expect(await kept(page)).toMatchObject({ tomes: 0, embers: { held: 90 } });

  await page.locator('#r-go').click();
  await end(page, true);
  await expect(page.locator('.result-spoils')).toContainText('+20 Tomes');
  await expect(page.locator('.result-spoils')).toContainText('−80 Embers');
  expect(await kept(page)).toMatchObject({ tomes: 20, run: null, embers: { held: 10 } });

  // With too few left, the page says when they return.
  await expect(page.locator('#r-go')).toHaveText('Resource Stages');
  await page.locator('#r-go').click();
  await expect(page.locator('#s-embers')).toHaveText(/^10\s*\/ 720\s*40 in 3 hours$/);
  await page.locator('#s-embers').click();
  await expect(page.getByRole('dialog', { name: 'Embers' })).toContainText('10 of 720');
  await page.keyboard.press('Escape');
  await expect(page.locator('#s-embers')).toBeFocused();
});

test('Enter on the Embers purse opens Embers and sets out nowhere', async ({ page }) => {
  await withSave(page, {});
  await page.locator('#t-go').click();
  await page.locator('#s-embers').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Embers' })).toBeVisible();
  await expect(page.locator('#s-confirm')).toHaveCount(1);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.screen)).toBe('modes');
});

test('a hero short of Tomes leads to the road that pays them, and back', async ({ page }) => {
  await withSave(page, {});
  await page.locator('#t-heroes').click();
  await page.locator('[data-get]').click();
  await expect(page.locator('[data-road="stacks"]')).toHaveClass(/\bon\b/);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-get]')).toBeVisible();
});

test('Ember Roads fits every screen', async ({ page }) => {
  await withSave(page, { clearedActs: [1, 2, 3] });
  for (const [width, height] of [[1280, 720], [844, 390], [667, 375], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.__OPALESCENT_ENGINE__.openRoads());
    const out = await page.locator('.roads-page button').evaluateAll((buttons) => buttons.filter((b) => {
      const r = b.getBoundingClientRect();
      return r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1;
    }).map((b) => b.textContent));
    expect(out, `${width}x${height}`).toEqual([]);
    await page.evaluate(() => window.__OPALESCENT_ENGINE__.returnToTitle());
  }
});

test('three teams keep themselves and follow the player to Weekly Trials', async ({ page }) => {
  await withSave(page, { clearedActs: [1, 2, 3], ownedHeroes: ['hero_duelist', 'hero_crimson', 'hero_bodyguard', 'hero_flora'] });
  await page.locator('#t-go').click();
  await page.locator('.offer[data-id="roads"]').click();
  const seat = page.locator('[data-seat="0"]');
  const first = await seat.locator('b').textContent();
  await page.locator('[data-team="1"]').click();
  await expect(page.locator('[data-team="1"]')).toBeFocused();
  await seat.click();
  await page.getByRole('dialog').getByRole('button', { name: /Flora/ }).click();
  await expect(seat).toContainText('Flora');
  await page.locator('[data-team="0"]').click();
  await expect(seat).toContainText(first!);
  await page.locator('[data-team="1"]').click();
  await expect(seat).toContainText('Flora');

  expect((await kept(page)).teams).toMatchObject({ roads: 1 });

  await page.keyboard.press('Escape');
  await page.locator('.offer[data-id="sanctum"]').click();
  await expect(page.locator('.roads-medals')).toContainText('Gold within 5 rounds');
  await page.locator('[data-team="1"]').click();
  await expect(seat).toContainText('Flora');
});
