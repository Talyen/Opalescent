// The careful player behind Auto Battle and the simulator's tactical policy. It reads only what a player can see:
// ready abilities and their previews. Enemy intent stays private to the engine.
import { type CombatEngine, hasAffliction } from './engine';
import type { AbilityKind } from './types';

/**
 * Selects the active hero's best ability and target without casting. Weighs every ready ability and target
 * by its preview. Kills count most, then damage, then the Health, Block and Sanity it saves where the party
 * is short of them.
 */
export function chooseTactically(engine: CombatEngine) {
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
      // A ready Skill or Ultimate starts its cooldown sooner when cast sooner.
      let score = ability.kind === 'ultimate' ? 2 : ability.kind === 'skill' ? 1 : 0;
      if (ability.effects.some((e) => e.type === 'riposte')) score += 2;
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
      if (score > best.score) best = { score, kind: ability.kind, target };
    }
  }
  engine.selectAbility(best.kind, false);
  if (best.target && engine.selectedTargetId !== best.target) engine.tapUnit(best.target);
}
