import { expect, open, state, test, waitForPlayerTurn } from './fixtures';

test('title screen begins a run with a leader alone in the skirmish', async ({ page }) => {
  await open(page);
  expect((await state(page)).screen).toBe('title');
  await expect(page).toHaveTitle('Opalescent');
  await expect(page.getByRole('heading', { name: 'Opalescent', exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#t-go')).toBeVisible();

  await page.locator('#t-go').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
  await expect(page.locator('.screen.shrine .offer')).toHaveCount(5);
  await expect(page.locator('.offer.sel')).toHaveAttribute('data-id', 'hero_duelist');
  await expect(page.locator('#s-confirm')).toHaveText('Lead');
  await page.locator('#s-confirm').click();
  await expect(page.locator('.shrine-cap h2')).toHaveText('Duelist Leads');
  await page.locator('#s-go').click();
  await waitForPlayerTurn(page, 'hero_duelist');
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.heroes.map((h) => h.id))).toEqual(['hero_duelist']);
  expect((await state(page)).enemies).toHaveLength(1);

  // Persistent HUD: turn rail, three medallions and the menu.
  await expect(page.locator('.rail .coin.now')).toHaveAttribute('aria-label', 'Duelist');
  await expect(page.locator('.card-row .card')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Battle Menu' })).toBeVisible();
  await expect(page.locator('#stage-host canvas')).toBeVisible();
});

test('Enter begins, leads and descends from the title without casting in the first battle', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Choose a Leader');
  await page.keyboard.press('Enter');
  await expect(page.locator('.shrine-cap h2')).toHaveText('Duelist Leads');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_duelist');
  const s = await state(page);
  expect(s.round).toBe(1);
  expect(s.busy).toBe(false);
});

test('the boss shortcut loads the Seraph, who names itself before the first turn', async ({ page }) => {
  await page.goto('./?boss=1');
  await expect(page.locator('.phase-veil')).toContainText('The Weeping Seraph', { ignoreCase: true });
  await waitForPlayerTurn(page);
  expect(await page.evaluate(() => window.__OPALESCENT_ENGINE__.enemies.some(e => e.isBoss))).toBe(true);
  await expect(page.locator('#stage-host canvas')).toBeVisible();
});

test('prepares reusable sounds and HUD art before the first input', async ({ page }) => {
  await page.addInitScript(() => {
    const rendered = new Set<AudioBuffer>();
    const track = (buffer: AudioBuffer) => {
      rendered.add(buffer);
      document.documentElement.dataset.sounds = String(rendered.size);
      return buffer;
    };
    const render = OfflineAudioContext.prototype.startRendering;
    OfflineAudioContext.prototype.startRendering = async function () {
      return track(await render.call(this));
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = async function (audioData, success, error) {
      const buffer = await decode.call(this, audioData, success, error);
      return track(buffer);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer && rendered.has(this.buffer)) document.documentElement.dataset.cachedSound = 'yes';
      return start.apply(this, args);
    };
  });
  const requests = new Set<string>();
  page.on('request', r => requests.add(new URL(r.url()).pathname));
  await open(page, '?battle=1');
  await expect(page.locator('#preparing')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-sounds', '14');
  expect(requests.has('/assets/cards/card_bodyguard_skill.webp')).toBe(true);
  expect(requests.has('/assets/bg/ult_duelist.webp')).toBe(true);
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  await expect(page.locator('html')).toHaveAttribute('data-cached-sound', 'yes');
});

test('the score waits for a gesture, then follows the run into its first act', async ({ page }) => {
  const tracks: string[] = [];
  page.on('request', (r) => { const m = r.url().match(/audio\/music\/(\w+)\.mp3/); if (m) tracks.push(m[1]); });
  await open(page);
  expect(tracks).toEqual([]);
  await page.keyboard.press('Enter');
  await expect.poll(() => tracks).toEqual(['title']);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_duelist');
  await expect.poll(() => tracks).toEqual(['title', 'act1']);
});
