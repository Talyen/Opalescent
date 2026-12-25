import { expect, it } from 'vitest';
import { drawWeighted, seededRng } from './rng';

it('draws by weight, one roll and one item at a time', () => {
  const weights: Record<string, number> = { battle: 3, elite: 1, camp: 0 };
  const at = (roll: number) => drawWeighted(Object.keys(weights), (kind) => weights[kind], () => roll);
  expect([at(0), at(0.74), at(0.75), at(0.999)]).toEqual(['battle', 'battle', 'elite', 'elite']);

  const rng = seededRng(7);
  let rolls = 0;
  const pool = ['a', 'b', 'c'];
  const drawn = [1, 2, 3].map(() => drawWeighted(pool, () => 1, () => { rolls += 1; return rng(); }));
  expect(drawn.sort()).toEqual(['a', 'b', 'c']);
  expect(pool).toEqual([]);
  expect(rolls).toBe(3);
});
