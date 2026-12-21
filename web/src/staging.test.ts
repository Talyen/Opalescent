import { describe, expect, it } from 'vitest';
import { makeActBoss, makeAllHeroes, makeEncounter, makeEnemy, makeStartingParty } from './content';
import { HERO_BODY_HEIGHT, heroMeasurements } from './heroScale';
import { formationFor, stageSlot } from './staging';

describe('fixed battle formation', () => {
  it('measures every hero from crown to sole before applying row depth', () => {
    for (const hero of makeAllHeroes()) {
      const size = heroMeasurements.get(hero.spritePath)!;
      expect(size.body, hero.name).toBeGreaterThan(0);
      expect(size.body).toBeLessThanOrEqual(size.height);
      for (const slotIndex of [0, 1, 2]) {
        const slot = stageSlot({ ...hero, slotIndex }, size.width / size.height, { rearY: 560 });
        expect(hero.baseHeight * slot.scale).toBeCloseTo(HERO_BODY_HEIGHT * (slotIndex === 1 ? 1.38 : 1));
      }
    }
  });

  it('keeps each centre up front, including the boss between its attendants', () => {
    for (const team of [makeStartingParty(), makeEncounter('vigil', 0.5), makeActBoss(3)]) {
      const formation = formationFor(team, () => 1);
      const slots = team.map(unit => stageSlot(unit, 1, formation));
      const fronts = slots.filter(slot => slot.front);
      expect(fronts).toHaveLength(1);
      expect(team[slots.indexOf(fronts[0])].slotIndex).toBe(1);
      for (const slot of slots.filter(slot => !slot.front)) expect(slot.y).toBeLessThan(fronts[0].y);
    }
    expect(makeActBoss(3).find((e) => e.isBoss)!.slotIndex).toBe(1);
  });

  it('keeps the Last Champion in front with room below his low guard', () => {
    const champion = makeEnemy('champion', 1);
    const slot = stageSlot(champion, 796 / 586, { rearY: 560 });
    const bladeY = slot.y - (76 / 586) * champion.baseHeight * slot.scale;
    expect(slot.y).toBeGreaterThan(560);
    expect(bladeY).toBeLessThan(580);
    expect(slot.x).toBe(960);
  });

  it('keeps extended forelegs above the Ultimate control and ahead of the rear row', () => {
    for (const key of ['aurochs', 'weaver'] as const) {
      const slot = stageSlot(makeEnemy(key, 1), 1.2, { rearY: 560 });
      expect(slot.y).toBeGreaterThan(560);
      expect(slot.y).toBeLessThanOrEqual(600);
    }
  });

  for (const flankAspect of [0.59, 1.38, 1.92]) {
    it(`mirrors both rows and keeps flanks inside their half at aspect ${flankAspect}`, () => {
      const heroes = makeStartingParty();
      const foes = makeEncounter('vigil', 0.5);
      const formation = formationFor([...heroes, ...foes], unit =>
        unit.isHero ? 0.6 : unit.slotIndex === 1 ? 1.32 : flankAspect);
      for (const unit of foes) {
        const aspect = unit.slotIndex === 1 ? 1.32 : flankAspect;
        const slot = stageSlot(unit, aspect, formation);
        const hero = stageSlot(heroes[2 - unit.slotIndex], 0.6, formation);
        expect(hero.x + slot.x).toBeCloseTo(1280);
        expect(hero.y).toBe(slot.y);
        expect(slot.y).toBe(slot.front ? 664 : flankAspect > 1.8 ? 524 : 560);
        expect(slot.x).toBe([776, 960, 1144][unit.slotIndex]);
        const height = slot.scale * unit.baseHeight;
        const minHeight = slot.front ? 304 : aspect > 1.8 ? 140 : 180;
        const maxHeight = slot.front ? 415 : 276;
        expect(height).toBeGreaterThanOrEqual(minHeight - 0.01);
        expect(height).toBeLessThanOrEqual(maxHeight + 0.01);
        expect(slot.x - height * aspect / 2).toBeGreaterThan(640);
        expect(slot.x + height * aspect / 2).toBeLessThan(1280);
      }
    });
  }
});
