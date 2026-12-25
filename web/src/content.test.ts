/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { heroArt, MAIN_HERO, makeActBoss, makeAllHeroes, makeEnemy, makeEncounter, makeHero, painting } from './content';
import basics from './basicMotion.json';
import duelist from './duelistMotion.json';
import enemyIdles from './enemyMotion.json';
import { ENEMIES, PACKS, type EnemyKey } from './enemies';
import { ACTS, FINAL_ACT } from './engine';
import { FOOTING } from './grounding';
import { battleArt, heroMeasurements } from './heroScale';
import { dress, LOOKS, morrowArt, setLook } from './look';
import { motionClips } from './motion';
import { AFFLICTIONS, VIRTUES } from './afflictions';
import { CROWN_DESCRIPTION, curioArt, EVENT_CURIOS, REWARDS } from './rewards';
import { closeupOf } from './ui/closeup';
import { abilityText, statuses } from './ui/combatantInfo';
import { PLACES } from './discoveries';
import { itemArt, offerArt, roadArt } from './ui/screens/event';
import { KEYWORDS } from './keywords';
import { cssVar, PALETTE, type PaletteToken } from './palette';
import type { Ability, Combatant } from './types';

// Resolved by Vite at transform time, so keys keep the files' exact case.
const shippedAssets = new Set(
  Object.keys(import.meta.glob('../public/assets/**/*.{png,jpg,webp}')).map((k) => k.replace('../public/', ''))
);
const sources = import.meta.glob<string>(['./**/*.ts', './*.css', '!./**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
// Vitest stubs CSS modules (even ?raw) as empty, so read the stylesheet from disk.
const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
sources['./styles.css'] = css;
const heroes = makeAllHeroes();
const enemies = (Object.keys(ENEMIES) as EnemyKey[]).map(key => makeEnemy(key, 0));
const roster: Combatant[] = [...heroes, ...enemies];

describe('roster content', () => {
  it('fields every enemy with independent copies of the same minion around each elite', () => {
    // Act bosses bring each of their attendants in turn.
    const seen = new Set([1, 2, 3].flatMap((act) => [0, 0.99].flatMap((roll) => makeActBoss(act, 3, roll).map(e => e.spritePath))));
    for (const stop of Object.keys(PACKS) as (keyof typeof PACKS)[]) {
      PACKS[stop].forEach(([leader, follower], i) => {
        const pack = makeEncounter(stop, (i + 0.5) / PACKS[stop].length);
        expect(new Set(pack.map(e => e.id)).size).toBe(3);
        const [left, elite, right] = pack;
        expect(elite.name).toBe(ENEMIES[leader].name);
        expect(left.name).toBe(ENEMIES[follower].name);
        expect(left.spritePath).toBe(right.spritePath);
        expect(left.baseHeight).toBeLessThan(elite.baseHeight);
        expect(left.abilities).toEqual(right.abilities);
        expect(left.abilities[1].effects).not.toBe(right.abilities[1].effects);
        expect(left.status).not.toBe(right.status);
        for (const e of pack) seen.add(e.spritePath);
      });
    }
    expect(seen).toEqual(new Set(enemies.map(e => e.spritePath)));
    expect(new Set(enemies.flatMap(e => e.abilities.map(a => a.name))).size).toBe(2 * enemies.length);
  });

  it('gives each act a boss that stands at the front and changes at half Health', () => {
    for (const act of [1, 2, 3]) {
      const bosses = makeActBoss(act).filter((e) => e.isBoss);
      expect(bosses, `act ${act}`).toHaveLength(1);
      expect(bosses[0].slotIndex).toBe(1);
      expect(bosses[0].bossPhase?.status).toBeTruthy();
    }
    expect(makeActBoss(1, 2).map((e) => e.slotIndex)).toEqual([0, 1]);
  });

  it('ends the run on the largest fight: the final boss and its attendants have more Health than any Act III Elite', () => {
    const health = (pack: { maxHP: number }[]) => pack.reduce((sum, e) => sum + e.maxHP, 0);
    const final = health(makeActBoss(FINAL_ACT));
    for (const pool of ['procession', 'choir'] as const) {
      for (let i = 0; i < PACKS[pool].length; i++) {
        const elite = makeEncounter(pool, (i + 0.5) / PACKS[pool].length, true, 3, ACTS[FINAL_ACT - 1].health);
        expect(health(elite), elite.map((e) => e.name).join(', ')).toBeLessThan(final);
      }
    }
  });

  it('gives only heroes an Ultimate and keeps combatant IDs unique', () => {
    expect(new Set(roster.map((c) => c.id)).size).toBe(roster.length);
    const abilityIds = roster.flatMap((c) => c.abilities.map((a) => `${c.id}:${a.id}`));
    expect(new Set(abilityIds).size).toBe(abilityIds.length);
    for (const c of roster) {
      expect(c.abilities.map((a) => a.kind), c.id).toEqual(c.isHero ? ['basic', 'skill', 'ultimate'] : ['basic', 'skill']);
      expect(c.currentHP, c.id).toBe(c.maxHP);
    }
  });

  it('follows the cooldown rules: free Basics, ready Skills, Ultimates locked on Turn 1', () => {
    for (const c of roster) {
      const [basic, skill, ult] = c.abilities;
      expect(basic.cooldownTurns ?? 0, basic.id).toBe(0);
      expect(skill.cooldownTurns, skill.id).toBeGreaterThanOrEqual(1);
      if (!c.isHero) continue;
      expect(ult.cooldownTurns, ult.id).toBeGreaterThanOrEqual(3);
      expect(ult.initialCooldown, ult.id).toBeGreaterThanOrEqual(1);
      if (c.isHero) expect(skill.initialCooldown ?? 0, skill.id).toBe(0);
    }
  });

  it('keeps hero ability names to one word', () => {
    for (const a of heroes.flatMap((h) => h.abilities)) expect(a.name, a.id).toMatch(/^\S+$/);
  });

  it('describes every effect an ability resolves', () => {
    const check = (a: Ability, needle: string) => expect(a.description, a.id).toContain(needle);
    for (const c of roster) {
      for (const a of c.abilities) {
        for (const eff of a.effects) {
          switch (eff.type) {
            case 'damage': {
              const side = a.targetScope === 'allEnemies' ? (c.isHero ? ' to all enemies' : ' to every hero') : '';
              check(a, `Deal ${eff.amount} ${KEYWORDS[eff.damageType].label} damage${side}`);
              if (eff.leech) check(a, 'Leech');
              if (eff.partyLeech) check(a, 'Every hero Leeches');
              if (eff.sanityDrain) check(a, `Drain ${eff.sanityDrain} Sanity`);
              break;
            }
            case 'detonate':
              expect(a.description, a.id).toMatch(new RegExp(`Trigger all enemy [^\\n]*${KEYWORDS[eff.status].label}[^\\n]* at once`));
              break;
            case 'hpCost':
              check(a, `Pay ${eff.amount} Health`);
              break;
            case 'riposte':
              check(a, 'Parry the next attack and counter with Bleed');
              break;
            case 'shield':
              check(a, `${eff.amount} Block`);
              break;
            case 'armor':
              check(a, `${eff.amount} Armor`);
              break;
            case 'forge':
              check(a, `${eff.amount} Forge`);
              break;
            case 'thorns':
              check(a, `${eff.amount} Thorns`);
              break;
            case 'sanity':
              check(a, `${eff.amount} Sanity`);
              break;
            case 'heal':
              check(a, `${eff.amount}`);
              break;
          }
        }
      }
    }
  });

  it('starts every number low', () => {
    for (const c of roster) {
      expect(c.maxHP, c.id).toBeLessThanOrEqual(c.isBoss ? 40 : 20);
      expect(c.sanity, c.id).toBeLessThanOrEqual(10);
      for (const eff of c.abilities.flatMap((a) => a.effects)) {
        if ('amount' in eff) expect(eff.amount, c.id).toBeLessThanOrEqual(4);
      }
    }
  });

  it('describes abilities without the retired Opalescent keywords', () => {
    for (const a of roster.flatMap((c) => c.abilities)) {
      expect(a.description, a.id).not.toMatch(/\b(Strike|Foes?|All(y|ies)|Guard|Marked?|Crit|Execute|Ward|Lifesteal|Composure)\b/);
    }
  });

  it('targets a single combatant or a whole side, matching the effects', () => {
    for (const a of heroes.flatMap((h) => h.abilities)) {
      const hitsFoes = a.effects.some((e) => e.type === 'damage');
      expect(a.targetScope.endsWith('Enemy') || a.targetScope === 'allEnemies', a.id).toBe(hitsFoes);
    }
  });
});

describe('assets', () => {
  const assetPaths = roster.flatMap((c) => [
    c.spritePath,
    c.portraitPath,
    ...(c.ultimateArtPath ? [c.ultimateArtPath] : []),
    ...c.abilities.map((a) => a.cardArt).filter(Boolean)
  ]);

  it('uses relative assets/ paths that ship in public/ with exact filename case', () => {
    expect(shippedAssets.size).toBeGreaterThan(0);
    for (const p of new Set(assetPaths)) {
      expect(p, p).toMatch(/^assets\//);
      expect(shippedAssets.has(p), `missing public/${p}`).toBe(true);
    }
  });

  it('draws Morrow whole in either look, and moves a saved Morrow into the one chosen now', () => {
    const saved = makeHero(MAIN_HERO, 1);
    try {
      for (const as of LOOKS) {
        setLook(as);
        const { spritePath, portraitPath, ultimateArtPath } = morrowArt(as);
        for (const path of [spritePath, portraitPath, ultimateArtPath]) expect(shippedAssets.has(path), path).toBe(true);
        expect(heroMeasurements.has(spritePath), spritePath).toBe(true);
        expect(FOOTING[spritePath], spritePath).toBeTruthy();
        expect(Object.keys(motionClips.get(spritePath) ?? {}).sort(), spritePath).toEqual(['basic', 'idle']);
        expect(makeHero(MAIN_HERO, 1)).toMatchObject({ spritePath, portraitPath, ultimateArtPath });
        expect(painting(heroArt(MAIN_HERO), 'key')).toContain('--face:');
        expect(dress(saved)).toMatchObject({ slotIndex: 1, spritePath, portraitPath, ultimateArtPath });
      }
    } finally {
      setLook('woman');
    }
  });

  it('ships every assets/ path that UI and stage code reference', () => {
    const referenced = Object.values(sources).flatMap((text) => text.match(/\bassets\/(?:animations|bg|cards|sprites)\/[\w-]+\.\w+/g) ?? []);
    expect(referenced.length).toBeGreaterThan(0);
    for (const p of new Set(referenced)) expect(shippedAssets.has(p), `missing public/${p}`).toBe(true);
  });

  it('ships a painting for every curio', () => {
    for (const curio of [...REWARDS.map((r) => r.curio), ...Object.values(EVENT_CURIOS)]) {
      if (curio) expect(shippedAssets.has(curioArt(curio.id)), curio.id).toBe(true);
    }
  });

  it('ships a short, grounded basic for every hero alongside Oriel’s lunge', () => {
    const expected = heroes.filter(h => h.id !== 'hero_duelist').map(h => h.id);
    // Morrow has one for each look.
    expect(new Set(Object.keys(basics).map(key => `hero_${key}`))).toEqual(new Set([...expected, 'hero_morrow_man']));
    for (const [key, clip] of Object.entries(basics)) {
      const frames = clip.paths.length * clip.cells;
      expect(clip.impact / clip.fps, key).toBeGreaterThanOrEqual(0.2);
      expect(clip.impact / clip.fps, key).toBeLessThanOrEqual(0.3);
      expect(frames / clip.fps, key).toBeLessThanOrEqual(0.7);
      expect(clip.poses, key).toHaveLength(frames);
      for (const pose of clip.poses) expect(Object.keys(pose.contacts).length, key).toBeGreaterThanOrEqual(2);
      expect((clip.width + 2 * clip.pad) * (clip.height + 2 * clip.pad) * clip.cells * 8, key)
        .toBeLessThan(11 * 1024 ** 2);
      for (const path of clip.paths) expect(shippedAssets.has(path), path).toBe(true);
    }
  });

  it('fields Oriel in a guard that every one of her actions leaves from and returns to', () => {
    const still = battleArt('assets/sprites/hero_duelist.webp');
    expect(still).toBe('assets/sprites/hero_duelist_guard.webp');
    expect(shippedAssets.has(still)).toBe(true);
    const { guard, lunge, riposte } = duelist;
    for (const [name, clip] of Object.entries({ guard, lunge, riposte })) {
      // One scale and one floor, or she would jump between clips.
      expect(clip.bounds.width / clip.width, name).toBeCloseTo(clip.bounds.height / clip.height, 1);
      expect(clip.poses, name).toHaveLength(name === 'guard' ? 0 : clip.paths.length * clip.cells);
      for (const path of clip.paths) expect(shippedAssets.has(path), path).toBe(true);
    }
    expect(lunge.counterFrom).toBeLessThan(lunge.impact);
    expect(lunge.impact / lunge.fps).toBeLessThanOrEqual(0.4);
  });

  it('ships a complete, bounded idle for every non-boss enemy', () => {
    const expected = enemies.filter(e => !e.isBoss).map(e => e.id);
    expect(new Set(Object.keys(enemyIdles).map(key => `enemy_${key}`))).toEqual(new Set(expected));
    for (const [key, clip] of Object.entries(enemyIdles)) {
      expect(clip.paths.length * clip.cells, key).toBe(184);
      expect((clip.width + 2 * clip.pad) * (clip.height + 2 * clip.pad) * clip.cells * 8, key)
        .toBeLessThan(7.6 * 1024 ** 2);
      for (const [i, path] of clip.paths.entries()) {
        expect(path).toBe(`assets/animations/enemy_${key}_idle_${String(i).padStart(2, '0')}.webp`);
        expect(shippedAssets.has(path), path).toBe(true);
      }
    }
  });

  it('ships a full-size idle for every hero, standing where the still stands', () => {
    const videos = new Set(Object.keys(import.meta.glob('../public/assets/animations/*.mp4')).map((k) => k.replace('../public/', '')));
    expect(videos.size).toBe(heroMeasurements.size);
    for (const [sprite, still] of heroMeasurements) {
      const clip = closeupOf(sprite)!;
      expect(videos.has(clip.path), sprite).toBe(true);
      expect(clip.bounds.width / clip.width, sprite).toBeCloseTo(clip.bounds.height / clip.height, 1);
      // Trimmed to the figure, so its lowest row is within a few pixels of the footline.
      expect(Math.abs(clip.bounds.bottom), sprite).toBeLessThan(12);
      expect(clip.height, sprite).toBeGreaterThan(still.height * 0.9);
    }
  });

  it('ships runtime stills as WebP only', () => {
    for (const p of shippedAssets) expect(p, p).toMatch(/\.webp$/);
  });

  it('ships every place, road and reward, with each reward as an object too', () => {
    const paths = [
      ...Object.values(PLACES),
      ...(['battle', 'elite', 'event', 'camp'] as const).map(roadArt),
      ...REWARDS.flatMap((r) => [offerArt(r.id), itemArt(r.id)])
    ];
    for (const path of paths) expect(shippedAssets.has(path), path).toBe(true);
  });

  it('gives every hero card art', () => {
    for (const a of heroes.flatMap((h) => h.abilities)) expect(a.cardArt, a.id).not.toBe('');
  });
});

describe('copy rules', () => {
  it('keeps tooltip effects on separate lines without periods', () => {
    const descriptions = [
      ...roster.flatMap(unit => unit.abilities.map(ability => ability.description)),
      ...heroes.flatMap(h => h.leaderTrait ? [h.leaderTrait.description] : []),
      ...Object.values(KEYWORDS).map(keyword => keyword.description),
      ...VIRTUES.map(virtue => virtue.desc),
      ...AFFLICTIONS.map(affliction => affliction.desc),
      ...REWARDS.map(reward => reward.detail),
      CROWN_DESCRIPTION,
      ...statuses({ ...heroes[0], riposte: true, shield: 2, sanity: 3 }).map(status => status.desc)
    ];
    for (const text of descriptions) {
      expect(text, text).not.toContain('.');
      for (const line of text.split('\n')) expect(line.trim(), text).not.toBe('');
    }
  });

  it('preserves the second effect when Tithe costs no Health', () => {
    const crimson = { ...heroes.find(h => h.id === 'hero_crimson')!, currentHP: 1 };
    expect(abilityText(crimson, crimson.abilities[1])).toBe('No cost at 1 Health\nDeal 2 Bleed damage to all enemies\nFrayed: Deal 1 more damage');
  });

  it('uses no middle dots in source copy', () => {
    expect(Object.keys(sources)).toContain('./main.ts');
    for (const [file, text] of Object.entries(sources)) expect(text.includes('·'), file).toBe(false);
  });

  it('uses no em dashes in source copy', () => {
    for (const [file, text] of Object.entries(sources)) expect(text.includes('\u2014'), file).toBe(false);
  });
});

describe('palette', () => {
  it('mirrors every palette.ts token in styles.css :root', () => {
    for (const [token, hex] of Object.entries(PALETTE)) {
      expect(css, token).toContain(`${cssVar(token as PaletteToken)}: ${hex};`);
    }
  });

  it('keeps raw colors out of rules: only palette tokens, black shadows and keyword vars', () => {
    const rules = css.slice(css.indexOf('/* Motion & Scale */'));
    expect(rules.match(/#[0-9a-fA-F]{6}\b/g) ?? []).toEqual([]);
    expect((rules.match(/rgba\([^)]*\)/g) ?? []).filter((c: string) => !c.startsWith('rgba(0, 0, 0,'))).toEqual([]);
  });
});
