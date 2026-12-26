import { expect, open, test, waitForPlayerTurn } from './fixtures';

test('a hero carries the sword through Act II and opens the Drowned Kings, whose first fallen enemy rises', async ({ page }) => {
  await open(page, '?camp=1');
  await page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    e.ways = { burden: true, deeps: [] };
    e.jumpTo('burden');
  });
  await expect(page.locator('.shrine-cap h2')).toHaveText('The Champion’s Sword');
  await expect(page.locator('.offer')).toHaveCount(4);
  await expect(page.locator('#s-confirm')).toBeInViewport({ ratio: 0.999 });
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Make Camp');
  await page.locator('#s-menu').click();
  await expect(page.locator('.pause-curios')).toContainText('The Champion’s Sword');
  await page.keyboard.press('Escape');

  await page.evaluate(() => { const e = window.__OPALESCENT_ENGINE__; e.act = 2; e.jumpTo('burden'); });
  await expect(page.locator('.shrine-cap h2')).toHaveText('A Road Opens');
  await page.keyboard.press('Enter');

  await page.evaluate(() => window.__OPALESCENT_ENGINE__.jumpTo('descent'));
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'known');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#offer-detail')).toContainText('The first enemy to fall each battle rises again');
  await page.keyboard.press('Enter');
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.jumpTo('battle'));
  await waitForPlayerTurn(page);
  await page.waitForFunction(() => window.__OPALESCENT_STAGE__.settledBackdrop?.includes('drowned_kings'));
  await page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    for (const enemy of e.enemies) enemy.currentHP = 1;
    e.endBattle(true);
  });
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.enemies.some((e) => e.currentHP > 1));
});

test('the lantern keeps its bearer from resting at Camp and opens the way to the Hollow Choir', async ({ page }) => {
  await open(page, '?camp=1');
  await page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    e.act = 2;
    e.deep = 'drowned_kings';
    for (const h of e.heroes) h.sanity = 5;
    e.jumpTo('burden');
  });
  await expect(page.locator('.shrine-cap h2')).toHaveText('The Witness’s Lantern');
  await expect(page.locator('#offer-detail')).toContainText('restores no Sanity at Camp');
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Make Camp');
  await expect(page.locator('#offer-detail')).toContainText('restores no Sanity');

  await page.evaluate(() => { const e = window.__OPALESCENT_ENGINE__; e.act = 3; e.jumpTo('descent'); });
  await expect(page.locator('.offer')).toHaveCount(2);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#offer-detail')).toContainText('Long battles drain Sanity from round 3, not 5');
  await page.keyboard.press('Enter');
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.jumpTo('battle'));
  await waitForPlayerTurn(page);
  await page.waitForFunction(() => window.__OPALESCENT_STAGE__.settledBackdrop?.includes('hollow_choir'));
});

test('once both roads are open, a run may leave the gate carrying both burdens', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('opalescent_save_v1', JSON.stringify({ ending: true, runsCompleted: 3, clearedActs: [1, 2, 3], deepsOpen: ['drowned_kings', 'hollow_choir'], best: { hero_duelist: { weights: ['sword'], deeps: [] } } }));
  });
  await open(page);
  await page.locator('#t-go').click();
  await page.locator('#s-confirm').click();
  await page.locator('.offer[data-id="hero_duelist"]').click();
  await expect(page.locator('.leader-best')).toContainText('Best win');
  await page.locator('#s-confirm').click();
  await page.locator('#s-go').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('At the Gate');
  await expect(page.locator('.offer')).toHaveCount(4);
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'refuse');
  await page.locator('.offer[data-id="both"]').click();
  await page.locator('#s-confirm').click();
  await waitForPlayerTurn(page);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.weights)).toEqual(['sword', 'lantern']);
});
