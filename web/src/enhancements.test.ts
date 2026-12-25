import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHRONICLES } from './chronicles';
import { makeActBoss, ROSTER } from './content';
import { CombatEngine } from './engine';
import { defaultSave } from './progression';
import { activeResonances, resonanceCompletedBy, rewardById } from './rewards';
import { seededRng } from './rng';
import { bankSanctum, sanctumOpen, sanctumStages } from './sanctum';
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

    const cast = engine.castInterruptUltimate(ally.id);
    await vi.runAllTimersAsync();
    await cast;

    expect(ally.ultimateCooldown).toBeGreaterThan(0);
    expect(engine.activeUnitId).toBe(active.id);
    expect(engine.isPlayerTurn).toBe(true);
  });

  it('activates Curio Resonances when holding two curios from the same family', () => {
    const c1 = rewardById('thornwreath').curio!;
    const c2 = rewardById('iron_rose').curio!;
    expect(activeResonances([c1])).toEqual([]);
    expect(resonanceCompletedBy([c1], c2.id)?.id).toBe('briar_pact');
    expect(activeResonances([c1, c2]).map((r) => r.id)).toEqual(['briar_pact']);
  });

  it('gives deeper roads distinct boss names and kits', () => {
    const drownedBoss = makeActBoss(2, 3, 0, 'drowned_kings').find((e) => e.isBoss)!;
    const choirBoss = makeActBoss(3, 3, 0, 'hollow_choir').find((e) => e.isBoss)!;
    expect(drownedBoss.name).toBe('The Drowned Sovereign');
    expect(choirBoss.name).toBe('The Unbound Choir');
  });
});

describe('The Sanctum fixed-party gauntlet', () => {
  it('opens after Act III and banks weekly Opals and Crests once per stage', () => {
    const save = defaultSave();
    expect(sanctumOpen(save)).toBe(false);
    save.clearedActs = [1, 2, 3];
    expect(sanctumOpen(save)).toBe(true);

    const now = new Date(2026, 11, 24, 12);
    const engine = new CombatEngine({ rng: seededRng(3) });
    engine.startSanctum({ week: '2026-12-21', stage: 1, party: ['hero_duelist', 'hero_crimson', 'hero_bodyguard'] });
    engine.screen = 'victory';
    engine.roundNumber = 4;

    const beforeOpals = save.opals;
    const beforeCrests = save.crests;
    const first = bankSanctum(save, engine, now);
    expect(first?.first).toBe(true);
    expect(save.opals).toBe(beforeOpals + sanctumStages(now)[0].opals);
    expect(save.crests).toBe(beforeCrests + sanctumStages(now)[0].crests);

    const second = bankSanctum(save, engine, now);
    expect(second?.first).toBe(false);
    expect(save.opals).toBe(beforeOpals + sanctumStages(now)[0].opals);
  });
});

describe('character bonding', () => {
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
});
