// Pick 3: the same card row and centered outcome for every choice between battles.
import { sound } from '../../audio';
import {
  ACTS, actStopCount, ALTAR_COST, ALTAR_SANITY, BELL_COST, type CampChoice, type CombatEngine, type EventChoice, FINAL_ACT,
  getEffectiveSanityTier, healthAfterOffer, HEARTH_HEAL, FONT_SANITY, LANTERN_COST, lanternBearer, RECRUIT_HEAL,
  lightAfterOffer, type Offering, restoredLight, type RouteKind, sanityAfterOffer, SANITY_MAX,
  TORCH_FAILING, TORCH_GUTTERING, TORCH_MAX, TRAVEL_TORCH
} from '../../engine';
import { makeHero, type HeroId } from '../../content';
import { iconSvg, type IconName } from '../../icons';
import { formatLines, ICON_MD, ICON_SM, pct } from '../dom';
import { highlightKeywords } from '../../keywords';
import { CINDER_LENS_DESCRIPTION, CROWN_DESCRIPTION, rewardById, SALT_WARD_DESCRIPTION } from '../../rewards';
import { torchCopy } from '../combatantInfo';
import type { AppScreen, EventId, RewardId, StopKind } from '../../types';

interface EventOffer {
  id: Offering;
  icon: IconName;
  title: string;
  cta: string;
  art?: string;
  outcome?: string;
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

function lightChange(t: number) {
  return t === TORCH_MAX ? 'Torch is full' : `Torch ${t} → ${restoredLight(t)}`;
}

/** A hero offered as leader or recruit: their full figure, title, kit and leader trait at a glance. */
function heroOffer(id: HeroId, cta: string, showTrait = false): EventOffer {
  const hero = makeHero(id, 1);
  const [basic, skill, ult] = hero.abilities;
  const trait = showTrait && hero.leaderTrait ? `\n${hero.leaderTrait.name}: ${hero.leaderTrait.description}` : '';
  return {
    id, icon: 'swords', title: hero.name, cta, art: hero.spritePath,
    detail: `${hero.title}\nHealth ${hero.maxHP}\n${basic.name}, ${skill.name} and ${ult.name}${trait}`
  };
}

const LEADER: EventDefinition = {
  backdrop: 'assets/bg/bg_shrine.webp',
  heading: () => 'Choose a Leader',
  continueLabel: 'Descend',
  offers: (engine) => engine.heroOffers.map((id) => heroOffer(id, 'Lead', true)),
  choose: (engine, id) => engine.chooseHero(id as HeroId),
  finish: (engine) => engine.continueFromHero()
};

const RECRUIT: EventDefinition = {
  backdrop: null,
  heading: () => 'Recruit',
  continueLabel: 'Press On',
  offers: (engine) => engine.heroOffers.map((id) => {
    const offer = heroOffer(id, 'Recruit');
    return { ...offer, detail: `${offer.detail}\nThe party restores ${RECRUIT_HEAL} Health` };
  }),
  choose: (engine, id) => engine.chooseHero(id as HeroId),
  finish: (engine) => engine.continueFromHero()
};

const ROADS: Record<RouteKind, { icon: IconName; title: string; detail: string }> = {
  battle: { icon: 'swords', title: 'Battle', detail: 'A pack of the act\'s enemies\nSpoils restore the party' },
  elite: { icon: 'flagBanner', title: 'Elite', detail: 'A stronger pack\nClaim a curio' },
  event: { icon: 'eye', title: 'Event', detail: 'A choice with a cost' },
  camp: { icon: 'campfire', title: 'Camp', detail: 'Rest, or retreat from the run' }
};

const ROUTE: EventDefinition = {
  backdrop: null,
  heading: (engine) => `Act ${ROMAN[engine.act - 1]}`,
  continueLabel: 'Go',
  offers: (engine) => engine.routeOffers.map((kind) => ({
    id: kind, cta: 'Go', ...ROADS[kind],
    detail: `${ROADS[kind].detail}\nDim ${TRAVEL_TORCH} Torch on the way`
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

/** The outcome card for an offer that may also change the light. */
function recoveryOutcome(engine: CombatEngine, id: Offering) {
  const light = lightAfterOffer(engine.torchlight, id);
  const lines = light !== engine.torchlight ? [`Torch ${engine.torchlight} → ${light}`] : [];
  return [...lines, ...recoveryLines(engine, id)].join('\n') || undefined;
}

const CAMP: EventDefinition = {
  backdrop: 'assets/bg/bg_shrine.webp',
  heading: () => 'Camp',
  continueLabel: 'Press On',
  summarize: true,
  offers: (engine) => {
    const fullHealth = engine.heroes.every((h) => h.currentHP === h.maxHP);
    const brazierFull = engine.torchlight === TORCH_MAX && engine.heroes.every((h) =>
      h.currentHP <= 0 || (h.currentHP === h.maxHP && h.sanity === SANITY_MAX && h.resolveState !== 'afflicted')
    );
    const fallenHero = engine.heroes.some((h) => h.currentHP <= 0);
    const ahead = engine.currentStop.act === engine.act && engine.path[engine.path.length - 2]?.kind === 'boss'
      ? `Act ${ROMAN[engine.act]} lies ahead` : `Act ${ROMAN[engine.act - 1]} continues`;
    return [
      {
        id: 'brazier', icon: 'campfire', title: 'Kindle the Brazier', cta: 'Kindle',
        unavailable: brazierFull,
        detail: brazierFull
          ? 'Torch, Health and Sanity are full'
          : 'Gain 4 Torch\nLiving heroes restore 3 Sanity and 3 Health',
        outcome: recoveryOutcome(engine, 'brazier')
      },
      {
        id: 'rations',
        icon: 'bowlFood',
        title: 'Share Rations',
        cta: fallenHero ? 'Revive' : 'Rest',
        unavailable: fullHealth,
        detail: fullHealth ? 'All heroes have full Health' : fallenHero
          ? 'Revive fallen heroes at 45% Health\nOther heroes restore 40% Health'
          : 'Every hero restores 40% Health',
        outcome: recoveryOutcome(engine, 'rations')
      },
      {
        id: 'retreat', icon: 'door', title: 'Retreat', cta: 'Retreat',
        detail: `End the run here\n${ahead}`
      }
    ];
  },
  choose: (engine, id) => engine.chooseCamp(id as CampChoice),
  finish: (engine) => engine.continueFromCamp()
};

const EVENTS: Record<EventId, { heading: string; offer: (engine: CombatEngine) => EventOffer }> = {
  reliquary: {
    heading: 'The Reliquary',
    offer: () => ({
      id: 'shatter', icon: 'crown', title: 'Shatter the Reliquary', cta: 'Shatter',
      detail: `${CROWN_DESCRIPTION}\nLiving heroes lose 2 Sanity, down to 1`
    })
  },
  lantern: {
    heading: 'The Drowned Lantern',
    offer: (engine) => {
      const bearer = lanternBearer(engine.heroes);
      return {
        id: 'reach', icon: 'handGrabbing', title: 'Reach for the Lantern', cta: 'Reach',
        unavailable: engine.torchlight === TORCH_MAX,
        detail: engine.torchlight === TORCH_MAX
          ? 'Torch is full'
          : `${lightChange(engine.torchlight)}\n${bearer?.name ?? 'A hero'} loses ${LANTERN_COST} Health, down to 1`
      };
    }
  },
  font: {
    heading: 'The Still Font',
    offer: (engine) => {
      const after = lightAfterOffer(engine.torchlight, 'drink');
      return {
        id: 'drink', icon: 'drop', title: 'Drink from the Font', cta: 'Drink',
        detail: `Living heroes restore up to ${FONT_SANITY} Sanity\nTorch ${engine.torchlight} → ${after}`,
        outcome: recoveryOutcome(engine, 'drink') ?? 'Nothing changes'
      };
    }
  },
  hearth: {
    heading: 'The Ash Hearth',
    offer: (engine) => {
      const after = lightAfterOffer(engine.torchlight, 'warm');
      const lightLine = engine.torchlight === TORCH_MAX ? 'Torch is full' : `Torch ${engine.torchlight} → ${after}`;
      return {
        id: 'warm', icon: 'campfire', title: 'Warm by the Ash', cta: 'Warm',
        detail: `Living heroes restore up to ${HEARTH_HEAL} Health\n${lightLine}\nLiving heroes lose 2 Sanity, down to 1`,
        outcome: recoveryOutcome(engine, 'warm') ?? 'Nothing changes'
      };
    }
  },
  bell: {
    heading: 'The Cracked Bell',
    offer: () => ({
      id: 'ring', icon: 'shieldChevron', title: 'Ring the Bell', cta: 'Ring',
      detail: `${SALT_WARD_DESCRIPTION}\nLiving heroes lose ${BELL_COST} Health, down to 1`
    })
  },
  altar: {
    heading: 'The Mirror Altar',
    offer: (engine) => {
      const bearer = lanternBearer(engine.heroes);
      return {
        id: 'gaze', icon: 'eye', title: 'Gaze into Glass', cta: 'Gaze',
        detail: `Living heroes restore up to ${ALTAR_SANITY} Sanity\nAfflicted heroes recover\n${bearer?.name ?? 'A hero'} loses ${ALTAR_COST} Health, down to 1`,
        outcome: recoveryOutcome(engine, 'gaze') ?? 'Nothing changes'
      };
    }
  },
  cairn: {
    heading: 'The Iron Cairn',
    offer: (engine) => {
      const after = lightAfterOffer(engine.torchlight, 'vow');
      return {
        id: 'vow', icon: 'fire', title: 'Take the Vow', cta: 'Vow',
        detail: `${CINDER_LENS_DESCRIPTION}\nTorch ${engine.torchlight} → ${after}`
      };
    }
  }
};

const EVENT: EventDefinition = {
  backdrop: 'assets/bg/bg_shrine.webp',
  heading: (engine) => EVENTS[engine.eventId].heading,
  continueLabel: 'Press On',
  summarize: true,
  offers: (engine) => [
    { ...EVENTS[engine.eventId].offer(engine), art: `assets/cards/event_${engine.eventId}.webp` },
    { id: 'leave', icon: 'footprints', title: 'Leave It Be', cta: 'Leave', detail: 'Nothing changes' }
  ],
  choose: (engine, id) => engine.chooseEvent(id as EventChoice),
  finish: (engine) => engine.continueFromEvent()
};

const REWARD_ICONS: Record<RewardId, IconName> = {
  whetstone: 'hammer',
  bulwark: 'shieldChevron',
  ember: 'fire',
  veil: 'moon',
  thornwreath: 'leaf',
  hook: 'knife',
  knucklebone: 'bone',
  wick: 'sunHorizon',
  cinder_lens: 'fire',
  mirror_shard: 'sparkles',
  warden_seal: 'shield',
  salts: 'brain',
  dressing: 'firstAid',
  oil: 'flame'
};

function rewardOffers(engine: CombatEngine): EventOffer[] {
  return engine.rewardOffers.map((id) => {
    const r = rewardById(id);
    let detail = r.detail;
    let outcome: string | undefined;
    let unavailable = id === 'oil' && engine.torchlight === TORCH_MAX;
    if (id === 'oil') detail = lightChange(engine.torchlight);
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
      if (unavailable) detail = healing ? 'All heroes have full Health' : 'Living heroes have full Sanity';
      else if (healing && engine.heroes.every((h) => h.currentHP > 0)) detail = 'Every hero restores up to 5 Health';
      else if (!healing) {
        detail = 'Living heroes restore up to 4 Sanity';
        if (engine.heroes.some((h) => h.currentHP > 0 && h.resolveState === 'afflicted')) detail += '\nAfflicted heroes recover';
      }
      outcome = gains.join('\n') || detail;
    }
    return { id, icon: REWARD_ICONS[id], title: r.title, cta: r.curio ? 'Claim' : 'Loot', detail, outcome, unavailable };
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

function partyStrip(engine: CombatEngine): string {
  const t = engine.torchlight;
  const light = t < TORCH_FAILING ? 'fail' : t < TORCH_GUTTERING ? 'low' : '';
  return `<div class="shrine-party obj z">
    ${engine.heroes
      .map((h) => {
        const dead = h.currentHP <= 0;
        const tier = getEffectiveSanityTier(h);
        const condition = dead ? 'Fallen' : `Health ${h.currentHP}/${h.maxHP}\nSanity ${h.sanity}/${SANITY_MAX}`;
        return `<button type="button" class="shrine-hero ${dead ? 'fallen' : tier}">
          <img src="${h.portraitPath}" alt="${h.name}"/>
          <span class="bar"><i style="width:${pct(h)}%"></i><i class="recovery"></i></span>
          <span class="condition"><strong>${h.name}</strong>${highlightKeywords(condition)}</span>
        </button>`;
      })
      .join('')}
    <button type="button" class="shrine-flame ${light}" style="--t:${(t / TORCH_MAX).toFixed(2)}" aria-label="Torch">
      <span class="flame-ghost" aria-hidden="true">${iconSvg('flame', { size: ICON_MD })}</span>
      <span class="flame-ic">${iconSvg('flame', { size: ICON_MD })}</span>
      <span class="condition"><strong>Torch ${t} / ${TORCH_MAX}</strong>${torchCopy(t).name}</span>
    </button>
    ${pathMarks(engine)}
  </div>`;
}

function cardFace(offer: EventOffer) {
  if (offer.art?.startsWith('assets/cards/')) {
    return `<span class="offer-face" aria-hidden="true"><img src="${offer.art}" alt=""/></span>`;
  }
  const face = offer.art
    ? `<span class="offer-figure"><img src="${offer.art}" alt=""/></span>`
    : `<span class="offer-seal"><span class="finials"></span>${iconSvg(offer.icon, { size: 84 })}</span>`;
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
    const cond = el.querySelector<HTMLElement>('.condition');
    if (cond) {
      const text = dead ? 'Fallen' : `Health ${h.currentHP}/${h.maxHP}\nSanity ${h.sanity}/${SANITY_MAX}`;
      cond.innerHTML = `<strong>${h.name}</strong>${highlightKeywords(text)}`;
    }
  });
  const flame = host.querySelector<HTMLElement>('.shrine-flame');
  if (flame) {
    const prevT = parseFloat(flame.style.getPropertyValue('--t') || '0');
    const t = engine.torchlight;
    const nextT = t / TORCH_MAX;
    flame.style.setProperty('--t', nextT.toFixed(2));
    flame.classList.remove('gain', 'flinch', 'flare');
    flame.classList.toggle('low', t >= TORCH_FAILING && t < TORCH_GUTTERING);
    flame.classList.toggle('fail', t < TORCH_FAILING);
    if (Math.abs(nextT - prevT) > 0.001) {
      void flame.offsetWidth;
      flame.classList.add(nextT > prevT ? 'flare' : 'flinch');
    }
    const cond = flame.querySelector<HTMLElement>('.condition');
    if (cond) cond.innerHTML = `<strong>Torch ${t} / ${TORCH_MAX}</strong>${torchCopy(t).name}`;
  }
}

export function createEventScreen(engine: CombatEngine, host: HTMLElement, battleBackdrop: () => string) {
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
    // Like the pale Health segments, the flame previews the light the offer would restore.
    const flame = host.querySelector<HTMLElement>('.shrine-flame');
    if (flame) {
      const after = lightAfterOffer(engine.torchlight, offer.id);
      flame.style.setProperty('--t-next', (after / TORCH_MAX).toFixed(2));
      flame.classList.toggle('gain', after > engine.torchlight);
    }
    host.querySelectorAll<HTMLElement>('.shrine-hero').forEach((portrait, i) => {
      const h = engine.heroes[i];
      const bar = portrait.querySelector<HTMLElement>('.recovery')!;
      bar.style.width = `${100 * (healthAfterOffer(h, offer.id) - h.currentHP) / h.maxHP}%`;
    });
  }

  function render() {
    const result = engine.choiceResult;
    const chosen = offers.find((o) => o.id === engine.takenOffer);
    const summary = result && event.summarize && chosen
      ? `<div class="detail detail-result" style="--slot:0">${offerDetail(chosen, true)}</div>`
      : '';
    const existingCap = result ? host.querySelector<HTMLElement>('.screen.shrine .shrine-cap') : null;
    if (result && existingCap) {
      // Keep the party strip alive so Health bars fill into their recovery preview and the flame flares.
      syncPartyStrip(host, engine);
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
        <h2 class="heading-swap">${result}</h2>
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
      ${partyStrip(engine)}
      <div class="shrine-cap obj z" data-many="${offers.length > 3 ? (offers.length > 5 ? 'wide' : 'five') : ''}">
        <h2>${result ?? event.heading(engine)}</h2>
        <div class="offer-row">${cards}</div>
        ${result
          ? `${summary}
             <button type="button" class="btn" id="s-go">${event.continueLabel}</button>`
          : `<div class="detail detail-in" id="offer-detail" role="tooltip" aria-live="polite"></div>
             <button type="button" class="btn" id="s-confirm" aria-describedby="offer-detail"></button>`}
      </div>
    </div>`;

    host.querySelector('.btn')!.addEventListener('click', () => {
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
    if (!isPickScreen(engine.screen)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.toLowerCase() === 't') {
      const flame = host.querySelector<HTMLButtonElement>('.shrine-flame')!;
      if (!e.repeat) {
        if (document.activeElement === flame) flame.blur();
        else flame.focus();
      }
      return;
    }
    if (e.key === 'Escape' && e.target instanceof HTMLElement) e.target.blur();
    if (e.key === 'Enter' || e.key === ' ') {
      // The same key must never continue through the outcome or cast in the next battle.
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat || (e.target instanceof Element && e.target.closest('.shrine-party'))) return;
      host.querySelector<HTMLButtonElement>('.shrine-cap .btn')?.click();
      return;
    }
    if (engine.choiceResult) return;
    const key = e.key.toLowerCase();
    const step = key === 'arrowright' || key === 'd' ? 1 : key === 'arrowleft' || key === 'a' ? -1 : 0;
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
