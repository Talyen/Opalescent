// Headless run simulator for balance checks. Drives the real CombatEngine with a seeded
// RNG, instant pacing and a scripted player, so results are reproducible per seed.
import { ROAD_IDS, type RoadPlan } from './emberRoads';
import { chooseReadyUltimate, chooseTactically } from './autoplay';
import { type HeroId, ROSTER } from './content';
import { dailyPlan } from './daily';
import { canPay, CombatEngine, conditionAfterOffer, EVENT_WAYS, type EventChoice, FINAL_ACT, healthiestHero, type RouteKind, SANITY_MAX } from './engine';
import { applyHeroProgression, CHARMS, defaultSave, leaderReach, MAX_HERO_LEVEL, MAX_HERO_RANK, MAX_WEAPON_TIER, type SaveState } from './progression';
import { ACHIEVEMENTS, closedOffers } from './achievements';
import { isStory, otherWay, planStory } from './stories';
import { runRng, seededRng } from './rng';
import { readRun } from './runSave';
import type { AbilityKind, BurdenId, DeepId, RewardId } from './types';

/** What the scripted player does at a Camp. It never retreats. */
export type CampChoice = 'brazier' | 'rations';
export type PolicyName = 'greedy' | 'basic' | 'hasty' | 'tactical';

/** Roads the scripted player prefers, best first: seeking curios while strong, resting when hurt. */
const ROUTE_PRIORITY: Record<'strong' | 'healthy' | 'hurt', RouteKind[]> = {
  strong: ['elite', 'event', 'battle', 'camp'],
  healthy: ['event', 'battle', 'elite', 'camp'],
  hurt: ['camp', 'event', 'battle', 'elite']
};
/** One kind of road taken whenever it is offered, to check that none of them is the answer to every fork. */
export const ROUTE_LEANS: Record<'elite' | 'event' | 'battle', RouteKind[]> = {
  elite: ['elite', 'event', 'camp', 'battle'],
  event: ['event', 'camp', 'battle', 'elite'],
  battle: ['battle', 'elite', 'camp', 'event']
};
export type RouteLean = keyof typeof ROUTE_LEANS;
/** Below this share of the party's Health the scripted player looks for rest. */
const HURT = 0.55;
/** Curios the scripted player gathers before it takes a join from an Elite instead. */
const ENOUGH_CURIOS = 4;
/** A full party above this share of its Health seeks out elites. */
const STRONG = 0.75;

const partyHealth = (engine: CombatEngine) =>
  engine.heroes.reduce((s, h) => s + Math.max(0, h.currentHP), 0) / engine.heroes.reduce((s, h) => s + h.maxHP, 0);

/** Spoils by need: Health first, then Sanity, then mixed recovery. */
function neededSpoil(engine: CombatEngine): RewardId {
  const hurt = engine.heroes.some((h) => h.currentHP < h.maxHP * 0.7);
  const shaken = engine.heroes.some((h) => h.currentHP > 0 && (h.sanity <= 5 || h.resolveState === 'afflicted'));
  const need: RewardId[] = hurt ? ['dressing', 'salts', 'tonic'] : shaken ? ['salts', 'dressing', 'tonic'] : ['joined', 'form', 'tonic', 'dressing', 'salts'];
  return need.find((id) => engine.rewardOffers.includes(id)) ?? engine.rewardOffers[0];
}

/** How the party would stand after an event's choice: a share of Health and of Sanity from each hero, and more for one kept from the brink. */
function standing(engine: CombatEngine, choice: EventChoice): number {
  const { eventId, heroes } = engine;
  const changes = isStory(eventId) && choice !== 'leave' ? planStory(eventId, heroes, SANITY_MAX, choice === otherWay(eventId)) : [];
  return heroes.reduce((sum, h) => {
    const { health, sanity } = changes.find((c) => c.hero === h) ?? conditionAfterOffer(heroes, h, choice);
    return sum + (health > 0 ? 0.5 : 0) + Math.min(1, health / h.maxHP) + sanity / SANITY_MAX - (health > 0 && health < 4 ? 0.5 : 0);
  }, 0);
}

/** Curios the scripted player prefers, best first. */
const REWARD_PRIORITY: RewardId[] = ['whetstone', 'bulwark', 'cinder_lens', 'warden_seal', 'dressing', 'knucklebone', 'thornwreath', 'hook', 'mirror_shard', 'iron_rose', 'vigil_bell', 'hourglass', 'medal', 'veil', 'salts', 'tonic'];

/** What the party has bought between runs: nothing, every level, rank, weapon and charm, or those with every second form in use. */
export type Upgrades = 'none' | 'full' | 'forms';

function upgradedSave(upgrades: Upgrades): SaveState {
  const save = { ...defaultSave(), ownedHeroes: [...ROSTER] };
  if (upgrades === 'none') return save;
  for (const [i, id] of ROSTER.entries()) {
    save.heroLevels[id] = MAX_HERO_LEVEL;
    save.weaponTiers[id] = MAX_WEAPON_TIER;
    save.heroRanks[id] = MAX_HERO_RANK;
    // One of each charm exists, so the last heroes go without.
    if (CHARMS[i]) save.equippedCharms[id] = CHARMS[i].id;
    if (upgrades === 'forms') {
      save.techniques[id] = ['basic', 'skill'];
      save.weaponSeconds[id] = ['passive', 'start'];
    }
  }
  // Whoever has bought everything has opened every curio and event too.
  save.achievements = ACHIEVEMENTS.map((a) => a.id);
  return save;
}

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
  /** Whether the run opened a deeper road for later ones. */
  opened: boolean;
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
  /** A road to favor at every fork. Without one, the party's Health decides. */
  lean?: RouteLean;
  /** Permanent progress. Defaults to none. */
  upgrades?: Upgrades;
  /** Deeper roads already open. The run takes each one it reaches. */
  deeps?: readonly DeepId[];
  /** Play the daily run of this day, such as 2026-12-22. */
  daily?: string;
  /** Fight this one Ember Road battle instead of a run. */
  road?: RoadPlan;
  /** Burdens the party takes up at the gate. Offered only once both deeper roads are open. */
  weights?: readonly BurdenId[];
  /** Carry whatever burden an act boss leaves. */
  burden?: boolean;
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

export async function simulateRun(seed: number, options: SimOptions): Promise<RunResult> {
  const policy = options.policy ?? 'greedy';
  const maxDecisions = options.maxDecisions ?? 2000;
  const save = upgradedSave(options.upgrades ?? 'none');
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
    fresh.heroModifier = (hero) => applyHeroProgression(save, hero);
    fresh.leaderReach = (id) => leaderReach(save, id);
    fresh.closedOffers = () => closedOffers(save);
    fresh.openWays = () => ({ burden: !!options.burden, deeps: options.deeps ?? [] });
    return fresh;
  };
  let engine = makeEngine(seed);
  if (options.road) engine.startRoad(options.road);
  else if (options.daily) engine.startDaily(dailyPlan(options.daily));
  else {
    engine.startNewRun();
    engine.chooseHero(options.leader ?? ROSTER[0]);
    engine.continueFromHero();
  }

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
      const pick = policy === 'tactical' || policy === 'hasty' ? (seed * 7 + engine.act * 3 + engine.heroes.length) % engine.heroOffers.length : 0;
      engine.chooseHero(engine.heroOffers[pick]);
      engine.continueFromHero();
      continue;
    }
    if (engine.screen === 'burden') {
      screens += 1;
      const strongest = healthiestHero(engine.heroes)!;
      const { weights = [] } = options;
      engine.chooseBurden(engine.atGate ? (weights.length > 1 ? 'both' : weights[0] ?? 'refuse') : engine.bearer ? 'rest' : !options.burden ? 'refuse' : `carry:${strongest.id as HeroId}`);
      continue;
    }
    if (engine.screen === 'descent') {
      screens += 1;
      engine.chooseDescent(engine.deepRoads[0]);
      continue;
    }
    if (engine.screen === 'route') {
      screens += 1;
      const health = partyHealth(engine);
      const order = options.lean ? ROUTE_LEANS[options.lean] : ROUTE_PRIORITY[health < HURT ? 'hurt' : health > STRONG && engine.heroes.length === 3 ? 'strong' : 'healthy'];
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
        const spares = !planStory(engine.eventId, engine.heroes, SANITY_MAX, true).length || standing(engine, engine.eventId) >= standing(engine, otherWay(engine.eventId));
        if (spares && effects.every(c => c.health >= c.hero.currentHP || c.health >= 4)) engine.chooseEvent(engine.eventId);
      } else if (engine.eventId === 'reliquary') engine.chooseEvent('shatter');
      else if (engine.eventId === 'font' && health >= 0.65) engine.chooseEvent('drink');
      else if (engine.eventId === 'hearth' && health < 0.75) engine.chooseEvent('warm');
      else if (engine.eventId === 'bell' && health >= 0.65) engine.chooseEvent('ring');
      else if (engine.eventId === 'altar' && health >= 0.6) engine.chooseEvent('gaze');
      else if (engine.eventId === 'cairn') engine.chooseEvent('vow');
      // The other price, when the first was refused or it leaves the party better off.
      if (engine.choiceResult === null) {
        const { eventId } = engine;
        const other: EventChoice = isStory(eventId) ? otherWay(eventId) : EVENT_WAYS[eventId].ways[1];
        const open = isStory(eventId) ? planStory(eventId, engine.heroes, SANITY_MAX, true).length > 0 : canPay(engine.heroes, other);
        const curio = ['reliquary', 'bell', 'cairn'].includes(eventId) ? 1 : 0;
        if (open && standing(engine, other) + curio > standing(engine, 'leave')) engine.chooseEvent(other);
      }
      if (engine.choiceResult === null) engine.chooseEvent('leave');
      engine.continueFromEvent();
      continue;
    }
    if (engine.screen === 'reward' || engine.screen === 'curio') {
      screens += 1;
      // Once a build has its curios, what adds to it is worth more than another.
      const joins = engine.rewardOffers.includes('joined') && engine.curios.length >= ENOUGH_CURIOS;
      const pick = engine.screen === 'reward' ? neededSpoil(engine) : joins ? 'joined' : REWARD_PRIORITY.find((id) => engine.rewardOffers.includes(id)) ?? engine.rewardOffers[0];
      engine.chooseReward(pick);
      engine.continueFromReward();
      continue;
    }
    if (!engine.isPlayerTurn) continue;
    decisions += 1;
    const [ready] = engine.interruptReadyHeroes;
    if (policy === 'greedy' && ready) engine.armUltimate(ready.id);
    else if (policy === 'tactical' || policy === 'hasty') {
      const hasty = policy === 'hasty';
      if (!chooseReadyUltimate(engine, hasty)) chooseTactically(engine, hasty);
    } else {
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
    opened: !!engine.stats.deepsOpened?.length,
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
  /** Share of runs that opened a deeper road. */
  openRate: number;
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
    avgMinutes: avg((r) => r.minutes, wins),
    openRate: avg((r) => Number(r.opened))
  };
}

/** Every Ember Road at every tier, with a different party of three for each seed. */
export async function simulateRoads(runs: number, firstSeed: number, options: Pick<SimOptions, 'policy' | 'upgrades'>) {
  const rows = [];
  for (const id of ROAD_IDS) {
    for (const tier of [1, 2, 3]) {
      const results: RunResult[] = [];
      for (let seed = firstSeed; seed < firstSeed + runs; seed++) {
        const rng = seededRng(seed);
        const party = ROSTER.map((hero) => ({ hero, at: rng() })).sort((a, b) => a.at - b.at).slice(0, 3).map(({ hero }) => hero);
        results.push(await simulateRun(seed, { ...options, campChoice: 'brazier', road: { id, tier, times: 1, party } }));
      }
      const wins = results.filter((r) => r.outcome === 'victory');
      const avg = (f: (r: RunResult) => number) => wins.reduce((sum, r) => sum + f(r), 0) / Math.max(1, wins.length);
      rows.push({ road: id, tier, runs, 'win %': (100 * wins.length / runs).toFixed(1), 'rounds (wins)': avg((r) => r.rounds).toFixed(1), 'minutes (wins)': avg((r) => r.minutes).toFixed(1) });
    }
  }
  return rows;
}
