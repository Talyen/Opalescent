// How to Play: the rules in the order a player meets them, then every keyword in use.
// Explains rules and habits only. Never what an enemy is about to do.
import { AFFLICTION_RELIEF, FATIGUE_ROUND, SANITY_LUCID, SANITY_MAX } from '../engine';
import { KEYWORDS, type KeywordId } from '../keywords';
import { resolveArt } from '../afflictions';
import { makeEnemy, makeHero } from '../content';
import { type IconName, iconSvg } from '../icons';
import { formatLines } from './dom';
import { resourceIcon } from './resources';
import { roadArt } from './screens/event';

const face = (src: string, cls = '') => `<img class="${cls}" src="${src}" alt="" draggable="false"/>`;
const [first, second, third] = (['hero_duelist', 'hero_crimson', 'hero_bodyguard'] as const).map((id) => makeHero(id, 0));
const foe = makeEnemy('wolf', 0).portraitPath;
const cards = first.abilities.map((a) => a.cardArt);
const mark = (icon: IconName, tone: string) => iconSvg(icon, { size: 46, color: `var(--${tone})` });

/** Each topic opens with the pieces it is about, as they look in the game. The words say only what the picture cannot. */
const TOPICS: readonly { title: string; show: () => string; text: string }[] = [
  { title: 'The Run', show: () => [first, second, third].map((h) => face(h.portraitPath)).join(''), text: 'Lead one hero and recruit two more along the way\nClear three acts, each ending in a boss\nEvery stop is saved, so you can leave at any time' },
  { title: 'Turns', show: () => face(first.portraitPath, 'now') + face(foe, 'foe') + face(second.portraitPath), text: 'Portraits at the top act from left to right\nFaster combatants act first' },
  { title: 'Abilities', show: () => `${face(cards[0], 'round now')}${face(cards[1], 'round')}<span class="round cooling">${face(cards[2])}${face(cards[2])}</span>`, text: 'Choose an ability, then press it again to use it\nColor rises in a Skill or Ultimate as it recharges\nAuto plays your turns until you choose for yourself' },
  { title: 'Enemies', show: () => face(foe, 'foe large'), text: 'Right-click an enemy, or hold on touch, to read its abilities and habits\nWhat it will do next is never shown' },
  { title: 'Sanity', show: () => face(resolveArt('stalwart'), 'tall') + face(resolveArt('terrified'), 'tall'), text: `Heroes hold up to ${SANITY_MAX} Sanity and are Frayed below ${SANITY_LUCID}\nAt 0, Resolve brings a Virtue or an Affliction\nAn Affliction eases at ${AFFLICTION_RELIEF} Sanity` },
  { title: 'Long Battles', show: () => mark('hourglass', 'gold-light') + mark('brain', 'kw-sanity'), text: `Every hero loses 1 Sanity each round from round ${FATIGUE_ROUND}` },
  { title: 'Between Battles', show: () => (['elite', 'camp'] as const).map((road) => face(roadArt(road), 'wide')).join(''), text: 'Each fork offers a choice of road\nElites are harder and guard a curio, which changes the rules for the whole run\nCamps restore the party or let you retreat with what you have earned' },
  { title: 'Between Runs', show: () => (['xp', 'ingots', 'crests', 'opals'] as const).map((key) => resourceIcon(key, 46)).join(''), text: 'Every run earns something, even a defeat\nTomes raise levels, Ingots raise weapons and Crests raise Ranks\nGoals and act bosses earn Opals, which summon heroes' },
  { title: 'Embers', show: () => mark('campfire', 'flame'), text: 'Embers bring a run’s Ingots and Crests home, and return with time\nAn act you fall in uses none, and Tomes never need them\nWith none left you can still play as much as you like' }
];

/** The mark each keyword wears over a combatant, so it is known when it appears in battle. */
const GLYPHS: Partial<Record<KeywordId, IconName>> = {
  block: 'shield', armor: 'shieldChevron', sanity: 'brain', forge: 'hammer', thorns: 'cactus', bleed: 'drop', burn: 'flame', poison: 'flask', freeze: 'snowflake', stun: 'spiral'
};

/** Keywords a player can meet today. The rest of the registry waits on mechanics that are not in the game. */
export const GLOSSARY: readonly KeywordId[] = [
  'health', 'block', 'armor', 'dodge', 'sanity', 'physical', 'holy', 'nature', 'forge', 'thorns', 'leech',
  'bleed', 'burn', 'poison', 'freeze', 'stun'
];

export function guideHtml(): string {
  return `${TOPICS.map(({ title, show, text }) => `<section class="guide-topic"><div class="guide-show" aria-hidden="true">${show()}</div><div><h4>${title}</h4>${formatLines(text)}</div></section>`).join('')}
    <h3 class="sheet-group">Keywords</h3>
    <dl class="guide-words">${GLOSSARY.map((id) => {
      const { label, description, color } = KEYWORDS[id];
      const glyph = GLYPHS[id];
      return `<div><dt class="kw kw-${id}" style="--kw:${color}"><span>${glyph ? iconSvg(glyph, { size: 28, color }) : ''}</span>${label}</dt><dd>${formatLines(description)}</dd></div>`;
    }).join('')}</dl>`;
}
