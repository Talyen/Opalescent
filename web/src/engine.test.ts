import { sound } from './audio';
import { chooseTactically } from './autoplay';
import { EVENT_CURIOS, REWARDS } from './rewards';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readRun } from './runSave';
import { type RouteKind, ACTS, actStopCount, canPay, CombatEngine, ACT_ROADS, BOSS_ARRIVAL_MS, FINAL_ACT, FONT_COST, FONT_SANITY, getEffectiveSanityTier, outgoingDamage, payerOf, RECRUIT_HEAL, SKIRMISH_HEALTH } from './engine';
import type { AbilityKind, Combatant, EnemyTargeting, StopKind } from './types';
import { type HeroId, makeEncounter, makeHero, ROSTER } from './content';
import { skipMeter } from './keywordRules';
import { runRng } from './rng';
import { planStory } from './stories';
import { statuses } from './ui/combatantInfo';

// Math.random is pinned to 0.5: Rook draws "strike" aggro, Resolve checks fail, and
// random single targets land on the middle living hero. Hero damage has no variance.

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** The full party in a regular first-act battle, or at the final boss. */
function setup(): CombatEngine {
  const engine = new CombatEngine();
  engine.startWithParty('battle');
  return engine;
}

/** The final boss battle, once its arrival banner has passed. */
async function setupBoss(act = FINAL_ACT): Promise<CombatEngine> {
  const engine = new CombatEngine();
  engine.startWithParty('boss', act);
  await vi.advanceTimersByTimeAsync(BOSS_ARRIVAL_MS);
  return engine;
}

type Internals = { enterStop(kind: StopKind): void; showReward(screen: 'reward' | 'curio'): void; layRoads(): RouteKind[][]; showRoute(): void };
/** The two roads a fresh fork would offer. */
function freshFork(engine: CombatEngine) {
  engine.forksTaken = 0;
  engine.roads = internals(engine).layRoads();
  internals(engine).showRoute();
  return engine.routeOffers;
}
const internals = (engine: CombatEngine) => engine as unknown as Internals;
/** Arrives at a stop of the given act, keeping the party and curios. */
function goTo(engine: CombatEngine, kind: StopKind, act = engine.act) {
  engine.act = act;
  internals(engine).enterStop(kind);
}
const openReward = (engine: CombatEngine, screen: 'reward' | 'curio' = 'reward') => internals(engine).showReward(screen);
/** Takes the first road at a fork. */
const takeRoad = (engine: CombatEngine) => engine.chooseRoute(engine.routeOffers[0]);

const unit = (engine: CombatEngine, id: string): Combatant => engine.unitById(id)!;

// At the pinned 0.5 roll a ready Skill is chosen.
function forceKind(e: Combatant, kind: 'basic' | 'skill') {
  e.skillCooldown = kind === 'skill' ? 0 : 99;
}

/** Records which kind each of an enemy's actions used, read from the cooldown it just spent. */
function recordKinds(engine: CombatEngine, enemy: Combatant) {
  const kinds: AbilityKind[] = [];
  let lastEvent = -1;
  engine.subscribe(() => {
    const ev = engine.latestAnimationEvent;
    if (!ev || ev.id === lastEvent || ev.actorId !== enemy.id || ev.tick) return;
    lastEvent = ev.id;
    const cd = enemy.abilities[1].cooldownTurns!;
    kinds.push(enemy.skillCooldown === cd - (enemy.bossPhaseTwo ? 1 : 0) && engine.roundNumber > (enemy.abilities[1].initialCooldown ?? 0) ? 'skill' : 'basic');
  });
  return kinds;
}

/** Point an enemy's next action at its Basic, reshaped to deal `damage` Physical damage. */
function forceBasic(
  e: Combatant,
  damage: number,
  { drain = 0, area = false, targeting = 'guarded' }: { drain?: number; area?: boolean; targeting?: EnemyTargeting } = {}
) {
  const basic = e.abilities.find((a) => a.kind === 'basic')!;
  basic.effects = [{ type: 'damage', amount: damage, damageType: 'physical', ...(drain ? { sanityDrain: drain } : {}) }];
  basic.targetScope = area ? 'allEnemies' : 'singleEnemy';
  e.targeting = targeting;
  forceKind(e, 'basic');
}

async function castAndFinish(engine: CombatEngine) {
  const p = engine.confirmSelectedAbility();
  await vi.runAllTimersAsync();
  await p;
}

/** Cast the selected ability, then hand the next turn to `nextIds` in order. */
async function castThen(engine: CombatEngine, ...nextIds: string[]) {
  engine.turnQueue = nextIds;
  await castAndFinish(engine);
}

/** Make enemies unkillable and slowest so only hero turns run between rounds. */
function freezeEnemies(engine: CombatEngine) {
  for (const e of engine.enemies) {
    e.speed = 1;
    e.maxHP = 9999;
    e.currentHP = 9999;
  }
}

const totalHP = (units: Combatant[]) => units.reduce((s, u) => s + u.currentHP, 0);

describe('stat helpers', () => {
  it('derives the sanity tier from Sanity and Resolve', () => {
    const [duelist] = setup().heroes;
    duelist.sanity = 6;
    expect(getEffectiveSanityTier(duelist)).toBe('lucid');
    duelist.sanity = 5;
    expect(getEffectiveSanityTier(duelist)).toBe('frayed');
    duelist.resolveState = 'virtuous';
    duelist.virtue = 'stalwart';
    expect(getEffectiveSanityTier(duelist)).toBe('virtuous');
    duelist.sanity = 10;
    duelist.resolveState = 'afflicted';
    expect(getEffectiveSanityTier(duelist)).toBe('afflicted');
  });

  it('adds 1 damage while Valiant or Wrathful, and Forge only to Physical and Stun', () => {
    const duelist = setup().heroes[0];
    expect(outgoingDamage(duelist, 2, 'physical')).toBe(2);
    duelist.sanity = 1;
    expect(outgoingDamage(duelist, 2, 'physical')).toBe(2);
    duelist.resolveState = 'virtuous';
    duelist.virtue = 'stalwart';
    expect(outgoingDamage(duelist, 2, 'physical')).toBe(3);
    duelist.resolveState = 'afflicted';
    duelist.affliction = 'paranoid';
    expect(outgoingDamage(duelist, 2, 'physical')).toBe(2);
    duelist.affliction = 'wrathful';
    duelist.status.forge = 2;
    expect(outgoingDamage(duelist, 2, 'stun')).toBe(5);
    expect(outgoingDamage(duelist, 2, 'bleed')).toBe(3);
  });
});

describe('run flow', () => {
  it('starts a run with 3 heroes, 3 enemies, ready skills, and locked Turn 1 ultimates', () => {
    const engine = setup();

    expect(engine.screen).toBe('battle');
    expect(engine.heroes).toHaveLength(3);
    expect(engine.enemies).toHaveLength(3);
    expect(engine.isPlayerTurn).toBe(true);
    // Oriel is fastest (126 speed)
    expect(engine.activeHero?.id).toBe('hero_duelist');
    for (const u of engine.allUnits) {
      expect(u.abilities.map((a) => a.kind)).toEqual(u.isHero ? ['basic', 'skill', 'ultimate'] : ['basic', 'skill']);
      if (u.isHero) expect(u.ultimateCooldown).toBeGreaterThanOrEqual(1);
      else expect(u.ultimateCooldown).toBe(0);
    }
    for (const h of engine.heroes) expect(h.skillCooldown).toBe(0);
    engine.selectAbility('ultimate', false);
    expect(engine.selectedAbilityKind).toBe('basic');
  });

  it('enforces skill cooldowns for heroes and ticks cooldowns across turns', async () => {
    const engine = setup();
    const duelist = engine.activeHero!;
    freezeEnemies(engine);
    engine.heroes.forEach((h) => { if (h !== duelist) h.speed = 1; });

    // Skill starts ready and goes on 3-turn cooldown after cast
    engine.selectAbility('skill', false);
    expect(engine.selectedAbilityKind).toBe('skill');
    await castThen(engine, duelist.id);
    expect(duelist.skillCooldown).toBe(3);

    // Round 2: cooldown ticks 3 -> 2, still blocked from both selection and confirmation
    await castThen(engine);
    expect(duelist.skillCooldown).toBe(2);
    engine.selectAbility('skill', false);
    expect(engine.selectedAbilityKind).toBe('basic');

    // Round 4: cooldown ticks 1 -> 0, ready again
    await castThen(engine);
    await castThen(engine);
    expect(duelist.skillCooldown).toBe(0);
    engine.selectAbility('skill', false);
    expect(engine.selectedAbilityKind).toBe('skill');
  });

  it('ignores a second confirmation while the first cast is still resolving', async () => {
    const engine = setup();
    const wolf = engine.enemies[0];
    const hp = wolf.currentHP;
    engine.turnQueue = ['hero_crimson'];

    const first = engine.confirmSelectedAbility();
    expect(engine.isPlayerTurn).toBe(false);
    const second = engine.confirmSelectedAbility();
    await vi.runAllTimersAsync();
    await Promise.all([first, second]);

    expect(hp - wolf.currentHP).toBe(2);
    expect(engine.activeHero?.id).toBe('hero_crimson');
  });

  it('rebuilds the queue and drains Sanity only from round five onward', async () => {
    const engine = setup();
    freezeEnemies(engine);
    const start = engine.heroes.map((h) => h.sanity);

    await castThen(engine);

    expect(engine.roundNumber).toBe(2);
    expect(engine.stats.totalRounds).toBe(2);
    await castThen(engine);
    await castThen(engine);
    expect(engine.heroes.map((h) => h.sanity)).toEqual(start);
    await castThen(engine);
    expect(engine.heroes.map((h) => h.sanity)).toEqual(start.map((n) => n - 1));
    expect(engine.activeHero?.id).toBe('hero_duelist');
    expect(engine.turnQueue.slice(0, 2)).toEqual(['hero_crimson', 'hero_bodyguard']);
    expect(engine.turnQueue).toHaveLength(5);
  });

  it('skips fallen units in the turn queue and the six-slot turn rail', async () => {
    const engine = setup();
    unit(engine, 'hero_crimson').currentHP = 0;

    const rail = engine.turnOrderPreview;
    expect(rail).toHaveLength(6);
    expect(rail[0]).toBe('hero_duelist');
    expect(rail).not.toContain('hero_crimson');

    const wolf = unit(engine, 'enemy_wolf');
    forceBasic(wolf, 1);
    await castThen(engine, 'hero_crimson', wolf.id, 'hero_bodyguard');
    expect(engine.activeHero?.id).toBe('hero_bodyguard');
  });

  it('moves from a cleared first encounter to spoils, then on to the next battle', async () => {
    const engine = setup();
    const [wolf, ...rest] = engine.enemies;
    for (const e of rest) e.currentHP = 0;
    wolf.currentHP = 1;

    await castAndFinish(engine);

    expect(engine.screen).toBe('reward');
    expect(engine.stopNumber).toBe(1);
    expect(engine.stats.battlesWon).toBe(1);
    // One recovery that would help, then forms for two different heroes.
    expect(engine.rewardOffers).toHaveLength(3);
    expect(engine.rewardOffers.slice(1)).toEqual(['form', 'joined']);
    expect(engine.offeredForm('form')!.hero.id).not.toBe(engine.offeredForm('joined')!.hero.id);
    engine.continueFromReward();
    expect(engine.screen).toBe('route');
    takeRoad(engine);
    expect(engine.screen).toBe('battle');
    expect(engine.stopNumber).toBe(2);
  });

  it('lays out three acts: an opening skirmish, forks, a boss and a Camp between acts', () => {
    expect(ACTS.map((a) => a.pool)).toEqual(['vigil', 'hunt', 'procession']);
    expect([1, 2, 3].map(actStopCount)).toEqual([7, 7, 7]);
  });

  it('declares Victory when the boss encounter is cleared', async () => {
    const engine = await setupBoss();
    for (const e of engine.enemies) e.currentHP = 0;
    engine.enemies[0].currentHP = 1;
    engine.selectedTargetId = engine.enemies[0].id;

    await castAndFinish(engine);

    expect(engine.screen).toBe('victory');
    expect(engine.stats.totalDamageDealt).toBeGreaterThan(0);
  });

  it('declares Defeat when the last hero falls', async () => {
    const engine = setup();
    unit(engine, 'hero_crimson').currentHP = 0;
    unit(engine, 'hero_bodyguard').currentHP = 0;
    const duelist = engine.activeHero!;
    duelist.currentHP = 1;
    const wolf = unit(engine, 'enemy_wolf');
    wolf.currentHP = 9999;
    forceBasic(wolf, 20);

    await castThen(engine, wolf.id);

    expect(duelist.currentHP).toBe(0);
    expect(engine.screen).toBe('defeat');
    expect(engine.activeHero).toBeNull();
  });

  it('cancels the previous run when restarted mid enemy turn', async () => {
    const engine = setup();
    const wolf = unit(engine, 'enemy_wolf');
    forceBasic(wolf, 50);
    engine.turnQueue = [wolf.id];

    const p = engine.confirmSelectedAbility();
    // The hero cast resolves (740 ms) and the Wolf winds up (320 ms) but has not struck.
    await vi.advanceTimersByTimeAsync(800);
    expect(engine.activeActionActorId).toBe(wolf.id);

    engine.startWithParty();
    await vi.runAllTimersAsync();
    await p;

    expect(engine.screen).toBe('battle');
    expect(engine.roundNumber).toBe(1);
    expect(engine.activeHero?.id).toBe('hero_duelist');
    expect(engine.isPlayerTurn).toBe(true);
    expect(engine.activeActionActorId).toBeNull();
    for (const u of engine.allUnits) expect(u.currentHP).toBe(u.maxHP);
  });

  it('cancels the battle when returning to the title mid enemy turn', async () => {
    const engine = setup();
    const wolf = unit(engine, 'enemy_wolf');
    forceBasic(wolf, 50);
    for (const e of engine.enemies) if (e !== wolf) e.currentHP = 0;
    engine.turnQueue = [wolf.id];

    const p = engine.confirmSelectedAbility();
    await vi.advanceTimersByTimeAsync(800);
    expect(engine.activeActionActorId).toBe(wolf.id);
    // Thorns would kill the Wolf after its blow and move the stale run on to the spoils.
    unit(engine, 'hero_bodyguard').status.thorns = 99;

    engine.returnToTitle();
    await vi.runAllTimersAsync();
    await p;

    expect(engine.screen).toBe('title');
    expect(engine.isPlayerTurn).toBe(false);
    expect(engine.stopNumber).toBe(1);
    for (const h of engine.heroes) expect(h.currentHP).toBe(h.maxHP);
  });

  it('counts the first round of every battle in the run total', async () => {
    const engine = setup();
    expect(engine.stats.totalRounds).toBe(1);
    for (const e of engine.enemies) e.currentHP = 0;
    engine.enemies[0].currentHP = 1;
    await castAndFinish(engine);
    engine.continueFromReward();
    takeRoad(engine);
    expect(engine.stats.totalRounds).toBe(2);
  });

  it('gives no hero the turn outside battle, so nothing can be cast from the spoils', async () => {
    const engine = setup();
    for (const e of engine.enemies) e.currentHP = 0;
    engine.enemies[0].currentHP = 1;
    await castAndFinish(engine);
    expect(engine.screen).toBe('reward');
    expect(engine.isPlayerTurn).toBe(false);

    await castAndFinish(engine);
    expect(engine.screen).toBe('reward');
    expect(engine.stopNumber).toBe(1);
  });

  it('cancels a pending Resolve banner when the run restarts', async () => {
    const engine = setup();
    const hart = unit(engine, 'enemy_hart');
    forceBasic(hart, 1, { drain: 2, area: true });
    engine.heroes[0].sanity = 1;
    engine.turnQueue = [hart.id];

    const p = engine.confirmSelectedAbility();
    // Hero cast 740 + enemy wind-up 320 + enemy animation 800: the Resolve banner is up.
    await vi.advanceTimersByTimeAsync(1900);
    expect(engine.activeResolveEvent).not.toBeNull();

    engine.startWithParty();
    await vi.runAllTimersAsync();
    await p;

    expect(engine.activeResolveEvent).toBeNull();
    expect(engine.isPlayerTurn).toBe(true);
    expect(engine.heroes[0].resolveState).toBe('none');
  });
});

describe('targeting', () => {
  it('cycles single targets with wraparound and skips fallen foes', () => {
    const engine = setup();
    const [wolf, middle, otherWolf] = engine.enemies;
    middle.currentHP = 0;
    expect(engine.selectedTargetId).toBe(wolf.id);

    engine.cycleTarget(1);
    expect(engine.selectedTargetId).toBe(otherWolf.id);
    engine.cycleTarget(1);
    expect(engine.selectedTargetId).toBe(wolf.id);
    engine.cycleTarget(-1);
    expect(engine.selectedTargetId).toBe(otherWolf.id);
  });

  it('cycles from the target on show when the selection is stale', () => {
    const engine = setup();
    const [duelist, crimson, bodyguard] = engine.heroes;
    // Oriel's Riposte targets herself; give her an ally ability instead.
    duelist.abilities.find((a) => a.kind === 'skill')!.targetScope = 'singleAlly';
    crimson.currentHP = 2;
    engine.selectAbility('skill', false);
    // A selection left over from an enemy ability falls back to the most wounded ally.
    engine.selectedTargetId = 'enemy_wolf';
    expect([...engine.highlightedTargetIds]).toEqual([crimson.id]);

    engine.cycleTarget(1);
    expect(engine.selectedTargetId).toBe(bodyguard.id);
  });

  it('keeps a chosen foe across ability switches and centres area abilities on the middle foe', async () => {
    const engine = setup();
    const crimson = unit(engine, 'hero_crimson');
    await castThen(engine, crimson.id);

    engine.tapUnit(engine.enemies[2].id);
    engine.selectAbility('skill', false);
    expect(engine.highlightedTargetIds.size).toBe(3);
    expect(engine.primaryTargetEnemyId).toBe(engine.enemies[1].id);

    engine.enemies[1].currentHP = 0;
    expect(engine.primaryTargetEnemyId).toBe(engine.enemies[0].id);
  });

  it('defaults ally abilities to the most wounded ally by share of max health', async () => {
    const engine = setup();
    const bodyguard = unit(engine, 'hero_bodyguard');
    const crimson = unit(engine, 'hero_crimson');
    await castThen(engine, bodyguard.id);

    bodyguard.currentHP = 9; // 56%
    crimson.currentHP = 5; // 45%
    engine.selectAbility('skill', false);
    expect([...engine.highlightedTargetIds]).toEqual([crimson.id]);
  });

  it('retargets on tapping a valid target and inspects on tapping anything else', () => {
    const engine = setup();
    const [wolf, middle] = engine.enemies;

    engine.tapUnit(middle.id);
    expect(engine.selectedTargetId).toBe(middle.id);
    expect(engine.inspectedUnitId).toBeNull();

    // Tapping the current target, or an ally during a foe-targeted ability, toggles inspection.
    engine.tapUnit(middle.id);
    expect(engine.inspectedUnitId).toBe(middle.id);
    engine.tapUnit(middle.id);
    expect(engine.inspectedUnitId).toBeNull();
    engine.tapUnit('hero_crimson');
    expect(engine.inspectedUnitId).toBe('hero_crimson');
    expect(engine.selectedTargetId).toBe(middle.id);

    // Fallen units cannot be tapped.
    wolf.currentHP = 0;
    engine.tapUnit(wolf.id);
    expect(engine.selectedTargetId).toBe(middle.id);
  });

  it('allows inspection but no targeting outside the player turn', async () => {
    const engine = setup();
    const wolf = engine.enemies[0];
    engine.turnQueue = [wolf.id];
    const p = engine.confirmSelectedAbility();
    await vi.advanceTimersByTimeAsync(100);

    engine.tapUnit(engine.enemies[2].id);
    expect(engine.inspectedUnitId).toBe(engine.enemies[2].id);
    expect(engine.selectedTargetId).toBe(wolf.id);
    expect(engine.targetPreviews.size).toBe(0);
    engine.selectAbility('skill', false);
    expect(engine.selectedAbilityKind).toBe('basic');

    await vi.runAllTimersAsync();
    await p;
  });
});

describe('hero abilities', () => {
  it('matches Lunge preview and result, and passes Block and Armor with the Whetstone', async () => {
    for (const curio of [false, true]) {
      const engine = setup();
      if (curio) engine.curios.push(REWARDS.find((r) => r.id === 'whetstone')!.curio!);
      const wolf = engine.enemies[0];
      wolf.shield = 1;
      wolf.status.armor = 1;
      const dealt = curio ? 2 : 0;
      expect(engine.targetPreviews.get(wolf.id)).toMatchObject({ predictedDamage: curio ? 2 : 1, blockSpent: curio ? 0 : 1 });

      await castThen(engine, 'hero_crimson');
      expect(wolf.maxHP - wolf.currentHP).toBe(dealt);
      expect(wolf.shield).toBe(curio ? 1 : 0);
    }
  });

  it('previews the selected ability against another target without retargeting', () => {
    const engine = setup();
    const [wolf, hart] = engine.enemies;
    hart.shield = 1;
    expect(engine.selectedTargetId).toBe(wolf.id);
    expect(engine.previewAgainst(hart.id)).toMatchObject({ predictedDamage: 2, blockSpent: 1 });
    expect(engine.selectedTargetId).toBe(wolf.id);
    expect(hart.shield).toBe(1);
    // Already the target, a hero for an enemy ability, or an ability with no single target.
    expect(engine.previewAgainst(wolf.id)).toBeNull();
    expect(engine.previewAgainst('hero_crimson')).toBeNull();
    engine.selectAbility('skill', false);
    expect(engine.previewAgainst(hart.id)).toBeNull();
  });

  it('heals Vespera with Siphon Leech, half the damage rounded', async () => {
    const engine = setup();
    const crimson = unit(engine, 'hero_crimson');
    await castThen(engine, crimson.id);

    crimson.currentHP = 5;
    const wolf = engine.enemies[0];
    const wolfHP = wolf.currentHP;
    expect(engine.targetPreviews.get(crimson.id)?.predictedHeal).toBe(2);
    await castThen(engine, 'hero_bodyguard');
    expect(wolfHP - wolf.currentHP).toBe(3);
    expect(crimson.currentHP).toBe(7);
  });

  it('charges Tithe in blood, never below 1 Health, and Bleeds every enemy', async () => {
    const engine = setup();
    const crimson = unit(engine, 'hero_crimson');
    await castThen(engine, crimson.id);

    engine.selectAbility('skill', false);
    expect(engine.targetPreviews.get(crimson.id)?.selfCost).toBe(2);
    expect(engine.highlightedTargetIds.size).toBe(3);
    for (const e of engine.enemies) expect(engine.targetPreviews.get(e.id)?.predictedDamage).toBe(2);

    crimson.currentHP = 2;
    expect(engine.targetPreviews.get(crimson.id)?.selfCost).toBe(1);
    const before = engine.enemies.map((e) => e.currentHP);
    await castThen(engine, 'hero_bodyguard');
    expect(crimson.currentHP).toBe(1);
    engine.enemies.forEach((e, i) => {
      expect(before[i] - e.currentHP).toBe(2);
      expect(e.status.bleed).toBe(2);
    });
  });

  it('ticks Bleed once at the enemy\'s turn start, which can kill it before it acts', async () => {
    const engine = setup();
    const [wolf, hart] = engine.enemies;
    wolf.status.bleed = 3;
    hart.status.bleed = 2;
    hart.currentHP = 2;
    const heroHP = totalHP(engine.heroes);

    await castThen(engine, wolf.id, hart.id, 'hero_crimson');
    // Lunge 2, then the Wolf bleeds 3 and still acts.
    expect(wolf.maxHP - wolf.currentHP).toBe(5);
    expect(wolf.status.bleed).toBe(1);
    expect(hart.currentHP).toBe(0);
    // The Wolf's opening Snap lands and its Bleed ticks once; the Hart never acts.
    expect(totalHP(engine.heroes)).toBe(heroHP - 2);
    expect(engine.activeHero?.id).toBe('hero_crimson');
  });

  it('detonates every enemy\'s Bleed with Sever, after its own Bleed damage lands', async () => {
    const engine = setup();
    const duelist = engine.activeHero!;
    const [wolf, hart] = engine.enemies;
    wolf.status.bleed = 3;
    duelist.ultimateCooldown = 0;
    engine.selectAbility('ultimate', false);
    expect(engine.highlightedTargetIds.size).toBe(3);
    expect(engine.targetPreviews.get(wolf.id)?.predictedDamage).toBe(10);
    expect(engine.targetPreviews.get(hart.id)?.predictedDamage).toBe(5);

    await castThen(engine, 'hero_crimson');
    expect(wolf.maxHP - wolf.currentHP).toBe(10);
    expect(hart.maxHP - hart.currentHP).toBe(5);
    for (const e of engine.enemies) expect(e.status.bleed).toBe(0);
  });

  it('triggers all Bleed, Burn and Poison with Prism, and leaves an unmarked enemy its Holy damage alone', async () => {
    const engine = new CombatEngine();
    engine.startWithParty('battle', 1, (heroes) => { heroes[0] = makeHero('hero_morrow', 0); });
    const morrow = unit(engine, 'hero_morrow');
    await castThen(engine, morrow.id);
    const [marked, plain] = engine.enemies;
    for (const e of engine.enemies) Object.assign(e, { maxHP: 40, currentHP: 40, shield: 0 });
    Object.assign(plain.status, { bleed: 0, burn: 0, poison: 0 });
    Object.assign(marked.status, { bleed: 2, burn: 2, poison: 2 });
    morrow.ultimateCooldown = 0;
    engine.selectAbility('ultimate', false);
    const foreseen = engine.targetPreviews.get(marked.id)!.predictedDamage!;
    expect(engine.targetPreviews.get(plain.id)?.predictedDamage).toBe(3);
    expect(engine.targetPreviews.get(plain.id)?.burstDamage).toBeUndefined();
    expect(engine.targetPreviews.get(marked.id)?.burstDamage).toBe(foreseen - 3);
    expect(foreseen).toBeGreaterThan(3 + 6);
    await castThen(engine, 'hero_crimson');
    expect(engine.latestAnimationEvent?.accent).toBe('burst');
    expect(marked.maxHP - marked.currentHP).toBe(foreseen);
    expect(plain.maxHP - plain.currentHP).toBe(3);
    expect(marked.status).toMatchObject({ bleed: 0, burn: 0, poison: 0 });
  });

  it('shares Communion Leech with every living hero but not the fallen', async () => {
    const engine = setup();
    const crimson = unit(engine, 'hero_crimson');
    await castThen(engine, crimson.id);

    for (const h of engine.heroes) h.currentHP = 3;
    unit(engine, 'hero_duelist').currentHP = 0;
    crimson.ultimateCooldown = 0;
    engine.selectAbility('ultimate', false);
    // 2 Bleed damage to each of 3 enemies: 6, half is 3.
    expect(engine.targetPreviews.get(crimson.id)?.predictedHeal).toBe(3);
    await castThen(engine, 'hero_bodyguard');

    expect(crimson.currentHP).toBe(6);
    expect(unit(engine, 'hero_bodyguard').currentHP).toBe(6);
    expect(unit(engine, 'hero_duelist').currentHP).toBe(0);
    for (const e of engine.enemies) expect(e.status.bleed).toBe(2);
  });

  it('deals more to an enemy already set up, and previews it', async () => {
    const engine = setup();
    const crimson = unit(engine, 'hero_crimson');
    await castThen(engine, crimson.id);
    const [bleeding, clean] = engine.enemies;
    bleeding.status.bleed = 1;
    crimson.ultimateCooldown = 0;
    engine.selectAbility('ultimate', false);
    expect([bleeding, clean].map((e) => engine.targetPreviews.get(e.id)?.predictedDamage)).toEqual([4, 2]);
    // Each enemy is judged as the hit begins, so the Bleed it brings counts for nothing.
    crimson.abilities[2].effects = [{ type: 'damage', amount: 2, damageType: 'bleed', against: { state: 'delayed', amount: 2 } }];
    engine.selectAbility('ultimate', false);
    expect(engine.wasDelayed(clean.id)).toBe(false);
    expect(engine.targetPreviews.get(clean.id)?.predictedDamage).toBe(2);
  });

  it('grants the party Armor and Sanity with Aegis', async () => {
    const engine = setup();
    const bodyguard = unit(engine, 'hero_bodyguard');
    await castThen(engine, bodyguard.id);

    bodyguard.ultimateCooldown = 0;
    for (const h of engine.heroes) h.sanity = 5;
    engine.selectAbility('ultimate', false);

    await castThen(engine, 'hero_duelist');
    for (const h of engine.heroes) {
      expect(h.status.armor).toBe(2);
      expect(h.sanity).toBe(6);
    }
  });

  it('Stuns with Rebuke once the meter fills, skipping the target\'s turn', async () => {
    const engine = setup();
    const bodyguard = unit(engine, 'hero_bodyguard');
    const wolf = engine.enemies[0];
    engine.tapUnit(engine.enemies[1].id);
    await castThen(engine, bodyguard.id);

    // Rebuke brings it the last 3.
    wolf.status.skipBuildup = skipMeter(false, wolf.maxHP) - 3;
    engine.tapUnit(wolf.id);
    const heroHP = totalHP(engine.heroes);
    await castThen(engine, wolf.id, 'hero_duelist');

    expect(bodyguard.status.armor).toBe(1);
    expect(wolf.skipCause).toBe('stun');
    expect(wolf.maxHP - wolf.currentHP).toBe(3);
    expect(wolf.status).toMatchObject({ skipBuildup: 0, skipTurns: 0, ccImmunityTurns: 3 });
    expect(totalHP(engine.heroes)).toBe(heroHP);
    expect(engine.activeHero?.id).toBe('hero_duelist');
  });

  it('offers Interpose to the hero with the least Sanity', () => {
    const engine = setup();
    const bodyguard = unit(engine, 'hero_bodyguard');
    engine.turnQueue = [bodyguard.id, ...engine.turnQueue.filter((id) => id !== bodyguard.id)];
    engine.activeUnitId = bodyguard.id;
    unit(engine, 'hero_duelist').currentHP = 1;
    unit(engine, 'hero_crimson').sanity = 2;
    engine.selectAbility('skill');
    expect(engine.selectedTargetId).toBe('hero_crimson');
  });

  it('halves Block at its owner\'s turn start', async () => {
    const engine = setup();
    const duelist = engine.activeHero!;
    freezeEnemies(engine);
    duelist.shield = 5;
    await castThen(engine, duelist.id);
    expect(duelist.shield).toBe(2);
  });
});

describe('enemy turns', () => {
  it('applies the elite skill to its whole side and starts the cooldown', async () => {
    const engine = setup();
    const hart = unit(engine, 'enemy_hart');
    const kinds = recordKinds(engine, hart);
    expect(hart.skillCooldown).toBe(0);

    // A ready Skill is chosen 7 times in 10; the pinned roll of 0.5 picks Rime.
    await castThen(engine, hart.id, 'hero_duelist');
    // Rime shields every enemy and goes on its 3-turn cooldown.
    for (const e of engine.enemies) expect(e.shield).toBe(2);
    expect(hart.skillCooldown).toBe(3);
    expect(kinds).toEqual(['skill']);
  });

  it('returns to the Basic during the Skill cooldown', async () => {
    const engine = setup();
    for (const h of engine.heroes) Object.assign(h, { maxHP: 9999, currentHP: 9999, sanity: 9999 });
    for (const e of engine.enemies) Object.assign(e, { maxHP: 9999, currentHP: 9999 });
    const wolf = unit(engine, 'enemy_wolf');

    const kinds = recordKinds(engine, wolf);
    const casts: Array<{ round: number; kind: string | undefined; targets: number }> = [];
    let pending: (typeof casts)[number] | null = null;
    engine.subscribe(() => {
      // Wind-up (no targets yet) precedes action resolution.
      if (engine.activeActionActorId === wolf.id && engine.activeActionTargetIds.length === 0 && !pending) {
        pending = { round: engine.roundNumber, kind: undefined, targets: 0 };
      }
      const ev = engine.latestAnimationEvent;
      if (pending && ev?.actorId === wolf.id) {
        casts.push({ ...pending, targets: ev.targetIds.length });
        pending = null;
      }
    });
    while (engine.roundNumber < 5) await castAndFinish(engine);

    expect(casts.map((c) => c.round)).toEqual([1, 2, 3, 4]);
    expect(kinds).toEqual(['basic', 'basic', 'skill', 'basic']);
    expect(casts[3].targets).toBe(1);
    expect(wolf.skillCooldown).toBe(1);
  });

  it('chooses at the start of its turn, so a cooldown that ticks to 0 is used that turn', async () => {
    const engine = setup();
    freezeEnemies(engine);
    const hart = unit(engine, 'enemy_hart');
    const kinds = recordKinds(engine, hart);
    hart.skillCooldown = 1;
    engine.roundNumber = 2; // cooldowns tick from round 2

    await castThen(engine, hart.id, 'hero_duelist');
    expect(kinds).toEqual(['skill']);
    expect(hart.skillCooldown).toBe(3);
  });

  it('publishes the same state whichever action an enemy has rolled, through its wind-up', async () => {
    // Everything the HUD can read: public fields, derived getters and maps or sets as entries.
    const published = (e: CombatEngine) => JSON.stringify(
      { ...e, rail: e.turnOrderPreview, previews: e.targetPreviews, highlighted: e.highlightedTargetIds, primary: e.primaryTargetEnemyId },
      (_, v) => (v instanceof Map || v instanceof Set ? [...v] : v)
    );
    const snapshots = [];
    // A roll of 0.5 readies the Hart's Rime; 0.95 keeps it on Gore.
    for (const roll of [0.5, 0.95]) {
      const engine = new CombatEngine({ packRng: () => 0.5, rng: () => roll });
      engine.startWithParty();
      const hart = unit(engine, 'enemy_hart');
      const atStart = published(engine);
      engine.turnQueue = [hart.id];
      const cast = engine.confirmSelectedAbility();
      // The hero cast resolves (740 ms); the Hart is winding up (320 ms) but has not acted.
      await vi.advanceTimersByTimeAsync(800);
      expect(engine.activeActionActorId).toBe(hart.id);
      const windUp = published(engine);
      await vi.runAllTimersAsync();
      await cast;
      const chant = hart.abilities.find((a) => a.kind === 'skill')!;
      snapshots.push({ kind: hart.skillCooldown === chant.cooldownTurns ? 'skill' : 'basic', atStart, windUp });
    }
    const [skill, basic] = snapshots;
    expect([skill.kind, basic.kind]).toEqual(['skill', 'basic']);
    expect(skill.atStart).toBe(basic.atStart);
    expect(skill.windUp).toBe(basic.windUp);
  });

  it('stages the acting enemy and its target in the foreground, then clears them', async () => {
    const engine = setup();
    const wolf = engine.enemies[0];

    const staged: string[][] = [];
    engine.subscribe(() => {
      if (engine.activeActionActorId === wolf.id) staged.push([...engine.activeActionTargetIds]);
    });
    await castThen(engine, wolf.id, 'hero_crimson');

    // Wind-up shows the actor alone, then the strike brings its single target forward:
    // the Wolf hunts the hero with the least Health.
    expect(staged[0]).toEqual([]);
    expect(staged.at(-1)).toEqual(['hero_crimson']);
    expect(engine.activeActionActorId).toBeNull();
    expect(engine.activeActionTargetIds).toEqual([]);
  });

  it('absorbs enemy damage with shield before HP', async () => {
    const engine = setup();
    const wolf = engine.enemies[0];
    forceBasic(wolf, 3);
    for (const h of engine.heroes) h.shield = 2;
    const before = totalHP(engine.heroes);

    await castThen(engine, wolf.id, 'hero_crimson');

    expect(before - totalHP(engine.heroes)).toBe(1);
    expect(unit(engine, 'hero_bodyguard').shield).toBe(0);
  });

  it('reduces Physical hits with Armor, losing 1 Armor when Health is lost', async () => {
    const engine = setup();
    const wolf = engine.enemies[0];
    const guard = unit(engine, 'hero_bodyguard');
    forceBasic(wolf, 3);
    guard.status.armor = 2;

    await castThen(engine, wolf.id, 'hero_crimson');
    expect(guard.maxHP - guard.currentHP).toBe(1);
    expect(guard.status.armor).toBe(1);
  });

  it('uses the listed damage and Sanity drain for each attack', async () => {
    const engine = setup();
    const crimson = unit(engine, 'hero_crimson');
    const hart = unit(engine, 'enemy_hart');
    forceBasic(hart, 1, { drain: 2, targeting: 'frayed' });

    await castThen(engine, hart.id, 'hero_crimson');
    expect(crimson.maxHP - crimson.currentHP).toBe(1);
    expect(crimson.sanity).toBe(9 - 2);

    const wolf = unit(engine, 'enemy_wolf');
    forceBasic(wolf, 2);
    const guard = unit(engine, 'hero_bodyguard');
    await castThen(engine, wolf.id, 'hero_bodyguard');
    expect(guard.maxHP - guard.currentHP).toBe(2);
  });

  it('gives Interpose Block, Thorns and Sanity; Thorns answer the next hit in full', async () => {
    const engine = setup();
    const crimson = unit(engine, 'hero_crimson');
    const bodyguard = unit(engine, 'hero_bodyguard');
    const wolf = unit(engine, 'enemy_wolf');

    await castThen(engine, bodyguard.id);
    engine.selectAbility('skill', false);
    engine.tapUnit(crimson.id);
    expect(engine.targetPreviews.get(bodyguard.id)?.predictedShield).toBe(0);
    expect(engine.targetPreviews.get(crimson.id)).toMatchObject({ predictedShield: 3, restoresSanity: true });

    // Rook already holds Block, so the blow costs no Health.
    bodyguard.shield = 3;
    forceBasic(wolf, 2);
    const wolfHP = wolf.currentHP;
    await castThen(engine, wolf.id, 'hero_duelist');

    expect(crimson.sanity).toBe(10);
    expect(crimson.shield).toBe(3);
    // Block absorbs the blow; Thorns still fire, spending every stack.
    expect(bodyguard.currentHP).toBe(bodyguard.maxHP);
    expect(bodyguard.shield).toBe(1);
    expect(bodyguard.status.thorns).toBe(0);
    expect(wolfHP - wolf.currentHP).toBe(2);
    expect(engine.latestAnimationEvent).toMatchObject({ tick: true, targetIds: [wolf.id] });
  });

  it('triggers Boss Phase 2 at <= 52% Health, hardens and readies Judgment', async () => {
    const engine = await setupBoss();
    const boss = engine.enemies.find((e) => e.isBoss)!;
    boss.currentHP = Math.floor(boss.maxHP * 0.53);
    // Heroes enter the boss encounter with 2 Block, which halves as each hero's turn begins.
    expect(engine.heroes.map((h) => h.shield)).toEqual([1, 2, 2]);

    let sawPhaseBanner = false;
    engine.subscribe(() => {
      if (engine.activePhaseBanner) sawPhaseBanner = true;
    });

    engine.tapUnit(boss.id);
    await castThen(engine, 'hero_crimson');

    expect(boss.bossPhaseTwo).toBe(true);
    expect(boss.status.armor).toBe(3);
    // Unbinding clears the skill cooldown. The roll still happens at action time.
    expect(boss.skillCooldown).toBe(0);
    expect(sawPhaseBanner).toBe(true);
    expect(engine.activePhaseBanner).toBeNull();
    expect(engine.isPlayerTurn).toBe(true);
    await castThen(engine, boss.id, 'hero_bodyguard');
    expect(boss.skillCooldown).toBe(2);
    expect(engine.latestAnimationEvent?.isUltimate).toBe(false);
  });
});

describe('resolve', () => {
  it('afflicts a hero whose Sanity hits 0 on a failed check', async () => {
    const engine = setup();
    const hart = unit(engine, 'enemy_hart');
    forceBasic(hart, 1, { drain: 2, area: true });
    const duelist = engine.heroes[0];
    duelist.sanity = 1;

    // 0.5 >= 0.3 -> afflicted, always in Oriel's own way.
    await castThen(engine, hart.id);
    expect(duelist.resolveState).toBe('afflicted');
    expect(duelist.affliction).toBe('reckless');
    expect(getEffectiveSanityTier(duelist)).toBe('afflicted');
    expect(engine.stats).toMatchObject({ resolveChecks: 1, afflictions: 1, virtues: 0 });
  });

  it('steadies a hero on a passed check: Valiant and 6 Sanity', async () => {
    const engine = setup();
    vi.mocked(Math.random).mockReturnValue(0.1);
    const hart = unit(engine, 'enemy_hart');
    forceBasic(hart, 1, { drain: 2, area: true });
    const duelist = engine.heroes[0];
    duelist.sanity = 1;

    await castThen(engine, hart.id, 'hero_duelist');
    expect(duelist).toMatchObject({ resolveState: 'virtuous', sanity: 6 });
    expect(engine.stats).toMatchObject({ resolveChecks: 1, virtues: 1 });
  });

  it('lets a Wrathful hero unnerve allies each turn, chaining Resolve checks', async () => {
    const engine = setup();
    const [duelist, crimson, bodyguard] = engine.heroes;
    duelist.resolveState = 'afflicted';
    duelist.affliction = 'wrathful';
    duelist.sanity = 0;
    crimson.sanity = 1;
    bodyguard.sanity = 5;

    await castThen(engine, duelist.id);

    expect(crimson.sanity).toBe(0);
    expect(crimson.resolveState).toBe('afflicted');
    expect(bodyguard.sanity).toBe(4);
    expect(engine.stats.resolveChecks).toBe(1);
    expect(engine.activeHero?.id).toBe(duelist.id);
    expect(engine.isPlayerTurn).toBe(true);
  });
});

describe('camp', () => {
  function atCamp() {
    const engine = setup();
    goTo(engine, 'camp');
    return engine;
  }

  it('restores Sanity and 3 Health at the brazier, calming the afflicted', () => {
    const engine = atCamp();
    engine.heroes[0].sanity = 3;
    engine.heroes[0].currentHP = 4;
    engine.heroes[0].resolveState = 'afflicted';
    engine.heroes[0].affliction = 'terrified';
    engine.heroes[1].sanity = 9;

    engine.chooseCamp('brazier');
    expect(engine.heroes[0]).toMatchObject({ sanity: 6, currentHP: 7, resolveState: 'none', affliction: undefined });
    expect(engine.heroes[1].sanity).toBe(10);
  });

  it('revives the fallen and heals the living with rations', () => {
    const engine = atCamp();
    const [fallen, hurt, full] = engine.heroes;
    fallen.currentHP = 0;
    fallen.sanity = 1;
    hurt.currentHP = 5;

    engine.chooseCamp('rations');
    expect(fallen.currentHP).toBe(6);
    expect(fallen.sanity).toBe(4);
    expect(hurt.currentHP).toBe(9);
    expect(full.currentHP).toBe(full.maxHP);
    expect(engine.choiceResult).toBe('Fallen Heroes Revived');
  });

  it('ends the run on retreat', () => {
    const engine = atCamp();
    engine.chooseCamp('retreat');
    expect(engine.screen).toBe('retreat');
    expect(engine.isPlayerTurn).toBe(false);
  });

  it('takes an offering only at a Camp', () => {
    const engine = setup();
    engine.chooseCamp('brazier');
    expect(engine.choiceResult).toBeNull();
    expect(engine.takenOffer).toBeNull();
  });

  it('accepts only one offering per visit', () => {
    const engine = atCamp();
    engine.chooseCamp('brazier');
    engine.chooseCamp('rations');
    engine.chooseCamp('retreat');
    expect(engine.screen).toBe('camp');
    expect(engine.takenOffer).toBe('brazier');
  });
});

describe('events', () => {
  function atEvent(id: 'reliquary' | 'altar' | 'cairn') {
    const engine = setup();
    goTo(engine, 'event');
    engine.eventId = id;
    return engine;
  }

  it('grants the Crown at the reliquary: 2 Thorns to the leader as each battle begins', () => {
    const engine = atEvent('reliquary');
    engine.heroes[2].sanity = 2;
    engine.chooseEvent('shatter');
    expect(engine.curios.map((r) => r.id)).toEqual(['crown_gilded_thorns']);
    expect(engine.heroes[2].sanity).toBe(1);

    engine.continueFromEvent();
    expect(engine.screen).toBe('route');
    takeRoad(engine);
    expect(engine.screen).toBe('battle');
    expect(engine.heroes.map((h) => h.ultimateCooldown)).toEqual([2, 3, 3]);
    expect(engine.heroes.map((h) => h.status.thorns)).toEqual([2, 0, 0]);
  });

  it('makes one hero pay for the others at the Barricaded Door and the Missing Company', () => {
    const party = (['hero_bodyguard', 'hero_sevra', 'hero_flora'] as const).map((id, i) => Object.assign(makeHero(id, i), { sanity: 5 }));
    const paid = (id: 'gate' | 'roll') => planStory(id, party, 10).map((c) => [c.hero.id, c.health - c.hero.currentHP, c.sanity - 5]);
    expect(paid('gate')).toEqual([['hero_bodyguard', -3, 0], ['hero_sevra', 0, 4], ['hero_flora', 0, 4]]);
    expect(paid('roll')).toEqual([['hero_sevra', 0, -2], ['hero_bodyguard', 0, 3], ['hero_flora', 0, 3]]);
  });

  it('never raises a hero\'s Sanity at the reliquary', () => {
    const engine = atEvent('reliquary');
    const [duelist] = engine.heroes;
    duelist.sanity = 0;
    duelist.resolveState = 'afflicted';
    duelist.affliction = 'wrathful';
    engine.chooseEvent('shatter');
    expect(duelist.sanity).toBe(0);
  });

  it('trades the healthiest hero\'s Health for Sanity at the Altar', () => {
    const engine = atEvent('altar');
    engine.chooseEvent('gaze');
    // Rook has the most Health.
    expect(engine.heroes.map((h) => h.maxHP - h.currentHP)).toEqual([0, 0, 2]);
  });

  it('charges for the Cinder Lens without raising zero Sanity or causing a road Resolve check', () => {
    const engine = atEvent('cairn');
    engine.heroes[0].sanity = 0;
    engine.heroes[1].sanity = 2;
    engine.chooseEvent('vow');
    expect(engine.heroes.map((h) => h.sanity)).toEqual([0, 1, 7]);
    expect(engine.hasCurio('cinder_lens')).toBe(true);
    expect(engine.stats.resolveChecks).toBe(0);
  });

  it('offers only its own choice, and leaving changes nothing', () => {
    const engine = atEvent('altar');
    engine.chooseEvent('shatter');
    expect(engine.choiceResult).toBeNull();
    engine.chooseEvent('leave');
    expect(engine.choiceResult).toBe('Passed By');
    expect(engine.curios).toEqual([]);
  });
});

describe('the run', () => {
  it('opens on the choice of a leader, who fights the skirmish alone against one minion', () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    expect(engine.screen).toBe('leader');
    expect(engine.heroOffers).toEqual(['hero_morrow', 'hero_duelist', 'hero_crimson', 'hero_bodyguard', 'hero_flora']);
    engine.chooseHero('hero_crimson');
    expect(engine.choiceResult).toBe('Vespera Leads');
    engine.continueFromHero();
    expect(engine.screen).toBe('battle');
    expect(engine.currentStop).toMatchObject({ kind: 'skirmish', act: 1 });
    expect(engine.heroes.map((h) => [h.id, h.slotIndex])).toEqual([['hero_crimson', 1]]);
    expect(engine.enemies).toHaveLength(1);
    expect(engine.enemies[0].slotIndex).toBe(1);
  });

  it('recruits after the skirmish and meets a pack the size of the party', async () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    engine.chooseHero('hero_duelist');
    engine.continueFromHero();
    engine.enemies[0].currentHP = 1;
    await castAndFinish(engine);
    expect(engine.screen).toBe('recruit');
    expect(engine.heroOffers).toHaveLength(3);
    expect(engine.heroOffers).not.toContain('hero_duelist');
    const leader = engine.heroes[0];
    leader.currentHP = 2;
    const recruit = engine.heroOffers[0];
    engine.chooseHero(recruit);
    // The recruit's supplies restore the leader's Health.
    expect(leader.currentHP).toBe(2 + RECRUIT_HEAL);
    engine.continueFromHero();
    expect(engine.heroes.map((h) => [h.id, h.slotIndex])).toEqual([[recruit, 0], ['hero_duelist', 1]]);
    // The first curio comes before the first road, so a run's build starts at once.
    expect(engine.screen).toBe('curio');
    expect(engine.rewardOffers).toHaveLength(3);
    engine.chooseReward(engine.rewardOffers[0]);
    engine.continueFromReward();
    expect(engine.curios).toHaveLength(1);
    expect(engine.screen).toBe('route');
    const before = engine.heroes.map((h) => h.sanity);
    engine.chooseRoute('elite');
    expect(engine.enemies).toHaveLength(2);
    expect(engine.heroes.map((h) => h.sanity)).toEqual(before.map((n) => n - 1));
  });

  it('never outnumbers the party: at most one enemy per living hero, and never more than three', () => {
    for (const act of [1, 2, 3]) {
      for (const kind of ['battle', 'elite', 'boss'] as const) {
        for (const size of [1, 2, 3]) {
          for (let seed = 0; seed < 6; seed++) {
            const engine = new CombatEngine();
            engine.startWithParty('battle');
            engine.heroes = engine.heroes.slice(0, size);
            vi.mocked(Math.random).mockReturnValue(seed / 6);
            goTo(engine, kind, act);
            const label = `act ${act} ${kind} with ${size}`;
            expect(engine.enemies.length, label).toBeLessThanOrEqual(Math.min(size, 3));
            expect(engine.enemies.length, label).toBeGreaterThan(0);
            if (kind === 'boss') expect(engine.enemies.some((e) => e.isBoss), label).toBe(true);
          }
        }
      }
    }
    // A fallen hero counts too: two living heroes meet two enemies.
    const engine = setup();
    engine.heroes[2].currentHP = 0;
    goTo(engine, 'battle', 2);
    expect(engine.enemies).toHaveLength(2);
  });

  it('never meets the same pack twice running', () => {
    const engine = setup();
    const leads: string[] = [];
    for (let i = 0; i < 12; i++) {
      goTo(engine, 'battle', 2);
      leads.push(engine.enemies.map((e) => e.name).join());
    }
    for (let i = 1; i < leads.length; i++) expect(leads[i]).not.toBe(leads[i - 1]);
    // Every pack in the pool comes round once before any returns.
    expect(new Set(leads.slice(0, 4)).size).toBe(4);
    expect(new Set(leads.slice(4, 7)).size).toBe(3);
  });

  it('lays out every fork of an act as it opens and keeps its word whatever is taken', () => {
    let kept = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const act = 1 + (seed % 3);
      const engine = new CombatEngine({ ...runRng(seed), delay: () => new Promise(() => {}) });
      engine.startWithParty('route', act);
      const plan = engine.roads.map((fork) => [...fork]);
      expect(plan).toHaveLength(engine.forks);
      const held = (kind: RouteKind) => plan.flat().filter((road) => road === kind).length;
      for (const kind of ['elite', 'event', 'camp'] as const) expect(held(kind), `${seed} ${kind}`).toBeGreaterThanOrEqual(ACT_ROADS[act - 1][kind]);
      for (const [i, fork] of plan.entries()) {
        // A fork is always a choice, and never one that lets a party walk on without a fight on offer.
        expect(new Set(fork).size, `${seed}`).toBe(2);
        expect(fork.some((kind) => kind === 'battle' || kind === 'elite')).toBe(true);
        // Rest and events never stand at two forks running.
        for (const kind of ['camp', 'event'] as const) if (fork.includes(kind)) expect(plan[i + 1] ?? []).not.toContain(kind);
      }
      while (engine.forksTaken < engine.forks) {
        const { forksTaken } = engine;
        internals(engine).showRoute();
        // Only an event nobody could gain from may give way on arrival.
        if (engine.routeOffers.join() !== plan[forksTaken].join()) expect(plan[forksTaken]).toContain('event');
        else kept += 1;
        engine.chooseRoute(engine.routeOffers[seed % 2]);
      }
    }
    expect(kept).toBeGreaterThan(250);
  });

  it('offers only events worth meeting, and the Still Font trades Health for Sanity', () => {
    const engine = setup();
    engine.curios.push(
      { id: 'crown_gilded_thorns', name: 'Crown', description: '' },
      { id: 'salt_ward', name: 'Salt Ward', description: '' },
      { id: 'cinder_lens', name: 'Cinder Lens', description: '' }
    );
    for (const h of engine.heroes) h.sanity = 10;
    // Steady heroes and unique curios already taken: no event is worth the road.
    for (let i = 0; i < 20; i++) expect(freshFork(engine)).not.toContain('event');
    engine.heroes[0].sanity = 3;
    goTo(engine, 'event');
    expect(['font', 'altar', 'challenge', 'gate']).toContain(engine.eventId);
    engine.eventId = 'font';
    engine.chooseEvent('drink');
    expect(engine.heroes[0].sanity).toBe(3 + FONT_SANITY + 1);
    for (const h of engine.heroes) expect(h.currentHP).toBe(h.maxHP - FONT_COST);
  });

  it('softens the opening skirmish\'s lone minion', () => {
    const engine = new CombatEngine();
    engine.startNewRun();
    engine.chooseHero('hero_duelist');
    engine.continueFromHero();
    const [minion] = engine.enemies;
    expect(minion.maxHP).toBe(makeEncounter('vigil', 0.5, false, 1)[0].maxHP + SKIRMISH_HEALTH);
  });

  it('keeps the pack\'s elite for Elite roads until the party is whole', () => {
    const minions = (elite: boolean) => new Set(makeEncounter('vigil', 0.5, elite, 2).map((e) => e.name)).size;
    expect(minions(false)).toBe(1);
    expect(minions(true)).toBe(2);
    expect(makeEncounter('vigil', 0.5, false, 3, 2).map((e) => e.maxHP)).toEqual(makeEncounter('vigil', 0.5).map((e) => e.maxHP + 2));
  });

  it('gives each act boss its own second phase, named on its banner and in its statuses', async () => {
    const engine = await setupBoss(1);
    const boss = engine.enemies.find((e) => e.isBoss)!;
    expect(boss.name).toBe('The Last Champion');
    const armor = boss.status.armor;
    boss.currentHP = Math.floor(boss.maxHP / 2) + 1;
    boss.shield = 0;
    boss.status.armor = 0;
    engine.selectedTargetId = boss.id;
    const shown = new Promise<string | undefined>((resolve) => {
      const stop = engine.subscribe(() => {
        if (engine.activePhaseBanner) {
          stop();
          resolve(engine.activePhaseBanner.title);
        }
      });
    });
    await castAndFinish(engine);
    expect(await shown).toBe('LAST OATH');
    expect(boss.bossPhaseTwo).toBe(true);
    expect(boss.status.armor).toBeGreaterThanOrEqual(armor);
    expect(statuses(boss).map((s) => s.name)).toContain('Oathbound');
  });

  it('walks each act\'s forks to its boss, then rests at a Camp before the next act', async () => {
    const engine = setup();
    engine.forksTaken = ACTS[0].forks;
    for (const e of engine.enemies) e.currentHP = 0;
    engine.enemies[0].currentHP = 1;
    await castAndFinish(engine);
    engine.chooseReward('salts');
    engine.continueFromReward();
    expect(engine.screen).toBe('battle');
    expect(engine.currentStop.kind).toBe('boss');
    // The boss names itself before the first turn.
    expect(engine.activePhaseBanner?.title).toBe('THE LAST CHAMPION');
    expect(engine.isPlayerTurn).toBe(false);
    await vi.advanceTimersByTimeAsync(BOSS_ARRIVAL_MS);

    for (const e of engine.enemies) e.currentHP = 0;
    engine.enemies[0].currentHP = 1;
    engine.selectedTargetId = engine.enemies[0].id;
    await castAndFinish(engine);
    // The first act boss leaves no recruit for a full party.
    expect(engine.screen).toBe('camp');
    engine.chooseCamp('brazier');
    engine.continueFromCamp();
    expect(engine.act).toBe(2);
    expect(engine.forksTaken).toBe(0);
    expect(engine.screen).toBe('route');
  });

  it('meets one event that gives a curio, and no more', () => {
    const engine = setup();
    const open = () => (engine as unknown as { eventsWorthTaking(): string[] }).eventsWorthTaking().filter((id) => id in EVENT_CURIOS);
    expect(open()).toHaveLength(3);
    (engine as unknown as { visited: Set<string> }).visited.add('bell');
    expect(open()).toEqual([]);
  });

  it('offers a join beside the curios of an Elite, and only there', () => {
    const engine = setup();
    engine.path.push({ kind: 'elite', act: 1 });
    openReward(engine, 'curio');
    expect(engine.screen).toBe('curio');
    expect(engine.rewardOffers).toHaveLength(3);
    expect(engine.rewardOffers.at(-1)).toBe('joined');
    engine.chooseReward('joined');
    expect(engine.heroes.some((h) => h.abilities.some((a) => a.joined))).toBe(true);
    expect(engine.curios).toEqual([]);
    engine.path.push({ kind: 'boss', act: 2 });
    openReward(engine, 'curio');
    expect(engine.rewardOffers).not.toContain('joined');
  });

  it('offers a curio after an elite, never one already held', async () => {
    const engine = setup();
    goTo(engine, 'elite');
    expect(engine.enemies[1].maxHP).toBeGreaterThan(engine.enemies[0].maxHP - 10);
    engine.curios.push(REWARDS.find((r) => r.id === 'whetstone')!.curio!);
    for (const e of engine.enemies) e.currentHP = 0;
    engine.enemies[0].currentHP = 1;
    await castAndFinish(engine);
    expect(engine.screen).toBe('curio');
    expect(engine.rewardOffers).toHaveLength(3);
    expect(engine.rewardOffers.filter((id) => REWARDS.find((r) => r.id === id)?.curio)).toHaveLength(2);
    expect(engine.rewardOffers).not.toContain('whetstone');
  });
});

describe('Sounds at resolution', () => {
  it('keeps Auto target comparisons silent while manual targeting ticks', () => {
    const e = setup();
    const tick = vi.spyOn(sound, 'playTargetTick');
    chooseTactically(e);
    expect(tick).not.toHaveBeenCalled();
    e.selectAbility('basic', false);
    e.tapUnit(e.enemies.find(unit => unit.id !== e.selectedTargetId)!.id);
    expect(tick).toHaveBeenCalledOnce();
  });

  it('keeps a preview silent and adds one guard sound when the blow is absorbed', async () => {
    const e = setup();
    for (const enemy of e.enemies) enemy.shield = 10;
    expect(e.targetPreviews.size).toBeGreaterThan(0);
    expect(e.latestAnimationEvent).toBeNull();
    await castThen(e, e.heroes[1].id);
    expect(e.latestAnimationEvent).toMatchObject({ impact: 'hit', accent: 'block' });
  });

  it.each([['burn', 'scorch'], ['poison', 'bubble'], ['bleed', 'sting']] as const)('identifies a %s tick', async (dot, cue) => {
    const e = setup();
    const next = e.heroes[1];
    next.status[dot] = 1;
    await castThen(e, next.id);
    expect(e.latestAnimationEvent).toMatchObject({ tick: true, impact: cue });
  });
});

describe('Riposte', () => {
  it('parries the next attack on any hero, returning its damage as Bleed', async () => {
    const e = setup();
    const [hero, next, bodyguard] = e.heroes;
    const [first, second] = e.enemies;
    forceBasic(first, 3);
    forceBasic(second, 3);
    e.selectAbility('skill', false);
    e.cycleTarget(1);
    expect(e.primaryTargetEnemyId).toBeNull();
    expect([...e.highlightedTargetIds]).toEqual([hero.id]);
    expect(e.targetPreviews.get(hero.id)?.predictedShield).toBe(2);
    await castThen(e, next.id);
    expect(hero).toMatchObject({ shield: 2, riposte: true, skillCooldown: 3 });

    e.turnQueue = [first.id, second.id, bodyguard.id];
    const cast = e.confirmSelectedAbility();
    await vi.advanceTimersByTimeAsync(740 + 320);
    // The strike aimed at Rook is drawn to Oriel and deals nothing.
    expect(e.latestAnimationEvent?.impact).toBe('parry');
    expect(e.latestAnimationEvent?.targetIds).toEqual([hero.id]);
    for (const h of e.heroes) expect(h.currentHP).toBe(h.maxHP);
    const before = first.currentHP;
    await vi.advanceTimersByTimeAsync(800);
    expect(e.activeActionActorId).toBe(hero.id);
    expect(e.latestAnimationEvent).toMatchObject({ vfx: 'rapierLunge', targetIds: [first.id] });
    expect(before - first.currentHP).toBe(3);
    expect(first.status.bleed).toBe(3);
    expect(hero.riposte).toBe(false);
    await vi.runAllTimersAsync();
    await cast;
    // The next attack lands normally.
    expect(bodyguard.maxHP - bodyguard.currentHP).toBe(3);
    expect(hero.shield).toBe(2);
  });

  it('parries a whole area attack once, including a boss phase transition', async () => {
    const e = await setupBoss();
    const boss = e.enemies.find(u => u.isBoss)!;
    boss.currentHP = Math.ceil(boss.maxHP * 0.52) + 1;
    forceBasic(boss, 3, { drain: 2, area: true });
    const sanity = e.heroes.map((h) => h.sanity);
    e.selectAbility('skill', false);
    await castThen(e, boss.id, e.heroes[1].id);
    for (const h of e.heroes) expect(h.currentHP).toBe(h.maxHP);
    expect(e.heroes.map((h) => h.sanity)).toEqual(sanity);
    expect(e.stats.totalDamageDealt).toBe(3);
    expect(boss.bossPhaseTwo).toBe(true);
    expect(e.activePhaseBanner).toBeNull();
  });

  it('expires without a response when her next turn begins', async () => {
    const e = setup();
    const hero = e.heroes[0];
    e.selectAbility('skill', false);
    await castThen(e, hero.id);
    expect(hero.riposte).toBe(false);
    expect(e.stats.totalDamageDealt).toBe(0);
  });

  it('cannot advance a restarted run from a pending counter', async () => {
    const e = setup();
    e.selectAbility('skill', false);
    e.turnQueue = [e.enemies[0].id];
    const cast = e.confirmSelectedAbility();
    await vi.advanceTimersByTimeAsync(740 + 320 + 800);
    expect(e.latestAnimationEvent?.vfx).toBe('rapierLunge');
    e.startWithParty();
    await vi.runAllTimersAsync();
    await cast;
    expect(e.activeUnitId).toBe(e.heroes[0].id);
    expect(e.latestAnimationEvent).toBeNull();
    expect(e.stats.totalDamageDealt).toBe(0);
  });
});

it('keeps the foreground locked through custom action and counter recovery', async () => {
  const e = new CombatEngine({ actionMs: { riposte: 880, rapierLunge: 1414 } });
  e.startWithParty();
  e.turnQueue = [e.enemies[0].id, e.heroes[1].id];
  e.selectAbility('skill', false);
  const cast = e.confirmSelectedAbility();
  await vi.advanceTimersByTimeAsync(879);
  expect(e.activeActionActorId).toBe(e.heroes[0].id);
  expect(e.inEnemySequence).toBe(false);
  await vi.advanceTimersByTimeAsync(1 + 320 + 800 + 1413);
  expect(e.activeActionActorId).toBe(e.heroes[0].id);
  expect(e.inEnemySequence).toBe(true);
  await vi.advanceTimersByTimeAsync(1);
  await cast;
  expect(e.activeHero).toBe(e.heroes[1]);
  expect(e.inEnemySequence).toBe(false);
});

describe('afflictions', () => {
  function afflict(h: Combatant, affliction: Combatant['affliction']) {
    h.resolveState = 'afflicted';
    h.affliction = affliction;
    h.sanity = 0;
  }

  it('makes a Terrified hero cower through a turn when the roll comes up', async () => {
    const engine = setup();
    vi.mocked(Math.random).mockReturnValue(0.1);
    freezeEnemies(engine);
    const crimson = unit(engine, 'hero_crimson');
    afflict(crimson, 'terrified');

    await castThen(engine, crimson.id, 'hero_bodyguard');
    expect(engine.activeHero?.id).toBe('hero_bodyguard');
    expect(engine.latestAnimationEvent?.floatingTexts.map((f) => f.text)).toContain('Cowers');
  });

  it('stops a Despairing hero\'s Ultimate from charging', async () => {
    const engine = setup();
    freezeEnemies(engine);
    const duelist = engine.activeHero!;
    afflict(duelist, 'despairing');
    duelist.ultimateCooldown = 2;
    await castThen(engine);
    await castThen(engine, duelist.id);
    expect(duelist.ultimateCooldown).toBe(2);
  });

  it('lets a Paranoid hero refuse help from other heroes but not their own', async () => {
    const engine = setup();
    const bodyguard = unit(engine, 'hero_bodyguard');
    const crimson = unit(engine, 'hero_crimson');
    await castThen(engine, bodyguard.id);
    afflict(crimson, 'paranoid');
    crimson.sanity = 3;
    bodyguard.ultimateCooldown = 0;
    engine.selectAbility('ultimate', false);
    await castThen(engine, 'hero_duelist');
    expect(crimson.status.armor).toBe(0);
    expect(crimson.sanity).toBe(3);
    expect(bodyguard.status.armor).toBe(2);
  });

  it('sends a Reckless hero\'s attack at a random enemy and lets enemies hit them harder', async () => {
    const engine = setup();
    vi.mocked(Math.random).mockReturnValue(0.9);
    const duelist = engine.activeHero!;
    afflict(duelist, 'reckless');
    engine.tapUnit(engine.enemies[0].id);
    const last = engine.enemies[2];
    await castThen(engine, 'hero_crimson');
    expect(last.maxHP - last.currentHP).toBe(2);
    expect(engine.enemies[0].currentHP).toBe(engine.enemies[0].maxHP);

    const wolf = unit(engine, 'enemy_wolf');
    forceBasic(wolf, 2, { targeting: 'weakest' });
    duelist.currentHP = 5;
    await castThen(engine, wolf.id, 'hero_bodyguard');
    expect(duelist.currentHP).toBe(2);
  });
});

describe('spoils and curios', () => {
  function atReward() {
    const engine = setup();
    openReward(engine);
    return engine;
  }

  it('applies each spoil once and offers no curio already held', () => {
    const engine = atReward();
    engine.rewardOffers = ['whetstone', 'tonic', 'dressing'];
    engine.heroes[0].sanity = 3;
    engine.chooseReward('whetstone');
    engine.chooseReward('tonic');
    expect(engine.heroes[0].sanity).toBe(3);
    expect(engine.curios.map((r) => r.id)).toEqual(['whetstone']);

    openReward(engine, 'curio');
    expect(engine.rewardOffers).not.toContain('whetstone');
  });

  it('describes no spoil in terms of enemy intent', () => {
    expect(REWARDS.map((r) => r.detail).join(' ')).not.toMatch(/intent|next (move|action)/i);
  });

  it('keeps hero Block from halving with the Bulwark Charm, but not enemy Block', async () => {
    const engine = setup();
    freezeEnemies(engine);
    const [hero] = engine.heroes;
    const enemy = engine.enemies[0];
    engine.curios.push(REWARDS.find((r) => r.id === 'bulwark')!.curio!);
    hero.shield = 4;
    enemy.shield = 4;
    const upkeep = (u: Combatant) => (engine as unknown as { turnStartUpkeep(u: Combatant): unknown }).turnStartUpkeep(u);
    upkeep(hero);
    upkeep(enemy);
    expect([hero.shield, enemy.shield]).toEqual([4, 2]);
  });

  it('offers the recovery the party needs most', () => {
    const offered = (change: (engine: CombatEngine) => void) => {
      const engine = setup();
      for (const h of engine.heroes) { h.currentHP = h.maxHP; h.sanity = 10; }
      change(engine);
      openReward(engine);
      return engine.rewardOffers;
    };
    expect(offered((e) => { e.heroes[0].currentHP = 2; })[0]).toBe('dressing');
    expect(offered((e) => { e.heroes[0].sanity = 2; })[0]).toBe('salts');
    expect(offered((e) => { e.heroes[2].currentHP = 0; })[0]).toBe('dressing');
    // A party that lacks nothing is offered only forms.
    expect(offered(() => {})).toEqual(['form', 'joined']);
  });

  it('restores only 3 Health with Field Dressing on a living hero', () => {
    const engine = atReward();
    engine.heroes[0].currentHP = 1;
    engine.rewardOffers = ['dressing'];
    engine.chooseReward('dressing');
    expect(engine.heroes[0].currentHP).toBe(4);
  });

  it('raises the fallen and calms the afflicted', () => {
    const engine = atReward();
    const [fallen, shaken] = engine.heroes;
    fallen.currentHP = 0;
    shaken.resolveState = 'afflicted';
    shaken.affliction = 'wrathful';
    engine.rewardOffers = ['dressing', 'salts', 'tonic'];
    engine.chooseReward('dressing');
    expect(fallen.currentHP).toBe(5);
    expect(shaken.resolveState).toBe('afflicted');

    const again = atReward();
    again.heroes[1].resolveState = 'afflicted';
    again.heroes[1].affliction = 'wrathful';
    again.rewardOffers = ['salts', 'tonic', 'dressing'];
    again.chooseReward('salts');
    expect(again.heroes[1]).toMatchObject({ resolveState: 'none', affliction: undefined });
  });
});

describe('curios from spoils', () => {
  const grant = (engine: CombatEngine, ...ids: string[]) => {
    for (const id of ids) engine.curios.push(REWARDS.find((r) => r.id === id)!.curio!);
  };

  it('turns grief for a fallen hero into 3 Sanity with the Mourning Veil', async () => {
    for (const [veiled, sanity] of [[false, 4], [true, 8]] as const) {
      const engine = setup();
      if (veiled) grant(engine, 'veil');
      const wolf = unit(engine, 'enemy_wolf');
      forceBasic(wolf, 2, { targeting: 'weakest' });
      engine.heroes[0].currentHP = 1;
      for (const h of engine.heroes) h.sanity = 5;
      await castThen(engine, wolf.id, 'hero_bodyguard');
      expect(engine.heroes[0].currentHP).toBe(0);
      expect(engine.heroes.slice(1).map((h) => h.sanity)).toEqual([sanity, sanity]);
    }
  });

  it('absorbs Sanity drain with Block under the Salt Ward', async () => {
    for (const [warded, sanity, block] of [[false, 7, 2], [true, 9, 0]] as const) {
      const engine = setup();
      if (warded) engine.curios.push({ id: 'salt_ward', name: 'Salt Ward', description: '' });
      const wolf = unit(engine, 'enemy_wolf');
      forceBasic(wolf, 1, { area: true, drain: 3 });
      const crimson = unit(engine, 'hero_crimson');
      Object.assign(crimson, { sanity: 10, shield: 3 });
      await castThen(engine, wolf.id, 'hero_bodyguard');
      // The hit takes 1 Block and leaves 2 for the drain.
      expect(crimson).toMatchObject({ sanity, shield: block });
    }
  });

  it('reflects only the Sanity an enemy drained with the Mirror Shard', async () => {
    const engine = setup();
    grant(engine, 'mirror_shard');
    const wolf = unit(engine, 'enemy_wolf');
    wolf.status.armor = 5;
    forceBasic(wolf, 1, { area: true, drain: 2 });
    engine.heroes[0].sanity = 1;
    const [, crimson, guard] = engine.heroes;
    crimson.sanity = guard.sanity = 10;
    const hp = wolf.currentHP;
    await castThen(engine, wolf.id, 'hero_bodyguard');
    // 1 from Oriel, who had no more to lose, then 2 from each other hero. Holy passes Armor.
    expect([crimson.sanity, guard.sanity]).toEqual([8, 8]);
    expect(hp - wolf.currentHP).toBe(5);
  });

  it('adds 2 Burn for striking one enemy twice in a row with the Cinder Lens', async () => {
    const engine = setup();
    grant(engine, 'cinder_lens');
    freezeEnemies(engine);
    const [wolf, hart] = engine.enemies;
    for (const e of engine.enemies) e.currentHP = e.maxHP = 60;
    await castThen(engine, 'hero_crimson');
    expect(wolf.status.burn).toBe(0);
    // Looking at the hit again and again must not move the focus.
    for (let i = 0; i < 3; i++) void engine.targetPreviews;
    await castThen(engine, 'hero_bodyguard');
    expect(wolf.status.burn).toBe(2);
    engine.tapUnit(hart.id);
    await castThen(engine);
    expect(hart.status.burn).toBe(0);
  });

  it('cuts enemy immunity to 1 turn with the Warden\'s Seal, never a hero\'s', async () => {
    const engine = setup();
    grant(engine, 'warden_seal');
    const wolf = engine.enemies[0];
    wolf.status.skipBuildup = 50;
    const crimson = unit(engine, 'hero_crimson');
    crimson.status.skipBuildup = 50;
    const land = (engine as unknown as { hit(ctx: unknown, target: Combatant, raw: number, type: string): number }).hit.bind(engine);
    const ctx = { heroes: engine.heroes, enemies: engine.enemies, floats: [], damageDealt: 0, bossPhaseShift: false };
    land(ctx, wolf, 1, 'stun');
    land(ctx, crimson, 1, 'freeze');
    expect(wolf.status).toMatchObject({ skipTurns: 1, ccImmunityTurns: 1 });
    expect(crimson.status).toMatchObject({ skipTurns: 1, ccImmunityTurns: 3 });
  });

  it('answers each Thorns strike with Iron Rose Forge and a Crown charge', async () => {
    const engine = setup();
    grant(engine, 'iron_rose');
    engine.curios.push({ id: 'crown_gilded_thorns', name: 'Crown', description: '' });
    const wolf = unit(engine, 'enemy_wolf');
    forceBasic(wolf, 1, { area: true });
    const [duelist, crimson, guard] = engine.heroes;
    crimson.status.thorns = 1;
    guard.status.thorns = 1;
    // A Despairing hero's Ultimate never charges.
    Object.assign(guard, { resolveState: 'afflicted', affliction: 'despairing', sanity: 1 });
    for (const h of engine.heroes) h.ultimateCooldown = 3;
    await castThen(engine, wolf.id);
    expect([duelist, crimson, guard].map((h) => h.status.forge)).toEqual([0, 1, 1]);
    expect([crimson, guard].map((h) => h.ultimateCooldown)).toEqual([2, 3]);
  });

  it('lets Thorns strike in full but lose only 1 stack with the Thornwreath', async () => {
    for (const [wreath, left] of [[false, 0], [true, 2]] as const) {
      const engine = setup();
      if (wreath) grant(engine, 'thornwreath');
      const enemy = engine.enemies.find((e) => e.currentHP > 0)!;
      forceKind(enemy, 'basic');
      for (const h of engine.heroes) {
        h.status.thorns = 3;
        h.shield = 0;
      }
      const before = enemy.currentHP;
      enemy.shield = 0;
      await castThen(engine, enemy.id, 'hero_crimson');
      const struck = engine.heroes.find((h) => h.status.thorns !== 3)!;
      expect(struck.status.thorns, `wreath ${wreath}`).toBe(left);
      expect(enemy.currentHP).toBeLessThanOrEqual(before - 3);
    }
  });

  it('gives Physical hits a 1 in 5 chance to Bleed with the Bloodletter’s Hook, without changing the hit', async () => {
    for (const [roll, bleed] of [[0.1, 2], [0.5, 0]] as const) {
      vi.spyOn(Math, 'random').mockReturnValue(roll);
      const engine = setup();
      grant(engine, 'hook');
      const target = unit(engine, engine.selectedTargetId!);
      target.shield = 0;
      target.status.armor = 0;
      const before = target.currentHP;
      expect(engine.targetPreviews.get(target.id)?.predictedDamage).toBe(2);
      await castThen(engine, 'hero_crimson');
      expect(before - target.currentHP).toBe(2);
      expect(target.status.bleed).toBe(bleed);
    }
  });

  it('revives only the first hero to fall each battle with the Saint’s Knucklebone', async () => {
    const engine = setup();
    grant(engine, 'knucklebone');
    const wolf = unit(engine, 'enemy_wolf');
    const [duelist, crimson] = engine.heroes;
    wolf.currentHP = 99;
    wolf.maxHP = 99;
    forceBasic(wolf, 6, { targeting: 'weakest' });
    duelist.currentHP = 2;
    // Its picture is told of with the blow it answered, never before the enemy acts or from a preview.
    expect(engine.targetPreviews.size).toBeGreaterThan(0);
    expect(engine.latestCurios).toBeNull();
    await castThen(engine, wolf.id, 'hero_bodyguard');
    expect(engine.latestCurios?.ids).toEqual(['saints_knucklebone']);
    expect(engine.latestAnimationEvent?.accent).toBe('spark');
    expect(duelist.currentHP).toBe(1);

    duelist.currentHP = 20;
    crimson.currentHP = 2;
    forceBasic(wolf, 6, { targeting: 'weakest' });
    await castThen(engine, wolf.id, 'hero_crimson');
    expect(crimson.currentHP).toBe(0);
  });

  it('delays the first Sanity loss to round seven with the Slow Hourglass', async () => {
    const engine = setup();
    grant(engine, 'hourglass');
    freezeEnemies(engine);
    const sanity = [];
    for (let round = 2; round <= 7; round++) {
      await castThen(engine);
      sanity.push(engine.heroes[0].sanity);
    }
    expect(sanity).toEqual([10, 10, 10, 10, 10, 9]);
  });

  it('checks Resolve as the round starts and applies the Medal of Valor', async () => {
    const engine = setup();
    freezeEnemies(engine);
    grant(engine, 'medal');
    vi.mocked(Math.random).mockReturnValue(0.4);
    engine.roundNumber = 4;
    engine.heroes[0].sanity = 1;
    await castThen(engine);
    expect(engine.heroes[0]).toMatchObject({ sanity: 6, virtue: 'focused', resolveState: 'virtuous' });
    expect(engine.stats.resolveChecks).toBe(1);
  });

  it('caps mixed recovery and leaves fallen heroes alone', () => {
    const engine = setup();
    openReward(engine);
    const [hurt, shaken, fallen] = engine.heroes;
    hurt.currentHP -= 3;
    shaken.sanity = 2;
    fallen.currentHP = 0;
    fallen.sanity = 1;
    engine.rewardOffers = ['tonic'];
    engine.chooseReward('tonic');
    expect(hurt).toMatchObject({ currentHP: hurt.maxHP - 1, sanity: 10 });
    expect(shaken).toMatchObject({ currentHP: shaken.maxHP, sanity: 4 });
    expect(fallen).toMatchObject({ currentHP: 0, sanity: 1 });
  });
});

describe('what each hero did', () => {
  it('counts the Health a hit removed and who removed it', async () => {
    const engine = setup();
    const wolf = unit(engine, 'enemy_wolf');
    const before = wolf.currentHP;
    const caster = engine.activeHero!.id;
    await castThen(engine, 'hero_crimson');
    const dealt = Object.values(engine.stats.deeds ?? {}).reduce((sum, d) => sum + (d?.damage ?? 0), 0);
    expect(engine.stats.deeds?.[caster as HeroId]?.damage).toBeGreaterThan(0);
    expect(dealt).toBeGreaterThanOrEqual(before - wolf.currentHP);
  });
});

describe('the second way through an event', () => {
  it('asks one hero for the whole price', () => {
    const engine = setup();
    engine.startTest({ stop: 'event', act: 1, party: ['hero_duelist', 'hero_crimson', 'hero_bodyguard'], event: 'font' });
    for (const h of engine.heroes) h.sanity = 3;
    const before = engine.heroes.map((h) => h.currentHP);
    const payer = payerOf(engine.heroes, 'bleed')!;
    engine.chooseEvent('bleed');
    engine.heroes.forEach((h, i) => { expect(h.currentHP).toBe(before[i] - (h === payer ? 4 : 0)); });
    expect(engine.heroes.every((h) => h.sanity > 3)).toBe(true);
  });

  it('stays shut when nobody could pay and live', () => {
    const engine = setup();
    engine.startTest({ stop: 'event', act: 1, party: ['hero_duelist', 'hero_crimson', 'hero_bodyguard'], event: 'font' });
    for (const h of engine.heroes) h.currentHP = 4;
    expect(canPay(engine.heroes, 'bleed')).toBe(false);
    engine.chooseEvent('bleed');
    expect(engine.choiceResult).toBeNull();
  });
});

describe('enemy habits', () => {
  it('lets the Hart prey on the most shaken hero who still has Sanity', async () => {
    const engine = setup();
    const hart = unit(engine, 'enemy_hart');
    forceKind(hart, 'basic');
    unit(engine, 'hero_bodyguard').sanity = 3;
    const before = unit(engine, 'hero_bodyguard').currentHP;
    await castThen(engine, hart.id, 'hero_crimson');
    expect(before - unit(engine, 'hero_bodyguard').currentHP).toBe(2);
    expect(unit(engine, 'hero_bodyguard').sanity).toBe(2);
  });

  it('drains Sanity when Hollow Moon uses Wane', async () => {
    const engine = setup();
    vi.mocked(Math.random).mockReturnValue(0.3);
    goTo(engine, 'battle', 3);
    const moon = unit(engine, 'enemy_hollow_moon');
    await castThen(engine, moon.id, 'hero_crimson');
    expect(engine.heroes.map((h) => h.sanity)).toEqual([9, 8, 9]);
    expect(moon.skillCooldown).toBe(3);
  });

  it('burns every hero with Scatter', async () => {
    const engine = await setupBoss();
    const bearer = unit(engine, 'enemy_bearer');
    for (const hero of engine.heroes) hero.shield = 0;
    forceKind(bearer, 'skill');
    await castThen(engine, bearer.id, 'hero_crimson');
    // Vespera's turn has begun, so her Burn has halved.
    expect(unit(engine, 'hero_duelist').status.burn).toBe(2);
    expect(unit(engine, 'hero_bodyguard').status.burn).toBe(2);
    expect(unit(engine, 'hero_crimson').status.burn).toBe(1);
  });
});

describe('Sanity under pressure', () => {
  it('retests a Virtue at zero, then holds an Affliction until 6 Sanity ends it', async () => {
    const engine = setup();
    freezeEnemies(engine);
    const [hero, ally] = engine.heroes;
    engine.curios.push(REWARDS.find((r) => r.id === 'vigil_bell')!.curio!);
    Object.assign(hero, { sanity: 1, resolveState: 'virtuous', virtue: 'stalwart' });
    engine.roundNumber = 4;
    await castThen(engine);
    expect(hero).toMatchObject({ sanity: 0, resolveState: 'afflicted', affliction: 'reckless', virtue: undefined });
    expect(ally.shield).toBe(3);
    expect(engine.stats.resolveChecks).toBe(1);
    const restore = (engine as unknown as { restoreSanity(ctx: unknown, h: Combatant, amount: number): void }).restoreSanity.bind(engine);
    const ctx = { heroes: engine.heroes, enemies: engine.enemies, floats: [], damageDealt: 0, bossPhaseShift: false };
    restore(ctx, hero, 5);
    expect(hero).toMatchObject({ sanity: 5, resolveState: 'afflicted' });
    restore(ctx, hero, 1);
    expect(hero).toMatchObject({ sanity: 6, resolveState: 'none', affliction: undefined });
  });

  it.each(['vigilant', 'inspiring', 'focused', 'resilient'] as const)('applies %s at turn start', async (virtue) => {
    const engine = setup();
    const [hero, ally] = engine.heroes;
    Object.assign(hero, { resolveState: 'virtuous', virtue, shield: 4, ultimateCooldown: 4 });
    hero.currentHP -= 2;
    ally.sanity = 3;
    engine.roundNumber = 2;
    await castThen(engine, hero.id);
    expect(hero.shield).toBe(virtue === 'vigilant' ? 4 : 2);
    expect(hero.ultimateCooldown).toBe(virtue === 'focused' ? 2 : 3);
    expect(hero.currentHP).toBe(hero.maxHP - (virtue === 'resilient' ? 1 : 2));
    expect(ally.sanity).toBe(virtue === 'inspiring' ? 4 : 3);
  });

  it('limits Haunted to nonlethal loss and slows Distracted on odd rounds', async () => {
    const engine = setup();
    const [hero, ally] = engine.heroes;
    Object.assign(hero, { resolveState: 'afflicted', affliction: 'haunted', sanity: 0, currentHP: 2 });
    Object.assign(ally, { resolveState: 'afflicted', affliction: 'distracted', sanity: 0, skillCooldown: 2 });
    engine.roundNumber = 3;
    await castThen(engine, hero.id);
    expect(hero.currentHP).toBe(1);
    await castThen(engine, ally.id);
    expect(ally.skillCooldown).toBe(2);
    engine.roundNumber = 4;
    await castThen(engine, hero.id);
    expect(hero.currentHP).toBe(1);
    await castThen(engine, ally.id);
    expect(ally.skillCooldown).toBe(1);
  });

  it.each([false, true])('tests survivors when a companion falls (Bleed %s)', async (bleed) => {
    const engine = setup();
    freezeEnemies(engine);
    const [hero, ally, guard] = engine.heroes;
    hero.sanity = 1;
    ally.currentHP = 1;
    if (bleed) ally.status.bleed = 2;
    else forceBasic(engine.enemies[0], 3, { targeting: 'weakest' });
    await castThen(engine, bleed ? ally.id : engine.enemies[0].id, guard.id);
    expect(ally.currentHP).toBe(0);
    expect(guard.sanity).toBe(9);
    expect(hero.resolveState).toBe('afflicted');
    expect(engine.stats.resolveChecks).toBe(1);
  });

  it('previews and applies Frayed Tithe and Interpose', async () => {
    const engine = setup();
    const [hero, crimson, guard] = engine.heroes;
    crimson.sanity = 5;
    await castThen(engine, crimson.id);
    engine.selectAbility('skill', false);
    const enemy = engine.enemies[0];
    const hp = enemy.currentHP;
    expect(engine.targetPreviews.get(enemy.id)?.predictedDamage).toBe(3);
    await castThen(engine, guard.id);
    expect(enemy.currentHP).toBe(hp - 3);
    engine.selectAbility('skill', false);
    engine.tapUnit(crimson.id);
    await castThen(engine, hero.id);
    expect(crimson.sanity).toBe(7);
  });

  it('restores nerve on a Frayed parry', async () => {
    const engine = setup();
    engine.heroes[0].sanity = 5;
    forceBasic(engine.enemies[0], 2);
    engine.selectAbility('skill', false);
    await castThen(engine, engine.enemies[0].id, engine.heroes[1].id);
    expect(engine.heroes[0].sanity).toBe(6);
  });
});

describe('Sanity on enemy encounters', () => {
  it('previews and grants relief for killing a boss', async () => {
    const engine = await setupBoss();
    const boss = engine.enemies.find((e) => e.isBoss)!;
    boss.currentHP = 1;
    boss.shield = 0;
    const hero = engine.heroes[0];
    hero.sanity = 4;
    if (engine.selectedTargetId !== boss.id) engine.tapUnit(boss.id);
    expect(engine.targetPreviews.get(hero.id)?.restoresSanity).toBe(true);
    expect(hero.sanity).toBe(4);
    await castThen(engine, engine.heroes[1].id);
    expect(hero.sanity).toBe(6);
  });

  it('uses the tier before an attack to decide extra drain for each recipient', async () => {
    const engine = setup();
    const foe = engine.enemies[0];
    forceBasic(foe, 1, { area: true, drain: 1 });
    const effect = foe.abilities[0].effects[0];
    if (effect.type === 'damage') effect.frayedDrain = 2;
    engine.heroes[0].sanity = 6;
    engine.heroes[1].sanity = 5;
    await castThen(engine, foe.id, engine.heroes[1].id);
    expect(engine.heroes.map((h) => h.sanity)).toEqual([5, 2, 9]);
  });
});

describe('spoken reactions', () => {
  it('gives the first newly Frayed hero a line, then prioritizes a survivor and their verdict', async () => {
    const engine = setup();
    freezeEnemies(engine);
    const [hero, friend, guard] = engine.heroes;
    const lines: string[] = [];
    engine.subscribe(() => {
      const speech = engine.speech;
      if (speech && lines.at(-1) !== speech.cue) lines.push(speech.cue);
      if (engine.activeResolveEvent) {
        expect(speech?.hero).toBe(hero.id);
        expect(engine.activeResolveEvent.subtitle).toBe(`“${speech?.text}”`);
      }
    });
    engine.roundNumber = 4;
    hero.sanity = friend.sanity = 6;
    await castThen(engine);
    expect(engine.speech).toMatchObject({ hero: hero.id, cue: 'frayed' });
    friend.currentHP = 1;
    hero.sanity = 1;
    forceBasic(engine.enemies[0], 3, { targeting: 'weakest' });
    await castThen(engine, engine.enemies[0].id, guard.id);
    expect(lines).toEqual(['frayed', 'fallen', 'reckless']);
    expect(engine.speech).toBeNull();
    openReward(engine);
    engine.rewardOffers = ['salts'];
    engine.chooseReward('salts');
    expect(engine.speech).toMatchObject({ hero: hero.id, cue: 'cured' });
    engine.continueFromReward();
    expect(engine.speech).toBeNull();
  });

  it('lets a survivor speak after a boss and clears the line on a new run', async () => {
    const engine = await setupBoss();
    engine.heroes[1].currentHP = 0;
    for (const enemy of engine.enemies) enemy.currentHP = enemy.id === engine.selectedTargetId ? 1 : 0;
    await castThen(engine);
    expect(engine.screen).toBe('victory');
    expect(engine.speech?.cue).toBe('boss');
    expect(engine.speech?.hero).not.toBe(engine.heroes[1].id);
    engine.startNewRun();
    expect(engine.speech).toBeNull();
  });
});

describe('leader traits', () => {
  const led = (seed: number, id: HeroId) => {
    const engine = new CombatEngine({ ...runRng(seed), delay: () => new Promise(() => {}) });
    engine.ownedRoster = [...ROSTER];
    engine.startNewRun();
    engine.chooseHero(id);
    engine.continueFromHero();
    return engine;
  };
  const count = (hit: (seed: number) => boolean) => Array.from({ length: 200 }, (_, i) => i + 1).filter(hit).length;

  it('leads Vespera past more events', () => {
    const events = (id: HeroId) => {
      const engine = led(1, id);
      engine.jumpTo('route');
      return engine.roads.flat().filter((kind) => kind === 'event').length;
    };
    expect(events('hero_crimson')).toBe(events('hero_duelist') + 1);
  });

  it('leads Morrow past fewer battles, and reads a plan saved in full as its first two roads', () => {
    const at = (id: HeroId) => {
      const engine = led(1, id);
      engine.jumpTo('route');
      return engine;
    };
    const battles = (id: HeroId) => at(id).roads.flat().filter((kind) => kind === 'battle').length;
    expect(battles('hero_morrow')).toBe(battles('hero_duelist') - 1);
    // Sevra's extra Elite stands against the act's event, never in its place.
    expect(at('hero_sevra').roads).toContainEqual(['elite', 'event']);
    const saved = readRun(JSON.parse(JSON.stringify(at('hero_duelist').checkpoint)))!;
    const engine = new CombatEngine();
    engine.resumeRun({ ...saved, roads: Array.from({ length: 4 }, () => ['camp', 'battle', 'event', 'elite'] as RouteKind[]) });
    expect(engine.roads).toEqual(Array.from({ length: 4 }, () => ['battle', 'camp']));
  });

  it('offers Ysabel more Thorns curios', () => {
    const favored = (id: HeroId) => count((seed) => {
      const engine = led(seed, id);
      engine.jumpTo('curio');
      return engine.rewardOffers.some((offer) => offer === 'thornwreath' || offer === 'iron_rose');
    });
    expect(favored('hero_ysabel')).toBeGreaterThan(favored('hero_bodyguard') + 15);
  });
});

describe('Salt Ward and Thorns edge cases', () => {
  it('does not spend Salt Ward Block at zero Sanity and shields grief on hero fall', async () => {
    const engine = setup();
    engine.curios.push(EVENT_CURIOS.bell);
    const [duelist, crimson, guard] = engine.heroes;
    const foe = engine.enemies[0];
    foe.abilities[0] = {
      ...foe.abilities[0],
      targetScope: 'allEnemies',
      effects: [{ type: 'damage', amount: 2, damageType: 'holy', sanityDrain: 2 }]
    };
    foe.skillCooldown = 9;
    duelist.sanity = 0;
    duelist.resolveState = 'afflicted';
    duelist.affliction = 'haunted';
    duelist.shield = 4;
    crimson.currentHP = 1;
    crimson.shield = 0;
    guard.sanity = 5;
    guard.shield = 5;
    await castThen(engine, foe.id, 'hero_bodyguard');
    // Duelist took 2 damage (Block 4 -> 2) and spent 0 extra Block at 0 Sanity.
    expect(duelist.shield).toBe(2);
    // Guard took 2 damage (Block 5 -> 3), absorbed 2 drain + 1 grief with Block (3 -> 0), losing 0 Sanity.
    expect(guard.shield).toBe(0);
    expect(guard.sanity).toBe(5);
  });

  it('stops spending Thorns stacks and triggering Iron Rose once the attacker dies', async () => {
    const engine = setup();
    engine.curios.push(REWARDS.find((r) => r.id === 'iron_rose')!.curio!);
    const [duelist, crimson, guard] = engine.heroes;
    const foe = engine.enemies[0];
    foe.abilities[0] = {
      ...foe.abilities[0],
      targetScope: 'allEnemies',
      effects: [{ type: 'damage', amount: 1, damageType: 'physical' }]
    };
    foe.skillCooldown = 9;
    foe.currentHP = 2;
    engine.tapUnit(engine.enemies[1].id);
    duelist.status.thorns = 2;
    crimson.status.thorns = 2;
    guard.status.thorns = 2;
    await castThen(engine, foe.id, 'hero_duelist');
    expect(foe.currentHP).toBe(0);
    expect(duelist.status.thorns).toBe(0);
    expect(duelist.status.forge).toBe(1);
    expect(crimson.status.thorns).toBe(2);
    expect(crimson.status.forge).toBe(0);
    expect(guard.status.thorns).toBe(2);
    expect(guard.status.forge).toBe(0);
  });
});
