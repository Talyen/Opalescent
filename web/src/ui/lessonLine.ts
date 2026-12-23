// The first-run lesson beneath the turn ribbon. It lasts for one hero turn and leaves once that turn is played.
import { LESSONS, type LessonId, lessonFor, lessonText } from '../lessons';
import type { SaveState } from '../progression';
import type { UiContext } from './context';
import { el, formatLines } from './dom';

export function createLessonLine({ engine }: UiContext, save: SaveState, learn: () => void) {
  const line = el('div', 'lesson obj z');
  line.setAttribute('role', 'status');
  let shown: LessonId | null = null;
  let turn = '';

  const finish = (id: LessonId) => {
    if (!save.lessons.includes(id)) {
      save.lessons.push(id);
      learn();
    }
    if (shown === id) shown = null;
  };

  function render(blocked: boolean, enemyProfile: boolean) {
    if (enemyProfile) finish('inspect');
    if (engine.isPlayerTurn) {
      const now = `${engine.roundNumber}:${engine.activeUnitId}`;
      if (now !== turn) {
        // The turn that carried a lesson is over.
        if (shown) finish(shown);
        turn = now;
        shown = save.lessons.length < LESSONS.length ? lessonFor(engine, save.lessons) : null;
        line.dataset.lesson = shown ?? '';
        if (shown) line.innerHTML = formatLines(lessonText(shown, engine, matchMedia('(hover: none)').matches));
      }
    } else if (shown && engine.isBusy) finish(shown);
    line.classList.toggle('on', !!shown && !blocked && engine.isPlayerTurn);
  }

  return { el: line, render, reset: () => { shown = null; turn = ''; } };
}
