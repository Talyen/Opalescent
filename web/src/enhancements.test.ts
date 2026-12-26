import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHRONICLES } from './chronicles';
import { type HeroId, makeActBoss, makeEnemy, makeHero, ROSTER } from './content';
import { CombatEngine, delayedQueue, outgoingDamage } from './engine';
import { ENEMIES, ENEMY_FAMILIES, ENEMY_FAMILY_MAP, type EnemyKey } from './enemies';
import { applyHeroProgression, CHARMS, charmArt, defaultSave, weaponGrowth, WEAPON_PASSIVES } from './progression';
import { activeResonances, resonanceCompletedBy, rewardById } from './rewards';
import { seededRng } from './rng';
import { bankSanctum, FRESH_CRESTS, MEDAL_CRESTS, readSanctum, sanctumMedal, sanctumOpen, sanctumStages } from './sanctum';
import { storyFor, storyIds } from './stories';
import { applyTechnique, inSecondForm, joinAbility, JOINS, TECHNIQUES } from './techniques';
import { TRIAL_LINES, trialPlan } from './trial';
import { Voices } from './voices';

afterEach(() => vi.useRealTimers());

describe('combat depth & timeline mechanics', () => {
  it('lets a non-active hero fire an interrupt Ultimate without spending the active hero turn', async () => {
    vi.useFakeTimers();
    const engine = new CombatEngine({ rng: seededRng(11) });
    engine.startWithParty('battle', 1);
    await vi.runAllTimersAsync();
    const active = engine.activeHero!;
    const ally = engine.heroes.find((h) => h.id !== active.id)!;
    ally.ultimateCooldown = 0;
    expect(engine.canInterruptUltimate(ally.id)).toBe(true);
    expect(engine.canInterruptUltimate(active.id)).toBe(false);

    const target = engine.selectedTargetId;
    engine.armUltimate(ally.id);
    expect(engine.caster).toBe(ally);
    expect(engine.selectedAbility?.kind).toBe('ultimate');
    expect(engine.targetPreviews.size).toBeGreaterThan(0);
    // Going back to the active hero's own ability puts it down without casting either.
    engine.selectAbility('basic');
    expect([engine.caster, engine.selectedTargetId, ally.ultimateCooldown]).toEqual([active, target, 0]);

    engine.armUltimate(ally.id);
    const cast = engine.confirmSelectedAbility();
    await vi.runAllTimersAsync();
    await cast;

    expect(ally.ultimateCooldown).toBeGreaterThan(0);
    expect(engine.activeUnitId).toBe(active.id);
    expect(engine.caster).toBe(active);
    expect(engine.selectedTargetId).toBe(target);
    expect(engine.isPlayerTurn).toBe(true);
  });

  it('activates Curio Resonances when holding two curios from the same family', () => {
    const c1 = rewardById('thornwreath').curio!;
    const c2 = rewardById('iron_rose').curio!;
    expect(activeResonances([c1])).toEqual([]);
    expect(resonanceCompletedBy([c1], c2.id)?.id).toBe('briar_pact');
    expect(activeResonances([c1, c2]).map((r) => r.id)).toEqual(['briar_pact']);
  });

  it('gives deeper roads distinct boss names, kits, and phase-two bonuses', () => {
    const drownedBoss = makeActBoss(2, 3, 0, 'drowned_kings').find((e) => e.isBoss)!;
    const choirBoss = makeActBoss(3, 3, 0, 'hollow_choir').find((e) => e.isBoss)!;
    expect(drownedBoss.name).toBe('The Drowned Sovereign');
    expect(drownedBoss.bossPhase?.shield).toBe(3);
    expect(choirBoss.name).toBe('The Unbound Choir');
    expect(choirBoss.bossPhase?.drain).toBe(1);
  });

  it('delays an enemy on the first hit it is weak to each round, and previews it', async () => {
    vi.useFakeTimers();
    for (const key of Object.keys(ENEMIES) as EnemyKey[]) {
      expect(makeEnemy(key, 0).familyTrait).toEqual(ENEMY_FAMILIES[ENEMY_FAMILY_MAP[key]]);
    }
    const engine = new CombatEngine({ rng: seededRng(2) });
    engine.startWithParty('battle', 1);
    await vi.runAllTimersAsync();
    const hart = makeEnemy('hart', 1); // Winter Hunt: weak to Burn
    const flora = makeHero('hero_flora', 1);
    const rook = makeHero('hero_bodyguard', 0);
    const ready = () => {
      engine.activeUnitId = flora.id;
      engine.turnQueue = [hart.id, rook.id];
      engine.selectedAbilityKind = 'basic';
      engine.selectedTargetId = hart.id;
    };
    engine.heroes = [rook, flora];
    engine.enemies = [hart];
    ready();
    expect(engine.targetPreviews.get(hart.id)?.delays).toBe(true);
    expect(engine.turnQueue).toEqual([hart.id, rook.id]);
    void engine.confirmSelectedAbility();
    await vi.advanceTimersByTimeAsync(1);
    expect(engine.turnQueue).toEqual([rook.id, hart.id]);
    await vi.runAllTimersAsync();
    // Rook acts before the delayed enemy, and the weakness is spent until the next round.
    expect(engine.activeUnitId).toBe(rook.id);
    ready();
    expect(engine.targetPreviews.get(hart.id)?.delays).toBe(false);
  });

  it('opens each battle with every enemy burning when Flora leads, and only then', async () => {
    vi.useFakeTimers();
    for (const [leader, burn] of [['hero_flora', 2], ['hero_bodyguard', 0]] as const) {
      const engine = new CombatEngine({ rng: seededRng(2) });
      engine.startWithParty();
      engine.heroes = [makeHero('hero_bodyguard', 0), makeHero('hero_flora', 1)];
      engine.leaderId = leader;
      engine.jumpTo('battle');
      // Before the first turn, so nothing has ticked yet.
      expect(engine.enemies.length).toBeGreaterThan(0);
      expect(engine.enemies.map((e) => e.status.burn), leader).toEqual(engine.enemies.map(() => burn));
    }
  });

  it('keeps delayed neighbors in order and moves nobody past the end', () => {
    expect(delayedQueue(['a', 'b', 'h'], new Set(['a', 'b']))).toEqual({ queue: ['h', 'a', 'b'], moved: ['b', 'a'] });
    expect(delayedQueue(['h', 'a'], new Set(['a']))).toEqual({ queue: ['h', 'a'], moved: [] });
  });

  it('teaches a second form for the rest of the run, then what builds on the party', () => {
    const engine = new CombatEngine({ rng: seededRng(4) });
    engine.startWithParty('battle', 1);
    engine.jumpTo('spoils');
    const { hero, kind } = engine.offeredForm('form')!;
    const technique = TECHNIQUES[hero.id as HeroId].find((t) => t.kind === kind)!;
    engine.chooseReward('form');
    expect(inSecondForm(hero, technique)).toBe(true);
    expect(engine.choiceResult).toBe('Form Learned');
    for (const h of engine.heroes) for (const t of TECHNIQUES[h.id as HeroId]) applyTechnique(h, t);
    for (const h of engine.heroes) { h.currentHP = 1; h.sanity = 2; }
    engine.jumpTo('spoils');
    expect([...engine.rewardOffers].sort()).toEqual(['dressing', 'joined', 'tonic']);
    const joined = engine.offeredForm('joined')!;
    expect(joined.builds).toBeTruthy();
    engine.chooseReward('joined');
    const ability = joined.hero.abilities.find((a) => a.kind === joined.kind)!;
    expect(ability.description).toContain(ability.joined!.line);
    // Every join fits a tooltip beneath either form of its ability.
    for (const id of ROSTER) for (const join of JOINS[id]) for (const second of [false, true]) {
      const h = makeHero(id, 0);
      if (second) for (const t of TECHNIQUES[id]) applyTechnique(h, t);
      const own = h.abilities.find((a) => a.kind === join.kind)!;
      joinAbility(h, join);
      expect(own.description.split('\n').length, `${id} ${join.name}`).toBeLessThanOrEqual(3);
    }
  });

  it('charges an Ultimate once when a Basic finds a weakness still unspent this round', async () => {
    const engine = new CombatEngine({ rng: seededRng(4) });
    engine.startWithParty('battle', 1);
    while (engine.activeHero?.id !== 'hero_bodyguard') await engine.confirmSelectedAbility();
    const rook = engine.activeHero!;
    rook.ultimateCooldown = 3;
    for (const e of engine.enemies) e.familyTrait = ENEMY_FAMILIES.silent_court;
    engine.selectAbility('basic', false);
    const target = [...engine.highlightedTargetIds][0];
    expect(engine.targetPreviews.get(rook.id)?.charges).toBe(true);
    // A preview changes nothing.
    expect(rook.ultimateCooldown).toBe(3);
    expect(engine.weaknessSpent(target)).toBe(false);
  });

  it('gives every signature weapon two passives and 15 handcrafted charms', () => {
    expect(CHARMS.length).toBe(15);
    for (const charm of CHARMS) expect(charmArt(charm)).toMatch(/^assets\/cards\/.+\.webp$/);
    for (const id of ROSTER) {
      expect(WEAPON_PASSIVES[id]).toBeDefined();
      expect([weaponGrowth(id)[0].name, weaponGrowth(id)[2].name]).toEqual(WEAPON_PASSIVES[id].map(({ name }) => name));
      expect(makeHero(id, 0).synergyHook).toBeTruthy();
    }
    const save = defaultSave();
    save.ownedHeroes = [...ROSTER];
    save.heroLevels.hero_duelist = 2;
    save.weaponTiers.hero_duelist = 1;
    save.equippedCharms.hero_duelist = 'blood_cameo';
    const oriel = makeHero('hero_duelist', 1);
    applyHeroProgression(save, oriel);
    expect(oriel.weaponTier).toBe(1);
    oriel.sanity = 4; // Frayed
    expect(outgoingDamage(oriel, 2, 'physical')).toBe(3);
  });

  it('guarantees the chosen Sworn Companion in the first recruit offer', async () => {
    vi.useFakeTimers();
    const engine = new CombatEngine({ rng: seededRng(9) });
    engine.ownedRoster = [...ROSTER];
    engine.startNewRun();
    engine.setSwornCompanion('hero_ondine');
    engine.chooseHero('hero_duelist');
    engine.continueFromHero();
    await vi.runAllTimersAsync();
    engine.endBattle(true);
    await vi.runAllTimersAsync();
    expect(engine.screen).toBe('recruit');
    expect(engine.heroOffers).toContain('hero_ondine');
  });
});

describe('The Sanctum fixed-party gauntlet', () => {
  it('opens after Act III, enforces mechanical rules, and pays weekly clears plus round medals once', () => {
    const save = defaultSave();
    expect(sanctumOpen(save)).toBe(false);
    save.clearedActs = [1, 2, 3];
    expect(sanctumOpen(save)).toBe(true);

    const now = new Date(2026, 11, 24, 12);
    const engine = new CombatEngine({ rng: seededRng(3) });
    engine.startSanctum({ week: '2026-12-21', stage: 1, party: ['hero_duelist', 'hero_crimson', 'hero_bodyguard'] });
    expect(engine.sanctumRule).toBe(sanctumStages(now)[0].ruleId);
    engine.screen = 'victory';
    engine.roundNumber = 4; // Gold medal (<= 5 rounds)

    const beforeOpals = save.opals;
    const beforeCrests = save.crests;
    const first = bankSanctum(save, engine, now);
    expect(first?.first).toBe(true);
    expect(first?.medal).toBe('gold');
    expect(sanctumMedal(4)).toBe('gold');
    expect(sanctumMedal(7)).toBe('silver');
    expect(sanctumMedal(10)).toBe('bronze');
    expect(save.opals).toBe(beforeOpals + sanctumStages(now)[0].opals);
    expect(save.crests).toBe(beforeCrests + sanctumStages(now)[0].crests + MEDAL_CRESTS.silver + MEDAL_CRESTS.gold + FRESH_CRESTS);

    const second = bankSanctum(save, engine, now);
    expect(second?.first).toBe(false);
    expect(second?.bonusCrests).toBe(0);
    expect(save.opals).toBe(beforeOpals + sanctumStages(now)[0].opals);
  });

  it('pays each stage once for heroes who have won no other stage this week', () => {
    const save = defaultSave();
    save.ownedHeroes = [...ROSTER];
    const now = new Date(2026, 11, 24, 12);
    const win = (stage: 1 | 2, party: HeroId[]) => {
      const engine = new CombatEngine({ rng: seededRng(3) });
      engine.startSanctum({ week: '2026-12-21', stage, party });
      engine.screen = 'victory';
      return bankSanctum(save, engine, now)!.freshCrests;
    };
    expect(win(1, ['hero_duelist', 'hero_crimson', 'hero_bodyguard'])).toBe(FRESH_CRESTS);
    expect(win(2, ['hero_flora', 'hero_morrow', 'hero_duelist'])).toBe(0);
    expect(win(2, ['hero_morrow', 'hero_flora', 'hero_ondine'])).toBe(FRESH_CRESTS);
    expect(win(2, ['hero_morrow', 'hero_flora', 'hero_ondine'])).toBe(0);
    expect(readSanctum(JSON.parse(JSON.stringify(save.sanctum)))).toEqual(save.sanctum);
  });
});

describe('character bonding, curated trials, and sequel stories', () => {
  it('gives every hero 3 chronicles at Levels 3, 5 and 7', () => {
    for (const id of ROSTER) {
      expect(CHRONICLES[id].map((c) => c.at)).toEqual([3, 5, 7]);
    }
  });

  it('speaks pair banter at Camp for matching heroes without repeating', () => {
    const engine = new CombatEngine({ rng: seededRng(5) });
    engine.startWithParty('battle', 1);
    const voices = new Voices(seededRng(5));
    const first = voices.speakPair(engine.heroes);
    expect(first?.cue).toBe('camp');
    expect(voices.speakPair(engine.heroes)).toBeNull();
  });

  it('curates synergy partners and an opening line for weekly Featured Trials', () => {
    const plan = trialPlan(new Date(2026, 11, 24, 12));
    expect(plan.party.length).toBe(3);
    expect(plan.party[0]).toBe(plan.hero);
    expect(TRIAL_LINES[plan.hero]).toBeTruthy();
  });

  it('provides Part II sequel headings and titles for revisited hero stories', () => {
    const personal = storyIds.filter((id) => Boolean(storyFor(id).hero));
    expect(personal.length).toBe(9);
    for (const id of personal) {
      expect(storyFor(id, true).heading).not.toBe(storyFor(id, false).heading);
      expect(storyFor(id, true).title).not.toBe(storyFor(id, false).title);
    }
  });
});
