import basics from '../src/basicMotion.json' with { type: 'json' };
import type { HeroId } from '../src/content';
import clips from '../src/duelistMotion.json' with { type: 'json' };
import { expect, open, test, unitPoint, waitForPlayerTurn } from './fixtures';

test('Oriel idle loops with a matching cast texture, hit mask and planted feet', async ({ page }) => {
  await open(page, '?battle=1&seed=2');
  const result = await page.evaluate(async (length) => {
    const actor = window.__OPALESCENT_STAGE__.actor('hero_duelist')!;
    const quarters = new Set<number>();
    const frames = new Set();
    const masks = new Set();
    const anchors = new Set();
    // Measure a full loop from the first rendered frame. Decode speed varies by GPU.
    const start = actor.inspectMotion().frame;
    let wrapped = false;
    let previous = -1;
    while (!wrapped || previous < start) {
      await new Promise(requestAnimationFrame);
      const info = actor.inspectMotion();
      if (actor.sprite.texture !== info.castTexture || !actor.mask) {
        throw new Error('Animation layers out of sync');
      }
      if (info.frame < 0) continue;
      quarters.add(Math.floor(4 * info.frame / length));
      frames.add(actor.sprite.texture);
      masks.add(actor.mask);
      anchors.add(info.contacts.join());
      const index = info.frame;
      if (previous > index) wrapped = true;
      previous = index;
    }
    return { quarters: quarters.size, frames: frames.size, masks: masks.size, anchors: anchors.size };
  }, clips.guard.cells * clips.guard.paths.length);
  // Check progress across the whole clip independently of the host's frame rate.
  expect(result.quarters).toBe(4);
  // Taps and the health bar keep the still silhouette while the drawing moves.
  expect(result.masks).toBe(1);
  expect(result.frames).toBeGreaterThan(1);
  expect(result.anchors).toBe(1);
  await page.setViewportSize({ width: 1024, height: 768 });
  const hero = await unitPoint(page, 'hero_duelist');
  await page.mouse.click(hero.x, hero.y);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.keyboard.press('Enter');
  await waitForPlayerTurn(page, 'hero_bodyguard');
  await page.waitForFunction(() => {
    const actor = window.__OPALESCENT_STAGE__.actor('hero_duelist')!;
    const info = actor.inspectMotion();
    return info.motion === 'idle' && info.frame >= 0 && actor.sprite.texture === info.castTexture;
  });
});

test('idle keeps advancing when decoding takes longer than a strip', async ({ page }) => {
  await page.addInitScript(() => {
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = new Proxy(decode, {
      async apply(target, receiver, args) {
        const bitmap = await Reflect.apply(target, receiver, args);
        // Hold a real decoded strip longer than its two frames at 24 fps.
        if (args[0] instanceof Blob) await new Promise(resolve => setTimeout(resolve, 180));
        return bitmap;
      }
    });
  });
  await open(page, '?battle=1&seed=2');
  await page.waitForFunction((cells) => {
    const actor = window.__OPALESCENT_STAGE__.actor('hero_duelist')!;
    return actor.inspectMotion().frame >= cells * 2;
  }, clips.guard.cells, { timeout: 10_000 });
});

test('Riposte holds a wide stance, then returns through Lunge with bounded decoded strips', async ({ page }) => {
  await open(page, '?battle=1&seed=8');
  const bar = page.locator('.lb.b');
  const skill = page.locator('.card.skill');
  await skill.click();
  await expect(skill).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => bar.evaluate((el) => el.getBoundingClientRect().height)).toBe(0);
  await skill.click();
  await waitForPlayerTurn(page, 'hero_crimson');
  await page.waitForFunction(() => {
    const info = window.__OPALESCENT_STAGE__.actor('hero_duelist')!.inspectMotion();
    return info.motion === 'riposte' && info.frame === 47;
  });
  await expect.poll(() => bar.evaluate((el) => el.getBoundingClientRect().height)).toBe(0);
  const result = await page.evaluate(async () => {
    const e = window.__OPALESCENT_ENGINE__;
    const a = window.__OPALESCENT_STAGE__.actor('hero_duelist')!;
    const oldTexture = a.sprite.texture;
    // Begin sampling in the same task as the cast. Control can return before
    // the Lunge follow-through has finished decoding and evicted the guard.
    const cast = e.confirmSelectedAbility();
    let attack = false;
    let enemyBars = false;
    let heroBars = false;
    let counterBars = false;
    let peak = 0;
    while (true) {
      await new Promise(requestAnimationFrame);
      const id = e.activeActionActorId;
      const bars = document.querySelector('.lb.b')!.getBoundingClientRect().height > 0;
      if (id?.startsWith('enemy_') && bars) enemyBars = true;
      if (id === 'hero_crimson' && bars) heroBars = true;
      if (id === 'hero_duelist' && bars) counterBars = true;
      const info = a.inspectMotion();
      peak = Math.max(info.decodedStrips, peak);
      if (info.motion === 'lunge' && info.frame >= 0) attack = true;
      if (a.sprite.texture !== info.castTexture) throw new Error('stale frame');
      if (e.activeUnitId === 'hero_bodyguard' && info.motion === 'idle' && info.frame >= 0) break;
    }
    await cast;
    return { peak, attack, enemyBars, heroBars, counterBars, released: oldTexture.destroyed };
  });
  const { peak, ...rest } = result;
  expect(peak).toBeGreaterThanOrEqual(1);
  expect(peak).toBeLessThanOrEqual(8);
  expect(rest).toEqual({ attack: true, enemyBars: true, heroBars: false, counterBars: true, released: true });
  await expect.poll(() => bar.evaluate((el) => el.getBoundingClientRect().height)).toBe(0);
});

test('consecutive enemies keep the cinematic bars until the next hero', async ({ page }) => {
  await open(page, '?battle=1&seed=8');
  const heights = await page.evaluate(async () => {
    const e = window.__OPALESCENT_ENGINE__;
    const [first, second] = e.enemies;
    e.turnQueue = [first.id, second.id, e.heroes[1].id];
    const bar = document.querySelector('.lb.b')!;
    const height = () => bar.getBoundingClientRect().height;
    const cast = e.confirmSelectedAbility();
    let full = false;
    let uninterrupted = true;
    while (!e.isPlayerTurn) {
      if (e.activeUnitId === first.id && height() === 48) full = true;
      if (e.activeUnitId === second.id && height() !== 48) uninterrupted = false;
      await new Promise(requestAnimationFrame);
    }
    await cast;
    return { full, uninterrupted, end: height() };
  });
  expect(heights).toEqual({ full: true, uninterrupted: true, end: 0 });
});

test('Vespera and Rook animate independently with fixed contacts and two strips each', async ({ page }) => {
  await open(page, '?battle=1&seed=8');
  await page.evaluate(async () => {
    const actors = ['hero_crimson', 'hero_bodyguard'].map(id => window.__OPALESCENT_STAGE__.actor(id)!);
    const anchors = actors.map(actor => actor.inspectMotion().contacts.join());
    const frames = actors.map(() => new Set<number>());
    while (frames.some(seen => seen.size < 6)) {
      await new Promise(requestAnimationFrame);
      actors.forEach((actor, i) => {
        const info = actor.inspectMotion();
        if (info.frame < 0) return;
        if (info.contacts.join() !== anchors[i] || info.decodedStrips > 2 ||
          actor.sprite.texture !== info.castTexture) {
          throw new Error('Idle lost alignment or exceeded the strip budget');
        }
        frames[i].add(info.frame);
      });
    }
  });
});

for (const act of [1, 2, 3]) {
  test(`the act ${act} boss animates with the same mask, shadow and strip budget as the party`, async ({ page }) => {
    await open(page, '?battle=1&seed=2');
    await page.evaluate(n => window.__OPALESCENT_ENGINE__.startWithParty('boss', n), act);
    await page.waitForFunction(() => {
      const boss = window.__OPALESCENT_ENGINE__.enemies.find(unit => unit.isBoss)!;
      return (window.__OPALESCENT_STAGE__.actor(boss.id)?.inspectMotion().frame ?? -1) >= 0;
    });
    await page.evaluate(async () => {
      const boss = window.__OPALESCENT_ENGINE__.enemies.find(unit => unit.isBoss)!;
      const actor = window.__OPALESCENT_STAGE__.actor(boss.id)!;
      const frames = new Set<number>();
      const anchors = actor.inspectMotion().contacts.join();
      while (frames.size < 8) {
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
}

test('matching enemies share a clip but idle out of step on a full battlefield', async ({ page }) => {
  await open(page, '?battle=1&seed=7');
  await page.waitForFunction(() => {
    const stage = window.__OPALESCENT_STAGE__;
    return window.__OPALESCENT_ENGINE__.allUnits.every(unit => (stage.actor(unit.id)?.inspectMotion().frame ?? -1) >= 0);
  });
  const result = await page.evaluate(async () => {
    const engine = window.__OPALESCENT_ENGINE__;
    const stage = window.__OPALESCENT_STAGE__;
    const actors = engine.allUnits.map(unit => stage.actor(unit.id)!);
    const frames = actors.map(() => new Set<number>());
    const anchors = actors.map(actor => actor.inspectMotion().contacts.join());
    const [left, , right] = engine.enemies;
    let independent = false;
    while (frames.some(seen => seen.size < 8)) {
      await new Promise(requestAnimationFrame);
      actors.forEach((actor, i) => {
        const info = actor.inspectMotion();
        if (info.contacts.join() !== anchors[i] || info.decodedStrips > (i === 0 ? 8 : 2) || info.frame < 0 ||
          actor.sprite.texture !== info.castTexture) {
          throw new Error('A full battlefield lost idle alignment or exceeded its strip budget');
        }
        frames[i].add(info.frame);
      });
      const delta = stage.actor(left.id)!.inspectMotion().frame - stage.actor(right.id)!.inspectMotion().frame;
      if (Math.abs(delta) > 12) independent = true;
    }
    return { count: actors.length, same: left.spritePath === right.spritePath, independent };
  });
  expect(result).toEqual({ count: 6, same: true, independent: true });
});

for (const [name, clip] of Object.entries(basics)) {
  test(`${name} strikes from idle and recovers with synchronized layers`, async ({ page }) => {
    // Morrow is one hero with a clip for each look.
    const man = name === 'morrow_man';
    if (man) await page.addInitScript(() => localStorage.setItem('opalescent_save_v1', JSON.stringify({ look: 'man' })));
    await open(page);
    const id = (man ? 'hero_morrow' : `hero_${name}`) as HeroId;
    await page.evaluate(id => {
      const engine = window.__OPALESCENT_ENGINE__;
      engine.ownedRoster = [id];
      engine.startNewRun();
      engine.chooseHero(id);
      engine.continueFromHero();
    }, id);
    await waitForPlayerTurn(page, id);
    await page.waitForFunction(id => (window.__OPALESCENT_STAGE__.actor(id)?.inspectMotion().frame ?? -1) >= 0, id);
    const frames = await page.evaluate(async id => {
      const actor = window.__OPALESCENT_STAGE__.actor(id)!;
      void window.__OPALESCENT_ENGINE__.confirmSelectedAbility();
      const seen = new Set<number>();
      const start = performance.now();
      do {
        await new Promise(requestAnimationFrame);
        const info = actor.inspectMotion();
        if (info.decodedStrips > 8) throw new Error('Exceeded strip budget');
        if (info.frame < 0) continue;
        if (actor.sprite.texture !== info.castTexture || !actor.mask) {
          throw new Error('Animation layers out of sync');
        }
        if (info.motion === 'basic') seen.add(info.frame);
        if (info.motion === 'idle' && seen.size) break;
      } while (performance.now() - start < 3000);
      return [...seen];
    }, id);
    expect(frames).toContain(clip.impact);
    await page.waitForFunction(id => window.__OPALESCENT_STAGE__.actor(id)?.inspectMotion().motion === 'idle', id);
  });
}
