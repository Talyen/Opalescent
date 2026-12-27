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

test('an Ember Road takes a chosen party, pays a win and charges nothing for a loss', async ({ page }) => {
  await withSave(page, { ownedHeroes: ['hero_duelist', 'hero_crimson', 'hero_bodyguard', 'hero_flora'] });
  await page.locator('#t-go').click();
  await page.locator('.offer[data-id="roads"]').click();
  await page.locator('.tier-options summary').click();
  await expect(page.locator('[data-tier="2"]')).toBeDisabled();
  await page.locator('.tier-options summary').click();
  await page.locator('[data-times="2"]').click();
  await expect(page.locator('.roads-pay')).toContainText('+20');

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
});

test('saved teams persist across Resource Stages and Weekly Trials', async ({ page }) => {
  await withSave(page, { clearedActs: [1, 2, 3], ownedHeroes: ['hero_duelist', 'hero_crimson', 'hero_bodyguard', 'hero_flora'] });
  await page.locator('#t-go').click();
  await page.locator('.offer[data-id="roads"]').click();
  const seat = page.locator('[data-seat="0"]');
  const first = await seat.locator('b').textContent();
  await page.getByLabel('Saved team').selectOption('1');
  await seat.click();
  await page.getByRole('dialog').getByRole('button', { name: /Flora/ }).click();
  await expect(seat).toContainText('Flora');
  await page.getByLabel('Saved team').selectOption('0');
  await expect(seat).toContainText(first!);
  await page.getByLabel('Saved team').selectOption('1');
  await expect(seat).toContainText('Flora');
  expect((await kept(page)).teams).toMatchObject({ roads: 1 });

  await page.keyboard.press('Escape');
  await page.locator('.offer[data-id="sanctum"]').click();
  await page.locator('.roads-plan summary').click();
  await expect(page.locator('.roads-medals')).toBeVisible();
  await expect(page.locator('.roads-medals')).toContainText(/Gold\s+5 rounds/);
  await page.getByLabel('Saved team').selectOption('1');
  await expect(seat).toContainText('Flora');
});

test('earning Tomes from a hero returns to that hero’s upgrade', async ({ page }) => {
  await withSave(page, { ownedHeroes: ['hero_duelist', 'hero_crimson', 'hero_bodyguard', 'hero_flora'] });
  await page.locator('#t-heroes').click();
  await page.locator('.hub-hero[data-hero="hero_flora"]').click();
  await page.locator('[data-get="tomes"]').click();
  await page.locator('#r-out').click();
  await end(page, true);
  await page.locator('#r-heroes').click();
  await expect(page.locator('.hub-detail-title h3')).toHaveText('Flora');
  await expect(page.locator('#h-level')).toBeEnabled();
});
