import { expect, open, test, waitForPlayerTurn } from './fixtures';

test('Today’s Road waits beside the Descent, keeps its own run and pays its first win', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('opalescent_save_v1')) localStorage.setItem('opalescent_save_v1', JSON.stringify({ clearedActs: [1], achievements: ['first_run', 'act_1'] }));
  });
  await open(page);
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Road');
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'descent');
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Morrow Leads');
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.returnToTitle());

  await page.locator('#t-go').click();
  await expect(page.locator('#s-confirm')).toHaveText('Continue');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#offer-detail')).toContainText('First win today: 5 Tomes and 10 Crests');
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Today’s Road');
  await page.locator('.offer').first().click();
  await page.locator('#s-confirm').click();
  const party = await page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes.map((h) => h.id));
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.returnToTitle());

  // Both runs wait, and the one played last comes first.
  await page.reload();
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__?.screen === 'title');
  await page.locator('#t-go').click();
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'daily');
  await expect(page.locator('#s-confirm')).toHaveText('Continue');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.daily !== null);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes.map((h) => h.id))).toEqual(party);

  await page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    e.stats.totalRounds = 20;
    e.jumpTo('boss');
    e.endBattle(true);
  });
  await expect(page.locator('.result-path')).toContainText('Won in 21 rounds');
  // Its prize waits on Goals.
  await page.locator('#r-goals').click();
  await page.locator('[data-goals="daily"]').click();
  const prize = page.locator('.goal-rows li', { hasText: 'Win Today’s Road' });
  await expect(prize).toContainText('10');
  await prize.locator('.goal-claim').click();
  await expect(prize.locator('.goal-check')).toBeVisible();
  await page.locator('#h-title').click();
  await page.locator('#t-go').click();
  await expect(page.locator('#offer-detail')).toContainText('Won in 21 rounds today');
  await page.locator('.offer[data-id="descent"]').click();
  await expect(page.locator('#s-confirm')).toHaveText('Continue');
});

test('a daily run resumed from Goals after a result pays its own reward', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('opalescent_save_v1')) localStorage.setItem('opalescent_save_v1', JSON.stringify({ opening: true, ending: true, clearedActs: [1], achievements: ['first_run', 'act_1'] }));
  });
  await open(page);

  // Today's Road waits in a battle.
  await page.keyboard.press('Enter');
  await page.locator('.offer[data-id="daily"]').click();
  await page.locator('#s-confirm').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Today’s Road');
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.jumpTo('boss'));
  await waitForPlayerTurn(page);
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.returnToTitle());

  // Another run ends first, and Goals leads straight back into that battle.
  await page.locator('#t-go').click();
  await page.locator('.offer[data-id="descent"]').click();
  await page.locator('#s-confirm').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
  await page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    e.startWithParty('battle');
    e.endBattle(false);
  });
  await expect(page.locator('.result-center > b')).toHaveText('Defeat');
  await page.locator('#r-goals').click();
  await page.locator('[data-goals="daily"]').click();
  await page.locator('[data-way="road"]').click();
  await waitForPlayerTurn(page);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.daily)).not.toBeNull();

  await page.evaluate(() => window.__OPALESCENT_ENGINE__.endBattle(true));
  await expect(page.locator('.result-path')).toContainText('Won in');
  const save = await page.evaluate(() => JSON.parse(localStorage.opalescent_save_v1));
  expect(save.runs.map((r: { outcome: string }) => r.outcome)).toEqual(['victory', 'defeat']);
  expect(save.claims.ready.map((c: { id: string }) => c.id)).toContain('road');
});
