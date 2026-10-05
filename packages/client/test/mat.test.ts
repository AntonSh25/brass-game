import { expect, test } from 'vitest';
import { matRows } from '../src/hud/mat';

const stack = {
  cotton: [1, 1, 2, 3],
  manufacturer: [2],
  pottery: [],
  coal: [1, 2],
  iron: [3],
  brewery: [1, 2],
};

test('строки планшета: по отрасли, следующий жетон — первый в стопке, остаток — все уровни', () => {
  const rows = matRows(stack, 'canal');
  expect(rows.map((r) => r.industry)).toEqual(['cotton', 'manufacturer', 'pottery', 'coal', 'iron', 'brewery']);
  const cotton = rows[0]!;
  expect(cotton.next).toBe(1);
  expect(cotton.levels).toEqual([1, 1, 2, 3]);
  expect(rows[2]!.next).toBeNull();
});

test('в эпоху ж/д жетоны уровня I (только каналы) помечены как недоступные', () => {
  const coal = matRows(stack, 'rail').find((r) => r.industry === 'coal')!;
  expect(coal.buildableNow).toBe(false); // следующий — уровень I, в ж/д не строится
  const iron = matRows(stack, 'rail').find((r) => r.industry === 'iron')!;
  expect(iron.buildableNow).toBe(true);
});

test('у следующего жетона есть цена', () => {
  const iron = matRows(stack, 'canal').find((r) => r.industry === 'iron')!;
  expect(iron.cost).toEqual({ money: 9, coal: 1, iron: 0 });
});
