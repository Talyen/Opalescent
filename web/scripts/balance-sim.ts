// Usage: npm run sim -- [--runs 500] [--seed 1] [--policy greedy|basic|hasty|tactical] [--choice brazier|rations] [--lean elite|event|battle] [--leader hero_duelist] [--all] [--upgrades none|full|forms] [--deep all|drowned_kings|hollow_choir] [--burden] [--weights sword|lantern|both]
//        npm run sim -- --roads [--runs 200] [--policy …] [--upgrades …] for the Ember Roads
import { constants, setPriority } from 'node:os';
import { parseArgs } from 'node:util';
import { type HeroId, ROSTER } from '../src/content';
import { BURDENS, DEEPS, readDeeps, readWeights } from '../src/deeps';
import { type CampChoice, type PolicyName, simulateRoads, ROUTE_LEANS, type RouteLean, simulateRun, summarize, type Upgrades } from '../src/sim';
import type { DeepId } from '../src/types';

// One process at low priority, so a long benchmark leaves the machine usable.
setPriority(constants.priority.PRIORITY_LOW);

const { values } = parseArgs({
  options: {
    runs: { type: 'string', default: '500' },
    seed: { type: 'string', default: '1' },
    policy: { type: 'string', default: 'greedy' },
    choice: { type: 'string' },
    lean: { type: 'string' },
    leader: { type: 'string', default: ROSTER[0] },
    all: { type: 'boolean', default: false },
    upgrades: { type: 'string', default: 'none' },
    deep: { type: 'string' },
    burden: { type: 'boolean', default: false },
    weights: { type: 'string' },
    roads: { type: 'boolean', default: false }
  }
});

const POLICIES: readonly PolicyName[] = ['greedy', 'basic', 'hasty', 'tactical'];
const UPGRADES: readonly Upgrades[] = ['none', 'full', 'forms'];
const CHOICES: readonly CampChoice[] = ['brazier', 'rations'];

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const runs = Number(values.runs);
const firstSeed = Number(values.seed);
if (!Number.isInteger(runs) || runs < 1) fail(`--runs must be a whole number of at least 1, not "${values.runs}".`);
if (!Number.isInteger(firstSeed) || firstSeed < 0) fail(`--seed must be a whole number, not "${values.seed}".`);
if (!POLICIES.includes(values.policy as PolicyName)) fail(`--policy must be ${POLICIES.join(', ')}, not "${values.policy}".`);
if (!UPGRADES.includes(values.upgrades as Upgrades)) fail(`--upgrades must be ${UPGRADES.join(', ')}, not "${values.upgrades}".`);
if (values.choice !== undefined && !CHOICES.includes(values.choice as CampChoice)) {
  fail(`--choice must be ${CHOICES.join(' or ')}, not "${values.choice}".`);
}
if (values.lean !== undefined && !(values.lean in ROUTE_LEANS)) fail(`--lean must be ${Object.keys(ROUTE_LEANS).join(', ')}, not "${values.lean}".`);
if (!values.all && !ROSTER.includes(values.leader as HeroId)) {
  fail(`--leader must be ${ROSTER.join(', ')}, not "${values.leader}".`);
}
const deeps = values.deep === 'all' ? (Object.keys(DEEPS) as DeepId[]) : readDeeps([values.deep]);
if (values.deep !== undefined && !deeps.length) fail(`--deep must be all, ${Object.keys(DEEPS).join(' or ')}, not "${values.deep}".`);
const weights = values.weights === 'both' ? readWeights(Object.keys(BURDENS)) : readWeights([values.weights]);
if (values.weights !== undefined && (!weights.length || values.deep !== 'all')) fail('--weights must be sword, lantern or both, with --deep all.');
const policy = values.policy as PolicyName;
const upgrades = values.upgrades as Upgrades;
const leaders: HeroId[] = values.all ? [...ROSTER] : [values.leader as HeroId];
const choices: CampChoice[] = values.choice ? [values.choice as CampChoice] : values.all ? ['brazier'] : [...CHOICES];

if (values.roads) {
  console.log(`Ember Roads: policy=${policy} upgrades=${upgrades}`);
  console.table(await simulateRoads(runs, firstSeed, { policy, upgrades }));
  process.exit(0);
}

const rows = [];
for (const leader of leaders) {
  for (const campChoice of choices) {
    const results = [];
    for (let i = 0; i < runs; i++) results.push(await simulateRun(firstSeed + i, { campChoice, policy, leader, lean: values.lean as RouteLean | undefined, upgrades, deeps, weights, burden: values.burden }));
    const s = summarize(campChoice, results);
    rows.push({
      ...(values.all ? { leader: leader.replace('hero_', '') } : {}),
      camp: s.campChoice,
      runs: s.runs,
      'act I %': (s.actsCleared[0] * 100).toFixed(1),
      'act II %': (s.actsCleared[1] * 100).toFixed(1),
      'win %': (s.winRate * 100).toFixed(1),
      ...(values.burden ? { 'road opened %': (s.openRate * 100).toFixed(1) } : {}),
      'Resolve %': (s.resolveRate * 100).toFixed(1),
      'checks/run': s.avgChecks.toFixed(2),
      'Afflicted %': (s.afflictionRate * 100).toFixed(1),
      'Virtue %': (s.virtueRate * 100).toFixed(1),
      stalled: s.stalled,
      'skirmish rounds': s.avgFirstBattleRounds.toFixed(1),
      'boss rounds': s.avgBossRounds.toFixed(1),
      'heroes alive (wins)': s.avgHeroesAlive.toFixed(2),
      'party HP (wins)': `${(s.avgPartyHp * 100).toFixed(0)}%`,
      'minutes (wins)': s.avgMinutes.toFixed(0)
    });
  }
}
console.log(`policy=${policy} upgrades=${upgrades}${values.lean ? ` lean=${values.lean}` : ''} leaders=${leaders.length} seeds ${firstSeed}..${firstSeed + runs - 1}`);
console.table(rows);
