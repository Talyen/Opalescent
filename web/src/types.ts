import type { DamageType, KeywordStacks } from './keywordRules';

/**
 * Where the run is. Leader, recruit, burden, descent, route, reward, curio, event and camp share the Pick 3 screen.
 * Victory, defeat and retreat end the run.
 */
export type AppScreen =
  | 'title'
  | 'hub'
  | 'collections'
  | 'modes'
  | 'roads'
  | 'sanctum'
  | 'leader'
  | 'battle'
  | 'recruit'
  | 'route'
  | 'burden'
  | 'descent'
  | 'reward'
  | 'curio'
  | 'event'
  | 'camp'
  | 'victory'
  | 'defeat'
  | 'retreat';

export type SanityTier = 'lucid' | 'frayed' | 'afflicted' | 'virtuous';

/** Damage-over-time statuses that tick and can be detonated. */
export type DotStatus = 'bleed' | 'burn' | 'poison';

export type AbilityKind = 'basic' | 'skill' | 'ultimate';

export type TargetScope =
  | 'self'
  | 'singleEnemy'
  | 'allEnemies'
  | 'singleAlly'
  | 'allAllies';

export type VFXStyle =
  | 'rapierLunge'
  | 'riposte'
  | 'coupDeGrace'
  | 'bloodLance'
  | 'sanguineTithe'
  | 'crimsonCommunion'
  | 'pommelRebuke'
  | 'swornWard'
  | 'prismaticMantle'
  | 'dreadMist'
  | 'shadowClaw'
  | 'seraphJudgement';

/** What an action sounds like when it lands. */
export type Impact = 'hit' | 'claw' | 'blunt' | 'fire' | 'frost' | 'venom' | 'light' | 'dread' | 'heal' | 'support' | 'mantle' | 'sting'
  | 'bleed' | 'parry' | 'forge' | 'scorch' | 'bubble' | 'skip' | 'strain' | 'mend' | 'thorns' | 'burden';

/** Who a beneficial effect lands on: the chosen targets, the caster, or every living member of the caster's side. */
export type EffectTarget = 'targets' | 'self' | 'side';

/**
 * How an enemy picks one hero for a single-target ability.
 * guarded: Rook draws most blows, which Profile says. weakest: the hero with the least Health.
 * frayed: the hero with the least Sanity who still has some.
 */
export type EnemyTargeting = 'guarded' | 'weakest' | 'frayed';

export type AbilityEffect =
  | {
      type: 'damage';
      /** Flat damage before Forge and Resolve bonuses. Bleed, Burn and Poison add stacks equal to Health damage; Stun and Freeze add buildup. */
      amount: number;
      damageType: DamageType;
      /** The caster Leeches half the Health damage dealt to the primary target. */
      leech?: boolean;
      /** Every living hero Leeches half the Health damage dealt to all targets. */
      partyLeech?: boolean;
      /** Sanity drained from each hero hit (enemy abilities). */
      sanityDrain?: number;
      /** Extra damage from a Frayed caster, or extra drain against a Frayed hero. */
      frayedDamage?: number;
      frayedDrain?: number;
      /** Extra damage to each enemy already in this state, so setting one up first pays. */
      against?: { state: DotStatus | 'delayed'; amount: number };
    }
  /** Consume the targets' stacks and deal all of their remaining ticks at once. */
  | { type: 'detonate'; status: DotStatus }
  | { type: 'riposte' }
  | { type: 'heal'; amount: number; target?: EffectTarget }
  | { type: 'shield'; amount: number; target?: EffectTarget }
  /** Caster pays this much Health (never below 1). */
  | { type: 'hpCost'; amount: number }
  | { type: 'sanity'; amount: number; target: EffectTarget; frayedBonus?: number; frayedOnly?: boolean }
  | { type: 'armor'; amount: number; target: EffectTarget }
  | { type: 'forge'; amount: number; target: EffectTarget }
  | { type: 'thorns'; amount: number; target: EffectTarget }
  | { type: 'haste'; steps: number; target: EffectTarget }
  | { type: 'delay'; steps: number }
  | { type: 'assist'; amount: number; damageType: DamageType };

export interface Ability {
  id: string;
  name: string;
  kind: AbilityKind;
  description: string;
  cardArt: string;
  targetScope: TargetScope;
  cooldownTurns?: number;
  initialCooldown?: number;
  vfx: VFXStyle;
  accentHex: number;
  effects: AbilityEffect[];
  /** What this run's spoils joined to it, kept when it takes another form. */
  joined?: { line: string; effect: AbilityEffect };
}

/** Applied to a hero as each battle begins. Runs saved before Health and Sanity joined lack them. */
export interface BattleStartBonus {
  block: number;
  armor: number;
  forge: number;
  thorns: number;
  heal?: number;
  sanity?: number;
  /** Sanity every other living hero restores. */
  othersSanity?: number;
  /** Added on top when the battle is against a boss. */
  boss?: Partial<Record<StartKey, number>>;
}
/** What a hero can gain at Battle Start. */
export type StartKey = 'block' | 'armor' | 'forge' | 'thorns' | 'heal' | 'sanity' | 'othersSanity';

/** Extra choices a leader's level adds to a run's offers. */
export interface Reach { recruits: number; curios: number; forms: number; rerolls: number }

export interface LeaderTrait {
  id: string;
  name: string;
  description: string;
}

export interface Combatant {
  id: string;
  name: string;
  title: string;
  isHero: boolean;
  spritePath: string;
  portraitPath: string;
  ultimateArtPath?: string;
  leaderTrait?: LeaderTrait;
  /** What charges this hero's Ultimate 1 turn faster during battle. */
  ultTrigger?: string;
  /** Cross-hero synergy hook that responds to allies' actions during battle. */
  synergyHook?: string;
  /** Flat permanent bonuses from hero level, signature weapon and equipped charm. */
  battleStartBonus?: BattleStartBonus;
  /** Equipped charm id for conditional battle triggers. */
  charmId?: string;
  /** Signature weapon tier (0..5). From Tier 1 its passive holds. */
  weaponTier?: number;
  /** Brings the weapon's second passive instead of its first. */
  weaponSecond?: boolean;
  /** Enemies only: public family trait that rewards specific tactical answers (never reveals intent). */
  familyTrait?: { id: string; name: string; description: string; weakness: DamageType };
  /** Shown with a gilded portrait. */
  gilded?: boolean;
  /** Carries an act boss's burden. See `deeps.ts`. */
  burden?: BurdenId;
  /** Under the Lantern taken up at the gate: restores no Sanity at Camp. */
  sleepless?: boolean;
  /** Who last added each status that damages over time, so its damage counts as theirs. */
  dotBy?: Partial<Record<'burn' | 'poison' | 'bleed', string>>;
  slotIndex: number;
  baseHeight: number;

  maxHP: number;
  currentHP: number;
  /** Block: absorbs damage before Health and halves at its owner's turn start. */
  shield: number;
  speed: number;
  /** Armor, Forge, Thorns, damage over time and crowd control. */
  status: CombatantStatus;
  /** What last cost this combatant a turn, so the skip is named for it. */
  skipCause?: 'freeze' | 'stun';

  sanity: number; // 0..SANITY_MAX (communicated diegetically, no bar)
  resolveState: 'none' | 'afflicted' | 'virtuous';
  /** Which Affliction a hero suffers while resolveState is 'afflicted'. */
  affliction?: AfflictionId;
  virtue?: VirtueId;
  skillCooldown: number; // 0 = ready; >0 = turns remaining
  ultimateCooldown: number; // 0 = ready; >0 = turns remaining
  riposte?: boolean;

  /** Enemies only: how single-target abilities choose a hero. Defaults to guarded. */
  targeting?: EnemyTargeting;
  isBoss: boolean;
  /** Bosses only: what changes when the boss falls to half Health. */
  bossPhase?: BossPhase;
  bossPhaseTwo: boolean;

  abilities: Ability[];
}

/**
 * A boss's second phase. At 52% Health it gains Armor, readies its Skill and
 * recharges it 1 turn sooner. The banner announces the change as it happens.
 */
export interface BossPhase {
  /** Banner heading, such as Choir Ascendant. */
  title: string;
  subtitle: string;
  /** Banner line as the boss battle begins. */
  arrival: string;
  /** The status the boss carries afterwards, such as Gilded. */
  status: string;
  armor: number;
  /** Optional Block gained on phase shift (Deeper Road bosses). */
  shield?: number;
  /** Optional Sanity drained from every living hero on phase shift. */
  drain?: number;
}

/** Keyword stacks a combatant carries. Block lives on `shield`. */
export type CombatantStatus = Omit<KeywordStacks, 'block'>;

export interface Curio {
  id: string;
  name: string;
  description: string;
}

export interface TargetPreview {
  targetId: string;
  predictedDamage: number;
  /** Already included in predictedDamage, capped at the remaining Health after the initial hit. */
  burstDamage?: number;
  /** Portion of predicted damage absorbed by existing Block. */
  blockSpent: number;
  predictedHeal: number;
  predictedShield: number;
  restoresSanity: boolean;
  selfCost: number;
  /** Hits a weakness that would push this enemy back in the turn order. */
  delays: boolean;
  /** The caster's Basic hits a weakness and charges their Ultimate. */
  charges: boolean;
  /** How far this would fill the meter Stun and Freeze share, and which of them would cost the enemy a turn. */
  fills: number;
  skips: 'freeze' | 'stun' | null;
}

export interface FloatingTextSpec {
  /** Mental strain floats above statuses and does not reveal a Health bar. */
  sanity?: boolean;
  targetId: string;
  text: string;
  colorHex: number;
  isLarge: boolean;
}

export interface BattleAnimationEvent {
  basicAccent?: number;
  id: number;
  actorId: string;
  targetIds: string[];
  vfx: VFXStyle;
  impact: Impact;
  accent?: 'block' | 'burst' | 'spark' | 'mend';
  isUltimate: boolean;
  floatingTexts: FloatingTextSpec[];
  screenShake: number;
  bossPhaseShift: boolean;
  /** Damage over time or a passive reaction: show numbers and flinches without an actor performing. */
  tick?: boolean;
}

export interface UltimateBannerEvent {
  heroName: string;
  abilityName: string;
  artPath: string;
  accentHex: number;
}

export interface ResolveEvent {
  heroId: string;
  outcomeId: VirtueId | AfflictionId;
  subtitle: string;
}

export interface PhaseBannerEvent {
  bossName: string;
  title: string;
  subtitle: string;
}

/**
 * A kind of stop on an act's map. The skirmish opens the run with the leader alone.
 * A Camp between acts always follows the act boss.
 */
export type StopKind = 'skirmish' | 'battle' | 'elite' | 'event' | 'camp' | 'boss';

/** One stop the run has reached, in the act it belongs to. */
export interface RunStop {
  kind: StopKind;
  act: number;
  /** Kept for the run report. Saves from before it simply lack them. */
  foes?: string[];
  rounds?: number;
  fallen?: string[];
  /** Whether the opening skirmish has offered the run's first curio. */
  gift?: boolean;
  /** What the player chose here, in order: a recruit, a spoil, an event's outcome. */
  took?: string[];
}

/** Short choices with risk, drawn at an event stop. */
export type EventId = import('./stories').StoryId | 'reliquary' | 'font' | 'hearth' | 'bell' | 'altar' | 'cairn';

export type VirtueId = 'stalwart' | 'vigilant' | 'inspiring' | 'focused' | 'resilient';
export type AfflictionId = 'haunted' | 'distracted' | 'terrified' | 'wrathful' | 'despairing' | 'paranoid' | 'reckless';

export type EncounterId = 'vigil' | 'hunt' | 'procession' | 'drowned' | 'choir';

/** Harder places that can stand in for an act. See `deeps.ts`. */
export type DeepId = 'drowned_kings' | 'hollow_choir';
/** What an act boss leaves for one hero to carry. */
export type BurdenId = 'sword' | 'lantern';
/** What a player's past runs add to the road: whether the first act boss leaves his sword, and the deeper roads already open. */
export interface Ways { burden: boolean; deeps: readonly DeepId[] }

/** Spoils after a battle restore the party. Curios come from elites and the second act boss. */
export type RewardId =
  | 'whetstone'
  | 'bulwark'
  | 'medal'
  | 'veil'
  | 'thornwreath'
  | 'hook'
  | 'knucklebone'
  | 'hourglass'
  | 'cinder_lens'
  | 'mirror_shard'
  | 'iron_rose'
  | 'vigil_bell'
  | 'warden_seal'
  | 'echo_bell'
  | 'quickstep'
  | 'ashen_seal'
  | 'thurible'
  | 'salts'
  | 'dressing'
  | 'tonic'
  | 'form'
  | 'form2'
  | 'form3'
  | 'joined';

/** What one hero did over a run. */
export interface Deeds { damage: number; healing: number; block: number }

export interface RunStats {
  totalRounds: number;
  battlesWon: number;
  bossesDefeated: number[];
  totalDamageDealt: number;
  resolveChecks: number;
  virtues: number;
  afflictions: number;
  deepsCleared?: DeepId[];
  deepsOpened?: DeepId[];
  /** Act bosses each bonded pair beat together this run. See `bonds.ts`. */
  bonds?: Record<string, number>;
  /** What each hero did, by id. Missing from older saves. */
  deeds?: Record<string, Deeds>;
  /** The last hero to fall, for the account of a defeat. */
  lastFall?: { name: string; round: number; cause: string };
  /** Time spent playing, without long pauses. Missing from older saves. */
  playedMs?: number;
}
