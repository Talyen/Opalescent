// Where the small opal dot stands. It means one thing: there is something here for you now. It leads from the menu to
// the page, the hero and the tab, and goes once the player has looked. Only the party last led out is followed, so a
// roster of fifty never lights up at once.
import type { HeroId } from './content';
import {
  canLevel, canRank, canUpgradeWeapon, CHARM_LEVEL, heroLevel, heroRank, PULL_COST, type SaveState, techniqueOpen, weaponChoiceOpen, weaponTier
} from './progression';
import { STEPS, reached } from './claims';
import { TECHNIQUES } from './techniques';

export type HeroSection = 'level' | 'weapon' | 'charm' | 'skills' | 'rank';
const SECTIONS: readonly HeroSection[] = ['level', 'weapon', 'charm', 'skills', 'rank'];

/** The heroes a player is raising: the last party led out, or the first hero owned. */
export function company(save: SaveState): HeroId[] {
  const last = save.runs.find((r) => !r.daily)?.party ?? [];
  const party = last.filter((id) => save.ownedHeroes.includes(id));
  return party.length ? party : save.ownedHeroes.slice(0, 1);
}

/** Before the first battle, playing is the only thing worth pointing at. */
const settled = (save: SaveState) => reached(save, `step:${STEPS[0].id}`);

/** What stands behind each dot of a hero's page. A new step has a new name, so a dot seen once can return for the next. */
function sectionNews(save: SaveState, id: HeroId): Record<HeroSection, string[]> {
  const mine = settled(save) && company(save).includes(id);
  const charmless = !save.equippedCharms[id] && heroLevel(save, id) >= CHARM_LEVEL;
  return {
    level: mine && canLevel(save, id) ? [`level:${id}:${heroLevel(save, id)}`] : [],
    weapon: mine ? [
      ...(canUpgradeWeapon(save, id) ? [`weapon:${id}:${weaponTier(save, id)}`] : []),
      ...(['passive', 'start'] as const).filter((slot) => weaponChoiceOpen(save, id, slot)).map((slot) => `edge:${id}:${slot}`)
    ] : [],
    rank: mine && canRank(save, id) ? [`rank:${id}:${heroRank(save, id)}`] : [],
    charm: mine && charmless ? save.ownedCharms.filter((c) => !Object.values(save.equippedCharms).includes(c)).map((c) => `charm:${c}`) : [],
    skills: mine ? TECHNIQUES[id].filter((t) => techniqueOpen(save, id, t)).map((t) => `form:${id}:${t.kind}`) : []
  };
}

const unseen = (save: SaveState, keys: readonly string[]) => keys.some((key) => !save.seen.includes(key));
const look = (save: SaveState, keys: readonly string[]) => {
  const fresh = keys.filter((key) => !save.seen.includes(key));
  save.seen.push(...fresh);
  return fresh.length > 0;
};

export const sectionDot = (save: SaveState, id: HeroId, section: HeroSection) => unseen(save, sectionNews(save, id)[section]);
/** A hero who has just joined, until they are met on their page. */
export const isNewHero = (save: SaveState, id: HeroId) => save.ownedHeroes.includes(id) && unseen(save, [`hero:${id}`]);
export const heroDot = (save: SaveState, id: HeroId) => isNewHero(save, id) || SECTIONS.some((section) => sectionDot(save, id, section));

export const menuDots = (save: SaveState) => ({
  roster: save.ownedHeroes.some((id) => heroDot(save, id)),
  banner: settled(save) && save.opals >= PULL_COST && unseen(save, ['summon']),
  goals: save.claims.ready.length > 0
});

/** The player has looked. Each returns whether that put out a dot. */
export const lookAtHero = (save: SaveState, id: HeroId, section: HeroSection) =>
  look(save, [...(save.ownedHeroes.includes(id) ? [`hero:${id}`] : []), ...sectionNews(save, id)[section]]);
export const lookAtSummon = (save: SaveState) => save.opals >= PULL_COST && settled(save) && look(save, ['summon']);

/** Reads what has been seen. A save from before dots has met its heroes, charms and forms already. */
export function readSeen(raw: unknown, save: Pick<SaveState, 'ownedHeroes' | 'ownedCharms'>): string[] {
  if (Array.isArray(raw)) return [...new Set(raw.filter((key): key is string => typeof key === 'string'))];
  return [...save.ownedHeroes.map((id) => `hero:${id}`), ...save.ownedCharms.map((id) => `charm:${id}`)];
}
