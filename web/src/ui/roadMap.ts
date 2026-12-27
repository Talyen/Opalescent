// The act's road, in order across one landscape. It shows only
// what the marks already say, the kind of each stop, and never who waits there.
import { ACT_LANDSCAPES } from '../content';
import { DEEPS } from '../deeps';
import { type CombatEngine, FINAL_ACT, type RouteKind } from '../engine';
import { type IconName, iconSvg } from '../icons';
import { actName } from '../numerals';
import { sound } from '../audio';
import { CLOSE, openDialog } from './dialogs';
import type { StopKind } from '../types';

export const STOP_MARKS: Record<StopKind, { icon: IconName; name: string }> = {
  skirmish: { icon: 'swords', name: 'Skirmish' },
  battle: { icon: 'swords', name: 'Battle' },
  elite: { icon: 'flagBanner', name: 'Elite' },
  event: { icon: 'eye', name: 'Event' },
  camp: { icon: 'campfire', name: 'Camp' },
  boss: { icon: 'skull', name: 'Boss' }
};
export const roadArt = (kind: RouteKind) => `assets/bg/road_${kind}.webp`;

/** Each stop of the act and what it can be: one kind once walked or fixed, two at a fork still to come. */
export function roadStops(engine: CombatEngine): { kinds: StopKind[]; state: 'done' | 'here' | '' }[] {
  const act = Math.min(engine.act, FINAL_ACT);
  const reached = engine.path.filter((stop) => stop.act === act);
  const opening = act === 1 ? 1 : 0;
  const bossAt = opening + engine.forks;
  return Array.from({ length: engine.actStops }, (_, i) => {
    const kinds: StopKind[] = reached[i] ? [reached[i].kind] : i === 0 && opening ? ['skirmish'] : i === bossAt ? ['boss'] : i > bossAt ? ['camp']
      : [...(engine.roads[engine.forksTaken + i - Math.max(reached.length, opening)] ?? [])];
    return { kinds, state: i + 1 < reached.length ? 'done' : i + 1 === reached.length ? 'here' : '' };
  });
}

export function openRoadMap(engine: CombatEngine) {
  const act = Math.min(engine.act, FINAL_ACT);
  const lair = engine.deep ? DEEPS[engine.deep].art : ACT_LANDSCAPES[act - 1][0];
  const said = { done: ', passed', here: ', the party is here', '': '' };
  sound.playModal();
  openDialog({
    label: `${actName(act)} Road`,
    html: `<section class="road-map z">
      <full-painting class="road-horizon" src="${lair}"></full-painting>
      <ol>${roadStops(engine).map(({ kinds, state }) => `<li class="${state}" aria-label="${kinds.map((kind) => STOP_MARKS[kind].name).join(' or ') || 'Unknown'}${said[state]}">${kinds.map((kind) =>
        `<span class="${kind}"><b>${iconSvg(STOP_MARKS[kind].icon, { size: kind === 'boss' ? 44 : 34 })}${STOP_MARKS[kind].name}</b></span>`).join('') || `<span class="unknown"><b>${iconSvg('dot', { size: 34 })}</b></span>`}</li>`).join('')}</ol>
      ${CLOSE}</section>`
  });
}
