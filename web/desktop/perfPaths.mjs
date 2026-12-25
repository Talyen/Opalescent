// The ways through the game that `npm run perf` plays. Each starts from a fresh page with a save that owns everything.

const PARTIES = [
  ['hero_duelist', 'hero_crimson', 'hero_bodyguard'],
  ['hero_flora', 'hero_melanthe', 'hero_ysabel'],
  ['hero_sevra', 'hero_ondine', 'hero_morrow']
];
const E = '__OPALESCENT_ENGINE__';
const test = (setup) => `${E}.startTest(${JSON.stringify({ act: 1, party: PARTIES[0], ...setup })}), 0`;

/** Every hero uses each ability in turn while enemies answer. Nobody is allowed to die. */
async function fight({ run, step, wait, until }, seconds) {
  await until(`${E}.isPlayerTurn`);
  const end = Date.now() + seconds * 1000;
  let turn = 0;
  while (Date.now() < end) {
    if (await run(`${E}.isPlayerTurn && !${E}.isBusy`)) {
      const kind = ['basic', 'skill', 'ultimate'][Math.floor(turn++ / 3) % 3];
      const who = await run(`(() => { const e = ${E};
        for (const h of e.heroes) Object.assign(h, { currentHP: h.maxHP, sanity: 10, skillCooldown: 0, ultimateCooldown: 0 });
        for (const x of e.enemies) x.currentHP = x.maxHP;
        const id = e.activeUnitId; e.selectAbility('${kind}'); return id; })()`);
      await step(`${who} ${kind}`);
      await wait(350);
      await run(`(${E}.isPlayerTurn && !${E}.isBusy && ${E}.selectAbility('${kind}')), 0`);
    }
    await wait(50);
  }
}

/** Picks the first offer and moves on, wherever the run stands. */
async function choose(t) {
  await t.wait(1200);
  await t.click('.offer:not([data-unavailable="true"])');
  await t.wait(500);
  await t.click('#s-confirm');
  await t.wait(1500);
  if (await t.run(`!!document.querySelector('#s-go')?.getClientRects().length`)) await t.click('#s-go');
  await t.wait(1500);
}

export const paths = [
  {
    // An almost empty page. If this drops frames, the computer is busy and nothing below can be trusted.
    name: 'control', setUp: `__OPALESCENT_STAGE__.setPaused(true), document.getElementById('app').style.display = 'none', 0`,
    async play({ wait }) { await wait(5000); }
  },
  { name: 'title', cold: true, async play({ step, wait }) { await step('title settles'); await wait(12_000); } },
  {
    name: 'heroes', async play(t) {
      await t.click('#t-heroes');
      await t.wait(1500);
      const ids = await t.run(`[...document.querySelectorAll('.hub-hero[data-hero]')].map((e) => e.dataset.hero)`);
      for (const id of ids) { await t.click(`.hub-hero[data-hero="${id}"]`); await t.wait(1100); }
      const sections = await t.run(`[...document.querySelectorAll('[data-section]')].map((e) => e.dataset.section)`);
      for (const s of sections) { await t.click(`[data-section="${s}"]`); await t.wait(700); }
      await t.wait(3000);
    }
  },
  {
    name: 'summon', async play(t) {
      await t.click('#t-summon');
      await t.wait(2000);
      await t.click('#h-pull');
      await t.wait(7000);
      for (let i = 0; i < 4 && await t.run(`!!document.querySelector('.summoning, .summoned')`); i++) { await t.key('Return'); await t.wait(900); }
      await t.wait(800);
      await t.click('[data-banner="standard"]');
      await t.wait(1200);
      await t.click('#h-pull10');
      await t.wait(7000);
      for (let i = 0; i < 14 && await t.run(`!!document.querySelector('.summoning')`); i++) { await t.key('Return'); await t.wait(1400); }
      await t.wait(1500);
    }
  },
  {
    name: 'menus', async play(t) {
      await t.click('#t-goals');
      await t.wait(1500);
      await t.click('#h-title');
      await t.wait(1200);
      await t.click('#t-settings');
      await t.wait(1200);
      await t.key('Escape');
      await t.wait(800);
      await t.click('#t-collections');
      await t.wait(2000);
      await t.step('scrolling collections');
      await t.wheel({ x: Math.round(t.width / 2), y: Math.round(t.height * 0.6) }, 40, 90);
      await t.wait(800);
      await t.click('[data-action="tile:0"]');
      await t.wait(1500);
      for (let i = 0; i < 4; i++) { await t.click('[data-action="next"]'); await t.wait(1000); }
    }
  },
  {
    name: 'new-run', async play(t) {
      await t.click('#t-go');
      await t.wait(1500);
      for (let i = 0; i < 6 && !await t.run(`${E}.screen === 'battle'`); i++) await choose(t);
      await t.until(`${E}.isPlayerTurn`);
      await t.wait(1500);
    }
  },
  ...PARTIES.map((party, i) => ({
    name: `battle-${i + 1}`, async play(t) {
      await t.step('entering battle');
      await t.run(test({ stop: ['battle', 'elite', 'battle'][i], act: i + 1, party }));
      await fight(t, 34);
    }
  })),
  { name: 'boss', async play(t) { await t.step('entering boss'); await t.run(test({ stop: 'boss', act: 3 })); await fight(t, 25); } },
  {
    name: 'hud', async play(t) {
      await t.run(test({ stop: 'battle' }));
      await t.until(`${E}.isPlayerTurn`);
      await t.wait(1000);
      for (const k of ['1', '2', '3', 'a', 'd', '1']) { await t.step(`key ${k}`); await t.key(k); await t.wait(500); }
      for (const k of ['p', 'Escape', 'm', 'Escape']) { await t.step(`key ${k}`); await t.key(k); await t.wait(1200); }
      await t.step('mouse across the field');
      for (let i = 0; i <= 90; i++) {
        t.hover({ x: Math.round(t.width * i / 90), y: Math.round(t.height * 0.55) });
        await t.wait(16);
      }
      await t.step('idling');
      await t.wait(5000);
    }
  },
  {
    // A won battle, then every kind of stop on the road, each entered the way a run enters it.
    name: 'road', async play(t) {
      await t.run(test({ stop: 'battle' }));
      await t.until(`${E}.isPlayerTurn`);
      await t.wait(1500);
      await t.step('winning a battle');
      await t.run(`${E}.endBattle(true), 0`);
      await t.wait(2500);
      await choose(t);
      for (const stop of ['route', 'camp', 'curio', 'event', 'spoils', 'battle', 'elite', 'boss']) {
        await t.step(`entering ${stop}`);
        await t.run(`${E}.jumpTo('${stop}'), 0`);
        await t.wait(2600);
      }
    }
  },
  {
    name: 'result', async play(t) {
      for (const stop of ['victory', 'defeat']) {
        await t.step(stop);
        await t.run(test({ stop, act: 3 }));
        await t.wait(4000);
      }
      await t.click('#r-title');
      await t.wait(2500);
    }
  }
];
