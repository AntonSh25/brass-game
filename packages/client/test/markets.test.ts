import { expect, test } from 'vitest';
import { marketCells, occupiedCells } from '../src/layout/markets';

test('клетки рынков: уголь 14, железо 10, все внутри поля', () => {
  expect(marketCells('coal')).toHaveLength(14);
  expect(marketCells('iron')).toHaveLength(10);
  for (const [u, v] of [...marketCells('coal'), ...marketCells('iron')]) {
    expect(u).toBeGreaterThan(0.8);
    expect(u).toBeLessThan(0.97);
    expect(v).toBeGreaterThan(0.3);
    expect(v).toBeLessThan(0.55);
  }
});

test('клетки идут от дешёвых к дорогим: дороже — выше на поле (меньше v)', () => {
  const coal = marketCells('coal');
  expect(coal[0]![1]).toBeGreaterThan(coal[13]![1]);
});

test('кубики занимают самые дорогие клетки: 13 угля — свободна одна клетка £1', () => {
  expect(occupiedCells('coal', 13)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  expect(occupiedCells('iron', 8)).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
  expect(occupiedCells('iron', 0)).toEqual([]);
  expect(occupiedCells('coal', 99)).toHaveLength(14);
});
