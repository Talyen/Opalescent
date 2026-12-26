import { expect, open, state, test } from './fixtures';

test('choosing an offering at a Camp and pressing on reaches the next fork', async ({ page }) => {
  await open(page, '?camp=1');
  await expect(page.locator('.shrine .offer')).toHaveCount(3);
  await expect(page.locator('.shrine .offer.sel')).toHaveAttribute('data-id', 'brazier');
  // Every choice says what it does before any is chosen.
  await expect(page.locator('.offer .tip-line')).toHaveText(['Heroes restore 3 Health and 3 Sanity', 'Heroes restore 40% Health', 'End the run and keep what you have found']);

  const rations = page.locator('.shrine .offer[data-id="rations"]');
  await rations.click();
  await expect(rations).toHaveClass(/\bsel\b/);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.choiceResult)).toBeNull();

  await page.locator('#s-confirm').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Rations Shared');
  await page.locator('#s-go').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Act I');
  await expect(page.locator('.shrine .offer')).toHaveCount(2);
});

test('a fork leads straight into its stop', async ({ page }) => {
  await open(page, '?route=1');
  await expect(page.locator('.shrine .offer')).toHaveCount(2);
  // Act I: the skirmish, four forks not yet chosen, the boss and its Camp.
  await expect(page.locator('.path-marks i')).toHaveCount(7);
  await expect(page.locator('.path-marks i.unknown')).toHaveCount(4);
  const elite = await page.locator('.offer.sel').getAttribute('data-id') === 'elite';
  if (elite) await expect(page.getByRole('tooltip')).toContainText('lose 1 Sanity');
  await page.locator('#s-confirm').click();
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.screen !== 'route');
  const s = await state(page);
  expect(s.sanity).toEqual(elite ? [9, 8, 9] : [10, 9, 10]);
  expect(s.stop).toBe(2);
});

test('an event’s choices hold still while its description changes', async ({ page }) => {
  await open(page, '?event=1');
  const leave = page.locator('.offer[data-id="leave"]');
  // Hovering waits for the choices to finish arriving.
  await page.locator('.offer').first().hover();
  const before = (await leave.boundingBox())!.y;
  await leave.hover();
  await expect(leave).toHaveAttribute('aria-pressed', 'true');
  expect((await leave.boundingBox())!.y).toBeCloseTo(before, 0);
});

test('an event offers two ways to pay beside leaving it be', async ({ page }) => {
  await open(page, '?event=1');
  await expect(page.locator('.shrine .offer')).toHaveCount(3);
  await page.locator('.offer[data-id="leave"]').click();
  await page.locator('#s-confirm').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Passed By');
  await page.locator('#s-go').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Act I');
});

test('claiming a curio keeps it for the run', async ({ page }) => {
  await open(page, '?battle=1');
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.jumpTo('curio'));
  await expect(page.locator('.shrine-cap h2')).toHaveText('Claim a Curio');
  await expect(page.locator('.shrine .offer')).toHaveCount(3);
  // The road belongs to forks alone.
  await expect(page.locator('.path-marks')).toHaveCount(0);
  await expect(page.locator('#s-confirm')).toHaveText('Claim');
  await page.locator('#s-confirm').click();
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.curios.length)).toBe(1);
  await page.locator('#s-go').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Act I');
});

test('arrows move between offerings, and Enter retreats and descends again without casting', async ({ page }) => {
  await open(page, '?camp=1');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.shrine .offer.sel')).toHaveAttribute('data-id', 'rations');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.shrine .offer.sel')).toHaveAttribute('data-id', 'retreat');

  await page.keyboard.press('Enter');
  await expect(page.locator('.result-center > b')).toHaveText('Retreat');
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Starting Hero');
  expect((await state(page)).busy).toBe(false);
});

test('a party with nothing to restore presses on from Camp, and only goes home when asked', async ({ page }) => {
  await open(page, '?battle=1');
  await page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    for (const h of e.heroes) Object.assign(h, { currentHP: h.maxHP, sanity: 10 });
    e.jumpTo('camp');
  });
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'brazier');
  await expect(page.locator('#s-confirm')).toHaveText('Press On');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#s-confirm')).toHaveText('Retreat');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.screen === 'route');
});

test('a mouse at rest where the road home appears does not choose it', async ({ page }) => {
  await open(page, '?camp=1');
  const road = (await page.locator('.offer[data-id="retreat"]').boundingBox())!;
  const at = { x: road.x + road.width / 2, y: road.y + road.height / 2 };
  await page.goto('./?battle=1');
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__?.screen === 'battle');
  await page.mouse.move(at.x, at.y);
  await page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    e.heroes[0].sanity = 5;
    e.jumpTo('camp');
  });
  await page.waitForTimeout(800);
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'brazier');
  await page.mouse.move(at.x + 4, at.y);
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'retreat');
  // The stops on a result name themselves in small type, not the title's.
  await page.locator('#s-confirm').click();
  await page.locator('.result-path .path-marks i').first().hover();
  expect(await page.locator('.result-path .mark-tip').first().evaluate((tip) => parseFloat(getComputedStyle(tip).fontSize))).toBeLessThan(24);
});

test('Rations preview matches revival and the chosen card persists', async ({ page }) => {
  await open(page, '?battle=1');
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.heroes[1].currentHP = 0;
    engine.jumpTo('camp');
  });
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'rations');
  const fallen = page.locator('.shrine-hero').nth(1);
  await fallen.hover();
  await expect(fallen.locator('.condition')).toContainText('Fallen');
  const preview = await fallen.locator('.recovery').evaluate((bar: HTMLElement) => bar.style.width);
  await page.keyboard.press('Enter');
  await expect(page.locator('.offer-result')).toHaveAttribute('data-id', 'rations');
  expect(await fallen.locator('.bar i').first().evaluate((bar: HTMLElement) => bar.style.width)).toBe(preview);
});

test('hover selects one item and moves its tooltip without committing', async ({ page }) => {
  await open(page, '?spoils=1');
  const scene = page.locator('.shrine .key');
  const initial = await scene.getAttribute('src');
  // The party has lost only Sanity, so Smelling Salts is the recovery offered.
  const salts = page.locator('.offer[data-id="salts"]');
  await page.locator('.offer[data-id="form"]').hover();
  await expect(salts).toHaveAttribute('aria-pressed', 'false');
  await salts.hover();
  await expect(salts).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('tooltip')).toContainText('4 Sanity');
  await expect(page.locator('#s-confirm')).toHaveText('Loot');
  await page.mouse.move(5, 5);
  await expect(salts).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(scene).toHaveAttribute('src', initial!);
  expect((await state(page)).sanity).toEqual([10, 10, 10]);
  await expect(page.locator('.offer-face')).toHaveCount(1);
  await expect(page.locator('.offer-result')).toHaveAttribute('data-id', 'salts');
  await expect(page.locator('.detail')).toContainText('regained 1 Sanity');
});

test.describe('touch choices', () => {
  test.use({ hasTouch: true });

  test('taps inspect and only the action commits, even after resizing', async ({ page }) => {
    await open(page, '?camp=1');
    const crown = page.locator('.offer[data-id="retreat"]');
    for (const [width, height] of [[844, 390], [568, 320], [1280, 720]]) {
      await page.setViewportSize({ width, height });
      await crown.tap();
      const words = (await crown.locator('.offer-text').boundingBox())!;
      const action = (await page.locator('#s-confirm').boundingBox())!;
      expect(words.x).toBeGreaterThanOrEqual(0);
      expect(words.x + words.width).toBeLessThanOrEqual(width);
      expect(words.y + words.height).toBeLessThanOrEqual(action.y);
      expect(action.y + action.height).toBeLessThanOrEqual(height);
      // The way out lies on the right of the painting, clear of the other choices and of the party.
      const road = (await crown.boundingBox())!;
      expect(road.x).toBeGreaterThan(width / 2);
      for (const id of ['brazier', 'rations']) {
        const other = (await page.locator(`.offer[data-id="${id}"] .offer-text`).boundingBox())!;
        expect(other.x + other.width).toBeLessThanOrEqual(words.x);
      }
      for (const hero of await page.locator('.shrine-hero').all()) await expect(hero).toBeInViewport({ ratio: 0.999 });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('#rotate')).toBeVisible();
    await page.keyboard.press('Enter');
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(crown).toHaveAttribute('aria-pressed', 'true');
    await page.locator('.offer[data-id="brazier"]').tap();
    await page.locator('#s-confirm').tap();
    await expect(page.locator('.offer-result')).toHaveAttribute('data-id', 'brazier');
    await expect(page.locator('.shrine-cap h2')).toBeInViewport({ ratio: 0.999 });
    await expect(page.locator('#s-go')).toBeInViewport({ ratio: 0.999 });
  });
});

test('party inspection shows only current values and preserves the selection', async ({ page }) => {
  await open(page, '?camp=1');
  await page.keyboard.press('ArrowRight');
  const crimson = page.locator('.shrine-hero').nth(1);
  await crimson.hover();
  await expect(crimson.locator('.condition')).toContainText('Sanity 4/10');
  await expect(crimson.locator('.condition')).not.toContainText('→');
  await expect(page.locator('.shrine-cap h2')).toBeVisible();
  await page.mouse.move(10, 10);
  await expect(page.locator('.shrine-cap h2')).toBeVisible();
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.choiceResult)).toBe('Rations Shared');
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes[1].sanity)).toBe(4);
});

test('Field Dressing discloses a full party and reports only actual gains', async ({ page }) => {
  await open(page, '?battle=1');
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    // A recovery nobody needs is no longer drawn, so the page is handed one.
    engine.jumpTo('spoils');
    engine.rewardOffers = ['dressing', ...engine.rewardOffers.filter((id) => id !== 'dressing')];
    (engine as unknown as { emit(): void }).emit();
  });
  await page.locator('[data-id="dressing"]').hover();
  await expect(page.locator('.detail .offer-name')).toHaveText('Field Dressing');
  await expect(page.locator('.offer .offer-name')).toHaveCount(0);
  await expect(page.locator('.detail')).toContainText('Health is full');
  await expect(page.locator('.offer.sel .offer-face')).toHaveCSS('filter', /grayscale/);
  await expect(page.locator('#s-confirm')).toBeDisabled();
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.takenOffer)).toBeNull();
  await open(page, '?battle=1&seed=9');
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.heroes[0].currentHP = 0;
    engine.heroes[1].currentHP = 9;
    engine.jumpTo('spoils');
  });
  await page.locator('[data-id="dressing"]').click();
  await page.locator('#s-confirm').click();
  await expect(page.locator('.detail')).toContainText('Oriel revived with 5 Health');
  await expect(page.locator('.detail')).toContainText('Vespera regained 2 Health');
  await expect(page.locator('.detail')).not.toContainText('Rook');
});

test('a fully recovered party is offered only second forms', async ({ page }) => {
  // No recovery can help a full party. A second form can.
  await open(page, '?battle=1');
  await page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    for (const h of e.heroes) h.sanity = 10;
    e.jumpTo('spoils');
  });
  await expect(page.locator('.offer')).toHaveCount(2);
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'form');
  await expect(page.locator('#s-confirm')).toHaveText('Learn');
  await page.keyboard.press('Enter');
  await expect(page.locator('.detail')).toContainText('for this run');
  await page.locator('#s-go').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Act I');
  expect((await state(page)).screen).toBe('route');
});
