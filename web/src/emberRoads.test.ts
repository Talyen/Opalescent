import { describe, expect, it } from 'vitest';
import { bankRoad, EMBER_ROADS, MAX_TIMES, ROAD_IDS, readRoad, roadAfforded, roadFor, roadParty, type RoadPlan, roadPlan, roadPay, TIER_PAY } from './emberRoads';
import { CombatEngine } from './engine';
import { defaultSave, encodeSave, readSave } from './progression';
import { runRng } from './rng';

const NOW = new Date(2026, 11, 24, 12);
const party: RoadPlan['party'] = ['hero_duelist', 'hero_crimson', 'hero_bodyguard'];
const plan = (over: Partial<RoadPlan> = {}): RoadPlan => ({ id: 'stacks', tier: 1, times: 1, party, ...over });
const saved = () => ({ ...defaultSave(), clearedActs: [1, 2], embers: { held: 210, at: NOW.getTime() } });

async function fight(road: RoadPlan, win: boolean) {
  const engine = new CombatEngine({ ...runRng(4), delay: () => Promise.resolve() });
  engine.startRoad(road);
  engine.endBattle(win);
  await new Promise((r) => setTimeout(r, 0));
  return engine;
}

describe('Ember Roads', () => {
  it('has a road for each resource and one for both, with a pack for every tier', () => {
    expect(ROAD_IDS.map((id) => EMBER_ROADS[id].items)).toEqual([['tomes'], ['ingots'], ['tomes', 'ingots']]);
    expect([roadFor('tomes'), roadFor('ingots')]).toEqual(['stacks', 'crucible']);
    for (const id of ROAD_IDS) expect(EMBER_ROADS[id].packs.every((tier) => tier.length > 0)).toBe(true);
    expect(TIER_PAY).toEqual([10, 15, 20]);
  });

  it('is one battle for a full party, which a win ends', async () => {
    const engine = await fight(plan({ tier: 2 }), true);
    expect(engine.heroes.map((h) => h.id).sort()).toEqual([...party].sort());
    expect(engine.enemies).toHaveLength(3);
    expect([engine.screen, engine.checkpoint]).toEqual(['victory', null]);
  });

  it('pays each win at once and takes its Embers', async () => {
    const save = saved();
    const held = save.ingots;
    expect(bankRoad(save, await fight(plan({ id: 'crucible', tier: 2, times: 5 }), true), NOW)).toEqual({ paid: [['ingots', 75]], embers: 200 });
    expect([save.ingots, save.embers.held]).toEqual([held + 75, 10]);
    expect(roadAfforded(save, { times: 1 }, NOW.getTime())).toBe(false);
    // The Hall gives some of each.
    expect(roadPay({ id: 'houses', tier: 3, times: 2 })).toEqual([['tomes', 20], ['ingots', 20]]);
  });

  it('changes nothing on a loss', async () => {
    const save = saved();
    const before = structuredClone(save);
    expect(bankRoad(save, await fight(plan({ times: 5 }), false), NOW)).toBeNull();
    expect(save).toEqual(before);
  });

  it('remembers the last choice, and only offers heroes who have joined', () => {
    const save = saved();
    expect(roadPlan(save).tier).toBe(2);
    save.road = plan({ id: 'houses', times: 3 });
    expect(readSave(encodeSave(save))!.road).toEqual(save.road);
    expect(roadPlan(save)).toMatchObject({ id: 'houses', tier: 1, times: 3 });
    expect(new Set(roadParty(save, ['hero_ondine'])).size).toBe(3);
    expect(roadParty(save, ['hero_ondine'])).not.toContain('hero_ondine');
    for (const raw of [null, 'x', {}, plan({ tier: 4 }), plan({ times: MAX_TIMES + 1 })]) expect(readRoad(raw)).toBeNull();
  });
});
