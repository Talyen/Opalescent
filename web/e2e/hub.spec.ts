import { expect, open, test, waitForPlayerTurn } from './fixtures';
import { ROSTER } from '../src/content';
import type { Page } from '@playwright/test';

/** Fixes every summon roll: high misses, low brings a hero. */
const rollSummons = (page: Page, roll: number) => page.evaluate((r) => { Math.random = () => r; }, roll);

/** Goes past the build-up of a single summon and what it brought. */
const passSummon = async (page: Page) => {
  const summoning = page.locator('.summoning');
  await page.locator('#summon-skip').click();
  await expect(page.locator('.reveal > .reveal-words')).toBeVisible();
  await page.waitForTimeout(400);
  await page.locator('#summon-next').click();
  await expect(summoning).toHaveCount(0);
};

test('hub lets the player inspect roster, level up, pull on banner, and descend with a new hero', async ({ page }) => {
  await open(page);
  await page.locator('#t-heroes').click();
  await expect(page.locator('.screen.hub')).toBeVisible();
  await expect(page.locator('.hub-hero')).toHaveCount(8);

  // Select Flora and level her up with starting XP.
  await page.locator('.hub-hero[data-hero="hero_flora"]').click();
  await expect(page.locator('.hub-detail-title h3')).toHaveText('Flora');
  await page.locator('#h-level').click();
  await expect(page.locator('.hub-track li.on')).toHaveCount(1);
  await expect(page.locator('.hub-gain')).toContainText('Level 2');
  await page.locator('[data-section="skills"]').click();
  await expect(page.locator('.hub-trait')).toContainText('Guiding Flame');
  await expect(page.locator('.hub-hero[data-hero="hero_flora"]')).toContainText('Lv 2');

  // Open Summon, summon once from Featured, then switch to Standard.
  await page.locator('.hub-tab[data-tab="banner"]').click();
  await expect(page.locator('.hub-banner-info h3')).toHaveText('Ondine');
  await rollSummons(page, 0.99);
  await page.locator('#h-pull').click();
  await passSummon(page);
  await expect(page.locator('.hub-pull-result')).toBeVisible();
  await page.locator('[data-banner="standard"]').click();
  await expect(page.locator('.hub-banner-info h3')).toHaveText('Every Hero');

  // Play from Heroes and choose Flora as leader.
  await page.locator('#h-play').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
  await page.locator('.offer[data-id="hero_flora"]').click();
  await expect(page.locator('#offer-detail')).toContainText('Guiding Flame');
  await page.locator('#s-confirm').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Flora Leads');
  await page.locator('#s-go').click();
  await waitForPlayerTurn(page, 'hero_flora');
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes.map((h) => h.id))).toEqual(['hero_flora']);
});

test('the roster fits every hero, moves by arrow keys and sends a locked hero to Summon', async ({ page }) => {
  await open(page);
  await page.locator('#t-heroes').click();
  for (const hero of await page.locator('.hub-hero').all()) {
    await hero.click();
    for (const section of ['level', 'weapon', 'charm', 'skills', 'rank']) {
      await page.locator(`[data-section="${section}"]`).click();
      const spill = await page.locator('.hub-panel').evaluate((el) => el.scrollHeight - el.clientHeight);
      expect(spill, section).toBeLessThanOrEqual(1);
    }
  }
  // Ondine is last and not yet recruited. Down wraps to the first hero, left moves to the section before.
  await expect(page.locator('.hub-detail-title h3')).toHaveText('Ondine');
  await page.locator('#h-recruit').click();
  await expect(page.locator('.hub-banner-info h3')).toHaveText('Ondine');
  await page.locator('.hub-tab[data-tab="roster"]').click();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.hub-detail-title h3')).toHaveText('Oriel');
  await page.locator('[data-section="level"]').click();
  await page.locator('#h-level').click();
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowRight');
  await page.locator('[data-charm="glass_bead"]').click();
  await expect(page.locator('[data-charm="glass_bead"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-section="level"]').click();
  await expect(page.locator('.hub-stats')).toContainText('2 Block');
});

test('second forms fit beside every ability, and the one chosen goes into the next run', async ({ page }) => {
  await page.addInitScript((heroes) => {
    if (localStorage.getItem('opalescent_save_v1')) return;
    const every = (value: unknown) => Object.fromEntries(heroes.map((id) => [id, value]));
    localStorage.setItem('opalescent_save_v1', JSON.stringify({
      ownedHeroes: heroes, heroLevels: every(5), heroRanks: every(2), techniques: every(['skill', 'ultimate'])
    }));
  }, [...ROSTER]);
  await open(page);
  await page.locator('#t-heroes').click();
  await page.locator('[data-section="skills"]').click();
  for (const hero of await page.locator('.hub-hero').all()) {
    await hero.click();
    await expect(page.locator('.hub-forms .sel')).toHaveCount(3);
    const spill = await page.locator('.hub-panel').evaluate((el) => [el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth]);
    expect(Math.max(...spill)).toBeLessThanOrEqual(1);
  }
  await page.locator('.hub-hero[data-hero="hero_duelist"]').click();
  await page.locator('[data-form="basic"][data-second="true"]').click();
  await expect(page.locator('.hub-skills article').first()).toContainText('Gain 2 Block');
  await expect(page.locator('[data-form="basic"][data-second="true"]')).toBeFocused();
  await page.locator('#h-play').click();
  await page.locator('.offer[data-id="hero_duelist"]').click();
  await page.locator('#s-confirm').click();
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes[0].abilities[0].description)).toBe('Deal 1 Physical damage\nGain 2 Block');
});

test('Levels past 5 and Ranks fit on a phone, and a Level 7 hero can hold the title screen', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.addInitScript((heroes) => {
    if (localStorage.getItem('opalescent_save_v1')) return;
    localStorage.setItem('opalescent_save_v1', JSON.stringify({
      ownedHeroes: heroes, xp: 1600, materials: 40, heroLevels: Object.fromEntries(heroes.map((id) => [id, 6]))
    }));
  }, [...ROSTER]);
  await open(page);
  await page.locator('#t-heroes').click();
  for (const hero of await page.locator('.hub-hero').all()) {
    await hero.click();
    for (const section of ['rank', 'level']) {
      await page.locator(`[data-section="${section}"]`).click();
      await expect(page.locator('.hub-panel footer .btn')).toBeInViewport({ ratio: 1 });
      expect(await page.locator('.hub-panel').evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    }
  }
  await page.locator('.hub-hero[data-hero="hero_flora"]').click();
  await page.locator('[data-section="rank"]').click();
  await page.locator('#h-rank').click();
  await expect(page.locator('.hub-gain')).toContainText('Rank 2');
  await page.locator('[data-section="level"]').click();
  await page.locator('#h-level').click();
  await page.locator('#h-show').click();
  await expect(page.locator('#h-show')).toHaveText('Leave Title Screen');
  await page.reload();
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__?.screen === 'title');
  await expect(page.locator('.key.a')).toHaveAttribute('style', /flora/);
});

test('a finished run pays its goals once and names them on the result', async ({ page }) => {
  await open(page, '/?battle=1');
  await waitForPlayerTurn(page);
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.stats.battlesWon = 3;
    engine.stats.bossesDefeated = [1];
    engine.abandonRun();
  });
  await expect(page.locator('.result-spoils')).toContainText('+160 Opals');
  await expect(page.locator('.result-deeds .goal-done')).toHaveText(['Win 3 battles', 'Defeat an act boss']);
  await expect(page.locator('.result-opened strong')).toContainText(['Iron Rose', 'The Mirror Altar']);
  await expect(page.locator('.result-deeds .feat-done')).toHaveCount(0);
  await page.locator('.result-hero').first().click();
  await expect(page.locator('.hub-detail-title h3')).toHaveText('Oriel');
  await page.locator('.hub-tab[data-tab="goals"]').click();
  // Both daily goals and the Act I boss.
  await expect(page.locator('.hub-goals li.on')).toHaveCount(3);
  await expect(page.locator('.goal-leaders')).toHaveAttribute('aria-label', '1 of 3');
});

test('an offer previews the change on each hero it touches, and on no one else', async ({ page }) => {
  await open(page, '/?camp=1');
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.heroes.forEach((h, i) => { h.currentHP = h.maxHP; h.sanity = i === 0 ? 5 : 10; });
    engine.jumpTo('camp');
  });
  const steps = page.locator('.shrine-hero .after');
  await expect(steps).toHaveText(['5 → 8', '', '']);
  await page.locator('.offer[data-id="retreat"]').click();
  await expect(steps).toHaveText(['', '', '']);
});

test('a summon lands in its own place, moves nothing, keeps focus and joins the history', async ({ page }) => {
  await open(page);
  await page.locator('#t-summon').click();
  const links = page.locator('.hub-links');
  const before = (await links.boundingBox())!.y;
  await rollSummons(page, 0.99);
  await page.locator('#h-pull').click();
  await passSummon(page);
  await expect(page.locator('.hub-pull-result')).toContainText('Low Moon ScytheTier 1');
  expect((await links.boundingBox())!.y).toBeCloseTo(before, 0);
  await expect(page.locator('#h-pull')).toBeFocused();
  await expect(page.locator('#h-pull10')).toBeDisabled();
  await page.locator('#h-history').click();
  await expect(page.locator('.history li')).toHaveCount(1);
  await expect(page.locator('.history li')).toContainText('Low Moon Scythe');
  await page.keyboard.press('Escape');
  await expect(page.locator('#h-history')).toBeFocused();
  await page.locator('#h-odds').click();
  await expect(page.locator('.odds-table').first()).toContainText('The 50th summon without a heroAlways a hero');
  await expect(page.locator('.odds-heroes li')).toHaveCount(ROSTER.length);
});

test('ten summons cost ten, show the hero then weapons, and end on every result', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('opalescent_save_v1', JSON.stringify({ opals: 900, pity: 45 })));
  await open(page);
  await page.locator('#t-summon').click();
  await page.locator('[data-banner="standard"]').click();
  // Only the guaranteed summon brings a hero.
  await rollSummons(page, 0.99);
  await page.locator('#h-pull10').click();
  // Left alone, the rift cuts itself and opens onto the hero, who waits for the player.
  await expect(page.locator('.reveal.of-hero .reveal-words')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.reveal.of-hero')).toContainText('Joins You');
  await expect(page.locator('#summon-next')).toBeFocused();
  // The hero is cut open in turn onto the first weapon, and Skip passes the rest.
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await expect(page.locator('.reveal.of-weapon h2')).toBeVisible();
  await expect(page.locator('.reveal.of-weapon h2')).toHaveText('Low Moon Scythe');
  await page.locator('#summon-skip').click();
  const results = page.getByRole('dialog', { name: 'Summoned' });
  await expect(results.locator('.summoned li')).toHaveCount(10);
  await expect(results.locator('.summoned .hero')).toHaveCount(1);
  // Two tiers of one weapon, then seven spares.
  await expect(results).toContainText('+21 Materials');
  for (const card of await results.locator('.summoned li').all()) await expect(card).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.hub-wallet')).toHaveText('100');
});

test('Esc steps past the build-up and each hero, and reduced motion has no build-up', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('opalescent_save_v1', JSON.stringify({ opals: 1600 })));
  await open(page);
  await page.locator('#t-summon').click();
  await page.locator('[data-banner="standard"]').click();
  // Every summon is a hero: the three missing ones, then the first hero again and again.
  await rollSummons(page, 0.001);
  await page.locator('#h-pull10').click();
  const results = page.getByRole('dialog', { name: 'Summoned' });
  for (let met = 0; met < 10; met++) {
    await page.keyboard.press('Escape');
    await expect(page.locator('.reveal.of-hero')).toHaveCount(1);
  }
  await page.keyboard.press('Escape');
  await expect(results.locator('.summoned .hero')).toHaveCount(10);
  await expect(results.locator('small', { hasText: 'Joins You' })).toHaveCount(3);
  await page.keyboard.press('Enter');
  await expect(results).toHaveCount(0);
  await expect(page.locator('.hub-outcome')).toBeEmpty();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await rollSummons(page, 0.99);
  await page.locator('#h-pull').click();
  await expect(page.locator('.reveal.of-weapon')).toBeVisible();
  await expect(page.locator('.summoning.gathering')).toHaveCount(0);
});

test('a narrow window keeps every hero’s face in the painting', async ({ page }) => {
  await page.setViewportSize({ width: 500, height: 900 });
  await open(page);
  const at = await page.locator('.title .key.on').evaluate((key) => getComputedStyle(key).backgroundPositionX);
  // Vespera's face is far to the left of the chalice.
  expect(at).toBe('21%');
});

test('a hero who answers is met on their own painting, then waits in Heroes', async ({ page }) => {
  await open(page);
  await page.locator('#t-summon').click();
  await rollSummons(page, 0.001);
  await page.locator('#h-pull').click();
  // The dark waits to be cut, and Skip goes straight to the hero.
  await expect(page.locator('.summoning.gathering')).toBeVisible();
  await page.locator('#summon-skip').click();
  const hero = page.getByRole('dialog', { name: 'Ondine' });
  await expect(hero).toContainText('Joins You');
  await expect(hero.getByRole('button', { name: 'Continue' })).toBeFocused();
  // A press right after a hero appears was meant for what came before.
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await expect(hero).toHaveCount(0);
  await page.locator('.hub-tab[data-tab="roster"]').click();
  await expect(page.locator('.hub-hero[data-hero="hero_ondine"]')).toContainText('Lv 1');
});

for (const roster of [5, 8]) {
  test(`a narrow window holds ${roster} leaders and Heroes`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((heroes) => localStorage.setItem('opalescent_save_v1', JSON.stringify({ ownedHeroes: heroes })),
      ['duelist', 'crimson', 'bodyguard', 'flora', 'melanthe', 'ysabel', 'sevra', 'ondine'].slice(0, roster).map((id) => `hero_${id}`));
    await open(page);
    await page.locator('#t-go').click();
    await expect(page.locator('.offer')).toHaveCount(roster);
    for (const card of await page.locator('.offer').all()) {
      await expect(card).toBeInViewport({ ratio: 1 });
      await card.click();
      await expect.poll(() => page.evaluate(() => document.querySelector('#s-confirm')!.getBoundingClientRect().top -
        document.querySelector('#offer-detail')!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
    }
    await open(page);
    await page.locator('#t-heroes').click();
    for (const control of ['#h-title', '#h-play', '[data-section="rank"]', '#h-level']) {
      await expect(page.locator(control)).toBeInViewport({ ratio: 1 });
    }
  });
}

test.describe('touch', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

  test('every leader fits on a phone', async ({ page }) => {
    await open(page);
    await page.locator('#t-go').click();
    await expect(page.locator('.offer')).toHaveCount(5);
    for (const card of await page.locator('.offer').all()) await expect(card).toBeInViewport({ ratio: 1 });
  });
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 500, height: 900 }]) {
  for (const all of [false, true]) {
    test(`leaders stand clear of their description and Lead at ${viewport.width}x${viewport.height}${all ? ' with every hero' : ''}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await open(page);
      if (all) await page.evaluate((ids) => { window.__OPALESCENT_ENGINE__.ownedRoster = ids; }, [...ROSTER]);
      await page.locator('#t-go').click();
      const offers = page.locator('.offer');
      for (let i = 0; i < await offers.count(); i++) {
        await offers.nth(i).click();
        await expect(offers.nth(i)).toHaveClass(/sel/);
        // The words rise into place, so measure them once they have settled.
        await expect.poll(() => page.locator('#offer-detail').evaluate((el) =>
          el.getAnimations({ subtree: true }).filter((a) => a.playState !== 'finished').length)).toBe(0);
        const words = (await page.locator('#offer-detail').boundingBox())!;
        const lead = (await page.locator('#s-confirm').boundingBox())!;
        for (const face of await page.locator('.offer-face').all()) {
          const box = (await face.boundingBox())!;
          expect(box.y + box.height).toBeLessThanOrEqual(words.y + 12);
        }
        expect(words.y + words.height).toBeLessThanOrEqual(lead.y);
      }
    });
  }
}

test('the main menu opens each page, marks what can be spent and comes back', async ({ page }) => {
  await open(page);
  await expect(page.locator('#t-summon .hub-dot')).toBeVisible();
  await page.locator('#t-summon').click();
  await expect(page.locator('.hub-wallet')).toHaveText('160');
  await expect(page.locator('.hub-banner-info')).toContainText('80 Opals');
  await rollSummons(page, 0.99);
  for (let i = 0; i < 2; i++) {
    await page.locator('#h-pull').click();
    await passSummon(page);
  }
  await expect(page.locator('#h-pull')).toBeDisabled();
  await page.locator('#h-title').click();
  await expect(page.locator('#t-summon .hub-dot')).toHaveCount(0);
  await page.locator('#t-heroes').click();
  await expect(page.locator('.hub-detail-title')).toBeVisible();
});

test('ten summons can be repeated from their results, and a hero there opens their page', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('opalescent_save_v1', JSON.stringify({ opals: 1650, limitedPity: 49 })));
  await open(page);
  await rollSummons(page, 0.4);
  await page.locator('#t-summon').click();
  await expect(page.locator('.hub-wallet')).toHaveText('1,650');
  await page.locator('#h-pull10').click();
  const results = page.locator('.sheet.results');
  const skip = page.locator('#summon-skip');
  const finish = async () => {
    // Skip passes the build-up, then everything but a hero.
    await expect(async () => {
      if (await skip.isVisible()) await skip.click({ timeout: 500 });
      else if (await page.locator('#summon-next').isVisible()) await page.locator('#summon-next').click({ timeout: 500 });
      await expect(results).toBeVisible({ timeout: 700 });
    }).toPass({ timeout: 12_000 });
  };
  await finish();
  await page.locator('#summon-again').click();
  await expect(page.locator('.hub-wallet')).toHaveText('50');
  await finish();
  // Nothing is left to pay for a third.
  await expect(page.locator('#summon-again')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.hub-banner-actions')).toContainText('30 more needed');
  await page.locator('[data-view="hero_ondine"]').click();
  await expect(page.locator('.hub-detail-title h3')).toHaveText('Ondine');
});
