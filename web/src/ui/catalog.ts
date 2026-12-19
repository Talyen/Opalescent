import { outcomes, resolveArt, type ResolveOutcome } from '../afflictions';
import { BATTLE_BACKGROUNDS, HABIT, type HeroId, makeEnemy, makeHero, ROSTER, STARTER_ROSTER } from '../content';
import { type Journal, shrine } from '../discoveries';
import { ACT_BOSSES, ENEMIES, type EnemyKey, PACKS } from '../enemies';
import { ACTS } from '../engine';
import type { IconName } from '../icons';
import { CHARMS, HERO_MILESTONES, SIGNATURE_WEAPONS } from '../progression';
import { EVENT_CURIOS, REWARDS } from '../rewards';
import type { Combatant } from '../types';
import { cap } from './dom';
import { isStory, storyFor } from '../stories';
import { eventArt, EVENTS, offerArt, REWARD_ICONS } from './screens/event';

export const categories = ['Heroes', 'Enemies', 'Abilities', 'Equipment', 'Curios', 'Resolve', 'Events', 'Locations'] as const;
export type Category = typeof categories[number];
export interface Art {
  path: string;
  name: string;
  owner: string;
  cutIn?: boolean;
  outcome?: ResolveOutcome;
}
export interface Entry {
  id: string;
  unlock: string;
  category: Category;
  name: string;
  subtitle: string;
  source: string;
  details: [string, string][];
  links: string[];
  art: Art[];
  icon?: IconName;
  illustration?: Art;
}

function locationName(path: string) {
  return path.split('bg_')[1].split('.')[0].split('_').map(cap).join(' ').replace('Widows', 'Widow’s');
}

export function catalog(journal: Journal) {
  const entries = new Map<string, Entry>();
  function add(id: string, category: Category, name: string, subtitle: string, source: string, unlock = id) {
    const entry: Entry = { id, unlock, category, name, subtitle, source, links: [], details: [], art: [] };
    entries.set(id, entry);
    return entry;
  }

  function character(unit: Combatant, group: string, source: string, hero?: HeroId) {
    const { id, name, leaderTrait } = unit;
    const entry = add(id, hero ? 'Heroes' : 'Enemies', name, group, source);
    entry.art.push({ path: unit.spritePath, name, owner: id },
      { path: unit.portraitPath, name: `${name} — Portrait`, owner: id });
    entry.details.push(['Base attributes', `${unit.maxHP} Health   —   ${unit.speed} Speed`]);
    if (leaderTrait) entry.details.push([`Leader — ${leaderTrait.name}`, leaderTrait.description]);
    if (!hero) {
      entry.details.push(['Record', `Encountered ${journal.encounters[id] ?? 0}   —   Defeated ${journal.defeats[id] ?? 0}`]);
      if (unit.targeting && HABIT[unit.targeting]) entry.details.push(['Habit', HABIT[unit.targeting]]);
    }
    for (const a of unit.abilities) {
      const ability = add(a.id, 'Abilities', a.name, `${name} — ${cap(a.kind)}`, source, id);
      entry.links.push(a.id);
      ability.links.push(id);
      ability.details.push(['Effect', a.description]);
      if (a.cooldownTurns) ability.details.push(['Cooldown', `${a.cooldownTurns} turns`]);
      ability.icon = a.kind === 'basic' ? 'swords' : 'skull';
      if (a.cardArt) ability.art.push({ path: a.cardArt, name: a.name, owner: a.id });
      if (a.kind === 'ultimate' && unit.ultimateArtPath) {
        ability.art.push({ path: unit.ultimateArtPath, name: `${a.name} — Cut-in`, owner: a.id, cutIn: true });
      }
    }
    if (hero) {
      const weapon = add(`weapon_${id}`, 'Equipment', SIGNATURE_WEAPONS[hero], `Signature weapon — ${name}`, source, id);
      weapon.art.push({ path: `assets/cards/${weapon.id}.webp`, name: weapon.name, owner: weapon.id });
      weapon.details.push(['Tier 1', 'Health +1'], ['Tier 2', 'Battle Start: Gain 1 Block'], ['Tier 3', 'Battle Start: Gain 1 Armor']);
      weapon.links.push(id);
      entry.links.push(weapon.id);
      for (const m of HERO_MILESTONES[hero]) {
        const line: [string, string] = [`${m.gate} — ${m.name}`, m.detail];
        entry.details.push(line);
        for (const a of unit.abilities) {
          if (m.detail.startsWith(a.name)) entries.get(a.id)!.details.push(line);
        }
      }
    } else {
      entry.links.push(...(journal.sightings[id] ?? []).filter(path => BATTLE_BACKGROUNDS.includes(path)));
    }
  }

  for (const id of ROSTER) {
    const hero = makeHero(id, 0);
    character(hero, hero.title, STARTER_ROSTER.includes(id) ? 'Starting roster' : `Recruit ${hero.name} from the Banner`, id);
  }
  for (const key of Object.keys(ENEMIES) as EnemyKey[]) {
    const enemy = makeEnemy(key, 0);
    const act = ACTS.findIndex(({ pool }, i) => {
      const { boss, attendants } = ACT_BOSSES[i];
      return [boss, ...attendants, ...PACKS[pool].flat()].some(k => k === key);
    }) + 1;
    character(enemy, `Act ${act} — ${enemy.isBoss ? 'Boss' : enemy.title}`, `Encounter ${enemy.name} in Act ${act}`);
  }
  for (const outcome of outcomes) {
    const id = `resolve_${outcome.id}`;
    const entry = add(id, 'Resolve', outcome.name, outcome.kind, 'Experience this outcome at 0 Sanity');
    entry.art.push({ path: resolveArt(outcome.id), name: outcome.name, owner: id, outcome });
    entry.details.push(['Effect', outcome.desc], ['Resolve', outcome.subtitle]);
  }
  for (const charm of CHARMS) {
    const entry = add(charm.id, 'Equipment', charm.name, 'Shared charm', 'Earn from a descent or boss chest');
    entry.art.push({ path: `assets/cards/${charm.id}.webp`, name: charm.name, owner: charm.id });
    entry.details.push(['Effect', charm.detail]);
  }
  for (const { curio, id } of REWARDS) {
    if (!curio) continue;
    const entry = add(curio.id, 'Curios', curio.name, 'Curio', 'Claim from a curio offer');
    entry.icon = REWARD_ICONS[id];
    entry.art.push({ path: offerArt(id), name: curio.name, owner: curio.id });
    entry.details.push(['Effect', curio.description]);
  }
  for (const [id, event] of Object.entries(EVENTS)) {
    const entry = add(id, 'Events', event.heading, 'Event', 'Visit an event on the road');
    if (isStory(id)) {
      // The painting already has a home in the gallery. Reuse it on the event page only.
      const hero = storyFor(id).hero;
      entry.illustration = { path: eventArt(id), name: event.heading, owner: id };
      if (hero) {
        entry.links.push(hero);
        entry.source = `Travel with ${entries.get(hero)!.name} and visit an event`;
      }
    } else entry.art.push({ path: `assets/cards/event_${id}.webp`, name: event.heading, owner: id });
    const offer = event.offer();
    entry.details.push([offer.title, offer.detail], ['Leave It Be', 'Nothing changes']);
    if (id in EVENT_CURIOS) {
      const curio = EVENT_CURIOS[id as keyof typeof EVENT_CURIOS];
      let reward = entries.get(curio.id);
      if (!reward) {
        reward = add(curio.id, 'Curios', curio.name, 'Curio', offer.title);
        reward.art.push({ path: `assets/cards/${curio.id}.webp`, name: curio.name, owner: curio.id });
        reward.details.push(['Effect', curio.description]);
      } else reward.source += ` or at ${event.heading}`;
      reward.links.push(id);
      entry.links.push(reward.id);
    }
  }
  for (const path of [shrine, ...BATTLE_BACKGROUNDS]) {
    const entry = add(path, 'Locations', locationName(path), path === shrine ? 'Sanctuary' : 'Battlefield',
      path === shrine ? 'Visit the Hub or choose a leader' : 'Fight on this landscape');
    entry.art.push({ path, name: entry.name, owner: path });
    for (const [id, paths] of Object.entries(journal.sightings)) {
      if (paths.includes(path) && entries.get(id)?.category === 'Enemies') entry.links.push(id);
    }
  }
  return entries;
}
