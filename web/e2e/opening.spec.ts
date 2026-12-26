import { expect, open, test } from './fixtures';

const seen = () => JSON.parse(localStorage.getItem('opalescent_save_v1') ?? '{}').opening;

test('first Play tells the opening story, applies the chosen look and only plays once', async ({ page }) => {
  await open(page, '', { opening: true, defaultSettings: true });
  await page.locator('#t-go').click();
  const story = page.locator('.opening-story');
  await expect(story).toContainText('One opal lit the whole world.');
  for (const words of ['Then it broke', 'Its keepers', 'You woke']) {
    await page.waitForTimeout(400);
    await page.keyboard.press('Enter');
    await expect(page.locator('.story-words')).toContainText(words);
  }
  // The choice ignores a press that comes too soon after the page turns.
  await page.waitForTimeout(400);
  await page.locator('[data-look="man"]').click();
  await expect(story).toHaveClass(/gathering/);
  await page.mouse.move(400, 450);
  await page.mouse.down();
  await page.mouse.move(850, 250, { steps: 4 });
  await page.mouse.up();
  await expect(story.getByRole('heading', { name: 'Vespera' })).toBeVisible();
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
  expect(await page.evaluate(seen)).toBe(true);
  await expect(page.locator('.offer.sel img').first()).toHaveAttribute('src', /hero_morrow_man/);

  await open(page, '', { opening: true });
  await page.locator('#t-go').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
});

test('the opening can be skipped and rewatched, and the first full win shows the ending once', async ({ page }) => {
  await open(page, '', { opening: true });
  await page.locator('#t-go').click();
  await expect(page.locator('.opening-story')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');

  await open(page, '?boss=1');
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('opalescent_save_v1') ?? '{}');
    delete save.ending;
    localStorage.setItem('opalescent_save_v1', JSON.stringify(save));
    window.__OPALESCENT_ENGINE__.endBattle(true);
  });
  const story = page.locator('.opening-story');
  await expect(story).toContainText('The Seraph falls');
  await page.locator('#story-skip').click();
  await expect(story).toHaveCount(0);
  await expect(page.locator('#r-go')).toBeVisible();

  await open(page, '?boss=1');
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.endBattle(true));
  await expect(page.locator('.result.win')).toBeAttached();
  await expect(story).toHaveCount(0);
});
