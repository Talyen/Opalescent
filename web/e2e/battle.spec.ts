import { expect, open, state, test, unitPoint, waitForPlayerTurn } from './fixtures';
import { type KeywordId, KEYWORDS } from '../src/keywords';

test.beforeEach(async ({ page }) => {
  await open(page, '?battle=1&seed=42');
});

test('keys 1-3 select, arrows cycle targets, and Enter casts', async ({ page }) => {
  const skill = page.locator('.card.skill');
  await page.keyboard.press('2');
  await expect(skill).toHaveClass(/\bsel\b/);
  expect((await state(page)).kind).toBe('skill');

  // The Ultimate is locked on Turn 1: pressing 3 keeps the Skill selected.
  await page.keyboard.press('3');
  expect((await state(page)).kind).toBe('skill');
  await expect(page.locator('.card.ultimate')).toHaveClass(/\bdark\b/);

  await page.keyboard.press('1');
  const before = await state(page);
  await page.keyboard.press('ArrowRight');
  const right = await state(page);
  expect(right.target).not.toBe(before.target);
  await page.keyboard.press('ArrowLeft');
  expect((await state(page)).target).toBe(before.target);
  // Shift+Tab steps back where Tab steps forward.
  await page.keyboard.press('Shift+Tab');
  const back = await state(page);
  expect(back.target).not.toBe(before.target);
  expect(back.target).not.toBe(right.target);
  await page.keyboard.press('Tab');
  expect((await state(page)).target).toBe(before.target);
  // Browser shortcuts with a modifier never select or cast.
  await page.keyboard.press('Control+2');
  expect((await state(page)).kind).toBe('basic');

  // Record the transient state during the cast, even if the next browser round trip is late.
  const hiddenDuringCast = await page.evaluateHandle(() => {
    const e = window.__OPALESCENT_ENGINE__;
    const result = { hidden: false };
    const unsubscribe = e.subscribe(() => {
      if (!e.isBusy) return;
      result.hidden = document.querySelector('.action-bar')!.classList.contains('away');
      unsubscribe();
    });
    return result;
  });
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  expect((await hiddenDuringCast.jsonValue()).hidden).toBe(true);
  expect((await state(page)).hp[before.target!]).toBeLessThan(before.hp[before.target!]);
  await expect(page.locator('.action-bar')).not.toHaveClass(/\baway\b/);
});

test('pressing a selected ability key again confirms it', async ({ page }) => {
  const before = await state(page);
  await page.keyboard.press('1');
  await waitForPlayerTurn(page, 'hero_crimson');
  expect((await state(page)).hp[before.target!]).toBeLessThan(before.hp[before.target!]);
});

test('holding a medallion peeks its tooltip and releasing does not cast', async ({ page }) => {
  const skill = page.locator('.card.skill');
  const box = (await skill.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(500);
  await expect(page.locator('.card-tip')).toHaveClass(/\bon\b/);
  await expect(page.locator('.card-tip h4')).toHaveText('Riposte');
  await page.mouse.up();

  const s = await state(page);
  expect(s.busy).toBe(false);
  expect(s.kind).toBe('basic');
  expect(s.active).toBe('hero_duelist');
});

test('canvas hit areas match the art: tap a foe to target, tap again to cast, through an enemy turn', async ({ page }) => {
  // Oriel targets the third foe by tapping its art, then confirms by tapping it again.
  const foes = (await state(page)).enemies;
  let p = await unitPoint(page, foes[2]);
  await page.mouse.click(p.x, p.y);
  expect((await state(page)).target).toBe(foes[2]);
  p = await unitPoint(page, foes[2]);
  await page.mouse.click(p.x, p.y);

  // Vespera acts, then the first minion takes its turn before Rook.
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_bodyguard');

  p = await unitPoint(page, foes[1], 0.4);
  await page.mouse.click(p.x, p.y);
  expect((await state(page)).target).toBe(foes[1]);
});

test('tapping a hero opens their profile; enemy intent stays hidden', async ({ page }) => {
  const p = await unitPoint(page, 'hero_crimson');
  await page.mouse.click(p.x, p.y);
  const dialog = page.getByRole('dialog', { name: 'Vespera' });
  await expect(dialog).toBeVisible();
  const leech = dialog.locator('.kw-leech');
  await expect(leech).toHaveCount(2);
  for (const word of await leech.all()) await expect(word).toHaveCSS('color', 'rgb(209, 136, 142)');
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
  await expect(enemyDialog).toContainText('Basic');
  await expect(enemyDialog).toContainText('turn cooldown');
  const keyword = enemyDialog.locator('.profile-ab .kw').first();
  await keyword.hover();
  await expect(enemyDialog.getByRole('tooltip')).toBeVisible();
  await keyword.focus();
  await expect(enemyDialog.getByRole('tooltip')).toHaveText(KEYWORDS[(await keyword.innerText()).toLowerCase() as KeywordId].description);
  // Tapping outside the Profile closes it.
  await page.mouse.click(8, 360);
  await expect(enemyDialog).toBeHidden();
  expect((await state(page)).player).toBe(true);
});

test('Escape opens the pause menu, and Abandon Run asks once, then ends the run', async ({ page }) => {
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');

  await page.keyboard.press('Escape');
  await expect(page.locator('#m-abandon')).toBeVisible();
  await expect(page.locator('.action-bar')).toHaveClass(/\baway\b/);
  // Ability keys are ignored while the menu is open.
  await page.keyboard.press('1');
  expect((await state(page)).busy).toBe(false);

  // The first tap asks; the second ends the run.
  await page.locator('#m-abandon').click();
  await expect(page.locator('#m-abandon')).toHaveText('Abandon as a defeat?');
  expect((await state(page)).round).toBeGreaterThan(0);
  await page.locator('#m-abandon').click();
  await expect(page.locator('.result-center > b')).toHaveText('Defeat');
  expect((await state(page)).busy).toBe(false);
  await page.locator('#r-go').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Starting Hero');
  expect((await state(page)).enemies).toEqual([]);
  await expect(page.locator('#m-abandon')).toBeHidden();
});

test('clearing the first encounter leads to spoils', async ({ page }) => {
  await page.evaluate(() => {
    for (const e of window.__OPALESCENT_ENGINE__.enemies) e.currentHP = 1;
  });
  // Oriel, Vespera's Tithe (all foes) finishes the rest.
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.keyboard.press('2');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.screen === 'reward');
  await expect(page.locator('.screen.shrine .offer')).toHaveCount(3);
});

test('inspecting a cooling Ultimate and browsing profiles leaves the action intact', async ({ page }) => {
  const before = await state(page);
  await page.keyboard.press('3');
  await expect(page.locator('.card-tip.on .cd-pill')).toHaveText('2');
  await page.locator('.coin.now').click();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('dialog', { name: 'Vespera' })).toBeVisible();
  await page.getByRole('button', { name: 'Previous combatant' }).click();
  await expect(page.getByRole('dialog', { name: 'Oriel' })).toBeVisible();
  // A Profile longer than the window reads on with up and down.
  await page.addStyleTag({ content: '.profile-right { max-height: 160px !important; }' });
  const read = () => page.locator('.profile-right').evaluate((el) => el.scrollTop);
  await page.keyboard.press('ArrowDown');
  await expect.poll(read).toBeGreaterThan(0);
  await page.keyboard.press('ArrowUp');
  await expect.poll(read).toBe(0);
  await page.keyboard.press('Escape');
  expect((await state(page)).target).toBe(before.target);
  expect((await state(page)).kind).toBe(before.kind);
});

test('the mute key keeps Settings in step, and the choice survives a reload', async ({ page }) => {
  await page.keyboard.press('Escape');
  await expect(page.locator('.path-marks .here.battle')).toHaveCount(1);
  await page.locator('#m-settings').click();
  await page.locator('.sheet-nav [data-tab="sound"]').click();
  const control = page.getByRole('switch', { name: 'Sound' });
  await expect(control).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('m');
  await expect(control).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => JSON.parse(localStorage.opalescent_settings_v1).muted)).toBe(true);
});

test('keyboard inspection keeps the action intact and ready abilities omit the hourglass', async ({ page }) => {
  const start = await state(page);
  await page.keyboard.press('t');
  await page.keyboard.press('p');
  await expect(page.locator('.rail')).toBeHidden();
  await expect(page.locator('.profile .cd-tag')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.rail')).toBeVisible();
  const after = await state(page);
  expect(after.active).toBe(start.active);
  expect(after.target).toBe(start.target);
  expect(after.busy).toBe(false);
});

test('ability tips use actual Forge damage and the Health floor', async ({ page }) => {
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.heroes[0].status.forge = 1;
    engine.heroes[1].currentHP = 2;
    engine.enemies[0].shield = 2;
  });
  await page.locator('.card.basic').hover();
  await expect(page.locator('.card-tip')).toContainText('Deal 3 Physical damage');
  // Keep the pointer clear when the next hero's medallions slide back in.
  await page.mouse.move(0, 0);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.wbar.tgt .status-icon[aria-label^="Block "]')).toHaveAttribute('aria-label', 'Block 2');
  const chunk = await page.locator('.wbar.tgt .track .p').evaluate((el: HTMLElement) => parseFloat(el.style.width));
  expect(chunk).toBeCloseTo(100 / await page.evaluate(() => window.__OPALESCENT_ENGINE__.enemies[0].maxHP));
  await expect(page.locator('.wbar.tgt .track .p')).toBeVisible();
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.keyboard.press('2');
  await expect(page.locator('.card-tip .tip-line')).toHaveText(['Pay 1 Health', 'Deal 2 Bleed damage to all enemies', 'Frayed: Deal 1 more damage']);
});

test('fully blocked hits spare Health and status icons disclose effects on inspection', async ({ page }) => {
  await page.evaluate(() => {
    const e = window.__OPALESCENT_ENGINE__;
    const target = e.unitById(e.selectedTargetId!)!;
    target.status.bleed = 3;
    target.currentHP = 1;
    target.shield = 20;
    e.cycleTarget(1);
    e.cycleTarget(-1);
  });
  await expect(page.locator('.wbar.tgt .track .p, .wbar.tgt .dmg')).toHaveCount(0);
  const icons = page.locator('.wbar.tgt .status-icon:not(.weak)');
  await expect(icons).toHaveText(['', ''], { useInnerText: true });
  const bleed = page.getByRole('button', { name: 'Bleed 3' });
  const block = page.getByRole('button', { name: 'Block 20' });
  await bleed.hover();
  await expect(bleed.getByRole('tooltip')).toContainText('Lose 3 Health next turn');
  await block.hover();
  await expect(bleed.locator('.status-tip')).toBeHidden();
  await expect(block.getByRole('tooltip')).toHaveText('Block 20Absorbs damage\nHalves each turn');
  await page.mouse.move(0, 0);
  await block.focus();
  await expect(block.getByRole('tooltip')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(block.locator('.status-tip')).toBeHidden();
  expect((await state(page)).active).toBe('hero_duelist');
  await page.keyboard.press('2');
  await expect(page.locator('.wbar.ally .status-icon[aria-label^="Block "]')).toHaveCount(0);
});

test('Auto Battle plays turns by itself until the player chooses', async ({ page }) => {
  const auto = page.getByRole('button', { name: 'Auto Battle' });
  await page.keyboard.press('q');
  await expect(auto).toHaveAttribute('aria-pressed', 'true');
  // It plays past the enemies and into the next round without a key pressed.
  await page.waitForFunction(() => window.__OPALESCENT_ENGINE__.roundNumber > 1, undefined, { timeout: 25_000 });
  // The pause menu holds it.
  await page.keyboard.press('Escape');
  await expect(page.locator('#m-resume')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(auto).toHaveAttribute('aria-pressed', 'true');
  await waitForPlayerTurn(page);
  await page.keyboard.press('1');
  await expect(auto).toHaveAttribute('aria-pressed', 'false');
});

test('an ability’s words leave the enemies it is aimed at in view', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  await waitForPlayerTurn(page);
  await page.locator('.card').first().hover();
  const tip = page.locator('.card-tip.on');
  await expect(tip).toHaveAttribute('data-lean', 'left');
  await expect.poll(async () => {
    const box = (await tip.boundingBox())!;
    return box.x + box.width;
  }).toBeLessThanOrEqual(page.viewportSize()!.width * 0.52);
});

test('a clicked button leaves the keys to the battle', async ({ page }) => {
  await open(page, '?battle=1&seed=42');
  await waitForPlayerTurn(page);
  const auto = page.locator('.auto-btn[aria-label="Auto Battle"]');
  await auto.click();
  await expect(auto).toHaveAttribute('aria-pressed', 'true');
  // Space during an enemy turn must not press Auto again.
  await page.waitForFunction(() => !window.__OPALESCENT_ENGINE__.isPlayerTurn);
  await page.keyboard.press('Space');
  await expect(auto).toHaveAttribute('aria-pressed', 'true');
});

test('Survey shows every bar and weakness only while it is held', async ({ page }) => {
  const foes = (await state(page)).enemies.length;
  const bars = page.locator('.wbar .track:not(.track-hidden)');
  const quiet = await bars.count();
  await page.keyboard.down('f');
  await expect(bars).toHaveCount(foes + 3);
  await expect(page.locator('.wbar .weak')).toHaveCount(foes);
  await page.keyboard.up('f');
  await expect(bars).toHaveCount(quiet);

  const eye = page.getByRole('button', { name: 'Survey Battle' });
  await eye.hover();
  await page.mouse.down();
  await expect(eye).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.up();
  await expect(eye).toHaveAttribute('aria-pressed', 'false');
  // A screen reader presses once to show and once to hide.
  await eye.dispatchEvent('click');
  await expect(eye).toHaveAttribute('aria-pressed', 'true');
  await expect(bars).toHaveCount(foes + 3);
});
