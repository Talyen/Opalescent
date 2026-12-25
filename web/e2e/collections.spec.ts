import { heroMeasurements } from '../src/heroScale';
import type { Page } from '@playwright/test';
import { expect, open, test } from './fixtures';

/** Opens a section, by way of the tab that holds it. */
async function section(page: Page, tab: string, name = '') {
  await page.locator(`[data-action="group:${tab}"]`).click();
  if (name) await page.locator(`[data-action="tab:${name}"]`).click();
}

test('Collections respects locks, cross-links, animation, replay and gallery navigation', async ({ page }) => {
  await open(page);
  await page.locator('#t-collections').focus();
  await page.keyboard.press('Enter');
  const tiles = page.locator('.tile');
  await expect(tiles).toHaveCount(9);
  await expect(page.locator('.filters')).toContainText('5 / 9');
  await expect(page.locator('[data-action=dev], .qa-open, .qa-panel')).toHaveCount(0);
  await page.getByLabel('Filter').selectOption('Locked');
  await expect(tiles).toHaveCount(4);
  await page.getByLabel('Sort').selectOption('Name');
  await tiles.first().click();
  await expect(page.locator('h2')).toContainText('Melanthe');
  await expect(page.locator('.exhibit .grayscale')).toBeVisible();
  await page.locator('[data-action="entry:melanthe_ult"]').click();
  await expect(page.locator('[data-action=ultimate]')).toHaveCount(0);
  await page.keyboard.press('Escape');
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
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.art-view img')).toHaveAttribute('src', /card_duelist_ult/);
  await page.keyboard.press('=');
  await expect(page.locator('.art-plane')).toHaveCSS('transform', /matrix\(1.5/);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.locator('[data-action=hub]').click();
  await expect(page.locator('.hub-detail-title h3')).toHaveText('Oriel');
});

test('Keywords are explained in Collections, and leave the filters room on a narrow phone', async ({ page }) => {
  await open(page);
  await page.locator('#t-collections').click();
  await page.setViewportSize({ width: 667, height: 375 });
  await section(page, 'World', 'Keywords');
  await expect(page.locator('.glossary')).toContainText('Resolve brings a Virtue or an Affliction');
  await expect(page.locator('[data-action="tab:Keywords"]')).toBeFocused();
  for (const [tab, name] of [['World', 'Events'], ['Heroes', 'Abilities']]) {
    await section(page, tab, name);
    await expect(page.getByLabel('Sort')).toBeInViewport({ ratio: 0.999 });
  }
});

test('discoveries persist through reload, with scrollable artwork on short screens', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  // Let this encounter finish loading its idles before navigating away.
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.allUnits.every(unit =>
    (window.__OPALESCENT_STAGE__.actor(unit.id)?.inspectMotion().frame ?? -1) >= 0));
  const foe = await page.evaluate(() => window.__OPALESCENT_ENGINE__.enemies[0].name);
  await page.setViewportSize({ width: 812, height: 375 });
  await open(page);
  await page.locator('#t-collections').click();
  for (const [tab, name] of [['Heroes', 'Equipment'], ['Heroes', 'Abilities'], ['Curios'], ['World', 'Events'], ['World', 'Locations'], ['World', 'Enemies']]) {
    await section(page, tab, name);
    const tiles = page.locator('.tile');
    expect(await tiles.count()).toBeGreaterThan(1);
    await tiles.last().click();
    await expect(page.locator('article h2')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tiles.last()).toBeInViewport();
  }
  await page.getByLabel('Filter').selectOption('Unlocked');
  await page.locator('.tile').filter({ hasText: foe }).first().click();
  await expect(page.locator('article')).toContainText('Encountered');
  await expect(page.locator('article')).toContainText(', defeated 0');
  await page.keyboard.press('Escape');
  await section(page, 'Artwork');
  await page.locator('.tile').first().click();
  await page.locator('.art-surface').click();
  await expect(page.locator('.art-view footer')).toBeHidden();
  await page.mouse.move(600, 180);
  await page.mouse.down();
  await page.mouse.move(190, 180);
  await page.mouse.up();
  await expect(page.locator('.art-view img')).toHaveAttribute('src', /portrait_hero_morrow/);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('#t-collections')).toBeFocused();
});

test('banner heroes animate in Collections and link to their weapon paintings', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('opalescent_save_v1', JSON.stringify({
      ownedHeroes: ['hero_ysabel', 'hero_sevra', 'hero_ondine']
    }));
  });
  await open(page);
  await page.locator('#t-collections').click();
  for (const name of ['Ysabel', 'Sevra', 'Ondine']) {
    const id = `weapon_hero_${name.toLowerCase()}`;
    await page.locator('.tile').filter({ hasText: name }).click();
    await expect(page.locator('.exhibit canvas')).toBeVisible();
    await page.locator(`[data-action="entry:${id}"]`).click();
    await expect(page.locator('.exhibit img')).toHaveAttribute('src', `assets/cards/${id}.webp`);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  }
});

test('an idle plays when its first frame is stamped before the art finished loading', async ({ page }) => {
  await page.addInitScript(() => {
    // Browsers stamp a frame with the time it began, which can precede the code that asked for it.
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = draw => request(now => draw(now - 100));
  });
  await open(page);
  await page.locator('#t-collections').click();
  await page.locator('.tile').filter({ hasText: 'Oriel' }).click();
  await expect(page.locator('.exhibit canvas')).toBeVisible();
});

test('full figures stand at their tuned height even with overhead gear', async ({ page }) => {
  await open(page);
  await page.locator('#t-collections').click();
  // Morrow is measured in both looks and shown in one.
  const figures = page.locator('.tile .hero-frame img');
  await expect(figures).toHaveCount(heroMeasurements.size - 1);
  // Tiles below the fold load once they are scrolled to.
  await figures.last().scrollIntoViewIfNeeded();
  const sizes = await figures.evaluateAll(images => Promise.all(images.map(async node => {
    const img = node as HTMLImageElement;
    await img.decode();
    return { path: img.getAttribute('src')!, width: img.naturalWidth, height: img.naturalHeight,
      displayed: img.getBoundingClientRect().height };
  })));
  const heights = sizes.map(({ path, width, height, displayed }) => {
    const size = heroMeasurements.get(path)!;
    expect([width, height], path).toEqual([size.width, size.height]);
    // Each hero is tuned by eye around one body height.
    return displayed * size.body / (height * size.optical);
  });
  expect(Math.min(...heights)).toBeGreaterThan(0);
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
});

test('a finished run joins Runs, which stays in view in a narrow window', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.stats.battlesWon = 2;
    engine.screen = 'camp';
    engine.abandonRun();
  });
  await page.locator('#r-title').click();
  await page.locator('#t-collections').click();
  await page.setViewportSize({ width: 500, height: 900 });
  await section(page, 'Runs');
  const runs = page.locator('[data-action="group:Runs"]');
  await expect(runs).toBeInViewport({ ratio: 0.999 });
  await expect(page.locator('.runs li')).toHaveCount(1);
  await expect(page.locator('.runs li')).toContainText('2 battles won');
});

test('Collections grows with a large window, as the other pages do', async ({ page }) => {
  await open(page);
  await page.locator('#t-collections').click();
  const tab = page.locator('.collections nav button').first();
  const small = (await tab.boundingBox())!.height;
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect.poll(async () => (await tab.boundingBox())!.height / small).toBeCloseTo(1.5, 1);
  const whole = (await page.locator('.collections').boundingBox())!;
  expect([Math.round(whole.width), Math.round(whole.height)]).toEqual([1920, 1080]);
});
