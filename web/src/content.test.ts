/// <reference types="node" />
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AUDIO_FILES } from './audio';
import {
  ACT_LANDSCAPES, BATTLE_BACKGROUNDS, FINAL_LANDSCAPE, HERO_ROLES, strengthen, heroArt, LANDSCAPES, MAIN_HERO, makeActBoss, makeAllHeroes,
  makeEnemy, makeEncounter, makeHero, painting, ROSTER, small, STACKS, SUMMONABLE, weaponArt
} from './content';
import basics from './basicMotion.json';
import duelist from './duelistMotion.json';
import enemyIdles from './enemyMotion.json';
import { BURDENS, DEEPS } from './deeps';
import { ENEMIES, PACKS, type EnemyKey } from './enemies';
import { ACTS, CombatEngine, FINAL_ACT } from './engine';
import { FOOTING } from './grounding';
import { battleArt, heroMeasurements } from './heroScale';
import { dress, LOOKS, morrowArt, setLook } from './look';
import { motionClips } from './motion';
import { TRACKS } from './music';
import { AFFLICTIONS, VIRTUES } from './afflictions';
import { CHARMS, charmArt, WEAPON_PASSIVES } from './progression';
import { CROWN_DESCRIPTION, curioArt, EVENT_CURIOS, familyOf, RESONANCES, REWARDS } from './rewards';
import { seededRng } from './rng';
import { SANCTUM_ROTATIONS } from './sanctum';
import { TECHNIQUES } from './techniques';
import { closeupOf } from './ui/closeup';
import { abilityText, statuses } from './ui/combatantInfo';
import { PLACES } from './discoveries';
import { GLOSSARY } from './ui/guide';
import { eventArt, EVENTS, itemArt, offerArt, roadArt } from './ui/screens/event';
import { extractKeywordIds, KEYWORDS, type KeywordId } from './keywords';
import { cssVar, PALETTE, type PaletteToken } from './palette';
import type { Ability, Combatant } from './types';

// Resolved by Vite at transform time, so keys keep the files' exact case.
const shippedAssets = new Set(
  Object.keys(import.meta.glob('../public/assets/**/*.{png,jpg,webp}')).map((k) => k.replace('../public/', ''))
);
const sources = import.meta.glob<string>(['./**/*.ts', './*.css', '!./**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
const testSources = import.meta.glob<string>(['./**/*.test.ts', '../e2e/**/*.ts'], { query: '?raw', import: 'default', eager: true });
// Vitest stubs CSS modules (even ?raw) as empty, so read all stylesheets from disk.
const stylesheets: Record<string, string> = {};
for (const file of ['styles.css', 'scenes.css', 'choices.css', 'collections.css']) {
  const text = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
  stylesheets[file] = text;
  sources[`./${file}`] = text;
}
const css = stylesheets['styles.css'];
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
    const final = health(strengthen(makeActBoss(FINAL_ACT), ACTS[FINAL_ACT - 1].health.boss));
    for (const pool of ['procession', 'choir'] as const) {
      for (let i = 0; i < PACKS[pool].length; i++) {
        const elite = makeEncounter(pool, (i + 0.5) / PACKS[pool].length, true, 3, ACTS[FINAL_ACT - 1].health.elite);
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
              if (eff.against) check(a, `, or ${eff.amount + eff.against.amount} against ${eff.against.state === 'delayed' ? 'Delayed' : KEYWORDS[eff.against.state].label}`);
              if (eff.leech) check(a, 'Leech');
              if (eff.partyLeech) check(a, 'Every hero Leeches');
              if (eff.sanityDrain) check(a, `Drain ${eff.sanityDrain} Sanity`);
              break;
            }
            case 'detonate':
              expect(a.description, a.id).toMatch(new RegExp(`Detonate all enemy [^\\n]*${KEYWORDS[eff.status].label}`));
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

  it('gives each Act I pack a distinct minion, keeps Morrow out of summons, and assigns every curio to a family', () => {
    const vigilMinions = PACKS.vigil.map(([, follower]) => follower);
    expect(new Set(vigilMinions).size).toBe(vigilMinions.length);
    expect(SUMMONABLE).not.toContain(MAIN_HERO);
    expect(sources['./banners.ts']).not.toMatch(/\bROSTER\b/);
    for (const curio of [...REWARDS.flatMap((r) => (r.curio ? [r.curio] : [])), ...Object.values(EVENT_CURIOS)]) {
      expect(familyOf(curio.id), curio.id).toBeTruthy();
    }
  });

  it('gives every hero a leader trait, role, and second forms for Basic, Skill and Ultimate', () => {
    for (const id of ROSTER) {
      expect(HERO_ROLES[id], id).toBeTruthy();
      expect(TECHNIQUES[id].map((t) => t.kind), id).toEqual(['basic', 'skill', 'ultimate']);
    }
    for (const h of heroes) expect(h.leaderTrait, h.id).toBeTruthy();
  });

  it('keeps Sanity drain off pack minion Basics (except Funeral Shade) and caps Basic drain at 1 (except Red Duelist and Witch vs Frayed)', () => {
    const packMinions = new Set<EnemyKey>(Object.values(PACKS).flat().map(([, follower]) => follower));
    for (const key of Object.keys(ENEMIES) as EnemyKey[]) {
      const basic = makeEnemy(key, 0).abilities[0];
      const dmg = basic.effects.find((e) => e.type === 'damage');
      const drain = dmg?.type === 'damage' ? (dmg.sanityDrain ?? 0) : 0;
      const frayedDrain = dmg?.type === 'damage' ? (dmg.frayedDrain ?? 0) : 0;
      if (packMinions.has(key) && key !== 'shade') expect(drain, key).toBe(0);
      if (key !== 'duelist') expect(drain, key).toBeLessThanOrEqual(1);
      if (key !== 'witch') expect(frayedDrain, key).toBe(0);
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

  it('ships every Resolve, weapon, charm, event, deep, burden, trial, landscape, music and sound asset (with card thumbnails)', () => {
    const cards = [
      ...VIRTUES.map((v) => `assets/cards/resolve_${v.id}.webp`),
      ...AFFLICTIONS.map((a) => `assets/cards/resolve_${a.id}.webp`),
      ...ROSTER.map(weaponArt),
      ...CHARMS.map(charmArt),
      ...(Object.keys(EVENTS) as (keyof typeof EVENTS)[]).map(eventArt)
    ];
    for (const p of cards) {
      expect(shippedAssets.has(p), `missing public/${p}`).toBe(true);
      expect(shippedAssets.has(small(p)), `missing public/${small(p)}`).toBe(true);
    }
    // Every full-size card painting ships a 480x640 thumbnail under assets/cards/small/.
    for (const p of shippedAssets) {
      if (/^assets\/cards\/[^/]+\.webp$/.test(p)) {
        expect(shippedAssets.has(small(p)), `missing thumbnail public/${small(p)}`).toBe(true);
      }
    }
    // Every menu/screen place uses its own room painting.
    const placePaths = Object.values(PLACES);
    expect(new Set(placePaths).size).toBe(placePaths.length);
    for (const bg of LANDSCAPES) expect(shippedAssets.has(bg), `missing public/${bg}`).toBe(true);
    expect(BATTLE_BACKGROUNDS).not.toContain(STACKS);
    // Every landscape belongs to one act, or to the last battle.
    expect([...ACT_LANDSCAPES.flat(), FINAL_LANDSCAPE].sort()).toEqual([...BATTLE_BACKGROUNDS].sort());
    for (const deep of Object.values(DEEPS)) for (const art of [deep.art, deep.known.art]) expect(ACT_LANDSCAPES[deep.act - 1]).toContain(art);
    for (const deep of Object.values(DEEPS)) {
      expect(shippedAssets.has(deep.art), `missing public/${deep.art}`).toBe(true);
      expect(shippedAssets.has(deep.known.art), `missing public/${deep.known.art}`).toBe(true);
    }
    for (const burden of Object.values(BURDENS)) expect(shippedAssets.has(burden.art), `missing public/${burden.art}`).toBe(true);
    for (const stage of SANCTUM_ROTATIONS.flat()) expect(shippedAssets.has(stage.art), `missing public/${stage.art}`).toBe(true);
    expect(readdirSync('public/audio').filter(name => name.endsWith('.mp3')).sort())
      .toEqual(Object.keys(AUDIO_FILES).map(cue => `${cue}.mp3`).sort());
    for (const [cue, rel] of Object.entries(AUDIO_FILES)) {
      expect(existsSync(`public/${rel}`), `missing audio for ${cue}: public/${rel}`).toBe(true);
    }
    for (const track of Object.keys(TRACKS)) {
      expect(existsSync(`public/audio/music/${track}.mp3`), `missing music track: public/audio/music/${track}.mp3`).toBe(true);
    }
  });

  it('ships battle idle strips for every hero and act boss in motionClips', () => {
    for (const sprite of [...heroMeasurements.keys(), ...enemies.filter((e) => e.isBoss).map((e) => e.spritePath)]) {
      const set = motionClips.get(sprite);
      expect(set?.idle, `missing idle clip for ${sprite}`).toBeTruthy();
      expect(set!.idle.paths.length, sprite).toBeGreaterThan(0);
    }
    for (const [sprite, set] of motionClips) {
      for (const clip of Object.values(set)) {
        for (const path of clip.paths) expect(shippedAssets.has(path), `${sprite}: missing public/${path}`).toBe(true);
      }
    }
  });
});

describe('copy rules', () => {
  const mechanicalCopy: [string, string][] = [
    ...roster.flatMap((unit) => unit.abilities.map((a) => [a.id, a.description] as [string, string])),
    ...heroes.flatMap((h) => (h.leaderTrait ? [[`${h.id}:leader`, h.leaderTrait.description] as [string, string]] : [])),
    ...Object.values(TECHNIQUES).flat().map((t) => [t.name, t.description] as [string, string]),
    ...REWARDS.map((r) => [r.id, r.detail] as [string, string]),
    ...Object.values(EVENT_CURIOS).map((c) => [c.id, c.description] as [string, string]),
    ...RESONANCES.map((r) => [r.id, r.description] as [string, string]),
    ...CHARMS.map((c) => [c.id, c.detail] as [string, string]),
    ...Object.entries(WEAPON_PASSIVES).flatMap(([k, pair]) => pair.map((v) => [`${k}.${v.name}`, v.detail] as [string, string])),
    ...VIRTUES.map((v) => [v.id, v.desc] as [string, string]),
    ...AFFLICTIONS.map((a) => [a.id, a.desc] as [string, string]),
    ...Object.entries(DEEPS).map(([k, d]) => [`deep:${k}`, d.rule] as [string, string]),
    ...Object.entries(BURDENS).flatMap(([k, b]) => [
      [`burden:${k}:shared`, b.shared],
      [`burden:${k}:weight`, b.weight],
      [`burden:${k}:carry`, b.carry('Oriel')]
    ] as [string, string][]),
    ...SANCTUM_ROTATIONS.flat().map((s) => [`sanctum:${s.name}`, s.rule] as [string, string])
  ];

  it('keeps tooltip effects on separate lines without periods, "living hero", "up to" or "down to 1"', () => {
    const descriptions = [
      ...mechanicalCopy.map(([, text]) => text),
      ...Object.values(KEYWORDS).map(keyword => keyword.description),
      CROWN_DESCRIPTION,
      ...statuses({ ...heroes[0], riposte: true, shield: 2, sanity: 3 }).map(status => status.desc)
    ];
    for (const text of descriptions) {
      expect(text, text).not.toContain('.');
      expect(text, text).not.toMatch(/\b(up to|down to 1)\b/i);
      for (const line of text.split('\n')) {
        expect(line.trim(), text).not.toBe('');
        if (!/\b(fallen|revive)\b/i.test(line)) expect(line, text).not.toMatch(/\bliving hero(es)?\b/i);
      }
    }
  });

  it('lists every live keyword used in mechanical copy in GLOSSARY and omits unshipped stubs', () => {
    const glossary = new Set(GLOSSARY);
    expect(glossary.size).toBe(GLOSSARY.length);
    const stubs: KeywordId[] = ['dodge', 'archery', 'companion', 'consume', 'gold', 'wish'];
    for (const stub of stubs) expect(glossary.has(stub), `unshipped stub keyword "${stub}" should not be in GLOSSARY`).toBe(false);
    for (const [id, text] of mechanicalCopy) {
      for (const kw of extractKeywordIds(text)) {
        expect(glossary.has(kw), `keyword "${kw}" used in ${id} is missing from GLOSSARY in ui/guide.ts`).toBe(true);
      }
    }
  });

  it('avoids retired keywords in mechanical copy and "relic" terminology across all source files', () => {
    for (const [id, text] of mechanicalCopy) {
      expect(text, id).not.toMatch(/\b(Strike|Foes?|All(y|ies)|Guard|Marked?|Crit|Execute|Ward|Lifesteal|Composure)\b/);
    }
    for (const [file, text] of Object.entries(sources)) {
      expect(text, file).not.toMatch(/\brelics?\b/i);
    }
  });

  it('preserves the second effect when Tithe costs no Health', () => {
    const crimson = { ...heroes.find(h => h.id === 'hero_crimson')!, currentHP: 1 };
    expect(abilityText(crimson, crimson.abilities[1])).toBe('No cost at 1 Health\nDeal 2 Bleed damage to all enemies, or 3 against Bleed\nFrayed: Deal 1 more damage');
    const forged = { ...crimson, currentHP: 9, sanity: 1 };
    expect(abilityText(forged, crimson.abilities[1])).toContain('Deal 3 Bleed damage to all enemies, or 4 against Bleed');
  });

  it('uses no middle dots in source copy', () => {
    expect(Object.keys(sources)).toContain('./main.ts');
    for (const [file, text] of Object.entries(sources)) expect(text.includes('\u00b7'), file).toBe(false);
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

  it('keeps raw colors out of rules across all stylesheets: only palette tokens, black/white lights and keyword vars', () => {
    for (const [file, text] of Object.entries(stylesheets)) {
      const rules = file === 'styles.css' ? text.slice(text.indexOf('/* Motion & Scale */')) : text;
      expect((rules.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).filter((c) => !/^#000[0-9a-fA-F]?$/.test(c)), file).toEqual([]);
      expect((rules.match(/rgba\([^)]*\)/g) ?? []).filter((c) => !c.startsWith('rgba(0, 0, 0,')), file).toEqual([]);
      expect((rules.match(/rgb\([^)]*\)/g) ?? []).filter((c) => !/^rgb\((0 0 0|255 255 255)\b/.test(c)), file).toEqual([]);
      expect(rules.match(/hsla?\([^)]*\)/g) ?? [], file).toEqual([]);
    }
  });

  it('keeps raw CSS colors out of UI TypeScript modules (except summonRift.ts and pure black masks)', () => {
    for (const [file, text] of Object.entries(sources)) {
      if (!file.startsWith('./ui/') || !file.endsWith('.ts') || file === './ui/summonRift.ts') continue;
      expect((text.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).filter((c) => !/^#000[0-9a-fA-F]?$/.test(c)), file).toEqual([]);
      expect((text.match(/rgba\([^)]*\)/g) ?? []).filter((c) => !c.startsWith('rgba(0, 0, 0,')), file).toEqual([]);
      expect((text.match(/rgb\([^)]*\)/g) ?? []).filter((c) => !/^rgb\((0 0 0|255 255 255)\b/.test(c)), file).toEqual([]);
      expect(text.match(/hsla?\([^)]*\)/g) ?? [], file).toEqual([]);
    }
  });
});

describe('architecture invariants', () => {
  const HEADLESS_MODULES = [
    './engine.ts', './keywordRules.ts', './autoplay.ts', './sim.ts', './deeps.ts',
    './daily.ts', './sanctum.ts', './stories.ts', './enemies.ts', './rewards.ts',
    './afflictions.ts', './techniques.ts'
  ];
  const DETERMINISTIC_MODULES = [
    ...HEADLESS_MODULES, './banners.ts', './content.ts', './voices.ts', './synergies.ts',
    './bonds.ts', './goals.ts', './claims.ts', './achievements.ts', './embers.ts',
    './emberRoads.ts', './trial.ts', './runSave.ts'
  ];

  it('draws the loading screen before the stylesheet arrives, in palette colors', () => {
    const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const own = page.slice(page.indexOf('<style>'), page.indexOf('</style>'));
    const colors = new Set(own.match(/#[0-9a-f]{6}\b/g));
    expect(colors.size).toBeGreaterThan(0);
    for (const color of colors) expect(css, color).toContain(color);
    // It must not wait for anything but itself.
    expect(own).not.toMatch(/url\((?!#)|var\(--(?!em)/);
  });

  it('reads reduced motion only through settings.ts, never direct matchMedia', () => {
    for (const [file, text] of Object.entries(sources)) {
      if (file === './settings.ts' || file.endsWith('.css')) continue;
      expect(text, file).not.toMatch(/matchMedia\([^)]*prefers-reduced-motion/);
    }
  });

  it('keeps gameplay and simulation modules deterministic (no direct Math.random() calls)', () => {
    for (const file of DETERMINISTIC_MODULES) {
      const text = sources[file];
      expect(text, `missing ${file}`).toBeTruthy();
      // engine.ts defaults its injected rng option to Math.random when callers omit it.
      const stripped = file === './engine.ts' ? text.replace('options.rng ?? (() => Math.random())', '') : text;
      expect(stripped, file).not.toMatch(/Math\.random\s*\(/);
    }
  });

  it('keeps engine and core rules independent of Pixi and the DOM', () => {
    for (const file of HEADLESS_MODULES) {
      const text = sources[file];
      expect(text, `missing ${file}`).toBeTruthy();
      expect(text, file).not.toMatch(/from\s+['"]pixi\.js['"]/);
      expect(text, file).not.toMatch(/from\s+['"]\.\/ui\//);
      expect(text, file).not.toMatch(/\b(document|window)\./);
    }
  });

  it('never reads RawAssets from app code or tests (CI does not fetch RawAssets)', () => {
    for (const [file, text] of [...Object.entries(sources), ...Object.entries(testSources)]) {
      expect(text, file).not.toContain('RawAssets');
    }
  });

  it('keeps enemy intent private to CombatEngine and off shared state, UI, Auto Battle and QA', () => {
    const engineSrc = sources['./engine.ts'];
    expect(engineSrc).toMatch(/private\s+chooseEnemyAbility\s*\(/);
    expect(engineSrc).toMatch(/private\s+pickEnemyTarget\s*\(/);
    for (const [file, text] of Object.entries(sources)) {
      if (file === './engine.ts') continue;
      expect(text, file).not.toMatch(/\b(chooseEnemyAbility|pickEnemyTarget)\b/);
    }
    const intentKey = /intent|nextAbility|chosenAbility|plannedAction|nextTarget/i;
    for (const unit of roster) {
      for (const key of Object.keys(unit)) expect(key, `${unit.id}.${key}`).not.toMatch(intentKey);
    }
    const engine = new CombatEngine({ rng: seededRng(1) });
    engine.startWithParty('battle', 1);
    for (const key of Object.keys(engine.checkpoint ?? {})) expect(key, `checkpoint.${key}`).not.toMatch(intentKey);
  });
});
