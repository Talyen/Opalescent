import type { Page } from '@playwright/test';
import { expect, open, test } from './fixtures';

async function section(page: Page, tab: string, name = '') {
  await page.locator(`[data-action="group:${tab}"]`).click();
  if (name) await page.locator(`[data-action="tab:${name}"]`).click();
}

test('Collections respects locks, cross-links, animation, replay and gallery zoom', async ({ page }) => {
  await open(page, '', { defaultSettings: true });
  await page.locator('#t-collections').click();
  const tiles = page.locator('.tile');
  await expect(tiles).toHaveCount(9);
  await expect(page.locator('.filters')).toContainText('5 of 9 unlocked');
  await expect(page.locator('[data-action=dev], .qa-open, .qa-panel')).toHaveCount(0);

  await expect(page.getByLabel('Sort')).toHaveCount(0);
  await page.locator('[data-action=filters]').click();
  await page.getByLabel('Filter').selectOption('Locked');
  await expect(tiles).toHaveCount(4);
  await page.getByLabel('Sort').selectOption('Name');
  await tiles.first().click();
  await expect(page.locator('h2')).toContainText('Melanthe');
  await expect(page.locator('.exhibit .grayscale')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByLabel('Filter').selectOption('All');
  await tiles.filter({ hasText: 'Oriel' }).click();
  await expect(page.locator('.exhibit canvas')).toBeVisible();
  await page.locator('[data-action=motion]').click();
  await expect(page.locator('.exhibit img')).toBeVisible();
  await page.locator('[data-action="entry:duelist_ult"]').click();
  await page.getByText('Replay', { exact: true }).click();
  await expect(page.locator('.ult .nm')).toHaveText('Sever');
  await page.locator('[data-action=cut]').click();
  await page.keyboard.press('=');
  await expect(page.locator('.art-plane')).toHaveCSS('transform', /matrix\(1.5/);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.locator('[data-action=hub]').click();
  await expect(page.locator('.hub-detail-title h3')).toHaveText('Oriel');
});

test('discoveries, Keywords and finished runs appear in Collections', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  const foe = await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    const name = engine.enemies[0].name;
    engine.stats.battlesWon = 2;
    engine.screen = 'camp';
    engine.abandonRun();
    return name;
  });
  await page.locator('#r-title').click();
  await page.locator('#t-collections').click();

  await section(page, 'World', 'Keywords');
  await expect(page.locator('.glossary')).toContainText('Resolve brings their Virtue or their Affliction');

  await section(page, 'World', 'Enemies');
  await page.locator('[data-action=filters]').click();
  await page.getByLabel('Filter').selectOption('Unlocked');
  await page.locator('.tile').filter({ hasText: foe }).first().click();
  await expect(page.locator('article')).toContainText('Encountered');
  await page.keyboard.press('Escape');

  await section(page, 'Runs');
  await expect(page.locator('.runs li')).toHaveCount(1);
  await expect(page.locator('.runs li')).toContainText('2 battles won');
  const member = page.locator('.run-party button').first();
  const name = await member.locator('img').getAttribute('alt');
  await member.click();
  await expect(page.locator('article')).toContainText(name!);
  await page.keyboard.press('Escape');
  await expect(member).toBeFocused();
});
