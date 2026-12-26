// The careful player behind Auto Battle and the simulator's tactical policy. It reads only what a player can see:
// ready abilities and their previews. Enemy intent stays private to the engine.
import { type CombatEngine, hasAffliction } from './engine';
import type { Ability, AbilityKind, Combatant } from './types';

type Choice = { score: number; kind: AbilityKind; target: string | null };

/** The best target for the ability now selected, scored by its preview. */
function weigh(engine: CombatEngine, hero: Combatant, ability: Ability): Choice {
  let best: Choice = { score: -Infinity, kind: ability.kind, target: null };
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
        // Pushing an enemy back lets a hero act first.
        if (p.delays) score += 1;
        continue;
      }
      const missing = 1 - unit.currentHP / unit.maxHP;
      score += p.predictedHeal * (0.5 + missing) + p.predictedShield * (0.6 + missing * 0.5) - p.selfCost * (0.5 + missing);
      // An Ultimate that comes a turn sooner is worth about a hit.
      if (p.charges) score += 1;
      if (p.restoresSanity) score += unit.sanity <= 2 ? 4 : unit.sanity < 6 ? 2 : 0.5;
    }
    for (const e of ability.effects) {
      if (e.type !== 'armor' && e.type !== 'forge' && e.type !== 'thorns') continue;
      const recipients = e.target === 'self'
        ? [hero]
        : ability.targetScope === 'singleAlly'
          ? (target ? [engine.unitById(target)!] : [])
          : engine.heroes.filter((h) => h.currentHP > 0);
      const count = recipients.filter((h) => h.currentHP > 0 && (h === hero || !hasAffliction(h, 'paranoid'))).length;
      score += e.amount * 0.8 * count;
    }
    if (score > best.score) best = { ...best, score, target };
  }
  return best;
}

/** Below this an Ultimate is worth more later, such as a detonation with little on the enemies yet. */
const WORTH_USING = 4;

/** Selects the best Ultimate another hero could use without spending this turn, if one is worth using now. */
export function chooseReadyUltimate(engine: CombatEngine): boolean {
  let best = { score: WORTH_USING, id: '' };
  for (const hero of engine.interruptReadyHeroes) {
    engine.armUltimate(hero.id);
    const { score } = weigh(engine, hero, engine.selectedAbility!);
    if (score > best.score) best = { score, id: hero.id };
  }
  if (best.id) engine.armUltimate(best.id);
  else engine.selectAbility(engine.selectedAbilityKind, false);
  return !!best.id;
}

/**
 * Selects the active hero's best ability and target without casting. Weighs every ready ability and target
 * by its preview. Kills count most, then damage, then the Health, Block and Sanity it saves where the party
 * is short of them.
 */
export function chooseTactically(engine: CombatEngine) {
  const hero = engine.activeHero;
  if (!hero) return;
  // When another hero acts next, a ready Ultimate can wait for their turn and cost none.
  const canWait = !!engine.turnQueue[0] && !!engine.unitById(engine.turnQueue[0])?.isHero;
  let best: Choice = { score: -Infinity, kind: 'basic', target: null };
  for (const ability of hero.abilities) {
    if (ability.kind === 'skill' && hero.skillCooldown > 0) continue;
    if (ability.kind === 'ultimate' && (hero.ultimateCooldown > 0 || canWait)) continue;
    engine.selectAbility(ability.kind, false);
    const choice = weigh(engine, hero, ability);
    // A ready Skill or Ultimate starts its cooldown sooner when cast sooner.
    choice.score += ability.kind === 'ultimate' ? 2 : ability.kind === 'skill' ? 1 : 0;
    if (choice.score > best.score) best = choice;
  }
  engine.selectAbility(best.kind, false);
  if (best.target && engine.selectedTargetId !== best.target) engine.tapUnit(best.target);
}
