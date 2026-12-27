import { expect, ondineWeek, open, test, waitForPlayerTurn } from './fixtures';
import { ROSTER, SUMMONABLE } from '../src/content';
import type { Page } from '@playwright/test';

/** Fixes every summon roll: high misses, low brings a hero. */
const rollSummons = (page: Page, roll: number) => page.evaluate((r) => { Math.random = () => r; }, roll);

/** Goes past the build-up of a single summon and what it brought. */
const passSummon = async (page: Page) => {
  const summoning = page.locator('.summoning');
  if (await page.locator('#summon-skip').isVisible()) await page.locator('#summon-skip').click();
  await expect(page.locator('.reveal > .reveal-words')).toBeVisible();
  await page.waitForTimeout(400);
  await page.locator('#summon-next').click();
  await expect(summoning).toHaveCount(0);
};

test('hub lets the player inspect roster, level up, equip charms, pick second forms and start a run', async ({ page }) => {
  await page.addInitScript((heroes) => {
    if (localStorage.getItem('opalescent_save_v1')) return;
    localStorage.setItem('opalescent_save_v1', JSON.stringify({
      runsCompleted: 1, ownedHeroes: heroes.slice(0, 5),
      tomes: 20,
      heroLevels: { hero_duelist: 6 },
      techniques: { hero_duelist: ['skill', 'ultimate'] }
    }));
  }, [...ROSTER]);
  await ondineWeek(page);
  await open(page);
  await page.locator('#t-heroes').click();
  await expect(page.locator('.screen.hub')).toBeVisible();
  await expect(page.locator('.hub-hero')).toHaveCount(9);

  // Level up Flora and equip a charm.
  await page.locator('.hub-hero[data-hero="hero_flora"]').click();
  await expect(page.locator('.hub-detail-title h3')).toHaveText('Flora');
  await page.locator('#h-level').click();
  await expect(page.locator('.hub-gain')).toContainText('Level 2');
  await expect(page.locator('[data-charm="glass_bead"]')).toBeFocused();
  await page.locator('[data-charm="glass_bead"]').click();
  await expect(page.locator('#h-equip')).toHaveText('Equip');
  await page.locator('#h-equip').click();
  await expect(page.locator('#h-equip')).toHaveText('Remove');

  // Switch Oriel's Basic to its second form and confirm it enters the run.
  await page.locator('.hub-hero[data-hero="hero_duelist"]').click();
  await page.locator('[data-section="skills"]').click();
  await page.locator('[data-form="basic"][data-second="true"]').click();
  await expect(page.locator('.hub-skills article').first()).toContainText('Deal 1 Bleed damage');

  await expect(page.locator('[data-skill="basic"]')).toHaveText('Barbed Lunge');
  await page.locator('[data-skill="skill"]').click();
  await expect(page.locator('[data-form="basic"]')).toHaveCount(0);
  await expect(page.locator('[data-form="skill"]')).toBeVisible();
  await page.locator('[data-skill="basic"]').click();
  await expect(page.locator('[data-form="basic"]')).toHaveText('Use Lunge');

  // Locked hero sends the player to Summon.
  await page.locator('.hub-hero[data-hero="hero_ondine"]').click();
  await page.locator('[data-section="level"]').click();
  await page.locator('#h-recruit').click();
  await expect(page.locator('.hub-banner-info h3')).toHaveText('Ondine');

  await page.locator('#h-play').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
  await page.locator('.offer[data-id="hero_duelist"]').click();
  await page.locator('#s-skills').press('Enter');
  await expect(page.getByRole('dialog', { name: 'Oriel Skills' })).toContainText('Riposte');
  await page.keyboard.press('Escape');
  await expect(page.locator('#s-skills')).toBeFocused();
  await page.locator('#s-confirm').click();
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes[0].abilities[0].description)).toBe('Deal 1 Bleed damage');
  await waitForPlayerTurn(page, 'hero_duelist');
});

test('single summon records history, shows odds and unlocks a summoned hero', async ({ page }) => {
  await ondineWeek(page);
  await open(page);
  await page.locator('#t-summon').click();
  await rollSummons(page, 0.99);
  await page.locator('#h-pull').click();
  await passSummon(page);
  await expect(page.locator('.hub-pull-result')).toContainText('Low Moon ScytheTier 1');
  await expect(page.locator('#h-pull')).toBeFocused();
  await expect(page.locator('#h-pull10')).toHaveCount(0);

  await page.locator('#h-odds').click();
  await page.locator('#h-history').click();
  await expect(page.locator('.history li')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.odds-table').first()).toContainText('The 50th summon without a heroAlways a hero');
  await expect(page.locator('.odds-heroes li')).toHaveCount(SUMMONABLE.length);
  await page.keyboard.press('Escape');

  await rollSummons(page, 0.001);
  await page.locator('#h-pull').click();
  await passSummon(page);
  await page.locator('.hub-tab[data-tab="roster"]').click();
  await expect(page.locator('.hub-hero[data-hero="hero_ondine"]')).toContainText('Lv 1');
});

test('ten summons apply pity, skip cleanly and show all results', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('opalescent_save_v1', JSON.stringify({ runsCompleted: 1, opals: 900, pity: 45 })));
  await open(page);
  await page.locator('#t-summon').click();
  await page.locator('[data-banner="standard"]').click();
  await rollSummons(page, 0.99);
  await page.locator('#h-pull10').click();
  await expect(page.locator('.reveal.of-hero .reveal-words')).toBeVisible();
  await expect(page.locator('.reveal.of-hero')).toContainText('Joins You');
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await expect(page.locator('.reveal.of-weapon h2')).toHaveText('Low Moon Scythe');
  await page.locator('#summon-skip').click();
  const results = page.getByRole('dialog', { name: 'Summoned' });
  await expect(results.locator('.summoned li')).toHaveCount(10);
  await expect(results.locator('.summoned .hero')).toHaveCount(1);
  await expect(results).toContainText('+40 Tomes');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.hub-wallet')).toHaveText('100');
});

test('a finished run leaves rewards to claim on Missions, and dots clear after claiming', async ({ page }) => {
  await open(page, '/?battle=1');
  await waitForPlayerTurn(page);
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.stats.battlesWon = 3;
    engine.stats.bossesDefeated = [1];
    engine.screen = 'camp';
    engine.abandonRun();
  });
  await expect(page.locator('.result-spoils')).toContainText('to claim on Missions');
  await expect(page.locator('#r-goals .hub-dot')).toBeVisible();
  await page.locator('#r-goals').click();

  const opals = page.locator('.hub-wallet [data-held="opals"]');
  await expect(opals).toHaveText('160');
  await page.locator('.goal-rows .ready', { hasText: 'Win 1 battle' }).locator('.goal-claim').click();
  await expect(opals).toHaveText('200');
  await page.locator('[data-goals="weekly"]').click();
  await expect(page.locator('.goal-rows li', { hasText: 'Defeat 3 act bosses' }).locator('.goal-claim')).toHaveCount(0);
  await expect(page.locator('.goal-rows li').first()).toHaveClass(/ready/);
  await page.locator('.goal-boss.ready .goal-claim').click();
  await expect(opals).toHaveText('280');
  await page.locator('#g-all').click();
  await expect(opals).toHaveText('320');
  await expect(page.locator('.goal-claim, #g-all, .goal-tabs .hub-dot, .hub-nav [data-tab="goals"] .hub-dot')).toHaveCount(0);

  await page.locator('[data-goals="feats"]').click();
  await expect(page.locator('.feats li')).toHaveCount(21);
  // The one pressed says its name. The others are pictures.
  const other = page.locator('[data-feat]').nth(3);
  await other.click();
  await expect(other).toHaveAttribute('aria-pressed', 'true');
  await expect(other.locator('.goal-pay')).toBeVisible();
  await expect(page.locator('.feats .goal-pay:visible')).toHaveCount(1);
  await expect(page.locator('.feat-told b')).toHaveText((await other.getAttribute('aria-label'))!.split(': ')[0]);

  // An upgrade path reads one step at a time.
  await page.locator('[data-tab="roster"]').click();
  await page.locator('[data-section="weapon"]').click();
  await page.locator('[data-step="5"]').click();
  await expect(page.locator('.hub-step')).toContainText('Tier 5');
});

test('the featured hero can be tried first, and the first win leaves Opals to claim', async ({ page }) => {
  await ondineWeek(page);
  await open(page);
  await page.locator('#t-summon').click();
  await expect(page.locator('.hub-banner-info')).toContainText('Changes in 4 days. Progress carries over.');
  await expect(page.locator('.hub-pity')).toContainText('Next pull: 1% Ondine');
  await page.locator('#h-trial').click();
  await waitForPlayerTurn(page);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.leaderId)).toBe('hero_ondine');

  await page.keyboard.press('Escape');
  const menu = page.getByRole('dialog', { name: 'Paused' });
  await expect(menu.locator('h2')).toHaveText('Ondine’s Trial');
  await expect(menu.locator('#m-abandon')).toHaveCount(0);
  await menu.locator('#m-leave').click();
  await expect(page.locator('.hub-banner-info h3')).toHaveText('Ondine');

  await page.locator('#h-trial').click();
  await waitForPlayerTurn(page);
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.endBattle(true));
  await expect(page.locator('.result')).toContainText('40 Opals to claim on Missions');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('opalescent_save_v1')!));
  expect([kept.run, kept.runs, kept.opals]).toEqual([null, [], 160]);
  await page.locator('#r-goals').click();
  await page.locator('[data-goals="weekly"]').click();
  await page.locator('.goal-rows li', { hasText: 'Win Ondine’s Trial' }).locator('.goal-claim').click();
  await expect(page.locator('.hub-wallet [data-held="opals"]')).toHaveText('200');
});

test('claiming a run at home leaves earlier rewards in Missions', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('opalescent_save_v1', JSON.stringify({
    runsCompleted: 1, opals: 160, claims: { taken: [], ready: [{ id: 'trial', on: '2026-01-05', pay: { opals: 40 } }] }
  })));
  await open(page, '/?battle=1');
  await waitForPlayerTurn(page);
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.stats.battlesWon = 3;
    engine.stats.bossesDefeated = [1];
    engine.screen = 'camp';
    engine.abandonRun();
  });
  await page.locator('#r-claim').click();
  await expect(page.locator('.result-spoils')).toContainText('Claimed');
  await expect(page.locator('#r-claim')).toHaveCount(0);
  await expect(page.locator('.result-party')).toHaveCount(0);
  await page.locator('#r-details').click();
  await expect(page.getByRole('dialog', { name: 'Run Details' }).locator('.result-party')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#r-details')).toBeFocused();
  const saved = await page.evaluate(() => JSON.parse(localStorage.opalescent_save_v1));
  expect(saved.opals).toBeGreaterThan(160);
  expect(saved.claims.ready).toEqual([{ id: 'trial', on: '2026-01-05', pay: { opals: 40, tomes: 0, ingots: 0 } }]);
  await expect(page.locator('#r-goals .hub-dot')).toBeVisible();
});

test('a weapon reveal opens the saved tier before its hero joins', async ({ page }) => {
  await ondineWeek(page);
  await open(page);
  await page.locator('#t-summon').click();
  await rollSummons(page, 0.99);
  await page.locator('#h-pull').click();
  if (await page.locator('#summon-skip').isVisible()) await page.locator('#summon-skip').click();
  await expect(page.locator('#summon-weapon')).toBeVisible();
  await page.waitForTimeout(400);
  await page.locator('#summon-weapon').click();
  await expect(page.locator('.hub-weapon')).toContainText('Low Moon Scythe');
  await expect(page.locator('.hub-step')).toContainText('Tier 1');
  await expect(page.locator('#h-recruit')).toBeVisible();
});

test('browsing a charm never moves it and a preview cannot spend on another level', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.opalescent_save_v1 = JSON.stringify({
      runsCompleted: 1, tomes: 50, ownedCharms: ['glass_bead', 'iron_talisman'],
      heroLevels: { hero_morrow: 2, hero_duelist: 2 },
      equippedCharms: { hero_morrow: 'glass_bead', hero_duelist: 'iron_talisman' }
    });
  });
  await open(page);
  await page.locator('#t-heroes').click();
  await page.locator('.hub-hero[data-hero="hero_morrow"]').click();
  await page.locator('[data-step="5"]').click();
  await expect(page.locator('#h-level')).toHaveCount(0);
  await expect(page.locator('#h-next')).toHaveText('View Level 3');
  await page.locator('#h-next').click();
  await expect(page.locator('#h-level')).toBeEnabled();
  await page.locator('#h-profile').click();
  await expect(page.getByRole('dialog', { name: 'Morrow Profile' })).toContainText('Warding Bead');
  await page.keyboard.press('Escape');
  await expect(page.locator('#h-profile')).toBeFocused();
  await page.locator('[data-section="charm"]').click();
  await page.locator('[data-charm="iron_talisman"]').click();
  const gear = () => page.evaluate(() => JSON.parse(localStorage.opalescent_save_v1).equippedCharms);
  expect(await gear()).toEqual({ hero_morrow: 'glass_bead', hero_duelist: 'iron_talisman' });
  await expect(page.locator('#charm-terms')).toHaveText('Worn by Oriel / Replaces Warding Bead');
  await page.locator('#h-equip').click();
  expect(await gear()).toEqual({ hero_morrow: 'iron_talisman' });
  await page.locator('#h-equip').click();
  expect(await gear()).toEqual({});
  await page.locator('[data-charm="glass_bead"]').click();
  await page.locator('#h-equip').click();
  await page.locator('[data-hero="hero_duelist"]').first().click();
  await page.locator('[data-charm="iron_talisman"]').click();
  await page.locator('#h-equip').click();
  expect(await gear()).toEqual({ hero_morrow: 'glass_bead', hero_duelist: 'iron_talisman' });
});
