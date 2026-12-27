// Draws what an effect does as marks, amounts and keywords. The full sentence stays in the page for a screen reader.
// Copy is written once, in the wording Docs/Keywords.md sets out, and anything this cannot draw is shown as written.
import { type IconName, iconSvg } from '../icons';
import { extractKeywordIds, highlightKeywords, KEYWORDS, type KeywordId } from '../keywords';
import { GLYPHS } from './glyphs';

/** The same 24px floor as ICON_SM, which cannot be imported here without a cycle. */
const SIZE = 24;
const glyph = (id: KeywordId) => {
  const icon = GLYPHS[id];
  return icon ? iconSvg(icon, { size: SIZE, color: KEYWORDS[id].color }) : '';
};
/** Who it lands on when that is not whoever acts, or the one enemy they aim at. */
const who = (icon: IconName, side: 'ally' | 'foe') => `<i class="fx-who ${side}">${iconSvg(icon, { size: SIZE })}</i>`;
const SUBJECTS: readonly (readonly [RegExp, string])[] = [
  [/^(every hero|heroes|all heroes)\b/i, who('users', 'ally')],
  [/^(other heroes|others)\b/i, `<i class="fx-who ally">+</i>${who('users', 'ally')}`],
  [/^(a hero)\b/i, who('user', 'ally')],
  [/^leader\b/i, `<i class="fx-who">${iconSvg('crown', { size: SIZE, color: 'var(--gold-light)' })}</i>`],
  [/^(every enemy|all enemies|enemies)\b/i, who('users', 'foe')],
  [/^least steady hero\b/i, `${who('user', 'ally')}<i class="fx-who least">${glyph('sanity')}</i>`],
  [/^(they|target)\b/i, '']
];
const TO = '<i class="fx-to"></i>';
/** A keyword with a mark can stand by the mark alone, on every choice but the one in hand. */
const fx = (id: KeywordId | null, words: string) => `<span class="fx${id && GLYPHS[id] ? ' marked' : ''}"${id ? ` data-kw="${id}"` : ''}>${id ? glyph(id) : ''}${words}</span>`;
const word = (id: KeywordId) => highlightKeywords(KEYWORDS[id].label);

interface Drawing { parts: string[]; sign: string; last: boolean }
/** What each phrase draws, tried in order until the sentence is spent. A phrase that answers false cannot be drawn. */
const PHRASES: readonly (readonly [RegExp, (d: Drawing, m: RegExpMatchArray) => unknown])[] = [
  [/^(,\s*and|,|and)\s+(?!or\b)/i, () => true],
  [/^(Deal|deals|takes?|Call a|calls a)\b/i, (d) => { d.sign = ''; }],
  // What a burden takes away: a turn more on the hourglass, and Sanity struck out at the fire.
  [/^(Every )?Ultimate charges (\d+) turns? slower\b/i, (d, m) => d.parts.push(m[1] ? who('users', 'ally') : '', fx(null, `${iconSvg('hourglass', { size: SIZE, color: 'var(--foe-bright)' })}Ultimate takes ${m[2]} extra turn${m[2] === '1' ? '' : 's'}`))],
  [/^(?:(Nobody) restores|restores no) Sanity( at Camp)?/i, (d, m) =>
    d.parts.push(m[1] ? who('users', 'ally') : '', m[2] ? fx(null, iconSvg('campfire', { size: SIZE, color: 'var(--copper)' })) : '', `<span class="fx-no">${fx('sanity', word('sanity'))}</span>`)],
  [/^(gains?|restores?|grants?)\b/i, (d) => { d.sign = '+'; }],
  [/^(pay|loses?|drains?)\b/i, (d) => { d.sign = '−'; }],
  [/^Parry the next attack and counter with Bleed\b/i, (d) => d.parts.push(fx(null, `${iconSvg('swords', { size: SIZE })}Parry`), TO, fx('bleed', word('bleed')))],
  [/^Detonate all enemy ((?:Bleed|Burn|Poison)(?:(?:, | and )(?:Bleed|Burn|Poison))*)/i, (d, m) =>
    d.parts.push(fx('detonate', word('detonate')), ...extractKeywordIds(m[1]).map((id, _, all) => fx(id, all.length > 1 ? '' : word(id))))],
  [/^Detonate\b/i, (d) => d.parts.push(fx('detonate', word('detonate')))],
  [/^Leech(es)?\b/i, (d) => d.parts.push(fx('leech', word('leech')))],
  [/^(\d+) (more |less )?damage\b/i, (d, m) => d.parts.push(fx(null, `<span class="n">${m[2] === 'less ' ? '−' : '+'}${m[1]}</span> damage`))],
  [/^(\d+) Physical follow-up\b/i, (d, m) => d.parts.push(fx('follow-up', `<span class="n">${m[1]}</span> ${word('follow-up')}`))],
  [/^,?\s*or (\d+) if Frayed/i, (d, m) => d.last && d.parts.push(`<span class="fx fx-or"><span class="n">${d.sign}${m[1]}</span> ${highlightKeywords('Frayed')}</span>`)],
  [/^,?\s*or (\d+) against ([A-Z][a-z]+)/i, (d, m) => {
    const [id] = extractKeywordIds(m[2]);
    return id && d.last && d.parts.push(`<span class="fx fx-or"><span class="n">${m[1]}</span> against ${glyph(id)}${highlightKeywords(m[2])}</span>`);
  }],
  [/^(\d+%?) (more )?([A-Z][a-z]+)( damage)?/, (d, m) => {
    const [id] = extractKeywordIds(m[3]);
    return id && d.parts.push(fx(id, `<span class="n">${d.sign}${m[1]}</span> ${word(id)}`));
  }],
  [/^(Hasten|Delay) (them|enemies|the target|target)?\s*(\d+) steps?/i, (d, m) => {
    const id = m[1].toLowerCase() as KeywordId;
    return d.parts.push(fx(id, `${word(id)} <span class="n">${m[3]}</span>`), /enemies/i.test(m[2] ?? '') ? who('users', 'foe') : '');
  }],
  [/^(?:Ultimate charges|Charge) (\d+) turns?\b/i, (d, m) => d.parts.push(fx(null, `${iconSvg('hourglass', { size: SIZE, color: 'var(--gold-light)' })}Ultimate ready ${m[1]} turn${m[1] === '1' ? '' : 's'} sooner`))],
  [/^,?\s*once a round\b/i, (d) => d.parts.push('<span class="fx fx-or">once a round</span>')],
  [/^to all enemies\b/i, (d) => d.parts.push(who('users', 'foe'))],
  [/^(to|from) every hero\b/i, (d) => d.parts.push(who('users', 'ally'))]
];

/** One sentence as marks, or null when it says something marks cannot. */
function draw(sentence: string): string | null {
  let rest = sentence.trim();
  const named = rest.match(/^(?!Nobody)[A-Z][a-z]+(?= (?:loses|restores|gains)\b)/);
  const subject = SUBJECTS.find(([pattern]) => pattern.test(rest)) ?? (named && ([/^\S+/, `<span class="n">${named[0]}</span>`] as const));
  if (subject) rest = rest.replace(subject[0], '').trim();
  const drawing: Drawing = { parts: [], sign: '', last: false };
  while (rest) {
    const phrase = PHRASES.find(([pattern]) => pattern.test(rest));
    const found = phrase && rest.match(phrase[0]);
    if (!phrase || !found) return null;
    const before = drawing.parts.length;
    const result = phrase[1](drawing, found);
    if (result === false || result === undefined && drawing.parts.length === before && !/^(deal|take|call|gain|restore|grant|pay|lose|drain)/i.test(found[0])) return null;
    if (drawing.parts.length > before) drawing.last = true;
    rest = rest.slice(found[0].length).trimStart();
  }
  return drawing.parts.length ? `${subject?.[1] ?? ''}${drawing.parts.join('')}` : null;
}

/** A sentence no mark can carry keeps its words, with each keyword beside its mark. */
function written(line: string): string {
  const seen = new Set<KeywordId>();
  return highlightKeywords(line).replace(/<strong class="kw kw-([a-z-]+)/g, (tag, id: KeywordId) => {
    if (seen.has(id)) return tag;
    seen.add(id);
    return `${glyph(id)}${tag}`;
  });
}

/** One line of an effect: when it happens, then what it does. */
export function effectLine(line: string): string {
  const [, when = '', then] = line.match(/^(?:([^:]{2,60}): )?(.+)$/)!;
  const drawn = draw(then);
  const trigger = when && `<span class="trigger">${when.startsWith('Frayed') ? glyph('sanity') : ''}${highlightKeywords(when)}</span>${TO}`;
  return drawn
    ? `<div class="tip-line drawn"><span class="spoken">${line}</span><span aria-hidden="true">${trigger}${drawn}</span></div>`
    : `<div class="tip-line">${trigger ? `${trigger.replace(TO, `<span class="spoken">:</span>${TO}`)} ` : ''}${written(then)}</div>`;
}

/** What an ability loses and gains when it changes. A line both forms share is no part of the choice, so it stays unsaid. */
export function changedLines(before: string, after: string) {
  const [old, now] = [before.split('\n').filter(Boolean), after.split('\n')];
  return { lost: old.filter((line) => !now.includes(line)), gained: now.filter((line) => !old.includes(line)) };
}
export function changeHtml(before: string, after: string): string {
  const { lost, gained } = changedLines(before, after);
  const lines = (all: readonly string[], cls: string) => all.length ? `<span class="fx-lines ${cls}">${all.map(effectLine).join('')}</span>` : '';
  return `<span class="fx-change">${lines(lost, 'was')}<span class="fx-after">${lost.length ? '<i class="fx-to" role="img" aria-label="becomes"></i>' : '<i class="fx-becomes">+</i>'}${lines(gained, 'now')}</span></span>`;
}

/** What a hero is for, as a row of marks. */
export const roleMarks = (role: string) => `<span class="fx-row">${extractKeywordIds(role).map((id) => fx(id, word(id))).join('')}${role.startsWith('Parry') ? fx(null, `${iconSvg('swords', { size: SIZE })}Parry`) : ''}</span>`;
