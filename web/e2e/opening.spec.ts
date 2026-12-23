import { expect, open, test } from './fixtures';

const seen = () => JSON.parse(localStorage.getItem('opalescent_save_v1') ?? '{}').opening;

test('a new player’s first Play tells the story and ends on their first cut', async ({ page }) => {
  await open(page, '', { opening: true });
  await page.locator('#t-go').click();
  const story = page.locator('.opening-story');
  await expect(story).toContainText('One opal lit the whole world.');
  for (const words of ['Then it broke', 'Its keepers', 'You woke', 'The splinter cuts the dark.']) {
    await page.waitForTimeout(400);
    await page.keyboard.press('Enter');
    await expect(page.locator('.story-words')).toContainText(words);
  }
  await expect(story).toHaveClass(/gathering/);
  await page.mouse.move(400, 450);
  await page.mouse.down();
  await page.mouse.move(850, 250, { steps: 4 });
  await page.mouse.up();
  await expect(story.getByRole('heading', { name: 'Vespera' })).toBeVisible();
  await expect(page.locator('#story-next')).toBeFocused();
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
  expect(await page.evaluate(seen)).toBe(true);

  // Only once.
  await open(page, '', { opening: true });
  await page.locator('#t-go').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
});

test('the opening can be skipped, and watched again from Settings without starting a run', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '', { opening: true });
  await page.locator('#t-go').click();
  await expect(page.locator('.opening-story')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
  await open(page);
  await page.locator('#t-settings').click();
  await page.locator('[data-tab="progress"]').click();
  await page.getByRole('button', { name: 'Watch' }).click();
  await expect(page.locator('.opening-story')).toBeVisible();
  await page.locator('#story-skip').click();
  await expect(page.locator('.opening-story')).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
});
