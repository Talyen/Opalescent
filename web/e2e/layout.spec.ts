import { expect, open, test, unitPoint, state } from './fixtures';

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 1600, height: 900 },
  { width: 1600, height: 720 },
  { width: 900, height: 700 }
]) {
  test(`HUD stays on screen and taps still target at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    // Include the wide wolf whose resting silhouette already reaches the central gap.
    await open(page, '?battle=1&seed=7');

    for (const sel of ['.rail', '.card-row', '.util']) {
      const b = (await page.locator(sel).boundingBox())!;
      expect(b, sel).not.toBeNull();
      expect(b.x, sel).toBeGreaterThanOrEqual(0);
      expect(b.y, sel).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, sel).toBeLessThanOrEqual(viewport.width);
      expect(b.y + b.height, sel).toBeLessThanOrEqual(viewport.height);
    }

    for (const selector of ['.action-bar', '.card-row', '.card.skill']) {
      const box = (await page.locator(selector).boundingBox())!;
      expect(Math.abs(box.x + box.width / 2 - viewport.width / 2), selector).toBeLessThan(1);
    }

    const canvas = (await page.locator('#stage-host canvas').boundingBox())!;
    expect(Math.round(canvas.width)).toBe(viewport.width);
    expect(Math.round(canvas.height)).toBe(viewport.height);

    const positions = await page.evaluate(() => window.__OPALESCENT_ENGINE__.allUnits.map(unit =>
      window.__OPALESCENT_STAGE__.unitAnchor(unit.id)!.x));
    for (const [i, x] of positions.entries()) expect(x).toBeCloseTo([17, 40, 63, 97, 120, 143][i] * viewport.width / 160, 1);

    const foe = (await state(page)).enemies[1];
    const p = await unitPoint(page, foe);
    await page.mouse.click(p.x, p.y);
    expect((await state(page)).target).toBe(foe);
  });
}

test('resizing mid-battle keeps hit areas aligned', async ({ page }) => {
  await open(page, '?battle=1');
  await page.setViewportSize({ width: 1600, height: 720 });
  const outer = (await state(page)).enemies[2];
  expect((await unitPoint(page, outer)).x).toBeCloseTo(1430, 1);
  await page.setViewportSize({ width: 1024, height: 640 });
  const p = await unitPoint(page, outer);
  expect(p.x).toBeCloseTo(915.2, 1);
  // The elite can cover the centre of the flank. Tap its exposed outer shoulder.
  await page.mouse.click(p.x + 24, p.y);
  expect((await state(page)).target).toBe(outer);
});

test('the formation stays put across targeting and turns with wide enemies', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  const formation = () => page.evaluate(() => {
    const stage = window.__OPALESCENT_STAGE__;
    return window.__OPALESCENT_ENGINE__.allUnits.map(unit => {
      const actor = stage.actor(unit.id)!;
      return [unit.id, actor.targetX, actor.targetY, actor.targetScale, actor.isForeground];
    });
  });
  const initial = await formation();
  await page.keyboard.press('ArrowRight');
  expect(await formation()).toEqual(initial);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.activeHero?.id === 'hero_crimson' &&
    window.__OPALESCENT_ENGINE__.isPlayerTurn);
  expect(await formation()).toEqual(initial);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.activeHero?.id === 'hero_bodyguard' &&
    window.__OPALESCENT_ENGINE__.isPlayerTurn);
  expect(await formation()).toEqual(initial);
});

test('narrow desktop HUD, edge ability tips and profiles stay reachable through rotation', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  for (const [width, height] of [[390, 844], [320, 568], [640, 320]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() =>
      document.querySelector('.rail')!.getBoundingClientRect().right <
      document.querySelector('.util')!.getBoundingClientRect().left
    )).toBe(true);
    await expect(page.locator('#rotate')).toBeHidden();
    await page.keyboard.press('3');
    await expect(page.locator('.card-tip.on')).toBeInViewport({ ratio: 0.999 });
    await page.keyboard.press('p');
    for (let i = 0; i < 6; i++) {
      // The painting sets the width, so measure once it has arrived.
      await page.locator('.profile-figure').evaluate((img: HTMLImageElement) => img.decode());
      await expect(page.locator('.profile')).toBeInViewport({ ratio: 0.999 });
      await expect(page.locator('.profile-browse button').last()).toBeInViewport({ ratio: 0.999 });
      await page.keyboard.press('ArrowRight');
    }
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});

test('a mouse choice clears the previous keyboard highlight', async ({ page }) => {
  await open(page, '?shrine=1');
  await page.keyboard.press('ArrowLeft');
  await page.locator('.offer').first().hover();
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'brazier');
  await expect(page.locator('.offer:not(.sel):focus-visible')).toHaveCount(0);
});

test('muting with M cancels a pending abandon', async ({ page }) => {
  await open(page, '?battle=1');
  await page.keyboard.press('Escape');
  await page.locator('#m-abandon').click();
  await expect(page.locator('#m-abandon')).toHaveText('Abandon as a defeat?');
  await page.keyboard.press('m');
  await expect(page.locator('#m-abandon')).toHaveText('Abandon Run');
});

test('every choice keeps its words clear of the action button and the party', async ({ page }) => {
  for (const query of ['?route=1&seed=1', '?route=1&seed=2', '?route=1&seed=3', '?event=1', '?camp=1', '?spoils=1']) {
    await open(page, query);
    for (const card of await page.locator('.offer').all()) {
      await card.hover();
      const gap = () => page.evaluate(() => Math.min(...['#s-confirm', '.shrine-hero img'].map((below) => document.querySelector(below)!.getBoundingClientRect().top)) -
        document.querySelector('.offer.sel .offer-text')!.getBoundingClientRect().bottom);
      await expect.poll(gap, query).toBeGreaterThanOrEqual(0);
    }
  }
});

test('a tall window shows every choice whole, with its words, above the party and the action', async ({ page }) => {
  for (const query of ['?route=1&seed=1', '?event=1', '?camp=1', '?spoils=1']) {
    await open(page, query);
    for (const [width, height] of [[500, 900], [844, 700], [900, 1200]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.evaluate(() => {
        const floor = Math.min(...['#s-confirm', '.shrine-hero img'].map((below) => document.querySelector(below)!.getBoundingClientRect().top));
        return [...document.querySelectorAll('.offer')].flatMap((offer) => {
          const card = offer.getBoundingClientRect();
          const words = offer.querySelector('.offer-text')!.getBoundingClientRect();
          const whole = card.left >= 0 && card.right <= innerWidth && card.bottom <= floor;
          return whole && words.height > 0 && words.top >= card.top && words.bottom <= card.bottom && words.right <= card.right ? [] : [offer.getAttribute('aria-label')];
        });
      }), `${query} ${width}x${height}`).toEqual([]);
    }
  }
});

test('Pause shows how the party stands', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  await page.evaluate(() => { window.__OPALESCENT_ENGINE__.heroes[0].currentHP = 5; });
  await page.keyboard.press('Escape');
  const { name, max } = await page.evaluate(() => { const [h] = window.__OPALESCENT_ENGINE__.heroes; return { name: h.name, max: h.maxHP }; });
  await expect(page.locator('.pause-party li').first()).toContainText(name);
  await expect(page.locator('.pause-party li').first()).toContainText(`5/${max} Health`);
});

test('what spoils would change stays clear of everything else', async ({ page }) => {
  await open(page, '?spoils=1');
  await page.evaluate(() => {
    // Hurt and shaken alike, the party is offered the recovery that restores both.
    const engine = window.__OPALESCENT_ENGINE__;
    for (const h of engine.heroes) { h.currentHP -= 4; h.sanity = 7; }
    engine.jumpTo('spoils');
  });
  await page.locator('.offer[data-id="tonic"]').click();
  for (const [width, height] of [[1280, 720], [1366, 600], [1024, 768], [844, 700]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() => {
      const box = (selector: string) => [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect());
      const changes = box('.shrine-hero .after i');
      const apart = (a: DOMRect, b: DOMRect) => a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
      const others = [...changes, ...box('.shrine-cap h2, .offer, #s-confirm, .shrine-hero img')];
      return changes.length === 6 && changes.every((c) => c.right <= innerWidth && c.bottom <= innerHeight && others.every((o) => o === c || apart(c, o)));
    }), `${width}x${height}`).toBe(true);
  }
});

test('a finished run copies its report', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, '?camp=1');
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.chooseCamp('retreat'));
  await page.locator('#r-title').click();
  await page.locator('#t-collections').click();
  await page.locator('[data-action="group:Runs"]').click();
  await page.locator('[data-action="report"]').click();
  await expect(page.locator('[data-action="report"]')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Opalescent: Retreat in Act I');
});

test('a middle click neither casts nor chooses', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  const before = await state(page);
  const foe = await unitPoint(page, before.target!);
  await page.mouse.click(foe.x, foe.y, { button: 'middle' });
  await page.waitForTimeout(300);
  expect(await state(page)).toEqual(before);
});

test.describe('on a phone', () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
    test(`Summon’s links and a burden’s action stay on screen at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await open(page);
      await page.locator('#t-summon').click();
      await expect(page.locator('#h-odds')).toBeInViewport({ ratio: 0.999 });
      await expect(page.locator('#h-earn')).toBeInViewport({ ratio: 0.999 });
      await page.evaluate(() => {
        const e = window.__OPALESCENT_ENGINE__;
        e.startWithParty('burden');
      });
      await expect(page.locator('#s-confirm')).toHaveText('Carry');
      await expect(page.locator('#s-confirm')).toBeInViewport({ ratio: 0.999 });
    });
  }
});
