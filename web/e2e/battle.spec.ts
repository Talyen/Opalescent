import { expect, open, state, test, unitPoint, waitForPlayerTurn } from './fixtures';
import { type KeywordId, KEYWORDS } from '../src/keywords';

test.beforeEach(async ({ page }) => {
  await open(page, '?battle=1&seed=42');
});

test('keyboard and canvas targeting cast through an enemy turn', async ({ page }) => {
  const skill = page.locator('.card.skill');
  await page.keyboard.press('2');
  await expect(skill).toHaveClass(/\bsel\b/);
  expect((await state(page)).kind).toBe('skill');

  // Locked Ultimate keeps Skill selected.
  await page.keyboard.press('3');
  expect((await state(page)).kind).toBe('skill');
  await expect(page.locator('.card.ultimate')).toHaveClass(/\bdark\b/);

  await page.keyboard.press('1');
  const before = await state(page);
  await page.keyboard.press('ArrowRight');
  expect((await state(page)).target).not.toBe(before.target);
  await page.keyboard.press('ArrowLeft');
  expect((await state(page)).target).toBe(before.target);
  await page.keyboard.press('Control+2');
  expect((await state(page)).kind).toBe('basic');

  // Tap a foe on canvas to target, then tap again to cast.
  const foes = before.enemies;
  let p = await unitPoint(page, foes[2]);
  await page.mouse.click(p.x, p.y);
  expect((await state(page)).target).toBe(foes[2]);
  p = await unitPoint(page, foes[2]);
  await page.mouse.click(p.x, p.y);

  // Vespera acts, enemy acts, then Rook can target.
  await waitForPlayerTurn(page, 'hero_crimson');
  expect((await state(page)).hp[foes[2]]).toBeLessThan(before.hp[foes[2]]);
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_bodyguard');

  p = await unitPoint(page, foes[1], 0.4);
  await page.mouse.click(p.x, p.y);
  expect((await state(page)).target).toBe(foes[1]);
});

test('tapping a hero or turn coin opens Profile and keeps enemy intent hidden', async ({ page }) => {
  const p = await unitPoint(page, 'hero_crimson');
  await page.mouse.click(p.x, p.y);
  const dialog = page.getByRole('dialog', { name: 'Vespera' });
  await expect(dialog).toBeVisible();
  const leech = dialog.locator('.kw-leech');
  await expect(leech).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Enemy profile from the turn rail never reveals the next action.
  const foe = page.locator('.rail .coin.foe').first();
  const name = await foe.getAttribute('aria-label');
  await foe.click();
  const enemyDialog = page.getByRole('dialog', { name: name! });
  await expect(enemyDialog).toBeVisible();
  await expect(enemyDialog).not.toContainText('Intent');
  await expect(enemyDialog).not.toContainText(/Strikes|judgment/);
  await expect(enemyDialog.locator('.profile-ab')).toHaveCount(2);
  const keyword = enemyDialog.locator('.profile-ab .kw').first();
  await keyword.focus();
  await expect(page.locator('#kw-tip.on')).toContainText(KEYWORDS[(await keyword.innerText()).toLowerCase() as KeywordId].description);
  await page.mouse.click(8, 360);
  await expect(enemyDialog).toBeHidden();
  expect((await state(page)).player).toBe(true);
});

test('Escape opens Pause with party status, Mute stays in sync and Abandon confirms once', async ({ page }) => {
  await page.evaluate(() => { window.__OPALESCENT_ENGINE__.heroes[0].currentHP = 5; });
  await page.keyboard.press('Escape');
  await expect(page.locator('#m-abandon')).toBeVisible();
  await expect(page.locator('.pause-party li').first()).toContainText('5/');

  // Ability keys are ignored while paused; Mute cancels a pending abandon and updates Settings.
  await page.keyboard.press('1');
  expect((await state(page)).busy).toBe(false);
  await page.locator('#m-abandon').click();
  await expect(page.locator('#m-abandon')).toHaveText('Abandon as a defeat?');
  await page.keyboard.press('m');
  await expect(page.locator('#m-abandon')).toHaveText('Abandon Run');
  expect(await page.evaluate(() => JSON.parse(localStorage.opalescent_settings_v1).muted)).toBe(true);

  await page.locator('#m-abandon').click();
  await page.locator('#m-abandon').click();
  await expect(page.locator('.result-center > b')).toHaveText('Defeat');
  await page.locator('#r-go').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
});

test('tooltips, blocked hits, status disclosure and Survey reflect live combat state', async ({ page }) => {
  await page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    e.heroes[0].status.forge = 1;
    const target = e.unitById(e.selectedTargetId!)!;
    target.status.bleed = 3;
    target.currentHP = 1;
    target.shield = 20;
    e.cycleTarget(1);
    e.cycleTarget(-1);
  });
  await page.locator('.card.basic').hover();
  await expect(page.locator('.card-tip')).toContainText('Deal 3 Physical damage');
  await expect(page.locator('.wbar.tgt .track .p, .wbar.tgt .dmg')).toHaveCount(0);

  const bleed = page.getByRole('button', { name: 'Bleed 3' });
  await bleed.hover();
  await expect(bleed.getByRole('tooltip')).toContainText('Lose 3 Health next turn');

  const foes = (await state(page)).enemies.length;
  const bars = page.locator('.wbar .track:not(.track-hidden)');
  const quiet = await bars.count();
  await expect(page.locator('.wbar.tgt .weak')).toHaveCount(1);
  await expect(page.locator('.wbar:not(.tgt) .weak')).toHaveCount(0);
  await page.keyboard.down('f');
  await expect(bars).toHaveCount(foes + 3);
  await expect(page.locator('.wbar .weak')).toHaveCount(foes);
  await page.keyboard.up('f');
  await expect(bars).toHaveCount(quiet);
  await expect(page.locator('.wbar .weak')).toHaveCount(1);
});

test('clearing the first encounter leads to spoils', async ({ page }) => {
  await page.evaluate(() => {
    for (const e of window.__OPALESCENT_ENGINE__.enemies) e.currentHP = 1;
  });
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.keyboard.press('2');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.screen === 'reward');
  await expect(page.locator('.screen.shrine .offer')).toHaveCount(3);
});
