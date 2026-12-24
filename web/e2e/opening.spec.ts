import { expect, open, test } from './fixtures';

const seen = () => JSON.parse(localStorage.getItem('opalescent_save_v1') ?? '{}').opening;

test('a new player’s first Play tells the story and ends on their first cut', async ({ page }) => {
  await open(page, '', { opening: true });
  await page.locator('#t-go').click();
  const story = page.locator('.opening-story');
  await expect(story).toContainText('One opal lit the whole world.');
  for (const words of ['Then it broke', 'Its keepers', 'You woke']) {
    await page.waitForTimeout(400);
    await page.keyboard.press('Enter');
    await expect(page.locator('.story-words')).toContainText(words);
  }
  // The story waits for the player to say who woke. A press anywhere else says nothing.
  const [her, him] = [page.locator('[data-look="woman"]'), page.locator('[data-look="man"]')];
  await expect(her).toBeFocused();
  await page.waitForTimeout(400);
  await page.mouse.click(60, 60);
  await expect(page.locator('#story-next')).toBeHidden();
  await him.click();
  await expect(page.locator('.story-words')).toContainText('The splinter cuts the dark.');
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
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'hero_morrow');
  await expect(page.locator('.offer.sel img').first()).toHaveAttribute('src', /hero_morrow_man/);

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

test('the look can be changed on Heroes, and stays changed', async ({ page }) => {
  await open(page);
  await page.locator('#t-heroes').click();
  const portrait = page.locator('.hub-hero[data-hero="hero_morrow"] img');
  await expect(portrait).toHaveAttribute('src', /hero_morrow\.webp/);
  await page.getByRole('button', { name: 'Change Look' }).click();
  await expect(portrait).toHaveAttribute('src', /hero_morrow_man/);
  await expect(page.getByRole('button', { name: 'Change Look' })).toBeFocused();
  await page.locator('.hub-hero[data-hero="hero_flora"]').click();
  await expect(page.getByRole('button', { name: 'Change Look' })).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  await page.reload();
  await page.locator('#t-heroes').click();
  await expect(portrait).toHaveAttribute('src', /hero_morrow_man/);
});

test('Go on Goals opens a new game with its story, and leads to a run while Today’s Road is closed', async ({ page }) => {
  await open(page, '', { opening: true });
  await page.locator('#t-goals').click();
  await page.locator('[data-way="battle"]').click();
  await expect(page.locator('.opening-story')).toBeVisible();
  await page.locator('#story-skip').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');

  await page.evaluate(() => {
    const taken = ['battle', 'level', 'weapon', 'summon', 'charm', 'form'].map((id) => `step:${id}`);
    localStorage.setItem('opalescent_save_v1', JSON.stringify({ opening: true, claims: { ready: [], taken } }));
  });
  await open(page, '', { opening: true });
  await page.locator('#t-goals').click();
  await page.locator('[data-way="road"]').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
});

test('the first full win tells the ending once, then shows its result', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    if (!localStorage.getItem('opalescent_save_v1')) localStorage.setItem('opalescent_save_v1', '{"opening":true}');
  });
  const win = async () => {
    await open(page, '?boss=1');
    await page.evaluate(() => window.__OPALESCENT_ENGINE__.endBattle(true));
    await expect(page.locator('.result.win')).toBeAttached();
  };
  await win();
  const story = page.locator('.opening-story');
  await expect(story).toContainText('The Seraph falls');
  for (const words of ['Beneath the gold', 'You set your splinter', 'The Champion’s sword']) {
    await page.waitForTimeout(400);
    await page.keyboard.press('Enter');
    await expect(story).toContainText(words);
  }
  await expect(story.getByRole('heading', { name: 'Morrow' })).toBeVisible();
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await expect(story).toHaveCount(0);
  await expect(page.locator('#r-go')).toBeVisible();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('#r-report').click();
  await expect(page.locator('#r-report')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('What was confusing?');

  await win();
  await expect(story).toHaveCount(0);
});
