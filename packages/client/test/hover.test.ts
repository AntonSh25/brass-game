import { expect, test } from 'vitest';
import { hoverTarget, isLinkId, isSlotId } from '../src/table/hover';
import { linkPos, slotPos } from '../src/layout/layout';

test('hoverTarget: точно в центре слота -> id этого слота', () => {
  const point = slotPos('birmingham-0');
  expect(hoverTarget(point)).toBe('birmingham-0');
});

test('hoverTarget: чуть в стороне от центра слота (в пределах радиуса) -> тот же слот', () => {
  const [x, y, z] = slotPos('birmingham-0');
  expect(hoverTarget([x + 0.1, y, z + 0.1])).toBe('birmingham-0');
});

test('hoverTarget: точно на середине связи (её ближайший слот дальше 0.3) -> id связи', () => {
  const point = linkPos('belper--derby').pos;
  expect(hoverTarget(point)).toBe('belper--derby');
});

test('hoverTarget: далеко от всего -> null', () => {
  expect(hoverTarget([100, 0, 100])).toBeNull();
});

test('hoverTarget: приоритет у слота, если он ближе связи', () => {
  // Точка ровно на слоте: слот должен победить, даже если формально есть
  // связи где-то на доске.
  const point = slotPos('derby-0');
  expect(hoverTarget(point)).toBe('derby-0');
});

test('isSlotId / isLinkId: различают идентификаторы слотов и связей', () => {
  expect(isSlotId('birmingham-0')).toBe(true);
  expect(isLinkId('birmingham-0')).toBe(false);
  expect(isLinkId('belper--derby')).toBe(true);
  expect(isSlotId('belper--derby')).toBe(false);
  expect(isSlotId('no-such-id')).toBe(false);
  expect(isLinkId('no-such-id')).toBe(false);
});
