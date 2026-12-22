// How to Play: the rules in the order a player meets them, then every keyword in use.
// Explains rules and habits only. Never what an enemy is about to do.
import { AFFLICTION_RELIEF, FATIGUE_ROUND, SANITY_LUCID, SANITY_MAX } from '../engine';
import { KEYWORDS, type KeywordId } from '../keywords';
import { formatLines } from './dom';

const TOPICS: readonly { title: string; text: string }[] = [
  { title: 'The Run', text: 'Choose a leader, then recruit two more heroes along the way\nClear three acts, each ending in a boss\nThe game saves at every stop, so you can leave at any time' },
  { title: 'Turns', text: 'Faster combatants act first\nPortraits at the top show who acts next' },
  { title: 'Abilities', text: 'Choose an ability, then press it again to use it\nSkills and Ultimates recharge over your turns\nUltimates need time to charge before their first use\nAuto plays your turns until you choose for yourself' },
  { title: 'Enemies', text: 'Right-click an enemy, or hold on touch, to read its abilities and habits\nWhat it will do next is never shown' },
  { title: 'Sanity', text: `Heroes hold up to ${SANITY_MAX} Sanity and are Frayed below ${SANITY_LUCID}\nAt 0, Resolve brings a Virtue or an Affliction\nAn Affliction eases at ${AFFLICTION_RELIEF} Sanity` },
  { title: 'Long Battles', text: `Every hero loses 1 Sanity each round from round ${FATIGUE_ROUND}` },
  { title: 'Between Battles', text: 'Each fork offers a choice of road\nElites are harder and guard a curio, which changes the rules for the whole run\nCamps restore the party or let you retreat with what you have earned' },
  { title: 'Between Runs', text: 'Every run earns XP and Materials, even a defeat\nSpend XP on levels and Materials on weapons\nGoals and act bosses earn Opals, which summon heroes' }
];

/** Keywords a player can meet today. The rest of the registry waits on mechanics that are not in the game. */
export const GLOSSARY: readonly KeywordId[] = [
  'health', 'block', 'armor', 'dodge', 'sanity', 'physical', 'holy', 'nature', 'forge', 'thorns', 'leech',
  'bleed', 'burn', 'poison', 'freeze', 'stun'
];

export function guideHtml(): string {
  return `${TOPICS.map(({ title, text }) => `<section class="guide-topic"><h4>${title}</h4>${formatLines(text)}</section>`).join('')}
    <h3 class="sheet-group">Keywords</h3>
    <dl class="guide-words">${GLOSSARY.map((id) => {
      const { label, description, color } = KEYWORDS[id];
      return `<div><dt class="kw kw-${id}" style="--kw:${color}">${label}</dt><dd>${formatLines(description)}</dd></div>`;
    }).join('')}</dl>`;
}
