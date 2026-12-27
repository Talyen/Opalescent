import { OPENINGS } from '../achievements';
import { outcomes, resolveArt, type ResolveOutcome } from '../afflictions';
import { LANDSCAPES, STACKS, HABIT, type HeroId, makeEnemy, makeHero, ROSTER, STARTER_ROSTER } from '../content';
import { type Journal, PLACES } from '../discoveries';
import { ACT_BOSSES, ENEMIES, type EnemyKey, PACKS } from '../enemies';
import { ACTS } from '../engine';
import type { IconName } from '../icons';
import { actName } from '../numerals';
import { earnedChapters } from '../chronicles';
import { charmArt, CHARMS, SIGNATURE_WEAPONS, weaponGrowth } from '../progression';
import { EVENT_CURIOS, REWARDS, familyOf } from '../rewards';
import { TECHNIQUES } from '../techniques';
import type { Combatant, EventId } from '../types';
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
}

function locationName(path: string) {
  return path.split('bg_')[1].split('.')[0].split('_').map(cap).join(' ').replace('Widows', 'Widow’s');
}

export function catalog(journal: Journal, save?: import('../progression').SaveState) {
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
      { path: unit.portraitPath, name: `${name}, Portrait`, owner: id });
    entry.details.push(['Base attributes', `${unit.maxHP} Health, ${unit.speed} Speed`]);
    if (leaderTrait) entry.details.push([`Leader: ${leaderTrait.name}`, leaderTrait.description]);
    if (hero) for (const c of earnedChapters(hero, save)) entry.details.push([`Lv ${c.at}: ${c.title}`, c.text]);
    if (!hero) {
      entry.details.push(['Record', `Encountered ${journal.encounters[id] ?? 0}, defeated ${journal.defeats[id] ?? 0}`]);
      if (unit.targeting && HABIT[unit.targeting]) entry.details.push(['Habit', HABIT[unit.targeting]]);
    }
    for (const a of unit.abilities) {
      const ability = add(a.id, 'Abilities', a.name, `${name}, ${cap(a.kind)}`, source, id);
      entry.links.push(a.id);
      ability.links.push(id);
      ability.details.push(['Effect', a.description]);
      if (a.cooldownTurns) ability.details.push(['Cooldown', `${a.cooldownTurns} turns`]);
      ability.icon = a.kind === 'basic' ? 'swords' : 'skull';
      if (a.cardArt) ability.art.push({ path: a.cardArt, name: a.name, owner: a.id });
      if (a.kind === 'ultimate' && unit.ultimateArtPath) {
        ability.art.push({ path: unit.ultimateArtPath, name: `${a.name}, Cut-in`, owner: a.id, cutIn: true });
      }
    }
    if (hero) {
      const weapon = add(`weapon_${id}`, 'Equipment', SIGNATURE_WEAPONS[hero], `${name}’s signature weapon`, source, id);
      weapon.art.push({ path: `assets/cards/${weapon.id}.webp`, name: weapon.name, owner: weapon.id });
      weapon.details.push(...weaponGrowth(hero).map((g): [string, string] => [`Tier ${g.at}`, g.detail]));
      weapon.links.push(id);
      entry.links.push(weapon.id);
      for (const { gate, kind, name: form, lost, gained, description } of TECHNIQUES[hero]) {
        entry.details.push([`${gate}: ${form}`, `${lost} becomes ${gained}`]);
        entries.get(unit.abilities.find((a) => a.kind === kind)!.id)!.details.push([`${gate}: ${form}`, description]);
      }
    } else {
      entry.links.push(...(journal.sightings[id] ?? []).filter(path => LANDSCAPES.includes(path)));
    }
  }

  for (const id of ROSTER) {
    const hero = makeHero(id, 0);
    character(hero, hero.title, STARTER_ROSTER.includes(id) ? 'With you from the start' : `Summon ${hero.name}`, id);
  }
  for (const key of Object.keys(ENEMIES) as EnemyKey[]) {
    const enemy = makeEnemy(key, 0);
    const act = ACTS.findIndex(({ pool }, i) => {
      const { boss, attendants } = ACT_BOSSES[i];
      return [boss, ...attendants, ...PACKS[pool].flat()].some(k => k === key);
    }) + 1;
    character(enemy, `${actName(act)}, ${enemy.isBoss ? 'Boss' : enemy.title}`, `Encounter ${enemy.name} in ${actName(act)}`);
  }
  for (const outcome of outcomes) {
    const id = `resolve_${outcome.id}`;
    const entry = add(id, 'Resolve', outcome.name, outcome.kind, 'Experience this outcome at 0 Sanity');
    entry.art.push({ path: resolveArt(outcome.id), name: outcome.name, owner: id, outcome });
    entry.details.push(['Effect', outcome.desc], ['Resolve', outcome.subtitle]);
  }
  for (const charm of CHARMS) {
    if (charm.artId) continue;
    const entry = add(charm.id, 'Equipment', charm.name, 'Shared charm', 'Earn from a run or boss chest');
    entry.art.push({ path: charmArt(charm), name: charm.name, owner: charm.id });
    entry.details.push(['Effect', charm.detail]);
  }
  const opening = (id: string) => OPENINGS.find(({ opens }) => !('deep' in opens) && ('curio' in opens ? opens.curio : opens.event) === id);
  const family = (id: string): [string, string][] => {
    const f = familyOf(id);
    return f ? [[`${f.name} Resonance`, f.description]] : [];
  };
  for (const { curio, id } of REWARDS) {
    if (!curio) continue;
    const entry = add(curio.id, 'Curios', curio.name, 'Curio', opening(id) ? `${opening(id)!.how}, then claim from a curio offer` : 'Claim from a curio offer');
    entry.icon = REWARD_ICONS[id];
    entry.art.push({ path: offerArt(id), name: curio.name, owner: curio.id });
    entry.details.push(['Effect', curio.description], ...family(curio.id));
  }
  for (const id of Object.keys(EVENTS) as EventId[]) {
    const event = EVENTS[id];
    const entry = add(id, 'Events', event.heading, 'Event', opening(id) ? `${opening(id)!.how}, then visit an event on the road` : 'Visit an event on the road');
    entry.art.push({ path: eventArt(id), name: event.heading, owner: id });
    if (isStory(id)) {
      const hero = storyFor(id).hero;
      if (hero) {
        entry.links.push(hero);
        entry.source = `Travel with ${entries.get(hero)!.name} and visit an event`;
      }
    }
    const offer = event.offer();
    const other = event.other();
    entry.details.push([offer.title, offer.detail], [other.title, other.detail], ['Leave It Be', 'Nothing changes']);
    if (id in EVENT_CURIOS) {
      const curio = EVENT_CURIOS[id as keyof typeof EVENT_CURIOS];
      let reward = entries.get(curio.id);
      if (!reward) {
        reward = add(curio.id, 'Curios', curio.name, 'Curio', offer.title);
        reward.art.push({ path: `assets/cards/${curio.id}.webp`, name: curio.name, owner: curio.id });
        reward.details.push(['Effect', curio.description], ...family(curio.id));
      } else reward.source += ` or at ${event.heading}`;
      reward.links.push(id);
      entry.links.push(reward.id);
    }
  }
  const visits: Record<string, string> = {
    [PLACES.gate]: 'Choose a leader', [PLACES.camp]: 'Rest at a Camp', [PLACES.loft]: 'Visit Heroes',
    [PLACES.hall]: 'Visit Missions', [PLACES.archive]: 'Open Collections', [STACKS]: 'Fight in The Whispering Stacks'
  };
  for (const path of [...Object.values(PLACES), ...LANDSCAPES]) {
    const entry = add(path, 'Locations', locationName(path), path in visits && path !== STACKS ? 'Haven' : 'Battlefield',
      visits[path] ?? 'Fight on this landscape');
    entry.art.push({ path, name: entry.name, owner: path });
    for (const [id, paths] of Object.entries(journal.sightings)) {
      if (paths.includes(path) && entries.get(id)?.category === 'Enemies') entry.links.push(id);
    }
  }
  return entries;
}
