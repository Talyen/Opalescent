// Headless run simulator for balance checks. Drives the real CombatEngine with a seeded
// RNG, instant pacing and a scripted player, so results are reproducible per seed.
import { type HeroId, ROSTER } from './content';
import { CombatEngine, FINAL_ACT, type RouteKind, SANITY_MAX } from './engine';
import { isStory, planStory } from './stories';
import { runRng } from './rng';
import { readRun } from './runSave';
import type { AbilityKind, RewardId } from './types';

/** What the scripted player does at a Camp. It never retreats. */
export type CampChoice = 'brazier' | 'rations';
export type PolicyName = 'greedy' | 'basic' | 'tactical';

/** Roads the scripted player prefers, best first: pushing on while healthy, resting when hurt. */
const ROUTE_PRIORITY: Record<'strong' | 'healthy' | 'hurt', RouteKind[]> = {
  strong: ['elite', 'battle', 'event', 'camp'],
  healthy: ['battle', 'event', 'elite', 'camp'],
  hurt: ['camp', 'event', 'battle', 'elite']
};
/** Below this share of the party's Health the scripted player looks for rest. */
const HURT = 0.55;
/** A full party above this share of its Health seeks out elites. */
const STRONG = 0.75;

const partyHealth = (engine: CombatEngine) =>
  engine.heroes.reduce((s, h) => s + Math.max(0, h.currentHP), 0) / engine.heroes.reduce((s, h) => s + h.maxHP, 0);

/** Spoils by need: Health first, then Sanity, then mixed recovery. */
function neededSpoil(engine: CombatEngine): RewardId {
  const hurt = engine.heroes.some((h) => h.currentHP < h.maxHP * 0.7);
  const shaken = engine.heroes.some((h) => h.currentHP > 0 && (h.sanity <= 5 || h.resolveState === 'afflicted'));
  const need: RewardId[] = hurt ? ['dressing', 'salts', 'tonic'] : shaken ? ['salts', 'dressing', 'tonic'] : ['tonic', 'dressing', 'salts'];
  return need.find((id) => engine.rewardOffers.includes(id)) ?? engine.rewardOffers[0];
}

/** Curios the scripted player prefers, best first. */
const REWARD_PRIORITY: RewardId[] = ['whetstone', 'bulwark', 'cinder_lens', 'warden_seal', 'dressing', 'knucklebone', 'thornwreath', 'hook', 'mirror_shard', 'iron_rose', 'vigil_bell', 'hourglass', 'medal', 'veil', 'salts', 'tonic'];

export interface RunResult {
  seed: number;
  outcome: 'victory' | 'defeat' | 'stalled';
  /** Stops reached when the run ended, counted from the opening skirmish. */
  stops: number;
  /** The act the run ended in. */
  act: number;
  /** Whether the run ended at the final boss, won or lost. */
  atFinalBoss: boolean;
  resolveChecks: number;
  virtues: number;
  afflictions: number;
  firstBattleRounds: number;
  bossRounds: number;
  heroesAlive: number;
  partyHpRatio: number;
  /** Battles fought and rounds played over the whole run, for pacing. */
  battles: number;
  rounds: number;
  /** The kind of stop the run ended on. */
  lastKind: string;
  /** Estimated minutes at the table: animation the engine waits for, plus thinking time per decision and screen. */
  minutes: number;
}

/** Seconds a player spends on each hero's action and on each screen between battles. */
const THINK_SECONDS = 8;
const SCREEN_SECONDS = 15;

export interface SimOptions {
  campChoice: CampChoice;
  /** The hero who leads the run. Defaults to the first in the roster. */
  leader?: HeroId;
  policy?: PolicyName;
  /** Save the run through JSON and resume it in a fresh engine at every checkpoint, as a page reload does. */
  reload?: boolean;
  /** Safety cap on player decisions before a run counts as stalled. */
  maxDecisions?: number;
}

const instant = () => Promise.resolve();
// Prefer setImmediate (Node) so pending engine microtasks drain without the 1 ms timer clamp.
const nextTick =
  (globalThis as { setImmediate?: (cb: () => void) => void }).setImmediate ?? ((cb: () => void) => setTimeout(cb, 0));
const flush = () => new Promise<void>((r) => nextTick(r));

/** Picks the ability for the active hero. Greedy: Ultimate, then Skill, then Basic. */
function chooseKind(engine: CombatEngine, policy: PolicyName): AbilityKind {
  const hero = engine.activeHero;
  if (!hero || policy === 'basic') return 'basic';
  if (hero.ultimateCooldown === 0) return 'ultimate';
  if (hero.skillCooldown === 0) return 'skill';
  return 'basic';
}

/** Single-enemy abilities focus the living foe with the least health. */
function chooseTarget(engine: CombatEngine) {
  if (engine.selectedAbility?.targetScope !== 'singleEnemy') return;
  const weakest = engine.enemies
    .filter((e) => e.currentHP > 0)
    .sort((a, b) => a.currentHP - b.currentHP)[0];
  if (weakest && weakest.id !== engine.selectedTargetId) engine.tapUnit(weakest.id);
}

/**
 * A careful player: weighs every ready ability and target by its preview. Kills count most, then
 * damage, then the Health, Block and Sanity it saves where the party is short of them.
 */
function chooseTactically(engine: CombatEngine) {
  const hero = engine.activeHero;
  if (!hero) return;
  let best = { score: -Infinity, kind: 'basic' as AbilityKind, target: null as string | null };
  for (const ability of hero.abilities) {
    if (ability.kind === 'skill' && hero.skillCooldown > 0) continue;
    if (ability.kind === 'ultimate' && hero.ultimateCooldown > 0) continue;
    engine.selectAbility(ability.kind, false);
    const pool = ability.targetScope === 'singleEnemy' ? engine.enemies : ability.targetScope === 'singleAlly' ? engine.heroes : [];
    const targets = pool.filter((u) => u.currentHP > 0).map((u) => u.id);
    for (const target of targets.length ? targets : [null]) {
      if (target && engine.selectedTargetId !== target) engine.tapUnit(target);
      let score = ability.effects.some((e) => e.type === 'riposte') ? 2 : 0;
      for (const [id, p] of engine.targetPreviews) {
        const unit = engine.unitById(id)!;
        if (!unit.isHero) {
          const dealt = Math.min(unit.currentHP, p.predictedDamage - p.blockSpent);
          // Damage over time keeps working. Finishing a wounded enemy denies its turns.
          const lasting = ability.effects.some((e) => e.type === 'damage' && ['burn', 'poison', 'bleed'].includes(e.damageType));
          score += dealt * (lasting && dealt < unit.currentHP ? 1.8 : 1) + p.blockSpent * 0.5;
          score += dealt >= unit.currentHP ? 5 : (dealt / unit.currentHP) * 2;
          continue;
        }
        const missing = 1 - unit.currentHP / unit.maxHP;
        score += p.predictedHeal * (0.5 + missing) + p.predictedShield * (0.3 + missing * 0.5) - p.selfCost * (0.5 + missing);
        if (p.restoresSanity) score += unit.sanity <= 2 ? 4 : unit.sanity < 6 ? 2 : 0.5;
      }
      for (const e of ability.effects) {
        if (e.type !== 'armor' && e.type !== 'forge' && e.type !== 'thorns') continue;
        score += e.amount * (e.type === 'forge' ? 0.8 : 0.5) * (e.target === 'self' ? 1 : engine.heroes.filter((h) => h.currentHP > 0).length);
      }
      if (score > best.score) best = { score, kind: ability.kind, target };
    }
  }
  engine.selectAbility(best.kind, false);
  if (best.target && engine.selectedTargetId !== best.target) engine.tapUnit(best.target);
}

export async function simulateRun(seed: number, options: SimOptions): Promise<RunResult> {
  const policy = options.policy ?? 'greedy';
  const maxDecisions = options.maxDecisions ?? 2000;
  let waitedMs = 0;
  let screens = 0;
  const makeEngine = (from: number) => {
    const fresh = new CombatEngine({
      ...runRng(from),
      delay: (ms) => {
        waitedMs += ms;
        return instant();
      }
    });
    fresh.ownedRoster = [...ROSTER];
    return fresh;
  };
  let engine = makeEngine(seed);
  engine.startNewRun();
  engine.chooseHero(options.leader ?? ROSTER[0]);
  engine.continueFromHero();

  let firstBattleRounds = 0;
  let decisions = 0;
  let outcome: RunResult['outcome'] = 'stalled';

  let resumed: CombatEngine['checkpoint'] = null;
  while (decisions < maxDecisions) {
    if (options.reload && engine.checkpoint && engine.checkpoint !== resumed) {
      const run = readRun(JSON.parse(JSON.stringify(engine.checkpoint)));
      if (!run) throw new Error('The saved run did not load');
      engine.returnToTitle();
      engine = makeEngine(seed + 1);
      engine.resumeRun(run);
      resumed = engine.checkpoint;
    }
    await flush();
    if (engine.screen === 'victory' || engine.screen === 'defeat') {
      outcome = engine.screen;
      break;
    }
    if (engine.screen === 'recruit') {
      screens += 1;
      if (firstBattleRounds === 0) firstBattleRounds = engine.roundNumber;
      // A fixed first pick would give each leader a different, equally fixed party.
      const pick = policy === 'tactical' ? (seed * 7 + engine.act * 3 + engine.heroes.length) % engine.heroOffers.length : 0;
      engine.chooseHero(engine.heroOffers[pick]);
      engine.continueFromHero();
      continue;
    }
    if (engine.screen === 'route') {
      screens += 1;
      const health = partyHealth(engine);
      const order = ROUTE_PRIORITY[health < HURT ? 'hurt' : health > STRONG && engine.heroes.length === 3 ? 'strong' : 'healthy'];
      engine.chooseRoute(order.find((k) => engine.routeOffers.includes(k)) ?? engine.routeOffers[0]);
      continue;
    }
    if (engine.screen === 'camp') {
      screens += 1;
      const other: CampChoice = options.campChoice === 'brazier' ? 'rations' : 'brazier';
      // Anyone fallen needs Rations whatever the plan.
      if (engine.heroes.some((h) => h.currentHP <= 0)) engine.chooseCamp('rations');
      engine.chooseCamp(options.campChoice);
      // Rations do nothing for a party at full Health: kindle instead.
      if (engine.choiceResult === null) engine.chooseCamp(other);
      engine.continueFromCamp();
      continue;
    }
    if (engine.screen === 'event') {
      screens += 1;
      const health = partyHealth(engine);
      if (isStory(engine.eventId)) {
        const effects = planStory(engine.eventId, engine.heroes, SANITY_MAX);
        if (effects.every(c => c.health >= c.hero.currentHP || c.health >= 4)) engine.chooseEvent(engine.eventId);
      } else if (engine.eventId === 'reliquary') engine.chooseEvent('shatter');
      else if (engine.eventId === 'font' && health >= 0.65) engine.chooseEvent('drink');
      else if (engine.eventId === 'hearth' && health < 0.75) engine.chooseEvent('warm');
      else if (engine.eventId === 'bell' && health >= 0.65) engine.chooseEvent('ring');
      else if (engine.eventId === 'altar' && health >= 0.6) engine.chooseEvent('gaze');
      else if (engine.eventId === 'cairn') engine.chooseEvent('vow');
      if (engine.choiceResult === null) engine.chooseEvent('leave');
      engine.continueFromEvent();
      continue;
    }
    if (engine.screen === 'reward' || engine.screen === 'curio') {
      screens += 1;
      const pick = engine.screen === 'reward' ? neededSpoil(engine) : REWARD_PRIORITY.find((id) => engine.rewardOffers.includes(id)) ?? engine.rewardOffers[0];
      engine.chooseReward(pick);
      engine.continueFromReward();
      continue;
    }
    if (!engine.isPlayerTurn) continue;
    decisions += 1;
    if (policy === 'tactical') chooseTactically(engine);
    else {
      engine.selectAbility(chooseKind(engine, policy), false);
      chooseTarget(engine);
    }
    await engine.confirmSelectedAbility();
  }

  const heroes = engine.heroes;
  const atFinalBoss = engine.act === FINAL_ACT && engine.currentStop.kind === 'boss';
  return {
    seed,
    outcome,
    stops: engine.stopNumber,
    act: engine.act,
    atFinalBoss,
    resolveChecks: engine.stats.resolveChecks,
    virtues: engine.stats.virtues,
    afflictions: engine.stats.afflictions,
    // Recorded at the first recruit; a run that fell in the skirmish is still on it.
    firstBattleRounds: firstBattleRounds || engine.roundNumber,
    bossRounds: atFinalBoss ? engine.roundNumber : 0,
    heroesAlive: heroes.filter((h) => h.currentHP > 0).length,
    partyHpRatio: heroes.reduce((s, h) => s + h.currentHP, 0) / heroes.reduce((s, h) => s + h.maxHP, 0),
    battles: engine.path.filter((stop) => !['event', 'camp'].includes(stop.kind)).length,
    rounds: engine.stats.totalRounds,
    lastKind: engine.currentStop.kind,
    minutes: (waitedMs / 1000 + decisions * THINK_SECONDS + (screens + 1) * SCREEN_SECONDS) / 60
  };
}

export interface SimSummary {
  campChoice: CampChoice;
  runs: number;
  winRate: number;
  resolveRate: number;
  avgChecks: number;
  afflictionRate: number;
  virtueRate: number;
  stalled: number;
  avgFirstBattleRounds: number;
  /** Share of runs that cleared each act's boss. */
  actsCleared: number[];
  avgBossRounds: number;
  avgHeroesAlive: number;
  avgPartyHp: number;
  avgMinutes: number;
}

export function summarize(campChoice: CampChoice, results: RunResult[]): SimSummary {
  const avg = (f: (r: RunResult) => number, rs = results) => (rs.length ? rs.reduce((s, r) => s + f(r), 0) / rs.length : 0);
  const wins = results.filter((r) => r.outcome === 'victory');
  const reachedBoss = results.filter((r) => r.atFinalBoss);
  const cleared = (act: number) => results.filter((r) => r.act > act || r.outcome === 'victory').length / Math.max(1, results.length);
  return {
    campChoice,
    actsCleared: Array.from({ length: FINAL_ACT }, (_, i) => cleared(i + 1)),
    runs: results.length,
    resolveRate: avg((r) => Number(r.resolveChecks > 0)),
    avgChecks: avg((r) => r.resolveChecks),
    afflictionRate: avg((r) => Number(r.afflictions > 0)),
    virtueRate: avg((r) => Number(r.virtues > 0)),
    winRate: results.length ? wins.length / results.length : 0,
    stalled: results.filter((r) => r.outcome === 'stalled').length,
    avgFirstBattleRounds: avg((r) => r.firstBattleRounds),
    avgBossRounds: avg((r) => r.bossRounds, reachedBoss),
    avgHeroesAlive: avg((r) => r.heroesAlive, wins),
    avgPartyHp: avg((r) => r.partyHpRatio, wins),
    avgMinutes: avg((r) => r.minutes, wins)
  };
}
