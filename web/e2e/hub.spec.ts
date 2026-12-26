import { expect, ondineWeek, open, test, waitForPlayerTurn } from './fixtures';
import { ROSTER, SUMMONABLE } from '../src/content';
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
  await ondineWeek(page);
  await open(page);
  await page.locator('#t-heroes').click();
  await expect(page.locator('.screen.hub')).toBeVisible();
  await expect(page.locator('.hub-hero')).toHaveCount(9);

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
  await expect(page.locator('.shrine-cap h2')).toHaveText('Starting Hero');
  await page.locator('.offer[data-id="hero_flora"]').click();
  await expect(page.locator('#offer-detail')).toContainText('Guiding Flame');
  await page.locator('#s-confirm').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Flora Leads');
  await page.locator('#s-go').click();
  await waitForPlayerTurn(page, 'hero_flora');
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes.map((h) => h.id))).toEqual(['hero_flora']);
});

test('the roster fits every hero, moves by arrow keys and sends a locked hero to Summon', async ({ page }) => {
  await ondineWeek(page);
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
  await expect(page.locator('.hub-tab[data-tab="banner"]')).toBeFocused();
  // The keyboard stays on the banner it chose, though the page is drawn again.
  await page.locator('[data-banner="standard"]').press('Enter');
  await expect(page.locator('[data-banner="standard"]')).toBeFocused();
  await expect(page.locator('[data-banner="standard"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.hub-tab[data-tab="roster"]').click();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.hub-detail-title h3')).toHaveText('Morrow');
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
      ownedHeroes: heroes, tomes: 80, crests: 40, heroLevels: Object.fromEntries(heroes.map((id) => [id, 6]))
    }));
  }, [...ROSTER]);
  await open(page);
  await page.locator('#t-heroes').click();
  for (const hero of await page.locator('.hub-hero').all()) {
    await hero.click();
    for (const section of ['rank', 'level']) {
      await page.locator(`[data-section="${section}"]`).click();
      await expect(page.locator('.hub-panel footer .btn')).toBeInViewport({ ratio: 0.999 });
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
  await expect(page.locator('.title .key.on')).toHaveAttribute('src', /flora/);
});

test('a finished run leaves its rewards to claim, and dots lead to them and go out', async ({ page }) => {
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
  await expect(page.locator('.result-opened strong')).toContainText(['Iron Rose', 'The Mirror Altar']);
  await expect(page.locator('#r-goals .hub-dot')).toBeVisible();
  await page.locator('#r-goals').click();

  // One claim pays what it says, and the list moves on.
  const opals = page.locator('.hub-wallet [data-held="opals"]');
  await expect(opals).toHaveText('160');
  await page.locator('.goal-rows .ready', { hasText: 'Defeat an act boss' }).locator('.goal-claim').click();
  await expect(opals).toHaveText('320');
  await page.locator('[data-goals="weekly"]').click();
  await expect(page.locator('.goal-leaders')).toHaveAttribute('aria-label', '1 of 3');
  await expect(page.locator('.goal-boss.ready')).toHaveCount(1);

  // Claim All takes the rest: the daily goal, the act boss and two achievements.
  await page.locator('#g-all').click();
  await expect(opals).toHaveText(String(320 + 40 + 80 + 40));
  await expect(page.locator('.flight')).toHaveCount(0);
  await expect(page.locator('.goal-claim, #g-all, .goal-tabs .hub-dot, .hub-nav [data-tab="goals"] .hub-dot')).toHaveCount(0);

  // An unfinished step leads to where it is done, and looking there puts its dot out.
  await page.locator('[data-goals="steps"]').click();
  await page.locator('[data-way="level"]').click();
  await expect(page.locator('.hub-detail-title h3')).toHaveText('Oriel');
  await expect(page.locator('[data-section="level"]')).toHaveClass(/on/);
  await page.locator('#h-level').click();
  await expect(page.locator('.hub-nav [data-tab="goals"] .hub-dot')).toBeVisible();
  await expect(page.locator('[data-section="charm"] .hub-dot')).toBeVisible();
  await page.locator('[data-section="charm"]').click();
  await expect(page.locator('[data-section="charm"] .hub-dot')).toHaveCSS('opacity', '0');
});

test('First Recruit says what each hero does, and Weekly shows who holds each chest', async ({ page }) => {
  await open(page);
  await page.locator('#t-go').click();
  await page.locator('#s-companion').click();
  const tiles = page.locator('.pick:not(.pick-random)');
  await expect(tiles).not.toHaveCount(0);
  for (const words of await tiles.locator('p').all()) await expect(words).not.toBeEmpty();
  await tiles.first().click();
  await expect(page.locator('#s-companion')).not.toContainText('Random');
  await open(page);
  await page.locator('#t-goals').click();
  await page.locator('[data-goals="weekly"]').click();
  // Nothing covers a boss's face, and every reward stays inside its tile.
  expect(await page.locator('.goal-boss').evaluateAll((tiles) => tiles.every((tile) => {
    const face = tile.querySelector('img')!.getBoundingClientRect();
    const words = tile.querySelector('.goal-pay')!.getBoundingClientRect();
    return face.width > 50 && words.left >= face.right - 12 && words.right <= tile.getBoundingClientRect().right;
  }))).toBe(true);
});

test('achievements stand on Missions and take their color once earned', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('opalescent_save_v1', JSON.stringify({ clearedActs: [1], heroLevels: { hero_duelist: 5 } }));
  });
  await open(page);
  await page.locator('#t-goals').click();
  await page.locator('[data-goals="feats"]').click();
  await expect(page.locator('.feats li')).toHaveCount(21);
  await expect(page.locator('.feats .ready b')).toHaveText(['First Light', 'Proven']);
});

/** A save with every hero, before its first run. */
const everyHero = (page: Page) => page.addInitScript((heroes) => {
  if (!localStorage.getItem('opalescent_save_v1')) localStorage.setItem('opalescent_save_v1', JSON.stringify({ ownedHeroes: heroes }));
}, [...ROSTER]);

test('a large roster chooses its leader from a grid and opens in full beside the hero', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await everyHero(page);
  await open(page);
  await page.locator('#t-heroes').click();
  await page.locator('#h-all').click();
  await expect(page.locator('.pick')).toHaveCount(ROSTER.length);
  await page.locator('.pick', { hasText: 'Ondine' }).click();
  await expect(page.locator('.hub-detail-title h3')).toHaveText('Ondine');
  await expect(page.locator('.hub-hero.sel')).toBeInViewport();

  await page.locator('#h-play').click();
  await expect(page.locator('.shrine-cap[data-gathered] .offer')).toHaveCount(ROSTER.length);
  await page.locator('.offer[data-id="hero_flora"]').click();
  // Crossing another face on the way to Lead changes nothing.
  await page.locator('.offer[data-id="hero_rook"], .offer[data-id="hero_bodyguard"]').first().hover();
  await expect(page.locator('#offer-detail .offer-name')).toHaveText('Flora');
  await expect(page.locator('#s-confirm')).toBeInViewport({ ratio: 0.999 });
  await page.locator('#s-confirm').click();
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes[0].id)).toBe('hero_flora');
  await expect(page.locator('#s-go')).toBeInViewport({ ratio: 0.999 });
  await page.locator('#s-go').click();
  await waitForPlayerTurn(page, 'hero_flora');
});

for (const [width, height] of [[844, 390], [667, 375]] as const) {
  test(`menus keep readable words and controls a finger can press at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await everyHero(page);
    await open(page);
    for (const way of ['#t-heroes', '.hub-tab[data-tab="banner"]', '.hub-tab[data-tab="goals"]', '#h-play']) {
      await page.locator(way).click();
      await page.waitForTimeout(700);
      const small = await page.evaluate(() => {
        const scale = (el: Element) => { let z = 1; for (let e: Element | null = el; e; e = e.parentElement) z *= Number(getComputedStyle(e).zoom) || 1; return z; };
        const found: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>('#ui *, .screen *')) {
          if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
          const words = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
          const size = parseFloat(getComputedStyle(el).fontSize) * scale(el);
          if (words && size < 13.5) found.push(`${el.className || el.tagName} ${size.toFixed(1)}px`);
          if (el.matches('.btn, .hub-nav button, .hub-sections button, .goal-tabs button, .hub-hero, .offer') && el.getBoundingClientRect().height < 43.5) found.push(`${el.className} ${el.getBoundingClientRect().height}`);
        }
        return [...new Set(found)];
      });
      expect(small, way).toEqual([]);
    }
  });
}

test('an offer previews the change on each hero it touches, and on no one else', async ({ page }) => {
  await open(page, '/?camp=1');
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.heroes.forEach((h, i) => { h.currentHP = h.maxHP; h.sanity = i === 0 ? 5 : 10; });
    engine.jumpTo('camp');
  });
  const steps = page.locator('.shrine-hero .after');
  await expect(steps).toHaveText(['5/10 → 8', '', '']);
  await page.locator('.offer[data-id="retreat"]').click();
  // What a hero is short of stays in view, and nothing is said of the rest.
  await expect(steps).toHaveText(['5/10', '', '']);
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
  await expect(page.locator('.odds-heroes li')).toHaveCount(SUMMONABLE.length);
});

test('the full roster is offered only while the rail runs past the window', async ({ page }) => {
  await open(page);
  await page.locator('#t-heroes').click();
  const all = page.locator('#h-all');
  await expect(all).toBeHidden();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(all).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(all).toBeHidden();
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
  // Five tiers of one weapon, then four spares.
  await expect(results).toContainText('+40 Crests');
  for (const card of await results.locator('.summoned li').all()) await expect(card).toBeInViewport({ ratio: 0.999 });
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.hub-wallet')).toHaveText('100');
});

test('Esc steps past the build-up and each hero, and reduced motion has no build-up', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('opalescent_save_v1', JSON.stringify({ opals: 1600 })));
  await open(page);
  await page.locator('#t-summon').click();
  await page.locator('[data-banner="standard"]').click();
  // Every summon is a hero: the four missing ones, then the first hero again and again.
  await rollSummons(page, 0.001);
  await page.locator('#h-pull10').click();
  const results = page.getByRole('dialog', { name: 'Summoned' });
  for (let met = 0; met < 10; met++) {
    await page.keyboard.press('Escape');
    await expect(page.locator('.reveal.of-hero')).toHaveCount(1);
  }
  await page.keyboard.press('Escape');
  await expect(results.locator('.summoned .hero')).toHaveCount(10);
  await expect(results.locator('small', { hasText: 'Joins You' })).toHaveCount(4);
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
  const at = await page.locator('.title .key.on').evaluate((key) => getComputedStyle(key.querySelector('img')!).objectPosition.split(' ')[0]);
  // Vespera's face is far to the left of the chalice.
  expect(at).toBe('21%');
});

test('a hero who answers is met on their own painting, then waits in Heroes', async ({ page }) => {
  await ondineWeek(page);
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

for (const roster of [5, 9]) {
  test(`a narrow window holds ${roster} leaders and Heroes`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((heroes) => localStorage.setItem('opalescent_save_v1', JSON.stringify({ ownedHeroes: heroes })),
      ['morrow', 'duelist', 'crimson', 'bodyguard', 'flora', 'melanthe', 'ysabel', 'sevra', 'ondine'].slice(0, roster).map((id) => `hero_${id}`));
    await open(page);
    await page.locator('#t-go').click();
    await expect(page.locator('.offer')).toHaveCount(roster);
    for (const card of await page.locator('.offer').all()) {
      // Past five the faces are a grid that scrolls under the one chosen.
      if (roster > 5) await card.scrollIntoViewIfNeeded();
      await expect(card).toBeInViewport({ ratio: roster > 5 ? 0.9 : 1 });
      await card.click();
      await expect.poll(() => page.evaluate(() => document.querySelector('#s-confirm')!.getBoundingClientRect().top -
        document.querySelector('#offer-detail')!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
    }
    await open(page);
    await page.locator('#t-heroes').click();
    for (const control of ['#h-title', '#h-play', '[data-section="rank"]', '#h-level']) {
      await expect(page.locator(control)).toBeInViewport({ ratio: 0.999 });
    }
  });
}

test.describe('touch', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

  test('every leader fits on a phone', async ({ page }) => {
    await open(page);
    await page.locator('#t-go').click();
    await expect(page.locator('.offer')).toHaveCount(5);
    for (const card of await page.locator('.offer').all()) await expect(card).toBeInViewport({ ratio: 0.999 });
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

test('the main menu opens each page, marks what is new and comes back', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('opalescent_save_v1')) localStorage.setItem('opalescent_save_v1', JSON.stringify({ clearedActs: [1] }));
  });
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
  await ondineWeek(page);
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

test('the featured hero can be tried first, and the first win leaves Opals to claim', async ({ page }) => {
  await ondineWeek(page);
  await open(page);
  await page.locator('#t-summon').click();
  await expect(page.locator('.hub-banner-info')).toContainText('Ends in 4 days');
  await expect(page.locator('.hub-banner-actions')).toContainText('First win');
  await page.locator('#h-trial').click();
  await waitForPlayerTurn(page);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.leaderId)).toBe('hero_ondine');

  // Leaving goes back to the banner, with no run left behind.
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
  await page.locator('.hub-tab[data-tab="banner"]').click();
  await expect(page.locator('.hub-banner-actions')).not.toContainText('First win');
});
