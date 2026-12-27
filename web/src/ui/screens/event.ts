// Pick 3: one way to choose between battles, staged in a different place each time. Styles live in scenes.css.
import { embersPurse, openEmbers } from '../embers';
import { actionFor, reducedMotion } from '../../settings';
import { afflictionById, virtueById } from '../../afflictions';
import { heroFigure } from '../heroFigure';
import { type Change, isStory, otherWay, planStory, storyFor, type StoryId, storyIds } from '../../stories';
import { sound } from '../../audio';
import {
  type BurdenChoice, type DescentChoice, ALTAR_COST, ALTAR_SANITY, ALTAR_SHARE, CURIO_COST, CURIO_LONE, canPay, type CampChoice, type CombatEngine, type EventChoice, FINAL_ACT,
  getEffectiveSanityTier, conditionAfterOffer, healthAfterOffer, HEARTH_HEAL, FONT_SANITY, FONT_COST, isForm, LONE_HEALTH, LONE_SANITY, payerOf,
  type Offering, type RouteKind, sanityAfterOffer, SANITY_LUCID, SANITY_MAX
} from '../../engine';
import { HERO_ROLES, makeHero, type HeroId, painting, ROSTER, small } from '../../content';
import { iconSvg, type IconName } from '../../icons';
import { CLOSE, dialogOpen, openDialog } from '../dialogs';
import { flyInto, JOIN_MS } from '../flight';
import { changeHtml, effectLine } from '../effects';
import { openRoadMap, roadArt, STOP_MARKS } from '../roadMap';
import { formatLines, ICON_MD, ICON_SM, pct } from '../dom';
import { highlightKeywords } from '../../keywords';
import { DAILY_NAME } from '../../daily';
import { actName, NUMERALS } from '../../numerals';
import { bestWin, bossSpoils, heroLevel, type Items, type SaveState } from '../../progression';
import { bindFilter, COMPANY, crowded, filterChips, heroTile, inOrder, openRoster } from '../heroPicker';
import { begin, type Mode, type ModeOffer, modeOffers } from '../modes';
import { CINDER_LENS_DESCRIPTION, CROWN_DESCRIPTION, curioArt, familyOf, resonanceCompletedBy, rewardById, SALT_WARD_DESCRIPTION } from '../../rewards';
import { type Synergy, synergyWith } from '../../synergies';
import { BURDENS, DEEP_REWARD, DEEPS } from '../../deeps';
import { PLACES } from '../../discoveries';
import type { Ability, AppScreen, Combatant, EventId, RewardId, StopKind } from '../../types';

interface EventOffer {
  id: Offering | Mode;
  title: string;
  cta: string;
  /** A painting, an object cut out to lie in the scene, or a hero's figure. */
  art: string;
  outcome?: string;
  changes?: Change[];
  unavailable?: boolean;
  /** What the offer does, in keyword wording: one effect per line, no periods. */
  detail: string;
  /** The mark its stop carries on the path. */
  icon?: IconName;
  /** One line in gold beneath the effect: where a road leads, how a recruit fits the party, or a curio's family. */
  note?: string;
  /** The ability a form replaces or a join adds to, shown above what it becomes. */
  change?: { hero: Combatant; ability: Ability; added: boolean };
  /** A recruit's Health, beside their level. */
  health?: number;
  /** More about the one chosen than its card has room for, in place of `detail`. */
  page?: string;
}

/** Where the choice is made. It sets how the offers stand in the picture. */
type Scene = 'gate' | 'modes' | 'field' | 'road' | 'spoils' | 'event' | 'camp';

interface EventDefinition {
  scene: Scene;
  /** Backdrop art; null keeps the landscape of the battle just won. */
  backdrop: string | null;
  heading: (engine: CombatEngine) => string;
  continueLabel: string;
  offers: (engine: CombatEngine, save: SaveState) => EventOffer[];
  choose: (engine: CombatEngine, id: string) => void;
  finish: (engine: CombatEngine) => void;
  /** Keep the offer's effect beneath the chosen card on the outcome screen. */
  summarize?: boolean;
  /** What was chosen joins the party and the run moves on by itself, since the choice already said all there is to know. */
  joins?: boolean;
}

/** Full rules for the selected hero, opened without recruiting them. */
const kitList = (hero: Combatant) => `<ul class="leader-kit">${hero.abilities.map((ability) =>
  `<li><img src="${small(ability.cardArt)}" alt="" draggable="false"/><div><strong>${ability.name}</strong>${formatLines(ability.description)}</div></li>`).join('')}</ul>`;

/** Name the partner and show the trigger on selection. */
const pairNote = ({ name, portraitPath }: Combatant, how: string) =>
  `<span class="synergy pair"><img class="note-face" src="${portraitPath}" alt=""/>${name}<span class="pair-effect">${how}</span></span>`;

/** What a recruit and someone in the party do for each other: one face sets it off, and the other answers. */
const synergyNote = ({ acting, answering, when, gain }: Synergy) => {
  const face = ({ name, portraitPath }: Combatant) => `<img class="note-face" src="${portraitPath}" alt="${name}"/>`;
  return `<span class="synergy answer">${face(acting)}${highlightKeywords(when)}<i class="fx-to"></i>${face(answering)}${effectLine(gain)}</span>`;
};

/** A hero offered as a recruit: their full figure, what they do and their Health at a glance. */
function heroOffer(engine: CombatEngine, id: HeroId, cta: string): EventOffer {
  const hero = makeHero(id, 1);
  engine.heroModifier?.(hero);
  const synergy = synergyWith(hero, engine.heroes);
  return {
    id, title: hero.name, cta, art: hero.spritePath, detail: `${HERO_ROLES[id]}\n${hero.maxHP} Health`,
    health: hero.maxHP,
    ...(synergy && { note: synergyNote(synergy) })
  };
}

/** Keep the leader trait and party fit visible. Skills opens the selected hero's complete rules. */
function leaderOffer(engine: CombatEngine, id: HeroId, save: SaveState): EventOffer {
  const hero = makeHero(id, 1);
  engine.heroModifier?.(hero);
  const { leaderTrait: trait } = hero;
  const traitLines = trait
    ? trait.description.split('\n').map((line) => `<div class="tip-line">${highlightKeywords(line)}</div>`).join('')
    : '';
  return {
    ...heroOffer(engine, id, 'Start Run'),
    page: `<strong class="offer-name">${hero.name}</strong><p class="leader-title">${hero.title}</p><div class="leader-stats">${`${effectLine(`${hero.maxHP} Health`)}<span class="fx">${iconSvg('zap', { size: ICON_SM, color: 'var(--gold-light)' })}<b>${hero.speed}</b> Speed</span>`}</div>
      ${trait ? `<div class="leader-trait"><strong>${iconSvg('crown', { size: ICON_SM })}${trait.name}</strong>${traitLines}</div>` : ''}
      ${bestWin(save, id)}`
  };
}

const LEADER: EventDefinition = {
  scene: 'gate',
  backdrop: PLACES.gate,
  heading: () => 'Choose a Leader',
  continueLabel: 'Start Run',
  offers: (engine, save) => engine.heroOffers.map((id) => leaderOffer(engine, id, save)),
  choose: (engine, id) => engine.chooseHero(id as HeroId),
  finish: (engine) => engine.continueFromHero(),
  joins: true
};

const RECRUIT: EventDefinition = {
  scene: 'field',
  backdrop: null,
  heading: () => 'Recruit',
  continueLabel: 'Press On',
  // Every recruit rests the party. The party strip previews it.
  offers: (engine) => engine.heroOffers.map((id) => heroOffer(engine, id, 'Recruit')),
  choose: (engine, id) => engine.chooseHero(id as HeroId),
  finish: (engine) => engine.continueFromHero(),
  joins: true
};

export const offerArt = (id: RewardId) => `assets/cards/offer_${rewardById(id).artId ?? id}.webp`;
export { roadArt };
/** The same reward as an object that can lie on the ground. */
export const itemArt = (id: RewardId) => `assets/items/${rewardById(id).artId ?? id}.webp`;

/** Held so the browser keeps them decoded. */
const ready = new Map<string, HTMLImageElement>();

/** Decodes the paintings that can follow a battle while it is still being fought, so the next screen opens at once. */
export async function prepareChoiceArt() {
  const paths = [
    PLACES.camp,
    ...(['battle', 'elite', 'event', 'camp'] as const).map(roadArt),
    ...(['salts', 'dressing', 'tonic'] as const).map(itemArt)
  ];
  for (const path of paths) {
    if (ready.has(path)) continue;
    const image = new Image();
    ready.set(path, image);
    image.src = path;
    // One at a time, so the battle never shares a frame with several decodes.
    await image.decode().catch(() => ready.delete(path));
  }
}

const ROADS: Record<RouteKind, { title: string; detail: string }> = {
  battle: { title: 'Battle', detail: 'Spoils' },
  elite: { title: 'Elite', detail: 'Curio\nHeroes lose 1 Sanity' },
  event: { title: 'Event', detail: 'A choice on the road' },
  camp: { title: 'Camp', detail: 'Recover or retreat' }
};

const ROUTE: EventDefinition = {
  scene: 'road',
  backdrop: null,
  heading: (engine) => engine.daily ? DAILY_NAME : actName(engine.act),
  continueLabel: 'Go',
  offers: (engine) => engine.routeOffers.map((kind) => ({
    id: kind, art: roadArt(kind), cta: 'Go', title: ROADS[kind].title,
    icon: STOP_MARKS[kind].icon, detail: ROADS[kind].detail
  })),
  choose: (engine, id) => engine.chooseRoute(id as RouteKind),
  finish: () => undefined
};

/** Both burdens wait at the gate once their roads are open. The party can leave with either, or both. */
const gateOffers = (): EventOffer[] => {
  const { sword, lantern } = BURDENS;
  const art = PLACES.gate;
  return [
    { id: 'refuse', art, title: 'Travel Light', cta: 'Set Out', detail: '' },
    { id: 'sword', art, title: `Carry the ${sword.short}`, cta: 'Carry', detail: sword.shared },
    { id: 'lantern', art, title: `Carry the ${lantern.short}`, cta: 'Carry', detail: lantern.shared },
    { id: 'both', art, title: 'Carry Both', cta: 'Carry', detail: `${sword.shared}\n${lantern.shared}` }
  ];
};
/** What carrying anything from the gate is for. */
const GATE_REWARD = 'Harder for the whole run\nA win marks your leader with what you carried';

/** The burden an act boss leaves, and where it is laid down. */
const BURDENED: EventDefinition = {
  scene: 'event',
  backdrop: null,
  heading: (engine) => engine.atGate ? 'At the Gate' : engine.bearer ? 'A Road Opens' : BURDENS[engine.burdenLeft ?? 'sword'].name,
  continueLabel: 'Press On',
  offers: (engine) => {
    if (engine.atGate) return gateOffers();
    const { bearer } = engine;
    const burden = BURDENS[bearer?.burden ?? engine.burdenLeft ?? 'sword'];
    const road = DEEPS[burden.opens];
    if (bearer) return [{
      id: 'rest', art: road.art, title: `Lay Down the ${burden.short}`, cta: 'Lay It Down',
      detail: `Opens ${road.name}`
    }];
    return [
      ...engine.heroes.filter((h) => h.currentHP > 0).map((h): EventOffer => ({
        id: `carry:${h.id as HeroId}`, art: burden.art, title: h.name, cta: 'Carry',
        detail: `${burden.weight}\n${h.name} falls: Lose the ${burden.short}`,
        note: `<span class="place"><img src="${small(road.art)}" alt=""/>Beat the ${road.act === FINAL_ACT ? 'final' : 'next act'} boss: Opens ${road.name}</span>`
      })),
      { id: 'refuse', art: burden.art, title: 'Leave It', cta: 'Leave', detail: '' }
    ];
  },
  choose: (engine, id) => engine.chooseBurden(id as BurdenChoice),
  finish: () => undefined
};

/** The way into an act that a deeper road can replace. The known one comes first and never changes. */
const DESCENT: EventDefinition = {
  scene: 'road',
  backdrop: null,
  heading: (engine) => actName(engine.act),
  continueLabel: 'Go',
  offers: (engine) => {
    const roads = engine.deepRoads.map((id) => ({ id, ...DEEPS[id] }));
    return [
      { id: 'known', art: roads[0].known.art, title: roads[0].known.name, cta: 'Go', detail: '' },
      ...roads.map((road): EventOffer => ({ id: road.id, art: road.art, title: road.name, cta: 'Descend', detail: `${road.rule}\n${DEEP_REWARD}` }))
    ];
  },
  choose: (engine, id) => engine.chooseDescent(id as DescentChoice),
  finish: () => undefined
};

/** What an offer restores, hero by hero, for the outcome card. */
function recoveryLines(engine: CombatEngine, id: Offering): string[] {
  return engine.heroes.flatMap((h) => {
    const health = healthAfterOffer(h, id) - Math.max(0, h.currentHP);
    const sanity = sanityAfterOffer(h, id) - h.sanity;
    if (h.currentHP <= 0) return health > 0 ? [`${h.name} revived with ${health} Health`] : [];
    const parts = [health > 0 ? `${health} Health` : '', sanity > 0 ? `${sanity} Sanity` : ''].filter(Boolean);
    return parts.length ? [`${h.name} regained ${parts.join(' and ')}`] : [];
  });
}

/** What a trade gave and took, hero by hero. */
function tradeOutcome(engine: CombatEngine, id: Offering) {
  const amounts = (health: number, sanity: number) => [health > 0 ? `${health} Health` : '', sanity > 0 ? `${sanity} Sanity` : ''].filter(Boolean).join(' and ');
  return engine.heroes.flatMap((h) => {
    if (h.currentHP <= 0) return [];
    const after = conditionAfterOffer(engine.heroes, h, id);
    const [health, sanity] = [after.health - h.currentHP, after.sanity - h.sanity];
    const [gained, lost] = [amounts(health, sanity), amounts(-health, -sanity)];
    const cured = (id === 'gaze' || id === 'share') && h.resolveState === 'afflicted' && h.affliction ? `was cured of ${afflictionById(h.affliction).name}` : '';
    const parts = [gained && `regained ${gained}`, lost && `lost ${lost}`, cured].filter(Boolean);
    return parts.length ? [`${h.name} ${parts.join(', ')}`] : [];
  }).join('\n') || 'Nothing changes';
}

function recoveryOutcome(engine: CombatEngine, id: Offering) {
  return recoveryLines(engine, id).join('\n') || undefined;
}

const CAMP: EventDefinition = {
  scene: 'camp',
  backdrop: PLACES.camp,
  heading: () => 'Make Camp',
  continueLabel: 'Press On',
  summarize: true,
  offers: (engine) => {
    const fullHealth = engine.heroes.every((h) => h.currentHP === h.maxHP);
    const heals = engine.heroes.some(h => healthAfterOffer(h, 'brazier') > h.currentHP);
    const calms = engine.heroes.some(h => sanityAfterOffer(h, 'brazier') > h.sanity);
    const brazierFull = !heals && !calms;
    const recovery = [heals && '3 Health', calms && '3 Sanity'].filter(Boolean).join(' and ');
    const dark = engine.weights.includes('lantern');
    const sleepless = dark ? undefined : engine.heroes.find((h) => h.burden === 'lantern' && h.currentHP > 0);
    const fallenHero = engine.heroes.some((h) => h.currentHP <= 0);
    const { held, ifLost } = bossSpoils(engine);
    const keep = ({ tomes, ingots }: Items) => `Keep ${tomes} Tomes and ${ingots} Ingots`;
    return [
      {
        id: 'brazier', art: PLACES.camp, title: 'Sit by the Fire', cta: 'Rest',
        unavailable: brazierFull,
        detail: brazierFull
          ? sleepless && sleepless.sanity < SANITY_MAX ? BURDENS.lantern.carry(sleepless.name) : dark ? `Health is full\n${BURDENS.lantern.shared}` : 'Health and Sanity are full'
          : `Heroes restore ${recovery}` +
            (engine.heroes.some((h) => h.currentHP > 0 && h.resolveState === 'afflicted' && sanityAfterOffer(h, 'brazier') >= SANITY_LUCID) ? '\nCures Afflictions' : '') +
            (sleepless && sleepless.sanity < SANITY_MAX ? `\n${sleepless.name} restores no Sanity` : ''),
        outcome: recoveryOutcome(engine, 'brazier')
      },
      {
        id: 'rations', art: PLACES.camp,
        title: 'Share Rations',
        cta: fallenHero ? 'Revive' : 'Share',
        unavailable: fullHealth,
        detail: fullHealth ? 'Health is full' : fallenHero
          ? `${heals ? 'Heroes restore 40% Health\n' : ''}Fallen heroes revive at 45%`
          : 'Heroes restore 40% Health',
        outcome: recoveryOutcome(engine, 'rations')
      },
      {
        id: 'retreat', art: PLACES.camp, title: 'Take the Road Home', cta: 'Retreat',
        detail: held.tomes ? `End the run: ${keep(held)}\nDefeat: ${keep(ifLost)}` : 'End the run'
      }
    ];
  },
  choose: (engine, id) => engine.chooseCamp(id as CampChoice),
  finish: (engine) => engine.continueFromCamp()
};

function storyDetail({ hero, health, sanity, clear }: Change) {
  const delta = (value: number, label: string) => value ? [`${value > 0 ? '+' : '−'}${Math.abs(value)} ${label}`] : [];
  const parts = hero.currentHP <= 0
    ? [`revived at ${health} Health and ${sanity} Sanity`, ...(hero.resolveState !== 'none' ? ['Resolve cleared'] : [])]
    : [...delta(health - hero.currentHP, 'Health'), ...delta(sanity - hero.sanity, 'Sanity'), ...(clear ? ['Affliction cured'] : [])];
  return `${hero.name} ${parts.join(', ')}`;
}

export function eventArt(id: EventId) {
  return `assets/cards/event_${id}.webp`;
}

type Way = (engine?: CombatEngine) => Omit<EventOffer, 'art'>;
/** An event and the two prices it can be answered at. */
type Encounter = { heading: string; offer: Way; other: Way };
function storyEncounter(id: StoryId): Encounter {
  const story = storyFor(id);
  const way = (other: boolean): Way => (engine) => {
    const version = engine ? storyFor(id, engine.revisiting, engine.lesson) : story;
    const { title, cta, rule } = other ? version.other : version;
    const changes = engine && planStory(id, engine.heroes, SANITY_MAX, other);
    return {
      id: other ? otherWay(id) : id, title, cta, changes, unavailable: changes?.length === 0,
      detail: changes ? changes.map(storyDetail).join('\n') || 'Nothing changes' : rule
    };
  };
  return { heading: story.heading, offer: way(false), other: way(true) };
}

/** The price one hero pays alone, by name once there is a party. */
const lonePrice = (id: Offering, cost: number, kind: 'Health' | 'Sanity', engine?: CombatEngine) =>
  `${(engine && payerOf(engine.heroes, id)?.name) ?? (kind === 'Health' ? 'The healthiest hero' : 'The hero with the most Sanity')} loses ${cost} ${kind}`;

export const EVENTS: Record<EventId, Encounter> = {
  ...Object.fromEntries(storyIds.map(id => [id, storyEncounter(id)])) as Record<StoryId, Encounter>,
  reliquary: {
    heading: 'The Reliquary',
    offer: () => ({
      id: 'shatter', title: 'Shatter the Reliquary', cta: 'Shatter',
      detail: `${CROWN_DESCRIPTION}\nHeroes lose ${CURIO_COST} Sanity`
    }),
    other: (engine) => ({
      id: 'pry', title: 'Pry It Open by Hand', cta: 'Pry',
      detail: `${CROWN_DESCRIPTION}\n${lonePrice('pry', CURIO_LONE, 'Health', engine)}`
    })
  },
  font: {
    heading: 'The Still Font',
    offer: (engine) => ({
      id: 'drink', title: 'Give Blood to the Font', cta: 'Offer',
      detail: `Heroes restore ${FONT_SANITY} Sanity, or ${FONT_SANITY + 1} if Frayed\nHeroes lose ${FONT_COST} Health`,
      outcome: engine ? tradeOutcome(engine, 'drink') : undefined
    }),
    other: (engine) => ({
      id: 'bleed', title: 'Let One Hero Bleed for All', cta: 'Bleed',
      detail: `Heroes restore ${FONT_SANITY} Sanity\n${lonePrice('bleed', LONE_HEALTH, 'Health', engine)}`,
      outcome: engine ? tradeOutcome(engine, 'bleed') : undefined
    })
  },
  hearth: {
    heading: 'The Ash Hearth',
    offer: (engine) => ({
      id: 'warm', title: 'Burn a Letter from Home', cta: 'Burn',
      detail: `Heroes restore ${HEARTH_HEAL} Health\nHeroes lose 2 Sanity`,
      outcome: engine ? tradeOutcome(engine, 'warm') : undefined
    }),
    other: (engine) => ({
      id: 'stoke', title: 'Burn What One Hero Loves Most', cta: 'Burn',
      detail: `Heroes restore ${HEARTH_HEAL} Health\n${lonePrice('stoke', LONE_SANITY, 'Sanity', engine)}`,
      outcome: engine ? tradeOutcome(engine, 'stoke') : undefined
    })
  },
  bell: {
    heading: 'The Cracked Bell',
    offer: () => ({
      id: 'ring', title: 'Ring the Bell', cta: 'Ring',
      detail: `${SALT_WARD_DESCRIPTION}\nHeroes lose ${CURIO_COST} Health`
    }),
    other: (engine) => ({
      id: 'toll', title: 'Let One Hero Hear It Alone', cta: 'Listen',
      detail: `${SALT_WARD_DESCRIPTION}\n${lonePrice('toll', CURIO_LONE, 'Sanity', engine)}`
    })
  },
  altar: {
    heading: 'The Mirror Altar',
    offer: (engine) => ({
      id: 'gaze', title: 'Trade a Reflection', cta: 'Trade',
      detail: `Heroes restore ${ALTAR_SANITY} Sanity\nCure Afflictions\n${lonePrice('gaze', ALTAR_COST, 'Health', engine)}`,
      outcome: engine ? tradeOutcome(engine, 'gaze') : undefined
    }),
    other: (engine) => ({
      id: 'share', title: 'Trade Every Reflection', cta: 'Trade',
      detail: `Heroes restore ${ALTAR_SANITY} Sanity\nCure Afflictions\nHeroes lose ${ALTAR_SHARE} Health`,
      outcome: engine ? tradeOutcome(engine, 'share') : undefined
    })
  },
  cairn: {
    heading: 'The Iron Cairn',
    offer: () => ({
      id: 'vow', title: 'Rob the Cairn', cta: 'Rob',
      detail: `${CINDER_LENS_DESCRIPTION}\nHeroes lose ${CURIO_COST} Sanity`
    }),
    other: (engine) => ({
      id: 'lift', title: 'Let One Hero Lift the Stones', cta: 'Lift',
      detail: `${CINDER_LENS_DESCRIPTION}\n${lonePrice('lift', CURIO_LONE, 'Health', engine)}`
    })
  }
};

const EVENT: EventDefinition = {
  scene: 'event',
  backdrop: null,
  heading: (engine) => EVENTS[engine.eventId].heading,
  continueLabel: 'Press On',
  summarize: true,
  // A price nobody can pay is no choice, so only ways that are open appear.
  offers: (engine) => [
    ...[EVENTS[engine.eventId].offer(engine), EVENTS[engine.eventId].other(engine)]
      .filter((way, i) => i === 0 || (!way.unavailable && canPay(engine.heroes, way.id as Offering)))
      .map((way) => ({ ...way, unavailable: way.unavailable || !canPay(engine.heroes, way.id as Offering), art: eventArt(engine.eventId) })),
    { id: 'leave', art: eventArt(engine.eventId), title: 'Leave It Be', cta: 'Leave', detail: '' }
  ],
  choose: (engine, id) => engine.chooseEvent(id as EventChoice),
  finish: (engine) => engine.continueFromEvent()
};

export const REWARD_ICONS: Record<RewardId, IconName> = {
  whetstone: 'hammer',
  bulwark: 'shieldChevron',
  medal: 'medal',
  iron_rose: 'flower',
  vigil_bell: 'bell',
  veil: 'moon',
  thornwreath: 'leaf',
  hook: 'knife',
  knucklebone: 'bone',
  hourglass: 'hourglass',
  cinder_lens: 'fire',
  mirror_shard: 'sparkles',
  warden_seal: 'shield',
  echo_bell: 'bell',
  quickstep: 'zap',
  ashen_seal: 'fire',
  thurible: 'shield',
  salts: 'brain',
  dressing: 'firstAid',
  tonic: 'drop',
  form: 'sparkles',
  form2: 'sparkles',
  form3: 'sparkles',
  joined: 'sparkles'
};

/** What a form adds to: a hero already here, as on a recruit's card, or a curio already held. */
function buildNote(engine: CombatEngine, builds: string, from: string) {
  const hero = engine.heroes.find((h) => h.portraitPath === from);
  return hero ? pairNote(hero, highlightKeywords(builds))
    : `<span class="synergy"><img class="note-face" src="${small(curioArt(from))}" alt=""/>${builds}</span>`;
}

function rewardOffers(engine: CombatEngine): EventOffer[] {
  return engine.rewardOffers.map((id) => {
    if (isForm(id)) {
      const { hero, kind, name, line, builds, from } = engine.offeredForm(id)!;
      return {
        id, title: name, cta: 'Learn',
        art: hero.abilities.find((a) => a.kind === kind)!.cardArt,
        detail: line,
        change: { hero, ability: hero.abilities.find((a) => a.kind === kind)!, added: id === 'joined' },
        ...(builds && from && { note: buildNote(engine, builds, from) })
      };
    }
    const r = rewardById(id);
    let detail = r.detail;
    let unavailable = false;
    if (id === 'tonic') {
      unavailable = !recoveryOutcome(engine, id);
      if (unavailable) detail = 'Health and Sanity are full';
    }
    if (id === 'dressing') {
      unavailable = engine.heroes.every((h) => healthAfterOffer(h, id) === h.currentHP);
      if (unavailable) detail = 'Health is full';
      else if (engine.heroes.every((h) => h.currentHP > 0)) detail = 'Heroes restore 3 Health';
    }
    if (id === 'salts') {
      const afflicted = engine.heroes.some((h) => h.currentHP > 0 && h.resolveState === 'afflicted');
      unavailable = !afflicted && engine.heroes.every((h) => sanityAfterOffer(h, id) === h.sanity);
      detail = unavailable ? 'Sanity is full' : `Heroes restore 4 Sanity${afflicted ? '\nCure Afflictions' : ''}`;
    }
    const note = r.curio && familyNote(engine, r.curio.id);
    return { id, art: itemArt(id), title: r.title, cta: r.curio ? 'Claim' : 'Loot', detail, unavailable, ...(note && { note }) };
  });
}

const FIRST_PAIR = new Map([
  ['echo_bell', 'Tithe sets up Prism'],
  ['thurible', 'Mend Vespera to shield both'],
  ['valor_medal', 'At zero Sanity'],
  ['bloodletters_hook', 'Siphon can set up Prism'],
  ['mourning_veil', 'Protects the survivor’s Sanity'],
  ['saints_knucklebone', 'A second chance each battle']
]);

/** A curio's family, lit when another of it is held. The curio that completes a pair says what its Resonance does. */
function familyNote(engine: CombatEngine, curioId: string) {
  const family = familyOf(curioId);
  if (!family) return '';
  if (engine.act === 1 && engine.leaderId === 'hero_morrow' && engine.heroes.length === 2
      && !engine.curios.length && engine.heroes.some(h => h.id === 'hero_crimson')) {
    const pairing = FIRST_PAIR.get(curioId);
    const names = engine.heroes.flatMap(h => h.abilities.map(a => a.name));
    if (pairing && ['Tithe', 'Prism', 'Siphon', 'Mend'].every(name => !pairing.includes(name) || names.includes(name))) return `<span class="family" aria-label="${family.name}: ${pairing}">${iconSvg(family.icon, { size: ICON_SM })}${pairing}</span>`;
  }
  const lit = engine.curios.find(c => c.id !== curioId && family.curios.includes(c.id));
  const wakes = resonanceCompletedBy(engine.curios, curioId);
  return `<span class="family${lit ? ' lit' : ''}">${iconSvg(family.icon, { size: ICON_SM })}${lit ? lit.name : `<span class="family-rule">Pair 2 / ${family.name}</span>`}${wakes ? `: ${highlightKeywords(wakes.description)}` : ''}</span>`;
}

const SPOILS: EventDefinition = {
  scene: 'spoils',
  backdrop: null,
  heading: () => 'Battle Spoils',
  continueLabel: 'Press On',
  joins: true,
  offers: rewardOffers,
  choose: (engine, id) => engine.chooseReward(id as RewardId),
  finish: (engine) => engine.continueFromReward()
};

const CURIO: EventDefinition = {
  ...SPOILS,
  heading: (engine) => engine.rewardOffers.includes('joined') ? 'Claim a Prize' : 'Claim a Curio'
};

/** What the party already holds, beside the heading, so a new curio can be weighed against it. */
const heldCurios = (engine: CombatEngine) => engine.curios.length ? `<ul class="held-curios" aria-label="Curios held">${engine.curios.map((c) => {
  const family = familyOf(c.id);
  return `<li tabindex="0" aria-label="${c.name}"><img src="${small(curioArt(c.id))}" alt="" draggable="false"/>${family ? `<i class="family${engine.hasResonance(family.id) ? ' lit' : ''}">${iconSvg(family.icon, { size: ICON_SM })}</i>` : ''}<span class="held-tip" role="tooltip"><strong>${c.name}</strong>${formatLines(c.description)}</span></li>`;
}).join('')}</ul>` : '';

const DEFINITIONS: Partial<Record<AppScreen, EventDefinition>> = {
  leader: LEADER, recruit: RECRUIT, burden: BURDENED, descent: DESCENT, route: ROUTE, reward: SPOILS, curio: CURIO, event: EVENT, camp: CAMP
};

/** Screens that use the Pick 3 row. */
export const isPickScreen = (screen: AppScreen) => screen === 'modes' || screen in DEFINITIONS;

const definitionFor = (engine: CombatEngine) => DEFINITIONS[engine.screen] ?? CAMP;

/** A card's place in the row, centered on the middle whatever the number of cards. */
const slotOf = (index: number, count: number) => index - (count - 1) / 2;

/**
 * The current act's map: stops passed are gold, the current one lit, and roads not yet chosen
 * are quiet dots, or their two kinds of stop when seen from a fork. The act boss and the Camp after it are always known.
 * At the end of a run the current stop is where the party fell or turned back, or every stop is passed.
 */
export function pathMarks(engine: CombatEngine, end?: 'fell' | 'won' | 'left', ahead: readonly (readonly RouteKind[])[] = []): string {
  const act = Math.min(engine.act, FINAL_ACT);
  const reached = engine.path.filter((stop) => stop.act === act);
  const total = engine.actStops;
  const opening = act === 1 ? 1 : 0;
  const bossAt = opening + engine.forks;
  const at = end === 'won' ? total + 1 : reached.length;
  const marks: string[] = [];
  for (let i = 0; i < total; i++) {
    const known: StopKind | null = reached[i]?.kind ?? (i === 0 && opening ? 'skirmish' : i === bossAt ? 'boss' : i === bossAt + 1 ? 'camp' : null);
    const n = i + 1;
    const state = n < at ? 'done' : n === at ? (end === 'fell' ? 'fell' : end === 'left' ? 'left' : 'here') : '';
    // From a fork the whole act shows: each later fork's two roads, one above the other.
    const fork = known ? undefined : ahead[i - reached.length - 1];
    if (fork) {
      marks.push(`<i class="unknown fork" style="--i:${i}">${fork.map((kind) => `<span class="${kind}">${iconSvg(STOP_MARKS[kind].icon, { size: ICON_SM })}</span>`).join('')}<b class="mark-tip" aria-hidden="true">${fork.map((kind) => STOP_MARKS[kind].name).join(' or ')}</b></i>`);
      continue;
    }
    const selecting = engine.screen === 'route' && i === reached.length && !known;
    const mark = known ? STOP_MARKS[known] : { icon: 'dot' as IconName, name: 'Unknown' };
    // Each mark names its stop on hover, in the game's own tooltip rather than the browser's.
    marks.push(`<i class="${state} ${selecting ? 'next-fork' : known ?? 'unknown'}" style="--i:${i}">${iconSvg(mark.icon, { size: known === 'boss' ? ICON_MD : ICON_SM })}<b class="mark-tip" aria-hidden="true">${mark.name}</b></i>`);
  }
  const later = ahead.length ? `. After this fork: ${ahead.map((fork) => fork.map((kind) => STOP_MARKS[kind].name).join(' or ')).join(', then ')}, then the boss` : '';
  const label = end === 'won' ? `Act ${act}, every stop passed` : `Act ${act}, stop ${Math.max(1, reached.length)} of ${total}${later}`;
  return `<div class="path-marks" role="img" aria-label="${label}">${engine.daily ? '' : `<span class="act-numeral" aria-hidden="true">${NUMERALS[act - 1]}</span>`}${marks.join('')}</div>`;
}

function htmlToElement(html: string): Element {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild!;
}

function conditionText(h: Combatant) {
  const mind = mindText(h);
  return h.burden ? `${mind}\nCarries ${BURDENS[h.burden].name}` : mind;
}

function mindText(h: Combatant) {
  if (h.currentHP <= 0) return 'Fallen';
  const stats = `Health ${h.currentHP}/${h.maxHP}\nSanity ${h.sanity}/${SANITY_MAX}`;
  if (h.virtue) return `${stats}\n${virtueById(h.virtue).name}`;
  if (h.affliction) return `${stats}\n${afflictionById(h.affliction).name}`;
  return stats;
}

/** Health and Sanity in numbers, for whoever is short of either, and where the shown choice would leave them. */
function vitals(h: Combatant, after: { health: number; sanity: number } = { health: h.currentHP, sanity: h.sanity }, quietUniformSanity = false) {
  const line = (kind: string, now: number, max: number, next: number, icon = '') =>
    now === next && (now >= max || h.currentHP <= 0) ? ''
      : `<i class="${kind}${now === next ? '' : ' changed'}${next < now ? ' loss' : ''}">${icon}${now}/${max}${now === next ? '' : ` → ${next}`}</i>`;
  const skipSanity = quietUniformSanity && h.sanity >= SANITY_MAX && after.sanity > 5;
  return line('health', Math.max(0, h.currentHP), h.maxHP, after.health) + (skipSanity ? '' : line('sanity', h.sanity, SANITY_MAX, after.sanity, iconSvg('brain', { size: 15 })));
}

/** Where an offer would leave a hero. */
function afterOffer(engine: CombatEngine, h: Combatant, offer: EventOffer) {
  if (offer.unavailable) return { health: h.currentHP, sanity: h.sanity };
  return offer.changes?.find((c) => c.hero === h) ?? conditionAfterOffer(engine.heroes, h, offer.id as Offering);
}

/** The party at Camp, standing by the fire. */
const standers = (engine: CombatEngine) => `<div class="camp-party" aria-hidden="true">${engine.heroes.map((h) =>
  `<span class="stander${engine.speech?.name === h.name ? ' speaking' : ''}${h.currentHP < h.maxHP / 2 ? ' hurt' : ''}${h.currentHP <= 0 ? ' fallen' : ''}">${heroFigure(h.spritePath)}</span>`).join('')}</div>`;

/** The party and what the shown choice would do to them. It keeps one place through the whole run. */
function partyStrip(engine: CombatEngine, offers: EventOffer[] = []): string {
  return `<div class="shrine-party obj z">
    ${engine.heroes
      .map((h) => {
        const dead = h.currentHP <= 0;
        const hurt = !dead && h.currentHP < h.maxHP;
        const injured = !dead && h.currentHP / Math.max(1, h.maxHP) < 0.5;
        const strained = !dead && h.sanity < SANITY_MAX;
        const tier = getEffectiveSanityTier(h);
        const condition = conditionText(h);
        // Room for numbers is kept from the start when any choice would change them, so nothing moves as choices change.
        const told = h.currentHP < h.maxHP || strained || offers.some((offer) => {
          const { health, sanity } = afterOffer(engine, h, offer);
          return health !== h.currentHP || sanity !== h.sanity;
        });
        return `<button type="button" class="shrine-hero${told ? ' told' : ''} ${dead ? 'fallen' : tier}${hurt ? ' hurt' : ''}${injured ? ' injured' : ''}${strained ? ' strained' : ''}${h.gilded ? ' gilded' : ''}">
          <img src="${h.portraitPath}" alt="${h.name}"/>
          <span class="bar"><i style="width:${pct(h)}%"></i><i class="recovery"></i></span>
          <span class="after" aria-hidden="true">${vitals(h)}</span>
          <span class="condition"><strong>${h.name}</strong>${highlightKeywords(condition)}</span>
        </button>`;
      })
      .join('')}
  </div>`;
}

function cardFace(offer: EventOffer, scene: Scene) {
  // An event's painting fills the page, so its choices are words.
  if (scene === 'event') {
    const bearer = ROSTER.find((id) => offer.id === `carry:${id}`);
    return `<span class="offer-face offer-words" aria-hidden="true">${bearer ? `<img src="${makeHero(bearer, 0).portraitPath}" alt=""/>` : ''}${offer.title}</span>`;
  }
  const painting = /^assets\/(cards|bg|items)\//.test(offer.art);
  if (scene === 'spoils' && painting) {
    const src = small(offer.art);
    return `<span class="offer-face" aria-hidden="true"><span class="offer-curio"><img src="${src}" alt=""/><i class="offer-glint" style="--curio-mask:url('${src}')"></i></span></span>`;
  }
  return `<span class="offer-face" aria-hidden="true">${painting
    ? offer.art.includes('/bg/') ? `<full-painting src="${offer.art}"></full-painting>` : `<img src="${small(offer.art)}" alt=""/>` : `<span class="offer-figure">${heroFigure(offer.art)}</span>`}</span>`;
}

const noteLine = ({ note }: EventOffer) => note ? `<span class="offer-note">${note}</span>` : '';

/** What every way of answering an event brings alike. Said once above them, so only their prices differ below. */
function sharedLines(offers: readonly EventOffer[]): string[] {
  const ways = offers.filter((o) => o.id !== 'leave' && !o.changes).map((o) => o.detail.split('\n'));
  if (ways.length < 2) return [];
  const differs = ways[0].findIndex((line, i) => ways.some((way) => way[i] !== line));
  return ways[0].slice(0, Math.max(differs, 0));
}

/** Whose ability it is, and only what would change about it. */
const changeWords = ({ change, detail }: EventOffer) => change
  && `<span class="offer-change"><img class="note-face" src="${change.hero.portraitPath}" alt="${change.hero.name}"/>${changeHtml(change.added ? '' : change.ability.description, detail)}</span>`;

/** Every choice says what it is and what it does where it stands: marks and amounts, with keywords named on the one in hand. A hero adds their level. */
function offerWords(offer: EventOffer, save: SaveState, told = 0) {
  const hero = ROSTER.find((id) => id === offer.id);
  // With a shared reward the only difference is the price. Name both payers and resources side by side.
  const effect = told ? highlightKeywords(offer.detail.split('\n').slice(told).join('\n')).replaceAll('\n', '<br>')
    : changeWords(offer) || (hero ? highlightKeywords(HERO_ROLES[hero]) : formatLines(offer.detail));
  return `<span class="offer-text" aria-hidden="true"><span class="offer-tag">${offer.icon ? iconSvg(offer.icon, { size: 28 }) : ''}${offer.title}${offer.change ? ` <small class="form-owner">${offer.change.hero.name} for this run</small>` : ''}${hero ? ` <small>Lv ${heroLevel(save, hero)}${offer.health ? `, ${highlightKeywords(`${offer.health} Health`)}` : ''}</small>` : ''}</span><span class="offer-effect">${effect}</span>${noteLine(offer)}</span>`;
}

function offerDetail(offer: EventOffer, outcome = false) {
  const text = outcome ? offer.outcome ?? offer.detail : offer.detail;
  return `<div class="detail-inner">${!outcome && offer.page ? offer.page : `<strong class="offer-name">${offer.title}${offer.change ? `, ${offer.change.hero.name} for this run` : ''}</strong>${formatLines(text)}${outcome ? '' : noteLine(offer)}`}</div>`;
}

function syncPartyStrip(host: HTMLElement, engine: CombatEngine) {
  const heroes = host.querySelectorAll<HTMLElement>('.shrine-hero');
  // A recruit joined: draw the strip again rather than animate a hero who was not there.
  if (heroes.length !== engine.heroes.length) {
    host.querySelector('.shrine-party')?.replaceWith(htmlToElement(partyStrip(engine)));
    return;
  }
  engine.heroes.forEach((h, i) => {
    const el = heroes[i];
    if (!el) return;
    const dead = h.currentHP <= 0;
    const hurt = !dead && h.currentHP < h.maxHP;
    const injured = !dead && h.currentHP / Math.max(1, h.maxHP) < 0.5;
    const strained = !dead && h.sanity < SANITY_MAX;
    const tier = getEffectiveSanityTier(h);
    el.className = `shrine-hero${el.classList.contains('told') ? ' told' : ''} ${dead ? 'fallen' : tier}${hurt ? ' hurt' : ''}${injured ? ' injured' : ''}${strained ? ' strained' : ''}${h.gilded ? ' gilded' : ''}`;
    const fill = el.querySelector<HTMLElement>('.bar i:first-child');
    const rec = el.querySelector<HTMLElement>('.recovery');
    if (fill) fill.style.width = `${pct(h)}%`;
    if (rec) rec.style.width = '0%';
    const after = el.querySelector('.after');
    if (after) after.innerHTML = vitals(h);
    host.querySelectorAll('.stander')[i]?.classList.toggle('fallen', dead);
    const cond = el.querySelector<HTMLElement>('.condition');
    if (cond) {
      const text = conditionText(h);
      cond.innerHTML = `<strong>${h.name}</strong>${highlightKeywords(text)}`;
    }
  });
}

export function createEventScreen(engine: CombatEngine, host: HTMLElement, battleBackdrop: () => string, openMenu: () => void, save: SaveState, openRoads: () => void, openSanctum: () => void) {
  const MODES: EventDefinition = {
    scene: 'modes',
    backdrop: PLACES.gate,
    heading: () => 'Game Modes',
    continueLabel: 'Start Run',
    offers: () => (modes = modeOffers(save)),
    choose: (_, id) => (id === 'roads' ? openRoads() : id === 'sanctum' ? openSanctum() : begin(engine, save, id as 'descent' | 'daily')),
    finish: () => undefined
  };
  let modes: ModeOffer[] = [];
  let event = CAMP;
  let offers: EventOffer[] = [];
  let selected = 0;
  let skip = false;
  /** Leaders are chosen by face, and the chosen one stands at the gate. */
  let gathered = false;
  let scene = '';
  const mouse = { x: -1, y: -1 };

  function commit(id: string) {
    const screen = engine.screen;
    if (beforeRun() || screen === 'route' || screen === 'descent' || screen === 'recruit') return sound.playDepart();
    if (screen === 'camp') {
      if (id === 'retreat') return sound.playConfirm();
      return sound.playChoice(id === 'brazier' ? 'camp' : 'claim');
    }
    if (screen === 'burden' && id !== 'refuse' && id !== 'rest') return sound.playChoice('burden');
    if (screen === 'curio') return sound.playChoice('curio');
    if (screen === 'reward') return sound.playChoice('claim');
    if (screen === 'event' && id !== 'leave') {
      switch (engine.eventId) {
        case 'bell': return sound.playChoice('bell');
        case 'hearth': return sound.playChoice('camp');
        case 'altar':
        case 'reliquary': return sound.playChoice('curio');
        case 'cairn': return sound.playChoice('burden');
        case 'font': return sound.playChoice('mend');
      }
    }
    sound.playConfirm();
  }
  /** Nothing is at stake yet, so the way back is the menu. */
  const beforeRun = () => engine.screen === 'leader' || engine.screen === 'modes';

  function select(index: number, animateDetail = true) {
    selected = index;
    const offer = offers[index];
    host.querySelectorAll<HTMLButtonElement>('.offer').forEach((card, i) => {
      card.classList.toggle('sel', index === i);
      card.setAttribute('aria-pressed', String(index === i));
      if (index === i) card.setAttribute('aria-describedby', 'offer-detail');
      else card.removeAttribute('aria-describedby');
    });
    const detail = host.querySelector<HTMLElement>('#offer-detail')!;
    // The words, the light and, on a fork, the action all follow the choice.
    host.querySelector<HTMLElement>('.shrine')!.dataset.at = String(index);
    host.querySelector<HTMLElement>('.shrine-cap')!.style.setProperty('--slot', String(slotOf(index, offers.length)));
    if (event === ROUTE) {
      const next = host.querySelector<HTMLElement>('.path-marks .next-fork');
      if (next && (offer.id === 'battle' || offer.id === 'elite' || offer.id === 'event' || offer.id === 'camp')) {
        const mark = STOP_MARKS[offer.id];
        next.innerHTML = `${iconSvg(mark.icon, { size: ICON_SM })}<b class="mark-tip" aria-hidden="true">${mark.name}</b>`;
        next.closest('.path-marks')?.setAttribute('aria-description', `Selected road: ${mark.name}`);
      }
    }
    detail.innerHTML = engine.atGate
      ? `<div class="detail-inner">${offer.detail.split('\n').map(line => `<div>${highlightKeywords(line)}</div>`).join('')}</div>`
      : offerDetail(offer);
    if (gathered) {
      const friend = engine.swornCompanionId && engine.swornCompanionId !== offer.id ? makeHero(engine.swornCompanionId, 0) : null;
      const leader = makeHero(offer.id as HeroId, 0);
      if (friend) {
        engine.heroModifier?.(friend);
        engine.heroModifier?.(leader);
      }
      const answer = friend && synergyWith(friend, [leader]);
      host.querySelector('.leader-figure')!.innerHTML = heroFigure(offer.art, offer.title)
        + (friend ? heroFigure(friend.spritePath, friend.name) : '');
      if (answer) detail.querySelector('.leader-trait')?.insertAdjacentHTML('afterend', synergyNote(answer));
      host.querySelectorAll('.offer')[index]?.scrollIntoView({ block: 'nearest' });
    }
    if (animateDetail) {
      const inner = detail.firstElementChild;
      inner?.classList.add('swap');
    }
    // The way into the Descent stays the Descent's. The other modes open as they are pressed.
    if (event === MODES) return;
    const confirm = host.querySelector<HTMLButtonElement>('#s-confirm')!;
    confirm.textContent = offer.unavailable && skip ? event.continueLabel : offer.cta;
    confirm.disabled = !skip && !!offer.unavailable;
    host.querySelectorAll<HTMLElement>('.shrine-hero').forEach((portrait, i) => {
      const h = engine.heroes[i];
      const bar = portrait.querySelector<HTMLElement>('.recovery')!;
      const after = afterOffer(engine, h, offer);
      const { health } = after;
      portrait.classList.toggle('changing-hp', health !== h.currentHP);
      portrait.querySelector('.after')!.innerHTML = vitals(h, after, event.scene === 'road');
      bar.style.width = `${100 * Math.max(0, health - h.currentHP) / h.maxHP}%`;
    });
  }

  /** Keywords are named only on the card in hand. Each card keeps the room its words will need, so nothing moves as the choice does. */
  function keepRoom() {
    if (gathered || !['field', 'spoils', 'event', 'gate'].includes(event.scene)) return;
    const cards = [...host.querySelectorAll<HTMLElement>('.offer')];
    const words = cards.map((card) => card.querySelector<HTMLElement>('.offer-text'));
    for (const text of words) text?.style.removeProperty('min-height');
    const chosen = cards.map((card) => card.classList.contains('sel'));
    for (const card of cards) card.classList.add('sel');
    const heights = words.map((text) => text?.offsetHeight ?? 0);
    cards.forEach((card, i) => { card.classList.toggle('sel', chosen[i]); });
    words.forEach((text, i) => { if (text) text.style.minHeight = `${heights[i]}px`; });
  }
  window.addEventListener('resize', () => { if (isPickScreen(engine.screen) && !engine.choiceResult) keepRoom(); });

  /** The seat beside the leader: who the first recruit offer is sure to hold. */
  function companion() {
    const hero = engine.swornCompanionId && makeHero(engine.swornCompanionId, 0);
    return `${hero ? `<img src="${hero.portraitPath}" alt=""/>` : '<i class="seat" aria-hidden="true">+</i>'}<span>First Recruit<small>${hero ? hero.name : 'Random'}</small></span>`;
  }

  /** The Descent fills the page and carries its action. Each other mode says what it pays today and opens in one press. */
  function renderModes() {
    host.innerHTML = `<div class="screen shrine" data-scene="modes" data-at="0">
      <button type="button" class="hub-tab screen-back" id="s-menu">‹ Menu</button>
      <div class="shrine-cap obj z">
        <h2>${event.heading(engine)}</h2>
        <div class="offer-row" style="--others:${modes.length - 1}">${modes.map((mode, i) => `<div class="mode${i ? '' : ' main'}"${i ? ` style="--from:${(i - 1) / (modes.length - 1)};--to:${i / (modes.length - 1)}"` : ''}>
          <button type="button" class="offer" data-id="${mode.id}" aria-label="${mode.title}"><full-painting src="${mode.art}"></full-painting>
            <span class="offer-text" aria-hidden="true"><span class="offer-tag">${mode.title}</span><span class="offer-effect">${formatLines(i ? mode.line : mode.detail)}</span></span>${mode.pays ? `<span class="mode-pays" aria-hidden="true">${mode.pays}</span>` : ''}</button>
          ${i ? '' : `<button type="button" class="btn" id="s-confirm">${mode.cta}</button>`}${mode.id === 'roads' ? embersPurse(save) : ''}
        </div>`).join('')}</div>
        <div class="detail" id="offer-detail" role="tooltip" aria-live="polite"></div>
      </div>
    </div>`;
    const enter = (index: number) => { sound.playDepart(); event.choose(engine, modes[index].id); };
    host.querySelector('#s-menu')!.addEventListener('click', () => { sound.unlock(); sound.playTab(); engine.returnToTitle(); });
    host.querySelector('#s-embers')?.addEventListener('click', () => { sound.playModal(); openEmbers(save); });
    host.querySelector('#s-confirm')!.addEventListener('click', () => enter(0));
    host.querySelectorAll<HTMLButtonElement>('.offer').forEach((card, i) => {
      card.addEventListener('click', () => enter(i));
      card.addEventListener('focus', () => { if (selected !== i) select(i); });
    });
    // The one played last is ready to press.
    select(Math.max(0, modes.findIndex((mode) => mode.id === save.lastMode)));
  }

  /** What was chosen flies to whoever it is for, and the run moves on as it lands. */
  function join(cap: HTMLElement, chosen?: EventOffer) {
    const { screen } = engine;
    const leave = () => { if (engine.screen === screen && engine.choiceResult) event.finish(engine); };
    syncPartyStrip(host, engine);
    const card = chosen && host.querySelector<HTMLElement>(`.offer[data-id="${chosen.id}"] .offer-face`);
    // A leader sets out at once: the road itself answers the choice.
    if (gathered || !card || reducedMotion()) { window.setTimeout(leave); return; }
    const portraits = host.querySelectorAll<HTMLElement>('.shrine-hero');
    const bearer = engine.heroes.findIndex((h) => h.id === (chosen.change?.hero.id ?? chosen.id));
    const held = screen === 'curio' && bearer < 0 ? host.querySelector('.held-curios') : null;
    const to = held ?? portraits[bearer] ?? portraits[Math.floor(portraits.length / 2)];
    if (bearer >= 0) portraits[bearer].classList.add('joined');
    cap.inert = true;
    cap.closest('.shrine')!.classList.add('joining');
    flyInto(card, to);
    window.setTimeout(leave, JOIN_MS);
  }

  function render() {
    const result = engine.choiceResult;
    const line = engine.speech;
    const quote = line ? `<div class="party-quote"><strong>${line.name}</strong> “${line.text}”</div>` : '';
    const chosen = offers.find((o) => o.id === engine.takenOffer);
    const summary = result && event.summarize && chosen
      ? `<div class="detail detail-result" style="--slot:0">${offerDetail(chosen, true)}</div>`
      : '';
    const joins = result !== null && !!event.joins;
    const existingCap = result ? host.querySelector<HTMLElement>('.screen.shrine .shrine-cap') : null;
    if (joins && existingCap) { join(existingCap, chosen); return; }
    if (result && existingCap) {
      // Keep the party strip alive so Health bars fill into their recovery preview.
      syncPartyStrip(host, engine);
      existingCap.closest('.shrine')!.classList.add('resolved');
      const reduced = reducedMotion();
      const ghosts = reduced || !chosen
        ? ''
        : offers
            .map((o, i) =>
              o.id === chosen.id
                ? ''
                : `<div class="offer-out" style="--slot:${slotOf(i, offers.length)}" data-id="${o.id}" aria-hidden="true">${cardFace(o, event.scene).replace('offer-face', 'offer-face-out')}</div>`
            )
            .join('');
      const chosenCard = chosen
        ? `<div class="offer-result" data-id="${chosen.id}" style="--slot:${slotOf(offers.indexOf(chosen), offers.length)}">${cardFace(chosen, event.scene)}</div>`
        : '';
      existingCap.innerHTML = `
        <h2 class="heading-swap">${result}</h2>${quote}
        <div class="offer-row">${ghosts}${chosenCard}</div>
        ${summary}
        <div class="run-actions"><button type="button" class="btn" id="s-go">${event.continueLabel}</button></div>`;
      if (ghosts) {
        window.setTimeout(() => {
          for (const g of existingCap.querySelectorAll('.offer-out')) g.remove();
        }, 200);
      }
      existingCap.querySelector('#s-go')!.addEventListener('click', () => {
        sound.playConfirm();
        event.finish(engine);
      });
      return;
    }

    const revisitedStory = engine.screen === 'event' && isStory(engine.eventId) && engine.revisiting
      ? storyFor(engine.eventId, true, engine.lesson)
      : null;
    // Four answers share one stable cost area, including combined gate burdens.
    const crammed = event.scene === 'event' && offers.length > 3;
    const showCompanion = engine.screen === 'leader' && engine.ownedRoster.length > 1;
    const headingText = revisitedStory ? revisitedStory.heading : event.heading(engine);

    const shared = result ? [] : engine.atGate ? GATE_REWARD.split('\n') : engine.screen === 'event' ? sharedLines(offers) : [];

    const cards = chosen
      ? `<div class="offer-result" data-id="${chosen.id}" style="--slot:${gathered ? 0 : slotOf(offers.indexOf(chosen), offers.length)}">${cardFace(chosen, event.scene)}</div>`
      : offers.map((o, i) => `<button type="button" class="offer" style="--i:${i}" data-id="${o.id}" aria-label="${o.title}" data-unavailable="${!!o.unavailable}">${gathered ? heroTile(save, o.id as HeroId) : cardFace(o, event.scene)}${gathered || crammed ? '' : offerWords(o, save, o.id === 'leave' || engine.atGate ? 0 : shared.length)}</button>`).join('');
    if (event === MODES) {
      renderModes();
      return;
    }
    host.innerHTML = `<div class="screen shrine${result ? ' resolved' : ''}" data-scene="${event.scene}" data-at-gate="${engine.atGate}" data-at="${Math.max(0, chosen ? offers.indexOf(chosen) : selected)}">
      ${painting(scene, 'key')}
      <div class="dark"></div>
      ${event.scene === 'event' ? painting(offers[0].art, `event-art${offers[0].art.includes('/bg/') ? ' wide' : ''}`) : ''}
      ${event.scene === 'camp' ? standers(engine) : ''}
      ${beforeRun()
        ? '<button type="button" class="hub-tab screen-back" id="s-menu">‹ Menu</button>'
        : `<button type="button" class="ubtn screen-menu" id="s-menu" aria-label="Pause">${iconSvg('gear', { size: ICON_MD })}</button>`}
      ${partyStrip(engine, chosen ? [] : offers)}
      <div class="shrine-cap obj z" style="--n:${offers.length}"${gathered && !chosen ? ` data-gathered="${offers.length > COMPANY ? 'many' : ''}"` : ` data-many="${crammed ? 'five' : ''}"`}>
        ${event.scene === 'road' ? `<div class="road-head"><h2>${headingText}</h2><button type="button" class="road-open" id="s-road" title="View the road" aria-haspopup="dialog">${pathMarks(engine, undefined, engine.roads.slice(engine.forksTaken + 1))}</button></div>` : `<h2>${result ?? headingText}</h2>`}${engine.screen === 'curio' && !result ? heldCurios(engine) : ''}${quote}${shared.length ? `<div class="event-shared">${formatLines(shared.join('\n'))}</div>` : ''}
        ${gathered && !chosen ? `<div class="leader-figure" aria-hidden="true"></div>${filterChips(save, offers.map((o) => o.id as HeroId))}` : ''}
        <div class="offer-row">${cards}</div>
        ${result
          ? `${summary}
             <div class="run-actions"><button type="button" class="btn" id="s-go">${event.continueLabel}</button></div>`
          : `<div class="detail detail-in" id="offer-detail" role="tooltip" aria-live="polite"></div>
             <div class="run-actions">${gathered || event === RECRUIT ? '<button type="button" class="hub-chip" id="s-skills" aria-haspopup="dialog">Skills</button>' : ''}${showCompanion ? `<button type="button" class="hub-chip" id="s-companion">${companion()}</button>` : ''}${engine.canRerollCurio ? `<button type="button" class="btn btn-quiet" id="s-reroll">Reroll all (${engine.remainingRerolls})</button>` : ''}<button type="button" class="btn" id="s-confirm" aria-describedby="offer-detail"></button></div>`}
      </div>
    </div>`;

    host.querySelector('#s-menu')!.addEventListener('click', () => {
      sound.unlock();
      if (beforeRun()) { sound.playTab(); engine.returnToTitle(); }
      else { sound.playModal(); openMenu(); }
    });
    host.querySelector<HTMLButtonElement>('#s-confirm, #s-go')!.addEventListener('click', () => {
      if (engine.choiceResult || offers[selected].unavailable) {
        sound.playConfirm();
        event.finish(engine);
      } else {
        commit(offers[selected].id);
        event.choose(engine, offers[selected].id);
      }
    });
    host.querySelector('#s-reroll')?.addEventListener('click', () => {
      sound.playChoice('reroll');
      engine.rerollCurios();
    });
    host.querySelector('#s-skills')?.addEventListener('click', () => {
      const hero = makeHero(offers[selected].id as HeroId, 1);
      engine.heroModifier?.(hero);
      sound.playModal();
      openDialog({ label: `${hero.name} Skills`, html: `<section class="sheet solo z"><div class="sheet-body skill-book" data-scroll tabindex="0" data-autofocus>
        <h2>${hero.name}</h2>${kitList(hero)}
      </div>${CLOSE}</section>` });
    });
    host.querySelector('#s-companion')?.addEventListener('click', (ev) => {
      const btn = ev.currentTarget as HTMLButtonElement;
      sound.playModal();
      const selectedLeader = offers[selected]?.id as HeroId | undefined;
      const choices = engine.ownedRoster.filter((id) => id !== selectedLeader);
      openRoster(
        save,
        crowded(inOrder(save, choices, true)),
        engine.swornCompanionId ?? null,
        () => sound.playTab(),
        (id) => {
          sound.playCardSelect();
          engine.setSwornCompanion(id);
          btn.innerHTML = companion();
          select(selected, false);
        },
        { title: 'First Recruit', subtitle: 'Guaranteed to appear in your first recruit offer', allowRandom: true }
      );
    });
    host.querySelector('#s-road')?.addEventListener('click', () => { sound.unlock(); openRoadMap(engine); });
    if (result) {
      // Nothing was on the page to join from, so the run simply goes on.
      if (joins) window.setTimeout(() => { if (engine.choiceResult === result) event.finish(engine); });
      return;
    }
    keepRoom();

    // Going home is no help. A party with nothing to gain moves on, and never has ending the run chosen for it.
    const first = offers.findIndex((offer) => !offer.unavailable && offer.id !== 'retreat');
    skip = first < 0;
    // Whoever led last is the likeliest to lead again.
    const led = engine.screen === 'leader' ? offers.findIndex((offer) => offer.id === save.runs.find((r) => !r.daily)?.party[0]) : -1;
    select(led >= 0 ? led : skip ? 0 : first, false);
    if (gathered) {
      const tiles = () => host.querySelectorAll<HTMLElement>('.offer');
      bindFilter(host, save, tiles, (tile) => tile.dataset.id as HeroId, () => {
        sound.playTab();
        const shown = [...tiles()].findIndex((tile) => !tile.hidden);
        if ([...tiles()][selected].hidden && shown >= 0) select(shown);
      });
    }
    host.querySelectorAll<HTMLButtonElement>('.offer').forEach((card, i) => {
      // A screen can open under a resting mouse. Only a mouse that has moved is choosing.
      let resting = false;
      const hover = () => {
        resting = false;
        if (selected === i) return;
        // A keyboard ring on another card would suggest two different choices.
        if (document.activeElement instanceof HTMLElement && document.activeElement.matches('.offer')) {
          document.activeElement.blur();
        }
        sound.playTargetTick();
        select(i);
      };
      // A tap always inspects, even on the initial card. Only the named action commits.
      card.addEventListener('pointerenter', (e) => {
        // The mouse crosses other faces on its way to Lead, so in a grid only a press chooses.
        if (e.pointerType !== 'mouse' || gathered) return;
        if (e.clientX === mouse.x && e.clientY === mouse.y) resting = true;
        else hover();
      });
      card.addEventListener('pointermove', (e) => {
        if (resting && (e.clientX !== mouse.x || e.clientY !== mouse.y)) hover();
        if (event.scene === 'spoils' && e.pointerType === 'mouse' && !reducedMotion()) {
          const rect = card.getBoundingClientRect();
          const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2));
          const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2));
          card.classList.add('tilting');
          card.style.setProperty('--rx', `${(-ny * 7).toFixed(2)}deg`);
          card.style.setProperty('--ry', `${(nx * 8).toFixed(2)}deg`);
          card.style.setProperty('--px', `${(nx * 5).toFixed(1)}px`);
          card.style.setProperty('--py', `${(ny * 4).toFixed(1)}px`);
          card.style.setProperty('--gx', `${(50 + nx * 38).toFixed(1)}%`);
          card.style.setProperty('--gy', `${(45 + ny * 35).toFixed(1)}%`);
        }
      });
      card.addEventListener('pointerleave', () => {
        if (event.scene !== 'spoils') return;
        card.classList.remove('tilting');
        card.style.removeProperty('--rx');
        card.style.removeProperty('--ry');
        card.style.removeProperty('--px');
        card.style.removeProperty('--py');
        card.style.removeProperty('--gx');
        card.style.removeProperty('--gy');
      });
      card.addEventListener('focus', () => { if (selected !== i) select(i); });
      card.addEventListener('click', () => {
        if (offers[i].unavailable) {
          sound.playDeny();
          card.classList.remove('deny');
          void card.offsetWidth;
          card.classList.add('deny');
          if (selected !== i) select(i);
          return;
        }
        if (selected !== i) {
          sound.playCardSelect();
          select(i);
        } else {
          // Clicking the already-selected card quietly draws the eye to the named commit button.
          const confirm = host.querySelector<HTMLButtonElement>('#s-confirm');
          if (confirm && !confirm.disabled) {
            sound.playTargetTick();
            confirm.classList.remove('nudge');
            void confirm.offsetWidth;
            confirm.classList.add('nudge');
          }
        }
      });
    });
  }

  // Heard after the cards, so they can compare a move with where the mouse was.
  window.addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });

  window.addEventListener('keydown', (e) => {
    if (!isPickScreen(engine.screen) || dialogOpen()) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter' || e.key === ' ') {
      // The same key must never continue through the outcome or cast in the next battle.
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat || (e.target instanceof Element && e.target.closest('.shrine-party'))) return;
      // The menu, the Embers purse and the filters answer for themselves.
      if (e.target instanceof HTMLButtonElement && e.target.matches('#s-menu, #s-embers, .pick-filter button')) { e.target.click(); return; }
      if (e.target instanceof HTMLButtonElement && e.target.matches('#s-companion, #s-reroll, #s-road, #s-skills')) { e.target.click(); return; }
      host.querySelector<HTMLButtonElement>(event === MODES && !(e.target instanceof Element && e.target.closest('#s-confirm')) ? '.offer.sel' : '#s-confirm, #s-go')?.click();
      return;
    }
    if (engine.choiceResult) return;
    const action = actionFor(e.key);
    if (action === 'profile' && (event === LEADER || event === RECRUIT) && !e.repeat) {
      e.preventDefault();
      host.querySelector<HTMLButtonElement>('#s-skills')?.click();
      return;
    }
    // At a fork, looking closer opens the road.
    if (action === 'profile' && event.scene === 'road' && !e.repeat) {
      e.preventDefault();
      openRoadMap(engine);
      return;
    }
    // Faces, words and ways to play also stand one above another. In a grid of faces a row is as wide as it is drawn.
    const stacked = gathered || event === MODES || event.scene === 'event';
    const tops = stacked && (e.key === 'ArrowDown' || e.key === 'ArrowUp') ? [...host.querySelectorAll<HTMLElement>('.offer:not([hidden])')].map((card) => card.offsetTop) : [];
    const row = gathered ? tops.filter((top) => top === tops[0]).length : 1;
    const step = e.key === 'ArrowRight' || action === 'next' ? 1 : e.key === 'ArrowLeft' || action === 'previous' ? -1
      : tops.length ? (e.key === 'ArrowDown' ? row : -row) : 0;
    if (step) {
      e.preventDefault();
      const cards = [...host.querySelectorAll<HTMLElement>('.offer')];
      let next = selected;
      do next = (((next + step) % offers.length) + offers.length) % offers.length; while (cards[next].hidden && next !== selected);
      sound.playCardSelect();
      select(next);
      host.querySelector<HTMLButtonElement>('.offer.sel')!.focus({ preventScroll: true });
    }
  });

  return {
    signature: () => `event:${engine.screen}:${engine.stopNumber}:${engine.choiceResult ?? ''}:${engine.rewardOffers.join(',')}`,
    enter() {
      event = engine.screen === 'modes' ? MODES : definitionFor(engine);
      if (!engine.choiceResult) {
        // Preserve the won battlefield and the original offers as the next battle loads.
        scene = event.backdrop ?? battleBackdrop();
        offers = event.offers(engine, save);
        gathered = event === LEADER;
        if (gathered) offers = crowded(inOrder(save, engine.heroOffers, true)).map((id) => offers.find((o) => o.id === id)!);
        selected = 0;
      }
      render();
    }
  };
}
