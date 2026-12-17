// Headless run simulator for balance checks. Drives the real CombatEngine with a seeded
// RNG, instant pacing and a scripted player, so results are reproducible per seed.
import { type HeroId, ROSTER } from './content';
import { CombatEngine, FINAL_ACT, type RouteKind } from './engine';
import { runRng } from './rng';
import type { AbilityKind, RewardId } from './types';

/** What the scripted player does at a Camp. It never retreats. */
export type CampChoice = 'brazier' | 'rations';
export type PolicyName = 'greedy' | 'basic';

/** Roads the scripted player prefers, best first. */
const ROUTE_PRIORITY: RouteKind[] = ['battle', 'elite', 'camp', 'event'];

/** Spoils the scripted player prefers, best first. */
const REWARD_PRIORITY: RewardId[] = ['whetstone', 'bulwark', 'dressing', 'knucklebone', 'thornwreath', 'hook', 'wick', 'ember', 'veil', 'salts', 'oil'];

export interface RunResult {
  seed: number;
  outcome: 'victory' | 'defeat' | 'stalled';
  /** Stops reached when the run ended, counted from the opening skirmish. */
  stops: number;
  /** The act the run ended in. */
  act: number;
  /** Whether the run ended at the final boss, won or lost. */
  atFinalBoss: boolean;
  firstBattleRounds: number;
  bossRounds: number;
  heroesAlive: number;
  partyHpRatio: number;
  torchlight: number;
}

export interface SimOptions {
  campChoice: CampChoice;
  /** The hero who leads the run. Defaults to the first in the roster. */
  leader?: HeroId;
  policy?: PolicyName;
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

export async function simulateRun(seed: number, options: SimOptions): Promise<RunResult> {
  const policy = options.policy ?? 'greedy';
  const maxDecisions = options.maxDecisions ?? 2000;
  const engine = new CombatEngine({ ...runRng(seed), delay: instant });
  engine.startNewRun();
  engine.chooseHero(options.leader ?? ROSTER[0]);
  engine.continueFromHero();

  let firstBattleRounds = 0;
  let decisions = 0;
  let outcome: RunResult['outcome'] = 'stalled';

  while (decisions < maxDecisions) {
    await flush();
    if (engine.screen === 'victory' || engine.screen === 'defeat') {
      outcome = engine.screen;
      break;
    }
    if (engine.screen === 'recruit') {
      if (firstBattleRounds === 0) firstBattleRounds = engine.roundNumber;
      engine.chooseHero(engine.heroOffers[0]);
      engine.continueFromHero();
      continue;
    }
    if (engine.screen === 'route') {
      engine.chooseRoute(ROUTE_PRIORITY.find((k) => engine.routeOffers.includes(k)) ?? engine.routeOffers[0]);
      continue;
    }
    if (engine.screen === 'camp') {
      const other: CampChoice = options.campChoice === 'brazier' ? 'rations' : 'brazier';
      engine.chooseCamp(options.campChoice);
      // Rations do nothing for a party at full Health: kindle instead.
      if (engine.choiceResult === null) engine.chooseCamp(other);
      engine.continueFromCamp();
      continue;
    }
    if (engine.screen === 'event') {
      engine.chooseEvent(engine.eventId === 'reliquary' ? 'shatter' : 'reach');
      if (engine.choiceResult === null) engine.chooseEvent('leave');
      engine.continueFromEvent();
      continue;
    }
    if (engine.screen === 'reward' || engine.screen === 'curio') {
      const pick = REWARD_PRIORITY.find((id) => engine.rewardOffers.includes(id)) ?? engine.rewardOffers[0];
      engine.chooseReward(pick);
      engine.continueFromReward();
      continue;
    }
    if (!engine.isPlayerTurn) continue;
    decisions += 1;
    engine.selectAbility(chooseKind(engine, policy), false);
    chooseTarget(engine);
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
    // Recorded at the first recruit; a run that fell in the skirmish is still on it.
    firstBattleRounds: firstBattleRounds || engine.roundNumber,
    bossRounds: atFinalBoss ? engine.roundNumber : 0,
    heroesAlive: heroes.filter((h) => h.currentHP > 0).length,
    partyHpRatio: heroes.reduce((s, h) => s + h.currentHP, 0) / heroes.reduce((s, h) => s + h.maxHP, 0),
    torchlight: engine.torchlight
  };
}

export interface SimSummary {
  campChoice: CampChoice;
  runs: number;
  winRate: number;
  stalled: number;
  avgFirstBattleRounds: number;
  /** Share of runs that cleared each act's boss. */
  actsCleared: number[];
  avgBossRounds: number;
  avgHeroesAlive: number;
  avgPartyHp: number;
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
    winRate: results.length ? wins.length / results.length : 0,
    stalled: results.filter((r) => r.outcome === 'stalled').length,
    avgFirstBattleRounds: avg((r) => r.firstBattleRounds),
    avgBossRounds: avg((r) => r.bossRounds, reachedBoss),
    avgHeroesAlive: avg((r) => r.heroesAlive, wins),
    avgPartyHp: avg((r) => r.partyHpRatio, wins)
  };
}
