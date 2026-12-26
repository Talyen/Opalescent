import { describe, expect, it } from 'vitest';
import { makeStartingParty } from './content';
import { LESSONS, type LessonId, lessonFor, lessonText, readLessons } from './lessons';

const at = (over = {}) => ({ heroes: makeStartingParty(), roundNumber: 1, fatigueRound: 5, ...over });

describe('first-run lessons', () => {
  it('teaches casting first, then inspecting, and never repeats a lesson', () => {
    const learned: LessonId[] = [];
    expect(lessonFor(at(), learned)).toBe('cast');
    learned.push('cast');
    expect(lessonFor(at(), learned)).toBe('inspect');
    learned.push('inspect');
    expect(lessonFor(at(), learned)).toBeNull();
  });

  it('points out the first Ultimate that can be used on another hero’s turn', () => {
    const [hero] = makeStartingParty();
    const moment = at({ interruptReadyHeroes: [hero] });
    expect(lessonFor(moment, ['cast'])).toBe('ready');
    expect(lessonText('ready', moment, false)).toContain(hero.name);
    expect(lessonFor(moment, ['cast', 'ready', 'inspect'])).toBeNull();
  });

  it('warns about long battles one round before they cost Sanity', () => {
    const learned: LessonId[] = ['cast', 'inspect'];
    expect(lessonFor(at({ roundNumber: 3 }), learned)).toBeNull();
    expect(lessonFor(at({ roundNumber: 4 }), learned)).toBe('fatigue');
    expect(lessonFor(at({ roundNumber: 6, fatigueRound: 7 }), learned)).toBe('fatigue');
    expect(lessonText('fatigue', at(), false)).toContain('from round 5');
  });

  it('explains Resolve when a hero is first Frayed, before the check', () => {
    const heroes = makeStartingParty();
    heroes[1].sanity = 5;
    expect(lessonFor(at({ heroes }), ['cast'])).toBe('frayed');
    expect(lessonText('frayed', at({ heroes }), false)).toContain(heroes[1].name);
    heroes[1].resolveState = 'afflicted';
    expect(lessonFor(at({ heroes }), ['cast', 'inspect'])).toBeNull();
  });

  it('skips players who fought before lessons existed and ignores damaged saves', () => {
    expect(readLessons(undefined, true)).toEqual(LESSONS);
    expect(readLessons(undefined, false)).toEqual([]);
    expect(readLessons(['cast', 'nonsense'], true)).toEqual(['cast']);
  });

  it('names the gesture the device has', () => {
    expect(lessonText('inspect', at(), true)).toMatch(/^Hold/);
    expect(lessonText('inspect', at(), false)).toMatch(/^Right-click/);
  });
});
