import basics from '../src/basicMotion.json' with { type: 'json' };
import { expect, open, test, waitForPlayerTurn } from './fixtures';

test('Oriel Riposte and Lunge animate with synchronized layers and bounded decoded strips', async ({ page }) => {
  await open(page, '?battle=1&seed=8', { defaultSettings: true });
  const bar = page.locator('.lb.b');
  const skill = page.locator('.card.skill');
  await skill.click();
  await expect(skill).toHaveAttribute('aria-pressed', 'true');
  await skill.click();
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.waitForFunction(() => {
    const info = window.__OPALESCENT_STAGE__.actor('hero_duelist')!.inspectMotion();
    return info.motion === 'riposte' && info.frame === 47;
  });
  const result = await page.evaluate(async () => {
    const e = window.__OPALESCENT_ENGINE__;
    const a = window.__OPALESCENT_STAGE__.actor('hero_duelist')!;
    const oldTexture = a.sprite.texture;
    const cast = e.confirmSelectedAbility();
    let attack = false;
    let enemyBars = false;
    let counterBars = false;
    let peak = 0;
    while (true) {
      await new Promise(requestAnimationFrame);
      const id = e.activeActionActorId;
      const bars = document.querySelector('.lb.b')!.getBoundingClientRect().height > 0;
      if (id?.startsWith('enemy_') && bars) enemyBars = true;
      if (id === 'hero_duelist' && bars) counterBars = true;
      const info = a.inspectMotion();
      peak = Math.max(info.decodedStrips, peak);
      if (info.motion === 'lunge' && info.frame >= 0) attack = true;
      if (a.sprite.texture !== info.castTexture || !a.mask) throw new Error('Animation layers out of sync');
      if (e.activeUnitId === 'hero_bodyguard' && info.motion === 'idle' && info.frame >= 0) break;
    }
    await cast;
    return { peak, attack, enemyBars, counterBars, released: oldTexture.destroyed };
  });
  expect(result.peak).toBeGreaterThanOrEqual(1);
  expect(result.peak).toBeLessThanOrEqual(8);
  expect({ attack: result.attack, enemyBars: result.enemyBars, counterBars: result.counterBars, released: result.released })
    .toEqual({ attack: true, enemyBars: true, counterBars: true, released: true });
  await expect.poll(() => bar.evaluate((el) => el.getBoundingClientRect().height)).toBe(0);
});

test('a boss and full battlefield animate within the strip budget and keep planted contacts', async ({ page }) => {
  await open(page, '?battle=1&seed=7', { defaultSettings: true });
  await page.waitForFunction(() => {
    const stage = window.__OPALESCENT_STAGE__;
    return window.__OPALESCENT_ENGINE__.allUnits.every((unit) => (stage.actor(unit.id)?.inspectMotion().frame ?? -1) >= 0);
  });
  await page.evaluate(async () => {
    const stage = window.__OPALESCENT_STAGE__;
    const actors = window.__OPALESCENT_ENGINE__.allUnits.map((unit) => stage.actor(unit.id)!);
    const anchors = actors.map((actor) => actor.inspectMotion().contacts.join());
    const frames = actors.map(() => new Set<number>());
    while (frames.some((seen) => seen.size < 4)) {
      await new Promise(requestAnimationFrame);
      actors.forEach((actor, i) => {
        const info = actor.inspectMotion();
        if (info.contacts.join() !== anchors[i] || info.decodedStrips > (i === 0 ? 8 : 2) || info.frame < 0 ||
          actor.sprite.texture !== info.castTexture) {
          throw new Error('Battlefield lost idle alignment or exceeded its strip budget');
        }
        frames[i].add(info.frame);
      });
    }
  });
  await page.evaluate(() => window.__OPALESCENT_ENGINE__.startWithParty('boss', 1));
  await page.waitForFunction(() => {
    const boss = window.__OPALESCENT_ENGINE__.enemies.find((unit) => unit.isBoss)!;
    return (window.__OPALESCENT_STAGE__.actor(boss.id)?.inspectMotion().frame ?? -1) >= 0;
  });
  await page.evaluate(async () => {
    const boss = window.__OPALESCENT_ENGINE__.enemies.find((unit) => unit.isBoss)!;
    const actor = window.__OPALESCENT_STAGE__.actor(boss.id)!;
    const anchors = actor.inspectMotion().contacts.join();
    const frames = new Set<number>();
    while (frames.size < 4) {
      await new Promise(requestAnimationFrame);
      const info = actor.inspectMotion();
      if (info.contacts.join() !== anchors || info.decodedStrips > 2 || info.frame < 0 ||
        actor.sprite.texture !== info.castTexture) {
        throw new Error(`${boss.name} idle lost alignment or exceeded the strip budget`);
      }
      frames.add(info.frame);
    }
  });
});

test('a hero basic strike plays through impact and recovers to idle', async ({ page }) => {
  await open(page, '', { defaultSettings: true });
  await page.evaluate(() => {
    const engine = window.__OPALESCENT_ENGINE__;
    engine.ownedRoster = ['hero_morrow'];
    engine.startNewRun();
    engine.chooseHero('hero_morrow');
    engine.continueFromHero();
  });
  await waitForPlayerTurn(page, 'hero_morrow');
  await page.waitForFunction(() => (window.__OPALESCENT_STAGE__.actor('hero_morrow')?.inspectMotion().frame ?? -1) >= 0);
  const frames = await page.evaluate(async () => {
    const actor = window.__OPALESCENT_STAGE__.actor('hero_morrow')!;
    void window.__OPALESCENT_ENGINE__.confirmSelectedAbility();
    const seen = new Set<number>();
    const start = performance.now();
    do {
      await new Promise(requestAnimationFrame);
      const info = actor.inspectMotion();
      if (info.decodedStrips > 8) throw new Error('Exceeded strip budget');
      if (info.frame < 0) continue;
      if (actor.sprite.texture !== info.castTexture || !actor.mask) throw new Error('Animation layers out of sync');
      if (info.motion === 'basic') seen.add(info.frame);
      if (info.motion === 'idle' && seen.size) break;
    } while (performance.now() - start < 3000);
    return [...seen];
  });
  expect(frames).toContain(basics.morrow.impact);
  await page.waitForFunction(() => window.__OPALESCENT_STAGE__.actor('hero_morrow')?.inspectMotion().motion === 'idle');
});
