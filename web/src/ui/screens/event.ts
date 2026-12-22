// Pick 3: the same card row and centered outcome for every choice between battles.
import { actionFor, reducedMotion } from '../../settings';
import { afflictionById, virtueById } from '../../afflictions';
import { heroFigure } from '../heroFigure';
import { type Change, planStory, storyFor, type StoryId, storyIds } from '../../stories';
import { sound } from '../../audio';
import {
  ACTS, actStopCount, AFFLICTION_RELIEF, ALTAR_COST, ALTAR_SANITY, BELL_COST, type CampChoice, type CombatEngine, type EventChoice, FINAL_ACT,
  getEffectiveSanityTier, conditionAfterOffer, healthAfterOffer, HEARTH_HEAL, FONT_SANITY, FONT_COST, healthiestHero,
  type Offering, type RouteKind, sanityAfterOffer, SANITY_MAX
} from '../../engine';
import { HERO_ROLES, makeHero, type HeroId } from '../../content';
import { iconSvg, type IconName } from '../../icons';
import { dialogOpen } from '../dialogs';
import { formatLines, ICON_MD, ICON_SM, pct } from '../dom';
import { highlightKeywords } from '../../keywords';
import { CINDER_LENS_DESCRIPTION, CROWN_DESCRIPTION, rewardById, SALT_WARD_DESCRIPTION } from '../../rewards';
import type { AppScreen, Combatant, EventId, RewardId, StopKind } from '../../types';

interface EventOffer {
  id: Offering;
  icon: IconName;
  title: string;
  cta: string;
  art?: string;
  outcome?: string;
  changes?: Change[];
  unavailable?: boolean;
  /** What the offer does, in keyword wording: one effect per line, no periods. */
  detail: string;
}

interface EventDefinition {
  /** Backdrop art; null keeps the landscape of the battle just won. */
  backdrop: string | null;
  heading: (engine: CombatEngine) => string;
  continueLabel: string;
  offers: (engine: CombatEngine) => EventOffer[];
  choose: (engine: CombatEngine, id: string) => void;
  finish: (engine: CombatEngine) => void;
  /** Keep the offer's effect beneath the chosen card on the outcome screen. */
  summarize?: boolean;
}

/** A hero offered as leader or recruit: their full figure, what they do, their Health and leader trait at a glance. */
function heroOffer(engine: CombatEngine, id: HeroId, cta: string, showTrait = false): EventOffer {
  const hero = makeHero(id, 1);
  engine.heroModifier?.(hero);
  const trait = showTrait && hero.leaderTrait ? `\n${hero.leaderTrait.name}: ${hero.leaderTrait.description}` : '';
  return {
    id, icon: 'swords', title: hero.name, cta, art: hero.spritePath,
    detail: `${HERO_ROLES[id]}\n${hero.maxHP} Health${trait}`
  };
}

const LEADER: EventDefinition = {
  backdrop: 'assets/bg/bg_shrine.webp',
  heading: () => 'Choose a Leader',
  continueLabel: 'Set Out',
  offers: (engine) => engine.heroOffers.map((id) => heroOffer(engine, id, 'Lead', true)),
  choose: (engine, id) => engine.chooseHero(id as HeroId),
  finish: (engine) => engine.continueFromHero()
};

const RECRUIT: EventDefinition = {
  backdrop: null,
  heading: () => 'Recruit',
  continueLabel: 'Press On',
  // Every recruit rests the party. The party strip previews it.
  offers: (engine) => engine.heroOffers.map((id) => heroOffer(engine, id, 'Recruit')),
  choose: (engine, id) => engine.chooseHero(id as HeroId),
  finish: (engine) => engine.continueFromHero()
};

export const offerArt = (id: RouteKind | CampChoice | RewardId) => `assets/cards/offer_${id}.webp`;

/** Held so the browser keeps them decoded. */
const ready = new Map<string, HTMLImageElement>();

/** Decodes the paintings that can follow a battle while it is still being fought, so the next screen opens at once. */
export async function prepareChoiceArt() {
  const paths = [
    'assets/bg/bg_shrine.webp',
    ...(['battle', 'elite', 'event', 'camp', 'salts', 'dressing', 'tonic', 'brazier', 'rations', 'retreat'] as const).map(offerArt)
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

const ROADS: Record<RouteKind, { icon: IconName; title: string; detail: string }> = {
  battle: { icon: 'swords', title: 'Battle', detail: 'Fight a pack, then recover with its spoils' },
  elite: { icon: 'flagBanner', title: 'Elite', detail: 'Fight a stronger pack for a curio\nHeroes lose 1 Sanity' },
  event: { icon: 'eye', title: 'Event', detail: 'A choice with a cost' },
  camp: { icon: 'campfire', title: 'Camp', detail: 'Rest or retreat' }
};

const ROUTE: EventDefinition = {
  backdrop: null,
  heading: (engine) => `Act ${ROMAN[engine.act - 1]}`,
  continueLabel: 'Go',
  offers: (engine) => engine.routeOffers.map((kind) => ({
    id: kind, art: offerArt(kind), cta: 'Go', ...ROADS[kind]
  })),
  choose: (engine, id) => engine.chooseRoute(id as RouteKind),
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

function recoveryOutcome(engine: CombatEngine, id: Offering) {
  return recoveryLines(engine, id).join('\n') || undefined;
}

const CAMP: EventDefinition = {
  backdrop: 'assets/bg/bg_shrine.webp',
  heading: () => 'Camp',
  continueLabel: 'Press On',
  summarize: true,
  offers: (engine) => {
    const fullHealth = engine.heroes.every((h) => h.currentHP === h.maxHP);
    const brazierFull = engine.heroes.every((h) =>
      h.currentHP <= 0 || (h.currentHP === h.maxHP && h.sanity === SANITY_MAX && h.resolveState !== 'afflicted')
    );
    const fallenHero = engine.heroes.some((h) => h.currentHP <= 0);
    return [
      {
        id: 'brazier', art: offerArt('brazier'), icon: 'campfire', title: 'Kindle the Brazier', cta: 'Kindle',
        unavailable: brazierFull,
        detail: brazierFull
          ? 'Health and Sanity are full'
          : 'Heroes restore 3 Health and 3 Sanity' +
            (engine.heroes.some((h) => h.currentHP > 0 && h.resolveState === 'afflicted') ? '\nCures Afflictions at 5 Sanity' : ''),
        outcome: recoveryOutcome(engine, 'brazier')
      },
      {
        id: 'rations', art: offerArt('rations'),
        icon: 'bowlFood',
        title: 'Share Rations',
        cta: fallenHero ? 'Revive' : 'Rest',
        unavailable: fullHealth,
        detail: fullHealth ? 'Health is full' : fallenHero
          ? 'Heroes restore 40% Health\nFallen heroes revive at 45%'
          : 'Heroes restore 40% Health',
        outcome: recoveryOutcome(engine, 'rations')
      },
      {
        id: 'retreat', art: offerArt('retreat'), icon: 'door', title: 'Retreat', cta: 'Retreat',
        detail: 'End the run and keep what you earned'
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

type Encounter = { heading: string; offer: (engine?: CombatEngine) => EventOffer };
function storyEncounter(id: StoryId): Encounter {
  const { heading, title, cta, rule } = storyFor(id);
  return {
    heading,
    offer(engine) {
      const changes = engine && planStory(id, engine.heroes, SANITY_MAX);
      return {
        id, icon: 'book', title, cta, changes, unavailable: changes?.length === 0,
        detail: changes ? changes.map(storyDetail).join('\n') : rule
      };
    }
  };
}

export const EVENTS: Record<EventId, Encounter> = {
  ...Object.fromEntries(storyIds.map(id => [id, storyEncounter(id)])) as Record<StoryId, Encounter>,
  reliquary: {
    heading: 'The Reliquary',
    offer: () => ({
      id: 'shatter', icon: 'crown', title: 'Shatter the Reliquary', cta: 'Shatter',
      detail: `${CROWN_DESCRIPTION}\nHeroes lose 2 Sanity`
    })
  },
  font: {
    heading: 'The Still Font',
    offer: (engine) => ({
      id: 'drink', icon: 'drop', title: 'Give Blood to the Font', cta: 'Offer',
      detail: `Heroes restore ${FONT_SANITY} Sanity, or ${FONT_SANITY + 1} if Frayed\nHeroes lose ${FONT_COST} Health`,
      outcome: engine ? recoveryOutcome(engine, 'drink') ?? 'Nothing changes' : undefined
    })
  },
  hearth: {
    heading: 'The Ash Hearth',
    offer: (engine) => ({
      id: 'warm', icon: 'campfire', title: 'Burn a Keepsake for Warmth', cta: 'Burn',
      detail: `Heroes restore ${HEARTH_HEAL} Health\nHeroes lose 2 Sanity`,
      outcome: engine ? recoveryOutcome(engine, 'warm') ?? 'Nothing changes' : undefined
    })
  },
  bell: {
    heading: 'The Cracked Bell',
    offer: () => ({
      id: 'ring', icon: 'shieldChevron', title: 'Ring the Bell', cta: 'Ring',
      detail: `${SALT_WARD_DESCRIPTION}\nHeroes lose ${BELL_COST} Health`
    })
  },
  altar: {
    heading: 'The Mirror Altar',
    offer: (engine) => {
      const bearer = engine && healthiestHero(engine.heroes);
      return {
        id: 'gaze', icon: 'eye', title: 'Trade a Reflection', cta: 'Trade',
        detail: `Heroes restore ${ALTAR_SANITY} Sanity\nCure Afflictions\n${bearer?.name ?? 'The healthiest hero'} loses ${ALTAR_COST} Health`,
        outcome: engine ? recoveryOutcome(engine, 'gaze') ?? 'Nothing changes' : undefined
      };
    }
  },
  cairn: {
    heading: 'The Iron Cairn',
    offer: () => ({
      id: 'vow', icon: 'fire', title: 'Rob the Cairn', cta: 'Rob',
      detail: `${CINDER_LENS_DESCRIPTION}\nHeroes lose 2 Sanity`
    })
  }
};

const EVENT: EventDefinition = {
  backdrop: 'assets/bg/bg_shrine.webp',
  heading: (engine) => EVENTS[engine.eventId].heading,
  continueLabel: 'Press On',
  summarize: true,
  offers: (engine) => [
    { ...EVENTS[engine.eventId].offer(engine), art: eventArt(engine.eventId) },
    { id: 'leave', icon: 'footprints', title: 'Leave It Be', cta: 'Leave', detail: 'Nothing changes' }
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
  salts: 'brain',
  dressing: 'firstAid',
  tonic: 'drop'
};

function rewardOffers(engine: CombatEngine): EventOffer[] {
  return engine.rewardOffers.map((id) => {
    const r = rewardById(id);
    let detail = r.detail;
    let outcome: string | undefined;
    let unavailable = false;
    if (id === 'tonic') {
      outcome = recoveryOutcome(engine, id);
      unavailable = !outcome;
      if (unavailable) detail = 'Health and Sanity are full';
    }
    if (id === 'dressing' || id === 'salts') {
      const healing = id === 'dressing';
      const gains = engine.heroes.flatMap((h) => {
        const amount = healing ? healthAfterOffer(h, id) - h.currentHP : sanityAfterOffer(h, id) - h.sanity;
        if (healing && h.currentHP <= 0) return [`${h.name} revived with ${amount} Health`];
        const recovered = !healing && h.currentHP > 0 && h.resolveState === 'afflicted';
        if (recovered) return [`${h.name} recovered${amount ? ` (+${amount} Sanity)` : ''}`];
        return amount > 0 ? [`${h.name} regained ${amount} ${healing ? 'Health' : 'Sanity'}`] : [];
      });
      unavailable = !gains.length;
      if (unavailable) detail = healing ? 'Health is full' : 'Sanity is full';
      else if (healing && engine.heroes.every((h) => h.currentHP > 0)) detail = 'Heroes restore 3 Health';
      else if (!healing) {
        detail = 'Heroes restore 4 Sanity';
        if (engine.heroes.some((h) => h.currentHP > 0 && h.resolveState === 'afflicted')) detail += '\nCure Afflictions';
      }
      outcome = gains.join('\n') || detail;
    }
    return { id, art: offerArt(id), icon: REWARD_ICONS[id], title: r.title, cta: r.curio ? 'Claim' : 'Loot', detail, outcome, unavailable };
  });
}

const SPOILS: EventDefinition = {
  backdrop: null,
  heading: () => 'Spoils',
  continueLabel: 'Press On',
  summarize: true,
  offers: rewardOffers,
  choose: (engine, id) => engine.chooseReward(id as RewardId),
  finish: (engine) => engine.continueFromReward()
};

const CURIO: EventDefinition = { ...SPOILS, heading: () => 'Curio' };

const DEFINITIONS: Partial<Record<AppScreen, EventDefinition>> = {
  leader: LEADER, recruit: RECRUIT, route: ROUTE, reward: SPOILS, curio: CURIO, event: EVENT, camp: CAMP
};

/** Screens that use the Pick 3 row. */
export const isPickScreen = (screen: AppScreen) => screen in DEFINITIONS;

const definitionFor = (engine: CombatEngine) => DEFINITIONS[engine.screen] ?? CAMP;

/** A card's place in the row, centered on the middle whatever the number of cards. */
const slotOf = (index: number, count: number) => index - (count - 1) / 2;

const STOP_MARKS: Record<StopKind, { icon: IconName; name: string }> = {
  skirmish: { icon: 'swords', name: 'Skirmish' },
  battle: { icon: 'swords', name: 'Battle' },
  elite: { icon: 'flagBanner', name: 'Elite' },
  event: { icon: 'eye', name: 'Event' },
  camp: { icon: 'campfire', name: 'Camp' },
  boss: { icon: 'skull', name: 'Boss' }
};
const ROMAN = ['I', 'II', 'III', 'IV'];

/**
 * The current act's map: stops passed are gold, the current one lit, and roads not yet chosen
 * are quiet dots. The act boss and the Camp after it are always known.
 * At the end of a run the current stop is where the party fell or turned back, or every stop is passed.
 */
export function pathMarks(engine: CombatEngine, end?: 'fell' | 'won' | 'left'): string {
  const act = Math.min(engine.act, FINAL_ACT);
  const reached = engine.path.filter((stop) => stop.act === act);
  const total = actStopCount(act);
  const opening = act === 1 ? 1 : 0;
  const bossAt = opening + ACTS[act - 1].forks;
  const at = end === 'won' ? total + 1 : reached.length;
  const marks: string[] = [];
  for (let i = 0; i < total; i++) {
    const known: StopKind | null = reached[i]?.kind ?? (i === 0 && opening ? 'skirmish' : i === bossAt ? 'boss' : i === bossAt + 1 ? 'camp' : null);
    const n = i + 1;
    const state = n < at ? 'done' : n === at ? (end === 'fell' ? 'fell' : end === 'left' ? 'left' : 'here') : '';
    const mark = known ? STOP_MARKS[known] : { icon: 'dot' as IconName, name: 'Unknown' };
    // Each mark names its stop on hover, in the game's own tooltip rather than the browser's.
    marks.push(`<i class="${state} ${known ?? 'unknown'}" style="--i:${i}">${iconSvg(mark.icon, { size: known === 'boss' ? ICON_MD : ICON_SM })}<b class="mark-tip" aria-hidden="true">${mark.name}</b></i>`);
  }
  const label = end === 'won' ? `Act ${act}, every stop passed` : `Act ${act}, stop ${Math.max(1, reached.length)} of ${total}`;
  return `<div class="path-marks" role="img" aria-label="${label}"><span class="act-numeral" aria-hidden="true">${ROMAN[act - 1]}</span>${marks.join('')}</div>`;
}

function htmlToElement(html: string): Element {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild!;
}

function conditionText(h: Combatant) {
  if (h.currentHP <= 0) return 'Fallen';
  const stats = `Health ${h.currentHP}/${h.maxHP}\nSanity ${h.sanity}/${SANITY_MAX}`;
  if (h.virtue) return `${stats}\n${virtueById(h.virtue).name}`;
  if (h.affliction) return `${stats}\n${afflictionById(h.affliction).name}${h.sanity >= AFFLICTION_RELIEF ? ' (dormant)' : ''}`;
  return stats;
}

function partyStrip(engine: CombatEngine): string {
  return `<div class="shrine-party obj z">
    ${engine.heroes
      .map((h) => {
        const dead = h.currentHP <= 0;
        const tier = getEffectiveSanityTier(h);
        const condition = conditionText(h);
        return `<button type="button" class="shrine-hero ${dead ? 'fallen' : tier}">
          <img src="${h.portraitPath}" alt="${h.name}"/>
          <span class="bar"><i style="width:${pct(h)}%"></i><i class="recovery"></i></span>
          <span class="after" aria-hidden="true"></span>
          <span class="condition"><strong>${h.name}</strong>${highlightKeywords(condition)}</span>
        </button>`;
      })
      .join('')}
  </div>`;
}

function cardFace(offer: EventOffer) {
  if (offer.art?.startsWith('assets/cards/')) {
    return `<span class="offer-face" aria-hidden="true"><img src="${offer.art}" alt=""/></span>`;
  }
  const face = offer.art
    ? `<span class="offer-figure">${heroFigure(offer.art)}</span>`
    : `<span class="offer-seal">${iconSvg(offer.icon, { size: 84 })}</span>`;
  return `<span class="offer-face" aria-hidden="true">${face}</span>`;
}

function offerDetail(offer: EventOffer, outcome = false) {
  const text = outcome ? offer.outcome ?? offer.detail : offer.detail;
  return `<div class="detail-inner"><strong class="offer-name">${offer.title}</strong>${formatLines(text)}</div>`;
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
    const tier = getEffectiveSanityTier(h);
    el.className = `shrine-hero ${dead ? 'fallen' : tier}`;
    const fill = el.querySelector<HTMLElement>('.bar i:first-child');
    const rec = el.querySelector<HTMLElement>('.recovery');
    if (fill) fill.style.width = `${pct(h)}%`;
    if (rec) rec.style.width = '0%';
    el.querySelector('.after')?.replaceChildren();
    const cond = el.querySelector<HTMLElement>('.condition');
    if (cond) {
      const text = conditionText(h);
      cond.innerHTML = `<strong>${h.name}</strong>${highlightKeywords(text)}`;
    }
  });
}

export function createEventScreen(engine: CombatEngine, host: HTMLElement, battleBackdrop: () => string, openMenu: () => void) {
  let event = CAMP;
  let offers: EventOffer[] = [];
  let selected = 0;
  let skip = false;
  let scene = '';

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
    detail.style.setProperty('--slot', String(slotOf(index, offers.length)));
    detail.innerHTML = offerDetail(offer);
    if (animateDetail) {
      const inner = detail.firstElementChild;
      inner?.classList.add('swap');
    }
    const confirm = host.querySelector<HTMLButtonElement>('#s-confirm')!;
    confirm.textContent = skip ? event.continueLabel : offer.cta;
    confirm.disabled = !skip && !!offer.unavailable;
    host.querySelectorAll<HTMLElement>('.shrine-hero').forEach((portrait, i) => {
      const h = engine.heroes[i];
      const bar = portrait.querySelector<HTMLElement>('.recovery')!;
      const after = offer.unavailable
        ? { health: h.currentHP, sanity: h.sanity }
        : offer.changes?.find(c => c.hero === h) ?? conditionAfterOffer(engine.heroes, h, offer.id);
      const { health } = after;
      const steps = [
        health !== h.currentHP ? `<i class="health ${health < h.currentHP ? 'loss' : ''}">${h.currentHP} → ${health}</i>` : '',
        after.sanity !== h.sanity ? `<i class="sanity">${iconSvg('brain', { size: 13 })}${h.sanity} → ${after.sanity}</i>` : ''
      ];
      portrait.querySelector('.after')!.innerHTML = steps.join('');
      bar.style.width = `${100 * Math.max(0, health - h.currentHP) / h.maxHP}%`;
    });
  }

  function render() {
    const result = engine.choiceResult;
    const line = engine.speech;
    const quote = line ? `<div class="party-quote"><strong>${line.name}</strong> “${line.text}”</div>` : '';
    const chosen = offers.find((o) => o.id === engine.takenOffer);
    const summary = result && event.summarize && chosen
      ? `<div class="detail detail-result" style="--slot:0">${offerDetail(chosen, true)}</div>`
      : '';
    const existingCap = result ? host.querySelector<HTMLElement>('.screen.shrine .shrine-cap') : null;
    if (result && existingCap) {
      // Keep the party strip alive so Health bars fill into their recovery preview.
      syncPartyStrip(host, engine);
      const reduced = reducedMotion();
      const ghosts = reduced || !chosen
        ? ''
        : offers
            .map((o, i) =>
              o.id === chosen.id
                ? ''
                : `<div class="offer-out" style="--slot:${slotOf(i, offers.length)}" data-id="${o.id}" aria-hidden="true">${cardFace(o).replace('offer-face', 'offer-face-out')}</div>`
            )
            .join('');
      const chosenCard = chosen
        ? `<div class="offer-result" data-id="${chosen.id}" style="--slot:${slotOf(offers.indexOf(chosen), offers.length)}">${cardFace(chosen)}</div>`
        : '';
      existingCap.innerHTML = `
        <h2 class="heading-swap">${result}</h2>${quote}
        <div class="offer-row">${ghosts}${chosenCard}</div>
        ${summary}
        <button type="button" class="btn" id="s-go">${event.continueLabel}</button>`;
      if (ghosts) {
        window.setTimeout(() => {
          for (const g of existingCap.querySelectorAll('.offer-out')) g.remove();
        }, 200);
      }
      existingCap.querySelector('.btn')!.addEventListener('click', () => {
        sound.playConfirm();
        event.finish(engine);
      });
      return;
    }

    const cards = chosen
      ? `<div class="offer-result" data-id="${chosen.id}" style="--slot:${slotOf(offers.indexOf(chosen), offers.length)}">${cardFace(chosen)}</div>`
      : offers.map((o, i) => `<button type="button" class="offer" style="--i:${i}" data-id="${o.id}" aria-label="${o.title}" data-unavailable="${!!o.unavailable}">${cardFace(o)}</button>`).join('');
    host.innerHTML = `<div class="screen shrine">
      <div class="key" style="background-image:url(${scene})"></div>
      <div class="dark"></div>
      ${engine.screen === 'leader'
        ? '<button type="button" class="hub-tab screen-back" id="s-menu">‹ Menu</button>'
        : `<button type="button" class="ubtn screen-menu" id="s-menu" aria-label="Pause">${iconSvg('gear', { size: ICON_MD })}</button>`}
      ${partyStrip(engine)}
      <div class="shrine-cap obj z" data-many="${offers.length > 3 ? (offers.length > 5 ? 'wide' : 'five') : ''}">
        ${engine.screen === 'route' ? `<div class="road-head"><h2>${event.heading(engine)}</h2>${pathMarks(engine)}</div>` : `<h2>${result ?? event.heading(engine)}</h2>`}${quote}
        <div class="offer-row">${cards}</div>
        ${result
          ? `${summary}
             <button type="button" class="btn" id="s-go">${event.continueLabel}</button>`
          : `<div class="detail detail-in" id="offer-detail" role="tooltip" aria-live="polite"></div>
             <button type="button" class="btn" id="s-confirm" aria-describedby="offer-detail"></button>`}
      </div>
    </div>`;

    host.querySelector('#s-menu')!.addEventListener('click', () => {
      sound.unlock();
      sound.playModal();
      if (engine.screen === 'leader') engine.returnToTitle();
      else openMenu();
    });
    host.querySelector('.shrine-cap .btn')!.addEventListener('click', () => {
      sound.playConfirm();
      if (result || skip) event.finish(engine);
      else event.choose(engine, offers[selected].id);
    });
    if (result) return;

    const first = offers.findIndex((offer) => !offer.unavailable);
    skip = first < 0;
    select(skip ? 0 : first, false);
    host.querySelectorAll<HTMLButtonElement>('.offer').forEach((card, i) => {
      // A tap always inspects, even on the initial card. Only the named action commits.
      card.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse' && selected !== i) {
          // A keyboard ring on another card would suggest two different choices.
          if (document.activeElement instanceof HTMLElement && document.activeElement.matches('.offer')) {
            document.activeElement.blur();
          }
          sound.playTargetTick();
          select(i);
        }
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

  window.addEventListener('keydown', (e) => {
    if (!isPickScreen(engine.screen) || dialogOpen()) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter' || e.key === ' ') {
      // The same key must never continue through the outcome or cast in the next battle.
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat || (e.target instanceof Element && e.target.closest('.shrine-party'))) return;
      // The menu button answers for itself.
      if (e.target instanceof HTMLButtonElement && e.target.matches('#s-menu')) { e.target.click(); return; }
      host.querySelector<HTMLButtonElement>('.shrine-cap .btn')?.click();
      return;
    }
    if (engine.choiceResult) return;
    const action = actionFor(e.key);
    const step = e.key === 'ArrowRight' || action === 'next' ? 1 : e.key === 'ArrowLeft' || action === 'previous' ? -1 : 0;
    if (step) {
      e.preventDefault();
      const next = (selected + step + offers.length) % offers.length;
      sound.playCardSelect();
      select(next);
      host.querySelector<HTMLButtonElement>('.offer.sel')!.focus({ preventScroll: true });
    }
  });

  return {
    signature: () => `event:${engine.screen}:${engine.stopNumber}:${engine.choiceResult ?? ''}`,
    enter() {
      event = definitionFor(engine);
      if (!engine.choiceResult) {
        // Preserve the won battlefield and the original offers as the next battle loads.
        scene = event.backdrop ?? battleBackdrop();
        offers = event.offers(engine);
      }
      render();
    }
  };
}
